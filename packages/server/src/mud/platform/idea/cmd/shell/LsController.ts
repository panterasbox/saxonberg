/**
 * LsController — list children of `<path>` (or cwd) in the template
 * (default) or code tree.
 *
 * Glob expansion: `*` / `**` / `?` in the path are honored via
 * `PathPatternApi.matches`. A path with no wildcards returns the
 * direct children of that location. Long-form (`-l`) prints one
 * entry per line; recursive (`-R`) walks subtrees.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type {
  CommandContext,
  CommandModel,
  } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { MixinApi } from '../../../../api/mixin';
import type { MqlOneResult } from '../../../../api/mql';
import { PathPatternApi } from '../../../../api/path-pattern';
import { SourceTreeApi, SourceTreeSandboxError } from '../../../../api/source-tree';
import { AccessApi } from '../../../../api/access';
import { TemplateApi } from '../../../../api/template';
import { Template } from '../../../../lib/stuff/Template';
import { DocumentApi } from '../../../../api/document';

interface LsModel extends CommandModel {
  path?: string;
  mql?: MqlOneResult;
  content?: boolean;
  source?: boolean;
  long?: boolean;
  recursive?: boolean;
}

const GLOB_RE = /[*?]/;

export default class LsController extends CommandController<LsModel> {
  async execute(model: LsModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isWorkspace(giver)) {
      this.tell(context, '\nthis character has no workspace\n');
      context.note({ kind: 'mixin-missing', mixin: 'WorkspaceMixin' });
      return;
    }
    const tree = giver.pickTree(model);
    const home = giver.getHome();
    const cwd = giver.getCwd(tree);

    // Resolve the path input. `--mql` (`type: object`, scope:
    // reachable) wins when set; otherwise the positional `<path>`
    // is the source of truth, defaulting to cwd.
    let pathInput = model.path ?? '.';
    if (model.mql) {
      const stuff = model.mql.stuff;
      if (!stuff) {
        return this.fail(context, `no match for --mql ${model.mql.raw ?? ''}`);
      }
      // Live clone → templatePath stamp; Template doc → .path
      // identity field. Two distinct lookups, hence the split.
      const tp = stuff instanceof Template ? stuff.path : stuff.getTemplatePath();
      if (!tp) {
        return this.fail(
          context,
          `--mql resolved to a runtime instance with no template path`,
        );
      }
      pathInput = tp;
    }

    let basePath: string;
    try {
      basePath =
        tree === 'content'
          ? SourceTreeApi.joinLogical(cwd, pathInput, { home })
          : SourceTreeApi.toDisplayPath(
              SourceTreeApi.resolvePath(cwd, pathInput, { home }),
            );
    } catch (err) {
      if (err instanceof SourceTreeSandboxError) {
        return this.fail(context, err.message);
      }
      throw err;
    }

    // Source reads are OPEN (wizard-axis D14): reading is not authoring,
    // and no title is needed to read the world's code. Hiding a spoiler in
    // code is the reveal model's job (wizard-axis-cleanup-slate W4).

    const lines: string[] = [];
    if (tree === 'content') {
      await this.listTemplateTree(basePath, !!model.recursive, lines);
    } else {
      await this.listCodeTree(
        SourceTreeApi.resolvePath(cwd, pathInput, { home }),
        !!model.recursive,
        lines,
        '',
      );
    }

    if (lines.length === 0) {
      this.tell(context, `\n(empty)\n`);
      return;
    }

    const body = model.long ? lines.join('\n') : lines.join('  ');
    this.tell(context, `\n${body}\n`);
    return;
  }

  private async listTemplateTree(
    basePath: string,
    recursive: boolean,
    lines: string[],
  ): Promise<void> {
    const hasGlob = GLOB_RE.test(basePath);
    if (hasGlob) {
      // Glob over the rows under the longest non-glob prefix, filtered by
      // PathPatternApi.matches — read through the reader's door, so an
      // access token's read bounds hold at that prefix (cms D8).
      const fixed: string[] = [];
      for (const seg of basePath.split('/').slice(1)) {
        if (GLOB_RE.test(seg)) break;
        fixed.push(seg);
      }
      const all = await TemplateApi.rowsUnder(`/${fixed.join('/')}`);
      const matched = all
        .filter((t) => PathPatternApi.matches(t.path, basePath))
        .map((t) => t.path)
        .sort();
      lines.push(...matched);
      return;
    }
    const direct = await TemplateApi.rowsUnder(basePath);
    const baseSegments = basePath === '/' ? 0 : basePath.split('/').length;
    for (const tpl of direct.sort((a, b) => a.path.localeCompare(b.path))) {
      const tplSegments = tpl.path.split('/').length;
      const isImmediate = tplSegments === baseSegments + 1;
      if (recursive || isImmediate) {
        lines.push(tpl.path);
      }
    }
    // ⭐ The third path-addressed tree beside the templates: the DOCUMENTS
    // under the path — a member's papers, filed records. Listed the same
    // way (immediate children unless recursive), with the branch segments
    // between the base and a deeper document shown once each.
    if (basePath === '/') return; // the root's children are the namespace zones — templates all
    // ⭐ Asked before anything is told (privacy-holes D3): a path whose
    // readers refuse whoever is acting refuses the listing, by its row.
    const docs = await DocumentApi.list(basePath);
    const folders = await DocumentApi.foldersUnder(basePath);
    const seen = new Set<string>(lines);
    // Each entry keeps the path of the first document it stands for, so the
    // listing stays in document order — byte-identical to the documents'
    // own listing wherever whoever is acting may read everything.
    const entries: Array<{ key: string; line: string }> = [];
    for (const doc of docs.sort((a, b) => a.path.localeCompare(b.path))) {
      const segs = doc.path.split('/');
      const shown = recursive ? doc.path : segs.slice(0, baseSegments + 1).join('/');
      if (shown && shown !== basePath && !seen.has(shown)) {
        seen.add(shown);
        // ⭐ A document prints its title beside its path (its kind's
        // `titled` field) when the title says more than the leaf.
        const title = shown === doc.path
          ? DocumentApi.kinds().byName(doc.getKind())?.titleOf(doc.path, doc.getData()) ?? ''
          : '';
        const leaf = shown.slice(shown.lastIndexOf('/') + 1);
        // ⭐ A folder prints with its trailing `/` (the W0 transcript): a
        // branch segment between the base and a deeper document is one.
        const line = shown === doc.path ? shown : `${shown}/`;
        entries.push({ key: doc.path, line: title !== '' && title !== leaf ? `${line}  — ${title}` : line });
      }
    }
    // ⭐ Folder names are never private: a folder none of whose documents
    // whoever is acting may read is still named, and its contents follow
    // its readers.
    let added = false;
    for (const folder of folders) {
      if (seen.has(folder) || [...seen].some((p) => p.startsWith(`${folder}/`))) continue;
      seen.add(folder);
      entries.push({ key: `${folder}/`, line: `${folder}/` });
      added = true;
    }
    if (added) entries.sort((a, b) => a.key.localeCompare(b.key));
    lines.push(...entries.map((e) => e.line));
  }

  private async listCodeTree(
    absPath: string,
    recursive: boolean,
    lines: string[],
    prefix: string,
  ): Promise<void> {
    if (await SourceTreeApi.isFile(absPath)) {
      lines.push(prefix + SourceTreeApi.toDisplayPath(absPath));
      return;
    }
    if (!(await SourceTreeApi.isDir(absPath))) return;
    const entries = (await SourceTreeApi.list(absPath)).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const ent of entries) {
      const display = SourceTreeApi.toDisplayPath(ent.absolutePath);
      lines.push(prefix + display);
      if (recursive && ent.isDir) {
        await this.listCodeTree(ent.absolutePath, true, lines, prefix);
      }
    }
  }

  private tell(context: CommandContext, text: string): void {
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.fromMarkup(text))
      .send();
  }

  private fail(
    context: CommandContext,
    detail: string,
    reason: string = 'unspecified',
  ): void {
    this.tell(context, `\n${detail}\n`);
    context.note({ kind: 'controller-rejected', reason, detail });
    return;
  }
}

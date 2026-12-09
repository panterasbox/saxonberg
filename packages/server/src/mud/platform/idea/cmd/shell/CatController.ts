/**
 * CatController — print contents of a template (default) or a code-
 * tree file.
 *
 * Templates: render the leaf template's `data` payload as YAML-ish
 * key/value lines plus a header line with `class`.
 * (Folders/Zones produce a "is a folder" notice — use `ls` for those.)
 *
 * Code: read the file via `SourceTreeApi.read`. Output is paged at
 * `workspace.pageSize` lines (soft cap; 0 disables); the truncation
 * footer reports the residual count.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type {
  CommandContext,
  CommandModel,
  } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { MixinApi } from '../../../../api/mixin';
import { SourceTreeApi, SourceTreeSandboxError } from '../../../../api/source-tree';
import { Template } from '../../../../lib/stuff/Template';
import { TemplateApi } from '../../../../api/template';
import { DocumentApi } from '../../../../api/document';
import { ZoneApi } from '../../../../api/zone';
import type { MqlOneResult } from '../../../../api/mql';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { Workspace } from '../../../../lib/shell/Workspace';

interface CatModel extends CommandModel {
  path?: string;
  mql?: MqlOneResult;
  content?: boolean;
  source?: boolean;
}

export default class CatController extends CommandController<CatModel> {
  async execute(model: CatModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isWorkspace(giver)) {
      this.tell(context, '\nthis character has no workspace\n');
      context.note({ kind: 'mixin-missing', mixin: 'WorkspaceMixin' });
      return;
    }
    const tree = giver.pickTree(model);
    const home = giver.getHome();
    const pageSize =
      giver.getPageSize();

    let target: string | null = null;
    if (model.mql) {
      const stuff = model.mql.stuff;
      if (!stuff) {
        return this.fail(context, `no match for --mql ${model.mql.raw ?? ''}`);
      }
      // A live thing → its lineage stamp; a Template row (the MQL path
      // atom) → its own path. Two distinct lookups, as `clone` splits them.
      target = stuff instanceof Template ? stuff.path : stuff.getTemplatePath();
    } else if (model.path) {
      try {
        target =
          tree === 'content'
            ? SourceTreeApi.joinLogical(giver.getCwd(tree), model.path, {
                home,
              })
            : SourceTreeApi.toDisplayPath(
                SourceTreeApi.resolvePath(
                  giver.getCwd(tree),
                  model.path,
                  { home },
                ),
              );
      } catch (err) {
        if (err instanceof SourceTreeSandboxError) {
          return this.fail(context, err.message);
        }
        throw err;
      }
    } else {
      return this.fail(context, 'cat needs a <path> or --mql');
    }

    if (!target) {
      return this.fail(context, 'no target');
    }

    // Source reads are OPEN (wizard-axis D14): reading is not authoring,
    // and no title is needed to read the world's code. Hiding a spoiler in
    // code is the reveal model's job (wizard-axis-cleanup-slate W4).

    if (tree === 'content') {
      return this.catTemplate(context, target);
    }
    return this.catCode(context, giver, target, pageSize);
  }

  private async catTemplate(
    context: CommandContext,
    path: string,
  ): Promise<void> {
    const tpl = await Template.findByPath(path);
    if (!tpl) {
      // ⭐ The third path-addressed tree: a DOCUMENT at the path — a
      // member's papers (`/home/<key>/papers/arrival-note`, an
      // instrument), a filed record — reads where a template would
      // (economic bootstrap D10: "reading the note in your own records
      // gives every term in words"). An instrument's face and history
      // are printed as prose; any other kind as its data.
      const doc = await DocumentApi.read(path);
      if (!doc) return this.fail(context, `no template or document at ${path}`);
      const data = (doc.data ?? {}) as Record<string, unknown>;
      if (doc.kind === 'instrument') {
        const face = typeof data.face === 'string' ? data.face : '';
        const history = Array.isArray(data.history)
          ? data.history.filter((h): h is string => typeof h === 'string')
          : [];
        this.tell(context, `\n${face}${history.length ? `\n\n${history.join('\n')}` : ''}\n`);
        return;
      }
      // A pen outside the game (archive D19) prints its page: what it
      // unlocks, the seat that holds it, where its secret is kept.
      if (doc.kind === 'pen') {
        const paper = await DocumentApi.pagesOf(path);
        this.tell(context, `\npath:  ${doc.path}\n${(paper?.pages ?? []).join('\n\n')}\n`);
        return;
      }
      const lines = [`path:  ${doc.path}`, `kind:  ${doc.kind}`, 'data:'];
      for (const [k, v] of Object.entries(data)) lines.push(`  ${k}: ${this._formatValue(v)}`);
      this.tell(context, `\n${lines.join('\n')}\n`);
      return;
    }
    const isFolder = await ZoneApi.isFolderClass(tpl.class);
    if (isFolder) {
      this.tell(
        context,
        `\n${path} is a folder (${tpl.class}); use \`ls ${path}\` to view children.\n`,
      );
      return;
    }
    // ⭐ `cat` prints what the AUTHOR wrote, with each inherited value
    // annotated by where it came from. Printing the merged row would
    // make a five-line child look like a fifty-line one and hide the
    // parent entirely — which is the thing inheritance is FOR.
    const lines = [`path:          ${tpl.path}`];
    if (tpl.extends !== undefined) {
      lines.push(`extends:       ${tpl.extends}`);
    }
    // ⭐ A kind says so first: it is inherited, never cloned.
    if (tpl.isAbstract()) lines.push(`abstract:      true`);
    lines.push(
      tpl.own.class !== undefined
        ? `class:         ${tpl.class}`
        : `class:         ${tpl.class}  (inherited via ${this._inheritedVia(tpl)})`,
    );
    lines.push('data:');
    for (const [k, v] of Object.entries(tpl.own.data ?? {})) {
      lines.push(`  ${k}: ${this._formatValue(v)}`);
    }
    const inherited = Object.keys(tpl.data ?? {}).filter(
      (k) => !(k in (tpl.own.data ?? {})),
    );
    if (inherited.length > 0) {
      lines.push(`inherited:     ${inherited.join(', ')}`);
    }
    // ⭐ A removal is visible where the row is read: what went, from
    // which ancestor, and the row's own reason (agent-taxonomy D2).
    for (const [field, list] of Object.entries(tpl.removed)) {
      for (const r of list) {
        lines.push(`removed from ${r.from}: ${field} ${r.key} — ${r.why}`);
      }
    }

    // ⭐⭐ **What will fill an instance of this row in** — the question
    // `cat` could not answer before. The author could see the keys they
    // wrote; nothing told them which ones LAND, which the applier
    // discards in silence, or that the instance will also be filled from
    // somewhere the row never mentions.
    const fill = await TemplateApi.describeFill({ path: tpl.path });
    const applies = fill.applies.map((f) =>
      f.birthOnly ? `${f.field} (birth-only)` : f.field,
    );
    if (applies.length > 0) lines.push(`applies:       ${applies.join(', ')}`);
    if (fill.unapplied.length > 0) {
      // ⚠ Not phrased as an error: a catalogue class that parses its own
      // row is a legitimate authoring act. It says what happens.
      lines.push(`unapplied:     ${fill.unapplied.join(', ')}  (nobody applies these)`);
    }
    if (fill.remembers.length > 0) {
      lines.push(
        `remembers:     ${fill.remembers.map((r) => r.source).join(', ')}`,
      );
    }
    if (
      applies.length === 0 &&
      fill.unapplied.length === 0 &&
      fill.remembers.length === 0
    ) {
      // ⭐ "Nothing" reads as nothing, out loud. An absent line is
      // indistinguishable from a surface that forgot to print one, which
      // is the whole failure mode this build is about.
      lines.push('fills:         nothing');
    }
    this.tell(context, `\n${lines.join('\n')}\n`);
    return;
  }


  /**
   * The parent an inherited value arrived THROUGH. Not necessarily the
   * row that states it — `cat` that row to keep walking — but it is the
   * next step of the walk, which is what a reader wants next.
   */
  private _inheritedVia(tpl: Template): string {
    return tpl.chain[0] ?? '(unknown)';
  }

  private async catCode(
    context: CommandContext,
    giver: Stuff & Workspace,
    displayPath: string,
    pageSize: number,
  ): Promise<void> {
    const abs = SourceTreeApi.resolvePath(
      giver.getCwd('source'),
      displayPath,
      { home: giver.getHome() },
    );
    if (!(await SourceTreeApi.isFile(abs))) {
      return this.fail(context, `${displayPath} is not a file`);
    }
    const content = await SourceTreeApi.read(abs);
    const allLines = content.split('\n');
    const cap = pageSize > 0 ? pageSize : allLines.length;
    const shown = allLines.slice(0, cap).join('\n');
    const remaining = allLines.length - cap;
    const footer =
      remaining > 0 ? `\n\n(truncated, ${remaining} more lines)` : '';
    this.tell(context, `\n${shown}${footer}\n`);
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

  private _formatValue(v: unknown): string {
    if (v === null) return 'null';
    if (typeof v === 'string') return JSON.stringify(v);
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    return JSON.stringify(v);
  }
}

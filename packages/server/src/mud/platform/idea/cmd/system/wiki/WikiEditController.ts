/**
 * WikiEditController — `wiki edit <page>`: frontmatter by option, prose (or one `--section`) by body, behind the `--rev` lost-update guard (over {@link WikiControllerBase}).
 */

import type { CommandContext } from '../../../../../api/command';
import { Mml } from '../../../../../api/mml';
import WikiRegistry, { WikiConflict } from '../../../registry/WikiRegistry';
import { WikiPage } from '../../../../../lib/wiki/WikiPage';
import { SpoilerLevels } from '../../../../../lib/wiki/render';
import { Sections } from '../../../../../lib/wiki/Section';
import { WikiControllerBase, type WikiModel } from './WikiControllerBase';

export default class WikiEditController extends WikiControllerBase {
  protected async run(model: WikiModel, context: CommandContext): Promise<void> {
    // ⭐ A mixin's stub is written by editing it (cms D13): the composer
    // opens on a NEW page whose subject is the mixin; nothing is stored
    // until it saves.
    const stub = await (await this.registry()).mixinStub((model.page ?? '').trim());
    if (stub) return this.writeStub(stub, model, context);
    const page = await this.requirePage(model, context);
    if (!page) return;
    const registry = await this.registry();
    // ⚠ Ask before doing anything else. The mutators refuse on their
    // own, but by then the composer has been opened and an article
    // typed into it — the same refusal, arriving at the worst moment.
    const refusal = await registry.refusalToEdit(page);
    if (refusal !== null) return this.fail(context, refusal, 'wiki-denied');
    const subject = this.parseSubject(model.subject);
    if (subject === 'invalid') {
      return this.fail(
        context,
        `--subject must be template:<path>, mixin:<Name>, command:<file> or composition:<A>,<B>`,
        'bad-subject',
      );
    }

    // Frontmatter rides options and changes only what was passed —
    // an unpassed flag stays undefined on the patch rather than
    // clearing the field (the `bulletin` edit shape).
    const patch: Parameters<WikiRegistry['setFrontmatter']>[1] = {};
    if (model.title !== undefined) patch.title = model.title;
    if (model.tag !== undefined) patch.tags = this.splitList(model.tag);
    if (model.related !== undefined) patch.related = this.splitList(model.related);
    if (model.subject !== undefined) patch.subject = subject;
    if (model.reveal !== undefined) {
      patch.spoilerLevel = SpoilerLevels.parse(model.reveal);
    }
    const frontmatterOnly = Object.keys(patch).length > 0;

    // ⭐ `wiki edit oak --reveal 2` changes the level and stops. Asking
    // for the body too would mean an author who wanted to retitle a
    // page had to retype the whole article — and, worse, that there is
    // no way to change frontmatter WITHOUT rewriting the body.
    //
    // The rule: options and no body = a frontmatter edit; no options =
    // the author came to write, so open the editor. An explicit
    // `--section` always means prose, whatever else was passed.
    if (frontmatterOnly && model.body === undefined && !model.section) {
      await registry.setFrontmatter(page, patch);
      this.send(context, Mml.compose`\nUpdated '${page.getTitle()}'.\n`);
      return;
    }

    const section = (model.section ?? '').trim();
    if (section && !Sections.find(page.getBody(), section)) {
      return this.fail(
        context,
        `No section '${section}' in '${page.getHandle()}'. ` +
          `Sections here: ${this.describeSections(page.getBody())}`,
        'no-such-section',
      );
    }

    // Editing a section pre-fills with that section, not the article.
    const current = section
      ? (Sections.extract(page.getBody(), section) ?? '')
      : page.getBody();
    const body = await this.resolveBody(
      model,
      context,
      section ? `Edit the '${section}' section:` : 'Edit the article:',
      current,
    );
    if (body === null) {
      // A script with no `--body`: needs-input, already noted.
      if (!context.interactive) return;
      // The author opened the editor and cancelled out of it.
      return this.fail(context, 'Edit cancelled.', 'edit-cancelled');
    }

    const baseRev = this.parseRev(model.rev);
    if (baseRev === 'invalid') {
      return this.fail(context, '--rev must be a number', 'bad-rev');
    }
    try {
      await registry.editPage(page, body, {
        ...(baseRev !== undefined ? { baseRev } : {}),
        ...(model.summary ? { summary: model.summary } : {}),
        ...(section ? { section } : {}),
        ...(model.draft === true ? { draft: true } : {}),
      });
    } catch (err) {
      if (err instanceof WikiConflict) {
        return this.sendConflict(context, page, err, body);
      }
      throw err;
    }
    // ⭐ Every refusal before every write (controller-liquidity D10, C81):
    // the frontmatter rides the SAME edit, written only once the body was
    // composed and accepted — a cancelled editor, a bad --rev or a
    // conflict leaves the page exactly as it was.
    if (frontmatterOnly) await registry.setFrontmatter(page, patch);
    if (model.draft === true) {
      this.send(
        context,
        Mml.compose`\nDrafted '${page.getTitle()}' — now rev ${String(page.getRev())}. The page still serves rev ${String(page.getRev() - 1)}.\n`,
      );
      return;
    }
    // The paths W10 transcript's line: the revision, by the page's handle.
    this.send(
      context,
      Mml.compose`\nSaved revision ${String(page.getRev())} of ${page.getHandle()}.\n`,
    );
  }

  /**
   * Emit the three-way conflict. **All three bodies are the registry's
   * reader-filtered reads** (`redactSource` under it) — a conflict response is a revision-facing
   * surface, so without that a reader could read past their ceiling by
   * provoking one (criteria 67, 68).
   */
  private async sendConflict(
    context: CommandContext,
    page: WikiPage,
    err: WikiConflict,
    submitted: string,
  ): Promise<void> {
    const registry = await this.registry();
    const reader = context.commandGiver;
    const [base, current, submittedSafe] = await Promise.all([
      registry.revisionAtFor(reader, page, err.baseRev).then((b) => b ?? ''),
      registry.redactFor(reader, page.getBody()),
      registry.redactFor(reader, submitted),
    ]);
    context.note({
      kind: 'wiki-edit-conflict',
      page: page.getHandle(),
      ...(err.section ? { section: err.section } : {}),
      baseRev: err.baseRev,
      currentRev: err.currentRev,
      base,
      current,
      submitted: submittedSafe,
    });
    this.send(
      context,
      Mml.compose`\n'${page.getTitle()}' changed while you were editing — it is at rev ${String(err.currentRev)}, you started from ${String(err.baseRev)}. Nothing was overwritten. Re-read it and reapply your edit.\n`,
    );
  }

  /** Write a mixin's first page from its stub — `wiki create`'s act, its subject preset. */
  private async writeStub(stub: WikiPage, model: WikiModel, context: CommandContext): Promise<void> {
    const registry = await this.registry();
    const refusal = await registry.refusalToCreate(stub.getNamespace());
    if (refusal !== null) return this.fail(context, refusal, 'wiki-denied');
    const body = await this.resolveBody(model, context, 'Write the article:');
    if (body === null) return; // needs-input, noted
    const page = await registry.createPage({
      namespace: stub.getNamespace(),
      slug: stub.getSlug(),
      title: model.title ?? stub.getTitle(),
      body,
      subject: stub.getSubject(),
      ...(model.summary ? { summary: model.summary } : {}),
    });
    this.send(context, Mml.compose`\nCreated '${page.getTitle()}' (${page.getHandle()}).\n`);
  }

  /** A human list of a body's section anchors, for a refusal. */
  private describeSections(body: string): string {
    const anchors = Sections.list(body).map((s) => s.anchor);
    return anchors.length ? anchors.join(', ') : '(none)';
  }
}

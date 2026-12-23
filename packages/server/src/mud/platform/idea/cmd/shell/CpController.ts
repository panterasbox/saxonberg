/**
 * CpController — copy `<src>` to `<dst>`.
 *
 * Templates: clone the source template's class/data to
 * the dst path via `TemplateApi.saveTemplate`. Code: `SourceTreeApi.cp`
 * (recursive). Both endpoints in the same tree v1 — cross-tree copy
 * is a follow-up.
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
import { TemplateApi } from '../../../../api/template';
import { AccessApi } from '../../../../api/access';
import { Refusal } from '../../../../lib/errors';

interface CpModel extends CommandModel {
  src?: string;
  dst?: string;
  content?: boolean;
  source?: boolean;
}

export default class CpController extends CommandController<CpModel> {
  async execute(model: CpModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isWorkspace(giver)) {
      this.tell(context, '\nthis character has no workspace\n');
      context.note({ kind: 'mixin-missing', mixin: 'WorkspaceMixin' });
      return;
    }
    if (!model.src || !model.dst) {
      return this.fail(context, 'cp needs <src> and <dst>');
    }
    const tree = giver.pickTree(model);
    const home = giver.getHome();
    const cwd = giver.getCwd(tree);

    if (tree === 'content') {
      const src = SourceTreeApi.joinLogical(cwd, model.src, { home });
      const dst = SourceTreeApi.joinLogical(cwd, model.dst, { home });
      // The source is a READ, and reading the content tree is open (`cat`
      // reads any row) — through the reader's door, so an access token's
      // read bounds hold (cms D8); the destination is a write, gated by the
      // write itself (`writeTemplate`, D9 — C62's always-false `can(…, null)`).
      try {
        const tpl = await TemplateApi.row(src);
        if (!tpl) return this.fail(context, `no template at ${src}`);
        // ⭐ The RAW row travels, never the effective one: a copy of a
        // child is a child, and a `cp` that flattened the chain would
        // silently fork the content away from its parent.
        const wrote = await TemplateApi.writeTemplate(dst, {
          class: tpl.own.class,
          extends: tpl.extends,
          abstract: tpl.isAbstract(),
          data: tpl.own.data ?? {},
        });
        if (!wrote.ok) {
          return this.fail(
            context,
            "you don't have permission to write to the destination",
            'access-denied',
          );
        }
      } catch (err) {
        if (err instanceof Refusal) return this.refuse(context, err);
        return this.fail(context, (err as Error).message);
      }
      this.tell(context, `\ncopied ${src} → ${dst}\n`);
      return;
    }

    // Source-tree cp. The source endpoint is a read, and source reads are
    // open (wizard-axis D14); the destination asks the one write predicate.
    const srcLogical = SourceTreeApi.joinLogical(cwd, model.src, { home });
    const dstLogical = SourceTreeApi.joinLogical(cwd, model.dst, { home });
    const refusal = await AccessApi.sourceWriteRefusal(giver, dstLogical, 'write');
    if (refusal) return this.fail(context, refusal, 'access-denied');

    let absSrc: string, absDst: string;
    try {
      absSrc = SourceTreeApi.resolvePath(cwd, model.src, { home });
      absDst = SourceTreeApi.resolvePath(cwd, model.dst, { home });
    } catch (err) {
      if (err instanceof SourceTreeSandboxError) {
        return this.fail(context, err.message);
      }
      throw err;
    }
    await SourceTreeApi.cp(absSrc, absDst);
    this.tell(
      context,
      `\ncopied ${SourceTreeApi.toDisplayPath(absSrc)} → ${SourceTreeApi.toDisplayPath(absDst)}\n`,
    );
    return;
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

/**
 * TitleReadersController — `title readers <path> [private|public]
 * [--allow <who>] [--deny <who>] [--inherit]` (privacy-holes W2, N10): who
 * may read a path, and its holder setting it.
 *
 * Input and output only (P5). With no change it asks
 * `AccessApi.readersOf`; with one it passes the typed change to
 * `AccessApi.setReaders`, which decides who may set, resolves `--allow` /
 * `--deny` to a person or a group, and answers the readers after — or the
 * world's refusal, told by its row. Every line is a `readers-*` row; this
 * controller only picks which.
 *
 * A relative path (`~/journal`, `journal`) is resolved against the giver's
 * content cwd exactly as `ls` and `cat` resolve it (D40).
 */

import type { CommandContext } from '../../../../api/command';
import { AccessApi, type ReadersAnswer, type ReadersChange } from '../../../../api/access';
import { GrammarApi } from '../../../../api/grammar';
import { MixinApi } from '../../../../api/mixin';
import { SourceTreeApi } from '../../../../api/source-tree';
import { Refusal } from '../../../../lib/errors';
import type { ReasonLine } from '../../../../lib/command/CommandController';
import { TitleControllerBase, type TitleModel } from './TitleControllerBase';

interface TitleReadersModel extends TitleModel {
  path?: string;
  setting?: 'private' | 'public';
  allow?: string;
  deny?: string;
  inherit?: boolean;
}

export default class TitleReadersController extends TitleControllerBase<TitleReadersModel> {
  async execute(model: TitleReadersModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const typed = model.path ?? '';
    const path = MixinApi.isWorkspace(giver)
      ? SourceTreeApi.joinLogical(giver.getCwd('content'), typed, { home: giver.getHome() })
      : typed;

    const change: ReadersChange = {
      ...(model.setting !== undefined ? { mode: model.setting } : {}),
      ...(model.allow !== undefined ? { allow: model.allow } : {}),
      ...(model.deny !== undefined ? { deny: model.deny } : {}),
      ...(model.inherit === true ? { inherit: true as const } : {}),
    };
    if (Object.keys(change).length === 0) {
      return this.sayRows(context, [this.shown(path, await AccessApi.readersOf(path))]);
    }

    const answer = await AccessApi.setReaders(path, change);
    if (answer instanceof Refusal) return this.refuse(context, answer);
    const lines: ReasonLine[] = [];
    const followed = answer.told.followed;
    if (followed !== null) {
      lines.push({ reason: 'readers-inherit', facts: { path, parent: followed.folder, mode: followed.mode } });
    }
    if (change.mode === 'public') lines.push({ reason: 'readers-set-public', facts: { path } });
    if (change.mode === 'private') lines.push({ reason: 'readers-set-private', facts: { path, ...this.holders(answer) } });
    if (change.allow !== undefined) {
      // ⭐ Everyone who reads it now (the requirements' transcript), the
      // path as it was typed — `~/stargazers`, not the home's key.
      lines.push({ reason: 'readers-allowed', facts: { path: typed.trim() || path, ...this.holders(answer) } });
    }
    if (change.deny !== undefined) {
      lines.push({ reason: 'readers-denied', facts: { who: answer.told.deniedName ?? change.deny, path } });
    }
    return this.sayRows(context, lines);
  }

  /** The holder and the allowed readers, as a row's facts (an absent one is left out, so the row's `if` reads it). */
  private holders(answer: ReadersAnswer): Record<string, string> {
    const held = answer.told.holder;
    return {
      ...(held !== null ? { holderKind: held.kind, holder: held.name } : {}),
      ...(answer.told.allowed.length > 0 ? { allowed: GrammarApi.joinList(answer.told.allowed) } : {}),
    };
  }

  /** The one line `title readers <path>` answers: the default, or the setting and where it comes from. */
  private shown(path: string, answer: ReadersAnswer): ReasonLine {
    if (answer.from === null) {
      return answer.mode === 'private'
        ? { reason: 'readers-shown-default-home', facts: { path, ...this.holders(answer) } }
        : { reason: 'readers-shown-default', facts: { path } };
    }
    return {
      reason: 'readers-shown',
      facts: {
        path,
        mode: answer.mode,
        ...this.holders(answer),
        ...(answer.from !== path ? { follows: answer.from } : {}),
      },
    };
  }
}

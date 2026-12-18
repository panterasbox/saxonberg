/**
 * BillDelegatesController — `bill delegates`: whom you follow, each with the
 * houses, and who follows you, house by house (the Votes Act art. 5; owner,
 * 2026-12-17). Nothing to list prints nothing.
 *
 * Input and output only (P5): one `FloorApi.delegations` read; each group
 * worded by its part row, the groups joined into the two lines' rows.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { CommandApi } from '../../../../../api/command';
import { FloorApi } from '../../../../../api/floor';
import { Mml } from '../../../../../api/mml';
import { Refusal } from '../../../../../lib/errors';
import { CommandController, type ReasonLine } from '../../../../../lib/command/CommandController';

interface Model extends CommandModel {
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class BillDelegatesController extends CommandController<Model> {
  async execute(model: Model, context: CommandContext): Promise<void> {
    const read = await FloorApi.delegations(model.in);
    if (read instanceof Refusal) return this.refuse(context, read);
    const lines: ReasonLine[] = [];
    if (read.follow.length > 0) {
      const parts = await Promise.all(read.follow.map((f) => this.part('floor-delegation-in', { names: f.name, houses: f.houses })));
      lines.push({ reason: 'floor-delegations-follow', facts: { names: this.joined(parts, '; ') } });
    }
    if (read.following.length > 0) {
      const parts = await Promise.all(
        read.following.map((f) => this.part('floor-delegation-in', { names: f.names.join(', '), houses: f.house })),
      );
      lines.push({ reason: 'floor-delegations-following', facts: { names: this.joined(parts, '; ') } });
    }
    return this.sayRows(context, lines);
  }

  /** One part of a joined line, worded by its row. */
  private async part(reason: string, facts: Record<string, unknown>): Promise<Mml> {
    const worded = await CommandApi.wordReason(reason, facts);
    if (worded === null) throw new Error(`BillDelegatesController: the row '${reason}' did not word`);
    return worded.line;
  }

  private joined(parts: readonly Mml[], by: string): Mml {
    return parts.reduce<Mml | null>((all, p) => (all === null ? p : Mml.compose`${all}${by}${p}`), null) ?? Mml.text('');
  }
}

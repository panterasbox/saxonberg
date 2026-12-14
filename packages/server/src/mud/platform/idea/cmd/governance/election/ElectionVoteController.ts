/**
 * ElectionVoteController — `election vote <house> <name> [<name> …]`: a
 * ranked ballot for the house's Speaker, first choice first.
 *
 * Input and output only (P5): the names are the line's words, split as
 * typed; one `FloorApi.ballot` call, and its answer worded by its row —
 * the reply's ranking (`1. Wren, 2. Ash`) a part per name, worded by its
 * own row and joined here.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { CommandApi } from '../../../../../api/command';
import { Mml } from '../../../../../api/mml';
import { FloorApi } from '../../../../../api/floor';
import { CommandController } from '../../../../../lib/command/CommandController';

interface Model extends CommandModel {
  house?: string;
  names?: string;
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class ElectionVoteController extends CommandController<Model> {
  async execute(model: Model, context: CommandContext): Promise<void> {
    const names = String(model.names ?? '')
      .split(/\s+/)
      .map((n) => n.replace(/^["']|["']$/g, ''))
      .filter((n) => n !== '');
    const answer = await FloorApi.ballot([model.house ?? '', ...names], model.in);
    if (!answer.ok) return this.refuse(context, answer);
    const ranked = Array.isArray(answer.facts.names) ? (answer.facts.names as string[]) : [];
    const parts: Mml[] = [];
    for (let i = 0; i < ranked.length; i++) {
      const worded = await CommandApi.wordReason('floor-election-ranked', { place: i + 1, name: ranked[i] });
      if (worded === null) throw new Error("ElectionVoteController: the row 'floor-election-ranked' did not word");
      parts.push(worded.line);
    }
    const ballot = parts.reduce<Mml | null>((all, p) => (all === null ? p : Mml.compose`${all}, ${p}`), null) ?? Mml.text('');
    return this.sayRows(context, [{ reason: answer.reason, facts: { until: answer.facts.until, ballot } }]);
  }
}

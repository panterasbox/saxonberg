/**
 * ElectionListController — `election` (every Speaker seat) and `election
 * <house>` (one house's election in full), the floor build's read of the
 * houses' elections.
 *
 * Input and output only (P5): one `FloorApi.elections` or
 * `FloorApi.election`, each line worded by its row. A line that joins
 * several parts (the candidates, a round's shares, the rankings) words
 * each part by its row and joins them; every figure is the logic's.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { CommandApi } from '../../../../../api/command';
import { Mml } from '../../../../../api/mml';
import { FloorApi, type ElectionView } from '../../../../../api/floor';
import { GrammarApi } from '../../../../../api/grammar';
import { Refusal } from '../../../../../lib/errors';
import { CommandController, type ReasonLine } from '../../../../../lib/command/CommandController';

interface ElectionListModel extends CommandModel {
  house?: string;
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class ElectionListController extends CommandController<ElectionListModel> {
  async execute(model: ElectionListModel, context: CommandContext): Promise<void> {
    const house = String(model.house ?? '').trim();
    if (house === '') {
      const elections = await FloorApi.elections(model.in);
      if (elections instanceof Refusal) return this.refuse(context, elections);
      // The seats under one head, by their title (`Speakers:`).
      const first = elections[0];
      if (first === undefined) throw new Error('ElectionListController: a body with no house');
      // ⭐ A body of one house has one seat: its election in full, named by
      // the seat (bodies D201 — the approved `Guild Master of the
      // Moderators' Guild — vacant. Nominations open: nobody standing.`).
      if (elections.length === 1) return this.sayRows(context, await this.electionLines(first, true));
      const lines: ReasonLine[] = [{ reason: 'floor-election-speakers', facts: { seats: GrammarApi.pluralWord(first.seat) } }];
      for (const e of elections) lines.push(await this.seatLine(e));
      return this.sayRows(context, lines);
    }
    const election = await FloorApi.election(house, model.in);
    if (election instanceof Refusal) return this.refuse(context, election);
    return this.sayRows(context, await this.electionLines(election));
  }

  /** One seat's line among the three. */
  private async seatLine(e: ElectionView): Promise<ReasonLine> {
    switch (e.kind) {
      case 'nominations':
        return this.openLine(e, false);
      case 'voting':
        return {
          reason: e.runoff ? 'floor-election-line-runoff' : 'floor-election-line-vote',
          facts: { houseName: e.houseName, until: Mml.when(e.until.at, 'civic', e.until.words), names: e.candidates.map((c) => c.name).join(', ') },
        };
      case 'seated':
        return {
          reason: 'floor-election-line-held',
          facts: { houseName: e.houseName, name: e.name, seated: Mml.when(e.seated.at, 'civic', e.seated.words), ...(e.attested !== null ? { attested: 'yes' } : {}) },
        };
      case 'held':
        return { reason: 'floor-election-line-held', facts: { houseName: e.houseName, name: e.name } };
    }
  }

  /** A vacant seat with nominations open: who stands, and the closing count when anyone holds a position. */
  private async openLine(e: Extract<ElectionView, { kind: 'nominations' }>, full: boolean): Promise<ReasonLine> {
    const closing =
      e.closing !== null
        ? await this.part('floor-election-closing-short', {
            support: e.closing.support,
            ...(e.closing.certifies !== null ? { certifies: Mml.when(e.closing.certifies.at, 'civic', e.closing.certifies.words) } : {}),
          })
        : null;
    return {
      reason: 'floor-election-line-open',
      facts: {
        houseName: e.houseName,
        ...(e.candidates.length > 0 ? { names: e.candidates.map((c) => c.name).join(', ') } : {}),
        ...(closing !== null ? { closing } : {}),
        ...(full ? { full: 'yes' } : {}),
      },
    };
  }

  /** One house's election in full; `bySeat` — the seat's name heads a nominations line (a body's only seat). */
  private async electionLines(e: ElectionView, bySeat = false): Promise<ReasonLine[]> {
    switch (e.kind) {
      case 'held':
        return [{ reason: 'floor-election-line-held', facts: { houseName: e.houseName, name: e.name } }];
      case 'nominations': {
        const lines: ReasonLine[] = [await this.openLine(bySeat ? { ...e, houseName: e.seatName } : e, true)];
        if (e.reopened !== null) {
          // ⭐ Why nominations are open again — each its own row (owner, 2026-12-11).
          const reason = {
            'nobody-standing': 'floor-election-reopened-nobody-standing',
            'empty-vote': 'floor-election-reopened-empty-vote',
            'winner-ineligible': 'floor-election-reopened-ineligible',
            'empty-runoff': 'floor-election-reopened',
          }[e.reopened.why];
          lines.push({ reason, facts: e.reopened.name !== null ? { name: e.reopened.name } : {} });
        }
        for (const c of e.candidates) lines.push({ reason: 'floor-election-statement', facts: { ...c } });
        if (e.closing !== null) {
          lines.push({
            reason: 'floor-election-closing',
            facts: {
              support: e.closing.support,
              keep: e.closing.keep,
              ...(e.closing.quorumMet ? { quorum: 'met' } : {}),
              ...(e.closing.certifies !== null ? { certifies: Mml.when(e.closing.certifies.at, 'civic', e.closing.certifies.words) } : {}),
            },
          });
        }
        return lines;
      }
      case 'voting': {
        const lines: ReasonLine[] = [
          e.runoff
            ? {
                reason: 'floor-election-line-runoff',
                facts: { houseName: e.houseName, until: Mml.when(e.until.at, 'civic', e.until.words), names: e.candidates.map((c) => c.name).join(', '), full: 'yes' },
              }
            : { reason: 'floor-election-head-voting', facts: { seatName: e.seatName, closed: Mml.when(e.closed.at, 'civic', e.closed.words), until: Mml.when(e.until.at, 'civic', e.until.words) } },
        ];
        for (const c of e.candidates) lines.push({ reason: 'floor-election-statement', facts: { ...c } });
        return lines;
      }
      case 'seated': {
        const lines: ReasonLine[] = [
          {
            reason: 'floor-election-head-seated',
            facts: { seatName: e.seatName, name: e.name, seated: Mml.when(e.seated.at, 'civic', e.seated.words), ...(e.attested !== null ? { attested: 'yes' } : {}) },
          },
        ];
        if (e.attested !== null) lines.push({ reason: 'floor-election-attested-by', facts: { clerk: e.attested.by, at: Mml.when(e.attested.at.at, 'civic', e.attested.at.words) } });
        const rounds: Mml[] = [];
        for (let i = 0; i < e.rounds.length; i++) {
          const r = e.rounds[i]!;
          const shares = this.joined(await Promise.all(r.shares.map((s) => this.part('floor-election-share', { ...s }))), ' · ');
          rounds.push(
            await this.part('floor-election-round', { n: i + 1, shares, ...(r.out.length > 0 ? { out: r.out.join(', ') } : {}) }),
          );
        }
        if (rounds.length > 0) lines.push({ reason: 'floor-election-rounds', facts: { rounds: this.joined(rounds, ' ') } });
        if (e.rankings.length > 0) {
          const rankings: Mml[] = [];
          for (const ranking of e.rankings) {
            rankings.push(this.joined(await Promise.all(ranking.map((name, i) => this.part('floor-election-ranked', { place: i + 1, name }))), ', '));
          }
          lines.push({ reason: 'floor-election-rankings', facts: { rankings: this.joined(rankings, '; ') } });
        }
        return lines;
      }
    }
  }

  /** One part of a joined line, worded by its row. */
  private async part(reason: string, facts: Record<string, unknown>): Promise<Mml> {
    const worded = await CommandApi.wordReason(reason, facts);
    if (worded === null) throw new Error(`ElectionListController: the row '${reason}' did not word`);
    return worded.line;
  }

  private joined(parts: readonly Mml[], by: string): Mml {
    return parts.reduce<Mml | null>((all, p) => (all === null ? p : Mml.compose`${all}${by}${p}`), null) ?? Mml.text('');
  }
}

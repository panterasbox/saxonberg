/**
 * ChamberListController — `chamber` (the body's houses) and `chamber
 * <house>` (one house in full), the floor build's read of the houses — of
 * the Compact's, or of the body `--in` names. Somebody who may not read a
 * body's books reads each house's count and its seat's holder alone (R2).
 *
 * Input and output only (P5): one `FloorApi.chambers` or `FloorApi.chamber`,
 * each line worded by its row. A line that joins several parts (the counts
 * waiting certification) words each part by its row and joins them; the
 * figures are the logic's, whole, and only their grouping by thousands
 * (`1,000`) is this controller's.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { CommandApi } from '../../../../../api/command';
import { Mml } from '../../../../../api/mml';
import { FloorApi, type ChamberCountView, type ChamberView } from '../../../../../api/floor';
import { Refusal } from '../../../../../lib/errors';
import { CommandController, type ReasonLine } from '../../../../../lib/command/CommandController';

interface ChamberListModel extends CommandModel {
  house?: string;
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class ChamberListController extends CommandController<ChamberListModel> {
  async execute(model: ChamberListModel, context: CommandContext): Promise<void> {
    const house = String(model.house ?? '').trim();
    if (house === '') {
      const chambers = await FloorApi.chambers(model.in);
      if (chambers instanceof Refusal) return this.refuse(context, chambers);
      // ⭐ R2: off the body's readers, each house's count and its seat's holder alone.
      if (!Array.isArray(chambers)) return this.sayRows(context, chambers.counts.map((c) => this.countLine(c)));
      const lines: ReasonLine[] = [];
      for (const c of chambers) lines.push(await this.chamberLine(c));
      return this.sayRows(context, lines);
    }
    const chamber = await FloorApi.chamber(house, model.in);
    if (chamber instanceof Refusal) return this.refuse(context, chamber);
    return this.sayRows(context, await this.chamberLines(chamber));
  }

  /** One house's line in the list of three. */
  private async chamberLine(c: ChamberView): Promise<ReasonLine> {
    const waiting = c.waiting.length > 0 ? this.joined(await Promise.all(c.waiting.map((w) => this.part('floor-chamber-bill', { n: w.n }))), ', ') : null;
    return {
      reason: 'floor-chamber-line',
      facts: {
        houseName: c.houseName,
        seat: c.seat,
        ...(c.speaker !== null ? { speaker: c.speaker.name } : {}),
        members: this.weight(c.members),
        quorum: this.weight(c.quorum),
        total: this.weight(c.total),
        ...(waiting !== null ? { waiting } : {}),
      },
    };
  }

  /** One house's count, for somebody off the body's readers (R2): its seat's holder and its members, nothing else. */
  private countLine(c: ChamberCountView): ReasonLine {
    return {
      reason: 'floor-chamber-count',
      facts: {
        houseName: c.houseName,
        seat: c.seat,
        ...(c.speaker !== null ? { speaker: c.speaker.name } : {}),
        members: this.weight(c.members),
      },
    };
  }

  /** One house in full: its Speaker, its roll and quorum, its room, the counts waiting and held. */
  private async chamberLines(c: ChamberView): Promise<ReasonLine[]> {
    const lines: ReasonLine[] = [
      {
        reason: 'floor-chamber-head',
        facts: {
          houseName: c.houseName,
          seat: c.seat,
          ...(c.speaker !== null ? { speaker: c.speaker.name } : {}),
          ...(c.speaker?.since ? { since: Mml.when(c.speaker.since.at, 'civic', c.speaker.since.words) } : {}),
        },
      },
      { reason: 'floor-chamber-members', facts: { members: this.weight(c.members), quorum: this.weight(c.quorum), total: this.weight(c.total) } },
    ];
    if (c.room !== null) lines.push({ reason: 'floor-chamber-room', facts: { path: c.room.path, readers: c.room.readers } });
    const items = await Promise.all(c.waiting.map((w) => this.part('floor-chamber-waiting-item', { n: w.n, carried: Mml.when(w.carried.at, 'civic', w.carried.words), deadline: Mml.when(w.deadline.at, 'civic', w.deadline.words) })));
    lines.push({ reason: 'floor-chamber-waiting', facts: items.length > 0 ? { items: this.joined(items, ', ') } : {} });
    for (const h of c.held) lines.push({ reason: 'floor-chamber-held', facts: { n: h.n, reason: h.reason, since: Mml.when(h.since.at, 'civic', h.since.words) } });
    return lines;
  }

  /** One part of a joined line, worded by its row. */
  private async part(reason: string, facts: Record<string, unknown>): Promise<Mml> {
    const worded = await CommandApi.wordReason(reason, facts);
    if (worded === null) throw new Error(`ChamberListController: the row '${reason}' did not word`);
    return worded.line;
  }

  private joined(parts: readonly Mml[], by: string): Mml {
    return parts.reduce<Mml | null>((all, p) => (all === null ? p : Mml.compose`${all}${by}${p}`), null) ?? Mml.text('');
  }

  /** A whole weight, grouped by thousands (`1,000`). */
  private weight(w: number): string {
    return w.toLocaleString('en-US');
  }
}

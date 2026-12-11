/**
 * BillListController — `bill` (the docket) and `bill <n>` (one bill in
 * full), the floor build's read of the legislature.
 *
 * Input and output only (P5): one `FloorApi.docket` or `FloorApi.bill`,
 * each line worded by its row. A line that joins several parts (the houses
 * with no quorum, a position's weights) words each part by its row and
 * joins them; the figures are the logic's, whole, and only their grouping by
 * thousands (`1,840`) is this controller's.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { CommandApi } from '../../../../../api/command';
import { Mml } from '../../../../../api/mml';
import { FloorApi, type BillView, type FloorDocket, type HouseFigures } from '../../../../../api/floor';
import { Refusal } from '../../../../../lib/errors';
import { CommandController, type ReasonLine } from '../../../../../lib/command/CommandController';

interface BillListModel extends CommandModel {
  which?: string;
}

export default class BillListController extends CommandController<BillListModel> {
  async execute(model: BillListModel, context: CommandContext): Promise<void> {
    const which = String(model.which ?? '').trim();
    if (which === '') return this.sayRows(context, await this.docketLines(await FloorApi.docket()));
    const bill = await FloorApi.bill(which);
    if (bill instanceof Refusal) return this.refuse(context, bill);
    return this.sayRows(context, await this.billLines(bill));
  }

  /** The docket's four lists, each under its head. */
  private async docketLines(docket: FloorDocket): Promise<ReasonLine[]> {
    const lines: ReasonLine[] = [{ reason: 'floor-docket-seeking-head', facts: { count: docket.seeking.length } }];
    for (const b of docket.seeking) {
      lines.push({ reason: 'floor-docket-seeking', facts: { n: b.n, title: b.title, author: b.author, filed: b.filed } });
    }
    lines.push({ reason: 'floor-docket-floor-head', facts: { count: docket.floor.length } });
    for (const b of docket.floor) {
      lines.push({ reason: 'floor-docket-floor', facts: { n: b.n, title: b.title, author: b.author, seconder: b.seconder ?? '' } });
      const houses = b.houses ?? [];
      for (const h of houses.filter((x) => x.quorumMet)) {
        lines.push({
          reason: 'floor-docket-house',
          facts: {
            house: h.house,
            support: h.supportShare,
            supportWeight: this.weight(h.support),
            oppose: h.opposeShare,
            opposeWeight: this.weight(h.oppose),
            total: this.weight(h.total),
          },
        });
      }
      const short = houses.filter((x) => !x.quorumMet);
      if (short.length > 0) {
        const parts = await Promise.all(
          short.map((h) => this.part('floor-docket-no-quorum', { house: h.house, present: this.weight(h.present), total: this.weight(h.total) })),
        );
        lines.push({ reason: 'floor-docket-quorumless', facts: { houses: this.joined(parts, ' · ') } });
      }
    }
    lines.push({ reason: 'floor-docket-awaiting-head', facts: { count: docket.awaiting.length } });
    if (docket.recently.length > 0) {
      const parts = await Promise.all(
        docket.recently.map((r) => this.part('floor-docket-lapsed-unseconded', { n: r.n, days: r.days })),
      );
      lines.push({ reason: 'floor-docket-recently', facts: { items: this.joined(parts, ' ') } });
    }
    return lines;
  }

  /** One bill: its head, its versions, its text and diff, the houses, the positions, its discussion. */
  private async billLines(bill: BillView): Promise<ReasonLine[]> {
    const lines: ReasonLine[] = [
      {
        reason: 'floor-bill-head',
        facts: {
          n: bill.n,
          title: bill.title,
          version: bill.version,
          author: bill.author,
          ...(bill.seconder !== null ? { seconder: bill.seconder } : {}),
        },
      },
    ];
    if (bill.versions !== null) {
      const current = await this.part('floor-bill-version', { ...bill.versions.current });
      const earlier = await Promise.all(bill.versions.earlier.map((v) => this.part('floor-bill-version', { ...v })));
      lines.push({ reason: 'floor-bill-versions', facts: { current, earlier: this.joined(earlier, ', ') } });
    }
    for (const line of bill.text) lines.push({ reason: 'floor-bill-line', facts: { line } });
    if (bill.against !== null) {
      lines.push({ reason: 'floor-bill-diff-head', facts: { law: bill.against } });
      for (const d of bill.diff) {
        if (d.op !== ' ') lines.push({ reason: 'floor-bill-line', facts: { line: `${d.op} ${d.text}` } });
      }
    }
    if (bill.houses !== null) {
      for (const h of bill.houses.filter((x) => x.quorumMet)) lines.push(this.houseLine(h));
      const short = bill.houses.filter((x) => !x.quorumMet);
      if (short.length > 0) {
        const parts = await Promise.all(short.map((h) => this.part('floor-bill-no-quorum', { house: h.house })));
        lines.push({ reason: 'floor-bill-quorumless', facts: { houses: this.joined(parts, ' · ') } });
      }
    }
    for (const [side, positions] of [['support', bill.supporting], ['oppose', bill.opposing]] as const) {
      if (positions.length === 0) continue;
      const names = await Promise.all(
        positions.map(async (p) => {
          const weights = await Promise.all(
            p.weights.map((w) => this.part('floor-house-weight', { house: w.house, weight: this.weight(w.weight) })),
          );
          return this.part('floor-bill-position', {
            name: p.name,
            ...(weights.length > 0 ? { weights: this.joined(weights, ' · ') } : {}),
          });
        }),
      );
      lines.push({ reason: 'floor-bill-positions', facts: { side, names: this.joined(names, ', ') } });
    }
    lines.push({ reason: 'floor-bill-discussion', facts: { leaf: bill.discussion } });
    return lines;
  }

  private houseLine(h: HouseFigures): ReasonLine {
    return {
      reason: 'floor-bill-house',
      facts: {
        house: h.house,
        support: h.supportShare,
        oppose: h.opposeShare,
        present: this.weight(h.present),
        total: this.weight(h.total),
        needed: this.weight(h.needed),
        carried: h.carries ? 1 : 0,
      },
    };
  }

  /** One part of a joined line, worded by its row. */
  private async part(reason: string, facts: Record<string, unknown>): Promise<Mml> {
    const worded = await CommandApi.wordReason(reason, facts);
    if (worded === null) throw new Error(`BillListController: the row '${reason}' did not word`);
    return worded.line;
  }

  private joined(parts: readonly Mml[], by: string): Mml {
    return parts.reduce<Mml | null>((all, p) => (all === null ? p : Mml.compose`${all}${by}${p}`), null) ?? Mml.text('');
  }

  /** A whole weight, grouped by thousands (`1,840`). */
  private weight(w: number): string {
    return w.toLocaleString('en-US');
  }
}

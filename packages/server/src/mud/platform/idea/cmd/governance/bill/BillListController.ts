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
import {
  FloorApi,
  type BillView,
  type FloorDocket,
  type HouseFigures,
  type PrimeMinisterView,
  type RecentBill,
} from '../../../../../api/floor';
import { SubjectApi } from '../../../../../api/subject';
import { Refusal } from '../../../../../lib/errors';
import { CommandController, type ReasonLine } from '../../../../../lib/command/CommandController';

/** The row each way of leaving the floor lately is worded by. */
const RECENT_ROWS: Record<RecentBill['how'], string> = {
  'lapsed-unseconded': 'floor-docket-lapsed-unseconded',
  'lapsed-floor': 'floor-docket-lapsed-floor',
  signed: 'floor-docket-signed',
  'enacted-by-silence': 'floor-docket-enacted-by-silence',
  vetoed: 'floor-docket-vetoed',
  overridden: 'floor-docket-overridden',
  passed: 'floor-recent-passed',
};

interface BillListModel extends CommandModel {
  which?: string;
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class BillListController extends CommandController<BillListModel> {
  async execute(model: BillListModel, context: CommandContext): Promise<void> {
    const which = String(model.which ?? '').trim();
    if (which === '') {
      const docket = await FloorApi.docket(model.in);
      if (docket instanceof Refusal) return this.refuse(context, docket);
      return this.sayRows(context, await this.docketLines(docket));
    }
    const bill = await FloorApi.bill(which, model.in);
    if (bill instanceof Refusal) return this.refuse(context, bill);
    // ⭐ D155: the discussion is named for THIS reader — the shortest part
    // of its path no other subject they may read ends with.
    const discussion = await SubjectApi.nameFor(context.commandGiver, bill.discussion);
    return this.sayRows(context, await this.billLines(bill, discussion));
  }

  /** The docket's four lists, each under its head. */
  private async docketLines(docket: FloorDocket): Promise<ReasonLine[]> {
    const lines: ReasonLine[] = [{ reason: 'floor-docket-seeking-head', facts: { count: docket.seeking.length } }];
    for (const b of docket.seeking) {
      lines.push({ reason: 'floor-docket-seeking', facts: { n: b.n, title: b.title, author: b.author, filed: Mml.when(b.filed.at, 'civic', b.filed.words) } });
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
      // A count its seat holds, with the public reason.
      for (const h of houses) {
        if (h.certification.kind === 'held') {
          lines.push({ reason: 'floor-docket-held', facts: { house: h.house, seat: h.seat, reason: h.certification.reason } });
        }
      }
    }
    // The executive by its office's name (`Prime Minister`) — a body's own.
    // A body with none awaits nobody: no line (the approved guild docket, D203).
    if (docket.executive !== null) {
      const executive = { executive: docket.executive };
      lines.push({ reason: 'floor-docket-awaiting-head', facts: { count: docket.awaiting.length, ...executive } });
      for (const b of docket.awaiting) {
        if (b.pmUntil === null) throw new Error(`BillListController: bill ${b.n} awaits the executive with no window`);
        lines.push({ reason: 'floor-docket-awaiting', facts: { n: b.n, title: b.title, until: Mml.when(b.pmUntil.at, 'civic', b.pmUntil.words), ...executive } });
      }
    }
    if (docket.recently.length > 0) {
      const parts = await Promise.all(
        docket.recently.map((r) =>
          this.part(RECENT_ROWS[r.how], {
            n: r.n,
            ...(r.days !== undefined ? { days: r.days } : {}),
            ...(r.reason !== undefined ? { reason: r.reason } : {}),
          }),
        ),
      );
      lines.push({ reason: 'floor-docket-recently', facts: { items: this.joined(parts, ' ') } });
    }
    return lines;
  }

  /** One bill: its head, its versions, its text and diff, the houses, the positions, its discussion. */
  private async billLines(bill: BillView, discussion: string): Promise<ReasonLine[]> {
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
      const v0 = bill.versions.current;
      const current = await this.part('floor-bill-version', { version: v0.version, filed: Mml.when(v0.filed.at, 'civic', v0.filed.words) });
      const earlier = await Promise.all(bill.versions.earlier.map((v) => this.part('floor-bill-version', { version: v.version, filed: Mml.when(v.filed.at, 'civic', v.filed.words) })));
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
      for (const h of bill.houses.filter((x) => x.quorumMet || x.certification.kind !== 'counting')) lines.push(this.houseLine(h));
      const short = bill.houses.filter((x) => !x.quorumMet && x.certification.kind === 'counting');
      if (short.length > 0) {
        const parts = await Promise.all(short.map((h) => this.part('floor-bill-no-quorum', { houseName: h.houseName })));
        lines.push({ reason: 'floor-bill-quorumless', facts: { houses: this.joined(parts, ' · ') } });
      }
      // ⭐ Standing W10: each house's method, cited, its tests, its recused and its delegates.
      for (const h of bill.houses) if (h.method !== null) lines.push(...(await this.countLines(h, h.method)));
    }
    if (bill.pm !== null) lines.push(this.primeMinisterLine(bill.pm, bill.executive));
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
    lines.push({ reason: 'floor-bill-discussion', facts: { leaf: discussion } });
    return lines;
  }

  private houseLine(h: HouseFigures): ReasonLine {
    const c = h.certification;
    if (c.kind === 'waiting') return { reason: 'floor-bill-house-waiting', facts: { houseName: h.houseName, seat: h.seat, at: Mml.when(c.deadline.at, 'civic', c.deadline.words) } };
    if (c.kind === 'certified') {
      return {
        reason: 'floor-bill-house-certified',
        facts: { houseName: h.houseName, seat: h.seat, at: Mml.when(c.at.at, 'civic', c.at.words), ...(c.bySpeaker ? { speaker: 1 } : {}) },
      };
    }
    if (c.kind === 'held') return { reason: 'floor-bill-held', facts: { house: h.house, seat: h.seat, reason: c.reason } };
    return {
      reason: 'floor-bill-house',
      facts: {
        houseName: h.houseName,
        support: h.supportShare,
        oppose: h.opposeShare,
        present: this.weight(h.present),
        total: this.weight(h.total),
        needed: this.weight(h.needed),
        carried: h.carries ? 1 : 0,
        // ⭐ A test the count fails, said as its count line says it (*fails by head*).
        ...(h.failedBy === 'standing' || h.failedBy === 'head' ? { failed: h.failedBy } : {}),
      },
    };
  }

  /**
   * A house's count by its method (standing W10, the requirements'
   * transcript): the method cited, the tests (*by standing*, *by head*
   * where it counts heads, and which it fails), the recused with their
   * stake, each delegate with whom they carry (a chain's delegator with the
   * member they named), and — past the cap — what each delegation counts at.
   */
  private async countLines(h: HouseFigures, method: NonNullable<HouseFigures['method']>): Promise<ReasonLine[]> {
    const lines: ReasonLine[] = [
      { reason: 'floor-bill-method', facts: { houseName: h.houseName, law: method.law, provision: method.provision, kind: method.kind } },
      {
        reason: 'floor-bill-tests',
        facts: {
          kind: method.kind,
          supportWeight: this.weight(h.support),
          opposeWeight: this.weight(h.oppose),
          ...(h.byHead !== null ? { headsFor: h.byHead.yea, headsAgainst: h.byHead.nay } : {}),
          ...(h.failedBy === 'standing' || h.failedBy === 'head' ? { failed: h.failedBy } : {}),
        },
      },
    ];
    if (h.recused.length > 0) {
      const names = await Promise.all(
        h.recused.map((r) => this.part('floor-bill-recused-one', { name: r.name, ...(r.stake !== null ? { stake: r.stake } : {}) })),
      );
      lines.push({ reason: 'floor-bill-recused', facts: { names: this.joined(names, ', ') } });
    }
    for (const d of h.delegates) {
      const names = await Promise.all(
        d.carries.map((c) => this.part('floor-bill-delegator', { name: c.name, ...(c.through !== null ? { through: c.through } : {}) })),
      );
      lines.push({ reason: 'floor-bill-delegate', facts: { name: d.name, side: d.side, count: d.carries.length, names: this.joined(names, ', ') } });
      // ⭐ Past the cap (5.3): what each delegation the delegate carries counts at.
      if (d.counts !== null && method.delegationCap !== null) {
        lines.push({ reason: 'floor-bill-delegate-capped', facts: { name: d.name, cap: method.delegationCap, counts: d.counts } });
      }
    }
    return lines;
  }

  /** The executive's line (by its office's name): the window open, or what they did — or silence. */
  private primeMinisterLine(pm: PrimeMinisterView, name: string | null): ReasonLine {
    const executive = name !== null ? { executive: name } : {};
    switch (pm.kind) {
      case 'window':
        return { reason: 'floor-bill-pm-window', facts: { until: Mml.when(pm.until.at, 'civic', pm.until.words), ...executive } };
      case 'signed':
        return { reason: 'floor-bill-pm-signed', facts: { at: Mml.when(pm.at.at, 'civic', pm.at.words), ...executive } };
      case 'vetoed':
        return { reason: 'floor-bill-pm-vetoed', facts: { at: Mml.when(pm.at.at, 'civic', pm.at.words), reason: pm.reason, ...executive } };
      case 'silence':
        return { reason: 'floor-bill-pm-silence', facts: { at: Mml.when(pm.at.at, 'civic', pm.at.words) } };
      case 'passed':
        return { reason: 'floor-bill-passed-by', facts: { body: pm.body, date: Mml.when(pm.at.at, 'civic', pm.at.words) } };
    }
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

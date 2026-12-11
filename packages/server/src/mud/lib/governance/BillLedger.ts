/**
 * BillLedger — *a bill's record read at one moment* (floor D3, D11, D15,
 * D16): which version is on the floor, what stage the bill is in, each
 * house's certification — and, given each house's count, every event the
 * clock has made due and not yet recorded, each stamped with its true time.
 *
 * ⭐ Pure: built from the bill's own record (its versions and events), the
 * floor's windows and — for what is due — each house's {@link HouseCount}
 * of the version on the floor, never reading the store or the clock. The
 * times are game seconds (D12). `FloorLogic` reads it, appends what it
 * says is due, and does what an event entails (the law written, the crawl,
 * the author told); nothing here writes.
 *
 * The rules, every one the requirements' (G7, G8, N1, N2) or the plan's:
 *
 * - a version goes on the floor at its second, until a later version is
 *   seconded (N3); a version seeking a second lapses `secondLapseS` after
 *   it was filed, and a bill with none on the floor then has lapsed;
 * - a house's count that **carries** is a crossing; at the crossing plus
 *   `certifyWindowS` it certifies itself **only if it still carries then**,
 *   else the crossing is void and the next time it carries a new window
 *   starts (N1). A hold stops that until released; a release past the
 *   window's end decides it at the release. A certification is final;
 * - two houses certified pass the version to the Prime Minister: at the
 *   second certification plus `vetoWindowS`, silence enacts. A third house
 *   while the bill is with the Prime Minister changes nothing;
 * - after a veto the bill stays on the floor, and all three houses
 *   certified override it — at once if three already were (N2);
 * - a bill that has not passed lapses `floorLapseS` after it first went on
 *   the floor (a vetoed bill has passed: it stays until overridden).
 *
 * Module category: a named value object (`lib/governance/` — the Compact's
 * institutions). Built (`new BillLedger(record)`) by `FloorLogic` only.
 */

import type { HouseCount } from '../vote/HouseCount';
import type { Stock } from '../standing/InfluenceStanding';

/** A bill's version as frozen at filing. */
export interface BillVersion {
  version: number;
  /** The law text — a `law` document's data. */
  body: Record<string, unknown>;
  /** Who filed it (an identity path). */
  author: string;
  filedAtS: number;
}

/** A version seconded: its vote opened, and it is on the floor. */
export interface SecondedEvent {
  kind: 'seconded';
  version: number;
  /** Who seconded it (an identity path). */
  by: string;
  atS: number;
  /** The version's vote. */
  vote: number;
}

/** A house's count of a version began to carry: its certification window opens. */
export interface CrossedEvent {
  kind: 'crossed';
  version: number;
  house: Stock;
  atS: number;
}

/** A crossing that no longer carried when it was decided (N1): void. */
export interface VoidedEvent {
  kind: 'voided';
  version: number;
  house: Stock;
  atS: number;
}

/** A house's count certified — by itself at its window's end, or early by its Speaker. Final. */
export interface CertifiedEvent {
  kind: 'certified';
  version: number;
  house: Stock;
  atS: number;
  /** `itself`, or the identity path of the Speaker who certified it. */
  by: string;
  /** Support's and oppose's shares of the house's weight at the certification, whole percents. */
  support: number;
  oppose: number;
}

/** A Speaker held a house's count from certifying itself, with a public reason. */
export interface HeldEvent {
  kind: 'held';
  version: number;
  house: Stock;
  atS: number;
  by: string;
  reason: string;
}

/** A Speaker released a held count. */
export interface ReleasedEvent {
  kind: 'released';
  version: number;
  house: Stock;
  atS: number;
  by: string;
}

/** The Prime Minister vetoed the version passed to them. */
export interface VetoedEvent {
  kind: 'vetoed';
  version: number;
  atS: number;
  by: string;
  reason: string;
}

/** How a bill became law. */
export type EnactedHow = 'signed' | 'silence' | 'overridden';

/** The bill became law (its target written once the event is on the record). */
export interface EnactedEvent {
  kind: 'enacted';
  version: number;
  atS: number;
  how: EnactedHow;
  /** The Prime Minister who signed it, for a signature. */
  by?: string;
}

/** How a bill lapsed. */
export type LapsedHow = 'unseconded' | 'floor';

/** The bill lapsed: no second in time, or too long on the floor without passing. */
export interface LapsedEvent {
  kind: 'lapsed';
  atS: number;
  how: LapsedHow;
}

/** A notice owed to the bill's author was told (G12) — told once, keyed by what it tells. */
export interface ToldEvent {
  kind: 'told';
  what: string;
  atS: number;
}

/** What has happened to a bill. */
export type BillEvent =
  | SecondedEvent
  | CrossedEvent
  | VoidedEvent
  | CertifiedEvent
  | HeldEvent
  | ReleasedEvent
  | VetoedEvent
  | EnactedEvent
  | LapsedEvent
  | ToldEvent;

/** A bill's record, as its document holds it. */
export interface BillRecord {
  n: number;
  title: string;
  target: string;
  amends?: string;
  author: string;
  filedAtS: number;
  versions: BillVersion[];
  events: BillEvent[];
  wipedWithAccounts: true;
}

/** Every stage a bill can be in (D3). */
export type BillStage =
  | 'seeking-a-second'
  | 'on-the-floor'
  | 'passed'
  | 'vetoed'
  | 'signed'
  | 'enacted-by-silence'
  | 'overridden'
  | 'lapsed';

/** One house's certification state for the version on the floor. */
export type HouseCertification =
  | { kind: 'counting' }
  | { kind: 'waiting'; crossedAtS: number; deadlineS: number }
  | { kind: 'held'; crossedAtS: number; reason: string; sinceS: number }
  | { kind: 'certified'; atS: number; by: string; support: number; oppose: number };

/** A bill's state at one moment. */
export interface BillState {
  stage: BillStage;
  /** The version on the floor and its second, or null. */
  onFloor: { version: BillVersion; second: SecondedEvent } | null;
  /** The newest version seeking a second (and not lapsed), or null. */
  pending: BillVersion | null;
  /** When the bill lapsed and how, for a lapsed one. */
  lapsed: { atS: number; how: LapsedHow } | null;
  /** When the version on the floor passed (its second certification), or null. */
  passedAtS: number | null;
  /** The veto of the version on the floor, or null. */
  veto: VetoedEvent | null;
  /** How and when it became law, or null. */
  enacted: EnactedEvent | null;
}

/** The floor's windows, in game seconds — the settings, read on use by the caller. */
export interface FloorWindows {
  secondLapseS: number;
  floorLapseS: number;
  certifyWindowS: number;
  vetoWindowS: number;
}

/** What the clock has made due: the events to append, in time order, and the next moment anything falls due. */
export interface BillDue {
  events: BillEvent[];
  /** The earliest game second after `now` at which something will fall due, or null. */
  nextS: number | null;
}

/** The three stocks, in the order every count of them runs. */
const STOCKS: readonly Stock[] = ['capital', 'producer', 'consumer'];

/** A runaway guard: a house's crossings and voids within one reading (each a whole second apart). */
const MAX_STEPS = 64;

export class BillLedger {
  private readonly record: BillRecord;

  constructor(record: BillRecord) {
    this.record = record;
    for (const e of record.events) {
      if (!this.knows(e)) {
        throw new Error(`BillLedger: bill ${record.n} has an event it does not know: ${String((e as { kind?: unknown }).kind)}`);
      }
    }
  }

  /**
   * ⭐ The bill's state at `nowS` (D3): its versions, its events and the
   * clock. Stages a deadline decides are read off the events `due` appends
   * (`FloorLogic` reconciles before every read), but for the lapse of a
   * bill still seeking a second, which is derived here too.
   */
  public stateAt(nowS: number, windows: FloorWindows): BillState {
    const onFloor = this.onFloor();
    const pending = this.pendingAt(nowS, windows.secondLapseS, onFloor);
    const lapsedEvent = this.last('lapsed');
    const enacted = this.last('enacted');
    const v = onFloor?.version.version ?? null;
    const veto = v === null ? null : this.ofVersion('vetoed', v).at(-1) ?? null;
    const passedAtS = v === null ? null : this.passedAt(v);
    const base = { onFloor, pending, passedAtS, veto, enacted, lapsed: null };
    if (enacted !== null) {
      const stage: BillStage = enacted.how === 'signed' ? 'signed' : enacted.how === 'silence' ? 'enacted-by-silence' : 'overridden';
      return { ...base, stage };
    }
    if (lapsedEvent !== null) return { ...base, stage: 'lapsed', lapsed: { atS: lapsedEvent.atS, how: lapsedEvent.how } };
    if (onFloor === null) {
      if (pending !== null) return { ...base, stage: 'seeking-a-second' };
      const newest = this.newest();
      return { ...base, stage: 'lapsed', lapsed: { atS: newest.filedAtS + windows.secondLapseS, how: 'unseconded' } };
    }
    if (veto !== null) return { ...base, stage: 'vetoed' };
    if (passedAtS !== null) return { ...base, stage: 'passed' };
    return { ...base, stage: 'on-the-floor' };
  }

  /** One house's certification state for the version on the floor (counting when none is). */
  public houseAt(house: Stock, certifyWindowS: number): HouseCertification {
    const onFloor = this.onFloor();
    if (onFloor === null) return { kind: 'counting' };
    const v = onFloor.version.version;
    const certified = this.ofHouse('certified', v, house)[0];
    if (certified !== undefined) {
      return { kind: 'certified', atS: certified.atS, by: certified.by, support: certified.support, oppose: certified.oppose };
    }
    const crossing = this.openCrossing(v, house);
    if (crossing === null) return { kind: 'counting' };
    const hold = this.holdOf(v, house, crossing.atS);
    if (hold.held !== null) return { kind: 'held', crossedAtS: crossing.atS, reason: hold.held.reason, sinceS: hold.held.atS };
    return { kind: 'waiting', crossedAtS: crossing.atS, deadlineS: this.deadlineOf(crossing.atS, hold.releasedAtS, certifyWindowS) };
  }

  /** Every vote a version of this bill has had — for "ever took a position" (G8). */
  public votes(): number[] {
    return this.record.events.filter((e): e is SecondedEvent => e.kind === 'seconded').map((e) => e.vote);
  }

  /** Has the notice keyed `what` been told? */
  public told(what: string): boolean {
    return this.record.events.some((e) => e.kind === 'told' && e.what === what);
  }

  /**
   * ⭐⭐ Every event the clock has made due by `nowS` and not yet recorded
   * (D11, D15, D16), each stamped with its true time, in time order — and
   * the next moment anything will fall due. `counts` is each house's count
   * of the version on the floor, its ballots as they stand (null when no
   * version is on the floor); a count is moved to an earlier moment with
   * `HouseCount.at`.
   */
  public due(nowS: number, windows: FloorWindows, counts: ReadonlyMap<Stock, HouseCount> | null): BillDue {
    const state = this.stateAt(nowS, windows);
    if (state.enacted !== null || this.last('lapsed') !== null) return { events: [], nextS: null };
    if (state.onFloor === null) {
      // Nothing on the floor: the newest version's lapse, when it has come.
      if (state.pending !== null) return { events: [], nextS: state.pending.filedAtS + windows.secondLapseS };
      return { events: [{ kind: 'lapsed', atS: this.newest().filedAtS + windows.secondLapseS, how: 'unseconded' }], nextS: null };
    }
    const v = state.onFloor.version.version;
    let nextS: number | null = null;
    const soonest = (t: number | null): void => {
      if (t !== null && t > nowS && (nextS === null || t < nextS)) nextS = t;
    };
    // Each house's own chain — crossings, voids, its certification — up to now.
    const houseEvents: BillEvent[] = [];
    for (const house of STOCKS) {
      const count = counts?.get(house) ?? null;
      if (count === null) continue;
      const chain = this.houseChain(v, house, count, nowS, windows.certifyWindowS, state.onFloor.second.atS);
      houseEvents.push(...chain.events);
      soonest(chain.nextS);
    }
    houseEvents.sort((a, b) => a.atS - b.atS);

    // ⭐ The bill's own deadlines, walked in time order beside the houses'.
    const out: BillEvent[] = [];
    const certs = this.ofVersion('certified', v).map((c) => ({ house: c.house, atS: c.atS }));
    const veto = state.veto;
    const firstSecondS = this.firstSecondS();
    const billDeadline = (): BillEvent | null => {
      const sorted = [...certs].sort((a, b) => a.atS - b.atS);
      if (veto !== null) {
        // N2: all three certified → overridden, at the later of the veto and the third.
        if (sorted.length >= 3) return { kind: 'enacted', version: v, atS: Math.max(veto.atS, sorted[2]!.atS), how: 'overridden' };
        return null;
      }
      if (sorted.length >= 2) return { kind: 'enacted', version: v, atS: sorted[1]!.atS + windows.vetoWindowS, how: 'silence' };
      return { kind: 'lapsed', atS: firstSecondS + windows.floorLapseS, how: 'floor' };
    };
    for (const ev of houseEvents) {
      const before = billDeadline();
      if (before !== null && before.atS < ev.atS && before.atS <= nowS) {
        out.push(before);
        return { events: out, nextS: null };
      }
      out.push(ev);
      if (ev.kind === 'certified') certs.push({ house: ev.house, atS: ev.atS });
    }
    const last = billDeadline();
    if (last !== null && last.atS <= nowS) {
      out.push(last);
      return { events: out, nextS: null };
    }
    soonest(last?.atS ?? null);
    return { events: out, nextS };
  }

  /* ─────────────────────────── the record ─────────────────────────── */

  /**
   * One house's chain for version `v` (D15, N1): from where its record
   * stands, crossings and their decisions up to `nowS` — a crossing at the
   * count's next crossing, decided at its window's end (or a release
   * after it): certified if the count still carries then, else void and
   * the count read again from the moment after.
   */
  private houseChain(
    v: number,
    house: Stock,
    count: HouseCount,
    nowS: number,
    windowS: number,
    secondS: number,
  ): BillDue {
    const events: BillEvent[] = [];
    if (this.ofHouse('certified', v, house).length > 0) return { events, nextS: null };
    let crossing = this.openCrossing(v, house);
    const voided = this.ofHouse('voided', v, house).at(-1);
    let from = voided !== undefined ? voided.atS + 1 : secondS;
    for (let step = 0; step < MAX_STEPS; step++) {
      if (crossing !== null) {
        const hold = this.holdOf(v, house, crossing.atS);
        if (hold.held !== null) return { events, nextS: null };
        const deadline = this.deadlineOf(crossing.atS, hold.releasedAtS, windowS);
        if (deadline > nowS) return { events, nextS: deadline };
        const at = count.at(deadline);
        if (at.carries()) {
          const share = (w: number): number => (at.total > 0 ? Math.round((w / at.total) * 100) : 0);
          events.push({
            kind: 'certified',
            version: v,
            house,
            atS: deadline,
            by: 'itself',
            support: share(at.support),
            oppose: share(at.oppose),
          });
          return { events, nextS: null };
        }
        events.push({ kind: 'voided', version: v, house, atS: deadline });
        crossing = null;
        from = deadline + 1;
        continue;
      }
      const t = count.at(from).nextCrossingS();
      if (t === null) return { events, nextS: null };
      if (t > nowS) return { events, nextS: t };
      const crossed: CrossedEvent = { kind: 'crossed', version: v, house, atS: t };
      events.push(crossed);
      crossing = crossed;
    }
    throw new Error(`BillLedger: bill ${this.record.n}'s ${house} count crossed and voided ${MAX_STEPS} times in one reading`);
  }

  /** The window's end for a crossing at `crossedAtS`, or the release that came after it. */
  private deadlineOf(crossedAtS: number, releasedAtS: number | null, windowS: number): number {
    return Math.max(crossedAtS + windowS, releasedAtS ?? 0);
  }

  /** The latest crossing of `house`'s count of `v` not yet decided (no void after it), or null. */
  private openCrossing(v: number, house: Stock): CrossedEvent | null {
    const crossing = this.ofHouse('crossed', v, house).at(-1);
    if (crossing === undefined) return null;
    const voided = this.ofHouse('voided', v, house).at(-1);
    return voided !== undefined && voided.atS >= crossing.atS ? null : crossing;
  }

  /** Whether `house`'s count of `v` is held now (the latest hold or release since the crossing), and its last release. */
  private holdOf(v: number, house: Stock, sinceS: number): { held: HeldEvent | null; releasedAtS: number | null } {
    let held: HeldEvent | null = null;
    let releasedAtS: number | null = null;
    for (const e of this.record.events) {
      if ((e.kind !== 'held' && e.kind !== 'released') || e.version !== v || e.house !== house || e.atS < sinceS) continue;
      if (e.kind === 'held') held = e;
      else {
        held = null;
        releasedAtS = e.atS;
      }
    }
    return { held, releasedAtS };
  }

  /** When version `v` passed — its second house certified — or null. */
  private passedAt(v: number): number | null {
    const times = this.ofVersion('certified', v)
      .map((c) => c.atS)
      .sort((a, b) => a - b);
    return times[1] ?? null;
  }

  /** The version on the floor: the newest seconded one, with its second. */
  private onFloor(): { version: BillVersion; second: SecondedEvent } | null {
    let second: SecondedEvent | null = null;
    for (const e of this.record.events) {
      if (e.kind === 'seconded' && (second === null || e.version > second.version)) second = e;
    }
    if (second === null) return null;
    const version = this.record.versions.find((x) => x.version === second.version);
    if (version === undefined) throw new Error(`BillLedger: bill ${this.record.n} names version ${second.version}, which it does not have`);
    return { version, second };
  }

  /** The newest version seeking a second at `nowS` (newer than the one on the floor, not seconded, not lapsed). */
  private pendingAt(
    nowS: number,
    lapseS: number,
    onFloor: { version: BillVersion } | null,
  ): BillVersion | null {
    const newest = this.newest();
    const seconded = new Set(this.record.events.filter((e) => e.kind === 'seconded').map((e) => (e as SecondedEvent).version));
    const waiting = newest.version > (onFloor?.version.version ?? 0) && !seconded.has(newest.version) ? newest : null;
    return waiting !== null && nowS < waiting.filedAtS + lapseS ? waiting : null;
  }

  /** When the bill first went on the floor (its first second) — where a floor lapse counts from. */
  private firstSecondS(): number {
    const seconds = this.record.events.filter((e): e is SecondedEvent => e.kind === 'seconded').map((e) => e.atS);
    if (seconds.length === 0) throw new Error(`BillLedger: bill ${this.record.n} has never been on the floor`);
    return Math.min(...seconds);
  }

  private newest(): BillVersion {
    const newest = [...this.record.versions].sort((a, b) => b.version - a.version)[0];
    if (newest === undefined) throw new Error(`BillLedger: bill ${this.record.n} has no version`);
    return newest;
  }

  private last<K extends 'lapsed' | 'enacted'>(kind: K): Extract<BillEvent, { kind: K }> | null {
    const found = this.record.events.filter((e): e is Extract<BillEvent, { kind: K }> => e.kind === kind);
    return found.at(-1) ?? null;
  }

  private ofVersion<K extends 'certified' | 'vetoed'>(kind: K, v: number): Array<Extract<BillEvent, { kind: K }>> {
    return this.record.events.filter(
      (e): e is Extract<BillEvent, { kind: K }> => e.kind === kind && (e as { version: number }).version === v,
    );
  }

  private ofHouse<K extends 'crossed' | 'voided' | 'certified'>(
    kind: K,
    v: number,
    house: Stock,
  ): Array<Extract<BillEvent, { kind: K }>> {
    return this.record.events.filter(
      (e): e is Extract<BillEvent, { kind: K }> =>
        e.kind === kind && (e as { version: number }).version === v && (e as { house: Stock }).house === house,
    );
  }

  /** Is `e` an event this record knows? (One the stage function does not know throws — P3.) */
  private knows(e: { kind?: unknown }): boolean {
    return (
      e.kind === 'seconded' ||
      e.kind === 'crossed' ||
      e.kind === 'voided' ||
      e.kind === 'certified' ||
      e.kind === 'held' ||
      e.kind === 'released' ||
      e.kind === 'vetoed' ||
      e.kind === 'enacted' ||
      e.kind === 'lapsed' ||
      e.kind === 'told'
    );
  }
}

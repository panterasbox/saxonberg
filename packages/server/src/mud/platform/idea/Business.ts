/**
 * Business — an organization that **trades**: the economic face over the
 * org chart.
 *
 * **A Business is its own entity, not a property of a place** (the
 * governing decision). It is a dedicated `Idea` — NOT a mixin on the venue
 * `Location`. The Bar stays a dumb `Location` with zero employment data.
 * This is what lets a job span locations, a proprietor be absent, and (the
 * clincher) the business **outlive its proprietor** — the shipped
 * clipboard-passing succession lineage needs the business to be a standalone
 * entity with the proprietor as a replaceable edge.
 *
 * **The chart lives on {@link OrganizationMixin}**, which this composes:
 * positions, the roster, the proprietor edge and the holder transitions.
 * What stays here is what participation in the economy actually needs —
 * `banksAt`, `operatingLocations`, and the P&L account path. A registry is
 * an organization that does not trade; a newspaper is an organization that
 * trades *and* publishes. Only the second is a Business.
 *
 * The house **account keys on the Business's own path** (`getAccountPath`),
 * not the venue's — so order income and shift wages settle on one account
 * that survives a venue move. It is the organization path under another
 * name: an account is a fact about the trading face, and naming it
 * separately is what keeps a non-trading organization from implying one.
 *
 * Seeded as domain data (`/world/lounge/idea/business`) and warmed / made
 * enumerable via the bootstrap manifest; `EmploymentLogic` finds businesses
 * by the `BusinessMixin` marker (never a field on the room).
 *
 * The mixin is separated from the concrete class so a future non-`Idea`
 * host (a chain, a franchise) can compose it.
 */

import { Idea } from '../../lib/stuff/Idea';
import type { MixinConstructor, FieldMeta } from '../../lib/mixin';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { VetoResult } from '../../lib/errors';
import { TrackedApi } from '../../api/tracked';
import {
  OrganizationMixin,
  type Organization,
  type OrganizationFields,
} from '../../lib/employment/Organization';
import { ParLine, type ParLineData } from '../../lib/employment/ParLine';
import type { ContractRecord } from '../../lib/employment/ContractRecord';
import { PublisherMixin } from '../../lib/press/Publisher';
import { OnCallMixin, type OnCall } from '../../lib/employment/OnCall';
import { SEASONS, type ShiftEntry } from '../../lib/employment/Roster';
import { ShiftSchedule } from '../../lib/employment/ShiftSchedule';
import { DefaultCalendar } from '../../lib/time/DefaultCalendar';
import type { Season } from '../../lib/time/CelestialProfile';
import type { Container } from '../../lib/spatial/Container';
import type { ConsignmentShelf } from '../../lib/retail/ConsignmentShelf';

/**
 * The trading half of the surface — what a Business adds to the chart
 * (methods only, per the inter-stuff contract). The `operatingLocations` /
 * `banksAt` fields are public so the applier can reflect into them, but
 * they are NOT the contract surface.
 */
/**
 * The charters a Business may hold (economic bootstrap D19) — closed;
 * validated at the setter with `includes`. `bank`: may lend and present
 * paper at the reserve's window.
 */
export const CHARTERS = ['bank'] as const;
export type Charter = (typeof CHARTERS)[number];

/** A wage the house owed and could not pay (economic bootstrap D18). */
export interface PayrollArrear {
  workerKey: string;
  amountMinor: number;
  /** Game-time seconds it was refused. */
  at: number;
}

/**
 * ⭐ What a house's opening hours say from a moment on (one-clock W6) —
 * the clock app's place line. `always`: the hours cover the whole week, so
 * it is open around the clock (derived, never authored as a value);
 * `closes`/`opens`: the next change, `inS` GAME seconds from the moment.
 */
export type OpeningChange =
  | { kind: 'always' }
  | { kind: 'closes'; inS: number }
  | { kind: 'opens'; inS: number };

export interface BusinessTrade {
  /** The locations this Business operates in (templatePaths). */
  getOperatingLocations(): readonly string[];
  /** The account key for this Business — its own durable path. */
  setOperatingLocations(paths: readonly string[]): void;
  /**
   * ⭐ Is the house CLOSED (economic bootstrap D16)? Every principal who
   * could run it — the entity authority if a member, every member holder
   * — absent past the short clock, and no NPC on a position. Set by the
   * roster tick's estate pass; read by the counters (`closed`), the
   * account (outflows refused) and the roster. An NPC-run house never
   * closes (D23).
   */
  isClosed(): boolean;
  /** The roster tick's write of the closed sign — runtime state, never authored. */
  setClosed(value: boolean): void;
  /** The authored opening hours — the roster's window shape; empty when none are authored. */
  getOpeningHours(): readonly ShiftEntry[];
  /** The applier's setter: a malformed window is refused loudly. */
  setOpeningHours(value: unknown): void;
  /**
   * ⭐ The next change in this house's hours after `nowS` (game seconds) —
   * open around the clock, closing, or opening — or `null` when it has no
   * hours authored or none fall within the coming week. `season` is the
   * house's season, read only by a season-bound window (off without it).
   */
  openingChangeAfter(nowS: number, season?: Season): OpeningChange | null;
  getAccountPath(): string;
  /** The bank custodying the operating account ('' = it uses its ground's coffers). */
  getBanksAt(): string;
  /** The charters this business holds (`bank` — it may lend and present paper at the window). */
  getCharters(): readonly Charter[];
  /** Does it hold `charter`? */
  isChartered(charter: Charter): boolean;
  /**
   * The Treasury's opening advance this house is lent when its account
   * first opens (whole zorkmids), as its own row states it — 0 when the
   * row names none, and then it opens on nothing.
   */
  getOpeningAdvance(): number;
  /**
   * ⭐ Whether to ask for the opening advance now: true once, for a house its
   * row lends one, at its first roster pass since it stood up.
   */
  takeOpeningAsk(): boolean;
  /**
   * ⭐ The supply orders this house opens with (front-page D31), as its own
   * row states them — posted once, as the house, right after the Treasury
   * lends its opening advance; empty when the row names none.
   */
  getOpeningOrders(): readonly OpeningOrder[];
  /** The applier's setter: a malformed order is refused loudly. */
  setOpeningOrders(value: unknown): void;
  /**
   * ⭐ The counter this house SELLS from, and its room (front-page D31) —
   * the first operating location holding a consignment shelf, loaded on use
   * (a supplier across the sea nobody has visited is followed, never only
   * looked up). Null when it operates none.
   */
  supplyCounter(): Promise<SupplyCounter | null>;
  /**
   * ⭐ The most this house pays for `item` as its stock, minor units
   * (alpha-money W5): what its usual supplier asks, where it is a line the
   * house is short of. Null when it is no line of theirs, when there is enough
   * of it, and when the supplier sells none to price it by.
   */
  stockWorth(item: Stuff): Promise<number | null>;
  /** The wages it owes and could not pay (economic bootstrap D18), oldest first. */
  getPayrollArrears(): readonly PayrollArrear[];
  /** Record a wage it could not pay. */
  addPayrollArrear(arrear: PayrollArrear): void;
  /** What it owes one worker and since when (game seconds), or `null`. */
  arrearsOwedTo(workerKey: string): { amountMinor: number; oldestAtS: number } | null;
  /** Strike arrears that have since been paid (by worker, up to `amountMinor`). */
  settlePayrollArrears(workerKey: string, amountMinor: number): number;
  /** The par manifest — what the house keeps on hand, and from whom. */
  getParLines(): readonly ParLine[];
  /** Set (or replace, by category) one par line. */
  setParLine(line: ParLineData): void;
  /** Remove the par line for `category`; returns whether one was there. */
  removeParLine(category: string): boolean;
  /**
   * @hook A contract this business ISSUED has settled — the courier was
   * paid and the work is done.
   *
   * ⭐⭐ The framework tells the one party that cares, and names nobody
   * who might. A settled gig is a fact some trades act on — haulage
   * files a bill of lading, because a player who claims a haul gig and
   * delivers it must file the same paper `ship` at a counter does — and
   * the contract substrate has no business knowing which trades those
   * are. A subclass overrides; everyone else inherits the no-op.
   *
   * ⚠⚠ This replaced a GLOBAL BUS EVENT (`contract.settled`), which had
   * exactly one emitter and one subscriber and cost the kernel three
   * pieces of vocabulary to serve one pack: an `Events` entry, an event
   * interface shaped around that pack's fields, and an `emittableBy()`
   * policy left OPEN so anything could forge "a gig settled". A hook on
   * the issuer is narrower in every direction — only the issuer hears,
   * nothing can announce on its behalf, and the kernel learns no new
   * nouns.
   *
   * ⚠ Fire-and-forget by contract: the settle has already happened and
   * the money has already moved when this runs. A throwing override must
   * not unwind a completed contract, so the caller swallows and logs.
   */
  onContractSettled(record: ContractRecord): Promise<void>;
}

/**
 * One opening order (front-page D31): a par line's `category` and how many
 * `pieces` of what its supplier sells it in — *ale, one keg*.
 */
export interface OpeningOrder {
  category: string;
  pieces: number;
}

/** {@link BusinessTrade.supplyCounter}'s answer: a selling counter and the room it stands in. */
export interface SupplyCounter {
  room: Stuff & Container;
  counter: Stuff & Container & ConsignmentShelf;
}

/**
 * The whole Business surface: the chart it requires plus the trade it
 * adds. Split from {@link BusinessTrade} because the mixin class only
 * declares its own half — the chart half arrives on the base, which the
 * factory's constraint requires.
 */
export interface Business extends Organization, BusinessTrade, OnCall {}

/**
 * ⚠ The base must already carry {@link OrganizationMixin} — a Business is
 * an organization that trades, and there is no such thing as trade without
 * a chart. Stated as a **constraint on the base** rather than as a nested
 * `BusinessMixin extends OrganizationMixin(Base)`, which is the shipped
 * `MountableMixin`-requires-`Slotted` idiom: TypeScript loses an anonymous
 * mixin base's members through a nested generic factory, so nesting would
 * make `positions` and `getProprietor` invisible on every concrete
 * Business. Composition happens at the concrete class, where the whole
 * surface resolves — and applying this to a non-organization base is a
 * compile error rather than a convention.
 */
export function BusinessMixin<
  TBase extends MixinConstructor<Organization & OrganizationFields>,
>(Base: TBase) {
  class BusinessMixin extends Base implements BusinessTrade {
    /**
     * @hook See {@link BusinessTrade.onContractSettled}. The no-op
     * terminal, so a subclass can `super.onContractSettled(record)`
     * without ceremony (the `Stuff.onDestruct` precedent).
     */
    public async onContractSettled(_record: ContractRecord): Promise<void> {
      // Most businesses do not care that a gig they posted settled.
    }

    static _mixinName = 'BusinessMixin';

    static fieldMeta: FieldMeta = {
      // ⭐ Relations (the scan sweep): loading a house never loads its
      // rooms — the location graph attaches the house to them instead.
      operatingLocations: {
        persistent: true,
        authorable: true,
        authorPicker: 'Template',
        ref: 'identity:relation',
      },
      banksAt: { persistent: true, authorable: true, authorPicker: 'Template', clock: false }, // not a time — the bank's path
      parLines: { persistent: true, authorable: true },
      charter: { persistent: true, authorable: true },
      openingAdvance: { persistent: true, authorable: true, clock: false }, // not a time — whole zorkmids
      openingOrders: { persistent: true, authorable: true },
      payrollArrears: { persistent: true },
      openingHours: { persistent: true, authorable: true },
    };

    /**
     * ⭐ When the house is open to the public (one-clock W6; owner,
     * 2026-12-12) — an authored fact about the business, in the roster's
     * own window shape ({@link ShiftEntry}: weekdays, a half-open
     * `[start, end)` span of the game day's calendar hours, an optional
     * season) and read by the roster's own reader ({@link ShiftSchedule}),
     * so an evening window runs past midnight here exactly as a night turn
     * does there. ⚠ Not the roster: the roster says who is working, this
     * says when the door is open, and nothing derives one from the other.
     * Empty = no hours authored (the clock app says nothing of the place).
     * Hours that cover the whole week ARE "open around the clock" — there
     * is no special value for it.
     */
    public openingHours: ShiftEntry[] = [];

    public getOpeningHours(): readonly ShiftEntry[] {
      return this.openingHours.map((e) => ({ ...e }));
    }

    public setOpeningHours(value: unknown): void {
      const list = Array.isArray(value) ? value : [];
      this.openingHours = list.map((raw, i) => this.openingWindow(raw, i));
    }

    public openingChangeAfter(nowS: number, season?: Season): OpeningChange | null {
      const schedule = new ShiftSchedule(this.openingHours);
      if (schedule.isEmpty()) return null;
      const cal = DefaultCalendar.singleton();
      // A week and a day: long enough that hours covering every day run
      // unbroken past its end, which is what "around the clock" means.
      const horizonS = (cal.daysPerWeek + 1) * cal.hoursPerDay * 3600;
      // ⚠ A given season holds across the whole horizon: a change of season
      // inside the next week and a day is not seen (a known limit).
      const seasonAt = season === undefined ? undefined : (): Season => season;
      const first = schedule.windowsBetween(nowS, nowS + horizonS, seasonAt)[0];
      if (!first) return null;
      if (first.fromS > nowS) return { kind: 'opens', inS: first.fromS - nowS };
      if (first.toS >= nowS + horizonS) return { kind: 'always' };
      return { kind: 'closes', inS: first.toS - nowS };
    }

    /**
     * One authored opening window, checked: weekdays of the calendar's week,
     * two hours within the day, seasons from the celestial model's four. A
     * malformed window throws (the `setCharter` precedent) — an hours line
     * that silently covered nothing would read as a house that never opens.
     */
    private openingWindow(raw: unknown, index: number): ShiftEntry {
      const where = `Business.openingHours[${index}]`;
      const e = (raw ?? {}) as Partial<Record<keyof ShiftEntry, unknown>>;
      const week = DefaultCalendar.singleton().daysPerWeek;
      const hoursPerDay = DefaultCalendar.singleton().hoursPerDay;
      const days = Array.isArray(e.days) ? e.days : null;
      if (!days || days.length === 0 || !days.every((d) => Number.isInteger(d) && d >= 0 && d < week)) {
        throw new Error(`${where}.days: expected weekday indices 0–${week - 1}, got ${JSON.stringify(e.days)}`);
      }
      const hours = Array.isArray(e.hours) ? e.hours : null;
      if (
        !hours ||
        hours.length !== 2 ||
        !hours.every((h) => typeof h === 'number' && h >= 0 && h <= hoursPerDay) ||
        // The start is an hour of the day (24 is the next day's 0), and a
        // window that starts where it ends covers nothing (D17).
        (hours[0] as number) >= hoursPerDay ||
        hours[0] === hours[1]
      ) {
        throw new Error(
          `${where}.hours: expected [start, end) within 0–${hoursPerDay}, start before ${hoursPerDay} and not equal to end, got ${JSON.stringify(e.hours)}`,
        );
      }
      let season: Season[] | undefined;
      if (e.season !== undefined) {
        const list = Array.isArray(e.season) ? e.season : null;
        if (!list || !list.every((x) => SEASONS.includes(x as Season))) {
          throw new Error(`${where}.season: expected some of ${SEASONS.join(', ')}, got ${JSON.stringify(e.season)}`);
        }
        season = list as Season[];
      }
      return {
        days: days as number[],
        hours: [hours[0] as number, hours[1] as number],
        ...(season && season.length > 0 ? { season } : {}),
      };
    }

    /**
     * ⭐ The charters this business holds (economic bootstrap D19) — a
     * closed vocabulary, `bank` the only member: it may lend, take
     * deposits and present secured paper at the reserve's window. Only a
     * chartered lender's loans are recognized; an unlicensed in-world bank
     * that took deposits and promised returns would be a Ponzi by default
     * (the Ginko lesson). Every Business may be chartered; empty claims
     * nothing.
     */
    public charter: Charter[] = [];

    /** The applier's Phase-1 setter: an unknown charter is refused loudly, never read as `wild`. */
    public setCharter(value: unknown): void {
      const list = Array.isArray(value) ? value : [];
      for (const c of list) {
        if (!(CHARTERS as readonly unknown[]).includes(c)) {
          throw new Error(
            `Business.charter: '${String(c)}' is not a charter (expected one of ${CHARTERS.join(', ')})`,
          );
        }
      }
      this.charter = list as Charter[];
    }

    public getCharters(): readonly Charter[] {
      return [...this.charter];
    }

    /**
     * ⭐ The Treasury's OPENING ADVANCE to this house, in whole zorkmids
     * (money-sweep W10; owner, 2026-12-16: *"2 I want only going to dave's
     * bar … we'll talk about each one individually"*). A 0% loan the
     * Treasury lends once, when the house's account first opens with no
     * entries (Treasury Credit Act 3.2), repaid as a share of inflows like
     * any loan. **Per house, on its own row, by name** — never a global
     * dial and never a code allowlist: each house that gets one is a
     * decision somebody can point at. 0 (the default) = none; the house
     * opens on nothing.
     */
    public openingAdvance = 0;

    public getOpeningAdvance(): number {
      return this.openingAdvance;
    }

    /** The applier's Phase-1 setter: a negative or non-numeric advance is refused loudly. */
    public setOpeningAdvance(value: unknown): void {
      const n = Number(value ?? 0);
      if (!Number.isInteger(n) || n < 0) {
        throw new Error(`Business.openingAdvance: '${String(value)}' is not a whole number of zorkmids`);
      }
      this.openingAdvance = n;
    }

    /** The opening advance has been asked for since this house stood up — never saved. */
    private openingAsked = false;

    public takeOpeningAsk(): boolean {
      if (this.openingAsked || this.openingAdvance <= 0) return false;
      this.openingAsked = true;
      return true;
    }

    /**
     * ⭐ The orders this house opens with (front-page D31; owner, 2026-12-23
     * G1: *"its all just staged content"*): beside `openingAdvance`, and
     * posted with it — once, when the Treasury lends the advance, as the
     * house, each one a supply bounty for `pieces` of its par line's
     * category at the supplier's posted price. The house's
     * opening stock is short by exactly these, so its keeper's first beat
     * finds them already on the board. Empty (the default) = none.
     */
    public openingOrders: OpeningOrder[] = [];

    public getOpeningOrders(): readonly OpeningOrder[] {
      return this.openingOrders.map((o) => ({ ...o }));
    }

    public setOpeningOrders(value: unknown): void {
      const list = Array.isArray(value) ? value : [];
      this.openingOrders = list.map((raw, i) => {
        const o = (raw ?? {}) as Partial<Record<keyof OpeningOrder, unknown>>;
        const category = typeof o.category === 'string' ? o.category.trim() : '';
        const pieces = Number(o.pieces);
        if (category === '' || !Number.isInteger(pieces) || pieces < 1) {
          throw new Error(
            `Business.openingOrders[${i}]: expected { category, pieces ≥ 1 }, got ${JSON.stringify(raw)}`,
          );
        }
        return { category, pieces };
      });
    }

    public async supplyCounter(): Promise<SupplyCounter | null> {
      const { MixinApi } = await import('../../api/mixin');
      const { StuffApi } = await import('../../api/stuff');
      const { NavigationApi } = await import('../../api/navigation');
      for (const locPath of this.operatingLocations) {
        // ⚠ Only a PLACE is loaded by its path — the location graph says
        // which paths are places. An operating location may name the counter
        // itself (`…/thing/stock`), and a singleton read of a thing whose room
        // is not loaded would mint a stray counter; the room loads its own as
        // a prop. `singleton` IS the get-or-create: its first act is the index
        // read.
        const loc = (await NavigationApi.node(locPath).catch(() => null))
          ? await StuffApi.singleton(locPath).catch(() => null)
          : StuffApi.findByTemplatePath(locPath);
        if (!loc || !MixinApi.isContainer(loc)) continue;
        for (const c of loc.getContents() as Stuff[]) {
          if (MixinApi.isConsignmentShelf(c) && MixinApi.isContainer(c)) {
            return { room: loc, counter: c as Stuff & Container & ConsignmentShelf };
          }
        }
      }
      return null;
    }

    public async stockWorth(item: Stuff): Promise<number | null> {
      const { MixinApi } = await import('../../api/mixin');
      const { StuffApi } = await import('../../api/stuff');
      const { CategoryMeasure } = await import('../../lib/employment/CategoryMeasure');
      const { default: Stock } = await import('../../lib/retail/Stock');
      const supplierOf = async (path: string): Promise<SupplyCounter['counter'] | null> => {
        const house = path === '' ? null : await StuffApi.singleton<Stuff>(path).catch(() => null); // @quiet a supplier that cannot stand sells nothing
        return house && MixinApi.isBusiness(house) ? ((await house.supplyCounter())?.counter ?? null) : null;
      };
      const places = this.operatingLocations.flatMap((p) => StuffApi.findByTemplatePath<Stuff>(p) ?? []);
      for (const counter of places) {
        if (!(counter instanceof Stock)) continue;
        const key = counter.lineKeyFor(item);
        const line = counter.shortSuppliedLines().find((l) => l.itemTemplatePath === key);
        const sells = line ? await supplierOf(line.supplier) : null;
        const ask = sells && MixinApi.isPricedOffer(sells) ? sells.priceFor(key) : null;
        if (ask !== null) return ask * (MixinApi.isStackable(item) ? item.getQuantity() : 1);
      }
      // ⭐ Counted over the house's own rooms, wherever the one buying stands.
      const goods = new Set<Stuff>();
      const count = (holder: Stuff): void => {
        if (!MixinApi.isContainer(holder)) return;
        for (const inside of holder.getContents() as Stuff[]) {
          if (goods.has(inside)) continue;
          goods.add(inside);
          count(inside);
        }
      };
      for (const place of places) count((MixinApi.isContainable(place) ? place.getContainer() : null) ?? place);
      for (const line of this.getParLines()) {
        const holds = CategoryMeasure.contribution(item, line.category, line.unit);
        if (holds <= 0) continue;
        let there = 0;
        for (const good of goods) there += CategoryMeasure.contribution(good, line.category, line.unit);
        const piece = there < line.level ? (await supplierOf(line.supplier))?.pieceFor(line) : null;
        if (piece && piece.holds > 0) return Math.floor((piece.priceMinor / piece.holds) * holds);
      }
      return null;
    }

    public isChartered(charter: Charter): boolean {
      return this.charter.includes(charter);
    }

    /**
     * The wages this house owes and could not pay (economic bootstrap
     * D18): the worker is the creditor BY NAME — no account goes negative
     * without one. Paid first at the next settlement, any path.
     */
    public payrollArrears: PayrollArrear[] = [];

    public getPayrollArrears(): readonly PayrollArrear[] {
      return [...this.payrollArrears];
    }

    public addPayrollArrear(arrear: PayrollArrear): void {
      this.payrollArrears = [...this.payrollArrears, { ...arrear }];
    }

    /**
     * What this house owes ONE worker, and since when — the sum of their
     * arrears and the oldest refusal's instant (game seconds), or `null`
     * when nothing stands on the book for them. The read the unpaid hand
     * decides on (sugar D10).
     */
    public arrearsOwedTo(
      workerKey: string,
    ): { amountMinor: number; oldestAtS: number } | null {
      let amountMinor = 0;
      let oldestAtS = Infinity;
      for (const a of this.payrollArrears) {
        if (a.workerKey !== workerKey) continue;
        amountMinor += a.amountMinor;
        oldestAtS = Math.min(oldestAtS, a.at);
      }
      return amountMinor > 0 ? { amountMinor, oldestAtS } : null;
    }

    public settlePayrollArrears(workerKey: string, amountMinor: number): number {
      let left = amountMinor;
      const keep: PayrollArrear[] = [];
      let paid = 0;
      for (const a of this.payrollArrears) {
        if (a.workerKey !== workerKey || left <= 0) {
          keep.push(a);
          continue;
        }
        const take = Math.min(a.amountMinor, left);
        left -= take;
        paid += take;
        if (take < a.amountMinor) keep.push({ ...a, amountMinor: a.amountMinor - take });
      }
      this.payrollArrears = keep;
      return paid;
    }

    /**
     * Locations this Business operates in (templatePaths).
     */
    public operatingLocations: string[] = [];

    /**
     * The bank branch (templatePath) custodying this business's operating
     * account — **where the business banks is an authored fact about the
     * business** (a term of its arrangement: the branch's Terms price its
     * fees, and fees route a royalty to that bank's corpo), never a code
     * default. Empty = not authored — the business cannot open an
     * operating account (an authoring error, refused loudly at
     * `EmploymentApi.operatingAccountOf`).
     */
    public banksAt: string = '';

    /**
     * The **par manifest**: the levels of each category of goods the
     * house keeps, and the supplier each is bought from. Policy is the
     * owner's, so it lives here and not on the shelf; what is on hand
     * against it is derived on read (`EmploymentApi.stockSheetFor`),
     * never stored. Edited by `house par`; read by `house stock` and the
     * keeper's `restocks` brain alike.
     */
    public parLines: ParLineData[] = [];

    public getParLines(): readonly ParLine[] {
      return this.parLines.map((l) => ParLine.fromData(l));
    }

    public setParLine(line: ParLineData): void {
      const next = ParLine.fromData(line).serialize();
      const at = this.parLines.findIndex((l) => l.category === next.category);
      if (at >= 0) this.parLines[at] = next;
      else this.parLines.push(next);
    }

    public removeParLine(category: string): boolean {
      const before = this.parLines.length;
      this.parLines = this.parLines.filter((l) => l.category !== category);
      return this.parLines.length !== before;
    }

    public getBanksAt(): string {
      return this.banksAt;
    }

    public getOperatingLocations(): readonly string[] {
      return [...this.operatingLocations];
    }

    /** The closed sign (runtime; the roster tick's estate pass writes it). */
    private closed = false;

    public isClosed(): boolean {
      return this.closed;
    }

    public setClosed(value: boolean): void {
      this.closed = value;
    }

    /** Point the house at what it operates — a minted stall's counter at rent, nothing at give-up. */
    public setOperatingLocations(paths: readonly string[]): void {
      this.operatingLocations = [...paths];
      TrackedApi.touch(this as unknown as Stuff);
    }

    public getAccountPath(): string {
      // ⭐ The IDENTITY path (economic bootstrap D15): a content row's is
      // its template path; a minted business — a player's rented stall,
      // cloned from one seed with `asIdentityPath` — carries its own, so
      // two players' stalls never share an account (the shared-account
      // regression, the other way round).
      return (this as unknown as Stuff).getIdentityPath() ?? '';
    }
  }
  return BusinessMixin;
}

/**
 * BusinessEntity — the concrete seeded entity at `/world/lounge/idea/business`.
 * A singleton-style domain `Idea` (warmed + made enumerable by the
 * bootstrap manifest); refuses ordinary destruct. Exported as the module
 * **default** so `class: /platform/idea/Business` resolves it (the `Bank`→`BankCounter`
 * convention: the surface interface + the mixin share the concept name, the
 * concrete class has its own — keeps the interface from merging with the
 * class into a recursive base type).
 */
class BusinessEntity extends PublisherMixin(
  BusinessMixin(
    OrganizationMixin(
      OnCallMixin(Idea),
    ),
  ),
) {
  /** Singleton refusal (mirrors the catalogue singletons). */
  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        'Business is a seeded domain singleton and cannot be destructed; ' +
        'use forceDestruct (admin-gated) if you really mean it',
    };
  }
}

export default BusinessEntity;

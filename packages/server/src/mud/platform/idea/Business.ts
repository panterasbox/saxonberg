/**
 * Business — an organization that **trades**: the economic face over the
 * org chart.
 *
 * **A Business is its own entity, not a property of a place** (the
 * governing decision). It is a dedicated `Idea` — NOT a mixin on the venue
 * `Location`. The Bar stays a dumb `Location` with zero employment data.
 * This is what lets a job span locations, a proprietor be absent, and (the
 * clincher) the business **outlive its proprietor** — the shipped
 * Dave→Augie→Mara succession lineage needs the business to be a standalone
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
import {
  OrganizationMixin,
  type Organization,
  type OrganizationFields,
} from '../../lib/employment/Organization';
import { ParLine, type ParLineData } from '../../lib/employment/ParLine';
import type { ContractRecord } from '../../lib/employment/ContractRecord';
import { PublisherMixin } from '../../lib/press/Publisher';
import { OnCallMixin, type OnCall } from '../../lib/employment/OnCall';
import { HouseNeeds } from '../../lib/employment/HouseNeeds';
import Stock from '../../lib/retail/Stock';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import { EmploymentApi } from '../../api/employment';
import { TemplateApi } from '../../api/template';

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

export interface BusinessTrade {
  /** The locations this Business operates in (templatePaths). */
  getOperatingLocations(): readonly string[];
  /** The account key for this Business — its own durable path. */
  setOperatingLocations(paths: readonly string[]): void;
  /**
   * How many times this house has re-pointed what it operates — the
   * employment index's change signal (the scan sweep: the index is kept
   * on write, and a miss is an answer, never a rescan).
   */
  getOperatingRevision(): number;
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
  getAccountPath(): string;
  /** The bank branch custodying the operating account ('' = unauthored). */
  getBanksAt(): string;
  /** ⭐ `'out'` when this house's hands leave the narrative off shift; `null` — they stay where they are. */
  getOffShift(): 'out' | null;
  /** The charters this business holds (`bank` — it may lend and present paper at the window). */
  getCharters(): readonly Charter[];
  /** Does it hold `charter`? */
  isChartered(charter: Charter): boolean;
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
  /**
   * ⭐ What this house most needs now (front-page-sources D23): its
   * largest opening (none while it is closed — a closed house is not
   * hiring) and the deepest-short line its LIVE counters buy. When none of
   * its counters is live the buying half is carried from `previous` —
   * stock cannot have moved while its counter was not there. A need that
   * stays the top one keeps its `…SinceS`; a new top need starts at
   * `nowS`.
   *
   * ⭐ Every *what* is a name a stranger can read, or the need is not filed
   * (front-page-sources D27a): a seat by its `noun` (its keyword form's
   * hyphens read as spaces — `communications-director` is *communications
   * director*), else its `label`; a bought line by its good's row
   * (`TemplateApi.presentationOf`, read by path) — the deepest-short line
   * that HAS a name, each unnamed one logged and passed over.
   */
  needs(previous: HouseNeeds | null, nowS: number): Promise<HouseNeeds>;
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
      banksAt: { persistent: true, authorable: true, authorPicker: 'Template' },
      parLines: { persistent: true, authorable: true },
      offShift: { persistent: true, authorable: true },
      charter: { persistent: true, authorable: true },
      payrollArrears: { persistent: true },
    };

    /**
     * ⭐⭐ **Whether this house's hands leave the narrative off shift**
     * (persistence-model D15). `out`: a hand off shift and called nowhere
     * (no visit window of its own open) is out of the narrative — null,
     * never a room meaning "nowhere" — and comes back through the station's
     * door when a shift starts or a visit opens. Empty: the engine moves
     * nobody, as for every house that never said.
     *
     * A field on the BUSINESS, not config on each person's row: presence
     * follows employment, so the fact belongs to the employer.
     */
    public offShift: string = '';

    /** See {@link Business.getOffShift}. */
    public getOffShift(): 'out' | null {
      return this.offShift === 'out' ? 'out' : null;
    }

    /** The applier's setter: `out`, or nothing. */
    public setOffShift(value: unknown): void {
      if (value === null || value === undefined || value === '') {
        this.offShift = '';
        return;
      }
      if (value !== 'out') throw new Error(`Business.offShift: 'out' or nothing (got ${JSON.stringify(value)})`);
      this.offShift = 'out';
    }

    /**
     * ⭐ The charters this business holds (economic bootstrap D19) — a
     * closed vocabulary, `bank` the only member: it may lend, take
     * deposits and present secured paper at the reserve's window. Only a
     * chartered lender's loans are recognised; an unlicensed in-world bank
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
      this.operatingRevision += 1;
    }

    private operatingRevision = 0;

    public getOperatingRevision(): number {
      return this.operatingRevision;
    }

    /** See {@link BusinessTrade.needs}. */
    public async needs(previous: HouseNeeds | null, nowS: number): Promise<HouseNeeds> {
      let hiringOpen = 0;
      let hiringWhat = '';
      if (!this.isClosed()) {
        for (const opening of (this as unknown as Organization).openings()) {
          if (opening.open <= hiringOpen) continue;
          // A seat's `noun` is a keyword (one token, so hyphened); the row
          // reads it as words. Its `label` is prose already. Neither is the key.
          const what = (opening.position.noun ?? '').replace(/-+/g, ' ').trim() || opening.position.label.trim();
          if (what === '') continue;
          hiringOpen = opening.open;
          hiringWhat = what;
        }
      }
      const hiringSinceS =
        hiringOpen > 0 && previous !== null && previous.hiringOpen > 0 && previous.hiringWhat === hiringWhat
          ? previous.hiringSinceS
          : nowS;

      const counters = this.liveCounters();
      let buyingShort = 0;
      let buyingWhat = '';
      let buyingSinceS = 0;
      if (counters.length === 0) {
        buyingShort = previous?.buyingShort ?? 0;
        buyingWhat = previous?.buyingWhat ?? '';
        buyingSinceS = previous?.buyingSinceS ?? 0;
      } else {
        const short = counters
          .flatMap((counter) => counter.buyingNeeds())
          .sort((a, b) => b.shortPerMille - a.shortPerMille);
        for (const need of short) {
          const name = await TemplateApi.presentationOf(need.kind);
          if (name === null) {
            console.warn(`Business: a bought line '${need.kind}' names no row — not filed as a need`);
            continue;
          }
          buyingShort = need.shortPerMille;
          buyingWhat = name.bare();
          break;
        }
        buyingSinceS =
          buyingShort > 0 && previous !== null && previous.buyingShort > 0 && previous.buyingWhat === buyingWhat
            ? previous.buyingSinceS
            : nowS;
      }

      return new HouseNeeds({
        label: EmploymentApi.organizationLabel(this as unknown as Stuff & Business),
        hiringOpen,
        hiringWhat,
        hiringSinceS,
        buyingShort,
        buyingWhat,
        buyingSinceS,
      });
    }

    /**
     * The counters this house operates that are live now — an operating
     * location that IS a counter, or a counter standing in a live room it
     * operates. Never loads anything (stock state lives only on a live
     * counter; a cold one is carried, D23).
     */
    private liveCounters(): Stock[] {
      const out = new Set<Stock>();
      for (const path of this.operatingLocations) {
        const live = StuffApi.findByTemplatePath(path);
        if (live instanceof Stock) {
          out.add(live);
          continue;
        }
        if (live && MixinApi.isContainer(live)) {
          for (const fixture of live.getContents()) {
            if (fixture instanceof Stock) out.add(fixture);
          }
        }
      }
      return [...out];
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
class BusinessEntity extends BusinessMixin(
  OnCallMixin(PublisherMixin(OrganizationMixin(Idea))),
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

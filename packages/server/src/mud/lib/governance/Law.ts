/**
 * Law — a `law` document read as PROVISIONS: the parameters it sets, the
 * awards it pays, the tropes it schedules, the counting methods it defines,
 * the weights it gives the clauses code binds to it (standing plan N1) and
 * the norms a holder's house rules state (sanitation D143).
 *
 * ⭐ THE LAW IS THE RECORD OF TRUTH for a legal number (`law.yaml`): the
 * settings row is its projection (`AppApi.projectLaw`), `config` refuses a
 * key a law sets (`set-by-law`), and every other number the standing build
 * reads — an award's amount, a trope's cap, a house's method — is read from
 * here through `LawCatalogue`, never from a settings twin.
 *
 * Module category: the "Named value-object / vocabulary / registry" home —
 * one concept (the law read as provisions) and the value classes its
 * provisions are read into. Built only by `LawCatalogue.parse`; accessors
 * only, no setters, no persistence, no statics (`lint:lib-statics`).
 *
 * A provision's CITATION is `<leaf>/<id>` (`standing-act/S.1`): the leaf is
 * the law document's own name, unique across the laws root however deep it
 * sits, and an id is never reused.
 */

import type { SoilBand } from '../cleanliness/Soilable';

/** How often a scheduled trope pays its chooser (standing-mint Part 14). */
export type TropePays = 'every' | 'once' | 'once-per-other';

/**
 * The three ways a scheduled trope may pay: `every` match (to the caps),
 * `once` per account ever, or `once-per-other` counterparty.
 */
export const TROPE_PAYS: readonly TropePays[] = ['every', 'once', 'once-per-other'] as const;

/**
 * How a house counts a vote — what `HouseCount` can compute (standing plan
 * D35): by standing alone, by standing AND by head (the double majority),
 * or by head alone.
 */
export type CountingKind = 'standing' | 'double-majority' | 'heads';

/** The counting methods a law may define (D35 — what the count can compute). */
export const COUNTING_KINDS: readonly CountingKind[] = ['standing', 'double-majority', 'heads'] as const;

/**
 * How far a delegated dial may move: two numbers, low then high, or the two
 * ends of an ordered vocabulary (`[close, far]`).
 */
export type LawRange = readonly [number, number] | readonly [string, string];

/**
 * How a parent bounds a place's own value of a legal parameter (paths D13;
 * legal-code-slate § Settings by path, 3): `tighten-only` — a place may go
 * no higher than the value in force above it (a custody limit, a hold cap);
 * `range` — anywhere inside the clause's own `range`; `free` — any value.
 * A parameter that declares none has one value for the whole realm.
 */
export type LawLocal = 'tighten-only' | 'range' | 'free';

/** The three bounds a law clause may declare for a local value. */
export const LAW_LOCALS: readonly LawLocal[] = ['tighten-only', 'range', 'free'] as const;

/** Where a provision sits: its law and its id. */
export interface ProvisionRef {
  /** `<leaf>/<id>` — `standing-act/S.1`. */
  citation: string;
  /** The provision's own id — `S.1`. */
  provision: string;
  /** The law's title — `The Standing Act`. */
  title: string;
  /** The law's version when it was read — `v1`. */
  version: string;
  /** The provision's own text, as written (its `{placeholders}` unfilled). */
  text: string;
}

/**
 * One legal parameter: a key the law sets, its value, and — when the law
 * delegates the dial (`setBy`, `range`) — who may move it and how far.
 */
export class LawParameter {
  constructor(
    private readonly _key: string,
    private readonly _value: unknown,
    private readonly _setting: string,
    private readonly _ref: ProvisionRef,
    private readonly _setBy: string | null,
    private readonly _range: LawRange | null,
    private readonly _local: LawLocal | null = null,
  ) {}

  /** The settings key — `labor.bucketSeconds`. */
  getKey(): string {
    return this._key;
  }

  /** The value as the law writes it (`600`, `247 K`, a map, a list). */
  getValue(): unknown {
    return this._value;
  }

  /**
   * The value as the settings row holds it: a number or word as written, a
   * quantity written with its unit (`247 K`, `55°`) as its magnitude, a list
   * or map as JSON.
   */
  getSetting(): string {
    return this._setting;
  }

  /** `<leaf>/<id>` of the provision that sets it. */
  getCitation(): string {
    return this._ref.citation;
  }

  /** The provision's reference (law title, id, version, text). */
  getRef(): ProvisionRef {
    return this._ref;
  }

  /** The provision's id — `S.1`. */
  getProvision(): string {
    return this._ref.provision;
  }

  /** The title of the law that sets it — `The Standing Act`. */
  getTitle(): string {
    return this._ref.title;
  }

  /** The law's version the value was read from. */
  getVersion(): string {
    return this._ref.version;
  }

  /**
   * Who the law delegates the dial to (`the Prime Minister`), or null — a
   * parameter with no `setBy` changes only by a new version of the law.
   */
  getSetBy(): string | null {
    return this._setBy;
  }

  /** Is the dial delegated to a seat (`setBy`)? */
  isDelegated(): boolean {
    return this._setBy !== null;
  }

  /** The range a delegated seat may move it within, or null. */
  getRange(): LawRange | null {
    return this._range;
  }

  /**
   * ⭐ May a place hold its own value, and how is it bounded (paths D13)?
   * `null` — the realm's value is the only one. With `range`, the clause's
   * own `range` bounds a place as it bounds the seat's dial.
   */
  getLocal(): LawLocal | null {
    return this._local;
  }
}

/**
 * One award clause: a recorded fact (`trigger`) that pays an amount of
 * standing by law — a milestone, membership, moderation pay, the merit
 * award (standing plan D12–D15).
 */
export class AwardClause {
  constructor(
    private readonly _ref: ProvisionRef,
    private readonly _trigger: string,
    private readonly _chamber: string,
    private readonly _amount: number | null,
    private readonly _cap: number | null,
    private readonly _once: boolean,
    private readonly _fades: boolean,
    private readonly _at: string | null,
    private readonly _place: string | null,
    private readonly _bodies: readonly string[],
    private readonly _pledgedBy: string | null,
    private readonly _ceiling: number | null,
  ) {}

  /** `<leaf>/<id>` of the provision. */
  getCitation(): string {
    return this._ref.citation;
  }

  /** The provision's reference (law title, id, version, text). */
  getRef(): ProvisionRef {
    return this._ref;
  }

  /** The fact that pays — `first-arrival`, `first-walk`, `report-resolved`, `merit`. */
  getTrigger(): string {
    return this._trigger;
  }

  /** The chamber it pays in — `play` or `make`. */
  getChamber(): string {
    return this._chamber;
  }

  /** The amount per fact, or null where the award names its own (the merit award). */
  getAmount(): number | null {
    return this._amount;
  }

  /** At most this much a week under this clause, or null. */
  getCap(): number | null {
    return this._cap;
  }

  /** Does it pay once per account, ever? */
  isOnce(): boolean {
    return this._once;
  }

  /** Does what it pays fade at the half-life? (Membership never does.) */
  fades(): boolean {
    return this._fades;
  }

  /** The path prefix the fact must be at (a milestone's place), or null. */
  getAt(): string | null {
    return this._at;
  }

  /** The place's name, as the line and its receipt say it — `Dave's Bar`. */
  getPlace(): string | null {
    return this._place;
  }

  /** The organizations whose seats earn it (moderation pay), or none. */
  getBodies(): readonly string[] {
    return this._bodies;
  }

  /** The body whose pledge it is before it mints (`/compact/executive`), or null. */
  getPledgedBy(): string | null {
    return this._pledgedBy;
  }

  /** The most that body may have pledged and unminted at once, or null. */
  getCeiling(): number | null {
    return this._ceiling;
  }
}

/**
 * One Schedule C entry: a trope the law pays its chooser for (or records a
 * debt against), naming the role, how often, the amount and the weekly cap
 * (standing-mint Part 14 — the write lives in law, never on the trope row).
 */
export class ScheduleEntry {
  constructor(
    private readonly _ref: ProvisionRef,
    private readonly _trope: string,
    private readonly _roster: string,
    private readonly _role: string,
    private readonly _pays: TropePays,
    private readonly _amount: number,
    private readonly _cap: number | null,
    private readonly _debt: boolean,
    private readonly _version: string | null,
  ) {}

  /** `<leaf>/<id>` of the entry. */
  getCitation(): string {
    return this._ref.citation;
  }

  /** The provision's reference (law title, id, version, text). */
  getRef(): ProvisionRef {
    return this._ref;
  }

  /** The trope's key — `the-word-kept`. */
  getTrope(): string {
    return this._trope;
  }

  /** The roster the trope ships in — `morality-commons`. */
  getRoster(): string {
    return this._roster;
  }

  /** The cast role whose filler it pays (or charges). */
  getRole(): string {
    return this._role;
  }

  /** How often it pays. */
  getPays(): TropePays {
    return this._pays;
  }

  /** The amount per match (a debt's size, for a debt). */
  getAmount(): number {
    return this._amount;
  }

  /** At most this much a week under this entry, or null. */
  getCap(): number | null {
    return this._cap;
  }

  /** Does it record a debt rather than pay? */
  isDebt(): boolean {
    return this._debt;
  }

  /** The trope version the schedule adopted (its digest), or null while none is pinned. */
  getVersion(): string | null {
    return this._version;
  }
}

/**
 * A counting method a house cites (`counts: votes-act/4.1`): its kind, and
 * the settings keys its numbers live under (D35).
 */
export class CountingMethod {
  constructor(
    private readonly _ref: ProvisionRef,
    private readonly _kind: CountingKind,
    private readonly _headFloor: string | null,
    private readonly _delegationCap: string | null,
  ) {}

  /** `<leaf>/<id>` of the provision that defines it. */
  getCitation(): string {
    return this._ref.citation;
  }

  /** The provision's reference (law title, id, version, text). */
  getRef(): ProvisionRef {
    return this._ref;
  }

  /** How it counts. */
  getKind(): CountingKind {
    return this._kind;
  }

  /** The key of the standing a head needs (a head-counting method), or null. */
  getHeadFloor(): string | null {
    return this._headFloor;
  }

  /** The key of the delegation cap (a share of the house's standing), or null. */
  getDelegationCap(): string | null {
    return this._delegationCap;
  }
}

/** What a house rule may say of shoes: they come off at the door, or stay on. */
export const FOOTWEAR_RULES = ['off', 'required'] as const;
export type FootwearRule = (typeof FOOTWEAR_RULES)[number];

/** The things a house rule may expect of a place, each decided on its own. */
export const NORM_DIMENSIONS = ['upkeep', 'staffWash', 'footwear'] as const;
export type NormDimension = (typeof NORM_DIMENSIONS)[number];

/** What one clause expects, on the dimensions it names. */
export interface NormExpectations {
  readonly upkeep?: SoilBand;
  readonly staffWash?: boolean;
  readonly footwear?: FootwearRule;
}

/**
 * ⭐ A NORM — what a holder's house rule expects of the people who use a
 * place it covers (sanitation D143; requirements pattern 2): the worst
 * soil band a user may leave it in (`upkeep`), whether the staff of a
 * Business operating there wash (`staffWash`), and whether shoes come off at
 * the door or stay on (`footwear`). Read from a provision's `norm:` block on
 * a proprietary instrument whose `enforcement` is `norm`.
 *
 * ⭐⭐ Never a refusal: the commons beats read it (`soil`, `tidy`,
 * `entered-shod`, `entered-unshod`), so the same unflushed bowl is a trope in
 * the lounge and nothing in the Sump, and a guest in muddy boots walks in.
 * `at` is where it applies — the instrument's whole extent when the
 * provision names no place.
 */
export class NormClause {
  constructor(
    private readonly _ref: ProvisionRef,
    private readonly _expects: NormExpectations,
    private readonly _at: string,
  ) {}

  /** `<leaf>/<id>` of the provision. */
  getCitation(): string {
    return this._ref.citation;
  }

  /** The provision's reference (law title, id, version, text). */
  getRef(): ProvisionRef {
    return this._ref;
  }

  /** The worst band a user may leave it in, or null when this clause says nothing of it. */
  getUpkeep(): SoilBand | null {
    return this._expects.upkeep ?? null;
  }

  /** Whether staff wash, or null when this clause says nothing of it. */
  getStaffWash(): boolean | null {
    return this._expects.staffWash ?? null;
  }

  /** Shoes off here, or on, or null when this clause says nothing of them. */
  getFootwear(): FootwearRule | null {
    return this._expects.footwear ?? null;
  }

  /** The dimensions it speaks to. */
  dimensions(): NormDimension[] {
    return NORM_DIMENSIONS.filter((d) => this._expects[d] !== undefined);
  }

  /** The same clause saying only these of the things it says. */
  only(dimensions: readonly NormDimension[]): NormClause {
    const kept = Object.fromEntries(Object.entries(this._expects).filter(([d]) => dimensions.includes(d as NormDimension)));
    return new NormClause(this._ref, kept, this._at);
  }

  /** The path it covers, and everything under it. */
  getAt(): string {
    return this._at;
  }
}

/** A clause weight: the provision a code binding cites, and its weight. */
export interface ClauseWeight {
  citation: string;
  weight: number;
}

/**
 * Law — one `law` document read as provisions. Its parameters are only
 * those it SETS: a provision whose code does not exist yet (`state:
 * uncodified…`), a value the law leaves open (`null`), and every provision
 * of a model or repealed instrument set nothing.
 */
/**
 * ⭐ One numbered line of a law AS IT READS (cms D21) — an article or a
 * provision: its number, its text, and the provisions under it in their own
 * order. A repealed provision keeps its number and is marked; its stored
 * text stays in the document and is not carried here, so nothing prints it
 * as if in force. The reading form only — no typed clause rides it.
 */
export interface LawLine {
  /** The number — `I`, `0.1`, `6.1`; never reused. */
  readonly id: string;
  /** An article's heading; absent on a provision. */
  readonly title?: string;
  /** The text in force; '' for a repealed provision and an article with none. */
  readonly text: string;
  /** The provision is repealed — it keeps its number. */
  readonly repealed: boolean;
  /** What sits under it, in the document's order. */
  readonly provisions: readonly LawLine[];
}

export class Law {
  constructor(
    private readonly _path: string,
    private readonly _title: string,
    private readonly _status: string,
    private readonly _version: string,
    private readonly _parameters: readonly LawParameter[],
    private readonly _awards: readonly AwardClause[],
    private readonly _schedule: readonly ScheduleEntry[],
    private readonly _methods: readonly CountingMethod[],
    private readonly _weights: readonly ClauseWeight[],
    private readonly _articles: readonly LawLine[] = [],
    private readonly _norms: readonly NormClause[] = [],
  ) {}

  /** The document's path — `/compact/law/standing-act`. */
  getPath(): string {
    return this._path;
  }

  /** The citation key — the path's leaf (`standing-act`). */
  getLeaf(): string {
    return this._path.slice(this._path.lastIndexOf('/') + 1);
  }

  /** The instrument's title — `The Standing Act`. */
  getTitle(): string {
    return this._title;
  }

  /** draft · in-force · model · repealed · superseded · suspended. */
  getStatus(): string {
    return this._status;
  }

  /** The version read. */
  getVersion(): string {
    return this._version;
  }

  /** Every parameter the law sets. */
  getParameters(): readonly LawParameter[] {
    return this._parameters;
  }

  /** Every award clause. */
  getAwards(): readonly AwardClause[] {
    return this._awards;
  }

  /** Every scheduled trope. */
  getSchedule(): readonly ScheduleEntry[] {
    return this._schedule;
  }

  /** Every counting method it defines. */
  getMethods(): readonly CountingMethod[] {
    return this._methods;
  }

  /** Every clause weight it gives. */
  getWeights(): readonly ClauseWeight[] {
    return this._weights;
  }

  /** Every norm a house rule states (sanitation D143), in force. */
  getNorms(): readonly NormClause[] {
    return this._norms;
  }

  /** The law as it reads: its articles and their provisions, in order (cms D21). */
  getArticles(): readonly LawLine[] {
    return this._articles;
  }
}

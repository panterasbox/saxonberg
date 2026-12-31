/**
 * Body — *a body that legislates*, read from its `body` document (bodies
 * plan B2, D119): its houses (whose roll each counts, the method it counts by,
 * its seat), how many houses pass a bill, its executive and its attester,
 * where its laws live, its rule, and its names.
 *
 * ⭐ A body is a document at a path, kept by whoever holds the path (floor
 * requirements § Bodies at paths). This class is that document's data read
 * into a value — what the body IS, and the paths of its things, derived
 * from its own path and never declared. What the floor DOES with a body
 * (its bills, counts, elections) is `FloorLogic`'s, which reads this; the
 * Compact's legislature is the body at `/compact/legislature`.
 *
 * Pure: no store, no clock, no statics — `BodyCatalogue.parse` builds it
 * and is where a malformed declaration is refused.
 *
 * Module category: a named value object (`lib/governance/` — the
 * legislature's own values, beside `BillLedger`).
 */

import { GrammarApi } from '../../api/grammar';
import type { Stock } from '../standing/InfluenceStanding';

/** The Compact's root: only a body under it goes to the crawl (D214). */
const COMPACT_ROOT = '/compact';

/**
 * Whose roll a house counts (bodies plan D126): one of the engine's three
 * stocks (`{ stock }`), a seat of the organization that holds the body's
 * path (`{ position }`), or the group kept at a path UNDER the body's own
 * (`{ group: <path> }`, paths D5 — the Moderators' Guild's house counts
 * `/guild/moderators/members`). ⚠ A roll is always **the body's own**: a
 * body cannot name somebody else's organization or a group kept outside
 * its path, so it cannot weigh by a roll its holder does not keep (P29).
 */
export type BodyRoll = { kind: 'stock'; stock: Stock } | { kind: 'position'; position: string } | { kind: 'group'; group: string };

/**
 * A house's seat (bodies plan D129), with its title as a line names it
 * (`Speaker`, `Guild Master`). ⭐ Every seat is KEPT by the body (paths D9):
 * held by its election's record (the latest seating), never by
 * `office_holders`. A seat may name the Compact office it IS (`office` — a
 * Speaker's: `speaker-capital-house`), whose row the law creates and whose
 * name is the seat's full name (`Speaker of the Capital House`); that
 * office's holder is read from this seat. Otherwise the seat declares its
 * full name (`Guild Master of the Moderators' Guild`).
 */
export type BodySeat = { title: string; name: string | null; office: string | null };

/**
 * One house: its key (the word a command types), its names, its roll, the
 * counting method it cites (standing W10, D35), its seat.
 */
export interface BodyHouse {
  key: string;
  /** `Capital House` — a house that is the whole body is the body's own name. */
  name: string;
  /** `Capital`. */
  short: string;
  roll: BodyRoll;
  /**
   * ⭐ The provision of law that says how it counts — `votes-act/4.1` (the
   * double majority), `4.4` (by standing), `4.5` (by head). How a member
   * weighs follows from it: a method by head counts the roll one each.
   * Resolved, and checked against the roll, when the floor reads the body.
   */
  counts: string;
  seat: BodySeat;
}

/** The seat that signs or vetoes what the houses pass. */
export interface BodyExecutive {
  office: string;
  veto: boolean;
}

/** The seat that attests a house's election. */
export interface BodyAttester {
  office: string;
}

/**
 * The rule a body may state (`rule:`): any of these, in real seconds (front-page D6) or
 * shares; an absent one is the platform's (D123).
 */
export interface BodyRuleData {
  carryShare?: number;
  quorumShare?: number;
  buildPeriodSeconds?: number;
  secondLapseSeconds?: number;
  floorLapseSeconds?: number;
  certifyWindowSeconds?: number;
  vetoWindowSeconds?: number;
  seatVoteSeconds?: number;
}

/** The rule names a body may state, in declaration order. */
export const BODY_RULE_KEYS: readonly (keyof BodyRuleData)[] = [
  'carryShare',
  'quorumShare',
  'buildPeriodSeconds',
  'secondLapseSeconds',
  'floorLapseSeconds',
  'certifyWindowSeconds',
  'vetoWindowSeconds',
  'seatVoteSeconds',
];

/** A body's whole rule, as the floor reads it: the houses' shares and ramp, the windows, the seat's vote. */
export interface BodyRule {
  carryShare: number;
  quorumShare: number;
  buildPeriodS: number;
  secondLapseS: number;
  floorLapseS: number;
  certifyWindowS: number;
  vetoWindowS: number;
  seatVoteS: number;
}

/** A body's declaration, as `BodyCatalogue.parse` reads it. */
export interface BodyData {
  /** Without the article: `legislature`, `Moderators' Guild`. */
  name: string;
  /**
   * What its calendar is called, article and all (`the Compact` — the owner's
   * G3), when that is not *the <name>*; null for *the <name>*. Only the
   * calendar reads it: every floor line keeps {@link Body.getName}.
   */
  calendarName: string | null;
  houses: readonly BodyHouse[];
  passes: number;
  rule: BodyRuleData;
  executive: BodyExecutive | null;
  attests: BodyAttester | null;
  /** The root its laws live under. */
  laws: string;
  /** Do its lines go to the livestream crawl? */
  crawl: boolean;
  /** The read-only channel its results are posted on, under its own path; null for a body with none. */
  resultsFeed: string | null;
}

/**
 * What a bill's ledger needs of a body: its houses' keys, in order, how
 * many pass a bill, and whether an executive signs what passes (with none,
 * passing enacts — D131).
 */
export interface BodyShape {
  houses: readonly string[];
  passes: number;
  executive: boolean;
}

/** One body — see the module header. */
export class Body {
  public constructor(
    private readonly path: string,
    private readonly data: BodyData,
  ) {}

  /** The body's path — its identity. */
  public getPath(): string {
    return this.path;
  }

  /** Its name, without the article (`legislature`). */
  public getName(): string {
    return this.data.name;
  }

  /**
   * ⭐ What its calendar is called (front-page D8, G3): the authored
   * `calendarName` (`the Compact`), else *the <name>* (`the Moderators'
   * Guild`). The floor's own lines keep {@link getName}.
   */
  public getCalendarName(): string {
    return this.data.calendarName ?? `the ${this.data.name}`;
  }

  /** Its houses, in the order every line prints them. */
  public getHouses(): readonly BodyHouse[] {
    return this.data.houses;
  }

  /** The house a typed word names (its key, through the one naming rule), or null. */
  public houseNamed(word: string): BodyHouse | null {
    const answer = GrammarApi.nameAmong(
      String(word ?? '').trim(),
      this.data.houses.map((h) => ({ value: h, keywords: [h.key], title: h.key })),
    );
    return answer.kind === 'one' ? answer.one : null;
  }

  /** The house that is the whole body, or null for a body of several. */
  public soleHouse(): BodyHouse | null {
    return this.data.houses.length === 1 ? this.data.houses[0]! : null;
  }

  /** The house keyed `key` — an unknown key on a record is a defect (P3). */
  public houseOf(key: string): BodyHouse {
    const h = this.data.houses.find((x) => x.key === key);
    if (h === undefined) throw new Error(`Body ${this.path}: '${key}' is not one of its houses`);
    return h;
  }

  /** How many houses' certifications pass a bill. */
  public getPasses(): number {
    return this.data.passes;
  }

  /** What a bill's ledger needs: the houses' keys, the passes, and whether an executive signs. */
  public shape(): BodyShape {
    return { houses: this.data.houses.map((h) => h.key), passes: this.data.passes, executive: this.data.executive !== null };
  }

  /**
   * ⭐ Does acting here need a place on a roll (D128) — is any house's roll
   * the path holder's (a seat's or a group's)? Then every act, drafting
   * included, asks the roll; a body whose every house is a stock's admits
   * an account's Compact character, and asks nothing to draft.
   */
  public gatesDrafting(): boolean {
    return this.data.houses.some((h) => h.roll.kind !== 'stock');
  }

  /**
   * Who may cast in its votes: `compact` (an account's Compact character)
   * for a body whose every house is a stock's, `account` otherwise — an
   * off-roll ballot then weighs nothing by arithmetic, as a zero-standing
   * one does.
   */
  public electorate(): 'compact' | 'account' {
    return this.gatesDrafting() ? 'account' : 'compact';
  }

  /** The executive's seat, or null for a body with none. */
  public getExecutive(): BodyExecutive | null {
    return this.data.executive;
  }

  /** The attester's seat, or null for a body with none. */
  public getAttests(): BodyAttester | null {
    return this.data.attests;
  }

  /** The root its laws live under. */
  public getLawsRoot(): string {
    return this.data.laws;
  }

  /**
   * Do its lines go to the livestream crawl? Only a body of the Compact's
   * (D214): `BodyCatalogue.parse` refuses `crawl: true` anywhere else, and
   * this asks again of a body built by hand.
   */
  public crawls(): boolean {
    return this.data.crawl && this.isOfTheCompact();
  }

  /** Where its results are posted for anyone to follow (the inbox build, D20), or null. */
  public getResultsFeed(): string | null {
    return this.data.resultsFeed;
  }

  /** Is it a body of the Compact's — at `/compact` or under it (D214: the only bodies whose lines go to the crawl)? */
  public isOfTheCompact(): boolean {
    return this.path === COMPACT_ROOT || this.path.startsWith(`${COMPACT_ROOT}/`);
  }

  /** Where its bills are filed: `<body>/bills`. */
  public billsPath(): string {
    return `${this.path}/bills`;
  }

  /** One bill's path: `<body>/bills/<n>`. */
  public billPath(n: number): string {
    return `${this.billsPath()}/${n}`;
  }

  /** Where a house's elections are filed: `<body>/elections/<house key>`. */
  public electionsPath(houseKey: string): string {
    return `${this.path}/elections/${this.houseOf(houseKey).key}`;
  }

  /** One election's path: `<body>/elections/<house key>/<n>`. */
  public electionPath(houseKey: string, n: number): string {
    return `${this.electionsPath(houseKey)}/${n}`;
  }

  /** The floor's own subject, under which a bill's discussion sits: `<body>/floor`. */
  public floorSubject(): string {
    return `${this.path}/floor`;
  }

  /** A house's room, where one is kept: `<body>/<house key>`. */
  public roomPath(houseKey: string): string {
    return `${this.path}/${this.houseOf(houseKey).key}`;
  }

  /** The body's rule: each value it states, else the platform's (D123). */
  public ruleOver(defaults: BodyRule): BodyRule {
    const r = this.data.rule;
    return {
      carryShare: r.carryShare ?? defaults.carryShare,
      quorumShare: r.quorumShare ?? defaults.quorumShare,
      buildPeriodS: r.buildPeriodSeconds ?? defaults.buildPeriodS,
      secondLapseS: r.secondLapseSeconds ?? defaults.secondLapseS,
      floorLapseS: r.floorLapseSeconds ?? defaults.floorLapseS,
      certifyWindowS: r.certifyWindowSeconds ?? defaults.certifyWindowS,
      vetoWindowS: r.vetoWindowSeconds ?? defaults.vetoWindowS,
      seatVoteS: r.seatVoteSeconds ?? defaults.seatVoteS,
    };
  }

  /** The declaration as data. */
  public toData(): BodyData {
    return this.data;
  }
}

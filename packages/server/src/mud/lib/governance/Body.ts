/**
 * Body — *a body that legislates*, read from its `body` document (bodies
 * plan B2, D119): its houses (whose roll each counts, how a member weighs,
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

/** Whose roll a house counts: one of the engine's three stocks (W9 — the other kinds are W10's). */
export interface BodyRoll {
  stock: Stock;
}

/** How a member of a house weighs: by their standing in its stock, or one each. */
export type BodyWeighs = 'standing' | 'heads';

/**
 * A house's seat: a Compact office (`office_holders` holds it), with the
 * seat's title as a line names it (`Speaker`); its full name is the
 * office's own (`Speaker of the Capital House`).
 */
export interface BodySeat {
  office: string;
  title: string;
}

/** One house: its key (the word a command types), its names, its roll, its weighing, its seat. */
export interface BodyHouse {
  key: string;
  /** `Capital House` — a house that is the whole body is the body's own name. */
  name: string;
  /** `Capital`. */
  short: string;
  roll: BodyRoll;
  weighs: BodyWeighs;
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
 * The rule a body may state (`rule:`): any of these, in game seconds or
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
  houses: readonly BodyHouse[];
  passes: number;
  rule: BodyRuleData;
  executive: BodyExecutive | null;
  attests: BodyAttester | null;
  /** The root its laws live under. */
  laws: string;
  /** Do its lines go to the livestream crawl? */
  crawl: boolean;
}

/** What a bill's ledger needs of a body: its houses' keys, in order, and how many pass a bill. */
export interface BodyShape {
  houses: readonly string[];
  passes: number;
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

  /** What a bill's ledger needs: the houses' keys and the passes. */
  public shape(): BodyShape {
    return { houses: this.data.houses.map((h) => h.key), passes: this.data.passes };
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

  /** Do its lines go to the livestream crawl? */
  public crawls(): boolean {
    return this.data.crawl;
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

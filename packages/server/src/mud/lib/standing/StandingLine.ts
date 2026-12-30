/**
 * StandingLine — one line of the **`standing_ledger`**: one real-dollar fact
 * the stream's channels reported, one act on the alpha capital terms
 * (capital-faucet D1), or standing in Make or Play the law pays.
 *
 * The kinds (every chamber's — Play, Make and Fund are lines of one ledger,
 * standing plan W1):
 *
 *   - `gift` — money given on a receiving channel, with what was paid, what
 *     the platform kept and what reached the project, and an `outcome`:
 *     `minted` (it earned units at the posted rate) or why it did not
 *     (`off-air`, `no-terms`, `not-usd`, `unpriced`, `anonymous`);
 *   - `match` — the founder's matched unit for a minted gift (founding
 *     charter term 3), citing it;
 *   - `plus-one` — the founder's one extra unit, written once, with the first
 *     match;
 *   - `reversal` — a refund or chargeback, citing the line it reverses, with
 *     the platform's own reference and negative units;
 *   - `award` — standing the law pays for a recorded fact (`rule` cites the
 *     clause, `act` names the fact — membership on first arrival), or an
 *     office's merit award (no `rule`; its reason);
 *   - `post` / `withdraw` — the Receiver-General's two acts on the terms; the
 *     newest of them is the terms' state (posting is the switch, D8);
 *   - `draw` — an author's Make for the week's play of their content
 *     (Standing Act A.2): `parts` per path, the `meter` it was computed
 *     under, one per author per week;
 *   - `trope` · `pledge` · `release` — a scheduled trope's pay or debt, a
 *     promise of Make before it mints and its release;
 *   - `close` — the week's close (`week`, no holder, no units): written
 *     last, once per week — the close's idempotence key.
 *
 * ⭐ Make and Play fade at the Standing Act's half-life from the line's own
 * `at`; a line with `fades: false` (membership) and every Fund line never
 * fade (the fold, standing plan D21).
 *
 * ⭐ A line is keyed on the giver's PLATFORM identity (`holder`,
 * `<service>:<id>`), never an account: an account answers for the lines of
 * the identities it has linked, derived at read (D2). `charter:match` holds
 * the founder's match and plus one (answered to the charter beneficiary's
 * account), and `twitch:prime` Prime subs (answered to nobody, ruling 10).
 *
 * Units are stored in centi-units (integers) and money in cents; nothing
 * here is a float that compounds.
 *
 * It `extends Document` purely for persistence (the `ArchiveEvent`
 * precedent). Append-only. See docs/subsystems/standing-ledger.md.
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';
import type { Stock } from './InfluenceStanding';

/** What a line records. `award` is an office's merit award (Make, the Prime Minister). */
export type StandingLineKind =
  | 'gift'
  | 'award'
  | 'match'
  | 'plus-one'
  | 'reversal'
  | 'post'
  | 'withdraw'
  | 'draw'
  | 'trope'
  | 'pledge'
  | 'release'
  | 'close';

/** One part of a line's arithmetic — a path, a clause or a count it was paid for (a draw's receipt). */
export interface StandingLinePart {
  /** What the part is for: a content path, a clause citation, a count's name. */
  key: string;
  /** Centi-units the part carries. */
  units: number;
  /** How many (buckets, acts, matches) it counts. */
  count?: number;
  /** How many players' buckets it counts (a draw's part — accounts, never named). */
  players?: number;
}

/** What a gift became. Only `minted` carries units. */
export type CapitalOutcome = 'minted' | 'off-air' | 'no-terms' | 'not-usd' | 'unpriced' | 'anonymous';

/**
 * What became of a line's pay: a gift's capital outcome; `capped` — a
 * Make or Play line a weekly cap cut (to less than its amount, or to zero),
 * kept on the ledger so the cut says so (D12, D18); or `unlinked` — a draw
 * held for a git author no account has linked (`git:<email>`), its parts
 * kept and no units: it lapses with its week (D11).
 */
export type LineOutcome = CapitalOutcome | 'capped' | 'unlinked';

/** The holder of the founder's match and plus one (answered to the charter beneficiary). */
export const CHARTER_MATCH_HOLDER = 'charter:match';

/** The holder of Prime subs — Twitch itself; no account can link it (ruling 10). */
export const PRIME_HOLDER = 'twitch:prime';

/** Where a gift came from, as the platform reported it. */
export interface CapitalSource {
  service: string;
  channel: string;
  /** The split row's product key (`sub`, `bits`, `superchat`, …). */
  product: string;
  /** The platform's own event id, when it sent one. */
  eventId?: string;
  /** How many (bits, gift subs). */
  count?: number;
  /** A sub's tier (`1000`), a membership's level. */
  tier?: string;
  level?: string;
}

/** The money on a gift, in cents of `currency`. */
export interface CapitalMoney {
  currency: string;
  /** What the giver paid, where the product has a price. */
  paid?: number;
  /** What the platform kept. */
  kept?: number;
  /** What reached the project (US dollars only; absent otherwise). */
  net?: number;
  /** The amount in its own currency's minor units, for a non-USD gift. */
  amount?: number;
}

/** The broadcast a gift was given during. */
export interface CapitalBroadcast {
  title: string;
  startedAt: number;
}

/** Who filed an office act, as it was. */
export interface CapitalHands {
  seat: string;
  /** The holder's player id, or null while the seat was vacant. */
  playerId: string | null;
  /** The name as it was. */
  name: string;
}

/** The fields a line is written with. */
export interface StandingLineFields {
  /** The chamber the line is in: `capital` (Fund, the default), `labor` (Make) or `consumer` (Play). */
  stock?: Stock;
  n: number;
  day: string;
  at: number;
  kind: StandingLineKind;
  holder?: string;
  display?: string;
  source?: CapitalSource;
  money?: CapitalMoney;
  /** The split row path and its `from` the gift was valued under. */
  split?: { path: string; from: string };
  broadcast?: CapitalBroadcast;
  /** The terms in effect (version, rate) for a minting line. */
  terms?: { version: number; rate: number };
  era?: string;
  /** Centi-units, signed. */
  units?: number;
  outcome?: LineOutcome;
  /** The line a reversal or a match cites. */
  cites?: number;
  reference?: string;
  reason?: string;
  /** The words of the gift (from the split row), frozen at the write. */
  words?: string;
  label?: string;
  by?: CapitalHands;
  /** A post's frozen edition, version and rate. */
  edition?: string;
  version?: number;
  rate?: number;
  /** The provision the line was paid under (`standing-act/B.4`). */
  rule?: string;
  /** The act (or fact) behind it — the `once` key of a clause that pays once. */
  act?: string;
  /** The standing week it falls in, named by its opening date (`2026-12-19`). */
  week?: string;
  /** The body a pledge is made by (`/compact/executive`). */
  body?: string;
  /** A draw's arithmetic, part by part. */
  parts?: StandingLinePart[];
  /** Play debt recorded by this line (centi-units). */
  debt?: number;
  /** Play debt this line's earnings paid (centi-units). */
  debtPaid?: number;
  /** `false` — never fades (membership); absent — fades as its chamber does. */
  fades?: boolean;
  /** The meter a draw was computed under (Standing Act A.4 — `provisional` at alpha). */
  meter?: string;
}

const PERSISTENT_FIELDS = [
  'stock', 'n', 'day', 'at', 'kind', 'holder', 'display', 'source', 'money', 'split', 'broadcast', 'terms', 'era',
  'units', 'outcome', 'cites', 'reference', 'reason', 'words', 'label', 'by', 'edition', 'version', 'rate',
  'rule', 'act', 'week', 'body', 'parts', 'debt', 'debtPaid', 'fades', 'meter',
] as const;

/**
 * One line of the capital ledger (see the module header).
 *
 * @internal every caller sits in the capital subsystem (`StandingLogic`, the
 * fold) — its private collaborator, not author surface.
 */
export default class StandingLine extends Document {
  static collectionName = Collections.StandingLedger;
  static fieldMeta: FieldMeta = Object.fromEntries(
    PERSISTENT_FIELDS.map((f) => [f, { persistent: true }]),
  ) as FieldMeta;

  stock: Stock = 'capital';
  n = 0;
  day = '';
  at = 0;
  kind: StandingLineKind = 'gift';
  declare holder?: string;
  declare display?: string;
  declare source?: CapitalSource;
  declare money?: CapitalMoney;
  declare split?: { path: string; from: string };
  declare broadcast?: CapitalBroadcast;
  declare terms?: { version: number; rate: number };
  declare era?: string;
  declare units?: number;
  declare outcome?: LineOutcome;
  declare cites?: number;
  declare reference?: string;
  declare reason?: string;
  declare words?: string;
  declare label?: string;
  declare by?: CapitalHands;
  declare edition?: string;
  declare version?: number;
  declare rate?: number;
  declare rule?: string;
  declare act?: string;
  declare week?: string;
  declare body?: string;
  declare parts?: StandingLinePart[];
  declare debt?: number;
  declare debtPaid?: number;
  declare fades?: boolean;
  declare meter?: string;

  /** A new line, unsaved. Absent fields stay absent. */
  static of(fields: StandingLineFields): StandingLine {
    const line = new StandingLine();
    const target = line as unknown as Record<string, unknown>;
    for (const key of PERSISTENT_FIELDS) {
      const value = (fields as unknown as Record<string, unknown>)[key];
      if (value !== undefined) target[key] = value;
    }
    return line;
  }

  /** Every line, oldest first — the fold's warm. */
  static async all(): Promise<StandingLine[]> {
    return StandingLine.find<StandingLine>({}, { sort: { n: 1 } });
  }

  /** One holder set's lines, newest first. */
  static async ofHolders(holders: readonly string[]): Promise<StandingLine[]> {
    if (holders.length === 0) return [];
    return StandingLine.find<StandingLine>({ holder: { $in: [...holders] } }, { sort: { at: -1, n: -1 } });
  }

  /** One chamber's lines written up to `atMs`, oldest first — a roll as it stood then. */
  static async ofStockUntil(stock: Stock, atMs: number): Promise<StandingLine[]> {
    return StandingLine.find<StandingLine>({ stock, at: { $lte: atMs } }, { sort: { n: 1 } });
  }

  /** The line numbered `n`, or null. */
  static async numbered(n: number): Promise<StandingLine | null> {
    const rows = await StandingLine.find<StandingLine>({ n }, { limit: 1 });
    return rows[0] ?? null;
  }

  /** The line a platform event already wrote, or null. */
  static async ofEvent(service: string, eventId: string): Promise<StandingLine | null> {
    const rows = await StandingLine.find<StandingLine>({ 'source.service': service, 'source.eventId': eventId }, { limit: 1 });
    return rows[0] ?? null;
  }

  /** A platform's lines given under `display` (an unlinked giver's name), newest first. */
  static async ofDisplay(service: string, display: string): Promise<StandingLine[]> {
    const exact = new RegExp(`^${display.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    return StandingLine.find<StandingLine>({ 'source.service': service, display: exact }, { sort: { at: -1, n: -1 } });
  }

  /** The highest line number written, or 0. */
  static async lastNumber(): Promise<number> {
    const rows = await StandingLine.find<StandingLine>({}, { sort: { n: -1 }, limit: 1 });
    return rows[0]?.n ?? 0;
  }

  /** The line's fields, plain. */
  toFields(): StandingLineFields {
    const out: Record<string, unknown> = {};
    const self = this as unknown as Record<string, unknown>;
    for (const key of PERSISTENT_FIELDS) if (self[key] !== undefined) out[key] = self[key];
    return out as unknown as StandingLineFields;
  }
}

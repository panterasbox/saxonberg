/**
 * PowerLedger — ⭐⭐ **the grid's history, as documents** (power-utility S8,
 * D8, D9).
 *
 * One {@link PowerMeter} per premises that has drawn, filed as a
 * `power-ledger` document at `<registerPrefix>/premises<extent>`; one supply
 * book per trunk (the kWh each source carried today) at
 * `<registerPrefix>/supply/<key>`; and the **roll** — the extents with a
 * live book — at `<registerPrefix>/roll`, so a restart and the midnight
 * settle reach every premises that drew and none that did not. The
 * `WaterLedger` shape: you file; you do not hold the pen. Writes are
 * single-flight per document, the latest state winning.
 *
 * ## An appliance posts; the meter integrates; no sweep (D9)
 *
 * When a grid appliance's state changes — a switch, a load, a move, its
 * place standing up — the ledger re-reads **that one loaded place's** grid
 * appliances and replaces the book's entries for that place, by line (the
 * appliance's template path, so three of one lamp row are one line). A
 * place that unloads leaves its entries standing. Before any change, and
 * at every dispatch, the book accrues `[lastS, now]` at what held.
 *
 * ## The keeper of the power meters (S17, D15, D18)
 *
 * The platform's `power` verb (an app's — Terminus Power's, free on the
 * Exchange) asks this ledger — the one row at
 * `/system/energy/idea/meter/power`, found by its branch — through the
 * kernel `MeterKeeper` protocol: a premises' meter as its holder reads it,
 * and the three writes (the order, enrolling, withdrawing). **Which meter**
 * and **who may** are decided once, here (`resolve`): the premises the giver
 * stands in if its title admits them; else the only metered premises they
 * hold, from anywhere; several → `which-meter`; `--at` names one by its name
 * words (owner ruling 2026-12-03). Admission is whoever the premises' title
 * admits (`AccessApi.canAtPath`); what you hold is `AccessApi.heldExtents`.
 * The order and enrollment belong to a holder: the
 * book records the holder key it was posted for, and when the title has
 * changed hands (read at every `power` call and every dispatch) they clear.
 * A new book reads the claim's seeds (`powerOrder`, `demandResponse`) once.
 *
 * ## Shed and restored, told inside (D10, P17)
 *
 * Dispatch tells each book what is shed of it; the people in the loaded
 * places of that premises — where its appliances stand — are told what
 * went out and what came back. Nothing is said anywhere else.
 *
 * ## The midnight settle (D2, D11, D12)
 *
 * A `cron` at 00:00, idempotent per day (the roll records the day it is
 * settled through) and caught up on load. Money follows the PEN: a book
 * posts only when its premises' title holder is not the utility's (or the
 * utility bills its own). Per book across a pen: arrears first, collected
 * WHOLE if the payer's account covers them; then the day's bill, Σ line
 * cost rounded once — one leg if covered, else nothing posts and the whole
 * bill is arrears (the book's arrears flag sheds it first); then the
 * demand-response credit, a leg the other way. Per trunk: a source in
 * another pen is paid its rate × what it carried; an intertie's import is
 * drained to the central bank, pen or no pen. A `free` utility posts
 * nothing; inside one pen the book counts and prices and no leg is built.
 * A holder with no account (a group) is a recorded authoring diagnostic at
 * each settle — never a silent skip. Nothing is ever taken (Law 2).
 *
 * ## Street lighting (S14)
 *
 * At dusk the grid posts each lit street on a feeder as a book of its own
 * (`band: streets`, its lighting seniority so the junior street sheds
 * first); at sunrise the posts are dropped. A street across a pen is billed
 * to its locality's treasury, one line per locality.
 *
 * See [docs/subsystems/energy.md].
 */

import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import { SingletonMixin } from '@saxonberg/server/mud/lib/stuff/Singleton';
import { RegistrarMixin, type Registrar } from '@saxonberg/server/mud/lib/document/Registrar';
import { DocumentApi } from '@saxonberg/server/mud/api/document';
import { DiagnosticApi } from '@saxonberg/server/mud/api/diagnostics';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { CommandApi } from '@saxonberg/server/mud/api/command';
import { Template } from '@saxonberg/server/mud/lib/stuff/Template';
import { Zone } from '@saxonberg/server/mud/lib/zone/Zone';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';
import type { VetoResult } from '@saxonberg/server/mud/lib/errors';
import { AccessApi } from '@saxonberg/server/mud/api/access';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { Mml } from '@saxonberg/server/mud/api/mml';
import { GrammarApi } from '@saxonberg/server/mud/api/grammar';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import type { ClockHandle } from '@saxonberg/server/mud/api/worldclock';
import { BankingApi, Money, Currency } from '@saxonberg/server/mud/api/banking';
import { ContractApi } from '@saxonberg/server/mud/api/contract';
import { EmploymentApi } from '@saxonberg/server/mud/api/employment';
import Locality from '@saxonberg/server/mud/platform/idea/Locality';
import {
  MeterKeeperMixin,
  type MeterAnswer,
  type MeterBilling,
  type MeterEnrollmentFacts,
  type MeterLineView,
  type MeterOrderFacts,
  type MeterSupply,
  type MeterView,
  type MeterWhere,
} from '@saxonberg/server/mud/lib/supply/MeterKeeper';
import type { AnyActRefusal } from '@saxonberg/server/mud/lib/craft/ActPlan';
import type { ParcelOwner } from '@saxonberg/server/mud/lib/parcel/ParcelRecord';
import {
  PowerMeter,
  type MeterDay,
  type LineName,
  type MeterEntry,
  type PowerMeterData,
  type ShedChange,
} from '../lib/PowerMeter';
import type { DispatchLine } from '../lib/Dispatch';
import Utility from './Utility';
// ⚠ Type-only, for the same reason as GridPowered below: the catalogue
// imports this ledger, and hands itself in (`attachGrid`).
import type GridCatalogue from './GridCatalogue';
// ⚠ Type-only: a value import of GridPowered would close the cycle
// GridPowered → GridCatalogue → PowerLedger → GridPowered, and a cycle in a
// dynamically loaded class's graph hangs the class loader (found by the
// terminus destination-naming suite). So the ledger names the mixin by its
// registered name, as any reader of a pack mixin does (`MixinApi.hasMixin`).
import type { GridPowered } from '../lib/GridPowered';

/** The ledger's row — the power meter keeper's (the `/idea/meter/` roster). */
export const POWER_LEDGER_PATH = '/system/energy/idea/meter/power';

/** What a premises is asking of its feeder — and what dispatch sheds it by. */
export interface PremisesLoad {
  extent: string;
  /** The feeder node metering it. */
  feeder: string;
  /** Watts asked — its posted draws, capped by its posture. */
  loadW: number;
  /** Its posted loads by line, uncapped. */
  lines?: DispatchLine[];
  /** Its posture ceiling, W. */
  ceilingW?: number;
  /** Its own power source's path — alone or a backup (S11) — or `''`. */
  source?: string;
  /** Its posture — the class it sheds in. */
  band?: string;
  /** In arrears — it sheds first. */
  arrears?: boolean;
  /** Enrolled in the utility's demand response. */
  enrolled?: boolean;
  /** Its holder's posted order. */
  order?: string[];
  /** A street's lighting seniority (S14) — the junior street sheds first. */
  seniority?: number | null;
}

/** What dispatch decided for one premises, beyond its liveness and rate. */
export interface PremisesService {
  /** The utility serving its trunk (its row's path), or `''`. */
  utility: string;
  /** Its posted loads shed. */
  shedLines: readonly string[];
  /** Shed whole. */
  whole: boolean;
}

/** One trunk's supply book: what each source carried, integrated. */
interface SupplyBook {
  trunk: string;
  /** Game second it is true as of. */
  lastS: number;
  /** Watts each source has carried since `lastS`. */
  supplied: Record<string, number>;
  /** kWh each source carried today. */
  today: Record<string, number>;
}

/** `GridPoweredMixin`'s registered name — see the import note above. */
const GRID_POWERED = 'GridPoweredMixin';

/** How deep an appliance may stand inside its place (a box in a fridge in a room). */
const APPLIANCE_DEPTH = 8;

/** Joules in a kWh. */
const J_PER_KWH = 3_600_000;

/** The pack reasons `power` is refused with (S19); `no-meter` is the platform's. */
const REASON = '/system/energy/reasons';
const NO_METER: AnyActRefusal = { ok: false, reason: 'no-meter', facts: {} };
const NOT_YOURS: AnyActRefusal = { ok: false, reason: `${REASON}/not-your-meter`, facts: {} };

/** Where the people inside are told the lights went out. */
const TOPIC = 'sense.surroundings';

/** ⭐ The line a street's lighting posts as (S14) — what its shed gate reads. */
export const STREET_LINE = 'street-lighting';

/** Seconds in a game day — the day index the settle keys on. */
const DAY_S = 86_400;

/** Who pays, or is paid, for a holder — or why nobody can be. */
type Payer =
  | { ok: true; account: string | null; key: string; kind: 'player' | 'business' | 'organization' }
  | { ok: false; why: string };

/** A premises' meter, resolved for one `power` call. */
interface Resolved {
  ok: true;
  extent: string;
  book: PowerMeter;
  /** The place the premises is named by when no row stands at its extent. */
  namedBy: string;
}

/** A metered premises a giver holds, with what names it. */
interface HeldPremises {
  extent: string;
  name: string;
}

export default class PowerLedger extends MeterKeeperMixin(RegistrarMixin(SingletonMixin(Idea))) {
  static fieldMeta: FieldMeta = {};

  /** Runtime: the live books, by premises extent. */
  private books = new Map<string, PowerMeter>();
  /** Runtime: the supply books, by trunk key. */
  private supplyBooks = new Map<string, SupplyBook>();
  /** Runtime: the roll read, once. */
  private opening: Promise<void> | null = null;
  /** Runtime: the write in flight per document, and the latest state waiting behind it. */
  private inFlight = new Map<string, Promise<void>>();
  private waiting = new Map<string, Record<string, unknown>>();
  /** Runtime: the grid, handed in as it finds this ledger. */
  private grid: GridCatalogue | null = null;
  /** Runtime: the game day every day before which is settled (D11); `-1` before the roll is read. */
  private settledThrough = -1;
  /** Runtime: the midnight cron, armed on the first load. */
  private midnight: ClockHandle | null = null;
  /** Runtime: the settle in flight. */
  private settling: Promise<void> | null = null;
  /**
   * Runtime ONLY: the premises whose holder owes their utility arrears now
   * (dispatch sheds them first, and dispatch is synchronous). ⚠ Never on a
   * book: the book is kept across the nightly reset and `contracts` is not,
   * so the row is the truth and this is a cache of it — read at the roll's
   * opening, at every settle, and when a premises changes hands.
   */
  private inArrears = new Set<string>();

  /** The grid's history is never culled — a system singleton, as the grid is. */
  public canEvict(): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  // ---------- where things are filed ----------

  private prefix(): string {
    return this.getRegisterPrefix().replace(/\/+$/, '');
  }

  /** Where the book for premises `extent` is filed. */
  public premisesPath(extent: string): string {
    return `${this.prefix()}/premises${extent.startsWith('/') ? '' : '/'}${extent}`;
  }

  private supplyPath(trunk: string): string {
    return `${this.prefix()}/supply/${trunk}`;
  }

  private rollPath(): string {
    return `${this.prefix()}/roll`;
  }

  // ---------- opening ----------

  /**
   * ⭐ Read the roll and every book on it, once — the catch-up on load. A
   * restart loses nothing: each book carries `lastS`, and the clock paused
   * while the server was down. Idempotent.
   */
  public open(): Promise<void> {
    if (this.opening !== null) return this.opening;
    const started = (async () => {
      const roll = await this.readData(this.rollPath());
      const extents = Array.isArray(roll?.extents)
        ? (roll.extents as unknown[]).filter((x): x is string => typeof x === 'string')
        : [];
      for (const extent of extents) {
        if (this.books.has(extent)) continue;
        const data = await this.readData(this.premisesPath(extent));
        this.books.set(
          extent,
          new PowerMeter({ ...(data as Partial<PowerMeterData> | null), extent }),
        );
      }
      for (const book of this.books.values()) await this.readArrears(book);
      const today = Math.floor(gameNowS() / DAY_S);
      const through = roll?.settledThrough;
      // A roll that has never settled starts today: nothing before it drew.
      this.settledThrough =
        typeof through === 'number' && Number.isFinite(through) ? through : today;
      this.armMidnight();
    })();
    this.opening = started;
    void started.catch(() => {
      if (this.opening === started) this.opening = null;
    });
    // ⭐ Catch-up on load (D11): a midnight the world slept through is
    // settled now, once the roll is read.
    void started
      .then(() => this.settleIfDue(gameNowS()))
      .catch((err: unknown) => CommandApi.reportFailure(err, null, POWER_LEDGER_PATH));
    return started;
  }

  /**
   * Arm the midnight settle — once, from the first load (module scope
   * declares; lifecycles initialize). Idempotent per day, so a clock jump
   * that fires it more than once settles once.
   */
  private armMidnight(): void {
    if (this.midnight !== null) return;
    this.midnight = WorldClockApi.cron(
      { hour: 0, minute: 0 },
      () => {
        void this.settleIfDue(gameNowS()).catch((err: unknown) =>
          CommandApi.reportFailure(err, null, POWER_LEDGER_PATH),
        );
      },
      { host: this as unknown as Stuff },
    );
  }

  // ---------- posting ----------

  /**
   * ⭐ Re-read the grid appliances standing in the loaded place at
   * `placePath` and replace its entries on its premises' book (D9). A place
   * that is not loaded has nothing to re-read and its entries stand; ground
   * no premises meters books nothing. Returns the feeder node of the book
   * it posted to, or `null` when it posted nothing.
   */
  public async postPlace(placePath: string, nowS: number): Promise<string | null> {
    await this.open();
    const place = StuffApi.findByTemplatePath(placePath);
    if (place === null || place === undefined) return null;
    const power = ParcelApi.powerOf(placePath);
    const extent = power.premises;
    if (extent === null || power.band === 'off-grid') return null;

    const byLine = new Map<string, Omit<MeterEntry, 'place'>>();
    const names: Record<string, LineName> = {};
    let ceilingW = 0;
    for (const appliance of gridAppliancesIn(place)) {
      const line = appliance.meterLineKey();
      const w = appliance.postedDrawW();
      ceilingW = Math.max(ceilingW, appliance.powerCeilingW());
      const prior = byLine.get(line);
      if (prior) {
        prior.count += 1;
        prior.drawW += w;
      } else {
        const name = lineNameOf(appliance);
        names[line] = name;
        byLine.set(line, {
          line,
          label: name.one,
          count: 1,
          drawW: w,
        });
      }
    }

    let book = this.books.get(extent);
    if (book === undefined) {
      if (byLine.size === 0) return null; // nothing drew here, and nothing had
      book = this.openBook(extent, power.feeder, nowS);
    }
    book.setSource(power.source ?? '');
    if (ceilingW > 0 || book.ceilingW() === 0) {
      book.cite(power.feeder, ceilingW > 0 ? ceilingW : book.ceilingW(), nowS, power.band);
    }
    book.nameLines(names);
    book.post(placePath, [...byLine.values()], nowS);
    this.fileBook(book);
    return book.feeder();
  }

  /** The places with posted draws, across every book — what the hour re-reads. */
  public postedPlaces(): string[] {
    const out = new Set<string>();
    for (const book of this.books.values()) {
      if (book.locality() !== '') continue; // a street posts at dusk, not by the hour
      for (const p of book.places()) out.add(p);
    }
    return [...out];
  }

  // ---------- what dispatch reads and writes ----------

  /**
   * ⭐ A new book for premises `extent` — its claim's seeds read once (S11):
   * the order its posted loads start in and whether it starts enrolled.
   * Rolled and filed.
   */
  private openBook(extent: string, feeder: string, nowS: number): PowerMeter {
    const book = new PowerMeter({ extent, feeder, lastS: nowS });
    const claim = ParcelApi.coveringParcelOfSync(extent);
    if (claim !== null && claim.getExtent() === extent) {
      book.seed(claim.getPowerOrder(), claim.getDemandResponse());
    }
    this.books.set(extent, book);
    this.fileRoll();
    return book;
  }

  /** What each premises with a book is asking of its feeder, and how it sheds. */
  public premisesLoads(): PremisesLoad[] {
    return [...this.books.values()].map((b) => ({
      extent: b.extent(),
      feeder: b.feeder(),
      loadW: b.loadW(),
      lines: b.lineDraws(),
      ceilingW: b.ceilingW(),
      source: b.source(),
      band: b.band(),
      arrears: this.inArrears.has(b.extent()),
      enrolled: b.isEnrolled(),
      order: [...b.order()],
      seniority: b.seniority(),
    }));
  }

  /**
   * ⭐ D18 at every dispatch: a book whose premises' title has changed
   * hands since its order and enrollment were posted clears them.
   */
  public async checkHolders(): Promise<void> {
    for (const book of [...this.books.values()]) {
      if (!book.holdFor(holderKeyOf(await ParcelApi.ownerOf(book.extent())))) continue;
      this.fileBook(book);
      await this.readArrears(book); // a new holder owes nothing of the last one's
    }
  }

  /**
   * ⭐ Read whether premises `book`'s payer owes its utility arrears — from
   * the `contracts` row, the only place it lives — into the runtime cache.
   * Answers whether it changed.
   */
  private async readArrears(book: PowerMeter): Promise<boolean> {
    const extent = book.extent();
    const was = this.inArrears.has(extent);
    let key = '';
    let origin = extent;
    if (book.locality() !== '') {
      const locality = await StuffApi.singleton<Stuff>(book.locality()).catch(() => null);
      if (locality instanceof Locality) {
        key = (await locality.resolveTreasury(BankingApi.compactCurrency())).ownerPath;
        origin = book.locality();
      }
    } else {
      const payer = await payerOfHolder(await ParcelApi.ownerOf(extent));
      key = payer.ok ? payer.key : '';
    }
    const now = key !== '' && (await ContractApi.arrearsOwed(key, origin)) !== null;
    if (now) this.inArrears.add(extent);
    else this.inArrears.delete(extent);
    return now !== was;
  }

  /** What `utility` owes premises `extent`'s holder in credits it could not pay, minor units, or 0. */
  private async creditOwedMinor(utility: Utility | null, extent: string): Promise<number> {
    if (utility === null) return 0;
    return (await ContractApi.arrearsOwed(utility.getAccountPath(), extent))?.owedMinor ?? 0;
  }

  /** The grid hands itself in as it finds this ledger. */
  public attachGrid(grid: GridCatalogue): void {
    this.grid = grid;
  }

  /**
   * ⭐ What dispatch decided for premises `extent` beyond its liveness and
   * rate: who serves it and what of it is shed. The people in its loaded
   * places are told what went out and what came back (P17).
   */
  public serve(extent: string, service: PremisesService, nowS: number): void {
    const book = this.books.get(extent);
    if (book === undefined) return;
    book.setUtility(service.utility);
    const change = book.applyShed(service.shedLines, service.whole, nowS);
    this.announce(book, change);
  }

  /** Tell the people inside the premises what went out and what came back. */
  private announce(book: PowerMeter, change: ShedChange): void {
    const lines: string[] = [];
    if (change.wentDark) lines.push('The lights go out.');
    if (change.cameBack) lines.push('The lights come back on.');
    for (const line of change.shed) {
      lines.push(`${capitalized(book.labelOf(line))} ${book.countOf(line) > 1 ? 'go out' : 'goes out'}.`);
    }
    for (const line of change.restored) {
      lines.push(
        `${capitalized(book.labelOf(line))} ${book.countOf(line) > 1 ? 'come back on' : 'comes back on'}.`,
      );
    }
    if (lines.length === 0) return;
    for (const path of book.places()) {
      const place = StuffApi.findByTemplatePath(path);
      if (place === null || place === undefined || !MixinApi.isContainer(place)) continue;
      for (const line of lines) {
        MessageApi.scene(place).topic(TOPIC).toContents(Mml.compose`${line}`).send();
      }
    }
  }

  /**
   * The premises' name — the presentation of the place at its extent, or
   * of the place `fallbackPath` (where the reader stands) when no row
   * stands at the extent; read from afar with neither, its extent's leaf
   * in words (*general store*).
   */
  public async premisesName(extent: string, fallbackPath: string): Promise<string> {
    // The extent's own row, when one is authored (a premises zone usually
    // is: *The General Store*); otherwise the place the reader stands in.
    const at =
      (await Template.findByPath(extent)) !== null
        ? await StuffApi.singleton<Stuff>(extent)
        : StuffApi.findByTemplatePath(fallbackPath);
    const leaf = (extent.split('/').pop() ?? extent).replace(/-/g, ' ');
    // ⭐ A premises' extent is usually a ZONE (*The General Store*), and a
    // zone is named by its `name`, not presented — its presentation is the
    // anonymous *Something* (found by the power-utility drive).
    if (at instanceof Zone) return premisesWords(at.getName() !== '' ? at.getName() : leaf);
    return premisesWords(at?.getPresentation() ?? leaf);
  }

  // ---------- the meter keeper (S17) ----------

  /**
   * ⭐ Which meter a `power` call means, for `giver` (owner ruling
   * 2026-12-03: *works from anywhere*):
   *  - `--at` words name one of the metered premises the giver holds, by its
   *    name (`no-such-premises` when none answers; a tie is `which-meter`);
   *  - else the premises the giver stands in, if its title admits them;
   *  - else the only metered premises they hold, wherever they stand;
   *  - several → `which-meter`, naming them and `--at`;
   *  - none → `not-your-meter` standing in somebody else's, else `no-meter`.
   */
  private async resolve(
    giver: Stuff,
    where: MeterWhere,
    write: boolean,
  ): Promise<Resolved | AnyActRefusal> {
    AccessApi.requireActor(giver);
    const action = write ? 'write-document' : 'read';
    const at = where.at.trim();
    if (at !== '') {
      const held = await this.withNames(await this.heldPremises(giver, action));
      const named = GrammarApi.nameAmong(
        at,
        held.map((p) => ({ value: p, keywords: premisesKeywords(p), title: p.name })),
      );
      if (named.kind === 'none') return { ok: false, reason: `${REASON}/no-such-premises`, facts: { word: at } };
      if (named.kind === 'tie') return whichMeter(named.tie);
      return this.openMeter(named.one.extent, named.one.extent);
    }
    const here = meteredPremises(where.placePath);
    if (here !== null && (await AccessApi.canAtPath(giver, action, here))) {
      return this.openMeter(here, where.placePath);
    }
    const held = await this.heldPremises(giver, action);
    if (held.length === 1) return this.openMeter(held[0]!, held[0]!);
    if (held.length > 1) return whichMeter(await this.withNames(held));
    return here !== null ? NOT_YOURS : NO_METER;
  }

  /**
   * ⭐ The metered premises `giver` holds — a forward read: the extents their
   * titles hold (`AccessApi.heldExtents`), each one that is itself a premises
   * on a meter and admits them for `action`, in extent order. Unnamed: a
   * name stands up the extent's row, so only a listing or `--at` asks one.
   */
  private async heldPremises(giver: Stuff, action: 'read' | 'write-document'): Promise<string[]> {
    AccessApi.requireActor(giver);
    const out: string[] = [];
    for (const extent of await AccessApi.heldExtents(giver)) {
      if (meteredPremises(extent) !== extent) continue;
      if (await AccessApi.canAtPath(giver, action, extent)) out.push(extent);
    }
    return out;
  }

  /** Held premises with their names — for a listing, or for `--at` to match. */
  private async withNames(extents: readonly string[]): Promise<HeldPremises[]> {
    const out: HeldPremises[] = [];
    for (const extent of extents) out.push({ extent, name: await this.premisesName(extent, extent) });
    return out;
  }

  /**
   * The meter of premises `extent`, opened for a call: a book for a premises
   * that has never drawn, its own source stood up, and an order and
   * enrollment posted for a holder who no longer holds it cleared (D18).
   */
  private async openMeter(extent: string, namedBy: string): Promise<Resolved> {
    const power = ParcelApi.powerOf(extent);
    await this.open();
    const nowS = gameNowS();
    let book = this.books.get(extent);
    if (book === undefined) {
      book = this.openBook(extent, power.feeder, nowS);
      book.cite(power.feeder, book.ceilingW(), nowS, power.band);
      book.setSource(power.source ?? '');
      this.fileBook(book);
      // A premises the grid has never planned: plan it, so its utility and
      // rate are known — and its own source stood up (S11).
      await this.grid?.redispatch();
    } else if (power.source !== null) {
      // ⭐ Its own source is stood up and read on use (S11): `power` read is
      // a use, so the grid plans it before the meter is worded.
      if (book.source() !== power.source) {
        book.setSource(power.source);
        this.fileBook(book);
      }
      await this.grid?.redispatch();
    }
    if (book.holdFor(holderKeyOf(await ParcelApi.ownerOf(extent)))) {
      this.fileBook(book);
      await this.grid?.redispatch();
    }
    book.accrue(nowS);
    return { ok: true, extent, book, namedBy };
  }

  /** The utility serving a book, stood up by its row; `null` for none. */
  private async utilityOf(book: PowerMeter): Promise<Utility | null> {
    const path = book.utility();
    if (path === '') return null;
    const u = await StuffApi.singleton<Stuff>(path);
    return u instanceof Utility ? u : null;
  }

  /** ⭐ `power` — the premises' meter as its holder reads it. */
  public override async meterFor(giver: Stuff, where: MeterWhere): Promise<MeterAnswer<MeterView>> {
    AccessApi.requireActor(giver);
    const at = await this.resolve(giver, where, false);
    if (!at.ok) return at;
    const { extent, book, namedBy } = at;
    const utility = await this.utilityOf(book);
    const billing = await billingOf(extent, utility);
    const free = billing === 'free';
    const lines: MeterLineView[] = book.lines().map((line) => {
      const day = book.lineToday(line);
      const draw = wattsWorded(book.lineNowW(line));
      return {
        label: book.labelOf(line),
        shed: book.isShed(line) && book.lineDrawW(line) > 0,
        drawFigure: draw.figure,
        drawUnit: draw.unit,
        kWh: day.kWh.toFixed(1),
        cost: free ? null : day.cost.toFixed(2),
      };
    });
    let kWh = 0;
    let cost = 0;
    for (const line of book.lines()) {
      const day = book.lineToday(line);
      kWh += day.kWh;
      cost += day.cost;
    }
    const draw = wattsWorded(book.drawNowW());
    const rate = book.rate();
    // ⭐ S11: which supply carries it — its feeder, its own source, or its backup.
    const own = this.grid?.ownSupplyOf(extent) ?? null;
    return {
      ok: true,
      facts: {
        premises: await this.premisesName(extent, namedBy),
        band: book.band(),
        feeder: book.feeder(),
        carrier: own === null ? 'feeder' : own.backupBecause === null ? 'own-source' : 'backup',
        ownSource:
          own === null
            ? null
            : {
                label: own.reading.label,
                making: own.reading.outputW > 0 ? sourceWatts(own.reading.outputW) : 'nothing',
                of: own.reading.capacityW === null ? null : sourceWatts(own.reading.capacityW),
                plural: own.reading.plural === true,
              },
        backupBecause: own?.backupBecause ?? null,
        utility: utility?.getPresentation() ?? null,
        supply: supplyOf(book),
        rate: rate === null ? null : rate.toFixed(2),
        billing,
        drawFigure: draw.figure,
        drawUnit: draw.unit,
        kWh: kWh.toFixed(1),
        cost: free ? null : cost.toFixed(2),
        lines,
        order: book.order().map((line) => book.labelOf(line)),
        enrolled: book.isEnrolled(),
        arrears: await this.arrearsWorded(extent),
        credit: await (async () => {
          const owed = await this.creditOwedMinor(utility, extent);
          return owed > 0 ? Money.of(owed, BankingApi.compactCurrency()).render() : null;
        })(),
      },
    };
  }

  /** What the premises' holder owes its utility, rendered (`2.06 zorkmids`), or `null`. */
  private async arrearsWorded(extent: string): Promise<string | null> {
    const owner = await ParcelApi.ownerOf(extent);
    if (owner === null || owner.kind === 'group') return null;
    const owed = await ContractApi.arrearsOwed(debtorKeyOf(owner), extent);
    return owed === null ? null : Money.of(owed.owedMinor, BankingApi.compactCurrency()).render();
  }

  /** ⭐ `power order <appliance> <position>` — place a line in the order, or take it out. */
  public override async placeInOrder(
    giver: Stuff,
    where: MeterWhere,
    word: string,
    position: string,
  ): Promise<MeterAnswer<MeterOrderFacts>> {
    AccessApi.requireActor(giver);
    const at = await this.resolve(giver, where, true);
    if (!at.ok) return at;
    const { book } = at;
    // The one naming rule over the meter's own lines (a tie is no one
    // appliance: the keeper cannot ask which).
    const named = GrammarApi.nameAmong(word, book.nameEntries());
    if (named.kind !== 'one') {
      return { ok: false, reason: `${REASON}/no-such-load`, facts: { word } };
    }
    const line = named.one;
    const label = book.labelOf(line);
    const typed = position.trim();
    let at1: number | null = null;
    if (typed !== 'off') {
      if (!/^\d+$/.test(typed)) {
        return { ok: false, reason: `${REASON}/bad-position`, facts: {} };
      }
      at1 = Number(typed);
      const places = book.order().length;
      if (at1 < 1 || at1 > places + 1) {
        return {
          ok: false,
          reason: `${REASON}/bad-position`,
          facts: { label, places, last: places + 1 },
        };
      }
    }
    const order = book.placeInOrder(line, at1);
    this.fileBook(book);
    await this.grid?.redispatch();
    const placed = at1 === null ? null : order.indexOf(line) + 1;
    return {
      ok: true,
      facts: {
        label,
        position: placed,
        ordinal: placed === null ? '' : ordinalOf(placed),
        plural: book.countOf(line) > 1,
        order: order.map((l) => book.labelOf(l)),
      },
    };
  }

  /** ⭐ `power enroll` — opt the premises into its utility's demand response. */
  public override async enroll(
    giver: Stuff,
    where: MeterWhere,
  ): Promise<MeterAnswer<MeterEnrollmentFacts>> {
    AccessApi.requireActor(giver);
    return this.setEnrollment(giver, where, true);
  }

  /** ⭐ `power withdraw` — opt the premises out. */
  public override async withdraw(
    giver: Stuff,
    where: MeterWhere,
  ): Promise<MeterAnswer<MeterEnrollmentFacts>> {
    AccessApi.requireActor(giver);
    return this.setEnrollment(giver, where, false);
  }

  private async setEnrollment(
    giver: Stuff,
    where: MeterWhere,
    enrolled: boolean,
  ): Promise<MeterAnswer<MeterEnrollmentFacts>> {
    AccessApi.requireActor(giver);
    const at = await this.resolve(giver, where, true);
    if (!at.ok) return at;
    const { extent, book, namedBy } = at;
    const premises = await this.premisesName(extent, namedBy);
    const utility = await this.utilityOf(book);
    if (utility === null) {
      return { ok: false, reason: `${REASON}/no-utility`, facts: { premises: capitalized(premises) } };
    }
    if (enrolled && book.isEnrolled()) {
      return {
        ok: false,
        reason: `${REASON}/already-enrolled`,
        facts: { premises: capitalized(premises) },
      };
    }
    book.setEnrolled(enrolled);
    this.fileBook(book);
    await this.grid?.redispatch();
    return { ok: true, facts: { premises, utility: utility.getPresentation() } };
  }

  /** The book for premises `extent`, or `null` (it has never drawn). */
  public bookOf(extent: string): PowerMeter | null {
    return this.books.get(extent) ?? null;
  }

  /**
   * ⭐ What dispatch decided holds for premises `extent` from `nowS`: a live
   * line or not, and the rate. The book accrues what held first.
   */
  public price(extent: string, live: boolean, rate: number | null, nowS: number): void {
    this.books.get(extent)?.price(live, rate, nowS);
  }

  /**
   * Integrate what each of `trunk`'s sources carried since the last
   * dispatch, then take what it carries from `nowS`.
   */
  public accrueSupply(trunk: string, supplied: ReadonlyMap<string, number>, nowS: number): void {
    let book = this.supplyBooks.get(trunk);
    if (book === undefined) {
      book = { trunk, lastS: nowS, supplied: {}, today: {} };
      this.supplyBooks.set(trunk, book);
    }
    const dt = nowS - book.lastS;
    if (dt > 0) {
      for (const [path, w] of Object.entries(book.supplied)) {
        book.today[path] = (book.today[path] ?? 0) + (w * dt) / J_PER_KWH;
      }
    }
    if (nowS > book.lastS) book.lastS = nowS;
    book.supplied = Object.fromEntries(supplied);
  }

  /** kWh `source` carried today on `trunk`. */
  public suppliedTodayKWh(trunk: string, source: string): number {
    return this.supplyBooks.get(trunk)?.today[source] ?? 0;
  }

  /** File every book and supply book — the hour tick's write (D8). */
  public fileAll(): void {
    for (const book of this.books.values()) this.fileBook(book);
    for (const book of this.supplyBooks.values()) {
      void this.file(this.supplyPath(book.trunk), { ...book }, this.supplyPath(book.trunk)).catch(
        (err: unknown) => CommandApi.reportFailure(err, null, POWER_LEDGER_PATH),
      );
    }
  }

  // ---------- street lighting (S14) ----------

  /**
   * ⭐ Dusk: post each street the grid lights as a book of its own — its
   * one line the street lights at the spec's `drawW`, in the `streets`
   * class, with its lighting seniority (the junior street sheds first) and
   * its locality (whose treasury pays across a pen). A street that states
   * no draw (an oil-lit one) is not on the grid's books.
   */
  public async postStreets(
    streets: ReadonlyArray<{ path: string; feeder: string; drawW: number; seniority: number; locality: string }>,
    nowS: number,
  ): Promise<void> {
    await this.open();
    let rolled = false;
    for (const st of streets) {
      if (!(st.drawW > 0)) continue;
      let book = this.books.get(st.path);
      if (book === undefined) {
        book = new PowerMeter({ extent: st.path, feeder: st.feeder, lastS: nowS });
        this.books.set(st.path, book);
        rolled = true;
      }
      book.cite(st.feeder, st.drawW, nowS, 'streets');
      book.setStreet(st.locality, st.seniority);
      book.nameLines({ [STREET_LINE]: { one: 'the street lights', many: 'the street lights', words: [] } });
      book.post(st.path, [{ line: STREET_LINE, label: 'the street lights', count: 1, drawW: st.drawW }], nowS);
      this.fileBook(book);
    }
    if (rolled) this.fileRoll();
  }

  /** ⭐ Sunrise: every street's posted lighting is dropped; its book keeps the night's kWh for the settle. */
  public async dropStreets(nowS: number): Promise<void> {
    await this.open();
    for (const book of this.books.values()) {
      if (book.locality() === '' || book.entries().length === 0) continue;
      book.post(book.extent(), [], nowS);
      this.fileBook(book);
    }
  }

  // ---------- the midnight settle (D2, D11, D12) ----------

  /**
   * ⭐ Settle if a midnight has passed since the last settle — the cron's
   * call and the catch-up's. Idempotent per day; single-flight.
   */
  public async settleIfDue(nowS: number): Promise<void> {
    // One at a time — and a settle already running may be for an earlier
    // day, so wait for it and ask again rather than share its answer.
    while (this.settling !== null) await this.settling;
    const run = (async () => {
      try {
        await this.open();
        const day = Math.floor(nowS / DAY_S);
        if (this.settledThrough >= 0 && day <= this.settledThrough) return;
        await this.settle(nowS);
        this.settledThrough = day;
        this.fileRoll();
      } finally {
        this.settling = null;
      }
    })();
    this.settling = run;
    return run;
  }

  /**
   * The settle itself: plan once (the utilities stand before it — D13),
   * bring every book and supply book to `nowS`, then bill each book across
   * a pen, pay each trunk's sources, and drop the books with nothing left
   * to keep from the roll.
   */
  private async settle(nowS: number): Promise<void> {
    await this.grid?.redispatch();
    for (const book of this.books.values()) book.accrue(nowS);
    const currency = BankingApi.compactCurrency();

    // Streets across a pen bill their locality's treasury, one line per locality.
    const streetsByLocality = new Map<string, Array<{ book: PowerMeter; day: MeterDay }>>();
    let shedChanged = false;
    for (const book of [...this.books.values()]) {
      const day = book.closeDay();
      const utility = await this.utilityOf(book);
      if (utility === null || utility.getPricing() === 'free') continue;
      if (!(await this.acrossPen(book.extent(), utility))) continue;
      if (book.locality() !== '') {
        const list = streetsByLocality.get(book.locality()) ?? [];
        list.push({ book, day });
        streetsByLocality.set(book.locality(), list);
        continue;
      }
      const owner = await ParcelApi.ownerOf(book.extent());
      const payer = await payerOfHolder(owner);
      const premises = await this.premisesName(book.extent(), book.places()[0] ?? '');
      if (!payer.ok) {
        await this.unbillable(book.extent(), utility, `${premises} ${payer.why}`);
        continue;
      }
      await this.billPremises(book, day, utility, payer, premises, currency);
      if (await this.readArrears(book)) shedChanged = true;
    }
    for (const [localityPath, streets] of streetsByLocality) {
      if (await this.billStreets(localityPath, streets, currency)) shedChanged = true;
    }
    await this.payTrunks(currency);

    // A book with nothing left to keep leaves the roll.
    let rolled = false;
    for (const [extent, book] of [...this.books]) {
      if (!book.isIdle() || this.inArrears.has(extent)) continue;
      // Money owed it either way keeps a book on the roll, so the next
      // settle collects it.
      if ((await this.creditOwedMinor(await this.utilityOf(book), extent)) > 0) continue;
      this.books.delete(extent);
      rolled = true;
    }
    if (rolled) this.fileRoll();
    for (const book of this.books.values()) this.fileBook(book);
    if (shedChanged) await this.grid?.redispatch();
  }

  /**
   * ⭐ One premises' day across a pen: arrears first, collected whole when
   * the account covers them; then the day's bill, rounded once — paid if
   * covered, else nothing posts and the whole bill is arrears; then the
   * demand-response credit, the other way.
   */
  private async billPremises(
    book: PowerMeter,
    day: MeterDay,
    utility: Utility,
    payer: Extract<Payer, { ok: true }>,
    premises: string,
    currency: string,
  ): Promise<void> {
    const house = await EmploymentApi.operatingAccountOf(utility);
    const extent = book.extent();
    await this.collectArrears(payer, house, extent, `arrears paid for ${premises}`, currency);
    const billMinor = minorOf(day.cost, currency);
    if (billMinor > 0) {
      const kWh = day.kWh.toFixed(1);
      const paid = await payIfCovered(
        payer.account,
        house,
        billMinor,
        `${kWh} kWh at ${premises}`,
        currency,
      );
      if (paid === null) {
        await ContractApi.writeArrears({
          debtorKey: payer.key,
          debtorKind: payer.kind,
          creditorKey: utility.getAccountPath(),
          origin: extent,
          amountMinor: billMinor,
        });
      }
    }
    if (payer.account === null) return;
    // ⭐ The other way: credits the utility could not pay at an earlier
    // settle are arrears it owes — collected whole when its account covers
    // them, through the same path.
    const utilityAsPayer: Extract<Payer, { ok: true }> = {
      ok: true,
      account: house,
      key: utility.getAccountPath(),
      kind: 'business',
    };
    await this.collectArrears(utilityAsPayer, payer.account, extent, `demand response credit paid for ${premises}`, currency);
    const creditMinor = minorOf(day.credit, currency);
    if (creditMinor > 0) {
      const paid = await payIfCovered(
        house,
        payer.account,
        creditMinor,
        // ⭐ One body, read from both sides (owner ruling 2026-12-03).
        `demand response, ${day.shedKWh.toFixed(1)} kWh shed at ${premises}`,
        currency,
      );
      // ⚠ A credit the utility cannot cover is owed, never dropped (P3) —
      // an arrears row running the other way.
      if (paid === null) {
        await ContractApi.writeArrears({
          debtorKey: utility.getAccountPath(),
          debtorKind: 'business',
          creditorKey: payer.key,
          creditorKind: payer.kind,
          origin: extent,
          amountMinor: creditMinor,
        });
      }
    }
  }

  /** Collect what the payer owes on arrears for `origin`, whole, if their account covers it. */
  private async collectArrears(
    payer: Extract<Payer, { ok: true }>,
    house: string,
    origin: string,
    memo: string,
    currency: string,
  ): Promise<void> {
    const owed = await ContractApi.arrearsOwed(payer.key, origin);
    if (owed === null) return;
    const txId = await payIfCovered(payer.account, house, owed.owedMinor, memo, currency);
    if (txId !== null) await ContractApi.recordRepayment(owed.contractId, owed.owedMinor, txId);
  }

  /**
   * A locality's street lighting across a pen: one line on its treasury for
   * every street of it that drew — `power: street lighting, 1.6 kWh, <it>` —
   * with arrears the same as a premises'. Answers whether a street's
   * arrears flag changed.
   */
  private async billStreets(
    localityPath: string,
    streets: ReadonlyArray<{ book: PowerMeter; day: MeterDay }>,
    currency: string,
  ): Promise<boolean> {
    const first = streets[0];
    if (first === undefined) return false;
    const utility = await this.utilityOf(first.book);
    if (utility === null) return false;
    const locality = await StuffApi.singleton<Stuff>(localityPath);
    if (!(locality instanceof Locality)) {
      await this.unbillable(localityPath, utility, `the street lighting of '${localityPath}' names no locality to pay for it`);
      return false;
    }
    const treasury = await locality.resolveTreasury(currency);
    const payer: Extract<Payer, { ok: true }> = {
      ok: true,
      account: treasury.accountId,
      key: treasury.ownerPath,
      kind: 'organization',
    };
    const name = locality.getPresentation();
    const house = await EmploymentApi.operatingAccountOf(utility);
    await this.collectArrears(payer, house, localityPath, `arrears paid for the street lighting of ${name}`, currency);
    let kWh = 0;
    let cost = 0;
    for (const s of streets) {
      kWh += s.day.kWh;
      cost += s.day.cost;
    }
    const billMinor = minorOf(cost, currency);
    if (billMinor > 0) {
      const paid = await payIfCovered(
        payer.account,
        house,
        billMinor,
        `street lighting, ${kWh.toFixed(1)} kWh, ${name}`,
        currency,
      );
      if (paid === null) {
        await ContractApi.writeArrears({
          debtorKey: payer.key,
          debtorKind: payer.kind,
          creditorKey: utility.getAccountPath(),
          origin: localityPath,
          amountMinor: billMinor,
        });
      }
    }
    let changed = false;
    for (const s of streets) if (await this.readArrears(s.book)) changed = true;
    return changed;
  }

  /**
   * ⭐ Per trunk: each source in another pen is paid its rate × the kWh it
   * carried (its `utility` line); an intertie's kWh × its import price is drained to
   * the central bank — the money leaves the realm — pen or no pen. A free
   * utility pays nothing. Every supply book starts the next day at zero.
   */
  private async payTrunks(currency: string): Promise<void> {
    for (const book of this.supplyBooks.values()) {
      const today = book.today;
      book.today = {};
      const plan = this.grid?.planOfTrunk(book.trunk) ?? null;
      const utility = plan?.utility ?? null;
      if (plan === null || utility === null || utility.getPricing() === 'free') continue;
      const house = await EmploymentApi.operatingAccountOf(utility);
      const pen = holderKeyOf(await ParcelApi.ownerOf(utility.getTemplatePath() ?? ''));
      for (const [path, kWh] of Object.entries(today)) {
        const reading = plan.readings.get(path);
        if (reading === undefined || !(kWh > 0)) continue;
        const minor = minorOf(kWh * reading.rate, currency);
        if (minor <= 0) continue;
        if (reading.payee.kind === 'beyond') {
          if (BankingApi.balanceOf(house).minor < minor) {
            await this.unbillable(path, utility, `${utility.getPresentation()} could not pay for ${kWh.toFixed(1)} kWh imported through ${reading.label}`);
            continue;
          }
          await BankingApi.drain(
            house,
            Money.of(minor, currency),
            `${kWh.toFixed(1)} kWh imported through ${reading.label}`,
            'utility',
          );
          continue;
        }
        const owner = await ParcelApi.ownerOf(path);
        if (holderKeyOf(owner) === pen) continue; // one pen: nothing moves
        const payee = await payerOfHolder(owner);
        if (!payee.ok || payee.account === null) {
          await this.unbillable(path, utility, `${reading.label} ${payee.ok ? 'has no account to be paid into' : payee.why}`);
          continue;
        }
        const paid = await payIfCovered(
          house,
          payee.account,
          minor,
          `${kWh.toFixed(1)} kWh from ${reading.label}`,
          currency,
        );
        if (paid === null) {
          await this.unbillable(path, utility, `${utility.getPresentation()} could not pay ${reading.label} for ${kWh.toFixed(1)} kWh`);
        }
      }
    }
  }

  /** Is premises `extent` billed — across the utility's pen, or a utility that bills its own (D2)? */
  private async acrossPen(extent: string, utility: Utility): Promise<boolean> {
    if (utility.getBillsOwn()) return true;
    const premises = holderKeyOf(await ParcelApi.ownerOf(extent));
    const pen = holderKeyOf(await ParcelApi.ownerOf(utility.getTemplatePath() ?? ''));
    return premises !== pen;
  }

  /** ⭐ The standing rule (G-A): a bill nobody can pay is a recorded authoring diagnostic at each settle. */
  private async unbillable(path: string, utility: Utility, why: string): Promise<void> {
    await DiagnosticApi.record({
      path,
      severity: 'warning',
      channel: 'content-error',
      message: `${utility.getPresentation()}: nothing posts — ${why}`,
    });
  }

  // ---------- filing ----------

  private fileBook(book: PowerMeter): void {
    const path = this.premisesPath(book.extent());
    void this.file(path, book.toData() as unknown as Record<string, unknown>, book.extent()).catch(
      (err: unknown) => CommandApi.reportFailure(err, null, POWER_LEDGER_PATH),
    );
  }

  private fileRoll(): void {
    const roll = { extents: [...this.books.keys()], settledThrough: this.settledThrough };
    void this.file(this.rollPath(), roll, this.rollPath()).catch(
      (err: unknown) => CommandApi.reportFailure(err, null, POWER_LEDGER_PATH),
    );
  }

  private async readData(path: string): Promise<Record<string, unknown> | null> {
    const doc = await DocumentApi.read(path);
    const data = doc?.getData();
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  }

  /**
   * File `data` at `path` now. Single-flight per document: a call while a
   * write is in flight queues the LATEST state for one more write. A failed
   * write is a `persistence` diagnostic on `subject`, never swallowed.
   */
  private file(path: string, data: Record<string, unknown>, subject: string): Promise<void> {
    this.waiting.set(path, data);
    const running = this.inFlight.get(path);
    if (running) return running;
    const run = (async () => {
      try {
        for (let next = this.waiting.get(path); next !== undefined; next = this.waiting.get(path)) {
          this.waiting.delete(path);
          await DocumentApi.saveToRegister(this as unknown as Stuff & Registrar, path, next);
        }
      } catch (err) {
        this.waiting.delete(path);
        await DiagnosticApi.record({
          path: subject,
          severity: 'error',
          channel: 'persistence',
          message: `the power ledger could not file ${path}: ${err instanceof Error ? err.message : String(err)}`,
        });
      } finally {
        this.inFlight.delete(path);
      }
    })();
    this.inFlight.set(path, run);
    return run;
  }
}

/**
 * Every grid appliance in `place` — the place itself if it draws (a walk-in
 * cold room), and whatever draws among its contents at any depth (a lamp on
 * a table, a freezer box inside a fridge). Narrowed on the mixin's marker.
 */
function gridAppliancesIn(place: Stuff): Array<Stuff & GridPowered> {
  const out: Array<Stuff & GridPowered> = [];
  const seen = new Set<string>();
  const visit = (s: Stuff, depth: number): void => {
    if (seen.has(s.stuffId) || depth > APPLIANCE_DEPTH) return;
    seen.add(s.stuffId);
    // What a person carries is not plugged into this place's meter.
    if (s !== place && s.isAgent()) return;
    // ⭐ A charger for sale on a shelf is no load on the shop's meter.
    if (MixinApi.hasMixin(s, GRID_POWERED as never)) {
      const appliance = s as unknown as Stuff & GridPowered;
      if (appliance.isPluggedIn()) out.push(appliance);
    }
    if (MixinApi.isContainer(s)) {
      for (const c of s.getContents()) visit(c as Stuff, depth + 1);
    }
  };
  visit(place, 0);
  return out;
}

/** What an appliance's line is called, one and several, and the words that name it. */
function lineNameOf(appliance: Stuff & GridPowered): LineName {
  const phrase = appliance.presentationPhrase();
  const one = phrase.register === 'proper' ? phrase.stem : `the ${phrase.stem}`;
  const many = phrase.register === 'proper' ? phrase.stem : `the ${phrase.plural ?? `${phrase.stem}s`}`;
  const words = MixinApi.isPerceptible(appliance) ? appliance.getKeywords() : [];
  return { one, many, words: [phrase.stem, ...words] };
}

/**
 * The premises at `path` when it is on a meter — its extent — else `null`: a
 * premises on a feeder, or on its own source (S11), and not off-grid.
 */
function meteredPremises(path: string): string | null {
  if (path === '') return null;
  const power = ParcelApi.powerOf(path);
  if (power.premises === null || power.band === 'off-grid') return null;
  if (power.feeder === '' && power.source === null) return null;
  return power.premises;
}

/** The words `--at` names a held premises by: its name, and its extent's leaf. */
function premisesKeywords(p: HeldPremises): string[] {
  const name = GrammarApi.withoutArticle(p.name).toLowerCase();
  const leaf = (p.extent.split('/').pop() ?? '').toLowerCase();
  return [...new Set([name, leaf, leaf.replace(/-/g, ' ')].filter((w) => w !== ''))];
}

/** ⭐ Several meters and no `--at`: name them, and how to pick (owner's wording pending). */
function whichMeter(held: readonly HeldPremises[]): AnyActRefusal {
  return {
    ok: false,
    reason: `${REASON}/which-meter`,
    facts: { premises: held.map((p) => p.name).join(' · ') },
  };
}

/**
 * ⭐ A premises' name mid-sentence (the transcript's *the general store*):
 * a title that opens with an article (*The General Store*) is a definite
 * description, so it reads lowercase; a proper name (*Hallett's*,
 * *Terminus Registry*) is kept as written. A sentence that opens with it
 * capitalizes only the first letter.
 */
function premisesWords(name: string): string {
  const bare = GrammarApi.withoutArticle(name);
  return bare === name.trim() ? bare : GrammarApi.phrase(bare.toLowerCase(), 'definite').render();
}

/** The key an arrears row names its debtor by — the holder's path. */
function debtorKeyOf(owner: Exclude<ParcelOwner, { kind: 'group' }>): string {
  return owner.templatePath;
}

/**
 * Who pays (or is paid) for a title holder (D2): a person's primary
 * account; a house's operating account; a group, or an organization that
 * keeps no house, has none — and that is said, never skipped.
 */
async function payerOfHolder(owner: ParcelOwner | null): Promise<Payer> {
  if (owner === null) return { ok: false, why: 'has no title holder to bill' };
  switch (owner.kind) {
    case 'player':
      return {
        ok: true,
        account: await BankingApi.primaryAccountIdOf(owner.templatePath),
        key: debtorKeyOf(owner),
        kind: 'player',
      };
    case 'organization': {
      const org = await StuffApi.singleton<Stuff>(owner.templatePath);
      if (org === null || !MixinApi.isBusiness(org)) {
        return { ok: false, why: `is held by '${owner.templatePath}', which keeps no account` };
      }
      return {
        ok: true,
        account: await EmploymentApi.operatingAccountOf(org),
        key: org.getAccountPath(),
        kind: 'business',
      };
    }
    case 'group':
      return { ok: false, why: `is held by the group '${owner.ref ?? owner.name ?? ''}', which has no account` };
  }
}

/** Zorkmids (a float) to minor units, rounded once to the currency's least unit. */
function minorOf(zorkmids: number, currency: string): number {
  if (!(zorkmids > 0)) return 0;
  return Math.round(zorkmids * Currency.of(currency).minorPerUnit);
}

/**
 * Pay `minor` from `from` to `to` as one `payTerms` leg on the `utility`
 * line if `from` covers it — the transaction id — else `null` and nothing
 * posts (Law 2: nothing is ever taken that is not there). `memo` is the one
 * neutral body each side reads with its own prefix (`LedgerEntry.memoFor`).
 */
async function payIfCovered(
  from: string | null,
  to: string,
  minor: number,
  memo: string,
  currency: string,
): Promise<string | null> {
  if (from === null || minor <= 0 || BankingApi.balanceOf(from).minor < minor) return null;
  return BankingApi.payTerms(from, to, Money.of(minor, currency), memo, 'utility');
}

/** The registry's holder key for a title holder — `''` for none. */
function holderKeyOf(owner: ParcelOwner | null): string {
  if (owner === null) return '';
  switch (owner.kind) {
    case 'player':
    case 'organization':
      return `${owner.kind}:${owner.templatePath}`;
    case 'group':
      return `group:${owner.ref ?? owner.name ?? ''}`;
  }
}

/**
 * ⭐ Whether a premises' cost is billed — the pen rule (D2): `free` under
 * a utility that makes power free; `not-billed` when the premises' holder
 * is the utility's (one pen) and it does not bill its own; else `billed`.
 */
async function billingOf(extent: string, utility: Utility | null): Promise<MeterBilling> {
  if (utility === null || utility.getPricing() === 'free') return 'free';
  if (utility.getBillsOwn()) return 'billed';
  const premises = holderKeyOf(await ParcelApi.ownerOf(extent));
  const pen = holderKeyOf(await ParcelApi.ownerOf(utility.getTemplatePath() ?? ''));
  return premises !== '' && premises === pen ? 'not-billed' : 'billed';
}

/** The supply as the holder reads it. */
function supplyOf(book: PowerMeter): MeterSupply {
  if (book.isShedWhole()) return 'shed';
  if (book.shedLinesNow().length > 0) return 'short';
  return book.isLive() ? 'live' : 'dark';
}

/** Watts worded: `410` W under a kilowatt, else kW to the hundredth, trimmed (`1.5`, `1.73`). */
function wattsWorded(w: number): { figure: string; unit: string } {
  if (w < 1000) return { figure: String(Math.round(w)), unit: 'W' };
  return { figure: String(Number((w / 1000).toFixed(2))), unit: 'kW' };
}

/** A source's watts as its readings say them — *380 W*, *3.1 kW*, *2 kW*. */
function sourceWatts(w: number): string {
  return w >= 1000 ? `${Number((w / 1000).toFixed(1))} kW` : `${Math.round(w)} W`;
}

/** A place in an order as a word — `first`, `second`, … `10th`, `11th`. */
function ordinalOf(n: number): string {
  for (const [word, at] of GrammarApi.ORDINAL_WORDS) if (at === n) return word;
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${suffix}`;
}

/** `the shop lights` → `The shop lights`. */
function capitalized(text: string): string {
  return text.length === 0 ? text : `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** Game-seconds now, or 0 before the clock is up. */
function gameNowS(): number {
  try {
    return WorldClockApi.getNow().rawValue();
  } catch {
    // @quiet before the clock is up there is no now: 0 is a book's "never
    // true as of anything", and its first accrual starts it (the grid's rule).
    return 0;
  }
}

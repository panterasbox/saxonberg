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
 * The platform's `power` verb asks this ledger — the one row at
 * `/system/energy/idea/meter/power`, found by its branch — through the
 * kernel `MeterKeeper` protocol: a premises' meter as its holder reads it,
 * and the three writes (the order, enrolling, withdrawing). **Who may** is
 * decided once, here: whoever the premises' title admits
 * (`AccessApi.canAtPath`). The order and enrollment belong to a holder: the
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
 * ⚠ The midnight settle is the billing wave's.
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
import {
  MeterKeeperMixin,
  type MeterAnswer,
  type MeterBilling,
  type MeterEnrollmentFacts,
  type MeterLineView,
  type MeterOrderFacts,
  type MeterSupply,
  type MeterView,
} from '@saxonberg/server/mud/lib/supply/MeterKeeper';
import type { AnyActRefusal } from '@saxonberg/server/mud/lib/craft/ActPlan';
import type { ParcelOwner } from '@saxonberg/server/mud/lib/parcel/ParcelRecord';
import {
  PowerMeter,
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
  /** Its posture — the class it sheds in. */
  band?: string;
  /** In arrears — it sheds first. */
  arrears?: boolean;
  /** Enrolled in the utility's demand response. */
  enrolled?: boolean;
  /** Its holder's posted order. */
  order?: string[];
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

/** A premises' meter, resolved for one `power` call. */
interface Resolved {
  ok: true;
  extent: string;
  book: PowerMeter;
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
    })();
    this.opening = started;
    void started.catch(() => {
      if (this.opening === started) this.opening = null;
    });
    return started;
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
    for (const book of this.books.values()) for (const p of book.places()) out.add(p);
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
      band: b.band(),
      arrears: b.inArrears(),
      enrolled: b.isEnrolled(),
      order: [...b.order()],
    }));
  }

  /**
   * ⭐ D18 at every dispatch: a book whose premises' title has changed
   * hands since its order and enrollment were posted clears them.
   */
  public async checkHolders(): Promise<void> {
    for (const book of [...this.books.values()]) {
      if (book.holdFor(holderKeyOf(await ParcelApi.ownerOf(book.extent())))) this.fileBook(book);
    }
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
   * stands at the extent.
   */
  public async premisesName(extent: string, fallbackPath: string): Promise<string> {
    // The extent's own row, when one is authored (a premises zone usually
    // is: *The General Store*); otherwise the place the reader stands in.
    const at =
      (await Template.findByPath(extent)) !== null
        ? await StuffApi.singleton<Stuff>(extent)
        : StuffApi.findByTemplatePath(fallbackPath);
    return at?.getPresentation() ?? extent;
  }

  // ---------- the meter keeper (S17) ----------

  /**
   * Resolve the meter of the premises at `placePath` for `giver`: there is
   * one (a premises on a feeder), and the title admits them. Opens a book
   * for a premises that has never drawn, and clears an order and enrollment
   * posted for a holder who no longer holds it (D18).
   */
  private async resolve(
    giver: Stuff,
    placePath: string,
    write: boolean,
  ): Promise<Resolved | AnyActRefusal> {
    if (placePath === '') return NO_METER;
    const power = ParcelApi.powerOf(placePath);
    const extent = power.premises;
    if (extent === null || power.band === 'off-grid' || power.feeder === '') return NO_METER;
    const admitted = await AccessApi.canAtPath(giver, write ? 'write-document' : 'read', extent);
    if (!admitted) return NOT_YOURS;
    await this.open();
    const nowS = gameNowS();
    let book = this.books.get(extent);
    if (book === undefined) {
      book = this.openBook(extent, power.feeder, nowS);
      book.cite(power.feeder, book.ceilingW(), nowS, power.band);
      this.fileBook(book);
      // A premises the grid has never planned: plan it, so its utility and
      // rate are known.
      await this.grid?.redispatch();
    }
    if (book.holdFor(holderKeyOf(await ParcelApi.ownerOf(extent)))) {
      this.fileBook(book);
      await this.grid?.redispatch();
    }
    book.accrue(nowS);
    return { ok: true, extent, book };
  }

  /** The utility serving a book, stood up by its row; `null` for none. */
  private async utilityOf(book: PowerMeter): Promise<Utility | null> {
    const path = book.utility();
    if (path === '') return null;
    const u = await StuffApi.singleton<Stuff>(path);
    return u instanceof Utility ? u : null;
  }

  /** ⭐ `power` — the premises' meter as its holder reads it. */
  public override async meterFor(giver: Stuff, placePath: string): Promise<MeterAnswer<MeterView>> {
    const at = await this.resolve(giver, placePath, false);
    if (!at.ok) return at;
    const { extent, book } = at;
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
    return {
      ok: true,
      facts: {
        premises: await this.premisesName(extent, placePath),
        band: book.band(),
        feeder: book.feeder(),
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
        arrears: null,
      },
    };
  }

  /** ⭐ `power order <appliance> <position>` — place a line in the order, or take it out. */
  public override async placeInOrder(
    giver: Stuff,
    placePath: string,
    word: string,
    position: string,
  ): Promise<MeterAnswer<MeterOrderFacts>> {
    const at = await this.resolve(giver, placePath, true);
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
    placePath: string,
  ): Promise<MeterAnswer<MeterEnrollmentFacts>> {
    return this.setEnrollment(giver, placePath, true);
  }

  /** ⭐ `power withdraw` — opt the premises out. */
  public override async withdraw(
    giver: Stuff,
    placePath: string,
  ): Promise<MeterAnswer<MeterEnrollmentFacts>> {
    return this.setEnrollment(giver, placePath, false);
  }

  private async setEnrollment(
    giver: Stuff,
    placePath: string,
    enrolled: boolean,
  ): Promise<MeterAnswer<MeterEnrollmentFacts>> {
    const at = await this.resolve(giver, placePath, true);
    if (!at.ok) return at;
    const { extent, book } = at;
    const premises = await this.premisesName(extent, placePath);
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

  // ---------- filing ----------

  private fileBook(book: PowerMeter): void {
    const path = this.premisesPath(book.extent());
    void this.file(path, book.toData() as unknown as Record<string, unknown>, book.extent()).catch(
      (err: unknown) => CommandApi.reportFailure(err, null, POWER_LEDGER_PATH),
    );
  }

  private fileRoll(): void {
    void this.file(this.rollPath(), { extents: [...this.books.keys()] }, this.rollPath()).catch(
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
    if (MixinApi.hasMixin(s, GRID_POWERED as never)) {
      out.push(s as unknown as Stuff & GridPowered);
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

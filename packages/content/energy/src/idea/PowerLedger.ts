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
 * ⚠ The order, the enrollment and the meter-keeper seam are the shedding
 * wave's; the midnight settle is the billing wave's.
 *
 * See [docs/subsystems/energy.md].
 */

import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import { SingletonMixin } from '@saxonberg/server/mud/lib/stuff/Singleton';
import { RegistrarMixin, type Registrar } from '@saxonberg/server/mud/lib/document/Registrar';
import { DocumentApi } from '@saxonberg/server/mud/api/document';
import { DiagnosticApi } from '@saxonberg/server/mud/api/diagnostics';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';
import type { VetoResult } from '@saxonberg/server/mud/lib/errors';
import { PowerMeter, type MeterEntry, type PowerMeterData } from '../lib/PowerMeter';
// ⚠ Type-only: a value import of GridPowered would close the cycle
// GridPowered → GridCatalogue → PowerLedger → GridPowered, and a cycle in a
// dynamically loaded class's graph hangs the class loader (found by the
// terminus destination-naming suite). So the ledger names the mixin by its
// registered name, as any reader of a pack mixin does (`MixinApi.hasMixin`).
import type { GridPowered } from '../lib/GridPowered';

/** The ledger's row — the power meter keeper's (the `/idea/meter/` roster). */
export const POWER_LEDGER_PATH = '/system/energy/idea/meter/power';

/** What a premises is asking of its feeder. */
export interface PremisesLoad {
  extent: string;
  /** The feeder node metering it. */
  feeder: string;
  /** Watts asked — its posted draws, capped by its posture. */
  loadW: number;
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

export default class PowerLedger extends RegistrarMixin(SingletonMixin(Idea)) {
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

  /** The grid's history is never culled. */
  public canEvict(): VetoResult {
    return { ok: false, reason: 'the grid ledger is a system record' };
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
        byLine.set(line, {
          line,
          label: appliance.getPresentation(),
          count: 1,
          drawW: w,
        });
      }
    }

    let book = this.books.get(extent);
    if (book === undefined) {
      if (byLine.size === 0) return null; // nothing drew here, and nothing had
      book = new PowerMeter({ extent, feeder: power.feeder, lastS: nowS });
      this.books.set(extent, book);
      this.fileRoll();
    }
    if (ceilingW > 0 || book.ceilingW() === 0) {
      book.cite(power.feeder, ceilingW > 0 ? ceilingW : book.ceilingW(), nowS);
    }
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

  /** What each premises with a book is asking of its feeder. */
  public premisesLoads(): PremisesLoad[] {
    return [...this.books.values()].map((b) => ({
      extent: b.extent(),
      feeder: b.feeder(),
      loadW: b.loadW(),
    }));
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
      void this.file(this.supplyPath(book.trunk), { ...book }, this.supplyPath(book.trunk));
    }
  }

  // ---------- filing ----------

  private fileBook(book: PowerMeter): void {
    const path = this.premisesPath(book.extent());
    void this.file(path, book.toData() as unknown as Record<string, unknown>, book.extent());
  }

  private fileRoll(): void {
    void this.file(this.rollPath(), { extents: [...this.books.keys()] }, this.rollPath());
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

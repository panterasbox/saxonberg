/**
 * CultureCatalogue — the singleton that serves the `culture` documents
 * (any pack's `cultures/` folder, at any depth — the canonical ones under
 * `/culture/<people>/cultures/`), reached as `CultureApi.cultures()`. What a
 * culture IS: `lib/culture/Culture.ts`.
 *
 * ⭐ A culture is named by its path and read the first time a reference
 * names it (an upbringing, a language's `culture:`), then kept — and
 * forgotten by an edit's go-live, so a CMS change reaches the next read.
 *
 * ⭐⭐ **The holiday index (D-P36).** Everyone's `calendar` shows every
 * culture's holidays, so reading them by walking the culture rows would
 * cost each `calendar` in proportion to the world for a one-line answer.
 * The catalogue keeps an index instead — game day of the year → the
 * holidays on it — built from ONE read of the kind on first use (load on
 * use, P7; never a boot list) and dropped only by {@link forget}, which is
 * the go-live of a culture row written or installed. A `calendar` is one
 * lookup in it.
 *
 * ⛔ **P29's fence.** A `culture` document anyone may write under their
 * own extent would otherwise put a line on everyone's calendar. Only a
 * culture under `/culture` (the canonical ones) or under a PUBLISHED
 * locality's extent (`/world/…`) is shown — never `/home` or `/studio`,
 * which the index never holds. Publication is asked at the READ, never the
 * build: a place taken offline drops its people's holidays from the next
 * `calendar`, and one published later adds them, without a rebuild.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import { Culture } from '../../../lib/culture/Culture';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import type { Holiday } from '../../../lib/culture/Holiday';
import { DefaultCalendar } from '../../../lib/time/DefaultCalendar';
import { ParcelApi } from '../../../api/parcel';

/** What the calendar's holiday lines read: today's, else the next day that has any. */
export interface HolidayLookup {
  /** Every holiday on today's game day (a line each). */
  today: Holiday[];
  /** Every holiday on the next game day that has one (a line each); empty when none is kept. */
  next: Holiday[];
  /** Game days until `next` (1 = tomorrow); 0 when `next` is empty. */
  inDays: number;
}

/** The index: game day of the year → the holidays on it, and the days in order. */
interface HolidayIndex {
  byDay: Map<number, Holiday[]>;
  days: number[];
}

export default class CultureCatalogue extends DocumentCatalogue<Culture> {
  /** A reference catalogue everyone reads (the commons). */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'culture';

  // `#` (CLAUDE.md special case 3), as the base's memory: the index is the
  // catalogue's own and outlives any one instance (an HMR swap, a test's
  // clearAll), so a forget on one reaches the next reader.
  static #index: HolidayIndex | null = null;
  static #building: Promise<HolidayIndex> | null = null;
  /** Bumped by every forget, so a build begun before an edit is not kept. */
  static #generation = 0;

  /**
   * ⛔ P29: may a culture at `path` put a holiday on everyone's calendar?
   * The canonical tree, or a published locality's extent; never a home or
   * a studio.
   */
  private fenced(path: string): boolean {
    if (path.startsWith('/culture/')) return true;
    return path.startsWith('/world/') && ParcelApi.isPathPublished(path);
  }

  /** The index, built once from one read of the kind. */
  private async index(): Promise<HolidayIndex> {
    if (CultureCatalogue.#index) return CultureCatalogue.#index;
    if (CultureCatalogue.#building) return CultureCatalogue.#building;
    const generation = CultureCatalogue.#generation;
    const cal = DefaultCalendar.singleton();
    const build = (async (): Promise<HolidayIndex> => {
      const byDay = new Map<number, Holiday[]>();
      for (const culture of await this.all()) {
        // ⚠ Not the publish fence: a locality published after the build
        // would never add its holidays. A home or a studio never enters;
        // publication is asked at the read.
        if (culture.path.startsWith('/home/') || culture.path.startsWith('/studio/')) continue;
        for (const h of culture.holidays()) {
          const day = h.dayOfYear(cal);
          if (day === null) continue;
          const on = byDay.get(day);
          if (on) on.push(h);
          else byDay.set(day, [h]);
        }
      }
      const days = [...byDay.keys()].sort((a, b) => a - b);
      for (const on of byDay.values()) on.sort((a, b) => a.label().localeCompare(b.label()));
      return { byDay, days };
    })();
    CultureCatalogue.#building = build;
    try {
      const built = await build;
      if (generation === CultureCatalogue.#generation) CultureCatalogue.#index = built;
      return built;
    } finally {
      if (CultureCatalogue.#building === build) CultureCatalogue.#building = null;
    }
  }

  /** ⭐ Every holiday on the game calendar — from the index, fenced at the read (P29). */
  public async holidays(): Promise<Holiday[]> {
    const { byDay, days } = await this.index();
    return days.flatMap((d) => byDay.get(d) ?? []).filter((h) => this.fenced(h.culturePath));
  }

  /**
   * ⭐ The calendar's holiday lines at `nowS`: today's holidays, and the
   * next game day after today that has any, counted in game days (G13). One
   * index lookup — never a walk over the cultures (D-P36).
   */
  public async nextHoliday(nowS: number): Promise<HolidayLookup> {
    const cal = DefaultCalendar.singleton();
    const { byDay, days } = await this.index();
    const kept = (d: number): Holiday[] => (byDay.get(d) ?? []).filter((h) => this.fenced(h.culturePath));
    const today = days.flatMap((d) => kept(d)).filter((h) => h.isOn(nowS, cal));
    let next: Holiday[] = [];
    let inDays = 0;
    for (const d of days) {
      const on = kept(d);
      const falls = on[0]?.nextAfter(nowS, cal);
      if (!falls) continue;
      if (next.length === 0 || falls.inDays < inDays) {
        next = on;
        inDays = falls.inDays;
      }
    }
    return { today, next, inDays };
  }

  /** The go-live of a culture row written or installed: forget it, and drop the holiday index with it. */
  public override forget(paths?: readonly string[]): void {
    super.forget(paths);
    CultureCatalogue.#generation += 1;
    CultureCatalogue.#index = null;
    CultureCatalogue.#building = null;
  }

  /** Read one culture's data — the installer's and a save's check; throws naming what is wrong. */
  public parse(data: Record<string, unknown>, path: string): Culture {
    return new Culture(data, path);
  }
}

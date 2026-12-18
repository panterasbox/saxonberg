/**
 * BuildVersion — **the build that is running, in words** (live-ops S2, D3).
 *
 * *Saxonberg 2026.51 · alpha*: the year and ISO week of the running build's
 * commit, told in **Pacific time** (the one zone the surface names — a
 * reader derives the week from the dates the game prints), with the phase
 * beside it. ⭐ The first word is the GAME's name (`game.name` — *Pantera's
 * Box* on our box), not the platform's: a deployment's version is its
 * game's, at this week's build. Unnamed, it is *Saxonberg*. Four forms,
 * one wording:
 *
 *   - `label()` — *Saxonberg 2026.51 · alpha* (the status bar's tooltip,
 *     `help`'s first line, the front page);
 *   - `short()` — *2026.51 · alpha* (the status bar's right end);
 *   - `stamp()` — *2026.51+4c758d6* (a ledger row, a log line);
 *   - `tag()` — *2026.51.N*, `N` the reboots this week (D18) — the
 *     Friday release's tag; it appears only in the notes.
 *
 * ⭐ The version is READ, never stamped: `MasterFollower` reads `HEAD`'s sha
 * and committer date through `GitApi.head()` at boot and after every
 * advance (D3). With no checkout and no image stamp, this is the **null
 * build** ({@link BuildVersion.NONE}): every form is empty and every
 * surface omits the line — never a made-up one.
 *
 * A value object: immutable, built by its constructor, never stored as
 * itself (an `UpdateEvent` row carries its `stamp()`).
 */

import type { StreamBuild } from '@saxonberg/types';
import { WallTime } from '../time/WallTime';

/**
 * The one zone the version's week — and every clock time the live-ops
 * surface prints (*live since*, *5:00 a.m. Pacific*) — is told in (D3; the
 * instance's zone as a setting is deferred).
 */
export const PACIFIC_ZONE = 'America/Los_Angeles';
const VERSION_ZONE = PACIFIC_ZONE;

const DAY_MS = 86_400_000;

/** The label's first word when the deployment names no game: the platform's own name. */
const UNNAMED = 'Saxonberg';

/** What a known build is made from. */
export interface BuildVersionFields {
  /** The running commit's full sha. */
  sha: string;
  /** The commit's committer date, ISO-8601. */
  at: string;
  /** The phase label (`version.phase` — `alpha`). */
  phase: string;
  /** The game's name (`game.name`), the label's first word; empty → *Saxonberg*. */
  name?: string;
  /** The `boot` rows of this build's week before this process's, `.N` (D18). */
  restartsThisWeek: number;
  /**
   * The client bundle the box serves (D15: its `build.json`'s `sha`), when
   * it serves a stamped one — the build a connected client compares its own
   * against to offer a refresh once.
   */
  client?: string;
}

export class BuildVersion {
  /** ⭐ The null build: no checkout, no image stamp. Every form is empty. */
  static readonly NONE = new BuildVersion(null);

  /** The ISO week-year (the year a week-53 or week-1 build belongs to). 0 on the null build. */
  public readonly year: number;
  /** The ISO week, 1–53. 0 on the null build. */
  public readonly week: number;
  public readonly phase: string;
  /** The game's name (`game.name`), or empty when the deployment names none. */
  public readonly name: string;
  public readonly sha: string;
  public readonly at: string;
  public readonly restartsThisWeek: number;
  /** The served client bundle's sha (D15), or empty when the box serves no stamped bundle. */
  public readonly client: string;

  constructor(fields: BuildVersionFields | null) {
    const atMs = fields ? Date.parse(fields.at) : NaN;
    if (!fields || !fields.sha || Number.isNaN(atMs)) {
      this.year = 0;
      this.week = 0;
      this.phase = '';
      this.name = '';
      this.sha = '';
      this.at = '';
      this.restartsThisWeek = 0;
      this.client = '';
      return;
    }
    const [year, week] = isoWeekOf(new WallTime('', '', VERSION_ZONE).dateAt(atMs));
    this.year = year;
    this.week = week;
    this.phase = fields.phase.trim();
    this.name = fields.name?.trim() ?? '';
    this.sha = fields.sha.trim();
    this.at = fields.at;
    this.restartsThisWeek = Math.max(0, Math.floor(fields.restartsThisWeek));
    this.client = fields.client?.trim() ?? '';
  }

  /** Is there a build to name? False on the null build. */
  isKnown(): boolean {
    return this.sha !== '';
  }

  /** The commit's seven-character name (*4c758d6*), or empty. */
  shortSha(): string {
    return this.sha.slice(0, 7);
  }

  /** *2026.51* — the year and ISO week, or empty. */
  weekName(): string {
    return this.isKnown() ? `${this.year}.${String(this.week).padStart(2, '0')}` : '';
  }

  /** *2026.51 · alpha* (the phase omitted when unset), or empty. */
  short(): string {
    if (!this.isKnown()) return '';
    return this.phase ? `${this.weekName()} · ${this.phase}` : this.weekName();
  }

  /** *Pantera's Box 2026.51 · alpha* (*Saxonberg …* when the game is unnamed), or empty. */
  label(): string {
    return this.isKnown() ? `${this.name || UNNAMED} ${this.short()}` : '';
  }

  /** The build as the wire carries it (`StreamBuild`), or null on the null build. */
  toStreamBuild(): StreamBuild | null {
    return this.isKnown() ? { sha: this.sha, at: this.at, version: this.short(), name: this.name } : null;
  }

  /** *2026.51+4c758d6*, or empty. */
  stamp(): string {
    return this.isKnown() ? `${this.weekName()}+${this.shortSha()}` : '';
  }

  /** *2026.51.N*, or empty. */
  tag(): string {
    return this.isKnown() ? `${this.weekName()}.${this.restartsThisWeek}` : '';
  }

  /** The same build under the deployment's words as they stand (`version.phase`, `game.name` moved). */
  withWords(phase: string, name: string): BuildVersion {
    if (!this.isKnown() || (phase.trim() === this.phase && name.trim() === this.name)) return this;
    return new BuildVersion({
      sha: this.sha,
      at: this.at,
      phase,
      name,
      restartsThisWeek: this.restartsThisWeek,
      ...(this.client ? { client: this.client } : {}),
    });
  }
}

/**
 * The ISO-8601 week-year and week of a civil date `YYYY-MM-DD`: the week
 * runs Monday–Sunday and belongs to the year holding its Thursday.
 */
function isoWeekOf(civil: string): [number, number] {
  const [y, m, d] = civil.split('-').map(Number) as [number, number, number];
  const dayMs = Date.UTC(y, m - 1, d);
  const weekday = (new Date(dayMs).getUTCDay() + 6) % 7; // Monday = 0
  const thursdayMs = dayMs + (3 - weekday) * DAY_MS;
  const weekYear = new Date(thursdayMs).getUTCFullYear();
  const week = Math.floor((thursdayMs - Date.UTC(weekYear, 0, 1)) / (7 * DAY_MS)) + 1;
  return [weekYear, week];
}

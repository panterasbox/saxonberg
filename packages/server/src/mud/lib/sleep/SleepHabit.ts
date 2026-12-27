/**
 * SleepHabit — ⭐ **how a kind sleeps** (organism-sleep D3, D7, D21): the
 * hours a day it needs, how long one bout runs, whether it sleeps on its
 * feet, how deeply, what it beds down in, and the circadian band that
 * says when its rest phase falls.
 *
 * Built once per `Species` by `getSleepHabit()` from the row's values; a
 * species that does not sleep has no habit (`null`). Pure: no Api call,
 * no clock read, no Stuff reference — every caller passes the hour of
 * day and the shipped dials.
 *
 * A kind's amounts SCALE the shipped dials; there is no new dial (D3):
 * the drain × `16 / (24 − need)`, the refill × `8 / need` — both 1 for a
 * person, whose need is the shipped eight hours.
 */

import type { WakeCause } from '../vitals/Vitals';

/** How a sleeper wakes: `deep` only as a person does; `light` also to a footstep. */
export const SLEEP_DEPTHS = ['light', 'deep'] as const;
export type SleepDepth = (typeof SLEEP_DEPTHS)[number];

/** Where an hour falls in a kind's day. `none` — no rest phase (cathemeral, aperiodic, unset). */
export type SleepPhase = 'active' | 'rest' | 'none';

/** What reaches a sleeper: a sound (its level and words), an arrival (its pace), or a touch on the body itself. */
export interface SleepStimulus {
  db?: number;
  text?: string;
  pace?: string;
  /** Felt on the skin: a watch tapping at the wrist it is on. */
  felt?: true;
}

/** The shipped `sleep.*` dials the habit's arithmetic reads; the caller supplies them. */
export interface SleepDials {
  drainPctPerH: number;
  refillPctPerH: number;
  activeFactor: number;
  restFactor: number;
  drowsyPct: number;
  exhaustedPct: number;
}

/** The shipped values of {@link SleepDials} (platform `settings/body/body.yaml`). */
export const SHIPPED_SLEEP_DIALS: SleepDials = {
  drainPctPerH: 3.704,
  refillPctPerH: 12.5,
  activeFactor: 1,
  restFactor: 1.25,
  drowsyPct: 70,
  exhaustedPct: 10,
};

/**
 * What a stimulus is weighed against (D9): the name's loudness
 * (`sleep.wakeNameDb`), a shout's source level, and the exposure of the
 * arrival's pace (`PerceptionApi.motionExposure`, computed by the caller).
 */
export interface WakeDials {
  nameDb: number;
  shoutDb: number;
  exposure: number;
}

/** Active windows by band, as `[from, to)` calendar hours (D7). */
const ACTIVE_WINDOWS: Record<string, [number, number][]> = {
  diurnal: [[6, 18]],
  nocturnal: [[18, 24], [0, 6]],
  crepuscular: [[4, 8], [16, 20]],
};

/** A level the placement never drains an active body below (D6). */
const PLACED_ACTIVE_FLOOR = 45;
/** The level a placed sleeper / a placed rester awake is given (D6). */
const PLACED_ASLEEP_PCT = 55;
const PLACED_AWAKE_PCT = 75;

export class SleepHabit {
  /** Hours a day this kind sleeps. */
  public readonly needH: number;
  /** Hours one bout runs. */
  public readonly boutH: number;
  /** Whether it sleeps on its feet. */
  public readonly standing: boolean;
  /** How it wakes. */
  public readonly depth: SleepDepth;
  /** The words of what it beds down in (empty: where it stands). */
  public readonly cover: readonly string[];
  /** Its circadian band (`''` unset). */
  public readonly band: string;

  constructor(o: {
    needH: number;
    boutH: number;
    standing?: boolean;
    depth?: SleepDepth;
    cover?: readonly string[];
    band?: string;
  }) {
    if (!(o.needH > 0 && o.needH < 24)) throw new Error(`sleepNeed: ${o.needH} — hours a day, above 0 and under 24`);
    if (!(o.boutH > 0 && o.boutH <= o.needH)) throw new Error(`sleepBout: ${o.boutH} — hours, above 0 and no more than the need (${o.needH})`);
    this.needH = o.needH;
    this.boutH = o.boutH;
    this.standing = o.standing ?? false;
    this.depth = o.depth ?? 'light';
    this.cover = [...(o.cover ?? [])];
    this.band = o.band ?? '';
  }

  /** Where `hour` (0–24) falls in this kind's day (D7). */
  public phaseAt(hour: number): SleepPhase {
    const windows = ACTIVE_WINDOWS[this.band];
    if (!windows) return 'none';
    const h = ((hour % 24) + 24) % 24;
    return windows.some(([a, b]) => h >= a && h < b) ? 'active' : 'rest';
  }

  /** The drain's scale against a person's (D3): `16 / (24 − need)`. */
  public drainScale(): number {
    return 16 / (24 - this.needH);
  }

  /** The refill's scale against a person's (D3): `8 / need`. */
  public refillScale(): number {
    return 8 / this.needH;
  }

  /** Reserve % drained per hour awake at `hour`. */
  public drainPerH(hour: number, d: SleepDials): number {
    const phase = this.phaseAt(hour);
    const f = phase === 'active' ? d.activeFactor : phase === 'rest' ? d.restFactor : 1;
    return d.drainPctPerH * this.drainScale() * f;
  }

  /**
   * ⭐ **The rule** (D7): the clock and the pressure agree. In the rest
   * phase (or with none) a body is due under *drowsy*; in its active
   * phase only under *exhausted*.
   */
  public due(levelPct: number, hour: number, d: SleepDials): boolean {
    return this.phaseAt(hour) === 'active' ? levelPct < d.exhaustedPct : levelPct < d.drowsyPct;
  }

  /**
   * ⭐ **A span nobody lived, placed on the rhythm** (D6) — deterministic,
   * no draw. Active: awake, drained by the hours into the active window
   * (floored). Rest (or none): a single-bout kind is asleep inside a
   * window of `need` hours centered in its rest span; a napping kind is
   * asleep for `bout` in every `bout × restHours / need`.
   */
  public placedAt(hourOfDay: number, d: SleepDials): { asleep: boolean; levelPct: number } {
    const h = ((hourOfDay % 24) + 24) % 24;
    const span = this.spanAt(h);
    if (this.phaseAt(h) === 'active') {
      const level = 100 - this.drainPerH(h, d) * span.into;
      return { asleep: false, levelPct: Math.max(PLACED_ACTIVE_FLOOR, level) };
    }
    let asleep: boolean;
    if (this.boutH >= this.needH) {
      const win = Math.min(this.needH, span.length);
      const start = (span.length - win) / 2;
      asleep = span.into >= start && span.into < start + win;
    } else {
      const restHours = this.restHours();
      const cycle = (this.boutH * restHours) / this.needH;
      asleep = cycle <= this.boutH || span.into % cycle < this.boutH;
    }
    return { asleep, levelPct: asleep ? PLACED_ASLEEP_PCT : PLACED_AWAKE_PCT };
  }

  /**
   * What, if anything, a stimulus wakes this sleeper to (D9): anything it
   * feels → `shaken`; its own
   * name aloud → `name`; anything at a shout or louder → `disturbed`; an
   * arrival with any exposure → `disturbed`, for a light sleeper only.
   */
  public wakesTo(s: SleepStimulus, ownName: string | null, w: WakeDials): WakeCause | null {
    if (s.felt === true) return 'shaken';
    const db = s.db ?? 0;
    if (ownName && s.text && db >= w.nameDb) {
      const esc = ownName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // A whole word; hyphens and letters are word characters (`wire-ada-3` is one name).
      if (new RegExp(`(^|[^\\w-])${esc}($|[^\\w-])`, 'i').test(s.text)) return 'name';
    }
    if (db >= w.shoutDb) return 'disturbed';
    if (s.pace !== undefined && this.depth === 'light' && w.exposure > 0) return 'disturbed';
    return null;
  }

  /**
   * ⭐ The level, %, of one of this kind that keeps its hours: up through its
   * active span and into the next, asleep for the last of it, full when that
   * ends. What a body is short of sleep against.
   */
  public restedAt(hourOfDay: number, d: SleepDials): number {
    const h = ((hourOfDay % 24) + 24) % 24;
    const phase = this.phaseAt(h);
    if (phase === 'none') return d.drowsyPct;
    const span = this.spanAt(h);
    if (phase === 'active') return Math.max(0, 100 - this.drainPerH(h, d) * span.into);
    const upH = (24 - this.restHours()) / (ACTIVE_WINDOWS[this.band]?.length ?? 1);
    const lateH = Math.max(0, span.length - this.needH);
    const atBedtime =
      100 - d.drainPctPerH * this.drainScale() * (d.activeFactor * upH + d.restFactor * Math.min(span.into, lateH));
    const asleepH = Math.max(0, span.into - lateH);
    return Math.min(100, Math.max(0, atBedtime) + d.refillPctPerH * this.refillScale() * asleepH);
  }

  /** Hours a day in the rest phase (24 with none). */
  private restHours(): number {
    const windows = ACTIVE_WINDOWS[this.band];
    if (!windows) return 24;
    return 24 - windows.reduce((n, [a, b]) => n + (b - a), 0);
  }

  /** The contiguous same-phase span `h` sits in: its length and the hours into it. */
  private spanAt(h: number): { length: number; into: number } {
    const phase = this.phaseAt(h);
    if (phase === 'none') return { length: 24, into: h };
    // The hours where the phase changes, on the 24-hour circle.
    const edges = [...new Set((ACTIVE_WINDOWS[this.band] ?? []).flat().map((x) => x % 24))]
      .filter((e) => this.phaseAt(e) !== this.phaseAt(e - 1e-6))
      .sort((x, y) => x - y);
    const back = Math.min(...edges.map((e) => (((h - e) % 24) + 24) % 24));
    const fwd = Math.min(...edges.map((e) => (((e - h) % 24) + 24) % 24 || 24));
    return { length: back + fwd, into: back };
  }
}

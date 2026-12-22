/**
 * Norms — ⭐ **what a place expects of the people who use it**, as data
 * (sanitation D16; requirements pattern 2, decision 28).
 *
 * An author declares, per place or on a zone above it, the worst state a
 * user may leave it in (`upkeep`, a soil band) and whether staff must wash
 * (`staffWash`). A dive bar's restroom tolerates *marked*; the lounge
 * expects *clean*; anywhere food is served, staff wash.
 *
 * ⭐⭐ The engine never refuses on a norm. A norm is read by the seats that
 * raise the commons beats (`soil`, `tidy`): a producer compares the state
 * to the norm and hands the matcher a beat only past it, with the norm and
 * the band as params — so the same unflushed bowl is a trope in the lounge
 * and nothing in the dive bar. Tropes stay venue-blind.
 *
 * IS: the authored record and its check. IS NOT: the default (the place's
 * `normFor`), or anything a person is stopped by.
 *
 * Other dimensions (dress, quiet, smoking) are a key here and a producer
 * that reads it — code, so they are not rows.
 */

import { SOIL_BANDS, type SoilBand } from '../cleanliness/Soilable';

/** The authored record: each dimension a place sets. */
export interface NormRecord {
  /** The worst soil band a user may leave it in. */
  upkeep?: SoilBand;
  /** Whether the staff of a Business operating here must wash. */
  staffWash?: boolean;
}

/** A dimension a place may set. */
export type NormDimension = keyof NormRecord;

/**
 * ⭐ An authored `norms:` record, checked once where it is set — a place's
 * and a zone's alike (the {@link Amenities} shape). An unknown dimension or
 * a value of the wrong shape throws: the hydrator would otherwise keep a
 * word no producer ever reads.
 */
export class Norms {
  private readonly record: NormRecord;

  constructor(raw: unknown) {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new TypeError(`norms: expected a record of dimensions, got ${JSON.stringify(raw)}`);
    }
    const out: NormRecord = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (key === 'upkeep') {
        const band = SOIL_BANDS.find((b) => b === value);
        if (band === undefined) {
          throw new TypeError(`norms.upkeep: expected one of ${SOIL_BANDS.join(', ')}, got ${JSON.stringify(value)}`);
        }
        out.upkeep = band;
      } else if (key === 'staffWash') {
        if (typeof value !== 'boolean') {
          throw new TypeError(`norms.staffWash: expected true or false, got ${JSON.stringify(value)}`);
        }
        out.staffWash = value;
      } else {
        throw new TypeError(`norms: '${key}' is not a dimension a place sets (upkeep, staffWash)`);
      }
    }
    this.record = out;
  }

  /** The worst band a user may leave it in, or `null` when this record says nothing of it. */
  public upkeep(): SoilBand | null {
    return this.record.upkeep ?? null;
  }

  /** Whether staff must wash, or `null` when this record says nothing of it. */
  public staffWash(): boolean | null {
    return this.record.staffWash ?? null;
  }

  public toJSON(): NormRecord {
    return { ...this.record };
  }
}

/**
 * SensesMixin — *what the kind perceives, channel by channel* (species
 * build, plan N2, D8).
 *
 * ⭐ ONE capability, not five: a map from a sense channel (`SenseChannel` —
 * `vision · hearing · smell · touch · taste`) to the kind's profile on it.
 * **A channel is present by being a key; absent is absent per channel**, and
 * a present channel's profile may be empty (`hearing: {}`) — *has it, and
 * as keenly as a human*. The kind rows state the channels (`kind/animal`
 * the five); a row states only the profile it differs on, and the map
 * inherits BY KEY, so restating one channel never drops its parent's others.
 *
 * This is the KIND's sense. Whether one individual's organ works is the
 * body plan's (`BodyPlan.getModalities`, senses.md) and is unchanged.
 * Composed by `Fauna`, `ConstructedPerson` and `Spirit`. A consumer narrows
 * with `MixinApi.hasSenses(species)` and reads `hasSense(channel)` /
 * `senseProfile(channel)`; `senseProfile` answers `null` for a channel the
 * kind lacks AND for a present channel with an empty profile — both read
 * the modality's (human) default, exactly as an unauthored profile did.
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type Species from './Species';
import type { VisionProfile } from '../perception/Light';
import type { PalateProfile } from '../metabolism/Palate';
import { SENSE_CHANNELS, type SenseChannel } from '../description/Perceiver';

/**
 * Per-species smell capability descriptor.
 *
 * v1 ships a single coarse `acuity` scalar — there's no propagation
 * walk yet (smell stays contact-only this build), so the field's
 * shape is the deliverable; no math consumes the value. When the
 * `PerceptionChannel` substrate lands (Wave 2+ per the senses
 * slate) and smell gains a propagation walk, this extracts to a
 * `lib/perception/Smell.ts` value-object module following the
 * `Light.ts` precedent (Quantity-based fields, parallel to
 * `VisionProfile`).
 *
 * Acuity values:
 *   - `'keen'`   — dog-class. Picks up faint trails.
 *   - `'normal'` — human-class baseline.
 *   - `'dull'`   — covid-recovery / hyposmic.
 *
 * ⭐ No `none`: a kind that cannot smell has no `smell` channel (absent is
 * absent, species D8).
 */
export interface OlfactoryProfile {
  acuity: 'keen' | 'normal' | 'dull';
}

const OLFACTORY_ACUITY_VALUES = ['keen', 'normal', 'dull'] as const;

/**
 * A hearing profile: the quietest level, dB SPL, a sound may ARRIVE at and
 * still be heard by this kind (species D8). Unstated, a kind hears as a human
 * does — `Sound.DEFAULT_HEARING_THRESHOLD_DB`. Read through the body
 * (`Actor.hearingThresholdDb()`) by `listen` and every audible arrival.
 */
export interface HearingProfile {
  thresholdDb?: number;
}

/** How fine a hand resolves what it touches (species D8). */
export type TouchAcuity = 'fine' | 'normal' | 'coarse';

const TOUCH_ACUITY_VALUES = ['fine', 'normal', 'coarse'] as const;

/**
 * A touch profile: how fine a hand of this kind resolves. Unstated, a kind
 * feels as a human does (`normal`). A `coarse` hand reads a thing's warmth
 * and none of its per-detail touch prose (`Detailed.getDetailFor`).
 */
export interface TouchProfile {
  acuity?: TouchAcuity;
}

/** The profile each channel carries. */
export interface SenseProfiles {
  vision: VisionProfile;
  hearing: HearingProfile;
  smell: OlfactoryProfile;
  touch: TouchProfile;
  taste: PalateProfile;
}

/** The authored map: a channel present by being a key, its profile possibly empty. */
export type SensesMap = { [C in SenseChannel]?: Partial<SenseProfiles[C]> };

export interface Senses {
  hasSense(channel: SenseChannel): boolean;
  senseProfile<C extends SenseChannel>(channel: C): SenseProfiles[C] | null;
  getSenses(): Readonly<SensesMap>;
  setSenses(value: SensesMap | null): void;
}

export function SensesMixin<TBase extends NestingConstructor<Species>>(Base: TBase) {
  return class SensesMixin extends Base implements Senses {
    static _mixinName = 'SensesMixin';

    static fieldMeta: FieldMeta = {
      // ⭐ By key: a row restating one channel keeps its parent's others.
      senses: { persistent: true, authorable: true, inherit: 'by-key' },
    };

    /**
     * The kind's senses — channel → profile. See the module header. Empty
     * until a row states its channels.
     */
    protected senses: SensesMap = {};

    /** Does this kind perceive on `channel` at all? */
    public hasSense(channel: SenseChannel): boolean {
      return this.senses[channel] !== undefined;
    }

    /**
     * The kind's profile on `channel`, or `null` — for a channel it lacks,
     * and for a present channel whose profile is empty (the human default).
     *
     * ⭐ A vision profile that authors no `bandShift` shifts by nothing (the
     * underwater browser walk: a shift by `undefined` made an undefined
     * light band and crashed the server). Read-side, so every stored row is
     * covered.
     */
    public senseProfile<C extends SenseChannel>(channel: C): SenseProfiles[C] | null {
      const p = this.senses[channel] as Record<string, unknown> | undefined;
      if (!p || Object.keys(p).length === 0) return null;
      if (channel === 'vision') {
        const v = p as unknown as VisionProfile;
        return (Number.isFinite(v.bandShift) ? v : { ...v, bandShift: 0 }) as SenseProfiles[C];
      }
      return p as unknown as SenseProfiles[C];
    }

    public getSenses(): Readonly<SensesMap> {
      return this.senses;
    }

    /**
     * State the kind's channels. ⚠ Throws on a word that is not a sense
     * channel, on a channel set to anything but a profile object (`null`,
     * `false`, `none` — absent is absent: leave the key out), on a smell or
     * touch acuity outside its closed list, on a share
     * of taste no parent could account for, and on a hearing threshold that
     * is not a finite number of dB (P3).
     */
    public setSenses(value: SensesMap | null): void {
      const out: SensesMap = {};
      for (const [channel, profile] of Object.entries(value ?? {})) {
        if (!(SENSE_CHANNELS as readonly string[]).includes(channel)) {
          throw new TypeError(`Species.setSenses: '${channel}' is not a sense channel (one of ${SENSE_CHANNELS.join(', ')})`);
        }
        if (profile === null || typeof profile !== 'object' || Array.isArray(profile)) {
          throw new TypeError(
            `Species.setSenses: '${channel}' must be a profile object ({} for the human default) — leave a channel the kind lacks out`,
          );
        }
        if (channel === 'smell') {
          const acuity = (profile as Partial<OlfactoryProfile>).acuity;
          if (acuity !== undefined && !(OLFACTORY_ACUITY_VALUES as readonly string[]).includes(acuity)) {
            throw new TypeError(
              `Species.setSenses: smell acuity must be one of ${OLFACTORY_ACUITY_VALUES.join(', ')}, got '${String(acuity)}'`,
            );
          }
        }
        if (channel === 'touch') {
          const acuity = (profile as Partial<TouchProfile>).acuity;
          if (acuity !== undefined && !(TOUCH_ACUITY_VALUES as readonly string[]).includes(acuity)) {
            throw new TypeError(
              `Species.setSenses: touch acuity must be one of ${TOUCH_ACUITY_VALUES.join(', ')}, got '${String(acuity)}'`,
            );
          }
        }
        if (channel === 'taste') {
          const h2 = (profile as Partial<PalateProfile>).heritability;
          if (h2 !== undefined && !(h2 >= 0 && h2 <= 1)) {
            throw new RangeError(`Species.setSenses: taste heritability must be from 0 to 1, got '${String(h2)}'`);
          }
        }
        if (channel === 'hearing') {
          const db = (profile as Partial<HearingProfile>).thresholdDb;
          if (db !== undefined && !(typeof db === 'number' && Number.isFinite(db))) {
            throw new TypeError(`Species.setSenses: hearing thresholdDb must be a number of dB, got '${String(db)}'`);
          }
        }
        (out as Record<string, unknown>)[channel] = { ...(profile as object) };
      }
      this.senses = out;
    }
  };
}

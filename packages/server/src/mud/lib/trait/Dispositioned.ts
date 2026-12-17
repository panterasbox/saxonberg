/**
 * DispositionedMixin — the personality layer's owner face (the Api OO
 * sweep retired `TraitApi`/`TraitLogic`; this mixin is their one home).
 *
 * **Derive-don't-track** (the competence / renown precedent). The
 * substrate stores raw {@link DispositionEntry} evidence owner-scoped;
 * trait-position is *computed on read* over (axis × ledger) and **never
 * stored** — re-tuning the estimator re-derives character without
 * rewriting a row. The mixin owns no fields: a character's traits are a
 * function of its ledger, exactly as competence is a function of its
 * Transcript.
 *
 * **One signature, two outputs.** A single authored {@link ActSignature}
 * carries both the skill-Discipline sub-checks (advancement's) and the
 * disposition-valence channel (here): "instrument once," two ledgers.
 * This face populates and consumes only `dispositionValence`;
 * advancement gains no dependency on the trait layer, and the regard
 * baseline reads belief one-way (belief gains no trait import).
 *
 * Family names per the sweep's P4 (three ledgers share one host class,
 * so each family is named for its ledger): `imprintSignature` /
 * `imprintDeed` / `dispositionEntries` / `traitPositions` /
 * `traitPosition` / `pronouncedTraits` / `compatibilityWith` /
 * `regardBaselineToward` / `seedTraitClaims` / `seedSpeciesTemperament`.
 *
 * ⭐⭐ **On every acting body** (species F1, D10) — composed on `Actor`, so a
 * wolf has a character derived from evidence as a person does. Where it
 * starts or rests is its kind's `Mind.temperament`, read through the body's
 * species, and what that leaning MEANS falls out of the second capability
 * with no flag: a kind with a mind and **no** `Personhood` is the
 * {@link TraitPosition} baseline (the breed's resting point — evidence decays
 * back to it); a **people's** is written once as `claim` rows stamped
 * `archetype: 'species'` ({@link Dispositioned.seedSpeciesTemperament}) and
 * fades like any evidence.
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import DispositionEntry from './DispositionEntry';
import type { DispositionEntryFields } from './DispositionEntry';
import { SecurityApi } from '../../api/security';
import { SecurityError } from '../security/errors';
import {
  TraitPosition,
  type AxisEstimate,
  type DispositionEvidence,
  type TraitDials,
  DEFAULT_TRAIT_DIALS,
} from './TraitPosition';
import { TraitBand } from './TraitBand';
import { WorldClockApi } from '../../api/worldclock';
import { PersistApi } from '../../api/persist';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { MixinApi } from '../../api/mixin';
import type Species from '../species/Species';
import {
  CallSecurity,
  Final,
  Unshadowable,
} from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';

/** One trait write as a trope makes it (tropes D18/D23). */
export interface TropeTraitWrite {
  /** The opposed-pair axis's durable `key` (e.g. `'patience'`). */
  disposition: string;
  /** Signed magnitude toward the axis's positive pole (already diminished, D17). */
  valence: number;
  /** The trope that made it — every trait row cites one. */
  trope: string;
  /** The act it reads. */
  actId: string;
  /** Toward whom, when the trope counts repetition per other (D17); `''` otherwise. */
  counterparty: string;
}

/** A disposition delta, as a test seeds one (`_imprintForTesting`). */
export interface DispositionSubcheck {
  disposition: string;
  valence: number;
}

/** Act-level context shared by every disposition row of one act. */
export interface RecordOptions {
  kind?: 'deed' | 'claim';
  /** Game-time seconds; defaults to the witness clock when omitted. */
  when?: number | null;
  tags?: string[];
}

/** One seeded disposition claim — an authored/established axis position. */
export interface ClaimSeed {
  disposition: string;
  valence: number;
  /** The minting archetype, stamped on the row. */
  archetype?: string;
}

/** Public shape provided by DispositionedMixin. */
export interface Dispositioned {
  /**
   * ⭐⭐ **The one door into the trait ledger** (tropes D23): a trope's
   * write, citing the trope and the act it read. Only the trope matcher may
   * call it — no hand-written trait write exists anywhere else
   * (`lint:characterization` holds the count at 0).
   */
  imprintFromTrope(write: TropeTraitWrite): Promise<void>;
  dispositionEntries(disposition?: string): Promise<DispositionEntry[]>;
  traitPositions(): Promise<AxisEstimate[]>;
  traitPosition(disposition: string): Promise<AxisEstimate>;
  pronouncedTraits(): Promise<AxisEstimate[]>;
  compatibilityWith(other: Stuff): Promise<number>;
  regardBaselineToward(subject: Stuff): Promise<number>;
  seedTraitClaims(seeds: ClaimSeed[]): Promise<void>;
  /**
   * Write this person's people's temperament into the ledger — once
   * (idempotent on the `species` archetype). A no-op for a body whose kind
   * is not a people (it rests at its kind's instead) or states no leaning.
   */
  seedSpeciesTemperament(): Promise<void>;
}

/** The archetype a people's temperament seed is stamped with (D10). */
export const SPECIES_SEED_ARCHETYPE = 'species';

/**
 * The identities whose people's seed this process has already settled
 * (written, or found written). An Extra row's copies share one identity,
 * so each new copy's mint costs no second ledger read. A cache — losing it
 * (a reload) costs one read, never a second write: the ledger's own
 * archetype guard stays the idempotence.
 */
const SPECIES_SEED_SETTLED = new Set<string>();

/** A seed being written now, by identity — a concurrent mint waits on it. */
const SPECIES_SEED_IN_FLIGHT = new Map<string, Promise<void>>();

/* ────────── the estimator + mint path (module-private) ────────── */

/** Persistence is a no-op unless Mongo is connected (tests, pre-boot). */
function active(): boolean {
  return PersistApi.isConnected();
}

/** The durable owner key, or `null` for a session-ephemeral owner. */
function ownerKey(owner: Stuff): string | null {
  return owner.getIdentityPath();
}

/**
 * Read one numeric dial from AppSettings, falling back when the cache
 * isn't warmed (unit tests, pre-boot) or the value is malformed — so the
 * estimator stays usable without a running config.
 */
function settingNum(key: string, fallback: number): number {
  let raw = '';
  try {
    raw = AppApi.setting(key);
  } catch {
    return fallback;
  }
  const v = raw ? Number(raw) : NaN;
  return Number.isFinite(v) ? v : fallback;
}

/** The current estimator dials — AppSettings-driven, fallback-safe. */
function loadDials(): TraitDials {
  const halfLifeDays = settingNum(
    AppSettingKeys.traitsDecayHalfLifeDays,
    DEFAULT_TRAIT_DIALS.halfLifeSeconds / 86_400,
  );
  return {
    halfLifeSeconds: halfLifeDays * 86_400,
    definedThreshold: settingNum(
      AppSettingKeys.traitsDefinedThreshold,
      DEFAULT_TRAIT_DIALS.definedThreshold,
    ),
    entrenchedThreshold: settingNum(
      AppSettingKeys.traitsEntrenchedThreshold,
      DEFAULT_TRAIT_DIALS.entrenchedThreshold,
    ),
    pronouncedThreshold: settingNum(
      AppSettingKeys.traitsPronouncedThreshold,
      DEFAULT_TRAIT_DIALS.pronouncedThreshold,
    ),
  };
}

/**
 * The single build seam: resolve one disposition sub-check + act context
 * into one persisted {@link DispositionEntry}. Stamps the game-time
 * witness when `when` is omitted.
 */
async function buildAndSave(
  ownerId: string,
  fields: DispositionEntryFields,
): Promise<void> {
  const entry = new DispositionEntry();
  entry.owner = ownerId;
  entry.kind = fields.kind ?? 'deed';
  entry.when = fields.when ?? WorldClockApi.getNow().rawValue();
  entry.disposition = fields.disposition;
  entry.valence = fields.valence;
  entry.tags = fields.tags ?? [];
  entry.archetype = fields.archetype ?? '';
  entry.trope = fields.trope ?? '';
  entry.actId = fields.actId ?? '';
  entry.counterparty = fields.counterparty ?? '';
  await entry.save();
  // No live consumer to notify: trait position is deliberately absent
  // from the standing dashboard (see Avatar.subscribableFields).
}

/**
 * Explode one authored act's disposition channel into ledger rows: one
 * row per {@link DispositionSubcheck}, sharing the act-level `kind` /
 * `when` / `tags`. The `discipline` channel is advancement's — ignored
 * here. No-ops without a durable owner key or an active connection; an
 * absent/empty `dispositionValence` writes nothing (the neutral majority
 * of acts carry no valence).
 */
async function imprintImpl(
  owner: Stuff,
  fields: DispositionEntryFields,
): Promise<void> {
  if (!active()) return;
  const ownerId = ownerKey(owner);
  if (!ownerId) return;
  await buildAndSave(ownerId, fields);
}

/** The body's kind, when it is an organism citing a resident species. */
function kindOf(owner: Stuff): Species | null {
  return MixinApi.isOrganism(owner) ? owner.getSpecies() : null;
}

/**
 * ⭐ The resting point (D10): a kind with a mind and NO personhood holds
 * its members' traits to its temperament. A person's is empty — a people's
 * leaning is a fading seed, never a floor.
 */
function restingPointOf(owner: Stuff): ReadonlyMap<string, number> {
  const kind = kindOf(owner);
  if (!MixinApi.hasMind(kind) || MixinApi.hasPersonhood(kind)) return new Map();
  return new Map(kind.getTemperament().map((s) => [s.disposition, s.valence]));
}

function toEvidence(rows: readonly DispositionEntry[]): DispositionEvidence[] {
  return rows.map((r) => ({
    disposition: r.disposition,
    valence: r.valence,
    when: r.when,
  }));
}

/** Derive every evidenced axis for an owner (sorted by axis key). */
async function positionsForImpl(owner: Stuff): Promise<AxisEstimate[]> {
  const rest = restingPointOf(owner);
  const ownerId = active() ? ownerKey(owner) : null;
  const rows = ownerId ? await DispositionEntry.find({ owner: ownerId }) : [];
  return TraitPosition.derive(
    toEvidence(rows),
    WorldClockApi.getNow().rawValue(),
    loadDials(),
    rest,
  );
}

/**
 * The estimate for an axis with no evidence: the kind's resting point, or
 * the neutral floor. A baseline is not evidence, so the band stays unformed.
 */
function floorEstimate(disposition: string, rest: ReadonlyMap<string, number>): AxisEstimate {
  return { disposition, position: rest.get(disposition) ?? 0, mass: 0, band: TraitBand.FLOOR };
}

/**
 * Raw compatibility between two characters: the dot product of their
 * shared-axis positions, scaled into the regard range and clamped. Same
 * pole on an axis (both positive or both negative) contributes
 * positively; opposed poles negatively; a neutral side contributes ~0.
 */
async function compatibilityImpl(a: Stuff, b: Stuff): Promise<number> {
  const scale = settingNum(AppSettingKeys.traitsCompatibilityScale, 100);
  const byAxis = new Map(
    (await positionsForImpl(a)).map((e) => [e.disposition, e.position]),
  );
  let dot = 0;
  for (const e of await positionsForImpl(b)) {
    const av = byAxis.get(e.disposition);
    if (av !== undefined) dot += av * e.position;
  }
  const scaled = scale > 0 ? dot / scale : dot;
  return Math.max(-100, Math.min(100, scaled));
}

export function DispositionedMixin<TBase extends MixinConstructor>(
  Base: TBase,
) {
  // Declared-then-returned (the Meltable shape) so method decorators
  // are legal — a class EXPRESSION cannot carry them.
  class DispositionedMixin extends Base implements Dispositioned {
    static _mixinName = 'DispositionedMixin';

    /**
     * The append primitive: explode one authored act's disposition
     * channel into ledger rows (one per axis sub-check), sharing the
     * act-level `kind` / `when` / `tags`. Sealed — the ledger is
     * append-only through the single build seam.
     */
    /** See {@link Dispositioned.imprintFromTrope}. */
    @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/NarrativeLogic#NarrativeLogic'))
    @Final
    @Unshadowable
    public async imprintFromTrope(write: TropeTraitWrite): Promise<void> {
      return imprintImpl(this as unknown as Stuff, {
        kind: 'deed',
        disposition: write.disposition,
        valence: write.valence,
        trope: write.trope,
        actId: write.actId,
        counterparty: write.counterparty,
        tags: [`trope:${write.trope}`],
      });
    }

    /**
     * Test-only seam: seed a deed row as a trope would, with no trope —
     * the evidence a trait test folds. Production writes only through
     * {@link imprintFromTrope}. @internal
     */
    public async _imprintForTesting(
      subcheck: DispositionSubcheck,
      opts: RecordOptions = {},
    ): Promise<void> {
      // The process question (`@TestOnly`'s): a Stuff's method is reached
      // through the proxy, too deep for a stack walk to find the spec.
      if (!SecurityApi.isTestEnvironment()) {
        throw new SecurityError('_imprintForTesting: a trait is written only by a trope (NarrativeApi)');
      }
      return imprintImpl(this as unknown as Stuff, {
        kind: opts.kind ?? 'deed',
        disposition: subcheck.disposition,
        valence: subcheck.valence,
        when: opts.when,
        tags: opts.tags,
      });
    }

    /**
     * The owner-scoped reader. With `disposition`, returns only that
     * axis's rows. `[]` without a durable owner key / when disconnected.
     */
    public async dispositionEntries(
      disposition?: string,
    ): Promise<DispositionEntry[]> {
      if (!active()) return [];
      const ownerId = ownerKey(this as unknown as Stuff);
      if (!ownerId) return [];
      const query: Record<string, unknown> =
        disposition === undefined
          ? { owner: ownerId }
          : { owner: ownerId, disposition };
      return DispositionEntry.find(query);
    }

    /**
     * Every axis this owner has evidence in, with its derived signed
     * position + band — derived on read, never stored. Axes with no
     * evidence are absent (the neutral floor is implicit).
     */
    public async traitPositions(): Promise<AxisEstimate[]> {
      return positionsForImpl(this as unknown as Stuff);
    }

    /**
     * This owner's current position on one axis — derived on read.
     * Returns the neutral floor estimate without evidence, a durable
     * owner key, or a connection.
     */
    public async traitPosition(disposition: string): Promise<AxisEstimate> {
      const rest = restingPointOf(this as unknown as Stuff);
      if (!active()) return floorEstimate(disposition, rest);
      const ownerId = ownerKey(this as unknown as Stuff);
      if (!ownerId) return floorEstimate(disposition, rest);
      const rows = await DispositionEntry.find({ owner: ownerId, disposition });
      if (!rows.length) return floorEstimate(disposition, rest);
      return TraitPosition.deriveAxis(
        disposition,
        toEvidence(rows),
        WorldClockApi.getNow().rawValue(),
        loadDials(),
        rest.get(disposition) ?? 0,
      );
    }

    /**
     * This owner's **defining** axes — those pronounced enough to name
     * (the read the self-view and brains consume), most-pronounced first.
     */
    public async pronouncedTraits(): Promise<AxisEstimate[]> {
      return TraitPosition.pronounced(
        await positionsForImpl(this as unknown as Stuff),
        loadDials(),
      );
    }

    /**
     * The trait-compatibility between this character and another — a
     * signed scalar in the regard range (compatible dispositions →
     * positive, opposed → negative). The innate input to regard.
     */
    public async compatibilityWith(other: Stuff): Promise<number> {
      return compatibilityImpl(this as unknown as Stuff, other);
    }

    /**
     * This viewer's **baseline** regard for a subject: a stored
     * interaction-driven regard governs once it exists; absent one, the
     * innate trait-compatibility is the starting value. Derive-on-read —
     * writes nothing to belief.
     */
    public async regardBaselineToward(subject: Stuff): Promise<number> {
      const self = this as unknown as Stuff;
      const subjectKey = subject.getIdentityPath();
      if (
        subjectKey &&
        MixinApi.isBeliefStore(self) &&
        self.regardsHeld().has(subjectKey)
      ) {
        return self.regardFor(subject);
      }
      return compatibilityImpl(self, subject);
    }

    /**
     * Seed this owner's established character as `claim`-kind evidence —
     * an authored NPC's defining dispositions or a char-gen seed. The
     * form-then-entrench model's starting evidence (personality comes
     * from a seeded history, not an assigned stat). SelfOnly — the
     * Behaved host seeds itself at onCreate; char-gen would too.
     */
    @CallSecurity(SecurityPolicies.SelfOnly)
    @Final
    @Unshadowable
    public async seedTraitClaims(seeds: ClaimSeed[]): Promise<void> {
      if (!active()) return;
      const ownerId = ownerKey(this as unknown as Stuff);
      if (!ownerId) return;
      for (const seed of seeds) {
        await buildAndSave(ownerId, {
          kind: 'claim',
          disposition: seed.disposition,
          valence: seed.valence,
          archetype: seed.archetype,
        });
      }
    }

    /**
     * ⭐ A people's temperament, seeded into a new person (species D10, G5).
     * Called where a person's other claims are seeded — char-gen's commit
     * and `BehavedMixin`'s NPC seed. Idempotent on the `species` archetype:
     * a second call (a re-clone, a replayed commit) writes nothing. Only a
     * kind with a mind AND personhood seeds; any other kind's temperament
     * is the resting point the estimator starts from, never a row.
     *
     * The seed is deliberately light (G5): each leaning is a few acts'
     * worth, below every band — it never names a trait on its own, and a
     * week of contrary acts outweighs it.
     */
    @CallSecurity(
      SecurityPolicies.AnyOf(
        SecurityPolicies.SelfOnly,
        SecurityPolicies.FromModule('/platform/idea/cmd/charactergen/EmbodyController'),
        // ⚠ `commit` is EmbodyController's, but the instance running it is
        // the confirm subclass, whose module is the caller the gate reads
        // (species W8: the drive found every char-gen confirm refused).
        SecurityPolicies.FromModule('/platform/idea/cmd/charactergen/EmbodyConfirmController'),
      ),
    )
    @Final
    @Unshadowable
    public async seedSpeciesTemperament(): Promise<void> {
      const kind = kindOf(this as unknown as Stuff);
      if (!MixinApi.hasMind(kind) || !MixinApi.hasPersonhood(kind)) return;
      const temperament = kind.getTemperament();
      if (!temperament.length || !active()) return;
      const ownerId = ownerKey(this as unknown as Stuff);
      if (!ownerId || SPECIES_SEED_SETTLED.has(ownerId)) return;
      // Two copies minting at once share one read and one write.
      const inFlight = SPECIES_SEED_IN_FLIGHT.get(ownerId);
      if (inFlight !== undefined) return inFlight;
      const seeding = (async () => {
        const existing = await this.dispositionEntries();
        if (!existing.some((e) => e.kind === 'claim' && e.archetype === SPECIES_SEED_ARCHETYPE)) {
          await this.seedTraitClaims(
            temperament.map((s) => ({ ...s, archetype: SPECIES_SEED_ARCHETYPE })),
          );
        }
        // ⭐ Settled only once the seed is WRITTEN (or found written): a
        // failed write leaves it unsettled, so the next mint tries again.
        SPECIES_SEED_SETTLED.add(ownerId);
      })().finally(() => SPECIES_SEED_IN_FLIGHT.delete(ownerId));
      SPECIES_SEED_IN_FLIGHT.set(ownerId, seeding);
      return seeding;
    }
  }
  return DispositionedMixin;
}

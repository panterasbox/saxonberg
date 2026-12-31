/**
 * AdvancementMixin — the per-character surface of the advancement
 * subsystem: the conferral affordance source and the bands-only self-view
 * verb.
 *
 * Advancement holds no per-character runtime state (Competence is
 * derive-on-read, the Transcript lives as Documents), so this mixin owns
 * no fields. It does two things:
 *
 *   1. **Affords the self-view** (`competence`) via a static
 *      `commandContributions.self`, collected by the affordance walk
 *      exactly like `PersonaMixin`'s `chronicle` verb.
 *   2. **Hosts the conferral source.** Crossing a competence band confers
 *      the Discipline's band-gated verbs (the knowing→doing seam). Because
 *      Competence is derive-on-read, a band crossing has no event — the
 *      only band-mover is a Transcript append, so `AdvancementApi`
 *      re-invokes {@link refreshConferrals} after every append. The verbs
 *      ride the push-based affordance stack (the hosted-app pattern),
 *      sourced from the `DisciplineCatalogue` so `getAffordances` resolves
 *      their `commandSource` to "the catalog / your competence."
 */

import type { Stuff } from "../stuff/Stuff";
import type { MixinConstructor } from "../mixin";
import type { CommandGiver } from "../command/CommandGiver";
import type { CommandDefinition } from "../command/CommandDefinition";
import type { CommandContributions } from "../../api/command";
import type { SubscribableFieldDescriptor } from "../../api/subscription";
import { CommandApi } from "../../api/command";
import { StuffApi } from "../../api/stuff";
import { DocumentNotResidentError, Refusal } from "../errors";
import { TemplatePaths } from "../paths";
import TranscriptEntry from "./TranscriptEntry";
import type { TranscriptEntryFields, TranscriptEnding } from "./TranscriptEntry";
import type { ActSignature, Difficulty, Outcome, Subcheck } from "./ActSignature";
import type { Exercise } from "./Exercise";
import { Competence } from "./Competence";
import {
  CompetenceBand,
  type CompetenceBandName,
} from "./CompetenceBand";
import { WorldClockApi } from "../../api/worldclock";
import { ExecutionContextApi } from "../../api/execution-context";
import { SecurityApi } from "../../api/security";
import { PersistApi } from "../../api/persist";
import { MixinApi } from "../../api/mixin";
import { AccessApi } from "../../api/access";
import { PlayerApi } from "../../api/player";
import { DerivedStandingCache } from "../standing/DerivedStandingCache";
import { SubscriptionApi } from "../../api/subscription";
import { Final, Unshadowable } from "../security/decorators";
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';

/** Act-level context shared by every sub-check row of one act. */
export interface RecordOptions {
  kind?: "deed" | "claim";
  /** Game-time seconds; defaults to the witness clock when omitted. */
  when?: number | null;
  tags?: string[];
  /** The minting archetype (claims only) — see `TranscriptEntry.archetype`. */
  archetype?: string;
}

/** What an act made of its exercise (tropes D9–D12) — see `recordExercise`. */
export interface ExerciseResult {
  outcome: Outcome;
  /** A difficulty the act MEASURED (a wound's severity) over the row's default. */
  difficulty?: Difficulty;
  /** Whom the work was on or for — a patient; `null` for solitary work. */
  counterparty?: Stuff | null;
  ending?: TranscriptEnding;
  /** The act the row belongs to, when it is not the running one (an abandonment). */
  act?: { actId: string; causeId: string | null };
}

/** A Discipline the owner has evidence in, with its current band. */
export interface DisciplineBand {
  discipline: string;
  band: CompetenceBandName;
}

/* ────────── the transcript mint + estimator (module-private) ──────────
 * Moved in whole from the retired AdvancementLogic (the ledger owner
 * face of the Api OO sweep).
 */

/** Persistence is a no-op unless Mongo is connected (tests, pre-boot). */
function transcriptActive(): boolean {
  return PersistApi.isConnected();
}

/** The durable owner key, or `null` for a session-ephemeral owner. */
function ownerKeyOf(owner: Stuff): string | null {
  return owner.getIdentityPath();
}

/**
 * The single build seam: resolve one sub-check + act context into one
 * persisted {@link TranscriptEntry}. Stamps the game-time witness when
 * `when` is omitted so callers never re-derive game-time.
 */
async function buildAndSave(
  ownerId: string,
  fields: TranscriptEntryFields
): Promise<void> {
  const entry = new TranscriptEntry();
  entry.owner = ownerId;
  entry.kind = fields.kind ?? "deed";
  entry.when = fields.when ?? WorldClockApi.getNow().rawValue();
  entry.discipline = fields.discipline;
  entry.difficulty = fields.difficulty;
  entry.outcome = fields.outcome;
  entry.tags = fields.tags ?? [];
  entry.archetype = fields.archetype ?? "";
  // ⭐ The act and its definition (tropes D1/D9–D11), stamped on every row.
  const act = ExecutionContextApi.getCurrentAct();
  entry.actId = fields.actId ?? act?.actId ?? "";
  entry.causeId = fields.actId !== undefined ? (fields.causeId ?? null) : (act?.causeId ?? null);
  entry.definition = fields.definition ?? "";
  entry.counterparty = fields.counterparty ?? "";
  entry.ending = fields.ending ?? "";
  entry.beat = fields.beat ?? "";
  await entry.save();
  // The fold first, so the two derived caches below read it fresh — but
  // not from a circle, whose row the field's fold must not see (H3).
  if (ExecutionContextApi.getCircleScope() === null) await foldCache.refresh(entry.owner);
  // AFTER the write, never before. One call site covers creditSignature
  // AND creditDeed (creditDeed routes through creditSignatureImpl into
  // here). The cache refresh notifies once it has folded, so the poke
  // here is for the sync figures only.
  void practicingCache.refresh(entry.owner);
  // ⭐ The digest too (field population D10): a crop's banded read takes
  // the viewer's band off it synchronously, so a deed that moves a band
  // must reach it. One fold per deed; bands move slowly.
  void digestCache.refresh(entry.owner);
}

/**
 * Explode one authored act into its Transcript rows: one row per
 * Discipline sub-check, sharing the act-level `kind` / `when` / `tags`.
 * Skill evidence only — what an act says about a character is a trope's
 * reading (tropes D23), never a channel here.
 * No-ops without a durable owner key or an active connection.
 */
async function creditSignatureImpl(
  owner: Stuff,
  signature: ActSignature,
  opts: RecordOptions,
  row: RowFields = {}
): Promise<void> {
  if (!transcriptActive()) return;
  const ownerId = ownerKeyOf(owner);
  if (!ownerId) return;
  // One shared act timestamp so every sub-check folds at the same point.
  const when = opts.when ?? WorldClockApi.getNow().rawValue();
  for (const sub of signature.discipline) {
    await buildAndSave(ownerId, {
      kind: opts.kind,
      discipline: sub.discipline,
      difficulty: sub.difficulty,
      outcome: sub.outcome,
      when,
      tags: opts.tags,
      archetype: opts.archetype,
      ...row,
    });
  }
}

/** The act-level fields an exercise adds to each of its rows (tropes D9–D11). */
type RowFields = Pick<
  TranscriptEntryFields,
  "actId" | "causeId" | "definition" | "counterparty" | "ending" | "beat"
>;

/** The discipline dictionary's conferral face (duck-typed — lib does not
 * import the platform class). Resident by construction (documents D11):
 * every async reader below loads it first, and the sync digest only has
 * rows after `bandsForImpl` ran — so a cold read is an engine defect and
 * throws, never "no such discipline". */
function catalogue(): {
  getConferrals(discipline: string): { band: CompetenceBandName; verbs: string[] }[];
  getStock(discipline: string): string;
  readOffTheBody(): ReadonlyArray<{ key: string; stock: string }>;
} {
  const cat = StuffApi.findByTemplatePath(
    TemplatePaths.disciplineCatalogue
  ) as unknown as {
    getConferrals(
      discipline: string
    ): { band: CompetenceBandName; verbs: string[] }[];
    getStock(discipline: string): string;
    readOffTheBody(): ReadonlyArray<{ key: string; stock: string }>;
  } | null;
  if (!cat) {
    throw new DocumentNotResidentError(
      "discipline",
      TemplatePaths.disciplineCatalogue
    );
  }
  return cat;
}


/**
 * ⭐ **The conditioning branch** — a Discipline that names a body `stock`
 * has its band read off the body, not the Transcript. Overlaid on the
 * transcript fold at every read surface: for each catalogued Discipline
 * with a stock the owner carries, one `{discipline, band}` replaces any
 * transcript-derived row for the same key. `wind` fades while you play
 * and freezes while you are away because the STOCK does; nothing here
 * is stored and nothing is appended.
 */
function withConditioning(owner: Stuff, rows: DisciplineBand[]): DisciplineBand[] {
  // A person's stocks are their own body's, which stands outside a circle.
  return SecurityApi.projectAcross(owner, undefined, () => conditioned(owner, rows));
}

function conditioned(owner: Stuff, rows: DisciplineBand[]): DisciplineBand[] {
  if (!MixinApi.isExerting(owner) || !MixinApi.isReserved(owner)) {
    return rows;
  }
  const cat = catalogue();
  const out = new Map<string, DisciplineBand>(rows.map((r) => [r.discipline, r]));
  for (const { key, stock } of cat.readOffTheBody()) {
    if (!owner.hasReserve(stock)) continue;
    const band = owner.conditioningBand(stock);
    // ⭐ The floor is implicit, as it is for the transcript fold: a stock
    // at `untrained` is not listed. The browser drive's `competence` on a
    // fresh character opened with *alcohol-tolerance — untrained*, which
    // is a zero wearing a costume.
    if (band === 'untrained') {
      out.delete(key);
      continue;
    }
    out.set(key, { discipline: key, band });
  }
  return [...out.values()].sort((a, b) => a.discipline.localeCompare(b.discipline));
}

/**
 * Group an owner's evidence by Discipline and derive each band — the
 * transcript fold, with the conditioning stocks overlaid unless the
 * caller asks for the fold alone. ⚠ `practicingCache` asks for the fold
 * alone: *the competence you are practicing* is a thing you DO, and a
 * body stock is not practiced — the browser drive found a fresh
 * character's shelf reading `SKILL alcohol-tolerance · untrained`
 * because the overlay's first row sorted ahead of nothing.
 */
async function bandsForImpl(
  owner: Stuff,
  opts: { stocks: boolean } = { stocks: true },
): Promise<DisciplineBand[]> {
  const overlay = (rows: DisciplineBand[]): DisciplineBand[] =>
    opts.stocks ? withConditioning(owner, rows) : rows;
  if (!transcriptActive()) return overlay([]);
  const ownerId = ownerKeyOf(owner);
  if (!ownerId) return overlay([]);
  // ⭐ The fold is cached per owner (db-performance H3): it was a
  // transcript read on every call — every competence band, every `job
  // apply`, every banded look. The ledger has one writer
  // (`buildAndSave`), which refreshes it. ⚠ Not inside a sandbox circle:
  // a circle reads its own stamped rows beside the field's, so its view
  // is not the cached one — it asks the ledger, as before.
  if (ExecutionContextApi.getCircleScope() !== null) return overlay(await foldTranscriptOf(ownerId));
  if (!foldCache.has(ownerId)) await foldCache.refresh(ownerId);
  return overlay(foldCache.has(ownerId) ? (foldCache.get(ownerId) ?? []) : await foldTranscriptOf(ownerId));
}

/** The transcript fold for one owner: one band per evidenced Discipline. */
async function foldTranscriptOf(ownerId: string): Promise<DisciplineBand[]> {
  const entries = await TranscriptEntry.find({ owner: ownerId });
  const byDiscipline = new Map<string, TranscriptEntry[]>();
  for (const e of entries) {
    const bucket = byDiscipline.get(e.discipline) ?? [];
    bucket.push(e);
    byDiscipline.set(e.discipline, bucket);
  }
  return [...byDiscipline.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([discipline, rows]) => ({
      discipline,
      band: Competence.bandOf(rows),
    }));
}

/**
 * ⭐ The transcript fold per owner (db-performance H3) — the third cache
 * over this ledger, under the two below: they derive from it rather than
 * reading the ledger themselves. Refreshed by the ledger's one writer.
 */
const foldCache = new DerivedStandingCache<DisciplineBand[]>(
  (ownerId) => foldTranscriptOf(ownerId),
  () => undefined,
);

/**
 * The verb yaml-paths the owner's current bands confer: for each
 * evidenced Discipline, every conferral rule the band meets contributes
 * its verbs. Deduped + sorted. The command-layer resolution + push lives
 * in {@link AdvancementMixin.refreshConferrals}; this is the pure
 * band×catalogue decision.
 */
async function conferredVerbsImpl(owner: Stuff): Promise<string[]> {
  const cat = catalogue();
  const verbs = new Set<string>();
  for (const { discipline, band } of await bandsForImpl(owner)) {
    for (const rule of cat.getConferrals(discipline)) {
      if (CompetenceBand.atOrAbove(band, rule.band)) {
        for (const verb of rule.verbs) verbs.add(verb);
      }
    }
  }
  return [...verbs].sort();
}

/**
 * ⭐ The sync face of the async transcript ledger — see
 * {@link DerivedStandingCache}.
 */
const practicingCache = new DerivedStandingCache<DisciplineBand | null>(
  async (subject) => {
    const owner = StuffApi.findByTemplatePath(subject);
    if (!owner) return null;
    // The fold alone — what is PRACTICED. A stock's band is not practice.
    const bands = await bandsForImpl(owner, { stocks: false });
    return bands[0] ?? null;
  },
  (subject) => SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: subject })
);

/**
 * ⭐ The whole transcript projection, as a sync read — the **competence
 * digest**. `practicingCache` folds to the single discipline being
 * practiced; this folds to every discipline with evidence.
 *
 * ⚠ **Derive-on-read, no stored total.** The band is already a
 * derivation over `transcripts`, so caching a total here would be a
 * second source of truth for a number the ledger owns. This is a *fold
 * cache*, invalidated by the ledger's own notify, not a stored figure.
 */
const digestCache = new DerivedStandingCache<DisciplineBand[]>(
  async (subject) => {
    const owner = StuffApi.findByTemplatePath(subject);
    if (!owner) return [];
    return bandsForImpl(owner);
  },
  (subject) => SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: subject })
);

/** Public shape provided by AdvancementMixin. */
export interface Advancing {
  refreshConferrals(): Promise<void>;
  creditSignature(
    signature: ActSignature,
    opts?: RecordOptions
  ): Promise<void>;
  creditDeed(subcheck: Subcheck, opts?: RecordOptions): Promise<void>;
  /**
   * ⭐⭐ Record that an act exercised what its DEFINITION names (tropes D9):
   * the definition's lines, at its authored difficulty unless the act
   * measured one, with the act's outcome — a failure is credited too —
   * and whom the work was on or for. `ending: 'abandoned'` records work
   * the actor walked away from: written, never credited.
   */
  recordExercise(exercise: Exercise, result: ExerciseResult): Promise<void>;
  transcriptEntries(discipline?: string): Promise<TranscriptEntry[]>;
  competenceBandFor(discipline: string): Promise<CompetenceBandName>;
  /**
   * ⭐⭐ What this character's **authored dossier** licensed in one
   * Discipline — folded from `claim`-kind Transcript rows only, so a player
   * (who has none) answers the floor. See the implementation.
   */
  seededBandFor(discipline: string): Promise<CompetenceBandName>;
  /**
   * ⭐ Whether this body keeps competence of its OWN — true for a person,
   * false for a role (an `Extra`), whose competence is its post's. See the
   * implementation.
   */
  holdsCompetence(): boolean;
  bestBandFor(disciplines: string[]): Promise<CompetenceBandName>;
  competenceBands(): Promise<DisciplineBand[]>;
  conferredVerbs(): Promise<string[]>;
  practicingCompetenceCached(): DisciplineBand | null | undefined;
  competenceDigestCached(): DisciplineBand[] | undefined;
  /**
   * ⭐ The band in one Discipline as a **sync** read, off the competence
   * digest — the floor when the digest has not folded, or holds no
   * evidence in that Discipline. Warm it first with
   * {@link Advancing.warmCompetenceDigest} (the look preload does).
   */
  competenceBandCached(discipline: string): CompetenceBandName;
  /**
   * Fold the competence digest now if it has not folded yet, so a sync
   * {@link Advancing.competenceBandCached} read after it is honest.
   */
  warmCompetenceDigest(): Promise<void>;
}

/**
 * Who may read a host's competence, and the subject key to read it
 * under. Returns `undefined` to withhold the field entirely.
 *
 * ⭐ **The player/NPC asymmetry is the whole point of this function.**
 *
 * A **player's** competence is theirs: self-only, exactly as it was when
 * these descriptors lived on `Avatar`. Widening that would be a privacy
 * change, and this refactor is not the place to make one.
 *
 * An **NPC's** competence is a fact about the world — Dave being good
 * behind a bar is a thing you can learn about Dave — so any viewer may
 * read it. Without this arm the descriptors would be *defined* on every
 * `AdvancementMixin` host and *answerable* on none of them, because an
 * NPC never subscribes on its own behalf. That would make the move to
 * the mixin cosmetic.
 *
 * ⚠ `getPlayerId()` is the existing, documented player-vs-NPC
 * distinction (`null` for any body no account controls). It is not a
 * new axis invented here.
 */
function competenceSubject(stuff: Stuff, viewer: Stuff): string | undefined {
  const subject = stuff.getIdentityPath() ?? undefined;
  if (!subject) return undefined;
  if (stuff.getPlayerId() !== null) {
    // Player-controlled: self-only.
    return viewer?.stuffId === stuff.stuffId ? subject : undefined;
  }
  return subject;
}

/**
 * ⭐ A player's competence answers by their `privacy.competence`
 * (privacy-holes D8) — asked inside every band read, so a command, `eval`
 * and a pack's code get the same answer. An authored character
 * (`getPlayerId() === null`) is public and unasked. A player body that
 * keeps no privacy settings fails closed.
 *
 * ⚠ A mechanic that reads ANOTHER body's band (a fight's sharpness, the
 * hand filling a piecework order, an applicant's band) reads it as the
 * world (`AccessApi.asWorld` in the logic tier) — Risk 1.
 */
function requireCompetenceShown(owner: Stuff): void {
  if (owner.getPlayerId() === null) return;
  const key = owner.getIdentityPath();
  if (key !== null && AccessApi.isReader([key])) return;
  if (MixinApi.isPrivacy(owner) && owner.showsTo("competence")) return;
  throw new Refusal("competence-kept-private", { subject: owner.getPresentation() });
}

export function AdvancementMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase
) {
  // Declared-then-returned (the Meltable shape) so method decorators
  // are legal — a class EXPRESSION cannot carry them.
  class AdvancementMixin extends Base {
    static _mixinName = "AdvancementMixin";

    /**
     * The bands-only self-view. Zero-arg, read-only, self-only — the
     * `chronicle`-verb shape. Afforded statically; the conferred verbs
     * (below) are pushed dynamically.
     */
    static commandContributions: CommandContributions = {
      self: ["platform/cmd/charactergen/competence.yaml"],
      peers: [],
      environment: [],
    };

    /**
     * The competence read surfaces — **on the mixin that owns the
     * subsystem, not on `Avatar`.**
     *
     * They lived on `Avatar` and were moved here: a descriptor gated on
     * a mixin belongs to that mixin (the same rule that relocated
     * `primaryKeyword` onto `PerceptibleMixin`). Keeping them on
     * `Avatar` quietly encoded *competence is a player dashboard
     * figure*, which is exactly the assumption the advancement
     * substrate does not make — `ownerKey` is `getIdentityPath()`, so
     * an NPC has always been able to own a Transcript.
     *
     * `Character` composes this mixin, so every NPC gets these for free
     * and player and NPC competence are expressed the same way.
     *
     * ⚠ Uniform **expression**, not uniform authoring. Nothing writes an
     * NPC's Transcript except combat, so most NPCs still read as the
     * floor. Making Dave good at bartending needs an authoring path that
     * does not exist yet; this only ensures that when it lands, the read
     * side already works.
     */
    static subscribableFields: SubscribableFieldDescriptor[] = [
      {
        name: "practicingCompetence",
        read: (stuff, viewer) => {
          if (!competenceSubject(stuff, viewer)) return undefined;
          // Unasked: `competenceSubject` already admits only the player
          // themselves (or anyone, for an authored character).
          const c = MixinApi.isAdvancing(stuff)
            ? (stuff as unknown as AdvancementMixin).practicingUnasked()
            : undefined;
          if (c === undefined) return undefined;
          return c === null ? null : { discipline: c.discipline, band: c.band };
        },
        durableKey: (stuff) => stuff.getIdentityPath() ?? undefined,
      },
      {
        /**
         * The whole projection — every Discipline with evidence and its
         * band. `practicingCompetence` answers *what am I working on*;
         * this answers *what do I know*.
         *
         * ⚠ Derive-on-read; no stored total. The band is already a
         * derivation over an append-only ledger, so caching a total
         * would be a second source of truth for a number the ledger
         * owns.
         */
        name: "competenceDigest",
        read: (stuff, viewer) => {
          if (!competenceSubject(stuff, viewer)) return undefined;
          const bands = MixinApi.isAdvancing(stuff)
            ? (stuff as unknown as AdvancementMixin).digestUnasked()
            : undefined;
          if (bands === undefined) return undefined;
          return {
            disciplines: bands.map((b) => ({
              discipline: b.discipline,
              band: b.band,
            })),
          };
        },
        durableKey: (stuff) => stuff.getIdentityPath() ?? undefined,
      },
    ];

    /**
     * Re-evaluate this character's competence-conferred verbs and reconcile
     * the affordance stack: drop the prior conferral entry, then re-push
     * the current set (idempotent pop + conditional push, mirroring the
     * hosted-app delta). Called by `AdvancementApi` after each Transcript
     * append. Loads the dictionary first (documents D11).
     */
    async refreshConferrals(): Promise<void> {
      // The host is a CommandGiver in practice (AdvancementMixin is composed
      // above CommandGiverMixin on Character), but the base isn't
      // type-constrained to it: a host with no command stack has nothing
      // to confer onto, so it skips rather than throws.
      const self = this as unknown as Stuff;
      if (!MixinApi.isCommandGiver(self)) return;
      const giver = self;
      const catalogue = StuffApi.findByTemplatePath(TemplatePaths.disciplineCatalogue)!;
      const verbs = await conferredVerbsImpl(giver);
      const defs: CommandDefinition[] = [];
      for (const verb of verbs) {
        const def = CommandApi.getCommand(verb);
        if (def) defs.push(def);
      }
      // The catalogue is the affording source — attribution resolves to
      // "your competence in the catalog." Pop the old entry unconditionally
      // (a band may have dropped), re-push only if anything is conferred.
      giver.popCommandSource(catalogue);
      if (defs.length > 0) {
        giver.pushCommandSource(catalogue, "self", defs);
      }
    }

    /* ────────── the transcript owner face (the OO sweep) ──────────
     * P4 family names: `credit*` — this ledger credits evidence of
     * practice; `recordDeed` unqualified is the chronicle's.
     *
     * The mutators are UNGATED with the seal (the plan's C3 decision,
     * P5): the writer set is every acting controller and engagement in
     * the tree — kernel and packs alike — and a FromModule glob over
     * all controller trees is a worse contract than an honest ungated
     * seal. Recorded in Risks: sandbox/wizard code could grind a
     * transcript, exactly as it could through the retired Public
     * statics.
     */

    /**
     * The append primitive: explode one authored act into its
     * Transcript rows (one per Discipline sub-check), sharing the
     * act-level `kind` / `when` / `tags`. Ends by re-evaluating the
     * conferred affordances — a Transcript append is the only band-mover.
     * ⚠ Legacy: new acts name their definition (`recordExercise`); this
     * count only falls (`lint:discipline-by-name`).
     */
    @Final
    @Unshadowable
    public async creditSignature(
      signature: ActSignature,
      opts: RecordOptions = {}
    ): Promise<void> {
      const self = this as unknown as Stuff;
      await creditSignatureImpl(self, signature, opts);
      await this.refreshConferrals();
    }

    /** See {@link Advancing.recordExercise}. */
    @Final
    @Unshadowable
    public async recordExercise(exercise: Exercise, result: ExerciseResult): Promise<void> {
      const signature: ActSignature = {
        discipline: exercise.lines.map((line) => ({
          discipline: line.discipline,
          difficulty: result.difficulty ?? line.difficulty,
          outcome: result.outcome,
        })),
      };
      await creditSignatureImpl(this as unknown as Stuff, signature, { kind: "deed" }, {
        definition: exercise.definition,
        beat: exercise.beat,
        counterparty: result.counterparty?.getIdentityPath() ?? "",
        ending: result.ending ?? "",
        ...(result.act ? { actId: result.act.actId, causeId: result.act.causeId } : {}),
      });
      if (result.ending !== "abandoned") await this.refreshConferrals();
    }

    /**
     * Convenience over {@link creditSignature} for a single-Discipline
     * world demonstration: forces `kind: 'deed'`.
     */
    @Final
    @Unshadowable
    public async creditDeed(
      subcheck: Subcheck,
      opts: RecordOptions = {}
    ): Promise<void> {
      await creditSignatureImpl(
        this as unknown as Stuff,
        { discipline: [subcheck] },
        { ...opts, kind: "deed" }
      );
      await this.refreshConferrals();
    }

    /**
     * The owner-scoped reader. With `discipline`, returns only that
     * Discipline's rows (the slice the estimator folds). `[]` without a
     * durable owner key or when disconnected. ⚠ A player's rows answer
     * only to that player and the system; anyone else is refused
     * `history-not-yours` (privacy-holes D6).
     */
    public async transcriptEntries(
      discipline?: string
    ): Promise<TranscriptEntry[]> {
      if (!transcriptActive()) return [];
      const ownerId = ownerKeyOf(this as unknown as Stuff);
      if (!ownerId) return [];
      // ⭐ A PLAYER's transcript rows are theirs (privacy-holes D6): private
      // unless presented. An authored character's are public.
      if (PlayerApi.isAvatarIdentityPath(ownerId)) {
        AccessApi.requireReader([ownerId], "history-not-yours");
      }
      const query: Record<string, unknown> =
        discipline === undefined
          ? { owner: ownerId }
          : { owner: ownerId, discipline };
      return TranscriptEntry.find(query);
    }

    /**
     * This owner's current competence **band** in one Discipline —
     * derived on read over (Discipline × Transcript), never stored.
     * **Bands only**: the internal scalar never crosses this surface
     * (the honesty firewall). The floor band without a durable owner
     * key or when disconnected.
     */
    public async competenceBandFor(
      discipline: string
    ): Promise<CompetenceBandName> {
      // ⭐ A conditioning Discipline short-circuits to its body stock.
      const self = this as unknown as Stuff;
      requireCompetenceShown(self);
      const stock = catalogue().getStock(discipline);
      if (stock && MixinApi.isExerting(self)) {
        return this.suppressed(self.conditioningBand(stock));
      }
      if (!transcriptActive()) return CompetenceBand.FLOOR;
      const ownerId = ownerKeyOf(this as unknown as Stuff);
      if (!ownerId) return CompetenceBand.FLOOR;
      // ⭐ The fold's band for this Discipline — the same `bandOf` over the
      // same rows — read from the owner's cached fold (db-performance H3;
      // the drive found this per-discipline read was the hot one, not
      // `bandsFor`). A circle asks the ledger (its own stamped rows).
      if (ExecutionContextApi.getCircleScope() === null) {
        if (!foldCache.has(ownerId)) await foldCache.refresh(ownerId);
        const fold = foldCache.get(ownerId);
        if (fold) {
          return this.suppressed(fold.find((b) => b.discipline === discipline)?.band ?? CompetenceBand.FLOOR);
        }
      }
      const entries = await TranscriptEntry.find({
        owner: ownerId,
        discipline,
      });
      return this.suppressed(Competence.bandOf(entries));
    }

    /**
     * ⭐⭐⭐ **What this character's AUTHORED HISTORY licensed** — the band
     * folded from `kind: 'claim'` Transcript rows only.
     *
     * This is the seam that lets an authored person be competent at a trade
     * without anybody simulating the years, and lets a player not be.
     * Tolla's dossier says `mixology: proficient`, which the seeder wrote as
     * four `standard` successes marked `claim`; so she can mix a standard
     * cocktail the first time anybody orders one, because *a person who has
     * tended this bar for years has made a Manhattan before.*
     *
     * ⚠⚠ **A player answers the floor, and that is the point.** Only the
     * dossier writes `claim` rows (advancement.md: *no consumer mints
     * claims this increment*), so twenty hand-built gin-tonics raise a
     * player's **lived** band — `competenceBandFor` — and license nothing
     * by assertion. *The hands learn* stays literally true: a player earns
     * a recipe by making it, every time, and nothing about an NPC's
     * shortcut leaks into that.
     *
     * ⭐ So the two reads are deliberately different questions:
     * `competenceBandFor` is *what you can currently express*;
     * `seededBandFor` is *what was written down about you before you
     * existed*. Nothing adds them together.
     */
    public async seededBandFor(
      discipline: string
    ): Promise<CompetenceBandName> {
      if (!transcriptActive()) return CompetenceBand.FLOOR;
      const ownerId = ownerKeyOf(this as unknown as Stuff);
      if (!ownerId) return CompetenceBand.FLOOR;
      const entries = await TranscriptEntry.find({
        owner: ownerId,
        discipline,
        kind: 'claim',
      });
      // ⚠ NOT `suppressed()`. A body that is recovering expresses less than
      // it knows, which is right for `competenceBandFor` and wrong here:
      // what an author wrote down does not get worse because the character
      // is hurt.
      return Competence.bandOf(entries);
    }

    /**
     * ⭐ Whether this body keeps a competence of its own (alpha-places D17).
     *
     * A person does — lived, or written down in their dossier. ⭐ A ROLE
     * does not: *a* barista is whichever body fills the post tonight, so
     * nothing it could have learned or been written as belongs to it, and
     * a row that stands up a role has no `competence:` to author (that
     * field is the `Cast` rung's). The post is the competence: a role is
     * as able as the seat it is on shift in (`CraftingLogic.canMakeImpl`
     * reads this, and then the seat).
     *
     * @hook `Extra` answers false — the rung declaring the fact that names
     * it, as `keepsPersonalRegard()` is.
     */
    public holdsCompetence(): boolean {
      return true;
    }

    /**
     * ⭐ The best band across several Disciplines — the "better band of the
     * two" read a judgement common to more than one profession takes
     * (clinical medicine's `max(nursing, medicine)`: either a nurse or a
     * doctor can read a wound or spot a cross-match, so the read takes
     * whichever is stronger). Empty list → FLOOR.
     */
    public async bestBandFor(
      disciplines: string[]
    ): Promise<CompetenceBandName> {
      let best: CompetenceBandName = CompetenceBand.FLOOR;
      for (const d of disciplines) {
        best = CompetenceBand.higher(best, await this.competenceBandFor(d));
      }
      return best;
    }

    /**
     * ⭐⭐ **What the body is currently costing you** — applied at the
     * READ, never written down.
     *
     * Dying should be punishment, not teaching: it costs you across the
     * board rather than in the skills the death happened to involve, and
     * it fades. So the diminishment is a *body* fact (an `expression`
     * effect on the `recovering` condition, tapering as it clears) read
     * here and folded into what you can currently express.
     *
     * ⚠⚠ **The Transcript is byte-identical before and after.** Being
     * diminished must never rewrite what you have done — `chronicle`
     * shows no new row, and the moment the condition clears the band is
     * exactly what it was. That is the whole difference between
     * punishment and a lie about your history.
     *
     * ⚠ Applied at the four read surfaces and NOT inside `bandsForImpl`
     * or the fold caches, so a cache stays a pure fold of the ledger and
     * the taper needs no invalidation.
     *
     * The narrowing is composition, not a re-narrowing of the host set:
     * every `AdvancementMixin` host today is a `Character`, which is a
     * `Creature`, which has Vitals. A host with no body has nothing to
     * suppress.
     */
    private suppressed(band: CompetenceBandName): CompetenceBandName {
      const self = this as unknown as Stuff;
      if (!MixinApi.isVitals(self)) return band;
      const bands = self.expressionSuppression();
      return bands > 0 ? CompetenceBand.lowered(band, bands) : band;
    }

    /** The same fold over a whole digest. */
    private suppressAll(rows: DisciplineBand[]): DisciplineBand[] {
      const self = this as unknown as Stuff;
      if (!MixinApi.isVitals(self)) return rows;
      const n = self.expressionSuppression();
      if (n <= 0) return rows;
      return rows.map((r) => ({
        ...r,
        band: CompetenceBand.lowered(r.band, n),
      }));
    }

    /**
     * Every Discipline this owner has evidence in, with its current
     * band — the read the self-view renders. Disciplines with no
     * evidence are absent (the floor is implicit).
     */
    public async competenceBands(): Promise<DisciplineBand[]> {
      requireCompetenceShown(this as unknown as Stuff);
      return this.suppressAll(await bandsForImpl(this as unknown as Stuff));
    }

    /**
     * The verb yaml-paths this owner's current competence confers
     * (band × Catalog conferral rules) — the decision behind the
     * knowing→doing seam.
     */
    public async conferredVerbs(): Promise<string[]> {
      return conferredVerbsImpl(this as unknown as Stuff);
    }

    /**
     * ⭐ The competence currently being practiced, as a **sync** read —
     * the live standing field's surface. `undefined` means the fold has
     * not landed yet; `null` means folded with nothing to show.
     */
    public practicingCompetenceCached(): DisciplineBand | null | undefined {
      requireCompetenceShown(this as unknown as Stuff);
      return this.practicingUnasked();
    }

    /** {@link practicingCompetenceCached} unasked — the live field's read, whose own gate admits only the subject. */
    private practicingUnasked(): DisciplineBand | null | undefined {
      const key = ownerKeyOf(this as unknown as Stuff);
      if (key === null) return undefined;
      const row = practicingCache.get(key);
      return row ? this.suppressAll([row])[0] : row;
    }

    /**
     * ⭐ **The competence digest** — every Discipline with evidence and
     * its band, as a **sync** read. `undefined` means the fold has not
     * landed yet; an empty array means folded with no evidence.
     */
    public competenceDigestCached(): DisciplineBand[] | undefined {
      requireCompetenceShown(this as unknown as Stuff);
      return this.digestUnasked();
    }

    /** {@link competenceDigestCached} unasked — the live field's read, whose own gate admits only the subject. */
    private digestUnasked(): DisciplineBand[] | undefined {
      const key = ownerKeyOf(this as unknown as Stuff);
      if (key === null) return undefined;
      const rows = digestCache.get(key);
      // The fold cache is invalidated by the ledger; the conditioning
      // rows move with the body, so they are re-overlaid at the read.
      return rows
        ? this.suppressAll(withConditioning(this as unknown as Stuff, rows))
        : rows;
    }

    /**
     * ⭐ One Discipline's band, sync, off the digest (field population
     * D10) — the read a sync augmenter takes after the per-command
     * preload warmed it. A miss is the FLOOR, never a guess upward: a
     * reader the server has not folded yet reads like a beginner for one
     * look, which is the honest direction to be wrong in.
     */
    public competenceBandCached(discipline: string): CompetenceBandName {
      const rows = this.competenceDigestCached();
      const row = rows?.find((r) => r.discipline === discipline);
      return row?.band ?? CompetenceBand.FLOOR;
    }

    /**
     * Await the digest's fold when it has none for this subject yet — the
     * preload's half of {@link competenceBandCached}. A digest that has
     * folded once is kept fresh by the ledger's own refresh, so this
     * costs nothing after the first look.
     */
    public async warmCompetenceDigest(): Promise<void> {
      const key = ownerKeyOf(this as unknown as Stuff);
      if (key === null || digestCache.has(key)) return;
      await digestCache.refresh(key);
    }

    /** What was learned in a circle was learned there: its figures go with the body that wore it. */
    public onDestruct(): void {
      const circle = (this as unknown as Stuff).getCircleScope();
      const key = ownerKeyOf(this as unknown as Stuff);
      if (circle !== null && key !== null) for (const cache of [practicingCache, digestCache]) cache.forget(key, circle);
      super.onDestruct();
    }
  }
  return AdvancementMixin;
}

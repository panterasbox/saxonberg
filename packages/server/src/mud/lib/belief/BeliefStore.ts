/**
 * BeliefStoreMixin — a per-viewer **memory of identity**: what a given
 * viewer (an `Avatar` or an NPC) knows about the things around it.
 *
 * This is the **spine** of the recognition / identification substrate
 * (`docs/subsystems/belief.md`). It is a dumb,
 * realm-namespaced keyed bag of {@link BeliefRecord}s — pure CRUD, no
 * per-realm intelligence. All the cleverness (the viewer-aware naming
 * step, the introduction trigger, disguise gating) lives in *consumers*;
 * the store just holds what's been learned.
 *
 * ## Two realms, one store
 *
 * Records are keyed `` `${realm}:${referent}` ``. Two realms ship:
 *
 *   - {@link RECOGNITION} — *instance continuity*: "have I met this
 *     specific individual, and do I know who they are?" Keyed by the
 *     target's **`templatePath`** (avatars + singleton NPCs have a
 *     unique one).
 *   - {@link IDENTIFICATION} — *type knowledge*: "do I know what kind of
 *     thing this is?" Keyed by the type's **`templatePath`** (generic
 *     clones share one).
 *
 * The instance/type split falls out of the keying for free: a unique
 * `templatePath` is a recognition referent; a shared one is a type
 * referent. The store doesn't care — it's the same mechanism, and the
 * shared substrate "demonstrably carries both key kinds" (a build
 * constraint) by construction.
 *
 * ## Why `templatePath`, not `stuffId`
 *
 * `stuffId` is reboot-ephemeral and would imply the viewer "knows which
 * runtime Stuff" — which it doesn't; it knows an *identity*.
 * `templatePath` is durable across reboots and the engine always has it.
 *
 * ## Not persistent on the host
 *
 * `_beliefs` is **not** a `persistentField`. Records are their own
 * Documents in a dedicated collection (`api/belief.ts` /
 * `BeliefDocument`), lazily
 * hydrated into this in-memory map on session establish and written
 * through per-record. The map is a session working set, never part of
 * the Avatar document (whole-document fsync is the wrong shape — cf.
 * `ContactsMixin`, the cautionary precedent).
 *
 * ## NOT for
 *
 * NPC *behavior* that reads this memory (greetings, gates, gossip) —
 * that's npc-behavior territory. The store lets a Character *hold*
 * memory; reading it to drive behavior is a separate concern. Also not
 * for place-memory ("an unfamiliar room") — a future realm (alongside
 * the shipped recognition / identification / regard trio).
 */

import { Mml } from '../../api/mml';
import { MudlogApi } from '../../api/mudlog';
import { WorldClockApi } from '../../api/worldclock';
import { ProxyApi } from '../../api/proxy';
import { ExecutionContextApi } from '../../api/execution-context';
import { NarrativeApi } from '../../api/narrative';
import { AVATAR_IDENTITY_PREFIX } from '../character/Estate';
import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import { Stuff as StuffBase } from '../stuff/Stuff';
import { StuffApi } from '../../api/stuff';
import { PersistApi } from '../../api/persist';
import { SerialQueue } from '../SerialQueue';
import { MixinApi } from '../../api/mixin';
import { SubscriptionApi } from '../../api/subscription';
import { Mixins } from '../mixin';
import type {
  BeliefSlice,
  CaptureContext,
  MixinSlice,
  HydrateContext,
  HydrationSource,
  HydrateOutcome,
} from '../persistence/PersistenceSlice';
import BeliefDocument from './BeliefDocument';
import { Exercise } from '../advancement/Exercise';
import type { Difficulty } from '../advancement/ActSignature';
import type { CompetenceBandName } from '../advancement/CompetenceBand';
import { TemplatePathPrefixes } from '../paths';
import type { VisionModality } from '../../platform/idea/modalities/VisionModality';
import {
  CallSecurity,
  Final,
  Unshadowable,
} from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';

/**
 * Realm constant: instance-continuity memory. Keyed by the target's
 * `templatePath`. A string convention, NOT a registry — per-realm
 * intelligence lives entirely in consumers.
 */
export const RECOGNITION = 'recognition';

/**
 * Realm constant: type-knowledge memory. Keyed by the type's
 * `templatePath` (generic clones share one).
 */
export const IDENTIFICATION = 'identification';

/**
 * Realm constant: **attitude memory** — how the viewer *regards* a
 * subject (likes / trusts / esteems). Keyed by the subject's
 * `templatePath`, exactly like {@link RECOGNITION} — "the same Bob, three
 * realms at one referent key." The third belief realm; a string
 * convention, NOT a registry. All attitude intelligence (aggregation into
 * renown, decay, trust-weighting) lives in consumers — the store just
 * holds the per-pair scalar. See `docs/subsystems/belief.md`.
 */
export const REGARD = 'regard';

/**
 * Realm constant: **world-fact discovery memory** — "viewer V has found
 * feature F." Keyed by the concealed thing's `templatePath`, exactly like
 * {@link RECOGNITION}; the payload is a bare `found` flag (flag-by-default
 * under the payload rule). This is the *presence* cut — whether a viewer
 * has ever pierced a thing's concealment — distinct from recognition
 * (*who* a perceived thing is). Written once by
 * `PerceptionApi.recordDiscovery`, read by `PerceptionApi.hasDiscovered`;
 * per-viewer isolation, no-inherit, and the lazy liveness-GC fall out
 * unchanged. The world-fact cut of the deferred place-memory realm (a
 * found *feature*, not room familiarity). See `docs/subsystems/belief.md`.
 */
export const DISCOVERY = 'discovery';

/**
 * The thin, axis-specific payload riding on a {@link BeliefRecord}.
 *
 * **Payload rule (the slate's): flag by default, value only for planned
 * divergence.** `knownAs` is a *value* on the record spine because
 * faking / nicknames are planned divergences from the live name. The
 * identification realm stores a `typeKnown` *flag* — the known type name
 * is read live off the referent, never snapshotted. Do not snapshot
 * referent state into the payload.
 */
export interface BeliefPayload {
  /**
   * Identification realm: the viewer knows what *kind* of thing the
   * referent is. Read the actual type name live; this is just the gate.
   */
  typeKnown?: boolean;
  /**
   * Identification realm: **a name this viewer believes and that may be
   * FALSE.** Overrides the referent's own identified name on read.
   *
   * The store is a record of what someone *thinks*, not a cache of what
   * is true — and until this field existed nothing exercised that. A
   * cursed identify plants one: a record indistinguishable from a real
   * identification, naming a different real thing. The holder finds out
   * by acting on it, which is what makes bad information strictly worse
   * than none.
   *
   * Absent ⇒ the referent's own `identifiedName`, i.e. the truth.
   */
  believedName?: string;
  /**
   * Identification realm: **the facts this viewer holds about the
   * referent's class** — and the state from which any band derives
   * (magic-items D25).
   *
   * There is deliberately **no `identificationLevel` scalar**. A stored
   * percentage of knowing is exactly the shape this codebase avoids:
   * competence bands derive, renown derives, nothing stores a fraction
   * of a fact. You know *facts*; how identified something is falls out
   * of which facts you hold.
   *
   * A `string[]` rather than a flag set because the vocabulary is
   * open-ended content (`'type'`, `'kind'`, later `'potency'`,
   * `'origin'`) and each entry is a fact a different act can teach.
   */
  knownAttributes?: string[];
  /**
   * Identification realm: **which descriptor generation this record was
   * learned in** (D28).
   *
   * The descriptor pool is finite, so a descriptor is eventually
   * reissued meaning something else — the one moment a stale record
   * could assert something false. Stamping the generation lets the
   * display **hedge rather than lie**: *"a blue potion — you once knew
   * blue to mean healing"*. One field, no sweep, and it only does work
   * in the rare case. Knowledge is never invalidated; only its
   * applicability fades.
   */
  learnedGeneration?: number;
  /**
   * Regard realm: the viewer's signed attitude toward the referent
   * (`-100..+100`; absent or `0` = no opinion). A **value**, not a flag —
   * a planned divergence under the payload rule, exactly as `knownAs` is a
   * value on the spine. Unlike `knownAs`'s raise-only coalesce, `know`
   * **overwrites** this on set: the delta arithmetic + range clamp live in
   * the consumer (`RegardApi`/`RegardLogic`), never in the store.
   */
  regard?: number;
  /**
   * Discovery realm: the viewer has found this (concealed) referent — a
   * bare **flag** (flag-by-default under the payload rule; a concealment
   * level lives on the referent, never snapshotted here). Absent = not yet
   * found. Set once via `PerceptionApi.recordDiscovery`.
   */
  found?: boolean;
  /**
   * Discovery realm: **the body this viewer found the referent on** — the
   * holder's identity path, written when a search of a body that cannot
   * resist turns up what its clothes cover (size-and-carrying D24a). A
   * VALUE, because it is a planned divergence: perception admits the find
   * only while the referent is still on that holder, so a move to another
   * makes it inert with no sweep (checked on read).
   */
  foundOn?: string;
  /**
   * Recognition realm: **the kind this viewer was told this referent is**
   * (species W5, D12) — a species path, true or not. The rung read names
   * it ahead of anything the viewer could tell for themselves: being told
   * is how a rare creature becomes known in a community. A VALUE, a
   * planned divergence (a wrong name travels as a wrong name). Written by
   * whoever tells; W6's `introduce` is the verb.
   */
  believedKind?: string;
  /**
   * Identification realm, on a SPECIES' record: **how many game days this
   * viewer has seen one closely** (species W5, D14). Familiarity is
   * derived from it on read — `identification.familiarAfter` days and the
   * kind is known by sight — never stored as a flag.
   */
  encounters?: number;
  /** The game day (game seconds ÷ 86 400) of the last counted encounter. */
  lastEncounterDay?: number;
  /**
   * Recognition realm: **how this viewer learned the name** (species W6,
   * D15) — face to face (`met`), from somebody else (`told`), or from a
   * channel line (`channel`). Naming reads the same whichever it was; the
   * *strangers* rule does not ({@link BeliefStore.metInPerson}).
   */
  learned?: LearnedHow;
  /** Recognition realm: who told this viewer, when `learned` is `told` — their identity path. */
  toldBy?: string;
}

/**
 * How a name was learned (species W6) — a CLOSED vocabulary. `met`: the
 * person introduced themself in your presence (or you named the animal);
 * `told`: someone else introduced them; `channel`: their first plain post
 * on a channel you read.
 */
export type LearnedHow = 'met' | 'told' | 'channel';

/** The perception logic singleton's module — the look that teaches. */
const PERCEPTION_LOGIC = '/platform/idea/api/PerceptionLogic#PerceptionLogic';

/**
 * Who may write a recognition record (species finalize) — see
 * {@link BeliefStore.learnIdentityOf}.
 */
const LEARN_IDENTITY_WRITERS = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.AllOf(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromMixin(Mixins.Acquaintance),
      SecurityPolicies.FromMixin(Mixins.Bonded),
    ),
    SecurityPolicies.SelfSubject(0),
  ),
  SecurityPolicies.FromModule('/platform/idea/api/RecognitionLogic#RecognitionLogic'),
  SecurityPolicies.FromModule(PERCEPTION_LOGIC),
);

/** What {@link BeliefStore.learnIdentityOf} is told beside the name (species W6). */
export interface LearnIdentityOptions {
  /** How the name was learned. Absent: `met` (face to face). */
  learned?: LearnedHow;
  /** Who told it — the teller, when `learned` is `told`. */
  toldBy?: Stuff;
  /** The kind the teller said it is — a node path of the tree, true or not. */
  believedKind?: string;
}

/**
 * One thing a viewer knows about one referent in one realm. The shared
 * record spine across both axes; the axis-specific extra is the thin
 * {@link BeliefPayload}, not a god-record.
 *
 * Plain-JSON shape (no methods) so it round-trips to a Mongo
 * Document with no marshalling.
 */
export interface BeliefRecord {
  /** {@link RECOGNITION} | {@link IDENTIFICATION}. */
  realm: string;
  /** The referent's `templatePath` (durable) — the engine's key. */
  referent: string;
  /**
   * The recognition/place value-payload: the name the viewer would
   * render for this referent. `null` = a tracked stranger (known to
   * exist, name not learned). Only a non-null upsert raises it; the
   * explicit downgrade is {@link BeliefStore.forgetField}.
   */
  knownAs: string | null;
  /** ms-since-epoch, first encounter. Stable across coalescing. */
  firstSeen: number;
  /** ms-since-epoch, most recent encounter. Advances on every upsert. */
  lastSeen: number;
  /** Thin axis-specific extra (e.g. `{ typeKnown: true }`). */
  payload: BeliefPayload;
}

/**
 * The bag passed to {@link BeliefStore.know}: a partial record update.
 * Carries the spine-level `knownAs` alongside any payload flags so a
 * single upsert can raise a name and/or set a flag.
 */
export interface BeliefUpdate extends BeliefPayload {
  /**
   * The name to learn. Omit (or pass `null`) for a bare sighting that
   * only advances `lastSeen` — a non-null value is never *downgraded*
   * to null by `know` (use {@link BeliefStore.forgetField} for that).
   */
  knownAs?: string | null;
}

/** A field {@link BeliefStore.forgetField} can clear — spine or payload. */
export type BeliefField = 'knownAs' | keyof BeliefPayload;

/** Build the flat map key for a `(realm, referent)` pair. */
function keyOf(realm: string, referent: string): string {
  return `${realm}:${referent}`;
}

/**
 * The public surface of {@link BeliefStoreMixin}. Dumb CRUD; O(1)
 * point-get on the naming path (no Mongo read — that's the whole point
 * of the in-memory working set).
 */
export interface BeliefStore {
  /**
   * Upsert what the viewer knows about `referent` in `realm`. A new
   * record stamps `firstSeen`/`lastSeen`; an existing one advances
   * `lastSeen` (preserving `firstSeen`) and **coalesces**: a non-null
   * `update.knownAs` raises the name, an absent/null one leaves a
   * learned name intact. Payload flags merge.
   */
  know(realm: string, referent: string, update?: BeliefUpdate): void;
  /**
   * Point-get, O(1). Returns `null` for an unknown referent. **Lazy
   * liveness-GC:** a record whose referent no longer resolves to any
   * live Stuff is dropped and `null` returned.
   */
  recall(realm: string, referent: string): BeliefRecord | null;
  /** Every record in `realm`, keyed by referent. Read-only snapshot. */
  recallRealm(realm: string): ReadonlyMap<string, BeliefRecord>;
  /** Drop the record entirely. */
  forget(realm: string, referent: string): void;
  /**
   * Partial forget — clear one field, keep the record. `'knownAs'` nulls
   * the name (familiar-face-lost-name); a payload field is removed. No-op
   * when the record doesn't exist.
   */
  forgetField(realm: string, referent: string, field: BeliefField): void;
  /**
   * Every record across all realms, as a flat read-only snapshot. The
   * persistence layer's evict/flush path iterates this; the naming path
   * never does.
   */
  allBeliefs(): readonly BeliefRecord[];
  evictAndFlushBeliefs(): Promise<void>;
  keepsPersonalRegard(): boolean;
  regardFor(subject: Stuff): number;
  adjustRegard(subject: Stuff, delta: number): void;
  setRegard(subject: Stuff, value: number): void;
  clearRegard(subject: Stuff): void;
  regardsHeld(): ReadonlyMap<string, number>;
  /**
   * Learn who `subject` is — the ONE write of a name into this viewer's
   * memory. `opts` say how it was learned (species W6): `met` by default;
   * a `channel` learning never overwrites a `met` or `told` one.
   */
  learnIdentityOf(subject: Stuff, name: string | null, opts?: LearnIdentityOptions): void;
  /**
   * ⭐ Has this viewer met `subject` in person (species W6, D15)? A name
   * learned face to face or told by somebody present, this viewer having
   * introduced themself to the subject, or the subject on this viewer's
   * contacts. A name known only from a channel line is not a meeting — the
   * *strangers* attention rule asks this, not {@link recognizes}.
   */
  metInPerson(subject: Stuff): boolean;
  /**
   * ⭐ This listener heard `speaker` assert a beat (tropes D21) — a
   * confession, a slight, a courtesy, named by a dialogue choice. Handed
   * to the matcher as a non-durable occurrence; a beat no installed row
   * defines is a stated skip (logged once per key), never a guess.
   */
  heardAssertion(speaker: Stuff, beat: string, degree: "slight" | "plain" | "great"): Promise<void>;
  /**
   * ⭐ What one look taught this viewer about the living things it saw
   * (species W5, D14) — called once per look by the perception moment,
   * never by the naming path. A kind seen closely counts an encounter (one
   * a game day); an unfamiliar kind seen closely is one natural-history
   * exercise, named or not (graded by how deep the read went).
   */
  noteSeen(targets: readonly Stuff[]): Promise<void>;
  recognizes(subject: Stuff): boolean;
  /**
   * ⭐ The name this viewer knows the person at `identityPath` by, or
   * `null` — read WITHOUT the liveness collection `recall` runs (B106): a
   * name is remembered whether or not its bearer is in the world, so a
   * potter's mark is known while the potter is away. Asking never forgets.
   */
  knownNameOf(identityPath: string): string | null;
  knowsTrueTypeOf(target: Stuff): boolean;
  /**
   * Install a hydrated record directly (the persistence hydrate path).
   * Bypasses the upsert/coalesce logic AND the write-through — the record
   * is the stored truth. NOT for consumer use; consumers go through
   * {@link know}.
   */
  /** Only the records worth persisting — the owner's own narrowing. */
  learnedBeliefs(): readonly BeliefRecord[];
  loadBelief(record: BeliefRecord): void;
  /** Drop the whole in-memory working set (persistence evict). */
  clearBeliefs(): void;
  /**
   * ⭐ Know now what this person's own record says: another of their bodies
   * has been living their life. What was learned or forgotten there replaces
   * what this body held; a write of its own still on the way stands.
   */
  rereadBeliefs(): Promise<void>;
}

/* ────────── the per-record persistence (module-private) ──────────
 * Moved in whole from the retired BeliefStoreLogic (the ledger viewer
 * face of the Api OO sweep): the BeliefDocument I/O is internal to the
 * mixin file now — the mixin's own know/forget call it directly and
 * nothing else may. BeliefDocument is lib/belief/ — inside the mudlib,
 * no boundary issue.
 */

/** Has this record learned anything worth persisting? */
function isLearned(record: BeliefRecord): boolean {
  return (
    record.knownAs !== null ||
    record.payload.typeKnown === true ||
    // ⭐ species W5: a told kind and a count of encounters are learned.
    typeof record.payload.believedKind === 'string' ||
    (record.payload.encounters ?? 0) > 0 ||
    // A bare regard record (null knownAs) is still worth persisting; a
    // neutral/absent regard is not (matches "absent or 0 = no opinion").
    (record.payload.regard !== undefined && record.payload.regard !== 0)
  );
}

/** Persistence is a no-op unless Mongo is connected (tests, pre-boot). */
function persistenceActive(): boolean {
  return PersistApi.isConnected();
}

/**
 * The durable per-viewer key into the `beliefs` collection, or `null`
 * for a viewer whose memory does not belong there.
 *
 * ⭐⭐ **Identity and durability arrive together, or neither.** The rule
 * this replaced — `getIdentityPath()`, unconditionally — was true only
 * while every belief-holding NPC happened to be a singleton. It is not:
 * an `Extra`'s identity path IS its template path, so **two sentries
 * cloned from one row would share one Mongo record** and overwrite each
 * other's opinion of you. The key must be unique *by itself* before it
 * may be durable.
 *
 * Four viewers, three answers:
 *
 * | viewer | key | where its memory lives |
 * |---|---|---|
 * | a persistable host kept under a key of its own (a named pet) | `null` | ⭐ its OWN `holder_snapshots` record, via {@link BeliefStoreMixin.captureSlice} — a host that persists itself must not also write here, or the same beliefs land twice and diverge |
 * | a minted identity (every body of a player: their own, a shade, a circle's) | `getIdentityPath()` | the `beliefs` collection |
 * | a singleton (every `Cast`) | `getIdentityPath()` | the `beliefs` collection |
 * | anything else — an `Extra`, an unnamed stray, a generic clone | `null` | **memory only**, discarded at reboot |
 *
 * ⚠⚠ **A key that IS the identity is not a key of its own** (sweep-2
 * review). A player's body files its record under the very path its beliefs
 * are kept by, and that key is explicit too. Asked only whether the key was
 * explicit, row 1 took every player from the day it was written (pets, 15
 * September): their memory went into their body's snapshot, and a shade —
 * which keeps no record, and reads the person's store — had met nobody.
 *
 * ⭐ The last row is a feature, not a shortfall: a stray's regard for
 * you accumulates in memory — which is what makes winning it over
 * possible at all — and is forgotten on restart. An unnamed animal is
 * free. Naming it is what buys it a record (the promotion), and from
 * that moment its beliefs ride its own capture, which is row one.
 */
function viewerKey(viewer: Stuff): string | null {
  // Row 1 — it keeps its own record; see captureSlice.
  const identity = viewer.getIdentityPath();
  if (MixinApi.isPersistable(viewer) && viewer.isPersistenceKeyExplicit() && viewer.getPersistenceKey() !== identity) {
    return null;
  }
  if (!identity) return null;
  // Row 2 — a minted identity is unique by construction.
  if (identity !== viewer.getTemplatePath()) return identity;
  // Row 3 — one live instance per row, so the row path IS unique.
  const ctor = (viewer as unknown as { constructor: unknown }).constructor;
  if (MixinApi.hasMixin(ctor as never, Mixins.Singleton)) return identity;
  // Row 4 — shared lineage, no minted identity: session-local.
  return null;
}

/**
 * The turns at one person's rows, by viewer key: writes one after another,
 * and a read after them. One person is read by body after body — a death, a
 * return, a sign-out and back — and the next must find what the last just
 * learned. Two writes of one new record at once would also each find no row,
 * and file two.
 */
const personsRows = new SerialQueue();

/**
 * ⭐ The one read of the `beliefs` collection, in one place. Both callers
 * go through it: the declared hydration source (driven at mint by the
 * clone pipeline, for a host with no record of its own) and the
 * declared hydration source the clone pipeline drives at mint.
 *
 * Returns how many records landed, so the source hook can report an
 * honest outcome without a second query — or `null` for a host whose memory
 * is not kept there.
 */
async function loadFromCollection(host: Stuff): Promise<number | null> {
  const viewerId = viewerKey(host);
  if (!viewerId) return null;
  const docs = await personsRows.run(viewerId, () => BeliefDocument.find({ viewerId }));
  const self = host as unknown as BeliefStore;
  for (const doc of docs) self.loadBelief(doc.toRecord());
  return docs.length;
}

/**
 * Per-record write-through. Persists a learned record (upsert keyed by
 * `{viewerId, realm, referent}`); no-ops for a bare stranger record, a
 * keyless viewer, or a closed connection. The find-then-save read is on
 * the WRITE path, never the naming path, so the no-read constraint
 * holds.
 */
async function writeRecordImpl(
  viewer: Stuff,
  record: BeliefRecord,
): Promise<void> {
  if (!persistenceActive()) return;
  const viewerId = viewerKey(viewer);
  if (!viewerId || !isLearned(record)) return;
  await personsRows.run(viewerId, async () => {
    const [existing] = await BeliefDocument.find({
      viewerId,
      realm: record.realm,
      referent: record.referent,
    });
    const doc = existing ?? new BeliefDocument();
    doc.applyRecord(viewerId, record);
    await doc.save();
  });
}

/** Drop a persisted record (mirrors the mixin's forget). */
async function deleteRecordImpl(
  viewer: Stuff,
  realm: string,
  referent: string,
): Promise<void> {
  if (!persistenceActive()) return;
  const viewerId = viewerKey(viewer);
  if (!viewerId) return;
  await personsRows.run(viewerId, async () => {
    const docs = await BeliefDocument.find({ viewerId, realm, referent });
    for (const doc of docs) await doc.delete();
  });
}

/* ────────── the regard arithmetic (module-private) ──────────
 * Moved in whole from the retired RegardLogic: the store stays dumb
 * CRUD; the read-modify-write delta and the normative clamp live
 * beside it now, behind the sealed methods below.
 */

/** Inclusive bounds on stored regard. The range is normative (clamped). */
const REGARD_MIN = -100;
const REGARD_MAX = 100;

/** Clamp to the normative -100..+100 range. */
function clampRegard(value: number): number {
  return Math.max(REGARD_MIN, Math.min(REGARD_MAX, value));
}

/** Game seconds in a game day — the unit an encounter is counted in. */
const GAME_DAY_S = 86_400;

/** The Discipline a creature told apart by its marks exercises (species W5, N13). */
const NATURAL_HISTORY = 'natural-history';

/** How hard it was to tell, by the band the mark asks. */
const DIFFICULTY_OF_SKILL: Readonly<Record<CompetenceBandName, Difficulty>> = {
  untrained: 'trivial',
  novice: 'easy',
  competent: 'standard',
  proficient: 'hard',
  expert: 'formidable',
};

/** The vision modality, when the perception substrate is loaded. */
function visionModality(): VisionModality | null {
  return StuffApi.findByTemplatePath<VisionModality>(`${TemplatePathPrefixes.perceptionModalities}vision`) ?? null;
}

/** Asserted beats already reported as undefined this process (logged once per key). */
const UNDEFINED_BEATS_LOGGED = new Set<string>();

export function BeliefStoreMixin<TBase extends MixinConstructor>(Base: TBase) {
  // Declared-then-returned (the Meltable shape) so method decorators
  // are legal — a class EXPRESSION cannot carry them.
  class BeliefStoreMixin extends Base implements BeliefStore {
    static _mixinName = 'BeliefStoreMixin';

    /**
     * ⭐ A keyed host's memory rides its own record.
     *
     * Contributes the learned records for a host whose beliefs the
     * `beliefs` collection deliberately does not hold — see `viewerKey`.
     * For every other host (an Avatar, a `Cast`) `viewerKey` is non-null,
     * those records are already durable in their own collection, and this
     * emits an **empty** slice: their `holder_snapshots` records do not
     * change shape.
     *
     * The two conditions are the same predicate read from opposite ends,
     * which is why they sit in one file: if `viewerKey` returns a key,
     * this must not capture, or the same belief is written twice and the
     * copies diverge the moment either is touched.
     */
    static captureSlice(host: Stuff, _ctx: CaptureContext): MixinSlice {
      const self = host as unknown as BeliefStore;
      if (viewerKey(host) !== null) return { beliefs: [] } satisfies BeliefSlice;
      return { beliefs: [...self.learnedBeliefs()] } satisfies BeliefSlice;
    }

    /**
     * Install a captured memory back onto the host. An ungated direct
     * install. ⚠ It must stay ungated: a restore runs in a frame whose
     * executing principal is the OWNER rather than the host, so anything
     * `SelfOnly` would be denied exactly when the owner happens to be
     * online. (That hazard is why the retired `hydrateBeliefs()` could
     * never have been reused here.)
     */
    static async hydrateSlice(
      host: Stuff,
      slice: MixinSlice,
      _ctx: HydrateContext,
    ): Promise<void> {
      if (!('beliefs' in slice)) return;
      const self = host as unknown as BeliefStore;
      for (const record of (slice as BeliefSlice).beliefs) {
        self.loadBelief(record);
      }
    }

    /**
     * ⭐⭐ **The other half of the same framework** — where this mixin's
     * memory lives when the host does NOT keep a record of its own.
     *
     * `beliefs` is a collection, not a slice, so nothing in the restore
     * path was ever going to drive it: `hydrateSlice` runs only when a
     * record carries this layer's slice, and a singleton has no record.
     * Every `Cast`'s regard was written through on every change since
     * the belief store shipped and read back exactly never — an NPC's
     * opinion of you reset on every restart while the rows piled up in
     * Mongo. The clone pipeline drives this one instead, record or no
     * record.
     *
     * `required: false` because a closed Mongo (every test run, all of
     * early boot) must skip rather than refuse to mint an NPC.
     *
     * ⚠⚠ There is no "read it later" option, and this host is why one
     * would be unsafe: `adjustRegard` is a read-modify-write off the
     * in-memory map with a write-through, so a window in which the map
     * is unfilled means `regardFor` answers `0`, the next nudge computes
     * `0 + 1`, and a stored `12` is overwritten by a `1`. Besides which
     * `regardFor` is SYNCHRONOUS and read from `look`, the brains and
     * the presentation layer — there is no `await` anywhere to fault a
     * deferred read in from.
     */
    static hydrationSource: HydrationSource = {
      name: 'beliefs',
      required: false,
    };

    /**
     * Read this host's memory back from the `beliefs` collection.
     *
     * ⚠ `viewerKey(host) === null` is a SKIP, not a failure, and it
     * covers two different hosts: one that keeps its own record (row 1 —
     * its beliefs ride `captureSlice`, and reading here too would load
     * them twice and let the copies diverge) and one with no durable
     * identity at all (row 4 — a stray's regard is session-local by
     * design). ⭐ At mint a to-be-named animal is row 4 and skips; being
     * named is what promotes it to row 1, and `materialize` then fills
     * it from its own record.
     */
    static async hydrateFromSource(host: Stuff): Promise<HydrateOutcome> {
      if (viewerKey(host) === null) {
        return {
          status: 'skipped',
          reason: 'no durable viewer key — its own record, or memory only',
        };
      }
      if (!persistenceActive()) {
        return { status: 'unreachable', reason: 'persistence not connected' };
      }
      await loadFromCollection(host);
      return { status: 'hydrated' };
    }

    /**
     * The session working set. TS `private` (not `#`) — the host is
     * call-security-proxy-wrapped, so `this` inside a method is the
     * proxy and a `#` slot would throw. Deliberately NOT a
     * `persistentField`: records persist as their own Documents (Wave
     * 8), not as a field of the host.
     */
    private _beliefs = new Map<string, BeliefRecord>();

    /** The records whose write has not landed — what the final flush owes. */
    private _unwritten = new Set<BeliefRecord>();

    /**
     * ⭐ What this viewer believes of `referent` just changed (crowded-rooms
     * D2): re-project this viewer's live rows of it, nobody else's. Every
     * write goes through `know` / `forget` / `forgetField`, so the poke is
     * here once. A referent with nothing live in the world has no row.
     */
    private beliefChanged(referent: string): void {
      // A referent is an identity path (a person) or a stuffId (a thing).
      const subject = StuffApi.findByIdentityPath<Stuff>(referent)[0] ?? StuffApi.findById(referent);
      if (!subject) return;
      SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { belief: { viewerId: (this as unknown as Stuff).stuffId, subjectId: subject.stuffId } });
    }

    know(realm: string, referent: string, update: BeliefUpdate = {}): void {
      this.beliefChanged(referent);
      const k = keyOf(realm, referent);
      const now = Date.now();
      const existing = this._beliefs.get(k);
      if (existing) {
        existing.lastSeen = now;
        // Coalesce: only ever raise the name, never downgrade to null.
        if (update.knownAs != null) existing.knownAs = update.knownAs;
        if (update.typeKnown !== undefined) {
          existing.payload.typeKnown = update.typeKnown;
          // ⚠ **A type-learning act REPLACES what you believe the type
          // is**, including replacing a lie with nothing. `believedName`
          // is therefore assigned unconditionally here rather than
          // guarded like its neighbours: an honest identification omits
          // the field, and omitting it must CLEAR a planted name, not
          // leave it standing. Guarding it would make a curse permanent
          // — the one thing the design says it must not be, since
          // finding out is how the holder recovers.
          existing.payload.believedName = update.believedName;
        }
        // Regard overwrites (not raise-only): the consumer computes the
        // new value before calling.
        if (update.regard !== undefined) existing.payload.regard = update.regard;
        // Discovery flag: a bare found-flag (flag-by-default).
        if (update.found !== undefined) existing.payload.found = update.found;
        // The holder a find was made on overwrites: the latest search is
        // the one that saw where it is now (D24a).
        if (update.foundOn !== undefined) existing.payload.foundOn = update.foundOn;
        // Identification attributes UNION rather than overwrite — each
        // is a fact some act taught, and a second act teaching a second
        // fact must not erase the first (magic-items D25).
        if (update.knownAttributes !== undefined) {
          existing.payload.knownAttributes = [
            ...new Set([
              ...(existing.payload.knownAttributes ?? []),
              ...update.knownAttributes,
            ]),
          ];
        }
        // The generation OVERWRITES: re-learning refreshes what the
        // record is current for, which is what makes re-identification
        // clear a hedge (D28).
        if (update.learnedGeneration !== undefined) {
          existing.payload.learnedGeneration = update.learnedGeneration;
        }
        // ⭐ species W5: the latest telling of a kind wins (a wrong name is
        // corrected by a better one, never by forgetting); the encounter
        // count is computed by its one writer (`noteSeen`) and overwrites.
        if (update.believedKind !== undefined) existing.payload.believedKind = update.believedKind;
        if (update.encounters !== undefined) existing.payload.encounters = update.encounters;
        if (update.lastEncounterDay !== undefined) existing.payload.lastEncounterDay = update.lastEncounterDay;
        // ⭐ species W6: how the name was learned — the sink computed it.
        if (update.learned !== undefined) {
          existing.payload.learned = update.learned;
          if (update.toldBy !== undefined) existing.payload.toldBy = update.toldBy;
          else delete existing.payload.toldBy;
        }
        this._writeThrough(existing);
        return;
      }
      const payload: BeliefPayload = {};
      if (update.typeKnown !== undefined) payload.typeKnown = update.typeKnown;
      if (update.regard !== undefined) payload.regard = update.regard;
      if (update.found !== undefined) payload.found = update.found;
      if (update.foundOn !== undefined) payload.foundOn = update.foundOn;
      if (update.knownAttributes !== undefined) {
        payload.knownAttributes = [...new Set(update.knownAttributes)];
      }
      if (update.learnedGeneration !== undefined) {
        payload.learnedGeneration = update.learnedGeneration;
      }
      if (update.believedName !== undefined) {
        payload.believedName = update.believedName;
      }
      if (update.believedKind !== undefined) payload.believedKind = update.believedKind;
      if (update.encounters !== undefined) payload.encounters = update.encounters;
      if (update.lastEncounterDay !== undefined) payload.lastEncounterDay = update.lastEncounterDay;
      if (update.learned !== undefined) payload.learned = update.learned;
      if (update.toldBy !== undefined) payload.toldBy = update.toldBy;
      const record: BeliefRecord = {
        realm,
        referent,
        knownAs: update.knownAs ?? null,
        firstSeen: now,
        lastSeen: now,
        payload,
      };
      this._beliefs.set(k, record);
      this._writeThrough(record);
    }

    recall(realm: string, referent: string): BeliefRecord | null {
      const k = keyOf(realm, referent);
      const record = this._beliefs.get(k);
      if (!record) return null;
      // The DISCOVERY realm is exempt from the liveness-GC: its referent is a
      // durable *feature* handle (a concealable's `getDiscoveryKey()` — e.g.
      // an `Exit`'s synthetic `source#exit:dir`), NOT necessarily a live
      // Stuff's `templatePath`, so a templatePath-absence check would wrongly
      // reap a valid discovery. A found-flag is a cheap, per-viewer world
      // fact worth keeping regardless.
      if (realm === DISCOVERY) return record;
      // ⭐ Nor a PERSON: a body is not in the world while its player is away
      // (D30), and they are still somebody you know.
      if (referent.startsWith(AVATAR_IDENTITY_PREFIX)) return record;
      // Lazy liveness-GC: if nothing in the world carries this referent
      // anymore, the memory is dead. `findByIdentityPath` is the
      // non-throwing lookup for the bucket filed at exactly this referent
      // (type referents are shared across clones, so the bucket holds
      // several; the singleton variant would throw on those). ⚠ Not the
      // ROW read: a referent is whatever string the belief was recorded
      // against, and widening it would keep a memory alive on the
      // strength of some other instance minted under the same lineage.
      if (StuffApi.findByIdentityPath(referent).length === 0) {
        this._beliefs.delete(k);
        return null;
      }
      return record;
    }

    recallRealm(realm: string): ReadonlyMap<string, BeliefRecord> {
      const out = new Map<string, BeliefRecord>();
      for (const record of this._beliefs.values()) {
        if (record.realm === realm) out.set(record.referent, record);
      }
      return out;
    }

    forget(realm: string, referent: string): void {
      this.beliefChanged(referent);
      this._beliefs.delete(keyOf(realm, referent));
      void deleteRecordImpl(this as unknown as Stuff, realm, referent).catch(
        () => {},
      );
    }

    forgetField(realm: string, referent: string, field: BeliefField): void {
      const record = this._beliefs.get(keyOf(realm, referent));
      if (!record) return;
      this.beliefChanged(referent);
      if (field === 'knownAs') {
        record.knownAs = null;
      } else {
        delete record.payload[field];
      }
      this._writeThrough(record);
    }

    allBeliefs(): readonly BeliefRecord[] {
      return [...this._beliefs.values()];
    }

    /**
     * The records that have learned something — a name, a type, or a
     * non-zero opinion. ⭐ The owner answers the question rather than
     * handing back its table for a caller to filter: the predicate for
     * "worth keeping" is the store's, and an index can later live here
     * without any caller moving.
     */
    learnedBeliefs(): readonly BeliefRecord[] {
      return [...this._beliefs.values()].filter(isLearned);
    }

    loadBelief(record: BeliefRecord): void {
      this._beliefs.set(keyOf(record.realm, record.referent), record);
    }

    clearBeliefs(): void {
      this._beliefs.clear();
    }

    async rereadBeliefs(): Promise<void> {
      if (!persistenceActive()) return;
      const held = this.learnedBeliefs();
      if ((await loadFromCollection(this as unknown as Stuff)) === null) return;
      // Still the record held before: it is not on the person's record any more.
      // (What was never worth a row — a thing found — was never on it.)
      for (const record of held) {
        const key = keyOf(record.realm, record.referent);
        if (this._beliefs.get(key) === record) this._beliefs.delete(key);
      }
      for (const record of this._unwritten) this._beliefs.set(keyOf(record.realm, record.referent), record);
    }

    /**
     * Fire-and-forget per-record write-through. Sync `know`/`forget`
     * can't await; the Api no-ops when persistence is closed (tests,
     * pre-boot) or the record/viewer isn't persistable, so this stays
     * inert off the Mongo path.
     */
    private _writeThrough(record: BeliefRecord): void {
      this._unwritten.add(record);
      void writeRecordImpl(this as unknown as Stuff, record).then(
        () => this._unwritten.delete(record),
        () => undefined, // still owed: the final flush writes it
      );
    }

    /**
     * Final flush of every record whose write-through has not landed, then
     * clear the in-memory map. Called on logout (`Avatar.onDestruct` — a
     * self-call). What landed is not written again: a person who knows three
     * hundred others would otherwise make six hundred trips at each sign-out.
     */
    @CallSecurity(SecurityPolicies.SelfOnly)
    public async evictAndFlushBeliefs(): Promise<void> {
      const self = this as unknown as Stuff;
      if (persistenceActive()) {
        const viewerId = viewerKey(self);
        if (viewerId) {
          for (const record of [...this._unwritten]) {
            if (isLearned(record)) await writeRecordImpl(self, record);
          }
        }
      }
      this._unwritten.clear();
      this.clearBeliefs();
    }

    /* ────────── the recognition face (the first realm) ────────── */

    /**
     * Learn (or overwrite) who `subject` IS to this viewer (was
     * `RecognitionApi.learnIdentity` — the OO sweep). `name = null`
     * records a sighting without a name. Sealed, and ⭐ gated to its
     * writers (species finalize): what it is told beside the name —
     * `learned`, `toldBy`, `believedKind` — is evidence, so no script may
     * write it. The viewer itself (a sighting); a subject making ITSELF
     * known (`AcquaintanceMixin` — an introduction, a channel's; a kept
     * animal named before witnesses, `BondedMixin`); and the two logic
     * singletons that tell and observe (recognition's `tellAround`,
     * perception's `observe`).
     *
     * ⭐ species W6: a NAME carries how it was learned (`opts.learned`,
     * `met` by default) and, when told, who told it; a told kind rides
     * beside it. A channel learning never overwrites a meeting — one post
     * read must not undo having met somebody.
     */
    @CallSecurity(LEARN_IDENTITY_WRITERS)
    @Final
    @Unshadowable
    public learnIdentityOf(subject: Stuff, name: string | null, opts?: LearnIdentityOptions): void {
      const referent = subject.getIdentityPath();
      if (!referent) return;
      const update: BeliefUpdate = { knownAs: name };
      if (opts?.believedKind !== undefined) update.believedKind = opts.believedKind;
      const learned = opts?.learned ?? 'met';
      const prior = this.recall(RECOGNITION, referent)?.payload.learned;
      const told = learned === 'told' || opts?.believedKind !== undefined;
      if ((name !== null || told) && !(learned === 'channel' && prior !== undefined && prior !== 'channel')) {
        update.learned = learned;
        const teller = opts?.toldBy?.getIdentityPath();
        if (learned === 'told' && teller) update.toldBy = teller;
      }
      this.know(RECOGNITION, referent, update);
      // ⭐ Someone TOLD this listener who they are (tropes D13: `tell`) —
      // only when a name is given and the one acting is the subject:
      // recognition (`name: null`) and a namer naming an animal are not a
      // telling.
      const self = (this as unknown as Stuff).getIdentityPath();
      const acting = ExecutionContextApi.getActor();
      // A channel line is not a telling in person (species W6): one post
      // read by a crowd is no acquaintance made with each of them.
      if (
        name !== null &&
        learned !== 'channel' &&
        self &&
        self !== referent &&
        acting != null &&
        ProxyApi.identityOf(acting) === ProxyApi.identityOf(subject)
      ) {
        const act = ExecutionContextApi.getCurrentAct();
        NarrativeApi.occurred(
          Object.freeze({
            beat: "tell",
            roles: Object.freeze({ teller: referent, told: self }),
            params: Object.freeze({ what: "identity" }),
            witnesses: [],
            actId: act?.actId ?? "",
            causeId: act?.causeId ?? null,
            at: WorldClockApi.getNow().rawValue(),
            where: null,
            durable: false,
          }),
        ).catch((err: unknown) => console.error("narrative: a beat was not read", err));
      }
    }

    /** See {@link BeliefStore.noteSeen}. ⭐ Gated to the look that sees (perception's `observe`). */
    @CallSecurity(SecurityPolicies.FromModule(PERCEPTION_LOGIC))
    @Final
    @Unshadowable
    public async noteSeen(targets: readonly Stuff[]): Promise<void> {
      const self = this as unknown as Stuff;
      const day = Math.floor(WorldClockApi.getNow().rawValue() / GAME_DAY_S);
      const vision = visionModality();
      for (const target of targets) {
        if (target === self || !MixinApi.isOrganism(target)) continue;
        const kind = target.getSpeciesPath();
        if (!kind) continue;
        const read = target.rungFor(self);
        if (read === null) continue;
        // An encounter is a CLOSE look — the light lets you see it in detail
        // (which also leaves out the floor a viewer who cannot see reads).
        if (vision === null && read.how === 'floor') continue;
        if (vision !== null && MixinApi.isSensor(self) && MixinApi.isPerception(self) && !vision.canSee(self, target, 'detail')) continue;
        const prior = this.recall(IDENTIFICATION, kind)?.payload;
        if (prior?.lastEncounterDay === day) continue;
        this.know(IDENTIFICATION, kind, { encounters: (prior?.encounters ?? 0) + 1, lastEncounterDay: day });
        // ⭐ An unfamiliar kind looked at closely: the Discipline was
        // exercised whether or not the viewer could name it (owner ruling
        // 2026-12-16, "count the attempt") — once a game day per kind, as
        // the encounter is (no grind by looking twice). Graded by how deep
        // the read went: the band the resolving mark asks, the easiest
        // grade at the floor. A kind known by sight exercises nothing.
        const familiar = read.how === 'familiar' && !read.mistaken && read.node === kind;
        if (familiar || !MixinApi.isAdvancing(self) || !self.holdsCompetence()) continue;
        const skill = read.how === 'skill' ? (read.marks.find((m) => m.skill !== null)?.skill ?? 'untrained') : 'untrained';
        const studied = read.how === 'skill' ? read.node : kind;
        const exercise = Exercise.from(studied, { discipline: NATURAL_HISTORY, difficulty: DIFFICULTY_OF_SKILL[skill] });
        if (exercise !== null) await self.recordExercise(exercise, { outcome: 'success' });
      }
    }

    /** See {@link BeliefStore.heardAssertion}. */
    @Final
    @Unshadowable
    public async heardAssertion(
      speaker: Stuff,
      beat: string,
      degree: "slight" | "plain" | "great",
    ): Promise<void> {
      const listener = (this as unknown as Stuff).getIdentityPath();
      const speakerId = speaker.getIdentityPath();
      if (!listener || !speakerId) return;
      const rows = await NarrativeApi.beats().byWord(beat).catch(() => []);
      if (rows.length === 0) {
        // ⭐ A stated skip (P3): nothing is written, and an operator can see why.
        if (!UNDEFINED_BEATS_LOGGED.has(beat)) {
          UNDEFINED_BEATS_LOGGED.add(beat);
          MudlogApi.info(
            "narrative",
            Mml.compose`asserted beat '${beat}' has no row — no morality pack installed`,
          );
        }
        return;
      }
      const act = ExecutionContextApi.getCurrentAct();
      await NarrativeApi.occurred(
        Object.freeze({
          beat,
          roles: Object.freeze({ speaker: speakerId, listener }),
          params: Object.freeze({ degree }),
          witnesses: [],
          actId: act?.actId ?? "",
          causeId: act?.causeId ?? null,
          at: WorldClockApi.getNow().rawValue(),
          where: null,
          durable: false,
        }),
      );
    }

    public knownNameOf(identityPath: string): string | null {
      if (!identityPath) return null;
      const record = this._beliefs.get(keyOf(RECOGNITION, identityPath)) as
        | { knownAs?: string | null }
        | undefined;
      return record?.knownAs ?? null;
    }

    /** See {@link BeliefStore.metInPerson}. */
    public metInPerson(subject: Stuff): boolean {
      const self = this as unknown as Stuff;
      const referent = subject.getIdentityPath();
      if (!referent) return false;
      const record = this.recall(RECOGNITION, referent);
      if (record?.knownAs && (record.payload.learned === 'met' || record.payload.learned === 'told')) return true;
      // You introduced yourself to them: they hold a meeting of you.
      const own = self.getIdentityPath();
      if (own && MixinApi.isBeliefStore(subject)) {
        const theirs = subject.recall(RECOGNITION, own);
        if (theirs?.knownAs && theirs.payload.learned === 'met') return true;
      }
      return MixinApi.isContacts(self) && self.keepsContact(subject);
    }

    /** Does this viewer recognize `subject` (a named RECOGNITION record)? */
    public recognizes(subject: Stuff): boolean {
      const referent = subject.getIdentityPath();
      if (!referent) return false;
      const record = this.recall(RECOGNITION, referent) as
        | { knownAs?: string | null }
        | undefined;
      return !!record?.knownAs;
    }

    /**
     * Does this viewer actually KNOW what `target` is (a current-
     * generation identification with no believed-name override)? The
     * gate on revealing an item's authored long description.
     */
    public knowsTrueTypeOf(target: Stuff): boolean {
      return (
        StuffBase._recognitionFace()?.knowsTrueType(
          this as unknown as Stuff,
          target,
        ) ?? false
      );
    }

    /* ────────── the regard face (the third realm) ────────── */

    /**
     * This viewer's current regard for `subject` — a signed scalar in
     * `-100..+100`, `0` when no opinion (no record / keyless subject).
     * Ungated read.
     */
    public regardFor(subject: Stuff): number {
      const referent = subject.getIdentityPath();
      if (!referent) return 0;
      return this.recall(REGARD, referent)?.payload.regard ?? 0;
    }

    /**
     * Move this viewer's regard for `subject` by `delta` (signed),
     * clamped into `-100..+100`. Sealed — the method owns the clamp
     * invariant. Ungated (P5 parity with the retired Public
     * `RegardApi.adjustRegard`): the writers are a trusted-relationship
     * set — IntroduceController, the dialogue effect path, the contract
     * and combat resolutions — and several run under principals no
     * FromX policy can name.
     */
    @Final
    @Unshadowable
    public adjustRegard(subject: Stuff, delta: number): void {
      this.setRegard(subject, this.regardFor(subject) + delta);
    }

    /**
     * ⭐⭐ Whether this host holds a **personal** opinion of anybody.
     *
     * Default `true`; `platform/agent/Extra` overrides it to `false`.
     *
     * The distinction is between a **person** and a **role**. A sentry,
     * a hewer, a generic wolf — an `Extra` is *the* sentry, not somebody
     * called anything, and the same row stands up any number of them. A
     * role has no private opinion of you to hold: what the watch thinks
     * of you belongs to the watch, not to whichever body is on the gate
     * tonight (that institution-held opinion is designed and deferred).
     *
     * ⚠ Why a declared hook and not "not `Cast` ⇒ no regard": a kept
     * animal is also neither a `Cast` nor a singleton, and it *must*
     * hold regard — that regard is the whole mechanism of the bond. The
     * mask is a fact about the RUNG, and `Extra` is the rung, so the
     * rung is what declares it.
     *
     * A `false` host no-ops in {@link setRegard}, so nothing accumulates
     * even in memory — there is no record to write, flush or hydrate.
     * Recognition is untouched: an Extra may still learn who you are for
     * the session and greet you, which is role behaviour, not an opinion.
     *
     * @hook
     */
    public keepsPersonalRegard(): boolean {
      return true;
    }

    /**
     * Set an absolute (clamped) regard value. Sealed; see {@link adjustRegard}.
     * No-ops on a host that {@link keepsPersonalRegard} says holds none —
     * and `adjustRegard` routes through here, so gating it once is enough.
     */
    @Final
    @Unshadowable
    public setRegard(subject: Stuff, value: number): void {
      if (!this.keepsPersonalRegard()) return;
      const referent = subject.getIdentityPath();
      if (!referent) return;
      this.know(REGARD, referent, { regard: clampRegard(value) });
    }

    /**
     * Clear this viewer's regard for `subject` (back to "no opinion").
     * The belief record itself is kept; only the regard field drops.
     */
    @Final
    @Unshadowable
    public clearRegard(subject: Stuff): void {
      const referent = subject.getIdentityPath();
      if (!referent) return;
      this.forgetField(REGARD, referent, 'regard');
    }

    /**
     * Every regard this viewer holds, as `referent → value`. A
     * read-only snapshot for consumers (renown aggregation, display).
     */
    public regardsHeld(): ReadonlyMap<string, number> {
      const out = new Map<string, number>();
      for (const [referent, record] of this.recallRealm(REGARD)) {
        out.set(referent, record.payload.regard ?? 0);
      }
      return out;
    }
  }
  return BeliefStoreMixin;
}

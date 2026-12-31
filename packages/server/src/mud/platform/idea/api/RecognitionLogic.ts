// RecognitionLogic — the hot-reloadable logic singleton behind
// RecognitionApi. (Doc comment on the class below so @internal lands on
// the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Mixins } from '../../../lib/mixin';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { PresentationForm } from '../../../lib/description/NounPhrase';
import type { Sensor } from '../../../lib/message/Sensor';
import type { Perception } from '../../../lib/perception/Perception';
import { MixinApi } from '../../../api/mixin';
import type { RefKind } from '../../../lib/stuff/Stuff';
import type Species from '../../../lib/species/Species';
import type { FieldMark } from '../../../lib/species/FieldMark';
import type { TreeNode } from '../../../lib/species/FieldMarked';
import type { Organism, RungRead, Telling } from '../../../lib/species/Organism';
import type { NounPhrase } from '../../../lib/description/NounPhrase';
import { CompetenceBand, type CompetenceBandName } from '../../../lib/advancement/CompetenceBand';
import { AccessApi } from '../../../api/access';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { DocumentApi } from '../../../api/document';
import { StuffApi } from '../../../api/stuff';
import { SecurityApi } from '../../../api/security';
import { GrammarApi } from '../../../api/grammar';
import { TemplatePathPrefixes } from '../../../lib/paths';
// Type-only — the value is resolved lazily at call time via the
// registered singleton (see `canSeeGate`). A *static* import of any
// perception module would drag the `Modality → Idea` subsystem into this
// module's eval and crash boot. So: zero static perception imports here.
import type { VisionModality } from '../modalities/VisionModality';
import { RECOGNITION, IDENTIFICATION } from '../../../lib/belief/BeliefStore';
import { Appearance } from '../../../lib/identification/Appearance';
import { MagicApi } from '../../../api/magic';
import { PerceptionApi } from '../../../api/perception';
import { MessageApi } from '../../../api/message';



/** Template path of the vision modality singleton. */
const VISION_PATH = `${TemplatePathPrefixes.perceptionModalities}vision`;

/** Shared empty coverage set — avoids per-call allocation. */
const EMPTY_COVERAGE: ReadonlySet<string> = new Set<string>();

/**
 * Visibility backstop — `false` only when the vision substrate is loaded
 * AND reports the viewer can't see the target. When the vision singleton
 * isn't registered yet (pre-boot, unit fixtures with no modalities), the
 * gate permits: upstream callers (look, scope-walk) already decide
 * *whether* to surface a target, so this is a backstop, not the primary
 * filter.
 */
function canSeeGate(
  viewer: Stuff & Sensor & Perception,
  target: Stuff
): boolean {
  const vision = StuffApi.findByTemplatePath(VISION_PATH);
  if (!vision) return true;
  return (vision as VisionModality).canSee(viewer, target);
}

/**
 * The most-notable worn item on `target`, rendered by its viewer-blind
 * presentation, or `null` when nothing wearable is worn. v1 "most
 * notable" = the first worn `Wearable` encountered in slot order.
 */
function mostNotableWorn(target: Stuff): string | null {
  if (!MixinApi.isSlotted(target)) return null;
  for (const occupants of target.getAllOccupants().values()) {
    for (const occupant of occupants) {
      if (MixinApi.isWearable(occupant)) {
        return occupant.getPresentation();
      }
    }
  }
  return null;
}

/**
 * The maximally-obscured form for a target the viewer can't perceive —
 * "someone" for an **Agent**, "something" for matter. Never a name.
 *
 * ⭐⭐ **It is a BRANCH question, and the branch is the answer.** This is
 * the Agent/Thing split and nothing else: an Agent is *an active presence
 * in the world* and a Thing is *matter*, which is precisely what
 * "someone" and "something" are trying to say. Every case falls out —
 * a player, a Cast member, an Extra, a Shade, a CORPSE, a head of stock,
 * a pet and a fish are all `Creature`s and therefore `Agent`s; a plant, a
 * beehive, a lantern and a rock are `Thing`s.
 *
 * ⚠⚠ **It asked `isOrganism`, and that was wrong for every PLANT in the
 * game.** `Organism` means *alive*, which is a much bigger set than
 * *somebody*: a `Plant` composes it, so a wheat stalk, a cherry tree and
 * a houseplant have always announced themselves as a person in the dark.
 * Apiculture made it loud by adding a beehive — the colony IS the
 * organism — so a box of bees answered `drop` with *"You drop someone."*
 *
 * ⚠ And two mixin predicates were tried before the branch, both wrong in
 * the other direction: `isVitals` (this file's own `Being` fixture is a
 * person with no vitals, and it caught it) and `isPersona` (only
 * `Character` composes it, so **a cow would have read "something"** —
 * a cow is an actor, and in the dark it is somebody moving about).
 * The branch is the only one of the four that gets a plant, a hive, a
 * person AND a cow right at the same time.
 *
 * ⭐ Asked as a METHOD on the object (`Stuff.isAgent`), which is both the
 * project's own inter-Stuff contract and a hard necessity at the other
 * call site: `MixinApi` sits below the branch classes and importing
 * `Agent` there is an import cycle.
 *
 * ⚠ Found by a live browser walk: three cherry trees in a dim close
 * offered themselves to the binder as *someone (1) · someone (2) ·
 * someone (3)*.
 */
function obscured(target: Stuff): string {
  // ⭐ `someone` is a PERSON's word (species review, 2026-12-16): an animal
  // the viewer cannot make out is its floor — *some small animal* — as the
  // transcript's lights-out line reads. A plant (no folk name) stays
  // `something`, and a person `someone`.
  const floor = floorPhraseOf(target);
  if (floor !== null) return floor.render();
  return target.isAgent() ? 'someone' : 'something';
}

/**
 * Whether a disguise masks `target`'s identity. A masked target's
 * baseline already reads as the covering's `appearsAs` (via
 * `getPresentation`'s disguise deferral); this gate makes `describe`
 * *withhold a known name*.
 */
function isMasked(target: Stuff): boolean {
  if (!MixinApi.isDisguisable(target)) return false;
  return target.getDisguise()?.masksIdentity ?? false;
}

/**
 * The type-axis (identification) name, or `null` when the item isn't
 * identifiable or the viewer hasn't identified it (so the unidentified
 * baseline shows).
 */
function identificationName(viewer: Stuff, target: Stuff): string | null {
  const record = currentTypeRecord(viewer, target);
  if (!record) return null;
  // ⚠ A **believed** name overrides the true one. This is the belief
  // store doing what it is for: holding something the viewer is
  // confident about and WRONG about. A cursed identify plants one, and
  // the reader has no way to tell from the inside — which is what
  // makes false information strictly worse than none.
  const believed = (record as { believedName?: unknown }).believedName;
  if (typeof believed === 'string' && believed.length > 0) return believed;
  if (!MixinApi.isIdentifiable(target)) return null;
  const known = target.getIdentifiedName();
  return known ? known : null;
}

/**
 * The viewer's **usable, current-generation** type record for `target`,
 * or `null`. The one place the "is this knowledge still good?" test
 * lives, so the name and the prose can never disagree about it.
 *
 * ⚠ A record from a PRIOR generation is deliberately treated as absent
 * (D28). Its descriptor may have been reissued meaning something else,
 * so asserting from it would state something possibly false; the caller
 * falls through to `unidentifiedLook`, which hedges instead.
 */
function currentTypeRecord(
  viewer: Stuff,
  target: Stuff,
): Record<string, unknown> | null {
  if (!MixinApi.isIdentifiable(target)) return null;
  if (!MixinApi.isBeliefStore(viewer)) return null;
  const signature = target.getIdentityPath();
  if (!signature) return null;
  const record = viewer.recall(IDENTIFICATION, signature);
  if (!record?.payload.typeKnown) return null;
  const learned = record.payload.learnedGeneration;
  if (
    typeof learned === 'number' &&
    !Appearance.isRecordCurrent(
      learned,
      MagicApi.appearanceGeneration().generation,
    )
  ) {
    return null;
  }
  return record.payload as unknown as Record<string, unknown>;
}

/**
 * **Does this viewer actually know what this is?** — the gate on
 * revealing an item's authored long description.
 *
 * Strictly narrower than "shows a type name". A **believed** name reads
 * as knowledge from the inside and is not knowledge: a misidentified
 * potion must keep showing its class's generic prose, because the
 * authored paragraph belongs to the thing it really is and would
 * contradict the name the viewer has been given. False information is
 * only worse than none while it stays uncontradicted.
 */
function knowsTrueTypeImpl(viewer: Stuff, target: Stuff): boolean {
  const record = currentTypeRecord(viewer, target);
  if (!record) return false;
  const believed = (record as { believedName?: unknown }).believedName;
  return !(typeof believed === 'string' && believed.length > 0);
}

/**
 * **What an unidentified item looks like, and how a stale record hedges**
 * (magic-items D26/D28).
 *
 * Three cases, and the middle one is the whole reason the generation
 * rides the record:
 *
 * | Record | Shows as |
 * |---|---|
 * | current generation | *a potion of healing* (handled by `identificationName`) |
 * | **prior** generation | *a blue potion — you once knew blue to mean healing* |
 * | none | *a blue potion* |
 *
 * The descriptor pool is finite, so a descriptor is eventually reissued
 * meaning something else. That is the one moment a stale record could
 * assert something false — so the display **hedges rather than lies**.
 * One field, no sweep, and it only does work in the rare case.
 * Knowledge is never invalidated; only its applicability fades.
 *
 * Returns `null` when the item has no derived appearance at all, and the
 * caller falls back to the authored short description.
 */
function unidentifiedLook(viewer: Stuff, target: Stuff): string | null {
  if (!MixinApi.isIdentifiable(target)) return null;
  const { generation, progress } = MagicApi.appearanceGeneration();
  const descriptor = target.renderAppearance(generation, progress);
  if (descriptor.length === 0) return null;

  // The bank's key (its path's leaf) is the noun: *a runed long wand*.
  const bank = target.getDescriptorBank();
  const noun = bank?.key ?? '';
  // `GrammarApi.articleFor` rather than a hardcoded "a": the descriptor
  // is drawn from a bank and half of them start with a vowel, so
  // "a iridescent crimson potion" is one draw away at all times.
  const phrase = `${descriptor} ${noun}`.trim();
  const look = `${GrammarApi.articleFor(phrase)} ${phrase}`;

  // A record from a PRIOR generation: hedge, never assert.
  if (!MixinApi.isBeliefStore(viewer)) return look;
  const signature = target.getIdentityPath();
  if (!signature) return look;
  const record = viewer.recall(IDENTIFICATION, signature)?.payload as
    | { typeKnown?: boolean; learnedGeneration?: number }
    | undefined;
  if (!record?.typeKnown) return look;
  const learned = record.learnedGeneration;
  if (
    typeof learned === 'number' &&
    !Appearance.isRecordCurrent(learned, generation)
  ) {
    const thenDescriptor = Appearance.descriptorFor(
      noun,
      learned,
      bank,
    );
    const known = target.getIdentifiedName();
    if (thenDescriptor.length > 0 && known) {
      return `${look} — you once knew ${thenDescriptor} to mean ${known}`;
    }
  }
  return look;
}

/**
 * Weave the activity-status decoration onto a resolved identity core.
 * Applied only to the organism-identity branches; the non-organism/
 * masked branches return `getPresentation()`, which already carries the
 * status affix, so this never double-decorates.
 */
function decorate(core: string, target: Stuff): string {
  let out = core;
  if (MixinApi.isStatus(target)) {
    const status = target.getStatus();
    if (status) out = `${out}, ${status}`;
  }
  // ⭐ A sleeper says where it sleeps (organism-sleep D11/D12).
  const where = MixinApi.isVitals(target) ? target.sleepWhere() : null;
  if (where) out = `${out}, ${where}`;
  return out;
}

/**
 * The bare "what a stranger sees" stem — authored `shortDescription`
 * ("a crossing guard"), else a species-generated fallback ("a dwarf"),
 * else "someone". Never leaks a proper name, carries NO worn-feature or
 * status affix. This is the concise identity a stranger reads in ambient
 * act lines; `salientFeaturesImpl` layers the distinguishing worn item on
 * top of it for the fuller presence / targeting surfaces.
 */
function strangerStem(viewer: Stuff | undefined, target: Stuff): string {
  // ⭐⭐ ONE ladder, asked for the stranger's view — not a second copy of
  // it maintained here.
  //
  // This function used to walk its own rungs: description → species →
  // "someone", prepending the article by hand. That was the same ladder
  // `presentationCore` walked, minus the name and the disguise, kept in
  // step by hand. It stopped being possible the moment the article moved
  // into a `register` field — reading `getShortDescription()` raw now
  // yields a STEM, so this returned "weaver" where it used to return
  // "a weaver", for every stranger in the game.
  //
  // `presentationPhrase('stranger')` IS "the same rungs, minus the name
  // and the disguise". The object owns its ladder; this asks for a view
  // of it.
  // ⭐ With the viewer, so rung 4 is what THEY can tell it to (species W5).
  return target.presentationPhrase('stranger', viewer).render();
}

/** The `salientFeatures` face — see the object surface (Stuff/BeliefStore). */
function salientFeaturesImpl(
  viewer: Stuff | undefined,
  target: Stuff,
  covered: ReadonlySet<string> = EMPTY_COVERAGE
): string {
  let stem = strangerStem(viewer, target);

  // Most-notable worn item, unless the disguise covers the body region.
  if (covered.size === 0) {
    const worn = mostNotableWorn(target);
    if (worn) stem = `${stem} wearing ${worn}`;
  }

  // ⭐⭐ A body's DECAY, which is the one thing that tells two of them
  // apart. `getDecayStage()` had computed `fresh | stale | decomposed |
  // spent` since the mortality build and **had no production reader at
  // all** — so two of one player's corpses at different decay states were
  // indistinguishable in the UX: the same keywords (the carcass chain's
  // keyword union gave them the dead thing's name keywords too), nothing
  // in this form but a worn item, and then a bare ordinal — the exact
  // *two buttons both labelled "a cane rod"* failure the fishing drive
  // caught.
  //
  // ⭐ It belongs HERE and not in a key, because this is the form the UX
  // actually refers to things by: `PromptLogic.projectMatches` renders
  // every disambiguation choice in it, and `perceivedKeywordsImpl`
  // tokenizes it into targeting keywords — so a player both READS the
  // word and can TYPE it (`butcher decomposed`). A durable timestamp can
  // do neither.
  //
  // ⚠ No competence gate, deliberately: *competence resolves DETAIL and
  // never ACCESS* (`instrumentation.md`), so anyone who can see the body
  // gets the band and `getForensicReadability()` remains what a
  // practitioner's examination resolves further.
  const decay = decayWord(target);
  if (decay) stem = `${stem}, ${decay}`;

  return stem;
}

/**
 * The decay band as the word a player sees AND types, or `null` when
 * there is nothing to say.
 *
 * ⭐ The stage name IS the player's word — one vocabulary, not a prose
 * translation of an engine enum that could drift out of step with it.
 *
 * ⚠ `fresh` is deliberately silent, for the same reason only a TIE gets
 * an ordinal: a word every corpse carries tells you nothing and would
 * make `fresh` a targeting keyword that matches every body in the room.
 * **Every living creature composes `PostmortemMixin`** (it wraps
 * `CreatureBase`), so the silence is also what keeps this off the living
 * — `getDecayStage()` answers `fresh` while `diedAtGameSec` is 0.
 */
function decayWord(target: Stuff): string | null {
  if (!MixinApi.isPostmortem(target)) return null;
  const stage = target.getDecayStage();
  return stage === 'fresh' ? null : stage;
}

/**
 * The viewer-aware identity core, tiered by two independent affixes:
 *
 *   - `withFeatures` — for an unrecognized being, layer the distinguishing
 *     worn item onto the bare stem ("a crossing guard" →
 *     "a crossing guard wearing a faded hi-vis vest"). Reserved for
 *     *targeting* (`perceivedKeywords`), so `look vest` still resolves a
 *     stranger even though the prose stays concise.
 *   - `withStatus` — weave the activity-status affix ("…, watching the
 *     empty road"). Reserved for the **presence-scan** prose (the room
 *     occupant roll-call).
 *
 * The default (`describe`, both false) is the concise identity — a
 * recognized name or the bare stem — with NO worn feature and NO status,
 * so ambient act lines read "a crossing guard says …", not the whole life
 * story. The escalation is deliberate: acts → `describe`, the `look here`
 * roll-call → `describeWithStatus`, `look <him>` → the long description.
 * The fallback branches (no-sensor / obscured / masked) never decorate.
 */
function describeCore(
  viewer: Stuff | undefined,
  target: Stuff,
  form: PresentationForm
): string {
  // ⭐⭐ `bare` and `handle` short-circuit EVERY gate below, and that is
  // the disguise/anonymity split in two lines of code. A disguise works
  // because somebody is LOOKING AT YOU; a channel is not looking. So a
  // hooded man on a named channel is himself, and an anonymous poster is
  // a handle no matter how plainly he is standing there.
  // ⭐ A name on a channel is the FULL name (forums W12, *"it should give
  // full names"*) — given name and surname (`Named.getNameInFull()`).
  if (form === 'bare') {
    if (MixinApi.isNamed(target) && target.getName()) return target.getNameInFull();
    return target.handlePhrase().render();
  }
  if (form === 'handle') return target.handlePhrase().render();
  // ⭐ A plain channel post (species W6, D15): the name to a viewer who
  // knows them — learned any way, a channel line included — else the
  // handle. No body is seen, so no hood and no species reach it.
  if (form === 'acquainted') {
    if (viewer !== undefined && (viewer.stuffId === target.stuffId || (viewer.getIdentityPath() ?? '') === target.getIdentityPath())) {
      return describeCore(viewer, target, 'bare');
    }
    const known =
      viewer !== undefined && MixinApi.isBeliefStore(viewer)
        ? viewer.knownNameOf(target.getIdentityPath() ?? '')
        : null;
    // Known by their own given name is knowing who they are: the full name.
    if (known !== null && MixinApi.isNamed(target) && known === target.getName()) return target.getNameInFull();
    return known ?? target.handlePhrase().render();
  }

  const { baseline, rec } = recognized(viewer, target);
  // ⭐ The gates ran once; a rung read inside this render (a stranger's
  // rung 4) does not run them again (species W5 — the look bench).
  const outer = gatedPair;
  if (viewer !== undefined && rec.kind === 'persona') gatedPair = { viewer, target };
  try {
    return renderForm(rec, viewer, target, form, baseline);
  } finally {
    gatedPair = outer;
  }
}

/**
 * The baseline and what `viewer` perceives `target` as — worked out once a
 * FRAME (a sentence renders the same body in several forms, and nothing
 * writes while it renders), else fresh.
 */
function recognized(viewer: Stuff | undefined, target: Stuff): FrameSight {
  const memo = viewer !== undefined && frame !== null && frame.viewer === viewer ? frame.sights : null;
  const known = memo?.get(target);
  if (known !== undefined) return known;
  const baseline = target.getPresentation();
  const sight: FrameSight = { baseline, rec: recognitionOf(viewer, target, baseline) };
  memo?.set(target, sight);
  return sight;
}

/** One body as a frame saw it: its viewer-blind baseline and the recognition. */
interface FrameSight {
  readonly baseline: string;
  readonly rec: Recognition;
}

/**
 * The viewer and target whose gates the render in progress already passed
 * — a memo for ONE synchronous render, so the rung read a stranger's name
 * reaches through `presentationPhrase` does not repeat them. Never outlives
 * the call that set it.
 */
let gatedPair: { viewer: Stuff; target: Stuff } | null = null;

/**
 * What `viewer` perceives `target` as, worked out ONCE — every perception
 * gate and every recall — so the forms a caller wants can all be rendered
 * from it (call-security-performance, 2026-11). `perceivedKeywords` wants two
 * forms of every candidate, and running every gate twice for them was the
 * cost: the forms differ only in the last branch, for a true stranger.
 *
 * Not a memo: it lives for one call. A shadow can confer a sense between
 * two calls, so nothing here outlives the call that asked.
 */
type Recognition =
  /** No viewer, or one who cannot run perception queries. */
  | { readonly kind: 'viewerless' }
  /** A gate ended it (cannot see; a mask): the same words in every form. */
  | { readonly kind: 'fallback'; readonly text: string }
  /** A person: the recalled name and the identified type, either absent. */
  | { readonly kind: 'persona'; readonly instanceName: string | null; readonly typeName: string | null }
  /** Anything else: the core is settled (label, type, look or baseline). */
  | { readonly kind: 'thing'; readonly core: string };

function recognitionOf(viewer: Stuff | undefined, target: Stuff, baseline: string): Recognition {
  // No viewer at all: a log, a snapshot, the history ring, the group
  // label the occupant block builds for a whole room at once. Nobody is
  // being recognized — but the object's OWN decorations still apply, and
  // that distinction cost a real regression: `distinguishing` with no
  // viewer is exactly what the old `salientFeaturesOf(target)` was, and
  // collapsing it to the baseline silently stopped the room's similarity
  // grouping finding "12 dwarves in red robes".
  if (!viewer) return VIEWERLESS;

  // The viewer must be able to run perception queries.
  if (!MixinApi.isSensor(viewer) || !MixinApi.isPerception(viewer)) return VIEWERLESS;
  // Backstop visibility gate. ⭐ Not for what you KNOW without seeing it
  // (size and carrying drive, steps 14 and 20): what is on your own body —
  // the mug in your own shut pack, by touch — and what the builder lens
  // shows its builder read by name, not as "something".
  const known =
    (MixinApi.isCarrying(viewer) && viewer.tierOf(target) !== 'elsewhere') ||
    PerceptionApi.perceivedHow(viewer, target) === 'builder';
  if (!known && !canSeeGate(viewer, target)) {
    return { kind: 'fallback', text: obscured(target) };
  }

  // A masked being: the known name is withheld by *not* consulting
  // recognition.
  if (isMasked(target)) return { kind: 'fallback', text: baseline };

  // The type-axis name, if the viewer has identified this type.
  const typeName = identificationName(viewer, target);

  // ⭐⭐ Recognition (instance axis) — **persons only.**
  //
  // Recognition exists so that a PERSON can be a stranger to you, wear a
  // hood, or be impersonated. An animal can be none of those things. So
  // the gate narrows from every organism to every *persona*: a
  // non-person organism renders its presentation — its name if it has
  // one, its stem if it does not — to everybody alike.
  //
  // ⭐ Which is what makes a named animal findable at all. An unnamed
  // stray is "a thin cat" to the whole street; the moment somebody names
  // it, it is "Mouse" to the whole street, including to a neighbour who
  // has never met it. *It has a name, and names are public.* That is the
  // second route by which a lost animal gets home, and it costs nothing
  // but this narrowing.
  //
  // ⚠ `isPersona` and not the body's `isPerson()`: the former is
  // structural (a composition fact, true before anything warms), the
  // latter reads the species Idea's Personhood — a different question (a
  // named animal is a persona and no person).
  if (MixinApi.isPersona(target)) {
    const referent = target.getIdentityPath();
    const instanceName =
      referent && MixinApi.isBeliefStore(viewer)
        ? (viewer.recall(RECOGNITION, referent)?.knownAs ?? null)
        : null;
    return { kind: 'persona', instanceName, typeName };
  }

  // Items / inert things: the identified type; else the DERIVED
  // unidentified look (which hedges a stale record rather than lying);
  // else the authored baseline.
  //
  // A player's own LABEL wins over both (D28) — it is the fix for the
  // one incongruity derived appearance creates, so it has to be visible
  // even once you know what the thing is.
  const label = MixinApi.isLabelled(target) ? target.getLabel() : '';
  if (label.length > 0) {
    return { kind: 'thing', core: typeName ? `${label} (${typeName})` : label };
  }
  // ⭐⭐ A living thing that is nobody (species W5, D12–D13; G1, G1b): its
  // KIND reads at the rung this viewer can tell — its name stays public
  // (*Pilot, something like a cat*), and an authored description shows as
  // it always did. A tree whose kingdom names nothing (a plant, a fungus)
  // is not read, and reads as before.
  if (MixinApi.isOrganism(target)) {
    const core = creatureCore(viewer, target);
    if (core !== null) return { kind: 'thing', core };
  }
  return { kind: 'thing', core: typeName ?? unidentifiedLook(viewer, target) ?? baseline };
}

/**
 * The name of a non-person living thing for `viewer` — `null` to keep the
 * old answer (an authored description, or a tree nobody reads).
 */
function creatureCore(viewer: Stuff, target: Stuff): string | null {
  const told = toldOf(viewer, target);
  // The gates are passed and the told name read: straight to the walk.
  const read = !MixinApi.isOrganism(target) ? null : told !== null ? toldRead(viewer, target, told.read) : walkOnce(viewer, target);
  if (read === null) return null;
  const name = told?.name ?? (MixinApi.isNamed(target) ? target.getName() : '');
  if (name) return `${name}, ${read.folkName}`;
  // G1b: an authored description shows as today; only the kind is gated.
  if (MixinApi.isVisible(target) && target.getShortDescription()) return null;
  return read.folkName;
}

/* ────────── the rung read (species W5, plan D12) ──────────
 * What kind of living thing a viewer can tell this is: the deepest rung of
 * the tree whose marks they perceive now and whose rung they know (by
 * sight, by encounters, or by the natural-history band a mark asks); else
 * the kingdom's folk name with a size word. Pure: it reads the viewer's
 * memory and the light, and writes nothing — `look`'s perception moment
 * (`BeliefStoreMixin.noteSeen`) is where seeing teaches.
 */

/**
 * ⭐ **One frame** (the look bench, species W6): the render of ONE message
 * for ONE viewer — `Mml.toString(viewer)` opens it and closes it. Nothing
 * writes while a sentence renders, so within it the rung read of a target
 * is the same every time it is asked (a look names a body three ways: its
 * chip, its presence line, its distinguishing form), the tree's nodes do
 * not move, and the realm's look-alike candidates resolve once. Outside a
 * frame every read is worked out fresh, as before. Never outlives the
 * render that opened it (the `gatedPair` discipline, one level up).
 */
interface Frame {
  readonly viewer: Stuff;
  /** Nested renders for the same viewer (a fragment inside a fragment). */
  depth: number;
  /** What the viewer perceives each target as (every form renders from it). */
  readonly sights: Map<Stuff, FrameSight>;
  /** The walk's answer per target (after the gates). */
  readonly walks: Map<Stuff, RungRead | null>;
  /** Each tree node by path, as resolved this frame. */
  readonly nodes: Map<string, Node | null>;
  /** The realm list's resident species that carry marks — the look-alike candidates. */
  realmSpecies: readonly Node[] | null;
  /** The familiarity threshold (a setting read). */
  threshold: number | null;
}

/** The frame being rendered, if any; an outer one for another viewer waits beneath it. */
let frame: Frame | null = null;
const outerFrames: Frame[] = [];

/** Where the realm's common knowledge is shipped (species-and-names). */
const KNOWN_BY_SIGHT_PATH = '/species-and-names/known-by-sight/realm';

/** The Discipline a mark's `skill` asks for. */
const NATURAL_HISTORY = 'natural-history';

/** Encounter days before a kind is known by sight, when no setting says (G4). */
const DEFAULT_FAMILIAR_AFTER = 3;

/** G15 — the size word at the floor, by mass (kg): below each bound. */
const SIZE_WORDS: ReadonlyArray<{ below: number; word: string | null }> = [
  { below: 1, word: 'tiny' },
  { below: 20, word: 'small' },
  { below: 200, word: null },
  { below: 1000, word: 'large' },
  { below: Infinity, word: 'huge' },
];

/** The realm's known-by-sight list once read; `null` until then. */
let knownBySight: ReadonlySet<string> | null = null;
/** The read in flight, so a cold burst starts one. */
let knownBySightLoad: Promise<void> | null = null;
/** After a failed read, no new read before this (ms since the epoch). */
let knownBySightRetryAt = 0;
/** The failure is said once (`errors`), not at every look. */
let knownBySightReported = false;

/** How long a failed read waits before the next use tries again. */
const KNOWN_BY_SIGHT_RETRY_MS = 60_000;

/**
 * Read the realm's list, once. ⭐ A FAILED read is never kept: the read goes
 * on with what each viewer learned (an empty list) and the next use after a
 * short wait tries again, so a list that was missing at boot is known as
 * soon as it lands. The failure is an authored error said once (`errors`);
 * a write of the list ({@link RecognitionLogic.forget}) clears it all.
 */
function warmKnownBySight(): Promise<void> {
  if (knownBySight !== null) return Promise.resolve();
  if (knownBySightLoad !== null) return knownBySightLoad;
  if (Date.now() < knownBySightRetryAt) return Promise.resolve();
  // The realm's common knowledge is a catalogued kind: served to the game
  // whatever its readers, so whoever is acting reads it — no elevation.
  knownBySightLoad = DocumentApi.read(KNOWN_BY_SIGHT_PATH)
    .then((doc) => {
      const knows = doc?.getData().knows;
      if (!Array.isArray(knows)) throw new Error('no list of rungs (knows:) at the path');
      knownBySight = new Set(knows.filter((k): k is string => typeof k === 'string'));
      knownBySightReported = false;
    })
    .catch((err: unknown) => {
      knownBySightRetryAt = Date.now() + KNOWN_BY_SIGHT_RETRY_MS;
      if (knownBySightReported) return;
      knownBySightReported = true;
      void import('../../../api/diagnostics').then(({ DiagnosticApi }) => DiagnosticApi.record({
        path: KNOWN_BY_SIGHT_PATH,
        severity: 'error',
        message: `The realm's known-by-sight list could not be read: ${String(err)}`,
      })).catch((e: unknown) => console.error('identification: the known-by-sight diagnostic was not recorded', e));
    })
    .finally(() => { knownBySightLoad = null; });
  return knownBySightLoad;
}

/** Drop what was read (or failed): the next use reads the list again. */
function forgetKnownBySight(): void {
  knownBySight = null;
  knownBySightRetryAt = 0;
  knownBySightReported = false;
}

/** The list, or empty while it is cold (and the read is started). */
function realmKnows(): ReadonlySet<string> {
  if (knownBySight === null) {
    void warmKnownBySight().catch((err: unknown) => console.error('identification: the known-by-sight warm failed', err));
  }
  return knownBySight ?? EMPTY_KNOWN;
}

const EMPTY_KNOWN: ReadonlySet<string> = new Set();

/** How many encounter days make a kind familiar (G4). */
function familiarAfter(): number {
  if (frame !== null) return (frame.threshold ??= readFamiliarAfter());
  return readFamiliarAfter();
}

/** The setting itself. */
function readFamiliarAfter(): number {
  let raw = '';
  try {
    raw = AppApi.setting(AppSettingKeys.identificationFamiliarAfter);
  } catch {
    return DEFAULT_FAMILIAR_AFTER;
  }
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_FAMILIAR_AFTER;
}

/**
 * The species and rungs `viewer` knows by sight: the realm's list, plus the
 * kinds they have met on enough days. Read per call; nothing is cached on
 * the viewer.
 */
function knows(viewer: Stuff, node: string, threshold: () => number): boolean {
  if (realmKnows().has(node)) return true;
  if (!MixinApi.isBeliefStore(viewer)) return false;
  const met = viewer.recall(IDENTIFICATION, node)?.payload.encounters ?? 0;
  return met > 0 && met >= threshold();
}

/**
 * One node of the living tree as the read sees it — a species or a rung,
 * through the tree protocol on `FieldMarkedMixin` (`treeNode()`), never by
 * class (a value import of either class here closes a load cycle through
 * the description layer).
 */
type Node = TreeNode;

/** How far a chain may climb before it is an authored cycle. */
const MAX_CHAIN = 16;

/** The node at `path`, when one is resident. */
function nodeAt(path: string | null): Node | null {
  if (!path) return null;
  if (frame !== null) {
    const known = frame.nodes.get(path);
    if (known !== undefined) return known;
    const node = resolveNode(path);
    frame.nodes.set(path, node);
    return node;
  }
  return resolveNode(path);
}

/** The node at `path` now — a registry lookup and one call through the gate. */
function resolveNode(path: string): Node | null {
  const found = StuffApi.findByTemplatePath<Stuff>(path);
  return MixinApi.isFieldMarked(found) ? found.treeNode() : null;
}

/** A node, then every node above it up to the kingdom, nearest first. */
function chainOf(node: Node): Node[] {
  const out: Node[] = [];
  for (let at: Node | null = node; at !== null && out.length < MAX_CHAIN && !out.includes(at); at = nodeAt(at.parentPath)) {
    out.push(at);
  }
  return out;
}

/** What one read can perceive of one target, memoized for the call. */
class Senses {
  private readonly seen = new Map<string, boolean>();
  constructor(
    private readonly viewer: Stuff,
    private readonly target: Stuff,
    /** The figure-level gate already passed (or the viewer knows it without looking). */
    private readonly figureSeen: boolean,
  ) {}

  /** Does the viewer perceive `mark` on the target now? */
  perceives(mark: FieldMark): boolean {
    if (mark.sense === 'vision') return this.seesAt(mark.detail ?? 'detail');
    return this.hasSense(mark.sense);
  }

  /** The light lets the viewer see the target at `detail`. */
  seesAt(detail: 'shape' | 'figure' | 'detail' | 'fine'): boolean {
    if ((detail === 'shape' || detail === 'figure') && this.figureSeen) return true;
    const known = this.seen.get(detail);
    if (known !== undefined) return known;
    const vision = StuffApi.findByTemplatePath(VISION_PATH);
    const ok =
      !vision || !MixinApi.isSensor(this.viewer) || !MixinApi.isPerception(this.viewer)
        ? true
        : (vision as VisionModality).canSee(this.viewer, this.target, detail);
    this.seen.set(detail, ok);
    return ok;
  }

  /** The viewer's kind has the channel (a mark heard, smelled or felt). */
  private hasSense(channel: 'hearing' | 'smell' | 'touch'): boolean {
    if (!MixinApi.isOrganism(this.viewer)) return false;
    const kind = this.viewer.getSpecies();
    return MixinApi.hasSenses(kind) && kind.hasSense(channel);
  }
}

/** The viewer's natural-history band — read as the world (the viewer's own mind). */
function bandOf(viewer: Stuff): CompetenceBandName {
  if (!MixinApi.isAdvancing(viewer)) return CompetenceBand.FLOOR;
  try {
    return AccessApi.asWorld('identification', () => viewer.competenceBandCached(NATURAL_HISTORY));
  } catch {
    return CompetenceBand.FLOOR;
  }
}

/** A species, not a rung. */
function isSpecies(node: Node): boolean {
  return node.rank === 'species';
}

/** The node of the tree at `path`, when it is a resident species. */
function speciesAt(path: string): Node | null {
  const node = nodeAt(path);
  return node !== null && isSpecies(node) ? node : null;
}

function readOf(node: Node, phrase: NounPhrase, marks: readonly FieldMark[], how: RungRead['how'], mistaken = false): RungRead {
  return { node: node.path, folkName: phrase.render(), phrase, marks, how, mistaken };
}

/**
 * ⭐ A record somebody gave this viewer — *that's Pilot, he's a lambret* —
 * names the kind ahead of anything they can tell (D12 step 2), true or not.
 * A told RUNG (*that's something like a cat*) is a floor under the read,
 * not a ceiling: the listener reads at least that rung, and deeper when
 * their own read resolves a kind under it ({@link toldRead}).
 */
function toldOf(viewer: Stuff, target: Stuff): { name: string | null; read: RungRead } | null {
  if (!MixinApi.isBeliefStore(viewer)) return null;
  const referent = target.getIdentityPath();
  if (!referent) return null;
  const record = viewer.recall(RECOGNITION, referent);
  const kind = record?.payload.believedKind;
  if (!record || typeof kind !== 'string') return null;
  const node = nodeAt(kind);
  if (node === null || node.phrase === null || node.rank === 'kingdom') return null;
  return { name: record.knownAs, read: readOf(node, node.phrase, [], 'told') };
}

/**
 * What a told kind makes `viewer` read: a told species as told; a told
 * rung, unless the viewer's own read already names a node UNDER it (a
 * novice told *something like a cat* still sees the lambret).
 */
function toldRead(viewer: Stuff, target: Stuff & Organism, told: RungRead): RungRead {
  const node = nodeAt(told.node);
  if (node === null || isSpecies(node)) return told;
  const own = walkOnce(viewer, target);
  const ownNode = own === null || own.how === 'floor' ? null : nodeAt(own.node);
  if (ownNode !== null && ownNode !== node && chainOf(ownNode).includes(node)) return own!;
  return told;
}

/**
 * D12 step 4 — the read stopped at rung `at` above the species: if the
 * viewer knows exactly ONE species under it whose every mark they can
 * check now the target also shows, they take it for that one.
 * Candidates come from what the viewer knows (the realm's list and their
 * own encounters) — never a search of content.
 */
function mistakenFor(viewer: Stuff, target: Node, at: Node, senses: Senses, threshold: () => number): Node | null {
  const own = new Set<string>();
  for (const node of chainOf(target)) {
    for (const m of node.marks) own.add(m.key);
    if (node === at) break;
  }
  // The realm's kinds (resolved once a frame), then the viewer's own —
  // read fresh: a sighting can make a kind familiar between two frames.
  const realm = realmKnows();
  const candidates: Node[] = [...realmCandidates()];
  if (MixinApi.isBeliefStore(viewer)) {
    for (const [path, record] of viewer.recallRealm(IDENTIFICATION)) {
      if (realm.has(path) || (record.payload.encounters ?? 0) < threshold()) continue;
      const species = speciesAt(path);
      if (species !== null) candidates.push(species);
    }
  }
  let found: Node | null = null;
  for (const species of candidates) {
    if (species.path === target.path) continue;
    // ⭐ Cheap reject first: a kind whose own marks the target does not
    // show is no look-alike — most of the list leaves here, unclimbed.
    if (species.marks.length === 0 || !species.marks.every((m) => own.has(m.key))) continue;
    const chain = chainOf(species);
    const under = chain.indexOf(at);
    if (under <= 0) continue;
    // Its marks below the shared rung — each one the viewer can check now
    // must be one the target shows. A kind with none to check is its look,
    // which the target does not share.
    const checkable = chain.slice(0, under).flatMap((n) => n.marks).filter((m) => senses.perceives(m));
    if (checkable.length === 0 || !checkable.every((m) => own.has(m.key))) continue;
    if (found !== null) return null; // two look-alikes: it stops at the rung
    found = species;
  }
  return found;
}

/** The realm list's resident species — memoized for the frame, else resolved now. */
function realmCandidates(): readonly Node[] {
  if (frame !== null && frame.realmSpecies !== null) return frame.realmSpecies;
  const out: Node[] = [];
  for (const path of realmKnows()) {
    const species = speciesAt(path);
    if (species !== null) out.push(species);
  }
  if (frame !== null) frame.realmSpecies = out;
  return out;
}

/**
 * ⭐⭐ **The rung read** (D12 steps 3–5), after the gates: walk the chain
 * deepest first and stop at the first node the viewer resolves — one of
 * its OWN marks perceived now (a node with no marks is its look, seen at
 * `detail`), and the node known by sight or the mark read by the band it
 * asks. A rung nobody names (no folk name) is passed over. Nothing
 * resolved: the kingdom's folk name, with a size word (G15).
 */
function walkChain(viewer: Stuff, target: Stuff & Organism, figureSeen: boolean): RungRead | null {
  const kind = target.getSpecies();
  if (!kind) return null;
  const species = kind.treeNode();
  const senses = new Senses(viewer, target, figureSeen);
  let threshold: number | null = null;
  const after = (): number => (threshold ??= familiarAfter());
  let band: CompetenceBandName | null = null;
  const skill = (): CompetenceBandName => (band ??= bandOf(viewer));
  // ⭐ Climbed lazily: most reads stop at the species (a people, an everyday
  // animal), and every hop is a lookup and a call through the object gate.
  const seenNodes: Node[] = [];
  for (let node: Node | null = species; node !== null && seenNodes.length < MAX_CHAIN; node = nodeAt(node.parentPath)) {
    if (seenNodes.includes(node)) break;
    seenNodes.push(node);
    if (node.rank === 'kingdom') {
      // Nothing above resolved: the floor — or, for a tree whose kingdom
      // names nothing (a plant, a fungus), no read at all (as before).
      return node.folkName ? floorOf(target, kind, node) : null;
    }
    const phrase = node.phrase;
    if (phrase === null) continue;
    const marks = node.marks;
    const seen = marks.length > 0 ? marks.filter((m) => senses.perceives(m)) : senses.seesAt('detail') ? [] : null;
    if (seen === null || (marks.length > 0 && seen.length === 0)) continue;
    let how: RungRead['how'] | null = null;
    if (knows(viewer, node.path, after)) how = 'familiar';
    else if (seen.some((m) => m.skill !== null && CompetenceBand.rank(skill()) >= CompetenceBand.rank(m.skill))) how = 'skill';
    if (how === null) continue;
    if (node !== species && !isSpecies(node)) {
      const other = mistakenFor(viewer, species, node, senses, after);
      if (other !== null && other.phrase !== null) return readOf(other, other.phrase, seen, 'familiar', true);
    }
    return readOf(node, phrase, seen, how);
  }
  return null;
}

/** D12 step 5 — the kingdom's folk name, sized: *some small animal*. */
function floorOf(target: Stuff, species: Species, kingdom: Node): RungRead {
  // A body that knows its own mass says it; one that reads none (an
  // unweighed fixture) is its kind's adult.
  const own = MixinApi.isTangible(target) ? target.getMass().rawValue() : 0;
  const kg = own > 0 ? own : species.getBaseMass();
  const word = SIZE_WORDS.find((s) => kg < s.below)?.word ?? null;
  const folk = kingdom.folkName;
  const words = word ? `some ${word} ${GrammarApi.withoutArticle(folk)}` : folk;
  return readOf(kingdom, GrammarApi.properPhrase(words), [], 'floor');
}

/**
 * The floor of a living thing that is not a person, with no viewer in it
 * (the mass and the kingdom are the body's own) — `null` for a person, a
 * thing that is not alive, or a kingdom with no folk name.
 */
function floorPhraseOf(target: Stuff): NounPhrase | null {
  if (!MixinApi.isOrganism(target) || target.isPerson()) return null;
  const species = target.getSpecies();
  const kingdom = species?.getKingdom();
  if (!species || !kingdom || !kingdom.getFolkName()) return null;
  return floorOf(target, species, kingdom.treeNode()).phrase;
}

/**
 * The rung read with its gates (D12 step 1): no reading viewer → none; a
 * target the viewer cannot see → the floor (*some small animal*; a person
 * *someone*); a
 * masked person → none (the presentation keeps the mask's word). Then what
 * the viewer was told, then the walk.
 */
function rungReadImpl(viewer: Stuff, target: Stuff, gatePassed = false): RungRead | null {
  if (!MixinApi.isOrganism(target)) return null;
  if (!MixinApi.isSensor(viewer) || !MixinApi.isPerception(viewer)) return null;
  const figureSeen = gatePassed || (gatedPair !== null && gatedPair.viewer === viewer && gatedPair.target === target);
  if (!figureSeen) {
    const known =
      (MixinApi.isCarrying(viewer) && viewer.tierOf(target) !== 'elsewhere') ||
      PerceptionApi.perceivedHow(viewer, target) === 'builder';
    if (!known && !canSeeGate(viewer, target)) {
      const species = target.getSpecies();
      const kingdom = species?.getKingdom();
      if (!species || !kingdom || !kingdom.getFolkName()) return null;
      if (!target.isPerson()) return floorOf(target, species, kingdom.treeNode());
      return readOf(kingdom.treeNode(), GrammarApi.properPhrase(obscured(target)), [], 'floor');
    }
    if (isMasked(target)) return null;
  }
  // A person is never told a kind (W6 writes `believedKind` for creatures).
  const told = MixinApi.isPersona(target) ? null : toldOf(viewer, target);
  return told !== null ? toldRead(viewer, target, told.read) : walkOnce(viewer, target);
}

/**
 * The walk, past the gates (so the figure is seen) — asked once per target
 * within a frame, else worked out fresh.
 */
function walkOnce(viewer: Stuff, target: Stuff & Organism): RungRead | null {
  if (frame === null || frame.viewer !== viewer) return walkChain(viewer, target, true);
  const memo = frame.walks.get(target);
  if (memo !== undefined) return memo;
  const read = walkChain(viewer, target, true);
  frame.walks.set(target, read);
  return read;
}

/** Open a frame for `viewer` (or go one deeper in the open one). */
function enterFrameImpl(viewer: Stuff): void {
  if (frame !== null && frame.viewer === viewer) {
    frame.depth++;
    return;
  }
  if (frame !== null) outerFrames.push(frame);
  frame = { viewer, depth: 1, sights: new Map(), walks: new Map(), nodes: new Map(), realmSpecies: null, threshold: null };
}

/** Close one level of `viewer`'s frame; the last one drops it. */
function leaveFrameImpl(viewer: Stuff): void {
  if (frame === null || frame.viewer !== viewer) return;
  if (--frame.depth > 0) return;
  frame = outerFrames.pop() ?? null;
}

/** The contraction a told creature's pronoun takes before its kind. */
const IS_CONTRACTION: Readonly<Record<string, string>> = { he: "he's", she: "she's", it: "it's", they: "they're" };

/** `he's` / `she's` / `it's` — a gendered body's pronoun, else an organism's sex. */
function pronounIs(subject: Stuff): string {
  let pronoun = 'it';
  if (MixinApi.isGendered(subject)) pronoun = GrammarApi.pronoun(subject);
  else if (MixinApi.isOrganism(subject)) {
    const sex = subject.getSex();
    if (sex === 'male') pronoun = 'he';
    else if (sex === 'female') pronoun = 'she';
  }
  return IS_CONTRACTION[pronoun] ?? `${pronoun} is`;
}

/**
 * ⭐ What `teller` says a living thing is (species W6, D15; `AcquaintanceMixin.pointOut`):
 * its name is public (G1); its kind is what the TELLER can tell it to — the
 * rung read, or for a tree the read does not reach (a plant) its common
 * name. The floor (*some small animal*) is no kind. A person is not told
 * this way (by name only — the soul's own belief read).
 */
function tellingImpl(teller: Stuff, subject: Stuff): Telling | null {
  if (MixinApi.isPersona(subject) || !MixinApi.isOrganism(subject)) return null;
  const name = MixinApi.isNamed(subject) ? subject.getName() || null : null;
  // The object's own read (`rungFor`) — what the teller would see on `look`.
  const read = subject.rungFor(teller);
  let kind: string | null = null;
  let believedKind: string | null = null;
  if (read !== null && read.how !== 'floor') {
    kind = read.phrase.render();
    believedKind = read.node;
  } else if (read === null) {
    const common = subject.getCommonNames()[0];
    if (common) kind = GrammarApi.phrase(common, 'indefinite').render();
    believedKind = subject.getSpeciesPath() ?? null;
  }
  if (name === null && kind === null) return null;
  const said =
    name === null ? `That's ${kind}.`
      : kind === null ? `That's ${name}.`
        : `That's ${name} — ${pronounIs(subject)} ${kind}.`;
  return { name, said, believedKind };
}

const VIEWERLESS: Recognition = { kind: 'viewerless' };

/**
 * One form of `target` from a recognition already worked out. The
 * fallback branches (no-sensor / obscured / masked) never decorate.
 */
function renderForm(
  rec: Recognition,
  viewer: Stuff | undefined,
  target: Stuff,
  form: PresentationForm,
  baseline: string
): string {
  if (rec.kind === 'viewerless') return viewerlessForm(target, form, baseline);
  if (rec.kind === 'fallback') return rec.text;
  const withStatus = form === 'presence';
  if (rec.kind === 'thing') return withStatus ? decorate(rec.core, target) : rec.core;

  const { instanceName, typeName } = rec;
  // ⭐ `formal` is the full name WITH honorific and suffix — but only
  // for somebody this viewer actually recognizes. It is a richer form
  // of a name you already have, never a way to learn one.
  if (form === 'formal' && instanceName && MixinApi.isNamed(target)) {
    const full = target.getFullName();
    if (full) return full;
  }
  let core: string;
  if (instanceName && typeName) core = `${instanceName}, ${typeName}`;
  else if (instanceName) core = instanceName;
  else if (typeName) core = typeName; // identified, not yet recognized
  // A true stranger: the bare stem, or the worn-augmented salient form
  // when the caller wants distinguishing features (targeting).
  else core = form === 'distinguishing' ? salientFeaturesImpl(viewer, target) : strangerStem(viewer, target);
  return withStatus ? decorate(core, target) : core;
}

/** The `describe` face — see the object surface (Stuff/BeliefStore). */
function describeImpl(
  viewer: Stuff | undefined,
  target: Stuff,
  form: PresentationForm
): string {
  return describeCore(viewer, target, form);
}

/**
 * A form resolved with nobody recognizing — a log, a snapshot, a label
 * built once for a whole room.
 *
 * ⭐ Recognition is what is missing, not decoration: the object can
 * still say what it is wearing and what it is doing. A log also wants
 * the fullest honest answer, because there is no secret to keep from it.
 */
function viewerlessForm(
  target: Stuff,
  form: PresentationForm,
  baseline: string
): string {
  if (form === 'formal') {
    if (!MixinApi.isNamed(target)) return baseline;
    return target.getFullName() || baseline;
  }
  if (form === 'distinguishing') return salientFeaturesImpl(undefined, target);
  if (form === 'presence') return decorate(baseline, target);
  return baseline;
}

/**
 * The kind read. Deliberately built from the same
 * three gates `describeCore` opens with, in the same order — a viewer
 * who cannot see, or who is looking at a mask, must not be handed the
 * one fact the mask exists to hide.
 *
 * ⚠ The `npc` answers below are **false statements told to a fooled
 * viewer**, which is exactly what `getPresentation()` already does for
 * a disguised being. The alternative — a third "unknown" wire tag —
 * would announce *that* something is being withheld, which is the
 * honest-fog failure this build is trying not to commit.
 */
function kindOfImpl(viewer: Stuff | undefined, target: Stuff): RefKind {
  // Not a living thing at all — say so, rather than calling a chair an
  // NPC. ⚠ A corpse still composes `Organism` and so lands on `npc`;
  // an emitter naming a corpse (or the puppeteer wearing one) says
  // `Mml.thing` / `Mml.npc` outright. That is the case this whole face
  // is built to leave explicit.
  if (!MixinApi.isOrganism(target)) return 'thing';
  if (!MixinApi.isHasInteractive(target)) return 'npc';
  // No viewer: logs, snapshots, `refOf`. Nobody is being fooled, so
  // report the object's own truth.
  if (!viewer) return 'player';
  if (!MixinApi.isSensor(viewer) || !MixinApi.isPerception(viewer)) {
    return 'player';
  }
  if (!canSeeGate(viewer, target)) return 'npc';
  if (isMasked(target)) return 'npc';
  return 'player';
}

/** The `perceivedKeywords` face — see the object surface (Stuff/BeliefStore). */
function perceivedKeywordsImpl(viewer: Stuff, target: Stuff): string[] {
  if (MixinApi.isOrganism(target)) {
    // Targeting keeps the distinguishing worn features (the `withFeatures`
    // form) even though the prose (`describe`) drops them, so `look vest`
    // resolves a stranger the roll-call prose names only "a crossing
    // guard". Status is not a targeting handle, so `withStatus` stays off.
    // ⭐ What you may call somebody is the WHOLE of what you perceive them as,
    // as phrases and never loose words: the scorer already answers a single word
    // of a phrase, one tier down. So `mary-jane` and `o'brien` answer whole (the
    // tokenizer splits on punctuation), `mary` and `vest` still find them, and
    // the jumper in your hand outranks the stranger who is wearing one (the
    // drive: `order wash for jumper` bound a person).
    // ⭐ Both forms from ONE recognition: every gate and recall once.
    const baseline = target.getPresentation();
    const rec = recognitionOf(viewer, target, baseline);
    const plain = renderForm(rec, viewer, target, 'concise', baseline);
    const worn = renderForm(rec, viewer, target, 'distinguishing', baseline);
    const perceived = [
      ...new Set(
        [
          plain.toLowerCase().trim(),
          worn.toLowerCase().trim(),
          GrammarApi.tokenize(plain).join(' '),
          GrammarApi.tokenize(worn).join(' '),
        ].filter((k) => k.length > 0),
      ),
    ];
    // ⭐ An ANIMAL keeps its authored keywords too: a named cat is still a
    // cat, and `pet cat` must reach Mouse. A person does not — what you
    // may target somebody by is exactly what you perceive them as, which
    // is the whole of disguise (found live: `look cat` found nothing the
    // moment she had a name).
    if (!MixinApi.isPersona(target) && MixinApi.isPerceptible(target)) {
      return [...new Set([...perceived, ...target.getKeywords(viewer)])];
    }
    return perceived;
  }
  // ⭐ A thing answers to its own keyword face for `viewer` — its name
  // among them (`NamedMixin`), its details as `viewer` may address them.
  if (MixinApi.isPerceptible(target)) return target.getKeywords(viewer);
  if (MixinApi.isNamed(target)) return target.getKeywords(viewer);
  return [];
}

/** The `learnIdentity` face — see the object surface (Stuff/BeliefStore). */
function learnIdentityImpl(
  viewer: Stuff,
  subject: Stuff,
  name: string | null
): void {
  if (!MixinApi.isBeliefStore(viewer)) return;
  const referent = subject.getIdentityPath();
  if (!referent) return;
  viewer.know(RECOGNITION, referent, { knownAs: name });
}

/** The `recognizes` face — see the object surface (Stuff/BeliefStore). */
function recognizesImpl(viewer: Stuff, subject: Stuff): boolean {
  if (!MixinApi.isBeliefStore(viewer)) return false;
  const referent = subject.getIdentityPath();
  if (!referent) return false;
  const record = viewer.recall(RECOGNITION, referent) as
    | { knownAs?: string | null }
    | undefined;
  return !!record?.knownAs;
}

/**
 * RecognitionLogic — the hot-reloadable logic singleton behind
 * {@link RecognitionApi}.
 *
 * Lives at `/platform/idea/api/recognition` (a stateless `Stuff` singleton, no
 * backing `Template`). Since the Api OO sweep the PUBLIC surface is the
 * object faces — `stuff.describeFor(viewer)` and friends on the Stuff
 * base (via the registered `RecognitionFace`), and the viewer realm on
 * `BeliefStoreMixin` — so the methods here are ungated (P5 parity with
 * the retired Public statics); `BootstrapManager.installFrameworkWiring`
 * registers this singleton as the face (the registry-class-handoff
 * cycle-avoidance pattern).
 *
 * Like the Api face, this file makes **zero static perception imports** —
 * the vision modality is resolved lazily off its registered singleton.
 *
 * @internal
 */
/** The document store and the installer — the callers of a kind's service. */
const DocumentServiceCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/DocumentLogic#DocumentLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/PackLogic#PackLogic'),
);

@Unshadowable
export class RecognitionLogic extends ApiLogic {
  /**
   * The `describe` face — see the object surface (Stuff/BeliefStore).
   *
   * Wrapped in `SecurityApi.projectAcross` (the read aperture): naming
   * is a *projection of a person*, and the interior walk (perception,
   * light, disguise, belief) reads the far object — the aperture runs
   * it omni only when viewer and target sit on opposite sides of a
   * circle boundary. The outer `describeFor` hop is admitted by the
   * boundary's exempt-method set.
   */
  public describe(
    viewer: Stuff | undefined,
    target: Stuff,
    form: PresentationForm = 'concise'
  ): string {
    return SecurityApi.projectAcross(viewer ?? target, target, () =>
      describeImpl(viewer, target, form),
    this);
  }

  /** The `learnIdentity` face — see the object surface (Stuff/BeliefStore). */
  public learnIdentity(
    viewer: Stuff,
    subject: Stuff,
    name: string | null
  ): void {
    learnIdentityImpl(viewer, subject, name);
  }

  /** The `recognizes` face — see the object surface (Stuff/BeliefStore). */
  public recognizes(viewer: Stuff, subject: Stuff): boolean {
    return recognizesImpl(viewer, subject);
  }

  /** The `knowsTrueType` face — see the object surface (Stuff/BeliefStore). */
  public knowsTrueType(viewer: Stuff, target: Stuff): boolean {
    return knowsTrueTypeImpl(viewer, target);
  }

  /** The `perceivedKeywords` face — same aperture (the targeting half). */
  public perceivedKeywords(viewer: Stuff, target: Stuff): string[] {
    return SecurityApi.projectAcross(viewer, target, () =>
      perceivedKeywordsImpl(viewer, target),
    this);
  }

  /**
   * The `kindOf` face — see the object surface (Stuff/BeliefStore). Same
   * aperture: whether they are masked is read off the far person.
   */
  public kindOf(viewer: Stuff | undefined, target: Stuff): RefKind {
    return SecurityApi.projectAcross(viewer ?? target, target, () => kindOfImpl(viewer, target), this);
  }

  /**
   * The `rungOf` face (species W5, D12; `OrganismMixin.rungFor`) — same aperture as `describe`:
   * naming a kind reads the far object's body and the light it stands in.
   */
  public rungOf(viewer: Stuff, target: Stuff): RungRead | null {
    return SecurityApi.projectAcross(viewer, target, () => rungReadImpl(viewer, target), this);
  }

  /**
   * Read the realm's known-by-sight list now, if it is cold — the
   * perception moment's preload calls it, so the first look after a boot
   * knows what everyone knows (load on use: no boot entry).
   */
  public warmRungRead(): Promise<void> {
    return warmKnownBySight();
  }

  /**
   * The `inFrame` face — see {@link RecognitionFace.inFrame}. ⚠ Not gated
   * by caller: the one caller is a render (`Mml.toString`), an instance of
   * a value class that opens no call frame, so no policy can name it.
   * What makes the door safe is its SHAPE — the frame closes when `render`
   * returns or throws, so no caller can leave one open (a stale read for
   * every later render) the way a bare enter could.
   */
  public inFrame<T>(viewer: Stuff, render: () => T): T {
    enterFrameImpl(viewer);
    try {
      return render();
    } finally {
      leaveFrameImpl(viewer);
    }
  }

  /**
   * ⭐ The known-by-sight kind's service (its declaration's
   * `catalogued.by`): a written or deleted realm list is read again on its
   * next use, and a failed read is retried at once.
   */
  @CallSecurity(DocumentServiceCallers)
  public forget(_paths?: readonly string[]): void {
    forgetKnownBySight();
  }

  /**
   * The `tellingOf` face (species W6; `AcquaintanceMixin.pointOut`) — what this
   * teller calls a living thing aloud. Same aperture as `rungOf`.
   */
  public tellingOf(teller: Stuff, subject: Stuff): Telling | null {
    return SecurityApi.projectAcross(teller, subject, () => tellingImpl(teller, subject), this);
  }

  /**
   * The `tellAround` face — see {@link RecognitionFace.tellAround}. ⭐ A
   * telling is the teller's own act (`introduce`, `point`): only an
   * acquaintance telling as ITSELF writes a `told` record, so no script
   * can forge who told what to whom.
   */
  @CallSecurity(
    SecurityPolicies.AllOf(SecurityPolicies.FromMixin(Mixins.Acquaintance), SecurityPolicies.SelfSubject(0)),
  )
  public tellAround(
    teller: Stuff,
    subject: Stuff,
    told: { name: string | null; believedKind: string | null },
    personsOnly: boolean,
  ): void {
    const env = MixinApi.isContainable(teller) ? teller.getContainer() : null;
    for (const listener of env ? MessageApi.getSensors(env) : []) {
      if (listener.stuffId === subject.stuffId || listener.stuffId === teller.stuffId) continue;
      if (!MixinApi.isBeliefStore(listener)) continue;
      if (personsOnly && !MixinApi.isPersona(listener) && MixinApi.isOrganism(listener) && !listener.isPerson()) continue;
      listener.learnIdentityOf(subject, told.name, {
        learned: 'told',
        toldBy: teller,
        ...(told.believedKind ? { believedKind: told.believedKind } : {}),
      });
    }
  }

  /** The `floorOf` face — see {@link RecognitionFace.floorOf}. */
  public floorOf(target: Stuff): NounPhrase | null {
    return floorPhraseOf(target);
  }
}

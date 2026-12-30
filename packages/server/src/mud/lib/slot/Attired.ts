/**
 * AttiredMixin — **a body with clothes on it**, and the reads that fall
 * out of what it is wearing.
 *
 * ⭐⭐ **Split out of `SlottedMixin`, which was doing three jobs.** That
 * file was 1330 lines: the slot substrate (a named occupancy universe
 * anything can expose), the covering stack, and the body physics
 * derived from the covering stack. Only the first is general.
 *
 * ⚠⚠ **Nine of `Slotted`'s ten composers are not bodies** — Chair,
 * Floor, PlantPot, GardenBed, Campfire, ManaLamp, TpaTerminal, Bed and
 * Adornable — and every one of them used to carry `bodyInsulation()`,
 * `wornStack()` and `windproofing()`. A garden bed had a whole-body
 * insulation read; a door, through `Adornable`, could be asked its
 * windproofing. The `Bulkable` split states the test this fails:
 * `UnboundedSourceMixin` is *"a narrow capability composed only on
 * source fixtures; the base substrate knows nothing about it."*
 *
 * ⭐ The seam is real rather than a line-count cut: **eight of eleven of
 * `Slotted`'s imports came here** — `PerceptionApi`, `Quantity`,
 * `AppApi`, `Impression`, `GRADE_BANDS`, `Durable`, `Branded`,
 * `BodyPlan`. A split where the extracted piece takes two-thirds of the
 * dependencies with it is a seam; a long file is not.
 *
 * ## ⚠ Why `Attired` and not `Covering`
 *
 * Every read here routes through the host's `BodyPlan` and answers
 * **empty without one** — `coveringAt` asks `plan.getSlotsCovering()`.
 * So this is not "things laid over other things": a tablecloth or a
 * tarpaulin has no body parts and the machinery cannot serve it.
 * `Covering` would promise a generality the code refuses.
 *
 * It would also collide: `Construction.isCoveringForm()` already means
 * something else and narrower — *is this construction FORM covering-
 * shaped (kernel resist-bearing or a registered fabric)* — a property
 * of an item's material, not of a host wearing things.
 *
 * ⚠ `Worn` was unavailable for a second reason: **`worn` already means
 * DEGRADED** in this same code (`WORN_BELOW`, `RAGGED_BELOW`, and the
 * impression's `band: 'worn'` for a shabby garment).
 *
 * `Attired` covers clothes *and* armour — "battle attire" — which
 * `Clothed` strains at for a hauberk, and unlike `Dressed` it does not
 * collide with medical's shipped `dress` (treat / bind / dress a
 * wound).
 *
 * ## Composition
 *
 * Composes **on `Slotted`**, which it reads and does not replace: the
 * worn stack is a filtered view of the occupancy map. A body is both.
 * `Creature` is the only composer.
 *
 * ⚠ Occupancy is not persisted (the world re-inits on hydrate and
 * players re-dress each session), so nothing here is either. If that
 * ever changes it changes HERE, not in the slot substrate.
 *
 * Operational reference: `docs/subsystems/slot.md` (the substrate),
 * `docs/subsystems/embodiment.md` (the verbs),
 * `docs/subsystems/textiles.md` (the covering ladder and `clo`).
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import { Mixins } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Slottable } from './Slottable';
import type { Slotted } from './Slotted';
import type { Containable } from '../spatial/Containable';
import { FIT_SAYS_NOTHING_BELOW } from './SizeChart';
import type { BodySide, Wearable } from './Wearable';
import type { Graded } from '../craft/Graded';
import { GRADE_BANDS } from '../craft/Grade';
import type { Durable } from '../material/Durable';
import type { Branded } from '../corpo/Branded';
import { MixinApi } from '../../api/mixin';
import { PerceptionApi } from '../../api/perception';
import type { MarkupAugmenter } from '../../api/mml';
import {
  SubscriptionApi,
  REF_FIELDS,
  type SubscribableFieldDescriptor,
} from '../../api/subscription';
import { Impression, type ImpressionClause } from './Impression';
import { SOIL_BANDS } from '../cleanliness/Soilable';
import { Quantity } from '../quantity';
import { AppApi } from '../../api/app';
import { ContainmentApi } from '../../api/containment';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { AppSettingKeys } from '../config/AppSettings';
import type { Body } from '../species/Body';

/** Whose `body` is, as `by` stands to it: a person's is their own, a beast's whoever's name is on it. */
function ownerOfBody(body: Stuff, by: Stuff): 'them' | 'nobody' | 'somebody-else' {
  if (body.stuffId === by.stuffId) return 'them';
  if (!MixinApi.isOrganism(body) || body.isPerson()) return 'somebody-else';
  const owner = MixinApi.isChattel(body) ? body.stampedOwner() : null;
  if (owner === null) return 'nobody';
  const theirs = (owner.kind === 'player' || owner.kind === 'organization') && owner.templatePath === by.getIdentityPath();
  return theirs ? 'them' : 'somebody-else';
}

/** Whoever is acting, named as the one it is done for, on a body they may have it done to. */
const ByWhoeverMayFitIt = SecurityPolicies.AnyOf(
  SecurityPolicies.NobodyActing,
  SecurityPolicies.SelfOnly,
  SecurityPolicies.AllOf(
    SecurityPolicies.ActorSubject(2),
    SecurityPolicies.Custom((_caller, body, _method, args) => (body as Attired).mayBeFittedBy(args![2] as Stuff).ok, 'MayFitIt'),
  ),
);

/** Whether somebody may have a thing fastened to a body, and the reason when they may not. */
export type MayFit = { ok: true } | { ok: false; reason: 'not-yours' | 'theirs-to-order' };

/** What a body wearing things can be asked. */
export interface Attired {
  /**
   * The **worn** stack, outermost-first — every occupant that is
   * `Wearable`, deduplicated across the several slots a garment may
   * claim.
   *
   * ⚠ Worn is a strict subset of slotted: a sheathed sidearm and a
   * cranial implant are *slotted*, not worn, and the wire projection
   * and the impression line both mean the clothes.
   *
   * Ordering today is **later-worn = outer** (slot insertion order,
   * reversed), which the covering-ladder comparator later refines into
   * *form sets the band, wear-order breaks ties inside a band*.
   */
  wornStack(): readonly (Stuff & Slottable & Wearable)[];
  /**
   * ⭐ How long this garment takes to get onto (or off) this body. DERIVED
   * from mass — the `clo` doctrine: a linen shirt weighs nothing and goes on
   * in seconds; a mail hauberk weighs ten kilos and takes minutes.
   */
  donDurationMs(item: Stuff): number;

  /**
   * The covering over one body part, **outermost-first** — every worn
   * occupant of a slot whose `covers` names `partKey`, ordered by the
   * ladder (form sets the band; wear-order breaks ties inside a band).
   *
   * ⭐⭐ **This is the one outside-in walk.** Three logic singletons
   * each hand-rolled a copy of it — the trauma covering walk, the
   * struck-site armor stack, and the conduction walk — and they now
   * call this. Each of them already holds the host, so the call *drops*
   * a parameter rather than adding an Api hop.
   *
   * ⚠ Deliberately unfiltered by construction: the conduction walk
   * cares about a rubber sole's material and not about whether it
   * declares a form, so the shared method returns the occupants and
   * each caller narrows. An occupant with no covering form sorts
   * innermost.
   *
   * `includeHeld` appends wielded coverings — a raised shield fronts
   * ANY struck part, so it is not tied to a `covers` edge. Off by
   * default; combat and trauma turn it on when the blow is facing.
   */
  coveringAt(
    partKey: string,
    opts?: { includeHeld?: boolean },
  ): readonly (Stuff & Slottable)[];

  /**
   * The outermost thing covering `partKey`, or `null` when the part is
   * bare.
   *
   * ⭐ The soiling seam. When a deposit driver lands, it asks the
   * wearer which layer takes the stain — which is why an apron works
   * the moment room-condition ships, with nothing retrofitted here. It
   * is a METHOD the future build calls, not a signal it listens for.
   */
  outermostAt(partKey: string): (Stuff & Slottable) | null;

  /** The insulation stacked over one body part, in `clo`. */
  insulationAt(partKey: string): Quantity<'clo'>;

  /**
   * The body goes INTO water (storage-and-ice's contract, D11): every layer
   * at every part the filter admits is soaked (`wet(1)`; no filter = every
   * part — a swim; the feet — a flooded cell), and the body by the share of
   * it under water (cleanliness B56). Side-effect only. ⭐ What the water washes off is
   * `HygieneMixin`'s, which overrides this to rinse.
   */
  immerse(parts?: (partKey: string) => boolean, waterK?: number): void;
  /** Every distinct layer covering a leaf part the filter admits. */
  immersedLayers(parts?: (partKey: string) => boolean): (Stuff & Slottable)[];
  /** The body's leaf parts — those that govern nothing below them. */
  leafParts(): string[];
  /** The body parts that serve `capacity` (`manipulation` → the hands). */
  partsServing(capacity: string): string[];
  /** The hand sites — the parts that serve manipulation. */
  handSites(): string[];
  /**
   * ⭐ The body's hands (size and carrying D9; W8 — the slot substrate's
   * fact): the slots at a hand site that HOLD rather than wear (a ring slot
   * attaches at the hand too, and a mug went onto a finger).
   */
  handSlots(): string[];
  /** What the hands hold, each thing once (a two-handed grip is one thing). */
  heldThings(): (Stuff & Slottable)[];
  /**
   * ⭐ Does this body WEAR `item` — occupy one of its slots other than a
   * hand? What a hand holds is carried, not worn; what is pocketed or hung
   * is placed on a worn host. The model read behind MQL's `:worn`.
   */
  wears(item: Stuff): boolean;
  /** The one side of this body it wears `item` on, and of what (`left`, `wrist`), or `null`. */
  sideWearing(item: Stuff): { side: BodySide; part: string } | null;
  /**
   * ⭐ What this body wears that makes it bigger (size and carrying D19,
   * W7; moved here from `Creature` at finalize, R5 — it is about what is
   * worn): **deeper** by the containers on its back or torso (a pack —
   * the cube root of their bulk), **wider** by what HANGS from a worn host
   * (a pannier, a pouch on the belt — each by its thinnest side, and they
   * add). A pocket's things do not widen; what the hands hold is measured
   * on its own. Read by `Creature.envelope` and a way's clearance.
   */
  wornBulk(): { things: Stuff[]; depthM: number; hung: Stuff[]; sideM: number };
  /** The foot sites — the leaf parts below what serves locomotion (a
   * biped's feet; a quadruped's legs, which have no foot part). */
  footSites(): string[];
  /** The foot sites it has with nothing on them, near fore first. */
  bareFootSites(): string[];
  /**
   * ⭐ Where on its feet `item` is wanted most: the slot of a bare one, near
   * fore first, else of the one whose piece has worked loosest. `null` when it
   * goes on none of them, or everything there sits fast.
   */
  footSlotFor(item: Stuff & Slottable): string | null;
  /**
   * ⭐ May `by` have something fastened to this body, or taken off it, by their
   * own hand or one they pay? Their own body, and a beast that is theirs or
   * nobody's. Never another person's: nobody can say yes for them, and the
   * reason says it is theirs to ask for.
   */
  mayBeFittedBy(by: Stuff): MayFit;
  /**
   * ⭐ Put `item` in `slot` in place of what is there, for `by`, who is acting
   * and may ({@link mayBeFittedBy}); what came off, or `null`. What comes off
   * is its owner's, never the fitter's: in `by`'s hands off a body or a beast
   * of theirs, else set down beside it.
   */
  reseat(item: Stuff & Slottable & Containable, slot: string, by: Stuff): (Stuff & Slottable) | null;
  /** The trunk part — the root of the body plan (`body.torso`). */
  trunkSite(): string | null;
  /**
   * ⭐ The share of this body's external surface the filter admits,
   * `0..1` — Meeh's-law part areas (`BodyPlan.getPartSurfaceFraction`);
   * by part count when the plan authors no masses. No filter is the whole
   * body. How much of you is in the water when you wade (B56).
   */
  surfaceShareOf(parts?: (partKey: string) => boolean): number;

  /**
   * Whole-body insulation in `clo`, **surface-weighted per part**.
   *
   * ⭐ This is what makes bare hands cost their surface share and a
   * cloak beat a shirt because it covers more — neither of which a
   * body-wide sum can express, which is the fidelity tier
   * `Wearable.getClo`'s doc used to defer.
   */
  bodyInsulation(): Quantity<'clo'>;

  /**
   * How well the worn stack **breaks a wind**, `0..1` — the
   * surface-weighted average of each part's OUTERMOST layer's weave
   * density, discounted by how wet that layer is.
   *
   * ⭐ There is no `shell` role word and there is not going to be one:
   * *the dense oiled thing simply IS one*. Windproofing is what a close
   * weave does, so it derives from the number the loom already decides
   * — which is also why `weave` is a real decision at the loom rather
   * than a yield knob.
   *
   * ⚠ Only the outermost layer counts. A jumper under an open coat does
   * not break a wind, which is the whole reason you put the coat on.
   * And a soaked shell stops working, because wet cloth wicks the wind
   * straight through.
   */
  windproofing(): number;

  /**
   * ⭐ Rain on a dressed body (rubber build): each DISTINCT outermost
   * garment takes the rain once, at the summed surface share of the
   * parts it is outermost on; the body takes what each part's outer
   * layer passes — `permeability × saturation` of it, a bare part 1.
   */
  exposeToRain(delta: number): void;

  /**
   * How the worn stack shifts this host's own conspicuity, in
   * **concealment-band ranks** — negative hides, positive advertises.
   *
   * ⭐ The sign comes from **content, not a flag**: the outermost
   * layer's hue against a neutral, plus the form's weave density. So a
   * pack authoring a new dye gets concealment behaviour for free, and
   * nobody ever writes `isCamouflage: true`.
   *
   * ⚠ **The offset is ABSOLUTE, not terrain-matched.** Real camouflage
   * is a relationship between a thing and a background, and that
   * belongs to the search slate. A dark close weave is quieter than a
   * bright open one *everywhere*, which is a true and much smaller
   * claim, and the code says so rather than implying the bigger one.
   */
  concealmentOffset(): number;

  /**
   * How much attention this host draws, `[floor, 1]` — 1 is a bare face
   * in plain view, lower is a face somebody has to work to read.
   *
   * ⭐ One derived quantity, two consumers, one object: the same number
   * feeds `hideLevelFor`'s floor and the arcane standing-cost term. A
   * deep hood masking the face reduces the evidence observers
   * accumulate, which is **exactly Voss Decay's stated leak mechanism**
   * — so a MUNDANE hood makes an ARCANE veil cheaper to hold, and the
   * garment does real arcane work carrying no joules.
   *
   * ⚠⚠ **Faculty is capacity, never access.** This makes a binding
   * cheaper to HOLD. It gates no spell, changes no efficiency cap, and
   * confers no capability, and the floor is bounded well above zero so
   * no garment makes a binding free.
   */
  attentionFactor(): number;

  /**
   * Would wearing `candidate` put a low band outside a high one? True
   * iff its band is strictly below something already occupying a slot
   * it claims.
   *
   * ⚠ Shirt-vs-coat is NOT a violation — both are band 0, that is the
   * player's call, and its consequence is being cold rather than being
   * prevented. What this refuses is a shirt over plate.
   */
  wouldLayerViolate(candidate: Stuff & Slottable): boolean;
}

/**
 * Fold the worn stack into the facet readings the impression line
 * renders. **Total over absent facts**: a garment that composes no
 * `Graded` contributes nothing to quality, and a stack with nothing
 * notable about its upkeep contributes no upkeep clause at all — which
 * is what keeps the line one sentence rather than a checklist.
 *
 * ⚠ Nothing here reads an occupant's presentation. The line must name
 * no individual garment, and the cheapest guarantee of that is never
 * having the words.
 */
function impressionClauses(
  stack: readonly (Stuff & Slottable & Wearable)[],
): ImpressionClause[] {
  const clauses: ImpressionClause[] = [];

  // ── quality: the mean grade across whatever is graded ──
  let gradeSum = 0;
  let gradeCount = 0;
  for (const item of stack) {
    const asStuff = item as unknown as Stuff;
    if (!MixinApi.isGraded(asStuff)) continue;
    gradeSum += (asStuff as Stuff & Graded).getGrade().getOrdinal();
    gradeCount++;
  }
  if (gradeCount > 0) {
    const bands = GRADE_BANDS;
    const mean = Math.round(gradeSum / gradeCount);
    const band = bands[Math.max(0, Math.min(bands.length - 1, mean))];
    if (band) clauses.push({ facet: 'quality', band });
  }

  // ── upkeep: wetness first (it is the loudest), then soil, then
  // condition ──
  let wettest = 0;
  let filthiest = 0;
  let worstCondition = 1;
  let anyDurable = false;
  for (const item of stack) {
    const asStuff = item as unknown as Stuff;
    if (MixinApi.isWet(asStuff)) {
      wettest = Math.max(wettest, asStuff.getWetness());
    }
    if (MixinApi.isSoilable(asStuff)) {
      filthiest = Math.max(filthiest, SOIL_BANDS.indexOf(asStuff.soilBand()));
    }
    if (MixinApi.isDurable(asStuff)) {
      anyDurable = true;
      worstCondition = Math.min(
        worstCondition,
        (asStuff as Stuff & Durable).getCondition(),
      );
    }
  }
  if (wettest >= SOAKED_AT) {
    clauses.push({ facet: 'upkeep', band: 'soaked' });
  } else if (wettest >= DAMP_AT) {
    clauses.push({ facet: 'upkeep', band: 'damp' });
  } else if (filthiest >= SOIL_BANDS.indexOf('filthy')) {
    clauses.push({ facet: 'upkeep', band: 'filthy' });
  } else if (filthiest >= SOIL_BANDS.indexOf('soiled')) {
    clauses.push({ facet: 'upkeep', band: 'soiled' });
  } else if (anyDurable && worstCondition < RAGGED_BELOW) {
    clauses.push({ facet: 'upkeep', band: 'ragged' });
  } else if (anyDurable && worstCondition < WORN_BELOW) {
    clauses.push({ facet: 'upkeep', band: 'worn' });
  }

  // ── the mark, when ONE dominates the stack ──
  const marks = new Map<string, { count: number; label: string }>();
  for (const item of stack) {
    const asStuff = item as unknown as Stuff;
    if (!MixinApi.hasMixin(asStuff, Mixins.Branded)) continue;
    const brand = (asStuff as unknown as Branded).getBrand();
    if (!brand) continue;
    const seen = marks.get(brand.key) ?? { count: 0, label: brand.name };
    seen.count++;
    marks.set(brand.key, seen);
  }
  if (marks.size === 1 && stack.length > 1) {
    const only = [...marks.values()][0];
    if (only && only.count >= stack.length) {
      clauses.push({ facet: 'brand', band: 'dominant', token: only.label });
    }
  }

  return clauses;
}

/**
 * Append the dressed-impression line to a wearer's long description.
 *
 * Guarded to hosts that resolve a **body plan** — a weapon rack is
 * `Slotted` too, and a rack has no impression. Silent when nothing is
 * worn, and silent when no facet resolves.
 */
function impressionAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  // ⚠ `isAttired`, not `isSlotted` — the whole point of the split is
  // that a chair is slotted and wears nothing.
  if (!MixinApi.isAttired(host)) return text;
  if (!bodyPlanOf(host)) return text;
  // What is nailed to a hoof is not dress: a horse in four shoes is not dressed.
  const stack = host.wornStack().filter((w) => ![...w.occupiedSlots().values()].flat().some((slot) => isModuleSlot(host, slot)));
  if (stack.length === 0) return text;
  const clauses = impressionClauses(stack);
  if (clauses.length === 0) return text;
  // The digest is what makes the read STABLE until the outfit changes
  // and honest when it does — the facets, not the garments.
  const digest = clauses.map((c) => `${c.facet}:${c.band}`).join('|');
  const seed = Impression.seedOf([host.stuffId, digest, viewer.stuffId]);
  const line = Impression.render(clauses, seed);
  if (!line) return text;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/**
 * The body plan a host resolves, or `null` — the guard every
 * body-shaped method on this mixin shares. A weapon rack is `Slotted`
 * too, and it has no anatomy, no impression and no covering stack.
 */
function bodyPlanOf(host: Stuff): Body | null {
  // ⚠ The ONE resolution: the organism's own body (organism-biology D1),
  // so a variant's or a stage's parts are the parts every walk sees.
  if (!MixinApi.isOrganism(host)) return null;
  return host.getBody();
}

/** Is `slot` one a body module brought (a hoof's)? */
function isModuleSlot(host: Stuff & Attired, slot: string): boolean {
  const body = bodyPlanOf(host);
  return body?.getParts().some((p) => body.moduleSlotAt(p.key)?.name === slot) ?? false;
}

/**
 * One occupant's band on the covering ladder — the construction's layer
 * depth, or **0 (innermost) for anything carrying no covering form**.
 *
 * ⚠ Total by construction. `getLayerDepth()` throws on a
 * weapon-delivery form, and a sheathed dagger is a legitimate slot
 * occupant, so the guard is not defensive padding: it is what lets one
 * comparator sort a mixed slot map.
 */
function depthOf(occupant: Stuff): number {
  if (!MixinApi.isConstructed(occupant)) return 0;
  const construction = occupant.getConstruction();
  if (!construction || !construction.isCovering()) return 0;
  return construction.getLayerDepth();
}

/** How much insulation a fully loose garment loses to its air gaps. */
const LOOSENESS_CLO_PENALTY = 0.35;

/**
 * The still air one worn layer holds against the body, local clo — the
 * `textiles.clo.enclosedAir` dial's fallback (the soak lane, 2026-11-26).
 */
const ENCLOSED_AIR_CLO = 0.5;

/** Band-ranks a fully conspicuous (or fully quiet) covering is worth. */
const COVERING_CONCEALMENT_WEIGHT = 1.5;

/** The lowest `attentionFactor` any garment can produce. */
const ATTENTION_FLOOR = 0.4;

/**
 * How much one garment advertises (`+`) or quiets (`−`) its wearer, in
 * `[-1, 1]`.
 *
 * ⭐ Derived from **content, not a flag**: a close weave in a colour
 * near the undyed neutral is quiet; a bright saturated one is loud. A
 * pack authoring a new dye therefore gets concealment behaviour for
 * free, and nobody ever writes `isCamouflage: true`.
 *
 * ⚠ An undyed garment is mildly quiet, not neutral — undyed linen is
 * the colour of everything else, which is the whole reason it was worn
 * by people who did not want to be looked at.
 */
/** How long a body's concealment reading stands, absent a change of clothes. */
const CONCEALMENT_MEMO_MS = 1_000;

function conspicuityOf(garment: Stuff): number {
  const density = MixinApi.isConstructed(garment)
    ? (garment.getConstruction()?.getFabric()?.weaveDensity ?? 0.5)
    : 0.5;
  // A close weave is a quieter silhouette: no light through it, no
  // fluttering edge.
  const weave = -0.4 * density;
  if (!MixinApi.isDyed(garment)) return weave;
  /*
   * ⭐ SATURATION, not strength — the difference the colour model buys.
   * The comment above always claimed "a bright saturated one is loud",
   * and reading strength could not tell a pale blue from a deep red at
   * the same dip. The folded mix knows, so a shallow vat is quiet and a
   * madder red is not, and a washed-out garment goes quiet on its own
   * because fading IS desaturation.
   */
  return clampSigned(weave + (garment.getColorMix()?.depth() ?? 0));
}

function clampSigned(x: number): number {
  return x < -1 ? -1 : x > 1 ? 1 : x;
}

/** Numeric AppSetting read, falling back to the seeded literal. */
function dial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/** Wetness at or above which the stack reads as soaked. */
const SOAKED_AT = 0.7;
/** Wetness at or above which the stack reads as damp. */
const DAMP_AT = 0.3;
/** Condition below which the stack reads as ragged. */
const RAGGED_BELOW = 0.25;
/** Condition below which the stack reads as merely worn. */
const WORN_BELOW = 0.6;

/*
 * ⚠⚠ **Bare `MixinConstructor`, and the dependency declared PER METHOD
 * via `this:` — the `BodyPlanSlotsMixin` idiom, and it is not cosmetic.**
 *
 * The first cut constrained this to `MixinConstructor<Stuff & Slotted>`,
 * which reads better and forces TypeScript to resolve the whole base
 * instance type at composition time. On `Creature`'s chain — already ten
 * mixins deep — the checker gives up and the inferred type degrades:
 * `Avatar` stopped structurally matching `Stuff` and the build produced
 * **1172 errors**, 309 of them the same "Avatar is missing ... from type
 * Stuff". `BodyPlanSlotsMixin` needs `Slotted` too and does it this way
 * for the same reason.
 */
/**
 * The ladder comparator: **form sets the band; wear-order breaks ties
 * inside a band.**
 *
 * ⚠ Module scope, not a private method, and that is load-bearing: the
 * methods here annotate `this:` to declare their `Slotted` dependency
 * (the `BodyPlanSlotsMixin` idiom), and **a `this:` annotation REPLACES
 * the class type** — so `this.sortOutermostFirst` stops resolving. It
 * takes no `this` anyway, which is the tell that it never wanted to be
 * a method.
 */
function sortOutermostFirst<T extends Stuff & Slottable>(
  inWearOrder: readonly T[],
): T[] {
  return [...inWearOrder]
    .reverse()
    .sort(
      (a, b) => depthOf(b as unknown as Stuff) - depthOf(a as unknown as Stuff),
    );
}

/** A body's concealment from what it wears, part by part. */
function readConcealmentOffset(host: Stuff & Slotted & Attired): number {
  const plan = bodyPlanOf(host);
  if (!plan) return 0;
  const weight = dial(
    AppSettingKeys.stealthHideCoveringWeight,
    COVERING_CONCEALMENT_WEIGHT,
  );
  let weighted = 0;
  for (const part of plan.getParts()) {
    if (plan.isInterior(part.key)) continue;
    const share = plan.getPartSurfaceFraction(part.key);
    if (!(share > 0)) continue;
    const outer = host.outermostAt(part.key);
    if (!outer) continue;
    weighted += share * conspicuityOf(outer as unknown as Stuff);
  }
  return weighted * weight;
}

/** The slots whose worn containers make a body deeper (a pack; D19). */
const WORN_BULK_SLOTS: readonly string[] = ['back', 'torso'];

export function AttiredMixin<TBase extends MixinConstructor>(Base: TBase) {
  class AttiredMixin extends Base {
    /*
     * ⚠⚠ The initializer MUST widen to `string`. Writing
     * `static _mixinName: 'AttiredMixin' = …` — or `= Mixins.Attired`,
     * which is the same thing because `Mixins` is `as const` — pins the
     * static to a LITERAL type. Every other composed class in the chain
     * carries `_mixinName: string`, so a pinned literal makes the class
     * STATIC SIDE incompatible (TS2417) for every fixture and outer
     * mixin that declares its own name. `Base` is a type parameter, so
     * TypeScript defers the check to instantiation — the error surfaces
     * as `AvatarBase` collapsing to `never` and ~440 bogus
     * "Avatar is missing the following properties from Stuff", none of
     * them anywhere near this line.
     */
    static _mixinName = 'AttiredMixin';
    static fieldMeta: FieldMeta = {};

    /**
     * Live-query subscribable field: `worn` — the **body** half against
     * `Container.contents`' **pack** half.
     *
     * ⭐ The two are a **partition of one set**, not two sets. A worn
     * garment never left its wearer's contents (`EquipController` only
     * claims slots), so `contents` skips anything currently occupying a
     * slot on the host and `worn` picks exactly those up. Worn is
     * public — it is what you can see on somebody — which is why the
     * card renders it for an `agent` where `contents` is deliberately
     * suppressed as reading their pockets.
     *
     * Same per-viewer filters as `contents`: never the viewer itself,
     * `Visible` only, and `PerceptionApi.perceives` so a concealed
     * garment never enters the projection.
     *
     * `dependsOnFields` keys the dependency index to the `'worn'` fires
     * installed on `occupy` / `vacate` / `vacateSole` — occupancy is not
     * a persistent field, so the events come from the primitives, the
     * way `contents` does.
     *
     * ⚠⚠ `dependsOnFields` was `['worn']` and is now `['occupants']`:
     * the SLOT substrate fires that, and it used to fire a body concept
     * from primitives every chair uses. The projected field is still
     * called `worn`, so nothing client-side moved.
     *
     * ⚠ `dependsOnFields: ['occupants']` — the SLOT substrate fires
     * that on `occupy`/`vacate`/`vacateSole`, and it is deliberately
     * neutral now: it used to be named `'worn'`, which meant every
     * chair's occupancy primitives fired a body concept. The projected
     * field is still called `worn`, so nothing client-side moved.
     */
    static subscribableFields: SubscribableFieldDescriptor[] = [
      {
        name: 'worn',
        read: (stuff, viewer) => {
          const host = stuff as Stuff & Slotted & Attired;
          // ⭐ The layers the viewer PERCEIVES (D23/D24) — a stranger sees
          // the outer coat, never the shirt under it.
          return PerceptionApi.perceived(viewer, host.wornStack() as unknown as Stuff[])
            .filter((item) => item.stuffId !== viewer.stuffId && MixinApi.isVisible(item))
            .map((item) =>
              SubscriptionApi.projectFields(
                item as unknown as Stuff,
                REF_FIELDS,
                viewer,
              ),
            );
        },
        dependsOnFields: ['occupants'],
      },
    ];

    /** The dressed-impression line (see {@link Impression}). */
    static markupAugmenters: MarkupAugmenter[] = [impressionAugmenter];

    public donDurationMs(item: Stuff): number {
      const base = Math.max(0, dial(AppSettingKeys.equipBaseMs, 4000));
      const perKg = Math.max(0, dial(AppSettingKeys.equipMsPerKg, 14000));
      const kg = MixinApi.isTangible(item) ? item.getMass().rawValue() : 0;
      return Math.max(base, Math.round(base + kg * perKg));
    }

    /**
     * Worn occupants, outermost-first. Walks the live slot map (whose
     * insertion order IS wear order — a `Map` and a `Set` both preserve
     * it, and the persistence spine re-wears through `occupyAll` in the
     * captured order, so it survives a round trip with no new field),
     * keeps only `Wearable` occupants, dedupes a multi-slot claim to
     * its first appearance, and reverses so later-worn reads outer.
     */
    public wornStack(this: Stuff & Slotted & Attired): readonly (Stuff & Slottable & Wearable)[] {
      const seen = new Set<Stuff & Slottable>();
      const inWearOrder: (Stuff & Slottable & Wearable)[] = [];
      /*
       * ⚠ `getAllOccupants()`, not `this.slots` — the raw Map is
       * SlottedMixin's private state, and the covering half reaching
       * into it was the coupling the split existed to remove. The
       * public read preserves insertion order, which IS wear order.
       */
      // ⭐ A garment in a HAND is held, not worn (size and carrying W7: a
      // hand holds any good) — it covers nothing until it is put on.
      const hands = new Set(this.handSlots());
      for (const [slot, occupants] of this.getAllOccupants()) {
        if (hands.has(slot)) continue;
        for (const occupant of occupants) {
          if (seen.has(occupant)) continue;
          seen.add(occupant);
          if (!MixinApi.isWearable(occupant as unknown as Stuff)) continue;
          inWearOrder.push(occupant as Stuff & Slottable & Wearable);
        }
      }
      // ⭐ Outermost-first BY THE LADDER, not merely by wear order —
      // the same comparator the covering stack uses, in one place.
      return sortOutermostFirst(inWearOrder);
    }

    /**
     * The ladder comparator, in ONE place: **form sets the band;
     * wear-order breaks ties inside a band.**
     *
     * `depthOf` reads the construction's layer band (fabrics and kernel
     * covering forms share one 0..4 ladder), and anything with no
     * covering form sorts innermost at 0.
     *
     * ⚠ The input is in **wear order** (a `Set` preserves insertion, and
     * the persistence spine re-wears through `occupyAll` in the captured
     * order, so the order is durable with no new field). It is
     * **reversed first**, then stably sorted — which is what makes
     * *later-worn = outer* inside a band. Reversing after the sort, or
     * not at all, silently gives you first-worn outer, and the two are
     * indistinguishable until a body can actually hold two layers.
     */

    public coveringAt(
      this: Stuff & Slotted & Attired,
      partKey: string,
      opts: { includeHeld?: boolean } = {},
    ): readonly (Stuff & Slottable)[] {
      const self = this as unknown as Stuff & Slotted;
      const plan = bodyPlanOf(self);
      if (!plan) return [];
      const inWearOrder: (Stuff & Slottable)[] = [];
      const seen = new Set<Stuff & Slottable>();
      for (const spec of plan.getSlotsCovering(partKey)) {
        for (const occ of this.getOccupants(spec.name)) {
          if (seen.has(occ)) continue;
          if (!MixinApi.isWearable(occ as unknown as Stuff)) continue;
          seen.add(occ);
          inWearOrder.push(occ);
        }
      }
      if (opts.includeHeld) {
        // A wielded covering — armor you HOLD. Unlike worn armor it is
        // not tied to a `covers` edge: a raised shield fronts any part.
        for (const occupants of this.getAllOccupants().values()) {
          for (const occ of occupants) {
            if (seen.has(occ)) continue;
            const asStuff = occ as unknown as Stuff;
            if (!MixinApi.isWieldable(asStuff)) continue;
            if (!MixinApi.isConstructed(asStuff)) continue;
            if (!asStuff.getConstruction()?.isCovering()) continue;
            seen.add(occ);
            inWearOrder.push(occ);
          }
        }
      }
      return sortOutermostFirst(inWearOrder);
    }

    public outermostAt(this: Stuff & Slotted & Attired, partKey: string): (Stuff & Slottable) | null {
      return this.coveringAt(partKey)[0] ?? null;
    }

    /**
     * The body goes INTO water: the body and every layer at every part the
     * filter admits are soaked (`wet(1)`). What the water also WASHES off is
     * cleanliness's — `HygieneMixin` overrides this and rinses.
     */
    public immerse(
      this: Stuff & Slotted & Attired,
      parts?: (partKey: string) => boolean,
      _waterK = 283,
    ): void {
      const self = this as unknown as Stuff;
      // ⭐ Wading wets the body by the share of it under water, not to
      // the hair (B56); each layer under water is soaked whole.
      if (MixinApi.isWet(self)) {
        const want = this.surfaceShareOf(parts);
        const now = self.getWetness();
        if (want > now) self.wet(want - now);
      }
      for (const layer of this.immersedLayers(parts)) {
        if (MixinApi.isWet(layer)) layer.wet(1);
      }
    }

    /** Every distinct layer covering a leaf part the filter admits. */
    public immersedLayers(
      this: Stuff & Slotted & Attired,
      parts?: (partKey: string) => boolean,
    ): (Stuff & Slottable)[] {
      const done = new Set<Stuff & Slottable>();
      for (const key of this.leafParts()) {
        if (parts && !parts(key)) continue;
        for (const layer of this.coveringAt(key)) done.add(layer);
      }
      return [...done];
    }

    // ── the body's sites — plain body-plan reads (dress codes, dirt) ──

    public partsServing(capacity: string): string[] {
      const plan = bodyPlanOf(this as unknown as Stuff);
      if (!plan) return [];
      return plan
        .getParts()
        .filter((p) => (p.serves ?? []).includes(capacity))
        .map((p) => p.key);
    }

    public handSites(): string[] {
      return this.partsServing('manipulation');
    }

    public handSlots(): string[] {
      const self = this as unknown as Stuff & Slotted & Attired;
      const sites = new Set(self.handSites());
      if (sites.size === 0) return [];
      // ⭐ A slot AT a hand is not always a hand (size and carrying drive,
      // step 1): the biped's ring slots attach at the hand too, and a mug
      // went onto a finger — four "hands". What is worn at a hand (a ring,
      // a glove) accepts a wearable; what a hand HOLDS is the slot that
      // does not.
      return self.getSlotNames().filter((name) => {
        const spec = self.getSlotSpec(name);
        const part = spec?.bodyPart;
        return part !== undefined && sites.has(part) && spec?.accepts !== Mixins.Wearable;
      });
    }

    public heldThings(): (Stuff & Slottable)[] {
      const self = this as unknown as Stuff & Slotted & Attired;
      const out: (Stuff & Slottable)[] = [];
      for (const slot of self.handSlots()) {
        for (const held of self.getOccupants(slot)) {
          if (!out.includes(held)) out.push(held);
        }
      }
      return out;
    }

    public sideWearing(item: Stuff): { side: BodySide; part: string } | null {
      return MixinApi.isWearable(item) && this.wears(item) ? item.sideWorn() : null;
    }

    public wears(item: Stuff): boolean {
      const self = this as unknown as Stuff & Slotted & Attired;
      const hands = new Set(self.handSlots());
      for (const [slot, occupants] of self.getAllOccupants()) {
        if (hands.has(slot)) continue;
        for (const o of occupants) if (o.stuffId === item.stuffId) return true;
      }
      return false;
    }

    /**
     * See the interface docstring. What the body wears that makes it bigger
     * (D19, size-and-carrying W7):
     *
     * - **deeper** — the containers occupying its back or torso (a pack), and
     *   the depth they add: the cube root of their bulk, each the most of its
     *   packed self, its authored box, or its walls and what is in it (a
     *   hollow thing's derived size measures only its walls, D4-b);
     * - **wider** — what HANGS from a worn host (a pannier from the pack
     *   saddle, a pouch from the belt: a placement whose member `hangs`).
     *   ⭐ The rule: a hung thing rides flat against the flank, so it stands
     *   out by its **thinnest side**; hung things go either side, so their
     *   thicknesses add — a pannier pair, one each side, widens a 0.58 m
     *   mule by 0.6 m, and the steading's 0.8 m paddock gate refuses it
     *   laden (drive 18). A pocket's things do not widen (they are in the
     *   garment); what the hands hold is measured on its own.
     */
    public wornBulk(): { things: Stuff[]; depthM: number; hung: Stuff[]; sideM: number } {
      const self = this as unknown as Stuff & Slotted & Attired;
      const contents: readonly Stuff[] = MixinApi.isContainer(self) ? self.getContents() : [];
      const things: Stuff[] = [];
      let volume = 0;
      for (const slot of WORN_BULK_SLOTS) {
        if (!self.getSlotSpec(slot)) continue;
        for (const worn of self.getOccupants(slot)) {
          if (things.includes(worn) || !MixinApi.isContainer(worn) || !MixinApi.isTangible(worn) || !MixinApi.isShaped(worn)) continue;
          let inside = worn.getMatterVolumeM3() ?? 0;
          for (const c of worn.getContents()) {
            if (MixinApi.isShaped(c)) inside += c.getFitBox()?.boxVolume() ?? 0;
          }
          const authored = worn.hasAuthoredSize() ? (worn.getDimensions()?.boxVolume() ?? 0) : 0;
          const bulk = Math.max(worn.getPackedVolumeM3() ?? 0, authored, inside);
          if (bulk > 0) {
            things.push(worn);
            volume += bulk;
          }
        }
      }
      // What hangs from a worn host stands out from the flank by its thinnest side.
      const wornIds = new Set<string>();
      for (const occ of self.getAllOccupants().values()) for (const o of occ) wornIds.add(o.stuffId);
      const hung: Stuff[] = [];
      let sideM = 0;
      for (const item of contents) {
        const pair = MixinApi.isContainable(item) ? item.getPlacement() : null;
        if (pair === null || !wornIds.has(pair.host.stuffId) || !MixinApi.isPlacing(pair.host)) continue;
        if (!pair.host.placementOf(pair.name).getHangs() || !MixinApi.isShaped(item)) continue;
        // Its authored box when it has one (a pannier keeps its frame's
        // shape); else what it packs to.
        const box = item.hasAuthoredSize() ? item.getDimensions() : item.getFitBox();
        const thin = box !== null ? Math.min(box.width, box.depth, box.height) : 0;
        if (thin > 0) {
          hung.push(item);
          sideM += thin;
        }
      }
      return { things, depthM: volume > 0 ? Math.cbrt(volume) : 0, hung, sideM };
    }

    public footSites(): string[] {
      return [...(bodyPlanOf(this as unknown as Stuff)?.standingParts() ?? [])];
    }

    public bareFootSites(this: Stuff & Slotted & Attired): string[] {
      const has = (foot: string): boolean => !MixinApi.isVitals(this) || this.getPart(foot)?.missing !== true;
      return this.footSites().filter((foot) => has(foot) && this.outermostAt(foot) === null);
    }

    public footSlotFor(this: Stuff & Slotted & Attired, item: Stuff & Slottable): string | null {
      const body = bodyPlanOf(this);
      if (body === null) return null;
      const looseness = (slot: string): number => {
        const [on] = this.getOccupants(slot);
        return on === undefined ? 1 : MixinApi.isWearable(on) ? on.fitOn(this).looseness : 0;
      };
      const slots = new Set(this.footSites().flatMap((foot) => body.getSlotsCovering(foot).map((s) => s.name)));
      const [best] = [...slots]
        .filter((slot) => this.canOccupy(item, slot))
        .map((slot) => ({ slot, loose: looseness(slot) }))
        .sort((a, b) => b.loose - a.loose);
      return best !== undefined && best.loose > FIT_SAYS_NOTHING_BELOW ? best.slot : null;
    }

    public mayBeFittedBy(this: Stuff & Attired, by: Stuff): MayFit {
      if (ownerOfBody(this, by) !== 'somebody-else') return { ok: true };
      return { ok: false, reason: MixinApi.isOrganism(this) && this.isPerson() ? 'theirs-to-order' : 'not-yours' };
    }

    @CallSecurity(ByWhoeverMayFitIt)
    public reseat(
      this: Stuff & Slotted & Attired,
      item: Stuff & Slottable & Containable,
      slot: string,
      by: Stuff,
    ): (Stuff & Slottable) | null {
      const off = [...this.getOccupants(slot)].find((on) => on.stuffId !== item.stuffId) ?? null;
      if (off !== null) this.vacate(slot, off);
      this.seatInSlots(item, [slot]);
      if (off !== null && MixinApi.isContainable(off)) {
        const beside = MixinApi.isContainable(this) ? this.getContainer() : null;
        const to = ownerOfBody(this, by) === 'them' && MixinApi.isContainer(by) ? by : beside;
        if (to !== null) ContainmentApi.move(off, to);
      }
      return off;
    }

    public trunkSite(): string | null {
      const plan = bodyPlanOf(this as unknown as Stuff);
      if (!plan) return null;
      return plan.getParts().find((p) => p.parent === null)?.key ?? null;
    }

    /** The body's leaf parts — those that govern nothing below them. */
    public leafParts(): string[] {
      const plan = bodyPlanOf(this as unknown as Stuff);
      return plan
        ? plan
            .getParts()
            .filter((p) => (p.governs ?? []).length === 0)
            .map((p) => p.key)
        : [];
    }

    public insulationAt(partKey: string): Quantity<'clo'> {
      return Quantity.of(this.cloOver(partKey, new Map()), 'clo');
    }

    /**
     * The clo over one part. `loose` holds how loose each layer hangs, filled as
     * it is measured: a coat over five parts is one coat on one body, and is
     * held against them once a reckoning.
     */
    private cloOver(partKey: string, loose: Map<Stuff, number>): number {
      const self = this as unknown as Stuff & Slotted & Attired;
      const penalty = dial(
        AppSettingKeys.textilesFitLoosenessCloPenalty,
        LOOSENESS_CLO_PENALTY,
      );
      let clo = 0;
      const layers = self.coveringAt(partKey) as readonly Stuff[];
      for (const layer of layers) {
        const asStuff = layer as unknown as Stuff;
        if (!MixinApi.isWearable(asStuff)) continue;
        // ⭐ A loose garment leaves air GAPS, and a gap convects the
        // warmth away instead of trapping it. That is the fit
        // consequence, and it needs the wearer — which is why the
        // penalty lands here rather than inside `getClo()`, whose whole
        // point is being wearer-free.
        const looseness = loose.get(asStuff) ?? asStuff.fitOn(self, layers).looseness;
        loose.set(asStuff, looseness);
        const factor = Math.max(0, 1 - looseness * penalty);
        // ⭐ And the still air the layer holds against the body (the soak
        // lane, 2026-11-26) — most of what a garment is worth, and like the
        // fit it needs the WEARER, so it lands here and never in the
        // shelf-true `getClo()`. The cloth's own `t / k` is ~0.04 clo for a
        // linen shirt: a shipped outfit read 0.07 clo (naked, by the cold
        // bench) and every Cast was dead of the cold by morning. A soaked
        // layer holds water there instead.
        const wet = MixinApi.isWet(asStuff) ? asStuff.getWetness() : 0;
        const enclosed = dial(AppSettingKeys.textilesCloEnclosedAir, ENCLOSED_AIR_CLO) * Math.max(0, 1 - wet);
        clo += (asStuff.getClo().rawValue() + enclosed) * factor;
      }
      return clo;
    }

    public surfaceShareOf(
      this: Stuff & Slotted & Attired,
      parts?: (partKey: string) => boolean,
    ): number {
      if (!parts) return 1;
      const plan = bodyPlanOf(this as unknown as Stuff & Slotted);
      if (!plan) return 1;
      let share = 0;
      for (const part of plan.getParts()) {
        if (plan.isInterior(part.key) || !parts(part.key)) continue;
        share += plan.getPartSurfaceFraction(part.key);
      }
      if (share > 0) return Math.min(1, share);
      const leaves = this.leafParts();
      if (leaves.length === 0) return 1;
      return leaves.filter((k) => parts(k)).length / leaves.length;
    }

    public bodyInsulation(): Quantity<'clo'> {
      const self = this as unknown as Stuff & Slotted;
      const plan = bodyPlanOf(self);
      if (!plan) return Quantity.of(0, 'clo');
      let total = 0;
      const loose = new Map<Stuff, number>();
      for (const part of plan.getParts()) {
        if (plan.isInterior(part.key)) continue;
        const share = plan.getPartSurfaceFraction(part.key);
        if (!(share > 0)) continue;
        total += share * this.cloOver(part.key, loose);
      }
      return Quantity.of(total, 'clo');
    }

    public windproofing(this: Stuff & Slotted & Attired): number {
      const self = this as unknown as Stuff & Slotted;
      const plan = bodyPlanOf(self);
      if (!plan) return 0;
      let weighted = 0;
      for (const part of plan.getParts()) {
        if (plan.isInterior(part.key)) continue;
        const share = plan.getPartSurfaceFraction(part.key);
        if (!(share > 0)) continue;
        const outer = this.outermostAt(part.key);
        if (!outer) continue;
        const asStuff = outer as unknown as Stuff;
        const density = MixinApi.isConstructed(asStuff)
          ? (asStuff.getConstruction()?.getFabric()?.weaveDensity ?? 1)
          : 0;
        const wetness = MixinApi.isWet(asStuff) ? asStuff.getWetness() : 0;
        weighted += share * density * (1 - wetness);
      }
      return weighted < 0 ? 0 : weighted > 1 ? 1 : weighted;
    }

    public exposeToRain(this: Stuff & Slotted & Attired, delta: number): void {
      if (!(delta > 0)) return;
      const self = this as unknown as Stuff & Slotted;
      const plan = bodyPlanOf(self);
      if (!plan) {
        if (MixinApi.isWet(self)) self.wet(delta);
        return;
      }
      // ⭐ ONE wet() per distinct outermost garment, at its summed share —
      // a coat outermost on torso and both arms is rained on once.
      const outerShare = new Map<Stuff, number>();
      const bareShare: number[] = [];
      for (const part of plan.getParts()) {
        if (plan.isInterior(part.key)) continue;
        const share = plan.getPartSurfaceFraction(part.key);
        if (!(share > 0)) continue;
        const outer = this.outermostAt(part.key) as unknown as Stuff | null;
        if (outer === null) {
          bareShare.push(share);
          continue;
        }
        outerShare.set(outer, (outerShare.get(outer) ?? 0) + share);
      }
      let toBody = bareShare.reduce((a, b) => a + b, 0) * delta;
      for (const [garment, share] of outerShare) {
        const mat = MixinApi.isTangible(garment) ? garment.getMaterial() : null;
        // ⚠ An impermeable layer takes in NOTHING: rain beads on a
        // rubberized coat and runs off, so the coat is not wetted at all
        // (found by the drive: it read "soaked through"). What reaches the
        // body is unchanged — rubber passed nothing either way.
        if (MixinApi.isWet(garment) && (mat === null || !MixinApi.hasPorosity(mat) || mat.permeability() > 0)) {
          garment.wet(delta * share);
        }
        const saturation = MixinApi.isWet(garment) ? garment.getWetness() : 1;
        const pass = mat ? (MixinApi.hasPorosity(mat) ? mat.permeability() : 0) * saturation : 1;
        toBody += delta * share * pass;
      }
      if (toBody > 0 && MixinApi.isWet(self)) {
        self.wet(toBody);
      }
    }

    /**
     * The last reading of {@link concealmentOffset}. ⭐ Every viewer asks it of
     * every body in the room on every re-resolve, and each answer walked the
     * body's parts (controllers-are-io D27: two thirds of a crowd's card
     * refresh). It stands for a second while the same things are worn: a change
     * of clothes shows at once, and a fade takes weeks.
     */
    public _concealmentMemo: { value: number; at: number; worn: string } | null = null;

    public concealmentOffset(this: Stuff & Slotted & Attired): number {
      const host = this as unknown as {
        _concealmentMemo: { value: number; at: number; worn: string } | null;
      };
      const now = Date.now();
      let worn = '';
      for (const occupants of this.getAllOccupants().values()) {
        for (const occ of occupants) worn += `${occ.stuffId},`;
      }
      const known = host._concealmentMemo;
      if (known !== null && known.worn === worn && now - known.at < CONCEALMENT_MEMO_MS) {
        return known.value;
      }
      const value = readConcealmentOffset(this);
      host._concealmentMemo = { value, at: now, worn };
      return value;
    }

    public attentionFactor(this: Stuff & Slotted & Attired): number {
      const self = this as unknown as Stuff & Slotted;
      const plan = bodyPlanOf(self);
      const floor = dial(
        AppSettingKeys.magicAttentionFloor,
        ATTENTION_FLOOR,
      );
      if (!plan) return 1;
      let masked = 0;
      for (const part of plan.getParts()) {
        if (plan.isInterior(part.key)) continue;
        // ⚠ Only the HEAD masks a face. A cloak over the torso hides
        // nothing anybody was reading you by.
        if (!part.key.startsWith('body.head')) continue;
        const share = plan.getPartSurfaceFraction(part.key);
        if (!(share > 0)) continue;
        for (const layer of this.coveringAt(part.key)) {
          const asStuff = layer as unknown as Stuff;
          // The shipped hood needs NO new field: a garment that already
          // declares it masks identity is the thing that masks a face.
          const masksIdentity =
            MixinApi.isDisguiseBearing(asStuff) &&
            (asStuff.getDisguise()?.masksIdentity ?? false);
          const density = MixinApi.isConstructed(asStuff)
            ? (asStuff.getConstruction()?.getFabric()?.weaveDensity ?? 1)
            : 0;
          masked = Math.max(masked, masksIdentity ? 1 : density * 0.5);
        }
      }
      const factor = 1 - masked * (1 - floor);
      return factor < floor ? floor : factor > 1 ? 1 : factor;
    }

    public wouldLayerViolate(this: Stuff & Slotted & Attired, candidate: Stuff & Slottable): boolean {
      const self = this as unknown as Stuff & Slotted;
      const plan = bodyPlanOf(self);
      if (!plan) return false;
      const asStuff = candidate as unknown as Stuff;
      if (!MixinApi.isWearable(asStuff)) return false;
      const planPath = MixinApi.isOrganism(self) ? self.getSpecies()?.getBodyPlanPath() : null;
      if (!planPath) return false;
      const claims = asStuff.getSlotClaim(planPath);
      if (claims.length === 0) return false;
      const band = depthOf(asStuff);
      for (const slot of claims) {
        for (const occ of this.getOccupants(slot)) {
          if (occ === candidate) continue;
          if (depthOf(occ as unknown as Stuff) > band) return true;
        }
      }
      return false;
    }
  }
  return AttiredMixin;
}

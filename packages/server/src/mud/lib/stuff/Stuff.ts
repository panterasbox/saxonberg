/**
 * Stuff - Base class for all game objects
 *
 * This is the root of the Standard Model hierarchy. Every object in the game
 * (users, players, items, locations, etc.) is a Stuff.
 *
 * Responsibilities:
 * - Runtime ID generation (stuffId)
 * - Destruction lifecycle (isDestroyed flag)
 * - Auto-unregistration from StuffApi (on destroy)
 *
 * CRITICAL PATTERNS:
 *
 * 1. Object Creation:
 * - Use StuffApi.create(() => new YourClass()) to create objects
 * - This ensures objects are properly registered for tracking
 * - Direct 'new' calls will work but object won't be tracked
 *
 * 2. Object Destruction:
 * - Call StuffApi.destruct(obj) to destroy objects — it is the canonical
 *   destruction entry point. The call-security framework's `ApiOnly`
 *   policy enforces this at runtime; direct obj.destroy() throws
 *   `SecurityError`.
 * - Subclasses customize destruction via two optional Witness hooks:
 *     `canDestruct(): VetoResult` — refusal seam (return
 *       `{ ok: false, reason }` to abort). Bypassable via
 *       `StuffApi.forceDestruct` (admin-gated).
 *     `onDestruct(): void` — cleanup hook, runs while the target is
 *       still live. Replaces the retired `prepareDestroy()` hook.
 * - destroy() carries `@Final @Unshadowable @CallSecurity(ApiOnly)`.
 *   Subclass overrides throw `FinalViolationError` at import time;
 *   shadows attempting to attach throw `ShadowError`. Together these
 *   guarantee `StuffApi.unregister()` always runs (essential for GC).
 */

import { StuffApi } from '../../api/stuff';
import { ModuleApi } from '../../api/module';
import { ProxyApi } from '../../api/proxy';
import { SecurityApi } from '../../api/security';
import { MixinApi } from '../../api/mixin';
import { GrammarApi } from '../../api/grammar';
import {
  NounPhrase,
  type PresentationForm,
} from '../description/NounPhrase';
// Type-only: `Stuff` is the root base, so a *value* import of `Mml`
// (which pulls recognition → belief → `Idea extends Stuff`) would form a
// load-time cycle. The default fragment is built by `Mml.ref` instead;
// subclasses that decorate value-import `Mml` themselves.
import type { Mml } from '../../api/mml';
import type { SubscribableFieldDescriptor } from '../../api/subscription';
import { ShadowChangedEvent } from '../events/ShadowChangedEvent';
import type { VetoResult } from '../errors';
import type Exit from '../boundary/Exit';
import type { FieldMark } from '../species/FieldMark';
import type Place from './Place';

/**
 * Any class reference, abstract or concrete. Used by the top-level
 * branch registry — identity-based, no instantiation through this.
 */
type AnyClassRef = abstract new (...args: never[]) => unknown;
import type { SpatialZone } from '../zone/SpatialZone';
import { CallSecurity, Unshadowable, Final } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import type { SegmentItem, StuffKind, TaggedPath } from '@saxonberg/types';

/**
 * Metadata for destroyed objects (used for debugging).
 */
export interface DestroyedObjectMetadata {
  stuffId: string;
  destroyedAt: Date;
}

/**
 * Baked-in fallback for {@link Stuff.getPresentation} when the target
 * has no `Named` name and no `Visible` shortDescription. Presentation
 * policy lives here, not in every caller — `getPresentation` always
 * returns a string, so call sites never write `??` ceremony.
 */
const DEFAULT_PRESENTATION = 'something';

/**
 * The same fallback for an organism that has neither a name, a
 * description nor a species common name. `RecognitionLogic.obscured` has
 * always answered `someone` for a body and `something` for a thing;
 * bringing it here is what lets one ladder serve both views.
 */
const DEFAULT_UNKNOWN_ORGANISM = 'someone';

/**
 * Which rungs of the identity ladder a reader is entitled to.
 * `'stranger'` skips the name and the disguise; see
 * {@link Stuff.presentationPhrase}.
 */
export type PresentationView = 'own' | 'stranger';

/**
 * `setZone` is callable only from `SpatialZone` and its subclasses.
 * The legitimate writers are `SpatialZone.addLocation` /
 * `removeLocation` (and their CartesianZone/SphericalZone overrides
 * via `super`). Clone-time seeding from `StuffApi.#cloneInner`
 * uses the `_stampZone` seam instead, not this policy.
 *
 * Mirrors the `FromContainmentApi` pattern in `Containable.ts`.
 * `includeSubclasses: true` walks the prototype chain so
 * CartesianZone / SphericalZone (and any future SpatialZone
 * subclass) pass through.
 */
const FromSpatialZone = SecurityPolicies.FromModule('/lib/zone/SpatialZone#SpatialZone',
  { includeSubclasses: true }
);

/**
 * Runtime facts the residency (self-eviction) sweep hands to
 * {@link Stuff.canEvict} — only what an object *cannot* derive about
 * itself. Everything self-knowable (contents, engagement, host,
 * container chain) the object introspects directly; the context carries
 * the sweep-computed idle duration and the trigger that fired.
 *
 * Deliberately thin **and extensible**: the sole reason `canEvict`
 * takes a context object rather than being no-arg is so a future
 * resource-pressure trigger (compute-dormancy) can add fields
 * (`memoryPressure`, …) and a new `reason` **without changing any
 * existing override's signature**. v1 carries only these two.
 */
export interface EvictionContext {
  /** `Date.now() - getLastTouched()` at sweep time. */
  idleMs: number;
  /** What triggered the ask. Extensible; v1 is idle-driven only. */
  reason: 'idle';
}

/**
 * Base class for all game objects.
 */
/** The wire-tag kinds a described reference can carry. */
export type RefKind = 'player' | 'npc' | 'thing';

/**
 * ⭐ **How far one viewer can tell what kind of living thing this is**
 * (species W5, plan D12) — the rung of the living tree the read stopped at.
 * Worked out by the recognition face for one call; it is not kept.
 *
 * - `node` — the path of the species or rung it names (the kingdom at the
 *   floor; the WRONG species when `mistaken`).
 * - `folkName` — the words for it, article and all: *a lambret*,
 *   *something like a cat*, *some small animal*. `phrase` is the same as a
 *   `NounPhrase`, so a sentence can take its definite or bare form.
 * - `marks` — the node's marks this viewer perceived now.
 * - `how` — `familiar` (known by sight or by encounters), `skill` (read by
 *   the natural-history band a mark asks — an exercise), `told` (a belief
 *   somebody gave them, true or not), `floor` (nothing resolved).
 * - `mistaken` — the read named a species the viewer knows that this only
 *   resembles. The fiction never says so; it is here for the tests and the
 *   tools.
 */
export interface RungRead {
  node: string;
  folkName: string;
  phrase: NounPhrase;
  marks: readonly FieldMark[];
  how: 'familiar' | 'skill' | 'told' | 'floor';
  mistaken: boolean;
}

/**
 * ⭐ What a teller says a living thing (not a person) IS when they point it
 * out (species W6, `SoulMixin.tellOf`) — worked out by the recognition face
 * at the teller's own read: its `name` if it has one, its kind at the rung
 * the teller can tell (a plant by its common name), and `said`, the line
 * aloud (*That's Pilot — he's a lambret.*). `believedKind` is the node the
 * listeners are told; `null` at the floor (*some small animal* is no kind).
 */
export interface Telling {
  name: string | null;
  said: string;
  believedKind: string | null;
}

/**
 * The recognition engine's face — registered by
 * `BootstrapManager.installFrameworkWiring` (the registry-class-handoff
 * pattern: `RecognitionLogic` extends `Idea` extends `Stuff`, so a
 * static import here would be a load-order cycle). The viewer-aware
 * describe family below resolves it lazily per call; unregistered
 * (a bare harness), each method falls back to the viewer-blind
 * presentation.
 */
export interface RecognitionFace {
  /**
   * ⭐⭐ **One method, two axes.** WHO is reading (`viewer`, `undefined`
   * for a log or a snapshot) and WHAT FORM the sentence asked for.
   *
   * It was four methods — `describe`, `describeWithStatus`,
   * `salientFeaturesOf` and the viewer-blind baseline — and the shape of
   * that was doing real damage: the richer two had **one caller each**,
   * both on the same surface, because the only way to reach them was to
   * resolve eagerly for a single known viewer and give up per-recipient
   * naming. Which form a sentence gets is now the sentence's choice
   * rather than a consequence of how the message happened to be
   * delivered.
   */
  describe(
    viewer: Stuff | undefined,
    target: Stuff,
    form: PresentationForm,
  ): string;
  perceivedKeywords(viewer: Stuff, target: Stuff): string[];
  kindOf(viewer: Stuff | undefined, target: Stuff): RefKind;
  knowsTrueType(viewer: Stuff, target: Stuff): boolean;
  /**
   * ⭐ The rung of the living tree `viewer` can tell `target` to (species
   * W5, D12) — `null` for a thing that is not alive, a viewer who cannot
   * perceive, or a tree whose kingdom names nothing (a plant, a fungus, a
   * construct read as their kind, as before).
   */
  rungOf(viewer: Stuff, target: Stuff): RungRead | null;
  /** Read what the rung read needs that loads on use (the realm's list) — a look's preload. */
  warmRungRead(): Promise<void>;
  /**
   * ⭐ What `teller` says `subject` is when pointing it out (species W6) —
   * `null` for a person (told by name, not by this), a thing that is not
   * alive, or one the teller has nothing to say of.
   */
  tellingOf(teller: Stuff, subject: Stuff): Telling | null;
  /**
   * ⭐ Open (`enterFrame`) and close (`leaveFrame`) one FRAME — the render
   * of one message for one viewer (`Mml.toString(viewer)`). Nothing writes
   * while a sentence renders, so within a frame the rung read answers once
   * per target however many forms ask (the look bench). Paired; nested
   * calls for the same viewer go one deeper.
   */
  enterFrame(viewer: Stuff): void;
  leaveFrame(viewer: Stuff): void;
}

export abstract class Stuff {
  /** See {@link RecognitionFace}. */
  static #recognitionFace: (() => RecognitionFace) | null = null;

  /** Framework wiring seam — see {@link RecognitionFace}. @internal */
  public static _registerRecognitionFace(face: () => RecognitionFace): void {
    Stuff.#recognitionFace = face;
  }

  /** The registered face, or null in a bare harness. @internal */
  public static _recognitionFace(): RecognitionFace | null {
    return Stuff.#recognitionFace ? Stuff.#recognitionFace() : null;
  }

  /**
   * Universal live-query subscribable fields — fields every Stuff
   * exposes regardless of mixin composition. Currently just
   * `displayName`, a derived render that delegates to
   * {@link Stuff.getPresentation} (Named's `name` or Visible's
   * `shortDescription`, falling through to the baked-in `'something'`).
   *
   * Declared here rather than in a substrate-private synthetic
   * table because every Stuff genuinely owns the concept — there is
   * no "what if this Stuff has no displayable identity?" case. The
   * descriptor uses `dependsOnFields` to declare the leaf source
   * fields it depends on (`name`, `shortDescription`); the substrate
   * installs precise `(FieldChangedEvent, 'field', dep)` index
   * entries automatically. Shadow lifecycle support rides on
   * `ShadowChangedEvent` in `changes` (declared-but-unfired until
   * the shadow subsystem wires it).
   *
   * Mixin layers above Stuff add their own `subscribableFields` for
   * mixin-owned state; the substrate's prototype-chain walk
   * `hasOwnProperty`-checks at every level and unions the
   * descriptors.
   *
   * Future universal renders (`pronoun`, `articleName`, etc.) land
   * here too. Mixin-gated renders go on the mixin that owns the
   * gate.
   */
  static subscribableFields: SubscribableFieldDescriptor[] = [
    {
      name: 'displayName',
      // Viewer-blind baseline here; the viewer-aware re-point lives in
      // the projection layer (`SubscriptionApi.projectFields`), which
      // threads the subscriber and applies `RecognitionApi.describe`.
      // Keeping the perception/belief dependency out of the root `Stuff`
      // module avoids a module-eval cycle (Stuff → recognition →
      // VisionModality → … → Stuff). Same routine the prose path uses,
      // so the surfaces can't diverge.
      read: (stuff) => stuff.getPresentation(),
      // ⭐ `occupants`: a change of dress changes how everyone perceives the
      // wearer, so it is a fire on the wearer (crowded-rooms D2).
      dependsOnFields: ['name', 'shortDescription', 'occupants'],
      changes: [{ on: ShadowChangedEvent, by: 'target' }],
    },
    {
      // ⭐ Which branch — the kind icon on a card's head and a tooltip's
      // (tooltips D6). Universal and fixed for the object's life.
      name: 'kind',
      read: (stuff): StuffKind => stuff.stuffKind(),
      static: true,
    },
    {
      // ⭐ What it is, really: the TEMPLATE path, always a spoiler at level 2
      // (spoiler-slate § Paths are a spoiler; tooltips D6). Never the
      // identity path — that would put a player's id on every viewer's
      // wire. A sight field: naming what a thing really is, of a thing you
      // cannot make out, is the leak.
      name: 'path',
      sense: 'vision',
      read: (stuff): TaggedPath | undefined => {
        const path = stuff.getTemplatePath();
        return path ? { path, spoiler: 2 } : undefined;
      },
      static: true,
    },
  ];

  /**
   * Self-presentation — the casual-register render string for this
   * object, the answer to "what does this Stuff call itself?" Three-
   * step resolution:
   *
   *   1. **`Named.name`** if present and non-empty — the object's
   *      *proper name* ("Alice", "Excalibur", "Town Square").
   *   2. **`Visible.shortDescription`** if present and non-empty —
   *      the object's *visual identity* ("a heavy oak door").
   *   3. The baked-in fallback ({@link DEFAULT_PRESENTATION}).
   *
   * For a `Stackable` stack (`quantity !== 1`) the count folds in as
   * an affix — `"30 coins"` — pluralized via {@link GrammarApi.pluralize}
   * (which honors host-side `getPluralForm()` overrides for
   * irregulars). Named takes precedence over Visible so a
   * Named-with-description renders by its proper name; code that
   * needs the formal register calls `getFullName()` when typed as
   * Named.
   *
   * **Viewer-blind by design.** This is the shared baseline every
   * Stuff exposes; the viewer-aware naming step (recognition /
   * identification — see
   * `docs/subsystems/belief.md`) composes on top
   * of it. Left **shadowable** (NOT `@Final`) so masking / disguise
   * effects can override the rendered identity via a method shadow.
   */
  getPresentation(): string {
    // Presentation is a PROJECTION, and the whole chain beneath it has
    // to be one, not just this frame. `getPresentation` sits on the
    // boundary's exempt-method list, but it is not a leaf: it consults
    // the disguise deferral, and `getDisguise` in turn walks the worn
    // coverings. Exempting method NAMES one at a time only moved the
    // denial to the next hop each time (`getPresentation` →
    // `getDisguise` → `getAllOccupants` → …) — found live twice, on
    // `who` and again on `committee`. Wrapping the body instead makes
    // the exemption transitive for exactly the span it covers, and no
    // further.
    //
    // Same-side calls — the overwhelming majority — cost one scope
    // compare and nothing else.
    return SecurityApi.projectAcross(this, undefined, () =>
      this.presentationPhrase().render()
    );
  }

  /**
   * **What this looks like to `viewer`** — the viewer-aware identity
   * (was `RecognitionApi.describe`; the described object owns its
   * fallback — the `getPresentation` precedent). The concise form: a
   * recognized name or the stranger stem, no worn feature, no status.
   */
  describeFor(
    viewer: Stuff | undefined,
    form: PresentationForm = 'concise',
  ): string {
    const face = Stuff._recognitionFace();
    if (face) return face.describe(viewer, this, form);
    // ⚠ The no-face fallback (a bare harness) answers PER FORM rather
    // than handing back the concise presentation for all six — a
    // fixture asking for `bare` and silently getting `concise` is a
    // test that passes for the wrong reason.
    return this.fallbackForm(form);
  }

  /**
   * ⭐ The rung of the living tree `viewer` can tell this to (species W5,
   * D12): the node, its folk name, the marks perceived and how it was
   * known — `null` when this is not a living thing read by its kind. What
   * {@link describeFor} names a creature by is this read's words; the
   * client's species chip needs the node as well.
   */
  rungFor(viewer: Stuff): RungRead | null {
    return Stuff._recognitionFace()?.rungOf(viewer, this) ?? null;
  }

  /**
   * ⭐ How this reads as a CHIP for `viewer` — the clickable name a list
   * line shows (`look`'s "Here" and "You also see", a live room card): its
   * {@link describeFor} and the keyword a click sends. One rule for every
   * list that names things.
   */
  chipFor(viewer: Stuff): SegmentItem {
    return {
      stuffId: this.stuffId,
      label: this.describeFor(viewer),
      keyword: MixinApi.isPerceptible(this) ? (this.getPrimaryKeyword() ?? '') : '',
      count: 1,
    };
  }

  /**
   * ⭐ How this reads as a PERSON in a "Here" line for `viewer`: its
   * {@link chipFor}, its status line (and *broadcasting* when on air), and
   * what it rests on — the seat as its own chip, so both stay clickable.
   */
  presenceChipFor(viewer: Stuff): SegmentItem {
    const item = this.chipFor(viewer);
    const own = MixinApi.isStatus(this) ? this.getStatus() : '';
    // ⭐ The chip says so too (D9) — the same read as the presence line.
    // On air is the person's Rodney's phase (broadcast W7).
    const onAir =
      MixinApi.isAetherHost(this) && this.getHostedApp((a) => MixinApi.isBroadcastHost(a))?.isOnAir()
        ? 'broadcasting'
        : '';
    const status = [own, onAir].filter((p) => p !== '').join(', ');
    const rest = MixinApi.isPosed(this) ? this.currentRest() : null;
    return {
      ...item,
      ...(status ? { status } : {}),
      ...(rest ? { seat: { posture: rest.phrase, on: rest.host.chipFor(viewer) } } : {}),
    };
  }

  /** The describe ladder with no recognition engine registered. */
  private fallbackForm(form: PresentationForm): string {
    if (form === 'bare' && MixinApi.isNamed(this)) {
      const name = this.getName();
      if (name) return name;
    }
    if (form === 'formal' && MixinApi.isNamed(this)) {
      const full = this.getFullName();
      if (full) return full;
    }
    if (form === 'handle') return this.handlePhrase().render();
    return this.getPresentation();
  }

  /** The keywords `viewer` may target this by (worn features included
   * for a stranger — `look vest` resolves them). */
  perceivedKeywordsFor(viewer: Stuff): string[] {
    return Stuff._recognitionFace()?.perceivedKeywords(viewer, this) ?? [];
  }

  /**
   * The wire-tag kind this reads as to `viewer` (undefined viewer:
   * logs/snapshots — the object's own truth). A fooled viewer is told
   * the disguise's answer, deliberately.
   */
  kindFor(viewer?: Stuff): RefKind {
    return Stuff._recognitionFace()?.kindOf(viewer, this) ?? 'thing';
  }

  /**
   * ⭐⭐ **The structured identity** — a stem, a register and a count,
   * from which the article, the definite form, the possessive and the
   * plural all derive. `getPresentation()` is this, rendered.
   *
   * ⭐ **This is the override point.** A class with a name of its own
   * (`Organization`, a farm `Field`) overrides *this*, not
   * `getPresentation`, and gets every grammatical form right for free
   * instead of returning a string with an article welded to the front.
   *
   * The chain, in order, each rung tried only if the one above is empty:
   *
   *   1. **the disguise** — a masked creature presents its covering's
   *      `appearsAs` in place of its true identity, so every reader
   *      (prose, MQL projection, logs) sees the disguise uniformly. A
   *      disguise is always `indefinite`: being one of many is what a
   *      disguise is FOR. The viewer-relative half — withholding a name
   *      from somebody who would recognize the wearer — lives in
   *      `RecognitionLogic`; this layer is viewer-blind.
   *   2. **a proper name**, if the object can hold one. `proper`.
   *   3. **the authored description**, in its authored register.
   *   4. **what kind of living thing it is**, for an organism: with a
   *      `viewer`, the rung of the tree that viewer can tell it to
   *      ({@link rungFor} — *a troll*, *something like a cat*); with none
   *      (a log, a snapshot), the species common name. `indefinite`.
   *   5. `something` / `someone`.
   *
   * @param view `'own'` is the whole chain. ⭐ `'stranger'` skips rungs
   * 1 and 2 — the name and the disguise — which is exactly what being a
   * stranger means and exactly what `RecognitionLogic` used to do in a
   * second, separately-maintained copy of this ladder.
   * @param viewer who is looking — rung 4 is theirs (species W5, D12).
   */
  presentationPhrase(view: PresentationView = 'own', viewer?: Stuff): NounPhrase {
    const phrase = this.identityPhrase(view, viewer);
    // A count other than 1 wins over the register: a stack of two apples
    // is called "2 apples", and no article belongs in front of it.
    if (MixinApi.isStackable(this)) {
      const n = this.getQuantity();
      if (n !== 1) {
        return phrase.withCount(n, GrammarApi.pluralize(this, phrase.stem));
      }
    }
    // `getPresentation()` is pure identity. The authored activity-status
    // affix (`StatusMixin`, "watching the empty road") is a *presence*
    // decoration, not identity — it weaves in only at the `presence`
    // form, never on act-subject naming.
    return phrase;
  }

  /**
   * ⭐ **The short handle** — what kind of thing this is, in one or two
   * words, with an article: *a weaver*, *a dwarf*, *a brass lamp*.
   *
   * It is what an anonymous channel post is signed with, and the reason
   * it exists is that the DESCRIPTION is the wrong thing to put in a
   * chat line: *"a weaver with a shuttle in one hand and a tally in the
   * other says…"* is unreadable, and nine shipped rows are written as
   * portraits exactly like it.
   *
   * The chain, and ⚠ **an authored value always wins** — the world may
   * derive what KIND of thing something is; it may never derive what it
   * is LIKE:
   *
   *   1. the handle its author wrote
   *   2. else the role they hold
   *   3. else — only for a `viewer` who can see it — what kind of living
   *      thing it is, at the rung that viewer can tell (species W5, D12)
   *   4. else the description stem
   *   5. else `someone` / `something`
   *
   * ⭐⭐ **With no viewer there is no rung 3** (species-slate, *no species on
   * a channel*): a channel perceives no body, so it cannot name one — the
   * anonymous post is signed keyword → job → *someone*. A sentence about
   * something a viewer is LOOKING AT (where a thing sits, whose verbs these
   * are) passes the viewer, and reads the kind at their rung.
   */
  handlePhrase(viewer?: Stuff): NounPhrase {
    // 1 — the word its author chose. ⭐ `getPrimaryKeyword()` is only
    // ever that now: `keywords[0]`, or whatever the author pinned. It
    // used to fall back to a DERIVED pool that folded in the host's own
    // name, so for a player called Odile it answered `odile` — and this
    // rung would have signed her anonymous post "an odile". A player
    // authors no keywords, so the chain falls through to her species,
    // and the leak is now unrepresentable rather than guarded against.
    if (MixinApi.isPerceptible(this)) {
      const authored = this.getPrimaryKeyword();
      if (authored) return GrammarApi.phrase(authored, 'indefinite');
    }
    // 2 — the role they hold. ⭐ It FOLLOWS the job, which is the point:
    // a handle retyped onto the NPC leaves a dismissed weaver reading
    // "a weaver" forever, and this one stops the day they are let go.
    if (MixinApi.isEmployed(this)) {
      const noun = this.getPositionNoun();
      if (noun) return GrammarApi.phrase(noun, 'indefinite');
    }
    // 3 — what they are, to the one looking (species W5).
    if (viewer !== undefined && MixinApi.isOrganism(this)) {
      const read = this.rungFor(viewer);
      if (read) return read.phrase;
      const common = this.getCommonNames()[0];
      if (common) return GrammarApi.phrase(common, 'indefinite');
    }
    // 4 — the description, which for a portrait row is too long for a
    // chat line. That is why rung 1 exists and why the sweep authored a
    // handle on every row it touched.
    if (MixinApi.isVisible(this)) {
      const short = this.getShortDescription();
      if (short) return GrammarApi.phrase(short, this.getRegister());
    }
    return GrammarApi.properPhrase(
      MixinApi.isOrganism(this) ? DEFAULT_UNKNOWN_ORGANISM : DEFAULT_PRESENTATION,
    );
  }

  /** The rung ladder, without the count. See {@link presentationPhrase}. */
  private identityPhrase(view: PresentationView, viewer?: Stuff): NounPhrase {
    if (view === 'own') {
      if (MixinApi.isDisguisable(this)) {
        const disguise = this.getDisguise();
        if (disguise?.appearsAs) {
          return GrammarApi.phrase(disguise.appearsAs, 'indefinite');
        }
      }
      if (MixinApi.isNamed(this)) {
        const name = this.getName();
        if (name) return GrammarApi.properPhrase(name);
      }
    }
    if (MixinApi.isVisible(this)) {
      const short = this.getShortDescription();
      if (short) return GrammarApi.phrase(short, this.getRegister());
    }
    if (MixinApi.isOrganism(this)) {
      // ⭐ Rung 4 is the viewer's (species W5, D12): what they can tell it to.
      // (The face directly — not `this.rungFor`, one gate fewer per name.)
      const read = viewer !== undefined ? (Stuff._recognitionFace()?.rungOf(viewer, this) ?? null) : null;
      if (read) return read.phrase;
      const common = this.getCommonNames()[0];
      if (common) return GrammarApi.phrase(common, 'indefinite');
      return GrammarApi.properPhrase(DEFAULT_UNKNOWN_ORGANISM);
    }
    return GrammarApi.properPhrase(DEFAULT_PRESENTATION);
  }

  /**
   * Build the composable `Mml` fragment for this object's display name —
   * the Mml sibling of {@link getPresentation}. `Mml.ref` (and so every
   * `<item>` / `<name>` / … identity tag) renders this, not a raw
   * string, so a name joins the compose chain as a fragment like
   * everything else. The `label` is the already-resolved, viewer-aware
   * name (recognition runs in the render layer and hands it in).
   *
   * Return `null` for the plain default — `Mml.ref` then wraps the label
   * in `Mml.text`, which escapes it exactly once, so player-authored
   * names / status decoration are safe by construction and the fragment
   * is never re-escaped downstream. Override to build a richer fragment
   * (a TPA terminal wraps its name in `<color>` to tint by state). The
   * plain-string `getPresentation` stays the surface for non-prose
   * consumers (logs, `context.note`, MQL scalars).
   */
  getPresentationMml(_label: string): Mml | null {
    return null;
  }

  /**
   * Runtime ID for this object (generated using nanoid).
   * This is NOT the MongoDB _id - it's a runtime identifier.
   */
  public readonly stuffId: string;

  /**
   * CMS template path this object was cloned from, or null when the
   * object was constructed directly via `StuffApi.create`. Stamped
   * at clone time by `StuffApi.clone()` and (rare cases) by Api code
   * that wants MQL path-atom addressability for an ad-hoc runtime
   * singleton — e.g. `EvalScript` stamping `/home/<id>/_eval`.
   *
   * Hard-private (`#`) for tamper-resistance: the slot lives on the
   * raw target only and is unreachable from outside this class body
   * — not via bracket access, not via reflection, not via a wrapping
   * Proxy. The only writers are `setTemplatePath` (ApiOnly-gated
   * below) and the symbol-keyed pre-register stamp seam
   * (`Stuff[STAMP_TEMPLATE_PATH_SEAM]`). Forging the field through
   * `(stuff as any).templatePath = X` is a no-op on the `#` slot,
   * which keeps the `byTemplatePath` index honest.
   *
   * Note this is the **stamp** identifying the source template a
   * runtime instance was cloned from — not the same as a
   * `Template`'s own `path` field, which records that template's
   * own location in the content hierarchy. A `Template` instance
   * (also a Stuff) typically leaves `templatePath` null because
   * templates aren't themselves cloned.
   */
  #templatePath: string | null = null;

  /**
   * Read seam. Instance method, but unwraps via `ProxyApi.unwrap`
   * before reaching the `#` slot — `this` inside an instance method
   * called through the proxy is the proxy, and the `#` slot lives
   * on the raw target.
   */
  public getTemplatePath(): string | null {
    return ProxyApi.unwrap(this as unknown as Stuff).#templatePath;
  }

  /**
   * The minted INSTANCE identity, when this object has one — the D17
   * identity axis. `null` for every ordinary object (its identity IS
   * its template lineage); stamped at clone time by the
   * `asIdentityPath` channel for minted singletons with scheme-derived
   * keys (`/platform/agent/Avatar/<playerId>`). Hard-private for the
   * same tamper reasons as `#templatePath`; the registry's
   * `byTemplatePath` index keys on `identity ?? templatePath`, so a
   * minted instance stays addressable by the path it always had while
   * `getTemplatePath()` now always resolves to a content ROW.
   */
  #identityPath: string | null = null;

  /**
   * The IDENTITY this object acts as — the key the identity-keyed
   * epistemic producers (belief viewer key, chronicle owner,
   * transcript/disposition/renown subject), grants, group memberships,
   * chattel stamps and snapshot owners attribute to. The stamped
   * instance identity when one was minted (`asIdentityPath` — D17),
   * else `getTemplatePath()` (byte-identical for every ordinary
   * object); the sandbox **wire body** (`SandboxAvatar`) overrides
   * the METHOD to return the real identity's path
   * (`/platform/agent/Avatar/<playerId>`), so in-circle derive-on-read
   * composes the player's real history ∪ scoped appends and PASS rows
   * attribute to the real identity, never the body. (The registry
   * index deliberately reads the raw SLOT, not this method — a wire
   * body must never index under the identity it projects.)
   *
   * ⚠ The override lives on the family ROOT (`lib/character/Avatar`),
   * not on `SandboxAvatar` — one place for every body a player wears,
   * the shade included, deriving from `playerId`. Looking for it on the
   * wire body and not finding it is misleading, so that class carries a
   * comment saying where it is.
   *
   * ⚠⚠ Until 2026-10-04 the wire body was ALSO cloned with
   * `asIdentityPath: <the player's identity>` — a raw stamp, which is
   * precisely what the parenthesis above forbids. With a circle open
   * the wire body and the parked field body shared one exact index
   * bucket, and this read threw *expected singleton, found 2* for that
   * player mid-visit. The mint no longer stamps; the inherited method
   * was always what the ledgers read.
   */
  public getIdentityPath(): string | null {
    const raw = ProxyApi.unwrap(this as unknown as Stuff);
    return raw.#identityPath ?? this.getTemplatePath();
  }

  /**
   * ⭐⭐ The **durable per-instance handle** — a string that still names
   * *this* thing after it has been unloaded and stood back up, or
   * `null` when this object is one of an unbounded many and nothing
   * durable names it.
   *
   * This is what anything that must *remember a particular instance*
   * keys on: a discovered secret, a claim on a map, a recorded place.
   * `getTemplatePath()` is the wrong key for it (every provisioned dorm
   * room shares one row, so a secret found in one would read as found
   * in all of them) and `stuffId` is the wrong key too (fresh on every
   * construction, so nothing survives a reload).
   *
   * ⭐ The rule the handle encodes (requirements 9a): **an identity
   * exists iff the NAME is durable** — re-derivable from inputs that
   * outlive the instance, or recorded somewhere durable. Note the two
   * durabilities are separate questions and each has its own mechanism
   * here: *is the NAME durable* decides whether something was minted
   * (this rung reads it), and *is there a per-instance KEY* decides
   * whether there is a `<row>#<key>` handle (`PersistableMixin`'s rung
   * reads that). Conflating them produces a ladder that is wrong at
   * both ends.
   *
   * Three rungs, each contributed by the host that owns the fact and
   * each deferring to `super` when its own condition is false:
   *
   * - **here**: a minted instance identity is a durable name, whether or
   *   not the instance persists. A warren's circulation node is reaped
   *   and re-minted and its handle is the same string both times, which
   *   is exactly what lets a parked character's record find the corridor
   *   it was standing in.
   * - **{@link PersistableMixin}**: `` `<row>#<key>` `` for a host whose
   *   key came from an establishing context — row plus decoration, kept
   *   separable by the `#` joiner so the substance (the row: how you
   *   find the hydration content and the backing class) is never lost
   *   inside the decoration.
   * - **{@link SingletonMixin}**: the one instance IS the row.
   *
   * ⭐⭐ **Precedence is DECLARED, not inherited from composition
   * order.** It happens to agree with it today — `Persistable` always
   * sits above `Stuff`, so a key beats a stamp, and `Singleton` only
   * ever fills in a `null` — but a rung that relies on *where it was
   * composed* to decide whether it names the host is a rung that will
   * silently change answer when somebody reorders a stack. A new rung
   * states its own precedence in its own docstring, as these three do,
   * or it does not get added.
   *
   * ⭐⭐⭐ **And this method's whole job is to resolve a competition.**
   * A Stuff may carry several durable values and only one of them is
   * its NAME: the row, a minted identity, a persistence key — and, on
   * a movable good, `ChattelMixin._chattelId`, which is per-instance,
   * server-minted, registry-backed and survives the persistence
   * round-trip. **The chattel id deliberately contributes no rung**, so
   * a stamped sword answers `null` here.
   *
   * That is not an oversight, it is the test: *the handle is the name
   * you would use to FIND THIS INSTANCE AGAIN across lives* — not every
   * durable fact about it. Nothing addresses a sword by identity; its
   * ownership does, and `ChattelApi.ownerOf` keys on the chattel id
   * directly because that is a different question. ⚠ If something ever
   * *does* need to address a good by instance, chattel contributes a
   * rung **and states where it sits relative to the keyed rung** —
   * because for a consigned good the two answers differ and the one
   * that wins is a decision, not a consequence of a mixin list.
   *
   * ⚠ The `id !== row` test is the whole of this rung and is why it
   * exists: {@link getIdentityPath} deliberately *defaults* to the
   * template path, so an ephemeral clone's "identity" is its own row.
   * Read naively that would hand every lounge satellite a handle it has
   * no right to. A satellite is a fresh clone per landing (not
   * re-derivable) and is recorded nowhere, so `null` is its honest
   * answer and `stuffId` is what covers it within one life.
   */
  /**
   * ⭐⭐ **The thing whose jurisdiction I share** — *whose place am I
   * in?* — or `null` when nothing answers for me.
   *
   * The default is my container, because for almost everything "where
   * I am" IS "what I am inside". Override when a Stuff **belongs to a
   * place without being contained by it**.
   *
   * ⚠⚠ **This replaces a hardcoded `getContainer()` walk inside the
   * security layer, and the reason is the exit.** An inline exit is a
   * clone of its exit-KIND row, so the path it answers to is
   * `/platform/idea/exits/passage` — the kernel, not the world — and a
   * room does not *contain* its exits, it holds a `direction → exit`
   * map. So the jurisdiction walk had nothing to walk, and a governed
   * `eval --parcel <extent>` could not so much as call `getDoor()` on
   * an exit of a room inside that extent. Found by a browser drive.
   *
   * ⭐ The fix is NOT an exit carve-out. An exit is not an exception to
   * containment; it is a Stuff whose host is reached by a different
   * method ({@link Exit.getSource}). Containment is *one instance* of
   * hosting, and this hook is the general case — which is why
   * `Exit.jurisdictionHost` is four lines and the security layer knows
   * nothing about exits.
   *
   * ⚠ `getContainer()` may write (R2.3 clears a slot pointing at a
   * destroyed container). That is an idempotent cleanup the next
   * ordinary read would do anyway, and it is why this calls the method
   * rather than reading the field: the self-heal is the contract.
   *
   * @hook Override to name the thing whose place is also yours.
   */
  public jurisdictionHost(): Stuff | null {
    const get = (this as unknown as { getContainer?: () => unknown })
      .getContainer;
    if (typeof get !== 'function') return null;
    const next = get.call(this);
    return next === null || next === undefined ? null : (next as Stuff);
  }

  /**
   * ⭐ **Do I stand within `extent`?** — the jurisdiction rule's two rungs
   * that say where a thing IS (the MCP build, D6):
   *
   *   1. the path I answer to — {@link getIdentityPath}, never the lineage
   *      (an avatar's lineage is the one row every character is cloned
   *      from) — sits at or under the extent; or
   *   2. some {@link jurisdictionHost} up my chain does (an avatar in a
   *      room, an exit of a room, a cup on a table in a room).
   *
   * Segment-wise: `/world/lot-7` does not cover `/world/lot-70`. The one
   * implementation, with two askers: the sandbox gate's
   * jurisdiction test (which adds its newborn rung) and a token
   * connection's extent check on the body that would run a command.
   *
   * Walks RAW objects, unwrapping at every hop — the gate asks this on a
   * raw target, and dispatching through a proxy would re-enter the gate it
   * is deciding. A host hook that throws counts as no host (fail closed).
   * `@Final`: the gate trusts the answer, so an override would be a
   * jurisdiction escape.
   */
  @Final
  public standsWithin(extent: string): boolean {
    const under = (path: string | null): boolean =>
      path !== null && (path === extent || path.startsWith(`${extent}/`));
    const raw = ProxyApi.unwrap(this as unknown as Stuff);
    if (under(raw.getIdentityPath())) return true;
    let host = Stuff.#rawHostOf(raw);
    for (let hop = 0; host !== null; hop++) {
      if (hop >= Stuff.#STANDS_WITHIN_WALK_CAP) return false;
      if (under(host.getTemplatePath())) return true;
      host = Stuff.#rawHostOf(host);
    }
    return false;
  }

  /** Containment-walk cap for {@link standsWithin} — insurance, not policy. */
  static readonly #STANDS_WITHIN_WALK_CAP = 32;

  /** One host hop on a raw object, unwrapped; a hook that throws is no host. */
  static #rawHostOf(raw: Stuff): Stuff | null {
    let next: Stuff | null;
    try {
      next = raw.jurisdictionHost();
    } catch {
      // @quiet an authorization walk fails CLOSED: a host that cannot
      // answer is no host, and the gate must not go down with it.
      return null;
    }
    return next === null ? null : ProxyApi.unwrap(next);
  }

  public getDurableHandle(): string | null {
    const row = this.getTemplatePath();
    if (!row) return null;
    const identity = this.getIdentityPath();
    return identity !== null && identity !== row ? identity : null;
  }

  /**
   * The controlling player's account id, or `null` when this Stuff is not a
   * player-controlled body (an NPC, a prop, a fixture). `Avatar` overrides to
   * return its `playerId`. This is the auth/account identity (OAuth id,
   * `User.playerIds`) — NOT a membership key. Group / authority membership
   * keys uniformly on **`getIdentityPath()`** (a player as
   * `/platform/agent/Avatar/<id>`, an NPC as its own path), so a membership
   * check never branches on player-vs-NPC and never mixes id shapes.
   *
   * ⚠⚠ This paragraph said `getTemplatePath()` until 2026-09-08, and that
   * was FALSE after D17 split identity from lineage: a player Avatar is
   * cloned from `PrimaryAvatar.ROW_TEMPLATE_PATH` with the per-player path
   * supplied as `asIdentityPath`, so **every player shares one
   * `templatePath`** and only `getIdentityPath()` tells them apart.
   * Banking and the work-contract substrate followed this comment and
   * keyed on lineage: every player shared ONE BANK ACCOUNT (two
   * characters minted seconds apart both read the same balance), and
   * `job claim` refused every gig with "you can't claim your own gig"
   * because the self-claim guard compared two identical seed paths. Both
   * were found by driving the world, not by the suite — the unit tests
   * pass because their fixtures set distinct template paths. Kept as a typed method (rather than the old
   * `(x as { getPlayerId?() }).getPlayerId?.()` duck-typing) so the auth-layer
   * call sites that legitimately need the account id can ask any Stuff.
   */
  public getPlayerId(): string | null {
    return null;
  }

  /**
   * Stamp this Stuff's `templatePath` and re-key the
   * `byTemplatePath` index so future `findByTemplatePath` lookups
   * see the new path. No-op when `path` matches the current value.
   *
   * Locked down by `@CallSecurity(ApiOnly)` because flipping a
   * Stuff's identity post-clone would break `FromTemplate`
   * policies and any caller-side caching of template-path
   * identity. `@Final @Unshadowable` because the index update has
   * to run for every successful set — a subclass override that
   * forgot the index call (or a shadow that intercepted) would
   * silently desync `byTemplatePath`.
   *
   * Unwraps via `ProxyApi.unwrap` so the `#`-slot access lands on
   * the raw target (see comment on `#templatePath` above).
   */
  @Final
  @Unshadowable
  @CallSecurity(SecurityPolicies.ApiOnly)
  public setTemplatePath(path: string): void {
    const raw = ProxyApi.unwrap(this as unknown as Stuff);
    if (raw.#templatePath === path) return;
    const prev = raw.#templatePath;
    raw.#templatePath = path;
    StuffApi._reindexTemplatePath(this, prev, path);
  }

  /**
   * Pre-register stamp seam — used by `StuffApi.#cloneInner` to
   * stamp `templatePath` on a freshly-constructed backing BEFORE
   * the register pass.
   *
   * Skips the reindex on purpose: the caller is responsible for
   * ensuring the Stuff isn't in the `byTemplatePath` index when
   * this fires, so the regular register pass picks it up cleanly.
   *
   * Caller-gated by `#stampGateAllowlist` below: only StuffApi
   * (`mud/api/stuff.ts`), the test-setup helper, and `.test.ts`
   * files may invoke this. Any other caller throws — without this
   * gate, any in-tree module could forge a Stuff's `templatePath`
   * and bypass `FromTemplate`-based call-security policies. The
   * symbol-keyed shape this replaces was defense-by-obscurity;
   * this is the actual capability check.
   * @internal
   */
  public static _stampTemplatePath(
    stuff: Stuff,
    path: string | null
  ): void {
    Stuff.#assertStampGateAllowed('_stampTemplatePath');
    ProxyApi.unwrap(stuff).#templatePath = path;
  }

  /**
   * Pre-register stamp seam for the minted instance identity (the D17
   * `asIdentityPath` channel) — caller-gated exactly like
   * `_stampTemplatePath`. Skips any reindex for the same reason: the
   * clone pipeline stamps before the register pass.
   * @internal
   */
  public static _stampIdentityPath(
    stuff: Stuff,
    path: string | null
  ): void {
    Stuff.#assertStampGateAllowed('_stampIdentityPath');
    ProxyApi.unwrap(stuff).#identityPath = path;
  }

  /**
   * The raw stamped identity slot (never the overridable method) — what
   * the registry index keys on (`identity ?? templatePath`). A sandbox
   * vessel overrides `getIdentityPath()` to PROJECT another identity;
   * indexing through the method would file the vessel under the path it
   * projects. Caller-gated like the stamp seams.
   * @internal
   */
  public static _identityStampOf(stuff: Stuff): string | null {
    Stuff.#assertStampGateAllowed('_identityStampOf');
    // ⚠ PEEL, don't unwrap once. A Stuff can be wrapped twice (a test
    // helper wraps, then `StuffApi.create` wraps the result again), and
    // one `unwrap` of a proxy-of-a-proxy yields the INNER PROXY — which
    // carries no private slot at all, so reading it throws `Cannot read
    // private member`. That is not a hypothetical: it turned a
    // deliberate `onCreate` failure into the wrong error on the
    // unregister path. The slot check is the terminator, so this stays
    // correct however many wrappers there are.
    let raw: Stuff = stuff;
    for (let hops = 0; hops < 8; hops += 1) {
      if (#identityPath in raw) return raw.#identityPath;
      const next = ProxyApi.unwrap(raw);
      if (next === raw) break;
      raw = next;
    }
    return null;
  }

  /**
   * File-URL patterns whose code may call the private-slot stamp
   * seams (`_stampTemplatePath`, `_stampZone`). Same machinery as
   * `#constructionGateAllowlist` / `#branchRegistrationAllowlist`.
   * Adding a new legitimate stamp site is a deliberate edit here
   * AND its callsite.
   *
   * Narrower than the construction-gate allowlist on purpose: the
   * stamp seams skip the public setter's gates (e.g.
   * `byTemplatePath` reindex, `FromSpatialZone` policy), so the
   * only legitimate production caller is the clone pipeline.
   */
  static #stampGateAllowlist: ReadonlyArray<RegExp> = [
    /\/mud\/api\/stuff\.(ts|js)$/, // StuffApi.#cloneInner pre-register stamp
    /\/mud\/lib\/security\/__tests__\/test-setup\.(ts|js)$/, // stamp*ForTest helpers
    /\.test\.(ts|js)$/, // direct test usage
  ];

  static #stampGateCache: Map<string, boolean> = new Map();

  /**
   * Throw if the immediate caller of the named stamp seam isn't
   * on the allowlist. Per-URL cached after the first walk, so the
   * cost is one stack walk per file ever; after warmup it's a Map
   * lookup. Mirrors the construction-gate shape.
   *
   * `op` is the seam name (e.g. `'_stampTemplatePath'`,
   * `'_stampZone'`); included in the error message so the
   * offender sees which seam was misused.
   */
  static #assertStampGateAllowed(op: string): void {
    const url = ModuleApi.getImmediateCallerUrl(Stuff.#SELF_URL);
    if (url === null) {
      throw new Error(
        `Stuff.${op} refused: caller URL could not be determined`
      );
    }
    const cached = Stuff.#stampGateCache.get(url);
    if (cached === true) return;
    if (cached === false) {
      throw new Error(
        `Stuff.${op} refused from ${url}: only StuffApi ` +
          `(mud/api/stuff.ts), the test-setup helper (mud/lib/security/` +
          `__tests__/test-setup), and *.test.ts files may stamp ` +
          `private slots without going through the gated public setter.`
      );
    }
    const allowed = Stuff.#stampGateAllowlist.some((re) => re.test(url));
    Stuff.#stampGateCache.set(url, allowed);
    if (!allowed) {
      throw new Error(
        `Stuff.${op} refused from ${url}: only StuffApi ` +
          `(mud/api/stuff.ts), the test-setup helper (mud/lib/security/` +
          `__tests__/test-setup), and *.test.ts files may stamp ` +
          `private slots without going through the gated public setter.`
      );
    }
  }

  /**
   * Spatial zone this object belongs to. Stamped at clone-time from the
   * nearest spatial-zone ancestor via `ZoneApi.resolveZoneForPath`, or
   * left null when no spatial ancestor exists.
   *
   * The field is narrowed to `SpatialZone` (not the bare `Zone` base):
   * non-spatial Zone subclasses (`Clade`, future taxonomic / permission
   * scopes) NEVER stamp here. The folder-of-templates membership lives
   * in the template-tree structure; only spatial zones — the things
   * that own a `Set<Location>` and a coordinate grid — go on
   * `Stuff.zone`. Callers who want "what folder does this template path
   * sit under" should consult the template tree, not this field.
   *
   * Runtime-only: not auto-persisted (the authoritative source is the
   * `domain` template path at clone time).
   *
   * Hard-private (`#`) for tamper-resistance — same shape as
   * `#templatePath`. Bracket writes don't reach the slot; the only
   * writers are `setZone()` (proxy-gated to SpatialZone subclasses
   * only) and the caller-allowlisted `_stampZone` seam. Forgery
   * matters because `ContainmentApi.move` enforces
   * "Exitables can't cross zones via containment" by reading
   * `item.getZone()` / `to.getZone()`; a forged zone breaks that
   * invariant, and any future `FromZone`-style policy would
   * inherit the same risk.
   */
  #zone: SpatialZone | null = null;

  /**
   * Get the spatial zone. Unwraps via `RAW_TARGET` because the
   * `#` slot lives on the raw target only and `this` inside an
   * instance method called through the proxy is the proxy.
   */
  public getZone(): SpatialZone | null {
    return ProxyApi.unwrap(this as unknown as Stuff).#zone;
  }

  /**
   * Set the spatial zone. Gated by `FromSpatialZone` — only the
   * `SpatialZone` class and its subclasses (`CartesianZone`,
   * `SphericalZone`) may call this through the proxy. The
   * `addLocation` / `removeLocation` chokepoints on the zone side
   * are the legitimate callers; everyone else is rejected.
   *
   * Clone-time seeding from `StuffApi.#cloneInner` doesn't go
   * through this method — it uses the caller-allowlisted
   * `_stampZone` seam below.
   *
   * `@Final @Unshadowable` because the index of substrate
   * invariants that consult `getZone()` (containment's
   * cross-zone gate, Mobile.traverse, MQL scope walks) trusts
   * the slot's value; a subclass override or shadow that lied
   * about it could break those invariants. No legitimate
   * subclass needs to extend this anyway — the only legitimate
   * write paths are the `SpatialZone` chokepoints and clone-time.
   */
  @Final
  @Unshadowable
  @CallSecurity(FromSpatialZone)
  public setZone(value: SpatialZone | null): void {
    ProxyApi.unwrap(this as unknown as Stuff).#zone = value;
  }

  /**
   * Pre-register stamp seam — used by `StuffApi.#cloneInner` to
   * seed `zone` at clone time, BEFORE the proxy wrap. The clone
   * pipeline runs before any SpatialZone-side chokepoint fires;
   * if it went through the gated public setter, the proxy gate
   * (which on the raw target wouldn't fire anyway, but at runtime
   * would reject the StuffApi caller) would be the wrong shape.
   *
   * Caller-gated identically to `_stampTemplatePath` — only
   * `mud/api/stuff.ts`, the test-setup helper, and `*.test.ts`
   * files may invoke this. Anyone else trying to forge a zone
   * stamp through this seam is rejected.
   * @internal
   */
  public static _stampZone(stuff: Stuff, zone: SpatialZone | null): void {
    Stuff.#assertStampGateAllowed('_stampZone');
    ProxyApi.unwrap(stuff).#zone = zone;
  }

  /**
   * The circle scope this object belongs to — `null` for every ordinary
   * field object (zero cost by default), a wire parcel path
   * (`/home/<playerId>` / `/studio/<groupId>`) for a circle-born object.
   * Stamped at mint from the *minting context's* ambient scope
   * (`ExecutionContextApi.getCircleScope()` inside `StuffApi`'s register
   * path) — the induction that makes the sandbox boundary hold: objects
   * minted under circle context are circle-scoped, everything else stays
   * null with no work done.
   *
   * Hard-private (`#`) for tamper-resistance — same shape and same
   * threat model as `#zone`: the security gate's boundary check trusts
   * this slot, so a bracket-write forgery would be a containment escape.
   * Runtime-only: never persisted (a circle-born object's durable rows
   * carry the scope via the PM policy seam instead).
   */
  #circleScope: string | null = null;

  /**
   * The circle scope stamp, or `null` for a field object. Unwraps via
   * `RAW_TARGET` because the `#` slot lives on the raw target only.
   */
  public getCircleScope(): string | null {
    return ProxyApi.unwrap(this as unknown as Stuff).#circleScope;
  }

  // There is deliberately NO public setter. The scope is stamped once,
  // at mint, from the minting context (`_stampCircleScope` below), and
  // an object does not change circles — it is born in one and dies
  // there. A `setCircleScope` shipped in the first draft for "the rare
  // cross-boundary move (promotion, future governance acts)", gated
  // `ApiOnly`; it acquired no callers, and `ApiOnly` would have been
  // the wrong contract anyway (it admits every Api and every logic
  // singleton, when the only conceivable writer is the sandbox facade).
  // If promotion ever lands it brings its own participant contract.

  /**
   * Pre-register stamp seam for the circle scope — used by `StuffApi`'s
   * register path to stamp newborns from the minting context's scope,
   * BEFORE the proxy wrap. Caller-gated identically to `_stampZone`.
   * @internal
   */
  public static _stampCircleScope(stuff: Stuff, scope: string | null): void {
    Stuff.#assertStampGateAllowed('_stampCircleScope');
    ProxyApi.unwrap(stuff).#circleScope = scope;
  }

  /**
   * Flag indicating whether this object has been destroyed.
   * Once destroyed, the object should not be used.
   */
  private _isDestroyed: boolean = false;

  /**
   * Recency timestamp for the residency (self-eviction) sweep. The
   * security gate calls `touch()` on the raw target after every
   * successful non-getter dispatch; the sweep reads `getLastTouched()`
   * (via `RAW_TARGET`, so asking never counts as a touch).
   *
   * Transient: never persisted, not in `persistentFields` or
   * `PASSTHROUGH_KEYS`; resets to construction time on every
   * clone/hydrate. TS-`private` (not `#`) so `touch()` works whether
   * `this` is the raw target or the security proxy — but the real
   * callpaths (the gate and the sweep) both operate on the **raw**
   * target, so `this` is raw there and no proxy is involved.
   *
   * Trade-off vs. the `#` scaffold: a raw-field write (`obj.lastTouched
   * = …`) can forge this value. That forge-resistance is intentionally
   * dropped — the field isn't security-sensitive, `touch()` itself is
   * still timestamp-fixed (no caller value), and the `canEvict` /
   * `canDestruct` vetoes backstop any force-cull.
   */
  private lastTouched: number = Date.now();

  /**
   * Refresh the recency timestamp to now. Timestamp-fixed (no
   * caller-supplied value). Called on the **raw** target by the
   * security gate on every successful dispatch (Phase 2) and by the
   * residency presence walk.
   */
  public touch(): void {
    this.lastTouched = Date.now();
  }

  /**
   * Read the recency timestamp. Read by the residency sweep — which
   * calls it on the raw target (via `RAW_TARGET`) so the sweep's own
   * introspection never counts as a touch.
   */
  public getLastTouched(): number {
    return this.lastTouched;
  }

  /**
   * Construction sentinel. Set to `true` immediately before
   * `StuffApi.#registerAndInit` invokes a factory or `new
   * ClassConstructor()`, then reset by the constructor when it consumes
   * the flag. Raw `new SomeStuff()` from outside `StuffApi` finds the
   * flag false and throws — the only legitimate construction path is
   * via `StuffApi.create` / `StuffApi.clone`.
   *
   * Hard-private: a wrapping Proxy must not be able to flip the flag,
   * and a malicious subclass field with the same name must not collide.
   */
  static #expectingConstruction: boolean = false;

  /**
   * Internal helper called by `StuffApi.#registerAndInit` immediately
   * before invoking the factory or `new ClassConstructor()`. The sentinel
   * MUST be paired with the constructor's consumption — never set it
   * without immediately running construction in the same synchronous
   * scope, or a parallel call could observe it set and bypass.
   *
   * Locked down by stack-walk allowlist: only callers from `mud/api/`
   * (StuffApi's create/clone/createSync),
   * `mud/lib/security/__tests__/test-setup` (the `makeStuff` helper),
   * or test files may flip the sentinel.
   * Anything else throws — closes the "replicate StuffApi's flow
   * without registering" attack the MR review flagged.
   *
   * The leading underscore signals "framework-internal"; matches the
   * existing convention (see `StuffApi._validateClassPath` test seam).
   * @internal
   */
  public static _beginConstruction(): boolean {
    Stuff.#assertConstructionGateAllowed('_beginConstruction');
    const prev = Stuff.#expectingConstruction;
    Stuff.#expectingConstruction = true;
    return prev;
  }

  /**
   * Companion to `_beginConstruction`. Called by `StuffApi`'s finally-
   * block to restore the sentinel even if construction throws. Pass the
   * value returned from the matching `_beginConstruction` to enable
   * nested begin/end pairs (otherwise pass `false`). Same stack-walk
   * allowlist applies.
   * @internal
   */
  public static _endConstruction(prev: boolean = false): void {
    Stuff.#assertConstructionGateAllowed('_endConstruction');
    Stuff.#expectingConstruction = prev;
  }

  /**
   * File-URL patterns whose code may flip the construction sentinel.
   * Same shape as `ExecutionContextApi`'s frame-mutator allowlist —
   * different method, different allowlist, but identical mechanism.
   */
  static #constructionGateAllowlist: ReadonlyArray<RegExp> = [
    /\/mud\/api\//,                                  // StuffApi.create / clone / createSync
    /\/mud\/lib\/security\/__tests__\/test-setup\.(ts|js)$/, // `makeStuff` test seam
    /\.test\.(ts|js)$/,                              // direct test usage
  ];

  static #constructionGateCache: Map<string, boolean> = new Map();

  /**
   * Throw if the immediate caller of `_beginConstruction` /
   * `_endConstruction` isn't on the allowlist. Per-URL cached, so the
   * cost is one stack walk per file ever; after warmup it's a Map
   * lookup. New legitimate callers must be added here with a one-line
   * justification — keep the list narrow.
   */
  static #assertConstructionGateAllowed(op: string): void {
    const url = ModuleApi.getImmediateCallerUrl(Stuff.#SELF_URL);
    if (url === null) {
      throw new Error(
        `Stuff.${op}() refused: caller URL could not be determined`
      );
    }
    const cached = Stuff.#constructionGateCache.get(url);
    if (cached === true) return;
    if (cached === false) {
      throw new Error(
        `Stuff.${op}() refused from ${url}: only StuffApi (mud/api/**), ` +
          `the test-setup helper (mud/lib/security/__tests__/test-setup), and ` +
          `*.test.ts files may flip the construction sentinel`
      );
    }
    const allowed = Stuff.#constructionGateAllowlist.some((re) => re.test(url));
    Stuff.#constructionGateCache.set(url, allowed);
    if (!allowed) {
      throw new Error(
        `Stuff.${op}() refused from ${url}: only StuffApi (mud/api/**), ` +
          `the test-setup helper (mud/lib/security/__tests__/test-setup), and ` +
          `*.test.ts files may flip the construction sentinel`
      );
    }
  }

  /**
   * Self-skip pattern for `ModuleApi.getImmediateCallerUrl` — frames
   * inside `Stuff.ts` (the construction-gate / branch-registration
   * helpers themselves) are dropped so the first reported frame is
   * the actual caller.
   */
  static #SELF_URL = /\/mud\/lib\/stuff\/Stuff\.(ts|js)(\?|$|:)/;

  /**
   * Constructor - generates unique runtime ID.
   *
   * Subclass constructors should call super() and then initialize their
   * fields. Use field initializers for default values where possible.
   *
   * IMPORTANT: Direct `new SomeStuff()` is rejected — every Stuff must
   * be created via `StuffApi.create(() => new YourClass())` or
   * `StuffApi.clone(...)`. The construction sentinel above guarantees
   * this; raw `new` outside the Api layer throws here.
   *
   * Constructor-body method calls bypass the Proxy (the Proxy is
   * installed AFTER the constructor returns). Initialize fields here;
   * do NOT invoke methods that carry @CallSecurity from inside a
   * constructor body.
   */
  constructor() {
    if (!Stuff.#expectingConstruction) {
      throw new Error(
        `Direct 'new' on a Stuff subclass is not allowed. ` +
          `Use StuffApi.create(() => new YourClass()) or StuffApi.clone(path).`
      );
    }
    Stuff.#expectingConstruction = false;
    Stuff.#assertTopLevelBranch(this.constructor as AnyClassRef);
    this.stuffId = SecurityApi.uuid();
  }

  /**
   * The sanctioned top-level branch constructors (Thing / Location /
   * Idea / Agent / Shadow), by **class identity**. Every concrete Stuff
   * subclass must trace through one of these in its prototype chain.
   * Identity — not module id — because it's robust across every module
   * loader (the vite-plugin, tsx, and the production node-hook stamp
   * default exports differently; a module-id check that passes under
   * one silently fails under another). A foreign same-named class is a
   * different constructor object and never matches. (A `Vessel` is a
   * container-object that `extends Thing`, so it traces the Thing
   * branch — it is not a branch of its own.)
   *
   * Populated ONCE via {@link registerTopLevelBranches} at framework
   * wiring (`BootstrapManager.installFrameworkWiring`, and the vitest
   * setup file) — a lifecycle call, not a module-scope statement (the
   * no-module-scope-statements rule). The value-import of the five
   * classes lives at the wiring site (backend), which sidesteps the
   * `Stuff` ↔ branch load cycle a value-import into this file would
   * create.
   */
  static #branches: Set<AnyClassRef> = new Set();

  /**
   * File-URL patterns whose code may call `_registerTopLevelBranch`.
   * Same machinery as the frame-mutator allowlist: only the five branch
   * files may register, so the branch set can't be extended from a
   * subclass or a third-party file.
   */
  static #branchRegistrationAllowlist: ReadonlyArray<RegExp> = [
    /\/mud\/lib\/stuff\/(Thing|Place|Idea|Agent|Shadow)\.(ts|js)$/,
  ];

  static #branchRegistrationCache: Map<string, boolean> = new Map();

  /**
   * Register a top-level branch by **class identity**. Each of the five
   * branch modules (Thing / Location / Idea / Agent / Shadow) calls this
   * once at its own module tail.
   *
   * WHY this is a module-scope self-registration (the one sanctioned
   * exception to "module scope declares; lifecycles initialize" — see
   * `scripts/check-module-scope.ts`'s allowlist): the branch check is
   * the type hierarchy's ROOT invariant, enforced in the `Stuff`
   * constructor, so the branch set must be populated before ANY Stuff
   * is constructed — including lazy singletons built during seeding /
   * pack-install, before any boot-lifecycle seam runs. Self-registration
   * from within each branch module guarantees that ordering AND that the
   * registered class is the SAME copy the rest of mudlib extends (a
   * lifecycle call from `backend/` force-imports the hierarchy early and
   * trips latent mixin-composition load cycles). Identity — not module
   * id — because the vite-plugin / tsx / node-hook loaders stamp default
   * exports differently; identity is loader-agnostic.
   *
   * @internal
   */
  public static _registerTopLevelBranch(ctor: AnyClassRef): void {
    const url = ModuleApi.getImmediateCallerUrl(Stuff.#SELF_URL);
    if (url === null) {
      throw new Error(
        `Stuff._registerTopLevelBranch refused: caller URL could not be determined`
      );
    }
    let allowed = Stuff.#branchRegistrationCache.get(url);
    if (allowed === undefined) {
      allowed = Stuff.#branchRegistrationAllowlist.some((re) => re.test(url));
      Stuff.#branchRegistrationCache.set(url, allowed);
    }
    if (!allowed) {
      throw new Error(
        `Stuff._registerTopLevelBranch refused from ${url}: only the ` +
          `five branch files (lib/stuff/{Thing,Place,Idea,Agent,Shadow}.ts) ` +
          `may register branches.`
      );
    }
    Stuff.#branches.add(ctor);
    Stuff.#branchCheckCache = new WeakSet();
  }

  /**
   * Cache of constructors known to trace through a registered branch.
   * Misses are not cached — failing classes should never be
   * constructed twice.
   */
  static #branchCheckCache: WeakSet<object> = new WeakSet();

  /**
   * Throw if `ctor` doesn't trace through one of the sanctioned
   * top-level branches. Walks `Object.getPrototypeOf(ctor)` upward
   * comparing constructor identity against `#branches`. See
   * `docs/architecture.md § Top-level branches` for the rule and the
   * rationale.
   */
  static #assertTopLevelBranch(ctor: AnyClassRef): void {
    if (Stuff.#branchCheckCache.has(ctor)) return;
    let cur: AnyClassRef | null = ctor;
    while (cur) {
      if (Stuff.#branches.has(cur)) {
        Stuff.#branchCheckCache.add(ctor);
        return;
      }
      cur = Object.getPrototypeOf(cur) as AnyClassRef | null;
    }
    throw new Error(
      `Stuff subclass '${ctor.name || '<anonymous>'}' does not extend ` +
        `through one of the top-level branches: Thing, Location, Idea, ` +
        `Agent, or Shadow. See ` +
        `docs/architecture.md § Top-level branches.`
    );
  }

  /**
   * ⭐⭐ **Am I an active presence, or am I matter?** — the `Agent`/`Thing`
   * split, answered by the object rather than classified from outside.
   *
   * This is what "someone" and "something" are actually trying to say,
   * and it is the one question behind three separate call sites:
   * `RecognitionLogic`'s obscured form (a who or a what), and
   * `MixinApi.isOpenContainer`'s actor exclusion (*you cannot reach into
   * another actor's pockets*), which `PutController` used to keep a
   * drifted copy of.
   *
   * ⚠⚠ **It is a METHOD, not an `instanceof`, for a hard reason.**
   * `MixinApi` sits below the branch classes; importing `Agent` into it
   * closes the cycle `mixin → Agent → Stuff → … → mixin`, leaves `Stuff`
   * undefined at class-evaluation time and fails 176 test files with
   * `Class extends value undefined`. Asking the object needs no import at
   * all — which is also the project's own rule: methods are the contract
   * between Stuff.
   *
   * ⚠ Those sites used to ask `isCommandGiver || isHasInteractive ||
   * isOrganism` — three mixin PROXIES for this one question, and the
   * third over-reached: `Organism` means *alive*, so every plant read as
   * "someone" in the dark and a beehive (whose colony IS the organism)
   * was excluded from its own contents.
   *
   * ⭐ One of **four** branch predicates — `isAgent` · `isThing` ·
   * `isIdea` · `isPlace` — so no caller anywhere has to import a
   * branch class to ask which branch something is. The fifth branch,
   * `Shadow`, deliberately has none: it is a framework attachment that
   * rides another Stuff rather than a world object anything asks about,
   * and no call site wants it. Lower rungs do NOT get one; four is the
   * whole set, because the branches are the one classification that is
   * total, closed and never changes.
   *
   * @hook Overridden once, by `Agent`. Nothing else should.
   */
  public isAgent(): boolean {
    return false;
  }

  /**
   * Am I matter? — true on the `Thing` branch and nowhere else.
   *
   * @hook Overridden once, by `Thing`. Nothing else should.
   */
  public isThing(): boolean {
    return false;
  }

  /**
   * Am I an abstraction? — true on the `Idea` branch and nowhere else.
   *
   * @hook Overridden once, by `Idea`. Nothing else should.
   */
  public isIdea(): boolean {
    return false;
  }

  /**
   * Am I a place? — true on the `Location` branch and nowhere else.
   *
   * A type predicate (finalize A8): a caller that asked reads `Place`'s
   * surface without a cast.
   *
   * @hook Overridden once, by `Location`. Nothing else should.
   */
  public isPlace(): this is Place {
    return false;
  }

  /**
   * Which branch am I on — `location` · `agent` · `idea` · `thing`. The
   * branches are the one classification that is total, closed and never
   * changes, so this is answered by the four predicates above and nothing
   * else (it replaced `CardRegistry`'s private `subjectKindOf`).
   */
  public stuffKind(): StuffKind {
    if (this.isPlace()) return 'location';
    if (this.isAgent()) return 'agent';
    if (this.isIdea()) return 'idea';
    return 'thing';
  }

  /**
   * Am I a WAY between places — an `Exit`? MQL binds a direction to the
   * exit itself, so the readers of a binding ask this
   * rather than importing the class: `Exit` sits on the locomotion
   * import graph, and a value import of it from the query engine closed
   * a load cycle through containment.
   *
   * @hook Overridden once, by `Exit`. Nothing else should.
   */
  public isExit(): this is Exit {
    return false;
  }

  /**
   * Check if this object has been destroyed.
   *
   * `@Unshadowable`: the destroyed-state read is a framework invariant —
   * any shadow that lied about it would let consumers touch a torn-down
   * Stuff. `@Final`: subclasses overriding this would defeat the same
   * invariant; the loader hook throws `FinalViolationError` at import
   * time on any subclass that redefines it.
   */
  @Final
  @Unshadowable
  public isDestroyed(): boolean {
    return this._isDestroyed;
  }

  /**
   * Destroy this object.
   *
   * Locked down by `@CallSecurity(ApiOnly)` — only callers under
   * `mud/api/` (in practice, `StuffApi.destruct`) may invoke it.
   * `@Unshadowable` because the unregistration path must always run;
   * a shadow that intercepts and skips it would leak the object into
   * the registry forever. `@Final` because subclass overrides would
   * defeat the same invariant — the loader hook throws
   * `FinalViolationError` at import time on any subclass redefinition.
   *
   * Subclass cleanup belongs on the optional `onDestruct()` witness
   * (consulted by `StuffApi.destruct` while the target is still live);
   * refusal logic belongs on `canDestruct()`. This terminal `destroy()`
   * is the unshadowable mark-and-unregister step only.
   */
  @Final
  @Unshadowable
  @CallSecurity(SecurityPolicies.ApiOnly)
  public destroy(): void {
    if (this._isDestroyed) {
      console.warn(`Stuff.destroy(): Object ${this.stuffId} already destroyed`);
      return;
    }

    // Mark as destroyed (prevents double-destroy)
    this._isDestroyed = true;

    // Critical housekeeping - unregister from StuffApi
    // This MUST happen for garbage collection to work properly
    StuffApi.unregister(this);
  }

  /**
   * Terminal `onDestruct` no-op. Exists so subclasses and mixins
   * overriding `onDestruct` can call `super.onDestruct()` without
   * the cast-to-optional-callable dance — the chain is guaranteed
   * to bottom out here. `StuffApi.destruct` invokes the hook via
   * the optional-method dispatcher in `api/stuff.ts`; that path
   * still works (always finds a function on the prototype).
   *
   * Override (not extend with `super`) at any layer that wants
   * cleanup; chain to `super.onDestruct()` from the override so
   * intermediate layers in a mixin chain run too.
   *
   * @hook Invoked by `StuffApi.destruct` (and `forceDestruct`) while
   *   the target is still live, after `canDestruct` passes and before
   *   shadow-detach + `destroy()`. **Witness** — the return value is
   *   ignored (it cannot veto; `canDestruct` is the veto seam). Override
   *   to release resources/listeners and **chain `super.onDestruct()`**
   *   so mixin layers run.
   */
  public onDestruct(): void {}

  /**
   * ⭐⭐ **Out of the story is out of time** (cast-in-winter D7). A thing
   * that left the narrative (its container chain ends in null, not a
   * place) has no clock while it is there; when it comes back,
   * `ContainmentApi.move` shifts every field this class declares
   * `clock: 's'` by the `deltaS` it spent away, and then calls this for
   * the clocks the walk cannot see — a per-entry stamp, a trajectory log,
   * a wake to re-arm.
   *
   * @hook Override for game-time instants held anywhere but a declared
   *   `clock: 's'` field, and **chain `super.rebaseClocks(deltaS)`** so
   *   every mixin layer shifts its own. Never shift a declared field here
   *   (the walk already has).
   */
  public rebaseClocks(_deltaS: number): void {}

  /**
   * ⭐ Shift THIS node's game-time clocks by `deltaS` (signed): every field
   * its class declares `clock: 's'` (a positive stamp only), then the
   * {@link rebaseClocks} hook for the clocks the meta cannot see. The one
   * per-node primitive of *out of the story is out of time* (cast-in-winter
   * D7, `ContainmentLogic`'s walk) and of the night a player's body is
   * billed at its return (sleep D11, `Character`).
   *
   * Gated (found by the finalize audit: moving a cursor IS integration — a
   * negative shift fast-forwards a cask or a crop): the body itself,
   * cast-in-winter's walk, or a person's own night walking what it holds.
   *
   * @internal
   */
  @CallSecurity(SecurityPolicies.AnyOf(
    SecurityPolicies.SelfOnly,
    SecurityPolicies.FromModule('/platform/idea/api/ContainmentLogic#ContainmentLogic'),
    SecurityPolicies.FromModule('/lib/character/Character#Character', { includeSubclasses: true }),
  ))
  public shiftOwnClocks(deltaS: number): void {
    if (deltaS === 0) return;
    const target = this as unknown as Record<string, unknown>;
    const meta = MixinApi.getAllFieldMeta(this.constructor as never) as Record<string, { clock?: unknown }>;
    for (const [field, entry] of Object.entries(meta)) {
      if (entry?.clock !== 's') continue;
      const v = target[field];
      if (typeof v === 'number' && v > 0) target[field] = v + deltaS;
    }
    this.rebaseClocks(deltaS);
  }

  /**
   * ⭐ Shift every clock this thing holds — itself and everything inside it —
   * by `deltaS` (signed), through {@link shiftOwnClocks}: the uniform walk a
   * night uses (sleep D11). World-clock wakes do not move: a body billed a
   * night was just materialized (its wakes are booked afresh) or has just
   * come back into the story (cast-in-winter's walk moved them).
   *
   * @internal
   */
  @CallSecurity(SecurityPolicies.SelfOnly)
  public shiftHeldClocks(deltaS: number): void {
    if (deltaS === 0) return;
    const walk = (node: Stuff, depth: number): void => {
      if (depth > 32) return;
      node.shiftOwnClocks(deltaS);
      if (MixinApi.isContainer(node)) for (const c of node.getContents()) walk(c as unknown as Stuff, depth + 1);
    };
    walk(this, 0);
  }

  /**
   * ⭐ This thing has come back into the story after `awayS` game seconds
   * out of it (cast-in-winter D7) — after the walk has moved its clocks. A
   * person slept there (sleep: an NPC's night off stage).
   *
   * @hook Override to answer a return; chain `super.onReturnedToStory(awayS)`.
   */
  public onReturnedToStory(_awayS: number): void {}

  /**
   * Terminal `onCreate` no-op — the twin of `onDestruct` at the other
   * end of a Stuff's life. Every Stuff is registered, so the hook
   * bottoms out here and nothing composes a marker mixin to get it
   * (`PostRegistrationMixin` retired 2026-10-01; the hook was called
   * `onCreate`). A layer that overrides chains with a plain
   * `await super.onCreate(context)` — no cast-to-optional-callable
   * dance, and no ordering hazard: there is no non-chaining default
   * in the middle of the chain to shadow the layers inside it.
   *
   * The hook receives the caller-supplied `context` from
   * `StuffApi.clone(path, context)` / `StuffApi.create(factory, context)`.
   * Subclasses narrow `context` locally to their concrete type — see
   * `Avatar.AvatarInitContext` — rather than threading a generic through.
   *
   * @hook Invoked once by `StuffApi.create`/`clone` after the instance
   *   is registered (so self-resolving lookups during setup see it),
   *   after the template applier has applied the row's `data` and after
   *   every eager hydration source has completed, inside the synthetic
   *   constructor frame. **Witness** (async allowed) — runs
   *   class-specific async setup; a throw unregisters the half-built
   *   object. Override and **chain `super.onCreate(context)`** so mixin
   *   layers initialize. Default is a no-op.
   */
  public onCreate(_context?: unknown): Promise<void> | void {}

  /**
   * Consent seam for the residency (self-eviction) sweep. The sweep
   * asks each idle object whether it may be culled; the object decides,
   * reading its own knowledge. Default is **cull** (`{ ok: true }`) — a
   * fresh backing class is reclaimable by default and only becomes
   * sticky when its author deliberately vetoes, the correct bias for a
   * leak-plugger. Return `{ ok: false, reason }` to veto.
   *
   * Vetoes layer on the mixin/class that *owns* the relevant
   * relationship, composed via `super.canEvict(context)` — base `Stuff`
   * stays permissive and does not reach into Container/Shadow/Avatar/
   * Exit knowledge. The relational vetoes derive from the R2.x
   * ref-cleanup rules: an object in an owned/symmetric live-ref
   * relationship vetoes while its anchor is alive (see
   * `docs/subsystems/residency.md`).
   *
   * Distinct from `canDestruct`: an object that permits eviction can
   * still `canDestruct`-veto, so the sweep's enforce path tolerates a
   * `DestructError` (logs + continues). The sweep calls this on the
   * **raw** target (via `RAW_TARGET`) so asking never counts as a touch.
   *
   * @hook Invoked by the residency sweep (`ResidencyLogic`) on idle
   *   candidates. **Veto seam** — `{ ok: false, reason }` keeps the
   *   object resident. Override on the owning mixin/class and **chain
   *   `super.canEvict(context)`** so composed layers run. Public and
   *   ungateable (a subclass's `super.canEvict()` is author code).
   */
  public canEvict(context: EvictionContext): VetoResult {
    // Silence unused-param lint at the permissive base; overrides read it.
    void context;
    return { ok: true };
  }

  /**
   * Get a string representation of this object (for debugging).
   */
  public toString(): string {
    return `[Stuff ${this.stuffId}${this._isDestroyed ? ' (destroyed)' : ''}]`;
  }
}

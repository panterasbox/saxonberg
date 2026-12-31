/**
 * VisibleMixin - Adds description properties for visible objects
 *
 * Provides:
 * - shortDescription: string (brief description)
 * - longDescription: string (detailed description)
 * - getShort(): string
 * - getLong(): string
 * - look command for examining objects
 *
 * Usage:
 * ```typescript
 * class MyClass extends VisibleMixin(BaseClass) {
 *   // ...
 * }
 * ```
 */

import { JOLTS, type Jolt } from '../mind/MindFeed';
import type { MixinConstructor, FieldMeta } from '../mixin';
import type { CommandContributions } from '../../api/command';
import { ShadowChangedEvent } from '../events/ShadowChangedEvent';
import {
  SubscriptionApi,
  type SubscribableFieldDescriptor,
} from '../../api/subscription';
import type { Stuff } from '../stuff/Stuff';
import { ILLUSTRATION_SHAPES, type IllustrationShape, type ProseSegment } from '@saxonberg/types';
import {
  Mml,
  type AugmentOpts,
  type MarkupAugmenter,
} from '../../api/mml';
import { PerceptionApi } from '../../api/perception';
import { NounPhrase, REGISTERS, type Register } from './NounPhrase';
import { GrammarApi } from '../../api/grammar';
import { IllustrationApi } from '../../api/illustration';
import type { IllustrationSubject } from '../media/Illustration';
import type { AnyActRefusal } from '../craft/ActPlan';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import type { SenseChannel } from './Perceiver';
import { SENSE_CHANNELS } from './Perceiver';

/**
 * Mixin that adds description properties for visible objects.
 *
 * Visible is pure **target shape** — it owns the description state
 * (`shortDescription` / `longDescription`) and contributes no
 * verbs. The verbs of perception (`look` / `scry`) live
 * on `PerceiverMixin`'s `self` bucket; perceivers issue them, and
 * scope resolution at execution time picks any reachable Visible
 * as a target.
 *
 * The earlier shape — Visible adding `look.yaml` on
 * `environment`/`inventory`/`peers` — granted the verb to the
 * looker's stack *because there happened to be a visible thing
 * nearby*, which inverts the contract: actor capability shouldn't
 * come from a target's existence. Compare a `Throne` contributing
 * `sit` on `environment` — that's correct because `sit` only
 * exists as a verb-against-that-specific-target; `look` is a
 * perceiver-side verb that takes any Visible as a target.
 */
/**
 * Public shape provided by VisibleMixin.
 */
export interface Visible {
  getShortDescription(): string;
  setShortDescription(value: string): void;
  /**
   * ⭐ **Which article this thing's description takes** — the register,
   * the thing 611 shipped rows have been encoding by typing *"a"* or
   * *"the"* into the front of the prose.
   *
   * It lives here, beside the description it qualifies, rather than on
   * the identity rungs the concept belongs to — because **480 of the 611
   * articled rows are things and locations, which have no rung at all.**
   * The rungs constrain it instead, as agreement: `lint:identity` rule 2
   * reads this field to check that an `Extra` is *a* sentry and a
   * nameless `Cast` is *the* collier.
   */
  getRegister(): Register;
  setRegister(value: Register): void;
  getLongDescription(): string;
  setLongDescription(value: string): void;
  /**
   * Bucket-relative media key of the image hung on this thing's node, or
   * `null`. The picture is a visual description, so it rides the same
   * Visible surface as the prose; the client prepends its configured media
   * base URL. ⭐ The row carries nothing (images plan D2): what hangs is the
   * latest hanging among the `illustration` documents that depict this
   * thing's template path — `IllustrationApi.hungKey`. Only this thing's
   * OWN picture — a member never borrows its species' (image-provenance-
   * slate § 9), and a row that `extends:` an illustrated row inherits none,
   * because nothing is on the row. A body with none shows none, and the
   * client names the rung it reads at instead (`OrganismMixin`'s `rung`).
   */
  getIllustration(): string | null;
  /**
   * @hook ⭐ **What a picture of this is drawn FROM** (images plan F2) —
   * its title, the facts the game states of it, an individual's marks and
   * the kind it is a member of; or the refusal of a thing that has no
   * picture of its own to commission (a role, a player). The default draws
   * any described thing from how it looks; a place adds its contents and
   * ways out, a species its body, a named individual its marks. The
   * commission asks this and never asks what the thing is (P11).
   */
  illustrationSubject(): IllustrationSubject | AnyActRefusal;
  /**
   * An image was hung on this thing's node (`previous` was the key before):
   * wakes everyone who sees it, so an approval shows at once. Gated to the
   * illustration logic.
   */
  illustrationHung(previous: string | null): void;
  /**
   * What a portrait of this individual must show (*a notched left ear*,
   * *gray at the muzzle*) — words, authored on the row; empty for nearly
   * everything, which is drawn from its description or its kind.
   */
  getIllustrationMarks(): readonly string[];
  /** Sets the portrait's marks; each is a non-empty word or phrase. */
  setIllustrationMarks(value: readonly string[] | null): void;
  /**
   * The illustration's declared shape — `wide` (16:9), `tall` (4:5) or
   * `square` (1:1). Authored, else the branch default: a place is wide, an
   * agent tall, anything else square. The client never crops to it.
   */
  getIllustrationShape(): IllustrationShape;
  setIllustrationShape(value: IllustrationShape | null): void;
  /**
   * ⭐ **Whether this sight frightens** (mind D9a) — `start · fright ·
   * shock`, or `null` (nearly everything). A property of a SIGHT, read by
   * the acts that already walk `Visible`: arriving in a place, `look`ing
   * at a thing, a hazard springing. A given mind is frightened by one
   * sight at most once a game day (its `frightSeen`).
   */
  getFrightens(): Jolt | null;
  setFrightens(value: Jolt | null): void;
  getShort(): string;
  getLong(): string;
  /**
   * **The long description as `viewer` would read it**, before
   * augmenters run — the per-viewer *base text* seam.
   *
   * The default is viewer-blind (`getLong()`); a mixin overrides this
   * when the paragraph itself differs by who is reading, as
   * `IdentifiableMixin` does (an unidentified item shows its class's
   * generic prose, never the authored paragraph written for the
   * identified thing).
   *
   * This exists because augmenters can only *add* to the base — they
   * are handed the finished string and decorate it. Withholding needs
   * a hand on the base text, and that is exactly one method.
   */
  getLongFor(viewer: Stuff): string;
  /**
   * Long description with every contributing mixin's
   * `markupAugmenters` applied — detail keys wrapped in `<detail>`
   * MML when the host composes Detailed, exit names wrapped in
   * `<exit>` when (future) Exitable contributes, language masks
   * applied when (future) Language contributes, etc. Plain Visible
   * hosts (no contributors) return `getLong()` unchanged.
   *
   * Same affordance-annotated text feeds both the `look` prose
   * composer and the `longDescription` subscription projection, so
   * the terminal scrollback and the inspection card see identical
   * clickable wrappers around the same anchors.
   *
   * `viewer` is threaded through to augmenters that need per-recipient
   * decisions (language gating, spoiler hiding). Augmenters that
   * don't care just ignore it.
   *
   * `opts` is forward-compat per-call options. The senses build
   * uses `opts.filter` to pin a sense-channel allowlist (the four
   * single-sense verbs pass their own channel; `look` passes
   * `['vision']`; `sense` passes the viewer's full sensorium).
   * Default-absent `opts` means each augmenter falls back to its
   * own default (the `senseStripAugmenter` falls back to the
   * viewer's full sensorium — the gestalt rule).
   */
  getMarkupLong(viewer: Stuff, opts?: AugmentOpts): string;
  /**
   * ⭐ {@link getMarkupLong} AND the same lines split by which interface
   * said which (client-surface D1) — one fold, so the terminal's `text` and
   * the card's `segments` cannot diverge: the prose, then one `state`
   * segment per augmenter that appended.
   */
  getSegmentedLong(
    viewer: Stuff,
    opts?: AugmentOpts,
  ): { text: string; segments: ProseSegment[] };
}

export function VisibleMixin<TBase extends MixinConstructor>(Base: TBase) {
  // A named class, returned below — a class expression cannot carry a
  // decorator (`illustrationHung`'s gate).
  class VisibleMixin extends Base {
    // Mixin marker for detection by MixinApi
    static _mixinName = 'VisibleMixin';

    /**
     * Visible is target-shape only — no verb contributions. See the
     * mixin docstring for why `look.yaml` belongs on Perceiver's
     * `self` bucket, not on Visible's target-side buckets.
     */
    static commandContributions: CommandContributions = {
      self: [],
      peers: [],
      environment: [],
    };

    /**
     * Persistent fields declared by this mixin.
     * Used by PersistApi for automatic synchronization.
     */
    static fieldMeta: FieldMeta = {
      shortDescription: { persistent: true, authorable: true },
      register: { persistent: true, authorable: true },
      longDescription: { persistent: true, authorable: true },
      illustrationShape: { persistent: true, authorable: true },
      illustrationMarks: { persistent: true, authorable: true },
      frightens: { persistent: true, authorable: true },
    };

    /**
     * Markup-augmenter contribution. `senseStripAugmenter` reads the
     * per-call filter from `AugmentOpts` and the viewer's sensorium
     * (derived from `BodyPlan.getModalities()`), and drops
     * `<sense channel="X">…</sense>` regions and `<detail sense="X">`
     * wrappings whose channel isn't in `filter ∩ sensorium`.
     *
     * Lives on `VisibleMixin` (not `DetailedMixin`) because `<sense>`
     * regions can appear in any Visible-mixed long, with or without
     * detail authoring. Ordering: VisibleMixin sits above Detailed
     * in the typical composition chain, so the parent-first walker
     * runs `senseStripAugmenter` BEFORE `wrapDetailKeysAugmenter` —
     * strip-then-wrap is correct because wrapping inside a region
     * destined for the strip is wasted work.
     */
    static markupAugmenters: MarkupAugmenter[] = [senseStripAugmenter];

    /**
     * Live-query subscribable fields. Each descriptor's
     * `dependsOnFields` defaults to `[descriptor.name]` (descriptor
     * name = source field name), so the `FieldChangedEvent` fires
     * from `setShortDescription` / `setLongDescription` trigger
     * re-projection automatically. The `ShadowChangedEvent` entries
     * cover a hood, a disguise or any other shadow that overrides visible
     * appearance without firing a field change.
     */
    static subscribableFields: SubscribableFieldDescriptor[] = [
      {
        name: 'shortDescription',
        sense: 'vision',
        read: (stuff) =>
          (stuff as unknown as Visible).getShortDescription(),
        changes: [{ on: ShadowChangedEvent, by: 'target' }],
      },
      {
        // The register is half of the rendered phrase, so a change to it
        // moves every projected name the description feeds — the wire's
        // `displayName` included.
        name: 'register',
        read: (stuff) => (stuff as unknown as Visible).getRegister(),
        changes: [{ on: ShadowChangedEvent, by: 'target' }],
      },
      {
        // `getMarkupLong(viewer)` is the host-level affordance-
        // annotated long description. The substrate's
        // `Mml.augment` static walks every contributing mixin's
        // `static markupAugmenters` and folds them through the raw
        // text — Detailed wraps detail keys in `<detail>` today;
        // future mixins (Exitable's direction auto-link, Language's
        // unknown-tongue masking) plug in via the same slot. Plain
        // Visible hosts contribute nothing and the wrap is a no-op.
        name: 'longDescription',
        sense: 'vision',
        read: (stuff, viewer) =>
          (stuff as unknown as Visible).getMarkupLong(viewer),
        changes: [{ on: ShadowChangedEvent, by: 'target' }],
      },
      {
        // The picture is viewer-perceived appearance like the prose, so
        // it reacts to ShadowChangedEvent too (a disguise shadow
        // can override the portrait). `undefined` when unset → projectFields
        // omits it. ⭐ `{ key, depicts }`, never the key alone (species D18):
        // `depicts` is the node the image hangs on — this thing's row.
        // There is no fallback to a species' picture; a body with none
        // projects none.
        name: 'illustration',
        sense: 'vision',
        read: (stuff) => {
          const key = (stuff as unknown as Visible).getIllustration();
          return key ? { key, depicts: stuff.getTemplatePath() ?? '' } : undefined;
        },
        changes: [{ on: ShadowChangedEvent, by: 'target' }],
      },
      {
        // The declared shape rides beside the picture so the card can
        // reserve the right box before it loads — never a crop.
        name: 'illustrationShape',
        sense: 'vision',
        read: (stuff) => (stuff as unknown as Visible).getIllustrationShape(),
      },
    ];

    /**
     * ⚠ **A STEM, with no article** — `heavy iron door`, not *"a heavy
     * iron door"*. The article is `register`'s job, and a stem that
     * smuggles one in renders *"a a heavy iron door"*.
     * `lint:presentation` clause (a) gates it at build time.
     */
    protected shortDescription: string = '';
    /**
     * Which article the description takes. `indefinite` is the default
     * because 476 of the 611 articled rows are — the common case costs
     * an author nothing.
     */
    protected register: Register = 'indefinite';
    /** Detailed examine text. */
    protected longDescription: string = '';
    /** The authored illustration shape; `null` = the branch default. */
    protected illustrationShape: IllustrationShape | null = null;
    /** What a portrait must show; empty for nearly everything (images F1, folded into Visible). */
    protected illustrationMarks: readonly string[] = [];
    /** Whether this sight frightens (mind D9a); `null` for nearly everything. */
    protected frightens: Jolt | null = null;

    getFrightens(): Jolt | null {
      return this.frightens;
    }

    /** ⚠ Throws on a word outside `start · fright · shock` (P3: a typo is a row error). */
    setFrightens(value: Jolt | null): void {
      if (value !== null && !(JOLTS as readonly string[]).includes(value)) {
        throw new Error(`Visible.setFrightens: '${String(value)}' is not one of ${JOLTS.join(', ')}`);
      }
      this.frightens = value;
    }

    getShortDescription(): string {
      return this.shortDescription;
    }

    setShortDescription(value: string): void {
      this.shortDescription = SubscriptionApi.fireFieldChange(
        this,
        'shortDescription',
        this.shortDescription,
        value,
      );
    }

    getRegister(): Register {
      return this.register;
    }

    /**
     * ⚠ Throws on a value outside the vocabulary rather than silently
     * defaulting — the `Status` precedent for a per-field invariant. A
     * register that quietly falls back to `indefinite` is a row that
     * reads *"a collier"* forever and never says why.
     */
    setRegister(value: Register): void {
      if (!GrammarApi.isRegister(value)) {
        throw new RangeError(
          `register: unknown register '${String(value)}' ` +
            `(expected ${REGISTERS.join(' | ')})`,
        );
      }
      this.register = SubscriptionApi.fireFieldChange(
        this,
        'register',
        this.register,
        value,
      );
    }

    getLongDescription(): string {
      return this.longDescription;
    }

    setLongDescription(value: string): void {
      this.longDescription = SubscriptionApi.fireFieldChange(
        this,
        'longDescription',
        this.longDescription,
        value,
      );
    }

    getIllustration(): string | null {
      const path = (this as unknown as Stuff).getTemplatePath();
      return path ? IllustrationApi.hungKey(path) : null;
    }

    /** @hook See {@link Visible.illustrationSubject}: drawn from how it looks. */
    illustrationSubject(): IllustrationSubject | AnyActRefusal {
      const self = this as unknown as Stuff;
      const description = this.longDescription || this.shortDescription;
      return {
        ok: true,
        title: self.presentationPhrase().bare(),
        facts: description ? { description } : {},
        marks: this.illustrationMarks,
        kind: null,
        own: this.getIllustration(),
      };
    }

    getIllustrationMarks(): readonly string[] {
      return this.illustrationMarks;
    }

    setIllustrationMarks(value: readonly string[] | null): void {
      if (value !== null && (!Array.isArray(value) || value.some((m) => typeof m !== 'string' || m.trim() === ''))) {
        throw new Error(`setIllustrationMarks: marks are a list of words, got ${JSON.stringify(value)}`);
      }
      this.illustrationMarks = Object.freeze((value ?? []).map((m) => m.trim()));
    }

    /** See {@link Visible.illustrationHung}. */
    @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/IllustrationLogic#IllustrationLogic'))
    illustrationHung(previous: string | null): void {
      SubscriptionApi.fireFieldChange(this, 'illustration', previous, this.getIllustration());
    }

    getIllustrationShape(): IllustrationShape {
      if (this.illustrationShape) return this.illustrationShape;
      const self = this as unknown as Stuff;
      if (self.isPlace()) return 'wide';
      if (self.isAgent()) return 'tall';
      return 'square';
    }

    setIllustrationShape(value: IllustrationShape | null): void {
      if (value !== null && !ILLUSTRATION_SHAPES.includes(value)) {
        throw new RangeError(
          `illustrationShape: unknown shape '${String(value)}' ` +
            `(expected ${ILLUSTRATION_SHAPES.join(' | ')})`,
        );
      }
      this.illustrationShape = SubscriptionApi.fireFieldChange(
        this,
        'illustrationShape',
        this.illustrationShape,
        value,
      );
    }

    /**
     * Get the short description with fallback.
     */
    getShort(): string {
      return this.shortDescription || 'You see nothing special.';
    }

    /**
     * Get the long description with fallback to short, then default.
     */
    getLong(): string {
      if (this.longDescription) return this.longDescription;
      // ⚠ RENDER the short description, never hand back the raw field.
      // It is a stem now, so returning it printed "brass altimeter" into
      // the body of a `look` where the player had always read "a brass
      // altimeter". Caught by the live drive's transcript diff, which is
      // the only instrument that could see it — the golden reads YAML,
      // and no unit test asserts this fallback.
      if (this.shortDescription) {
        return GrammarApi.phrase(this.shortDescription, this.register).render();
      }
      return 'You see nothing special.';
    }

    /**
     * Viewer-blind by default — see the interface docstring. Overridden
     * by mixins whose prose depends on what the reader knows.
     */
    getLongFor(_viewer: Stuff): string {
      return this.getLong();
    }

    /**
     * Affordance-annotated long description — see the interface
     * docstring for the augmenter pipeline contract. Calls
     * `Mml.augment` with the host (`this`), the supplied `viewer`,
     * and the per-call `opts` (the senses build threads
     * `opts.filter` through here for verb-specific sense filtering).
     * Every contributing mixin's augmenters run in
     * parent-first → child-last order.
     */
    getMarkupLong(viewer: Stuff, opts?: AugmentOpts): string {
      return Mml.augment(
        this.getLongFor(viewer),
        this as unknown as Stuff,
        viewer,
        opts,
      );
    }

    getSegmentedLong(
      viewer: Stuff,
      opts?: AugmentOpts,
    ): { text: string; segments: ProseSegment[] } {
      return Mml.augmentSegmented(
        this.getLongFor(viewer),
        this as unknown as Stuff,
        viewer,
        opts,
      );
    }
  }
  return VisibleMixin;
}

/**
 * Sense-strip augmenter — drops `<sense channel="X">…</sense>`
 * regions and `<detail sense="X">` wrappings whose channel isn't in
 * `filter ∩ sensorium`. See `Mml.stripBySense` for the exact strip
 * rules per tag.
 *
 *   - `filter` comes from the per-call `AugmentOpts` (the four
 *     single-sense verbs pass `[channel]`; `look` passes
 *     `['vision']`; `sense` passes the viewer's full sensorium).
 *     Default-absent → fall back to the viewer's full sensorium.
 *   - `sensorium` comes from `PerceptionApi.sensorium(viewer)`
 *     mapped down to its `SenseChannel`-typed organ-key subset
 *     — viewer → Organism → Species → BodyPlan → `getModalities()`
 *     PLUS contributions from active-mixin `_grantsModalities`
 *     (Phase 6). A viewer without that chain has `[]` as their
 *     sensorium, so every `<sense>` region strips and only
 *     untagged prose survives (the right behavior for test
 *     fixtures and the dark-room AC).
 *
 * Untagged prose is always preserved (the rule lives in
 * `Mml.stripBySense` — text nodes outside `<sense>`/`<detail>` are
 * never touched). Exported separately from the mixin class so the
 * function is easy to identify by name in stack traces, mirroring
 * the `wrapDetailKeysAugmenter` pattern in `Detailed.ts`.
 */
// eslint-disable-next-line no-restricted-syntax -- documented exception: a markup-augmenter registered on the sense substrate, exported so it is named in stack traces and unit-testable in isolation. See architecture.md § sanctioned-exception registry.
export function senseStripAugmenter(
  text: string,
  _host: Stuff,
  viewer: Stuff,
  opts?: AugmentOpts,
): string {
  // The augmenter cares about the `SenseChannel`-typed subset of the
  // viewer's sensorium (the five physical channels) — those are the
  // values that can appear inside `<sense channel="X">` regions and
  // `<detail sense="X">` wrappings. ESP modalities are NOT in
  // `SenseChannel`'s union; they ride frame-level `meta.modality`
  // gating, not per-region body MML stripping. Filter the
  // PerceptionApi result down to the physical organ keys here.
  const allModalities = PerceptionApi.sensorium(viewer);
  const physicalSet = new Set<SenseChannel>(SENSE_CHANNELS);
  const sensorium: SenseChannel[] = [];
  for (const m of allModalities) {
    const organ = m.getModality();
    if (physicalSet.has(organ as SenseChannel)) {
      sensorium.push(organ as SenseChannel);
    }
  }
  const filter = opts?.filter ?? sensorium;
  const allowed = new Set<SenseChannel>();
  for (const ch of filter) {
    if (sensorium.includes(ch)) allowed.add(ch);
  }
  return Mml.stripBySense(text, allowed);
}

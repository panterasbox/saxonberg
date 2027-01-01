/**
 * Garment — the concrete row-backing class for **worn things that cover
 * the body**: clothing, and armor as the protective tail of clothing.
 *
 * ⭐ There used to be an `Armor` class beside this one. It is retired:
 * every shipped armor row now names this class, and is
 * byte-identical — and the retired class was asserting something the
 * engine never asked. A breastplate is a garment that happens to stand
 * between a body and a blade, and whether it does is a question about
 * the material and the form — it never asks what class they are.
 *
 * That is `textiles.md`'s headline (*a garment's purpose is
 * which exposure channel it intercepts, not what class it is*) — applied
 * to the one class that was already an exception. Nobody authors *"this
 * is armor"*; they author a material and a form, and the channel follows.
 *
 * Composition:
 * - `WearableMixin` (which composes `SlottableMixin`) — occupies body
 *   slots, carries `slotClaims`, derives its insulation (`getClo`).
 * - `DurableMixin` — wear, mending, and the condition bands; `salvage` and
 *   `repair` works on them. A durable good, NOT a crafting tool.
 * - `CraftedMixin` (which composes `GradedMixin`) — the as-made grade
 *   and the maker's mark, so a garment can be a recipe output and a
 *   store-bought one simply has an empty mark.
 * - `DetailedMixin` — the parts a viewer can examine, and the surface a
 *   maker's authored prose rides on.
 * - `DyedMixin` — the dye application stack and its fastness, so a
 *   garment can be colored, washed, and faded. Undyed is the sparse
 *   default (an empty stack), so this costs a shipped row nothing.
 * - ⭐ `PlacingMixin` over `ContainerMixin` (size and carrying D26/D27;
 *   W9, D-W9-13) — a garment OFFERS regions: a pocket is a named region
 *   (`left pocket`, `{member: /platform/placements/in, mouth,
 *   volumeM3}`), and a belt or a bandolier offers `from` along its worn
 *   length. ⭐⭐ *An enclosing relation is containment; a supporting or
 *   hanging relation is a pair* (owner, 2026-11-13): a key put in a pocket
 *   is the GARMENT's contents, its pair `(coat, left pocket)`; a pouch hung
 *   from a belt lives in the wearer's contents with the pair `(belt,
 *   from)` — the ham on the hook, worn. A garment has no inside of its own
 *   (`hasInterior() === false`): its insides are the pockets its row
 *   names, and the class default is `[]` — a shirt with no pockets offers
 *   nothing and holds nothing.
 *
 * Variety stays content + composition, never subclassing: *type* is
 * `slotClaims` + description; *added behavior* is a mixin layered on
 * (`DisguiseGarment` is the one shipped example, and it inherits all of
 * the above for free).
 *
 * Seeded as content (e.g. `/goods/clothing/thing/white-coat`) with
 * `data.slotClaims: { /nature/idea/species/BodyPlan/biped: [torso] }`,
 * `_materialPath`, `constructionForm`, `gradeBand` and `mass`.
 */

import Good from '../../../lib/stuff/Good';
import { ConstructedMixin } from '../../../lib/material/Constructed';
import { DurableMixin } from '../../../lib/material/Durable';
import { CraftedMixin } from '../../../lib/craft/Crafted';
import { DyedMixin } from '../../../lib/material/Dyed';
import { SlottableMixin } from '../../../lib/slot/Slottable';
import { WearableMixin } from '../../../lib/slot/Wearable';
import { AssembledMixin } from '../../../lib/craft/Assembled';
import { SoilableMixin } from '../../../lib/cleanliness/Soilable';
import type { WashCleanser, WashOutcome, WashSpec } from '../../../lib/cleanliness/Soilable';
import { TearableMixin, type TearOutcome } from '../../../lib/material/Tearable';
import { ContainmentApi } from '../../../api/containment';
import type Material from '../../../lib/material/Material';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { WorldClockApi } from '../../../api/worldclock';
import { BiomeApi } from '../../../api/biome';
import { CelestialApi } from '../../../api/celestial';
import { Quantity } from '../../../lib/quantity';
import { TemplatePaths } from '../../../lib/paths';
import type { FieldMeta } from '../../../lib/mixin';
import type { DirtKindDescriptor } from '../../../lib/cleanliness/DirtKind';
import type { WashPolicy, WashSubject } from '../../../lib/cleanliness/WashPolicy';
import { DirtKinds } from '../../../lib/cleanliness/DirtKind';
import { PlacingMixin } from '../../../lib/spatial/Placing';
import { ContainerMixin } from '../../../lib/spatial/Container';
import { SIZE_DEFAULTS } from '../../../lib/spatial/Dimensions';
import { Creature } from '../../../lib/creature/Creature';
import { MaterialApi } from '../../../api/material';

// ⭐ Soilable OUTERMOST (cleanliness D3, D9): every garment may carry dirt by
// kind and be washed — a shirt, an apron, a pair of gloves. Parts or one
// piece beneath (repair D4): a welted boot is two uppers and two soles a
// cobbler re-soles; a shirt is one piece. One class.
// ⭐ Tearable: an old shirt tears into rags — the mill's raw
// stuff — mass for mass, and not while somebody is wearing it.
// ⭐ Placing (size and carrying D26): pockets and a hanging length are
// regions OF the garment, offered whatever else it is. ⭐ Container just
// inside it — the `Pack` order (W9, D-W9-13): what is in a pocket is the
// garment's contents, and every garment may have a pocket (the row's
// choice), so every garment is a Container with no inside of its own. Both
// sit inside Assembled and Durable (the canonical mixin order, cms D18): the
// assembly's composition rule reports first, and condition is captured over
// the holder it wears on.
// mixin-order: diverges -- keeps the order its look reads in: in the
// canonical order its description lines (markupAugmenters, folded inner to
// outer) would come Constructed, Dyed, Durable, Assembled, Soilable rather
// than Dyed, Constructed, Durable, Assembled, Soilable. The tree has no one
// order for those lines yet; choosing one is the owner's.
const GarmentBase = SoilableMixin(
  AssembledMixin(
    CraftedMixin(
      DurableMixin(
        PlacingMixin(
          ContainerMixin(
            TearableMixin(
              WearableMixin(
                SlottableMixin(
                  ConstructedMixin(
                    DyedMixin(Good),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  ),
);

/** The commons' clean rag a torn garment becomes. */
const RAG_TEMPLATE = '/platform/thing/issued/rag';
/** A rag's mass, kg — the row's. */
const RAG_KG = 0.05;

/**
 * Damage words that are a RUINED garment. ⚠ A fade is only wear, and `shrunk`
 * is hot water taking 3% off the cut — *"it has shrunk a little"*. It counted
 * as a ruin until the before-record of `order wash` showed why not: every hot
 * wash of plain linen came back "ruined", the house paid 20 on a 3 wash, and
 * a customer could wash an apron for an income (controllers-are-io W0, 12c).
 */
const LAUNDRY_RUIN = new Set(['felted', 'rotted', 'burnt', 'bled']);
/** The fabric a hot wash mats protein cloth into (a platform `fabric` document). */
const FELTED = '/platform/fabrics/felted';

/** The water at which wool FELTS — boiling, near enough. */
const FELT_ABOVE_K = 363;

/** The longest gap an airing integrates (a garment forgotten on a line). */
const AIRING_MAX_GAP_S = 10 * 24 * 3600;
/** The daylight walk's step. */
const AIRING_STEP_S = 2 * 3600;
/** The fume's dose per hour at unit share of the air. */
const FUME_DOSE_PER_FRACTION_HOUR = 20;

export default class Garment extends GarmentBase {
  /** ⭐ Cloth: it gives, packs with air and folds (size and carrying D1). */
  static defaultShape = 'flexible';

  /** ⭐ A garment offers nothing until its row names pockets or a hanging length (D26). */
  static override defaultPlacements: readonly string[] = [];

  /**
   * ⭐ Cloth has no inside of its own (W9, D-W9-3): a garment's insides are
   * the pockets its row names. So it offers no region zero, a loose arrival
   * goes to the first pocket that takes it, and a shirt with no pockets
   * holds nothing.
   */
  public override hasInterior(): boolean {
    return false;
  }

  /**
   * ⭐ Worn, a garment's hanging length is its WEARER (size and carrying
   * D27): the body's circumference where it is worn — π × the girth of the
   * envelope (D19) — and a waist a little less than the trunk
   * (`SIZE_DEFAULTS.WAIST_FRACTION`). So a gnome's belt takes fewer pouches
   * than an ogre's, and neither row says how many. Off the body it is its
   * own longest side, as any length is.
   */
  public override hangingLengthM(): number {
    const host = this.getOccupiedHost();
    if (host instanceof Creature) {
      const env = host.envelope('upright', { bare: true });
      if (env !== null) {
        const slots = this.occupiedSlots().get(host) ?? [];
        const atWaist = slots.some((s) => s.split(':')[0] === 'waist');
        return Math.PI * env.width * (atWaist ? SIZE_DEFAULTS.WAIST_FRACTION : 1);
      }
    }
    return super.hangingLengthM();
  }


  // ── airing (cleanliness D21): the sun and the fumes ──

  /**
   * ⭐ How far the sun has YELLOWED this (a protein fiber — wool — in
   * daylight), `0..1`; sulfur fume whitens it back. Read out in words.
   */
  public sunYellow = 0;
  /** Game-seconds of the last airing reconcile; `0` = never. */
  public airingStamp = 0;

  static fieldMeta: FieldMeta = {
    sunYellow: { persistent: true, runtimeState: true },
    airingStamp: { persistent: true, runtimeState: true, clock: 's' },
  };

  /**
   * ⭐ Tear it up for rags: as many clean rags as its cloth
   * weighs, and the garment is gone. Refused while worn.
   */
  public override async tear(_by: Stuff, _page?: number): Promise<TearOutcome> {
    const self = this as unknown as Stuff;
    if (this.getOccupiedHost() !== null) {
      return { ok: false, reason: 'worn', line: `You would have to take ${self.getPresentation()} off first.` };
    }
    const kg = MixinApi.isTangible(self) ? self.getMass().rawValue() : 0;
    const n = Math.max(1, Math.floor(kg / RAG_KG));
    const where = MixinApi.isContainable(self) ? self.getContainer() : null;
    // ⭐ Made FROM the garment: the rags are whoever's the garment was.
    const rags = await StuffApi.clone<Stuff>(RAG_TEMPLATE, undefined, { madeFrom: self });
    if (MixinApi.isStackable(rags)) rags.setQuantity(n);
    if (where !== null && MixinApi.isContainer(where) && MixinApi.isContainable(rags)) {
      ContainmentApi.move(rags, where);
    }
    // The name first: a destroyed thing has none (the drive's "tear undefined").
    const line = `You tear ${self.getPresentation()} into ${n} rag${n === 1 ? '' : 's'}.`;
    StuffApi.destruct(self);
    return { ok: true, line, made: [rags] };
  }

  /**
   * ⭐⭐ What washing does to CLOTH (cleanliness D10) — on top of the dirt
   * the mixin lifts:
   *
   * - **boiling felts wool** — a protein fiber in water at a boil becomes
   *   `felted`, and shrinks hard (`textiles.wash.feltShrink`);
   * - **hot water shrinks** — a fiber garment at or above
   *   `textiles.wash.shrinkAboveK` loses a little of its cut;
   * - **the chemistry eats the fiber** — a cleanser whose material is
   *   corrosive to one of this garment's tags (lye on wool, vitriol on
   *   linen) wears it, and so does a full-strength bleach on cellulose;
   *   sand scratches what its row says it scratches;
   * - **unfast dye bleeds** — what the wash strips goes, in part, onto
   *   whatever else is in the water with it;
   * - and it comes out **wet**.
   *
   * ⚠ Water must reach the fiber for any of it: a garment of rubber or a
   * rubberized cloth carries no `fiber` tag and neither shrinks nor felts
   * (the one wet law, when it lands, decides how wet it comes out).
   */
  /**
   * ⭐ What a laundress sees before it goes in the water (cleanliness
   * D26), at her band — repair's *quote only what you can see*: a hand
   * that reads cloth names the fiber and the stains; an untrained one sees
   * a dirty shirt. Never the consequence: she says what she will do, not
   * what it will do to it.
   */
  /**
   * ⭐ Laundered by a hand at her band (cleanliness D26, B48): her METHOD
   * (`policy.methodFor` what she reads of the cloth) — the heat, the
   * effort, lye or soap from the house — and the cloth decides what that
   * does. A ruin is the hand's deed. The verb words the outcome.
   */
  public async launderBy(
    policy: WashPolicy,
    opts: { hand: Stuff; customer: Stuff; hardnessDgh: number; cleansers: WashCleanser[] },
  ): Promise<{ outcome: WashOutcome; ruined: string[] }> {
    const method = policy.methodFor(this.describeForLaundress(policy).subject);
    const outcome = this.washSite(
      {
        waterK: method.waterK,
        hardnessDgh: opts.hardnessDgh,
        cleansers: opts.cleansers,
        effort: method.effort,
        coWashed: [this as unknown as Stuff],
      },
      '',
    );
    const ruined = outcome.damage.filter((d) => LAUNDRY_RUIN.has(d));
    if (ruined.length > 0 && MixinApi.isPersona(opts.hand)) {
      // The deed is the hand's (AC 19): a ruined thing is on whoever ruined it.
      await opts.hand
        .recordDeed({
          kind: 'deed',
          text: `ruined ${this.getPresentation()} in the wash (${ruined.join(', ')}) for ${opts.customer.getPresentation()}`,
          tags: ['ruined', 'wash'],
        })
        .catch(() => {});
    }
    return { outcome, ruined };
  }

  public describeForLaundress(policy: WashPolicy): {
    said: string;
    subject: WashSubject;
    kinds: string[];
  } {
    const material = this.getMaterial();
    const wool = !!material?.hasTag('protein') && !!material.hasTag('fiber');
    const kinds = this.soilKinds();
    const subject: WashSubject = { wool, blood: kinds.includes(DirtKinds.BLOOD) };
    const name = this.getPresentation();
    if (!policy.readsTheCloth()) {
      return {
        said: `"Your ${name}. ${policy.sayMethod(subject)}."`,
        subject,
        kinds,
      };
    }
    const fiber = material?.getName() ?? 'cloth';
    const dirt = this.describeSoil();
    return {
      said:
        `"${fiber.charAt(0).toUpperCase()}${fiber.slice(1)}` +
        (dirt ? `, and ${dirt}` : ', and not much on it') +
        `. ${policy.sayMethod(subject)}."`,
      subject,
      kinds,
    };
  }

  public override washSite(spec: WashSpec, site: string = ''): WashOutcome {
    const outcome = super.washSite(spec, site);
    const damage = [...outcome.damage];
    const material = this.getMaterial();
    const fiber = material !== null && material.hasTag('fiber');

    // The color first: the bath strips what is not bound, and some of
    // what it strips goes onto what is washed with it.
    const before = this.dyeStrength();
    if (this.launder()) damage.push('faded');
    const lost = before - this.dyeStrength();
    if (lost > 0.01 && spec.coWashed && spec.coWashed.length > 0) {
      const top = this.getDyeStack().slice(-1)[0];
      const share = dial(AppSettingKeys.textilesWashBleedFraction, 0.3);
      for (const other of spec.coWashed) {
        if (other === (this as unknown as Stuff) || !MixinApi.isDyed(other)) continue;
        if (!top) continue;
        other.applyDye({ ...top, strength: Math.min(1, lost * share) });
      }
      damage.push('bled');
    }

    if (fiber) {
      if (material!.hasTag('protein') && spec.waterK >= FELT_ABOVE_K) {
        if (this.getConstructionForm() !== FELTED) {
          void this.setConstructionForm(FELTED).catch((err: unknown) =>
            console.warn('Garment.washSite: felting failed:', err),
          );
          this.shrinkCut(dial(AppSettingKeys.textilesWashFeltShrink, 0.85));
          damage.push('felted');
        }
      } else if (spec.waterK >= dial(AppSettingKeys.textilesWashShrinkAboveK, 333)) {
        this.shrinkCut(dial(AppSettingKeys.textilesWashHotShrink, 0.97));
        damage.push('shrunk');
      }
    }

    // The chemistry on the fiber: what a cleanser's material corrodes is
    // derived from the material row, never authored on the cleanser.
    const rot = dial(AppSettingKeys.textilesWashRotDose, 0.05);
    for (const c of spec.cleansers) {
      const agent = c.materialPath
        ? MaterialApi.materials().peek(c.materialPath)
        : null;
      const eats = (agent && MixinApi.hasAcidity(agent) ? agent.getCorrosiveTo() : []).some(
        (tag) => material?.hasTag(tag) ?? false,
      );
      const bleaches =
        c.row.action === 'oxidizer' && (material?.hasTag('cellulose') ?? false);
      if (eats || bleaches) {
        this.wear(rot, 'corrosion');
        damage.push(eats ? 'burnt' : 'rotted');
      }
      for (const d of c.row.damages) {
        if (d.effect === 'scratches' && material?.hasTag(d.fiberTag)) {
          this.wear(rot, 'edge');
          damage.push('scratched');
        }
      }
    }

    return { ...outcome, damage: [...new Set(damage)] };
  }

  /**
   * ⭐⭐ The bleach ladder, integrated (cleanliness D21) — a garment HUNG
   * somewhere (on a line, a green, a shut room's chair) gets the daylight
   * its place has had since it was last read, and the sulfur fume in the
   * air. Daylight is an oxidizer-slow dose: stains fade, color fades,
   * linen whitens — and wool YELLOWS. Fume is an oxidizer: it whitens
   * wool. Nothing at night, nothing indoors without fume, nothing for a
   * garment somebody is wearing or carrying (it is not hung out).
   *
   * ⚠ The fume share is sampled ONCE per reconcile (the light-strike
   * fidelity rule); the daylight is walked in two-hour steps over the gap,
   * capped at ten days.
   */
  public override async reconcileAiring(): Promise<void> {
    const now = WorldClockApi.getNow().rawValue();
    if (this.airingStamp === 0 || now <= this.airingStamp) {
      this.airingStamp = now;
      return;
    }
    const gapS = Math.min(now - this.airingStamp, AIRING_MAX_GAP_S);
    const startS = now - gapS;
    this.airingStamp = now;
    const room = this.getContainer();
    if (room === null || room.isAgent() || !MixinApi.isContainer(room)) return;

    let dayHours = 0;
    if (BiomeApi.isSkyExposed(room)) {
      for (let t = startS; t < now; t += AIRING_STEP_S) {
        if (await CelestialApi.isDayAt(room, Quantity.of(t, 's'))) {
          dayHours += Math.min(AIRING_STEP_S, now - t) / 3600;
        }
      }
    }
    let fume = 0;
    for (const c of BiomeApi.resolveAtmosphereContentsFor(room)) {
      const m = MaterialApi.materials().peek(c.type);
      if (m?.hasTag('sulfur-fume')) fume += c.amount;
    }
    // ⭐ The sun law is the dye's (`Dyed.sunDose`, decomposition D8).
    const sunDose = this.sunDose(dayHours);
    const fumeDose = Math.min(1, fume * (gapS / 3600) * FUME_DOSE_PER_FRACTION_HOUR);
    if (sunDose <= 0 && fumeDose <= 0) return;

    // Stains and films that answer to an oxidizer fade by the dose.
    for (const kind of this.soilKinds('')) {
      const row = this.dirtKind(kind);
      const answers = this.isSoilSet(kind, '') ? row?.setAnswersTo : row?.answersTo;
      const dose =
        (answers?.includes('oxidizer-slow') ? sunDose : 0) +
        (answers?.includes('oxidizer') ? fumeDose : 0);
      if (dose > 0) this.removeSoil(kind, Math.min(1, dose), '');
    }
    this.bleach(sunDose * 0.5 + fumeDose * 0.5);
    const material = this.getMaterial();
    if (material?.hasTag('protein')) {
      this.sunYellow = Math.max(0, Math.min(1, this.sunYellow + sunDose - fumeDose * 2));
    }
  }

  /** The soil line, and the yellowing the sun has done to wool. */
  public override soilLookLine(viewer: Stuff | null = null): string {
    const soil = super.soilLookLine(viewer);
    const yellow = this.sunYellow >= 0.25 ? 'The sun has yellowed it.' : '';
    return [soil, yellow].filter((l) => l.length > 0).join(' ');
  }

  private dyeStrength(): number {
    return this.getDyeStack().reduce((n, a) => n + a.strength, 0);
  }
}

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


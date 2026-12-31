/**
 * ManualBuildMixin — the **vessel-as-buffer** for a step-by-step craft.
 *
 * A build vessel (the cocktail shaker / mixing glass) accumulates graded
 * contributions across the manual-build verbs (`pour`), records
 * how it was worked (`stir`, as the tool names it), and at the
 * terminal step (`strain`) hands the accumulated buffer to
 * `CraftingApi.mintFromBuild`, which reverse-matches it to a recipe and
 * mints the graded, maker's-marked drink — reusing the **one** quality
 * model (`Grade` + `CraftedMixin.stamp`), never a second.
 *
 * The buffer is the *logical* record of the build. Each contribution is
 * banked here when its pour **completes**; the physical matter is debited
 * straight off the source bottle (to the discard sink, exactly as
 * `CraftingLogic.consumeBulkInputs` does) — so the substrate never has to
 * blend incompatible materials in one bulk slot. Conservation holds at
 * the bookkeeping level: Σ contribution measures = the minted drink's
 * volume; the drained bottles stand whether or not the build is finished.
 *
 * Runtime-only (NOT persisted): a build-in-progress is as ephemeral as
 * an engagement — a reload wakes the shaker empty, mirroring
 * `EngagedMixin`'s transient map. The slot a build-step engagement holds
 * keeps two actors from building in one shaker concurrently.
 *
 * Domain-layer privacy: TypeScript modifiers (the proxy-receiver rule);
 * the inter-Stuff contract is the method surface, never the fields.
 */

import type { CommandContributions } from "../../api/command";
import type { BulkPayload, BulkSlot } from "../bulk/Bulkable";
import type { CompositionEntry } from '../material/Material';
import { Contamination, type PathogenLoads } from '../material/Contaminable';
import type { NestingConstructor } from "../mixin";
import type { MarkupAugmenter } from "../../api/mml";
import type { Stuff } from "../stuff/Stuff";
import { MixinApi } from "../../api/mixin";
import { PerceptionApi } from "../../api/perception";
import { MaterialApi } from "../../api/material";
import { GrammarApi } from "../../api/grammar";
import { BulkableApi } from "../../api/bulk";
import { StuffApi } from "../../api/stuff";
import type { BuildHeat } from "./Recipe";
import { Ingredient } from "./Ingredient";
import { Freshness, type ImpartedMatter } from "../material/Freshness";
import type { Pinch } from "./Pinch";
import type Material from "../material/Material";
import { PourTargetMixin, type PourAnswer, type PourRequest } from "../bulk/PourTarget";
import { Grade } from "./Grade";
import type { Technique, TechniqueSpec } from "./Technique";
import { HeatedMixin, type HeatTaken } from "../fire/Heated";
import { StirTargetMixin, type StirAnswer, type StirRequest } from "./StirTarget";

/** How the build was worked — recorded by `stir` / `muddle`. */
export type BuildMethod = Technique;


/** One banked ingredient: its recipe category, measure, and input grade. */
export interface BuildContribution {
  /**
   * A Material **tag** naming what was contributed (e.g. `gin`), matched
   * against a recipe slot's `category`.
   *
   * ⚠ Optional, and `tags` is the authority: a slot matches against the
   * source Material's full tag set, so a contribution that carries `tags`
   * need not name one. It was once SYNTHESIZED from the material's
   * display name (`getName().toLowerCase()`) or its first keyword, which
   * is the antipattern — a recipe's category vocabulary is authored tags,
   * and words are the command line's. See docs/antipatterns.md
   * § Keywords Where You Mean Identity.
   */
  category?: string;
  /** Volume contributed, in liters (0 for a discrete item contribution). */
  measureL: number;
  /** The source's grade band word, for weakest-link derivation. */
  gradeBand: string;
  /** Contribution kind — absent = `'bulk'` (the bar's, byte-identical);
   * `'item'` = a banked discrete ingredient / workpiece. */
  kind?: 'bulk' | 'item';
  /** Units banked — item contributions only (default 1). */
  count?: number;
  /**
   * ⭐ The kilograms banked — item contributions only: every unit's mass,
   * read when it went in (ceramics re-plan R1-D7). A bulk contribution's
   * mass is derived, `measureL × ρ`, and is never banked.
   */
  massKg?: number;
  /** ⭐ What a food that had set comes to as a pour, L: it melts in the pot (`Ingredient.setLiters`). */
  setL?: number;
  /**
   * ⭐ The contribution's **microbial load** at the moment it was banked.
   *
   * A build buffer is a snapshot — the bottle it was poured from may be
   * drained and the ingredient destructed by the time the mint runs — so
   * the spoilage has to be captured with the matter, or the by-hand route
   * would launder it: pour a spoiled stock into a pot, mint, get a clean
   * dish. Absent ⇒ nothing perishable was banked.
   */
  freshnessLoad?: number;
  /**
   * ⚠ **The silent half, banked with the matter for the same reason.** A
   * pour drains its source and the ingredient is destructed by the time
   * the mint runs, so a contaminated stock poured into a pot would come
   * out of the by-hand route clean — a laundering route the one-shot craft
   * does not have. Absent ⇒ nothing contaminated was banked.
   */
  pathogenLoads?: PathogenLoads;
  /** The source Material's full tag set — item contributions only. A
   * recipe's item slot matches when its category appears here (the same
   * by-tag rule `craftImpl`'s gather matching uses), since a discrete
   * ingredient can't know which of its tags a recipe will ask for. */
  tags?: string[];
  /** The source Material's template path — feeds the terminal mint's
   * derived blend payload (macros in = macros out). */
  materialPath?: string;
  /**
   * The source PIECE's kind (its row), for an item — so "one piece that
   * already is the product" can tell a lump of the clay from a jug made of
   * it (the reclaim, B99).
   */
  templatePath?: string;
  /**
   * ⭐ **What the source was itself made of**, by mass fraction, when it
   * was already a blend — banked with the matter for exactly the reason
   * the loads are (above): the bottle it was poured from may be drained
   * and gone by the time the mint runs.
   *
   * Without it the by-hand route launders the composition the way it
   * would otherwise launder spoilage: flour that knows it is 28 % bran
   * arrives at the trough as plain "flour", and the loaf comes out white
   * however dark the flour was. Absent ⇒ the source was not a blend, and
   * the mint reads its material identity exactly as before.
   */
  makeup?: readonly CompositionEntry[];
  /**
   * What was IN it that no ingredient names (a badly-cut spirit's methanol, a
   * peated malt's smoke, the poison a bad batch had formed), banked for the
   * same reason. Absent ⇒ nothing was.
   */
  imparted?: Readonly<ImpartedMatter>;
  /** The recipes it is the making of, by word (`Ingredient.madeBy`). */
  madeBy?: readonly string[];
  /** What a dish's name calls it (`Ingredient.word`). */
  word?: string;
  /** Where a pour was drawn from: the fat a dish was fried in goes back to it. */
  from?: BulkSlot;
}

/** Public method surface contributed by {@link ManualBuildMixin}. */
export interface Builds {
  /** Bank a completed pour/add into the build buffer. */
  addContribution(contribution: BuildContribution): void;
  /**
   * Bank the host's **own matter** as the build's item contribution —
   * the forming work (`hammer`) is what turns the workpiece itself into
   * a build. **Idempotent per build**: the first call banks, later calls
   * no-op until `clearBuild` (hammering more shapes the metal, it
   * doesn't multiply it) — the once-rule lives here, in the substrate,
   * so no verb (core or authored) can double-bank. Returns true when a
   * contribution was banked; false when one was already banked or the
   * host carries no material to bank.
   */
  bankWorkpiece(): boolean;
  /** Whether any of what is banked is food, and so may be seasoned. */
  hasFoodBanked(): Promise<boolean>;
  /**
   * ⭐ A pinch into a pot still being filled: it goes into the most of what is
   * there, and is no ingredient of its own that would leave the pot matching no
   * recipe.
   */
  takePinch(pinch: Pinch): Promise<void>;
  /** The contributions banked so far (snapshot-safe). */
  getContributions(): readonly BuildContribution[];
  /** Record how the build was worked. */
  setBuildMethod(method: BuildMethod): void;
  /** How the build was worked, or null if not yet stirred/shaken. */
  getBuildMethod(): BuildMethod | null;
  /**
   * ⭐ `stir` (the `StirTargetMixin` protocol): the build worked by the
   * method the VESSEL names (a shaker shakes, a mixing glass stirs), at the
   * vessel's pace, the method recorded at the end. With nothing banked the
   * question goes to what is beneath — the vessel's liquid, if it holds one.
   */
  stirPlanFor(req: StirRequest): Promise<StirAnswer> | StirAnswer;
  /** Summed measure of every contribution, in liters. */
  getBuildVolumeL(): number;
  /** Weakest-link grade across the banked contributions. */
  getBuildGrade(): Grade;
  /** True iff nothing has been banked yet. */
  isBuildEmpty(): boolean;
  /**
   * ⭐ Whether there is anything here to finish: what was banked, or else what
   * the vessel holds, banked now (milk scalded in its pot, dough turned onto a
   * sheet from a pail). A dish already made is not a build.
   */
  readyToFinish(): Promise<boolean>;
  /**
   * Latch the highest heat (K) this build has been worked at — the
   * `heat` step records the reachable heat here; a recipe with
   * `requiresHeatK` above the latch never reverse-matches. Max-latching
   * (a later, cooler heat never lowers it); reset by `clearBuild`.
   */
  noteHeat(kelvin: number): void;
  /** The highest heat (K) this build reached; 0 = never heated. */
  getHeatedToK(): number;
  /**
   * ⭐ Every heat this build was taken to, in order, each with how much was in
   * it by then: a sear, then a simmer.
   */
  getHeats(): readonly BuildHeat[];
  /** Reset the buffer (the terminal step clears it after minting). */
  clearBuild(): void;
}

/** One pour's base time, ms; a good instrument paces it. */
const POUR_MS = 3000;
/** What pouring a measure or adding an ingredient costs, W. */
const POUR_EFFORT_W = 150;
const POUR_EPS = 1e-9;

/** Working a build by its method (`stir`), ms; a good instrument paces it. */
const STIR_MS = 4000;
/** What working a build costs, W. */
const STIR_EFFORT_W = 150;
/** Working a build in the heat (`heat`), ms; a good pot paces it. */
const HEAT_MS = 4000;
/** What working a build in the heat costs, W. */
const HEAT_EFFORT_W = 200;
/** The capabilities a build vessel is paced by. */
const BUILD_KINDS = ["shaker", "mixing-glass", "pot"];

/** ⭐ The vessel's pace: `baseMs` over its best work-rate at `kinds`. */
function pacedMs(vessel: Stuff, baseMs: number, kinds: readonly string[] = BUILD_KINDS): number {
  if (!MixinApi.isTool(vessel)) return baseMs;
  let best: number | null = null;
  for (const kind of kinds) {
    if (!vessel.hasCapability(kind)) continue;
    const rate = vessel.capabilityRate(kind);
    best = best === null ? rate : Math.max(best, rate);
  }
  return Math.round(baseMs / (best ?? 1));
}

/**
 * Whether a pour that took its time still has both ends of it: what is poured and
 * what it goes into, neither gone nor in somebody else's hands. The place one stands
 * in, or its boat is on (a river), is always to hand.
 */
function stillToHand({ by, source }: PourRequest, target: Stuff): boolean {
  if (by.isDestroyed()) return false;
  const about: (Stuff | null)[] = MixinApi.isContainable(by) ? [by.getContainer(), by.getEnclosingPlace()] : [];
  return [source, target].every((s) => !s.isDestroyed() && (about.includes(s) || PerceptionApi.canReach(by, s)));
}

/** ⭐ The working a vessel names — its finishing technique, else stirring (D16). */
function workingOf(vessel: Stuff): BuildMethod {
  if (!MixinApi.isTool(vessel)) return "stirred";
  let best: TechniqueSpec | null = null;
  for (const { technique } of vessel.capabilityTechniques()) {
    if (best === null || (technique.priority ?? 0) > (best.priority ?? 0)) best = technique;
  }
  return best?.name ?? "stirred";
}

export function ManualBuildMixin<TBase extends NestingConstructor>(Base: TBase) {
  // ⭐ A build is taken to the fire (`heat` — `HeatedMixin`, a protocol) and
  // worked by its method (`stir` — the `StirTargetMixin` protocol,
  // matter-model-overlaps D15: the build answers while one is staged, and
  // hands the question to the liquid beneath when none is).
  return class ManualBuildMixin extends StirTargetMixin(
    PourTargetMixin(
      HeatedMixin(Base),
    ),
  ) implements Builds {
    static _mixinName = "ManualBuildMixin";

    /** @hook `heat`: a build is worked in the heat, paced by the pot. */
    public override heatManner(): "work" | "hold" {
      return "work";
    }

    /** @hook `heat`: the step's time and effort. */
    public override heatEffort(): { durationMs: number; effortW: number } {
      return { durationMs: pacedMs(this as unknown as Stuff, HEAT_MS, ["pot"]), effortW: HEAT_EFFORT_W };
    }

    /**
     * @hook ⭐ `heat`: the build LATCHES the hottest heat it took (a recipe's
     * `requiresHeatK` reads it at the finish) — and heat ANNEALS: a hardened
     * piece taken back above the critical temperature loses its temper. That
     * is not a penalty the engine chose; it is why a smith quenches LAST.
     */
    public override takeHeat(heatK: number): HeatTaken {
      const self = this as unknown as Stuff;
      this.noteHeat(heatK);
      const annealed = MixinApi.isTempered(self) && self.getTemper() !== "none";
      if (annealed && MixinApi.isTempered(self)) self.setTemper("none");
      return { heatK, latched: true, annealed };
    }

    /**
     * ⭐ `stir`: the build is worked by the method the VESSEL names (a
     * shaker shakes, a mixing glass stirs), at the vessel's pace, and the
     * method is recorded on it. With no build staged this vessel is only
     * what it holds: the question goes beneath (D15 — a cook pot of liquor
     * is stirred as a liquid, an empty shaker has nothing to stir).
     */
    public override stirPlanFor(req: StirRequest): Promise<StirAnswer> | StirAnswer {
      const self = this as unknown as Stuff;
      if (this.isBuildEmpty()) return super.stirPlanFor(req);
      const method = workingOf(self);
      return {
        ok: true,
        durationMs: pacedMs(self, STIR_MS),
        effortW: STIR_EFFORT_W,
        facts: { kind: "build", method },
        onComplete: () => {
          this.setBuildMethod(method);
          return { ok: true, facts: { kind: "build", method } };
        },
      };
    }

    /**
     * ⭐ `pour` into a build: one serving of what is poured (ceramics re-plan
     * R1-D4) — the material's own `servingKg` at its density, gin 60 ml, dry
     * vermouth 10 ml, bitters 2 ml — so the jigger is the row's and a new spirit
     * needs no code. `--amount` measures instead. A discrete ingredient goes in
     * whole (the cooking `add`).
     *
     * ⭐ Water out of a butt, a bucket or a tap goes in like anything else, at
     * `fair`, the grade the one-shot gives it. Two pours are the plain
     * holder's all the same, and only while nothing is being made: an ungraded
     * liquid into a vessel that holds liquid is a pot of water, and stays one
     * until something goes in with it ({@link takeInBelly}); and a liquid into a
     * batch that is working (a leaven into a dough) is the batch's.
     */
    public async receivePour(req: PourRequest): Promise<PourAnswer> {
      const target = this as unknown as Stuff & Builds;
      const { source } = req;
      const slot = MixinApi.isBulkable(source) ? BulkableApi.slotFor(source, req.sourceVia) : null;
      if (slot !== null) {
        const plain =
          MixinApi.isBulkable(target) &&
          this.isBuildEmpty() &&
          (!MixinApi.isGraded(source) || this.isWorkingBatch());
        return plain ? super.receivePour(req) : this.servingPlan(req, slot);
      }
      if (MixinApi.isBulkable(source)) {
        return { ok: false, reason: "nothing-in-source", facts: { source, target } };
      }
      if (
        MixinApi.isTangible(source) &&
        source.getMaterial() !== null &&
        !MixinApi.isTool(source) &&
        // ⭐ Matter, not mark (farming A4's rule, found again by the dairy
        // drive): a `Provision` is Crafted — it carries a maker. A crafted
        // thing is an ingredient when it is FOOD; a finished tool or good is
        // not.
        (!MixinApi.isCrafted(source) || MixinApi.hasEdibility(source.getMaterial()!))
      ) {
        return this.ingredientPlan(source, req);
      }
      return { ok: false, reason: "not-a-holder", facts: { source, target } };
    }

    /** @hook Whether what the vessel holds is a batch at work (a dough): a vessel one works in answers. */
    protected isWorkingBatch(): boolean {
      return false;
    }

    /** The vessel's own liquid and its substance, when there is any. */
    private async belly(): Promise<Ingredient | null> {
      const self = this as unknown as Stuff;
      const slot = MixinApi.isBulkable(self) ? BulkableApi.slotFor(self, undefined) : null;
      const path = slot?.getMaterialPath() ?? null;
      if (slot === null || path === null || slot.isEmpty()) return null;
      return new Ingredient(self, await StuffApi.singleton<Material>(path), slot);
    }

    /**
     * ⭐ What is already in the vessel is part of what is being made, from the
     * moment something goes in with it: a pot filled at the river is the water of
     * the stew. It goes first, for it was there first.
     */
    private takeInBelly(held: Ingredient | null): void {
      const slot = held?.slot ?? null;
      if (held === null || slot === null || slot.isEmpty() || !this.isBuildEmpty()) return;
      const banked = held.banked();
      const { applied } = BulkableApi.transfer(slot, null, { kind: "all" });
      if (applied > POUR_EPS) this.addContribution({ ...banked, measureL: applied });
    }

    public async readyToFinish(): Promise<boolean> {
      if (!this.isBuildEmpty()) return true;
      const belly = await this.belly();
      if (belly !== null && !belly.blended) this.takeInBelly(belly);
      return !this.isBuildEmpty();
    }

    /** Debit one measure off the bottle at completion, and bank it. */
    private async servingPlan(req: PourRequest, slot: BulkSlot): Promise<PourAnswer> {
      const target = this as unknown as Stuff & Builds;
      const { source } = req;
      // The onComplete is sync, but a Material singleton may need a load first.
      const mpath = slot.getMaterialPath();
      const material = mpath ? await StuffApi.singleton<Material>(mpath) : null;
      const belly = await this.belly();
      // One serving of what is in the bottle, unless the hand measures (a row
      // with no density measures as water). An empty bottle pours nothing.
      const density = material?.getDensity().rawValue() ?? 0;
      const servingL = material
        ? (material.servingKgOf() / (density > 0 ? density : 1000)) * 1000
        : 0;
      const measure = BulkableApi.amountFromOption(req.amount, material, {
        kind: "measure",
        liters: servingL,
        mode: "lenient",
      });
      if (measure === null) return { ok: false, reason: "not-a-measure", facts: { what: req.amount ?? "" } };
      return {
        ok: true,
        durationMs: pacedMs(target, POUR_MS),
        effortW: POUR_EFFORT_W,
        facts: { kind: "serving", source, target },
        onComplete: () => {
          if (!stillToHand(req, target)) return { ok: false, reason: "ingredient-gone", facts: { source, target } };
          // ⚠ Read it BEFORE the draw: a full drain clears the source's payload,
          // and its spoilage, its makeup and its grade all ride the payload.
          const banked = material ? new Ingredient(source, material, slot).banked() : null;
          const result = BulkableApi.transfer(slot, null, measure);
          if (result.applied <= POUR_EPS || banked === null) {
            return { ok: false, reason: "source-empty", facts: { source, target } };
          }
          this.takeInBelly(belly);
          this.addContribution({ ...banked, measureL: result.applied });
          return { ok: true, facts: { kind: "banked", source, target, notes: [] } };
        },
      };
    }

    /**
     * The discrete ingredient, at completion: consumed whole (chattel released
     * by the shipped path) and banked as an item-contribution (category by
     * tags, grade or `fair`, a stack's stack as its count). ⭐ `--amount` measures
     * it as it measures a pour, when that is less than there is: a cup of rice out
     * of the sack, and the sack stays. ⭐ Off a heap it is as many as come to it.
     */
    private async ingredientPlan(ingredient: Stuff, req: PourRequest): Promise<PourAnswer> {
      const target = this as unknown as Stuff & Builds;
      const tangible = MixinApi.isTangible(ingredient) ? ingredient : null;
      const material = tangible?.getMaterial() ?? null;
      const asked = BulkableApi.amountFromOption(req.amount, material, { kind: "all" });
      if (asked === null) return { ok: false, reason: "not-a-measure", facts: { what: req.amount ?? "" } };
      const wantedKg =
        asked.kind === "measure" && material !== null
          ? (asked.liters * (material.getDensity().rawValue() || 1000)) / 1000
          : 0;
      const belly = await this.belly();
      return {
        ok: true,
        durationMs: pacedMs(target, POUR_MS),
        effortW: POUR_EFFORT_W,
        facts: { kind: "ingredient", source: ingredient, target },
        onComplete: async () => {
          if (!material || !stillToHand(req, target)) {
            return { ok: false, reason: "ingredient-gone", facts: { source: ingredient, target } };
          }
          const unitKg = tangible?.getMass().rawValue() ?? 0;
          if (MixinApi.isStackable(ingredient) && wantedKg > 0 && unitKg > 0) {
            const units = Math.max(1, Math.ceil(wantedKg / unitKg - POUR_EPS));
            if (units < ingredient.getQuantity()) {
              const some = await ingredient.split(units);
              this.takeInBelly(belly);
              this.addContribution(new Ingredient(some, material).banked());
              await StuffApi.destruct(some);
              return { ok: true, facts: { kind: "added", source: ingredient, target, notes: [], units } };
            }
          }
          this.takeInBelly(belly);
          const banked = new Ingredient(ingredient, material).banked();
          const out = { ok: true as const, facts: { kind: "added" as const, source: ingredient, target, notes: [] } };
          if (tangible !== null && !MixinApi.isStackable(ingredient) && wantedKg > 0 && wantedKg < unitKg) {
            const share = wantedKg / unitKg;
            this.addContribution({ ...banked, massKg: wantedKg, ...(banked.setL ? { setL: banked.setL * share } : {}) });
            void tangible.lighten(wantedKg).catch((err: unknown) => {
              console.error('ManualBuild: what was poured did not come off the piece', err);
            });
            return out;
          }
          this.addContribution(banked);
          // The words name it, and go first: the destruct is the last thing.
          void StuffApi.destruct(ingredient);
          return out;
        },
      };
    }

    /**
     * ⭐ The build buffer is what `pour` banks into and `stir` works on,
     * so the build vessel is what affords them — the shaker, the mixing
     * glass, the cook pot, and anything else that buffers a
     * step-by-step build. Named once, here, instead of copied onto every
     * instrument row (where the shaker and the mixing glass carried the
     * identical six-verb list and the bar's own stations carried none).
     */
    static markupAugmenters: MarkupAugmenter[] = [bankedAugmenter];

    static commandContributions: CommandContributions = {
      environment: [
        "platform/cmd/bulk/pour.yaml",
        "platform/cmd/crafting/stir.yaml",
      ],
      peers: [
        "platform/cmd/bulk/pour.yaml",
        "platform/cmd/crafting/stir.yaml",
      ],
    };

    /**
     * Runtime-only build buffer. Deliberately absent from
     * `persistentFields` — a build-in-progress doesn't survive a reload,
     * mirroring `EngagedMixin`'s transient slot map.
     */
    private _contributions: BuildContribution[] = [];
    private _method: BuildMethod | null = null;
    private _heats: BuildHeat[] = [];

    addContribution(contribution: BuildContribution): void {
      this._contributions.push({ ...contribution });
    }

    async hasFoodBanked(): Promise<boolean> {
      return (await this._mostFood()) !== null;
    }

    async takePinch(pinch: Pinch): Promise<void> {
      const most = await this._mostFood();
      if (most === null) throw new RangeError('ManualBuild.takePinch: no food is banked here');
      const { index, kg, material } = most;
      const c = this._contributions[index]!;
      this._contributions[index] = {
        ...c,
        ...(c.kind === 'item' ? { massKg: kg + pinch.kg } : { measureL: c.measureL * ((kg + pinch.kg) / kg) }),
        makeup: pinch.recordIn(material, c.makeup, kg),
        freshnessLoad: MaterialApi.blendSpoilageLoads(c.freshnessLoad ?? 0, kg, pinch.load(), pinch.kg),
        pathogenLoads: Contamination.blend(c.pathogenLoads ?? {}, kg, pinch.pathogens(), pinch.kg),
        // ⚠ The pot is nobody's dish yet: its own doses are signed by the cook who finishes it.
        imparted: { ...c.imparted, ...pinch.steeped(c.imparted ?? {}, material.litersIn(kg), kg, '') },
      };
    }

    /** The heaviest food banked. */
    private async _mostFood(): Promise<{ index: number; kg: number; material: Material } | null> {
      let most: { index: number; kg: number; material: Material } | null = null;
      for (const [index, c] of this._contributions.entries()) {
        const material = c.materialPath ? await StuffApi.singleton<Material>(c.materialPath) : null;
        if (material === null || !MixinApi.hasEdibility(material)) continue;
        const kg = c.kind === 'item' ? c.massKg ?? 0 : material.kilogramsIn(c.measureL);
        if (kg > (most?.kg ?? 0)) most = { index, kg, material };
      }
      return most;
    }

    bankWorkpiece(): boolean {
      if (this._contributions.some((c) => c.kind === "item")) return false;
      const host = this as unknown as Stuff;
      if (!MixinApi.isTangible(host)) return false;
      const material = host.getMaterial();
      if (!material) return false;
      this.addContribution({
        // No `category`: `tags` below is the material's authored
        // vocabulary and is what a slot matches on.
        measureL: 0,
        gradeBand: MixinApi.isGraded(host) ? host.getGradeBand() : "fair",
        kind: "item",
        count: 1,
        massKg: host.getMass().rawValue(),
        tags: [...material.getTags()],
        materialPath: material.getTemplatePath() ?? undefined,
        freshnessLoad: MixinApi.isFresh(host) ? host.getMicrobialLoad() : 0,
        pathogenLoads: MixinApi.isContaminable(host)
          ? host.getPathogenLoads()
          : {},
      });
      return true;
    }

    getContributions(): readonly BuildContribution[] {
      return [...this._contributions];
    }

    setBuildMethod(method: BuildMethod): void {
      this._method = method;
    }

    getBuildMethod(): BuildMethod | null {
      return this._method;
    }

    getBuildVolumeL(): number {
      return this._contributions.reduce((sum, c) => sum + c.measureL, 0);
    }

    getBuildGrade(): Grade {
      return Grade.deriveAtFixedControl(
        this._contributions.map((c) => Grade.of(c.gradeBand)),
      );
    }

    isBuildEmpty(): boolean {
      return this._contributions.length === 0;
    }

    noteHeat(kelvin: number): void {
      if (!Number.isFinite(kelvin) || kelvin <= 0) return;
      this._heats.push({ heatK: kelvin, after: this._contributions.length });
    }

    getHeatedToK(): number {
      return Math.max(0, ...this._heats.map((h) => h.heatK));
    }

    getHeats(): readonly BuildHeat[] {
      return [...this._heats];
    }

    clearBuild(): void {
      this._contributions = [];
      this._method = null;
      this._heats = [];
    }
  };
}

/**
 * What has gone in, on the look, in the words a vessel's contents have: *It holds
 * water, onions and red wine.* A workpiece is its own matter and holds nothing.
 */
function bankedAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (!MixinApi.isBuildVessel(host) || host.isBuildEmpty()) return text;
  const words = new Set<string>();
  for (const { word, materialPath } of host.getContributions()) {
    if (!word) continue;
    // What nobody has identified is what it looks like, in a pot as in a flask.
    const material = materialPath ? StuffApi.findByTemplatePath(materialPath) : null;
    words.add((material && MixinApi.isIdentifiable(material) && material.describeFor(viewer)) || word);
  }
  if (words.size === 0) return text;
  return `${text}\n\nIt holds ${GrammarApi.joinList([...words], { serial: false })}.`;
}

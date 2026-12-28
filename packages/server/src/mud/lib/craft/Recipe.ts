/**
 * Recipe — authored crafting knowledge: a transformation from constrained
 * inputs (+ tools) into one output form.
 *
 * NOT a Stuff and NOT a template. A recipe is **authored reference data**
 * with no state, lifecycle, or behavior beyond answering questions about its
 * own fields (the derivation math lives on {@link Grade}). So it follows the
 * `Emote` precedent: a value shape over one `documents` row of
 * `kind: 'recipe'` (`data` = {@link Recipe.toData}), installed by the
 * `generic-objects` content pack at `/generic-objects/recipes/<recipeId>`
 * and loaded by the {@link RecipeCatalogue} singleton (the
 * `SoulCatalogue`↔`Emote` relationship).
 *
 * Storage shape:
 *   - `recipeId` — canonical lookup key. Unique-indexed.
 *   - `keywords` — what the order/serve/mix verbs resolve against.
 *   - `inputSlots` — input constraints ({@link RecipeSlot}): what fills each,
 *     how good, how much, and which are the cook's to choose.
 *   - `toolCapabilities` — required tool capabilities (by kind).
 *   - `outputTemplate` — the **real cloneable** Stuff template to mint (a
 *     glass). The honest boundary: only the recipe-as-knowledge is a
 *     Document; the output *form* is a template.
 *   - `outputMaterial` — an OPTIONAL authored-substance override for a
 *     mixture. Empty (the shipped roster) ⇒ the blend **derives**: the
 *     output slot points at one generic blend base and a per-instance
 *     `BulkPayload` sums identity + macros from the consumed inputs
 *     (macros in = macros out — the fixed-vocabulary rule; per-dish
 *     Material rows are the retired anti-pattern). A transform recipe
 *     ignores it (the input's material flows onto the Tangible).
 *   - `baseGradeBand` — optional floor band.
 */

import { Grade, GRADE_BANDS } from './Grade';
import { ContentError } from '../errors';
import { GrammarApi } from '../../api/grammar';
import { SoilSpecs, type SoilSpec } from '../cleanliness/SoilSpec';
import { DIFFICULTIES } from '../advancement/ActSignature';
import {
  DissolvedAromatics,
} from '../metabolism/DissolvedAromatics';
import { ThermalDose } from '../thermal/ThermalDose';
import type { ActRefusal } from './ActPlan';
import type { BuildContribution } from './ManualBuild';
import type { Ingredient, SlotMatter } from './Ingredient';
import { RecipeSlot, type RecipeInputSlot } from './RecipeSlot';
import { PinchMeasure } from '../material/PinchMeasure';
import type { FieldMeta } from '../mixin';
import type { StoredDocument } from '../document/StoredDocument';
import type { Stuff } from '../stuff/Stuff';
import type { MqlQuantity } from '../../api/mql';

/**
 * How a recipe's output receives its substance — the branch discriminator
 * `CraftingLogic` dispatches its output/consume seams on:
 *
 *   - `'bulk'` (the default) — fill the output's bulk slot with the authored
 *     `outputMaterial` at the summed input volume (the bar's mixture case).
 *   - `'tangible'` — flow the primary matched item input's Material + the
 *     summed consumed mass onto the cloned Tangible (smithing's transform).
 *   - `'edible'` — fill the output's bulk slot with the authored *food*
 *     `outputMaterial` at `outputPortionL` (cooking's plated dish).
 */
export type OutputApplication = 'bulk' | 'tangible' | 'edible';

/**
 * ⭐ **The cooking medium** — what carries the heat into the food, and
 * therefore the ceiling on how hot the food can get however hard the fire
 * roars.
 *
 * There is no method table anywhere: `boil`, `simmer`, `poach`, `fry` and
 * `roast` are not engine words. A recipe declares the medium it works through
 * (a material TAG) and the heat it needs, and the physics decides what is
 * possible: whatever carries the tag sets the ceiling from its own boiling or
 * smoke point. That one pair of tabulated numbers is the whole reason boiling
 * cannot brown and frying can, and a poach in wine or a sand roast is a row.
 * `lint:aromas` refuses a word no material in reach carries.
 *
 * Absent ⇒ dry: the fire reaches the food directly.
 */
const MEDIUM_SHAPE = /^[a-z][a-z0-9-]*$/;

/** A dish's noun: one plain word (`slice`, `cookie`). */
const NOUN_SHAPE = /^[a-z]+$/;

/** Keys that would have a recipe say what its dish tastes like. */
const FLAVOR_KEYS: readonly string[] = [
  'taste', 'tastes', 'smell', 'smells', 'aroma', 'aromas', 'flavor', 'sensations', 'notes',
];

/**
 * ⭐ One stretch of a working at one heat (food-and-drink D25): seared dry,
 * then simmered. Each has its own medium, so its own ceiling on how hot the
 * food can get.
 */
export interface RecipeStage {
  requiresHeatK: number;
  /** Game-seconds held; the dial's when the row names none. */
  holdS: number;
  /** `0` ⇒ no ceiling stated. */
  maxHeatK: number;
  /** `''` ⇒ dry. */
  medium: string;
}

/** Every key a stage may state. */
const STAGE_KEYS: readonly string[] = ['requiresHeatK', 'holdS', 'maxHeatK', 'medium'];

/** A build taken to the heat once: how hot, and how much was in it by then. */
export interface BuildHeat {
  heatK: number;
  /** How many contributions had been banked. */
  after: number;
}

/** One stage as it was worked: what it asked, and what the food got. */
export interface WorkedStage {
  stage: RecipeStage;
  deliveredK: number;
}

/** What a dish is divided into: twelve cookies, eight slices. */
export interface RecipePortions {
  count: number;
  noun: string;
}

/**
 * ⭐ One small pour of a flight (food-and-drink D70): which drink, how much of
 * it, and what it is called on the board. `of` narrows what a drink of one
 * pour is drawn from, where its own row would take any (a pint of any beer).
 */
export interface RecipePour {
  /** The drink's recipe, by path. */
  recipe: string;
  measureL: number;
  /** As the board says it: *a dark ale*. */
  called: string;
  of?: string;
}

/** Every key a pour may state. */
const POUR_KEYS: readonly string[] = ['recipe', 'measureL', 'called', 'of'];

/** One name a cook gave after `with`, and what in reach answers to it. */
export interface ChosenIngredient {
  /** As typed. */
  word: string;
  /** Everything of that name the cook can see. */
  among: readonly Ingredient[];
  /** Those of them this cook may use: not what is on somebody's counter. */
  usable: readonly Ingredient[];
  /** How many or how much of it they said (`3 olives`); absent ⇒ the slot's own measure. */
  quantity?: MqlQuantity['value'];
}

/** One slot to be filled: what it may take, and what the cook named for it. */
export interface SlotFill {
  slot: RecipeSlot;
  asks: readonly string[];
  /** The named things; empty when the cook left it to the recipe. */
  wants: readonly Ingredient[];
  /** ⭐ So many of them, whole, and not the slot's measure: *three olives*. `Infinity` ⇒ all there are. */
  count?: number;
}

/** Why a cook's choices were refused, for the reason's row. */
export type ChoiceRefusal = ActRefusal<
  'nothing-to-choose' | 'none-in-reach' | 'not-taken' | 'takes-fewer',
  Record<string, string | number>
>;

/** How a build sits against a recipe. */
export interface BuildFit {
  /** `max_i |a_i − t_i|` over the required measured slots. */
  d: number;
  /** The slot each contribution filled, in the build's order. */
  slots: readonly RecipeSlot[];
}

/** The proportion dials ({@link Recipe.fit}). */
export interface ProportionDials {
  tolerance: number;
  minScale: number;
}

const EPS = 1e-9;

/** Serving words: lowercase first, one space between words, no stop at the end. */
const SERVED_SHAPE = /^[a-z][^\s]*(?: [^\s]+)*(?<![.!?])$/;

/**
 * A residue output beside the main one (fermentation P11/D12):
 * conservation makes byproducts exist — a crush cannot output only
 * must — and the economy consumes them (pomace and spent grain are
 * feed; pomace distils to grappa). Cloned at resolve and landed in
 * the maker's location; unsold residue stands where it was left (the
 * ambient-burden rule, never a silent vanish).
 */
/**
 * One substance a firing drives off its charge: a Material path and how
 * many litres of it per kilogram consumed.
 */
export interface RecipeVolatile {
  /** The Material template path of what comes off. */
  material: string;
  /** Litres of it per kg of charge consumed. */
  litresPerKg: number;
}

export interface RecipeResidue {
  /** Template path of the residue item. */
  template: string;
  /** Instances minted per resolve (default 1). */
  count?: number;
}

/**
 * The garnish a drink is finished with: a reachable item whose Material
 * carries `category` (an olive, a lime wedge), `count` of them (default
 * 1), moved INTO the glass at the fill — a thing in the drink, not a
 * flourish. Absent ⇒ no garnish.
 */
export interface RecipeGarnish {
  category: string;
  count?: number;
}

/** How a drink takes ice: `cubes` / `crushed` in the glass, or `none`. */
export type RecipeIce = 'cubes' | 'crushed' | 'none';

/**
 * ⭐ **What a preserving act does to the output's water state** — the
 * curing/drying half of the recipe, in the two axes `MoistureMixin` carries.
 *
 * Absolute targets, not deltas, and applied as the STRONGER of what the
 * matter already had: `moisture` takes the lower, `solute` the higher. So
 * salting a cut and then drying it stacks (each act names one axis and
 * leaves the other alone), and re-running a weaker cure never un-cures.
 *
 * Absent ⇒ the working changes nothing about the matter's water, which is
 * every recipe shipped before this one.
 */
export interface RecipeCure {
  /** Target moisture `[0, 1]` — drying. Omitted ⇒ untouched. */
  moisture?: number;
  /** Target solute `[0, 1]` — salting. Omitted ⇒ untouched. */
  solute?: number;
}

export type { RecipeInputSlot };

export class Recipe {
  /**
   * ⭐ **How to FIND a recipe is open; what it takes is level 1.**
   *
   * Not persistence metadata any more (a recipe is not a `Document`) —
   * the static stays because it is the spoiler schema the wiki's
   * composition components read off the class: which fields are how
   * you find it, and which are the recipe.
   *
   *
   * Name, keywords and discipline are how a recipe is looked up at
   * all, and a search index nobody can read indexes nothing. The
   * inputs, the tools, the heat, the difficulty and what comes out are
   * the recipe — the thing a crafter works out, buys, or is taught.
   *
   * Level 1 rather than higher **because looking a recipe up is a
   * legitimate way to learn it**, and a wiki whose crafting pages were
   * blank to ordinary players would just move that traffic to a
   * third-party site nobody here controls. Collapsed by default is the
   * whole intent: the discovery stays available to anyone who wants
   * it, and unspoiled for anyone who does not.
   */
  static fieldMeta: FieldMeta = {
    // ── How you find it ──
    recipeId: { persistent: true },
    name: { persistent: true },
    keywords: { persistent: true },
    discipline: { persistent: true },

    // ── What it actually takes, and yields ──
    inputSlots: { persistent: true, spoiler: 1, spoilerName: 0 },
    toolCapabilities: { persistent: true, spoiler: 1, spoilerName: 0 },
    outputTemplate: { persistent: true, spoiler: 1, spoilerName: 0 },
    outputMaterial: { persistent: true, spoiler: 1, spoilerName: 0 },
    baseGradeBand: { persistent: true, spoiler: 1, spoilerName: 0 },
    requiresHeatK: { persistent: true, spoiler: 1, spoilerName: 0 },
    holdS: { persistent: true, spoiler: 1, spoilerName: 0 },
    maxHeatK: { persistent: true, spoiler: 1, spoilerName: 0 },
    massYield: { persistent: true, spoiler: 1, spoilerName: 0 },
    medium: { persistent: true, spoiler: 1, spoilerName: 0 },
    outputResidue: { persistent: true, spoiler: 1, spoilerName: 0 },
    outputApplication: { persistent: true, spoiler: 1, spoilerName: 0 },
    outputPortionL: { persistent: true, spoiler: 1, spoilerName: 0 },
    outputAppearance: { persistent: true, spoiler: 1, spoilerName: 0 },
    difficulty: { persistent: true, spoiler: 1, spoilerName: 0 },
    garnish: { persistent: true, spoiler: 1, spoilerName: 0 },
    ice: { persistent: true, spoiler: 1, spoilerName: 0 },
    cure: { persistent: true, spoiler: 1, spoilerName: 0 },
    imparts: { persistent: true, spoiler: 1, spoilerName: 0 },
    volatiles: { persistent: true, spoiler: 1, spoilerName: 0 },
    soils: { persistent: true, spoiler: 1, spoilerName: 0 },
    stages: { persistent: true, spoiler: 1, spoilerName: 0 },
    portions: { persistent: true, spoiler: 1, spoilerName: 0 },
    portionNoun: { persistent: true, spoiler: 1, spoilerName: 0 },
    portionKg: { persistent: true, spoiler: 1, spoilerName: 0 },
    pours: { persistent: true, spoiler: 1, spoilerName: 0 },
    pinch: { persistent: true },
    // What the hand that makes it says it does — table talk, not the recipe.
    served: { persistent: true },
    servedHot: { persistent: true },
  };

  /** The document's path (`/generic-objects/recipes/martini`). */
  path: string = '';

  /** Canonical id; unique per kind at the collection level (`{kind, data.recipeId}`). */
  recipeId: string = '';

  /** Display name (e.g. `'Gin Martini'`). */
  name: string = '';

  /** Keywords the order/serve/mix verbs resolve against. */
  keywords: string[] = [];

  /** Input slots, by constraint. */
  inputSlots: RecipeSlot[] = [];

  /** Required tool capabilities. */
  toolCapabilities: string[] = [];

  /** The output template path to clone (a real cloneable Stuff). */
  outputTemplate: string = '';

  /** Optional authored-substance override; empty ⇒ the blend derives. */
  outputMaterial: string = '';

  /** Optional floor band word; empty = no floor. */
  baseGradeBand: string = '';

  /** Minimum reachable heat (K) to resolve; 0 = no heat gate. */
  requiresHeatK: number = 0;

  /**
   * ⭐⭐ **How long the working HOLDS the food at `requiresHeatK`**, in
   * game-seconds — the other half of "hot enough", and what turns a
   * threshold into an act.
   *
   * The kill is a rate: a long hold at a lower heat and a brief moment at
   * a higher one do the same work, and a lazy warm-through barely over the
   * line does neither however long you leave it. Authoring the pair
   * `(requiresHeatK, holdS)` is what makes a sear, a simmer and a
   * warm-through three different recipes rather than one boolean.
   *
   * ⭐ **Absent (`0`) means "the working was as long as it needed"** —
   * byte-identical to the behaviour before holds existed, which is what
   * keeps every recipe already in the world cooking exactly as it did. A
   * number is a claim that the hold was NOT sufficient, and is therefore
   * always a deliberate authoring act.
   */
  holdS: number = 0;

  /**
   * ⭐⭐ **The heat this working must NOT exceed** (K) — the other end of
   * `requiresHeatK`, and the reason a too-fierce fire is a mistake you
   * can make rather than a decline you are protected from.
   *
   * A working over its ceiling still MINTS (never a decline: the bread
   * came out, it just came out black); the output is stamped past the
   * scorched band and its Grade is written down. The ceiling also governs
   * the object after the mint — a loaf sitting in an oven hotter than its
   * recipe allows keeps accruing scorch.
   *
   * ⭐ **Sentinel `0` = the working states no ceiling**, and the default
   * char point applies. ⚠ A ceiling below `requiresHeatK` is an authoring
   * error and is rejected at load — a recipe that cannot be cooked hot
   * enough without burning is not a recipe.
   */
  maxHeatK: number = 0;

  /**
   * ⭐⭐ **What fraction of the charge's summed mass comes out** — the
   * conservation knob for a firing that MELTS rather than transforms.
   *
   * An item-fed BULK output reads it too (pounded salt, crushed ice): what
   * lands in the vessel weighs this share of what the items weighed, so the
   * portion field is not a guess at how big the crust was.
   *
   * `0` (the stored default) = unauthored, and the firing mints the
   * output at its template's own authored mass, byte-identical to every
   * recipe before this one (`burn-lime` and the rest are untouched). A
   * value in `(0, 1]` is a claim that the output's mass is the consumed
   * charge's summed mass × this ÷ batches — so a glass batch yields ~72%
   * of what went in (the gall and the gases are the rest) and a cullet
   * remelt yields 1.0 (nothing is lost but the campaign's pot-iron). It
   * exists because a remelt that minted an authored mass from any lump
   * would counterfeit glass.
   */
  massYield: number = 0;

  /**
   * The heat-carrying medium (`water` / `fat`); empty ⇒ dry. See
   * the medium tag — it does two things, and only two: the recipe
   * must actually HAVE an input carrying the medium's tag (no water, no
   * boiling), and the medium's own phase ceiling caps the effective heat.
   */
  medium: string = '';
  /** The residue output beside the main one, or null (P11). */
  outputResidue: RecipeResidue | null = null;

  /**
   * ⭐⭐ **What a FIRING drives off the charge** — bulk matter per kg of
   * what is consumed, in litres.
   *
   * Destructive distillation is the mechanism: cook a charge in a closed
   * chamber and what leaves is as valuable as what stays. Wood gives tar;
   * coal gives tar AND a gas; the solid that remains is the
   * `outputTemplate`.
   *
   * ⚠ Not a second `outputTemplate` and not an `outputResidue[]`: it
   * mints nothing. The firing hands the litres to the CHAMBER and the
   * chamber routes them — to a condenser seated on it, or into the air
   * of the room, which is why a retort fired with no condenser makes the
   * room smell of tar and poisons whoever stays.
   *
   * ⭐ Why the recipe and not the material: a `Material` row saying what
   * burning it gives off would put a trade's good's path on a commons
   * row, and a table on the retort would mean a second feedstock edits
   * the retort instead of adding a recipe. The firing row is the one
   * place that already knows this charge's chemistry.
   */
  volatiles: RecipeVolatile[] = [];

  /**
   * ⭐ What making this DIRTIES (cleanliness D6) — grease on the renderer's
   * hands and apron, flour on the baker's floor. Landed on the maker by
   * the craft mint, the one choke every make passes. `[]` = a clean make.
   */
  soils: SoilSpec[] = [];

  /**
   * ⭐⭐ **Worked in stretches** (D25): sear the meat dry, then add the water and
   * simmer it. In place of the single `requiresHeatK · holdS · maxHeatK ·
   * medium`, which then read as the LAST stretch's: the heat the dish came to
   * the table from, and the one it goes on cooking against.
   */
  stages: RecipeStage[] = [];

  /** How many portions one making is ({@link getPortions}); `0` ⇒ the row says nothing. */
  portions: number = 0;

  /** What one portion is called. */
  portionNoun: string = '';

  /**
   * What one sitting takes of a served dish, in kilograms; `0` ⇒ the ordinary
   * portion. A dish of olives is not a bowl of stew.
   */
  portionKg: number = 0;

  /**
   * ⭐ Small pours of other drinks, in place of ingredients ({@link RecipePour}):
   * each is made as its own recipe makes it, into a glass of `outputTemplate`,
   * and they come together on the one tool this row names.
   */
  pours: RecipePour[] = [];

  /** The share of a whole making this one is: less than `1` only for a small pour ({@link asPour}). */
  private share = 1;

  /** What `season` takes of it, for a dish other dishes are seasoned with; null ⇒ it is nobody's seasoning. */
  pinch: PinchMeasure | null = null;

  /** Output-application kind word; empty = `'bulk'` (the bar's default). */
  outputApplication: string = '';

  /** Edible portion volume in litres (`'edible'` outputs only). */
  outputPortionL: number = 0;

  /**
   * Appearance prose for a **derived** mixture blend ("a thick brown
   * stew…") — carried on the recipe (inherently per-dish content)
   * instead of a per-dish Material row (the retired anti-pattern). Used
   * only when `outputMaterial` is empty (the derived default); empty ⇒
   * the generic blend material's own appearance shows.
   */
  outputAppearance: string = '';

  /**
   * ⭐⭐ **Aroma compounds the WORKING puts into its output**, mg/L — the
   * kiln's smoke, the smokehouse's, anything a process adds that is not
   * a function of what went in.
   *
   * ⭐ Why it is on the recipe and not on the fuel. The honest model
   * would read the flame: a turf fire leaves phenols and a wood fire
   * does not. But `BurnerMixin`'s fuel is a bare `%` reserve and
   * `reachableHeatForImpl` returns a temperature, never a source —
   * **nothing in the engine knows what a kiln is burning.** So the
   * authored shape the substrate allows is a recipe that takes the turf
   * as an item slot and declares what the turf does, which keeps the
   * fact derivable by the player (the turf is consumed in front of them)
   * while leaving the fuel-aware burner to the fire/energy slate.
   *
   * ⚠ Two fires in the fiction, one in the model: the kiln's reserve
   * still supplies the heat. Recorded rather than hidden.
   *
   * Validated against the closed aroma vocabulary at `fromData` — an
   * unknown word throws rather than failing closed and silent, which is
   * what an unvalidated aroma would do (the matter would simply never
   * smell of anything and nothing would say why).
   */
  imparts: { type: string; amount: number }[] = [];

  /**
   * Authored ladder placement — a `Difficulty` word the craft-resolve
   * `ActSignature` records. Empty ⇒ no advancement row (bar rows stay
   * unrecorded exactly as today).
   */
  difficulty: string = '';

  /** The Discipline id the deed records against; empty ⇒ no advancement. */
  discipline: string = '';

  /** The garnish (an item by category, moved into the glass); null ⇒ none. */
  garnish: RecipeGarnish | null = null;

  /** Ice in the glass at the fill (`none` — the stored default — ⇒ no ice). */
  ice: RecipeIce = 'none';

  /** What the working does to the output's water state; null ⇒ nothing. */
  cure: RecipeCure | null = null;

  /**
   * ⭐ **The serving words** — what the hand that makes this to order is
   * said to do, as the phrase after its name: `pours you a coffee`. An
   * `order` whose maker is called reads *The barista pours you a coffee.
   * That's ⊙2.* (owner ruling, 2026-12-12: the verb had no honest source
   * anywhere else, so the row authors it).
   *
   * Empty (the stored default, every cocktail) ⇒ the order keeps its
   * shipped line, *a martini is set down in front of you*. A lowercase
   * verb phrase with no closing stop; anything else is refused at READ.
   */
  served: string = '';

  /**
   * ⭐ Whether the dish is served hot, for a row that disagrees with
   * {@link isServedHot}'s own answer: a custard is cooked and eaten cold, a
   * coffee is drawn from an urn and drunk hot. `null` when the row is silent.
   */
  servedHot: boolean | null = null;

  /**
   * Whether this is a dish that should come hot, so that it can be scalding
   * or gone stone cold. A plate worked over a fire is, unless the row says
   * otherwise; anything else is only if it says so.
   */
  public isServedHot(): boolean {
    return this.servedHot ?? (this.outputApplication === 'edible' && this.requiresHeatK > 0);
  }

  /**
   * Hydrate from a `kind: 'recipe'` document. Validates what the retired
   * `RecipeSeeder` validated — a non-empty `inputSlots` and a string
   * `outputTemplate` — so a malformed pack file fails at `read`.
   */



  static fromDocument(doc: StoredDocument): Recipe {
    return Recipe.fromData(doc.getData(), doc.getPath());
  }

  /** The same validation over a bare `data` object (the pack reader's use). */
  /**
   * Parse and validate `imparts:` — a list of `{type, amount}` over the
   * closed aroma vocabulary. Absent ⇒ `[]`, which is every shipped row.
   *
   * ⚠ Both checks throw rather than dropping the entry. An unknown aroma
   * word and a non-positive amount each fail CLOSED AND SILENT if
   * tolerated: the output simply never smells of anything, and no reading
   * anywhere says why. A pack that misspells `smoke` should not install.
   */
  private static impartsFrom(
    value: unknown,
    recipeId: string,
  ): { type: string; amount: number }[] {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) {
      throw new Error(`Recipe '${recipeId}': 'imparts' must be a list`);
    }
    const out: { type: string; amount: number }[] = [];
    for (const raw of value) {
      if (typeof raw !== 'object' || raw === null) {
        throw new Error(
          `Recipe '${recipeId}': each 'imparts' entry must be a mapping ` +
            `with 'type' and 'amount'`,
        );
      }
      const entry = raw as { type?: unknown; amount?: unknown };
      const type = typeof entry.type === 'string' ? entry.type : '';
      const amount = typeof entry.amount === 'number' ? entry.amount : NaN;
      // Whether a document is at the path is `lint:aromas`' to check: this runs at install, sync.
      if (!DissolvedAromatics.isAromaPath(type)) {
        throw new Error(
          `Recipe '${recipeId}': 'imparts' names '${type}', which is not an aroma path.`,
        );
      }
      if (!(amount > 0)) {
        throw new Error(
          `Recipe '${recipeId}': 'imparts' entry '${type}' needs a ` +
            `positive 'amount' (mg/L); got ${String(entry.amount)}.`,
        );
      }
      out.push({ type, amount });
    }
    return out;
  }

  static fromData(data: Record<string, unknown>, path: string): Recipe {
    // ⭐ The recipe's word is its path's LEAF — the path is its only name.
    const recipeId = path.slice(path.lastIndexOf('/') + 1);
    if (recipeId.length === 0) {
      throw new Error(`Recipe: document at '${path}' has no leaf to be its word`);
    }
    for (const key of Object.keys(data)) {
      if (FLAVOR_KEYS.includes(key)) {
        throw new ContentError(path, key, 'a recipe never says what its dish tastes like: what goes in does, and the heat');
      }
      if (!(key in Recipe.fieldMeta)) {
        throw new ContentError(path, key, `a recipe has no '${key}' key (${Object.keys(Recipe.fieldMeta).join(', ')})`);
      }
    }
    const pours = Recipe.poursFrom(data, path);
    const slots: unknown = pours.length > 0 ? [] : data.inputSlots;
    if (!Array.isArray(slots) || (slots.length === 0 && pours.length === 0)) {
      throw new Error(`Recipe '${recipeId}' needs a non-empty 'inputSlots'`);
    }
    if (typeof data.outputTemplate !== 'string' || !data.outputTemplate) {
      throw new Error(`Recipe '${recipeId}' missing 'outputTemplate'`);
    }
    const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : d);
    const num = (v: unknown): number => (typeof v === 'number' ? v : 0);
    const list = (v: unknown): string[] =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    const r = new Recipe();
    r.path = path;
    r.recipeId = recipeId;
    r.name = str(data.name, recipeId);
    r.keywords = list(data.keywords).map((k) => k.toLowerCase());
    r.pours = pours;
    r.inputSlots = slots.map((raw, i) => new RecipeSlot(raw, path, `inputSlots[${i}]`));
    r.toolCapabilities = list(data.toolCapabilities);
    r.outputTemplate = data.outputTemplate;
    r.outputMaterial = str(data.outputMaterial);
    r.baseGradeBand = str(data.baseGradeBand);
    // ⭐ A band that is not a band is a CONTENT error (failure-model D6):
    // refused here — at install and at a save — rather than thrown as a
    // RangeError on a player's first craft.
    if (r.baseGradeBand !== '' && !Grade.isBand(r.baseGradeBand)) {
      throw new ContentError(path, 'baseGradeBand', `'${r.baseGradeBand}' is not a grade band (${GRADE_BANDS.join(', ')})`);
    }
    r.stages = Recipe.stagesFrom(data, path);
    // ⭐ A staged dish reads as its last stretch everywhere one heat is asked for.
    const heat: { [K in keyof RecipeStage]?: unknown } = r.stages.at(-1) ?? data;
    r.requiresHeatK = num(heat.requiresHeatK);
    r.holdS = num(heat.holdS);
    r.maxHeatK = num(heat.maxHeatK);
    if (r.maxHeatK < 0) {
      throw new Error(
        `Recipe '${r.recipeId}': 'maxHeatK' must not be negative`,
      );
    }
    if (r.maxHeatK > 0 && r.maxHeatK < r.requiresHeatK) {
      throw new Error(
        `Recipe '${r.recipeId}': 'maxHeatK' (${r.maxHeatK}) is below ` +
          `'requiresHeatK' (${r.requiresHeatK}) — a working that cannot ` +
          `be cooked hot enough without burning is not a recipe`,
      );
    }
    r.massYield = num(data.massYield);
    if (r.massYield < 0 || r.massYield > 1) {
      throw new Error(
        `Recipe '${r.recipeId}': 'massYield' must be in [0, 1] ` +
          `(0 = unauthored, mint at the template mass)`,
      );
    }
    r.medium = Recipe.mediumFrom(heat.medium, r.recipeId);
    r.outputApplication = str(data.outputApplication);
    r.outputPortionL = num(data.outputPortionL);
    r.outputAppearance = str(data.outputAppearance);
    r.difficulty = str(data.difficulty);
    // ⚠ A difficulty word outside the vocabulary used to be credited as
    // `easy` by `recordCraftEvidence`, silently — eighteen rows shipped
    // saying `moderate` or `simple` and were recorded as the easiest rung
    // there is. A misspelt ladder placement fails the pack at READ now.
    if (r.difficulty && !DIFFICULTIES.includes(r.difficulty as never)) {
      throw new Error(
        `Recipe '${r.recipeId}': 'difficulty' is ` +
          `'${r.difficulty}', which is not a difficulty ` +
          `(${DIFFICULTIES.join(' · ')}).`,
      );
    }
    r.discipline = str(data.discipline);
    r.garnish = Recipe.garnishFrom(data.garnish, r.recipeId);
    r.ice = Recipe.iceFrom(data.ice, r.recipeId);
    r.outputResidue = Recipe.residueFrom(data.outputResidue, r.recipeId);
    r.cure = Recipe.cureFrom(data.cure, r.recipeId);
    r.served = Recipe.servedFrom(data.served, path);
    if (data.servedHot !== undefined) {
      if (typeof data.servedHot !== 'boolean') throw new ContentError(path, 'servedHot', 'is true or false');
      r.servedHot = data.servedHot;
    }
    r.imparts = Recipe.impartsFrom(data.imparts, r.recipeId);
    r.volatiles = Recipe.volatilesFrom(data.volatiles, r.recipeId);
    r.soils = [...new SoilSpecs(data.soils, `Recipe '${r.recipeId}'`).entries];
    r.portionsFrom(data);
    r.pinch = Recipe.pinchFrom(data.pinch, path);
    return r;
  }

  /** `portions` + `portionNoun` + `portionKg`, checked against what the recipe makes. */
  private portionsFrom(data: Record<string, unknown>): void {
    const fail = (key: string, why: string): never => {
      throw new ContentError(this.path, key, why);
    };
    const { portions, portionNoun, portionKg } = data;
    if (portions !== undefined || portionNoun !== undefined) {
      if (typeof portions !== 'number' || !Number.isInteger(portions) || portions < 2) {
        fail('portions', 'is how many it comes to: a whole number, two or more');
      }
      if (typeof portionNoun !== 'string' || !NOUN_SHAPE.test(portionNoun)) {
        fail('portionNoun', 'is what one portion is called, one lowercase word (slice)');
      }
      if (this.getOutputApplication() !== 'tangible') {
        fail('portions', 'divides a thing you can hold — a served dish says `portionKg`');
      }
      this.portions = portions as number;
      this.portionNoun = portionNoun as string;
    }
    if (portionKg !== undefined) {
      if (typeof portionKg !== 'number' || !(portionKg > 0)) fail('portionKg', 'is what one sitting takes, in kilograms');
      if (this.getOutputApplication() !== 'edible') {
        fail('portionKg', 'is a served dish\'s — a thing you can hold says `portions`');
      }
      this.portionKg = portionKg as number;
    }
  }

  /** The `pours` list, or `[]` for a recipe with ingredients of its own. */
  private static poursFrom(data: Record<string, unknown>, path: string): RecipePour[] {
    const { pours, inputSlots, toolCapabilities } = data;
    if (pours === undefined || pours === null) return [];
    if (!Array.isArray(pours) || pours.length < 2) {
      throw new ContentError(path, 'pours', 'lists two small drinks or more');
    }
    if (inputSlots !== undefined) {
      throw new ContentError(path, 'inputSlots', 'and `pours` both say what goes in — a flight is its drinks');
    }
    if (!Array.isArray(toolCapabilities) || toolCapabilities.length !== 1) {
      throw new ContentError(path, 'toolCapabilities', 'names the one thing the glasses come on');
    }
    return pours.map((raw, i): RecipePour => {
      const at = `pours[${i}]`;
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new ContentError(path, at, 'is not a mapping');
      for (const key of Object.keys(raw)) {
        if (!POUR_KEYS.includes(key)) throw new ContentError(path, `${at}.${key}`, `a pour has no '${key}' key (${POUR_KEYS.join(', ')})`);
      }
      const { recipe, measureL, called, of } = raw as Partial<Record<keyof RecipePour, unknown>>;
      if (typeof recipe !== 'string' || !recipe.startsWith('/')) throw new ContentError(path, `${at}.recipe`, 'is the drink\'s recipe, by path');
      if (typeof measureL !== 'number' || !(measureL > 0)) throw new ContentError(path, `${at}.measureL`, 'is how much of it, in liters');
      if (typeof called !== 'string' || GrammarApi.withoutArticle(called) === called) {
        throw new ContentError(path, `${at}.called`, 'is what the board says it is, with its article (a dark ale)');
      }
      if (of !== undefined && (typeof of !== 'string' || of === '')) throw new ContentError(path, `${at}.of`, 'is the material tag it is poured from');
      return { recipe, measureL, called, ...(of !== undefined ? { of } : {}) };
    });
  }

  /** `pinch`, in a material row's own words ({@link PinchMeasure}). */
  private static pinchFrom(value: unknown, path: string): PinchMeasure | null {
    if (value === undefined || value === null) return null;
    try {
      return new PinchMeasure(value as { word: string; grams: number });
    } catch (err) {
      throw new ContentError(path, 'pinch', err instanceof Error ? err.message : String(err));
    }
  }

  /** The `stages` list, or `[]` for a working at one heat. */
  private static stagesFrom(data: Record<string, unknown>, path: string): RecipeStage[] {
    const { stages } = data;
    if (stages === undefined || stages === null) return [];
    if (!Array.isArray(stages) || stages.length < 2) {
      throw new ContentError(path, 'stages', 'lists two stretches or more — one heat is `requiresHeatK`');
    }
    for (const key of STAGE_KEYS) {
      if (data[key] !== undefined) {
        throw new ContentError(path, key, 'and `stages` both say how it is cooked — each stage states its own');
      }
    }
    return stages.map((raw, i) => {
      const at = `stages[${i}]`;
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new ContentError(path, at, 'is not a mapping');
      const stage = raw as Record<string, unknown>;
      for (const key of Object.keys(stage)) {
        if (!STAGE_KEYS.includes(key)) {
          throw new ContentError(path, `${at}.${key}`, `a stage has no '${key}' key (${STAGE_KEYS.join(', ')})`);
        }
      }
      const figure = (key: string): number => {
        const v = stage[key];
        if (v === undefined) return 0;
        if (typeof v !== 'number' || !(v > 0)) throw new ContentError(path, `${at}.${key}`, 'is a number above zero');
        return v;
      };
      const out: RecipeStage = {
        requiresHeatK: figure('requiresHeatK'),
        holdS: figure('holdS'),
        maxHeatK: figure('maxHeatK'),
        medium: Recipe.mediumFrom(stage.medium, path),
      };
      if (out.requiresHeatK <= 0) throw new ContentError(path, `${at}.requiresHeatK`, 'a stage is a heat: say how hot');
      if (out.maxHeatK > 0 && out.maxHeatK < out.requiresHeatK) {
        throw new ContentError(path, `${at}.maxHeatK`, 'is below its `requiresHeatK`');
      }
      return out;
    });
  }

  /** What making this dirties, and where. */
  public getSoils(): readonly SoilSpec[] {
    return this.soils;
  }

  /** What this firing drives off the charge. */
  public getVolatiles(): readonly RecipeVolatile[] {
    return this.volatiles;
  }

  /**
   * Validate an authored `volatiles` block. ⚠ A typo must fail at READ:
   * an ignored `litresPerKG:` would ship a retort that quietly made no
   * tar, and nothing about that failure would be visible — the char
   * would still come out and the recipe would still look right.
   *
   * ⚠ `private`, unlike its four sibling validators, and
   * `lint:lib-statics` is why: it has exactly ONE caller (`fromData`),
   * so a public static would be a member in neither of the two places a
   * person searches. ⭐ Being the same shape as its siblings says it may
   * EXIST, not that the population may grow — and the test is better for
   * it, because asserting through `fromData` exercises the path a pack
   * install actually takes.
   */
  private static volatilesFrom(
    value: unknown,
    recipeId: string,
  ): RecipeVolatile[] {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) {
      throw new Error(
        `Recipe '${recipeId}': 'volatiles' must be a list of ` +
          `{ material, litresPerKg }`,
      );
    }
    return value.map((entry, i) => {
      const e = entry as Record<string, unknown>;
      const material = e?.material;
      const litresPerKg = e?.litresPerKg;
      if (typeof material !== 'string' || material.length === 0) {
        throw new Error(
          `Recipe '${recipeId}': volatiles[${i}] needs a 'material' path`,
        );
      }
      if (typeof litresPerKg !== 'number' || !(litresPerKg > 0)) {
        throw new Error(
          `Recipe '${recipeId}': volatiles[${i}] ('${material}') needs a ` +
            `positive 'litresPerKg'`,
        );
      }
      const extra = Object.keys(e).filter(
        (k) => k !== 'material' && k !== 'litresPerKg',
      );
      if (extra.length > 0) {
        throw new Error(
          `Recipe '${recipeId}': volatiles[${i}] has unknown key(s) ` +
            `${extra.join(', ')} — a misspelt key is a retort that ` +
            `quietly makes no tar`,
        );
      }
      return { material, litresPerKg };
    });
  }

  /**
   * Validate an authored `cure` block (`{ moisture?, solute? }`). A typo
   * must fail at READ — an ignored `solut:` would ship a curing recipe
   * that silently preserves nothing, which is the exact failure class
   * this codebase keeps catching in the drive instead of at CI.
   */
  private static cureFrom(v: unknown, id: string): RecipeCure | null {
    if (v == null) return null;
    if (typeof v !== 'object' || Array.isArray(v)) {
      throw new Error(`Recipe '${id}': 'cure' must be { moisture?, solute? }`);
    }
    const c = v as Record<string, unknown>;
    const out: RecipeCure = {};
    for (const axis of ['moisture', 'solute'] as const) {
      const raw = c[axis];
      if (raw === undefined) continue;
      if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || raw > 1) {
        throw new Error(
          `Recipe '${id}': 'cure.${axis}' must be a number in [0, 1]`,
        );
      }
      out[axis] = raw;
    }
    for (const key of Object.keys(c)) {
      if (key !== 'moisture' && key !== 'solute') {
        throw new Error(
          `Recipe '${id}': 'cure' has no '${key}' axis (moisture | solute)`,
        );
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  }

  /** Validate an authored `outputResidue` block (`{ template, count? }`). */
  private static residueFrom(v: unknown, id: string): RecipeResidue | null {
    if (v == null) return null;
    if (typeof v !== 'object' || Array.isArray(v)) {
      throw new Error(
        `Recipe '${id}': 'outputResidue' must be { template, count? }`,
      );
    }
    const r = v as Record<string, unknown>;
    if (typeof r.template !== 'string' || r.template.length === 0) {
      throw new Error(
        `Recipe '${id}': 'outputResidue.template' must be a template path`,
      );
    }
    const count =
      typeof r.count === 'number' && Number.isFinite(r.count)
        ? Math.max(1, Math.floor(r.count))
        : 1;
    return { template: r.template, count };
  }

  /** Validate an authored `garnish` block (`{ category, count? }`). */
  private static garnishFrom(v: unknown, id: string): RecipeGarnish | null {
    if (v == null) return null;
    if (typeof v !== 'object' || Array.isArray(v)) {
      throw new Error(`Recipe '${id}': 'garnish' must be { category, count? }`);
    }
    const g = v as Record<string, unknown>;
    if (typeof g.category !== 'string' || g.category.length === 0) {
      throw new Error(`Recipe '${id}': 'garnish' needs a string 'category'`);
    }
    const out: RecipeGarnish = { category: g.category };
    if (g.count !== undefined) {
      if (typeof g.count !== 'number' || !(g.count >= 1)) {
        throw new Error(`Recipe '${id}': 'garnish.count' must be ≥ 1`);
      }
      out.count = g.count;
    }
    return out;
  }

  /**
   * Validate an authored `medium` word. A typo must fail at READ, not
   * silently cook a stew over an uncapped fire.
   */
  private static mediumFrom(v: unknown, id: string): string {
    if (v === undefined || v === null || v === '') return '';
    if (typeof v === 'string' && MEDIUM_SHAPE.test(v)) return v;
    throw new Error(
      `Recipe '${id}': 'medium' must be a material tag (or absent for a dry method)`,
    );
  }

  /**
   * Validate the serving words: a lowercase verb phrase that follows the
   * maker's name and takes the sentence's stop from the line it joins. A
   * capital or a stop of its own would print *The barista Pours you a
   * coffee..*, so either is refused at READ.
   */
  private static servedFrom(v: unknown, path: string): string {
    if (v === undefined || v === null || v === '') return '';
    if (typeof v !== 'string' || !SERVED_SHAPE.test(v)) {
      throw new ContentError(
        path,
        'served',
        `'${String(v)}' is not serving words — a lowercase phrase after the maker, no closing stop (pours you a coffee)`,
      );
    }
    return v;
  }

  /** Validate an authored `ice` word. */
  private static iceFrom(v: unknown, id: string): RecipeIce {
    if (v === undefined || v === null || v === '') return 'none';
    if (v === 'cubes' || v === 'crushed' || v === 'none') return v;
    throw new Error(`Recipe '${id}': 'ice' must be cubes | crushed | none`);
  }

  /** The inverse — the `data` a recipe document carries. */
  toData(): Record<string, unknown> {
    return {
      name: this.name,
      keywords: [...this.keywords],
      ...(this.pours.length > 0 ? {} : { inputSlots: this.inputSlots.map((slot) => slot.toData()) }),
      toolCapabilities: [...this.toolCapabilities],
      outputTemplate: this.outputTemplate,
      outputMaterial: this.outputMaterial,
      baseGradeBand: this.baseGradeBand,
      ...(this.stages.length > 0
        ? { stages: this.stages.map(({ medium, ...heat }) => ({
            ...Object.fromEntries(Object.entries(heat).filter(([, v]) => v > 0)),
            ...(medium ? { medium } : {}),
          })) }
        : {
            requiresHeatK: this.requiresHeatK,
            holdS: this.holdS,
            maxHeatK: this.maxHeatK,
            medium: this.medium,
          }),
      massYield: this.massYield,
      ...(this.pours.length > 0 ? { pours: this.pours.map((p) => ({ ...p })) } : {}),
      ...(this.portions > 0 ? { portions: this.portions, portionNoun: this.portionNoun } : {}),
      ...(this.portionKg > 0 ? { portionKg: this.portionKg } : {}),
      ...(this.pinch ? { pinch: { word: this.pinch.word, grams: this.pinch.grams } } : {}),
      outputApplication: this.outputApplication,
      outputPortionL: this.outputPortionL,
      outputAppearance: this.outputAppearance,
      difficulty: this.difficulty,
      discipline: this.discipline,
      garnish: this.garnish ? { ...this.garnish } : null,
      ice: this.ice,
      cure: this.cure ? { ...this.cure } : null,
      imparts: this.imparts.map((i) => ({ ...i })),
      served: this.served,
    };
  }

  /** The document path this recipe was read from — the definition an act names (tropes D9). */
  getPath(): string {
    return this.path;
  }

  getRecipeId(): string {
    return this.recipeId;
  }
  getName(): string {
    return this.name;
  }
  getKeywords(): readonly string[] {
    return this.keywords;
  }
  getInputSlots(): readonly RecipeSlot[] {
    return this.inputSlots;
  }
  getToolCapabilities(): readonly string[] {
    return this.toolCapabilities;
  }
  getOutputTemplate(): string {
    return this.outputTemplate;
  }
  getOutputMaterial(): string {
    return this.outputMaterial;
  }
  getRequiresHeatK(): number {
    return this.requiresHeatK;
  }

  /**
   * ⭐⭐ **How long the working holds the food at its heat — never zero.**
   *
   * An unauthored hold used to short-circuit the kill to "untouched",
   * which made every recipe that did not name a number a recipe whose
   * heat did no microbial work at all. It does not mean "instantaneously";
   * it means *the author did not say*. So an unauthored hold reads the
   * dial, and the difference between a sear and a lazy warm-through
   * becomes a consequence of the temperature instead of a consequence of
   * whether somebody remembered to type a field.
   *
   * {@link getAuthoredHoldS} is the raw field, for anything that needs to
   * know whether a number was written down.
   */
  getHoldS(): number {
    return this.holdS > 0 ? this.holdS : ThermalDose.defaultHoldS();
  }

  /** The hold exactly as authored; `0` ⇒ the author named none. */
  getAuthoredHoldS(): number {
    return this.holdS;
  }

  /** The working's heat ceiling (K); `0` ⇒ it states none. */
  getMaxHeatK(): number {
    return this.maxHeatK;
  }

  /**
   * The fraction of the charge's summed mass the output carries; `0` ⇒
   * unauthored (mint at the template's own mass). See {@link massYield}.
   */
  getMassYield(): number {
    return this.massYield;
  }

  /** What the working does to the output's water state; `null` ⇒ nothing. */
  getCure(): RecipeCure | null {
    return this.cure ? { ...this.cure } : null;
  }

  /** The heat-carrying medium, or `null` for a dry method. */
  getMedium(): string | null {
    return this.medium || null;
  }
  getOutputResidue(): RecipeResidue | null {
    return this.outputResidue;
  }
  /** The output-application kind (empty stored value ⇒ `'bulk'`). */
  getOutputApplication(): OutputApplication {
    return this.outputApplication === 'tangible' ||
      this.outputApplication === 'edible'
      ? this.outputApplication
      : 'bulk';
  }
  getOutputPortionL(): number {
    return this.outputPortionL;
  }
  /** The aroma compounds this working adds to its output, mg/L. */
  getImparts(): readonly { type: string; amount: number }[] {
    return this.imparts;
  }

  getOutputAppearance(): string {
    return this.outputAppearance;
  }
  getDifficulty(): string {
    return this.difficulty;
  }
  getDiscipline(): string {
    return this.discipline;
  }
  /** The garnish spec, or null for none. */
  getGarnish(): RecipeGarnish | null {
    return this.garnish;
  }
  /** The ice word (`none` when the drink takes none). */
  /** The serving words (`pours you a coffee`); `''` when the row authors none. */
  getServed(): string {
    return this.served;
  }

  /**
   * ⭐ The serve in the maker's words (owner ruling 2026-12-12): *The
   * barista pours you a coffee. That's ⊙2.* — the hand that made it by its
   * definite phrase (a role at its post is *the* barista, a named hand its
   * name), the row's serving words, then the price when money moved.
   * `null` when the row authors no words — the caller's shipped line stands.
   */
  getServedLine(maker: Stuff, price: string | null): string | null {
    if (!this.served) return null;
    const who = GrammarApi.cap(maker.presentationPhrase().definite());
    return `${who} ${this.served}.${price ? ` That's ${price}.` : ''}`;
  }

  getIce(): RecipeIce {
    return this.ice;
  }
  /** Whether the drink is served over ice. */
  wantsIce(): boolean {
    return this.ice !== 'none';
  }

  // ---------- what one making comes to ----------

  /** What it is divided into, or null when the row does not say. */
  getPortions(): RecipePortions | null {
    return this.portions > 0 ? { count: this.portions, noun: this.portionNoun } : null;
  }

  /** What one sitting takes of the served dish, in kilograms; `0` ⇒ the ordinary portion. */
  getPortionKg(): number {
    return this.portionKg;
  }

  /** The small drinks a flight is, or none ({@link RecipePour}). */
  getPours(): readonly RecipePour[] {
    return this.pours;
  }

  /** What part of a whole making this is: `1`, but for a small pour. */
  getShare(): number {
    return this.share;
  }

  /**
   * ⭐ This drink, small: the same proportions at the pour's measure, into a
   * `glass`, plain. No ice and no garnish, for they are more than the glass
   * holds. It is still this recipe, so whoever makes it has made one.
   */
  asPour(pour: RecipePour, glass: string): Recipe {
    const whole = this.inputSlots.reduce((sum, slot) => sum + (slot.measureL ?? 0), 0);
    if (this.getOutputApplication() !== 'bulk' || this.inputSlots.some((s) => s.isItem()) || !(whole > 0)) {
      throw new ContentError(this.path, 'inputSlots', 'is not a drink of poured measures, so there is no small pour of it');
    }
    if (pour.of !== undefined && this.inputSlots.length !== 1) {
      throw new ContentError(this.path, 'inputSlots', `is mixed, so 'of: ${pour.of}' says nothing about it`);
    }
    const small = Object.assign(new Recipe(), this);
    small.share = pour.measureL / whole;
    small.inputSlots = this.inputSlots.map((slot, i) => {
      const { oneOf, ...said } = slot.toData();
      const asked = pour.of !== undefined ? { ...said, category: pour.of } : { ...said, ...(oneOf ? { oneOf } : {}) };
      return new RecipeSlot({ ...asked, measureL: (slot.measureL ?? 0) * small.share }, this.path, `inputSlots[${i}]`);
    });
    small.outputTemplate = glass;
    small.outputAppearance = pour.called;
    small.garnish = null;
    small.ice = 'none';
    return small;
  }

  /** What `season` takes of it, or null: a sauce by the spoonful, a stew not at all. */
  getPinch(): PinchMeasure | null {
    return this.pinch;
  }

  // ---------- the cook's choices ----------

  /**
   * ⭐ A name with what the cook chose in it: *a red pizza with olives and
   * mushrooms*. The plain dish keeps its plain name.
   */
  calledWith(name: string, choices: readonly string[] | undefined): string {
    return choices && choices.length > 0 ? `${name} with ${GrammarApi.joinList(choices)}` : name;
  }

  /**
   * The dish as a sentence says it: *a baked custard*, *boiled roots*, *a hearty
   * stew with red wine*. It takes an article when its own words do
   * (`outputAppearance`: *a pale trembling custard*, *pale boiled roots*).
   */
  asDish(choices?: readonly string[]): string {
    const name = this.getName().toLowerCase();
    const words = this.getOutputAppearance();
    const bare = words !== '' && GrammarApi.withoutArticle(words) === words;
    const said = bare ? name : GrammarApi.phrase(name).indefinite();
    return this.calledWith(said, choices);
  }

  /** Whether a sentence about the dish is about several things: *fried potatoes take*, *a pizza takes*. */
  isSeveral(): boolean {
    const dish = this.asDish();
    return GrammarApi.withoutArticle(dish) === dish && /[^s]s$/.test(dish.split(/ (?:in|with|of|on) /)[0]!);
  }

  /**
   * ⭐⭐ **What this making will put in each slot** (D21), from what the cook
   * named after `with`. Nothing named ⇒ the plain dish: the required slots, the
   * first listed of a `oneOf`, and never an optional ingredient spent.
   *
   * A named thing goes to the first slot of the cook's own that takes it and
   * has room. One that only a REQUIRED slot takes steers that slot to it, for
   * to say a dish doesn't take the cheese it is made of would be untrue.
   */
  choose(named: readonly ChosenIngredient[]): { ok: true; fills: SlotFill[] } | ChoiceRefusal {
    const dish = this.asDish();
    if (named.length > 0 && !this.inputSlots.some((s) => s.isChoice())) {
      return { ok: false, reason: 'nothing-to-choose', facts: { dish } };
    }
    const given = new Map<RecipeSlot, Pick<SlotFill, 'wants' | 'count'>[]>();
    const absent = (what: string, counted: boolean): ChoiceRefusal => ({
      ok: false,
      reason: 'none-in-reach',
      facts: { what, are: counted ? 'are' : 'is' },
    });
    for (const { word, among, usable, quantity } of named) {
      if (among.length === 0) return absent(word, /[^s]s$/i.test(word));
      const taking = this.inputSlots.filter((s) => among.some((i) => s.answers(i)));
      const own = taking.filter((s) => s.isChoice());
      const open = (own.length > 0 ? own : taking).filter((s) => (given.get(s)?.length ?? 0) < s.capacity());
      const slot = open[0];
      if (slot === undefined) {
        const full = own[0] ?? taking[0];
        if (full === undefined) {
          return { ok: false, reason: 'not-taken', facts: { dish, does: this.isSeveral() ? "don't" : "doesn't", what: among[0]!.word() } };
        }
        const most = full.capacity();
        return {
          ok: false,
          reason: 'takes-fewer',
          facts: {
            dish,
            takes: this.isSeveral() ? 'take' : 'takes',
            most: GrammarApi.inWords(most),
            what: most === 1 ? full.slot : GrammarApi.pluralWord(full.slot),
          },
        };
      }
      if (quantity && (quantity.kind === 'measure' || !slot.isItem())) {
        // ⭐ Things are counted, and what is poured goes in by the recipe's
        // measure: a number that would mean nothing is said, never dropped.
        const said = quantity.kind === 'measure' ? `${quantity.value} ${quantity.unit} of` : quantity.kind === 'all' ? 'all the' : quantity.n;
        return { ok: false, reason: 'not-taken', facts: { dish, does: this.isSeveral() ? "don't" : "doesn't", what: `${said} ${word}` } };
      }
      const wants = usable.filter((i) => slot.answers(i));
      if (wants.length === 0) {
        const there = among.find((i) => slot.answers(i))!;
        return absent(there.word(), there.isCounted());
      }
      const count = quantity?.kind === 'count' ? { count: quantity.n } : quantity ? { count: Infinity } : {};
      given.set(slot, [...(given.get(slot) ?? []), { wants, ...count }]);
    }
    const fills = this.inputSlots.flatMap((slot): SlotFill[] => {
      const wanted = given.get(slot);
      if (wanted) return wanted.map((fill) => ({ slot, asks: slot.asks, ...fill }));
      return slot.isOptional() ? [] : [{ slot, asks: [slot.category], wants: [] }];
    });
    return { ok: true, fills };
  }

  /**
   * ⭐ The words of what was chosen, of the things that went in: what filled a
   * slot the plain dish leaves empty, or fills with something else. One word
   * once, in the recipe's order, so either route gives the dish one name.
   */
  choicesAmong(went: readonly { slot: RecipeSlot; matter: Pick<SlotMatter, 'kind' | 'tags' | 'madeBy'>; word: string }[]): string[] {
    const at = (slot: RecipeSlot): number => this.inputSlots.indexOf(slot);
    const chosen = went
      .filter(({ slot, matter }) => slot.isOptional() || !slot.answers(matter, [slot.category]))
      .sort((a, b) => at(a.slot) - at(b.slot));
    return [...new Set(chosen.map((c) => c.word))];
  }

  // ---------- the heat ----------

  /** Every stretch it is worked at, in order; none for a dish that asks no heat. */
  getStages(): readonly RecipeStage[] {
    if (this.stages.length > 0) {
      return this.stages.map((s) => ({ ...s, holdS: s.holdS > 0 ? s.holdS : ThermalDose.defaultHoldS() }));
    }
    if (this.requiresHeatK <= 0 && !this.medium) return [];
    return [{ requiresHeatK: this.requiresHeatK, holdS: this.getHoldS(), maxHeatK: this.maxHeatK, medium: this.medium }];
  }

  /** The hottest it is ever worked at (K): the fire it needs. `0` ⇒ no heat. */
  getPeakHeatK(): number {
    return Math.max(0, ...this.getStages().map((s) => s.requiresHeatK));
  }

  /** Whether a fire makes it at all: a loaf, and not a dough. */
  needsFire(): boolean {
    return this.getPeakHeatK() > 0;
  }

  /**
   * ⭐⭐ **Did these heats cook it?** The by-hand twin of the one-shot's heat
   * gate: what each stretch gave the food, or null when one was never reached.
   *
   * A dish of one stretch asks only for the hottest the build was taken to. A
   * staged one asks for its heats IN ORDER, and each is held to the boil of
   * whatever liquid was in the pot BY THEN: water poured in before the sear and
   * there was no sear. `capAt` answers a medium's ceiling among the first
   * `after` contributions (`now` is all of them): `undefined` when none of them holds it, `0` when it
   * has no ceiling.
   */
  workedBy(
    heats: readonly BuildHeat[],
    now: number,
    capAt: (medium: string, after: number) => number | undefined,
  ): WorkedStage[] | null {
    const held = (k: number, medium: string, after: number): number => {
      const cap = medium ? capAt(medium, after) ?? 0 : 0;
      return cap > 0 ? Math.min(k, cap) : k;
    };
    const stages = this.getStages();
    if (stages.length <= 1) {
      const stage = stages[0];
      const hottest = Math.max(0, ...heats.map((h) => h.heatK));
      if (stage === undefined) return [];
      if (stage.medium && capAt(stage.medium, now) === undefined) return null;
      const deliveredK = held(hottest, stage.medium, now);
      return stage.requiresHeatK > deliveredK ? null : [{ stage, deliveredK }];
    }
    const worked: WorkedStage[] = [];
    let at = 0;
    for (const stage of stages) {
      let deliveredK = 0;
      for (; at < heats.length && deliveredK < stage.requiresHeatK; at++) {
        const { heatK, after } = heats[at]!;
        if (stage.medium && capAt(stage.medium, after) === undefined) continue;
        deliveredK = stages.reduce((k, s) => held(k, s.medium, after), heatK);
      }
      if (deliveredK < stage.requiresHeatK) return null;
      worked.push({ stage, deliveredK });
    }
    return worked;
  }

  // ---------- the hand build ----------

  /**
   * ⭐⭐ **A recipe is a proportion, not a list of minimums** (ceramics re-plan
   * R1-D2/D3). Returns how far off the build is and which slot each
   * contribution filled, or null when it is not this recipe at all.
   *
   *  - **Required bulk slots are weighed.** Every pour joins the first slot
   *    whose category it carries and whose grade floor it meets, so two pours
   *    of gin are one gin. Over the measured categories the target fraction is
   *    `t_i = measureL_i × ρ_i / Σ` and the build's is `a_i = kg_i / Σ`, both at
   *    the BANKED material's density; the build matches while `d = max_i |a_i −
   *    t_i|` is within the tolerance. `measureL: 0` is presence-only.
   *  - **The scale floor.** The measured mass must reach `minScale` of the
   *    recipe's: a half measure is still a martini, a thimble is a taste.
   *  - **Item slots are COUNTED** (R1-D3), or weighed when the slot is a weight:
   *    as many pieces as reach it, and no more. A whole sack where a cup was wanted
   *    is a leftover: a hand measures it out (`pour … --amount`).
   *  - ⭐ **What the plain dish leaves out may be left out** (D22): an optional
   *    slot by none, an `upTo` by none to N, a `oneOf` by any of them, and none
   *    of that moves the proportion. A chosen pour still has to be about as
   *    much as the recipe says beside the rest.
   *  - **No leftovers.** A contribution that joins no slot means the build is
   *    something else (→ the generic pot-luck / worked lump).
   */
  fit(
    build: readonly BuildContribution[],
    densities: ReadonlyMap<string, number>,
    dials: ProportionDials,
  ): BuildFit | null {
    const joined = new Array<RecipeSlot | undefined>(build.length).fill(undefined);
    // The slots that must be filled choose first: a topping that is also the
    // cheese is the cheese.
    const order = [...this.inputSlots].sort((a, b) => Number(a.isOptional()) - Number(b.isOptional()));
    const takes = (slot: RecipeSlot, c: BuildContribution): boolean =>
      slot.takes({
        kind: c.kind ?? 'bulk',
        tags: c.category ? [c.category, ...(c.tags ?? [])] : c.tags ?? [],
        madeBy: c.madeBy ?? [],
        grade: Grade.of(c.gradeBand),
      });
    for (const slot of order) {
      if (!slot.isItem()) continue;
      const most = slot.capacity();
      let filled = 0;
      let pieces = 0;
      let kg = 0;
      let any = false;
      for (let i = 0; i < build.length && filled < most; i++) {
        const c = build[i]!;
        if (joined[i] !== undefined || !takes(slot, c) || slot.cutFrom((c.massKg ?? 0) / (c.count ?? 1)) > 0) continue;
        joined[i] = slot;
        any = true;
        pieces += c.count ?? 1;
        kg += c.massKg ?? 0;
        // A stack banked as one is several fillings of it.
        while (filled < most && slot.isFilledBy(pieces, kg)) {
          filled++;
          pieces -= slot.count ?? (slot.massKg === undefined ? 1 : pieces);
          kg = 0;
        }
      }
      if (slot.isOptional() ? any && (pieces > 0 || kg > EPS) : filled === 0) return null;
    }

    // The bulk categories, in recipe order: what the recipe asks of each
    // (litres) and what the build banked into each (litres + kg).
    const poured = order.filter((s) => !s.isItem());
    const wanted = new Map<string, { slots: RecipeSlot[]; targetL: number; L: number; kg: number; n: number }>();
    for (const slot of poured) {
      const key = `${slot.asks.join('|')}${slot.isOptional() ? '?' : ''}`;
      const seen = wanted.get(key) ?? { slots: [], targetL: 0, L: 0, kg: 0, n: 0 };
      seen.slots.push(slot);
      seen.targetL += Math.max(0, slot.measureL ?? 0);
      wanted.set(key, seen);
    }
    for (let i = 0; i < build.length; i++) {
      const c = build[i]!;
      if (joined[i] !== undefined || ((c.kind ?? 'bulk') !== 'bulk' && !c.setL)) continue;
      // A knob of butter melts: it is a pour of butter by the time anybody tastes it.
      const slot = poured.find((s) => takes(s, { ...c, kind: 'bulk' }));
      if (!slot) continue; // a leftover — refused below
      const into = [...wanted.values()].find((w) => w.slots.includes(slot))!;
      const rho = (c.materialPath ? densities.get(c.materialPath) : undefined) || 1000;
      const litres = c.setL ?? Math.max(0, c.measureL);
      into.L += litres;
      into.kg += (litres * rho) / 1000;
      into.n += 1;
      joined[i] = slot;
    }
    const slots = joined.filter((s): s is RecipeSlot => s !== undefined);
    if (slots.length !== build.length) return null; // a faithful build, exactly

    let targetKg = 0;
    let builtKg = 0;
    const measured: { tKg: number; aKg: number }[] = [];
    const chosen: { tKg: number; aKg: number }[] = [];
    for (const w of wanted.values()) {
      const plain = !w.slots[0]!.isOptional();
      if (w.n === 0) {
        if (plain) return null; // every category present
        continue;
      }
      if (w.targetL <= EPS) continue; // presence-only
      // The slot's density is what was banked into it — a recipe authored in
      // litres is matched in litres, effectively, and recorded by mass.
      const rho = w.L > EPS ? (w.kg * 1000) / w.L : 1000;
      const tKg = (w.targetL * rho) / 1000;
      if (!plain) {
        // Each thing chosen is one measure of the slot.
        chosen.push({ tKg: tKg * Math.min(w.n, w.slots[0]!.capacity()), aKg: w.kg });
        continue;
      }
      measured.push({ tKg, aKg: w.kg });
      targetKg += tKg;
      builtKg += w.kg;
    }
    if (targetKg <= EPS) return { d: 0, slots };
    if (builtKg < dials.minScale * targetKg - EPS || builtKg <= EPS) return null; // a taste
    let d = 0;
    for (const m of measured) d = Math.max(d, Math.abs(m.aKg / builtKg - m.tKg / targetKg));
    if (d > dials.tolerance + EPS) return null;
    for (const c of chosen) {
      const off = Math.abs(c.aKg / (builtKg + c.aKg) - c.tKg / (targetKg + c.tKg));
      if (off > dials.tolerance + EPS) return null;
    }
    return { d, slots };
  }

  /** The optional floor grade as a value-object, or null. */
  getBaseGrade(): Grade | null {
    return this.baseGradeBand ? Grade.of(this.baseGradeBand) : null;
  }

}

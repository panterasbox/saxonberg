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
 *   - `inputSlots` — input constraints (category tag + min grade + measure).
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
import type { FieldMeta } from '../mixin';
import type { StoredDocument } from '../document/StoredDocument';
import type { Stuff } from '../stuff/Stuff';

/**
 * One input slot, by constraint. `category` is a Material classification tag
 * the chosen input must carry ("gin" / "ferrous"); `minGrade` is the floor
 * band word. The slot's amount is discriminated by `kind`:
 *
 *   - `kind` absent or `'bulk'` — the bar's slot, byte-identical: `measureL`
 *     is the consumed volume in litres.
 *   - `kind: 'item'` — a discrete/glob slot: `count` units of a reachable
 *     Tangible whose Material carries the category tag (an ingot, a root
 *     vegetable). An ungraded item derives at `fair`.
 */
export interface RecipeInputSlot {
  slot: string;
  category: string;
  minGrade: string;
  kind?: 'bulk' | 'item';
  /** Consumed volume in litres — bulk slots only. */
  measureL?: number;
  /** Units consumed — item slots only (default 1). */
  count?: number;
}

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

/** Every key a slot may state. */
const SLOT_KEYS: readonly string[] = ['slot', 'category', 'minGrade', 'kind', 'measureL', 'count'];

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
  inputSlots: RecipeInputSlot[] = [];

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
      if (!(key in Recipe.fieldMeta)) {
        throw new ContentError(path, key, `a recipe has no '${key}' key (${Object.keys(Recipe.fieldMeta).join(', ')})`);
      }
    }
    if (!Array.isArray(data.inputSlots) || data.inputSlots.length === 0) {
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
    r.inputSlots = Recipe.slotsFrom(data.inputSlots, path);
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
    (data.inputSlots as Array<{ minGrade?: unknown }>).forEach((slot, i) => {
      const min = slot?.minGrade;
      if (min !== undefined && min !== '' && !(typeof min === 'string' && Grade.isBand(min))) {
        throw new ContentError(path, `inputSlots[${i}].minGrade`, `'${String(min)}' is not a grade band (${GRADE_BANDS.join(', ')})`);
      }
    });
    r.requiresHeatK = num(data.requiresHeatK);
    r.holdS = num(data.holdS);
    r.maxHeatK = num(data.maxHeatK);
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
    r.medium = Recipe.mediumFrom(data.medium, r.recipeId);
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
    return r;
  }

  /**
   * The slots, each on the closed key list. ⭐ An amount in the other shape's
   * key is refused too: `count: 1` on a slot with no `kind:` is a bulk slot
   * that wants zero litres of a thing nobody holds as bulk, which is how
   * `steep-barley` shipped a chain that could never start.
   */
  private static slotsFrom(value: readonly unknown[], path: string): RecipeInputSlot[] {
    return value.map((raw, i) => {
      const at = `inputSlots[${i}]`;
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        throw new ContentError(path, at, 'is not a mapping');
      }
      const slot = raw as unknown as RecipeInputSlot;
      for (const key of Object.keys(raw)) {
        if (!SLOT_KEYS.includes(key)) {
          throw new ContentError(path, `${at}.${key}`, `a slot has no '${key}' key (${SLOT_KEYS.join(', ')})`);
        }
      }
      if (slot.kind !== undefined && slot.kind !== 'bulk' && slot.kind !== 'item') {
        throw new ContentError(path, `${at}.kind`, `'${String(slot.kind)}' is not bulk or item`);
      }
      const wrong = Recipe.isItemSlot(slot) ? 'measureL' : 'count';
      if (slot[wrong] !== undefined) {
        throw new ContentError(
          path,
          `${at}.${wrong}`,
          wrong === 'count'
            ? 'counts things on a bulk slot — say `kind: item`, or give a `measureL`'
            : 'measures litres on an item slot — give a `count`',
        );
      }
      return slot;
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
      inputSlots: this.inputSlots,
      toolCapabilities: [...this.toolCapabilities],
      outputTemplate: this.outputTemplate,
      outputMaterial: this.outputMaterial,
      baseGradeBand: this.baseGradeBand,
      requiresHeatK: this.requiresHeatK,
      holdS: this.holdS,
      maxHeatK: this.maxHeatK,
      massYield: this.massYield,
      medium: this.medium,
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
  getInputSlots(): readonly RecipeInputSlot[] {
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

  /** Whether `slot` is a discrete/glob item slot (vs the bulk default). */
  static isItemSlot(slot: RecipeInputSlot): boolean {
    return slot.kind === 'item';
  }

  /** The optional floor grade as a value-object, or null. */
  getBaseGrade(): Grade | null {
    return this.baseGradeBand ? Grade.of(this.baseGradeBand) : null;
  }

}

/**
 * RecipeCatalogue — singleton Idea owning the runtime recipe index.
 *
 * Lives at `/platform/idea/catalogue/RecipeCatalogue`. The source of truth is
 * `documents {kind: 'recipe'}`; this catalogue is the **lazy dictionary**
 * (scan-sweep ruling 1) a player's typed word needs — `carve stool`,
 * `order martini` — warmed by its own `onCreate` the first time anything
 * reaches it through `StuffApi.singleton`, and never booted. It resolves a
 * recipe by its word (the path's leaf, unique by the install check), by its
 * path (an authored citation), by keyword and by output. The installer's
 * go-live re-warms it in place after a live `pack sync` touches the kind.
 *
 * Read-only reference surface (recipes are public knowledge, like topics), so
 * methods are ungated — the `SoulCatalogue` precedent, not the gated
 * mutation surface of `SoulCatalogue`.
 *
 * Not a persisted record — the seed YAML is `{ class: /platform/idea/catalogue/RecipeCatalogue,
 * data: {} }`; the cache is rebuilt on demand from the collection.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { Recipe } from '../../../lib/craft/Recipe';
import { DocumentApi } from '../../../api/document';
import { ContentError, DocumentNotResidentError, type VetoResult } from '../../../lib/errors';
import { CommandApi } from '../../../api/command';
import type { CarvePlan, CarveRefusal, CarveRequest } from '../../../lib/craft/Carvable';
import { CraftingApi } from '../../../api/crafting';
import { MixinApi } from '../../../api/mixin';
import type { NameAnswer } from '../../../api/grammar';
import { NameIndex } from '../../../lib/collections/NameIndex';
import { TrackedApi, type TrackedDeclaration } from '../../../api/tracked';
import { StuffApi } from '../../../api/stuff';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { EvictionContext } from '../../../lib/stuff/Stuff';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
const RecipeCatalogueBase = Idea;

const CATALOGUE_PATH = '/platform/idea/catalogue/RecipeCatalogue';
/** The tracked recipe indexes — this catalogue's own reads and writes. */
const CatalogueOnly = SecurityPolicies.FromModule(CATALOGUE_PATH);

/** What a recipe asks for, by the capability of the tools it is worked with (and `''`: every one). */
function toolKeys(recipe: Recipe): readonly string[] {
  return ['', ...recipe.getToolCapabilities()];
}

/** What a recipe asks for, by everything that fills one of its slots: a `oneOf` is under each of its words. */
function inputKeys(recipe: Recipe): readonly string[] {
  return recipe.getInputSlots().flatMap((slot) => slot.asks);
}

/** The capability a carving asks for — an edge. */
const CARVING_EDGE = 'cutting';
/** The material tag a carving's one slot takes. */
const CARVING_STOCK = 'wood';

export default class RecipeCatalogue extends RecipeCatalogueBase {
  /**
   * a seeded reference catalogue the engine reads to answer *what exists in the world* — every one of these was a verb that simply died inside a circle (`help`, `spells`, `recipes`/`craft`, `studio`, `competence`, `government`): a player standing in their own circle could not read the rulebook.
   *
   * ⭐ Declared, not enumerated. This was one of twenty-seven
   * template-path strings in `api/security.ts`, listed there
   * *"because each is a singleton rather than a class of many"* —
   * which a static on the class makes irrelevant. See
   * `lib/security/BoundaryRole.ts`.
   */
  static boundaryRole: BoundaryRole = 'commons';


  /**
   * ⭐ **The recipes by the tool they are worked with** (sweep-2 K11) —
   * recipe ids by capability (`millstone`, `riving`, `cutting`). Kept current by
   * this catalogue's load, which every recipe written, installed or deleted
   * runs again ({@link forget}).
   */
  static readonly BY_CAPABILITY: TrackedDeclaration<string> = {
    name: 'recipes.byCapability',
    storage: 'index',
    feed: { kind: 'written' },
    lifetime: 'live',
    rebuild: () =>
      (StuffApi.findByTemplatePath<RecipeCatalogue>(CATALOGUE_PATH)?.allRecipes() ?? []).map((r) => ({
        member: r.getRecipeId(),
        keys: toolKeys(r),
      })),
    readers: CatalogueOnly,
    writers: CatalogueOnly,
  };

  /** ⭐ **…and by what they take** — recipe ids by the category of each input. */
  static readonly BY_INPUT: TrackedDeclaration<string> = {
    name: 'recipes.byInput',
    storage: 'index',
    feed: { kind: 'written' },
    lifetime: 'live',
    rebuild: () =>
      (StuffApi.findByTemplatePath<RecipeCatalogue>(CATALOGUE_PATH)?.allRecipes() ?? []).map((r) => ({
        member: r.getRecipeId(),
        keys: inputKeys(r),
      })),
    readers: CatalogueOnly,
    writers: CatalogueOnly,
  };

  /**
   * Residency veto - a load-bearing process-lifetime singleton is
   * never culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }
  /** recipeId → Recipe. `null` = not yet warmed. */
  private cache: Map<string, Recipe> | null = null;

  /** The same recipes, by the words they answer to; loaded with {@link cache}. */
  private named = new NameIndex<Recipe>((a, b) => a.getRecipeId().localeCompare(b.getRecipeId()));

  /**
   * outputTemplate → recipeId, the first by id when several recipes make
   * one row (repair D1). Built in `warm`, never a scan at the read.
   */
  private byOutput: Map<string, string> = new Map();

  /** recipeId → where it stands among them all (the tiebreak everything shares). */
  private rank: Map<string, number> = new Map();

  /** Discipline → the recipes of that trade, in the catalogue's order. */
  private byDiscipline: Map<string, Recipe[]> = new Map();
  /** outputMaterial → the words of every recipe that pours or makes it. */
  private byMaterial: Map<string, string[]> = new Map();

  /** Document path → word. */
  private byPath: Map<string, string> = new Map();
  /**
   * ⭐ The rows forced past the installer that do not read (failure-model
   * D6), by word and by path — so a player who names one meets a content
   * error, worded, and its keeper is told, instead of the recipe silently
   * not existing.
   */
  private broken: Map<string, ContentError> = new Map();

  /** The content error a broken row named by `ref` (word or path) carries, thrown. */
  private refuseBroken(ref: string): void {
    const err = this.broken.get(ref);
    if (err) throw err;
  }

  /** Resolve a recipe by its word (its path's leaf), or null. */
  public getRecipe(recipeId: string): Recipe | null {
    this.ensureCache();
    this.refuseBroken(recipeId);
    return this.cache!.get(recipeId) ?? null;
  }

  /** Resolve a recipe by its document path (an authored citation), or null. */
  public getRecipeAt(path: string): Recipe | null {
    this.ensureCache();
    this.refuseBroken(path);
    const word = this.byPath.get(path);
    return word ? (this.cache!.get(word) ?? null) : null;
  }

  /**
   * ⭐⭐ The recipes a player's words name (naming overhaul D-C5 rule 3) —
   * every recipe answers to its id, its name and its keywords, ranked by
   * THE rule (`GrammarApi.nameAmong`: article, ordinal, plural, word start; a
   * tie in id order). `among` narrows the pool (the carvings). Never
   * prompts — a controller's `named` does.
   */
  public recipeNamed(text: string, among?: (recipe: Recipe) => boolean): NameAnswer<Recipe> {
    this.ensureCache();
    this.refuseBroken(text.trim());
    return this.named.named(text, among);
  }

  /**
   * A recipe by its path (an authored citation), its id, or — for a
   * reference with no player behind it — the ONE recipe its words name;
   * null when none or several do. A player's words go through
   * {@link recipeNamed} and the controller's `named`, which asks among a tie.
   */
  public findByKeyword(keyword: string): Recipe | null {
    this.ensureCache();
    if (keyword.startsWith('/')) return this.getRecipeAt(keyword);
    const exact = this.cache!.get(keyword);
    if (exact) return exact;
    const answer = this.recipeNamed(keyword);
    return answer.kind === 'one' ? answer.one : null;
  }

  /**
   * ⭐ The recipe that MAKES `outputTemplate`, or null — how a part with no
   * recorded recipe (a found thing's line, a stocked pick) still knows the
   * trade that made it (repair D1). Deterministic: the lowest recipe id
   * when several make the same row.
   */
  public recipeFor(outputTemplate: string): Recipe | null {
    this.ensureCache();
    const id = this.byOutput.get(outputTemplate);
    return id ? (this.cache!.get(id) ?? null) : null;
  }

  /** The recipes worked with a tool of `capability`, in the catalogue's order. */
  public recipesWorkedWith(capability: string): Recipe[] {
    this.ensureCache();
    return this.inOrder(TrackedApi.members(RecipeCatalogue.BY_CAPABILITY, capability));
  }

  /**
   * The recipes with a part any of `asks` answers, in the catalogue's order: a
   * category, a tag, or `recipe:<word>` for a thing known by what made it.
   */
  public recipesTaking(asks: readonly string[]): Recipe[] {
    this.ensureCache();
    return this.inOrder(new Set(asks.flatMap((a) => [...TrackedApi.members(RecipeCatalogue.BY_INPUT, a)])));
  }

  /** The recipes of one trade, in the catalogue's order: what a room of that trade is asked to answer. */
  public recipesOf(discipline: string): readonly Recipe[] {
    this.ensureCache();
    return this.byDiscipline.get(discipline) ?? [];
  }

  /** Recipes by id, as the catalogue lists them. */
  private inOrder(ids: ReadonlySet<string>): Recipe[] {
    return [...ids]
      .sort((a, b) => (this.rank.get(a) ?? 0) - (this.rank.get(b) ?? 0))
      .flatMap((id) => this.cache!.get(id) ?? []);
  }

  /**
   * ⭐ The recipes whose authored substance this is, by word: a bottle of simple
   * syrup is the making of `simple-syrup` though nothing on it says so. What a
   * `recipe:` slot reads (`Ingredient.madeBy`).
   */
  public wordsMaking(materialPath: string): readonly string[] {
    this.ensureCache();
    return this.byMaterial.get(materialPath) ?? [];
  }

  /** Every known recipe. */
  public allRecipes(): readonly Recipe[] {
    this.ensureCache();
    return [...this.cache!.values()];
  }

  /**
   * ⭐ **The cure for what the player named** (controller-liquidity W10;
   * moved off the cooking pack's `PreserveController`): among the recipes
   * that move `axis` of the water state (`solute` — salting, `moisture` —
   * drying), one whose ITEM slot the material's own tags satisfy, matched
   * the way crafting matches. ⚠ `preferred` is checked FIRST and wins
   * ties, so a second row can never steer an existing act elsewhere; with
   * nothing better it is the answer.
   */
  public curingRecipeFor(axis: 'moisture' | 'solute', tags: readonly string[], preferred: string): string {
    const satisfies = (recipe: Recipe | null): boolean => {
      const cure = recipe?.getCure();
      if (!recipe || !cure || cure[axis] === undefined) return false;
      return recipe
        .getInputSlots()
        .some((slot) => slot.isItem() && slot.answers({ kind: 'item', tags, madeBy: [] }));
    };
    if (satisfies(this.getRecipe(preferred))) return preferred;
    return this.recipesTaking(tags).find((r) => satisfies(r))?.getRecipeId() ?? preferred;
  }

  /**
   * ⭐ **The generic carving** (controller-liquidity W7c; moved off
   * `CarveController`, whose second engine it was): the word the player
   * said, read through the keyword index, as a CARVING row — one item of
   * wood, an edge, no heat, a tangible thing out; read off the row, so a
   * pack's spoon or bowl recipe is carvable the day it installs. The plan
   * is instant (`durationMs: 0` — a craft resolved from the actor's reach):
   * the named stock is preferred, not required, and the carving is
   * subtractive (a dowel off a board is not the board's weight). Asked by
   * `carve` when the thing named plans no carving of its own.
   */
  public carvingPlanFor(req: CarveRequest): CarvePlan | CarveRefusal {
    const word = req.word.trim();
    if (!word) return { ok: false, reason: 'no-part', facts: { names: this.carvingNames() } };
    // ⭐ Among the carvings, by the one rule (D-C5 rule 3).
    const answer = this.recipeNamed(word, (r) => RecipeCatalogue.isCarving(r));
    const recipe = answer.kind === 'one' ? answer.one : answer.kind === 'tie' ? answer.tie[0]! : null;
    if (recipe === null) {
      return { ok: false, reason: 'not-a-carving', facts: { word, names: this.carvingNames() } };
    }
    const knife = req.knife;
    if (knife === null) return { ok: false, reason: 'no-edge', facts: { carves: 'carving' } };
    if (!MixinApi.isTool(knife) || !knife.hasCapability(CARVING_EDGE)) {
      return { ok: false, reason: 'wrong-tool', facts: { knife } };
    }
    const recipeRef = recipe.getRecipeId();
    const stock = req.stock ?? null;
    return {
      ok: true,
      durationMs: 0,
      effortW: 0,
      facts: { kind: 'carving', knife },
      onComplete: async () => {
        const outcome = await CraftingApi.craft({
          recipeRef,
          makerMode: 'self',
          // To hand — the Api lands, stamps and captures it.
          landing: 'hands',
          subtractive: true,
          ...(stock ? { target: stock } : {}),
        });
        if (!outcome.ok) return { ok: false, reason: 'craft-refused', facts: { failure: outcome } };
        return { ok: true, facts: { kind: 'carved', knife, output: outcome.output } };
      },
    };
  }

  /** Every installed carving, by name — what the refusal says can be carved. */
  private carvingNames(): string[] {
    return this.recipesWorkedWith(CARVING_EDGE)
      .filter((r) => RecipeCatalogue.isCarving(r))
      .map((r) => r.getName().toLowerCase())
      .sort();
  }

  /** Is this recipe a carving — one item of wood, an edge, no heat, a tangible thing out? */
  private static isCarving(recipe: Recipe): boolean {
    if (recipe.getOutputApplication() !== 'tangible') return false;
    if (recipe.getRequiresHeatK() > 0) return false;
    const tools = recipe.getToolCapabilities();
    if (tools.length !== 1 || tools[0] !== CARVING_EDGE) return false;
    const slots = recipe.getInputSlots();
    if (slots.length !== 1) return false;
    const slot = slots[0]!;
    return slot.answers({ kind: 'item', tags: [CARVING_STOCK], madeBy: [] });
  }

  /** Whether `recipeId` is known. */
  public knows(recipeId: string): boolean {
    this.ensureCache();
    return this.cache!.has(recipeId);
  }

  public override async onCreate(_context?: unknown): Promise<void> {
    await this.warm();
  }

  /**
   * Drop the cache. ⚠ The sync reads then throw until `warm` runs again —
   * the go-live re-warms in place instead, so nothing reads it cold.
   */
  public invalidateCache(): void {
    this.cache = null;
    this.named.replaceWith([]);
    this.byOutput = new Map();
    this.byDiscipline = new Map();
    this.byMaterial = new Map();
    this.byPath = new Map();
    this.broken = new Map();
  }

  /**
   * ⭐ The recipe kind's service (`catalogued.by`): an edited recipe goes
   * live by a re-warm — the read surface is SYNC, so the cache is rebuilt
   * in place rather than dropped.
   */
  public async forget(_paths?: readonly string[]): Promise<void> {
    await this.warm();
  }

  /** A recipe document's meaning, checked at install and at every save. */
  public parse(data: Record<string, unknown>, path: string): Recipe {
    return Recipe.fromData(data, path);
  }

  /** (Re)build the cache + keyword index from `documents {kind: recipe}`. */
  public async warm(): Promise<void> {
    const docs = await DocumentApi.listOfKind('recipe');
    const recipes: Recipe[] = [];
    const broken = new Map<string, ContentError>();
    for (const doc of docs) {
      try {
        recipes.push(Recipe.fromDocument(doc));
      } catch (err) {
        // A malformed row never takes the catalogue down. ⭐ A CONTENT
        // error is remembered (a player who names it is told) and its
        // keeper is told now; anything else is skipped loudly.
        if (err instanceof ContentError) {
          const path = doc.getPath();
          broken.set(path, err);
          broken.set(path.slice(path.lastIndexOf('/') + 1), err);
          await CommandApi.reportFailure(err, null, path);
        } else {
          console.warn(`RecipeCatalogue: skipping ${doc.getPath()}: ${(err as Error).message}`);
        }
      }
    }
    const cache = new Map<string, Recipe>();
    const byOutput = new Map<string, string>();
    const byMaterial = new Map<string, string[]>();
    const byPath = new Map<string, string>();
    const byDiscipline = new Map<string, Recipe[]>();
    for (const recipe of recipes) {
      const id = recipe.getRecipeId();
      if (!id) continue;
      cache.set(id, recipe);
      byPath.set(recipe.path, id);
      const made = recipe.getOutputMaterial();
      if (made) byMaterial.set(made, [...(byMaterial.get(made) ?? []), id]);
      // ⭐ Only a recipe that MAKES a thing — a `bulk` recipe fills a
      // vessel, and the dough did not make the trough.
      const out =
        recipe.getOutputApplication() === 'tangible' ? recipe.getOutputTemplate() : '';
      const prior = out ? byOutput.get(out) : undefined;
      if (out && (prior === undefined || id < prior)) byOutput.set(out, id);
    }
    for (const recipe of cache.values()) {
      const trade = byDiscipline.get(recipe.getDiscipline()) ?? [];
      trade.push(recipe);
      byDiscipline.set(recipe.getDiscipline(), trade);
    }
    this.cache = cache;
    this.named.replaceWith(
      [...cache.values()].map((r) => ({
        value: r,
        keywords: [r.getRecipeId(), r.getName(), ...r.getKeywords()]
          .filter((k) => k !== '')
          .map((k) => k.toLowerCase()),
        title: r.getName() || r.getRecipeId(),
      })),
    );
    this.broken = broken;
    this.byOutput = byOutput;
    this.byDiscipline = byDiscipline;
    this.byMaterial = byMaterial;
    this.byPath = byPath;
    this.rank = new Map([...cache.keys()].map((id, n) => [id, n]));
    this.keepIndexes(recipes);
  }

  /** Both indexes follow the load: every recipe it holds, and none it dropped. */
  private keepIndexes(recipes: readonly Recipe[]): void {
    for (const id of [...TrackedApi.members(RecipeCatalogue.BY_CAPABILITY)]) {
      if (this.cache!.has(id)) continue;
      TrackedApi.drop(RecipeCatalogue.BY_CAPABILITY, id);
      TrackedApi.drop(RecipeCatalogue.BY_INPUT, id);
    }
    for (const recipe of recipes) {
      const id = recipe.getRecipeId();
      if (!id) continue;
      TrackedApi.set(RecipeCatalogue.BY_CAPABILITY, id, toolKeys(recipe));
      TrackedApi.set(RecipeCatalogue.BY_INPUT, id, inputKeys(recipe));
    }
  }

  private ensureCache(): void {
    // ⭐ Never "empty": a sync read of a dictionary nothing warmed is an
    // engine defect (whatever reached this singleton went through
    // `StuffApi.singleton`, whose `onCreate` warms it).
    if (this.cache === null) {
      throw new DocumentNotResidentError('recipe', '/platform/idea/catalogue/RecipeCatalogue');
    }
  }

  /** Singleton refusal (mirrors SoulCatalogue / SoulCatalogue). */
  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        'RecipeCatalogue is a system singleton and cannot be destructed; ' +
        'use forceDestruct (admin-gated) if you really mean it',
    };
  }
}

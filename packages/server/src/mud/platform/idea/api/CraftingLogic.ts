// CraftingLogic — the hot-reloadable logic singleton behind CraftingApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { Exercise } from '../../../lib/advancement/Exercise';
import type { Construction } from '../../../lib/material/Construction';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import type { AromaTag } from '../../../lib/metabolism/DissolvedAromatics';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { CorpoApi } from '../../../api/corpo';
import { MixinApi } from '../../../api/mixin';
import { PerceptionApi } from '../../../api/perception';
import type { Containable } from '../../../lib/spatial/Containable';
import { StuffApi } from '../../../api/stuff';
import { BulkableApi } from '../../../api/bulk';
import { ExecutionContextApi } from '../../../api/execution-context';
import type { CarriedLoads, CarriedLoad, CarriedRecord } from '../../../lib/cleanliness/CarriedLoads';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../../lib/quantity';
import type { Bulkable } from '../../../lib/bulk/Bulkable';
import { ContentError } from '../../../lib/errors';
import { Grade } from '../../../lib/craft/Grade';
import {
  Texture,
  CookingAttempt,
  type CookingMethod,
} from '../../../lib/butchery/Texture';
import { RecipeKnowledge } from '../../../lib/craft/RecipeKnowledge';
import { Competence } from '../../../lib/advancement/Competence';
import type { Business } from '../Business';
import { MessageApi } from '../../../api/message';
import { Mml } from '../../../api/mml';
import {
  DIFFICULTIES,
  type Difficulty,
} from '../../../lib/advancement/ActSignature';
import type Material from '../../../lib/material/Material';
import { Freshness, type ImpartedMatter } from '../../../lib/material/Freshness';
import { BLACKENING, ThermalDose } from '../../../lib/thermal/ThermalDose';
import { Piecewise } from '../../../lib/Trajectory';
import { Concentration, type Concentrate } from '../../../lib/bulk/Concentration';
import { Moisture } from '../../../lib/material/Moisture';
import {
  Contamination,
  type PathogenLoads,
} from '../../../lib/material/Contaminable';
import type { ToxinTag } from '../../../lib/metabolism/Metabolic';
import type {
  BuildFit,
  BuildHeat,
  ChosenIngredient,
  Recipe,
  RecipeStage,
  SlotFill,
  WorkedStage,
} from '../../../lib/craft/Recipe';
import { RecipeSlot } from '../../../lib/craft/RecipeSlot';
import { MakeupFold } from '../../../lib/material/MakeupFold';
import type { PinchMeasure } from '../../../lib/material/PinchMeasure';
import { Ingredient, type SlotMatter } from '../../../lib/craft/Ingredient';
import { Template } from '../../../lib/stuff/Template';
import {
  Techniques,
  type Technique,
  type ResolvedTechnique,
} from '../../../lib/craft/Technique';
import { ContainmentApi } from '../../../api/containment';
import { StackableApi } from '../../../api/stackable';
import type RecipeCatalogue from '../catalogue/RecipeCatalogue';
import type DisciplineCatalogue from '../catalogue/DisciplineCatalogue';
import type { BulkSlot, BulkPayload } from '../../../lib/bulk/Bulkable';
import type { CompositionEntry } from '../../../lib/material/Material';
import type { Burner } from '../../../lib/fire/Burner';
import type { Tooled } from '../../../lib/craft/Tool';
import type { Portioned } from '../../../lib/craft/Portioned';
import type { PricedOffer } from '../../../lib/commerce/PricedOffer';
import type { PartLine, JointState, Assembled, Bill } from '../../../lib/craft/Assembled';
import type { Durable, MendRecord } from '../../../lib/material/Durable';
import type { GradeBand } from '../../../lib/craft/Grade';
import {
  CompetenceBand,
  type CompetenceBandName,
} from '../../../lib/advancement/CompetenceBand';
import type { JointDescriptor } from '../../../lib/craft/Joint';
import { TemplatePaths } from '../../../lib/paths';
import { GrammarApi } from '../../../api/grammar';
import { PersistableApi } from '../../../api/persistable';
import type {
  CraftRequest,
  CraftOutcome,
  CraftFailure,
  CraftDeclineReason,
  RecipeView,
  MakerMode,
  BuildMintRequest,
  RepairRequest,
  RepairOutcome,
  RepairSuccess,
  RepairDeclineReason,
  MendOutcome,
  MendTerms,
  SkippedPart,
  Fault,
  DiagnoseRequest,
  WashRequest,
  WashResult,
  DiagnoseOutcome,
  SalvageRequest,
  SalvageOutcome,
  Landing,
  FitRequest,
  FitOutcome,
  SeasonRequest,
  SeasonOutcome,
} from '../../../api/crafting';
import { MaterialApi, type MakeupPart } from '../../../api/material';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { CLEAN_TIERS } from '../../../lib/cleanliness/Soilable';
import { CleanserUse } from '../../../lib/cleanliness/CleanserUse';
import Scrap from '../../thing/Scrap';
import CommerceMenu from '../../../lib/commerce/Menu';
import type { BuildContribution, Builds } from '../../../lib/craft/ManualBuild';
import type { Tangible } from '../../../lib/material/Tangible';
import type { Composition } from '../../../lib/material/Composition';
import type { Compounding } from '../../../lib/material/Compounding';
import { BlendIdentity } from '../../../lib/craft/BlendIdentity';
import { CraftingApi } from '../../../api/crafting';
import { AccessApi } from '../../../api/access';

const CraftingApiCallers = SecurityPolicies.FromModule('/api/crafting#CraftingApi',
);

const CATALOGUE_PATH = '/platform/idea/catalogue/RecipeCatalogue';
const EPS = 1e-9;

/** The generic substance an off-spec (recipe-unmatched) build mints. */
const GENERIC_MIXED_MATERIAL = TemplatePaths.genericBlend;

/** The generic substance every derived cooked blend points at. */
const GENERIC_COOKED_MATERIAL = TemplatePaths.genericCooked;

/** The portion an off-spec cooked fill lands in the dish (L). */
const GENERIC_COOKED_PORTION_L = 0.3;

/**
 * The templates a re-meltable lump clones. ⭐ Composition-only for any
 * material (glass keeps its iron, wax its colour, ice its grade); the
 * METAL lump also carries a temper, because heat treatment is a fact
 * about steel (storage-and-ice D17).
 */
const WORKED_LUMP_TEMPLATE = '/stuff/thing/casting/Casting';
const METAL_LUMP_TEMPLATE = '/stuff/thing/casting/metal-casting';

/** The lump a re-meltable piece of `material` comes back as. */
function lumpTemplateFor(material: Material | null | undefined): string {
  return material?.hasTag('metal') ? METAL_LUMP_TEMPLATE : WORKED_LUMP_TEMPLATE;
}

/**
 * Carry one piece's chemistry onto another, each half only where BOTH
 * ends compose it: the fractions where both have a composition, the
 * temper where both can be tempered. ⚠ Local narrowing on two pieces the
 * caller already holds, not a guard re-narrowing a host set.
 */
function carryChemistry(to: Stuff, from: Stuff): void {
  if (MixinApi.isComposition(to) && MixinApi.isComposition(from)) {
    to.setMakeup(from.getMakeup());
  }
  if (MixinApi.isTempered(to) && MixinApi.isTempered(from)) {
    to.setTemper(from.getTemper());
  }
}

/** The template salvage's non-metal yields clone (the fungible stack). */
const SCRAP_TEMPLATE = '/stuff/thing/Scrap';

/** Below this recovered mass (kg) a salvage constituent is dust (lost). */
const SALVAGE_DUST_FLOOR_KG = 0.01;

/** Numeric AppSetting read, falling back to the seeded literal (the
 * `Combustible` dial pattern — pre-warm / test safe). */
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

/** A reachable, graded bulk input candidate. */
interface BottleCandidate {
  stuff: Stuff;
  slot: BulkSlot;
  material: Material | null;
  grade: Grade;
  /** What it is to a recipe; `null` for an empty vessel. */
  offers: Ingredient | null;
}

/** A matched input: the source slot to debit + the measure to draw. */
interface MatchedInput {
  slot: BulkSlot;
  measureL: number;
  /** The litres of it that go back where they came from ({@link pourBack}). */
  returnsL: number;
  /** The drawn substance (feeds the derived blend payload). */
  material: Material | null;
}

/** What of a draw stays in the dish. */
function keptL(m: MatchedInput): number {
  return m.measureL - m.returnsL;
}

/** A reachable discrete/stack item input candidate. */
interface ItemCandidate {
  stuff: Stuff;
  material: Material;
  /** Graded band, or the `fair` fallback for ungraded stock (an Ingot). */
  grade: Grade;
  /** Stack size; 1 for a plain discrete Tangible. */
  quantity: number;
  /** What it is to a recipe. */
  offers: Ingredient;
}

/** A matched item input: the source Stuff + units to consume from it. */
interface MatchedItemInput {
  stuff: Stuff;
  /**
   * The recipe slot this input filled (`head`, `haft`) — the part name an
   * assembly records it under (assembly D3). Set by the craft path's
   * matcher; absent for the manual-build path, which has no slots.
   */
  slotName?: string;
  count: number;
  /** True ⇒ quantity debit (stack); false ⇒ destruct the whole Tangible. */
  stack: boolean;
  /** True ⇒ `count` portions off a cut whole, which stays (food-and-drink D31). */
  portion?: true;
  /** ⭐ Only this much cut or measured off it, kg; the rest of it stays (a cup out of a sack of rice). */
  drawnKg?: number;
  /** ⭐ It filled a poured slot: a fat that had set, and this many liters of it ({@link Ingredient.setLitres}). */
  poursL?: number;
  /** The source's grade (joins the weakest-link derivation). */
  grade: Grade;
  /** The source's Material (flows onto a tangible output's primary). */
  material: Material;
}

/**
 * The live catalogue — `singleton` returns the registered instance (an
 * HMR-replaced or test-reset one included) and clones only on a miss.
 */
async function requireCatalogue(): Promise<RecipeCatalogue> {
  return StuffApi.singleton<RecipeCatalogue>(CATALOGUE_PATH);
}

function toView(recipe: Recipe, verb = ''): RecipeView {
  return {
    recipeId: recipe.getRecipeId(),
    name: recipe.getName(),
    keywords: recipe.getKeywords(),
    verb,
  };
}

/**
 * Resolve the maker from the execution context — **never** off the wire.
 * `'self'` → the command giver (serve/mix). `'fulfilling-bartender'` → a
 * present FULFILLING agent in the giver's (the patron's) location: on
 * shift, in a seat whose house lists `discipline` under `fulfills`, and
 * standing somewhere that house operates (`Employed.isFulfilling`).
 *
 * ⚠⚠ **It used to return the first match in container order**, which is
 * insertion order and means nothing. That was invisible while one venue
 * had one fulfilling seat and became wrong the moment the Hearthworks
 * had three over one business: a player kitchen-hand and the cook both
 * standing in the cookhouse made the answer luck, and the smith — whose
 * house also operates that room — was a legal maker for a stew.
 *
 * Two rules now, in order:
 *
 *  1. ⭐ **The seat must serve the recipe's discipline.** That is what
 *     separates a smith from a cook inside one business, and it is the
 *     only leg that can: the discipline is *credited* downstream, never
 *     *gated*, so a wrongly-picked maker succeeds and is credited with a
 *     trade they do not practise.
 *  2. **Then a stable key**, so the answer is at least the SAME wrong
 *     answer twice rather than a different one each order.
 *
 * ⚠ Rule 2 is a placeholder for arbitration, not arbitration. Two
 * equally-qualified cooks in one kitchen wants a queue or first-free,
 * which is the crew substrate's (`docs/slates/builds/crew-slate.md`);
 * picking the lowest identity path just means Odo always serves and his
 * kitchen-hand never does. Predictable beats arbitrary; neither is
 * right.
 */
/**
 * What `resolveMaker` answers: a maker, or a reason the craft declines —
 * carrying, for `not-learned`, who *could* have made it.
 */
type MakerResolution =
  | { ok: true; maker: Stuff }
  | { ok: false; reason: CraftDeclineReason; detail?: string };

/**
 * ⭐⭐⭐ **Can this maker make this thing?** One read, applied to a player
 * and an NPC identically — which is the property that makes it honest.
 *
 * Two ways to be able, and they are different kinds of thing:
 *
 *  1. **The lived deed** — a chronicle row saying you have made this
 *     before. A player earns this by making it by hand, once, and it is
 *     the only way a player ever earns it. *The hands learn.*
 *  2. **The seeded deed** — your authored dossier licensed work of this
 *     difficulty in this Discipline. Only a dossier writes `claim`-kind
 *     Transcript rows, so this leg is **structurally unavailable to a
 *     player**: twenty hand-built gin-tonics raise a player's lived band
 *     and license nothing by assertion.
 *
 * ⭐ That split is what lets Tolla mix a Manhattan the first time anybody
 * orders one — *a person who has tended this bar for years has made one
 * before* — without handing a player a shortcut past the same work.
 *
 * ⚠ `formidable` is reachable by no dossier at all (`seedRunFor` tops out
 * at `hard`), so the hardest recipes in the realm are hand-only, for
 * everybody. That is a statement, not an oversight.
 */
async function canMakeImpl(maker: Stuff, recipe: Recipe): Promise<boolean> {
  const recipeId = recipe.getRecipeId();
  if (
    recipeId &&
    MixinApi.isPersona(maker) &&
    (await maker.hasDone(RecipeKnowledge.madeKey(recipeId)))
  ) {
    return true;
  }
  const discipline = recipe.getDiscipline();
  const difficulty = recipe.getDifficulty();
  // A recipe with no ladder placement gates on nothing — the serving rows
  // (a pint is poured, not mixed) and a player's own `def`.
  if (!discipline || !difficulty) return true;
  // ⚠ A maker that cannot hold competence at all is NOT gated. The gate
  // asks *has this person learned it*, and a thing that cannot learn is not
  // failing to have learned — a vending machine is not ignorant. Returning
  // false here would silently disable any future non-character maker, which
  // is the quiet kind of wrong.
  if (!MixinApi.isAdvancing(maker)) return true;
  // ⭐ A ROLE's competence is its post's (alpha-places D17): an `Extra`
  // keeps none of its own, so it may make what the seat it is on shift in
  // HERE serves — and nothing else. Found by the Buttonwood's check: *a*
  // barista rostered to a `fulfills: [bartending]` seat read the floor
  // (no dossier) and refused every coffee `not-learned`.
  if (!maker.holdsCompetence()) {
    return MixinApi.isEmployed(maker) && maker.isFulfilling(discipline);
  }
  const band = await maker.seededBandFor(discipline);
  const run = Competence.seedRunFor(band);
  if (!run || run.count <= 0) return false;
  return (
    DIFFICULTIES.indexOf(difficulty as Difficulty) <=
    DIFFICULTIES.indexOf(run.difficulty)
  );
}

/**
 * The present, on-shift, seat-eligible makers in the giver's room — the
 * walk that used to live inside `resolveMaker`, now the caller's so the
 * set can be filtered by capability before anybody is chosen.
 *
 * ⭐⭐ **Somebody else if anybody else; otherwise yourself.** The giver is a
 * candidate **only when nobody else able is present**, which is the one
 * reading that is honest in both directions:
 *
 * - a patron in a staffed bar is never served by themselves, because
 *   somebody was asked and somebody came;
 * - the only able person in the room, asked for something, is the answer.
 *
 * ⚠⚠ **This is why a producer beat could never work.** `cellars` — the
 * fermenting floor's whole crush leg — has the hand force `order <recipe>`
 * off its own work board, and `order` resolves `fulfilling-bartender`. The
 * giver was excluded unconditionally, and every yard outfit rosters exactly
 * ONE hand, so the order declined `no-maker` every time: the hand stood on
 * its own floor, in its own seat, asking a room containing nobody else. No
 * test drove the leg, so nothing said so. ⭐ Self-last rather than
 * self-never fixes it without weakening the staffed case at all — the
 * fallback cannot fire while a second able body is standing there.
 *
 * ⚠ It does mean a player holding a fulfilling seat, alone at the rail, can
 * `order` and be served by themselves. That is correct and carries no
 * loophole: `canMake` refuses them on exactly the terms it refuses an NPC,
 * and `order` still settles the house's charge — so the bartender pays the
 * bar for the drink they poured themselves, which is what a till is for.
 */
function presentFulfillers(giver: Stuff, discipline?: string): Stuff[] {
  // who is acting must be who is named (call-security pass D5)
  AccessApi.requireActor(giver);
  if (!MixinApi.isContainable(giver)) return [];
  const loc = giver.getContainer();
  if (!loc || !MixinApi.isContainer(loc)) return [];
  const able: Stuff[] = [];
  for (const c of loc.getContents()) {
    if (c === giver) continue;
    if (!MixinApi.isEmployed(c)) continue;
    if (!c.isFulfilling(discipline)) continue;
    able.push(c);
  }
  if (able.length) return able;
  // The fallback: nobody else able is here, so the asker may answer.
  if (MixinApi.isEmployed(giver) && giver.isFulfilling(discipline)) {
    return [giver];
  }
  return [];
}

/**
 * The house a fulfilling candidate is on shift for, or null. ⭐ Narrowed on
 * `isBusiness`, not `isOrganization`: the call rule (`OnCallMixin`) is a
 * business's, and an organization that does not trade calls nobody.
 */
function houseOf(candidate: Stuff): (Stuff & Business) | null {
  if (!MixinApi.isEmployed(candidate)) return null;
  for (const e of candidate.getActiveEmployments()) {
    const org = StuffApi.findByTemplatePath(e.organizationPath);
    if (org && MixinApi.isBusiness(org)) return org;
  }
  return null;
}

/**
 * Resolve the maker. ⭐ `'self'` is the giver (mix/serve — you are the
 * one making it). `'fulfilling-bartender'` hands the able set to the
 * **house's own call rule** and lets it say who comes over.
 *
 * ⚠⚠ **What this replaced**: `[...able].sort(by identity path)[0]`. Every
 * player Avatar's identity path begins `/platform/` and every NPC's
 * `/world/`, so the player won every tie forever — and between two NPCs,
 * one of them served every order of the bar's life while the other stood
 * there. See `lib/employment/CallPolicy.ts`.
 */
async function resolveMaker(
  mode: MakerMode,
  recipe: Recipe,
): Promise<MakerResolution> {
  const giver = (ExecutionContextApi.getActingAuthor() ?? null) as Stuff | null;
  if (!giver) return { ok: false, reason: 'no-maker' };
  if (mode === 'self') {
    return { ok: true, maker: giver };
  }

  const discipline = recipe.getDiscipline() || undefined;
  const fulfilling = presentFulfillers(giver, discipline);
  if (fulfilling.length === 0) return { ok: false, reason: 'no-maker' };

  const able: Stuff[] = [];
  for (const c of fulfilling) {
    if (await canMakeImpl(c, recipe)) able.push(c);
  }

  // ⭐⭐ Somebody is tending the bar and NONE of them knows this drink. That
  // is a different answer from "nobody is here", and the difference is the
  // whole of lens 3b: a house offering something its staff cannot make is a
  // standing vacancy, and the refusal has to say so by name.
  if (able.length === 0) {
    return {
      ok: false,
      reason: 'not-learned',
      detail: couldHave(fulfilling, recipe),
    };
  }

  // ⚠ One house per call. Every shipped venue has one house per room, but a
  // shared room with two fulfilling houses must DECLINE rather than route
  // the call to whichever candidate `getContents()` happened to yield
  // first — which is the defect this whole wave retires, wearing a
  // different hat.
  const houses = new Set<Stuff>();
  for (const c of able) {
    const h = houseOf(c);
    if (h) houses.add(h as unknown as Stuff);
  }
  if (houses.size === 0) return { ok: false, reason: 'no-maker' };
  if (houses.size > 1) {
    return { ok: false, reason: 'ambiguous-house' };
  }
  const house = [...houses][0] as unknown as Stuff & Business;
  const verdict = house.callFor({ patron: giver, candidates: able });
  if (!verdict.ok) {
    return {
      ok: false,
      reason: verdict.reason === 'no-call-policy' ? 'no-call-policy' : 'no-maker',
    };
  }
  return { ok: true, maker: verdict.chosen };
}

/**
 * Who *could* have made it, for the refusal's `detail`. ⭐ Present able
 * makers first, then the house's roster holders who can, then nobody —
 * because "come back at two, Jory can make that" is a different and much
 * better answer than "no".
 */
function couldHave(fulfilling: readonly Stuff[], recipe: Recipe): string {
  const house = fulfilling.length ? houseOf(fulfilling[0]!) : null;
  if (!house) return '';
  const names: string[] = [];
  for (const assignment of house.getRoster().getAssignments()) {
    const who = StuffApi.findByTemplatePath(assignment.assignee);
    if (!who) continue;
    const serves = house.getPosition(assignment.positionKey)?.fulfills ?? [];
    const discipline = recipe.getDiscipline();
    if (discipline && !serves.includes(discipline)) continue;
    names.push(who.getPresentation());
  }
  return names.join(', ');
}

/**
 * The gather walk's yield: bulk holders, tools, discrete/stack items, and
 * the glass pool (every Crafted bulk vessel in reach — a claimed glass is
 * the output form; a glass is never an input).
 */
interface GatheredMatter {
  bottles: BottleCandidate[];
  tools: (Stuff & Tooled)[];
  items: ItemCandidate[];
  glasses: Stuff[];
  /**
   * ⭐ MADE things in reach — tools and crafted goods — that a recipe may
   * consume only as a declared PART (assembly D3). Never ordinary stock:
   * a smith's hammer is not "metal" for the next nail. A slot draws from
   * here only when the output's bill names a part of the slot's name, and
   * only a thing that IS that part (its row, or its keyword).
   */
  parts: ItemCandidate[];
  /**
   * ⭐ Tools the maker CARRIES but cannot use where they sit (D-W10-1): in
   * a shut holder, or packed in something on the back — kept so a refusal
   * can name the next command (`open satchel`) instead of "no kit".
   */
  behind: (Stuff & Tooled)[];
  /** What of all this the maker has on them, to hand. */
  carried: Set<Stuff>;
}

/**
 * ⭐ What the maker carries that is to hand where it sits (size and
 * carrying D-W10-1; D17's one rule of reach): held, worn, and in an open
 * pocket, pouch or satchel on them or hung there — the carried tree of
 * `PerceptionApi.reach`, narrowed by `reachableAmong` (a shut holder or a
 * pack on the back refuses, `Containable.reachRefusal`). `behind` is the
 * rest of the carried tree. Until the finalize fix this read the maker's
 * top-level contents only, so a kit in a worn satchel (W9: a bag's thing is
 * the BAG's contents) was invisible to a mend.
 */
function carriedToHand(maker: Stuff): { near: Stuff[]; behind: Stuff[] } {
  const carried = PerceptionApi.reach(maker, { pools: ['inventory'] }).map((r) => r.stuff);
  const near = PerceptionApi.reachableAmong(maker, carried);
  const ids = new Set(near.map((x) => x.stuffId));
  return { near, behind: carried.filter((x) => !ids.has(x.stuffId)) };
}

/**
 * The glass-pool surface `CraftVessel` carries (duck-typed — the kernel
 * never names the platform class). A vessel without it is claimable
 * whenever its bulk is empty.
 */
interface PoolGlass {
  isClaimable(): boolean;
  markUsed(): void;
  setTechnique(value: string): void;
  setIce(kg: number, form: string, meltK?: number, latentJPerKg?: number): void;
  clearIce(): void;
}

function asPoolGlass(stuff: Stuff): Partial<PoolGlass> {
  return stuff as unknown as Partial<PoolGlass>;
}

/**
 * Claim the output vessel from the pool: the first reachable clean,
 * empty one of the recipe's output **kind**. Null when the pool has none
 * — the diegetic `no-glass` decline ("no clean coupe"), the bound that
 * makes bussing and washing real work.
 *
 * ⭐ The match is the **vessel kind** (`category` on `BulkableMixin`),
 * not the template path, with the path as the fallback for a row that
 * declares no kind. That is what makes a washed-out vessel and a
 * factory-fresh one the same input to a fill — which is what a real
 * line does, and what the whole returns loop depends on. Matching the
 * path meant a drained can of cola could never be refilled: it would be
 * walked straight past in favour of a can nobody had drunk from, and an
 * emptied vessel was economically dead the moment it was emptied.
 *
 * `wantKind` is the output row's own `category`, resolved by the caller
 * (a template read, so this stays synchronous over the gathered pool).
 */
/**
 * The **vessel kind** the recipe's output row declares (`can`, `coupe`,
 * `keg`), or `''` for a row that declares none — in which case
 * {@link claimGlass} falls back to matching the template path, the
 * behaviour before kinds existed.
 *
 * Read from the template row rather than from an instance: the pool may
 * hold nothing but drained products, which is exactly the case the kind
 * exists to serve.
 */
async function outputVesselKind(recipe: Recipe): Promise<string> {
  const row = await Template.findByPath(recipe.getOutputTemplate());
  const kind = (row?.data as { category?: unknown } | undefined)?.category;
  return typeof kind === 'string' ? kind : '';
}

/**
 * ⭐⭐ **A vessel filled by a recipe becomes the recipe's product.** The
 * pool claims by vessel KIND (`claimGlass`), so the sack a loaf is pounded
 * into may be a plain `sack` (or a drained salt sack); filled, it is a
 * sack of sugar, and everything that identifies goods (a counter's lines,
 * a hand's `carries:`, a price, the census, `buy sugar`) must see one.
 * Its identity (the row path, the census key, its name, keywords and
 * description) is taken from the product row; what it holds, its grade,
 * its maker and its wear stay its own. Succession, not a re-mint: the
 * sack is the same sack (sugar, 2026-10-27: the Sugar House filled plain
 * sacks no counter, hand or bar would ever recognize).
 *
 * Only when the recipe names a PRODUCT, a row that authors what it is
 * full of (`interiorMaterial`): a bar's recipe names its glass, and a
 * crystal coupe must not become a plain one by holding a martini.
 */
async function becomeProduct(vessel: Stuff, productPath: string): Promise<void> {
  if (vessel.getTemplatePath() === productPath) return;
  const row = await Template.findByPath(productPath);
  const data = (row?.data ?? {}) as Record<string, unknown>;
  if (typeof data.interiorMaterial !== 'string' || data.interiorMaterial === '') return;
  vessel.setTemplatePath(productPath);
  const text = (k: string): string | null =>
    typeof data[k] === 'string' && data[k] !== '' ? (data[k] as string) : null;
  if (MixinApi.isCirculating(vessel) && text('censusKey')) vessel.setCensusKey(text('censusKey')!);
  if (MixinApi.isVisible(vessel)) {
    if (text('shortDescription')) vessel.setShortDescription(text('shortDescription')!);
    if (text('longDescription')) vessel.setLongDescription(text('longDescription')!);
    if (text('register')) vessel.setRegister(text('register') as Parameters<typeof vessel.setRegister>[0]);
  }
  if (MixinApi.isPerceptible(vessel)) {
    if (Array.isArray(data.keywords)) vessel.setKeywords(data.keywords.map(String));
    if (text('primaryKeyword')) vessel.setPrimaryKeyword(text('primaryKeyword')!);
  }
}

/** Litres a vessel still has room for; unsized ⇒ no limit. */
function roomL(vessel: Stuff): number {
  const slot = BulkableApi.slotFor(vessel, undefined);
  if (!slot) return 0;
  const cap = slot.getCapacity();
  return cap === null ? Infinity : cap.rawValue() - slot.getAmount().rawValue();
}

function claimGlass(
  gathered: GatheredMatter,
  recipe: Recipe,
  wantKind: string,
  needL = 0,
): Stuff | null {
  const matches = (g: Stuff): boolean => isVesselFor(g, recipe, wantKind) && (needL <= 0 || roomL(g) >= needL - EPS);
  // A house-made intermediate (an authored `outputMaterial`: pressed
  // juice, the syrup) TOPS UP a reachable bottle of the same template
  // already holding that material — the day's lime juice is one bottle,
  // not a bottle per lime. Such a bottle is a bulk SOURCE by then (see
  // `collectCandidate`), so it is found among the bottles, not the glasses.
  const authored = recipe.getOutputMaterial();
  if (authored) {
    for (const b of gathered.bottles) {
      if (!matches(b.stuff)) continue;
      if (b.slot.getMaterialPath() !== authored) continue;
      if (b.slot.available() <= EPS) continue;
      return b.stuff;
    }
  }
  return claimableGlasses(gathered, recipe, wantKind).find(matches) ?? null;
}

/** Whether `g` is the kind of vessel the recipe is served in; its row's path where that row names no kind. */
function isVesselFor(g: Stuff, recipe: Recipe, wantKind: string): boolean {
  return wantKind
    ? MixinApi.isVesselKind(g) && g.getCategory() === wantKind
    : g.getTemplatePath() === recipe.getOutputTemplate();
}

/** Every clean, empty vessel in reach of the kind the recipe is served in. */
function claimableGlasses(gathered: GatheredMatter, recipe: Recipe, wantKind: string): Stuff[] {
  return gathered.glasses.filter((g) => {
    if (!isVesselFor(g, recipe, wantKind)) return false;
    const pool = asPoolGlass(g);
    return typeof pool.isClaimable === 'function'
      ? pool.isClaimable()
      : MixinApi.isBulkable(g) && g.isBulkEmpty('interior');
  });
}

/**
 * ⭐ **The last-resort cook vessel** — the pot the food was made in.
 *
 * Reached only when the dish pool has nothing clean: a meal must land
 * SOMEWHERE, and "no clean bowl" cancelling dinner would be a worse lie
 * than eating out of the pot. Prefers a vessel that was actually used as
 * an instrument for this craft (the matched `pot`), then any claimable
 * pool vessel in reach.
 *
 * ⚠ It must be soiled by the fill like any other claim, or the fallback
 * would sit outside the wash loop and the pot would never need cleaning.
 * `finishGlass` / `mintVessel` do that for every vessel alike.
 */
function claimCookVessel(
  gathered: GatheredMatter,
  usedTools: readonly (Stuff & Tooled)[],
): Stuff | null {
  const claimable = (v: Stuff): boolean => {
    const pool = asPoolGlass(v);
    return typeof pool.isClaimable === 'function'
      ? pool.isClaimable()
      : MixinApi.isBulkable(v) && v.isBulkEmpty('interior');
  };
  for (const tool of usedTools) {
    if (MixinApi.isBulkable(tool) && claimable(tool)) return tool;
  }
  for (const g of gathered.glasses) {
    if (claimable(g)) return g;
  }
  return null;
}

/**
 * Whether a Crafted discrete is EDIBLE MATTER — food by its own material
 * (`MixinApi.hasEdibility`, the surface `eat`/metabolism already
 * consume). The maker's mark on a lime says who grew it, not what it is:
 * **the distinction is the material, not a flag** (the D3 precedent, the
 * same rule the crafted-bulkable branch applies to a bottle of pressed
 * juice). A marked roast gathers too — leftovers feeding the next dish
 * is deliberate.
 */
function isEdibleMatter(c: Stuff): boolean {
  if (!MixinApi.isTangible(c)) return false;
  const material = c.getMaterial();
  return material !== null && MixinApi.hasEdibility(material);
}

/**
 * Whether `c` qualifies as a discrete/stack item-input candidate: a
 * Material-bearing Tangible that is raw *matter*, not capital or a made
 * form — not a tool (the anvil never feeds the forge), not crafted
 * NON-FOOD (a grown, marked lime is still matter — see
 * {@link isEdibleMatter}), not a graded bottle (those are bulk
 * candidates), not a container (the pantry chest is reached *into*,
 * never consumed), and not something living.
 */
function isItemCandidate(c: Stuff): boolean {
  return (
    MixinApi.isTangible(c) &&
    c.getMaterial() !== null &&
    !MixinApi.isTool(c) &&
    // ⭐ A crafted thing is a finished good, not stock — EXCEPT converted
    // wood (a billet, a board, a stave): it is stamped because somebody
    // rove or sawed it, and it exists to be worked. The seasoning axis is
    // what marks it (composed by `Timber` alone, assembly D12). ⭐ And
    // except what melts back: an ingot, a casting, a lump of raw rubber is
    // made (B95: a casting has a maker and a grade) and exists to be
    // worked — the melt is what makes it stock.
    (!MixinApi.isCrafted(c) || isEdibleMatter(c) || MixinApi.isSeasoning(c) || MixinApi.isMeltable(c)) &&
    !MixinApi.isContainer(c) &&
    !MixinApi.isBulkable(c) &&
    !MixinApi.isOrganism(c)
  );
}

/** Sort/partition one reachable Stuff into the gathered pools. */
async function collectCandidate(
  c: Stuff,
  into: GatheredMatter,
  recipes: RecipeCatalogue | null,
): Promise<void> {
  // ⭐ Its heat first: what it holds may have set since anybody looked, and a
  // recipe that matched it as a pour would find nothing there to draw.
  if (MixinApi.isBulkable(c) && MixinApi.isThermal(c)) await c.settled();
  // …and what set in a crock is still in the crock.
  if (MixinApi.isCrafted(c) && MixinApi.isBulkable(c) && MixinApi.isContainer(c) && c.isBulkEmpty('interior')) {
    for (const lump of c.getContents()) {
      const material = MixinApi.isTangible(lump) ? lump.getMaterial() : null;
      if (material !== null && new Ingredient(lump, material).setLitres() > 0) await collectCandidate(lump, into, recipes);
    }
  }
  const making = (path: string | null): readonly string[] => recipes?.wordsMaking(path ?? '') ?? [];
  if (MixinApi.isTool(c)) into.tools.push(c);
  // A Crafted bulk vessel is a glass — the output pool — and, with something in
  // it, a source as well (food-and-drink D23): the sauce on the counter is
  // stock for the pizza. ⚠ A martini is not the base of the next one all the
  // same: a batch with no substance of its own answers only to the recipe that
  // names it, and to nobody but its owner (`Ingredient`).
  if (MixinApi.isCrafted(c) && MixinApi.isBulkable(c)) {
    if (c.isBulkEmpty('interior') || !BulkableApi.slotFor(c, undefined)?.getMaterialPath()) {
      into.glasses.push(c);
      return;
    }
  }
  // Any bulk holder is a source: a graded batch at its band, an ungraded
  // one (the water tap, the ice bin, a mug) at `fair` — the same
  // fallback an ungraded item input gets.
  if (MixinApi.isBulkable(c)) {
    const slot = BulkableApi.slotFor(c, undefined);
    if (slot) {
      const mpath = slot.getMaterialPath();
      const material = mpath ? await StuffApi.singleton<Material>(mpath) : null;
      // ⭐ The batch's grade is its payload's (matter-model-overlaps D2),
      // never the bottle's own making.
      const band = slot.getPayload()?.grade;
      into.bottles.push({
        stuff: c,
        slot,
        material,
        grade: band ? Grade.of(band) : Grade.of('fair'),
        offers: material ? new Ingredient(c, material, slot, making(mpath)) : null,
      });
      return;
    }
  }
  if (
    MixinApi.isTangible(c) &&
    (MixinApi.isTool(c) || (MixinApi.isCrafted(c) && !isEdibleMatter(c))) &&
    !MixinApi.isBulkable(c) &&
    !MixinApi.isOrganism(c)
  ) {
    const material = c.getMaterial();
    if (material) {
      into.parts.push({
        stuff: c,
        material,
        grade: MixinApi.isGraded(c) ? c.getGrade() : Grade.of('fair'),
        quantity: MixinApi.isStackable(c) ? c.getQuantity() : 1,
        offers: new Ingredient(c, material, null, making(material.getTemplatePath())),
      });
    }
  }
  if (isItemCandidate(c) && MixinApi.isTangible(c)) {
    const material = c.getMaterial();
    if (!material) return;
    into.items.push({
      stuff: c,
      material,
      // An ungraded item (an Ingot) derives at `fair` — the
      // deriveAtFixedControl fallback made explicit per candidate.
      grade: MixinApi.isGraded(c) ? c.getGrade() : Grade.of('fair'),
      quantity: MixinApi.isStackable(c) ? c.getQuantity() : 1,
      offers: new Ingredient(c, material, null, making(material.getTemplatePath())),
    });
  }
}

/**
 * Gather the reachable inputs + tools: the room's direct contents (items
 * resting on a surface already have `container = the room`), the maker's
 * own inventory, and one-level descent into **open** containers in the
 * room. A Sealable-closed (or locked) container never feeds a craft —
 * open-ness is the switch; a non-Sealable room container counts as
 * always-open. Containers carried *by other agents* are never descended
 * into (the maker's own inventory is the only carried rung).
 *
 * `recipes` lets a slot that names a recipe find what it makes; a mend asks for
 * none.
 *
 * Each bottle's bulk Material is **ensure-loaded** via `StuffApi.singleton`
 * (not the sync `slot.getMaterial()`): a Material singleton is created
 * lazily on first reference, and crafting is the first live in-room bulk-
 * material consumer, so the registry may not hold it yet. Loading it here
 * also makes the later sync reads (the drinker's `drink`) resolve.
 */
async function gatherMatter(
  location: Stuff,
  maker: Stuff,
  recipes: RecipeCatalogue | null = null,
): Promise<GatheredMatter> {
  const gathered: GatheredMatter = {
    bottles: [],
    tools: [],
    items: [],
    glasses: [],
    parts: [],
    behind: [],
    carried: new Set(),
  };
  if (!MixinApi.isContainer(location)) return gathered;
  for (const c of location.getContents()) {
    if (c === maker) continue;
    await collectCandidate(c, gathered, recipes);
    // Open-container descent (one level). Skip agents (a maker NPC's or
    // bystander's inventory is theirs) — only inanimate room containers.
    // A glass is a container too (its garnish) — never descended: the
    // olive in a served martini is not the next martini's garnish.
    // ⚠ Nor a COUNTER: goods for sale are the shop's until they are
    // bought. The timber yard's seasoned blanks were carved in place of
    // the smith's own green one — and taken unpaid (the assembly drive).
    if (
      MixinApi.isContainer(c) &&
      !MixinApi.isOrganism(c) &&
      !MixinApi.isCrafted(c) &&
      !MixinApi.isPricedOffer(c) &&
      !MixinApi.isHeldGoodsShelf(c) &&
      (!MixinApi.isSealable(c) || c.isOpen())
    ) {
      for (const inner of c.getContents()) {
        await collectCandidate(inner, gathered, recipes);
      }
    }
  }
  // The maker's own carried things, where they sit (D-W10-1): held kit and
  // carried stock, and what is in an open pocket or satchel on them.
  const carried = carriedToHand(maker);
  for (const c of carried.near) {
    gathered.carried.add(c);
    await collectCandidate(c, gathered, recipes);
  }
  for (const c of carried.behind) if (MixinApi.isTool(c)) gathered.behind.push(c);
  return gathered;
}

/**
 * Resolve a player-typed `with <brand>` token to a mark's **path**, once
 * per craft.
 *
 * ⭐ This is the ONLY place a word is matched, and it is the sanctioned
 * one: a token the player typed, resolved at the command boundary
 * against the brands that actually exist. Everything downstream compares
 * `brand` for equality — identity, not prose.
 *
 * It replaced `material.getName().toLowerCase().includes(brand)`, which
 * asked whether a MATERIAL's display name contained the token: `with
 * crow` matched Crowsfoot and anything else spelled with a crow in it,
 * and a mark carried by the bottle rather than the liquid could never
 * match at all. See docs/antipatterns.md § Keywords Where You Mean
 * Identity.
 */
function resolveBrandPath(token: string): string | null {
  // ⭐ A mark by the one rule (naming overhaul D-C5 rule 4): its key, its
  // name and their words begin-match — `crowsfoot` for `crowsfoot-gin`,
  // `hollis` for `old-hollis`; a tie keeps the first by key.
  if (token.trim() === '') return null;
  const brands = [...CorpoApi.listBrands()].sort((a, b) => a.key.localeCompare(b.key));
  const answer = GrammarApi.nameAmong(
    token,
    brands.map((b) => ({ value: b.path, keywords: [b.key, b.key.replace(/-/g, ' '), b.name].map((k) => k.toLowerCase()), title: b.name })),
  );
  return answer.kind === 'one' ? answer.one : answer.kind === 'tie' ? answer.tie[0]! : null;
}

/**
 * Does this candidate carry the mark? The mark lives on the **bottle**
 * (`brand`, `BrandedMixin`) — a brand is a mark somebody owns, not a
 * property of the liquid, which is the whole point of private label:
 * Old Hollis and Veshko's unbranded rail hold the SAME material.
 */
function carriesBrand(stuff: Stuff, brandPath: string): boolean {
  return CorpoApi.brandOf(stuff)?.path === brandPath;
}

/**
 * Pick the input bottle for one recipe slot, among those it may draw on
 * ({@link drawable}): enough un-claimed reachable volume. Honors a resolved `with <brand>`
 * preference (matched on the bottle's mark, never on the liquid's name),
 * then highest grade. `claimed` tracks per-bottle draw so two slots of the
 * same category don't double-claim the same litres.
 */
/**
 * ⭐ **The medium's phase ceiling** — the heat a cooking medium can carry
 * into the food, however hot the fire is. Water pins at its **boiling
 * point** (the excess goes into steam, not into the stew); a fat pins at
 * its **smoke point** (past it the fat breaks down, which is a different
 * thing happening, not a hotter version of this one).
 *
 * The medium is whichever material carries the recipe's tag, and the ceiling
 * is the lower of the two limits it tabulates, so nothing here knows a medium
 * word. `0` when it tabulates neither (sand) — no cap, the fire wins. Syrup's
 * elevated boiling point needs no special case: it rides its own row.
 */
function mediumCapK(material: Material | null): number {
  if (!material) return 0;
  const limits = [
    MixinApi.hasCombustion(material) ? material.getSmokePoint().rawValue() : 0,
    MixinApi.hasVolatility(material) ? material.getBoilingPoint().rawValue() : 0,
  ].filter((k) => k > 0);
  return limits.length > 0 ? Math.min(...limits) : 0;
}

/**
 * The matched input actually carrying the medium — found by the medium's
 * own TAG on the Material (`water` ships on water; a cooking fat authors
 * `fat`), never by slot name. No such input ⇒ the recipe cannot be worked
 * at all: you cannot boil without water.
 */
function findMediumMaterial(
  medium: string,
  matched: readonly MatchedInput[],
  matchedItems: readonly MatchedItemInput[],
): Material | null {
  for (const m of matched) {
    const held = mediumIn(medium, m.material, m.slot.getPayload()?.makeup);
    if (held) return held;
  }
  for (const m of matchedItems) if (m.material.hasTag(medium)) return m.material;
  return null;
}

/**
 * The part of a pour that carries the medium: the pour's own substance, or, in
 * a batch with none of its own, whatever in it does (a broth boils as the water
 * it is).
 */
function mediumIn(
  medium: string,
  material: Material | null,
  makeup: readonly CompositionEntry[] | undefined,
): Material | null {
  if (material?.hasTag(medium)) return material;
  const path = material?.getTemplatePath();
  if (path !== GENERIC_MIXED_MATERIAL && path !== GENERIC_COOKED_MATERIAL) return null;
  for (const e of makeup ?? []) {
    const part = MaterialApi.materials().peek(e.materialPath);
    if (part?.hasTag(medium)) return part;
  }
  return null;
}

/** Whether a medium candidate's phase ceiling clears the recipe's demand. */
function capClears(stages: readonly RecipeStage[], material: Material): boolean {
  const cap = mediumCapK(material);
  return stages.every((s) => !s.medium || !material.hasTag(s.medium) || cap === 0 || cap >= s.requiresHeatK);
}

/**
 * Of what is offered, what one fill of a slot may draw on (`Recipe.choose`):
 * the things the cook named; else whatever answers and is this cook's to take
 * ({@link Ingredient.isOpenTo}).
 */
function drawable<C extends { stuff: Stuff; offers: Ingredient | null }>(
  fill: SlotFill,
  pool: readonly C[],
  cook: Stuff,
  carried: ReadonlySet<Stuff>,
): C[] {
  const named = new Set(fill.wants.map((w) => w.stuff));
  return pool.filter(
    ({ stuff, offers }) =>
      offers !== null &&
      fill.slot.takes(offers, fill.asks) &&
      (named.size > 0 ? named.has(stuff) : offers.isOpenTo(cook, carried.has(stuff))),
  );
}

function pickCandidate(
  need: number,
  bottles: BottleCandidate[],
  claimed: Map<Stuff, number>,
  brandPath: string | null,
  stages: readonly RecipeStage[] = [],
): BottleCandidate | null {
  const eligible = bottles.filter(
    (b) =>
      b.slot.available() - (claimed.get(b.stuff) ?? 0) >= need - EPS &&
      // ⭐ **A cook reaches for a fat that will take the heat.** Without
      // this the rail rule below (take the cheapest sufficient) picks the
      // first liquid carrying the medium's tag, and a bottle of olive oil
      // standing beside a crock of tallow makes a 470 K cutlet decline —
      // saying "not hot enough" about a fire that was, and a fat that
      // would have been. A medium that cannot carry the recipe's heat is
      // not a cheaper option; it is not an option.
      (b.material === null || capClears(stages, b.material)),
  );
  if (eligible.length === 0) return null;
  eligible.sort((x, y) => {
    if (brandPath) {
      const bx = carriesBrand(x.stuff, brandPath) ? 1 : 0;
      const by = carriesBrand(y.stuff, brandPath) ? 1 : 0;
      if (bx !== by) return by - bx;
    }
    // ⭐ An UNNAMED pour takes the cheapest liquid that still clears the
    // recipe's `minGrade` — the rail. That is what a bar does, and it is
    // what makes stocking a decision: your well determines the margin on
    // every drink nobody specified, which is most of them, while a good
    // bottle is not squandered on someone who did not ask for it. Ask
    // for it by name (`with crowsfoot`) and the branch above overrides.
    return x.grade.compareTo(y.grade);
  });
  return eligible[0]!;
}

/**
 * Pick the item inputs for one discrete/stack slot, among those it may draw on
 * ({@link drawable}): enough un-claimed units across them. Honors a `with <brand>`
 * preference, then the LOWEST sufficient grade (the rail — see
 * `pickBulkInput`); greedy across sources until the slot's
 * `count` (or weight) is covered (a stack covers many units, a discrete Tangible one).
 * `claimedUnits` tracks per-source draw so two slots never double-claim.
 * ⭐ A slot that asks a WEIGHT takes only that weight off a thing much bigger
 * than it: a cup out of a sack of rice, a knob off a lump of suet
 * ({@link RecipeSlot.cutFrom}).
 * Returns the matched draws, or null when the slot cannot be covered.
 */
function pickItemInputs(
  slot: Pick<RecipeSlot, 'isFilledBy' | 'cutFrom'>,
  items: ItemCandidate[],
  claimedUnits: Map<Stuff, number>,
  brandPath: string | null,
  preferred: Stuff | null = null,
  divides = false,
): MatchedItemInput[] | null {
  // ⭐ A cut whole is as many as its portions: *one cheese* is a wedge.
  const cutWhole = (c: ItemCandidate): (Stuff & Portioned) | null =>
    divides && MixinApi.isPortioned(c.stuff) && c.stuff.isCut() && c.stuff.getPortions() > 1 ? c.stuff : null;
  const held = (c: ItemCandidate): number => cutWhole(c)?.getPortionsLeft() ?? c.quantity;
  const eligible = items.filter((i) => held(i) - (claimedUnits.get(i.stuff) ?? 0) > 0);
  if (eligible.length === 0) return null;
  eligible.sort((x, y) => {
    // ⭐ The named target first, ahead of everything: an act performed on
    // a particular thing is performed on THAT thing. Without this, drying
    // a cut you had just salted could pick the plain one off the table
    // and hurdles could never be stacked deliberately.
    if (preferred) {
      const px = x.stuff === preferred ? 1 : 0;
      const py = y.stuff === preferred ? 1 : 0;
      if (px !== py) return py - px;
    }
    if (brandPath) {
      const bx = carriesBrand(x.stuff, brandPath) ? 1 : 0;
      const by = carriesBrand(y.stuff, brandPath) ? 1 : 0;
      if (bx !== by) return by - bx;
    }
    // Cheapest sufficient first, as above — the bruised lime goes in the
    // daiquiri and the good one stays for the guest who asks.
    return x.grade.compareTo(y.grade);
  });
  const picked: MatchedItemInput[] = [];
  let pieces = 0;
  let kg = 0;
  for (const cand of eligible) {
    if (slot.isFilledBy(pieces, kg)) break;
    const avail = held(cand) - (claimedUnits.get(cand.stuff) ?? 0);
    if (avail <= 0) continue;
    const whole = cutWhole(cand);
    const each = whole?.portionKg() ?? (MixinApi.isTangible(cand.stuff) ? cand.stuff.getMass().rawValue() : 0);
    const wantedKg = divides && !MixinApi.isStackable(cand.stuff) ? slot.cutFrom(each, kg) : 0;
    if (wantedKg > 0) {
      claimedUnits.set(cand.stuff, held(cand));
      picked.push({
        stuff: cand.stuff,
        count: 1,
        stack: false,
        drawnKg: wantedKg,
        grade: cand.grade,
        material: cand.material,
      });
      kg += wantedKg;
      pieces++;
      break;
    }
    let take = 0;
    while (take < avail && !slot.isFilledBy(pieces, kg)) {
      take++;
      pieces++;
      kg += each;
    }
    claimedUnits.set(cand.stuff, (claimedUnits.get(cand.stuff) ?? 0) + take);
    picked.push({
      stuff: cand.stuff,
      count: take,
      stack: MixinApi.isStackable(cand.stuff),
      ...(whole !== null ? { portion: true as const } : {}),
      grade: cand.grade,
      material: cand.material,
    });
  }
  return slot.isFilledBy(pieces, kg) ? picked : null;
}

/**
 * ⭐ A poured slot nothing pours for, filled off a food that SET: a cook in a cold
 * kitchen cuts the lard. The same measure, by weight; `null` when there is not
 * enough of it.
 */
function pickSet(
  fill: SlotFill,
  need: number,
  items: readonly ItemCandidate[],
  claimedUnits: Map<Stuff, number>,
  brandPath: string | null,
  cook: Stuff,
  carried: ReadonlySet<Stuff>,
): MatchedItemInput[] | null {
  const hard = items.filter(({ stuff, offers }) =>
    offers.setLitres() > 0 &&
    fill.slot.takes({ kind: 'bulk', tags: offers.tags, madeBy: offers.madeBy, grade: offers.grade }, fill.asks) &&
    (fill.wants.length > 0 ? fill.wants.some((w) => w.stuff === stuff) : offers.isOpenTo(cook, carried.has(stuff))));
  const first = hard[0];
  if (first === undefined || !(need > 0)) return null;
  // One substance: a measure of butter is not half lard.
  const same = hard.filter((c) => c.material === first.material);
  const needKg = bulkPartKg(first.material, need);
  const picked = pickItemInputs(
    { isFilledBy: (_pieces, kg) => kg >= needKg - EPS, cutFrom: (eachKg, kg = 0) => (eachKg > needKg - kg ? needKg - kg : 0) },
    same, claimedUnits, brandPath, null, true,
  );
  return picked?.map((m) => ({ ...m, poursL: matchedItemKg(m) / (bulkPartKg(m.material, 1) || 1) })) ?? null;
}

/**
 * Move what the inputs were carrying onto the tools the working used.
 *
 * ⭐ The mechanism is the board's, generalized: a surface that worked on
 * contaminated matter carries it to whatever it works on next. Which tools
 * can hold a load is a CLASS decision (`KitchenTool` does, `Tool` does
 * not), so this offers it to all of them and the host set decides.
 */
function contaminateTools(
  usedTools: readonly Stuff[],
  matched: readonly MatchedInput[],
  matchedItems: readonly MatchedItemInput[],
): void {
  const targets = usedTools.filter((t) => MixinApi.isContaminable(t));
  if (targets.length === 0) return;
  const parts: { loads: PathogenLoads; weight: number }[] = [];
  for (const m of matched) {
    if (m.measureL > 0) {
      parts.push({ loads: new Contamination(m.slot).loads(), weight: m.measureL });
    }
  }
  for (const m of matchedItems) {
    parts.push({
      loads: MixinApi.isContaminable(m.stuff) ? m.stuff.getPathogenLoads() : {},
      weight: Math.max(0.1, m.count),
    });
  }
  const carried = Contamination.blendAll(parts);
  if (Contamination.isClean(carried)) return;
  for (const tool of targets) {
    if (!MixinApi.isContaminable(tool)) continue;
    const have = tool.getPathogenLoads();
    tool.setPathogenLoads(Contamination.blend(carried, 1, have, 1));
  }
}

/** The flora a dirty board, knife or hand puts on food (D14). */
const KITCHEN_FLORA = 'staph-aureus';

/**
 * ⭐ **The kitchen tier** (cleanliness D14) — the mirror of
 * {@link contaminateTools}: what the kit and the hands put INTO the food.
 * Each Soilable tool short of `sanitised` inoculates it by how far short
 * (`kitchen.surfaceInoculum × (1 − rank/4)`, raw or dirty the whole dose,
 * merely clean three quarters), and the maker's hands by how dirty they
 * are. Added before the working's kill, so a stew boiled long enough is
 * safe however dirty the board, and a salad cut on it is not.
 */
function kitInoculum(
  tools: readonly Stuff[],
  maker: Stuff | null,
): PathogenLoads {
  const dose = kitchenSurfaceInoculum();
  let loads: PathogenLoads = {};
  const sanitised = CLEAN_TIERS.indexOf('sanitised');
  for (const tool of tools) {
    if (!MixinApi.isSoilable(tool)) continue;
    const idx = CLEAN_TIERS.indexOf(tool.cleanTier());
    if (idx >= sanitised) continue;
    const rank = Math.max(0, idx - 1);
    loads = Contamination.contaminate(loads, KITCHEN_FLORA, dose * (1 - rank / 4));
  }
  if (maker !== null && MixinApi.isHygienic(maker)) {
    const dirt = 1 - maker.handCleanliness();
    if (dirt > 0.05) {
      loads = Contamination.contaminate(loads, KITCHEN_FLORA, dose * dirt);
    }
    // ⭐ …and what an unwashed hand carries from somebody's gut, whole
    // (sanitation D19): the cook who did not wash after the toilet puts
    // the organism into the food. Contact adds.
    for (const [organism, load] of Object.entries(maker.handInoculum().loads())) {
      loads = Contamination.contaminate(loads, organism, load);
    }
  }
  return loads;
}

/**
 * ⭐ What the maker's hands carried that is still alive in the batch
 * (sanitation D19), re-sourced to the maker — the hands that put it there.
 * `null` when nothing they carried survived the making (or they carried
 * nothing).
 */
function handCarriedInto(
  pathogens: PathogenLoads,
  hands: CarriedLoads | null,
  maker: string,
): CarriedRecord | null {
  if (hands === null || hands.isEmpty() || maker === '') return null;
  const act = ExecutionContextApi.getCurrentAct();
  const out: Record<string, CarriedLoad> = {};
  for (const organism of hands.organisms()) {
    const load = pathogens[organism] ?? 0;
    if (load > 0) out[organism] = { load, from: maker, actId: act?.actId ?? null };
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Add an inoculum to a load map — contact adds, it does not average. */
function withInoculum(loads: PathogenLoads, added: PathogenLoads): PathogenLoads {
  const out: PathogenLoads = { ...loads };
  for (const [k, v] of Object.entries(added)) {
    out[k] = Math.min(1, (out[k] ?? 0) + v);
  }
  return out;
}

/**
 * Put the kit's inoculum onto the inputs themselves before the working —
 * the board touches the food, then the food is cooked (or not).
 */
function inoculateInputs(
  tools: readonly Stuff[],
  maker: Stuff | null,
  matched: readonly MatchedInput[],
  matchedItems: readonly MatchedItemInput[],
): void {
  const added = kitInoculum(tools, maker);
  if (Contamination.isClean(added)) return;
  // ⚠ Only FOOD takes it — something that can spoil. A dirty hand on a
  // bottle of gin or a bar of iron is a dirty bottle, not a sick drink.
  for (const m of matchedItems) {
    if (
      MixinApi.isContaminable(m.stuff) &&
      MixinApi.isFresh(m.stuff) &&
      m.stuff.isPerishable()
    ) {
      m.stuff.setPathogenLoads(withInoculum(m.stuff.getPathogenLoads(), added));
    }
  }
  for (const m of matched) {
    if (m.measureL <= 0) continue;
    if (!Freshness.isPerishable(m.slot.getMaterial())) continue;
    const c = new Contamination(m.slot);
    c.stampLoads(withInoculum(c.loads(), added));
  }
}

/** `kitchen.surfaceInoculum` — the severity a dirty surface deposits. */
function kitchenSurfaceInoculum(): number {
  try {
    const n = Number.parseFloat(
      AppApi.setting(AppSettingKeys.kitchenSurfaceInoculum) ?? '',
    );
    return Number.isFinite(n) ? n : 0.5;
  } catch {
    return 0.5;
  }
}

/** Stamp a working's spoilage outcome onto the output slot. */
function applySpoilage(outSlot: BulkSlot, outcome: SpoilageOutcome): void {
  new Freshness(outSlot).stampLoad(outcome.load);
  // ⚠⚠ The silent half, and it must ride the SAME stamp. A dish that
  // carried the flora through and dropped the pathogens would be a build
  // whose unit tests all pass and whose contaminated stew is harmless.
  new Contamination(outSlot).stampLoads(outcome.pathogens);
  const payload = outSlot.getPayload();
  if (!payload || outcome.formed.length === 0) return;
  outSlot.setPayload({
    ...payload,
    formedToxins: addConcentrations(payload.formedToxins, outcome.formed),
  });
}

/**
 * ⭐⭐ **What the working itself put on the doneness gauge.**
 *
 * A one-shot working "was as long as it needed": the mint stamps exactly
 * the dose the recipe asked for, so every dish comes out of its own
 * working **done**, and only physics after the mint takes it past. That is
 * what keeps the gauge from re-litigating a craft that already succeeded,
 * while still letting the loaf you forgot in the oven burn.
 *
 * ⚠ And the ceiling breach is stamped here, not declined at the gate: a
 * fire too fierce for the working still produces the thing, it produces a
 * **scorched** one. Declining would protect the player from a mistake
 * worth being able to make.
 */
function donenessAtMint(
  recipe: Recipe,
  worked: readonly WorkedStage[],
): { doseS: number; scorchS: number } {
  const requires = recipe.getRequiresHeatK();
  // A working that asks for no heat cooks nothing — a shaken cocktail is
  // not underdone, it is a cocktail.
  if (requires <= 0) return { doseS: 0, scorchS: 0 };
  const doseS = ThermalDose.wantedDoseS(requires, recipe.getHoldS());
  const scorched = worked.some(({ stage, deliveredK }) => stage.maxHeatK > 0 && deliveredK > stage.maxHeatK);
  return { doseS, scorchS: scorched ? ThermalDose.scorchedAtS() : 0 };
}

/**
 * Stamp a working's doneness outcome onto a bulk output slot.
 *
 * ⚠ `deliveredK` is **the heat the setup actually put on the food**,
 * NOT the stage's own `requiresHeatK` (which the resolve deliberately pins to the recipe's
 * own demand, because *a stew simmered beside a roaring forge was
 * simmered*). That pinning is right for the kill and exactly wrong for the
 * ceiling: the ceiling's whole question is whether the fire was FIERCER
 * than the working wanted, and pinning makes the answer permanently no.
 * The medium cap still applies to the delivered figure, so a wet recipe
 * beside a forge genuinely cannot scorch — the water stops at 373 K.
 */
function applyDoneness(
  outSlot: BulkSlot,
  recipe: Recipe,
  worked: readonly WorkedStage[],
): void {
  const { doseS, scorchS } = donenessAtMint(recipe, worked);
  if (doseS <= 0 && scorchS <= 0) return;
  new ThermalDose(outSlot).stampDose(doseS, scorchS);
}

/**
 * What a working did to the spoilage its inputs brought: the load the
 * output starts from, and the formed toxin the killed population left.
 */
interface SpoilageOutcome {
  load: number;
  /**
   * ⭐ The poison in it that AROSE rather than arriving in an ingredient, mg a
   * portion: what the populations the heat killed had already made, and what
   * the inputs already carried. ⚠ Past the heat filter by design: the kill
   * stops the growth, it does not un-poison what the growth had produced.
   */
  formed: ToxinTag[];
  /** ⚠ The SECOND population — silent, event-seeded, its own kill curve. */
  pathogens: PathogenLoads;
}

/**
 * ⭐ **What the working did to the spoilage the inputs brought with them.**
 *
 * Two different facts, and keeping them apart is the point:
 *
 *   - **the load** — reset to nothing when the working reached the kill
 *     temperature (cooking kills what is there), else the inputs' loads
 *     blended by mass, because a lazy warm-through launders nothing;
 *   - **the rate afterward** — NOT set here at all. It comes from the
 *     OUTPUT material's own constants, and `/platform/idea/material/cooked`
 *     tabulates the fastest rate in the library. A cooked dish starts
 *     sterile and goes off faster than the raw stock it was made from,
 *     which is exactly what leftovers do.
 *
 * Every input weighs by mass — a draw is its litres at its density, an item
 * its units' own mass (re-plan R1-D1) — and the blend is the same one a
 * pour uses.
 */
function outputMicrobialLoad(
  held: readonly HeldHeat[],
  matched: readonly MatchedInput[],
  matchedItems: readonly MatchedItemInput[],
): SpoilageOutcome {
  let weighted = 0;
  let total = 0;
  const parts: SpoilagePart[] = [];
  for (const m of matched) {
    // By mass, as every other fold (re-plan R1-D1): a litre of syrup is
    // more of the dish than a litre of spirit.
    const w = pourKg(m.material, keptL(m));
    if (w <= 0) continue;
    weighted += new Freshness(m.slot).load() * w;
    parts.push({
      loads: new Contamination(m.slot).loads(),
      weight: w,
      formed: m.slot.getPayload()?.formedToxins,
    });
    total += w;
  }
  for (const m of matchedItems) {
    const w = matchedItemKg(m);
    const load = MixinApi.isFresh(m.stuff) ? m.stuff.getMicrobialLoad() : 0;
    weighted += load * w;
    // ⭐ The contamination the INPUTS brought with them — a carcass cut
    // with a dirty knife makes a contaminated stew, and it must survive
    // the trip from a discrete item into a blend.
    parts.push({
      loads: MixinApi.isContaminable(m.stuff)
        ? m.stuff.getPathogenLoads()
        : {},
      weight: w,
      formed: MixinApi.isFresh(m.stuff) ? m.stuff.getImparted().formedToxins : undefined,
    });
    total += w;
  }
  return resolveSpoilage(
    held,
    total > 0 ? weighted / total : 0,
    Contamination.blendAll(parts),
    formedIn(parts),
  );
}

/**
 * The by-hand twin of {@link outputMicrobialLoad}, over a build buffer's
 * banked snapshot rather than live inputs. Same two facts, same order:
 * the kill wins, else the banked loads blend by mass.
 */
function buildMicrobialLoad(
  held: readonly HeldHeat[],
  contributions: readonly BuildContribution[],
  kit: PathogenLoads = {},
): SpoilageOutcome {
  let weighted = 0;
  let total = 0;
  const parts: SpoilagePart[] = [];
  for (const c of contributions) {
    // ⭐ An item weighs the mass banked with it (re-plan R1-D7); one
    // banked with none falls back to the old tenth of a kilogram a unit.
    // A pour weighs its litres at its banked material's density, as the
    // makeup fold does.
    const w = c.kind === 'item' ? c.massKg ?? 0.1 * (c.count ?? 1) : bulkContributionKg(c);
    if (w <= 0) continue;
    weighted += (c.freshnessLoad ?? 0) * w;
    parts.push({ loads: c.pathogenLoads ?? {}, weight: w, formed: c.imparted?.formedToxins });
    total += w;
  }
  return resolveSpoilage(
    held,
    total > 0 ? weighted / total : 0,
    withInoculum(Contamination.blendAll(parts), kit),
    formedIn(parts),
  );
}

/** One stretch of a working: how hot, for how long (game-seconds). */
interface HeldHeat {
  heatK: number;
  holdS: number;
}

/** One input's share of what a working inherits: its populations, and their poison. */
interface SpoilagePart {
  loads: PathogenLoads;
  weight: number;
  formed: readonly ToxinTag[] | undefined;
}

/**
 * ⭐ The formed poison the inputs already carried, by mass: a loaf baked of
 * bad dough and toasted under cheese is still the bad loaf. Cooking a thing
 * twice was the one way to clean it.
 */
function formedIn(parts: readonly SpoilagePart[]): ToxinTag[] {
  let folded: ToxinTag[] = [];
  let kg = 0;
  for (const p of parts) {
    if (!(p.weight > 0)) continue;
    folded = Concentration.blend(p.formed, p.weight, folded, kg);
    kg += p.weight;
  }
  return folded;
}

/**
 * ⭐⭐ **What the kill actually leaves behind.**
 *
 * Heat destroys the population; it does NOT destroy what the population
 * already made. So a working that reaches the kill temperature takes the
 * load to zero — the dish starts sterile and ages from there at its own
 * material's rate — and *deposits the dose that load had already earned*
 * into the output as a real, formed toxin, authoring no `labileAtK` so
 * nothing later destroys it either.
 *
 * ⚠ Without this half, cooking rotten meat produced a clean dinner: the
 * load reset, the derived dose went with it, and "cooking spoiled food
 * does not make it safe" was true only of the hand-authored doses. A
 * live drive is what found it — the whole point of standing the kitchen
 * up rather than trusting the suite.
 */
function resolveSpoilage(
  held: readonly HeldHeat[],
  blended: number,
  pathogens: PathogenLoads = {},
  carried: readonly ToxinTag[] = [],
): SpoilageOutcome {
  // Seared, then simmered: what the sear left alive is what the simmer meets.
  return held.reduce<SpoilageOutcome>(
    (was, { heatK, holdS }) => spoilageAfter(heatK, holdS, was.load, was.pathogens, was.formed),
    { load: blended, pathogens, formed: [...carried] },
  );
}

/** {@link resolveSpoilage} for one stretch at one heat. */
function spoilageAfter(
  effectiveHeatK: number,
  holdS: number,
  blended: number,
  pathogens: PathogenLoads,
  carried: readonly ToxinTag[],
): SpoilageOutcome {
  // ⭐ Each population answers to its OWN kill temperature and its own
  // survival floor, so this runs whatever the flora did — a working under
  // the flora's kill can still be over some organism's, and a working
  // over both still leaves a spore-former's floor alive.
  const survivors = Contamination.killOver(
    pathogens,
    effectiveHeatK,
    holdS,
    // The working's water activity is the food's; a craft has no cure
    // state to consult mid-working, and the kill does not read `a_w`
    // anyway (only growth does).
    1,
  );
  // ⭐⭐ **The kill is a rate held for a time, and the hold is never
  // zero.** This used to short-circuit twice — once below the flora's
  // kill temperature, and again when a recipe authored no hold, which
  // sent the load to a flat `0`. Both were thresholds wearing a rate's
  // clothes: a sear and a lazy warm-through came out identical, and a
  // recipe that simply did not mention a hold sterilised perfectly.
  //
  // `killOver` is now always called, and it is the ONE place the
  // threshold lives: it returns the load untouched below `killK`, so
  // nothing under the kill changes. What changes is that every working
  // ABOVE it is integrated as a rate over a real time (`getHoldS()`
  // never returns zero — an unauthored hold reads the dial).
  const load = Freshness.killOver(blended, holdS, effectiveHeatK);
  // ⚠ And what the killed population already MADE stays in the dish,
  // derived from the load that was there before the heat touched it.
  // Only a working that actually reached the kill forms anything.
  let formed = [...carried];
  if (effectiveHeatK >= Freshness.killTemperatureK()) {
    const dose = Freshness.doseFor(blended);
    if (dose) formed = addConcentrations(formed, [dose]);
  }
  // ⭐ The silent populations too: an organism that poisons the FOOD made its
  // toxin before the pot was hot, and only what is still alive goes on
  // answering for its own share at the mouth (`Contamination.withLoads`).
  const alive = Contamination.formedToxins(survivors);
  for (const made of Contamination.formedToxins(pathogens)) {
    const left = made.amount - (alive.find((t) => t.type === made.type)?.amount ?? 0);
    if (left > 0) formed = addConcentrations(formed, [{ ...made, amount: left }]);
  }
  return { load, formed, pathogens: survivors };
}

/**
 * The kilograms a consumed input contributes to a product's makeup: a
 * bulk draw is its litres at its density; an item is `count` servings of
 * its material — the "each unit is one serving" rule the one-shot craft
 * still uses. A build contribution weighs the mass banked with it instead
 * (re-plan R1-D7, `buildParts`), and falls back here only when it banked
 * none.
 */
function bulkPartKg(material: Material, litres: number): number {
  return (Math.max(0, litres) * material.getDensity().rawValue()) / 1000;
}
/**
 * A pour's kilograms for a load weighting — at its material's density,
 * else (no material, or a row with no density) as water, so a load is
 * never dropped for want of a number.
 */
function pourKg(material: Material | null, litres: number): number {
  const kg = material ? bulkPartKg(material, litres) : 0;
  return kg > 0 ? kg : Math.max(0, litres);
}
/** A banked pour's kilograms (see {@link pourKg}). */
function bulkContributionKg(c: BuildContribution): number {
  return pourKg(
    c.materialPath
      ? MaterialApi.materials().peek(c.materialPath) ?? null
      : null,
    c.measureL,
  );
}
function itemPartKg(material: Material, count: number): number {
  return Math.max(0, count) * MaterialApi.servingKgOf(material);
}
/**
 * An item's own concentrations and the room it takes, for the fold; nothing
 * for an item that carries none, which is nearly every one.
 */
function steepedItem(
  imparted: Readonly<ImpartedMatter> | undefined,
  material: Material | null,
  kg: number,
): { payload: BulkPayload; litres: number }[] {
  if (!imparted?.dissolvedToxins && !imparted?.dissolvedAromatics) return [];
  const density = material?.getDensity().rawValue() ?? 0;
  return [{ payload: imparted, litres: kg / ((density > 0 ? density : 1000) / 1000) }];
}
/**
 * The kilograms a matched one-shot item weighs: every unit's own mass, the
 * build path's rule (a banked `massKg`), so the same roots weigh the same
 * whichever route cooked them; a massless unit falls back to a serving.
 */
function matchedItemKg(m: MatchedItemInput): number {
  if (m.drawnKg !== undefined) return m.drawnKg;
  if (m.portion && MixinApi.isPortioned(m.stuff)) return m.stuff.portionKg(m.count);
  const unitKg = MixinApi.isTangible(m.stuff) ? m.stuff.getMass().rawValue() : 0;
  return unitKg > 0 ? unitKg * Math.max(0, m.count) : itemPartKg(m.material, m.count);
}

/**
 * ⭐⭐ **What went into a made thing, by mass** — bulk and item inputs alike,
 * each with its own record (food-and-drink D4). For FOOD two things are left
 * out: a medium that is not food ({@link joinsDish}), and the salt a cure is
 * packed in, which is brushed off again: what the cut took up is its water
 * state's to say, and its weight never counted the box of salt. ⭐ Cooked into
 * a dish, a cured cut brings that salt with it ({@link Moist.withSaltTakenUp}).
 */
function inputParts(
  recipe: Recipe,
  food: boolean,
  matched: readonly MatchedInput[],
  matchedItems: readonly MatchedItemInput[],
): MakeupPart[] {
  const packed = food && isPackedInSalt(recipe);
  const brought = (stuff: Stuff): readonly CompositionEntry[] | undefined => {
    const makeup = MixinApi.isComposition(stuff) ? stuff.effectiveMakeup() : undefined;
    // A cure keeps the piece, and its water state goes with it.
    return makeup && recipe.getCure() === null && MixinApi.isMoist(stuff) ? stuff.withSaltTakenUp(makeup) : makeup;
  };
  const joins = (m: Material): boolean => !food || joinsDish(m, recipe);
  // Their heat first: a crock by the hob has gone on cooking since anybody
  // looked, and what that did to it is in the record read below.
  for (const holder of [...matched.map((m) => m.slot.getHolder()), ...matchedItems.map((m) => m.stuff)]) {
    if (holder !== null && MixinApi.isThermal(holder)) holder.getTemperature();
  }
  return [
    ...(packed ? [] : matched).flatMap((m) =>
      m.material && joins(m.material)
        ? [
            {
              material: m.material,
              kg: bulkPartKg(m.material, keptL(m)),
              makeup: m.slot.getPayload()?.makeup,
            },
          ]
        : [],
    ),
    ...matchedItems
      .filter((m) => joins(m.material))
      .map((m) => ({
        material: m.material,
        kg: matchedItemKg(m),
        makeup: brought(m.stuff),
      })),
  ];
}

/** A cure that salts, as against one that dries: a biscuit baked bone dry keeps its flour and water. */
function isPackedInSalt(recipe: Recipe): boolean {
  return recipe.getCure()?.solute !== undefined;
}

/**
 * Whether a matched input ends up IN the dish. A medium that is not food only
 * carried the heat: the sand a root roasts in is shaken off, and a plate that
 * counted it would be four kilos of sand with two roots in it. The water a
 * stew simmered in is food, and joins.
 */
function joinsDish(material: Material, recipe: Recipe): boolean {
  return (
    MixinApi.hasEdibility(material) ||
    !recipe.getStages().some((s) => s.medium !== '' && material.hasTag(s.medium))
  );
}

/**
 * ⭐⭐ **What the made matter remembers of its parts** (D4, D5): their folded
 * shares, by path and by mass. Everything read off a food (what it tastes and
 * smells of, its label, its toxins) is a function of this.
 *
 * ⭐ An AUTHORED food keeps them only when it is a mixture. Two things are
 * not, and the substance's own row speaks for them: matter DRAWN OUT of what
 * went in, leaving a residue behind (a wort is not grist and water), and one
 * thing TURNED into another (juice from a lemon, malt from green malt, a loaf
 * from dough nobody recorded). Recording "lemon, 100 %" there would make the
 * juice a small lemon and the ricotta a small bowl of whey. ⭐ What is still the
 * same matter (roasted beans through a quern) was not turned into anything, and
 * keeps what the fire did to it.
 */
function recordOf(
  recipe: Recipe | null,
  material: Material | null,
  parts: readonly MakeupPart[],
): CompositionEntry[] {
  const makeup = MaterialApi.foldMakeup(parts);
  const authored = (recipe?.getOutputMaterial() ?? '') !== '';
  if (!recipe || !authored || material === null || !MixinApi.hasEdibility(material)) return makeup;
  if (recipe.getOutputResidue() !== null) return [];
  const went = parts.filter((p) => p.kg > 0);
  const kinds = new Set(went.map((p) => p.material?.getTemplatePath() ?? ''));
  const mixture = kinds.size > 1 || went.some((p) => (p.makeup?.length ?? 0) > 1);
  const unturned = kinds.size === 1 && kinds.has(material.getTemplatePath() ?? '');
  return mixture || unturned ? makeup : [];
}

/**
 * The concentrations bulk inputs bring, folded by volume: what a pour does
 * ({@link BulkableApi.blendPayloads}). ⚠ Without it a recipe is the one way
 * matter moves without its dose moving with it: two badly-cut bottles vatted
 * into one would come out reading clean.
 */
function foldDissolved(
  inputs: readonly { payload: BulkPayload | null; litres: number }[],
): Pick<BulkPayload, 'dissolvedToxins' | 'dissolvedAromatics'> {
  let folded: BulkPayload | null = null;
  let litres = 0;
  for (const i of inputs) {
    if (!(i.litres > 0)) continue;
    folded = BulkableApi.blendPayloads(i.payload, i.litres, folded, litres);
    litres += i.litres;
  }
  return {
    ...(folded?.dissolvedToxins ? { dissolvedToxins: folded.dissolvedToxins } : {}),
    ...(folded?.dissolvedAromatics ? { dissolvedAromatics: folded.dissolvedAromatics } : {}),
  };
}

/** Where a batch's record is written: a vessel's pool, or a piece. */
type BatchTarget = { kind: 'pool'; slot: BulkSlot } | { kind: 'piece'; piece: Stuff };

/** Everything the making knows about what it made, for {@link stampBatch}. */
interface Batch {
  recipe: Recipe | null;
  /** What the matter already carries: the concentrations, or a topped-up bottle's payload. */
  base: BulkPayload;
  /** The liters those concentrations are over; a piece weighs its own out of them. */
  baseL: number;
  /** What went in ({@link recordOf}). */
  makeup: readonly CompositionEntry[];
  /** What the inputs brought and the heat left; `null` for matter that is not food. */
  spoilage: SpoilageOutcome | null;
  /** The heat the food was held at, K — what a heat-labile dose answers to. */
  cookedAtK: number;
  /** What the setup put on it, stretch by stretch: what browns it, and what scorches it. */
  worked: readonly WorkedStage[];
  /** The fire under a pot of nobody's recipe, K; the recipe's stages say it otherwise. */
  fireK?: number;
  /** What the cook chose to put in it, in words ({@link Recipe.choicesAmong}). */
  choices: readonly string[];
  /** What the act and the fire add to its aroma. */
  aromas: readonly AromaTag[];
  grade: Grade;
  maker: string;
  /** What the maker's hands carried into it ({@link handCarriedInto}). */
  hands: CarriedLoads | null;
}

/**
 * ⭐⭐⭐ **The one writer of a made batch's record** (food-and-drink D4), on
 * every route: the one-shot craft and the by-hand mint, a pool and a piece.
 * What went in, what grew in it, what the heat did, who made it and how well.
 * Returns the grade it was left at.
 *
 * ⭐ In this order, because each step reads the one before: the record, the
 * spoilage (it stamps onto the record), the doneness, the mark, and LAST the
 * ruin: a working too fierce writes the grade down, so the grade must already
 * be there to write.
 */
function stampBatch(target: BatchTarget, batch: Batch): Grade {
  const { recipe, spoilage } = batch;
  const makeup = cookedMakeup(batch);
  if (target.kind === 'piece') {
    const piece = target.piece;
    if (MixinApi.isComposition(piece) && makeup.length > 0) {
      piece.setMakeup(makeup);
    }
    if (MixinApi.isFresh(piece)) piece.setImparted(impartedTo(piece, batch));
    if (recipe && batch.choices.length > 0 && MixinApi.isVisible(piece)) {
      piece.setShortDescription(recipe.calledWith(piece.presentationPhrase().bare(), batch.choices));
    }
    const portions = recipe?.getPortions() ?? null;
    if (portions !== null) {
      if (!MixinApi.isPortioned(piece)) {
        throw new Error(
          `CraftingLogic: '${recipe!.getRecipeId()}' makes ${portions.count} portions, and its output ` +
            `'${recipe!.getOutputTemplate()}' is not a food that divides`,
        );
      }
      piece.setPortions(portions.count);
      piece.setPortionNoun(portions.noun);
    }
    // ⚠ The silent half rides the discrete transform too, or curing a
    // contaminated cut would quietly clean it.
    if (spoilage && MixinApi.isFresh(piece)) {
      piece.setMicrobialLoad(spoilage.load);
      if (MixinApi.isContaminable(piece)) piece.setPathogenLoads(spoilage.pathogens);
    }
    if (recipe && MixinApi.isDosed(piece)) {
      const { doseS, scorchS } = donenessAtMint(recipe, batch.worked);
      if (doseS > 0 || scorchS > 0) piece.stampThermalDose(doseS, scorchS);
    }
    // ⭐ One its recipe serves hot comes off the fire hot, as a dish does.
    if (recipe?.isServedHot() === true && MixinApi.isThermal(piece)) {
      piece.setContentsTemperature(Math.min(recipe.getRequiresHeatK(), FOOD_HOTTEST_K));
    }
    // The mark is the caller's `stamp` (a piece composes Crafted), and the
    // ruin the piece's own reconcile, which reads the mark.
    return batch.grade;
  }
  const slot = target.slot;
  const payload: BulkPayload = { ...batch.base };
  // A substance the recipe names keeps its own name and words; a mixture with
  // none is called what its recipe calls it. Off-spec, the base material's.
  const authored = (recipe?.getOutputMaterial() ?? '') !== '';
  if (!authored) {
    if (recipe?.getRecipeId()) payload.recipeId = recipe.getRecipeId();
    const keywords = recipe?.getKeywords() ?? [];
    if (keywords.length > 0) payload.keywords = [...keywords];
  }
  if (recipe) {
    const words = recipe.getOutputAppearance();
    if (words) payload.appearance = recipe.calledWith(words, batch.choices);
    else delete payload.appearance;
    if (batch.choices.length > 0) payload.choices = [...batch.choices];
    else delete payload.choices;
  }
  if (spoilage && batch.cookedAtK > 0) payload.cookedAtK = batch.cookedAtK;
  // ⭐ Additive, not volume-weighted: `imparts` is authored as the
  // concentration in the OUTPUT, so 30 mg/L of smoke reads 30 however much
  // of it you made.
  if (batch.aromas.length > 0) {
    payload.dissolvedAromatics = addConcentrations(payload.dissolvedAromatics, batch.aromas);
  }
  if (makeup.length > 0) payload.makeup = makeup.map((e) => ({ ...e }));
  else delete payload.makeup;
  // ⭐ Who made it. A dish reaches a body as `(material, litres, payload)`;
  // the eater never sees the bowl, so the vessel's own stamp cannot answer.
  if (batch.maker) payload.maker = batch.maker;
  payload.grade = batch.grade.getBand();
  payload.craftedAt = WorldClockApi.getNow().rawValue();
  slot.setPayload(payload);
  if (spoilage) {
    applySpoilage(slot, spoilage);
    const carried = handCarriedInto(slot.getPayload()?.pathogens ?? {}, batch.hands, batch.maker);
    if (carried) slot.setPayload({ ...(slot.getPayload() ?? {}), handCarried: carried });
    if (recipe) {
      applyDoneness(slot, recipe, batch.worked);
      new ThermalDose(slot).writeDownIfRuined(recipe);
    }
  }
  return Grade.of(slot.getPayload()?.grade ?? batch.grade.getBand());
}

/**
 * ⭐⭐ **What the working's heat did to the flavor of each part** (D13): the
 * heat the setup delivered, for as long as the recipe holds it, stretch by
 * stretch. The one-shot and the hand build both come through here with the same
 * figures, so the same onions over the same fire are the same onions. A working too fierce for
 * its recipe blackened them as well ({@link BLACKENING}).
 *
 * ⭐ Nothing here says boiled food cannot brown. The water in the pot already
 * capped the heat ({@link mediumCapK}), and nothing browns at that heat; what
 * a cook throws in a pot with no recipe is held by the liquid in it the same.
 */
function cookedMakeup(batch: Batch): readonly CompositionEntry[] {
  const { recipe, makeup, worked } = batch;
  if (makeup.length === 0) return makeup;
  if (recipe === null) {
    const boils = makeup
      .map((e) => mediumCapK(MaterialApi.materials().peek(e.materialPath)))
      .filter((k) => k > 0);
    return heldAt(makeup, Math.min(batch.fireK ?? 0, ...boils), ThermalDose.defaultHoldS());
  }
  const cooked = throughStages(makeup, worked);
  return donenessAtMint(recipe, worked).scorchS > 0 ? MaterialApi.advanceMakeup(cooked, BLACKENING) : cooked;
}

/** A makeup held at one heat for a while. */
function heldAt(makeup: readonly CompositionEntry[], heatK: number, holdS: number): readonly CompositionEntry[] {
  if (!(heatK > 0)) return makeup;
  return MaterialApi.advanceMakeup(
    makeup,
    new Piecewise([{ fromS: 0, toS: holdS, startValue: heatK, target: heatK, tau: 0 }]),
  );
}

/**
 * ⭐ Each stretch in its turn, under its own medium's boil (D25). What a later
 * stretch is worked in was not in the pot for the ones before it: the wine a
 * braise simmers in never met the sear.
 */
function throughStages(
  makeup: readonly CompositionEntry[],
  worked: readonly WorkedStage[],
): readonly CompositionEntry[] {
  return worked.reduce<readonly CompositionEntry[]>((entries, { stage, deliveredK }, i) => {
    if (stage.requiresHeatK <= 0) return entries;
    const poured = new Set(worked.slice(0, i + 1).map((w) => w.stage.medium));
    const later = worked.slice(i + 1).map((w) => w.stage.medium).filter((m) => m !== '' && !poured.has(m));
    const waits = (e: CompositionEntry): boolean =>
      later.some((m) => MaterialApi.materials().peek(e.materialPath)?.hasTag(m) === true);
    return entries.flatMap((e) => (waits(e) ? [e] : heldAt([e], deliveredK, stage.holdS)));
  }, makeup);
}

/**
 * ⭐ What a PIECE keeps that its makeup cannot say (D14): the smoke of the fire
 * it was cured over, what was dissolved in the dough it was baked of, and the
 * poison the dough had made. The concentrations are per liter and a loaf is
 * four times the size of its dough, so they are spread over what it came out
 * at; `imparts` is authored as the output's own and goes on as written.
 */
function impartedTo(piece: Stuff, batch: Batch): ImpartedMatter {
  const { spoilage, base } = batch;
  if (spoilage === null) return {};
  const density = MixinApi.isTangible(piece) ? (piece.getMaterial()?.getDensity().rawValue() ?? 0) : 0;
  const litres = MixinApi.isTangible(piece) && density > 0
    ? (piece.getMass().rawValue() / density) * 1000
    : batch.baseL;
  const spread = <T extends Concentrate>(tags: readonly T[] | undefined): T[] =>
    (tags ?? []).map((t) => ({ ...t, amount: litres > 0 ? (t.amount * batch.baseL) / litres : t.amount }));
  return {
    formedToxins: spoilage.formed,
    dissolvedToxins: spread(base.dissolvedToxins),
    dissolvedAromatics: addConcentrations(spread(base.dissolvedAromatics), batch.aromas),
    cookedAtK: batch.cookedAtK,
  };
}

/** The ice bin: a reachable bulk holder whose matter carries `ice`. */
function findIce(bottles: BottleCandidate[], needKg: number): BottleCandidate | null {
  for (const b of bottles) {
    if (!b.material || !b.material.hasTag('ice')) continue;
    if (b.slot.available() >= iceLitres(b.material, needKg) - EPS) return b;
  }
  return null;
}

/** Litres of an ice material that weigh `kg` (density from the row; ~water when unauthored). */
function iceLitres(material: Material, kg: number): number {
  const density = material.getDensity().rawValue();
  return kg / ((density > 0 ? density : 1000) / 1000);
}

/** The kilograms an iced drink takes (the `crafting.iceKg` dial). */
function iceKgPerDrink(): number {
  return dial(AppSettingKeys.craftingIceKg, 0.15);
}

/**
 * The finishing pass every filled glass gets, resolve path or hand path:
 * the working's chill + dilution, the ice from the bin (the plateau —
 * see `CraftVessel`), the garnish moved INTO the glass, the technique
 * stamp, and the soil mark. `inputs` are the drawn holders (their
 * temperatures blend into the fill); `ice` / `garnish` were matched
 * before anything was consumed.
 */
async function finishGlass(
  output: Stuff,
  outSlot: BulkSlot,
  working: ResolvedTechnique,
  inputs: { holder: Stuff; litres: number }[],
  ice: { candidate: BottleCandidate; kg: number; form: string } | null,
  garnish: MatchedItemInput[],
  /** What part of a whole drink this is: a small pour takes that much of the shaker's water. */
  share = 1,
): Promise<void> {
  const { name: technique, effect } = working;
  const waterL = effect.dilutionL * share;
  // Dilution: the working folds water in (a real volume on the slot).
  if (waterL > 0) {
    const room = outSlot.remaining();
    const add = Math.min(waterL, Number.isFinite(room) ? room : waterL);
    if (add > 0) {
      const before = outSlot.getAmount().rawValue();
      outSlot.setAmount(Quantity.of(before + add, 'L'));
      // ⭐ The water is no part of the makeup, so each recorded part keeps
      // its mass and its fraction thins (ceramics re-plan R1-D1) — a
      // stirred martini is still gin 19 + vermouth 1.4, not more.
      const held = outSlot.getPayload();
      if (held?.makeup && held.makeup.length > 0 && before > 0) {
        const keep = before / (before + add);
        outSlot.setPayload({
          ...held,
          makeup: held.makeup.map((e) => ({ ...e, fraction: e.fraction * keep })),
        });
      }
    }
  }
  // The fill temperature: the volume-weighted blend of what was drawn,
  // then the working's chill.
  if (MixinApi.isThermal(output)) {
    let sumT = 0;
    let sumL = 0;
    for (const i of inputs) {
      if (!MixinApi.isThermal(i.holder) || i.litres <= 0) continue;
      sumT += i.holder.getTemperature().rawValue() * i.litres;
      sumL += i.litres;
    }
    const fillK = sumL > 0 ? sumT / sumL : output.getTemperature().rawValue();
    output.setContentsTemperature(Math.max(0, fillK - effect.chillK));
  }
  const pool = asPoolGlass(output);
  // Ice: scooped from the bin onto the glass; the plateau does the rest.
  if (ice) {
    const litres = iceLitres(ice.candidate.material!, ice.kg);
    const result = BulkableApi.transfer(ice.candidate.slot, null, {
      kind: 'measure',
      litres,
      mode: 'strict',
    });
    if (Math.abs(result.applied - litres) > EPS) {
      throw new Error(
        `CraftingLogic: conservation breach — scooped ${result.applied} of ${litres} L of ice`,
      );
    }
    if (typeof pool.setIce === 'function') {
      const m = ice.candidate.material!;
      pool.setIce(
        ice.kg,
        ice.form,
        MixinApi.hasFusion(m) ? m.getMeltingPoint().rawValue() : 0,
        MixinApi.hasFusion(m) ? m.getLatentHeatOfFusion().rawValue() : 0,
      );
    }
  }
  // Garnish: a thing in the glass (a stack splits off the units).
  if (MixinApi.isContainer(output)) {
    for (const g of garnish) {
      let piece: Stuff = g.stuff;
      if (g.stack && MixinApi.isStackable(g.stuff) && g.stuff.getQuantity() > g.count) {
        piece = await g.stuff.split(g.count);
      }
      if (MixinApi.isContainable(piece)) ContainmentApi.move(piece, output);
    }
  }
  if (typeof pool.setTechnique === 'function') pool.setTechnique(technique);
  if (typeof pool.markUsed === 'function') pool.markUsed();
}

/**
 * Sum two concentration sets per type — NOT a volume-weighted blend.
 *
 * ⚠ The distinction is the whole of `imparts`. Blending answers *two
 * bodies of matter met*; this answers *a process added something to this
 * matter*, where there is no second volume to weigh against. A kiln that
 * imparts 30 mg/L of smoke means the malt reads 30, whether you kilned
 * one litre or twenty.
 *
 * Local to this logic singleton on purpose: it is domain logic over the
 * payload, which is what a logic singleton is for, and
 * `lint:lib-statics` is counting down statics on value classes rather
 * than up.
 */
function addConcentrations<T extends Concentrate>(
  base: readonly T[] | undefined,
  extra: readonly T[],
): T[] {
  const byType = new Map<string, T>();
  for (const tag of base ?? []) {
    if (tag.amount > 0) byType.set(tag.type, { ...tag });
  }
  for (const tag of extra) {
    if (!(tag.amount > 0)) continue;
    const existing = byType.get(tag.type);
    if (existing) existing.amount += tag.amount;
    else byType.set(tag.type, { ...tag });
  }
  return [...byType.values()];
}

/**
 * The fire this stretch of the working is done at: the one in reach that suits
 * its window, else the hottest. A maltster with a still roaring across the floor
 * kilns at the kiln, so the smoke and the scorch are the kiln's too.
 */
function fireFor(maker: Stuff, stage: RecipeStage | null): (Stuff & Burner) | null {
  if (!MixinApi.isThermal(maker)) return null;
  if (!stage || !(stage.maxHeatK > 0)) return maker.reachableHeatSource();
  return maker.reachableHeatSource({ fromK: stage.requiresHeatK, toK: stage.maxHeatK });
}

/**
 * ⭐⭐ **What the FIRE puts into the work** — the fuel's own
 * `combustionImparts`, weighted by its share of the bed.
 *
 * This is what makes peated malt the fire's doing rather than a second
 * recipe's. The two kiln recipes were identical except that one declared
 * `imparts: [{smoke, 30}]` and took a turf as an ITEM SLOT — which made
 * *the same recipe over a different fire* inexpressible, and made the
 * turf's own moisture invisible, because an item slot cannot see it.
 *
 * ⭐ A mixed bed is weighted: half peat and half oak reads half as
 * smoky, which is both true and the thing a maltster actually controls.
 */
function fireImpartsFor(maker: Stuff, recipe: Recipe | null): AromaTag[] {
  const fire = fireFor(maker, recipe?.getStages().at(-1) ?? null);
  if (fire === null) return [];
  const total = fire.fuelRemaining();
  if (!(total > 0)) return [];
  const out: AromaTag[] = [];
  for (const material of fire.fuelMaterials()) {
    if (!MixinApi.hasCombustion(material)) continue;
    const tags = material.getCombustionImparts();
    if (tags.length === 0) continue;
    const share = fire.fuelShareOf(material);
    if (!(share > 0)) continue;
    for (const tag of tags) {
      out.push({ ...tag, amount: tag.amount * share });
    }
  }
  return out;
}

/**
 * The litres an item-fed bulk output gets from its items: the recipe's
 * authored portion, or — when it states a `massYield` — that share of what
 * the items weigh. A crust of salt is whatever its pan set and a block of ice
 * whatever the saw cut, so a fixed portion would lose most of a big one and
 * conjure the rest of a small one.
 */
async function itemYieldL(
  recipe: Recipe,
  matchedItems: readonly MatchedItemInput[],
): Promise<number> {
  const solid = matchedItems.filter((m) => m.poursL === undefined);
  const melted = matchedItems.reduce((sum, m) => sum + (m.poursL ?? 0), 0);
  if (solid.length === 0) return melted;
  const share = recipe.getMassYield();
  const authored = recipe.getOutputMaterial();
  if (!(share > 0) || !authored) return recipe.getOutputPortionL() + melted;
  const material = await StuffApi.singleton<Material>(authored);
  const density = material.getDensity().rawValue();
  const kg = solid.reduce((sum, m) => sum + matchedItemKg(m), 0) * share;
  return kg / ((density > 0 ? density : 1000) / 1000) + melted;
}

/**
 * ⭐ A dish or a drink made to somebody's order is theirs (`contentsOwner`), so
 * the cook who made it does not take it back for stock off their table
 * ({@link Ingredient.isOpenTo}). Only a batch no substance names: what a hand
 * crushes for its own house is the house's.
 */
function titleToPatron(output: Stuff): void {
  const patron = (ExecutionContextApi.getActingAuthor() ?? null) as Stuff | null;
  const slot = MixinApi.isBulkable(output) ? BulkableApi.slotFor(output, undefined) : null;
  const payload = slot?.getPayload();
  const templatePath = patron?.getIdentityPath();
  if (!slot || !payload?.recipeId || !templatePath) return;
  slot.setPayload({ ...payload, contentsOwner: { kind: 'player', templatePath } });
}

/** One matched working, on its way to its output seam. */
interface Working {
  matched: MatchedInput[];
  matchedItems: MatchedItemInput[];
  /** Each stretch: the recipe's own demand, and what the setup delivered, medium cap included. */
  worked: WorkedStage[];
  /** What the cook chose, in words. */
  choices: string[];
  fireImparts: AromaTag[];
  grade: Grade;
  maker: string;
  hands: CarriedLoads | null;
}

/**
 * ⭐ What the FOOD was held at, as against what the room could deliver: a stew
 * simmered beside a roaring forge was simmered, not forged. It decides the
 * spoilage kill and the heat-labile doses.
 */
function demandOf(recipe: Recipe): HeldHeat[] {
  return recipe.getStages().map((s) => ({ heatK: s.requiresHeatK, holdS: s.holdS }));
}

/** The {@link Batch} a one-shot working makes, before anything it lands on. */
function batchOf(
  recipe: Recipe,
  food: boolean,
  makeup: readonly CompositionEntry[],
  w: Working,
): Batch {
  const inputs = [
    ...w.matched.map((m) => ({ payload: m.slot.getPayload() ?? null, litres: keptL(m) })),
    ...w.matchedItems.flatMap((m) =>
      steepedItem(
        MixinApi.isFresh(m.stuff) ? m.stuff.getImparted() : undefined,
        m.material,
        matchedItemKg(m),
      ),
    ),
  ];
  return {
    recipe,
    base: foldDissolved(inputs),
    baseL: inputs.reduce((sum, i) => sum + i.litres, 0),
    makeup,
    spoilage: food
      ? outputMicrobialLoad(demandOf(recipe), w.matched, w.matchedItems)
      : null,
    cookedAtK: recipe.getPeakHeatK(),
    worked: w.worked,
    choices: w.choices,
    // ⚠ Two sources, and they are different claims: `imparts` is what the
    // ACT adds (authored per recipe) and the fire's is what the FUEL adds
    // (authored per material, weighted by its share of the bed).
    aromas: [...recipe.getImparts(), ...w.fireImparts],
    grade: w.grade,
    maker: w.maker,
    hands: w.hands,
  };
}

/**
 * Domain seam #1 — fill the claimed vessel's bulk slot with the recipe's
 * substance (authored, else the generic blend) at the summed input volume,
 * and record it ({@link stampBatch}). A sibling of
 * {@link applyTangibleOutput} and {@link applyEdibleOutput}: each output kind
 * is a branch, never an edit to the craft skeleton.
 */
async function applyBulkOutput(output: Stuff, recipe: Recipe, w: Working): Promise<Grade> {
  const outSlot = BulkableApi.slotFor(output, undefined);
  if (!outSlot) {
    throw new Error(
      `CraftingLogic: output '${recipe.getOutputTemplate()}' is not Bulkable`,
    );
  }
  const authored = recipe.getOutputMaterial();
  // Σ bulk draws; an item-fed bulk output (a pressed lime → juice) yields
  // its authored portion on top (the item's own volume is not the juice).
  const totalL =
    w.matched.reduce((sum, m) => sum + keptL(m), 0) +
    (await itemYieldL(recipe, w.matchedItems));
  const material = await StuffApi.singleton<Material>(authored || GENERIC_MIXED_MATERIAL);
  // ⚠ Paint, lye and lamp oil come through here too. What is not food keeps
  // what was dissolved in it, its look and its maker, and no record of parts:
  // its row is the whole of what it is.
  const food = MixinApi.hasEdibility(material);
  const parts = inputParts(recipe, food || !authored, w.matched, w.matchedItems);
  const batch = batchOf(
    recipe,
    food || !authored,
    food || !authored ? recordOf(recipe, material, parts) : [],
    w,
  );
  // ⭐ Topping up a bottle that already holds this material ADDS to it, and
  // the record has to agree with the volume: everything folds with what was
  // there.
  const heldL =
    authored && outSlot.getMaterialPath() === authored ? outSlot.getAmount().rawValue() : 0;
  if (heldL > 0) topUpBatch(outSlot, material, batch, totalL, heldL);
  outSlot.setMaterial(material);
  outSlot.setAmount(Quantity.of(heldL + totalL, 'L'));
  return stampBatch({ kind: 'pool', slot: outSlot }, batch);
}

/** Fold what a topped-up vessel already holds into the batch going in. */
function topUpBatch(
  slot: BulkSlot,
  material: Material,
  batch: Batch,
  madeL: number,
  heldL: number,
): void {
  const held = slot.getPayload() ?? {};
  if (batch.spoilage) {
    batch.spoilage = {
      ...batch.spoilage,
      load: Freshness.blendLoads(batch.spoilage.load, madeL, new Freshness(slot).load(), heldL),
      pathogens: Contamination.blend(
        batch.spoilage.pathogens,
        madeL,
        new Contamination(slot).loads(),
        heldL,
      ),
      formed: Concentration.blend(batch.spoilage.formed, madeL, held.formedToxins, heldL),
    };
    if (batch.makeup.length > 0 || (held.makeup?.length ?? 0) > 0) {
      batch.makeup = MaterialApi.foldMakeup([
        { material, kg: madeL, makeup: batch.makeup },
        { material, kg: heldL, makeup: held.makeup },
      ]);
    }
  } else if (held.makeup) batch.makeup = held.makeup;
  // The mark of what is in it now, by the pour's rule (`BulkableLogic`): the
  // poorer grade of the two, and the maker of the larger share.
  if (held.grade) batch.grade = batch.grade.min(Grade.of(held.grade));
  if (held.maker && heldL > madeL) batch.maker = held.maker;
  const { dissolvedToxins: _t, dissolvedAromatics: _a, formedToxins: _f, ...rest } = held;
  batch.base = {
    ...rest,
    ...foldDissolved([
      { payload: held, litres: heldL },
      { payload: batch.base, litres: madeL },
    ]),
  };
}

/**
 * Domain seam — apply a **tangible** output (smithing's transform): flow
 * the *primary* matched item input's Material + the summed consumed mass
 * onto the cloned output (the `ThermalLogic` casting-stamp surface).
 * Mass-conserving: the output weighs what the consumed matter weighed.
 */
async function applyTangibleOutput(
  output: Stuff,
  recipe: Recipe,
  w: Working,
  subtractive = false,
): Promise<void> {
  const { matched, matchedItems } = w;
  const primary = matchedItems[0];
  const authoredMaterial = recipe.getOutputMaterial();
  // The row's own size, read before the inputs' mass overwrites it — what
  // a subtractive act cuts the stock down to.
  const rowKg = MixinApi.isTangible(output) ? output.getMass().rawValue() : 0;
  // ⭐⭐ **A tangible made entirely of BULK** (grain-chain D11). This used
  // to throw: the transform arm assumed a primary ITEM input whose
  // material and mass flow onto the output, which is true of every
  // smithing recipe and false of a loaf. A loaf is baked from dough, and
  // dough is a liquid-ish thing in a trough.
  //
  // So when the recipe authors its own `outputMaterial` and no item
  // matched, the material is the authored one and the mass is the summed
  // bulk (litres x each source material's density) — conservation exactly
  // as the item arm does it, over the other kind of matter.
  // ⭐⭐ **And a tangible made of bulk that DERIVES its material.** The
  // arm above needs `outputMaterial` authored; this one is the case where
  // authoring it would be a lie. One recipe dips a candle, and what the
  // candle is made of is **whatever fat was in the pot** — beeswax or
  // tallow, one act, two materials, and a taper that smells of honey or
  // of mutton accordingly.
  //
  // The rule the recipe doc already states for every other arm:
  // *`outputMaterial` empty ⇒ the output material comes from the matched
  // input.* The item arm has always done it (a steel bar makes a steel
  // knife); the bulk arm threw instead, so the only way to make a candle
  // was to weld one material onto the recipe and ship a second recipe for
  // the other feedstock.
  //
  // ⭐ The precedent is in this same file, on the other mint path:
  // `fix/2026-10-03-ordered-maker` found `applyBulkOutput` not stamping a
  // maker that `mintVessel` already stamped — *"Two mint paths, and only
  // one of them stamped the liquid; this is the other one agreeing."*
  // This is two paths disagreeing about deriving a material, and this is
  // the other one agreeing.
  const bulkDerived = !primary && authoredMaterial.length === 0;
  const primaryBulk = bulkDerived
    ? (matched.find((m) => m.material) ?? null)
    : null;
  const bulkOnly = !primary && authoredMaterial.length > 0;
  if (!primary && !bulkOnly && !primaryBulk) {
    throw new Error(
      `CraftingLogic: tangible output '${recipe.getOutputTemplate()}' ` +
        `resolved with no matched item input, no 'outputMaterial', and no ` +
        `bulk input to take a material from`,
    );
  }
  if (!MixinApi.isTangible(output)) {
    throw new Error(
      `CraftingLogic: output '${recipe.getOutputTemplate()}' is not Tangible`,
    );
  }
  let totalKg = 0;
  for (const m of matchedItems) {
    if (!MixinApi.isTangible(m.stuff)) continue;
    const unitKg = m.stuff.getMass().rawValue();
    // A stack's mass is per-unit (the stack is `quantity` instances).
    totalKg += m.portion || m.drawnKg !== undefined ? matchedItemKg(m) : m.stack ? unitKg * m.count : unitKg;
  }
  // ⭐⭐ **An authored `outputMaterial` wins; otherwise the stock's flows.**
  // The field existed and the edible and bulk paths already read it; the
  // tangible path did not, so a transform that genuinely CHANGES what
  // the matter is had no way to say so and every smithing output was
  // made of whatever went in. That is right for a knife (a steel bar
  // makes a steel knife) and wrong for the one act that is a chemical
  // change rather than a shaping: hammering a BLOOM squeezes the slag
  // out of it, and what is left is iron, not bloom iron.
  //
  // The bulk-only arm (a loaf from dough) is the same rule with no item
  // to fall back on: the authored material, and the mass summed over the
  // bulk by each source material's density.
  if (bulkOnly || primaryBulk) {
    output.setMaterial(
      primaryBulk
        ? primaryBulk.material!
        : await StuffApi.singleton<Material>(authoredMaterial),
    );
    for (const m of matched) {
      const density = m.material?.getDensity().rawValue() ?? 1000;
      totalKg += keptL(m) * ((density > 0 ? density : 1000) / 1000);
    }
  } else {
    output.setMaterial(
      authoredMaterial
        ? await StuffApi.singleton<Material>(authoredMaterial)
        : primary!.material,
    );
  }
  // ⭐ A carving is the stock cut DOWN: it keeps its row's size and the
  // rest is shavings. Never heavier than what went in.
  if (subtractive && rowKg > 0) totalKg = Math.min(totalKg, rowKg);
  if (totalKg > 0) output.setMass(Quantity.of(totalKg, 'kg'));

  // ⭐ Seasoning rides the transform too (assembly D2): a stave riven from a
  // seasoned billet is seasoned; one from a green billet is green. The
  // weakest link — the greenest input — is what the output is.
  if (MixinApi.isSeasoning(output)) {
    const fractions = matchedItems
      .filter((m) => MixinApi.isSeasoning(m.stuff))
      .map((m) => (m.stuff as Stuff & { getSeasonedFraction(): number }).getSeasonedFraction());
    if (fractions.length > 0) output.setSeasonedFraction(Math.min(...fractions));
  }

  // ⭐ …and so does how the stock was SHAPED. Fibres a saw cut stay cut:
  // a haft carved from a sawn board is sawn, whatever the haft's row
  // says, and a rail hewn from a riven blank is hewn (the axe tore some).
  // So the output is the WEAKEST of its own row's stock form and every
  // input's — no act raises integrity, and no list of acts is needed (a
  // froe's riven blank from a riven billet stays riven; the row's form is
  // what a part bought or cloned from nowhere carries).
  if (MixinApi.isConstructed(output)) {
    const own = output.getConstruction();
    // A covering's or a blade's form is a different question; leave it.
    if (own === null || own.isStock()) {
      let weakest: Construction | null = own;
      for (const m of matchedItems) {
        if (!MixinApi.isConstructed(m.stuff)) continue;
        const c = m.stuff.getConstruction();
        if (!c?.isStock()) continue;
        if (weakest === null || c.integrityFor('shock') < weakest.integrityFor('shock')) {
          weakest = c;
        }
      }
      if (weakest !== null && weakest !== own) {
        await output.setConstructionForm(weakest.getForm());
      }
    }
  }

  // ⭐ The per-instance minor constituents ride the transform when both
  // ends can carry them. That is what keeps a carburized bar's carbon
  // through consolidation: the MATERIAL becomes iron (the kind changed)
  // and the carbon figure is still this piece's own.
  //
  // ⚠ Local narrowing on an output this function is already stamping —
  // not a guard re-narrowing a host set. A knife is not Alloyed and
  // silently takes nothing, which is the intended answer: a blade's
  // metal is its Material row.
  if (primary) carryChemistry(output, primary.stuff);

  // ⭐⭐ **What it is made of, and the matter's own state** — one writer for
  // every made thing ({@link stampBatch}). A transform that started blank
  // would make salting a way to launder rotten meat; one that forgot its
  // parts would bake every flour into the same loaf.
  const outMaterial = output.getMaterial();
  const food = outMaterial !== null && MixinApi.hasEdibility(outMaterial);
  const parts = inputParts(recipe, food, matched, matchedItems);
  // ⭐ A food weighs everything that went in it, poured or carried: a pizza is its
  // dough and its sauce as well as its cheese.
  if (food && primary && !isPackedInSalt(recipe)) {
    const kg = parts.reduce((sum, p) => sum + p.kg, 0);
    if (kg > 0) output.setMass(Quantity.of(kg, 'kg'));
  }
  stampBatch(
    { kind: 'piece', piece: output },
    {
      ...batchOf(recipe, food, recordOf(recipe, outMaterial, parts), w),
      spoilage: outputMicrobialLoad(demandOf(recipe), matched, matchedItems),
    },
  );
  if (MixinApi.isMoist(output)) {
    // The input's own water state first — a dried cut smoked is still a
    // dried cut — then the recipe's treatment, stronger-axis-wins.
    const inherited =
      primary && MixinApi.isMoist(primary.stuff)
        ? primary.stuff.getWaterState()
        : Moisture.untreated();
    const treatment = recipe.getCure();
    output.setWaterState(
      treatment ? Moisture.applyTreatment(inherited, treatment) : inherited,
    );
  }
  // ⭐ What it was made FROM rides a transform that keeps the thing (a
  // wheel salted is the same wheel — dairy, found by the drive). Crafted's
  // provenance, both ends (B104; it was duck-probed).
  const fromStuff = primary?.stuff ?? null;
  if (fromStuff !== null && MixinApi.isCrafted(fromStuff) && MixinApi.isCrafted(output)) {
    const from = fromStuff.getMadeFrom();
    if (from) output.setMadeFrom(from);
  }
  // ⭐ …and how it was divided: a cut wheel salted is the same cut wheel.
  if (recipe.getCure() !== null && fromStuff !== null && MixinApi.isPortioned(fromStuff) && MixinApi.isPortioned(output)) {
    output.divideLike(fromStuff);
  }
}

/** What food keeps of the fire: the water in it boils, and holds it there. */
const FOOD_HOTTEST_K = 373;

/**
 * ⭐ A dish comes to the table as hot as it was cooked (food-and-drink W5): the
 * food goes into the bowl at the working's heat, never over what its own water
 * boils at, and warms the bowl a spoonful at a time. ⚠ Before the food lands, as every calorimetric
 * pour. Without it a stew straight off the fire was the temperature of the
 * room, and in a cold kitchen it was stone cold.
 */
function warmDish(dish: Stuff, litres: number, material: Material, heatK: number): void {
  if (!(heatK > 0) || !MixinApi.isThermal(dish)) return;
  dish.mixPour(litres, material, Math.min(heatK, FOOD_HOTTEST_K), 'ladled');
}

/**
 * Domain seam — apply an **edible** output (cooking's plated dish): fill
 * the output's bulk slot with the recipe's authored food Material at the
 * authored portion. The material must be edible — a recipe authoring an
 * inedible `outputMaterial` under `outputApplication: edible` is a content
 * bug, caught loudly.
 */
async function applyEdibleOutput(output: Stuff, recipe: Recipe, w: Working): Promise<Grade> {
  const outSlot = BulkableApi.slotFor(output, undefined);
  if (!outSlot) {
    throw new Error(
      `CraftingLogic: edible output '${recipe.getOutputTemplate()}' is not ` +
        `Bulkable`,
    );
  }
  // ⭐ The serve SOILS the vessel — dish, platter or the pot itself. A
  // claimed vessel that nobody marked used would be re-claimable forever
  // and the whole wash loop would be decorative; and a pot exempted from
  // it could serve dinner every night and never need cleaning.
  const pool = asPoolGlass(output);
  if (typeof pool.markUsed === 'function') pool.markUsed();

  const authored = recipe.getOutputMaterial();
  const material = await StuffApi.singleton<Material>(authored || GENERIC_COOKED_MATERIAL);
  if (authored && !MixinApi.hasEdibility(material)) {
    throw new Error(
      `CraftingLogic: edible output material '${authored}' is not edible`,
    );
  }
  warmDish(output, recipe.getOutputPortionL(), material, recipe.getRequiresHeatK());
  outSlot.setMaterial(material);
  outSlot.setAmount(Quantity.of(recipe.getOutputPortionL(), 'L'));
  const parts = inputParts(recipe, true, w.matched, w.matchedItems);
  return stampBatch(
    { kind: 'pool', slot: outSlot },
    batchOf(recipe, true, recordOf(recipe, material, parts), w),
  );
}

/**
 * Domain seam — consume the matched **item** inputs (conservation), the
 * discrete sibling of {@link consumeBulkInputs}: a stack is debited by
 * exactly the matched units (destructed when fully drawn); a discrete
 * Tangible is destructed whole — its chattel id released by the shipped
 * `onDestruct` path. Mismatches are programmatic conservation breaches →
 * throw (feasibility was already checked).
 */
async function consumeItemInputs(matched: MatchedItemInput[]): Promise<void> {
  for (const m of matched) {
    if (m.drawnKg !== undefined) {
      if (!MixinApi.isTangible(m.stuff) || m.stuff.getMass().rawValue() < m.drawnKg) {
        throw new Error('CraftingLogic: conservation breach — a lump is short of the weight drawn from it');
      }
      await m.stuff.lighten(m.drawnKg);
    } else if (m.stack) {
      if (!MixinApi.isStackable(m.stuff)) {
        throw new Error(
          'CraftingLogic: conservation breach — a stack input lost its stack',
        );
      }
      const q = m.stuff.getQuantity();
      if (q < m.count) {
        throw new Error(
          `CraftingLogic: conservation breach — debiting ${m.count} of ` +
            `${q} units`,
        );
      }
      if (q === m.count) StuffApi.destruct(m.stuff);
      else m.stuff.setQuantity(q - m.count);
    } else if (m.portion) {
      if (!MixinApi.isPortioned(m.stuff) || m.stuff.getPortionsLeft() < m.count) {
        throw new Error(
          'CraftingLogic: conservation breach — a cut whole is short of the portions drawn from it',
        );
      }
      await m.stuff.takePortion(m.count);
    } else {
      if (m.count !== 1) {
        throw new Error(
          `CraftingLogic: conservation breach — a discrete input is ` +
            `consumed whole (count ${m.count})`,
        );
      }
      StuffApi.destruct(m.stuff);
    }
  }
}

/**
 * Domain seam #2 — consume the inputs (conservation). The **only** bulk-
 * specific consume step: debit each matched bottle slot by exactly its
 * measure (strict). Stacks/items add sibling `consumeStackInputs` /
 * `consumeItemInputs`. A short debit is a programmatic conservation breach →
 * throw (feasibility was already checked).
 */
function consumeBulkInputs(matched: MatchedInput[]): void {
  for (const m of matched) {
    const result = BulkableApi.transfer(m.slot, null, {
      kind: 'measure',
      litres: m.measureL,
      mode: 'strict',
    });
    if (Math.abs(result.applied - m.measureL) > EPS) {
      throw new Error(
        `CraftingLogic: conservation breach — debited ${result.applied} ` +
          `of ${m.measureL} L`,
      );
    }
  }
}

/** The share of a dish's own flavor the fat it was fried in keeps. */
const LEFT_IN_THE_FAT = 0.02;

/** A frying medium on its way back to where it was drawn from. */
interface GivenBack {
  slot: BulkSlot;
  litres: number;
  material: Material;
  makeup: readonly CompositionEntry[];
}

/**
 * ⭐ **The fat a dish was fried in goes back in the crock** (D24), tasting a
 * little of what was fried: onions in it, and next week's potatoes know.
 * ⭐ Water does not: what a pudding was boiled in is tipped out, never back in
 * the butt for the whole house to drink. A fat is what has a smoke point.
 * Worked out while the food is still there to read; `parts` is the dish's.
 */
function givenBack(
  drawn: readonly { slot: BulkSlot; litres: number; material: Material | null; makeup?: readonly CompositionEntry[] }[],
  parts: readonly MakeupPart[],
  worked: readonly WorkedStage[],
): GivenBack[] {
  return drawn.flatMap(({ slot, litres, material, makeup }) => {
    if (!(litres > 0) || material === null) return [];
    if (!MixinApi.hasCombustion(material) || !(material.getSmokePoint().rawValue() > 0)) return [];
    const food = parts
      .filter((p) => p.material !== material)
      .map((p) => ({ ...p, kg: p.kg * LEFT_IN_THE_FAT }));
    const mixed = MaterialApi.foldMakeup([{ material, kg: bulkPartKg(material, litres), makeup }, ...food]);
    return [{ slot, litres, material, makeup: throughStages(mixed, worked) }];
  });
}

/** Put it back, folded with what is still in there; a vessel that went elsewhere or filled up loses it. */
function pourBack(back: readonly GivenBack[]): void {
  for (const { slot, litres, material, makeup } of back) {
    const holder = slot.getHolder();
    if (holder.isDestroyed()) continue;
    const heldL = slot.getAmount().rawValue();
    if (heldL > EPS && slot.getMaterialPath() !== material.getTemplatePath()) continue;
    const goesIn = Math.min(litres, roomL(holder));
    if (!(goesIn > EPS)) continue;
    const held = slot.getPayload() ?? {};
    if (heldL <= EPS) slot.setMaterial(material);
    slot.setAmount(Quantity.of(heldL + goesIn, 'L'));
    slot.setPayload({
      ...held,
      makeup: MaterialApi.foldMakeup([
        { material, kg: bulkPartKg(material, heldL), makeup: held.makeup },
        { material, kg: bulkPartKg(material, goesIn), makeup },
      ]),
    });
  }
}

/** A recipe a build matched, and how far off its proportion it was. */
interface BuildMatch extends BuildFit {
  recipe: Recipe;
  /** What the pot gave it, stretch by stretch. */
  worked: WorkedStage[];
}

/** Each count of contributions → every tag among them and the highest boil of what carries it (`0` = none). */
type Media = ReadonlyMap<number, ReadonlyMap<string, number>>;

/**
 * Reverse-match a manual-build buffer to a recipe (ceramics re-plan
 * R1-D2/D3): a recipe is satisfied when the build was taken to its heats
 * (`Recipe.workedBy`) and holds what it asks for in its PROPORTION
 * (`Recipe.fit`), nothing left over. When several recipes are satisfied by the same
 * buffer (the smithing ladder: poker and knife are both one ferrous
 * item — only their heat gates differ), **the work determines the
 * form**: the most heat-demanding satisfied recipe wins (you worked it
 * at knife heat, you drew a knife; ease off the bellows to make the
 * poker). Equal heat falls to the closer proportion, then to the recipe that
 * asked for it more exactly ({@link narrower}), then to catalogue order.
 * Returns null for an off-spec build (→ the generic mint). The
 * knowledge/deed gate rides on top.
 */
async function matchBuild(
  recipes: readonly Recipe[],
  contributions: readonly BuildContribution[],
  heats: readonly BuildHeat[],
  media: Media,
  densities: ReadonlyMap<string, number>,
  bench: BuildBench,
): Promise<BuildMatch | null> {
  const dials = { tolerance: proportionTolerance(), minScale: proportionMinScale() };
  const capAt = (medium: string, after: number): number | undefined => media.get(after)?.get(medium);
  let best: BuildMatch | null = null;
  for (const recipe of recipes) {
    const worked = recipe.workedBy(heats, contributions.length, capAt);
    if (!worked) continue; // never worked hot enough, or not in what it wants
    const fit = recipe.fit(contributions, densities, dials);
    if (!fit) continue;
    const heat = recipe.getPeakHeatK();
    const bestHeat = best?.recipe.getPeakHeatK() ?? -Infinity;
    const match: BuildMatch = { recipe, worked, ...fit };
    if (
      !best ||
      heat > bestHeat ||
      (heat === bestHeat &&
        (fit.d < best.d - EPS ||
          (fit.d <= best.d + EPS && (await narrower(match, best, contributions, bench)))))
    ) {
      best = match;
    }
  }
  return best;
}

/** Where a build is finished: what it goes into, and the tools about. */
interface BuildBench {
  vessel: Stuff | null;
  tools: readonly (Stuff & Tooled)[];
}

/**
 * ⭐ Of two recipes the same build answers equally well, the one that asked for
 * what went in more exactly: proofed dough is a lean loaf's *proofed dough* before
 * it is a flatbread's *dough*. A tag few materials carry says more than one
 * many do. When both asked alike, the one the bench is laid for: the vessel it
 * goes into is that recipe's kind (a wash bucket makes a wash of the grist a
 * wort bucket makes a wort of), or a tool only it asks for is there (honey spun,
 * not crushed). Then the one whose time at the heat is nearer to what a
 * working by hand gives it.
 */
async function narrower(
  a: BuildMatch,
  b: BuildMatch,
  contributions: readonly BuildContribution[],
  bench: BuildBench,
): Promise<boolean> {
  const breadth = async (m: BuildMatch): Promise<number> => {
    let n = 0;
    for (const [i, c] of contributions.entries()) {
      const tags = c.category ? [c.category, ...(c.tags ?? [])] : c.tags ?? [];
      const asked = m.slots[i]?.asks.find((t) => tags.includes(t));
      if (asked !== undefined) n += (await MaterialApi.findByTag(asked)).length;
    }
    return n;
  };
  const [wideA, wideB] = [await breadth(a), await breadth(b)];
  if (wideA !== wideB) return wideA < wideB;
  const kind = bench.vessel !== null && MixinApi.isVesselKind(bench.vessel) ? bench.vessel.getCategory() : '';
  const laid = async (m: BuildMatch): Promise<number> =>
    (kind !== '' && (await outputVesselKind(m.recipe)) === kind ? 100 : 0) +
    m.recipe.getToolCapabilities().filter((c) => bench.tools.some((t) => t.hasCapability(c))).length;
  const [laidA, laidB] = [await laid(a), await laid(b)];
  if (laidA !== laidB) return laidA > laidB;
  const off = (m: BuildMatch): number =>
    Math.abs(m.worked.reduce((s, w) => s + w.stage.holdS, 0) - ThermalDose.defaultHoldS() * m.worked.length);
  return off(a) < off(b);
}

/**
 * What a vessel's build can come to: anything a bowl or a glass is filled with,
 * and a thing you hold when it is food (a loaf, a cured cut). A pot does not
 * make a knife of the iron that was put in it.
 */
async function vesselMakes(
  recipe: Recipe,
  contributions: readonly BuildContribution[],
): Promise<boolean> {
  if (recipe.getOutputApplication() !== 'tangible') return true;
  const paths = recipe.getOutputMaterial()
    ? [recipe.getOutputMaterial()]
    : contributions.flatMap((c) => c.materialPath ?? []);
  for (const path of paths) {
    if (MixinApi.hasEdibility(await StuffApi.singleton<Material>(path))) return true;
  }
  return false;
}

/**
 * The media in the pot at each heat, and in it now, so the synchronous
 * {@link matchBuild} can clamp per recipe. A tag is present iff something
 * banked by then carries it (a broth carries its water's); the value is the
 * HIGHEST ceiling among them — bank both tallow and butter and you are assumed
 * to reach for the one that takes the heat.
 */
async function mediaOf(
  heats: readonly BuildHeat[],
  contributions: readonly BuildContribution[],
): Promise<Media> {
  const out = new Map<number, ReadonlyMap<string, number>>();
  for (const after of [...heats.map((h) => h.after), contributions.length]) {
    if (out.has(after)) continue;
    const caps = new Map<string, number>();
    for (const c of contributions.slice(0, after)) {
      if (!c.materialPath) continue;
      const own = await StuffApi.singleton<Material>(c.materialPath);
      const generic = c.materialPath === GENERIC_MIXED_MATERIAL || c.materialPath === GENERIC_COOKED_MATERIAL;
      const inIt = generic
        ? (c.makeup ?? []).flatMap((e) => MaterialApi.materials().peek(e.materialPath) ?? [])
        : [];
      for (const material of [own, ...inIt]) {
        const cap = mediumCapK(material);
        for (const tag of material.getTags()) caps.set(tag, Math.max(caps.get(tag) ?? 0, cap));
      }
    }
    out.set(after, caps);
  }
  return out;
}

/**
 * Pre-resolve the density (kg/m³) of every material the buffer banked, so
 * the synchronous {@link buildFit} weighs a pour by mass. A contribution
 * naming no material weighs as water.
 */
async function resolveDensities(
  contributions: readonly BuildContribution[],
): Promise<Map<string, number>> {
  const densities = new Map<string, number>();
  for (const c of contributions) {
    if (!c.materialPath || densities.has(c.materialPath)) continue;
    const material = await StuffApi.singleton<Material>(c.materialPath);
    densities.set(c.materialPath, material.getDensity().rawValue());
  }
  return densities;
}

/** The `crafting.proportion.tolerance` dial — the furthest a slot may sit. */
function proportionTolerance(): number {
  return dial(AppSettingKeys.craftingProportionTolerance, 0.12);
}

/** The `crafting.proportion.minScale` dial — the smallest batch that counts. */
function proportionMinScale(): number {
  return dial(AppSettingKeys.craftingProportionMinScale, 0.5);
}

/**
 * What an off-proportion build costs its grade (R1-D2): within a third of
 * the tolerance nothing, within two thirds one band, else two — a lean
 * batch is a poorer batch.
 */
function proportionBands(d: number): number {
  const tol = proportionTolerance();
  if (d <= tol / 3 + EPS) return 0;
  if (d <= (2 * tol) / 3 + EPS) return 1;
  return 2;
}

/**
 * The evidence tail of a successful, recipe-matched craft-resolve
 * (DECISION J) — one place for both `craftImpl` and `mintFromBuildImpl`:
 *
 *  1. **Advancement**: append a Transcript deed against the recipe's
 *     authored `discipline` at its authored `difficulty` (default
 *     `easy`).
 *
 *     ⚠ The guard below reads *a recipe authoring no discipline records
 *     nothing*, and this comment used to add "— the bar's rows stay
 *     unrecorded exactly as today". **That has been false since the bar
 *     got a Discipline**: all 25 hospitality rows author
 *     `discipline: bartending`, and so does every other recipe in the
 *     realm — 97 of 97, across thirteen packs, in ten disciplines. So
 *     the guard is a defence against a row that forgot, not a
 *     description of a venue. Pouring a drink credits a bartending deed
 *     and always did.
 *  2. **Watch = claim**: every *other* present command-giving agent in
 *     the maker's location with a durable identity gains the known-of
 *     claim (idempotent) — watching a maker demonstrate teaches you *of*
 *     the recipe; your own first execution is always the deed.
 */
async function recordCraftEvidence(
  maker: Stuff | null,
  recipe: Recipe,
): Promise<boolean> {
  if (!maker) return false;
  // ⭐ The can-make DEED — "your own first execution is always the deed".
  // Crafting's own record (controllers-are-io D18): it used to be minted
  // by the script system, in the same call that auto-transcribed a
  // recipe-script, and only by the hand verbs that called it — so knead,
  // carve, fit and every one-shot taught nothing. Recorded for every
  // recipe, ladder or not: a deed of a row nobody gates on costs nothing
  // and is still true.
  let learned = false;
  const recipeId = recipe.getRecipeId();
  if (recipeId && MixinApi.isPersona(maker)) {
    const key = RecipeKnowledge.madeKey(recipeId);
    if (!(await maker.hasDone(key))) {
      await maker.recordChronicleOnce(key, RecipeKnowledge.madeEntry(recipe.getName()));
      learned = true;
    }
  }
  // ⭐ The recipe names what making it exercises (tropes D9); a recipe with
  // no discipline credits nothing.
  const exercise = Exercise.from(recipe.getPath(), {
    discipline: recipe.getDiscipline(),
    difficulty: recipe.getDifficulty() || 'easy',
  });
  if (!exercise) return learned;
  if (MixinApi.isAdvancing(maker)) await maker.recordExercise(exercise, { outcome: 'success' });
  if (!MixinApi.isContainable(maker)) return learned;
  const location = maker.getContainer();
  if (!location || !MixinApi.isContainer(location)) return learned;
  for (const witness of location.getContents()) {
    if (witness === maker) continue;
    if (!MixinApi.isCommandGiver(witness)) continue;
    if (!witness.getIdentityPath()) continue;
    if (!MixinApi.isPersona(witness)) continue;
    await witness.recordChronicleOnce(
      RecipeKnowledge.knownKey(recipe.getRecipeId()),
      RecipeKnowledge.knownEntry(recipe.getName()),
    );
  }
  return learned;
}

/** The authored bill on a row, read off its template (no clone). */
async function billOfRow(path: string): Promise<Bill | null> {
  try {
    const tpl = await Template.findByPath(path);
    const bill = (tpl?.data as { bill?: unknown } | undefined)?.bill as Bill | undefined;
    return bill && Array.isArray(bill.parts) ? bill : null;
  } catch {
    return null;
  }
}

/**
 * ⭐⭐ **The assembly arm** (assembly D3) — record which input became which
 * part, on an output that is made of parts.
 *
 * The tangible arm above flattens: one material, one summed mass. That is
 * still the whole's material and mass. This keeps what the flatten loses,
 * as a record on the instance — a line per recipe slot, carrying the
 * input's own material, grade, wear, form and maker, and (when the input
 * was itself an assembly) its own record nested inside. The joints come
 * from the row's bill, made at full tension under the assembler's hand.
 *
 * Runs when the output composes `AssembledMixin` AND it is made of parts
 * by declaration (a bill) or by recipe (two or more distinct item slots).
 * ⭐ The pick needs no bill for this: its shipped recipe has a `head` slot
 * and a `haft` slot, and that is two parts.
 *
 * A one-slot craft whose input was itself an assembly carries the record
 * across (re-hafting by recipe keeps what the head was).
 *
 * ⚠ The narrowing here is on an output this function is already writing —
 * the one legitimate narrowing the assembly build allows at the mint.
 */
function applyAssembledOutput(
  output: Stuff,
  matchedItems: MatchedItemInput[],
  makerIdentity: string,
): void {
  if (!MixinApi.isAssembled(output)) return;
  const bill = output.getBill();
  const slots = [
    ...new Set(matchedItems.map((m) => m.slotName).filter((n): n is string => !!n)),
  ];
  if (!bill && slots.length < 2) {
    const only = matchedItems[0];
    if (
      matchedItems.length === 1 &&
      only &&
      MixinApi.isAssembled(only.stuff)
    ) {
      output.recordAssembly(only.stuff.getParts(), only.stuff.getJoints());
    }
    return;
  }
  const lines: PartLine[] = [];
  for (const slot of slots) {
    const ms = matchedItems.filter((m) => m.slotName === slot);
    const first = ms[0]!;
    const billPart = bill?.parts.find((p) => p.part === slot) ?? null;
    const count = ms.reduce((n, m) => n + m.count, 0);
    // Weakest link across the members that went into the line.
    const grade = ms.reduce((g, m) => g.min(m.grade), first.grade);
    const conditions = ms.map((m) =>
      MixinApi.isDurable(m.stuff) ? m.stuff.getCondition() : 1,
    );
    const condition = conditions.reduce((a, b) => a + b, 0) / conditions.length;
    const makers: string[] = [];
    for (const m of ms) {
      const by = MixinApi.isCrafted(m.stuff) ? m.stuff.getMaker() : '';
      if (by && !makers.includes(by)) makers.push(by);
    }
    if (makerIdentity && !makers.includes(makerIdentity)) makers.push(makerIdentity);
    const line: PartLine = {
      part: slot,
      template: first.stuff.getTemplatePath() ?? billPart?.template ?? '',
      count,
      role: billPart?.role ?? 'structural',
      material: first.material.getTemplatePath() ?? '',
      grade: grade.getBand(),
      condition,
      failed: 0,
      makers,
    };
    if (billPart?.plural) line.plural = billPart.plural;
    // ⭐ The room the members took as they went in (size and carrying D2):
    // an assembly's volume is its lines'. Any member of unknown size leaves
    // the line unrecorded, and the whole answers by its own mass.
    let lineVolume = 0;
    for (const m of ms) {
      const v = MixinApi.isShaped(m.stuff) ? m.stuff.getVolumeM3() : null;
      if (v === null || !(v > 0)) { lineVolume = 0; break; }
      const units = MixinApi.isStackable(m.stuff) ? Math.max(1, m.stuff.getQuantity()) : 1;
      lineVolume += (v / units) * m.count;
    }
    if (lineVolume > 0) line.volumeM3 = lineVolume;
    if (MixinApi.isConstructed(first.stuff)) {
      const form = first.stuff.getConstructionForm();
      if (form) line.form = form;
    }
    // ⭐ Worked GREEN: the set wears faster and, once it has dried in
    // place, warps (assembly D2) — the stated reason green work fails.
    if (ms.some((m) => MixinApi.isSeasoning(m.stuff) && m.stuff.isGreen())) {
      line.green = true;
      line.greenAt = WorldClockApi.getNow().rawValue();
    }
    // ⭐ …and a flat-sawn member that has dried is CUPPED: harmless in a
    // pegged frame, fatal under a glue line (the joint reads it at seat).
    if (ms.some((m) => MixinApi.isSeasoning(m.stuff) && m.stuff.isCupped())) {
      line.cupped = true;
    }
    if (MixinApi.isAssembled(first.stuff) && !first.stuff.isOnePiece()) {
      line.parts = first.stuff.getParts();
      line.joints = first.stuff.getJoints();
    }
    // ⭐ What the part carries, it carries in (repair D2): its edge, the
    // recipe and mould that made it, its mends, and a name it bears. The
    // bill's found-default name is never read here — a crafted thing is
    // nameless unless one of its parts already was.
    if (ms.length === 1) Object.assign(line, carriedState(first.stuff));
    else {
      const recipe = MixinApi.isCrafted(first.stuff) ? first.stuff.getRecipe() : '';
      if (recipe) line.recipe = recipe;
    }
    lines.push(line);
  }
  // Bill parts no slot supplied — a wear part the kind declares that the
  // recipe does not consume — read at the bill's defaults.
  if (bill) {
    const ownMaterial = MixinApi.isTangible(output)
      ? (output.getMaterial()?.getTemplatePath() ?? '')
      : '';
    for (const p of bill.parts) {
      if (lines.some((l) => l.part === p.part)) continue;
      lines.push({
        part: p.part,
        template: p.template,
        count: p.count,
        role: p.role,
        material: p.material ?? ownMaterial,
        grade: 'fair',
        condition: 1,
        failed: 0,
        makers: makerIdentity ? [makerIdentity] : [],
        ...(p.plural ? { plural: p.plural } : {}),
      });
    }
  }
  const joints: JointState[] = (bill?.joints ?? []).map((j) => ({
    key: j.key,
    method: j.method,
    members: [...j.members],
    ...(j.fastener ? { fastener: j.fastener } : {}),
    tension: 1,
    maker: makerIdentity,
  }));
  output.recordAssembly(lines, joints);
}

/**
 * Put a minted output where the request's {@link Landing} says — the
 * maker's hands, where they stand, or a named container. Only WHERE is
 * decided here: the movement primitive derives the rest (its title, from
 * the maker; its recorded place).
 */
async function landOutput(
  output: Stuff,
  maker: Stuff | null,
  landing: Landing,
): Promise<void> {
  if (landing === 'none' || !maker) return;
  let into: Stuff | null;
  if (landing === 'hands') into = maker;
  else if (landing === 'here') {
    into = MixinApi.isContainable(maker) ? maker.getContainer() : null;
  } else into = landing.into;
  if (
    !into ||
    !MixinApi.isContainer(into) ||
    !MixinApi.isContainable(output)
  ) {
    return;
  }
  // ⭐ Made (D-W7a; size and carrying W8): to whoever made it — `move`
  // routes it on a carrier (a hand, a pocket, a bag, else set down where
  // they stand, and the maker is told). Never refused after the inputs are
  // spent.
  ContainmentApi.move(output, into);
}

/**
 * ⭐ **The ONE mint for a thing made of several** (ceramics re-plan
 * R1-D7). See {@link CraftingApi.mintFromBuild}. Reuses the craft quality
 * model — weakest-link `Grade`, the output seams' apply shapes, and
 * `CraftedMixin.stamp` — over one record of what went in, held either of
 * two ways:
 *
 *  - a **buffer** (`contributions`) — the shaker, the pot, the trough, the
 *    workpiece — banked as it went in and already debited (no re-consume);
 *  - a **charge** (`charge`) — a compounding vessel's physical contents,
 *    read by the vessel's own `chargeContributions()` and consumed HERE.
 *
 * From there one path runs — reverse-match, grade, method fit, the
 * inputs' spoilage + the kit, the maker — and then the **namer**: the
 * charge vessel's `productMaterial` when it names one (a glaze tub makes
 * glaze whatever went in; no recipe is consulted, so a vessel-named
 * product has a material and no recipe), else the matched recipe's
 * output, else the generic pot-luck / worked lump.
 */
async function mintFromBuildImpl(req: BuildMintRequest): Promise<CraftOutcome> {
  const charge = req.charge ?? null;
  if (charge !== null && !MixinApi.isCompounding(charge)) {
    return { ok: false, reason: 'no-output', detail: 'not-compounding' };
  }
  const banked =
    charge !== null
      ? charge.chargeContributions()
      : req.steep
        ? await steepedBuild(req.steep, req.vessel ?? null)
        : req.contributions ?? [];
  if (banked.length === 0) {
    return { ok: false, reason: 'insufficient-input', detail: 'empty-build' };
  }
  // ⭐ The namer a charge vessel brings with it, resolved up front: a
  // named product consults no recipe at all.
  let named: Material | null = null;
  let contributions: readonly BuildContribution[] = banked;
  if (charge !== null && charge.getProductMaterial() !== '') {
    named = MaterialApi.materials().peek(charge.getProductMaterial()) ?? null;
    if (named === null) {
      return { ok: false, reason: 'no-output', detail: 'product-material-missing' };
    }
    // One piece that already IS the product — its material AND its kind —
    // there is nothing to work in. ⭐ A jug made of the pit's clay is not the
    // product (a lump is): treading it in is the reclaim (B99).
    const only = contributions.length === 1 ? contributions[0]! : null;
    const productKind = charge.getProductTemplate();
    if (
      only?.kind === 'item' &&
      only.materialPath === named.getTemplatePath() &&
      (productKind === '' || only.templatePath === undefined || only.templatePath === productKind)
    ) {
      return { ok: false, reason: 'insufficient-input', detail: 'already-compounded' };
    }
  }
  // Resolve the maker. Prefer a live acting author (completed-sync /
  // tests); fall back to the dispatch-captured `makerPath` for the normal
  // engaged-completion case, where the command frame is already gone.
  // Both are context-derived, never a wire value.
  const liveMaker = (ExecutionContextApi.getActingAuthor() ?? null) as Stuff | null;
  const makerPath = liveMaker?.getIdentityPath() ?? req.makerPath ?? '';
  const makerStuff =
    liveMaker ??
    // ⚠⚠ By IDENTITY, never lineage: every player Avatar shares one
    // templatePath, so a lineage lookup credited a hand build to whichever
    // Avatar that row resolved to (antipatterns.md § Keying a PERSON on
    // `getTemplatePath()`).
    (makerPath ? (StuffApi.findByIdentityPath<Stuff>(makerPath)[0] ?? null) : null);

  let match: BuildMatch | null = null;
  if (named === null) {
    const catalogue = await requireCatalogue();
    // What each is the making of, by its substance as well as by its own record.
    contributions = banked.map((c) => ({
      ...c,
      madeBy: [...(c.madeBy ?? []), ...catalogue.wordsMaking(c.materialPath ?? '')],
    }));
    const heats = req.heats?.length ? req.heats : [{ heatK: req.heatedToK ?? 0, after: contributions.length }];
    const recipes: Recipe[] = [];
    for (const recipe of catalogue.allRecipes()) {
      if (req.steep && !steeps(recipe)) continue;
      if (!req.workpiece && charge === null && !(await vesselMakes(recipe, contributions))) continue;
      recipes.push(recipe);
    }
    match = await matchBuild(
      recipes,
      contributions,
      heats,
      await mediaOf(heats, contributions),
      await resolveDensities(contributions),
      { vessel: req.vessel ?? null, tools: reachableTools(makerStuff) },
    );
  }
  const recipe = match?.recipe ?? null;
  if (req.steep) {
    // Nothing is spent on a steep that comes to nothing.
    if (recipe === null) return { ok: false, reason: 'insufficient-input', detail: 'steep' };
    await StuffApi.destruct(req.steep);
    const belly = req.vessel ? BulkableApi.slotFor(req.vessel, undefined) : null;
    if (belly) BulkableApi.transfer(belly, null, { kind: 'all' });
  }

  // Weakest-link grade over the buffer, less what an off-proportion build
  // costs (R1-D2), floored at a matched recipe's base.
  let grade = Grade.deriveAtFixedControl(
    contributions.map((c) => Grade.of(c.gradeBand)),
  );
  if (match) {
    grade = Grade.fromOrdinal(grade.getOrdinal() - proportionBands(match.d));
  }
  if (recipe) {
    const base = recipe.getBaseGrade();
    if (base) grade = grade.max(base);
  }
  // ⭐⭐⭐ Did the method suit the meat? One band, either way.
  //
  // ⚠ Here, at the ONE place a build's grade is derived, rather than in
  // the vessel sub-path: a workpiece mint and an edible mint both come
  // through this line, so a single hook cannot be bypassed by a route.
  grade = applyMethodFit(
    grade,
    recipe,
    contributions.map((c) => c.materialPath),
  );

  if (req.workpiece) {
    const minted = await mintWorkpiece(
      req.workpiece,
      recipe,
      grade,
      makerPath,
      makerStuff,
    );
    if (minted.ok) await landOutput(minted.output, makerStuff, req.landing ?? 'hands');
    return minted;
  }
  const build: MintBuild = {
    contributions,
    charge,
    named,
    recipe,
    grade,
    makerPath,
    makerStuff,
    match,
    heatedToK: req.heatedToK ?? 0,
  };
  if (charge !== null && named !== null && charge.getProductTemplate() !== '') {
    return mintProduct(charge, named, build);
  }
  // ⭐ A loaf is a thing, not bread standing in a dish: it asks for no dish.
  if (charge === null && recipe?.getOutputApplication() === 'tangible') {
    const minted = await mintPiece(recipe, build);
    if (minted.ok) await landOutput(minted.output, makerStuff, req.landing ?? 'hands');
    return minted;
  }
  return mintVessel(charge ?? req.vessel ?? null, req.method ?? null, build);
}

/** A thing laid in a vessel's liquid, as a build: the thing, and all of the liquid. */
async function steepedBuild(solute: Stuff, vessel: Stuff | null): Promise<BuildContribution[]> {
  const material = MixinApi.isTangible(solute) ? solute.getMaterial() : null;
  const slot = vessel !== null ? BulkableApi.slotFor(vessel, undefined) : null;
  const path = slot?.getMaterialPath() ?? null;
  if (material === null || vessel === null || slot === null || path === null) return [];
  const liquid = await StuffApi.singleton<Material>(path);
  return [
    new Ingredient(solute, material).banked(),
    new Ingredient(vessel, liquid, slot).banked(slot.getAmount().rawValue()),
  ];
}

/** A recipe that is only a thing laid in a liquid: no fire, no tool, one thing. */
function steeps(recipe: Recipe): boolean {
  const slots = recipe.getInputSlots();
  return (
    recipe.getOutputApplication() === 'bulk' &&
    recipe.getPeakHeatK() === 0 &&
    recipe.getToolCapabilities().length === 0 &&
    slots.length === 2 &&
    slots.filter((s) => s.kind === 'item').length === 1
  );
}

/** The one path's state, handed from {@link mintFromBuildImpl} to a namer. */
interface MintBuild {
  contributions: readonly BuildContribution[];
  /** The compounding vessel whose contents are the build, else null. */
  charge: (Stuff & Compounding) | null;
  /** The charge vessel's product material, when it names one. */
  named: Material | null;
  recipe: Recipe | null;
  grade: Grade;
  makerPath: string;
  makerStuff: Stuff | null;
  /** How it fitted the recipe, slot by slot and heat by heat; null when it is nobody's. */
  match: BuildMatch | null;
  /** The hottest the build was taken to; what a pot of nobody's recipe was held at. */
  heatedToK: number;
}

/**
 * What a build was held at, stretch by stretch. A recipe's is the recipe's own
 * ({@link demandOf}), as the one-shot's is, so one dish made by either route is
 * one dish; a pot of nobody's is held at the fire's.
 */
function heldBy(build: MintBuild): HeldHeat[] {
  if (build.match === null) return [{ heatK: build.heatedToK, holdS: ThermalDose.defaultHoldS() }];
  return demandOf(build.match.recipe);
}

/**
 * The parts of a build by mass, for the one fold: a bulk contribution is
 * its litres at its density; an item is the mass banked with it (every
 * unit), else — a contribution banked with no mass — `count` servings.
 */
async function buildParts(
  contributions: readonly BuildContribution[],
): Promise<MakeupPart[]> {
  const parts: MakeupPart[] = [];
  for (const c of contributions) {
    if (!c.materialPath) continue;
    const m = await StuffApi.singleton<Material>(c.materialPath);
    parts.push({
      material: m,
      kg:
        c.kind === 'item'
          ? c.massKg ?? itemPartKg(m, c.count ?? 1)
          : bulkPartKg(m, c.measureL),
      // The banked pour remembers what its source was made of (D25).
      makeup: c.makeup,
    });
  }
  return parts;
}

/**
 * What the build's inputs bring to the product's spoilage: the banked
 * loads (killed if the working got hot enough), and — food only, as at
 * the bench — the dish it goes into and the hand that made it (D14).
 */
function buildSpoilage(build: MintBuild, vessel: Stuff | null): SpoilageOutcome {
  const perishable = build.contributions.some((c) =>
    Freshness.isPerishable(
      c.materialPath
        ? MaterialApi.materials().peek(c.materialPath) ?? null
        : null,
    ),
  );
  return buildMicrobialLoad(
    heldBy(build),
    build.contributions,
    perishable ? kitInoculum(vessel === null ? [] : [vessel], build.makerStuff) : {},
  );
}

/** The live pieces a charge holds — what `chargeContributions()` read. */
function chargePieces(charge: Stuff): Stuff[] {
  if (!MixinApi.isContainer(charge)) return [];
  return charge
    .getContents()
    .filter(
      (c) => !c.isDestroyed() && MixinApi.isTangible(c) && c.getMaterial() !== null,
    );
}

/**
 * ⭐ A charge is consumed at the mint, as a buffer was consumed at the
 * pour: every piece destructed, the belly emptied.
 */
async function consumeCharge(charge: Stuff): Promise<void> {
  for (const piece of chargePieces(charge)) await StuffApi.destruct(piece);
  if (MixinApi.isBulkable(charge) && charge.hasInteriorBulk()) {
    charge.setBulkAmount('interior', Quantity.of(0, 'L'));
    charge.setBulkMaterial('interior', null);
    charge.setBulkPayload('interior', null);
  }
}

/**
 * The namer for a charge vessel that names a SOLID product (`productTemplate`):
 * one piece, cloned from the row, made of the named material at the mass of
 * everything that went in, its makeup the inputs' by mass, carrying their
 * spoilage, stamped, and put back in the vessel.
 */
async function mintProduct(
  charge: Stuff & Compounding,
  named: Material,
  build: MintBuild,
): Promise<CraftOutcome> {
  const parts = await buildParts(build.contributions);
  const totalKg = parts.reduce((sum, p) => sum + p.kg, 0);
  if (!(totalKg > 0)) {
    return { ok: false, reason: 'insufficient-input', detail: 'empty-build' };
  }
  const product = await StuffApi.clone<Stuff>(charge.getProductTemplate(), undefined, {
    madeFrom: chargePieces(charge),
  });
  if (MixinApi.isTangible(product)) {
    product.setMaterial(named);
    product.setMass(Quantity.of(totalKg, 'kg'));
  }
  if (MixinApi.isComposition(product)) product.setMakeup(MaterialApi.foldMakeup(parts));
  // The load, the silent half and the poison they had made ride it, as they
  // ride a one-shot's piece.
  if (MixinApi.isFresh(product)) {
    const outcome = buildSpoilage(build, charge);
    product.setMicrobialLoad(outcome.load);
    product.setImparted({ formedToxins: outcome.formed });
    if (MixinApi.isContaminable(product)) product.setPathogenLoads(outcome.pathogens);
  }
  if (MixinApi.isCrafted(product)) {
    product.stamp({
      maker: build.makerPath,
      grade: build.grade,
      recipe: '',
      craftedAt: WorldClockApi.getNow().rawValue(),
    });
  }
  await consumeCharge(charge);
  if (MixinApi.isContainable(product) && MixinApi.isContainer(charge)) {
    ContainmentApi.move(product, charge);
  }
  return { ok: true, output: product, grade: build.grade, recipeId: '' };
}

/**
 * ⭐⭐⭐ **The cooking law: does the METHOD suit the MEAT?**
 *
 * A muscle that works carries connective tissue; collagen gelatinizes
 * only under long, moist heat. So a shoulder braises and a loin sears,
 * and getting it the wrong way round ruins the dish — real food science,
 * and **predictable without a table**.
 *
 * ⭐⭐ **It reads the MATERIAL, not the cut object**, and that is both
 * simpler and the engine's own law (`response = f(mechanism, material,
 * construction)`). A cut's `_materialPath` IS its muscle, so this works
 * on the one-shot craft path (which has the matched items) and on the
 * by-hand build path (whose contributions are snapshots carrying only a
 * `materialPath`) — one implementation, both routes, and no laundering
 * route where a stewed loin comes out ungraded because it went through a
 * pot.
 *
 * The method is read off the recipe with **no new field anywhere**:
 * `medium: water` plus a long `holdS` is `long-moist`, anything else is
 * `fast-dry`. That vocabulary already existed to model a phase ceiling,
 * and it turns out to describe the method exactly.
 *
 * ⚠ **One band of grade, and that is the whole consequence.** Not a
 * refusal and not a destroyed dish: a stewed loin is still dinner, just a
 * worse one than it should have been. ⭐ And the fit is ASYMMETRIC,
 * because the mistakes are not — a tough cut cooked fast is inedible
 * where a tender cut braised is merely wasted (`Texture.fit`).
 *
 * ⚠ Anything that is not a muscle is untouched: bread is not graded on
 * whether you braised it.
 */
function applyMethodFit(
  grade: Grade,
  recipe: Recipe | null,
  materialPaths: readonly (string | null | undefined)[],
): Grade {
  if (!recipe) return grade;
  const method: CookingMethod = new CookingAttempt(
    recipe.getMedium(),
    recipe.getAuthoredHoldS(),
  ).method();
  let net = 0;
  for (const path of materialPaths) {
    if (!path) continue;
    const material = StuffApi.findByTemplatePath(path);
    if (!material || !MixinApi.isMuscle(material)) continue;
    net += new Texture(material.getWork()).fit(method);
  }
  if (net === 0) return grade;
  // ⚠ Two cuts of opposite texture in one pot net to nothing, which is
  // the honest answer: you cooked one well and the other badly.
  const shifted = Grade.fromOrdinal(
    Math.max(
      0,
      Math.min(Grade.BANDS.length - 1, grade.getOrdinal() + (net > 0 ? 1 : -1)),
    ),
  );
  return shifted;
}

/**
 * Fold the control floor: skill embedded in the capital raises the
 * floor — the outcome grade never lands below a used control-bearing
 * instrument's band (and never lowers; `max` only). The ceiling stays
 * the skill seam's business.
 */
function applyControlFloor(
  grade: Grade,
  tools: readonly (Stuff & Tooled)[],
  kinds: readonly string[],
): Grade {
  let out = grade;
  for (const tool of tools) {
    for (const kind of kinds) {
      if (!tool.hasCapability(kind)) continue;
      const band = tool.capabilityControl(kind);
      if (band && Grade.isBand(band)) out = out.max(Grade.of(band));
    }
  }
  return out;
}

/**
 * The maker's reachable tools (held + the room — the two-leg walk the
 * step controllers use), for the workpiece mint's control resolve; the
 * mint runs at engaged-completion, so no request field carries this
 * (a context-derivable fact never rides the wire).
 */
function reachableTools(maker: Stuff | null): (Stuff & Tooled)[] {
  if (!maker) return [];
  // ⭐ The reach pool, on-person-first. This hand-rolled the two hops,
  // which also MISSED a tool in a slot — a wielded hammer is reachable
  // by any reading of the word, and the pool includes slot occupants.
  // ⭐ …and what the maker carries where it sits (D-W10-1): a tool in an
  // open satchel on them is to hand, one in a shut one is not.
  const seen = new Set<string>();
  return [...carriedToHand(maker).near, ...ContainmentApi.reachableFrom(maker)].filter(
    (c): c is Stuff & Tooled => MixinApi.isTool(c) && !seen.has(c.stuffId) && seen.add(c.stuffId) !== undefined,
  );
}

/** The smithing terminal mint: the workpiece's matter becomes the form. */
async function mintWorkpiece(
  workpiece: Stuff,
  recipe: Recipe | null,
  grade: Grade,
  makerPath: string,
  makerStuff: Stuff | null,
): Promise<CraftOutcome> {
  if (!MixinApi.isTangible(workpiece)) {
    return {
      ok: false,
      reason: 'insufficient-input',
      detail: 'workpiece-not-tangible',
    };
  }
  // The anvil is the minting verb's conferring kind — a control-bearing
  // one floors the stamped grade (a masterwork anvil never lets sloppy
  // stock leave below its band).
  grade = applyControlFloor(grade, reachableTools(makerStuff), ['anvil']);
  const material = workpiece.getMaterial();
  const massKg = workpiece.getMass().rawValue();

  if (recipe && recipe.getOutputApplication() === 'tangible') {
    const output = await StuffApi.clone<Stuff>(recipe.getOutputTemplate(), undefined, {
      madeFrom: workpiece,
    });
    if (!MixinApi.isTangible(output)) {
      throw new Error(
        `CraftingLogic: output '${recipe.getOutputTemplate()}' is not Tangible`,
      );
    }
    // ⭐⭐ The same rule as the one-shot path: an authored `outputMaterial`
    // wins, and the stock's material flows otherwise. The consolidate
    // recipe is the one that needs it — a bloom worked into a bar stops
    // being bloom iron, because the slag is on the floor.
    const authoredMaterial = recipe.getOutputMaterial();
    const outMaterial = authoredMaterial
      ? await StuffApi.singleton<Material>(authoredMaterial)
      : material;
    if (outMaterial) output.setMaterial(outMaterial);
    if (massKg > 0) output.setMass(Quantity.of(massKg, 'kg'));
    // ⭐ …and the piece's own carbon rides through, when the output can
    // hold it. A bar minted from a carburized bar is still steel by the
    // number as well as by the row.
    carryChemistry(output, workpiece);
    if (!MixinApi.isCrafted(output)) {
      throw new Error(
        `CraftingLogic: output '${recipe.getOutputTemplate()}' does not ` +
          `compose CraftedMixin`,
      );
    }
    output.stamp({
      maker: makerPath,
      grade,
      recipe: recipe.getRecipeId(),
      craftedAt: WorldClockApi.getNow().rawValue(),
    });
    StuffApi.destruct(workpiece);
    const learned = await recordCraftEvidence(makerStuff, recipe);
    return { ok: true, output, grade, recipeId: recipe.getRecipeId(), learned };
  }

  // The generic worked lump (an off-spec build still yields *a* thing):
  // a re-meltable Casting stamped with the workpiece's material + mass —
  // the ThermalLogic freeze-stamp surface. No recipe, no mark.
  const lump = await StuffApi.clone<Stuff>(lumpTemplateFor(material), undefined, {
    madeFrom: workpiece,
  });
  const l = lump as unknown as Stuff & {
    setShortDescription(s: string): void;
        setKeywords(k: string[]): void;
    setMaterial(m: Material): void;
    setMass(q: Quantity<'kg'>): void;
  };
  // A STEM — the register supplies the article (default indefinite).
  l.setShortDescription(
    `worked lump of ${material?.getName() ?? 'metal'}`,
  );
  // ⚠ Authored keywords: a runtime-minted thing has no row, so the code
  // that names it says what it answers to. (The pool no longer derives.)
  l.setKeywords(['lump', 'worked', ...(material?.getName() ?? 'metal').split(/\s+/)]);
  if (material) l.setMaterial(material);
  if (massKg > 0) l.setMass(Quantity.of(massKg, 'kg'));
  // ⚠ The off-spec lump keeps the carbon too. A player who spent three
  // smelts carburizing a bar and then quenched it at the wrong heat has
  // made a mistake about the FORM; losing the chemistry as well would
  // be the engine punishing them twice for one error, and the `Casting`
  // is re-meltable precisely so the work is recoverable.
  // ⭐ A glass or wax lump keeps the fractions and claims no temper;
  // only the metal lump keeps both (D17).
  carryChemistry(lump, workpiece);
  StuffApi.destruct(workpiece);
  return { ok: true, output: lump, grade, recipeId: '' };
}

/**
 * A hand build as a batch, before anything it lands on: what went in, each with
 * its own record, what the fire did and whose hands it was. The bowl's mint and
 * the loaf's start from the same one.
 */
async function workedBuild(
  build: MintBuild,
  vessel: Stuff | null,
): Promise<{ batch: Batch; drawn: BuildContribution[]; parts: MakeupPart[]; back: GivenBack[] }> {
  const { contributions, recipe, makerPath, makerStuff, match, grade } = build;
  const peakHeatK = Math.max(0, ...heldBy(build).map((h) => h.heatK));
  // The frying medium first: most of it is going back, and only the rest is in the dish.
  const slots = match?.slots ?? [];
  const drawn = contributions.map((c, i) => ({ ...c, measureL: c.measureL * (1 - (slots[i]?.returns ?? 0)) }));
  const parts = await buildParts(drawn);
  const back = givenBack(
    contributions.flatMap((c, i) =>
      c.from && c.materialPath
        ? [{
            slot: c.from,
            litres: c.measureL * (slots[i]?.returns ?? 0),
            material: MaterialApi.materials().peek(c.materialPath),
            makeup: c.makeup,
          }]
        : [],
    ),
    parts,
    match?.worked ?? [],
  );
  const steeped = drawn.flatMap((c) =>
    c.kind === 'item'
      ? steepedItem(c.imparted, MaterialApi.materials().peek(c.materialPath), c.massKg ?? 0)
      : [{ payload: c.imparted ?? null, litres: c.measureL }],
  );
  const batch: Batch = {
    recipe,
    base: foldDissolved(steeped),
    baseL: steeped.reduce((sum, s) => sum + s.litres, 0),
    makeup: [],
    // The spoilage the buffer brought with it: killed off if the working
    // actually got hot enough, otherwise blended through (a lazy
    // warm-through launders nothing) — and either way, what the killed
    // population already made stays in the dish.
    spoilage: buildSpoilage(build, vessel),
    cookedAtK: peakHeatK,
    worked: match?.worked ?? [],
    fireK: peakHeatK,
    choices:
      recipe?.choicesAmong(
        contributions.map((c, i) => ({
          slot: slots[i]!,
          matter: { kind: c.kind ?? 'bulk', tags: [...(c.category ? [c.category] : []), ...(c.tags ?? [])], madeBy: c.madeBy ?? [] },
          word: c.word ?? c.tags?.[0] ?? '',
        })),
      ) ?? [],
    aromas: [
      ...(recipe?.getImparts() ?? []),
      ...(peakHeatK > 0 && makerStuff !== null ? fireImpartsFor(makerStuff, recipe) : []),
    ],
    grade,
    maker: makerPath,
    hands:
      makerStuff !== null && MixinApi.isHygienic(makerStuff) ? makerStuff.handInoculum() : null,
  };
  return { batch, drawn, parts, back };
}

/**
 * ⭐ The namer for a build that comes to a thing you hold (food-and-drink R14):
 * a loaf, a cured cut. The by-hand twin of {@link applyTangibleOutput}: the
 * recipe's row, made of its material at the weight of what went in, with the
 * whole record of it.
 */
async function mintPiece(recipe: Recipe, build: MintBuild): Promise<CraftOutcome> {
  const { makerPath, makerStuff } = build;
  const grade = applyControlFloor(build.grade, reachableTools(makerStuff), ['pot']);
  const { batch, parts, back } = await workedBuild(build, null);
  const items = await buildParts(build.contributions.filter((c) => c.kind === 'item'));
  const of = items.length > 0 ? items : parts;
  const material = recipe.getOutputMaterial()
    ? await StuffApi.singleton<Material>(recipe.getOutputMaterial())
    : of[0]?.material ?? null;
  const output = await StuffApi.clone<Stuff>(recipe.getOutputTemplate());
  if (material === null || !MixinApi.isTangible(output) || !MixinApi.isCrafted(output)) {
    throw new Error(
      `CraftingLogic: output '${recipe.getOutputTemplate()}' is not a made thing of any matter`,
    );
  }
  output.setMaterial(material);
  // The salt a cure is packed in is brushed off again, as the one-shot's is.
  const treatment = recipe.getCure();
  const joined = (isPackedInSalt(recipe) ? of : parts).filter((p) => p.material !== null && joinsDish(p.material, recipe));
  const kg = joined.reduce((sum, p) => sum + p.kg, 0);
  if (kg > 0) output.setMass(Quantity.of(kg, 'kg'));
  stampBatch(
    { kind: 'piece', piece: output },
    { ...batch, grade, makeup: recordOf(recipe, material, joined) },
  );
  if (treatment && MixinApi.isMoist(output)) {
    output.setWaterState(Moisture.applyTreatment(Moisture.untreated(), treatment));
  }
  output.stamp({
    maker: makerPath,
    grade,
    recipe: recipe.getRecipeId(),
    craftedAt: WorldClockApi.getNow().rawValue(),
  });
  pourBack(back);
  const learned = await recordCraftEvidence(makerStuff, recipe);
  return { ok: true, output, grade, recipeId: recipe.getRecipeId(), learned };
}

/**
 * The vessel terminal mint: fill the destination glass/dish and mark the
 * batch. For a charge the destination is the compounding vessel itself —
 * its belly becomes the product (the named material, else the recipe's,
 * else the generic pot-luck) once the charge is consumed; the glass finish
 * is a glass's, so a tub does not take it. The mark — grade, maker, time
 * made — rides the contents' payload, never the vessel (D2), written by
 * {@link stampBatch} as the one-shot's is.
 */
async function mintVessel(
  vessel: Stuff | null,
  method: Technique | null,
  build: MintBuild,
): Promise<CraftOutcome> {
  const { contributions, charge, named, recipe, makerStuff } = build;
  // The heat it came off the fire at.
  const lastHeatK = heldBy(build).at(-1)?.heatK ?? 0;
  let grade = build.grade;
  if (!vessel) {
    return { ok: false, reason: 'no-output', detail: 'no-destination' };
  }
  if (!MixinApi.isBulkable(vessel)) {
    return { ok: false, reason: 'no-output', detail: 'vessel-not-bulkable' };
  }
  const outSlot = BulkableApi.slotFor(vessel, undefined);
  if (!outSlot) {
    return { ok: false, reason: 'no-output', detail: 'vessel-no-slot' };
  }
  // The build vessel (shaker / mixing glass / pot) is the conferring
  // instrument; it doesn't ride the mint request (only its banked
  // contributions do), so resolve it from the maker's reach — the same
  // resolve the workpiece path uses for the anvil.
  grade = applyControlFloor(grade, reachableTools(makerStuff), [
    'shaker',
    'mixing-glass',
    'pot',
  ]);

  const recipeId = recipe ? recipe.getRecipeId() : '';
  // What the belly held before the charge was consumed — a named product
  // keeps its dissolved state (only its identity is the vessel's to say).
  const held = outSlot.getPayload();
  if (charge !== null) await consumeCharge(charge);

  const worked = await workedBuild(build, vessel);
  const { drawn, parts, back } = worked;
  let batch: Batch = { ...worked.batch, grade };
  if (named !== null) {
    // ⭐ The vessel names a BULK product: its belly becomes it, at the mass
    // of everything that went in, its makeup the inputs' by mass.
    const totalKg = parts.reduce((sum, p) => sum + p.kg, 0);
    const density = named.getDensity().rawValue() || 1000;
    const kept = { ...(held ?? {}) };
    delete kept.recipeId;
    delete kept.appearance;
    delete kept.keywords;
    outSlot.setMaterial(named);
    outSlot.setAmount(Quantity.of((totalKg / density) * 1000, 'L'));
    batch = {
      ...batch,
      base: { ...kept, ...batch.base },
      makeup: MaterialApi.foldMakeup(parts),
      cookedAtK: 0,
    };
  } else {
    const hasItems = contributions.some((c) => c.kind === 'item');
    // Conservation for a bulk build: Σ buffer measures → the vessel volume.
    // An edible recipe fills its authored portion; an off-spec item build
    // lands the generic cooked portion.
    // The blend base: an authored substance (the override channel) wins;
    // else the ONE generic per phase-kind, with the actual identity +
    // macros DERIVED onto the vessel's payload from what was banked
    // (macros in = macros out — the fixed-vocabulary rule).
    const authored = recipe?.getOutputMaterial() ?? '';
    const genericPath = hasItems
      ? GENERIC_COOKED_MATERIAL
      : GENERIC_MIXED_MATERIAL;
    const material = await StuffApi.singleton<Material>(authored || genericPath);
    let amountL = drawn.reduce((sum, c) => sum + c.measureL + (c.setL ?? 0), 0);
    if (recipe && recipe.getOutputApplication() === 'edible') {
      amountL = recipe.getOutputPortionL();
    } else if (!recipe && hasItems && charge !== null) {
      // ⭐ A charge's pot-luck is what was IN the vessel: the pieces and
      // the belly, conserved by mass at the generic's density — the same
      // rule as a vessel-named product (above).
      const totalKg = parts.reduce((sum, p) => sum + p.kg, 0);
      amountL = (totalKg / (material.getDensity().rawValue() || 1000)) * 1000;
    } else if (!recipe && hasItems) {
      // A plated pot-luck is a PORTION of the pot, as a matched edible
      // recipe's is (`outputPortionL`) — never the pot's whole mass.
      amountL = Math.max(amountL, GENERIC_COOKED_PORTION_L);
    }
    const plated = recipe ? recipe.getOutputApplication() === 'edible' : hasItems;
    if (plated && charge === null) warmDish(vessel, amountL, material, lastHeatK);
    outSlot.setMaterial(material);
    outSlot.setAmount(Quantity.of(amountL, 'L'));
    if (authored && !MixinApi.hasEdibility(material)) {
      // Not food: its row is the whole of what it is (as the one-shot's).
      batch = { ...batch, spoilage: null };
    } else {
      const joined = recipe
        ? parts.filter((p) => p.material !== null && joinsDish(p.material, recipe))
        : parts;
      batch = { ...batch, makeup: recordOf(recipe, material, joined) };
      // ⚠ No recipe: the working has a material and no recipe, so it answers
      // to the base's own words, exactly as water in a butt does.
      if (!recipe) batch.base = { ...batch.base, keywords: [...material.getKeywords()] };
    }
  }
  grade = stampBatch({ kind: 'pool', slot: outSlot }, batch);
  pourBack(back);

  if (charge === null) {
    // The working finishes the glass: chill + dilution, the technique
    // stamp, the soil mark. Ice and garnish are the hand's own steps
    // (`garnish <glass> with <x>`), not the strain's.
    //
    // ⭐ The hand path NAMES the working by verb (stir / shake / muddle
    // recorded it) but takes its NUMBERS from the instrument in reach —
    // you cannot shake without a shaker, and the shaker is what knows what
    // shaking does. An unauthored word finishes neutral.
    const handMethod = method ?? Techniques.BUILT;
    await finishGlass(
      vessel,
      outSlot,
      {
        name: handMethod,
        effect: Techniques.effectFor(handMethod, reachableTools(makerStuff)),
      },
      [],
      null,
      [],
    );
  }

  const learned = recipe ? await recordCraftEvidence(makerStuff, recipe) : false;
  return { ok: true, output: vessel, grade, recipeId, learned };
}

/**
 * Each name the cook gave, with what answers to it: everything they can see,
 * and of that what is theirs to cook with. ⚠ A thing on a shop's counter is
 * seen and is not to hand, so it is *none in reach* and never *doesn't take*.
 */
async function namedAmong(
  chosen: NonNullable<CraftRequest['chosen']>,
  pool: GatheredMatter,
  catalogue: RecipeCatalogue,
): Promise<ChosenIngredient[]> {
  const usable = new Map([...pool.bottles, ...pool.items].map((c) => [c.stuff, c.offers]));
  const out: ChosenIngredient[] = [];
  for (const { word, stuff } of chosen) {
    const among: Ingredient[] = [];
    for (const s of stuff) {
      const known = usable.get(s);
      if (known) among.push(known);
      if (usable.has(s)) continue;
      const slot = MixinApi.isBulkable(s) ? BulkableApi.slotFor(s, undefined) : null;
      const path = slot?.getMaterialPath() ?? null;
      const material = path
        ? await StuffApi.singleton<Material>(path)
        : MixinApi.isTangible(s) ? s.getMaterial() : null;
      if (material) {
        among.push(new Ingredient(s, material, path ? slot : null, catalogue.wordsMaking(material.getTemplatePath() ?? '')));
      }
    }
    out.push({ word, among, usable: among.filter((i) => usable.get(i.stuff) === i) });
  }
  return out;
}

/** One seasoning's worth in the hand, with everything it brings to the food. */
interface PinchOf {
  measure: PinchMeasure;
  /** *salt*, *wine vinegar*. */
  name: string;
  offer: Ingredient;
  /** What the hand takes, kg: the measure, or the last of it. */
  kg: number;
  /** The record of it; its own parts, its load, what is dissolved in it. */
  brings: BuildContribution;
  maker: string;
}

/** What there is to season, and what it is called. */
type Seasonable =
  | { kind: 'pool'; slot: BulkSlot; material: Material; name: string }
  | { kind: 'build'; vessel: Stuff & Builds; index: number; kg: number; name: string }
  | { kind: 'piece'; piece: Stuff & Tangible & Composition; name: string };

/** The litres `kg` of a material takes up; water's where its row has no density. */
function litresOf(material: Material | null, kg: number): number {
  const density = material?.getDensity().rawValue() ?? 0;
  return (kg / (density > 0 ? density : 1000)) * 1000;
}

/**
 * Whether the hand can get at `thing`: not shut away, not in somebody else's
 * keeping, and not the shop's until it is bought (the craft's own rule,
 * {@link gatherMatter}).
 */
function isToHand(thing: Stuff, actor: Stuff | null): boolean {
  if (actor === null || !MixinApi.isContainable(thing)) return true;
  if (thing.reachRefusal(actor) !== null) return false;
  return !thing
    .getContainerChain({ shortOf: actor })
    .some((c) => MixinApi.isPricedOffer(c) || MixinApi.isHeldGoodsShelf(c) || c.isAgent());
}

/**
 * What a hand would add of `thing`: `null` when it is no seasoning, `'empty'`
 * for a sack or a bottle with nothing in it. ⭐ A material says its own pinch;
 * a sauce has no material and its recipe says it.
 */
async function pinchOf(thing: Stuff, recipes: RecipeCatalogue): Promise<PinchOf | 'empty' | null> {
  const slot = MixinApi.isBulkable(thing) ? BulkableApi.slotFor(thing, undefined) : null;
  const path = slot?.getMaterialPath() ?? null;
  if (slot !== null && (path === null || slot.isEmpty())) return 'empty';
  if (slot === null && !isItemCandidate(thing)) return null;
  const material = path !== null
    ? await StuffApi.singleton<Material>(path)
    : MixinApi.isTangible(thing) ? thing.getMaterial() : null;
  if (material === null) return null;
  const offer = new Ingredient(thing, material, slot);
  const measure = offer.blended
    ? recipes.getRecipe(slot?.getPayload()?.recipeId ?? '')?.getPinch() ?? null
    : MixinApi.hasEdibility(material) ? material.getPinch() : null;
  if (measure === null) return null;
  const units = MixinApi.isStackable(thing) ? thing.getQuantity() : 1;
  const there = slot !== null
    ? pourKg(material, slot.available())
    : MixinApi.isTangible(thing) ? thing.getMass().rawValue() * units : 0;
  const kg = Math.min(measure.kilograms(), there);
  if (!(kg > 0)) return 'empty';
  return {
    measure,
    name: slot !== null ? offer.word() : material.getName().toLowerCase(),
    offer,
    kg,
    brings: offer.banked(slot !== null ? litresOf(material, kg) : 0),
    maker: (slot !== null
      ? slot.getPayload()?.maker
      : MixinApi.isCrafted(thing) ? thing.getMaker() : '') ?? '',
  };
}

/**
 * The food in, or that is, `thing`; `null` for a stool, an empty bowl, a cat and
 * a lake. ⭐ A pot still being filled is seasoned as what is in it: the pinch
 * goes into the most of it, and is no ingredient of its own that would leave
 * the pot matching no recipe.
 */
async function seasonable(thing: Stuff): Promise<Seasonable | null> {
  const named = (): string => thing.presentationPhrase().definite();
  if (MixinApi.isOrganism(thing)) return null;
  if (MixinApi.isBuildVessel(thing) && !thing.isBuildEmpty()) {
    let most: { index: number; kg: number } | null = null;
    for (const [index, c] of thing.getContributions().entries()) {
      const material = c.materialPath ? await StuffApi.singleton<Material>(c.materialPath) : null;
      if (material === null || !MixinApi.hasEdibility(material)) continue;
      const kg = c.kind === 'item' ? c.massKg ?? 0 : bulkPartKg(material, c.measureL);
      if (kg > (most?.kg ?? 0)) most = { index, kg };
    }
    return most === null ? null : { kind: 'build', vessel: thing, ...most, name: named() };
  }
  if (MixinApi.isBulkable(thing)) {
    const slot = BulkableApi.slotFor(thing, undefined);
    const path = slot?.getMaterialPath() ?? null;
    if (slot === null || path === null || slot.isEmpty() || !Number.isFinite(slot.available())) return null;
    const material = await StuffApi.singleton<Material>(path);
    if (!MaterialApi.blendEdibility(slot.getPayload(), material)) return null;
    // A dish goes by its recipe's first word (*the stew*), matter by its own name,
    // and a pot of nobody's recipe by the pot.
    const word = slot.getPayload()?.keywords?.[0] ?? (new Ingredient(thing, material, slot).blended ? '' : material.getName());
    return { kind: 'pool', slot, material, name: word ? `the ${word.toLowerCase()}` : named() };
  }
  if (!isItemCandidate(thing) || !isEdibleMatter(thing)) return null;
  if (!MixinApi.isTangible(thing) || !MixinApi.isComposition(thing)) return null;
  const whole = MixinApi.isPortioned(thing) && thing.getPortions() > 1;
  return { kind: 'piece', piece: thing, name: whole ? `the ${thing.wholeWord()}` : named() };
}

/** What is in a food that no ingredient names, for {@link stirredIn}. */
type Steeped = Pick<BulkPayload, 'formedToxins' | 'dissolvedToxins' | 'dissolvedAromatics'>;

/**
 * What a food is steeped in once the pinch is. ⭐ A dose the seasoning brought is
 * its maker's and what was there is the cook's, so each is signed before they
 * meet (D6): poison in the salt names whoever made the salt.
 */
function stirredIn(
  held: Steeped,
  litres: number,
  kg: number,
  cook: string,
  pinch: PinchOf,
): Steeped {
  const comes = pinch.brings.imparted ?? {};
  const poisoned = (comes.dissolvedToxins?.length ?? 0) + (comes.formedToxins?.length ?? 0) > 0;
  const signed = (tags: readonly ToxinTag[] | undefined, by: string): ToxinTag[] =>
    (tags ?? []).map((t) => (poisoned ? { ...t, maker: t.maker ?? by } : t));
  // By weight, so both sides are counted in the food's own litres: what was in
  // a gram of salt is in the gram it adds to the bowl.
  const grows = litres * (pinch.kg / kg);
  const packed = litresOf(pinch.offer.material, pinch.kg) / grows;
  const spread = <T extends Concentrate>(tags: readonly T[] | undefined): T[] =>
    (tags ?? []).map((t) => ({ ...t, amount: t.amount * packed }));
  const out: Steeped = {};
  const formed = Concentration.blend(
    signed(comes.formedToxins, pinch.maker), grows, signed(held.formedToxins, cook), litres);
  const toxins = Concentration.blend(
    spread(signed(comes.dissolvedToxins, pinch.maker)), grows, signed(held.dissolvedToxins, cook), litres);
  const aromas = Concentration.blend(spread(comes.dissolvedAromatics), grows, held.dissolvedAromatics, litres);
  if (formed.length > 0) out.formedToxins = formed;
  if (toxins.length > 0) out.dissolvedToxins = toxins;
  if (aromas.length > 0) out.dissolvedAromatics = aromas;
  return out;
}

/**
 * A makeup with the pinch in it. ⚠ What nothing covers stays uncovered: the ice
 * water in a drink is no part of its record, and naming it would make a salted
 * martini a little more *blend*.
 */
function makeupWith(
  material: Material | null,
  makeup: readonly CompositionEntry[] | undefined,
  kg: number,
  pinch: PinchOf,
): CompositionEntry[] {
  const path = material?.getTemplatePath() ?? '';
  const generic = path === GENERIC_MIXED_MATERIAL || path === GENERIC_COOKED_MATERIAL;
  const fold = new MakeupFold();
  for (const e of generic ? makeup ?? [] : MaterialApi.makeupOf(material, makeup)) fold.add(e, kg);
  for (const e of MaterialApi.makeupOf(pinch.offer.material, pinch.brings.makeup)) fold.add(e, pinch.kg);
  return fold.entries(kg + pinch.kg);
}

/** The pinch into a pool: a bowl, a pot, a glass. */
function seasonPool(slot: BulkSlot, material: Material, pinch: PinchOf): void {
  const { brings } = pinch;
  // What lives in it, brought up to now before anything is stirred in.
  const load = new Freshness(slot).load();
  const pathogens = new Contamination(slot).loads();
  const held = slot.getPayload() ?? {};
  const litres = slot.getAmount().rawValue();
  const kg = pourKg(material, litres);
  const { formedToxins: _f, dissolvedToxins: _t, dissolvedAromatics: _a, ...rest } = held;
  slot.setPayload({
    ...rest,
    ...stirredIn(held, litres, kg, held.maker ?? '', pinch),
    makeup: makeupWith(material, held.makeup, kg, pinch),
  });
  // By weight, at the density of what is in the bowl. A bowl full to the brim
  // loses a drop over the side.
  const swells = litres * (pinch.kg / kg);
  slot.setAmount(Quantity.of(litres + Math.min(swells, Math.max(0, slot.remaining())), 'L'));
  if (load > 0 || (brings.freshnessLoad ?? 0) > 0) {
    new Freshness(slot).stampLoad(Freshness.blendLoads(load, kg, brings.freshnessLoad ?? 0, pinch.kg));
  }
  if (!Contamination.isClean(pathogens) || !Contamination.isClean(brings.pathogenLoads)) {
    new Contamination(slot).stampLoads(Contamination.blend(pathogens, kg, brings.pathogenLoads ?? {}, pinch.kg));
  }
}

/** The pinch into a piece: a loaf, a cut, a slice; over a stack, shared out. */
function seasonPiece(piece: Stuff & Tangible & Composition, pinch: PinchOf): void {
  const { brings } = pinch;
  const units = MixinApi.isStackable(piece) ? piece.getQuantity() : 1;
  const each: PinchOf = { ...pinch, kg: pinch.kg / units };
  const kg = piece.getMass().rawValue();
  const litres = litresOf(piece.getMaterial(), kg);
  const load = MixinApi.isFresh(piece) ? piece.getMicrobialLoad() : 0;
  const pathogens = MixinApi.isContaminable(piece) ? piece.getPathogenLoads() : {};
  if (MixinApi.isFresh(piece)) {
    const held = piece.getImparted();
    const { formedToxins: _f, dissolvedToxins: _t, dissolvedAromatics: _a, ...rest } = held;
    const cook = MixinApi.isCrafted(piece) ? piece.getMaker() : '';
    piece.setImparted({ ...rest, ...stirredIn(held, litres, kg, cook, each) });
    if (load > 0 || (brings.freshnessLoad ?? 0) > 0) {
      piece.setMicrobialLoad(Freshness.blendLoads(load, kg, brings.freshnessLoad ?? 0, each.kg));
    }
  }
  if (MixinApi.isContaminable(piece) && !Contamination.isClean(brings.pathogenLoads)) {
    piece.setPathogenLoads(Contamination.blend(pathogens, kg, brings.pathogenLoads ?? {}, each.kg));
  }
  piece.absorbMakeup(MaterialApi.makeupOf(pinch.offer.material, brings.makeup), each.kg, kg);
  piece.setMass(Quantity.of(kg + each.kg, 'kg'));
}

/** The pinch into what is banked in a pot nobody has finished with. */
function seasonBuild(vessel: Stuff & Builds, index: number, kg: number, pinch: PinchOf): void {
  const c = vessel.getContributions()[index]!;
  const { brings } = pinch;
  const material = c.materialPath ? MaterialApi.materials().peek(c.materialPath) : null;
  vessel.reviseContribution(index, {
    ...c,
    ...(c.kind === 'item' ? { massKg: kg + pinch.kg } : { measureL: c.measureL * ((kg + pinch.kg) / kg) }),
    makeup: makeupWith(material, c.makeup, kg, pinch),
    freshnessLoad: Freshness.blendLoads(c.freshnessLoad ?? 0, kg, brings.freshnessLoad ?? 0, pinch.kg),
    pathogenLoads: Contamination.blend(c.pathogenLoads ?? {}, kg, brings.pathogenLoads ?? {}, pinch.kg),
    // ⚠ The pot is nobody's dish yet: its own doses are signed by the cook who finishes it.
    imparted: { ...c.imparted, ...stirredIn(c.imparted ?? {}, litresOf(material, kg), kg, '', pinch) },
  });
}

/**
 * ⭐⭐ **A pinch into a food that is made** (food-and-drink D32). See
 * {@link CraftingApi.season}. By weight, both ways: what leaves the sack is
 * what the food gains. The dish stays its cook's, its grade and its name with
 * it, and nothing here says *too much*: a tongue does, because salt's own
 * liking turns past its peak.
 */
async function seasonImpl({ food, seasoning }: SeasonRequest): Promise<SeasonOutcome> {
  const word = seasoning.word.trim();
  if (word === '' && seasoning.stuff.length === 0) return { ok: false, reason: 'no-seasoning-named' };
  const target = await seasonable(food);
  const actor = (ExecutionContextApi.getActingAuthor() ?? null) as Stuff | null;
  // ⚠ In the cook's own words for it: a person is no food, and their name is theirs.
  const called = (x: Stuff): string => (actor ? x.describeFor(actor) : x.presentationPhrase().indefinite());
  if (target === null) return { ok: false, reason: 'cannot-be-seasoned', facts: { what: called(food) } };
  const recipes = await requireCatalogue();
  let pinch: PinchOf | null = null;
  let wrong: Stuff | null = null;
  for (const thing of seasoning.stuff) {
    if (thing === food || thing.isDestroyed()) continue;
    if (!isToHand(thing, actor)) continue;
    const found = await pinchOf(thing, recipes);
    if (found === null) wrong ??= thing;
    else if (found !== 'empty') {
      pinch = found;
      break;
    }
  }
  if (pinch === null) {
    return wrong !== null
      ? { ok: false, reason: 'not-a-seasoning', facts: { what: called(wrong) } }
      : { ok: false, reason: 'seasoning-not-in-reach', facts: { what: word } };
  }
  // Its heat first: a pot on the hob has gone on cooking since anybody looked,
  // and what goes in now was not in it.
  if (MixinApi.isThermal(food)) food.getTemperature();
  if (target.kind === 'pool') seasonPool(target.slot, target.material, pinch);
  else if (target.kind === 'build') seasonBuild(target.vessel, target.index, target.kg, pinch);
  else seasonPiece(target.piece, pinch);
  const { slot, stuff } = pinch.offer;
  if (slot !== null) {
    BulkableApi.transfer(slot, null, { kind: 'measure', litres: litresOf(pinch.offer.material, pinch.kg), mode: 'lenient' });
  } else if (MixinApi.isTangible(stuff)) {
    await stuff.lighten(pinch.kg / (MixinApi.isStackable(stuff) ? stuff.getQuantity() : 1));
  }
  return { ok: true, facts: { measure: pinch.measure.word, seasoning: pinch.name, food: target.name } };
}

/** What one making is about to use, matched and not yet spent ({@link matchCraft}). */
interface Matched {
  recipe: Recipe;
  maker: Stuff;
  pool: GatheredMatter;
  matched: MatchedInput[];
  matchedItems: MatchedItemInput[];
  usedTools: (Stuff & Tooled)[];
  worked: WorkedStage[];
  went: { slot: RecipeSlot; matter: Pick<SlotMatter, 'kind' | 'tags' | 'madeBy'>; word: string }[];
  grade: Grade;
  ice: { candidate: BottleCandidate; kg: number; form: string } | null;
  garnish: MatchedItemInput[];
}

/** What several makings matched at once have already spoken for, by source. */
interface Claims {
  liters: Map<Stuff, number>;
  units: Map<Stuff, number>;
}

/**
 * The craft-resolve algorithm. See {@link CraftingApi.craft}. ⭐ In two halves:
 * everything it needs is matched ({@link matchCraft}) before anything is spent
 * ({@link workCraft}), so a refusal costs nothing, and a flight of four drinks
 * is refused whole or made whole.
 */
async function craftImpl(req: CraftRequest): Promise<CraftOutcome> {
  const catalogue = await requireCatalogue();
  const recipe =
    catalogue.findByKeyword(req.recipeRef) ?? catalogue.getRecipe(req.recipeRef);
  if (!recipe) return { ok: false, reason: 'no-recipe', detail: req.recipeRef };

  const resolution = await resolveMaker(req.makerMode, recipe);
  if (!resolution.ok) {
    return resolution.detail
      ? { ok: false, reason: resolution.reason, detail: resolution.detail }
      : { ok: false, reason: resolution.reason };
  }
  const maker = resolution.maker;
  if (!MixinApi.isContainable(maker)) return { ok: false, reason: 'no-maker' };
  // ⭐⭐ The called maker sets down whatever yields to being called, and the
  // break-off is narrated as one act so the patron sees the person come
  // over rather than a drink appearing. `interruptibleBy` is read for real
  // here — the first thing in the engine's history to read it.
  if (req.makerMode !== 'self' && MixinApi.isBehaved(maker)) {
    if (maker.preemptFor('called')) {
      MessageApi.scene(maker)
        .topic('act.deed')
        .toPeers(
          Mml.compose`${Mml.actor(maker)} sets aside what they were doing and comes over.`,
        )
        .send();
    }
    // Re-decide the moment the drink is served, rather than at the next
    // scheduled beat: being called is exactly the kind of event that
    // should wake an agent.
    maker.requestBeat();
  }
  const location = maker.getContainer();
  if (!location) {
    return { ok: false, reason: 'insufficient-input', detail: 'no-location' };
  }

  const pool = await gatherMatter(location, maker, catalogue);
  const claims: Claims = { liters: new Map(), units: new Map() };
  if (recipe.getPours().length > 0) return flightCraft(req, recipe, maker, pool, catalogue, claims);
  const ready = await matchCraft(req, recipe, maker, pool, catalogue, claims);
  return ready.ok ? workCraft(req, ready.plan) : ready;
}

/**
 * ⭐ A flight (food-and-drink D70): several small drinks on one board. Each is
 * its own recipe made small by the one craft path, so each keeps its own record
 * and its maker's mark; the board only carries them. How hard it is to serve is
 * the flight's own row's to say, as a house batches what it pours by the inch.
 */
async function flightCraft(
  req: CraftRequest,
  flight: Recipe,
  maker: Stuff,
  pool: GatheredMatter,
  catalogue: RecipeCatalogue,
  claims: Claims,
): Promise<CraftOutcome> {
  if (req.chosen && req.chosen.length > 0) {
    return { ok: false, reason: 'nothing-to-choose', facts: { dish: flight.asDish() } };
  }
  const pours = flight.getPours().map((pour) => {
    const drink = catalogue.getRecipeAt(pour.recipe);
    if (!drink) throw new ContentError(flight.getPath(), 'pours', `'${pour.recipe}' is not a recipe`);
    return drink.asPour(pour, flight.getOutputTemplate());
  });
  // The board first, and a bare one: somebody's empties are still on theirs.
  const carries = flight.getToolCapabilities()[0]!;
  const board = pool.tools.find((t) => t.hasCapability(carries) && MixinApi.isPlacing(t) && t.getPlaced().length === 0);
  if (!board || !MixinApi.isPlacing(board)) return { ok: false, reason: 'missing-tool', detail: carries.replace(/-/g, ' ') };
  const kind = await outputVesselKind(pours[0]!);
  if (claimableGlasses(pool, pours[0]!, kind).length < pours.length) {
    return { ok: false, reason: 'no-glass', detail: flight.getOutputTemplate() };
  }
  const ready: Matched[] = [];
  for (const pour of pours) {
    const one = await matchCraft(req, pour, maker, pool, catalogue, claims);
    if (!one.ok) return one;
    ready.push(one.plan);
  }
  let grade: Grade | null = null;
  for (const plan of ready) {
    const made = await workCraft({ ...req, landing: 'none' }, plan);
    if (!made.ok) return made;
    if (MixinApi.isContainable(made.output)) ContainmentApi.move(made.output, board, 'on');
    grade = grade === null ? made.grade : grade.min(made.grade);
  }
  const learned = await recordCraftEvidence(maker, flight);
  await landOutput(board, maker, req.landing ?? 'none');
  return { ok: true, output: board, grade: grade!, recipeId: flight.getRecipeId(), learned, maker };
}

/** Match every input, tool and heat one making needs; spends nothing. */
async function matchCraft(
  req: CraftRequest,
  recipe: Recipe,
  maker: Stuff,
  pool: GatheredMatter,
  catalogue: RecipeCatalogue,
  claims: Claims,
): Promise<{ ok: true; plan: Matched } | CraftFailure> {
  const { bottles, tools, items, parts, carried } = pool;
  // ⭐ What goes in each slot, the cook's choices first: said before anything
  // is missed, so *a pizza doesn't take cobblestones* never reads as a want of
  // cheese.
  const plan = recipe.choose(await namedAmong(req.chosen ?? [], pool, catalogue));
  if (!plan.ok) return plan;
  // ⭐ The output's bill, when it has one: a slot named for one of its
  // parts may take a MADE thing that is that part (assembly D3). The shipped
  // pick recipe asks for a `head` and a `haft`, and both are Tool rows — so
  // until the bill existed it could never have matched either.
  const outBill =
    recipe.getOutputApplication() === 'tangible'
      ? await billOfRow(recipe.getOutputTemplate())
      : null;

  // Match input slots (per-source no-double-claim), dispatching each slot
  // on its kind: bulk → bottle draw, item → discrete/stack units.
  const claimed = claims.liters;
  const claimedUnits = claims.units;
  // The player's `with <brand>` token, resolved to a mark's PATH once —
  // the one place a word is matched (see `resolveBrandPath`). A token
  // naming no brand that exists resolves to null and the preference is
  // simply not applied.
  const brandPath = req.brand ? resolveBrandPath(req.brand) : null;
  const matched: MatchedInput[] = [];
  const matchedItems: MatchedItemInput[] = [];
  const grades: Grade[] = [];
  const stages = recipe.getStages();
  const went: { slot: RecipeSlot; matter: Pick<SlotMatter, 'kind' | 'tags' | 'madeBy'>; word: string }[] = [];
  const short = (fill: SlotFill): CraftFailure => ({
    ok: false,
    reason: 'insufficient-input',
    detail: fill.wants[0]?.word() ?? fill.slot.wants(),
  });
  for (const fill of plan.fills) {
    const inSlot = fill.slot;
    if (inSlot.isItem()) {
      const billPart = outBill?.parts.find((p) => p.part === inSlot.slot) ?? null;
      // ⚠ A billed slot takes only a thing that IS that part — its row, or
      // its keyword — whether it is a made part or stock (a stave is both).
      // Ordinary stock of the right material is not a part: a wrought bar
      // is not the froe's blade until a smith has made it one.
      const isThePart = (c: ItemCandidate): boolean =>
        billPart !== null &&
        (c.stuff.getTemplatePath() === billPart.template ||
          (MixinApi.isPerceptible(c.stuff) && c.stuff.hasKeyword(billPart.part)));
      const offered = billPart
        ? [...new Set([...items, ...parts])].filter(isThePart)
        : items;
      const picks = pickItemInputs(
        inSlot,
        drawable(fill, offered, maker, carried),
        claimedUnits,
        brandPath,
        req.target ?? null,
        // A cure is worked on the thing itself, whole: a salted wheel is that wheel.
        recipe.getCure() === null,
      );
      if (!picks) return short(fill);
      matchedItems.push(...picks.map((p) => ({ ...p, slotName: inSlot.slot })));
      for (const p of picks) {
        grades.push(p.grade);
        const matter = offered.find((c) => c.stuff === p.stuff)!.offers;
        went.push({ slot: inSlot, matter, word: matter.word() });
      }
      continue;
    }
    // ⭐ Two passes, and the second is what makes the DECLINE honest.
    // First look for a medium that can actually carry the recipe's heat —
    // a cook reaches past the olive oil for the tallow. If none can, take
    // the best there is anyway, so the heat gate below says
    // `insufficient-heat` ("that oil will not take it") rather than
    // `insufficient-input` ("you have no fat"), which would be a lie told
    // over a full bottle.
    const need = inSlot.measureL ?? 0;
    const offered = drawable(fill, bottles, maker, carried);
    const cand =
      pickCandidate(need, offered, claimed, brandPath, stages) ??
      pickCandidate(need, offered, claimed, brandPath);
    if (!cand) {
      const set = pickSet(fill, need, items, claimedUnits, brandPath, maker, carried);
      if (!set) return short(fill);
      matchedItems.push(...set);
      for (const { stuff, material, grade } of set) {
        grades.push(grade);
        const matter = new Ingredient(stuff, material);
        went.push({ slot: inSlot, matter: { kind: 'bulk', tags: matter.tags, madeBy: matter.madeBy }, word: material.getName().toLowerCase() });
      }
      continue;
    }
    claimed.set(cand.stuff, (claimed.get(cand.stuff) ?? 0) + need);
    matched.push({
      slot: cand.slot,
      measureL: need,
      returnsL: need * inSlot.returns,
      material: cand.material,
    });
    grades.push(cand.grade);
    const matter = cand.offers!;
    went.push({ slot: inSlot, matter, word: matter.word() });
  }

  // Match required tools by capability.
  const usedTools: (Stuff & Tooled)[] = [];
  for (const cap of recipe.getToolCapabilities()) {
    const tool = tools.find((t) => t.hasCapability(cap));
    if (!tool) return { ok: false, reason: 'missing-tool', detail: cap };
    if (!usedTools.includes(tool)) usedTools.push(tool);
  }

  // The heat gate (the reachable-heat crafting-control seam consumed): a
  // recipe requiring heat declines when the hottest reachable furnace
  // doesn't clear it — a cold forge is a diegetic decline, not a flag.
  //
  // ⭐ …and the fire is only half of it. A recipe working THROUGH a medium
  // gets whichever is lower, the fire or what the medium can carry: a wet
  // recipe demanding 450 K declines at a roaring forge because the water
  // stops at 373. Boiling cannot brown, and no table anywhere says so.
  // ⭐ Stretch by stretch (D25): each has its own demand, its own medium and so
  // its own ceiling, and every one of them has to be met.
  //
  // What is kept is what the setup DELIVERED, medium cap included: *was the
  // fire fiercer than this working wanted* cannot be answered by the figure the
  // working wanted. What the food was HELD at is the stage's own demand
  // ({@link demandOf}).
  const reachableK = MixinApi.isThermal(maker) ? maker.reachableHeatK() : 0;
  const worked: WorkedStage[] = [];
  for (const stage of stages) {
    let deliveredK = reachableK;
    if (stage.medium) {
      const mediumMaterial = findMediumMaterial(stage.medium, matched, matchedItems);
      if (!mediumMaterial) {
        // No water in reach is an ordinary missing input, said in the
        // ordinary way — no new reason word for "you have no water".
        return { ok: false, reason: 'insufficient-input', detail: stage.medium };
      }
      const cap = mediumCapK(mediumMaterial);
      if (cap > 0 && cap < deliveredK) deliveredK = cap;
    }
    const suitedK = fireFor(maker, stage)?.getHeldTemperatureK() ?? 0;
    if (suitedK > 0 && suitedK < deliveredK) deliveredK = suitedK;
    if (deliveredK < stage.requiresHeatK) {
      return { ok: false, reason: 'insufficient-heat', detail: `${stage.requiresHeatK}` };
    }
    worked.push({ stage, deliveredK });
  }

  // Derive grade (weakest-link, floored at the recipe base if any,
  // then at any used control-bearing instrument's band — skill embedded
  // in the capital raises the floor; the ceiling stays the skill seam's).
  let grade = Grade.deriveAtFixedControl(grades);
  const base = recipe.getBaseGrade();
  if (base) grade = grade.max(base);
  grade = applyControlFloor(grade, usedTools, recipe.getToolCapabilities());

  // The bar's finishing inputs — matched before anything is consumed:
  // ice from a reachable bin, the garnish by category.
  const application = recipe.getOutputApplication();
  let ice: Matched['ice'] = null;
  const garnish: MatchedItemInput[] = [];
  if (application === 'bulk') {
    if (recipe.wantsIce()) {
      const kg = iceKgPerDrink();
      const bin = findIce(bottles, kg);
      if (!bin) return { ok: false, reason: 'insufficient-input', detail: 'ice' };
      ice = { candidate: bin, kg, form: recipe.getIce() };
    }
    const g = recipe.getGarnish();
    if (g) {
      const picks = pickItemInputs(
        { isFilledBy: (pieces) => pieces >= (g.count ?? 1), cutFrom: () => 0 },
        items.filter(
          (i) =>
            i.material.hasTag(g.category) &&
            i.grade.compareTo(Grade.of('fair')) >= 0 &&
            i.offers.isOpenTo(maker, carried.has(i.stuff)),
        ),
        claimedUnits,
        brandPath,
      );
      if (!picks) {
        return { ok: false, reason: 'insufficient-input', detail: g.category };
      }
      garnish.push(...picks);
    }
  }
  return {
    ok: true,
    plan: { recipe, maker, pool, matched, matchedItems, usedTools, worked, went, grade, ice, garnish },
  };
}

/** Make what was matched: claim the vessel, fill and mark it, spend the inputs, wear the tools, land it. */
async function workCraft(req: CraftRequest, plan: Matched): Promise<CraftOutcome> {
  const { recipe, maker, pool, matched, matchedItems, usedTools, worked, went, ice, garnish } = plan;
  let { grade } = plan;
  const application = recipe.getOutputApplication();
  // ⭐ The kitchen tier (cleanliness D14): the board and the hands touch
  // the food before the working's heat decides what survives.
  inoculateInputs(usedTools, maker, matched, matchedItems);
  // ⭐ …and what those hands carried from somebody's gut, with whose hands
  // they were (sanitation D19) — read now, before the making soils them.
  const handCarry = MixinApi.isHygienic(maker) ? maker.handInoculum() : null;

  // The output form: a bulk output is CLAIMED from the glass pool (the
  // first clean, empty instance of the recipe's template in reach — the
  // bound that makes bussing and washing real work); a tangible / edible
  // output is still cloned (smithing's transform and cooking's plate are
  // the next pools). Then apply its properties (dispatched on the
  // recipe's output-application kind), stamp, consume, wear.
  let output: Stuff;
  if (application === 'bulk' || application === 'edible') {
    // A yield measured off the items' weight can be more than a vessel holds.
    const needL = recipe.getMassYield() > 0 ? await itemYieldL(recipe, matchedItems) : 0;
    const glass = claimGlass(pool, recipe, await outputVesselKind(recipe), needL);
    if (glass) {
      output = glass;
    } else if (application === 'bulk') {
      // The bar's asymmetry, and it stays hard: no clean coupe, no
      // martini. Glassware is the constraint that makes bussing work.
      return { ok: false, reason: 'no-glass', detail: recipe.getOutputTemplate() };
    } else {
      // ⭐ **Pot as last resort.** Dinner is not cancelled for want of
      // crockery — the meal lands in the vessel it was cooked in and you
      // eat standing over the fire. That is the campfire case, and it is
      // why `CookPot` is a `CraftVessel`: the pot is a member of the same
      // pool, so this is a claim, not a special case.
      const pot = claimCookVessel(pool, usedTools);
      if (!pot) {
        return {
          ok: false,
          reason: 'no-glass',
          detail: recipe.getOutputTemplate(),
        };
      }
      output = pot;
    }
  } else {
    output = await StuffApi.clone<Stuff>(recipe.getOutputTemplate(), undefined, {
      madeFrom: matchedItems.map((m) => m.stuff),
    });
  }
  // ⚠ The IDENTITY path, never the lineage: every player Avatar shares one
  // templatePath, so a lineage stamp named every player maker the same
  // person (antipatterns § Keying a PERSON on getTemplatePath()). The
  // manual-build mint has always stamped identity; this agrees with it.
  const madeBy = maker.getIdentityPath() ?? '';
  const working: Working = {
    matched,
    matchedItems,
    worked,
    choices: recipe.choicesAmong(went),
    fireImparts: fireImpartsFor(maker, recipe),
    grade,
    maker: madeBy,
    hands: handCarry,
  };
  // ⭐⭐ A bulk or plated output is a BATCH in a claimed glass, bowl or pot
  // (matter-model-overlaps D2): its mark rides the contents (`stampBatch`),
  // and the vessel keeps its own making — a potter's bowl stays the potter's
  // whatever the cook puts in it.
  if (application === 'tangible') {
    await applyTangibleOutput(output, recipe, working, req.subtractive === true);
    // ⭐⭐ …and, when the output is made of parts, which input became which
    // part. Before consumption: the inputs are still alive to be read. The
    // bill's joints are resident with the output (its `setBill` loaded them),
    // so the wear it will take reads its joints' real figures.
    applyAssembledOutput(output, matchedItems, madeBy);
    if (!MixinApi.isCrafted(output)) {
      throw new Error(
        `CraftingLogic: output '${recipe.getOutputTemplate()}' does not ` +
          `compose CraftedMixin`,
      );
    }
    output.stamp({
      maker: madeBy,
      grade,
      recipe: recipe.getRecipeId(),
      craftedAt: WorldClockApi.getNow().rawValue(),
    });
  } else if (application === 'edible') {
    grade = await applyEdibleOutput(output, recipe, working);
  } else {
    grade = await applyBulkOutput(output, recipe, working);
    const outSlot = BulkableApi.slotFor(output, undefined)!;
    await finishGlass(
      output,
      outSlot,
      // ⭐ The working comes from the INSTRUMENTS in reach, not from a
      // kernel table keyed on the recipe's capability words: the shaker
      // is what makes a drink shaken and the shaker is what knows what
      // shaking does. A pack that ships a churn authors `churned` on it
      // and the kernel never learns the word.
      Techniques.fromTools(pool.tools, recipe.getToolCapabilities()),
      matched.map((m) => ({ holder: m.slot.getHolder(), litres: m.measureL })),
      ice,
      garnish,
      recipe.getShare(),
    );
    await becomeProduct(output, recipe.getOutputTemplate());
  }

  if (req.makerMode !== 'self') titleToPatron(output);

  // ⭐ **And the hand that made it** (cleanliness D6): the recipe row says
  // what making this dirties — grease on the renderer's hands and apron,
  // flour on the baker's floor — and it lands on the layer it reaches.
  if (MixinApi.isHygienic(maker)) maker.soilFrom(recipe.getSoils());

  // ⭐⭐ **A working DIRTIES the tools it was done with** — a press that
  // pressed contaminated fruit is a dirty press, the board's route one
  // instrument over.
  //
  // ⚠⚠ **Before the consume, and that ordering is load-bearing.** Placed
  // after it, this read the inputs' loads off objects that had just been
  // destructed — and a destroyed Stuff is an inert proxy whose every call
  // no-ops to `undefined`, so it threw rather than quietly returning
  // nothing. Consumption is what destroys the evidence; take it first.
  //
  // ⚠ Offered to every used tool and taken only by the ones that can HOLD
  // it: `ContaminableMixin` is composed on food kit (`KitchenTool`), not
  // on `Tool`, whose host set is a felling axe, a sledge and a shovel.
  // A smith's hammer is offered the same contamination and is structurally
  // unable to take it — the narrowing does the work, not a guard here.
  contaminateTools(usedTools, matched, matchedItems);

  // What is going back in the crock is read off the food while there is food.
  const back = givenBack(
    matched.map((m) => ({
      slot: m.slot,
      litres: m.returnsL,
      material: m.material,
      makeup: m.slot.getPayload()?.makeup,
    })),
    matched.some((m) => m.returnsL > 0) ? inputParts(recipe, true, matched, matchedItems) : [],
    worked,
  );
  consumeBulkInputs(matched);
  await consumeItemInputs(matchedItems);
  pourBack(back);

  // The residue output (fermentation P11/D12): conservation's other
  // half, landed beside the maker — the pomace cake by the press, the
  // spent-grain sack by the tun. Never silently vanished; if nobody
  // buys it, it piles up (the ambient-burden rule).
  const residue = recipe.getOutputResidue();
  if (residue && residue.template) {
    const count = Math.max(1, Math.floor(residue.count ?? 1));
    for (let i = 0; i < count; i++) {
      const cake = await StuffApi.clone<Stuff>(residue.template, undefined, {
        madeFrom: output,
      });
      await landOutput(cake, maker, 'here');
    }
  }
  // Tools wear on use — the durable-good half (a Tool composes
  // DurableMixin alongside ToolMixin).
  //
  // ⭐ A STRIKING tool takes the work as a jar (`shock`), so a made-of-parts
  // tool gives where a jar gives — the haft, never the head (assembly D7).
  // Every other use wears as before.
  //
  // ⭐ And each tool takes its own act of the use (`afterUse`): a kitchen
  // tool is dirtied by what it worked; most tools keep nothing.
  const striking = recipe.getToolCapabilities().includes('striking');
  for (const t of usedTools) {
    t.afterUse();
    if (!MixinApi.isDurable(t)) continue;
    t.wear(undefined, striking && t.hasCapability('striking') ? 'shock' : undefined);
  }


  // The evidence tail: advancement deed + watch-=-claim for witnesses
  // (a no-op for recipes authoring no discipline — every bar row).
  const learned = await recordCraftEvidence(maker, recipe);

  // ⭐⭐ Land it. A vessel claimed from the pool is already where it
  // belongs (the glass is on the bar), so the Api does not move it unless
  // the verb ASKED — the cook hands you the bowl; the bartender does not.
  await landOutput(
    output,
    maker,
    req.landing ?? (application === 'tangible' ? 'hands' : 'none'),
  );

  return { ok: true, output, grade, recipeId: recipe.getRecipeId(), learned, maker };
}

/**
 * ⭐⭐ Repair (DECISION K → repair D8, D9) — a mend can be done BADLY.
 *
 * Per part, under the trade that made the part (`disciplineOf`), at the
 * HAND's band in that trade, by {@link MEND_BY_BAND} — derived, never
 * rolled: two hands of one band mending one part get one result, and an
 * unpractised hand's mend comes back short and a grade down, and another
 * one loses another grade (the compounding IS the grade loss).
 *
 * The ladder, for a thing of parts: (1) a FAILED metal member is re-made
 * at its recipe's heat and tools (a reforge — a named part loses its name,
 * Narsil's rule); a failed wooden or soft one is refused naming the cure;
 * (2) slack joints are tightened (consuming nothing); (3) a spent cask is
 * re-fired; (4) every worn line is mended by its own material's
 * instrument — metal at forge heat, wood with an edge, the rest with a
 * mending kit — from stock of the same material, then its family. The
 * whole mends every line it can and reports what it could not; it is a
 * refusal only when nothing was mended. A thing of ONE piece is one line:
 * its own fields.
 *
 * ⭐ The SAME ladder is the diagnosis (`diagnoseImpl`): run without
 * committing, it says what each fault is, whether this hand can mend it
 * here, how it would come back and what it would draw — so the paid
 * mend's quote and the mend itself can never disagree.
 *
 * Stock is drawn from the same gather walk a craft uses (a stack debits
 * partially; a discrete donor is consumed whole only when its mass ≤ 2×
 * the need). Repair never touches keenness; `sharpen` never touches
 * condition.
 */
async function repairImpl(req: RepairRequest): Promise<RepairOutcome> {
  const run = await runMendLadder(req.item, mendHand(req), true);
  if (!run.ok) return run;
  const { m, item, assembled, conditionBefore } = run;
  const mended: MendOutcome[] = [];
  const skipped: SkippedPart[] = [];
  for (const f of m.faults) {
    if (f.mendable) {
      mended.push({
        ...(f.part ? { part: f.part } : {}),
        kind: f.action,
        discipline: f.discipline,
        band: f.band,
        result: f.result ?? 'sound',
      });
    } else {
      skipped.push({
        part: f.part,
        reason: f.reason ?? 'insufficient-input',
        ...(f.detail !== undefined ? { detail: f.detail } : {}),
      });
    }
  }
  if (mended.length === 0) {
    const first = skipped[0];
    if (first) {
      return {
        ok: false,
        reason: first.reason,
        ...(first.detail !== undefined ? { detail: first.detail } : {}),
      };
    }
    return { ok: false, reason: 'insufficient-input', detail: 'nothing-to-repair' };
  }
  await consumeItemInputs(m.stock.draws());
  // The whole is as good as its worst line (weakest link).
  if (assembled && MixinApi.isAssembled(item) && MixinApi.isGraded(item)) {
    const lines = item.getParts();
    const worst = lines.reduce((g, l) => g.min(Grade.of(l.grade)), Grade.of(lines[0]!.grade));
    item.setGrade(worst);
  }
  try {
    await PersistableApi.captureHostOf(item);
  } catch (err) {
    console.warn('CraftingLogic: repair capture failed:', err);
  }
  const head = mended[0]!;
  const rung: RepairSuccess['rung'] = !assembled
    ? undefined
    : head.kind === 'mended'
      ? 'restored'
      : head.kind;
  const tightened = m.faults.filter((f) => f.mendable && f.action === 'tightened').map((f) => f.part);
  return {
    ok: true,
    item,
    conditionBefore,
    costKg: m.stock.drawnKg(),
    ...(rung ? { rung } : {}),
    ...(head.kind === 'tightened' && tightened.length > 0
      ? { named: GrammarApi.joinList(tightened) }
      : {}),
    mended,
    skipped,
  };
}

/**
 * ⭐ A hand looks a thing over (repair D12) — the ladder, run without
 * committing anything. Every fault, whether this hand can mend it here,
 * how it would come back, and the stock it would draw.
 */
async function diagnoseImpl(req: DiagnoseRequest): Promise<DiagnoseOutcome> {
  const hand = req.hand ?? ((ExecutionContextApi.getActingAuthor() ?? null) as Stuff | null);
  const run = await runMendLadder(req.item, hand, false);
  if (!run.ok) return run;
  return { ok: true, item: run.item, hand: run.m.hand, faults: run.m.faults };
}

/**
 * ⭐ The hand that does a paid service's work (repair D12, P1): someone on
 * shift in the room whose seat fulfils the work (any work, when the offer
 * names no discipline) — but only for the house the OFFER's money goes to,
 * so a shared room (the lavoir, the bathhouse) never sends another house's
 * hand. The house's own call rule picks among several. `null` when there
 * is nobody — which is a refusal in words, never a free service.
 */
async function fulfillingHandImpl(
  giver: Stuff,
  offer: Pick<PricedOffer, 'house'>,
  discipline?: string,
): Promise<Stuff | null> {
  const house = await offer.house();
  if (!house) return null;
  // ⚠ By PATH, never by object identity: the house the offer resolves and
  // the house a lookup of the employment's path returns need not be the
  // same reference (the live drive's first run: Berta on shift, "nobody").
  const housePath = house.getOrganizationPath();
  const candidates = presentFulfillers(giver, discipline).filter(
    (c) =>
      MixinApi.isEmployed(c) &&
      c.getActiveEmployments().some((e) => e.organizationPath === housePath),
  );
  if (candidates.length === 0) return null;
  const verdict = house.callFor({ patron: giver, candidates });
  return verdict.ok ? verdict.chosen : null;
}

/** The hand a mend is done by: the request's, else whoever is acting. */
function mendHand(req: RepairRequest): Stuff | null {
  // The engaged repair completes outside the command frame — prefer the
  // live acting author, fall back to the dispatch-captured makerPath
  // (the BuildMintRequest.makerPath pattern). ⭐ A paid mend names its
  // HAND: the on-shift smith, whose reach, heat and bands decide.
  if (req.hand) return req.hand;
  return (
    ((ExecutionContextApi.getActingAuthor() ?? null) as Stuff | null) ??
    (req.makerPath ? (StuffApi.findByTemplatePath<Stuff>(req.makerPath) ?? null) : null)
  );
}

/** The ladder, once — committing (a mend) or not (a diagnosis). */
async function runMendLadder(
  item: Stuff,
  hand: Stuff | null,
  commit: boolean,
): Promise<
  | { ok: true; m: MendContext; item: Stuff & Durable; assembled: boolean; conditionBefore: number }
  | { ok: false; reason: RepairDeclineReason; detail?: string }
> {
  if (!hand || !MixinApi.isContainable(hand)) return { ok: false, reason: 'no-maker' };
  const location = hand.getContainer();
  if (!location) return { ok: false, reason: 'insufficient-input', detail: 'no-location' };
  if (!MixinApi.isDurable(item)) {
    return { ok: false, reason: 'insufficient-input', detail: 'not-durable' };
  }
  const catalogue = await requireCatalogue();
  const { tools, items, behind } = await gatherMatter(location, hand);
  const m: MendContext = {
    hand,
    handPath: hand.getIdentityPath() ?? '',
    handName: hand.getPresentation() ?? '',
    tools,
    behind,
    stock: new StockDraw(items, item),
    catalogue,
    commit,
    faults: [],
  };
  const conditionBefore = item.getCondition();
  // ⭐ A thing of ONE piece has no rungs — it is mended on its own fields
  // (repair D8): the found-vs-materialized seam the mixin owns, read once
  // here at the top of the ladder.
  const assembled = MixinApi.isAssembled(item) && !item.isOnePiece();
  if (MixinApi.isAssembled(item) && assembled) await mendAssembly(item, m);
  // ⭐ A fabric kept by upkeep (a ship's caulking, a building's plaster —
  // `MaintainableMixin`) is `maintain`'s, never `repair`'s wear rung
  // (matter-model-overlaps D8).
  else if (!MixinApi.isMaintainable(item)) await mendOnePiece(item, m);
  await mendCracks(item, m);
  await mendHoles(item, m);
  return { ok: true, m, item, assembled, conditionBefore };
}

/**
 * ⭐⭐ How well a hand mends, by its band (repair D8) — the requirements'
 * own numbers, grain, beside {@link RECOVERY_BY_BAND}. `ceiling` is the
 * condition the hand can bring a part to; `gradeLoss` the bands it costs;
 * `slackens` that an unpractised hand leaves the joints it touched just
 * short of tight; `stock` the share of the material a hand needs (a
 * master wastes less).
 */
const MEND_BY_BAND: Record<CompetenceBandName, MendTerms> = {
  untrained: { ceiling: 0.6, gradeLoss: 1, slackens: true, stock: 1 },
  novice: { ceiling: 0.75, gradeLoss: 1, slackens: false, stock: 1 },
  competent: { ceiling: 1, gradeLoss: 0, slackens: false, stock: 1 },
  proficient: { ceiling: 1, gradeLoss: 0, slackens: false, stock: 0.85 },
  expert: { ceiling: 1, gradeLoss: 0, slackens: false, stock: 0.7 },
};

/** The band a part with no knowable trade is mended at (repair D1). */
const UNKNOWN_TRADE_BAND: CompetenceBandName = 'competent';

/** One mend's working state, threaded through the ladder. */
interface MendContext {
  hand: Stuff;
  handPath: string;
  handName: string;
  tools: (Stuff & Tooled)[];
  /** Tools the hand carries but cannot use where they sit (shut, packed). */
  behind: (Stuff & Tooled)[];
  stock: StockDraw;
  catalogue: RecipeCatalogue;
  /** False for a diagnosis: find every fault, change nothing. */
  commit: boolean;
  faults: Fault[];
}

/**
 * The stock a mend draws, shared across every part it mends — so two
 * lines never both count the same bar. A part's own material first, then
 * its family (a tag it shares), ⛔ never `organic` (repair P3): hide mends
 * hide and wood mends wood; nothing mends everything. Nothing is consumed
 * here — the mend consumes `draws()` once, at the end.
 */
class StockDraw {
  private readonly used = new Map<Stuff, number>();
  private readonly taken: MatchedItemInput[] = [];
  private kg = 0;

  constructor(
    private readonly items: ItemCandidate[],
    private readonly self: Stuff,
  ) {}

  /** Draw `needKg` of `material`'s stock, or nothing (returns false). */
  draw(material: Material | null, needKg: number): boolean {
    if (needKg <= EPS) return true;
    const path = material?.getTemplatePath() ?? '';
    const metal = material?.hasTag('metal') ?? false;
    const wants = metal ? ['metal'] : (material?.getTags() ?? []).filter((t) => t !== 'organic');
    const own = (i: ItemCandidate): boolean => !!path && i.material.getTemplatePath() === path;
    const donors = this.items.filter(
      (i) => i.stuff !== this.self && (own(i) || wants.some((t) => i.material.hasTag(t))),
    );
    // Its own material first; stacks first (a partial debit wastes nothing).
    donors.sort(
      (a, b) =>
        Number(own(b)) - Number(own(a)) || Number(b.quantity > 1) - Number(a.quantity > 1),
    );
    const plan: { donor: ItemCandidate; take: number }[] = [];
    let remaining = needKg;
    for (const donor of donors) {
      if (remaining <= EPS) break;
      if (!MixinApi.isTangible(donor.stuff)) continue;
      const unitKg = donor.stuff.getMass().rawValue();
      if (unitKg <= 0) continue;
      const left = donor.quantity - (this.used.get(donor.stuff) ?? 0);
      if (left <= 0) continue;
      if (MixinApi.isStackable(donor.stuff)) {
        const take = Math.min(left, Math.ceil(remaining / unitKg));
        plan.push({ donor, take });
        remaining -= take * unitKg;
      } else if (needKg - remaining + unitKg <= 2 * needKg) {
        // A discrete donor is sacrificed whole — only when what the mend
        // has drawn IN ALL stays within 2× the need; else it's not a
        // repair, it's waste. ⚠ Against the WHOLE need, not what is left:
        // a 0.54 kg mend takes one 0.5 kg ingot and must be able to take a
        // second (the old per-remainder test refused it — repair drive).
        plan.push({ donor, take: 1 });
        remaining -= unitKg;
      }
    }
    if (remaining > EPS) return false;
    for (const { donor, take } of plan) {
      this.used.set(donor.stuff, (this.used.get(donor.stuff) ?? 0) + take);
      this.taken.push({
        stuff: donor.stuff,
        count: take,
        stack: MixinApi.isStackable(donor.stuff),
        grade: donor.grade,
        material: donor.material,
      });
    }
    this.kg += needKg;
    return true;
  }

  draws(): MatchedItemInput[] {
    return this.taken;
  }

  drawnKg(): number {
    return this.kg;
  }
}

/** The terms a hand mends a part under: its band in the part's trade. */
async function termsFor(
  hand: Stuff,
  discipline: string,
): Promise<{ band: CompetenceBandName; terms: MendTerms }> {
  const band = discipline ? await bandIn(hand, discipline) : UNKNOWN_TRADE_BAND;
  return { band, terms: MEND_BY_BAND[band] };
}

/**
 * The instrument a part's material wants (repair D8): metal at forge heat
 * (the anvil, when it is there, is the control instrument), wood an edge
 * (a `cutting` tool), anything else a mending kit. A refusal names the cure.
 */
function instrumentFor(
  material: Material | null,
  m: MendContext,
  heatK: number,
):
  | { ok: true; instrument: (Stuff & Tooled) | null; capability: string }
  | { ok: false; reason: RepairDeclineReason; detail: string } {
  if (material?.hasTag('metal')) {
    // ⭐ A soft metal is worked well below forge heat: lead is wiped and
    // mended near its own melting point (600 K) and would run off a 900 K
    // fire. The heat a mend asks is bounded by the metal it mends — the
    // water-supply browser walk found a plumber who could mend lead only at
    // a forge.
    const meltK = MixinApi.hasFusion(material)
      ? material.getMeltingPoint().rawValue()
      : 0;
    const needK = Number.isFinite(meltK) && meltK > 0 ? Math.min(heatK, meltK * 0.9) : heatK;
    const reach = MixinApi.isThermal(m.hand) ? m.hand.reachableHeatK() : 0;
    if (reach < needK) return { ok: false, reason: 'insufficient-heat', detail: `${Math.round(needK)}` };
    return {
      ok: true,
      instrument: m.tools.find((t) => t.hasCapability('anvil')) ?? null,
      capability: 'anvil',
    };
  }
  const capability = material?.hasTag('wood') ? 'cutting' : 'mending';
  const instrument = m.tools.find((t) => t.hasCapability(capability)) ?? null;
  if (!instrument) {
    // ⭐ Carried, but shut away or packed (D-W10-1): name the next command.
    const away = m.behind.find((t) => t.hasCapability(capability));
    const why = away && MixinApi.isContainable(away) ? away.reachRefusal(m.hand) : null;
    if (why !== null) return { ok: false, reason: 'tool-out-of-reach', detail: outOfReachDetail(why) };
    return { ok: false, reason: 'missing-tool', detail: capability };
  }
  return { ok: true, instrument, capability };
}

/**
 * A reach refusal as a decline's `detail` — `shut:<keyword>`,
 * `shut:<keyword>:<region>` or `packed:<keyword>` — the holder by the word a
 * player types for it, so the line can name the next command.
 */
function outOfReachDetail(why: NonNullable<ReturnType<Containable['reachRefusal']>>): string {
  const by = why.facts.by;
  const kw = (MixinApi.isPerceptible(by) ? by.getPrimaryKeyword() : undefined) ?? by.presentationPhrase().bare();
  if (why.reason === 'packed') return `packed:${kw}`;
  const region = (why.facts as { region?: string }).region;
  return region !== undefined ? `shut:${kw}:${region}` : `shut:${kw}`;
}

/** A part row's unit mass, from its row (the salvage read). */
async function unitMassOf(template: string, fallbackKg: number): Promise<number> {
  const tpl = template ? await Template.findByPath(template) : null;
  const unit = Number((tpl?.data as { mass?: unknown } | undefined)?.mass);
  return Number.isFinite(unit) && unit > 0 ? unit : fallbackKg;
}

function materialAtPath(path: string): Material | null {
  return path ? (MaterialApi.materials().peek(path) ?? null) : null;
}

function mendRecord(
  m: MendContext,
  band: CompetenceBandName,
  discipline: string,
  kind: MendRecord['kind'],
  result: MendRecord['result'],
  part?: string,
): MendRecord {
  return {
    at: WorldClockApi.getNow().rawValue(),
    by: m.handPath,
    byName: m.handName,
    band,
    discipline,
    ...(part ? { part } : {}),
    kind,
    result,
  };
}

/** A fault this hand cannot mend here, and the cure. */
function unmendable(
  part: string,
  kind: Fault['kind'],
  action: Fault['action'],
  named: string,
  discipline: string,
  band: string,
  reason: RepairDeclineReason,
  detail: string,
): Fault {
  return { part, kind, named, action, discipline, band, mendable: false, reason, detail, stockKg: 0 };
}

/** The whole's ladder: reforge · tighten · re-fire · mend each worn line. */
async function mendAssembly(
  item: Stuff & Assembled & Durable,
  m: MendContext,
): Promise<void> {
  item.ensureParts();
  const metalHeatK = dial(AppSettingKeys.craftingRepairMetalHeatK, 900);
  const costFactor = dial(AppSettingKeys.craftingRepairCostFactor, 0.6);
  const brokenFactor = dial(AppSettingKeys.craftingRepairBrokenFactor, 2);
  const wholeKg = MixinApi.isTangible(item) ? item.getMass().rawValue() : 0;
  const fallbackKg = wholeKg / Math.max(1, item.getParts().length);
  const stillFailed = new Set<string>();
  // A line re-made this pass is not mended again in rung (4).
  const reforged = new Set<string>();

  // (1) ⭐ A FAILED part first: tightening the joints round a split haft is
  // no repair. Metal is re-made at its recipe's heat; anything else wants
  // a new part, and the refusal names it.
  for (const line of item.failedLines()) {
    const material = materialAtPath(line.material);
    const discipline = disciplineOf(line, m.catalogue);
    const { band, terms } = await termsFor(m.hand, discipline);
    const named = await failedName(item, line, m.hand);
    if (!material?.hasTag('metal')) {
      stillFailed.add(line.part);
      m.faults.push(unmendable(line.part, 'failed', 'reforged', named, discipline, band, 'part-failed', named));
      continue;
    }
    const recipe =
      (line.recipe ? m.catalogue.getRecipe(line.recipe) : null) ??
      m.catalogue.recipeFor(line.template);
    const heatK = recipe?.getRequiresHeatK() || metalHeatK;
    const how = instrumentFor(material, m, heatK);
    const missing = (recipe?.getToolCapabilities() ?? []).find(
      (c) => !m.tools.some((t) => t.hasCapability(c)),
    );
    const unit = await unitMassOf(line.template, fallbackKg);
    const needKg = unit * line.failed * costFactor * brokenFactor * terms.stock;
    const refusal = !how.ok
      ? { reason: how.reason, detail: how.detail }
      : missing
        ? { reason: 'missing-tool' as const, detail: missing }
        : !m.stock.draw(material, needKg)
          ? { reason: 'insufficient-input' as const, detail: 'metal' }
          : null;
    if (refusal) {
      stillFailed.add(line.part);
      m.faults.push(unmendable(line.part, 'failed', 'reforged', named, discipline, band, refusal.reason, refusal.detail));
      continue;
    }
    const result = terms.ceiling >= 1 - EPS ? 'sound' : 'short';
    reforged.add(line.part);
    if (m.commit) {
      item.mendLine(line.part, {
        ceiling: terms.ceiling,
        gradeLoss: terms.gradeLoss,
        slackens: terms.slackens,
        reforged: true,
        record: mendRecord(m, band, discipline, 'reforged', result, line.part),
      });
    }
    m.faults.push({
      part: line.part, kind: 'failed', named, action: 'reforged', discipline, band,
      mendable: true, result, stockKg: needKg,
    });
  }

  // (2) A slack joint is TIGHTENED — it consumes nothing (a hoop driven
  // back down). Never round a member that is still failed.
  for (const j of item.slackJoints()) {
    if (j.members.some((p) => stillFailed.has(p)) || (j.fastener && stillFailed.has(j.fastener))) continue;
    const row = await CraftingApi.joints().ensure(j.method);
    if (!row || !row.tightenable) continue;
    const discipline = row.competence?.discipline ?? '';
    const band = discipline ? await bandIn(m.hand, discipline) : UNKNOWN_TRADE_BAND;
    const gate = await jointGate(m.hand, row, m.tools);
    if (gate) {
      m.faults.push(unmendable(j.key, 'slack', 'tightened', j.key, discipline, band, gate.reason, gate.detail));
      continue;
    }
    if (m.commit) item.tightenJoint(j.key, m.handPath);
    m.faults.push({
      part: j.key, kind: 'slack', named: j.key, action: 'tightened', discipline, band,
      mendable: true, result: 'sound', stockKg: 0,
    });
  }

  // (3) ⭐⭐ A SPENT wall (assembly D6, D9; matter-model-overlaps D11): a
  // cask whose inside has given everything is shaved back to clean wood and
  // charred — a fire hot enough to char, a shaving tool, and the hand of the
  // trade that made it, read off the vessel's own joints. The coat the fire
  // lays is the one the kind's BILL names (`refire:`); a kind naming none is
  // not re-fired.
  const refireCoat = item.getBill()?.refire;
  if (
    refireCoat !== undefined &&
    MixinApi.isFaced(item) &&
    item.wallGiveLeft('inside') === 0 &&
    stillFailed.size === 0
  ) {
    const refused = await refireGate(item, m);
    if (refused) {
      m.faults.push(unmendable('', 'spent', 'refired', 'the char', '', UNKNOWN_TRADE_BAND, refused.reason, refused.detail));
    } else {
      if (m.commit) item.refireFace('inside', refireCoat);
      m.faults.push({
        part: '', kind: 'spent', named: 'the char', action: 'refired', discipline: '',
        band: UNKNOWN_TRADE_BAND, mendable: true, result: 'sound', stockKg: 0,
      });
    }
  }

  // (4) Every worn line, by its own material, under its own trade.
  for (const line of item.getParts()) {
    if (line.failed > 0 || reforged.has(line.part) || line.condition >= 1 - EPS) continue;
    const material = materialAtPath(line.material);
    const discipline = disciplineOf(line, m.catalogue);
    const { band, terms } = await termsFor(m.hand, discipline);
    // ⭐ A decayed line mends only to its decay's ceiling (decomposition
    // D10); at it, the fault is the decay, and the cure is named.
    const cap = item.decayCeiling(line.part);
    if (line.condition >= cap.ceiling - EPS) {
      m.faults.push(unmendable(line.part, 'worn', 'mended', line.part, discipline, band, 'decayed', cap.cure ?? 'none'));
      continue;
    }
    const how = instrumentFor(material, m, metalHeatK);
    if (!how.ok) {
      m.faults.push(unmendable(line.part, 'worn', 'mended', line.part, discipline, band, how.reason, how.detail));
      continue;
    }
    const unit = await unitMassOf(line.template, fallbackKg);
    const needKg = unit * line.count * (1 - line.condition) * costFactor * terms.stock;
    if (!m.stock.draw(material, needKg)) {
      const stock = material?.hasTag('metal') ? 'metal' : (material?.getName() ?? 'stock');
      m.faults.push(unmendable(line.part, 'worn', 'mended', line.part, discipline, band, 'insufficient-input', stock));
      continue;
    }
    const result = Math.min(Math.max(line.condition, terms.ceiling), cap.ceiling) >= 1 - EPS ? 'sound' : 'short';
    if (m.commit) {
      item.mendLine(line.part, {
        ceiling: terms.ceiling,
        gradeLoss: terms.gradeLoss,
        slackens: terms.slackens,
        record: mendRecord(m, band, discipline, 'mended', result, line.part),
      });
    }
    m.faults.push({
      part: line.part, kind: 'worn', named: line.part, action: 'mended', discipline, band,
      mendable: true, result, stockKg: needKg,
    });
  }
}

/**
 * ⭐ A cracked pot is RIVETED (ceramics: *the repair tinker gains riveting
 * a broken pot*). A crack or a dunt in a brittle body is a fault of its
 * own, whatever the piece's condition. The hand drills either side and
 * draws the crack shut with iron staples, using a mending kit, and the
 * staples show. A hand that does this work finds a hidden dunt the way
 * anyone can, by ringing the piece, so a dunt is diagnosed like a crack.
 */
async function mendCracks(item: Stuff, m: MendContext): Promise<void> {
  // A rivet is a mend, and a mend is recorded on a durable good.
  if (!MixinApi.isIntegrity(item) || !MixinApi.isDurable(item)) return;
  if (!(item.getMaterial()?.hasTag('brittle') ?? false)) return;
  const open = item.getFlaws().filter((f) => (f.kind === 'crack' || f.kind === 'dunt') && !f.mended);
  if (open.length === 0) return;
  const crafted = MixinApi.isCrafted(item);
  const discipline = disciplineOf(
    {
      recipe: crafted ? item.getRecipe() : '',
      template: item.getTemplatePath() ?? '',
      castDiscipline: MixinApi.isCrafted(item) ? (item.getCastFrom()?.discipline ?? '') : '',
    },
    m.catalogue,
  );
  const { band } = await termsFor(m.hand, discipline);
  // Not metal, not wood: the mending kit (`instrumentFor`'s third case).
  const how = instrumentFor(null, m, 0);
  if (!how.ok) {
    m.faults.push(unmendable('', 'cracked', 'riveted', 'it', discipline, band, how.reason, how.detail));
    return;
  }
  // ⭐ The rivet is recorded ONCE, as a mend (review R2-D1): the flaws it
  // closed read it (`Integrity.getFlaws`), and the condition comes back.
  if (m.commit && MixinApi.isDurable(item)) {
    item.recordMend(mendRecord(m, band, discipline, 'riveted', 'sound'));
  }
  m.faults.push({
    part: '', kind: 'cracked', named: 'it', action: 'riveted', discipline, band,
    mendable: true, result: 'sound', stockKg: 0,
  });
}

/**
 * ⭐ A hole is PATCHED (matter-model-overlaps D8) — a stove-in boat, a ship
 * holed on a snag. A `holed` flaw is a fault of its own, whatever the
 * thing's condition: the hand fits a patch of the hull's OWN material
 * (`Flawed.patchMaterial` — a boat's planking, a ship's authored
 * `hull.material`), drawn as stock (`crafting.repair.patchKg` a hole) with
 * that material's instrument. ⛔ No default material: a hull that authors
 * none is refused by reason (`no-hull-material`). The patch is recorded
 * ONCE, as a mend; the flaws it closed read it (`Flawed.getFlaws`).
 */
async function mendHoles(item: Stuff, m: MendContext): Promise<void> {
  if (!MixinApi.isFlawed(item) || !MixinApi.isDurable(item)) return;
  const open = item.getFlaws().filter((f) => f.kind === 'holed' && !f.mended);
  if (open.length === 0) return;
  const crafted = MixinApi.isCrafted(item);
  const discipline = disciplineOf(
    {
      recipe: crafted ? item.getRecipe() : '',
      template: item.getTemplatePath() ?? '',
      castDiscipline: crafted ? (item.getCastFrom()?.discipline ?? '') : '',
    },
    m.catalogue,
  );
  const { band, terms } = await termsFor(m.hand, discipline);
  const material = item.patchMaterial();
  if (material === null) {
    m.faults.push(unmendable('', 'holed', 'patched', 'it', discipline, band, 'no-hull-material', ''));
    return;
  }
  const how = instrumentFor(material, m, dial(AppSettingKeys.craftingRepairMetalHeatK, 900));
  if (!how.ok) {
    m.faults.push(unmendable('', 'holed', 'patched', 'it', discipline, band, how.reason, how.detail));
    return;
  }
  const needKg = dial(AppSettingKeys.craftingRepairPatchKg, 2) * open.length * terms.stock;
  if (!m.stock.draw(material, needKg)) {
    const stock = material.hasTag('metal') ? 'metal' : material.getName() || 'stock';
    m.faults.push(unmendable('', 'holed', 'patched', 'it', discipline, band, 'insufficient-input', stock));
    return;
  }
  if (m.commit) item.recordMend(mendRecord(m, band, discipline, 'patched', 'sound'));
  m.faults.push({
    part: '', kind: 'holed', named: 'it', action: 'patched', discipline, band,
    mendable: true, result: 'sound', stockKg: needKg,
  });
}

/** A thing of one piece is one line: its own fields (repair D8). */
async function mendOnePiece(item: Stuff & Durable, m: MendContext): Promise<void> {
  // The WEAR is this rung's; damage (a crack) is the rivet's (mendCracks).
  const before = item.getWearCondition();
  if (1 - before <= EPS) return;
  const broken = item.isBroken();
  const material = MixinApi.isTangible(item) ? item.getMaterial() : null;
  const crafted = MixinApi.isCrafted(item);
  const own = {
    recipe: crafted ? item.getRecipe() : '',
    template: item.getTemplatePath() ?? '',
    castDiscipline: MixinApi.isCrafted(item) ? (item.getCastFrom()?.discipline ?? '') : '',
  };
  const discipline = disciplineOf(own, m.catalogue);
  const { band, terms } = await termsFor(m.hand, discipline);
  // ⭐ Decay caps the mend (decomposition D10): at its ceiling, the fault is
  // the decay itself, and the cure is named (brush it, or nothing will).
  const cap = item.decayCeiling();
  if (before >= cap.ceiling - EPS) {
    m.faults.push(unmendable('', 'worn', 'mended', 'it', discipline, band, 'decayed', cap.cure ?? 'none'));
    return;
  }
  // ⭐ A BROKEN metal thing is re-made at its recipe's heat (D9), a worn
  // one at forge heat.
  const metalHeatK = dial(AppSettingKeys.craftingRepairMetalHeatK, 900);
  const recipe =
    (own.recipe ? m.catalogue.getRecipe(own.recipe) : null) ?? m.catalogue.recipeFor(own.template);
  const reforge = broken && (material?.hasTag('metal') ?? false);
  const heatK = reforge ? recipe?.getRequiresHeatK() || metalHeatK : metalHeatK;
  const kind: Fault['kind'] = broken ? 'failed' : 'worn';
  const action: Fault['action'] = reforge ? 'reforged' : 'mended';
  const how = instrumentFor(material, m, heatK);
  if (!how.ok) {
    m.faults.push(unmendable('', kind, action, 'it', discipline, band, how.reason, how.detail));
    return;
  }
  const massKg = MixinApi.isTangible(item) ? item.getMass().rawValue() : 0;
  let needKg =
    massKg * (1 - before) * dial(AppSettingKeys.craftingRepairCostFactor, 0.6) * terms.stock;
  if (broken) needKg *= dial(AppSettingKeys.craftingRepairBrokenFactor, 2);
  if (!m.stock.draw(material, needKg)) {
    const stock = material?.hasTag('metal') ? 'metal' : 'stock';
    m.faults.push(unmendable('', kind, action, 'it', discipline, band, 'insufficient-input', stock));
    return;
  }
  const after = Math.min(Math.max(before, terms.ceiling), cap.ceiling);
  const result = after >= 1 - EPS ? 'sound' : 'short';
  if (m.commit) {
    item.setCondition(after);
    if (MixinApi.isGraded(item)) {
      let grade = item.getGrade();
      if (terms.gradeLoss > 0) grade = Grade.fromOrdinal(grade.getOrdinal() - terms.gradeLoss);
      // The control floor: work done on a control-bearing instrument never
      // comes out below its band (floor only).
      if (how.instrument) grade = applyControlFloor(grade, [how.instrument], [how.capability]);
      item.setGrade(grade);
    }
    // ⭐ Narsil's rule on a thing of one piece: re-made, it loses its name,
    // and the mend records which — the reforger's right to name it again
    // is read off that record (`canBeNamedBy`), never granted.
    const record = mendRecord(m, band, discipline, action, result);
    if (reforge && MixinApi.isNamed(item) && item.getName()) {
      record.nameLost = item.getName();
      item.setName('');
    }
    item.recordMend(record);
  }
  m.faults.push({
    part: '', kind, named: 'it', action, discipline, band, mendable: true, result, stockKg: needKg,
  });
}

/**
 * ⭐ The diagnosis rung (grain): below the joint's band a hand can tell
 * something is wrong with the SET, not which member.
 */
async function failedName(
  item: Stuff & Assembled,
  failed: PartLine,
  hand: Stuff,
): Promise<string> {
  if (failed.count <= 1) return failed.part;
  let named = lineNoun(failed, failed.count);
  for (const j of jointsOf(item, failed.part)) {
    const row = await CraftingApi.joints().ensure(j.method);
    if (row?.competence) {
      const band = await bandIn(hand, row.competence.discipline);
      if (!CompetenceBand.atOrAbove(band, row.competence.band)) {
        named = `something about the ${lineNoun(failed, failed.count)}`;
      }
    }
  }
  return named;
}

/** Can this hand re-fire a spent cask here? `null` when it can. */
async function refireGate(
  item: Stuff & Assembled,
  m: MendContext,
): Promise<{ reason: RepairDeclineReason; detail: string } | null> {
  const heatK = dial(AppSettingKeys.craftingRefireHeatK, 573);
  if ((MixinApi.isThermal(m.hand) ? m.hand.reachableHeatK() : 0) < heatK) {
    return { reason: 'insufficient-heat', detail: `${heatK}` };
  }
  if (!m.tools.some((t) => t.hasCapability('shaving'))) {
    return { reason: 'missing-tool', detail: 'shaving' };
  }
  for (const j of item.getJoints()) {
    const row = await CraftingApi.joints().ensure(j.method);
    if (!row?.competence) continue;
    const band = await bandIn(m.hand, row.competence.discipline);
    if (!CompetenceBand.atOrAbove(band, row.competence.band)) {
      return {
        reason: 'not-skilled',
        detail: `re-firing wants ${row.competence.band} ${row.competence.discipline}`,
      };
    }
  }
  return null;
}


/**
 * Salvage (DECISION L) — the one generic lossy melt-down. Flatten the
 * item's Material composition; each constituent above the dust floor
 * yields in its natural raw form:
 *   - `metal` → a re-meltable Casting at `crafting.salvageRate` (lossy);
 *   - a **meltable non-metal** (a material with a melting point and no
 *     `metal` tag — glass, wax) → a re-meltable Casting at rate **1.0**,
 *     WHOLE, carrying the piece's instance alloying (its iron history),
 *     because breaking is not melting and glass pays its entropy in
 *     colour, not mass (D7);
 *   - anything else → a Scrap stack (quantity by mass). The rest is
 *     dross (the entropy sink).
 * Conservation asserted per-branch (Σ output ≤ Σ branch ceilings + ε,
 * throw on breach); the destruct releases provenance, grade, and the
 * chattel id with the form. Outputs are returned unplaced — landing
 * them is the controller's job.
 */
async function salvageImpl(req: SalvageRequest): Promise<SalvageOutcome> {
  const maker = (ExecutionContextApi.getActingAuthor() ?? null) as Stuff | null;
  if (!maker) return { ok: false, reason: 'no-maker' };
  const item = req.item;
  if (!MixinApi.isTangible(item) || MixinApi.isOrganism(item)) {
    return {
      ok: false,
      reason: 'insufficient-input',
      detail: 'not-salvageable',
    };
  }
  if (MixinApi.isBuildVessel(item) && !item.isBuildEmpty()) {
    return { ok: false, reason: 'insufficient-input', detail: 'build-in-use' };
  }
  const material = item.getMaterial();
  if (!material) {
    return { ok: false, reason: 'insufficient-input', detail: 'no-material' };
  }
  const massKg = item.getMass().rawValue();
  if (massKg <= 0) {
    return { ok: false, reason: 'insufficient-input', detail: 'no-matter' };
  }
  const rate = dial(AppSettingKeys.craftingSalvageRate, 0.5);

  // ⭐⭐ An assembly comes apart BY ITS JOINTS first (assembly D6): the
  // members its joints give back whole, and only the remainder — failed
  // members, a glued joint's everything, the fasteners that did not
  // survive — goes down the melt-down below, by mass.
  const outputs: Stuff[] = [];
  let recoveredKg = 0;
  let meltKg = massKg;
  let recoveredParts: { part: string; count: number; of: number }[] | undefined;
  let remnantShares: { material: Material | null; share: number }[] = [];
  if (MixinApi.isAssembled(item)) {
    const byJoints = await salvageByJoints(item, maker);
    if (byJoints) {
      outputs.push(...byJoints.outputs);
      recoveredParts = byJoints.recoveredParts;
      remnantShares = byJoints.remnants;
      // ⚠ Conservation, the reversible half: the members back can never
      // weigh more than the thing did.
      if (byJoints.recoveredKg > massKg + EPS) {
        throw new Error(
          `CraftingLogic: conservation breach — taking apart recovered ` +
            `${byJoints.recoveredKg} kg of parts from ${massKg} kg`,
        );
      }
      meltKg = Math.max(0, massKg - byJoints.recoveredKg);
    }
  }
  const meltOutputs: Stuff[] = [];
  let meltRecoveredKg = 0;

  // What melts: the whole, or — after an assembly came apart by its
  // joints — each part's unrecovered share, in that part's own material.
  const pieces: { material: Material; kg: number }[] =
    recoveredParts && remnantShares.length > 0
      ? remnantShares
          .filter((r) => r.material !== null)
          .map((r) => ({ material: r.material!, kg: r.share * meltKg }))
      : [{ material, kg: meltKg }];

  let maxRateUsed = 0;
  for (const piece of pieces) {
  const pieceKg = piece.kg;
  // ⭐⭐ (ceramics S18) FIRED CLAY salvages to SHERDS — its material's
  // authored broken form, whole by mass: breaking a pot loses nothing but
  // the pot. (Grog is the next act, at the millstone.)
  const pm = piece.material;
  const brokenRow = MixinApi.hasSolidity(pm) ? pm.getBrokenTemplate() : '';
  const pmMeltsAt = MixinApi.hasFusion(pm) ? pm.getMeltingPoint().rawValue() : 0;
  const pmCastRow = MixinApi.hasFusion(pm) ? pm.getCastTemplate() : '';
  if (
    !pm.hasTag('metal') &&
    !(pmMeltsAt > 0) &&
    brokenRow !== '' &&
    brokenRow !== pmCastRow
  ) {
    const units = Math.floor(pieceKg / Scrap.UNIT_KG);
    if (units >= 1) {
      const sherds = await StuffApi.clone<Stuff>(brokenRow, undefined, { madeFrom: item });
      const h = sherds as unknown as Stuff & {
        setMaterial?(m: Material): void;
        setMass?(q: Quantity<'kg'>): void;
        setQuantity?(n: number): void;
      };
      h.setMaterial?.(piece.material);
      if (MixinApi.isStackable(sherds) && typeof h.setQuantity === 'function') {
        h.setMass?.(Quantity.of(Scrap.UNIT_KG, 'kg'));
        h.setQuantity(units);
      } else {
        h.setMass?.(Quantity.of(units * Scrap.UNIT_KG, 'kg'));
      }
      meltOutputs.push(sherds);
      meltRecoveredKg += units * Scrap.UNIT_KG;
      maxRateUsed = Math.max(maxRateUsed, 1);
    }
    continue;
  }
  // ⭐ (ceramics S18) An ALLOY melts down as itself: pewter remelted is
  // pewter, never its tin and its lead apart — a melt does not separate
  // what alloying joined. One constituent, the whole alloy.
  const comp = piece.material.hasTag('alloy') && piece.material.hasTag('metal')
    ? { direct: [] as { materialPath: string; fraction: number }[] }
    : MixinApi.hasMixture(piece.material)
      ? piece.material.elementalComposition()
      : { direct: [] as { materialPath: string; fraction: number }[] };
  const constituents: { material: Material; fraction: number }[] = [];
  if (comp.direct.length === 0) {
    constituents.push({ material: piece.material, fraction: 1 });
  } else {
    for (const entry of comp.direct) {
      const m = await StuffApi.singleton<Material>(entry.materialPath);
      constituents.push({ material: m, fraction: entry.fraction });
    }
  }
  for (const c of constituents) {
    const metal = c.material.hasTag('metal');
    // ⭐ A material with a melting point and no `metal` tag — glass, wax —
    // does not shatter into dross: breaking is not melting, and it pays
    // its entropy elsewhere (glass goes one step greener, D9). It comes
    // back as a re-meltable Casting at its FULL mass, remembering the
    // piece's minor constituents (its iron history) so a re-melt cannot
    // launder a tinted lump clear.
    const meltable =
      !metal &&
      MixinApi.hasFusion(c.material) &&
      c.material.getMeltingPoint().rawValue() > 0;
    const branchRate = meltable ? 1.0 : rate;
    const yieldKg = pieceKg * c.fraction * branchRate;
    if (yieldKg < SALVAGE_DUST_FLOOR_KG) continue; // dust — lost
    if (metal || meltable) {
      const cast = await StuffApi.clone<Stuff>(lumpTemplateFor(c.material), undefined, {
        madeFrom: item,
      });
      const lump = cast as unknown as Stuff & {
        setShortDescription(s: string): void;
        setKeywords(k: string[]): void;
        setMaterial(m: Material): void;
        setMass(q: Quantity<'kg'>): void;
      };
      lump.setShortDescription(`salvaged lump of ${c.material.getName()}`);
      lump.setKeywords(['lump', 'salvaged', ...c.material.getName().split(/\s+/)]);
      lump.setMaterial(c.material);
      lump.setMass(Quantity.of(yieldKg, 'kg'));
      // The instance's alloying is the piece's, not the constituent
      // material's — glass authors an empty composition, so the whole
      // item is one constituent and this carries its iron forward.
      if (meltable && MixinApi.isComposition(item) && MixinApi.isComposition(cast)) {
        cast.setMakeup(item.getMakeup());
      }
      meltOutputs.push(cast);
      meltRecoveredKg += yieldKg;
      maxRateUsed = Math.max(maxRateUsed, branchRate);
    } else {
      // Scrap: quantity by mass, floor-rounded to whole units (rounding
      // up would counterfeit matter).
      const units = Math.floor(yieldKg / Scrap.UNIT_KG);
      if (units < 1) continue; // sub-unit — dust
      const scrap = await StuffApi.clone<Stuff>(SCRAP_TEMPLATE, undefined, {
        madeFrom: item,
      });
      const s = scrap as unknown as Stuff & {
        setShortDescription(s: string): void;
        setKeywords(k: string[]): void;
        setMaterial(m: Material): void;
        setMass(q: Quantity<'kg'>): void;
        setQuantity(n: number): void;
      };
      s.setShortDescription(`heap of ${c.material.getName()} scrap`);
      s.setKeywords(['scrap', 'heap', ...c.material.getName().split(/\s+/)]);
      s.setMaterial(c.material);
      s.setMass(Quantity.of(Scrap.UNIT_KG, 'kg'));
      s.setQuantity(units);
      meltOutputs.push(scrap);
      meltRecoveredKg += units * Scrap.UNIT_KG;
      maxRateUsed = Math.max(maxRateUsed, branchRate);
    }
  }

  }

  // Conservation ceiling: the melted mass × the BEST rate any of its
  // produced constituents earns — a meltable non-metal comes back WHOLE
  // (rate 1.0), everything else at the lossy salvage rate (D7). Bounding
  // on the mass (not on Σ fraction × rate) is what still catches a rigged
  // composition whose fractions sum past 1 — minting matter.
  if (meltRecoveredKg > meltKg * maxRateUsed + EPS) {
    throw new Error(
      `CraftingLogic: conservation breach — salvage recovered ` +
        `${meltRecoveredKg} kg from ${meltKg} kg (ceiling ` +
        `${meltKg * maxRateUsed} kg at rate ${maxRateUsed}; salvage rate ` +
        `${rate}, meltable non-metals whole)`,
    );
  }
  outputs.push(...meltOutputs);
  recoveredKg += meltRecoveredKg;

  StuffApi.destruct(item); // provenance, grade, chattel die with the form
  for (const out of outputs) await landOutput(out, maker, req.landing ?? 'here');
  return {
    ok: true,
    outputs,
    recoveredKg,
    ...(recoveredParts ? { recoveredParts } : {}),
  };
}

// ────────────────────────────────────────────────────────────────────────
// ⭐⭐ Assembly — the joint reads the three verbs share (assembly D4–D6)
// ────────────────────────────────────────────────────────────────────────

/** How much of a joint's recovery a hand of each band gets back. Grain. */
const RECOVERY_BY_BAND: Record<CompetenceBandName, number> = {
  untrained: 0.5,
  novice: 0.7,
  competent: 0.85,
  proficient: 0.95,
  expert: 1.05,
};

/**
 * A row's `extends:` parents, nearest first (the row itself excluded) —
 * what it IS as well as what it is called. Bounded by the template chain
 * cap; an unknown row has no lineage.
 */
async function rowLineage(path: string): Promise<string[]> {
  const out: string[] = [];
  let cursor = path;
  for (let i = 0; cursor && i < 32; i++) {
    const tpl = await Template.findByPath(cursor);
    const parent = tpl?.extends;
    if (!parent || out.includes(parent)) break;
    out.push(parent);
    cursor = parent;
  }
  return out;
}

/**
 * The part in reach that renews `whole`'s line named `word` (ceramics W5):
 * held first, then the room — the line's own row, or a row that `extends:`
 * it. Returns the part, or the line's member noun when nothing in reach is
 * one (for the refusal). Row lineage, never a list of substitutes.
 */
async function partInReachFor(
  whole: Stuff & Assembled,
  word: string,
  location: Stuff,
  maker: Stuff,
): Promise<Stuff | string> {
  whole.ensureParts();
  // By the one rule (naming overhaul D-C4) — the plural comes with it.
  const named = GrammarApi.nameAmong(word, whole.getParts().map((l) => ({ value: l, keywords: [l.part.toLowerCase()], title: l.part })));
  const line = named.kind === 'one' ? named.one : named.kind === 'tie' ? named.tie[0]! : null;
  if (!line) return word.trim();
  const pool: Stuff[] = [...carriedToHand(maker).near];
  if (MixinApi.isContainer(location)) pool.push(...(location.getContents() as Stuff[]));
  for (const s of pool) {
    if (s === whole || s === maker || !MixinApi.isTangible(s)) continue;
    const tpl = s.getTemplatePath() ?? '';
    if (tpl === '') continue;
    if (tpl === line.template || (line.template && (await rowLineage(tpl)).includes(line.template))) {
      return s;
    }
  }
  const row = line.template ? await Template.findByPath(line.template) : null;
  const noun = (row?.data as { shortDescription?: unknown } | undefined)?.shortDescription;
  return typeof noun === 'string' && noun !== '' ? noun : line.part;
}

/** The joint that joins green clay with slip (ceramics W4). */
const SLIP_JOINT = '/platform/joints/slip';

/**
 * Why a piece cannot take a slip joint now, or `null` when it can: it must
 * be green clay at leather-hard (`Greenware.canJoin`).
 */
function leatherHardRefusal(piece: Stuff): string | null {
  if (!MixinApi.isGreenware(piece)) return 'fired';
  if (!piece.isGreen()) return 'fired';
  if (piece.getRuin() !== null) return 'ruined';
  if (piece.canJoin()) return null;
  return piece.greenState() === 'plastic' ? 'too-soft' : 'too-dry';
}

/** Game-seconds now, or 0 before a clock runs. */
function nowGameS(): number {
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) return 0;
  return WorldClockApi.getNow().rawValue();
}


/** The person's band in a Discipline (the floor for an unadvancing body). */
async function bandIn(who: Stuff, discipline: string): Promise<CompetenceBandName> {
  return MixinApi.isAdvancing(who)
    ? await who.competenceBandFor(discipline)
    : CompetenceBand.FLOOR;
}

/**
 * Can `who` make (or re-make) this joint here — its instrument in reach and
 * its band reached? `null` when they can; otherwise the refusal.
 */
async function jointGate(
  who: Stuff,
  joint: JointDescriptor,
  tools: (Stuff & Tooled)[],
): Promise<{ reason: 'missing-tool' | 'not-skilled'; detail: string } | null> {
  if (joint.instrument && !tools.some((t) => t.hasCapability(joint.instrument))) {
    return { reason: 'missing-tool', detail: joint.instrument };
  }
  if (joint.competence) {
    const band = await bandIn(who, joint.competence.discipline);
    if (!CompetenceBand.atOrAbove(band, joint.competence.band)) {
      return {
        reason: 'not-skilled',
        detail: `${joint.label} work wants ${joint.competence.band} ${joint.competence.discipline}`,
      };
    }
  }
  return null;
}

/** What a competent hand gets back of a glue line steamed apart. */
const GLUE_STEAMED_RECOVERY = 0.8;

/** Does `glue` let go of `whole` as it stands — hot enough and wet enough? */
function glueLetsGo(whole: Stuff, glue: string): boolean {
  const glueMat = MaterialApi.materials().peek(glue);
  const a = glueMat && MixinApi.hasCoating(glueMat) ? glueMat.getAdhesive() : null;
  if (a === null || a.reversible === 'never') return false;
  const hot = a.reversible.heatK === undefined ||
    (MixinApi.isThermal(whole) && whole.getTemperature().rawValue() >= a.reversible.heatK);
  const wet = !a.reversible.steam || (MixinApi.isWet(whole) && whole.getWetness() >= 0.5);
  return hot && wet;
}

/** Litres of glue one glued joint takes (`crafting.glueLitresPerJoint`, a cupful). */
function glueLitresPerJoint(): number {
  try {
    const n = Number.parseFloat(AppApi.setting(AppSettingKeys.craftingGlueLitresPerJoint) ?? '');
    return Number.isFinite(n) && n > 0 ? n : 0.02;
  } catch {
    return 0.02;
  }
}

/**
 * An open vessel of GLUE in reach holding at least `litres` — the maker's
 * hands first, then the room (paint D11). A glue is a material with an
 * `adhesive` block, held liquid (a cold animal glue has set to a cake and
 * must be warmed first).
 */
function glueInReach(
  location: Stuff,
  maker: Stuff,
  litres: number,
): { vessel: Stuff & Bulkable; material: string } | null {
  const pool: Stuff[] = [
    ...carriedToHand(maker).near,
    ...(MixinApi.isContainer(location) ? location.getContents() : []),
  ];
  for (const v of pool) {
    if (!MixinApi.isBulkable(v) || !v.hasInteriorBulk()) continue;
    if (MixinApi.isSealable(v) && !v.isOpen()) continue;
    const m = v.getBulkMaterial('interior');
    if (m === null || !MixinApi.hasCoating(m) || m.getAdhesive() === null) continue;
    if (v.getBulkAmount('interior').rawValue() + 1e-9 < litres) continue;
    return { vessel: v, material: m.getTemplatePath() ?? '' };
  }
  return null;
}

/** The joints a line sits in (as a member or as the fastener). */
function jointsOf(host: Assembled, part: string): JointState[] {
  return host.getJoints().filter((j) => j.members.includes(part) || j.fastener === part);
}

/** The plural-aware noun of a line. */
function lineNoun(l: PartLine, n: number): string {
  if (n === 1) return l.part;
  return l.plural && l.plural.length > 0 ? l.plural : `${l.part}s`;
}

/**
 * ⭐⭐ Fit (assembly D5). The raise arm is an ordinary craft — its mint keeps
 * the parts' identity — after every joint the kind's bill names has been
 * gated. The replace arm amends one line of a whole.
 */
async function fitImpl(req: FitRequest): Promise<FitOutcome> {
  const maker = (ExecutionContextApi.getActingAuthor() ?? null) as Stuff | null;
  if (!maker || !MixinApi.isContainable(maker)) return { ok: false, reason: 'no-maker' };
  const location = maker.getContainer();
  if (!location) return { ok: false, reason: 'insufficient-input', detail: 'no-location' };
  const { tools } = await gatherMatter(location, maker);

  if (req.recipeRef && !req.whole) {
    const catalogue = await requireCatalogue();
    const recipe =
      catalogue.findByKeyword(req.recipeRef) ?? catalogue.getRecipe(req.recipeRef);
    if (!recipe) return { ok: false, reason: 'no-recipe', detail: req.recipeRef };
    // Gate every joint the made thing will carry, before anything is spent.
    const tpl = await Template.findByPath(recipe.getOutputTemplate());
    const bill = (tpl?.data as { bill?: { joints?: { method?: string }[] } } | undefined)?.bill;
    // ⭐ `fit` RAISES things made of parts — it is not a general make verb.
    // A recipe whose output has no bill is somebody else's act (`forge`,
    // `carve`, `rive`), and the refusal says so rather than quietly
    // running a transformation under the wrong verb (assembly D5).
    if (!bill) return { ok: false, reason: 'no-line', detail: 'not-raised-from-parts' };
    let gluedJoints = 0;
    for (const j of bill?.joints ?? []) {
      const row = j.method ? await CraftingApi.joints().ensure(j.method) : null;
      if (!row) continue;
      const gate = await jointGate(maker, row, tools);
      if (gate) return { ok: false, reason: gate.reason, detail: gate.detail };
      if (row.takes === 'glue') gluedJoints += 1;
    }
    // ⭐ A glued joint TAKES glue (paint D11): an open vessel of it in
    // reach, enough for every glue line the thing will carry — checked
    // before anything is spent, drawn once the thing is made.
    const glueLitres = gluedJoints * glueLitresPerJoint();
    const glue = gluedJoints > 0 ? glueInReach(location, maker, glueLitres) : null;
    if (gluedJoints > 0 && glue === null) {
      return { ok: false, reason: 'insufficient-input', detail: 'glue' };
    }
    const made = await craftImpl({ recipeRef: recipe.getRecipeId(), makerMode: 'self' });
    if (!made.ok) return made;
    if (glue !== null && made.output !== null && MixinApi.isAssembled(made.output)) {
      const have = glue.vessel.getBulkAmount('interior').rawValue();
      glue.vessel.setBulkAmount('interior', Quantity.of(Math.max(0, have - glueLitres), 'L'));
      made.output.glueJoints(glue.material);
    }
    return {
      ok: true,
      arm: 'raise',
      output: made.output,
      grade: made.grade,
      recipeId: made.recipeId,
    };
  }

  const whole = req.whole ?? null;
  // ⭐ (ceramics W5) A LINE named instead of a part — `fit lining to
  // furnace`: the part is whatever in reach is that line's kind of thing.
  let byLine: Stuff | null = null;
  if (!req.part && whole && req.line && MixinApi.isAssembled(whole) && !whole.isOnePiece()) {
    const found = await partInReachFor(whole, req.line, location, maker);
    if (typeof found === 'string') {
      return { ok: false, reason: 'insufficient-input', detail: `line:${found}` };
    }
    byLine = found;
  }
  const part = req.part ?? byLine;
  if (!whole || !part) return { ok: false, reason: 'insufficient-input', detail: 'nothing-to-fit' };
  if (!MixinApi.isAssembled(whole)) {
    return { ok: false, reason: 'no-line', detail: 'not-an-assembly' };
  }
  // ⭐ The mixin's own answer (repair D4): a thing with no bill is ONE
  // piece, and there is no line in it to fit anything to.
  if (whole.isOnePiece()) return { ok: false, reason: 'no-line', detail: 'one-piece' };
  whole.ensureParts();
  const tplPath = part.getTemplatePath() ?? '';
  // ⭐ A part fits a line when it is the same KIND of thing: the same row,
  // a row that `extends:` the line's (a quartered board IS a board), or
  // the line's row extending the part's — or it answers to the part's
  // name. Row lineage, never a list of substitutes.
  const partLineage = await rowLineage(tplPath);
  const lineLineage = new Map<string, string[]>();
  for (const l of whole.getParts()) {
    if (l.template && !lineLineage.has(l.template)) {
      lineLineage.set(l.template, await rowLineage(l.template));
    }
  }
  const fits = (l: PartLine): boolean =>
    l.template === tplPath ||
    (!!l.template && partLineage.includes(l.template)) ||
    (!!tplPath && (lineLineage.get(l.template) ?? []).includes(tplPath)) ||
    (MixinApi.isPerceptible(part) && part.hasKeyword(l.part));
  const candidates = whole.getParts().filter(fits);
  if (candidates.length === 0) {
    return {
      ok: false,
      reason: 'no-line',
      detail: GrammarApi.joinList(whole.getParts().map((l) => l.part)),
    };
  }
  // The line that needs it most: a failed member first, then the most worn.
  candidates.sort((a, b) => b.failed - a.failed || a.condition - b.condition);
  const line = candidates[0]!;
  // ⭐⭐ (ceramics D27) INTERCHANGEABLE: a part cast from an impression of
  // this line's very kind is the same shape as the one it replaces, so it
  // drops into the old joint — no instrument, no band, no joint re-made.
  // Derived from the cast's provenance; no authored flag.
  const castKind = MixinApi.isCrafted(part) ? (part.getCastFrom()?.kindPath ?? '') : '';
  const interchangeable = castKind !== '' && castKind === line.template;
  for (const j of interchangeable ? [] : jointsOf(whole, line.part)) {
    const row = await CraftingApi.joints().ensure(j.method);
    if (!row) continue;
    const gate = await jointGate(maker, row, tools);
    if (gate) return { ok: false, reason: gate.reason, detail: gate.detail };
  }
  // ⭐ (ceramics W4) A SLIP joint joins green clay to green clay, and only
  // at leather-hard — both sides. A much wetter part shrinks more than its
  // body as they dry, and the join cracks.
  const slipped = !interchangeable && jointsOf(whole, line.part).some((j) => j.method === SLIP_JOINT);
  let slipMismatch = false;
  if (slipped) {
    for (const piece of [whole, part]) {
      const refused = leatherHardRefusal(piece);
      if (refused) return { ok: false, reason: 'not-leather-hard', detail: refused };
    }
    if (MixinApi.isMoist(whole) && MixinApi.isMoist(part)) {
      slipMismatch =
        Math.abs(whole.dryness() - part.dryness()) >
        dial(AppSettingKeys.greenJoinMismatch, 0.25);
    }
  }

  const stack = MixinApi.isStackable(part);
  const have = stack ? part.getQuantity() : 1;
  const k = Math.min(have, line.failed > 0 ? line.failed : 1, line.count);
  // ⭐ The whole has its own say (water-supply D10), after the joints'
  // gates and before anything is spent.
  const veto = await whole.canTakeMembers(line.part, k, maker);
  if (!veto.ok) return { ok: false, reason: 'refused-by-whole', detail: veto.reason };
  // ⭐ A SOUND member swapped out comes back to hand — a haft you are
  // replacing because you want a better one is still a haft. A failed one
  // (split, sprung) is not worth minting: it is the irreversible branch's.
  let returned: Stuff | null = null;
  if (line.count === 1 && line.failed === 0) {
    returned = await mintMember(line, 1, whole);
  }
  const material = MixinApi.isTangible(part) ? (part.getMaterial()?.getTemplatePath() ?? '') : '';
  const grade = MixinApi.isGraded(part) ? part.getGrade().getBand() : ('fair' as GradeBand);
  const form = MixinApi.isConstructed(part) ? part.getConstructionForm() : '';
  const green = MixinApi.isSeasoning(part) && part.isGreen();
  const cupped = MixinApi.isSeasoning(part) && part.isCupped();
  const nested =
    MixinApi.isAssembled(part) && !part.isOnePiece()
      ? { parts: part.getParts(), joints: part.getJoints() }
      : null;
  // ⭐ The part's own state rides in (repair D2): a worn haft fitted is a
  // worn haft in the whole, a honed head keeps its edge, a named blade
  // keeps its name. Never forced sound.
  const carried = carriedState(part);
  const partCondition = MixinApi.isDurable(part) ? part.getWearCondition() : undefined;
  const makerId = maker.getIdentityPath() ?? '';
  await consumeItemInputs([
    {
      stuff: part,
      count: k,
      stack,
      grade: Grade.of(grade),
      material: (MixinApi.isTangible(part) ? part.getMaterial() : null) as Material,
    },
  ]);
  whole.replaceMembers(line.part, k, {
    material,
    grade,
    ...(form ? { form } : {}),
    ...(green ? { green } : {}),
    ...(cupped ? { cupped } : {}),
    maker: makerId,
    ...(nested ? nested : {}),
    ...(partCondition !== undefined ? { condition: partCondition } : {}),
    ...carried,
  });
  // ⭐ (ceramics D29) A joint that names its trade credits it: relining a
  // furnace with dry-laid firebrick is MASONRY practice.
  if (MixinApi.isAdvancing(maker) && !interchangeable) {
    const credited = new Set<string>();
    for (const j of jointsOf(whole, line.part)) {
      const row = await CraftingApi.joints().ensure(j.method);
      // ⭐ The joint's own row names what making it exercises (tropes D9).
      const exercise = Exercise.from(j.method, {
        discipline: row?.competence?.discipline,
        difficulty: row?.difficulty,
      });
      const d = exercise?.lines[0]?.discipline ?? '';
      if (!exercise || credited.has(d)) continue;
      credited.add(d);
      await maker.recordExercise(exercise, { outcome: 'success' });
    }
  }
  // ⭐ The mismatched slip join: a crack that opens where the two meet as
  // they dry — a drying crack (`check`) on the whole, seen.
  if (slipMismatch && MixinApi.isIntegrity(whole)) {
    whole.addFlaw('check', true, nowGameS());
  }
  await whole.afterMembersFitted(maker);
  // The whole is as good as its worst line (weakest link).
  if (MixinApi.isGraded(whole)) {
    const worst = whole
      .getParts()
      .reduce((g, l) => g.min(Grade.of(l.grade)), Grade.of(whole.getParts()[0]!.grade));
    whole.setGrade(worst);
  }
  if (returned && MixinApi.isContainable(returned) && MixinApi.isContainer(maker)) {
    ContainmentApi.move(returned, maker);
  }
  try {
    await PersistableApi.captureHostOf(whole);
  } catch (err) {
    console.warn('CraftingLogic: fit capture failed:', err);
  }
  return {
    ok: true,
    arm: 'replace',
    whole,
    part: line.part,
    replaced: k,
    returned,
    ...(interchangeable ? { interchangeable: true } : {}),
  };
}

/**
 * Mint `n` members of a line back into the world — the line's own row,
 * carrying the line's material, grade, form, wear and nested record. A
 * stackable row comes back as one stack; anything else as `n` things.
 */
async function mintMember(
  line: PartLine,
  n: number,
  from: Stuff,
  gradeDown = false,
): Promise<Stuff | null> {
  if (n <= 0 || !line.template) return null;
  let out: Stuff;
  try {
    // A member taken out of a whole is the whole's owner's.
    out = await StuffApi.clone<Stuff>(line.template, undefined, { madeFrom: from });
  } catch (err) {
    console.warn(`CraftingLogic: cannot mint a '${line.part}' from '${line.template}':`, err);
    return null;
  }
  const m = line.material ? MaterialApi.materials().peek(line.material) : null;
  if (m && MixinApi.isTangible(out)) out.setMaterial(m);
  if (MixinApi.isGraded(out)) {
    let g = Grade.of(line.grade);
    if (gradeDown) g = Grade.fromOrdinal(g.getOrdinal() - 1);
    out.setGrade(g);
  }
  if (MixinApi.isDurable(out)) out.setCondition(line.condition);
  if (line.form && MixinApi.isConstructed(out)) await out.setConstructionForm(line.form);
  if (line.parts && MixinApi.isAssembled(out)) out.recordAssembly(line.parts, line.joints ?? []);
  // ⭐ …and what the line carried goes out with the part (repair D2): a
  // worn part removed is still worn, a keen edge still keen, a named blade
  // still named, its mends still its own. Only a count-1 line is one part.
  if (line.count === 1) {
    if (line.keenness !== undefined && MixinApi.isKeen(out)) out.setKeenness(line.keenness);
    if (line.mends && MixinApi.isDurable(out)) {
      for (const m of line.mends) out.recordMend(m);
    }
    if (line.name && MixinApi.isNamed(out)) out.setName(line.name);
    // The setter returns the recipe catalogue's load (documents D7) — await it.
    if (MixinApi.isCrafted(out) && line.recipe) await out.setRecipe(line.recipe);
    if (line.castDiscipline && MixinApi.isCrafted(out)) {
      out.setCastFrom({ kindPath: '', takenFromIdentity: '', takenAtS: 0, discipline: line.castDiscipline });
    }
  }
  if (MixinApi.isStackable(out)) out.setQuantity(n);
  return out;
}

/**
 * ⭐ What a loose part carries into a line (repair D2) — its edge, its
 * name, its mends, and the recipe and mould that made it. The
 * same fields `mintMember` writes back out, read off the part's own
 * mixins; absent ones are left absent.
 */
function carriedState(part: Stuff): Partial<PartLine> {
  const out: Partial<PartLine> = {};
  if (MixinApi.isKeen(part) && !(MixinApi.isAssembled(part) && part.edgedLines().length > 0)) {
    const k = part.getKeenness();
    if (k < 1) out.keenness = k;
  }
  // A loose part's own `Named` name. A part of parts keeps its name on
  // its own named line, which rides in with `parts`.
  if (MixinApi.isNamed(part) && !(MixinApi.isAssembled(part) && !part.isOnePiece())) {
    const name = part.getName();
    if (name) out.name = name;
  }
  if (MixinApi.isDurable(part)) {
    const mends = part.getMends();
    if (mends.length > 0) out.mends = mends;
  }
  if (MixinApi.isCrafted(part)) {
    const recipe = part.getRecipe();
    if (recipe) out.recipe = recipe;
  }
  const cast = MixinApi.isCrafted(part) ? (part.getCastFrom()?.discipline ?? '') : '';
  if (cast) out.castDiscipline = cast;
  return out;
}

/**
 * ⭐⭐ The trade a line is mended under (repair D1) — derived, in three
 * reads, all load-on-use: the recipe that made the member, else the recipe
 * that makes its row (a found thing, a stocked pick), else the trade of
 * the mould it was cast in. `''` when nothing can be known — a found
 * stone, a part no recipe makes — and such a line is mended as if by a
 * competent hand, since nothing better or worse can be known about it.
 */
function disciplineOf(
  line: Pick<PartLine, 'recipe' | 'template' | 'castDiscipline'>,
  catalogue: RecipeCatalogue,
): string {
  const made = line.recipe ? catalogue.getRecipe(line.recipe) : null;
  if (made?.getDiscipline()) return made.getDiscipline();
  const byRow = line.template ? catalogue.recipeFor(line.template) : null;
  if (byRow?.getDiscipline()) return byRow.getDiscipline();
  return line.castDiscipline ?? '';
}

/**
 * ⭐⭐ Salvage's REVERSIBLE branch (assembly D6): an assembly taken apart BY
 * ITS JOINTS. Each sound member of a line comes back whole at the joint's
 * recovery × the salvager's hand; fasteners mostly do not survive; a
 * `never` joint sends its members down the irreversible branch, and so does
 * every failed member. Returns null when the thing is not an assembly with
 * joints — the melt-down is the whole answer then.
 */
async function salvageByJoints(
  item: Stuff & Assembled & Durable,
  maker: Stuff,
): Promise<{
  outputs: Stuff[];
  recoveredKg: number;
  recoveredParts: { part: string; count: number; of: number }[];
  /** What did NOT come back, as each part's share of the remainder by
   * mass, in that part's own material — the melt-down's input. */
  remnants: { material: Material | null; share: number }[];
} | null> {
  if (item.getParts().length === 0) return null;
  item.ensureParts();
  const joints = item.getJoints();
  if (joints.length === 0) return null;
  const outputs: Stuff[] = [];
  const recoveredParts: { part: string; count: number; of: number }[] = [];
  const lost: { material: Material | null; kg: number }[] = [];
  let recoveredKg = 0;
  for (const line of item.getParts()) {
    const sound = line.count - line.failed;
    const mine = jointsOf(item, line.part);
    let rec = mine.length === 0 ? 0 : 1;
    let factor = 1;
    for (const j of mine) {
      const row = await CraftingApi.joints().ensure(j.method);
      // ⭐ A glue line comes apart as its GLUE does (paint D11): an animal
      // glue softens hot and wet — steam it and it lets go; casein, a
      // resin, a rubber cement never come apart.
      if (row && j.glue) {
        if (!glueLetsGo(item, j.glue)) {
          rec = 0;
          break;
        }
        rec = Math.min(rec, GLUE_STEAMED_RECOVERY);
        continue;
      }
      if (!row || row.reversible === 'never') {
        rec = 0;
        break;
      }
      const isFastener = j.fastener === line.part || line.role === 'fastener';
      rec = Math.min(rec, isFastener ? row.fastenerRecovery : row.structuralRecovery);
      if (row.competence) {
        factor = Math.min(
          factor,
          RECOVERY_BY_BAND[await bandIn(maker, row.competence.discipline)],
        );
      }
    }
    const back = Math.max(0, Math.min(sound, Math.round(sound * rec * factor)));
    recoveredParts.push({ part: line.part, count: back, of: line.count });
    // The members that did not come back (failed, or lost to the joint),
    // weighed by the row's own unit mass — the melt-down's share.
    if (line.count - back > 0) {
      const tpl = line.template ? await Template.findByPath(line.template) : null;
      const unit = Number((tpl?.data as { mass?: unknown } | undefined)?.mass);
      lost.push({
        material: line.material
          ? (MaterialApi.materials().peek(line.material) ?? null)
          : null,
        kg: (Number.isFinite(unit) && unit > 0 ? unit : 1) * (line.count - back),
      });
    }
    if (back === 0) continue;
    // ⭐ Knocked apart is not as good as made: a member taken out of a set
    // by a hand short of the joint's craft comes back one band worse.
    const minted = await mintMember(line, back, item, factor < 1);
    if (!minted) continue;
    outputs.push(minted);
    if (MixinApi.isTangible(minted)) {
      const unit = minted.getMass().rawValue();
      recoveredKg += MixinApi.isStackable(minted) ? unit * minted.getQuantity() : unit;
    }
    // A non-stackable row with more than one member back: the rest.
    if (!MixinApi.isStackable(minted)) {
      for (let i = 1; i < back; i++) {
        const more = await mintMember(line, 1, item, factor < 1);
        if (!more) continue;
        outputs.push(more);
        if (MixinApi.isTangible(more)) recoveredKg += more.getMass().rawValue();
      }
    }
  }
  const total = lost.reduce((a, b) => a + b.kg, 0);
  const remnants = total > 0 ? lost.map((l) => ({ material: l.material, share: l.kg / total })) : [];
  return { outputs, recoveredKg, recoveredParts, remnants };
}

async function lookupImpl(ref: string): Promise<RecipeView | null> {
  const catalogue = await requireCatalogue();
  const recipe = catalogue.findByKeyword(ref) ?? catalogue.getRecipe(ref);
  if (!recipe) return null;
  const trade = recipe.getDiscipline();
  if (!trade) return toView(recipe);
  const disciplines = await StuffApi.singleton<DisciplineCatalogue>(TemplatePaths.disciplineCatalogue);
  return toView(recipe, disciplines.getDiscipline(trade)?.verb);
}

async function offeredImpl(menu: Stuff): Promise<RecipeView[]> {
  const catalogue = await requireCatalogue();
  const paths = menu instanceof CommerceMenu ? menu.getOfferedRecipeIds() : [];
  const out: RecipeView[] = [];
  for (const path of paths) {
    const recipe = catalogue.getRecipeAt(path);
    // ⚠ A menu citing a path no pack ships is caught by `lint:census` (g)
    // before merge; at runtime it is skipped loudly, never silently.
    if (!recipe) {
      console.warn(`CraftingLogic: menu ${menu.getTemplatePath()} offers '${path}', which is no recipe`);
      continue;
    }
    out.push(toView(recipe));
  }
  return out;
}

/**
 * CraftingLogic — the hot-reloadable logic singleton behind
 * {@link CraftingApi}.
 *
 * Lives at `/platform/idea/api/crafting` (a stateless `Stuff` singleton, no backing
 * `Template`); `CraftingApi`'s statics forward here via
 * `StuffApi.singletonSync`. All craft-resolve logic lives in module-private
 * functions (the `RegardLogic` precedent), so there are no intra-singleton
 * `this.x()` calls to trip the gate. Each public method carries the
 * `FromModule` gate.
 *
 * @internal
 */
@Unshadowable
export class CraftingLogic extends ApiLogic {
  /** See {@link CraftingApi.craft}. */
  @CallSecurity(CraftingApiCallers)
  public async craft(request: CraftRequest): Promise<CraftOutcome> {
    return craftImpl(request);
  }

  /** See {@link CraftingApi.mintFromBuild}. */
  @CallSecurity(CraftingApiCallers)
  public async mintFromBuild(request: BuildMintRequest): Promise<CraftOutcome> {
    return mintFromBuildImpl(request);
  }

  /** See {@link CraftingApi.season}. */
  @CallSecurity(CraftingApiCallers)
  public async season(request: SeasonRequest): Promise<SeasonOutcome> {
    return seasonImpl(request);
  }

  /** See {@link CraftingApi.repair}. */
  @CallSecurity(CraftingApiCallers)
  public async repair(request: RepairRequest): Promise<RepairOutcome> {
    return repairImpl(request);
  }

  /** See {@link CraftingApi.unitMassOf}. */
  @CallSecurity(CraftingApiCallers)
  public async unitMassOf(template: string, fallbackKg: number): Promise<number> {
    return unitMassOf(template, fallbackKg);
  }

  /** See {@link CraftingApi.fulfillingHand}. */
  @CallSecurity(CraftingApiCallers)
  public async fulfillingHand(
    giver: Stuff,
    offer: Pick<PricedOffer, 'house'>,
    discipline?: string,
  ): Promise<Stuff | null> {
    return fulfillingHandImpl(giver, offer, discipline);
  }

  /** See {@link CraftingApi.wash}. */
  @CallSecurity(CraftingApiCallers)
  public wash(request: WashRequest): WashResult[] {
    const items = request.items.filter((t) => !t.isDestroyed() && MixinApi.isSoilable(t));
    const spec = { ...request.spec, coWashed: items };
    const out: WashResult[] = [];
    for (const item of items) {
      if (!MixinApi.isSoilable(item)) continue;
      out.push({ item, outcome: item.washSite(spec, '') });
    }
    new CleanserUse(request.spec.cleansers).spend(out.length);
    return out;
  }

  /** See {@link CraftingApi.diagnose}. */
  @CallSecurity(CraftingApiCallers)
  public async diagnose(request: DiagnoseRequest): Promise<DiagnoseOutcome> {
    return diagnoseImpl(request);
  }

  /** See {@link CraftingApi.salvage}. */
  @CallSecurity(CraftingApiCallers)
  public async salvage(request: SalvageRequest): Promise<SalvageOutcome> {
    return salvageImpl(request);
  }

  /** See {@link CraftingApi.fit}. */
  @CallSecurity(CraftingApiCallers)
  public async fit(request: FitRequest): Promise<FitOutcome> {
    return fitImpl(request);
  }

  /** See {@link CraftingApi.lookupRecipe}. */
  @CallSecurity(CraftingApiCallers)
  public async lookupRecipe(ref: string): Promise<RecipeView | null> {
    return lookupImpl(ref);
  }

  /** See {@link CraftingApi.offeredRecipes}. */
  @CallSecurity(CraftingApiCallers)
  public async offeredRecipes(menu: Stuff): Promise<RecipeView[]> {
    return offeredImpl(menu);
  }

  /** See {@link CraftingApi.recipeTaking}. */
  @CallSecurity(CraftingApiCallers)
  public async recipeTaking(
    capability: string,
    thing: Stuff,
  ): Promise<RecipeView | null> {
    const material = MixinApi.isTangible(thing) ? thing.getMaterial() : null;
    if (material === null) return null;
    const catalogue = await requireCatalogue();
    const offered = new Ingredient(thing, material, null, catalogue.wordsMaking(material.getTemplatePath() ?? ''));
    for (const recipe of catalogue.allRecipes()) {
      if (capability === '' ? !steeps(recipe) : !recipe.getToolCapabilities().includes(capability)) continue;
      const items = recipe.getInputSlots().filter((sl) => sl.kind === 'item');
      if (items.length === 1 && items[0]!.answers(offered, [items[0]!.category])) return toView(recipe);
    }
    return null;
  }

  /** See {@link CraftingApi.canMake}. */
  @CallSecurity(CraftingApiCallers)
  public async canMake(recipeRef: string): Promise<boolean> {
    const catalogue = await requireCatalogue();
    const recipe =
      catalogue.findByKeyword(recipeRef) ?? catalogue.getRecipe(recipeRef);
    // ⚠ A ref that resolves to no recipe passes: it is a player's own `def`,
    // which they wrote, and gating what somebody authored on whether they
    // have done it would be a lock with no key.
    if (!recipe) return true;
    const actor = (ExecutionContextApi.getActingAuthor() ?? null) as Stuff | null;
    if (!actor) return false;
    return canMakeImpl(actor, recipe);
  }

  // ---------- what a blend IS, read back off the recipe ----------
  //
  // ⭐ The three doors onto `BlendIdentity`, which was a class of public
  // statics on a `lib/` value holder — callable and invisible. The bodies
  // stay there beside the module-private `recipeOf` walk they share; what
  // moves is the callable surface, and it lands on CRAFTING because the
  // answer is the recipe's. A blend has no Material of its own.

  /** See {@link CraftingApi.blendName}. */
  @CallSecurity(CraftingApiCallers)
  public blendName(
    payload: BulkPayload | null,
    material: Material | null,
  ): string {
    return BlendIdentity.nameOf(payload, material);
  }

  /** See {@link CraftingApi.blendAppearance}. */
  @CallSecurity(CraftingApiCallers)
  public blendAppearance(
    payload: BulkPayload | null,
    material: Material | null,
  ): string {
    return BlendIdentity.appearanceOf(payload, material);
  }

  /** See {@link CraftingApi.blendDiscipline}. */
  @CallSecurity(CraftingApiCallers)
  public blendDiscipline(payload: BulkPayload | null): string {
    return BlendIdentity.disciplineOf(payload);
  }
}

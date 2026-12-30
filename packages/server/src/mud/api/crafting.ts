/**
 * CraftingApi — the craft-resolve surface: the **force that mints
 * particles**, location-agnostic. Transforms input `Tangible` matter
 * (consumed) + reachable tools into a new stamped output `Thing`, cloned
 * from a recipe's output template. The primitive is `recipe + maker +
 * reachable tools/inputs → output`; there is no "venue" concept —
 * feasibility is emergent (is the matter reachable from the maker?).
 *
 * Crafting's spine, encoded here: conservation (inputs debited, output a new
 * stamped thing, nothing from nothing); quality is a verdict (an ordinal
 * {@link Grade}, never a number); provenance carries worth (a per-instance
 * maker's mark via {@link CraftedMixin}); skill = control through one seam
 * (v1 resolves at a fixed control level — no scatter/defects/extremes).
 *
 * **Maker is never passed.** A {@link CraftRequest} carries a `makerMode`
 * *enum*, not a principal. `CraftingLogic` derives the actual maker — the
 * command giver from the execution context (`'self'`, for `serve`/`mix`) or
 * the venue-free fulfilling bartender resolved from world state
 * (`'fulfilling-bartender'`, for `order`). A value off the wire is ignored.
 *
 * Thin forwarding shell: the logic lives in the hot-reloadable
 * {@link CraftingLogic} singleton at `/platform/idea/api/crafting`.
 */

import type { ApiNeed } from './security';
import type { Mml } from './mml';
import { TemplatePaths } from '../lib/paths';
import type { PricedOffer } from '../lib/commerce/PricedOffer';
import type { Stuff } from '../lib/stuff/Stuff';
import type { WashOutcome, WashSpec } from '../lib/cleanliness/Soilable';
import type { Grade } from '../lib/craft/Grade';
import type { BuildContribution, BuildMethod } from '../lib/craft/ManualBuild';
import type { BuildHeat } from '../lib/craft/Recipe';
import type { ActOutcome, ActRefusal } from '../lib/craft/ActPlan';
import type { AmountAsked } from '../lib/craft/Pinch';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { CraftingLogic } from '../platform/idea/api/CraftingLogic';
import JointCatalogue from '../platform/idea/catalogue/JointCatalogue';
import FormCatalogue from '../platform/idea/catalogue/FormCatalogue';
import PlaceSettingCatalogue from '../platform/idea/catalogue/PlaceSettingCatalogue';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { Recipe } from '../lib/craft/Recipe';
import type { DonenessBand } from '../lib/thermal/ThermalDose';
import type { BulkPayload } from '../lib/bulk/Bulkable';
import type Material from '../lib/material/Material';
import type RecipeCatalogue from '../platform/idea/catalogue/RecipeCatalogue';
import { DocumentNotResidentError } from '../lib/errors';

/**
 * How the output's maker is resolved — an enum, never a principal:
 * - `'self'` — the command giver (the maker themselves). Used by
 *   `serve` / `mix`.
 * - `'fulfilling-bartender'` — a present fulfilling holder (on shift, in a
 *   `fulfills` seat, where their house operates) in the
 *   giver's location, resolved from world state. Used by `order` (the giver
 *   is the patron).
 */
export type MakerMode = 'self' | 'fulfilling-bartender';

/**
 * ⭐⭐ **Where a minted output LANDS** — the Api places it, never the
 * controller. A good minted onto a floor and moved by nobody is invisible
 * to persistence: the room's estate slice skips a player's good whose
 * place was never written, and the overlay never finds it. So the mint
 * moves through `ContainmentApi.move` — which derives the title and the
 * custody and captures — in one place, and the seventh verb cannot forget.
 *
 * - `'hands'` — into the maker (the default for a tangible output);
 * - `'here'` — into the maker's container (salvage's default);
 * - `{ into }` — a named container (the baker's oven);
 * - `'none'` — leave it where it is (a vessel claimed from the pool is
 *   already on the bar; derived, never needed by hand).
 */
export type Landing = 'hands' | 'here' | { into: Stuff } | 'none';

/** One thing somebody named, and how much of it they said: `3 olives`. */
export interface NamedMatter {
  /** What they called it, without the count. */
  word: string;
  /** Everything that answers to it, any of which would do; empty when nothing does. */
  stuff: readonly Stuff[];
  asked?: AmountAsked;
}

/** The craft request. Carries no maker — only the `makerMode` enum. */
export interface CraftRequest {
  /** Where the output lands — see {@link Landing}. Default `'hands'` for a
   * tangible output; a claimed vessel is always `'none'`. */
  landing?: Landing;
  /** Recipe id or keyword. */
  recipeRef: string;
  makerMode: MakerMode;
  /** Optional `with <brand>` input choice — a keyword matched against present inputs. */
  brand?: string;
  /**
   * ⭐ What the cook named for the recipe's own choices (`cook pizza with
   * olives, mushrooms`), each name with everything in sight that answers to it,
   * and how many of them when they said (`3 olives`). Absent ⇒ the plain dish ({@link Recipe.choose}).
   */
  chosen?: readonly NamedMatter[];
  /**
   * ⭐ The fire the maker named (`cook stew on range`): the working is done at
   * that one, too hot or too cold as it may be. Absent ⇒ the one that suits.
   */
  fire?: Stuff;
  /**
   * ⭐ The kit the maker named (`… using skillet`), each name with everything
   * that answers to it. It is what the work is done with, wherever it does; the
   * rest is found as ever. A name that will do for none of it is refused.
   */
  kit?: readonly NamedMatter[];
  /**
   * ⭐ Refuse unless what is here would make this many of it, one after
   * another. Makes one. For a job that is no use half done: four shoes.
   */
  enoughFor?: number;
  /**
   * ⭐ A SUBTRACTIVE act (carving): the output is its row's own size and
   * the rest of the stock is shavings. Off, the output weighs what went
   * in (a forging conserves its bar). Without it a dowel carved from a
   * 6 kg board weighed 6 kg (the assembly browser walk).
   */
  subtractive?: boolean;
  /**
   * ⭐ **The item the act is performed ON**, already resolved by the
   * controller — preferred for any item slot it satisfies.
   *
   * A recipe-named craft (`cook stew`) picks its own inputs out of reach
   * and nobody minds which lime it took. An act performed on a *particular
   * thing* is different: `dry the cut I just salted` must not pick the
   * plain one off the table, or hurdles could not be stacked at all. A
   * preference, not a gate — a target that satisfies no slot simply
   * doesn't win one, and the ordinary pick runs.
   */
  target?: Stuff;
}

/**
 * `season <food> with <seasoning>, <seasoning>…` (food-and-drink D32): the food,
 * and each word the person used for a seasoning with everything in reach that
 * answers to it, and how much of it they said. Whoever does it is the one acting,
 * never passed.
 */
export interface SeasonRequest {
  food: Stuff;
  seasonings: readonly NamedMatter[];
}

/** What a seasoning came to, or the reason it did not; the reason's row has the words. */
export type SeasonOutcome =
  /** *a pinch* of *salt* and *three pinches* of *pepper*, to *the stew*. */
  | ActOutcome<{ added: readonly { amount: string; seasoning: string }[]; food: string }>
  | ActRefusal<'no-seasoning-named'>
  | ActRefusal<'seasoning-not-in-reach', { what: string }>
  | ActRefusal<'not-a-seasoning', { what: string }>
  | ActRefusal<'cannot-be-seasoned', { what: string }>;

/** Why a craft was infeasible (rendered diegetically by the controller). */
export type CraftDeclineReason =
  | 'no-recipe'
  | 'no-maker'
  | 'missing-tool'
  /** Kit the maker named, carried but shut away or packed (`detail` names the next command). */
  | 'tool-out-of-reach'
  | 'insufficient-input'
  | 'insufficient-heat'
  | 'no-glass'
  | 'no-output'
  /**
   * ⭐⭐ Somebody IS tending, and none of them knows this one. A different
   * answer from `no-maker`, and the difference is the whole mechanism: a
   * house offering what its staff cannot make is a standing vacancy, so the
   * refusal names who could have (`detail`).
   */
  | 'not-learned'
  /**
   * The house authored no rule for who among the able is called, so it
   * declines rather than quietly serving the first member. ⚠ A build-time
   * gate (`lint:menu-staff`) is what keeps a player from ever meeting this.
   */
  | 'no-call-policy'
  /**
   * Two houses operate this room and both have an able hand on shift, so
   * there is no one rule to apply. Declining beats routing the call to
   * whichever candidate the container happened to yield first.
   */
  | 'ambiguous-house'
  /** The cook's choices were refused ({@link CraftFailure.facts}; `Recipe.choose`). */
  | 'nothing-to-choose'
  | 'none-in-reach'
  | 'not-taken'
  | 'takes-fewer';

export interface CraftSuccess {
  ok: true;
  /** The new stamped output Thing — already LANDED (see {@link Landing}). */
  output: Stuff;
  /** Its derived quality grade. */
  grade: Grade;
  /**
   * The recipe this was made from — `''` for a generic (recipe-unmatched)
   * manual build. The knowledge ladder gates on it.
   */
  recipeId: string;
  /**
   * ⭐ True when this was the maker's FIRST making of the recipe — the act
   * that just taught it (the can-make deed was minted here). The verb says
   * so, and names the one-shot verb that now works. Absent/false otherwise
   * (made before, a generic build, or a maker with no ledger).
   */
  learned?: boolean;
  /**
   * The hand that made it — the called maker of a recipe craft (`order`'s
   * barista, a bartender), so the house can say who poured it. Absent from
   * a manual build, whose maker is the one holding the shaker.
   */
  maker?: Stuff;
}

export interface CraftFailure {
  ok: false;
  reason: CraftDeclineReason;
  /** Optional detail — the missing capability, the understocked category. */
  detail?: string;
  /** The facts its reason's ROW is worded with, for a reason that has one. */
  facts?: Record<string, string | number>;
}

/**
 * The outcome of a craft. A discriminated union (not a throw) so a
 * controller renders the diegetic decline cleanly. Programmatic-contract
 * violations (a conservation breach) still throw.
 */
export type CraftOutcome = CraftSuccess | CraftFailure;

/** A display view of a recipe (no behavior) for menu/order rendering. */
export interface RecipeView {
  recipeId: string;
  name: string;
  keywords: readonly string[];
  /** The command its trade makes it with in one go (`cook`, `bake`); `''` when its trade names none. */
  verb: string;
}

/**
 * The manual-build terminal-mint request. The shaker's accumulated
 * buffer is reverse-matched to a recipe (for the output material + grade
 * floor + recipe id) and the destination vessel is filled + stamped. The
 * maker is derived from execution context, never the wire (as with
 * {@link CraftRequest}); a buffer's inputs were already debited off the
 * bottles at pour-time, so the mint does not re-consume them — a
 * compounding vessel's `charge` is the one build the mint consumes.
 */
export interface BuildMintRequest {
  /**
   * The destination vessel for a bulk/edible mint — a Crafted + Bulkable
   * glass or dish. Absent for a smithing (workpiece) mint.
   */
  vessel?: Stuff;
  /**
   * The smithing workpiece (the heated, hammered stock — itself the
   * build buffer). A tangible mint consumes it: its Material + mass flow
   * onto the recipe's cloned output (or the generic worked lump).
   */
  workpiece?: Stuff;
  /**
   * ⭐ A compounding vessel whose physical CONTENTS are the build
   * (ceramics re-plan R1-D7) — the tub, the batch pot, the temper pit.
   * The charge is read as the record a shaker banks (the vessel's own
   * `chargeContributions()`), runs the one path, and is consumed by the
   * mint: its pieces destructed, its belly emptied. The vessel's
   * `productMaterial` names the product when it names one; otherwise the
   * matched recipe does, else the generic pot-luck — into the vessel.
   */
  charge?: Stuff;
  /**
   * ⭐ A thing laid in `vessel`'s liquid to steep (barley in the malting
   * floor's water): it and all of the liquid are the build. Consumed only when
   * a recipe makes something of the two; otherwise refused with nothing spent.
   */
  steep?: Stuff;
  /**
   * The accumulated build buffer (banked contributions). Ignored when
   * `charge` is given — the charge IS the build.
   */
  contributions?: BuildContribution[];
  /** The highest heat (K) the build was worked at (the vessel's latch);
   * a recipe with `requiresHeatK` above it never reverse-matches. */
  heatedToK?: number;
  /** Every heat it was taken to, in order (`Builds.getHeats`), for a dish cooked in stages. */
  heats?: readonly BuildHeat[];
  /** How the build was worked (recorded; not yet quality-affecting in v1). */
  method?: BuildMethod | null;
  /**
   * The maker's **identity path** (`getIdentityPath()`, never the shared
   * lineage `templatePath`), **captured from `getActingAuthor` at the
   * command's dispatch** (a genuine command frame) and carried
   * because the mint runs at engaged-completion, *outside* that frame —
   * the same capture-at-dispatch / use-at-completion pattern
   * `ScheduleApi` uses for `causingCommandId`. The mint still prefers a
   * live `getActingAuthor` when one is present (completed-sync / tests);
   * this is the fallback, never a wire value.
   */
  makerPath?: string;
  /** Where a workpiece mint's output lands — see {@link Landing}. Default
   * `'hands'`; a vessel mint is always `'none'` (the vessel is in reach). */
  landing?: Landing;
}

/**
 * The repair request — the item to service. The maker is derived from
 * the execution context, never the wire (as with {@link CraftRequest}).
 */
export interface RepairRequest {
  /** The durable good to restore (already resolved held/reachable). */
  item: Stuff;
  /**
   * The maker's `templatePath`, captured from `getActingAuthor` at the
   * repair command's dispatch and carried because the engaged repair
   * completes *outside* that frame — the same capture-at-dispatch /
   * use-at-completion pattern {@link BuildMintRequest.makerPath} uses.
   * A live `getActingAuthor` is always preferred; this is the
   * fallback, never a wire value.
   */
  makerPath?: string;
  /**
   * ⭐ The hand that does the work, when it is not the person asking —
   * the on-shift smith at a paid mend (repair D12). World state resolved
   * by the service, never a wire value: the hand's bands, reach and heat
   * decide the result, and the mend records the hand.
   */
  hand?: Stuff;
}

/**
 * ⭐ One part a mend reached (repair D8). `part` is absent for a thing of
 * one piece. `result` is `short` when the hand could not bring it back
 * sound — an unpractised hand's mend.
 */
export interface MendOutcome {
  part?: string;
  kind: 'mended' | 'reforged' | 'tightened' | 'refired' | 'riveted' | 'patched';
  /** The trade it was mended under (`''` when none could be known). */
  discipline: string;
  /** The hand's band in that trade. */
  band: string;
  result: 'sound' | 'short';
}

/**
 * ⭐ What a hand's band makes of a mend (repair D8): the condition it can
 * bring a part to, the grade bands it costs, whether it leaves the joints
 * it touched slack, and the share of the stock it needs.
 */
export interface MendTerms {
  ceiling: number;
  gradeLoss: number;
  slackens: boolean;
  stock: number;
}

/** One part a mend could NOT reach, and why — said back in words. */
export interface SkippedPart {
  part: string;
  reason: RepairDeclineReason;
  /** The heat, the tool, the stock, the trade — what would cure it. */
  detail?: string;
}

/**
 * ⭐ The refusal for a priced service with nobody on shift to do it — one
 * sentence, shared by every service arm (repair P1).
 */
export const NOBODY_TO_WORK = "There's nobody here to do the work.";

/**
 * ⭐ One fault a hand finds in a thing (repair D12) — what the paid mend
 * quotes from and what `repair` would do. Read-only: finding a fault
 * changes nothing.
 */
export interface Fault {
  /** The part (`''` for a thing of one piece), or the joint for `slack`. */
  part: string;
  kind: 'worn' | 'failed' | 'slack' | 'spent' | 'cracked' | 'holed';
  /** What the hand can call it — below a joint's band, *something about the staves*. */
  named: string;
  /** What mending it would be. */
  action: MendOutcome['kind'];
  discipline: string;
  /** The hand's band in that trade. */
  band: string;
  /** Can THIS hand mend it here, now? */
  mendable: boolean;
  /** How it would come back, when mendable. */
  result?: 'sound' | 'short';
  /** Why not, when not — and the cure, in `detail`. */
  reason?: RepairDeclineReason;
  detail?: string;
  /** The stock it would draw (kg). */
  stockKg: number;
}

/** What a hand finds in a thing — every fault, mendable or not. */
export interface Diagnosis {
  ok: true;
  item: Stuff;
  /** The hand that looked it over. */
  hand: Stuff;
  faults: Fault[];
}

/** Ask a hand to look a thing over (repair D12). */
/**
 * ⭐ Wash things together in ONE water (cleanliness D10, B48) — the
 * upkeep twin of `repair`: dirt where repair is wear.
 */
export interface WashRequest {
  items: readonly Stuff[];
  /** The water, the cleansers, the effort; `coWashed` is filled in. */
  spec: Omit<WashSpec, 'coWashed'>;
}

/** One washed thing and what the wash did to it. */
export interface WashResult {
  item: Stuff;
  outcome: WashOutcome;
}

export interface DiagnoseRequest {
  item: Stuff;
  /** The hand; absent, the person asking. */
  hand?: Stuff;
}

export type DiagnoseOutcome = Diagnosis | RepairFailure;

/** Why a repair was infeasible (rendered diegetically). */
export type RepairDeclineReason =
  | 'no-maker'
  | 'missing-tool'
  /**
   * ⭐ The tool is CARRIED but not to hand where it sits (size and
   * carrying D-W10-1): in a shut holder, or packed in something on the
   * back. `detail` is `shut:<keyword>[:<region>]` or `packed:<keyword>`,
   * so the line names the next command (`open satchel`).
   */
  | 'tool-out-of-reach'
  | 'insufficient-heat'
  | 'insufficient-input'
  /**
   * ⭐ A member of the thing has FAILED — the haft is split — and no repair
   * mends a split haft; fitting a new one does (assembly D6). `detail` is
   * the part's name, or — below the joint's band — the set's, because a
   * novice can tell something is wrong with the staves and not which.
   * ⭐ The refusal is the progression UI: it names the cure.
   */
  | 'part-failed'
  /** The joint is made at a band the repairer has not reached. `detail`
   * names the joint and the band. */
  | 'not-skilled'
  /**
   * ⭐ A hole in a hull that authors no material of its own (matter-model-
   * overlaps D8): a patch is of the hull's OWN material, and with none
   * authored it is refused — never patched with whatever is at hand.
   */
  | 'no-hull-material'
  /**
   * ⭐ The part (or the thing) is as sound as its DECAY lets it be
   * (decomposition D10): no mend goes through scale, rot or pits. `detail`
   * names the cure — `brush` (the rust or mold comes off first), `fit` (a
   * new part), `none` (the pits stay; nothing puts the metal back).
   */
  | 'decayed';

export interface RepairSuccess {
  ok: true;
  item: Stuff;
  /** The condition the repair started from (it ends at 1). */
  conditionBefore: number;
  /** The material mass (kg) the repair consumed. */
  costKg: number;
  /**
   * Which rung of repair's ladder applied (assembly D6): `tightened` a
   * slack joint (consumes nothing), `refired` a spent cask, or `restored`
   * wear with material. Absent on a thing that is not made of parts.
   */
  rung?: 'tightened' | 'refired' | 'restored' | 'reforged' | 'riveted' | 'patched';
  /** What the rung acted on — the joints tightened, in words. */
  named?: string;
  /**
   * ⭐ Every part the mend reached, in the order the ladder took them
   * (repair D8) — a whole mends every line it can.
   */
  mended: MendOutcome[];
  /** Every part it could not, and what would cure each. */
  skipped: SkippedPart[];
}

export interface RepairFailure {
  ok: false;
  reason: RepairDeclineReason;
  detail?: string;
}

/** The outcome of a repair — declines are data, breaches throw. */
export type RepairOutcome = RepairSuccess | RepairFailure;

/**
 * ⭐ The `fit` request (assembly D5) — the one new verb, two arms.
 *
 * - **raise**: `recipeRef` and no `whole` — make the whole from the parts
 *   in reach (an ordinary craft; the mint keeps the parts' identity).
 * - **replace**: a `part` and a `whole` — fit one member of one line of the
 *   whole, re-making the joints it sits in under this maker's hand.
 */
export interface FitRequest {
  /** The part to fit (replace arm). */
  part?: Stuff;
  /** The assembly to fit it to (replace arm). */
  whole?: Stuff;
  /**
   * The LINE to renew, by its part name, when no part is named (`fit
   * lining to furnace`): the part is whatever in reach is that line's kind
   * of thing — its row, or a row that `extends:` it (ceramics W5).
   */
  line?: string;
  /** The recipe to raise (raise arm). */
  recipeRef?: string;
}

/** Why a fit was refused (rendered diegetically). */
export type FitDeclineReason =
  | 'no-maker'
  | 'no-recipe'
  /** The whole has no line this part fits. `detail` names what it would need. */
  | 'no-line'
  /** The joint's instrument is not in reach. `detail` is the capability. */
  | 'missing-tool'
  /** The joint wants a band the fitter has not reached. */
  | 'not-skilled'
  /**
   * ⭐ (ceramics W4) A slip joint joins GREEN clay at leather-hard only.
   * `detail`: `too-soft` (plastic), `too-dry` (bone-dry), `ruined` (the
   * weather got it), `fired` (it is not clay any more).
   */
  | 'not-leather-hard'
  /**
   * ⭐ (water-supply D10) The whole itself said no — its own words in
   * `detail`: a plumber's last length on a service run where no main runs
   * past the lot.
   */
  | 'refused-by-whole'
  | 'insufficient-input';

export interface FitReplaced {
  ok: true;
  arm: 'replace';
  whole: Stuff;
  /** The line's part name. */
  part: string;
  /** How many members were replaced. */
  replaced: number;
  /** A SOUND member swapped out comes back to hand; a failed one does not. */
  returned: Stuff | null;
  /**
   * ⭐ (ceramics D27) The part was cast from an impression of the line's
   * own kind: it dropped into the old joint, with no joint re-made.
   */
  interchangeable?: boolean;
  /** Its own words, where a part replaced would not say it (a shoe nailed to a hoof). */
  words?: { readonly self: Mml; readonly peers: Mml };
}

export interface FitRaised {
  ok: true;
  arm: 'raise';
  output: Stuff;
  grade: Grade;
  recipeId: string;
}

export interface FitFailure {
  ok: false;
  reason: FitDeclineReason | CraftDeclineReason;
  detail?: string;
}

export type FitOutcome = FitReplaced | FitRaised | FitFailure;

/** The salvage request — the form to break down for its matter. */
export interface SalvageRequest {
  /** The Tangible to break down (already resolved held/reachable). */
  item: Stuff;
  /** Where the recovered forms land — see {@link Landing}. Default `'here'`. */
  landing?: Landing;
}

/** Why a salvage was refused (rendered diegetically). */
export type SalvageDeclineReason = 'no-maker' | 'insufficient-input';

export interface SalvageSuccess {
  ok: true;
  /** The recovered raw forms (castings / scrap stacks), already LANDED
   * (default: the actor's location), stamped and captured. */
  outputs: Stuff[];
  /** Total recovered mass (kg) — always ≤ input mass × salvageRate. */
  recoveredKg: number;
  /**
   * ⭐ When the thing was an ASSEMBLY taken apart by its joints (assembly
   * D6): how many members came back whole, per part — fewer than went in,
   * and fewer still for a clumsier hand. Absent for the melt-down.
   */
  recoveredParts?: { part: string; count: number; of: number }[];
}

export interface SalvageFailure {
  ok: false;
  reason: SalvageDeclineReason;
  detail?: string;
}

/** The outcome of a salvage — declines are data, breaches throw. */
export type SalvageOutcome = SalvageSuccess | SalvageFailure;

const LOGIC_PATH = '/platform/idea/api/crafting';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/CraftingLogic', import.meta.url),
);

/** Resolve the HMR-able CraftingLogic singleton (sync). */
function logic(): CraftingLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'CraftingLogic',
      ) as typeof CraftingLogic | null) ?? CraftingLogic)(),
  );
}

const JOINT_CATALOGUE = '/platform/idea/catalogue/JointCatalogue';
const FORM_CATALOGUE = '/platform/idea/catalogue/FormCatalogue';
const PLACE_SETTING_CATALOGUE = '/platform/idea/catalogue/PlaceSettingCatalogue';
const RECIPE_CATALOGUE = '/platform/idea/catalogue/RecipeCatalogue';

export class CraftingApi {
  /**
   * ⭐ The recipe and discipline dictionaries, stood by the boot routine.
   * Disciplines have no Api of their own; crafting is where a recipe's
   * discipline is read, so it declares them.
   */
  static readonly needs: readonly ApiNeed[] = [
    TemplatePaths.recipeCatalogue,
    TemplatePaths.disciplineCatalogue,
  ];

  /**
   * ⭐ The joints — every way two parts are joined, any pack's
   * `content/joints/`, served by {@link JointCatalogue}: `ensure(path)`
   * loads one, `need(path)` reads a resident one (a miss throws — whatever
   * cites a joint loads it). Stood up on first reach, never at boot.
   */
  public static joints(): JointCatalogue {
    return StuffApi.singletonSync(JOINT_CATALOGUE, () => new JointCatalogue());
  }


  /**
   * ⭐ The recipes — every way a thing is made, any pack's
   * `content/recipes/`, served by {@link RecipeCatalogue} (word → recipe,
   * path → recipe). Loaded on reach, never at boot: whatever holds a recipe
   * reference loaded it when the reference was set, and a craft has its
   * recipe in hand — so a cold read throws, never "no recipe".
   */
  public static recipes(): RecipeCatalogue {
    const cat = StuffApi.findByTemplatePath<RecipeCatalogue>(RECIPE_CATALOGUE);
    if (!cat) throw new DocumentNotResidentError('recipe', RECIPE_CATALOGUE);
    return cat;
  }

  /**
   * ⭐ The form words — what an instrument makes (`mug`, `jar`, `brick`),
   * any pack's `content/forms/`, served by {@link FormCatalogue}. An
   * instrument's `forms` setter loads the words it lists; `shape` reads
   * them resident.
   */
  public static forms(): FormCatalogue {
    return StuffApi.singletonSync(FORM_CATALOGUE, () => new FormCatalogue());
  }

  /**
   * ⭐ The place settings — the patterns a surface is laid to (`plain`, `bar`,
   * a shop window's), any pack's `content/place-settings/`, served by
   * {@link PlaceSettingCatalogue}. `Public`: a shared vocabulary that answers
   * everybody the same.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static placeSettings(): PlaceSettingCatalogue {
    return StuffApi.singletonSync(PLACE_SETTING_CATALOGUE, () => new PlaceSettingCatalogue());
  }

  /**
   * Resolve a recipe against the maker's reachable inputs + tools at a fixed
   * control level into a cloned, stamped output Thing, consuming the inputs.
   * Returns a {@link CraftOutcome}; throws only on a programmatic
   * conservation breach. See {@link CraftingLogic.craft}.
   */
  public static async craft(request: CraftRequest): Promise<CraftOutcome> {
    return logic().craft(request);
  }

  /**
   * ⭐ The ONE mint for a thing made of several (ceramics re-plan R1-D7) —
   * the terminal-step sibling of {@link craft}. The build is a banked
   * buffer (a shaker, a pot, a trough, a workpiece — debited at pour-time,
   * so not re-consumed) or a compounding vessel's `charge` (consumed
   * here). Reverse-matches it to a recipe, derives the weakest-link grade,
   * carries the inputs' spoilage, and names the product: the charge
   * vessel's `productMaterial` when it names one, else the recipe's
   * output, else the generic pot-luck / worked lump — reusing the **one**
   * quality model (`Grade` + `CraftedMixin.stamp`). See
   * {@link CraftingLogic.mintFromBuild}.
   */
  public static async mintFromBuild(
    request: BuildMintRequest,
  ): Promise<CraftOutcome> {
    return logic().mintFromBuild(request);
  }

  /**
   * ⭐ A pinch, a spoonful or a splash of a seasoning goes into a food that is
   * already made: a pot, a bowl, a loaf, a slice. What the seasoning loses the
   * food gains, by weight, and the dish stays its cook's. See
   * {@link CraftingLogic.season}.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/cmd/crafting/SeasonController'))
  public static async season(request: SeasonRequest): Promise<SeasonOutcome> {
    return logic().season(request);
  }

  /**
   * Repair a durable good — the deficit-priced reverse-craft: material
   * (same category as the item's matter) × the condition deficit × the
   * `crafting.repair.*` dials, doubled when broken; metal wants forge
   * heat, soft goods a `mending` tool. Restores toward full — no
   * permanent-degradation ceiling. The maker is derived from context.
   * See {@link CraftingLogic.repair}.
   */
  public static async repair(request: RepairRequest): Promise<RepairOutcome> {
    return logic().repair(request);
  }

  /**
   * What one part of a thing weighs, kg — its row's `mass`, else
   * `fallbackKg` (the salvage and repair read). Decay weighs a pitted part
   * by it (decomposition D4). See {@link CraftingLogic.unitMassOf}.
   */
  public static async unitMassOf(template: string, fallbackKg: number): Promise<number> {
    return logic().unitMassOf(template, fallbackKg);
  }

  /**
   * ⭐ Who does a paid service's work (repair D12): someone on shift in the
   * room whose seat fulfils `discipline` (any, when absent — a Tariff row
   * may name one per service), working for the house `offer`'s money goes
   * to, chosen by that house's own call rule. `null` when nobody is — the
   * service is refused in words (`NOBODY_TO_WORK`), never done free.
   * See {@link CraftingLogic.fulfillingHand}.
   */
  public static async fulfillingHand(
    giver: Stuff,
    offer: Pick<PricedOffer, 'house'>,
    discipline?: string,
  ): Promise<Stuff | null> {
    return logic().fulfillingHand(giver, offer, discipline);
  }

  /**
   * ⭐ A hand looks a thing over (repair D12): every fault — a worn part, a
   * failed one, a slack joint, a spent cask — whether this hand can mend
   * it here and now, how it would come back, and the stock it would draw.
   * Read-only: finding a fault changes nothing. The hand defaults to the
   * person asking. See {@link CraftingLogic.diagnose}.
   */
  public static async diagnose(request: DiagnoseRequest): Promise<DiagnoseOutcome> {
    return logic().diagnose(request);
  }

  /**
   * ⭐ Wash several things together in ONE water (cleanliness D10): each is
   * washed by the spec with the rest as its co-wash — so an unfast dye
   * bleeds onto the others — and the cleansers are spent once per thing.
   * Each thing's wash is its own (`Soilable.washSite`); only the batch,
   * which no one thing owns, is orchestrated here. See {@link CraftingLogic.wash}.
   */
  public static wash(request: WashRequest): WashResult[] {
    return logic().wash(request);
  }

  /**
   * Salvage a Tangible — the one generic lossy melt-down: each
   * constituent material returns `mass × fraction × crafting.salvageRate`
   * in its natural raw form (metal → a re-meltable casting, organics → a
   * scrap stack); the rest is dross. Provenance, grade, and the chattel
   * stamp die with the form. See {@link CraftingLogic.salvage}.
   */
  public static async salvage(
    request: SalvageRequest,
  ): Promise<SalvageOutcome> {
    return logic().salvage(request);
  }

  /**
   * ⭐ Fit — the one assembly verb (assembly D5). Raise a whole from the
   * parts in reach (an ordinary craft whose mint keeps each part's
   * identity), or replace one member of one line of a whole, re-making the
   * joints it sits in under this maker's hand. Both arms want each joint's
   * instrument in reach and its band. The maker is derived from context.
   * See {@link CraftingLogic.fit}.
   */
  public static async fit(request: FitRequest): Promise<FitOutcome> {
    return logic().fit(request);
  }


  /** Resolve a recipe id/keyword to a display view, or null. */
  public static async lookupRecipe(ref: string): Promise<RecipeView | null> {
    return logic().lookupRecipe(ref);
  }

  /** The display views for a `Menu`'s offered recipes. */
  public static async offeredRecipes(menu: Stuff): Promise<RecipeView[]> {
    return logic().offeredRecipes(menu);
  }

  /* ─────────── how done a thing is — the arithmetic a food's gauge reads ─────────── */

  /** The hold a working that authors none is taken to have (game-seconds) — never zero. */
  @CallSecurity(SecurityPolicies.Public)
  public static defaultHoldS(): number {
    return logic().defaultHoldS();
  }

  /**
   * The cooking a thing takes (seconds at the reference heat) in `elapsedS`
   * game-seconds of going from `fromK` toward `ambientK` on time constant
   * `tau`. Nothing under the floor: a warm room does not cook.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static doseOver(fromK: number, ambientK: number, elapsedS: number, tau: number): number {
    return logic().doseOver(fromK, ambientK, elapsedS, tau);
  }

  /** The seconds of that same stretch it spent above `ceilingK` — too fierce a fire. */
  @CallSecurity(SecurityPolicies.Public)
  public static scorchOver(fromK: number, ambientK: number, elapsedS: number, tau: number, ceilingK: number): number {
    return logic().scorchOver(fromK, ambientK, elapsedS, tau, ceilingK);
  }

  /** The heat (K) a working chars above: its recipe's, or where sugars char. */
  @CallSecurity(SecurityPolicies.Public)
  public static scorchCeilingFor(recipe: Recipe | null): number {
    return logic().scorchCeilingFor(recipe);
  }

  /** The cooking (seconds at the reference heat) a working at `tempK` held for `holdS` comes to; no hold said is the default one. */
  @CallSecurity(SecurityPolicies.Public)
  public static wantedDoseS(tempK: number, holdS: number): number {
    return logic().wantedDoseS(tempK, holdS);
  }

  /** The seconds above its ceiling at which a thing reads as scorched. */
  @CallSecurity(SecurityPolicies.Public)
  public static scorchedAtS(): number {
    return logic().scorchedAtS();
  }

  /** Has a thing spent long enough above its ceiling to read scorched? */
  @CallSecurity(SecurityPolicies.Public)
  public static isScorched(scorchS: number): boolean {
    return logic().isScorched(scorchS);
  }

  /**
   * How done a thing is, in the word a player reads: its cooking against
   * what its own recipe asked for — or, for matter nobody cooked to a
   * recipe, against one minute at the reference heat.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static donenessBandFor(doseS: number, recipe: Recipe | null): DonenessBand {
    return logic().donenessBandFor(doseS, recipe);
  }

  /**
   * ⭐ The recipe an instrument would run for a stock: the one whose tool
   * capability is `capability` and whose single item input `thing` answers:
   * by what it is, or by what made it (a quern takes ROASTED coffee). So the
   * stones take bone, or a dandelion root, because a recipe row says so — a
   * second grindable is a row, with no instrument's list to edit. A
   * `capability` of `''`
   * is no tool at all: the recipe that only lays such a thing in a liquid.
   */
  public static async recipeTaking(
    capability: string,
    thing: Stuff,
  ): Promise<RecipeView | null> {
    return logic().recipeTaking(capability, thing);
  }

  /**
   * ⭐⭐ **Can the acting author make this?** The one read behind every
   * knowledge gate in the crafting family, applied to a player and an NPC
   * identically.
   *
   * True when they have **made it before** (a chronicle deed — the only way
   * a player ever earns it), or when their **authored dossier** licensed
   * work of that difficulty in its Discipline (a `claim`-kind Transcript
   * fold, structurally unavailable to a player).
   *
   * ⚠ Takes a recipe REF, not a world object: the actor comes from the
   * execution context, the `craft` shape. A ref naming no shipped recipe
   * passes — it is somebody's own `def`.
   */
  public static async canMake(recipeRef: string): Promise<boolean> {
    return logic().canMake(recipeRef);
  }

  // ---------- what a blend IS ----------
  //
  // ⭐⭐ A blend's name, look and discipline are **not** functions of its
  // ingredients — you cannot get *"hearty stew"* out of root-vegetable
  // plus stew-meat — and they are not its Material's either, because the
  // craft sets a blend's material to a generic base. They come from the
  // RECIPE, which is why they are crafting's to answer. Every one falls
  // back to the Material, because most bulk is not a blend at all: water
  // in a butt, a puddle on a floor.

  /** A blend's display name — its recipe's, else its Material's. */
  public static blendName(
    payload: BulkPayload | null,
    material: Material | null,
  ): string {
    return logic().blendName(payload, material);
  }

  /**
   * A blend's appearance prose — the string the vessel CARRIES first,
   * then its recipe's, then its Material's.
   *
   * ⚠ The carried string wins deliberately: it is what the substrate
   * renders, so reading the recipe ahead of it could disagree with the
   * vessel's own prose after a recipe edit.
   */
  public static blendAppearance(
    payload: BulkPayload | null,
    material: Material | null,
  ): string {
    return logic().blendAppearance(payload, material);
  }

  /**
   * ⭐ The Discipline whose recipe made this — the skill a taster's
   * palate is read through. A blend nobody's recipe made records none and
   * reads at the floor, which is honest: an off-spec lump of food teaches
   * you nothing about its making.
   */
  public static blendDiscipline(payload: BulkPayload | null): string {
    return logic().blendDiscipline(payload);
  }
}

SecurityApi.decorateApiClass(CraftingApi);

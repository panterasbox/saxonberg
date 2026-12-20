/**
 * MagicApi — the gated facade over the **casting core**: the single
 * pipeline every cast runs (resolve spell → faculty / impairment / band
 * / suppression gates → spend the reserve → run the declarative effects
 * through their backing Apis → stamp provenance → credit the
 * Transcript).
 *
 * Magic is a new *trigger*, never a new *mechanism* — every effect
 * executor is a thin wrapper over a shipped gated Api (`ConditionApi.
 * inflict`, `Thermal.depositHeat` + `FireApi.tryAutoignite`,
 * `ElectricityApi.conduct`, `Vitals.afflict/relieve`, `StuffApi.clone`,
 * `BulkableApi.transfer`, `Disguisable.setDisguise`, …), so magic can do
 * exactly what the world already can, from a new door — and the caster
 * obeys their own physics (a spark finds the caster in the shared pool).
 *
 * All **hostile channel-delivery** routes through one internal
 * `deliverAt` leg on the logic — the documented **ranged-integration
 * seam** (v1 body = the reachable, in-scene envelope; the future ranged
 * build swaps this one leg) — which also appends the accountability
 * `harm` row for a non-consenting sentient victim outside a shared
 * combat session (the trap-spring producer precedent).
 *
 * The logic lives in the gated, hot-reloadable {@link MagicLogic}
 * singleton at `/platform/idea/api/magic`; this Api is the thin forwarding shell.
 * See `docs/subsystems/magic.md`.
 */

import type { NameAnswer } from './grammar';
import type { ApiNeed } from './security';
import type { Stuff } from '../lib/stuff/Stuff';
import { StuffApi } from './stuff';
import { TemplatePaths } from '../lib/paths';
import { HotReloadApi } from './hot-reload';
import { MagicLogic } from '../platform/idea/api/MagicLogic';
import type {
  PrepareOutcome,
  CastOutcome,
  SpellsView,
  DischargeOptions,
} from '../platform/idea/api/MagicLogic';
import type { MagicSuppression } from '../lib/magic/Suppression';
import type { SpellDescriptor } from '../platform/idea/magic/Spell';
import { fileURLToPath } from 'url';
export type { ChargeTransfer } from '../platform/idea/api/MagicLogic';
import type {
  ChargeTransfer,
  RelocationSpec,
} from '../platform/idea/api/MagicLogic';

export type { RelocationSpec };
import { SecurityApi } from './security';
import type { GenerationNow } from '../lib/identification/Appearance';
import DescriptorBankCatalogue from '../platform/idea/catalogue/DescriptorBankCatalogue';

export type { PrepareOutcome, CastOutcome, SpellsView, DischargeOptions };
export type { SpellDescriptor };

const LOGIC_PATH = '/platform/idea/api/magic';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/MagicLogic', import.meta.url),
);

/** Resolve the HMR-able MagicLogic singleton (sync). */
function logic(): MagicLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'MagicLogic',
      ) as typeof MagicLogic | null) ?? MagicLogic)(),
  );
}

export class MagicApi {
  /**
   * ⭐ What this Api's reads stand on — stood ONCE at boot with every Api's
   * needs (`AppBootstrap`, load-on-use W10), so no caller ever readies it.
   */
  static readonly needs: readonly ApiNeed[] = [TemplatePaths.spellCatalogue];


  /**
   * One authored spell descriptor by id, or `null`. The read a
   * *consumer of a spell* needs — a spellbook resolving what it teaches,
   * an item resolving what it carries — as opposed to the caster-facing
   * roster, which is `spellsView`.
   */
  public static spellAt(path: string): SpellDescriptor | null {
    return logic().spellAt(path);
  }

  /**
   * The workings a player's words name (naming overhaul D-C5 rule 4) — by
   * short id, name or keyword, through the one rule; a shared word is a
   * tie for the controller's `named` to ask between.
   */
  public static spellNamed(text: string): NameAnswer<SpellDescriptor> {
    return logic().spellNamed(text);
  }

  /**
   * The suppression field covering `place`, resolved by the SYNC
   * outward containment walk (room tier — the dormancy reconcile's
   * read). `null` = no field. See docs/subsystems/magic.md.
   */
  public static suppressionAt(place: Stuff | null): MagicSuppression | null {
    return logic().suppressionAt(place);
  }

  /**
   * The suppression field covering `place`, folding the ASYNC zone
   * chain over the sync walk (cast-time / validator-preload tier).
   */
  public static suppressionAtDeep(
    place: Stuff | null,
  ): Promise<MagicSuppression | null> {
    return logic().suppressionAtDeep(place);
  }

  /**
   * **What moving `spec.traveller` from one place to another costs, in
   * τ** — `m·g·Δh`, and nothing else.
   *
   * A subjectless physics service folding two zones and one body: it
   * belongs to no single object, and three separate packs need to ask
   * for it (the spell's own cost model, the TPA's fare quote, a
   * departures board). Distance appears nowhere in the arithmetic —
   * teleportation's hard part is SPECIFICATION, and the spell's
   * authored `cost` is what prices that.
   *
   * Downhill is free and never a refund; an endpoint with no zone
   * elevation reads as level.
   */
  public static async relocationCost(spec: RelocationSpec): Promise<number> {
    return logic().relocationCost(spec);
  }

  /**
   * A plausible false name for the thing whose identity is `signature` —
   * some other identifiable class's real name, borrowed so the lie names
   * a thing that really exists. `'something entirely harmless'` when the
   * realm has nothing else to borrow.
   */
  public static decoyNameFor(signature: string): string {
    return logic().decoyNameFor(signature);
  }

  /**
   * ⭐ **The appearance generation, derived on read** — which cohort of
   * randomised descriptors the world is currently showing, and how far
   * through the changeover it is.
   *
   * Outside the transition window `progress` is 0 and every item of a
   * class reads identically. Inside it, `progress` climbs to 1 and each
   * item crosses at its OWN persisted window position, so **nothing
   * flips at once**: each changes at its moment across weeks, and
   * classes stagger against each other because each hashes its own key
   * into the draw. There is never a day the world visibly turns over.
   *
   * Degrades to generation 0 / progress 0 with no world clock, keeping
   * appearance deterministic under unit fixtures.
   */
  public static appearanceGeneration(): GenerationNow {
    return logic().appearanceGeneration();
  }

  /**
   * ⭐ The descriptor banks — the pools an unidentified item's look is
   * drawn from (`descriptor-bank` documents), served by
   * {@link DescriptorBankCatalogue} and read the first time an item cites
   * one by path.
   */
  static descriptorBanks(): DescriptorBankCatalogue {
    return StuffApi.singletonSync('/platform/idea/catalogue/DescriptorBankCatalogue', () => new DescriptorBankCatalogue());
  }
}

SecurityApi.decorateApiClass(MagicApi);

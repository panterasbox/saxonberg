/**
 * ⭐⭐⭐ **NarrativeApi** — the primitives of plot (tropes D15, D20, D31).
 *
 * The kernel's descriptive half: beats happen (`occurred`), and the tropes a
 * roster pack ships read them. Named for the narrative ladder — act, beat,
 * trope, and (later) the quest that shares a cast. Mechanism only: there is
 * no reading here, and with no roster installed nothing characterizes
 * anyone.
 *
 * ⛔ `occurred` is the one door a beat enters by, and it admits exactly the
 * ledger writers and the kernel sites that hold a non-durable beat's facts
 * — never a controller, never a pack: what an act MEANS is decided in a
 * trope row, never at a call site (P5).
 *
 * A thin forwarding shell over {@link NarrativeLogic} at
 * `/platform/idea/api/narrative`.
 */
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import type { NarrativeLogic } from '../platform/idea/api/NarrativeLogic';
import TropeCatalogue from '../platform/idea/TropeCatalogue';
import BeatCatalogue from '../platform/idea/BeatCatalogue';
import type { BeatOccurrence } from '../lib/narrative/Beat';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import type { ApiNeed } from './security';

export type { BeatOccurrence, BeatSource, DetectedBeat } from '../lib/narrative/Beat';

const LOGIC_PATH = '/platform/idea/api/narrative';
const LOGIC_CLASS_FILE = fileURLToPath(new URL('../platform/idea/api/NarrativeLogic', import.meta.url));
const BEAT_CATALOGUE = '/platform/idea/BeatCatalogue';
const TROPE_CATALOGUE = '/platform/idea/TropeCatalogue';

/**
 * The logic singleton — imported on first use: the matcher reaches the
 * whole world (messages, renown, the ledgers), and the writers that call
 * it sit low in the import graph (a person's memory, the transcript), so a
 * static import would be a load cycle.
 */
async function logic(): Promise<NarrativeLogic> {
  const { NarrativeLogic: Logic } = await import('../platform/idea/api/NarrativeLogic');
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, 'NarrativeLogic') as typeof Logic | null) ?? Logic)(),
  );
}

/**
 * The writers a beat may enter from (D15): the four ledger-writing logic
 * singletons, and the mixins whose own methods hold a beat's facts — the
 * transcript (advancement), a kept animal (provide), a listener's memory
 * (tell, an asserted beat), the blood bank (a gift's shortage).
 */
const BEAT_WRITERS = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/BankingLogic#BankingLogic'),
  SecurityPolicies.FromModule('/platform/idea/ChattelRegistry'),
  SecurityPolicies.FromModule('/platform/idea/api/ContractLogic#ContractLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/AccountabilityLogic#AccountabilityLogic'),
  SecurityPolicies.FromMixin('AdvancementMixin'),
  SecurityPolicies.FromMixin('BondedMixin'),
  SecurityPolicies.FromMixin('BeliefStoreMixin'),
  SecurityPolicies.FromMixin('DonationBankMixin'),
);

export class NarrativeApi {
  private constructor() {}

  /** Nothing to stand at boot: both dictionaries load on their first ask (P7). */
  static readonly needs: readonly ApiNeed[] = [];

  /**
   * ⭐ Beats happened. Each closing trope is matched, looks back at the
   * ledgers, and writes through the trait, regard and renown doors, citing
   * trope and act. Writers fire it after their row saves and do not await
   * it for their own result; a failure inside is recorded, never thrown.
   */
  @CallSecurity(BEAT_WRITERS)
  public static async occurred(...occurrences: BeatOccurrence[]): Promise<void> {
    return (await logic()).occurred(occurrences);
  }

  /** The trope dictionary — every `trope` document installed (the `CraftingApi.joints()` shape). */
  public static tropes(): TropeCatalogue {
    return StuffApi.singletonSync(TROPE_CATALOGUE, () => new TropeCatalogue());
  }

  /** The asserted-beat dictionary — every `beat` document installed. */
  public static beats(): BeatCatalogue {
    return StuffApi.singletonSync(BEAT_CATALOGUE, () => new BeatCatalogue());
  }
}

SecurityApi.decorateApiClass(NarrativeApi);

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
import TropeCatalogue from '../platform/idea/catalogue/TropeCatalogue';
import BeatCatalogue from '../platform/idea/catalogue/BeatCatalogue';
import type { BeatOccurrence, BeatSource } from '../lib/narrative/Beat';
import type { Document } from '../lib/persistence/Document';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import type { ApiNeed } from './security';

export type { BeatOccurrence, BeatSource, DetectedBeat } from '../lib/narrative/Beat';

const LOGIC_PATH = '/platform/idea/api/narrative';
const LOGIC_CLASS_FILE = fileURLToPath(new URL('../platform/idea/api/NarrativeLogic', import.meta.url));
const BEAT_CATALOGUE = '/platform/idea/catalogue/BeatCatalogue';
const TROPE_CATALOGUE = '/platform/idea/catalogue/TropeCatalogue';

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
 * ⚠ The NON-DURABLE beat seats (D14) — the only beats that do not arrive as a
 * saved ledger row, because no ledger keeps them yet: a kept animal's care
 * (`provide`), a listener's memory (`tell`, an asserted beat), the blood
 * bank's gift (the shortage is a fact only the bank holds at that moment).
 * ⭐ And the commons (sanitation D17, beat vocabulary v3), each the one
 * object whose own state holds both people at that moment: dirt that
 * remembers who left it (`soil` found, `tidy` cleaned — `SoilableMixin`),
 * hands that leave a restroom unwashed and shoes at a door whose house rule
 * speaks of them (`soil`, `entered-shod` · `entered-unshod` — `HygieneMixin`), an
 * illness that remembers whose hands carried it (`trace` — `VitalsMixin`),
 * and a shift judged at its end against the places its seat keeps (`soil`
 * or `tidy` with `duty: shift` — `EmployedMixin`).
 * ⭐ And a meal (food-and-drink D64, v4): the eater's body is the one that holds
 * the cook, the company and whoever fed them as it finishes (`share-meal`,
 * `finish-plate`, `provide` — `DiningMixin`).
 * The BEAT is persisted nowhere (the owner, 2026-12-21); what the seats
 * read it off is, with the state it rides on: the dirt's `leftBy` (who left
 * it, an accident, whether it was found and told — on the soilable thing,
 * so a restart tells nothing twice), an infection's `carriedFrom` (whose
 * hands it came from) and a payload's `handCarried` (the maker's hands in
 * the food).
 * A residual list, counted by `lint:characterization`, that tropes build 2
 * retires: its incident memory gives each a ledger, and then they arrive by
 * {@link NarrativeApi.recorded} like every other beat.
 */
const NON_DURABLE_SEATS = SecurityPolicies.AnyOf(
  SecurityPolicies.FromMixin('BondedMixin'),
  SecurityPolicies.FromMixin('BeliefStoreMixin'),
  SecurityPolicies.FromMixin('DonationBankMixin'),
  SecurityPolicies.FromMixin('SoilableMixin'),
  SecurityPolicies.FromMixin('HygieneMixin'),
  SecurityPolicies.FromMixin('VitalsMixin'),
  SecurityPolicies.FromMixin('EmployedMixin'),
  SecurityPolicies.FromMixin('DiningMixin'),
);

export class NarrativeApi {
  private constructor() {}

  /** Nothing to stand at boot: both dictionaries load on their first ask (P7). */
  static readonly needs: readonly ApiNeed[] = [];

  /**
   * ⭐⭐ A ledger row was saved — the door every DURABLE beat enters by. The
   * row's own `afterSave` hands itself here; nobody else needs to. No
   * caller list: the matcher reads the STORED copy of the row (by its id)
   * and its beats, so a beat is only ever what a ledger actually holds —
   * forging one means writing a ledger row, which each ledger's own
   * chokepoint already guards. A row that is no beat costs nothing.
   */
  public static async recorded(row: BeatSource & Document): Promise<void> {
    return (await logic()).recorded(row);
  }

  /**
   * ⚠ A NON-DURABLE beat happened (D14) — `provide`, `tell`, an asserted
   * beat, the blood gift, and the commons' `soil` · `tidy` · `trace`:
   * admitted only from their seats (see
   * `NON_DURABLE_SEATS`). A trope may only close on one.
   */
  @CallSecurity(NON_DURABLE_SEATS)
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

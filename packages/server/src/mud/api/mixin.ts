/**
 * MixinApi - Static utility class for mixin management
 *
 * Responsibilities:
 * - Query mixins applied to a class
 * - Collect persistent fields from all mixins
 * - Mixin registration and introspection
 *
 * This enables the Persistence Framework to automatically collect
 * persistent fields from all mixins in a class hierarchy.
 *
 * Usage:
 * ```typescript
 * import { Mixins } from '../lib/mixin';
 *
 * if (MixinApi.hasMixin(Player, Mixins.Named)) {
 *   // Player has NamedMixin
 * }
 * ```
 */

import type { MixinName, FieldMeta } from '../lib/mixin';
import { Mixins, MixinRefusals } from '../lib/mixin';
import type { Stuff } from '../lib/stuff/Stuff';
import type { SettingsSchemaEntry } from '../lib/shell/Environment';
import type { Container } from '../lib/spatial/Container';
import type { Containable } from '../lib/spatial/Containable';
import type { Shaped } from '../lib/spatial/Shaped';
import type { Placing } from '../lib/spatial/Placing';
import type { Chambered } from '../lib/spatial/Chambered';
import type { Coolbox } from '../lib/thermal/Coolbox';
import type { ClimateControl } from '../lib/thermal/ClimateControl';
import type { Powered } from '../lib/supply/Powered';
import type { WaterPowered } from '../lib/supply/WaterPowered';
import type { PowerSource } from '../lib/supply/PowerSource';
import type { WasteSink } from '../lib/supply/WasteSink';
import type { MeterKeeper } from '../lib/supply/MeterKeeper';
import type { NameTaking } from '../lib/description/NameTaking';
import type { Mobile } from '../lib/spatial/Mobile';
import type { Sensor } from '../lib/message/Sensor';
import type { Vocal } from '../lib/message/Vocal';
import type { Aether } from '../lib/message/Aether';
import type { AetherHosted } from '../lib/augmentation/AetherHosted';
import type { AetherHost } from '../lib/augmentation/AetherHost';
import type { HasLine } from '../lib/augmentation/HasLine';
import type { LineCarrier } from '../lib/augmentation/LineCarrier';
import type { AppWorks } from '../lib/augmentation/AppWorks';
import type { Branded } from '../lib/corpo/Branded';
import type { Battery } from '../lib/supply/Battery';
import type { Comms } from '../lib/comms/Comms';
import type { Forums } from '../lib/forum/Forums';
import type { CalendarKeeping } from '../lib/calendar/Calendar';
import type { Prescription } from '../lib/vitals/Prescription';
import type { Named } from '../lib/description/Named';
import type { Gendered } from '../lib/character/Gendered';
import type { Persona } from '../lib/character/Persona';
import type { Linguist } from '../lib/culture/Linguist';
import type { Dispositioned } from '../lib/trait/Dispositioned';
import type { Advancing } from '../lib/advancement/Advancement';
import type { Sampled } from '../lib/instrument/Sampled';
import type { Sampleable } from '../lib/instrument/Sampleable';
import type { Visible } from '../lib/description/Visible';
import type { Perceptible } from '../lib/description/Perceptible';
import type { Detailed } from '../lib/description/Detailed';
import type { Propertied } from '../lib/stuff/Propertied';
import type { CommandGiver } from '../lib/command/CommandGiver';
import type { Focused } from '../lib/command/Focused';
import type { Exitable } from '../lib/boundary/Exitable';
import type { Sealable } from '../lib/spatial/Sealable';
import type { Throttleable } from '../lib/spatial/Throttleable';
import type { Plumbed } from '../lib/supply/Plumbed';
import type { Irrigating } from '../lib/husbandry/Irrigating';
import type { Display } from '../lib/display/Display';
import type { Switchable } from '../lib/boundary/Switchable';
import type { Energized } from '../lib/electricity/Energized';
import type { Lockable } from '../lib/boundary/Lockable';
import type { Foldable } from '../lib/slot/Foldable';
import type { Tearable } from '../lib/material/Tearable';
import type { Timekeeping } from '../lib/time/Timekeeping';
import type { ClockDrifting } from '../lib/time/ClockDrifting';
import type { Windable } from '../lib/time/Windable';
import type { Reminding } from '../lib/time/Reminding';
import type { Stopwatch } from '../lib/time/Stopwatch';
import type { CartesianCoordinates } from '../lib/place/CartesianCoordinates';
import type { SphericalCoordinates } from '../lib/place/SphericalCoordinates';
import type { AroundSaveHook } from '../lib/persistence/AroundSaveHook';
import type { AroundDeleteHook } from '../lib/persistence/AroundDeleteHook';
import type { HasInteractive } from '../lib/connection/HasInteractive';
import type { ClientState } from '../lib/connection/ClientState';
import type { BroadcastHost } from '../lib/livestream/Broadcast';
import type { RecordingHost } from '../lib/livestream/BroadcastRecord';
import type { SaxonbergClient } from '../lib/connection/SaxonbergClient';
import type { Environment } from '../lib/shell/Environment';
import type { Alias } from '../lib/shell/Alias';
import type { Singleton } from '../lib/stuff/Singleton';
import type { SubscriptionSource } from '../lib/subscription/SubscriptionSource';
import type { LocationZone } from '../lib/zone/LocationZone';
import type { Positioned } from '../lib/expanse/Positioned';
import type { Voyaging } from '../lib/expanse/Voyaging';
import type { LineFrame } from '../lib/expanse/LineFrame';
import type { MovingPlace } from '../lib/place/MovingPlace';
import type { Moving } from '../lib/expanse/Moving';
import type { FrameSited } from '../lib/expanse/FrameSited';
import type { MovingWater } from '../lib/place/MovingWater';
import type { SmallCraft } from '../lib/expanse/SmallCraft';
import type { TetherEnd } from '../lib/spatial/TetherEnd';
import type { Berthing } from '../lib/expanse/Berthing';
import type { Payable } from '../lib/banking/Payable';
import type { Hailable } from '../lib/expanse/Hailable';
import type { Hirable } from '../lib/retail/Hirable';
import type { ForSale } from '../lib/retail/ForSale';
import type { Ringable } from '../lib/perception/Ringable';
import type { MovingZone } from '../lib/zone/MovingZone';
import type { Charted } from '../lib/expanse/Charted';
import type { Adornable } from '../lib/boundary/Adornable';
import type { Adornment } from '../lib/boundary/Adornment';
import type { AmbientLit } from '../lib/perception/AmbientLit';
import type { LightSource } from '../lib/perception/LightSource';
import type { SoundSource } from '../lib/perception/SoundSource';
import type { Audible } from '../lib/perception/Audible';
import type { Augment } from '../lib/augmentation/Augment';
import type { CredentialWallet } from '../lib/credential/CredentialWallet';
import type { Perception } from '../lib/perception/Perception';
import type { Concealable } from '../lib/concealment/Concealable';
import type { Hiding } from '../lib/concealment/Hiding';
import type { Hazard } from '../lib/hazard/Hazard';
import type { Tangible } from '../lib/material/Tangible';
import type { Constructed } from '../lib/material/Constructed';
import type { Dyed } from '../lib/material/Dyed';
import type { Organism } from '../lib/species/Organism';
import type { Vitals } from '../lib/vitals/Vitals';
import type { Soilable } from '../lib/cleanliness/Soilable';
import type { Flued } from '../lib/fire/Flued';
import type { Postmortem } from '../lib/mortality/Postmortem';
import type { Incorporeal } from '../lib/mortality/Incorporeal';
import type { Reserved } from '../lib/reserve/Reserved';
import type { Producing } from '../lib/husbandry/Producing';
import type { LoadBearing } from '../lib/encumbrance/LoadBearing';
import type { Metabolic } from '../lib/metabolism/Metabolic';
import type { Elimination } from '../lib/metabolism/Elimination';
import type { Eating } from '../lib/metabolism/Eating';
import type { Dietary } from '../lib/metabolism/Dietary';
import type { Dining } from '../lib/metabolism/Dining';
import type { Buoyant } from '../lib/encumbrance/Buoyant';
import type { Exerting } from '../lib/exertion/Exerting';
import type { Footing } from '../lib/ground/Footing';
import type { Thermal } from '../lib/thermal/Thermal';
import type { Launcher } from '../lib/combat/Launcher';
import type { ThermalRegulation } from '../lib/thermal/ThermalRegulation';
import type { SleepRegulation } from '../lib/sleep/SleepRegulation';
import type { Equanimity } from '../lib/mind/Equanimity';
import type { Wet } from '../lib/wetness/Wet';
import type { Fresh } from '../lib/material/Freshness';
import type { Dosed } from '../lib/thermal/ThermalDose';
import type { Comminuting } from '../lib/craft/Comminuting';
import type { Moist } from '../lib/material/Moisture';
import type { Alloyed } from '../lib/material/Alloyed';
import type { Composition } from '../lib/material/Composition';
import type { Tempered } from '../lib/material/Tempered';
import type { Store } from '../lib/storage/Store';
import type { Poolable } from '../lib/storage/Poolable';
import type { StoreBook } from '../lib/storage/StoreBook';
import type { Swimmable } from '../lib/locomotion/Swimmable';
import type { Contaminable } from '../lib/material/Contaminable';
import type { Growing } from '../lib/husbandry/Growing';
import type { Maturing } from '../lib/maturation/Maturing';
import type { Fractionating } from '../lib/fractionation/Fractionating';
import type { Mould } from '../lib/mould/Mould';
import type { Percolating } from '../lib/material/Percolating';
import type { Ripening } from '../lib/maturation/Ripening';
import type { Pumping } from '../lib/pump/Pumping';
import type { Plantable } from '../lib/husbandry/Plantable';
import type { Soil } from '../lib/husbandry/Soil';
import type { Handling } from '../lib/husbandry/Handling';
import type { Bonded } from "../lib/husbandry/Bonded";
import type { Feeder } from "../lib/husbandry/Feeder";
import type { Cultivable } from '../lib/husbandry/Cultivable';
import type { Combustible } from '../lib/fire/Combustible';
import type { Meltable } from '../lib/thermal/Meltable';
import type { Compounding } from '../lib/material/Compounding';
import type { DipBath } from '../lib/craft/DipBath';
import type { KneadVessel } from '../lib/craft/KneadVessel';
import type { Shapeable } from '../lib/craft/Shapeable';
import type { Forming } from '../lib/craft/Forming';
import type { Carvable } from '../lib/craft/Carvable';
import type { PourTarget } from '../lib/bulk/PourTarget';
import type { StirTarget } from '../lib/craft/StirTarget';
import type { Maintainable } from '../lib/structure/Maintainable';
import type { Impressible } from '../lib/craft/Impressible';
import type { Turnable } from '../lib/craft/Turnable';
import type { HandWorked } from '../lib/craft/HandWorked';
import type { StrikingDie } from '../lib/craft/StrikingDie';
import type { Faced } from '../lib/material/Faced';
import type { SelfHeating } from '../lib/thermal/SelfHeating';
import type { Greenware } from '../lib/material/Greenware';
import type { Burner } from '../lib/fire/Burner';
import type { SpaceHeating } from '../lib/thermal/SpaceHeating';
import type { PublicLighting } from '../lib/perception/PublicLighting';
import type { Lighting } from '../lib/perception/Lighting';
import type { Respiration } from '../lib/respiration/Respiration';
import type { Radioactivity } from '../lib/material/Radioactivity';
import type { Odor } from '../lib/material/Odor';
import type { Combustion } from '../lib/material/Combustion';
import type { Fusion } from '../lib/material/Fusion';
import type { Volatility } from '../lib/material/Volatility';
import type { Solidity } from '../lib/material/Solidity';
import type { Porosity } from '../lib/material/Porosity';
import type { Degradation } from '../lib/material/Degradation';
import type { Edibility } from '../lib/material/Edibility';
import type { Personhood } from '../lib/species/Personhood';
import type { Sentience } from '../lib/species/Sentience';
import type { Waste } from '../lib/species/Waste';
import type { Mind } from '../lib/species/Mind';
import type { Senses } from '../lib/species/Senses';
import type { Sleep } from '../lib/species/Sleep';
import type { Tractability } from '../lib/species/Tractability';
import type { HabitatCapability } from '../lib/species/Habitat';
import type { Physiology } from '../lib/species/Physiology';
import type { Phenology } from '../lib/species/Phenology';
import type { NaturalWeapons } from '../lib/species/NaturalWeapons';
import type { Gait } from '../lib/species/Gait';
import type { FieldMarked } from '../lib/species/FieldMarked';
import type Species from '../lib/species/Species';
import type { Toxicity } from '../lib/material/Toxicity';
import type { Extraction } from '../lib/material/Extraction';
import type { Perishability } from '../lib/material/Perishability';
import type { Acidity } from '../lib/material/Acidity';
import type { Solution } from '../lib/material/Solution';
import type { Kinetic } from '../lib/material/Kinetic';
import type { Shrinkage } from '../lib/material/Shrinkage';
import type { Coating } from '../lib/material/Coating';
import type { Optics } from '../lib/material/Optics';
import type { Tissue } from '../lib/material/Tissue';
import type { Mixture } from '../lib/material/Mixture';
import type { ElementIdentity } from '../lib/material/Element';
import type { CompoundIdentity } from '../lib/material/Compound';
import type { Olfactory } from '../lib/perception/Olfactory';
import type { Palate } from '../lib/metabolism/Palate';
import type { Muscle } from '../lib/butchery/Muscle';
import type { Cut } from '../lib/butchery/Cut';
import type { Workspace } from '../lib/shell/Workspace';
import type { Author } from '../lib/shell/Author';
import type { Perceiver } from '../lib/description/Perceiver';
import type { Scryable } from '../lib/perception/Scryable';
import type { Slotted } from '../lib/slot/Slotted';
import type { Attired } from '../lib/slot/Attired';
import type { Carrying } from '../lib/slot/Carrying';
import type { Creature } from '../lib/creature/Creature';
import type { Hygiene } from '../lib/cleanliness/Hygiene';
import type { Persistable } from '../lib/persistence/Persistable';
import type { Forkable } from '../lib/persistence/Forkable';
import type {
  MixinSlice,
  CaptureContext,
  HydrateContext,
  HydrationSource,
  HydrateOutcome,
} from '../lib/persistence/PersistenceSlice';
import type { Slottable } from '../lib/slot/Slottable';
import type { Wearable } from '../lib/slot/Wearable';
import type { Wardrobe } from '../lib/slot/Wardrobe';
import type { Wieldable } from '../lib/slot/Wieldable';
import type { Postured } from '../lib/slot/Postured';
import type { Floor } from '../lib/ground/Floor';
import type { GroundSource } from '../lib/ground/GroundSource';
import type { Shore } from '../lib/place/Shore';
import type { WaterPlace } from '../lib/place/WaterPlace';
import type { HaulOut } from '../lib/place/HaulOut';
import type { WaterColumn } from '../lib/place/WaterColumn';
import type { Pullable } from '../lib/spatial/Pullable';
import type { Tossable } from '../lib/spatial/Tossable';
import type { Tieable } from '../lib/spatial/Tieable';
import type { Spliceable } from '../lib/spatial/Spliceable';
import type { Buoy } from '../lib/place/Buoy';
import type { WaterSource } from '../lib/place/WaterSource';
import type { WayIndex } from '../lib/place/WayIndex';
import type { Improvable } from '../lib/ground/Improvable';
import type { Posed } from '../lib/character/Posed';
import type { Mountable } from '../lib/slot/Mountable';
import type { Drivable } from '../lib/slot/Drivable';
import type { Haulable } from '../lib/slot/Haulable';
import type { Hauler } from '../lib/slot/Hauler';
import type { Spawner } from '../lib/stuff/Spawner';
import type { Spawned } from '../lib/stuff/Spawned';
import type { Stackable } from '../lib/stuff/Stackable';
import type { Cash } from '../lib/banking/Cash';
import type { Chattel } from '../lib/chattel/Chattel';
import type { MadeFrom } from '../lib/chattel/MadeFrom';
import type { Estate } from '../lib/chattel/Estate';
import type { Resettable } from '../lib/residency/Resettable';
import type { ConsignmentShelf } from '../lib/retail/ConsignmentShelf';
import type { HeldGoodsShelf } from '../lib/retail/HeldGoods';
import type { Bulkable } from '../lib/bulk/Bulkable';
import type { Engaged } from '../lib/activity/Engaged';
import type { Behaved } from '../lib/behavior/Behaved';
import type { Atmospheric } from '../lib/biome/Atmospheric';
import type { Addressable } from '../lib/address/Addressable';
import type { SkyExposed } from '../lib/biome/SkyExposed';
import type { Contacts } from '../lib/social/Contacts';
import type { NotifyPolicy } from '../lib/social/NotifyPolicy';
import type { Privacy } from '../lib/social/Privacy';
import type { SubjectSubscriber } from '../lib/forum/SubjectSubscriber';
import type { Soul } from '../lib/social/Soul';
import type { Acquaintance } from '../lib/social/Acquaintance';
import type { WarrenMember } from '../lib/place/WarrenMember';
import type { BeliefStore } from '../lib/belief/BeliefStore';
import type { Cartographer } from '../lib/place/Cartographer';
import type { Disguisable } from '../lib/disguise/Disguisable';
import type { DisguiseBearing } from '../lib/disguise/DisguiseBearing';
import type { Status } from '../lib/status/Status';
import type { Identifiable } from '../lib/identification/Identifiable';
import type { Graded } from '../lib/craft/Graded';
import type { Steepable } from '../lib/craft/Steepable';
import type { Tooled } from '../lib/craft/Tool';
import type { Durable } from '../lib/material/Durable';
import type { Integrity } from '../lib/material/Integrity';
import type { Flawed } from '../lib/material/Flawed';
import type { Assembled } from '../lib/craft/Assembled';
import type { Seasoning } from '../lib/material/Seasoning';
import type { Keen } from '../lib/material/Keen';
import type { Dressing } from '../lib/vitals/Dressing';
import type { Crafted } from '../lib/craft/Crafted';
import type { VesselKind } from '../lib/bulk/VesselKind';
import type { Cutlery } from '../lib/bulk/Cutlery';
import type { Serviceable } from '../lib/craft/Serviceable';
import type { Caster } from '../lib/magic/Caster';
import type { Arcane } from '../lib/magic/Arcane';
import type { Consumable } from '../lib/magic/Consumable';
import type { Potable } from '../lib/magic/Potable';
import type { Marked } from '../lib/description/Marked';
import type { Labelled } from '../lib/description/Labelled';
import type { Memorized } from '../lib/magic/Memorized';
import type { Circulating } from '../lib/residency/Circulating';
import type { Conduit } from '../lib/magic/Conduit';
import type { Charged } from '../lib/magic/Charged';
import type { Blessable } from '../lib/magic/Blessable';
import type { Builds } from '../lib/craft/ManualBuild';
import type { Bank } from '../lib/banking/Bank';
import type { Attended } from '../lib/creature/Attended';
import type { PricedOffer } from '../lib/commerce/PricedOffer';
import type { DonationBank } from '../lib/commerce/DonationBank';
import type { Business } from '../platform/idea/Business';
import type { Organization } from '../lib/employment/Organization';
import type { OnCall } from '../lib/employment/OnCall';
import type { Pumpable } from '../lib/pump/Pumpable';
import type { Splittable } from '../lib/ground/Splittable';
import type { TravelNode } from '../lib/travel/TravelNode';
import type { SeatIssuer } from '../lib/employment/SeatIssuer';
import type { Cuttable } from '../lib/craft/Cuttable';
import type { Portioned } from '../lib/craft/Portioned';
import type { CutPlanner } from '../lib/craft/CutPlanner';
import type { WaterDrawable } from '../lib/bulk/WaterDrawable';
import type { Rivable } from '../lib/craft/Rivable';
import type { Butcherable } from '../lib/craft/Butcherable';
import type { Readable } from '../lib/description/Readable';
import type { Anchoring } from '../lib/expanse/Anchoring';
import type { Launchable } from '../lib/place/Launchable';
import type { Heated } from '../lib/fire/Heated';
import type { Washable } from '../lib/cleanliness/Washable';
import type { Brushable } from '../lib/cleanliness/Brushable';
import type { Sweepable } from '../lib/cleanliness/Sweepable';
import type { LiftSource } from '../lib/pump/LiftSource';
import type { PumpSource } from '../lib/pump/PumpSource';
import type { CapTable } from '../lib/employment/CapTable';
import type { Publisher } from '../lib/press/Publisher';
import type { Registrar } from '../lib/document/Registrar';
import type { Relating } from '../lib/relation/Relating';
import type { Attendant } from '../lib/attendant/Attendant';
import type { Employed } from '../lib/employment/Employed';
import type { Citizen } from '../lib/governance/Citizen';
import type { Cast } from '../lib/npc/Cast';
import type { Combatant } from '../lib/combat/Combatant';
import type { CombatReactive } from '../lib/combat/CombatReactive';
import type { PartyMember } from '../lib/party/PartyMember';
import { ShadowApi } from './shadow';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';

// Re-export Mixins constants for convenience
export { Mixins } from '../lib/mixin';
// The face speaks these in `getAllFieldMeta`'s signature, so it
// re-exports them (the projection's re-export rule for `mud/api/`).
export type { FieldMeta, FieldMetaEntry } from '../lib/mixin';

/**
 * Any class-like constructor MixinApi may be asked to inspect.
 * Intentionally loose: mixin-decorated classes carry additional static markers
 * (_mixinName, persistentFields, commands) that are checked via
 * property access rather than declared on this type.
 *
 * Exported so callers that thread a constructor into MixinApi
 * (composition validation hooks, stack-identity helpers) can name the
 * type without redeclaring the `Function & ...` shape locally.
 */
// eslint-disable-next-line @typescript-eslint/ban-types
export type AnyConstructor = Function & { prototype: unknown };

/**
 * A mixin name from anywhere in the **federated** namespace: the
 * kernel's {@link MixinName} union, or a capability pack's own
 * `_mixinName`.
 *
 * ⚠⚠ **Why this is not just `MixinName`.** `MixinName` is derived from
 * the `Mixins` const, which a pack may not edit — so as a *vocabulary*
 * it is structurally incomplete, and typing a name parameter with it
 * made a pack's honest question about its own mixin a compile error.
 * Packs worked around it with a local const and no call site
 * (`IMPROVABLE_MIXIN`, `MANA_POWERED_MIXIN`, `WORKING_MIXIN` are each
 * declared, documented — and unused).
 *
 * ⭐ `string & {}` keeps editor completion on the kernel's 169 names
 * while admitting a pack's. What it gives up is the compiler catching a
 * typo, and that check did not disappear — it moved to
 * `pnpm lint:mixin-names`, which reads every `_mixinName` on disk and so
 * can see what the type system never will. Same move as `requires:`:
 * **when the type system cannot see packs, the gate owns the
 * namespace.**
 */
// eslint-disable-next-line @typescript-eslint/ban-types
export type AnyMixinName = MixinName | (string & {});

/** Shape of a mixin constructor — what queryMixins() returns elements of. */
/**
 * One entry from {@link MixinApi.getPersistenceContributors}: a
 * prototype-chain layer that contributes serialization to the persistence
 * spine. `key` is the layer's stable name (its slice key in a record's
 * `state`); `fields` are that layer's OWN declared persistent fields (the
 * default slice); `captureSlice` / `hydrateSlice` are the optional non-field
 * hooks (`Container` / `Slotted`).
 */
export interface PersistenceContributor {
  key: string;
  fields: string[];
  captureSlice?: (host: Stuff, ctx: CaptureContext) => MixinSlice;
  hydrateSlice?: (
    host: Stuff,
    slice: MixinSlice,
    ctx: HydrateContext,
  ) => Promise<void>;
  /**
   * ⭐⭐ **A source that is not the host's own record**, declared by the
   * mixin and driven by the CLONE PIPELINE rather than by a restore —
   * so a host with no record at all is still filled. See
   * {@link HydrationSource}.
   *
   * ⚠ `hydrate` is the mixin's `hydrateFromSource` static, bound by
   * nothing: it takes the host and nothing else. The slice framework's
   * {@link HydrateContext} is an item-RECURSION seam
   * (`restoreItem`/`standUpKeyed`) that only `PersistableLogic` can
   * build, and the clone pipeline has nothing to build it from — so a
   * source hook is deliberately given the host alone rather than a
   * half-populated context.
   */
  source?: HydrationSource & {
    hydrate: (host: Stuff) => Promise<HydrateOutcome>;
  };
}

interface MixinClass {
  _mixinName?: string;
  /**
   * ⭐ How this mixin refuses, in the player's words — the pack-side
   * half of {@link MixinRefusals}. A kernel mixin's phrase lives in that
   * map; a PACK's mixin cannot edit it, so it declares the sentence
   * beside its name and {@link MixinApi.refusalFor} reads whichever
   * exists. `{}` is the target's `getPresentation()`, exactly as in the
   * kernel map.
   */
  _mixinRefusal?: string;
  /**
   * `'protocol'` on a verb protocol mixin — the method a verb calls, with
   * a refusing default (docs/subsystems/mixins.md § protocol mixins).
   * Absent on every other mixin. Read only by presentation surfaces (the
   * card's chips, Studio's palette, `help <verb>`).
   */
  _mixinKind?: 'protocol';
  name?: string;
  /** The unified field-metadata static. Was four parallel statics. */
  fieldMeta?: FieldMeta;
  /**
   * Modalities a mixin contributes to the sensorium when active.
   * Declared here (a known mixin static marker) so consumers —
   * `PerceptionLogic.walkAugmentedModalities` — read it off the
   * `getActiveMixins` result without a structural cast.
   */
  _grantsModalities?: readonly string[];
  prototype: unknown;
}

/**
 * Static API for mixin management and introspection.
 */
export class MixinApi {
  /**
   * Get all mixins applied to a class by walking the prototype chain.
   * Returns an array of constructor functions.
   *
   * @param constructor - The class constructor to inspect
   * @returns Array of mixin constructors
   */
  public static queryMixins(constructor: AnyConstructor): MixinClass[] {
    return [...MixinApi.#composedMixins(constructor)];
  }

  /**
   * ⭐ **Memoized composition.** A class's mixin list is a pure function
   * of the constructor — the prototype chain does not change under a
   * live class — so the walk runs once per class instead of once per
   * question. It was running on every `isX` narrowing anywhere in the
   * engine, and on every object of every bracket filter in a query.
   *
   * The memo is a `WeakMap` keyed on the constructor, which means HMR
   * needs no invalidation: a reloaded class is a **different**
   * constructor and simply gets its own entry, while the old one is
   * collected with the last object holding it.
   *
   * ⚠ Composition only. Shadows and augments are runtime facts about an
   * *instance* and are consulted by `hasMixin(host, …)` /
   * `getActiveMixins`, never here.
   */
  static #mixinMemo = new WeakMap<AnyConstructor, readonly MixinClass[]>();
  static #lowercaseMemo = new WeakMap<AnyConstructor, ReadonlySet<string>>();

  static #composedMixins(constructor: AnyConstructor): readonly MixinClass[] {
    const cached = MixinApi.#mixinMemo.get(constructor);
    if (cached) return cached;
    const mixins: MixinClass[] = [];
    let current: unknown = constructor;

    // Walk up the prototype chain
    while (current && current !== Object && (current as MixinClass).prototype) {
      const c = current as MixinClass;
      // Check if this level is a mixin (has _mixinName marker)
      if (
        Object.prototype.hasOwnProperty.call(c, '_mixinName') &&
        typeof c._mixinName === 'string'
      ) {
        mixins.push(c);
      }

      current = Object.getPrototypeOf(current);
    }

    const frozen: readonly MixinClass[] = mixins;
    MixinApi.#mixinMemo.set(constructor, frozen);
    return frozen;
  }

  /**
   * Every composed mixin name on `constructor`, **lowercased** — the key
   * space of the registry's composition index and of MQL's
   * `[mixin.<name>]` filter, which has always compared case-insensitively.
   *
   * Its own memo: the registry asks this on every register and
   * unregister, and the lowercasing is the part that would otherwise
   * repeat per object.
   */
  public static lowercasedMixinNames(
    constructor: AnyConstructor,
  ): ReadonlySet<string> {
    const cached = MixinApi.#lowercaseMemo.get(constructor);
    if (cached) return cached;
    const names = new Set<string>();
    for (const mixin of MixinApi.#composedMixins(constructor)) {
      const name = mixin._mixinName || mixin.name;
      if (name) names.add(name.toLowerCase());
    }
    MixinApi.#lowercaseMemo.set(constructor, names);
    return names;
  }

  /**
   * ⭐⭐ **The declared-mixin registry — the federated half of the mixin
   * namespace.**
   *
   * The kernel's {@link Mixins} const is a compile-time list, and for a
   * long time it was also the *only* answer to "is this a real mixin?".
   * That made one thing impossible: a **capability pack could not name
   * its own mixin in a `requires:`**, because the validator checked
   * `Object.values(Mixins)` and a pack may not edit a kernel list. The
   * runtime was never the problem — {@link queryMixins} walks the
   * prototype chain reading `_mixinName` and has never consulted the
   * const, which is why MQL's `[mixin.ShipmentDeskMixin]` has always
   * resolved a pack mixin. Only *validation* was kernel-bound.
   *
   * So the namespace has a second half, filled by `PackApi` at pack
   * **discovery** from each pack's `src/` — every `static _mixinName` it
   * declares, and the `static _mixinRefusal` beside it.
   *
   * ⚠⚠ **Discovery, not install, and that is load-bearing.** The first
   * cut registered at install time by walking `queryMixins` over each
   * class a pack's rows name — authoritative, and too late: the offline
   * command preload (a unit test, a stripped boot) parses every pack's
   * command views with nothing installed, so `ship.yaml`'s honest
   * `requires: [ShipmentDeskMixin]` failed to load. Discovery runs
   * first, always, and sees every declaration rather than only the
   * composed ones.
   *
   * ⚠ The kernel names are NOT copied in: {@link isDeclaredMixin} reads
   * the const directly, so there is one truth per half and no
   * synchronisation to get wrong.
   *
   * ⚠ **The namespace is flat, and this makes the collisions visible.**
   * Two packs may declare the same `_mixinName` and the second would
   * silently take the first's refusal phrase. `pnpm lint:mixin-names` is
   * the gate that refuses that at build time — it also refuses a
   * declaration it cannot read, which is what stops the reader
   * undercounting in silence. The day it fires on a real collision is
   * the day path-addressed mixins stop being over-engineering
   * (`docs/slates/platform/content-packs-slate.md` § RESOLVED).
   */
  static #declaredMixins = new Map<
    string,
    { refusal?: string; source?: string }
  >();

  /**
   * Record a capability pack's mixin as nameable.
   *
   * Called by `PackApi` for each `_mixinName` declared under a
   * discovered pack's `src/`. Idempotent; a name already recorded keeps
   * its first refusal phrase, and `lint:mixin-names` reports the
   * collision that made two registrations happen.
   *
   * @param name - the declared `_mixinName`
   * @param refusal - its `_mixinRefusal`, when it declares one
   * @param source - the pack id, for the collision report
   * @returns whether this call was the one that recorded it
   */
  public static registerPackMixin(
    name: string,
    refusal?: string,
    source?: string,
  ): boolean {
    if (name.length === 0 || MixinApi.#declaredMixins.has(name)) return false;
    MixinApi.#declaredMixins.set(name, { refusal, source });
    return true;
  }

  /**
   * Is `name` a mixin anything has actually declared — the kernel's
   * registry, or a discovered pack's `src/`?
   *
   * This is the check a `requires:` declaration is validated against. It
   * answers `false` for a typo, which is the whole point of the
   * mechanism, and `true` for a pack's own mixin, which is what it could
   * never do before.
   */
  public static isDeclaredMixin(name: string): boolean {
    if ((Object.values(Mixins) as string[]).includes(name)) return true;
    return MixinApi.#declaredMixins.has(name);
  }

  /**
   * The player-facing refusal sentence for a mixin, or `undefined` when
   * nobody wrote one.
   *
   * A pack's own `static _mixinRefusal` wins for a pack mixin; the
   * kernel's {@link MixinRefusals} map answers for a kernel one. A
   * caller with neither should fall back to a usable generic sentence
   * rather than a placeholder — worse copy, never a broken verb.
   *
   * `verb` is the verb that wanted it, for a mixin whose sentence depends on
   * what was asked of it.
   */
  public static refusalFor(name: string, verb?: string): string | undefined {
    const declared = MixinApi.#declaredMixins.get(name);
    if (declared?.refusal !== undefined) return declared.refusal;
    const own = MixinRefusals[name as MixinName];
    return typeof own === 'object' ? own[verb ?? ''] : own;
  }

  /**
   * Every mixin name a discovered pack declares, with where it came
   * from. The kernel's own names are not included — they are
   * {@link Mixins}. For reports and boot lines.
   */
  public static declaredPackMixins(): ReadonlyMap<
    string,
    { refusal?: string; source?: string }
  > {
    return new Map(MixinApi.#declaredMixins);
  }

  /**
   * Get all persistent fields from mixins applied to a class.
   * Walks the prototype chain collecting fields from all mixins.
   *
   * This is used by PersistApi to automatically sync fields without
   * requiring manual field lists in every class.
   *
   * @param constructor - The class constructor to inspect
   * @returns Array of persistent field names
   */
  public static getMixinFields(constructor: AnyConstructor): string[] {
    const mixins = this.queryMixins(constructor);
    const fields: string[] = [];

    for (const mixin of mixins) {
      if (mixin.fieldMeta && typeof mixin.fieldMeta === 'object') {
        for (const [field, entry] of Object.entries(mixin.fieldMeta)) {
          if (entry?.persistent === true) fields.push(field);
        }
      }
    }

    // Remove duplicates
    return Array.from(new Set(fields));
  }

  /**
   * Check if a class or Stuff instance uses a specific mixin.
   *
   * Two overloads:
   *
   * - `hasMixin(constructor, name)` — pure constructor check, walks
   *   the prototype chain. Used for static introspection.
   * - `hasMixin(stuffInstance, name)` — also walks shadows attached
   *   to the host. A host without the mixin but carrying a shadow
   *   that composes it returns true. This is what the Witness
   *   pattern relies on so that a shadow can opt into receiving
   *   notifications even when the host doesn't compose the
   *   relevant mixin itself.
   *
   * Usage:
   * ```typescript
   * import { Mixins } from './mixin';
   *
   * if (MixinApi.hasMixin(Player, Mixins.Named)) {
   *   // Player class composes NamedMixin
   * }
   *
   * if (MixinApi.hasMixin(somePlayerInstance, Mixins.Named)) {
   *   // The instance OR any shadow on it composes NamedMixin
   * }
   * ```
   */
  public static hasMixin(
    constructor: AnyConstructor,
    mixinName: AnyMixinName
  ): boolean;
  public static hasMixin(host: Stuff, mixinName: AnyMixinName): boolean;
  public static hasMixin(
    arg: AnyConstructor | Stuff,
    mixinName: AnyMixinName
  ): boolean {
    // A predicate's honest answer for a null/undefined host is `false`
    // — asked most often through the `isX` narrowers, whose callers may
    // hold an optional. A crash here (an async fire-and-forget path
    // asking about a gone actor) would be strictly worse information.
    if (arg == null) return false;
    if (typeof arg === 'function') {
      return this.#hasMixinOnConstructor(arg, mixinName);
    }
    const host = arg as Stuff;
    const shadowMap = ShadowApi.getAllShadows(host);
    for (const shadows of shadowMap.values()) {
      for (const sh of shadows) {
        if (
          this.#hasMixinOnConstructor(
            sh.constructor as AnyConstructor,
            mixinName
          )
        ) {
          return true;
        }
      }
    }
    return this.#hasMixinOnConstructor(
      host.constructor as AnyConstructor,
      mixinName
    );
  }

  static #hasMixinOnConstructor(
    constructor: AnyConstructor,
    mixinName: AnyMixinName
  ): boolean {
    for (const mixin of MixinApi.#composedMixins(constructor)) {
      const name = mixin._mixinName || mixin.name;
      if (name === mixinName) return true;
    }
    return false;
  }

  /**
   * Active-mixin substrate (augmentation Wave 1).
   *
   * Returns the set of mixin constructors currently "active" on
   * `stuff`. The substrate splits build-time composition from
   * runtime activation:
   *
   *   - Most mixins are NOT augment-gated (`_augmentGated !== true`).
   *     Native composition is sufficient — active iff composed.
   *   - Augment-gated mixins (`_augmentGated === true`) are active
   *     ONLY when an installed augment confers them via
   *     `AugmentMixin.confers()`.
   *
   * The walk is lazy in v1 (no cache); installing or removing an
   * augment takes effect on the next call. Future optimization
   * caches the set on the entity, invalidated on slot
   * occupy/release.
   *
   * The implementation looks at slot occupancy via
   * `SlotApi.getAllOccupants` for hosts that compose
   * `SlottedMixin`; non-slotted hosts have no augments and active
   * = composed for everything.
   */
  public static getActiveMixins(stuff: Stuff): readonly MixinClass[] {
    const composed = this.queryMixins(stuff.constructor as AnyConstructor);
    let conferredNames: Set<string> | null = null;
    const active: MixinClass[] = [];
    for (const mixin of composed) {
      const gated = (mixin as { _augmentGated?: boolean })._augmentGated;
      if (!gated) {
        active.push(mixin);
        continue;
      }
      if (conferredNames === null) {
        conferredNames = collectAugmentConferralNames(stuff);
      }
      const name = mixin._mixinName ?? mixin.name;
      if (name && conferredNames.has(name)) {
        active.push(mixin);
      }
    }
    return active;
  }

  /**
   * `getActiveMixins` membership predicate. Returns true iff a mixin
   * named `mixinName` is in the active set on `stuff`. For un-gated
   * mixins, equivalent to `hasMixin`; for gated ones, reflects
   * augment-toggled state.
   */
  public static isActive(stuff: Stuff, mixinName: string): boolean {
    return this.getActiveMixins(stuff).some(
      (m) => (m._mixinName ?? m.name) === mixinName,
    );
  }

  /**
   * Get the field-marshaller registry for a class — the map of
   * persistent-field names → marshaller templatePaths declared on
   * mixins / classes in the prototype chain.
   *
   * Walks the prototype chain concrete-class-first, so a subclass's
   * declaration wins over a base mixin's for the same field. The
   * returned map is keyed by field name; values are templatePath
   * strings that callers resolve via `StuffApi.findByTemplatePath`
   * at use time.
   *
   * Mirrors the shape of {@link getAllPersistentFields} and is the
   * companion lookup for `TemplateApplier` / `Document`'s
   * marshaller-aware coercion path.
   *
   * @param constructor - The class constructor to inspect
   * @returns Map of field name to marshaller templatePath
   */
  public static getAllFieldMarshallers(
    constructor: AnyConstructor
  ): Record<string, string> {
    const meta = MixinApi.getAllFieldMeta(constructor);
    const out: Record<string, string> = {};
    for (const [field, entry] of Object.entries(meta)) {
      if (typeof entry.marshaller === 'string') out[field] = entry.marshaller;
    }

    return out;
  }

  /**
   * Collect the settings-schema entries declared across a class's
   * prototype chain — the raw walk over each layer's own static
   * `settings` array, one `(entry, sourceMixin)` pair per declared
   * entry. Picks up `static settings` from both mixin layers (the
   * common case, provenance = `_mixinName`) AND from substrate
   * classes whose concept they own (provenance falls back to `name`,
   * then `<anonymous>`).
   *
   * Sibling of {@link getAllFieldMarshallers} — same mixin-static-slot
   * collection shape. Shared by `EnvironmentMixin` (whose
   * `collectSchema` wrapper layers duplicate-key validation on top)
   * and `ShellApi.resolveSetting`'s non-Environment fallback. The
   * duplicate-key throw is intentionally NOT here — that's settings
   * validation, which belongs in the Environment wrapper.
   *
   * @param constructor - The class constructor to inspect
   * @returns Array of `(entry, sourceMixin)` pairs in chain order
   */
  public static collectSettingsSchema(
    constructor: AnyConstructor
  ): Array<{ entry: SettingsSchemaEntry; sourceMixin: string }> {
    const out: Array<{ entry: SettingsSchemaEntry; sourceMixin: string }> = [];
    let current: unknown = constructor;

    while (current && current !== Object && (current as MixinClass).prototype) {
      const c = current as MixinClass & {
        settings?: SettingsSchemaEntry[];
      };
      if (
        Object.prototype.hasOwnProperty.call(c, 'settings') &&
        Array.isArray(c.settings)
      ) {
        const sourceMixin = c._mixinName ?? c.name ?? '<anonymous>';
        for (const entry of c.settings) {
          out.push({ entry, sourceMixin });
        }
      }
      current = Object.getPrototypeOf(current);
    }

    return out;
  }

  /**
   * Convert a lowerCamel field name to its PascalCase form — the
   * suffix used when deriving a method name from a field name (e.g.,
   * `'coords'` → `'Coords'`, so a hydrator can dispatch
   * `'set' + pascalCase('coords')` → `'setCoords'`).
   *
   * Used by `TemplateApplier` (Phase 1 `set<X>` / Phase 2
   * `apply<X>` dispatch) and `Zone.lookupField` (`get<X>` reflection).
   * Lives here because the field-name-to-method-name convention is
   * the same one `getAllPersistentFields` / `getAllInstructionFields`
   * presume — callers that introspect mixin field names also need
   * to derive method names from them.
   *
   * Empty string passes through unchanged.
   */
  public static pascalCase(field: string): string {
    return field.length === 0
      ? field
      : field[0]!.toUpperCase() + field.slice(1);
  }

  /**
   * Collect `static fieldMeta` from every layer of the prototype chain —
   * the one collector the four legacy ones become derivations of.
   *
   * Mirrors {@link getAllPersistentFields}'s four invariants exactly:
   * the same loop guard, `hasOwnProperty` at each level (the static is
   * inherited, so a subclass declaring its own would otherwise mask the
   * ancestry), a type guard on the value, and a terminal dedupe — here
   * expressed as first-write-wins into the accumulator rather than a
   * `Set`, because entries merge rather than collapse.
   *
   * **The merge is PROPERTY-level, first-declaration-wins per property**,
   * walking concrete class first. Not field-level. The distinction is
   * load-bearing rather than pedantic: `Weapon` declares a marshaller for
   * `mass` while `Tangible` declares `mass` persistent, so field-level
   * shadowing would make `Weapon`'s `{ marshaller }` replace
   * `{ persistent: true }` outright and **`mass` would stop persisting on
   * every weapon in the game** — silently. Per property: booleans
   * first-wins is a union (nothing declares `false`), `marshaller`
   * first-wins reproduces `getAllFieldMarshallers`, and
   * `ref`/`lifetime`/`inverse` first-wins is "a subclass may sharpen".
   *
   * **Key order is load-bearing.** Keys land in first-seen order, which
   * is concrete-first chain order — so
   * `Object.keys(meta).filter((k) => meta[k].persistent)` reproduces
   * `getAllPersistentFields` exactly, including the order
   * `TemplateApplier` Phase 1 applies fields in.
   *
   * @param constructor - The class constructor to inspect
   * @returns One merged entry per declared field, in chain order
   */
  public static getAllFieldMeta(constructor: AnyConstructor): FieldMeta {
    const out: FieldMeta = {};
    let current: unknown = constructor;

    while (current && current !== Object && (current as MixinClass).prototype) {
      const c = current as MixinClass & { fieldMeta?: FieldMeta };
      if (
        Object.prototype.hasOwnProperty.call(c, 'fieldMeta') &&
        c.fieldMeta &&
        typeof c.fieldMeta === 'object'
      ) {
        for (const [field, entry] of Object.entries(c.fieldMeta)) {
          if (!entry || typeof entry !== 'object') continue;
          const existing = out[field];
          if (!existing) {
            out[field] = { ...entry };
            continue;
          }
          // Fill only what no nearer layer already said.
          for (const [prop, value] of Object.entries(entry)) {
            if (!(prop in existing)) {
              (existing as Record<string, unknown>)[prop] = value;
            }
          }
        }
      }
      current = Object.getPrototypeOf(current);
    }

    return out;
  }

  /**
   * Get all persistent fields (from mixins and every class in the chain).
   *
   * A thin derivation of {@link getAllFieldMeta} — the chain walk, the
   * `hasOwnProperty` guard and the dedupe all live there now. The
   * signature is unchanged so the ~50 call sites did not move, and key
   * order is preserved (fieldMeta keys are collected concrete-first), so
   * this returns the same array in the same order it always did.
   *
   * @param constructor - The class constructor to inspect
   * @returns Array of all persistent field names (deduplicated)
   */
  public static getAllPersistentFields(constructor: AnyConstructor): string[] {
    const meta = MixinApi.getAllFieldMeta(constructor);
    return Object.keys(meta).filter((f) => meta[f]!.persistent === true);
  }

  /**
   * The persistence-spine per-mixin contributor walk — the sibling of
   * {@link getAllPersistentFields}, one entry per prototype-chain layer
   * that contributes serialization. Each entry names the layer (its
   * `_mixinName` or class name — the key its slice lands under in a
   * {@link PersistedRecord}'s `state`), that layer's OWN declared
   * persistent `fieldMeta` entries (the default-slice fields — NOT the aggregated
   * chain, so each layer's slice is independent), and its optional
   * `captureSlice` / `hydrateSlice` hooks (present on `Container` /
   * `Slotted`, which serialize non-field state).
   *
   * Walked concrete-class-first (chain order) and de-duplicated by key so
   * the first declaration of a key wins. `PersistableLogic` drives capture
   * and restore over this list.
   *
   * @param constructor - The class constructor to inspect
   * @returns One descriptor per contributing layer, in chain order
   */
  public static getPersistenceContributors(
    constructor: AnyConstructor,
  ): PersistenceContributor[] {
    const out: PersistenceContributor[] = [];
    const seen = new Set<string>();
    let current: unknown = constructor;

    while (current && current !== Object && (current as MixinClass).prototype) {
      const c = current as MixinClass & {
        captureSlice?: unknown;
        hydrateSlice?: unknown;
        hydrationSource?: unknown;
        hydrateFromSource?: unknown;
      };
      // OWN `_mixinName` only — the static is inherited, so a concrete
      // subclass (e.g. `ContentChest extends ContainerMixin(...)`) would
      // otherwise borrow its base mixin's name as its key, colliding with
      // that mixin's real layer. Fall back to the class name for concrete
      // (non-mixin) layers.
      const ownMixinName = Object.prototype.hasOwnProperty.call(
        c,
        '_mixinName',
      )
        ? c._mixinName
        : undefined;
      const key = ownMixinName || c.name;
      // This walk deliberately keeps its own per-LAYER traversal rather
      // than reading the flattened `getAllFieldMeta` map: it needs each
      // layer's own `_mixinName` ownership (the key its slice lands
      // under in a PersistedRecord), which flattening loses. Only the
      // field list moves to `fieldMeta`.
      const ownMeta =
        Object.prototype.hasOwnProperty.call(c, 'fieldMeta') &&
        c.fieldMeta &&
        typeof c.fieldMeta === 'object'
          ? c.fieldMeta
          : null;
      const ownFields = ownMeta
        ? Object.keys(ownMeta).filter((f) => ownMeta[f]?.persistent === true)
        : [];
      const hasCapture =
        Object.prototype.hasOwnProperty.call(c, 'captureSlice') &&
        typeof c.captureSlice === 'function';
      const hasRestore =
        Object.prototype.hasOwnProperty.call(c, 'hydrateSlice') &&
        typeof c.hydrateSlice === 'function';
      // ⭐ A layer that declares ONLY a source — no persistent fields of
      // its own, no `captureSlice` — is a contributor too. Without this
      // arm the walk would silently drop it, which is the dead-row
      // failure class this build exists to remove.
      const hasSource =
        Object.prototype.hasOwnProperty.call(c, 'hydrationSource') &&
        c.hydrationSource !== null &&
        typeof c.hydrationSource === 'object' &&
        Object.prototype.hasOwnProperty.call(c, 'hydrateFromSource') &&
        typeof c.hydrateFromSource === 'function';
      if (
        key &&
        !seen.has(key) &&
        (ownFields.length > 0 || hasCapture || hasSource)
      ) {
        seen.add(key);
        out.push({
          key,
          fields: ownFields,
          captureSlice: hasCapture
            ? (c.captureSlice as PersistenceContributor['captureSlice'])
            : undefined,
          hydrateSlice: hasRestore
            ? (c.hydrateSlice as PersistenceContributor['hydrateSlice'])
            : undefined,
          source: hasSource
            ? {
                ...(c.hydrationSource as HydrationSource),
                hydrate: c.hydrateFromSource as (
                  host: Stuff,
                ) => Promise<HydrateOutcome>,
              }
            : undefined,
        });
      }
      current = Object.getPrototypeOf(current);
    }

    return out;
  }

  /**
   * Type-predicate narrowing helpers.
   *
   * Each predicate performs a runtime mixin check and threads the matching
   * interface into TypeScript's control-flow narrowing:
   *
   * ```ts
   * if (MixinApi.isContainer(obj)) {
   *   obj.getContents(); // obj is Stuff & Container here
   * }
   * ```
   *
   * Prefer these over `hasMixin(obj.constructor, Mixins.X)` + cast when the
   * goal is to call interface methods on the narrowed object. `hasMixin`
   * remains the primitive for dynamic introspection (iterating queryMixins).
   */

  public static isContainer(obj: Stuff): obj is Stuff & Container {
    return this.hasMixin(obj, Mixins.Container);
  }

  /**
   * ⭐ **The one open-container rule.** A container whose contents are
   * exposed to the space it stands in: the glass rack's coupes, the
   * floor stock's kegs, a crate of limes. Everything that means "you can
   * reach/see one level into that" asks THIS — `PerceptionApi.canReach`,
   * the `peers` scope walk, `mustBeInLocation`, `VisionModality` — so
   * the four can never disagree about what is exposed.
   *
   * Two exclusions, both load-bearing:
   * - **A shut container hides its contents.** Non-`Sealable` is always
   *   open (a rack has no lid); a `Sealable` that is closed is opaque.
   * - **A container that is an ACTOR is never transparent.** You cannot
   *   reach into another actor's pockets, so an `Agent` is excluded even
   *   standing open.
   *
   * ⭐⭐ **That exclusion is a BRANCH question, and it reads as one now.**
   * It used to be three mixin predicates —
   * `isCommandGiver || isHasInteractive || isOrganism` — which were three
   * proxies for *is this an actor*, and the `Agent` branch says it
   * outright. The two command-source mixins only ever added `Login`,
   * which is an `Idea` and never a container in a room.
   *
   * ⚠⚠ And `isOrganism` over-reached. It was put there for a real reason
   * — *"keying only on CommandGiver/HasInteractive left every
   * non-commandable creature's inventory transparent: a pack animal's
   * panniers were public"* — and the branch keeps that fixed, because a
   * pack animal is a `Creature` and therefore an `Agent`. What it also
   * did was exclude anything merely ALIVE, and apiculture's beehive is
   * the first living thing in the game that is matter you reach into: the
   * colony IS the organism, so the hive was excluded from its own
   * contents. `look in hive` showed nothing, nothing inside it was
   * reachable, and the MQL `peers` walk would not enter it.
   *
   * ⭐ The blast radius of the change is exactly two classes in the tree
   * — `Creature` (vitals, an Agent, still excluded) and `Hive` (a Thing,
   * newly admitted) — which is the measurement that made it safe to touch
   * a rule four subsystems ask.
   */
  public static isOpenContainer(obj: Stuff): obj is Stuff & Container {
    if (!this.isContainer(obj)) return false;
    // An actor's insides are its own, and the OBJECT answers whether it
    // is one. ⚠ Not `instanceof Agent`: `MixinApi` sits BELOW the branch
    // classes, and importing one here is a cycle —
    // `mixin → Agent → Stuff → … → mixin` — which leaves `Stuff`
    // undefined and takes 176 test files down with
    // `Class extends value undefined`. That cycle is almost certainly
    // why this was three mixin predicates in the first place.
    if (obj.isAgent()) return false;
    return !(this.isSealable(obj) && !obj.isOpen());
  }

  public static isContainable(obj: Stuff): obj is Stuff & Containable {
    return this.hasMixin(obj, Mixins.Containable);
  }

  /** Has a size — a form, a box, a bulk, a fit (size and carrying W10g). */
  public static isShaped(obj: Stuff): obj is Stuff & Shaped {
    return this.hasMixin(obj, Mixins.Shaped);
  }

  public static isPlacing(obj: Stuff): obj is Stuff & Placing {
    return this.hasMixin(obj, Mixins.Placing);
  }

  /** A thing that declares and mints compartments of its own. */
  public static isChambered(obj: Stuff): obj is Stuff & Chambered {
    return this.hasMixin(obj, Mixins.Chambered);
  }

  public static isCoolbox(
    obj: Stuff,
  ): obj is Stuff & Coolbox & Container & Thermal & Sealable {
    return this.hasMixin(obj, Mixins.Coolbox);
  }

  public static isClimateControl(
    obj: Stuff,
  ): obj is Stuff & ClimateControl & Container & Atmospheric & Powered {
    return this.hasMixin(obj, Mixins.ClimateControl);
  }

  public static isMobile(obj: Stuff): obj is Stuff & Mobile {
    return this.hasMixin(obj, Mixins.Mobile);
  }

  public static isSensor(obj: Stuff): obj is Stuff & Sensor {
    return this.hasMixin(obj, Mixins.Sensor);
  }

  public static isVocal(obj: Stuff): obj is Stuff & Vocal {
    return this.hasMixin(obj, Mixins.Vocal);
  }

  public static isAether(obj: Stuff): obj is Stuff & Aether {
    return this.hasMixin(obj, Mixins.Aether);
  }

  /** Does `obj` run on stored electrical energy (aether-devices D5)? */
  public static isBattery(obj: Stuff): obj is Stuff & Battery {
    return this.hasMixin(obj, Mixins.Battery);
  }

  /** Does `obj` host aether software (apps)? Composition, not tuning. */
  public static isAetherHost(obj: Stuff): obj is Stuff & AetherHost {
    return this.hasMixin(obj, Mixins.AetherHost);
  }

  /** ⭐ Does `obj` have a line at the Exchange (a player body)? */
  public static isHasLine(obj: Stuff): obj is Stuff & HasLine {
    return this.hasMixin(obj, Mixins.HasLine);
  }

  /** ⭐ Borne by a person, does `obj` show their line (a phone, an implant, a travel card)? */
  public static isLineCarrier(obj: Stuff): obj is Stuff & LineCarrier {
    return this.hasMixin(obj, Mixins.LineCarrier);
  }

  /** ⭐ Is `obj` the works apps ride on, and that sells them (`AppWorksMixin`, a protocol)? */
  public static isAppWorks(obj: Stuff): obj is Stuff & AppWorks {
    return this.hasMixin(obj, Mixins.AppWorks);
  }

  /** Does `obj` carry a maker's mark? */
  public static isBranded(obj: Stuff): obj is Stuff & Branded {
    return this.hasMixin(obj, Mixins.Branded);
  }

  public static isAetherHosted(obj: Stuff): obj is Stuff & AetherHosted {
    return this.hasMixin(obj, Mixins.AetherHosted);
  }

  public static isComms(obj: Stuff): obj is Stuff & Comms {
    return this.hasMixin(obj, Mixins.Comms);
  }

  public static isForums(obj: Stuff): obj is Stuff & Forums {
    return this.hasMixin(obj, Mixins.Forums);
  }

  public static isCalendarKeeping(obj: Stuff): obj is Stuff & CalendarKeeping {
    return this.hasMixin(obj, Mixins.Calendar);
  }

  public static isPrescription(obj: Stuff): obj is Stuff & Prescription {
    return this.hasMixin(obj, Mixins.Prescription);
  }

  public static isNamed(obj: Stuff): obj is Stuff & Named {
    return this.hasMixin(obj, Mixins.Named);
  }

  public static isGendered(obj: Stuff): obj is Stuff & Gendered {
    return this.hasMixin(obj, Mixins.Gendered);
  }

  public static isPersona(obj: Stuff): obj is Stuff & Persona {
    return this.hasMixin(obj, Mixins.Persona);
  }

  /** ⭐ A person who knows languages (culture-language D3) — every Character; an animal is not one. */
  @CallSecurity(SecurityPolicies.Public)
  public static isLinguist(obj: Stuff): obj is Stuff & Linguist {
    return this.hasMixin(obj, Mixins.Linguist);
  }

  public static isDispositioned(obj: Stuff): obj is Stuff & Dispositioned {
    return this.hasMixin(obj, Mixins.Dispositioned);
  }

  /**
   * A SAMPLE — a lot that says where it was taken, by whom and when
   * (`SampledMixin`).
   */
  public static isSampled(obj: Stuff): obj is Stuff & Sampled {
    return this.hasMixin(obj, Mixins.Sampled);
  }

  public static isAdvancing(obj: Stuff): obj is Stuff & Advancing {
    return this.hasMixin(obj, Mixins.Advancement);
  }

  public static isVisible(obj: Stuff): obj is Stuff & Visible {
    return this.hasMixin(obj, Mixins.Visible);
  }

  public static isPerceptible(obj: Stuff): obj is Stuff & Perceptible {
    return this.hasMixin(obj, Mixins.Perceptible);
  }

  /** Does `obj` carry a concealment level (presence-concealment)? */
  public static isConcealable(obj: Stuff): obj is Stuff & Concealable {
    return this.hasMixin(obj, Mixins.Concealable);
  }

  /** Can `obj` enter a dynamic `hide` state (the actor-side concealment)? */
  public static isHiding(obj: Stuff): obj is Stuff & Hiding {
    return this.hasMixin(obj, Mixins.Hiding);
  }

  /** Is `obj` a self-resolving trap/hazard (springs at a traverse/interact)? */
  public static isHazard(obj: Stuff): obj is Stuff & Hazard {
    return this.hasMixin(obj, Mixins.Hazard);
  }

  /** Does `obj` stand on the ground — has it a step to take and a fall to have? */
  @CallSecurity(SecurityPolicies.Public)
  public static isFooting(obj: Stuff): obj is Stuff & Footing {
    return this.hasMixin(obj, Mixins.Footing);
  }

  public static isDetailed(obj: Stuff): obj is Stuff & Detailed {
    return this.hasMixin(obj, Mixins.Detailed);
  }

  public static isPropertied(obj: Stuff): obj is Stuff & Propertied {
    return this.hasMixin(obj, Mixins.Propertied);
  }

  public static isCommandGiver(obj: Stuff): obj is Stuff & CommandGiver {
    return this.hasMixin(obj, Mixins.CommandGiver);
  }

  public static isFocused(obj: Stuff): obj is Stuff & Focused {
    return this.hasMixin(obj, Mixins.Focused);
  }

  public static isExitable(obj: Stuff): obj is Stuff & Exitable {
    return this.hasMixin(obj, Mixins.Exitable);
  }

  public static isCredentialWallet(
    obj: Stuff,
  ): obj is Stuff & CredentialWallet {
    return this.hasMixin(obj, Mixins.CredentialWallet);
  }

  /** A screen that shows one source to everyone who can see it (`DisplayMixin`). */
  public static isDisplay(obj: Stuff): obj is Stuff & Display {
    return this.hasMixin(obj, Mixins.Display);
  }

  public static isSealable(obj: Stuff): obj is Stuff & Sealable {
    return this.hasMixin(obj, Mixins.Sealable);
  }

  /** Opens by an amount and logs who set it (water-supply D12). */
  public static isThrottleable(obj: Stuff): obj is Stuff & Sealable & Throttleable {
    return this.hasMixin(obj, Mixins.Throttleable);
  }

  public static isPlumbed(obj: Stuff): obj is Stuff & Plumbed {
    return this.hasMixin(obj, Mixins.Plumbed);
  }

  public static isIrrigating(obj: Stuff): obj is Stuff & Irrigating {
    return this.hasMixin(obj, Mixins.Irrigating);
  }

  public static isSwitchable(obj: Stuff): obj is Stuff & Switchable {
    return this.hasMixin(obj, Mixins.Switchable);
  }

  /** Is `obj` an electrical source (held at a potential)? */
  public static isEnergized(obj: Stuff): obj is Stuff & Energized {
    return this.hasMixin(obj, Mixins.Energized);
  }

  public static isLockable(obj: Stuff): obj is Stuff & Lockable {
    return this.hasMixin(obj, Mixins.Lockable);
  }

  public static isFoldable(obj: Stuff): obj is Stuff & Foldable {
    return this.hasMixin(obj, Mixins.Foldable);
  }

  public static isTearable(obj: Stuff): obj is Stuff & Tearable {
    return this.hasMixin(obj, Mixins.Tearable);
  }

  public static isTimekeeping(obj: Stuff): obj is Stuff & Timekeeping {
    return this.hasMixin(obj, Mixins.Timekeeping);
  }

  /** Keeps its own time, and so goes wrong. */
  @CallSecurity(SecurityPolicies.Public)
  public static isClockDrifting(obj: Stuff): obj is Stuff & ClockDrifting {
    return this.hasMixin(obj, Mixins.ClockDrifting);
  }

  /** Runs down until it is wound. */
  @CallSecurity(SecurityPolicies.Public)
  public static isWindable(obj: Stuff): obj is Stuff & Windable {
    return this.hasMixin(obj, Mixins.Windable);
  }

  /** Goes off when what it was asked for comes due: a span run down, or an hour. */
  @CallSecurity(SecurityPolicies.Public)
  public static isReminding(obj: Stuff): obj is Stuff & Reminding {
    return this.hasMixin(obj, Mixins.Reminding);
  }

  /** Counts up from a start. */
  @CallSecurity(SecurityPolicies.Public)
  public static isStopwatch(obj: Stuff): obj is Stuff & Stopwatch {
    return this.hasMixin(obj, Mixins.Stopwatch);
  }

  public static isCartesianCoordinates(obj: Stuff): obj is Stuff & CartesianCoordinates {
    return this.hasMixin(obj, Mixins.CartesianCoordinates);
  }

  public static isSphericalCoordinates(obj: Stuff): obj is Stuff & SphericalCoordinates {
    return this.hasMixin(obj, Mixins.SphericalCoordinates);
  }

  public static isAroundSaveHook(obj: Stuff): obj is Stuff & AroundSaveHook {
    return this.hasMixin(obj, Mixins.AroundSaveHook);
  }

  public static isAroundDeleteHook(obj: Stuff): obj is Stuff & AroundDeleteHook {
    return this.hasMixin(obj, Mixins.AroundDeleteHook);
  }

  public static isHasInteractive(obj: Stuff): obj is Stuff & HasInteractive {
    return this.hasMixin(obj, Mixins.HasInteractive);
  }

  /**
   * Narrows to *this host carries client state* — the mechanism, with
   * no claim about which keys exist. Reach for it when you only
   * get/set/push a key whose declaration you do not own.
   */
  public static isClientState(obj: Stuff): obj is Stuff & ClientState {
    return this.hasMixin(obj, Mixins.ClientState);
  }

  /**
   * Narrows to *this app carries a stream* (broadcast-ready D1; broadcast
   * W7): an installed Rodney (`RodneyApp`), never a body — find a person's
   * on their own `getHostedApps()`. ⚠ Composition, not permission: whether
   * one may RUN `rodney` is the program it runs and that program's pen
   * (`requiresProgram`, D12).
   */
  public static isBroadcastHost(obj: Stuff): obj is Stuff & BroadcastHost {
    return this.hasMixin(obj, Mixins.Broadcast);
  }

  /**
   * Narrows to *this app keeps a broadcast's record* (broadcast D1) — the
   * log of chapters, marks, cuts and signals. Composed on `RodneyApp`,
   * wherever `BroadcastMixin` is.
   */
  public static isBroadcastRecorder(obj: Stuff): obj is Stuff & RecordingHost {
    return this.hasMixin(obj, Mixins.BroadcastRecord);
  }

  /**
   * Narrows to *our client renders this host*. ⭐ The right narrow for
   * any reader of the `cockpit.*` / `console.*` / `cards.*` keyspace:
   * those keys are one client's vocabulary, so a host without this
   * mixin genuinely does not have them and `getClientState` would
   * throw rather than return a default.
   */
  public static isSaxonbergClient(
    obj: Stuff,
  ): obj is Stuff & SaxonbergClient {
    return this.hasMixin(obj, Mixins.SaxonbergClient);
  }

  public static isEnvironment(obj: Stuff): obj is Stuff & Environment {
    return this.hasMixin(obj, Mixins.Environment);
  }

  public static isAlias(obj: Stuff): obj is Stuff & Alias {
    return this.hasMixin(obj, Mixins.Alias);
  }

  public static isContacts(obj: Stuff): obj is Stuff & Contacts {
    return this.hasMixin(obj, Mixins.Contacts);
  }

  public static isNotifyPolicy(obj: Stuff): obj is Stuff & NotifyPolicy {
    return this.hasMixin(obj, Mixins.NotifyPolicy);
  }

  /** A person who decides what others see about them (privacy-holes D8). */
  public static isPrivacy(obj: Stuff): obj is Stuff & Privacy {
    return this.hasMixin(obj, Mixins.Privacy);
  }

  public static isSubjectSubscriber(
    obj: Stuff,
  ): obj is Stuff & SubjectSubscriber {
    return this.hasMixin(obj, Mixins.SubjectSubscriber);
  }

  public static isSoul(obj: Stuff): obj is Stuff & Soul {
    return this.hasMixin(obj, Mixins.Soul);
  }

  public static isAcquaintance(obj: Stuff): obj is Stuff & Acquaintance {
    return this.hasMixin(obj, Mixins.Acquaintance);
  }

  public static isWorkspace(obj: Stuff): obj is Stuff & Workspace {
    return this.hasMixin(obj, Mixins.Workspace);
  }

  public static isAuthor(obj: Stuff): obj is Stuff & Author {
    return this.hasMixin(obj, Mixins.Author);
  }

  public static isPerceiver(obj: Stuff): obj is Stuff & Perceiver {
    return this.hasMixin(obj, Mixins.Perceiver);
  }

  public static isScryable(obj: Stuff): obj is Stuff & Scryable {
    return this.hasMixin(obj, Mixins.Scryable);
  }

  public static isSubscriptionSource(obj: Stuff): obj is Stuff & SubscriptionSource {
    return this.hasMixin(obj, Mixins.SubscriptionSource);
  }

  public static isSingleton(obj: Stuff): obj is Stuff & Singleton {
    return this.hasMixin(obj, Mixins.Singleton);
  }

  public static isLocationZone(obj: Stuff): obj is Stuff & LocationZone {
    return this.hasMixin(obj, Mixins.LocationZone);
  }

  public static isPositioned(obj: Stuff): obj is Stuff & Positioned {
    return this.hasMixin(obj, Mixins.Positioned);
  }

  public static isVoyaging(obj: Stuff): obj is Stuff & Positioned & Voyaging {
    return this.hasMixin(obj, Mixins.Voyaging);
  }

  /** ⭐ A river's line as a frame (river D2). */
  public static isLineFrame(obj: Stuff): obj is Stuff & LineFrame {
    return this.hasMixin(obj, Mixins.LineFrame);
  }

  /** ⭐ A boat floating in a place's water (river W16) — the transport mod's `Boat`. */
  public static isSmallCraft(obj: Stuff): obj is Stuff & SmallCraft {
    return this.hasMixin(obj, Mixins.SmallCraft);
  }

  /** ⭐ The end of a line in somebody's hand (river W16) — a bow line, a lifeline. */
  public static isTetherEnd(obj: Stuff): obj is Stuff & TetherEnd {
    return this.hasMixin(obj, Mixins.TetherEnd);
  }

  /** ⭐ A landing somebody keeps a book for — a harbor quay. */
  public static isBerthing(obj: Stuff): obj is Stuff & Berthing {
    return this.hasMixin(obj, Mixins.Berthing);
  }

  /** ⭐ A thing that says what you owe — a harbor office's book. */
  public static isPayable(obj: Stuff): obj is Stuff & Payable {
    return this.hasMixin(obj, Mixins.Payable);
  }

  /** ⭐ A thing let by the day — a hired boat. */
  public static isHirable(obj: Stuff): obj is Stuff & Hirable {
    return this.hasMixin(obj, Mixins.Hirable);
  }

  /** ⭐ A thing with something for sale — what `buy` speaks to. */
  public static isForSale(obj: Stuff): obj is Stuff & ForSale {
    return this.hasMixin(obj, Mixins.ForSale);
  }

  /** ⭐ A place that answers a hail — a harbor office. */
  public static isHailable(obj: Stuff): obj is Stuff & Hailable {
    return this.hasMixin(obj, Mixins.Hailable);
  }

  /** ⭐ A bell or signal you strike (river W16), which remembers when. */
  public static isRingable(obj: Stuff): obj is Stuff & Ringable {
    return this.hasMixin(obj, Mixins.Ringable);
  }

  /** ⭐ Water that MOVES (river W14) — a river's reaches; still water composes none of it. */
  public static isMovingWater(obj: Stuff): obj is Stuff & MovingWater & WaterPlace & Container {
    return this.hasMixin(obj, Mixins.MovingWater);
  }

  /** A fixed place standing at a position on a frame (river W13) — a quay or a towpath on a river's line. */
  public static isFrameSited(obj: Stuff): obj is Stuff & FrameSited {
    return this.hasMixin(obj, Mixins.FrameSited);
  }

  /** A thing that moves along a trajectory (river D41) — a ship, a moving place. */
  public static isMoving(obj: Stuff): obj is Stuff & Moving & Positioned {
    return this.hasMixin(obj, Mixins.Moving);
  }

  /** ⭐ A place whose position is a variable (river D4). */
  public static isMovingPlace(obj: Stuff): obj is Stuff & MovingPlace & Moving & Positioned & Container & Exitable {
    return this.hasMixin(obj, Mixins.MovingPlace);
  }

  /** ⭐ The zone of a moving place (river D38). */
  public static isMovingZone(obj: Stuff): obj is Stuff & MovingZone {
    return this.hasMixin(obj, Mixins.MovingZone);
  }

  public static isCharted(obj: Stuff): obj is Stuff & Charted {
    return this.hasMixin(obj, Mixins.Charted);
  }

  public static isAdornable(obj: Stuff): obj is Stuff & Adornable {
    return this.hasMixin(obj, Mixins.Adornable);
  }

  public static isAdornment(obj: Stuff): obj is Stuff & Adornment {
    return this.hasMixin(obj, Mixins.Adornment);
  }

  public static isAmbientLit(obj: Stuff): obj is Stuff & AmbientLit {
    return this.hasMixin(obj, Mixins.AmbientLit);
  }

  public static isLightSource(obj: Stuff): obj is Stuff & LightSource {
    return this.hasMixin(obj, Mixins.LightSource);
  }

  public static isAudible(obj: Stuff): obj is Stuff & Audible {
    return this.hasMixin(obj, Mixins.Audible);
  }

  public static isSoundSource(obj: Stuff): obj is Stuff & SoundSource {
    return this.hasMixin(obj, Mixins.SoundSource);
  }

  public static isAugment(obj: Stuff): obj is Stuff & Augment {
    return this.hasMixin(obj, Mixins.Augment);
  }

  public static isPerception(obj: Stuff): obj is Stuff & Perception {
    return this.hasMixin(obj, Mixins.Perception);
  }

  public static isTangible(obj: Stuff): obj is Stuff & Tangible {
    return this.hasMixin(obj, Mixins.Tangible);
  }

  public static isDyed(obj: Stuff): obj is Stuff & Dyed {
    return this.hasMixin(obj, Mixins.Dyed);
  }

  public static isConstructed(obj: Stuff): obj is Stuff & Constructed {
    return this.hasMixin(obj, Mixins.Constructed);
  }

  public static isOrganism(obj: Stuff): obj is Stuff & Organism {
    return this.hasMixin(obj, Mixins.Organism);
  }


  // ── The species capabilities (species build, plan N2) ──
  // Each takes the species a caller holds (or `null` — a body with no
  // species, or a cold one) and answers false for an absent capability.

  /** A people's kind: the law's rules about persons apply to its members. */
  public static hasPersonhood(obj: Stuff | null | undefined): obj is Species & Personhood {
    return this.hasMixin(obj as Stuff, Mixins.Personhood);
  }

  /** A kind that can suffer (a marker). */
  public static hasSentience(obj: Stuff | null | undefined): obj is Species & Sentience {
    return this.hasMixin(obj as Stuff, Mixins.Sentience);
  }

  /** A kind with a mind, and what feeds it. */
  public static hasMind(obj: Stuff | null | undefined): obj is Species & Mind {
    return this.hasMixin(obj as Stuff, Mixins.Mind);
  }

  /** A kind that perceives — its channels and their profiles. */
  public static hasSenses(obj: Stuff | null | undefined): obj is Species & Senses {
    return this.hasMixin(obj as Stuff, Mixins.Senses);
  }

  /** A kind that sleeps, and how. */
  public static hasSleep(obj: Stuff | null | undefined): obj is Species & Sleep {
    return this.hasMixin(obj as Stuff, Mixins.Sleep);
  }

  /** A kind whose bodies produce waste (sanitation N2). */
  @CallSecurity(SecurityPolicies.Public)
  public static hasWaste(obj: Stuff | null | undefined): obj is Species & Waste {
    return this.hasMixin(obj as Stuff, Mixins.Waste);
  }

  /** A kind that can be handled, asked and fed. */
  public static hasTractability(obj: Stuff | null | undefined): obj is Species & Tractability {
    return this.hasMixin(obj as Stuff, Mixins.Tractability);
  }

  /** A kind that lives in a water. */
  public static hasHabitat(obj: Stuff | null | undefined): obj is Species & HabitatCapability {
    return this.hasMixin(obj as Stuff, Mixins.Habitat);
  }

  /** A kind whose living body runs — vitals, blood, temperature, moult, scent. */
  public static hasPhysiology(obj: Stuff | null | undefined): obj is Species & Physiology {
    return this.hasMixin(obj as Stuff, Mixins.Physiology);
  }

  /** A kind on a schedule — breeding season and conditions. */
  public static hasPhenology(obj: Stuff | null | undefined): obj is Species & Phenology {
    return this.hasMixin(obj as Stuff, Mixins.Phenology);
  }

  /** A kind that fights with its body. */
  public static hasNaturalWeapons(obj: Stuff | null | undefined): obj is Species & NaturalWeapons {
    return this.hasMixin(obj as Stuff, Mixins.NaturalWeapons);
  }

  /** A kind that moves in its own way — its word for a mode (*slithers*). */
  public static hasGait(obj: Stuff | null | undefined): obj is Species & Gait {
    return this.hasMixin(obj as Stuff, Mixins.Gait);
  }

  /** A node of the living tree — a species or a rung (species W5, N5). */
  public static isFieldMarked(obj: Stuff | null | undefined): obj is Stuff & FieldMarked {
    return this.hasMixin(obj as Stuff, Mixins.FieldMarked);
  }

  public static isVitals(obj: Stuff): obj is Stuff & Vitals {
    return this.hasMixin(obj, Mixins.Vitals);
  }

  /** Carries dirt by kind on the layer an act reached — a garment, a
   * body (per part), a floor, a pane, a pot (cleanliness D1). */
  public static isSoilable(obj: Stuff): obj is Stuff & Soilable {
    return this.hasMixin(obj, Mixins.Soilable);
  }

  /** A built-in fire with a flue that soots (cleanliness D18). */
  public static isFlued(obj: Stuff): obj is Stuff & Flued & Burner {
    return this.hasMixin(obj, Mixins.Flued);
  }

  /**
   * A participant with no body that can act on matter — a shade today,
   * and the deferred prison skin later.
   */
  public static isIncorporeal(obj: Stuff): obj is Stuff & Incorporeal {
    return this.hasMixin(obj, Mixins.Incorporeal);
  }

  /**
   * A body that runs a postmortem clock — decay, forensic readability, and
   * the "don't collect me yet" eviction veto.
   */
  public static isPostmortem(obj: Stuff): obj is Stuff & Postmortem {
    return this.hasMixin(obj, Mixins.Postmortem);
  }

  public static isReserved(obj: Stuff): obj is Stuff & Reserved {
    return this.hasMixin(obj, Mixins.Reserved);
  }

  /**
   * A living thing with taps — a renewable yield its species authors,
   * drawn by an act. A cow, a hive, a sap-bearing tree.
   */
  public static isProducing(obj: Stuff): obj is Stuff & Producing {
    return this.hasMixin(obj, Mixins.Producing);
  }

  public static isLoadBearing(obj: Stuff): obj is Stuff & LoadBearing {
    return this.hasMixin(obj, Mixins.LoadBearing);
  }

  /** ⭐ A body the water can float or sink (`BuoyantMixin`). */
  public static isBuoyant(obj: Stuff): obj is Stuff & Buoyant {
    return this.hasMixin(obj, Mixins.Buoyant);
  }

  /** ⭐ A body that eats (`EatingMixin`) — what the `eat` verb asks. */
  public static isEating(obj: Stuff): obj is Stuff & Eating {
    return this.hasMixin(obj, Mixins.Eating);
  }

  /** ⭐ A person, who sits down to a meal and may be offered one (`DiningMixin`). */
  @CallSecurity(SecurityPolicies.Public)
  public static isDining(obj: Stuff): obj is Stuff & Dining {
    return this.hasMixin(obj, Mixins.Dining);
  }

  /** ⭐ A person, who may say what they don't eat (`DietaryMixin`). */
  @CallSecurity(SecurityPolicies.Public)
  public static isDietary(obj: Stuff): obj is Stuff & Dietary {
    return this.hasMixin(obj, Mixins.Dietary);
  }

  public static isMetabolic(obj: Stuff): obj is Stuff & Metabolic {
    return this.hasMixin(obj, Mixins.Metabolic);
  }

  /** A body with a bladder and a bowel — it fills, and feels it (sanitation N1). */
  @CallSecurity(SecurityPolicies.Public)
  public static isElimination(obj: Stuff): obj is Stuff & Elimination {
    return this.hasMixin(obj, Mixins.Elimination);
  }

  /** A weapon that stores its energy somewhere other than your arm. */
  public static isLauncher(obj: Stuff): obj is Stuff & Launcher {
    return this.hasMixin(obj, Mixins.Launcher);
  }

  public static isThermal(obj: Stuff): obj is Stuff & Thermal {
    return this.hasMixin(obj, Mixins.Thermal);
  }

  /** A body that works and tires by working — every `Creature`. */
  public static isExerting(obj: Stuff): obj is Stuff & Exerting {
    return this.hasMixin(obj, Mixins.Exerting);
  }

  /**
   * A body that REGULATES its temperature rather than merely having one.
   * The narrowing the caster-heat seam needed: `absorbHeatLoad` is a fact
   * about a regulating body, and an object that is merely `Thermal` takes
   * joules through `depositHeat` instead.
   */
  public static isThermalRegulation(
    obj: Stuff,
  ): obj is Stuff & ThermalRegulation {
    return this.hasMixin(obj, Mixins.ThermalRegulation);
  }

  /**
   * A body that carries sleep pressure on its own clock (organism-sleep) —
   * the `sleep` stock's level, its alarm and its rule.
   */
  public static isSleepRegulation(
    obj: Stuff,
  ): obj is Stuff & SleepRegulation {
    return this.hasMixin(obj, Mixins.SleepRegulation);
  }

  /** A mind (mind D1) — the equanimity meter, its spend, its readers. */
  public static isEquanimity(obj: Stuff): obj is Stuff & Equanimity {
    return this.hasMixin(obj, Mixins.Equanimity);
  }

  public static isWet(obj: Stuff): obj is Stuff & Wet {
    return this.hasMixin(obj, Mixins.Wet);
  }

  /**
   * A host carrying the spoilage gauge. Composed on every `Thing`, so the
   * predicate is nearly always true — what actually decides whether a
   * thing rots is its Material's tabulated activation energy
   * (`isPerishable()`), not this.
   */
  public static isFresh(obj: Stuff): obj is Stuff & Fresh {
    return this.hasMixin(obj, Mixins.Fresh);
  }

  /**
   * A host that **reduces and separates matter** — a mill, a stamp
   * battery, anything that turns a quantity of one thing into a finer
   * product plus a coarser residue.
   *
   * ⚠ Narrow on THIS, never on a concrete class. The mixin is kernel
   * substrate precisely because its second consumer (the metal chain's
   * stamp mill) lives in a different pack with no ancestor in common —
   * so an `instanceof GristMill` check would silently fail to find it.
   */
  public static isComminuting(obj: Stuff): obj is Stuff & Comminuting {
    return this.hasMixin(obj, Mixins.Comminuting);
  }

  /**
   * A host carrying the **doneness** gauge — how much cooking it has had.
   * Composed on `Provision` (every food can be cooked), so the predicate
   * is true of all food; what decides whether it reads as anything is
   * whether it has been near heat.
   *
   * ⚠ Distinct from {@link isFresh} in both direction and physics: that
   * integrates a population under a growth law with a water-activity
   * term, this integrates browning under a decade interval. They must
   * not be re-based onto one integrator.
   */
  public static isDosed(obj: Stuff): obj is Stuff & Dosed {
    return this.hasMixin(obj, Mixins.ThermalDose);
  }

  /**
   * A host carrying the per-instance **water state** — the drying /
   * curing axis. Distinct from {@link isFresh}: that is the population
   * living in the matter, this is the matter's own available water.
   */
  public static isMoist(obj: Stuff): obj is Stuff & Moist {
    return this.hasMixin(obj, Mixins.Moist);
  }

  /**
   * Metal stock that can say what is dissolved in it — an `Ingot`, a
   * `Casting`, a bloom. ⭐ Carbon is `fractionOf(carbon)`, and the whole
   * ferrous ladder is that one scalar against two thresholds.
   */
  public static isAlloyed(obj: Stuff): obj is Stuff & Alloyed {
    return this.hasMixin(obj, Mixins.Alloyed);
  }

  /**
   * A piece that can say what it is made of, by mass fraction — metal
   * stock, a re-meltable lump of glass, wax or ice (the generic
   * `Casting`), AND every food (`Provision`: a loaf's flour and bran).
   * Ask this, not {@link isAlloyed}, when only the fractions matter.
   */
  public static isComposition(obj: Stuff): obj is Stuff & Composition {
    return this.hasMixin(obj, Mixins.Composition);
  }

  /** A piece a heat treatment can leave something in — metal only. */
  public static isTempered(obj: Stuff): obj is Stuff & Tempered {
    return this.hasMixin(obj, Mixins.Tempered);
  }

  /**
   * A store — a holder whose contents are a ledger: goods held as an
   * amount per grade, one face per line (storage-and-ice D1).
   */
  public static isStore(obj: Stuff): obj is Stuff & Store {
    return this.hasMixin(obj, Mixins.Store);
  }

  /** A good a store may hold as an amount, pooling by its own rule. */
  public static isPoolable(obj: Stuff): obj is Stuff & Poolable {
    return this.hasMixin(obj, Mixins.Poolable);
  }

  /**
   * A place you swim in (a `Pool`) — which knows who is in its water and
   * how cold it is (storage-and-ice D10).
   */
  public static isSwimmable(obj: Stuff): obj is Stuff & Swimmable {
    return this.hasMixin(obj, Mixins.Swimmable);
  }

  /** The house's book — the custody instrument that names a store. */
  public static isStoreBook(obj: Stuff): obj is Stuff & StoreBook {
    return this.hasMixin(obj, Mixins.StoreBook);
  }

  /**
   * A host that can carry pathogens — food, and anything that touches
   * food. ⚠ Composing it claims only that a load CAN be put here; a host
   * that nothing contaminated reads `{}` for ever, because contamination
   * is an event and never a clock.
   */
  public static isContaminable(obj: Stuff): obj is Stuff & Contaminable {
    return this.hasMixin(obj, Mixins.Contaminable);
  }

  public static isGrowing(obj: Stuff): obj is Stuff & Growing {
    return this.hasMixin(obj, Mixins.Growing);
  }

  /**
   * A vessel that ferments what its interior holds — the durative
   * transform (the vat, the carboy, the conditioning bottle).
   */
  public static isMaturing(obj: Stuff): obj is Stuff & Maturing {
    return this.hasMixin(obj, Mixins.Maturing);
  }

  /**
   * A host whose interior yields in ordered fractions as it is drawn —
   * a pot still, a rectifying column. ⭐ Maturing's sibling: that one is
   * driven by a clock, this one by the volume you have taken out.
   */
  public static isFractionating(obj: Stuff): obj is Stuff & Fractionating {
    return this.hasMixin(obj, Mixins.Fractionating);
  }

  /**
   * A vessel that decides the shape of what sets in it and keeps it — a
   * cheese hoop, an ingot mould, an ice pan. The set site asks this first.
   */
  public static isMould(obj: Stuff): obj is Stuff & Mould {
    return this.hasMixin(obj, Mixins.Mould);
  }

  /**
   * A porous solid a liquid seeps down through over days — a clayed sugar
   * loaf (sugar D3).
   */
  public static isPercolating(obj: Stuff): obj is Stuff & Percolating {
    return this.hasMixin(obj, Mixins.Percolating);
  }

  /**
   * A solid that converts on a shelf by its own temperature — a wheel of
   * cheese. Maturing's discrete twin.
   */
  public static isRipening(obj: Stuff): obj is Stuff & Ripening {
    return this.hasMixin(obj, Mixins.Ripening);
  }

  /**
   * A displacement machine that moves a fluid — a pump. ⚠ A furnace's
   * bellows is NOT one: it speaks the `Pumpable` protocol, which the
   * `pump` verb narrows by shape.
   */
  public static isPumping(obj: Stuff): obj is Stuff & Pumping {
    return this.hasMixin(obj, Mixins.Pumping);
  }

  /**
   * Can this be put in the ground? The `plant` verb's kind gate —
   * the capability, not the `Seed` class, so a future cutting / tuber /
   * bulb is plantable without extending `Seed`.
   */
  public static isPlantable(obj: Stuff): obj is Stuff & Plantable {
    return this.hasMixin(obj, Mixins.Plantable);
  }

  /**
   * An animal that can be handled — tractability, the flight zone, and
   * (the half that matters) the risk it presents to whoever is working
   * it.
   */
  public static isHandling(obj: Stuff): obj is Stuff & Handling {
    return this.hasMixin(obj, Mixins.Handling);
  }

  /**
   * An animal that can be **kept** — won over, asked things, named, and
   * given somewhere to come back to. ⚠ Strictly narrower than
   * {@link isHandling}: a head of stock can be worked with and is not a
   * companion, which is the distinction the two mixins exist to hold.
   */
  public static isBonded(obj: Stuff): obj is Stuff & Bonded {
    return this.hasMixin(obj, Mixins.Bonded);
  }

  /** A vessel an animal feeds from — a bowl, a saucer, a trough. */
  public static isFeeder(obj: Stuff): obj is Stuff & Feeder {
    return this.hasMixin(obj, Mixins.Feeder);
  }

  /**
   * Ground with SOIL in it — the moisture/nutrient reserves and their
   * reconcile window. A pot, a bed and a field all answer yes; only the
   * first two are also {@link isCultivable}, because a field's crop does
   * not sit in a plant slot.
   */
  public static isSoil(obj: Stuff): obj is Stuff & Soil {
    return this.hasMixin(obj, Mixins.Soil);
  }

  /**
   * Ground that holds plants — a pot (N = 1) or a garden bed (N > 1).
   * The narrowing that replaced `instanceof PlantPot` across the
   * cultivation verbs.
   *
   * Narrows to the WHOLE composed surface, not just `Cultivable`:
   * `CultivableMixin`'s base constraint already requires Soil + Container
   * + Bulkable + Slotted, so a cultivable provably has them, and a caller
   * that needs `occupy`/`vacate` — or `reconcileSoil` — should not have to
   * narrow twice.
   */
  public static isCultivable(
    obj: Stuff
  ): obj is Stuff & Cultivable & Soil & Container & Bulkable & Slotted {
    return this.hasMixin(obj, Mixins.Cultivable);
  }

  public static isCombustible(obj: Stuff): obj is Stuff & Combustible {
    return this.hasMixin(obj, Mixins.Combustible);
  }

  public static isMeltable(obj: Stuff): obj is Stuff & Meltable {
    return this.hasMixin(obj, Mixins.Meltable);
  }

  public static isCompounding(obj: Stuff): obj is Stuff & Compounding {
    return this.hasMixin(obj, Mixins.Compounding);
  }

  public static isDipBath(obj: Stuff): obj is Stuff & DipBath {
    return this.hasMixin(obj, Mixins.DipBath);
  }

  public static isKneadVessel(obj: Stuff): obj is Stuff & KneadVessel {
    return this.hasMixin(obj, Mixins.KneadVessel);
  }

  public static isShapeable(obj: Stuff): obj is Stuff & Shapeable {
    return this.hasMixin(obj, Mixins.Shapeable);
  }

  public static isForming(obj: Stuff): obj is Stuff & Forming {
    return this.hasMixin(obj, Mixins.Forming);
  }

  public static isCarvable(obj: Stuff): obj is Stuff & Carvable {
    return this.hasMixin(obj, Mixins.Carvable);
  }

  public static isPourTarget(obj: Stuff): obj is Stuff & PourTarget {
    return this.hasMixin(obj, Mixins.PourTarget);
  }

  public static isStirTarget(obj: Stuff): obj is Stuff & StirTarget {
    return this.hasMixin(obj, Mixins.StirTarget);
  }

  public static isMaintainable(obj: Stuff): obj is Stuff & Maintainable {
    return this.hasMixin(obj, Mixins.Maintainable);
  }

  public static isImpressible(obj: Stuff): obj is Stuff & Impressible {
    return this.hasMixin(obj, Mixins.Impressible);
  }

  public static isTurnable(obj: Stuff): obj is Stuff & Turnable {
    return this.hasMixin(obj, Mixins.Turnable);
  }

  public static isHandWorked(obj: Stuff): obj is Stuff & HandWorked {
    return this.hasMixin(obj, Mixins.HandWorked);
  }

  public static isStrikingDie(obj: Stuff): obj is Stuff & StrikingDie {
    return this.hasMixin(obj, Mixins.StrikingDie);
  }

  public static isFaced(obj: Stuff): obj is Stuff & Faced {
    return this.hasMixin(obj, Mixins.Faced);
  }

  public static isSelfHeating(obj: Stuff): obj is Stuff & SelfHeating {
    return this.hasMixin(obj, Mixins.SelfHeating);
  }

  public static isGreenware(obj: Stuff): obj is Stuff & Greenware {
    return this.hasMixin(obj, Mixins.Greenware);
  }

  public static isBurner(obj: Stuff): obj is Stuff & Burner {
    return this.hasMixin(obj, Mixins.Burner);
  }

  /**
   * ⭐ "Does this fire warm the ROOM?" — a hearth, a stove, a brazier,
   * a campfire. Never a forge, an oven or a kiln: those heat what you
   * put in them, and the envelope narrows a room's contents with this
   * predicate instead of asking what anything is.
   */
  public static isSpaceHeating(obj: Stuff): obj is Stuff & SpaceHeating {
    return this.hasMixin(obj, Mixins.SpaceHeating);
  }

  /**
   * ⭐ "Can this place state fixed lights?" — a property of the place,
   * never an object in it (every `Location`). The light walk narrows with
   * this; a place with no spec reads dark.
   */
  public static isLighting(obj: Stuff): obj is Stuff & Lighting {
    return this.hasMixin(obj, Mixins.Lighting);
  }

  /**
   * ⭐ "Does the town light this street?" — the town's service over the
   * place's lighting spec. The extent's nightly settle and the grid's
   * street posts narrow with this.
   */
  public static isPublicLighting(obj: Stuff): obj is Stuff & Lighting & PublicLighting {
    return this.hasMixin(obj, Mixins.PublicLighting);
  }

  public static isRespiration(obj: Stuff): obj is Stuff & Respiration {
    return this.hasMixin(obj, Mixins.Respiration);
  }

  public static isPalate(obj: Stuff): obj is Stuff & Palate {
    return this.hasMixin(obj, Mixins.Palate);
  }

  public static isOlfactory(obj: Stuff): obj is Stuff & Olfactory {
    return this.hasMixin(obj, Mixins.Olfactory);
  }

  // ⭐⭐ The material capabilities (material decomposition D1, D3). A
  // consumer asks whether a material HAS a property before it reads it —
  // never what class of material it is (`lint:material-classes`).

  public static hasOdor(obj: Stuff): obj is Stuff & Odor {
    return this.hasMixin(obj, Mixins.Odor);
  }

  public static hasRadioactivity(obj: Stuff): obj is Stuff & Radioactivity {
    return this.hasMixin(obj, Mixins.Radioactivity);
  }

  public static hasCombustion(obj: Stuff): obj is Stuff & Combustion {
    return this.hasMixin(obj, Mixins.Combustion);
  }

  public static hasFusion(obj: Stuff): obj is Stuff & Fusion {
    return this.hasMixin(obj, Mixins.Fusion);
  }

  public static hasVolatility(obj: Stuff): obj is Stuff & Volatility {
    return this.hasMixin(obj, Mixins.Volatility);
  }

  public static hasSolidity(obj: Stuff): obj is Stuff & Solidity {
    return this.hasMixin(obj, Mixins.Solidity);
  }

  public static hasPorosity(obj: Stuff): obj is Stuff & Porosity {
    return this.hasMixin(obj, Mixins.Porosity);
  }

  public static hasDegradation(obj: Stuff): obj is Stuff & Degradation {
    return this.hasMixin(obj, Mixins.Degradation);
  }

  public static hasEdibility(obj: Stuff): obj is Stuff & Edibility {
    return this.hasMixin(obj, Mixins.Edibility);
  }

  public static hasToxicity(obj: Stuff): obj is Stuff & Toxicity {
    return this.hasMixin(obj, Mixins.Toxicity);
  }

  /** What a wall of this material gives what it holds (a leach, an aroma). */
  public static hasExtraction(obj: Stuff): obj is Stuff & Extraction {
    return this.hasMixin(obj, Mixins.Extraction);
  }

  public static hasPerishability(obj: Stuff): obj is Stuff & Perishability {
    return this.hasMixin(obj, Mixins.Perishability);
  }

  public static hasAcidity(obj: Stuff): obj is Stuff & Acidity {
    return this.hasMixin(obj, Mixins.Acidity);
  }

  public static hasSolution(obj: Stuff): obj is Stuff & Solution {
    return this.hasMixin(obj, Mixins.Solution);
  }

  public static hasKinetic(obj: Stuff): obj is Stuff & Kinetic {
    return this.hasMixin(obj, Mixins.Kinetic);
  }

  public static hasShrinkage(obj: Stuff): obj is Stuff & Shrinkage {
    return this.hasMixin(obj, Mixins.Shrinkage);
  }

  public static hasCoating(obj: Stuff): obj is Stuff & Coating {
    return this.hasMixin(obj, Mixins.Coating);
  }

  public static hasOptics(obj: Stuff): obj is Stuff & Optics {
    return this.hasMixin(obj, Mixins.Optics);
  }

  public static hasTissue(obj: Stuff): obj is Stuff & Tissue {
    return this.hasMixin(obj, Mixins.Tissue);
  }

  public static hasMixture(obj: Stuff): obj is Stuff & Mixture {
    return this.hasMixin(obj, Mixins.Mixture);
  }

  public static hasElement(obj: Stuff): obj is Stuff & ElementIdentity {
    return this.hasMixin(obj, Mixins.Element);
  }

  public static hasCompound(obj: Stuff): obj is Stuff & CompoundIdentity {
    return this.hasMixin(obj, Mixins.Compound);
  }

  /**
   * ⭐ Is this Material MEAT — a muscle that worked, and therefore
   * carries the `work` a cut's texture derives from?
   *
   * The generic `tissue/muscle` row is NOT one: it is plain `Flesh`
   * used by organs and by the plans that name no cuts, so a narrowing
   * here is the difference between "there is muscle here" and "this is
   * the loin".
   */
  public static isMuscle(obj: Stuff): obj is Stuff & Muscle {
    return this.hasMixin(obj, Mixins.Muscle);
  }

  /**
   * ⭐ Is this a CUT — a piece of meat that knows which muscles it is,
   * and therefore what it weighs and how it wants cooking?
   */
  public static isCut(obj: Stuff): obj is Stuff & Cut {
    return this.hasMixin(obj, Mixins.Cut);
  }

  public static isPersistable(obj: Stuff): obj is Stuff & Persistable {
    return this.hasMixin(obj, Mixins.Persistable);
  }

  public static isForkable(obj: Stuff): obj is Forkable {
    return this.hasMixin(obj, Mixins.Forkable);
  }

  public static isSlotted(obj: Stuff): obj is Stuff & Slotted {
    return this.hasMixin(obj, Mixins.Slotted);
  }

  /**
   * ⚠ A body with clothes on it — NOT the same question as
   * {@link isSlotted}. A chair, a garden bed and a door are all slotted
   * and none of them wears anything, which is why the covering reads
   * moved off the slot substrate. Narrow on this before calling
   * `wornStack` / `bodyInsulation` / `windproofing`.
   */
  public static isAttired(obj: Stuff): obj is Stuff & Slotted & Attired {
    return this.hasMixin(obj, Mixins.Attired);
  }

  /**
   * A body that carries — hands, pockets, a pack — and places what is moved
   * onto it (size and carrying W8). Composed on `Character`, `DraftAnimal`,
   * `KeptAnimal` and ranching's `WorkingAnimal`; every other body refuses a
   * loose arrival (`Creature.arrivalFor`).
   */
  public static isCarrying(obj: Stuff): obj is Creature & Carrying {
    return this.hasMixin(obj, Mixins.Carrying);
  }

  /** A body kept clean — where an act's dirt lands, the hands, a bath (cleanliness). */
  public static isHygienic(obj: Stuff): obj is Stuff & Slotted & Attired & Hygiene {
    return this.hasMixin(obj, Mixins.Hygiene);
  }

  public static isSlottable(obj: Stuff): obj is Stuff & Slottable {
    return this.hasMixin(obj, Mixins.Slottable);
  }

  public static isWearable(obj: Stuff): obj is Stuff & Wearable {
    return this.hasMixin(obj, Mixins.Wearable);
  }

  public static isWardrobe(obj: Stuff): obj is Stuff & Wardrobe {
    return this.hasMixin(obj, Mixins.Wardrobe);
  }

  public static isWieldable(obj: Stuff): obj is Stuff & Wieldable {
    return this.hasMixin(obj, Mixins.Wieldable);
  }

  public static isPostured(obj: Stuff): obj is Stuff & Postured {
    return this.hasMixin(obj, Mixins.Postured);
  }

  /**
   * The ground you stand on. ⚠ Used by the three floor resolvers to
   * **select** a floor among a room's fixtures — that is selection within
   * a set, never a narrowing of who may compose the mixin.
   */
  public static isFloor(obj: Stuff): obj is Stuff & Floor {
    return this.hasMixin(obj, Mixins.Floor);
  }

  /** Can this Idea say what the ground is made of at a spot and depth? */
  public static isGroundSource(obj: Stuff): obj is Stuff & GroundSource {
    return this.hasMixin(obj, Mixins.GroundSource);
  }

  /** Is this place beside a named water (maritime revision 3)? */
  public static isShore(obj: Stuff): obj is Stuff & Shore {
    return this.hasMixin(obj, Mixins.Shore);
  }

  /**
   * ⭐ A place that IS a water (underwater D1) — which says how deep it
   * is now, and what each occupant is in.
   */
  public static isWaterPlace(obj: Stuff): obj is Stuff & WaterPlace & Shore {
    return this.hasMixin(obj, Mixins.WaterPlace);
  }

  /**
   * ⭐ A water you can get something out of by hand (`HaulOutMixin`) —
   * what `pull` asks and a line's landing uses.
   */
  public static isHaulOut(obj: Stuff): obj is Stuff & HaulOut {
    return this.hasMixin(obj, Mixins.HaulOut);
  }

  /** The Idea that grows a column under a deep water (the water pack's). */
  public static isWaterColumn(obj: Stuff): obj is Stuff & WaterColumn {
    return this.hasMixin(obj, Mixins.WaterColumn);
  }

  public static isPullable(obj: Stuff): obj is Stuff & Pullable {
    return this.hasMixin(obj, Mixins.Pullable);
  }

  public static isTossable(obj: Stuff): obj is Stuff & Tossable {
    return this.hasMixin(obj, Mixins.Tossable);
  }

  public static isTieable(obj: Stuff): obj is Stuff & Tieable {
    return this.hasMixin(obj, Mixins.Tieable);
  }

  public static isSpliceable(obj: Stuff): obj is Stuff & Spliceable {
    return this.hasMixin(obj, Mixins.Spliceable);
  }

  public static isBuoy(obj: Stuff): obj is Stuff & Buoy {
    return this.hasMixin(obj, Mixins.Buoy);
  }

  /** Can this Idea read a named water for a place? */
  public static isWaterSource(obj: Stuff): obj is Stuff & WaterSource {
    return this.hasMixin(obj, Mixins.WaterSource);
  }

  /** Does this Idea know the realm's ways (the transport pack's lanes)? */
  public static isWayIndex(obj: Stuff): obj is Stuff & WayIndex {
    return this.hasMixin(obj, Mixins.WayIndex);
  }

  /**
   * ⭐ Ground somebody could clear, drain and lime — and which reverts if
   * they stop. Promoted out of `trade-farming` by the extraction build; the
   * host answers what it owes through `improvementBill()`.
   */
  public static isImprovable(obj: Stuff): obj is Stuff & Improvable {
    return this.hasMixin(obj, Mixins.Improvable);
  }

  public static isPosed(obj: Stuff): obj is Stuff & Posed {
    return this.hasMixin(obj, Mixins.Posed);
  }

  public static isMountable(obj: Stuff): obj is Stuff & Mountable {
    return this.hasMixin(obj, Mixins.Mountable);
  }

  public static isDrivable(obj: Stuff): obj is Stuff & Drivable {
    return this.hasMixin(obj, Mixins.Drivable);
  }

  public static isHaulable(obj: Stuff): obj is Stuff & Haulable {
    return this.hasMixin(obj, Mixins.Haulable);
  }

  public static isHauling(obj: Stuff): obj is Stuff & Hauler {
    return this.hasMixin(obj, Mixins.Hauler);
  }

  public static isSpawner(obj: Stuff): obj is Stuff & Spawner {
    return this.hasMixin(obj, Mixins.Spawner);
  }

  public static isSpawned(obj: Stuff): obj is Stuff & Spawned {
    return this.hasMixin(obj, Mixins.Spawned);
  }

  public static isStackable(obj: Stuff): obj is Stuff & Stackable {
    return this.hasMixin(obj, Mixins.Stackable);
  }

  /** ⭐ A stack that is money (`CashMixin`) — coin; never a duck type. */
  public static isCash(obj: Stuff): obj is Stuff & Stackable & Cash {
    return this.hasMixin(obj, Mixins.Cash);
  }

  /**
   * ⭐ A made good that knows whose its inputs were (`MadeFromMixin`) —
   * `Good` and `Vessel`; never an animal.
   */
  public static isMadeFrom(obj: Stuff): obj is Stuff & MadeFrom {
    return this.hasMixin(obj, Mixins.MadeFrom);
  }

  /** A movable good carrying a durable per-instance chattel identity. */
  public static isChattel(obj: Stuff): obj is Stuff & Chattel {
    return this.hasMixin(obj, Mixins.Chattel);
  }

  /** A principal whose record carries the goods it holds title to. */
  public static isEstate(obj: Stuff): obj is Stuff & Estate {
    return this.hasMixin(obj, Mixins.Estate);
  }

  /** An object that restores itself on the game-time reset sweep. */
  public static isResettable(obj: Stuff): obj is Stuff & Resettable {
    return this.hasMixin(obj, Mixins.Resettable);
  }

  /** A held-goods fixture — the custody base (a coat check OR a
   * consignment shelf): holds player-owned goods, hands them back to their
   * owner. `reclaim` narrows on this so it serves both. */
  public static isHeldGoodsShelf(
    obj: Stuff,
  ): obj is Stuff & HeldGoodsShelf {
    return this.hasMixin(obj, Mixins.HeldGoodsShelf);
  }

  /** The store's brokerage shelf (held goods + the sale layer). */
  public static isConsignmentShelf(
    obj: Stuff,
  ): obj is Stuff & ConsignmentShelf {
    return this.hasMixin(obj, Mixins.ConsignmentShelf);
  }

  public static isBulkable(obj: Stuff): obj is Stuff & Bulkable {
    return this.hasMixin(obj, Mixins.Bulkable);
  }

  public static isEngaged(obj: Stuff): obj is Stuff & Engaged {
    return this.hasMixin(obj, Mixins.Engaged);
  }

  /** ⭐ A body that can be watched — every creature (cast-in-winter D9). */
  public static isAttended(obj: Stuff): obj is Stuff & Attended {
    return this.hasMixin(obj, Mixins.Attended);
  }

  public static isBehaved(obj: Stuff): obj is Stuff & Behaved {
    return this.hasMixin(obj, Mixins.Behaved);
  }

  public static isAtmospheric(obj: Stuff): obj is Stuff & Atmospheric {
    return this.hasMixin(obj, Mixins.Atmospheric);
  }

  public static isAddressable(obj: Stuff): obj is Stuff & Addressable {
    return this.hasMixin(obj, Mixins.Addressable);
  }

  public static isSkyExposed(obj: Stuff): obj is Stuff & SkyExposed {
    return this.hasMixin(obj, Mixins.SkyExposed);
  }

  public static isWarrenMember(obj: Stuff): obj is Stuff & WarrenMember {
    return this.hasMixin(obj, Mixins.WarrenMember);
  }

  public static isBeliefStore(obj: Stuff): obj is Stuff & BeliefStore {
    return this.hasMixin(obj, Mixins.BeliefStore);
  }

  /**
   * ⭐ A host that keeps a map of the places it comes to know. The
   * perceiver narrows with this and calls `recordSurroundings` /
   * `recordTimetableRead` directly — the same shape as
   * `isBeliefStore` + `learnIdentityOf` beside it, which is the point:
   * map-keeping used to be reached through a one-implementer optional
   * `@hook` and a structural cast instead.
   */
  public static isCartographer(obj: Stuff): obj is Stuff & Cartographer {
    return this.hasMixin(obj, Mixins.Cartographer);
  }

  public static isDisguisable(obj: Stuff): obj is Stuff & Disguisable {
    return this.hasMixin(obj, Mixins.Disguisable);
  }

  public static isDisguiseBearing(obj: Stuff): obj is Stuff & DisguiseBearing {
    return this.hasMixin(obj, Mixins.DisguiseBearing);
  }

  public static isStatus(obj: Stuff): obj is Stuff & Status {
    return this.hasMixin(obj, Mixins.Status);
  }

  public static isIdentifiable(obj: Stuff): obj is Stuff & Identifiable {
    return this.hasMixin(obj, Mixins.Identifiable);
  }

  public static isGraded(obj: Stuff): obj is Stuff & Graded {
    return this.hasMixin(obj, Mixins.Graded);
  }

  public static isSteepable(obj: Stuff): obj is Stuff & Steepable {
    return this.hasMixin(obj, Mixins.Steepable);
  }

  public static isTool(obj: Stuff): obj is Stuff & Tooled {
    return this.hasMixin(obj, Mixins.Tool);
  }

  /** A durable good with a wear-on-use condition gauge (tool / weapon /
   * armor). A `Tool` is also `Durable`; the reverse does not hold. */
  /** An article that carries the one damage record — flaws, integrity, impact, ring. */
  public static isIntegrity(obj: Stuff): obj is Stuff & Integrity & Tangible {
    return this.hasMixin(obj, Mixins.Integrity);
  }

  /** Carries the flaw record — an article (through `Integrity`) or a ship's hull (D5). */
  public static isFlawed(obj: Stuff): obj is Stuff & Flawed {
    return this.hasMixin(obj, Mixins.Flawed);
  }

  public static isDurable(obj: Stuff): obj is Stuff & Durable {
    return this.hasMixin(obj, Mixins.Durable);
  }

  /** A durable thing whose parts keep their identity (a pick: a head on a
   * haft). Composed only by classes whose every row has a bill
   * (`lint:bills`), so composing it IS being made of parts. See
   * AssembledMixin. */
  public static isAssembled(obj: Stuff): obj is Stuff & Assembled & Durable {
    return this.hasMixin(obj, Mixins.Assembled);
  }

  /** Converted wood that dries over time at its species' rate (a board, a
   * stave, a billet). See SeasoningMixin. */
  public static isSeasoning(obj: Stuff): obj is Stuff & Seasoning {
    return this.hasMixin(obj, Mixins.Seasoning);
  }

  /** An edged/pointed good with the fast-cycling keenness (edge) gauge —
   * Durable's working-surface sibling. See KeenMixin. */
  public static isKeen(obj: Stuff): obj is Stuff & Keen {
    return this.hasMixin(obj, Mixins.Keen);
  }

  /** A first-aid dressing item (bandage / gauze / rag). See DressingMixin. */
  public static isDressing(obj: Stuff): obj is Stuff & Dressing {
    return this.hasMixin(obj, Mixins.Dressing);
  }

  public static isCrafted(obj: Stuff): obj is Stuff & Crafted {
    return this.hasMixin(obj, Mixins.Crafted);
  }

  public static isVesselKind(obj: Stuff): obj is Stuff & VesselKind {
    return this.hasMixin(obj, Mixins.VesselKind);
  }

  public static isCutlery(obj: Stuff): obj is Stuff & Cutlery {
    return this.hasMixin(obj, Mixins.Cutlery);
  }

  public static isServiceable(obj: Stuff): obj is Stuff & Serviceable {
    return this.hasMixin(obj, Mixins.Serviceable);
  }

  /** A manual-build vessel — the shaker/mixing-glass that buffers a build. */
  public static isBuildVessel(obj: Stuff): obj is Stuff & Builds {
    return this.hasMixin(obj, Mixins.ManualBuild);
  }

  /**
   * An actor whose **casting faculty is active** — composed AND conferred
   * (the actor's `Species.innateMixins` or an augment names `CasterMixin`;
   * the `isCaster` activation precedent). Every `Character` composes the
   * mixin; only a casting species' members pass this predicate, so the
   * `cast` pipeline and the verb affordance key on *activation*, not
   * composition.
   */
  public static isCaster(obj: Stuff): obj is Stuff & Caster {
    return this.isActive(obj, Mixins.Caster);
  }

  /**
   * A thing that **produces magic-tagged effects** and can name its grid
   * footprint — every magic item today, traps and NPC powers later.
   * Composition, not activation: a depleted wand is still arcane (its
   * ward interaction and its rarity do not depend on its charge).
   */
  public static isArcane(obj: Stuff): obj is Stuff & Arcane {
    return this.hasMixin(obj, Mixins.Arcane);
  }

  /** A discrete item that packages one act and spends itself doing it. */
  public static isConsumable(obj: Stuff): obj is Stuff & Consumable {
    return this.hasMixin(obj, Mixins.Consumable);
  }

  /** A liquid that carries a working — composed on the Material (D4). */
  public static isPotable(obj: Stuff): obj is Stuff & Potable {
    return this.hasMixin(obj, Mixins.Potable);
  }

  /** A thing bearing readable marks — scroll, book, label, signpost. */
  public static isMarked(obj: Stuff): obj is Stuff & Marked {
    return this.hasMixin(obj, Mixins.Marked);
  }

  /**
   * A thing a player can write their own name on (D28). General
   * annotation — it serves storage, shops and gifts as much as it serves
   * an unidentified flask.
   */
  public static isLabelled(obj: Stuff): obj is Stuff & Labelled {
    return this.hasMixin(obj, Mixins.Labelled);
  }

  /** A mind currently holding spell specifications (D15). */
  public static isMemorized(obj: Stuff): obj is Stuff & Memorized {
    return this.hasMixin(obj, Mixins.Memorized);
  }

  /** Part of the world's countable stock — the distribution marker (D21). */
  public static isCirculating(obj: Stuff): obj is Stuff & Circulating {
    return this.hasMixin(obj, Mixins.Circulating);
  }

  /**
   * A **battery**: holds energy, spends it on use, and leaks (D7).
   * Composition, not state — a DEPLETED wand is still `Charged`, which
   * is what lets its verb keep affording while failing audibly (D34).
   */
  public static isCharged(obj: Stuff): obj is Stuff & Charged {
    return this.hasMixin(obj, Mixins.Charged);
  }

  /**
   * Does this thing couple an arcane reserve to a shell? The apparatus
   * half of `recharge` — see {@link ConduitMixin}.
   */
  public static isConduit(obj: Stuff): obj is Stuff & Conduit {
    return this.hasMixin(obj, Mixins.Conduit);
  }

  /**
   * Carries a blessed/uncursed/cursed band — a potency level on the
   * item's own effect axis (D11). **Opt-in per template**: most things
   * have no BUC state and should not carry the hidden-state risk.
   */
  public static isBlessable(obj: Stuff): obj is Stuff & Blessable {
    return this.hasMixin(obj, Mixins.Blessable);
  }

  public static isBank(obj: Stuff): obj is Stuff & Bank {
    return this.hasMixin(obj, Mixins.Bank);
  }

  /** A fixture that prices and collects — a `Menu`, a `Tariff`, a `Stock` counter. */
  public static isPricedOffer(obj: Stuff): obj is Stuff & PricedOffer {
    return this.hasMixin(obj, Mixins.PricedOffer);
  }

  /** A civic bank of donated units read by lot over a configured store
   * (the blood window). */
  public static isDonationBank(obj: Stuff): obj is Stuff & DonationBank {
    return this.hasMixin(obj, Mixins.DonationBank);
  }

  /**
   * An entity with an org chart — positions, holders and an appointing
   * authority (the `OrganizationMixin` marker). Every Business is one; a
   * ministry or a press office is one that does not trade.
   */
  public static isOrganization(obj: Stuff): obj is Stuff & Organization {
    return this.hasMixin(obj, Mixins.Organization);
  }

  /**
   * An organization that publishes (`PublisherMixin`) — a press office, a
   * ministry's communications shop, a newspaper.
   */
  public static isPublisher(obj: Stuff): obj is Stuff & Publisher {
    return this.hasMixin(obj, Mixins.Publisher);
  }

  /**
   * A **register** — a body that keeps a book about somebody else, and
   * may file into its own branch of the document store (`Registrar`).
   */
  public static isRegistrar(obj: Stuff): obj is Stuff & Registrar {
    return this.hasMixin(obj, Mixins.Registrar);
  }


  /** ⭐ A holder that keeps named sets MQL can ask for (`holder:~name`). */
  public static isRelating(obj: Stuff): obj is Stuff & Relating {
    return this.hasMixin(obj, Mixins.Relating);
  }

  /**
   * ⭐ A business that keeps a table of owners and their units
   * (`CapTableMixin`) — the read the `owners` appointing authority takes.
   */
  public static isCapTable(obj: Stuff): obj is Stuff & CapTable {
    return this.hasMixin(obj, Mixins.CapTable);
  }

  /**
   * A house with a call rule — *who among the able comes over*
   * (`OnCallMixin`). Every Business is one; a government is not.
   */
  public static isOnCall(obj: Stuff): obj is Stuff & OnCall {
    return this.hasMixin(obj, Mixins.OnCall);
  }

  /** ⭐ Plans its own cut — `cut` (`CuttableMixin`, a protocol). */
  public static isCuttable(obj: Stuff): obj is Stuff & Cuttable {
    return this.hasMixin(obj, Mixins.Cuttable);
  }

  /** ⭐ A whole food made to be divided: a pizza, a loaf, a cheese (`PortionedMixin`). */
  @CallSecurity(SecurityPolicies.Public)
  public static isPortioned(obj: Stuff): obj is Stuff & Portioned & Tangible {
    return this.hasMixin(obj, Mixins.Portioned);
  }

  /** ⭐ Plans the cut of a thing it knows — `cut` (`CutPlannerMixin`, a protocol). */
  public static isCutPlanner(obj: Stuff): obj is Stuff & CutPlanner {
    return this.hasMixin(obj, Mixins.CutPlanner);
  }

  /** ⭐ Opens along its grain — `rive` (`RivableMixin`, a protocol; D14). */
  public static isRivable(obj: Stuff): obj is Stuff & Rivable {
    return this.hasMixin(obj, Mixins.Rivable);
  }

  /** ⭐ A body that keeps a carcass ledger — `butcher` (`ButcherableMixin`, a protocol; D14). */
  public static isButcherable(obj: Stuff): obj is Stuff & Butcherable {
    return this.hasMixin(obj, Mixins.Butcherable);
  }

  /** ⭐ A piece can be taken from it — `sample` (`SampleableMixin`, a protocol; controller-liquidity W7c). */
  public static isSampleable(obj: Stuff): obj is Stuff & Sampleable {
    return this.hasMixin(obj, Mixins.Sampleable);
  }

  /** ⭐ A thing you can read — a screen, marks, a book — `read` (`ReadableMixin`, a protocol; W8). */
  public static isReadable(obj: Stuff): obj is Stuff & Readable {
    return this.hasMixin(obj, Mixins.Readable);
  }

  /** ⭐ Water can be drawn from it — `cool`/`rinse` (`WaterDrawableMixin`, a protocol; controller-liquidity W8). */
  public static isWaterDrawable(obj: Stuff): obj is Stuff & WaterDrawable {
    return this.hasMixin(obj, Mixins.WaterDrawable);
  }

  /** ⭐ A craft that lets go an anchor — `anchor` (`AnchoringMixin`, a protocol; controller-liquidity W8). */
  public static isAnchoring(obj: Stuff): obj is Stuff & Anchoring {
    return this.hasMixin(obj, Mixins.Anchoring);
  }

  /** ⭐ Water a boat goes into / comes out of — `launch`/`recover` (`LaunchableMixin`, a protocol; W8). */
  public static isLaunchable(obj: Stuff): obj is Stuff & Launchable {
    return this.hasMixin(obj, Mixins.Launchable);
  }

  /** ⭐ Taken to the fire and held there — `heat` (`HeatedMixin`, a protocol; W7c). */
  public static isHeated(obj: Stuff): obj is Stuff & Heated {
    return this.hasMixin(obj, Mixins.Heated);
  }

  /** ⭐ A thing a brush goes over — its dirt and its decay — `brush` (`BrushableMixin`, a protocol; decomposition D9). */
  public static isBrushable(obj: Stuff): obj is Stuff & Brushable {
    return this.hasMixin(obj, Mixins.Brushable);
  }

  /** ⭐ A thing (or a body's hands) washed at water — `wash` (`WashableMixin`, a protocol; W7c). */
  public static isWashable(obj: Stuff): obj is Stuff & Washable {
    return this.hasMixin(obj, Mixins.Washable);
  }

  /** ⭐ A floor, a chimney — `sweep` (`SweepableMixin`, a protocol; W7c, slimmed W18). */
  public static isSweepable(obj: Stuff): obj is Stuff & Sweepable {
    return this.hasMixin(obj, Mixins.Sweepable);
  }

  /** Draws a supply that can be on or off (`PoweredMixin`). */
  public static isPowered(obj: Stuff): obj is Stuff & Powered {
    return this.hasMixin(obj, Mixins.Powered);
  }

  /** Turns a reach's flow into watts (`WaterPoweredMixin`). */
  public static isWaterPowered(obj: Stuff): obj is Stuff & WaterPowered {
    return this.hasMixin(obj, Mixins.WaterPowered);
  }

  /** Makes watts for a grid to carry, at a posted rate (`PowerSourceMixin`). */
  public static isPowerSource(obj: Stuff): obj is Stuff & PowerSource {
    return this.hasMixin(obj, Mixins.PowerSource);
  }

  /** Where a premises' waste goes — a sewer, a reclaimer, a midden (`WasteSinkMixin`, a protocol). */
  @CallSecurity(SecurityPolicies.Public)
  public static isWasteSink(obj: Stuff): obj is Stuff & WasteSink {
    return this.hasMixin(obj, Mixins.WasteSink);
  }

  /** Keeps premises' meters for one utility kind — `power` (`MeterKeeperMixin`, a protocol). */
  public static isMeterKeeper(obj: Stuff): obj is Stuff & MeterKeeper {
    return this.hasMixin(obj, Mixins.MeterKeeper);
  }

  /** Decides who may give it its name (`NameTakingMixin`). */
  public static isNameTaking(obj: Stuff): obj is Stuff & NameTaking {
    return this.hasMixin(obj, Mixins.NameTaking);
  }

  /** ⭐ A stop on some travel network — `teleport` (`TravelNodeMixin`, a protocol). */
  public static isTravelNode(obj: Stuff): obj is Stuff & TravelNode {
    return this.hasMixin(obj, Mixins.TravelNode);
  }

  /** ⭐ Hands a new hire something on a seat's behalf — `issuedBy` (`SeatIssuerMixin`, a protocol). */
  public static isSeatIssuer(obj: Stuff): obj is Stuff & SeatIssuer {
    return this.hasMixin(obj, Mixins.SeatIssuer);
  }

  /** ⭐ Comes apart a piece per act — `split` (`SplittableMixin`, a protocol). */
  public static isSplittable(obj: Stuff): obj is Stuff & Splittable {
    return this.hasMixin(obj, Mixins.Splittable);
  }

  /** ⭐ Answers `pump` — a pump's handle, a bellows (`PumpableMixin`, a protocol). */
  public static isPumpable(obj: Stuff): obj is Stuff & Pumpable {
    return this.hasMixin(obj, Mixins.Pumpable);
  }

  /** ⭐ A draw point with fluid standing below it (`LiftSourceMixin`, a protocol). */
  public static isLiftSource(obj: Stuff): obj is Stuff & LiftSource {
    return this.hasMixin(obj, Mixins.LiftSource);
  }

  /** ⭐ Something a pump is SET IN (`PumpSourceMixin`, a protocol). */
  public static isPumpSource(obj: Stuff): obj is Stuff & PumpSource {
    return this.hasMixin(obj, Mixins.PumpSource);
  }

  /** A standalone employing Business (the `BusinessMixin` marker). */
  public static isBusiness(obj: Stuff): obj is Stuff & Business {
    return this.hasMixin(obj, Mixins.Business);
  }

  /** A storefront-attention service point (`AttendantMixin`). */
  public static isAttendant(obj: Stuff): obj is Stuff & Attendant {
    return this.hasMixin(obj, Mixins.Attendant);
  }

  /**
   * An actor that can hold employment relationships (`EmployedMixin`) —
   * and, on the same mixin, that a standing institution may field
   * (`institutionPath`, the harm ledger's `killerFor` / `victimFor`).
   */
  public static isEmployed(obj: Stuff): obj is Stuff & Employed {
    return this.hasMixin(obj, Mixins.Employed);
  }

  /**
   * A player body that answers for its account under moderation
   * (`CitizenMixin`) — the speaker every producer of shared text asks
   * `expressionRefusal` of. Every `Avatar`; never an NPC.
   */
  public static isCitizen(obj: Stuff): obj is Stuff & Citizen {
    return this.hasMixin(obj, Mixins.Citizen);
  }

  /**
   * A character who is **somebody** rather than a role anybody fills
   * (`CastMixin`) — the identity rung. Its absence is the `Extra` rung;
   * there is no `isExtra`, because "not cast" is the honest statement and
   * a second predicate would invite the two to disagree.
   */
  public static isCast(obj: Stuff): obj is Stuff & Cast {
    return this.hasMixin(obj, Mixins.Cast);
  }

  /** An actor that can fight (`CombatantMixin`). */
  public static isCombatant(obj: Stuff): obj is Stuff & Combatant {
    return this.hasMixin(obj, Mixins.Combatant);
  }

  /** A combat-reactive instrument/carrier (`CombatReactiveMixin`) — the
   * instrument dynamics seam the combat engine scans for. */
  public static isCombatReactive(obj: Stuff): obj is Stuff & CombatReactive {
    return this.hasMixin(obj, Mixins.CombatReactive);
  }

  /** An actor that can belong to a party (`PartyMemberMixin`). */
  public static isPartyMember(obj: Stuff): obj is Stuff & PartyMember {
    return this.hasMixin(obj, Mixins.PartyMember);
  }

  /**
   * Walk the prototype chain unioning the static `instructionFields`
   * arrays declared at each level. Deduplicates. Mirrors the shape of
   * {@link getAllPersistentFields} but for **instruction fields** —
   * declarations applied to produce/modify derived runtime state via
   * an `applyX` method, rather than stored as the value of a property.
   *
   * Instruction fields are the second half of the property/instruction
   * split (see `feedback_property_vs_instruction_fields`). `exits` on
   * `ExitableMixin` is the canonical example: the YAML data is a
   * `Record<string, ExitInstruction>` recipe, applied by `applyExits` to
   * populate the runtime `exits: Map<string, Exit>`. There is no
   * paired getter for the spec; the runtime collection has its own
   * API (`getExit`, `addExit`, …).
   *
   * `TemplateApplier` dispatches in two phases: Phase 1 reads every
   * entry in `getAllPersistentFields` and writes via `setX` (or
   * bracket-assigns when no setter exists); Phase 2 reads every entry
   * in `getAllInstructionFields` and calls `applyX`. An instruction
   * field whose `applyX` method is missing is a configuration bug,
   * surfaced as a clear runtime error at hydrate time.
   *
   * @param constructor - The class constructor to inspect
   * @returns Array of all instruction field names (deduplicated)
   */
  public static getAllInstructionFields(constructor: AnyConstructor): string[] {
    const meta = MixinApi.getAllFieldMeta(constructor);
    return Object.keys(meta).filter((f) => meta[f]!.instruction === true);
  }

  /**
   * Every `seed`-flagged field across the chain — the template
   * applier's third phase. A thin derivation of
   * {@link getAllFieldMeta}, exactly like
   * {@link getAllInstructionFields}.
   *
   * ⭐ A seed field is usually ALSO a persistent field, so it appears in
   * both lists: phase 1 puts the authored value on the instance (so
   * `getRenownClaims()` and friends can read it back) and phase 3 hands
   * the same value to the ledger that owns the truth.
   *
   * @param constructor - The class constructor to inspect
   * @returns Array of all seed field names (deduplicated)
   */
  public static getAllSeedFields(constructor: AnyConstructor): string[] {
    const meta = MixinApi.getAllFieldMeta(constructor);
    return Object.keys(meta).filter((f) => meta[f]!.seed === true);
  }

  /**
   * Walk the prototype chain unioning the static `subscribableFields`
   * arrays declared at each level. Mirrors the shape of
   * {@link getAllPersistentFields}. Order is parent-first → child-
   * last; later entries on the same name win in the caller's
   * downstream merge (`collectSubscribableFields` in subscription.ts).
   *
   * `SubscribableFieldDescriptor` is defined in `subscription.ts`;
   * we use a structural local type here to avoid a runtime import
   * cycle (mixin.ts is below subscription.ts in the layering).
   */
  public static getAllSubscribableFields(
    constructor: AnyConstructor,
  ): Array<{ name: string; [k: string]: unknown }> {
    const out: Array<{ name: string; [k: string]: unknown }> = [];
    let current: unknown = constructor;
    while (current && current !== Object && (current as MixinClass).prototype) {
      const c = current as MixinClass & {
        subscribableFields?: Array<{ name: string; [k: string]: unknown }>;
      };
      if (
        Object.prototype.hasOwnProperty.call(c, 'subscribableFields') &&
        Array.isArray(c.subscribableFields)
      ) {
        out.push(...c.subscribableFields);
      }
      current = Object.getPrototypeOf(current);
    }
    return out;
  }

  /**
   * Walk the prototype chain unioning the static `markupAugmenters`
   * arrays declared at each level. Returned in **parent-first →
   * child-last** order so `Mml.augment`'s fold applies the more
   * fundamental transformations first and the more specific
   * (deeper in the chain) ones last — same intuition as CSS
   * specificity.
   *
   * Distinct from {@link getAllSubscribableFields}, which is
   * leaf-first because a subclass's descriptor needs to override
   * the parent's on the collision Map; augmenters have no
   * override semantics, so we order for readability instead.
   *
   * The augmenter signature `(text, host, viewer) => string` is
   * defined in `api/mml.ts` (alongside the `Mml.augment` static);
   * we use a structural local type here to avoid a runtime import
   * cycle (mixin.ts is below mml.ts in the layering).
   */
  public static getAllMarkupAugmenters(
    constructor: AnyConstructor,
  ): Array<(text: string, host: unknown, viewer: unknown, opts?: unknown) => string> {
    return MixinApi.getMarkupAugmenterLevels(constructor).flatMap((l) => l.fns);
  }

  /**
   * ⭐ The same walk as {@link getAllMarkupAugmenters}, keeping WHICH
   * level contributed which augmenters (client-surface D1) — root → leaf.
   * A level whose class owns a `_mixinName` is a mixin (`name` without the
   * `Mixin` suffix); any other is a class (`Weapon`, `CraftVessel`). The
   * card's source gutter is read off this.
   */
  public static getMarkupAugmenterLevels(constructor: AnyConstructor): Array<{
    source: { kind: 'mixin' | 'class'; name: string };
    fns: Array<(text: string, host: unknown, viewer: unknown, opts?: unknown) => string>;
  }> {
    type AugFn = (
      text: string,
      host: unknown,
      viewer: unknown,
      opts?: unknown,
    ) => string;
    type Level = { source: { kind: 'mixin' | 'class'; name: string }; fns: AugFn[] };
    // Walk leaf → root, collecting contributing levels.
    const chain: Level[] = [];
    let current: unknown = constructor;
    while (current && current !== Object && (current as MixinClass).prototype) {
      const c = current as MixinClass & {
        markupAugmenters?: AugFn[];
        name?: string;
      };
      if (
        Object.prototype.hasOwnProperty.call(c, 'markupAugmenters') &&
        Array.isArray(c.markupAugmenters)
      ) {
        const mixinName = Object.prototype.hasOwnProperty.call(c, '_mixinName')
          ? c._mixinName
          : undefined;
        chain.push({
          source: mixinName
            ? { kind: 'mixin', name: mixinName.replace(/Mixin$/, '') }
            : { kind: 'class', name: c.name ?? 'Thing' },
          fns: c.markupAugmenters,
        });
      }
      current = Object.getPrototypeOf(current);
    }
    // Root → leaf so the fold applies parent's augmenters before child's.
    return chain.reverse();
  }

  /**
   * Walk the prototype chain unioning the static `stackIdentityFields`
   * arrays declared at each level. Deduplicates. Mirrors the shape of
   * {@link getAllPersistentFields}.
   *
   * A stack's "kind" is defined by the values of these fields plus
   * `templatePath`; two stacks merge iff their templatePath matches and
   * every stack-identity field has equal values.
   */
  public static getAllStackIdentityFields(constructor: AnyConstructor): string[] {
    const meta = MixinApi.getAllFieldMeta(constructor);
    return Object.keys(meta).filter((f) => meta[f]!.stackIdentity === true);
  }

  /**
   * Once-per-class composition validation hook.
   *
   * Walks the prototype chain calling each level's static
   * `__validateComposition__(ctor)` method exactly once per concrete
   * class. Mixins that want to enforce composition constraints
   * declare the static; everyone else is a no-op.
   *
   * Called from `StuffApi.register` so the check fires the first time
   * an instance of a given class lands in the registry. Subsequent
   * registrations of the same class short-circuit on the WeakSet
   * memo.
   *
   * ## HMR behavior
   *
   * The memo is keyed on **constructor identity**, not class name.
   * `HotReloadApi.reload` re-evaluates a module and produces a NEW
   * class binding (per `ModuleApi.stamp`'s "first-stamp-wins" rule —
   * same name, fresh identity). The new class is not in the WeakSet,
   * so the next first-instance-of-class registration re-runs
   * validation against whatever `__validateComposition__` is on the
   * NEW chain. Old class identities stay memoized — fine, because
   * nothing creates new instances of a post-HMR-retired class.
   *
   * **Leaf reload required.** Reloading a mixin module alone is NOT
   * enough to pick up a new check. JS class inheritance is bound at
   * class-definition time: `class Coin extends StackableMixin(Idea)`
   * captures whatever `StackableMixin` returned at that expression's
   * evaluation. Reloading `Stackable.ts` produces a new mixin
   * function and registers it with `HotReloadApi`, but `Coin`'s
   * prototype chain still points at the OLD mixin output. Since
   * `Coin`'s constructor identity hasn't changed, the WeakSet hit
   * memoizes the old validation forever.
   *
   * To rotate the validation: reload the **leaf class** too. That
   * re-evaluates its `class Coin extends StackableMixin(Idea)`
   * expression against the new mixin output, produces a fresh
   * `Coin` constructor identity, and the next first-instance triggers
   * the new check.
   *
   * No auto-cascade — there's no machinery that reloads leaves when
   * a mixin reloads. That's intentional: bulk re-instantiation while
   * a player is mid-action would be jarring. The right tool for
   * "refresh every Stackable in the world" is an MQL query (e.g.,
   * `world:[mixin.StackableMixin]`) plus an explicit reload, run by
   * the dev when they're ready. Forgetting to reload leaves doesn't
   * create inconsistency — the old check just keeps applying; the
   * new constraint silently doesn't tighten, but nothing breaks.
   *
   * Cross-reference: `docs/subsystems/mixins.md` §Composition
   * validation, `docs/subsystems/hot-reload.md` §Composition
   * validation.
   *
   * ## Current opt-ins
   *
   * - `StackableMixin` — `⊥ Container`, `⊥ Singleton`,
   *   `stackIdentityFields ⊂ persistentFields`.
   * - `PerceiverMixin` — requires `Sensor` on the chain. The TS
   *   bound is loose (`MixinConstructor`); the `Perceiver extends
   *   Sensor` interface relationship narrows the type but doesn't
   *   enforce composition. Without runtime co-composition,
   *   `MixinApi.isPerceiver` would lie.
   *
   * ## Not migrated (TypeScript bound already covers)
   *
   * A bound is cheaper and more specific — see the principle in
   * `docs/subsystems/mixins.md` §Composition validation. These
   * mixins document a constraint, but the constraint is enforced at
   * compile time and doesn't need the runtime hook:
   *
   * - `AdornableMixin` — `MixinConstructor<Stuff & Container>`.
   * - `WearableMixin` / `WieldableMixin` —
   *   `MixinConstructor<Stuff & Slottable & Containable>`.
   * - `MobileMixin` — `MixinConstructor<Stuff & Containable>`.
   * - `PosturedMixin` / `MountableMixin` / `DrivableMixin` —
   *   `MixinConstructor<Stuff & Slotted>`.
   * - `WorkspaceMixin` — `MixinConstructor<Stuff & Environment>`.
   *
   * Soft pairings documented in JSDoc but not strictly required
   * (e.g., `AdornmentMixin` typically composed with `Containable` so
   * it can become inventory after detach — but a never-detached
   * adornment is fine without it) are not modeled here either.
   */
  public static assertComposable(constructor: AnyConstructor): void {
    if (this.#validatedClasses.has(constructor)) return;
    MixinApi.#validateFieldMeta(constructor);
    let current: unknown = constructor;
    while (current && current !== Object && (current as MixinClass).prototype) {
      const c = current as MixinClass & {
        __validateComposition__?: (ctor: AnyConstructor) => void;
      };
      if (
        Object.prototype.hasOwnProperty.call(c, '__validateComposition__') &&
        typeof c.__validateComposition__ === 'function'
      ) {
        c.__validateComposition__(constructor);
      }
      current = Object.getPrototypeOf(current);
    }
    this.#validatedClasses.add(constructor);
  }

  /**
   * The `ref: 'instance'` fields of a class, or `null` when it has none
   * — the set the proxy get-trap consults to self-heal a destroyed
   * target on read.
   *
   * **Every** single instance ref self-heals on read; the `lifetime`
   * axis names only the *destruct-side* rule. That is not a
   * simplification: three shipped sites already carry two rules at once
   * (`Hauler`/`Haulable` are symmetric AND self-heal, `Containable`
   * is self-heal AND R2.4, `Boundary`'s anchors are symmetric AND
   * owned), so making the axes exclusive would contradict the tree.
   * `weak` therefore means "no destruct-side rule", not "the only one
   * that heals".
   *
   * Returns `null` rather than an empty set on purpose: the trap's hot
   * path is a single `!== null`, and for nearly every class in the game
   * that is the whole cost.
   *
   * Memoized on constructor identity, which is HMR-correct — a reloaded
   * module yields a fresh constructor and therefore a fresh entry.
   */
  public static getWeakRefFields(
    constructor: AnyConstructor
  ): ReadonlySet<string> | null {
    const cached = MixinApi.#weakRefFields.get(constructor);
    if (cached !== undefined) return cached;
    const meta = MixinApi.getAllFieldMeta(constructor);
    const fields = Object.keys(meta).filter(
      (f) => meta[f]!.ref === 'instance'
    );
    const result = fields.length > 0 ? new Set(fields) : null;
    MixinApi.#weakRefFields.set(constructor, result);
    return result;
  }

  static #weakRefFields = new WeakMap<
    AnyConstructor,
    ReadonlySet<string> | null
  >();

  /**
   * Reference-axis validation, run once per class at registration.
   *
   * These are not style rules. Each names a combination that cannot be
   * made to work, so the honest place to find out is registration —
   * loudly, naming the field and the class — rather than a silent
   * mis-persist or a dangling ref discovered months later.
   *
   * Checked on the MERGED metadata, which is why it lives here and not
   * in `lint:field-meta`: the merge is property-level up the prototype
   * chain, so a base may declare `ref: 'instance'` and a subclass
   * sharpen it with a `lifetime`. Only a walk that holds the
   * constructor can see the result. The static lint carries the
   * complementary rules — the ones that are wrong within a single class
   * body no matter what any other layer says.
   *
   * Rule 4 is deliberately **same-class only**. A cross-class pair
   * (`Adornment.adornedTo` ↔ `Adornable.fixtureSlots`) lives on two
   * different hosts, and registering one cannot see the other; that case
   * belongs to `lint:field-meta`, which sees the whole tree statically.
   */
  static #validateFieldMeta(constructor: AnyConstructor): void {
    const meta = MixinApi.getAllFieldMeta(constructor);
    const name = (constructor as { name?: string }).name ?? '<anonymous>';
    const fail = (field: string, why: string): never => {
      throw new Error(
        `${name}.fieldMeta['${field}']: ${why}. See docs/ref-shapes.md.`
      );
    };

    for (const [field, entry] of Object.entries(meta)) {
      if (entry.ref === 'instance' && entry.persistent) {
        fail(
          field,
          `an instance ref cannot be persistent — a stuffId does not ` +
            `survive a reboot, so there is nothing durable to write down ` +
            `(an IDENTITY ref with persistent: true is the normal case)`
        );
      }
      if (entry.ref?.startsWith('identity') && entry.lifetime) {
        fail(
          field,
          `an identity ref takes no lifetime — it re-resolves from its ` +
            `path on read, so it cannot dangle`
        );
      }
      if (entry.lifetime && entry.ref !== 'instance') {
        fail(
          field,
          `declares lifetime '${entry.lifetime}' without ref: 'instance' ` +
            `— a lifetime is the destruct-side rule for an instance ref`
        );
      }
      if (entry.lifetime === 'symmetric' && !entry.inverse) {
        fail(
          field,
          `is symmetric with no 'inverse' — the framework cannot find ` +
            `what to clear on the other side`
        );
      }
      // Same-class reciprocity. A cross-class inverse is invisible from
      // here and is left to the whole-tree lint; an inverse naming a
      // field this class DOES declare must point back.
      const other = entry.inverse ? meta[entry.inverse] : undefined;
      if (entry.inverse && other && other.lifetime !== 'symmetric') {
        fail(
          field,
          `names inverse '${entry.inverse}', which this class declares ` +
            `but not as symmetric — a symmetric pair must be reciprocal`
        );
      }
    }
  }

  static #validatedClasses = new WeakSet<AnyConstructor>();
}



/**
 * Collect every gated-mixin name *conferred* onto `stuff`, from BOTH
 * conferral sources — the innate⊕acquired union:
 *   - **acquired**: every augment the body bears (`AugmentMixin.confers()`)
 *     — slot occupants via `getAllOccupants`, carried ones via the
 *     recency stack's `environment` sources (aether-devices D1);
 *   - **innate**: the actor's species (`Species.innateMixins`), reached
 *     via the structural `getSpecies()` surface. A shade is tuned this way
 *     too — every shade is the shade species (aether-devices); the per-body
 *     `getConferredMixinNames` leg it once needed is retired.
 *
 * Used by `getActiveMixins` to resolve gated mixins' activation state.
 * A non-Slotted host simply contributes no augment names; a host with
 * no species contributes no innate names. Both surfaces are duck-typed
 * to avoid a startup import cycle through `SlotApi` / `Species`.
 */
function collectAugmentConferralNames(stuff: Stuff): Set<string> {
  const out = new Set<string>();
  // ⭐ The acquired leg: every augment the body BEARS (aether-devices D1)
  // — slot occupants (a seated implant, a phone in a hand) and carried
  // ones (a phone in a pocket). One loop, each augment asked once; the
  // device decides in `confers()` (a phone answers from where it is).
  const asked = new Set<string>();
  const askAugment = (occupant: Stuff): void => {
    if (asked.has(occupant.stuffId)) return;
    asked.add(occupant.stuffId);
    if (!MixinApi.hasMixin(occupant, 'AugmentMixin' as MixinName)) return;
    const augment = occupant as unknown as {
      confers?: () => readonly string[];
    };
    if (typeof augment.confers !== 'function') return;
    let names: readonly string[];
    try {
      names = augment.confers();
    } catch {
      return;
    }
    for (const name of names) out.add(name);
  };
  // `getAllOccupants` is the SlottedMixin surface — returns a
  // Map<slotName, ReadonlySet<occupant>>. Structural-shape lookup avoids
  // importing SlotApi at module load (would re-enter this module via its
  // decorator-decoration chain).
  const slotted = stuff as unknown as {
    getAllOccupants?: () => ReadonlyMap<string, ReadonlySet<Stuff>>;
  };
  const getter = slotted.getAllOccupants;
  if (typeof getter === 'function') {
    let occupantsByslot: ReadonlyMap<string, ReadonlySet<Stuff>> | undefined;
    try {
      occupantsByslot = getter.call(stuff);
    } catch {
      occupantsByslot = undefined;
    }
    if (occupantsByslot) {
      for (const occupantSet of occupantsByslot.values()) {
        for (const occupant of occupantSet) askAugment(occupant);
      }
    }
  }
  // Carried augments: a carried thing's `environment` verbs reach its
  // carrier at any depth and are kept exact on every move by the
  // containment chokepoint, so the body's recency stack is the record of
  // what it bears — an array scan, no walk of the carried tree. ⚠ A carried
  // augment with no `environment` verb is invisible here; every device
  // today switches (`switch`) and is a good (`ring`), so each is on it.
  if (MixinApi.isCommandGiver(stuff)) {
    let carried: readonly Stuff[] = [];
    try {
      carried = stuff.getCommandSources('environment');
    } catch {
      carried = [];
    }
    for (const c of carried) askAugment(c);
  }
  // Intrinsic (innate) conferral: union the actor's species
  // `innateMixins`, the mirror of `AugmentMixin.confers()`. A born-attuned
  // species confers `AetherMixin` with no implant. Hot-path cost is one
  // `getSpecies()` templatePath lookup, run only when a gated mixin is hit.
  // ⭐ Narrowed by the Organism predicate and read off the species base
  // (species W1, P4: this was a structural duck-type).
  if (MixinApi.isOrganism(stuff)) {
    for (const name of stuff.getSpecies()?.getInnateMixins() ?? []) out.add(name);
  }
  return out;
}

SecurityApi.decorateApiClass(MixinApi);

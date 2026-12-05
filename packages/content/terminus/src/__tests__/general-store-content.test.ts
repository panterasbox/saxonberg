/**
 * Content-integrity tests for the general-store seeds (pure YAML reads, the
 * bar-content / cast-content discipline — no clone pipeline). Catches a
 * typo'd stock path, a mispriced or fungible staple, a dangling exit, or a
 * broken Business wiring here, not silently at buy/traverse time.
 *
 * The load-bearing invariant: every ownable staple is a discrete
 * `/lib/stuff/Thing` (never Stackable) — chattel is stamped per-instance, so
 * a fungible stack would fall through the buy/consign loops.
 */

import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, readdirSync } from "fs";
import { fileURLToPath } from "url";
import YAML from "yaml";

const STORE_DIR = fileURLToPath(
  new URL("../../../terminus/content/world/terminus/general-store/", import.meta.url),
);
// The object clusters are the generic-objects pack's rows (content-packs wave 3).
const OBJ_DIR = fileURLToPath(
  new URL("../../../generic-objects/content/stuff/", import.meta.url),
);
// The homebrew kit lines (fermentation D15) live with the trades they
// miniaturize; the carboy + culture jar ride OBJ_DIR (the commons).
const WINE_DIR = fileURLToPath(
  new URL("../../../trade-winemaking/content/trade/winemaking/", import.meta.url),
);
const BREW_DIR = fileURLToPath(
  new URL("../../../trade-brewing/content/trade/brewing/", import.meta.url),
);
const DIST_DIR = fileURLToPath(
  new URL("../../../trade-distilling/content/trade/distilling/", import.meta.url),
);
// The growing cluster (pots, seeds, plants) is the produce trade's (libations drain).
const PRODUCE_DIR = fileURLToPath(
  new URL("../../../trade-farming/content/trade/farming/", import.meta.url),
);
// The supplied lines (economic bootstrap D14): the coffee sack is the
// cooking trade's row, bought at the cash-and-carry on terms and shelved
// by the keeper — stocked cross-pack like everything else that is not the
// store's own.
const COOKING_DIR = fileURLToPath(
  new URL("../../../trade-cooking/content/trade/cooking/", import.meta.url),
);
// The upkeep kit is the residence pack's (residences D18) — the store
// stocks it cross-pack, the same way it stocks the farming pots.
const RESIDENCE_DIR = fileURLToPath(
  new URL("../../../residence/content/system/residence/", import.meta.url),
);
// The mana line (TPA reform W5): the cell and the lamp are arcana's —
// the store stocks them cross-pack, the same way it stocks the farming
// pots and the residence kit.
const ARCANA_DIR = fileURLToPath(
  new URL("../../../arcana/content/system/arcana/", import.meta.url),
);
// The haulage line (logistics W5/W6): the rigs are the transport
// system's rows, stocked cross-pack like the farming pots.
const TRANSPORT_DIR = fileURLToPath(
  new URL("../../../transport/content/system/transport/", import.meta.url),
);
// The phone charger (aether-devices D12) is the energy pack's row.
const ENERGY_DIR = fileURLToPath(
  new URL("../../../energy/content/system/energy/", import.meta.url),
);
const FISHING_DIR = fileURLToPath(
  new URL("../../../trade-fishing/content/trade/fishing/", import.meta.url),
);
// ⭐ The pick haft (assembly drive 16): a woodworker's part, a wear part
// the shop carries so a miner can re-haft rather than buy a whole pick.
const CARPENTRY_DIR = fileURLToPath(
  new URL("../../../trade-carpentry/content/trade/carpentry/", import.meta.url),
);
const CERAMICS_DIR = fileURLToPath(
  new URL("../../../trade-ceramics/content/trade/ceramics/", import.meta.url),
);
const FORESTRY_DIR = fileURLToPath(
  new URL("../../../trade-forestry/content/trade/forestry/", import.meta.url),
);
const MEDICINE_DIR = fileURLToPath(
  new URL("../../../trade-medicine/content/trade/medicine/", import.meta.url),
);
const APICULTURE_DIR = fileURLToPath(
  new URL("../../../trade-apiculture/content/trade/apiculture/", import.meta.url),
);
const SERICULTURE_DIR = fileURLToPath(new URL("../../../trade-sericulture/content/trade/sericulture/", import.meta.url));

/**
 * ⭐ Where a stocked good's row lives, by the prefix of its template
 * path — longest prefix wins, and the commons is the fallback.
 *
 * This was an eight-deep nested ternary, doubled (one chain to pick the
 * directory, a second identical one to strip the prefix). The haulage
 * line would have made it nine, so it is a table: one row per pack, the
 * prefix written once, and adding a line to the counter is adding a row
 * here rather than threading two more branches through both chains.
 */
// ⭐⭐ The four packs the REACHABILITY SWEEP's lines reach into. Each was
// already a dependency of this pack; what was missing was a shelf line,
// so these roots had never needed naming here.
const COOKING_TOOLS_DIR = fileURLToPath(
  new URL("../../../trade-cooking/content/trade/cooking/", import.meta.url),
);
const HAULAGE_DIR = fileURLToPath(
  new URL("../../../trade-haulage/content/trade/haulage/", import.meta.url),
);
const TEXTILES_DIR = fileURLToPath(
  new URL("../../../trade-textiles/content/trade/textiles/", import.meta.url),
);
const DYEING_DIR = fileURLToPath(
  new URL("../../../trade-dyeing/content/trade/dyeing/", import.meta.url),
);

// ⭐ The wear-part line (assembly W6) reaches four more trades: the
// glasshouse's pane, the smith's share, the tanner's sole and the tailor's
// cushion — each from the pack whose trade makes it.
const GLASS_DIR = fileURLToPath(
  new URL("../../../trade-glass/content/trade/glass/", import.meta.url),
);
const SMITHING_DIR = fileURLToPath(
  new URL("../../../trade-smithing/content/trade/smithing/", import.meta.url),
);
const TANNING_DIR = fileURLToPath(
  new URL("../../../trade-tanning/content/trade/tanning/", import.meta.url),
);
const TAILORING_DIR = fileURLToPath(
  new URL("../../../trade-tailoring/content/trade/tailoring/", import.meta.url),
);
const RUBBER_DIR = fileURLToPath(
  new URL("../../../trade-rubber/content/trade/rubber/", import.meta.url),
);

const GOOD_HOMES: { prefix: string; dir: () => string }[] = [
  { prefix: "/trade/haulage/", dir: () => HAULAGE_DIR },
  { prefix: "/trade/textiles/", dir: () => TEXTILES_DIR },
  { prefix: "/trade/dyeing/", dir: () => DYEING_DIR },
  { prefix: "/world/terminus/general-store/", dir: () => STORE_DIR },
  { prefix: "/trade/farming/", dir: () => PRODUCE_DIR },
  { prefix: "/trade/cooking/", dir: () => COOKING_DIR },
  { prefix: "/system/residence/", dir: () => RESIDENCE_DIR },
  { prefix: "/trade/winemaking/", dir: () => WINE_DIR },
  { prefix: "/trade/brewing/", dir: () => BREW_DIR },
  { prefix: "/trade/distilling/", dir: () => DIST_DIR },
  { prefix: "/system/arcana/", dir: () => ARCANA_DIR },
  { prefix: "/system/transport/", dir: () => TRANSPORT_DIR },
  { prefix: "/system/energy/", dir: () => ENERGY_DIR },
  { prefix: "/trade/fishing/", dir: () => FISHING_DIR },
  { prefix: "/trade/medicine/", dir: () => MEDICINE_DIR },
  { prefix: "/trade/carpentry/", dir: () => CARPENTRY_DIR },
  // The pottery's plant pots and honey jar (ceramics W6).
  { prefix: "/trade/ceramics/", dir: () => CERAMICS_DIR },
  // The billhook (repair W5) — the forestry pack's tool, sold here.
  { prefix: "/trade/forestry/", dir: () => FORESTRY_DIR },
  // ⭐ The beekeeper's kit. It is stocked HERE rather than in the valley
  // because a general store's job IS importing — and the one line that
  // mints life (the nucleus) belongs in a shop for the same reason.
  { prefix: "/trade/apiculture/", dir: () => APICULTURE_DIR },
  { prefix: "/trade/sericulture/", dir: () => SERICULTURE_DIR },
  // ⭐ The cane knife (cover build) — the sugar trade's tool, sold here.
  { prefix: "/trade/sugar/", dir: () => fileURLToPath(new URL("../../../trade-sugar/content/trade/sugar/", import.meta.url)) },
  { prefix: "/trade/glass/", dir: () => GLASS_DIR },
  { prefix: "/trade/smithing/", dir: () => SMITHING_DIR },
  { prefix: "/trade/tanning/", dir: () => TANNING_DIR },
  { prefix: "/trade/cordage/", dir: () => fileURLToPath(new URL("../../../trade-cordage/content/trade/cordage/", import.meta.url)) },
  { prefix: "/trade/tailoring/", dir: () => TAILORING_DIR },
  // ⭐ The cleansers' shelf (cleanliness W3).
  { prefix: "/trade/chandlery/", dir: () => fileURLToPath(new URL("../../../trade-chandlery/content/trade/chandlery/", import.meta.url)) },
  { prefix: "/trade/fuel/", dir: () => fileURLToPath(new URL("../../../trade-fuel/content/trade/fuel/", import.meta.url)) },
  { prefix: "/trade/quarrying/", dir: () => fileURLToPath(new URL("../../../trade-quarrying/content/trade/quarrying/", import.meta.url)) },
  // ⭐ The rubber works' boots, gloves and coat (rubber build).
  { prefix: "/trade/rubber/", dir: () => RUBBER_DIR },
  // The commons — the generic-objects pack, and the fallback.
  { prefix: "/stuff/", dir: () => OBJ_DIR },
];

const CH_DIR = fileURLToPath(
  new URL("../../../terminus/content/world/terminus/counting-houses/", import.meta.url),
);
// The title claims are this pack's (residences D18).
const MANIFEST = fileURLToPath(
  new URL("../../pack.yaml", import.meta.url),
);

interface Seed {
  class?: string;
  data?: Record<string, unknown>;
}

function load(dir: string, file: string): Seed {
  return YAML.parse(readFileSync(`${dir}${file}`, "utf8")) as Seed;
}

/**
 * The class a row EFFECTIVELY names — its own, or the nearest one up its
 * `extends:` chain. The kernel's `pack-roots.effectiveRow` does this for
 * the lint family; this is the one-parent case a content test needs.
 */
function classOf(seed: Seed, file: string): string {
  if (seed.class) return seed.class;
  const parent = (seed as { extends?: string }).extends;
  if (!parent) {
    throw new Error(`${file} states neither class: nor extends:`);
  }
  // Content-tree paths mirror template paths. The two roots a store good
  // can inherit from: the store's own namespace, and the commons
  // (`/stuff/…` → the generic-objects pack, which is `OBJ_DIR`'s parent).
  const candidates = [
    `${STORE_DIR}${parent.replace("/world/terminus/general-store/", "")}.yaml`,
    `${OBJ_DIR}${parent.replace("/stuff/", "")}.yaml`,
    // ⭐ A trade good may extend another trade's (the rubberized coat is
    // the tailor's coat in other cloth): resolve through the good homes.
    ...GOOD_HOMES.filter((h) => parent.startsWith(h.prefix)).map(
      (h) => `${h.dir()}${parent.slice(h.prefix.length)}.yaml`,
    ),
  ];
  for (const candidate of candidates) {
    let raw: string;
    try {
      raw = readFileSync(candidate, "utf8");
    } catch {
      continue;
    }
    return classOf(YAML.parse(raw) as Seed, candidate);
  }
  throw new Error(`${file}: cannot resolve parent ${parent}`);
}

describe("general-store content integrity", () => {
  it("the zone, room, fixtures, business, and cast are wired", () => {
    const zone = load(
      fileURLToPath(new URL("../../../terminus/content/world/terminus/", import.meta.url)),
      "general-store.yaml",
    );
    expect(zone.class).toBe("/platform/idea/place/CartesianZone");

    const room = load(STORE_DIR, "shop-floor.yaml");
    // ⭐ Persistent (cleanliness D31): a kept place's floor outlives a restart;
    // and a hall — one particular interior (the room rung).
    expect(room.class).toBe("/platform/place/PersistentHall");
    expect(room.data?.props).toEqual([
      "/world/terminus/general-store/counter",
      "/world/terminus/general-store/consignment-shelf",
      // ⭐ A prime cut on the open shelf (cold-storage build) — the warm
      // twin of the one kept in the walk-in cold room next door, so a look
      // at both reads the cold chain's whole point.
      "/stuff/thing/items/prime-cut",
      // ⭐ A hearth (the envelope build). A shop with a street door
      // that opens all day is the room that most obviously wants one,
      // and it gives the realm one place a player can walk into, light
      // a fire, and feel the room change — which is what makes the
      // envelope something a person can act on rather than read about.
      "/stuff/thing/Hearth",
      // ⭐⭐ And fuel in reach of it, which is the fire build's content
      // half: before it, a burner's fuel was a Reserve a row authored
      // once and nothing could refill, so a room with a fire needed no
      // wood on the floor and had none. **Nine rooms were like this.**
      // ⚠ Bounded props, never a faucet — a starting condition, not a
      // supply. What restocks it is the trade that makes it.
      { template: "/stuff/thing/items/dry-log", count: 2 },
      // ⭐ The store's loads on its meter (power-utility W6): three shop
      // lights of one row — one line, *the shop lights* — and a charger
      // plugged in at the counter.
      { template: "/world/terminus/general-store/thing/shop-light", count: 3 },
      "/world/terminus/general-store/thing/charger",
    ]);
    // The troupe is declared, not derived: the NPCs ride `cast:`.
    expect(room.data?.cast).toEqual([
      "/world/terminus/general-store/agent/clerk",
      "/world/terminus/general-store/agent/keeper",
    ]);

    expect(load(STORE_DIR, "counter.yaml").class).toBe("/trade/shopkeeping/thing/Stock");
    expect(load(STORE_DIR, "consignment-shelf.yaml").class).toBe(
      "/trade/shopkeeping/thing/ConsignmentShelf",
    );
    expect(load(STORE_DIR, "business.yaml").class).toBe(
      "/platform/idea/Business",
    );
    // Both are named people (Pemby, Odell Marrow), so both sit on the
    // Cast rung — one live instance per row, enforced by the throw at the
    // second clone rather than by the 39-row accident that used to hold.
    expect(load(STORE_DIR, "agent/clerk.yaml").class).toBe(
      "/platform/agent/Cast",
    );
    expect(load(STORE_DIR, "agent/keeper.yaml").class).toBe(
      "/platform/agent/Cast",
    );
  });

  // The real, discrete item classes the store sells — each extends `Thing`
  // (chattel-stampable) and none composes StackableMixin. A stray Stackable
  // class would fail the allowlist; the runtime `!isStackable` proof lives in
  // the standup integration test (which clones the goods for real).
  const DISCRETE_ITEM_CLASSES = new Set([
    "/platform/thing/Thing",
    // ⭐⭐ `Good` — and it was MISSING, which is the wrong way round:
    // `GoodBase = ChattelMixin(ConcealableMixin(Thing))`, so `Good` is
    // THE discrete-chattel class and `Thing` above it is the one that is
    // not chattel. ⚠ The omission is a trap, not a gap: an author adding
    // a plain saleable good hits this list, "fixes" it by dropping to
    // `Thing` — and the standup test then fails on the real runtime
    // check (*is not chattel*) one layer down. Found by the fire build's
    // sweep adding the smoker's sacking.
    "/platform/thing/Good",
    // A `Provision` is the food class — discrete, `Crafted` (so it carries a
    // maker's mark and a grade), and no more Stackable than a bare `Thing`. The
    // ration pack is one: perishable matter belongs on the class that says
    // so, not on the generic `Thing` that happened to be carrying the gauge.
    "/platform/thing/Provision",
    // ⭐ The garden's watering past the can (water supply, the review): the
    // rubber hose coupled with `tie`, and the sprinkler it feeds — each a
    // Good underneath.
    "/platform/thing/WaterHose",
    "/platform/thing/Sprinkler",
    // ⭐ The cleansers' shelf and the soap-maker's kit (cleanliness W3) —
    // each a Good underneath: the cured bar, a flask, a lump of fuller's
    // earth or chalk, the hopper, the kettle and the frame.
    "/trade/chandlery/thing/SoapBar",
    "/platform/thing/Receptacle",
    "/platform/thing/Lump",
    "/trade/chandlery/thing/Hopper",
    "/trade/chandlery/thing/SoapKettle",
    "/platform/thing/Mould",
    // ⭐ Wood ash is a heap of a STRENGTH, not food (potash D1) — a Good
    // with a composition and a grade.
    "/trade/fuel/thing/Ash",
    // The rug a floor is kept under, and beaten (cleanliness D15).
    "/platform/thing/Rug",
    // A clothes line a wash is hung out on (cleanliness D11) — the rack class.
    "/platform/thing/DryingRack",
    // ⭐ Still shipped, and now narrowed to what it is FOR: a light that
    // burns nothing (the glowcap jar and its fixture, which are a
    // fungus). The lantern and the torch moved to `Lamp`.
    "/platform/thing/ColdLight",
    // ⭐ A light that burns fuel — `BurnerMixin` over a `LightSource`,
    // so it has a reserve, a burn rate and a burnout edge for free.
    "/platform/thing/Lamp",
    // ⭐ The homebrew kit's small press — a screw press, which every press
    // a recipe asks for is now (thing-rows D18): a Good underneath.
    "/platform/thing/ScrewPress",
    // ⭐ A spare part — the plough share, a sole, a bowstring, a whorl — is a
    // `Part` (thing-rows D11): made, worn, fitted, and no tool on its own.
    "/platform/thing/Part",
    "/platform/thing/equipment/Weapon",
    // ⭐ The injury build's armour + arms line (W-A5 / W-C1). A `Garment`
    // is the covering class (padded gambeson → steel breastplate, one
    // class differing by row data and material); a `Launcher` is the bow
    // and the musket (a `Weapon` that fires a projectile). Both discrete,
    // neither Stackable — you own a breastplate, you do not carry it as a
    // quantity. The AMMUNITION they fire is the one exception, below.
    "/platform/thing/equipment/Garment",
    "/platform/thing/equipment/Launcher",
    // ⭐ The same families made of parts — boots, hafted arms, the bow,
    // the pick, the lantern — are THESE classes: a row with a bill is
    // made of parts, a row without is one piece (repair D4).
    "/platform/thing/Receptacle",
    // A `Feeder` is a `Receptacle` that an animal eats from — the same
    // Bulkable/Container/Thing stack with one marker mixin on top, and no
    // more Stackable than the waterskin beside it on the shelf. The store
    // sells a tin saucer so somebody can put water down for the cat.
    "/platform/thing/Feeder",
    // ⭐⭐⭐ THE REACHABILITY SWEEP's nineteen. Each of these classes backs
    // a row that was authored, described and reachable by NOBODY until the
    // sweep put it on this shelf — `lint:reachability`'s arm R is what
    // found them. None is Stackable, which is this allowlist's actual
    // question: a `Hearth` is a fire you carry or a stove you buy, a
    // `Flask` is a thermos, a `Crate` is a basket, a `Pack` is a
    // backpack, a `Cutlery` is a fork, and a `KitchenTool` is the cleaver
    // and the saw whose absence from any shelf meant `butcher`'s deepest
    // step could not be reached by anybody from the day it merged.
    "/platform/thing/Hearth",
    "/platform/thing/Flask",
    "/platform/thing/Crate",
    // ⭐ A phone (aether-devices D12) — a `Good` underneath, discrete,
    // titled per instance; and the energy pack's charger, a `Good` too.
    "/platform/thing/Phone",
    "/system/energy/thing/Charger",
    "/platform/thing/Cutlery",
    "/platform/thing/equipment/Pack",
    // ⚠ The realm's ONLY DisguiseGarment. Until the sweep the whole
    // appearsAs mechanism had no garment anybody could obtain.
    "/platform/thing/equipment/DisguiseGarment",
    "/platform/thing/KitchenTool",
    "/trade/textiles/thing/SpinningTool",
    "/trade/dyeing/thing/DyeVat",
    // ⭐ A `Watch` (University Avenue's, over the kernel's mechanism) — a brass
    // hunter-cased pocket watch, `Sealable` + `MechanicalMovement` over a
    // `Good`, discrete and no more Stackable than the lantern. It is on
    // the shelf since the reachability sweep because `wind` and `adjust`
    // are shipped verbs whose only instrument in the realm was in an
    // NPC's pocket — a verb whose one instrument belongs to somebody else
    // is reachable in theory and unreachable in fact.
    "/world/terminus/university-avenue/thing/Watch",
    // The crafting goods: the sewing kit and the sewing MACHINE are both
    // `MendingTool` — one class, because they afford identically and
    // differ only in `rate`/`control`, which is row data. The whetstone
    // carries the Audible rasp AND its own carried-only `sharpen`, and
    // lives in the smithing pack so the kernel never names a trade's
    // view. The ingot a Meltable Thing — all discrete, none Stackable.
    "/platform/thing/Tool",
    // The cleanliness instruments (review: the verb goes on what PERFORMS
    // the act, not the room): the broom and flue brush sweep, rushes strew,
    // a heap is disposed of.
    "/platform/thing/SweepingTool",
    // A towel (cleanliness B56) — a cloth you dry with.
    "/platform/thing/Cloth",
    "/platform/thing/Litter",
    "/platform/thing/Heap",
    "/platform/thing/MendingTool",
    "/trade/smithing/thing/Whetstone",
    "/platform/thing/Ingot",
    // The gardening line (husbandry phase 1): a pot is a Slotted fixture
    // with a bulk interior for soil, a seed a discrete Thing naming the
    // plant it grows into. Both stocked from ordinary `/obj/` templates.
    "/platform/thing/PlantPot",
    // ⭐ The pottery's flower pots and clay vessels (ceramics W6).
    "/trade/ceramics/thing/FlowerPot",
    "/trade/ceramics/thing/ClayVessel",
    "/platform/thing/Seed",
    // The mana line (TPA reform W5): a cell is a Charged + Slottable
    // shell — a wand that fits a bay instead of a hand — and the lamp is
    // the domestic half of the mana-powered device category. Both
    // discrete, neither Stackable.
    "/system/arcana/thing/ManaCell",
    "/system/arcana/thing/ManaLamp",
    // The homebrew line (fermentation D15): the carboy and culture jar
    // are Vat-family vessels (the transform rides the vessel), the
    // small still the distilling pack's furnace-tool — all discrete.
    "/platform/thing/Vat",
    "/trade/distilling/thing/Still",
    // The furnishings line (residences D7/D11), likewise stocked from the
    // shared `/stuff/thing/fixture/` rows: `Chair` is the reusable
    // posture-bearing class (a bed and an armchair differ only in their
    // authored slot and rest quality), `Fitting` the table, `Chest` the
    // wardrobe, and `SconceLamp` the one class the line needed — a light
    // that goes on a WALL rather than in a pocket.
    // ⭐⭐ The haulage line (logistics W5/W6). A `Handcart` is the
    // encumbrance build's shipped class — placed nowhere and sold
    // nowhere until this build put it on a shelf, which is what makes
    // the labor market's first rung reachable on a stipend. The other
    // three are one `HaulageRig` class differing only in row data
    // (capacity, tare, what pulls it), the way the furnishings line is
    // one `Chair`. All discrete, none Stackable — a cart is a thing you
    // own, not a quantity you carry.
    "/platform/thing/Cart",
    "/system/transport/thing/HaulageRig",
    // The bed and the armchair are `Chair`s made of parts (frame + cushion).
    "/platform/thing/Furniture",
    // The sleep build's bedroll: a Chair that folds, carried (not fixed).
    "/platform/thing/FoldingFurniture",
    "/platform/thing/Fitting",
    "/platform/thing/Chest",
    "/generic-objects/thing/SconceLamp",
    // ⭐⭐ The beekeeper's line (apiculture). A `Hive` is a `Vessel` that
    // is ALSO alive — the colony is the organism — which is the first
    // thing in the game to be both, and a `Colony` (the nucleus) is bees
    // with no box: a Thing you carry and `put` into a hive. The `Smoker`
    // is a `Burner` you hold, the `HiveBox` a super, the `Frame` a frame.
    // All discrete, none Stackable: you own a hive, you do not carry
    // hives as a quantity.
    //
    // ⚠ The honey JAR is a `Vat` (already above): bulk honey needs a
    // sealable, maturing holder, because honey left open ferments.
    "/trade/apiculture/thing/Hive",
    "/trade/apiculture/thing/Colony",
    "/trade/apiculture/thing/HiveBox",
    "/trade/apiculture/thing/Frame",
    "/trade/apiculture/thing/Smoker",
    // ⭐ The silk grower's line (sericulture). An `EggLot` is a card of
    // eggs a tray adopts on `put`; a `RearingTray` is the box the worms
    // are the state of. The brush is a plain Good, the sapling a Seed.
    "/trade/sericulture/thing/EggLot",
    "/trade/sericulture/thing/RearingTray",
    "/trade/sericulture/thing/ReelingTool",
    "/trade/textiles/thing/ScouringCopper",
    // ⭐ The wear-part line (assembly W6): a pane is the glasshouse's
    // `GlassSheet`, and a cushion or a smoker's bellows is an `Assembly` — a
    // made thing of parts with no other capability. All discrete: you
    // own a cushion, you do not carry cushions as a quantity.
    "/trade/glass/thing/GlassSheet",
    "/platform/thing/Assembly",
    // The householder's kit — a `Tool` subclass in the residence
    // pack, because the verb it confers is a static on a class and a
    // row cannot carry one.
    "/system/residence/thing/HouseholdersKit",
    // ⭐ The SUPPLIED lines (economic bootstrap D14) — the first goods on
    // this counter that come from somewhere: a crate of the farm's limes
    // and a sack of the pantry's coffee, bought at the cash-and-carry on
    // terms by the keeper's `stocks` beat, never cloned by the reset
    // sweep. A `Crate` is a discrete container of produce; the coffee
    // sack is a `Bottle` (a bulk vessel — the cooking trade's sack shape).
    "/platform/thing/Crate",
    "/platform/thing/Package",
    // The tackle line (fishing B6): a rod and a pot/net are
    // `Tool` subclasses in the fishing pack (the instrument affords
    // the verb), a worm a bare Detailed Thing, the bowl a `Feeder` and
    // the fish food a `Provision` — all discrete, none Stackable.
    // The clinical-medicine instruments (blood + operations): Tool
    // subclasses that afford the acts; the blood bag is a Receptacle.
    "/trade/medicine/thing/Syringe",
    "/trade/medicine/thing/SutureKit",
    "/trade/fishing/thing/Rod",
    "/trade/fishing/thing/FishTrap",
    "/trade/fishing/thing/Bait",
    // ⭐ The carrying line (size and carrying W6): the halter is the one
    // garment a lead is tied to (worn AND Tieable), the headset the aether
    // implant made Wearable. Discrete, owned, one each.
    "/trade/tanning/thing/Halter",
    "/generic-objects/thing/Headset",
  ]);

  // ⭐ Ammunition is the ONE stackable good the store sells, and rightly:
  // a Projectile is `StackableMixin(Thing)` (the Coin shape — one row, one
  // quantity), because you buy arrows and musket-balls by the sheaf, not
  // one chattel-stamped stick at a time. The injury build (W-C2) put them
  // on the shelf. Every OTHER good stays discrete; this is the exception,
  // named so a second stackable staple can't sneak in unnoticed.
  // ⭐ …and the second, named: worked WOOD (assembly). A haft is Timber
  // because it seasons — one carved green warps where it is fitted — and
  // Timber stacks. A stack on a shelf now sells one piece at the piece
  // price and counts as its quantity toward par (the two defects that
  // made "discrete only" the safe rule).
  const AMMUNITION_CLASSES = new Set([
    "/platform/thing/equipment/Projectile",
    "/platform/thing/Timber",
  ]);

  /**
   * ⭐ The supplied lines (economic bootstrap D11/D14): each names the
   * distributor's business as its supplier, is priced `stocking` off an
   * authored base, and the keeper who buys them holds the `purchases`
   * seat with the `stocks` beat over this counter. The cash-and-carry it
   * buys at takes goods on terms. Five links, one test — a line with no
   * supplier is cloned from nothing, a keeper with no seat has no card,
   * a counter that says consignment owes nobody.
   */
  it("the supplied lines are bought on terms by a seated keeper, never cloned", () => {
    const counter = load(STORE_DIR, "counter.yaml");
    const lines = counter.data?.stockLines as { itemTemplatePath: string; par: number; from?: { supplier?: string; store?: string }; pricing?: string }[];
    const prices = counter.data?.prices as Record<string, number>;
    const supplied = lines.filter((l) => l.from?.supplier);
    expect(supplied.length).toBeGreaterThanOrEqual(2);
    const DISTRIBUTOR = "/world/terminus/counting-houses/distributor/idea/business";
    // ⭐ The pottery supplies its own lines (ceramics W6, local first).
    const POTTERY = "/world/terminus/hearts-delight/brickfield/idea/pottery";
    for (const line of supplied) {
      expect([DISTRIBUTOR, POTTERY]).toContain(line.from?.supplier);
      expect(line.pricing).toBe("stocking");
      expect(prices[line.itemTemplatePath], `${line.itemTemplatePath} has no base`).toBeGreaterThan(0);
    }
    // The supplier's counter takes goods on terms (rung 0).
    const cashAndCarry = load(
      fileURLToPath(new URL("../../content/world/terminus/counting-houses/distributor/thing/", import.meta.url)),
      "counter.yaml",
    );
    expect(cashAndCarry.data?.purchasing).toBe("terms");
    // The keeper: a `purchases` seat on the roster, and the beat over THIS counter.
    const business = load(STORE_DIR, "business.yaml");
    const positions = business.data?.positions as { key: string; purchases?: boolean }[];
    expect(positions.find((p) => p.key === "keeper")?.purchases).toBe(true);
    const slots = business.data?.rosterSlots as { positionKey: string; assignee: string }[];
    expect(slots.find((r) => r.positionKey === "keeper")?.assignee).toBe(
      "/world/terminus/general-store/agent/keeper",
    );
    // ⭐ The beat is the keeper SEAT's work (agent-taxonomy W5), done by
    // whoever holds it.
    const seat = (business.data?.positions as { key: string; duties?: { brain: string; config?: { counter?: string } }[] }[])
      .find((p) => p.key === "keeper");
    const beat = seat?.duties?.find((b) => b.brain === "/trade/shopkeeping/behavior/stocks");
    expect(beat?.config?.counter).toBe("/world/terminus/general-store/counter");
  });

  it("every priced/stocked good is a real item — discrete, or stackable ammo", () => {
    const counter = load(STORE_DIR, "counter.yaml");
    const lines = counter.data?.stockLines as { itemTemplatePath: string; par: number }[];
    const prices = counter.data?.prices as Record<string, number>;
    expect(lines.length).toBeGreaterThan(0);

    for (const line of lines) {
      // A stock line's `itemTemplatePath` takes ANY path: the store-local
      // staples live under `thing/` because they are store-specific, while
      // the gardening line points straight at the commons' templates
      // (duplicating those would mean two pots, and two seeds growing the
      // same plant, drifting apart). Resolve whichever home owns it.
      const home = GOOD_HOMES.find((h) =>
        line.itemTemplatePath.startsWith(h.prefix),
      );
      expect(home, `${line.itemTemplatePath}: no pack owns this prefix`).toBeDefined();
      const dir = home!.dir();
      const rel = line.itemTemplatePath.slice(home!.prefix.length);
      expect(existsSync(`${dir}${rel}.yaml`), line.itemTemplatePath).toBe(true);
      const good = load(dir, `${rel}.yaml`);
      // A real item class (backed by a shipped system, not a prop):
      // discrete chattel, or the one stackable exception, ammunition.
      // ⚠ `classOf`, not `good.class`: a child row states `extends:` and
      // no class, and reading the raw key on one is the go-blind failure
      // `pack-roots.effectiveDoc` exists for.
      const cls = classOf(good, line.itemTemplatePath);
      expect(
        DISCRETE_ITEM_CLASSES.has(cls) || AMMUNITION_CLASSES.has(cls),
        `${line.itemTemplatePath} class ${cls}`,
      ).toBe(true);
      // Priced, coinage-clean (a positive integer minor amount).
      const price = prices[line.itemTemplatePath];
      expect(Number.isInteger(price)).toBe(true);
      expect(price).toBeGreaterThan(0);
      expect(line.par).toBeGreaterThan(0);
    }
  });

  it("the goods are backed by real systems (not decorative props)", () => {
    // The rations are genuinely edible — their material is a food material.
    const rations = load(STORE_DIR, "thing/rations.yaml");
    expect(rations.class).toBe("/platform/thing/Provision");
    expect(String(rations.data?._materialPath)).toMatch(/^\/stuff\/idea\/material\/food\//);
    // ⭐ The lights actually emit, start unlit, and BURN FUEL. Since the
    // envelope build they are `Lamp` — a small furnace with a light on
    // it — rather than `PortableLight`, which is a switch and burned
    // forever. A light with no fuel reserve here is a light that never
    // goes out, which is the defect the class change exists to fix.
    for (const f of ["torch", "lantern"]) {
      const light = load(STORE_DIR, `thing/${f}.yaml`);
      // The lantern is the `Lamp` made of parts (its bill), the torch one piece.
      expect(light.class).toBe("/platform/thing/Lamp");
      expect(Number(light.data?.emittedIntensity)).toBeGreaterThan(0);
      // ⚠ `BurnerMixin.lit` defaults TRUE — a row that forgets this
      // ships alight on a shop shelf with its fuel draining.
      expect(light.data?.lit).toBe(false);
      // ⭐⭐ The fire build: a burner's fuel is a BED — kilograms, by
      // material — not a `'fuel'` Reserve. The Reserve was a percentage
      // of nothing: it could not say what the fire was burning, and
      // nothing could put more in, so no fire in the game could run
      // twice. These two ship charged (a torch IS its fuel; a lantern
      // comes with a fill of oil) and the bed is what says so.
      // ⚠ And the two differ BY DESIGN, so the assertion is per-light
      // rather than shared: a torch IS its fuel (a charged bed, nothing
      // to refill), a lantern is FILLED (an interior slot and no bed,
      // sold dry). What they must share is a tank of SOME kind —
      // ⛔ the lantern shipped with neither, so `fuelSlot()` answered
      // `null` and it was a light that could never be lit.
      expect(Number(light.data?.maxBurnPowerW)).toBeGreaterThan(0);
      if (f === 'torch') {
        const bed = light.data?.fuelBed as Record<string, number> | undefined;
        expect(bed, 'the torch has no fuel bed').toBeTruthy();
        const charged = Object.values(bed ?? {}).reduce(
          (a, b) => a + Number(b),
          0,
        );
        expect(charged).toBeGreaterThan(0);
      } else {
        expect(light.data?.interiorBulk).toBe(true);
        expect(Number(light.data?.interiorCapacity)).toBeGreaterThan(0);
        expect(String(light.data?.interiorMaterial)).toMatch(/lamp-oil$/);
        // Sold dry: the oil is the shop's other line.
        expect(light.data?.interiorAmount).toBeUndefined();
      }
    }
    // The waterskin is a real fluid holder (a capacity to fill).
    const skin = load(STORE_DIR, "thing/waterskin.yaml");
    expect(skin.class).toBe("/platform/thing/Receptacle");
    expect(Number(skin.data?.interiorCapacity)).toBeGreaterThan(0);
    // The knife is a real bladed weapon (delivers an edge, wieldable).
    // ⭐ A blade weapon (thing-rows W6): its kind states the form and the hand.
    const knife = load(STORE_DIR, "thing/clasp-knife.yaml");
    expect(classOf(knife, "thing/clasp-knife.yaml")).toBe("/platform/thing/equipment/Weapon");
    expect((knife as { extends?: string }).extends).toBe("/stuff/thing/blade-weapon");
    expect(load(OBJ_DIR, "thing/blade-weapon.yaml").data?.constructionForm).toBe("bladed");
  });

  it("the Business operates the counter AND its room, and rosters the clerk", () => {
    const biz = load(STORE_DIR, "business.yaml");
    // ⚠⚠ BOTH, and the ROOM is the load-bearing half: a supplier is
    // found by the ROOM its counter stands in (`restocks` →
    // `counterRoomOf`), so a house listing only the fixture is
    // unfindable as a supplier and every par line naming it is skipped
    // silently. The tailor's cloth order was lost exactly that way.
    expect(biz.data?.operatingLocations).toEqual([
      "/world/terminus/general-store/counter",
      "/world/terminus/general-store/shop-floor",
    ]);
    // The keeper owns the shop — an `entity` appointing authority. (This
    // read `proprietorPath` until the shipped Businesses were ported off
    // the legacy spelling.)
    expect(biz.data?.appointingAuthority).toEqual({
      kind: "entity",
      path: "/world/terminus/general-store/agent/keeper",
    });
    const roster = biz.data?.rosterSlots as { positionKey: string; assignee: string }[];
    expect(roster[0]?.assignee).toBe("/world/terminus/general-store/agent/clerk");
    // The counter's businessPath points back at the Business.
    expect(load(STORE_DIR, "counter.yaml").data?.businessPath).toBe(
      "/world/terminus/general-store/business",
    );
  });

  it("the store is reciprocally exit-wired to the avenue block", () => {
    const room = load(STORE_DIR, "shop-floor.yaml");
    const exits = room.data?.exits as Record<string, { destination: string }>;
    expect(exits.south?.destination).toBe(
      "/world/terminus/counting-houses/avenue-block",
    );
    const avenue = load(CH_DIR, "avenue-block.yaml");
    const aExits = avenue.data?.exits as Record<string, { destination: string }>;
    expect(aExits.north?.destination).toBe(
      "/world/terminus/general-store/shop-floor",
    );
  });

  it("the store parcel is titled to the terminus municipality", () => {
    const manifest = YAML.parse(readFileSync(MANIFEST, "utf8")) as {
      requires: { title: { extent: string; holder?: { group?: string } }[] };
    };
    const row = manifest.requires.title.find(
      (p) => p.extent === "/world/terminus/general-store",
    );
    expect(row?.holder).toEqual({ group: "terminus" });
  });

  it("no shelf good uses an off-allowlist (Stackable-risking) class", () => {
    // ⚠ The store's own fixtures (the shop lights, the counter's charger —
    // power-utility W6) are props of the shop floor, not shelf goods.
    const floorProps = new Set(
      ((load(STORE_DIR, "shop-floor.yaml").data?.props ?? []) as Array<
        string | { template: string }
      >).map((p) => (typeof p === "string" ? p : p.template)),
    );
    const goods = readdirSync(`${STORE_DIR}thing/`).filter(
      (f) =>
        f.endsWith(".yaml") &&
        !floorProps.has(`/world/terminus/general-store/thing/${f.replace(/\.yaml$/, "")}`),
    );
    expect(goods.length).toBeGreaterThan(0);
    for (const f of goods) {
      const good = load(STORE_DIR, `thing/${f}`);
      // ⚠⚠ A child row states NO `class:` — it inherits one. Reading
      // `good.class ?? ""` on one is the failure `pack-roots.effectiveDoc`
      // exists for, and the reason fifteen gates had to be fixed the same
      // way: *a gate selecting on `raw.class` skips a class-less child
      // SILENTLY, which reads exactly like a pass.* Here it does not even
      // skip — the tin saucer went to `extends:` in the reachability sweep
      // and this assertion went red, which is the better of the two
      // outcomes and still not the right one. Resolve the parent.
      expect(classOf(good, f)).toBeTruthy();
      expect(DISCRETE_ITEM_CLASSES.has(classOf(good, f))).toBe(true);
    }
  });
});

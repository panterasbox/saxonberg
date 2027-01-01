/**
 * General-store standup — an integration test over the REAL counter seed +
 * good templates (loaded from disk, through the actual clone pipeline). Proves
 * the boot-stock path: materializing the Stock counter fires
 * `onCreate → reset`, which clones each authored line to its par off the
 * real good templates. The arrival-walk-in-miniature: a fresh clone of the
 * store counter is stocked and priced, ready to `buy`.
 *
 * Scoped to the counter + goods (the NPC cast needs the species tree — the
 * terminus-standup test stubs it — so it isn't materialized here).
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "fs";
import YAML from "yaml";
import { rowFile, packFiles, packSources } from "@saxonberg/server/pack-roots";
import { rememberShippedJoints } from "@saxonberg/server/mud/lib/craft/__tests__/joint-fixtures";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { ModuleApi } from "@saxonberg/server/mud/api/module";
import { Construction } from "@saxonberg/server/mud/lib/material/Construction";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { AppSettings } from "@saxonberg/server/mud/lib/config/AppSettings";
import TemplateApplier from "@saxonberg/server/mud/platform/idea/TemplateApplier";
import Stock from "@saxonberg/content-trade-shopkeeping/source/thing/Stock";
import PlantPot from "@saxonberg/server/mud/platform/thing/PlantPot";
import Seed from "@saxonberg/server/mud/platform/thing/Seed";
import type { Bulkable } from "@saxonberg/server/mud/lib/bulk/Bulkable";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Switchable } from "@saxonberg/server/mud/lib/boundary/Switchable";
import type { Burner } from "@saxonberg/server/mud/lib/fire/Burner";
import type { LightSource } from "@saxonberg/server/mud/lib/perception/LightSource";
import { installStore, type Doc } from "@saxonberg/server/mud/lib/persistence/__tests__/backend-store";
import { installV1QuantityMarshallers } from "@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers";
import { standAddressIndex } from "@saxonberg/server/mud/lib/address/__tests__/address-index";
// ⚠ Loaded up front: the counter clones its hives concurrently, and a pack
// class first imported by two clones at once can be read mid-evaluation
// by the test module runner ("available exports: ") — a harness quirk, not
// the world's (a running world loads it once, at first use).
import "../../../trade-apiculture/source/thing/Hive";
import { standMaterials } from "@saxonberg/server/mud/lib/material/__tests__/materials";

const PH = TemplateApplier.templatePath;
const STORE = "/world/terminus/city/general-store";

/** Where a pack's own code sits. */
function codeOf(id: string): string {
  const pack = packSources().find((p) => p.id === id);
  if (!pack) throw new Error(`no pack '${id}' ships code`);
  return pack.srcDir;
}

const COUNTER = "/world/terminus/city/general-store/counter";
const TORCH = "/world/terminus/city/general-store/thing/torch";

/**
 * The gardening line (husbandry phase 1) — stocked straight from ordinary
 * `/obj/` templates rather than store-local `thing/` copies, because
 * `itemTemplatePath` takes any path and duplicating them would mean two
 * pots (and two seeds growing the same plant) drifting apart.
 */
const GARDEN_LINES = [
  // ⭐ (ceramics W6) The Delight pottery's pots, supplied with an import
  // backstop — with the pottery's shelf not loaded here, the standup
  // imports them to par.
  "/trade/ceramics/thing/plant-pot-small",
  "/trade/ceramics/thing/plant-pot-large",
  "/goods/tableware/thing/vessel/soil-sack",
  "/trade/farming/thing/seed/snake-plant",
  // The produce packets (farming A5) — the ten grown families' seeds.
  "/goods/cuisine/thing/seed/lime",
  "/goods/cuisine/thing/seed/lemon",
  "/goods/cuisine/thing/seed/orange",
  "/goods/cuisine/thing/seed/grapefruit",
  "/goods/cuisine/thing/seed/cherry",
  "/goods/cuisine/thing/seed/olive",
  "/goods/cuisine/thing/seed/mint",
  "/goods/cuisine/thing/seed/cranberry",
  "/goods/cuisine/thing/seed/grape",
  "/goods/cuisine/thing/seed/juniper",
  // ⭐ An orange you can EAT (nutrition-and-fitness D25) — the years
  // clock needs something a person can buy that is not bread, and the
  // distributor gets the farm's citrus by consignment, not by par.
  "/goods/cuisine/thing/produce/orange",
  // ⭐ The fiber and dye packets (textiles B1) — the chain's left edge
  // on the same counter as the pots and the soil, because the
  // suburban-garden path already starts here.
  "/trade/farming/thing/seed/flax",
  "/trade/farming/thing/seed/weld",
  "/trade/farming/thing/seed/woad",
  "/trade/farming/thing/seed/madder",
] as const;

/**
 * The furnishings line (residences D7/D11) — same rule as the gardening
 * line: the store stocks the GENERIC `/goods/furniture/thing/fixture/` rows rather
 * than store-local copies, so there is one bed in the world and the shop
 * sells it.
 */
/**
 * ⭐⭐ The beekeeper's line (apiculture D18) — and it is HERE rather than
 * in the valley on purpose. A general store's job IS importing, which is
 * what a `Stock` counter is for; putting a par faucet on Quist's farm
 * would have made one NPC the farmer, the landowner, the pollination
 * beneficiary, the honey buyer AND the woodenware seller, in the build
 * whose thesis is that a beekeeper is a SECOND PARTY on land they do not
 * own.
 *
 * ⚠ The nucleus is the one line in the trade that MINTS LIFE, at par 1:
 * a new beekeeping district really does start by importing a colony, and
 * after the first one splits and swarms supply themselves.
 */
const APIARY_LINES = [
  "/trade/apiculture/thing/hive",
  "/trade/apiculture/thing/thick-hive",
  "/trade/apiculture/thing/super",
  "/trade/apiculture/thing/frame",
  "/trade/apiculture/thing/smoker",
  // ⭐⭐ Sacking — the smoker's FUEL, and the fire build is why the line
  // needs it. A smoker is a real `Burner` now with a 1 kg bed that
  // `stoke` fills, and `stoke` is all-or-nothing, so the smallest
  // burnable item in the realm has to be smaller than the bed. Nothing
  // was: a census found sixteen items that FIT and not one that was
  // fuel (an arrow, a spile, a drop spindle, a fishing rod). A smoker
  // you cannot light is a tin, so the shop that sells the smoker sells
  // what it eats.
  "/trade/apiculture/thing/sacking",
  "/trade/apiculture/thing/extractor",
  // ⭐ (ceramics W6) The pottery's empty jar, where the jar of honey was.
  "/trade/ceramics/thing/clay-vessel/jar",
  "/goods/clothing/thing/bee-veil",
  "/goods/clothing/thing/work-gloves",
  "/trade/apiculture/thing/nuc",
] as const;

const FURNISH_LINES = [
  "/system/residence/thing/householders-kit",
  "/goods/furniture/thing/fixture/furniture/bed",
  "/goods/furniture/thing/fixture/wardrobe",
  "/goods/furniture/thing/fixture/fitting/table",
  "/goods/furniture/thing/fixture/furniture/armchair",
  "/goods/furniture/thing/fixture/sconce-lamp",
] as const;

/**
 * The homebrew line (fermentation D15/P13) — the kit rows live with the
 * trades they miniaturize; the carboy and culture jar in the commons.
 */
const HOMEBREW_LINES = [
  "/goods/tableware/thing/vessel/carboy",
  "/goods/tableware/thing/vessel/culture-jar",
  "/trade/winemaking/thing/small-press",
  "/trade/brewing/thing/small-mash-tun",
  "/trade/distilling/thing/small-still",
] as const;

/**
 * The mana line (TPA reform W5) — arcana's, stocked cross-pack exactly
 * as the pots and the upkeep kit are. A cell is what makes a
 * mana-powered device usable by somebody with no gift at all.
 */
const MANA_LINES = [
  "/system/arcana/thing/mana-cell",
  "/system/arcana/thing/mana-lamp",
] as const;

// ⭐⭐ The haulage line (logistics W5/W6). The handcart is the FIRST
// RUNG: the encumbrance build's shipped class, placed nowhere and sold
// nowhere until this build put it on a shelf inside a starting stipend.
const HAULAGE_LINES = [
  "/goods/tools/thing/gear/handcart",
  "/system/transport/thing/sledge",
  "/system/transport/thing/dray",
  "/system/transport/thing/wagon",
] as const;

// ⭐ The tackle line (fishing B6): inputs, which is what a general store
// sells — what comes out of the river is consigned at the market.
const TACKLE_LINES = [
  "/trade/fishing/thing/rod",
  "/trade/fishing/thing/worm",
  "/trade/fishing/thing/pot",
  "/trade/fishing/thing/net",
  "/trade/fishing/thing/fish-bowl",
  "/goods/cuisine/thing/larder/fish-food",
  "/trade/fishing/thing/float-rod",
  "/trade/fishing/thing/leger-rod",
  "/trade/fishing/thing/spoon",
  "/trade/fishing/thing/keepnet",
] as const;

// ⭐ The armor + arms line (injury build W-A5 / W-C1 / W-C2) and the
// corrosion flask (Stage D) — commons `/stuff/thing/` rows stocked
// cross-pack like the pots. The armor is a `Garment` ladder (padded →
// plate), the launchers a bow and a musket, and the ammunition
// (arrow, musket-ball) the one STACKABLE good the store sells — a
// quantity, not a chattel-stamped instance.
const ARMS_LINES = [
  "/goods/arms/thing/armor/padded-gambeson",
  "/goods/arms/thing/armor/hide-jerkin",
  "/goods/arms/thing/armor/mail-hauberk",
  "/goods/arms/thing/armor/breastplate",
  "/goods/arms/thing/hunting-bow",
  "/goods/arms/thing/arrow",
  "/goods/arms/thing/flintlock-musket",
  "/goods/arms/thing/musket-ball",
  "/goods/tools/thing/flask-of-vitriol",
] as const;

/**
 * ⚠⚠ A row may state `extends:` and NO `class:` — the reachability
 * sweep's tin saucer does, because the commons' saucer was the documented
 * exemplar and this shop's was a near-duplicate of it. Reading
 * `parsed.class` alone on such a row yields `undefined` and the clone
 * fails with *"Template not found"*, which is the loud version of the
 * failure `pack-roots.effectiveDoc` exists for: a reader that selects on
 * `raw.class` goes BLIND on a class-less child, and fifteen lint gates
 * had to be fixed the same way. Fold the parent in.
 */
function foldParent(
  parsed: Record<string, unknown>,
  resolve: (path: string) => Record<string, unknown>,
): { class: string; data: Record<string, unknown> } {
  const data = (parsed.data as Record<string, unknown>) ?? {};
  const parent = parsed.extends as string | undefined;
  if (typeof parsed.class === "string") {
    return { class: parsed.class, data };
  }
  if (!parent) throw new Error("row states neither class: nor extends:");
  const up = foldParent(resolve(parent), resolve);
  return { class: up.class, data: { ...up.data, ...data } };
}

/** The raw YAML of a shipped row, by template path. */
function rawRow(path: string): Record<string, unknown> {
  return YAML.parse(readFileSync(rowFile(path), "utf-8")) as Record<string, unknown>;
}

/** Load a shipped row by template path, from whichever pack owns it. */
function objDoc(path: string): Doc {
  const folded = foldParent(rawRow(path), rawRow);
  return { path, class: folded.class, data: folded.data };
}

// The counter stocks every line to par on standup, each a real clone
// through the actual pipeline — the gardening, furnishings, produce-seed
// and haulage lines pushed that well past the default 5s budget.
vi.setConfig({ testTimeout: 30_000 });

describe("general-store standup (real seeds)", () => {
  beforeEach(async () => {
    standAddressIndex(); // load-on-use W5: an empty index, no store behind it
  // The joints the goods' bills name, as cloning them would load them.
  rememberShippedJoints();
    StuffApi.clearAll();
    const goods = packFiles()
      .filter((f) => f.tree === "content" && /^\/world\/terminus\/city\/general-store\/thing\/[^/]+$/.test(f.address))
      .map((f) => objDoc(f.address));
    expect(goods, "the store's own goods").not.toHaveLength(0);
    /**
     * ⭐⭐ **DERIVED from the counter, not enumerated beside it.**
     *
     * This list used to be eight hand-written groups (`GARDEN_LINES`,
     * `HAULAGE_LINES`, `APIARY_LINES`…), and the reachability sweep added
     * nineteen lines to the counter that belonged to none of them — so
     * the standup went red with *"Template not found"* on a row the
     * counter plainly names. ⚠ That is the enumeration-rots shape the
     * lint family removed enumeration for: the counter already states its
     * roster, and a second copy of it beside the test can only drift. The
     * groups stay (they also carry rows this test reads directly), and
     * anything the counter stocks is added whether a group knew about it
     * or not.
     */
    const counterRow = rawRow(`${STORE}/counter`) as { data?: { stockLines?: { itemTemplatePath: string }[] } };
    const stocked = (counterRow.data?.stockLines ?? [])
      .map((l) => l.itemTemplatePath)
      .filter((path) => !path.startsWith("/world/terminus/city/general-store/"));
    const enumerated = [
      ...GARDEN_LINES,
      ...FURNISH_LINES,
      ...HOMEBREW_LINES,
      ...MANA_LINES,
      ...HAULAGE_LINES,
      ...TACKLE_LINES,
      ...ARMS_LINES,
      ...APIARY_LINES,
    ];
    const shelfPaths = [...new Set([...enumerated, ...stocked])];
    const docs = [
      { path: PH, class: PH, data: {} },
      objDoc(`${STORE}/counter`),
      ...goods,
      ...shelfPaths.map(objDoc),
      // A phone or a headset clones the Messages row it lists.
      objDoc("/platform/idea/app/messages"),
    ];
    // ⭐ A row that authors `shape: rod` (a holster, a scabbard) resolves
    // its shape on hydrate — the platform's shapes are documents the
    // bootstrap keeps resident (`rememberKernelDocuments`).
    installStore(docs);
    // The materials the stocked rows cite — loaded with each good in a
    // world (constituents, load-on-use W8); this store has no material
    // rows, so they stand in blank, as the cold read answered before.
    const cited = new Set<string>();
    const walk = (v: unknown): void => {
      if (typeof v === "string") {
        if (v.includes("/idea/material/")) cited.add(v);
      } else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    for (const d of docs) walk(d.data);
    standMaterials([...cited]);
    ModuleApi.registerPackSource(codeOf("trade-distilling"), "/trade/distilling");
    ModuleApi.registerPackSource(codeOf("trade-fishing"), "/trade/fishing");
    ModuleApi.registerPackSource(codeOf("trade-apiculture"), "/trade/apiculture");
    ModuleApi.registerPackSource(codeOf("arcana"), "/system/arcana");
    ModuleApi.registerPackSource(codeOf("transport"), "/system/transport");
    ModuleApi.registerPackSource(codeOf("energy"), "/system/energy");
    ModuleApi.registerPackSource(codeOf("trade-cooking"), "/trade/cooking");
    ModuleApi.registerPackSource(codeOf("trade-haulage"), "/trade/haulage");
    ModuleApi.registerPackSource(codeOf("trade-textiles"), "/trade/textiles");
    ModuleApi.registerPackSource(codeOf("trade-dyeing"), "/trade/dyeing");
    ModuleApi.registerPackSource(codeOf("trade-glass"), "/trade/glass");
    ModuleApi.registerPackSource(codeOf("trade-ceramics"), "/trade/ceramics");
    ModuleApi.registerPackSource(codeOf("trade-tanning"), "/trade/tanning");
    ModuleApi.registerPackSource(codeOf("furniture"), "/goods/furniture");
    ModuleApi.registerPackSource(codeOf("tools"), "/goods/tools");
    // ⚠⚠ The FABRIC forms (`woven`, `knit`, `felted`) are platform
    // documents now (load-on-use W2), resident in every suite from the
    // shipped files (`test-bootstrap`'s `rememberKernelDocuments`) — the
    // same way a running world loads them with the garment that cites them.
    installV1QuantityMarshallers();
    await AppSettings.warm();
  });
  afterEach(() => {
    AppSettings._resetForTesting();
    vi.restoreAllMocks();
  });

  it("the counter self-stocks each line to par on standup, priced", async () => {
    const counter = await StuffApi.singleton<Stock>(COUNTER);
    expect(counter).toBeInstanceOf(Stock);

    // onCreate → reset cloned each line to par off the real templates.
    expect(counter.onHand(TORCH)).toBe(4); // authored par
    expect(counter.priceFor(TORCH)).toBe(200); // authored price (2 zorkmids, read in minor)
    // A torch is on the shelf and resolvable by keyword (ready to buy).
    const torch = counter.resolveBuy("torch");
    expect(torch).not.toBeNull();
    expect(torch!.getTemplatePath()).toBe(TORCH);
  });

  it("every stocked good is discrete + chattel-stampable (ammunition excepted)", async () => {
    const counter = await StuffApi.singleton<Stock>(COUNTER);
    const shelf = counter.offeredItems();
    expect(shelf.length).toBeGreaterThan(0);
    for (const good of shelf) {
      // ⭐ Ammunition is the one stackable good — a quantity you buy by the
      // sheaf, not a chattel-stamped instance (see general-store-content
      // .test.ts). Everything else stays discrete + stampable.
      if (MixinApi.isStackable(good)) continue;
      expect(
        MixinApi.isChattel(good),
        `${good.getTemplatePath()} (${good.constructor.name}) is not chattel`,
      ).toBe(true); // stampable
    }
  });

  it("the goods are real — the torch lights, the skin holds fluid, the knife is a weapon", async () => {
    const counter = await StuffApi.singleton<Stock>(COUNTER);

    // ⭐ The torch is a real FUELED light: dark off the shelf, lights
    // when you light it, dark again when doused (VisionModality reads
    // this flux live). Since the envelope build it is a `Lamp` — a
    // small furnace with a light on it — rather than a `Switchable`,
    // so it also carries fuel and eventually runs out. The burning-down
    // half needs a clock and lives in `Lamp.test.ts`; what matters here
    // is that the thing on the shelf is the thing the player buys.
    const torch = counter.resolveBuy("torch") as unknown as Stuff &
      Burner &
      LightSource;
    expect(torch.isLit()).toBe(false); // out on the shelf
    expect(torch.getEmittedFlux().rawValue()).toBe(0);
    expect(torch.fuelRemaining()).toBeGreaterThan(0); // and full
    torch.ignite();
    expect(torch.isLit()).toBe(true);
    expect(torch.getEmittedFlux().rawValue()).toBeGreaterThan(0); // it lights
    torch.douse();
    expect(torch.getEmittedFlux().rawValue()).toBe(0); // and goes dark

    // The waterskin is a real fluid container; the knife a real wielded weapon.
    expect(MixinApi.isBulkable(counter.resolveBuy("waterskin")!)).toBe(true);
    expect(MixinApi.isWieldable(counter.resolveBuy("knife")!)).toBe(true);
  });

  it("the gardening line stocks to par and is priced against the ladder", async () => {
    const counter = await StuffApi.singleton<Stock>(COUNTER);
    for (const rel of GARDEN_LINES) {
      const path = rel;
      expect(counter.onHand(path), `${path} on hand`).toBeGreaterThan(0);
      expect(counter.priceFor(path), `${path} priced`).toBeGreaterThan(0);
    }
    // The large pot is the first purchase a player has a REASON to make, so
    // it must stay affordable against the 20-credit arrival stipend while
    // costing more than the small pot it replaces.
    const small = counter.priceFor("/trade/ceramics/thing/plant-pot-small")!;
    const large = counter.priceFor("/trade/ceramics/thing/plant-pot-large")!;
    expect(large).toBeGreaterThan(small);
    expect(large).toBeLessThan(2000); // 20 zorkmids, in minor
  });

  it("the furnishings line stocks to par, priced at the TOP of the ladder", async () => {
    const counter = await StuffApi.singleton<Stock>(COUNTER);
    for (const path of FURNISH_LINES) {
      expect(counter.onHand(path), `${path} on hand`).toBeGreaterThan(0);
      expect(counter.priceFor(path), `${path} priced`).toBeGreaterThan(0);
    }
    // A home is the first thing worth saving for: the bed is the dearest
    // thing in the shop, and dearer than the sewing machine that used to be.
    const bed = counter.priceFor("/goods/furniture/thing/fixture/furniture/bed")!;
    const machine = counter.priceFor(
      "/world/terminus/city/general-store/thing/sewing-machine",
    )!;
    expect(bed).toBeGreaterThan(machine);
    for (const path of FURNISH_LINES) {
      if (path === "/goods/furniture/thing/fixture/furniture/bed") continue;
      expect(counter.priceFor(path)!, `${path} under the bed`).toBeLessThan(bed);
    }
  });

  it("the sconce is a real light you can hang — Adornment ⊕ switchable flux", async () => {
    const counter = await StuffApi.singleton<Stock>(COUNTER);
    const sconce = counter.resolveBuy("sconce") as unknown as Stuff &
      Switchable &
      LightSource;
    expect(sconce).not.toBeNull();
    // The whole point: it goes on a WALL (fixtures), not on the floor.
    expect(MixinApi.isAdornment(sconce)).toBe(true);
    expect(sconce.getEmittedFlux().rawValue()).toBe(0); // unlit off the shelf
    sconce.switchOn();
    expect(sconce.getEmittedFlux().rawValue()).toBeGreaterThan(0);
  });

  it("the bed is the rest surface the bedroom archetype wants", async () => {
    const counter = await StuffApi.singleton<Stock>(COUNTER);
    const bed = counter.resolveBuy("bed")! as unknown as Stuff;
    expect(MixinApi.isSlotted(bed)).toBe(true);
    if (!MixinApi.isSlotted(bed)) return;
    expect(bed.getSlotNames()).toContain("lie:1");
  });

  it("the gardening goods are real — pots hold soil, the sack pours, the seed names a plant", async () => {
    const counter = await StuffApi.singleton<Stock>(COUNTER);

    // A pot is a Slotted host with a plant slot AND a bulk interior for
    // soil — a garden bed at N = 1.
    const pot = counter.resolveBuy("large pot") as unknown as PlantPot;
    expect(MixinApi.isSlotted(pot)).toBe(true);
    expect(MixinApi.isBulkable(pot)).toBe(true);
    expect(pot.getSlotNames()).toContain("plant");
    expect(pot.getSoilVolume()).toBe(0); // ships empty; you pour soil in
    expect(pot.hasSoil()).toBe(false);

    // The sack ships FULL of potting soil, so `pour` needs no new verb.
    const sack = counter.resolveBuy("sack") as unknown as Stuff & Bulkable;
    expect(MixinApi.isBulkable(sack)).toBe(true);
    expect(sack.getBulkAmount("interior").rawValue()).toBeGreaterThan(0);
    expect(sack.getBulkMaterialPath("interior")).toBe(
      "/nature/idea/material/bulk/potting-soil",
    );

    // The seed names the plant it grows into (and is discrete, per above).
    const seed = counter.resolveBuy("snake plant seed") as unknown as Seed;
    expect(seed.getGrowsIntoPath()).toBe("/trade/farming/thing/plant/snake-plant");
  });
});

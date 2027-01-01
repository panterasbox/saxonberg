/**
 * The four room archetypes (wave 8 — D6, D12, D13, D16).
 *
 * These are **content**, and the strongest assertion in this file is the
 * negative one: the archetypes add **zero new classes, mixins or verbs**.
 * That is D12's authored-not-coded constraint, and it is what makes D6's
 * "archetypes are template rows now, classes when they earn it" checkable
 * rather than asserted.
 *
 * Read as a set they are four *different kinds of answer* — function
 * (bedroom), bundle (kitchen), presence (bathroom), audience (living) —
 * which is what justified modeling all four instead of shipping one room
 * class with four prose strings.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { rowFile, packFiles } from "../../../../scripts/pack-roots";

// A32.2 scaffolding: a kernel test reading shipped content by path. Three
// archetypes are the generic-objects pack's rows (content-packs wave 3);
// the kitchen is the cooking trade's bundle (libations — a venue
// bundle lives with the trade whose instruments it collects).
const ROW: Record<string, string> = {
  bedroom: "/goods/furniture/place/room/bedroom",
  kitchen: "/goods/furniture/place/room/kitchen",
  bathroom: "/goods/furniture/place/room/bathroom",
  living: "/goods/furniture/place/room/living",
};

interface Seed {
  class?: string;
  extends?: string;
  data?: Record<string, unknown>;
}

/** An archetype by name, or any row by its address. */
const read = (name: string): Seed =>
  parse(readFileSync(rowFile(ROW[name] ?? name), "utf8")) as Seed;

/** A generic-objects row with its commons kind folded in (the bed and seat kinds, thing-rows W7). */
const resolved = (name: string): Seed => {
  const row = read(name);
  if (!row.extends) return row;
  const parent = resolved(row.extends);
  return { class: row.class ?? parent.class, data: { ...parent.data, ...row.data } };
};

/** Every fixture row the generic-objects pack puts in the commons, by address. */
const commonsFixtures = (): string[] =>
  packFiles()
    .filter((f) => f.tree === "content" && f.pack === "generic-objects" && f.address.startsWith("/goods/furniture/thing/fixture/"))
    .map((f) => f.address);

const ARCHETYPES = ["bedroom", "kitchen", "bathroom", "living"] as const;

describe("the four archetypes are template rows over ONE class (D6)", () => {
  it("all four exist and share `PersistentRoom` — a kept, plumbed interior", () => {
    for (const name of ARCHETYPES) {
      const seed = read(name);
      expect(seed.class).toBe("/platform/place/PersistentRoom");
    }
  });

  it("what distinguishes them is prose and their fixture set, nothing else", () => {
    const seeds = ARCHETYPES.map((n) => read(n));
    const prose = seeds.map((s) => s.data?.longDescription);
    expect(new Set(prose).size).toBe(4);

    const fixtures = seeds.map((s) => JSON.stringify(s.data?.props ?? []));
    expect(new Set(fixtures).size).toBe(4);
  });

  it("adds ZERO new classes — every fixture is an already-shipped one", () => {
    // The check that keeps D12 honest. If a fixture ever needs a class of
    // its own, that is a design decision, not a detail — make it explicitly.
    const shipped = new Set([
      // bed, armchair — slots authored per seed. The bed and the armchair
      // are MADE OF PARTS (frame + cushion / mattress) by their bills; one
      // class either way (repair D4). The tub is its own class below.
      "/platform/thing/Furniture",
      "/platform/thing/Oven", // the range
      "/platform/thing/Chest", // the larder
      // The basin. ⭐ It was `/platform/thing/UnboundedReceptacle` — but
      // that class means only *inexhaustible liquid source*, and its
      // other shipped row is a COFFEE URN, so `wash` sat on a class that
      // offered you a verb for washing a glass in the coffee.
      // `WaterFixture` is the deliberate split this test exists to
      // force: plumbed water you can work at, and the thing that affords
      // `wash` (in `peers`, so a person standing at it can actually see
      // the verb — it was in `environment`, which reaches only the
      // containers ABOVE a thing, and nobody carries a basin).
      "/platform/thing/WaterFixture",
      // The pipe in the room (water-supply D10): a durable adornment that
      // bursts, leaks and is mended — a real thing, so its own class.
      "/platform/thing/PipeRun",
      // The butt and the cistern hold what the roof and the bucket give
      // them, and a tap can read one as its supply (water-supply D8).
      "/platform/thing/WaterStore",
      "/platform/thing/Fitting", // the counter
      // ⭐⭐ Two fixtures that DID need a class (sanitation N4, N6), made
      // explicitly. The TOILET was prose by decision; the sanitation build
      // decided otherwise (every body produces waste, and where it goes is
      // the lesson): a bowl on a drain, flushed from its premises' supply
      // into the sink its premises cites. The BASIN gets dirty — a
      // `WaterFixture` with a surface of its own.
      "/platform/thing/Toilet",
      "/platform/thing/Basin",
      // ⭐ The STALL needed a class too (sanitation N8, D12): a one-person
      // enclosure (the kernel `Booth`, which the TPA booth also is) with a
      // latch thrown from inside. It ships in `generic-objects`.
      "/goods/furniture/thing/Stall",
      // ⭐ The one fixture that DID need a class, made explicitly (this
      // test's own instruction). A sconce is a light that lives in a
      // room's fixture map rather than its contents, which is
      // `Adornment` over the portable-light composition — no shipped
      // class is both, and faking it with a bare `Thing` would have made the
      // first thing a player hangs on a wall a decoration that emits
      // nothing. It ships in `generic-objects` (a pack's `src/`), beside
      // the row that names it.
      "/goods/furniture/thing/SconceLamp",
      // The storm lantern a windowless hut is worked by: a shipped `Lamp`
      // (thing-rows W5) — it burns oil, and a lamp can be hung.
      "/platform/thing/Lamp",
      // ⭐ The second fixture that DID need a class, declared here on
      // purpose because this test is the instruction to do so. An
      // icebox is `Coolbox + Sealable + Thermal + Container`: a holder
      // whose interior follows the coldest thing in it. No shipped
      // class is any of that — `Chest` has the lid and none of the
      // cold, a `Flask` has the cold and holds bulk rather than
      // provisions — and faking it with a `Chest` would have given a
      // kitchen somewhere that LOOKS cold and keeps nothing, which is
      // the confidently-misleading failure the `coldStorage` repair in
      // the same build exists to end. Placement build, D10.
      "/platform/thing/Icebox",
      // ⭐ The window a room's daylight comes in by (cleanliness D19, B18):
      // a one-sided pane IN the room, so its grime and shutters darken
      // the room. Not a new class — the glazier's `Window` already is a
      // pane that carries light; this row is that class with one side.
      "/platform/thing/Window",
      // ⭐⭐ Two fixtures that DID need a class (cleanliness W6), made
      // explicitly. The TUB holds water now — a bath is drawn into it from
      // the copper and you sit in what it holds — so it is a bulk vessel
      // that is also a seat (`Tub` = Bulkable over Thermal over Chair); a
      // `Chair` holds nobody's bathwater. The COPPER is a boiler over its
      // own fire (B30): plumbed water that heats, which `WaterFixture`
      // alone does not do.
      "/platform/thing/Tub",
      "/platform/thing/Copper",
      // Shipped classes the cleanliness build's fixtures name: the line
      // the washing dries on is a `DryingRack` (B9), the midden a `Midden`
      // heaps and rotten food are disposed onto (it turns them to compost),
      // the washboard a `Tool` a scrub reaches for.
      "/platform/thing/DryingRack",
      "/platform/thing/Midden",
      "/platform/thing/Tool",
      // A paper holder and a soap dish are small open containers — the
      // generic `Vessel`, fixed where they hang (sanitation W8, D93).
      "/platform/thing/Vessel",
    ]);
    const fixtures = commonsFixtures();
    expect(fixtures.length).toBeGreaterThan(0);
    for (const file of fixtures) {
      // A child row inherits its class down `extends:` (agent-rows W1).
      let seed = read(file);
      for (let i = 0; i < 8 && !seed.class && seed.extends; i++) {
        seed = read(seed.extends);
      }
      expect(shipped.has(seed.class ?? ""), file).toBe(true);
    }
  });
});

describe("the bedroom — FUNCTION (D10)", () => {
  it("seeds a bed that is lieable and better than the floor", () => {
    const bed = resolved("/goods/furniture/thing/fixture/furniture/bed");
    const slots = bed.data?.staticSlots as Array<{ postures?: string[] }>;
    expect(slots?.[0]?.postures).toContain("lie");
    // Authored constant, not derived — the aggregation from bedding
    // freshness and tidiness needs the condition model (a non-goal).
    expect(bed.data?.restQuality).toBeGreaterThan(1);
  });
  // The DORM bed's three cases live beside Duncan Hall
  // (world/terminus/eternal/duncan-hall/__tests__/dorm-bed.archetype.test.ts) —
  // a kernel test does not name shipped content.
});

describe("the kitchen — BUNDLE (D12)", () => {
  it("collapses the errand: heat, water, a work surface, food in reach", () => {
    const kitchen = read("kitchen");
    expect(kitchen.data?.props).toEqual([
      "/platform/thing/firebox/range",
      // The opening the kitchen's daylight comes in by, as a real pane —
      // the range's soot grays it (cleanliness D19).
      "/goods/furniture/thing/fixture/window",
      "/goods/furniture/thing/fixture/fitting/counter",
      "/goods/furniture/thing/fixture/larder",
      // ⭐ Somewhere cold, for the first time — and it arrives WARM and
      // SHUT. The larder above it is a ventilated cupboard seeded open
      // so `cook` reaches its ingredients; this is seeded shut because
      // that is how it holds cold, and its contents are deliberately
      // out of reach until you open it. Same lid, opposite intent.
      "/goods/furniture/thing/fixture/icebox",
      "/goods/furniture/thing/fixture/water-fixture/basin",
      // ⭐ …and something to eat off, and something to eat WITH. Dinnerware
      // is claimed from what is in reach rather than conjured per meal, so
      // a kitchen with no crockery serves out of the pot — which is a
      // legitimate outcome and a poor let. Cutlery never gates the act; it
      // changes the sentence.
      "/goods/tableware/thing/bowl",
      "/goods/tableware/thing/plated-dish",
      "/goods/tableware/thing/cutlery/horn-spoon",
      "/goods/tableware/thing/cutlery/table-knife",
      // ⭐⭐ **Firewood, and the fire build is why it has to be here.** A
      // burner's fuel is a BED somebody fills now — before it, a `%`
      // Reserve the row authored once meant a range arrived pre-fueled
      // and could never be fed again. So every room with a fire somebody
      // is expected to light needs fuel they can pick up, and nine rooms
      // did not. ⚠ LAST in the list: order matters here (the counter is
      // populated before anything that could rest on it), and a bounded
      // prop is a starting condition rather than a supply.
      { template: "/goods/tools/thing/dry-log", count: 3 },
    ]);
    // ⭐ No pipe in the props: a tap implies its pipe, and the room stands
    // up the default run the first time the basin is read (`Plumbed`).
    expect(read("kitchen").data?.plumbing).toBeUndefined();
  });

  it("the larder's lid is load-bearing — seeded OPEN so the gather walk reaches it", () => {
    // The craft gather walk descends one level into OPEN room containers;
    // closed, the same larder is storage. Shipped behavior the archetype
    // now depends on, so it is pinned here.
    expect(read("/goods/furniture/thing/fixture/larder").data?.open).toBe(true);
  });

  it("⭐⭐ authors NO air reserve — because no room does, and that is the point", () => {
    // It used to author a `%` `'air'` Reserve, and that made the kitchen
    // *the only room in the game where you deliberately run a fire
    // indoors* — not because anyone decided it, but because it was the
    // one row somebody remembered. Seven rows authored one; four of them
    // composed no `ReservedMixin`, so the applier dropped the key and the
    // budget was inert, invisibly, for a year.
    //
    // The fire build derives a scope's air from its own OPENINGS. Every
    // room with a volume starves a fire if it is shut, and none does if
    // it is not. There is nothing left to author here.
    expect(read("kitchen").data?.reserves).toBeUndefined();
  });

  it("no archetype authors one, kitchen included", () => {
    for (const name of ["kitchen", "bedroom", "bathroom", "living"] as const) {
      expect(read(name).data?.reserves).toBeUndefined();
    }
  });
});

describe("the bathroom — PRESENCE (D13), and a working toilet", () => {
  it("its fixtures at their rungs of the LOD ladder", () => {
    expect(read("bathroom").data?.props).toEqual([
      "/goods/furniture/thing/fixture/toilet",
      "/goods/furniture/thing/fixture/water-fixture/basin",
      "/goods/furniture/thing/fixture/furniture/tub",
      // The tub's brass tap, made real (cleanliness): cold water to fill
      // it. Hot is a copper's, and a house that has one says so in rows.
      "/goods/furniture/thing/fixture/water-fixture/bath-tap",
      // …and a towel on its rail (cleanliness): a bath you cannot dry off
      // from leaves you wet.
      "/goods/tools/thing/gear/towel",
    ]);
    // …and its water comes in by lead, said once on the room (`Plumbed`).
    expect(read("bathroom").data?.plumbing).toBe("lead");
  });

  it("the toilet is a water closet — a bowl on a drain (sanitation N4)", () => {
    // It names neither its drain nor its water: its premises' title claim
    // says both, so one row serves every house, café and restroom. Its
    // bowl holds what it could not flush, and a full one takes no more.
    const toilet = read("/goods/furniture/thing/fixture/toilet");
    expect(toilet.class).toBe("/platform/thing/Toilet");
    expect(toilet.data?.interiorCapacity).toBeGreaterThan(0);
    expect(toilet.data?.wasteSink).toBeUndefined();
    expect(toilet.data?.suppliedBy).toBeUndefined();
  });

  it("the basin gets dirty (sanitation N6)", () => {
    expect(read("/goods/furniture/thing/fixture/water-fixture/basin").class).toBe("/platform/thing/Basin");
  });

  it("the tub is a real rest surface, and it is warm", () => {
    const tub = read("/goods/furniture/thing/fixture/furniture/tub");
    expect(tub.data?.restQuality).toBeGreaterThan(1);
    expect(tub.data?.warmth).toBeGreaterThan(0);
    const slots = tub.data?.staticSlots as Array<{ postures?: string[] }>;
    expect(slots?.[0]?.postures).toContain("lie");
  });
});

describe("the living room — AUDIENCE (D16)", () => {
  it("ships EMPTY — the empty room is the invitation", () => {
    // Every other archetype comes with built-ins the landlord fitted. This
    // one comes with a floor and light, because filling it is the player's
    // only job here.
    const living = read("living");
    expect(living.data?.props).toBeUndefined();
    expect(living.data?.ambientIntensity).toBeGreaterThan(0);
  });

  it("seating is a good you BUY, not a fitted built-in", () => {
    const chair = resolved("/goods/furniture/thing/fixture/furniture/armchair");
    expect(chair.class).toBe("/platform/thing/Furniture");
    // ...and it is in no archetype's populates.
    for (const name of ARCHETYPES) {
      const populates = (read(name).data?.props ??
        []) as string[];
      expect(populates).not.toContain("/goods/furniture/thing/fixture/furniture/armchair");
    }
  });

  it("no television — `watch` needs no object, so an object would model nothing", () => {
    const files = commonsFixtures();
    expect(files.length).toBeGreaterThan(0);
    expect(files.some((f) => /tv|television|screen/i.test(f))).toBe(false);
  });
});

describe("venue-genericity and the tier invariant (D15, D13)", () => {
  it("no archetype row is tier-specific — the frontier build adds a resolver, not edits", () => {
    // The surviving half of water-by-tier: v1 ships the tap, and the
    // invariant that costs nothing now and is expensive to retrofit is that
    // NO row encodes a locality or assumes municipal plumbing.
    for (const name of ARCHETYPES) {
      const raw = readFileSync(rowFile(ROW[name]!), "utf8");
      expect(raw).not.toMatch(/terminus|hinkley|municipal/i);
    }
  });

  it("no archetype names a residence — home-ness comes from the parcel above", () => {
    for (const name of ARCHETYPES) {
      const seed = read(name);
      expect(JSON.stringify(seed.data)).not.toMatch(/apartment|tenant|lease/i);
    }
  });
});

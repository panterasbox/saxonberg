/**
 * The Hinkley lot's CONTENT claims, checked against the seed files.
 *
 * These are the things a browser cannot keep proving. The yard's
 * born-with kit lands exactly once, on a lot's first provisioning, and
 * the portable half of it belongs to whoever picks it up — so an e2e
 * that asserts "there is a watering can in the yard" is true on the
 * first run of a fresh world and false forever after. That is the kit
 * working, not failing.
 *
 * So the reachability half stays in `e2e/tests/hinkley.spec.ts` (the
 * gate hangs, the fixtures are there, the verbs dispatch) and the
 * content half lives here, where a seed edit is what breaks it.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

// The Hinkley rows and their title claims are this pack's (residences D18).
const SEEDS = fileURLToPath(new URL("../../../../content/", import.meta.url));
const MANIFEST = fileURLToPath(new URL("../../../../pack.yaml", import.meta.url));

const read = (rel: string): { class?: string; extends?: string; data?: Record<string, unknown> } =>
  parse(readFileSync(join(SEEDS, rel), "utf8")) as {
    class?: string;
    extends?: string;
    data?: Record<string, unknown>;
  };

const HINKLEY = "world/terminus/hills/hinkley-hills";
/** The house plan's rooms, by leaf. */
const rooms: Record<string, { class?: string; data?: Record<string, unknown> }> = Object.fromEntries(
  ["yard", "indoors/hall", "indoors/kitchen", "indoors/living", "indoors/bedroom", "indoors/bathroom", "garden"].map(
    (rel) => [rel.slice(rel.lastIndexOf("/") + 1), read(`${HINKLEY}/house/${rel}.yaml`)],
  ),
);

describe("the yard ships the kit that makes it workable", () => {
  const yard = read(`${HINKLEY}/house/yard.yaml`);
  const populates = (yard.data?.props ?? []) as string[];

  it("⭐ ships a WATERING CAN, because `water` is tool-conferred", () => {
    // Not decoration. `water` reaches a giver through the `watering`
    // ToolCapability at `placement: carried`, so a yard with a bed and a
    // standpipe and no can is ground you cannot actually work — the verb
    // is simply not there. This shipped broken once.
    expect(populates).toContain("/stuff/thing/vessel/watering-can");
  });

  it("ships the bed and the water source", () => {
    expect(populates).toContain("/trade/farming/thing/bed/garden");
    expect(populates).toContain(`/${HINKLEY}/thing/standpipe`);
  });

  it("is a furnished room at the origin of its lot's own copy of the house", () => {
    // Each lot's house is a zone of its own (zone-instancing D9), so the
    // yard's row authors its cell — every copy claims it once, on its own
    // grid.
    expect(yard.class).toBe("/platform/place/PersistentLocation");
    expect(yard.data?.coords).toEqual({ x: 0, y: 0, z: 0 });
  });
});

describe("the lane authors no exit into a lot", () => {
  const lane = read(`${HINKLEY}/place/lane.yaml`);
  const exits = (lane.data?.exits ?? {}) as Record<
    string,
    { destination?: string }
  >;

  it("⭐ nothing static points at the shared yard template", () => {
    // A static edge to a template that is cloned per lot stands the
    // TEMPLATE up as a place — an unowned yard on nobody's lot. Gates are
    // installed per sale by `PlatWarren`, deferred, named for the leaf.
    for (const [dir, spec] of Object.entries(exits)) {
      expect(
        spec.destination,
        `lane exit '${dir}' names the yard template`,
      ).not.toBe(`/${HINKLEY}/house/yard`);
    }
  });

  it("leaves only the road out", () => {
    expect(Object.keys(exits)).toEqual(["east"]);
  });
});

describe("one lot ships already sold", () => {
  const manifest = parse(readFileSync(MANIFEST, "utf8")) as {
    requires: { title: Array<Record<string, unknown>> };
  };
  const lot1 = manifest.requires.title.find(
    (p) => p.extent === `/${HINKLEY}/lots/lot-1`,
  );

  it("⭐ lot-1 exists, so the lane's prose is true on a fresh world", () => {
    // The lane says "Where a lot has been taken there is a gate in the
    // fence and, behind it, somebody's roof." Without a sold lot that
    // sentence describes a house nobody can see.
    expect(lot1).toBeDefined();
    expect(lot1?.parentParcel).toBe(`/${HINKLEY}`);
    expect(lot1?.landUse).toBe("residential");
  });

  it("is a quarter-acre, like every lot the book sells", () => {
    const book = read(`${HINKLEY}/idea/plat-book.yaml`);
    expect(lot1?.areaM2).toBe(book.data?.areaM2);
  });

  it("its leaf fits the GENERATIVE book (D10 — prefix + capacity, no roster)", () => {
    const book = read(`${HINKLEY}/idea/plat-book.yaml`);
    const holder = read(`${HINKLEY}/idea/lot-holder.yaml`);
    expect(book.data?.lots).toBeUndefined(); // the roster is retired
    const prefix = String(book.data?.lotPrefix ?? 'lot-');
    expect('lot-1'.startsWith(prefix)).toBe(true);
    expect(Number(holder.data?.defaultCapacity)).toBeGreaterThanOrEqual(1);
  });

  it("the house is a PLAN over its own rows, authored on the programme (no blueprint row)", () => {
    const programme = read(`${HINKLEY}/idea/house-programme.yaml`);
    expect(programme.data?.blueprint).toBeUndefined();
    expect(programme.data?.extent).toBe(`/${HINKLEY}/house`);
    expect(programme.data?.entrance).toBe(`/${HINKLEY}/house/yard`);
    expect(Object.keys(rooms)).toHaveLength(7);
  });

  it("⭐ its one building is AUTHORED over the indoor rooms; the yard and garden are open ground", () => {
    const programme = read(`${HINKLEY}/idea/house-programme.yaml`);
    expect(programme.data?.buildings).toEqual([`/${HINKLEY}/idea/house-building`]);
    const building = read(`${HINKLEY}/idea/house-building.yaml`);
    // Its class is the holding-building kind's, inherited — a row states only
    // what is its own (agent-rows W1 deleted the restated `class:`).
    expect(building.extends).toBe("/system/residence/idea/holding-building");
    expect(building.class).toBeUndefined();
    expect(building.data?.extent).toBe(`/${HINKLEY}/house/indoors`);
    expect(building.data?.entrance).toBe(`/${HINKLEY}/house/indoors/hall`);
  });
});

describe("⭐ a Hinkley house has hot water (cleanliness)", () => {
  it("its bathroom is the house's own row, with a tub, its tap and a copper", () => {
    expect(rooms.bathroom).toBeDefined();
    const row = read(`${HINKLEY}/house/indoors/bathroom.yaml`);
    expect(row.class).toBe("/platform/place/PersistentRoom");
    expect(row.data?.props).toEqual(
      expect.arrayContaining([
        "/stuff/thing/fixture/furniture/tub",
        "/stuff/thing/fixture/water-fixture/bath-tap",
        "/stuff/thing/fixture/water-fixture/copper",
      ]),
    );
  });
});

describe("⭐ a Hinkley house has a garden — a tract of its layout (tracts build W4)", () => {
  it("the garden is open ground, the lot's share of what the house leaves", () => {
    expect(rooms.garden?.data?.share).toBe(1);
    expect(read(`${HINKLEY}/house/garden.yaml`).class).toBe("/trade/farming/place/Tract");
  });

  it("the house and yard stand on 220 m² of a quarter-acre: the garden is about 780", () => {
    const built = Number(read(`${HINKLEY}/idea/house-programme.yaml`).data?.footprintM2);
    const book = read(`${HINKLEY}/idea/plat-book.yaml`);
    expect(built).toBe(220);
    expect(Number(book.data?.areaM2) - built).toBe(780);
  });

  it("the garden is west of the yard, clear of the house door and the way out", () => {
    const exits = (rooms.yard?.data?.exits ?? {}) as Record<string, { destination?: string }>;
    expect(exits.west?.destination).toBe(`/${HINKLEY}/house/garden`);
  });

  it("the garden takes a planting in a bed (a house lot takes beds, not fields)", () => {
    const props = (read(`${HINKLEY}/house/garden.yaml`).data?.props ?? []) as string[];
    expect(props).toContain("/trade/farming/thing/bed/garden");
  });
});

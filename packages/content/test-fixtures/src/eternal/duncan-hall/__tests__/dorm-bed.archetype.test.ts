/**
 * The Duncan Hall dorm bed against the bedroom archetype — beside its
 * content: the dorm bed is lieable (the mechanic reaches the room
 * players actually have), sits at the BOTTOM rung of the bed ladder, and
 * a live record survives its move onto `Furniture` (D4, thing-rows W7).
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const SEEDS = fileURLToPath(new URL("../../../../../test-fixtures/content/", import.meta.url));
// The owned bed archetype is the generic-objects pack's row (content-packs wave 3).
const OBJECTS = fileURLToPath(new URL("../../../../../generic-objects/content/", import.meta.url));

interface Seed {
  class?: string;
  data?: Record<string, unknown>;
}

const read = (rel: string): Seed =>
  parse(readFileSync(join(SEEDS, rel), "utf8")) as Seed;

describe("the dorm bed against the bedroom archetype", () => {
  it("the DORM bed is lieable too — the mechanic reaches the room players have", () => {
    // Sleep-as-logout is the reason a residence is worth having, and the
    // dorm is the residence every player currently has. Leaving its bed a
    // prop you cannot lie on would have shipped the mechanic somewhere
    // nobody could reach it.
    const dorm = read("world/terminus/eternal/duncan-hall/thing/bed.yaml");
    // The slot is the bed kind's, which the dorm bed extends.
    const kind = parse(readFileSync(join(OBJECTS, "stuff/thing/kind/bed.yaml"), "utf8")) as Seed;
    const slots = kind.data?.staticSlots as Array<{ postures?: string[] }>;
    expect(slots?.[0]?.postures).toContain("lie");
    expect(dorm.data?.restQuality).toBeGreaterThan(1);
  });

  it("...but it is the BOTTOM rung — a bed you bought is better", () => {
    // The ladder should be visible from where you start: a university-issue
    // single with a thin mattress, against a bed you chose and paid for.
    const dorm = read("world/terminus/eternal/duncan-hall/thing/bed.yaml");
    const owned = parse(readFileSync(join(OBJECTS, "stuff/thing/fixture/furniture/bed.yaml"), "utf8")) as Seed;
    expect(dorm.data?.restQuality as number).toBeLessThan(
      owned.data?.restQuality as number,
    );
  });

  it("⭐ the dorm bed is a bed: the bed kind, loose (D8)", () => {
    // Every live dorm room holds a record keyed by its unit parcel, and a
    // record restores by mixin name into whatever class the row names. The
    // row moved onto `Furniture` (thing-rows W7), which composes every mixin
    // Duncan Hall's `Bed` did — DormResidence.test restores one captured
    // under the old shape. Its slot and blankets are the bed kind's.
    const dorm = read("world/terminus/eternal/duncan-hall/thing/bed.yaml") as Seed & { extends?: string };
    expect(dorm.extends).toBe("/stuff/thing/kind/bed");
    expect(dorm.data?.fixedInPlace).toBe(false);
  });
});

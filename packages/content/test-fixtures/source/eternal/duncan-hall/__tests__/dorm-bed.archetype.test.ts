/**
 * The Duncan Hall dorm bed against the bedroom archetype — beside its
 * content: the dorm bed is lieable (the mechanic reaches the room
 * players actually have), sits at the BOTTOM rung of the bed ladder, and
 * a live record survives its move onto `Furniture` (D4, thing-rows W7).
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { rowFile } from "@saxonberg/server/pack-roots";

interface Seed {
  class?: string;
  data?: Record<string, unknown>;
}

const read = (address: string): Seed =>
  parse(readFileSync(rowFile(address), "utf8")) as Seed;

describe("the dorm bed against the bedroom archetype", () => {
  it("the DORM bed is lieable too — the mechanic reaches the room players have", () => {
    // Sleep-as-logout is the reason a residence is worth having, and the
    // dorm is the residence every player currently has. Leaving its bed a
    // prop you cannot lie on would have shipped the mechanic somewhere
    // nobody could reach it.
    const dorm = read("/world/terminus/eternal/duncan-hall/thing/bed");
    // The slot is the bed kind's, which the dorm bed extends.
    const kind = read("/platform/thing/kind/bed");
    const slots = kind.data?.staticSlots as Array<{ postures?: string[] }>;
    expect(slots?.[0]?.postures).toContain("lie");
    expect(dorm.data?.restQuality).toBeGreaterThan(1);
  });

  it("...but it is the BOTTOM rung — a bed you bought is better", () => {
    // The ladder should be visible from where you start: a university-issue
    // single with a thin mattress, against a bed you chose and paid for.
    const dorm = read("/world/terminus/eternal/duncan-hall/thing/bed");
    const owned = read("/goods/furniture/thing/fixture/furniture/bed");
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
    const dorm = read("/world/terminus/eternal/duncan-hall/thing/bed") as Seed & { extends?: string };
    expect(dorm.extends).toBe("/platform/thing/kind/bed");
    expect(dorm.data?.fixedInPlace).toBe(false);
  });
});

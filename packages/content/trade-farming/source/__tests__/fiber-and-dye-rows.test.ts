/**
 * The chain's left edge, as content.
 *
 * Flax and the three dyestuffs are **farming** rows, not textiles ones:
 * cultivation is farming's mechanism, and textiles' begins at the
 * retting pit. ⭐ That split is what makes the fiber the chain's ENTRY
 * POINT rather than the pit — so wool, cotton and one day a synthetic
 * plug into the same chain without the textile trade changing a line.
 *
 * Reads the YAML rather than cloning: a clone wants a live DB and a
 * hydrator, and what regresses here is the authoring contract.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import YAML from "yaml";
import { rowFile } from "@saxonberg/server/pack-roots";
import GradedReceptacle from "@saxonberg/server/mud/platform/thing/GradedReceptacle";
import { makeStuff } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";


function data(file: string): Record<string, unknown> {
  const doc = YAML.parse(readFileSync(file, "utf-8")) as {
    class?: string;
    data?: Record<string, unknown>;
  };
  return { __class: doc.class, ...(doc.data ?? {}) };
}

const CROPS = ["flax", "madder", "weld", "woad"] as const;

describe("the fiber and dye crops", () => {
  it.each(CROPS)("%s has a seed, a plant, a species and a harvest", (key) => {
    const seed = data(rowFile(`/trade/farming/thing/seed/${key}`));
    const plant = data(rowFile(`/trade/farming/thing/plant/${key}`));
    expect(seed.growsIntoPath).toBe(`/trade/farming/thing/plant/${key}`);
    expect(plant.seedTemplatePath).toBe(`/trade/farming/thing/seed/${key}`);
    expect(typeof plant.harvestTemplatePath).toBe("string");
    // The species row the seed and the plant BOTH name — one taxon.
    expect(plant._speciesPath).toBe(seed._speciesPath);
    expect(plant._speciesPath).toMatch(/^\/nature\/idea\/species\/plantae\/tracheophyta\/magnoliopsida\//);
    expect(() => rowFile(String(plant._speciesPath))).not.toThrow();
  });

  it("⭐ the flax harvest is a BULK sheaf, not a discrete crop", () => {
    // What comes off the bed is a QUANTITY of straw, and the whole chain
    // downstream is measured in kilos.
    const sheaf = data(rowFile("/trade/farming/thing/flax-sheaf"));
    // ⭐ A `sheaf` kind row (thing-rows W4): the kind states the class, the
    // sheaf its straw; the bulk interior is `GradedReceptacle`'s by class
    // (thing-rows W8), so neither row states it.
    const kind = data(rowFile("/trade/farming/thing/sheaf"));
    expect(kind.__class).toBe("/platform/thing/GradedReceptacle");
    expect(kind.interiorBulk).toBeUndefined();
    expect(makeStuff(() => new GradedReceptacle()).hasInteriorBulk()).toBe(true);
    expect(sheaf.interiorMaterial).toBe(
      "/trade/farming/idea/material/flax-straw",
    );
    expect(sheaf.interiorAmount as number).toBeGreaterThan(0);
  });

  it("⭐⭐ the sheaf is GRADED — the staple length, carried from the field", () => {
    // `GradedReceptacle` is Crafted, so `harvest` stamps the band off
    // the plant's worst stretch. That band IS the staple length, and it
    // rides `CraftedMixin` all the way to the bolt on the shipped
    // weakest-link rule — nothing new carries it.
    const kind = data(rowFile("/trade/farming/thing/sheaf"));
    expect(kind.__class).toMatch(/GradedReceptacle$/);
  });

  it("⚠ the harvest is STRAW, and straw is not a fiber", () => {
    // The whole reason the chain has a preparation stage: the fiber is
    // bast, glued into the stem by pectin. `retting` is the tag the pit
    // matches on — the MATERIAL says what can be done to it, so wool's
    // scouring arrives later as its own profile with the trade
    // unchanged.
    const straw = data(rowFile("/trade/farming/idea/material/flax-straw"));
    const tags = straw.tags as string[];
    expect(tags).toContain("retting");
    expect(tags).toContain("fiber-stock");
    expect(tags).not.toContain("textile");
  });

  it("⚠⚠ woad is tagged a VAT dye and the other two MORDANT dyes", () => {
    // Dyeing is TWO chemistries, not one, and this tag is where the
    // trade reads which. A uniform grid would assert that every dye
    // works one way.
    for (const key of ["madder", "weld"]) {
      const m = data(rowFile(`/trade/farming/idea/material/${key}`));
      expect(m.tags as string[]).toContain("mordant-dye");
      expect(m.tags as string[]).not.toContain("vat-dye");
    }
    const woad = data(rowFile("/trade/farming/idea/material/woad"));
    expect(woad.tags as string[]).toContain("vat-dye");
    expect(woad.tags as string[]).not.toContain("mordant-dye");
  });

  it("every dyestuff names its species as a {speciesPath, tissueType}", () => {
    // ⚠ A composite, not a bare path. Every shipped material left this
    // null, so these are the first rows to populate it — and the census
    // caught the bare-path shape the moment they did.
    for (const key of ["flax-straw", "madder", "weld", "woad"]) {
      const m = data(rowFile(`/trade/farming/idea/material/${key}`));
      const bio = m.biologicalSource as Record<string, string>;
      expect(typeof bio.speciesPath).toBe("string");
      expect(typeof bio.tissueType).toBe("string");
    }
  });

  it("⭐ madder costs YEARS where weld costs a season", () => {
    // Not a difficulty knob: it is why madder was a landholder's crop
    // and weld a weed that pays, and why red cloth cost what it cost.
    // The garden teaches the price of red without a price being written.
    const madder = data(rowFile("/trade/farming/thing/plant/madder"));
    const weld = data(rowFile("/trade/farming/thing/plant/weld"));
    const stage = (p: Record<string, unknown>): number =>
      (p.profile as { daysToStage: { mature: number } }).daysToStage.mature;
    expect(stage(madder)).toBeGreaterThan(stage(weld) * 10);
  });

  it("⭐ woad is the one POLYCARP — you cut it and it comes again", () => {
    // The reason a small bed can feed a vat at all.
    const woad = data(rowFile("/trade/farming/thing/plant/woad"));
    const profile = woad.profile as Record<string, unknown>;
    expect(profile.fruitSetCount as number).toBeGreaterThan(1);
    expect(typeof profile.fruitFillDays).toBe("number");
    // …and flax is not: pulling it ends it.
    const flax = data(rowFile("/trade/farming/thing/plant/flax"));
    expect((flax.profile as Record<string, unknown>).fruitSetCount).toBeUndefined();
  });

  it("flax is a LIGHT feeder — the rotation crop", () => {
    const flax = data(rowFile("/trade/farming/thing/plant/flax"));
    const carrot = data(rowFile("/goods/cuisine/thing/plant/carrot"));
    expect(flax.nutrientDraw as number).toBeLessThan(
      carrot.nutrientDraw as number,
    );
  });

  it("⭐⭐ every dye crop STEEPS into its dyestuff — the only way a bath is charged", () => {
    // Silk W4: `steep` is the one verb that turns a solid into a bath, and
    // its solute must be Steepable. No crop was, so no dye bath in the game
    // could ever be charged. A crop is Steepable now, and inert without
    // this line.
    for (const [crop, mat] of [
      ["madder-root", "madder"],
      ["weld-bundle", "weld"],
      ["woad-leaf", "woad"],
      ["kermes", "kermes"],
    ] as const) {
      const row = data(rowFile(`/trade/farming/thing/crop/${crop}`));
      expect(row.steepsInto).toBe(`/trade/farming/idea/material/${mat}`);
      expect(row._materialPath).toBe(row.steepsInto);
    }
  });

  it("⭐ kermes is an INSECT dye off an oak, gathered from a polycarp", () => {
    const m = data(rowFile("/trade/farming/idea/material/kermes"));
    expect(m.tags as string[]).toContain("mordant-dye");
    expect(m.tags as string[]).toContain("insect");
    const oak = data(rowFile("/trade/farming/thing/plant/kermes-oak"));
    expect(oak.harvestTemplatePath).toBe("/trade/farming/thing/crop/kermes");
    expect((oak.profile as Record<string, unknown>).fruitSetCount as number).toBeGreaterThan(0);
  });
});

/**
 * ⭐ Food by weight (food-and-drink D7, D8): a bite takes its own weight and
 * no more, what is left stays, and a food feeds by what it holds.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Creature } from "../../creature/Creature";
import SolidFood from "../../../platform/idea/material/SolidFood";
import LiquidFood from "../../../platform/idea/material/LiquidFood";
import Provision from "../../../platform/thing/Provision";
import type Material from "../../material/Material";
import { Quantity } from "../../quantity";
import { StuffApi } from "../../../api/stuff";
import { WorldClockApi } from "../../../api/worldclock";
import "../../../platform/idea/registry/WorldClockRegistry";
import { makeStuff, makeStuffAtPath } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { METABOLIC_DEFAULTS } from "../Metabolic";
import { BlendLabel } from "../BlendLabel";

type Amounts = Record<string, number>;

let seq = 0;
function matter(density: number, amounts: Amounts, liquid = false): Material {
  seq += 1;
  return makeStuffAtPath(() => {
    const m = liquid ? new LiquidFood() : new SolidFood();
    m.setName("food");
    m.setKeywords(["food"]);
    m.setDensity(Quantity.of(density, "kg/m³"));
    m.setNutrients(Object.keys(amounts));
    m.setNutrientAmounts(amounts);
    return m;
  }, `/test/idea/material/bite-${seq}`) as unknown as Material;
}

function piece(kg: number, material: Material): Provision {
  const p = makeStuff(() => new Provision());
  p.setShortDescription("lean loaf");
  p.setMass(Quantity.of(kg, "kg"));
  p.setMaterial(material);
  return p;
}

function eater(): Creature {
  const c = makeStuff(() => new Creature());
  c.setMass(Quantity.of(70, "kg"));
  return c;
}

const BREAD: Amounts = { carb: 500_000, protein: 85_000 };
const EGG: Amounts = { protein: 126_000, fat: 106_000, water: 750_000 };

describe("eating by weight", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(1_200) * 1000);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  it("⭐ an egg feeds as the 50 grams it is", async () => {
    const c = eater();
    const egg = piece(0.05, matter(1031, EGG));
    expect((await c.eat(egg)).ok).toBe(true);
    const litres = 0.05 / 1.031;
    expect(c.solidVolume).toBeCloseTo(litres, 9);
    // 106 g of fat a kilogram is 1.77 plain foods' worth, 126 of protein is
    // past twice and counts as twice.
    expect(c.digestionPools.fat).toBeCloseTo(90 * litres * (106 / 60), 6);
    expect(c.digestionPools.protein).toBeCloseTo(70 * litres * METABOLIC_DEFAULTS.RICHNESS_CAP, 6);
    expect(egg.isDestroyed()).toBe(true);
  });

  it("⭐ a loaf eaten once is still a loaf, lighter by the bite, and shows it", async () => {
    const c = eater();
    const loaf = piece(0.8, matter(280, BREAD));
    const out = await c.eat(loaf);
    expect(out).toMatchObject({ ok: true, fromDish: false, what: "the lean loaf" });
    expect(loaf.isDestroyed()).toBe(false);
    expect(loaf.getMass().rawValue()).toBeCloseTo(0.8 - 0.112, 9);
    expect(loaf.getMarkupLong(c)).toContain("Someone has taken a bite of it.");
    expect((await c.eat(loaf)).ok).toBe(true);
    expect(loaf.getMass().rawValue()).toBeCloseTo(0.8 - 0.224, 9);
    expect(loaf.getMarkupLong(c)).toContain("Someone has taken a few bites of it.");
  });

  it("⭐ bites conserve weight to the gram, and the last leaves no crumb", async () => {
    const bread = matter(280, BREAD);
    const loaf = piece(0.8, bread);
    let eaten = 0;
    let bites = 0;
    while (!loaf.isDestroyed()) {
      const c = eater();
      const before = loaf.getMass().rawValue();
      expect(before).toBeGreaterThan(0.01);
      expect((await c.eat(loaf)).ok).toBe(true);
      const bite = c.solidVolume * 0.28;
      eaten += bite;
      if (!loaf.isDestroyed()) expect(before - loaf.getMass().rawValue()).toBeCloseTo(bite, 9);
      bites += 1;
    }
    expect(eaten).toBeCloseTo(0.8, 9);
    expect(bites).toBe(8);
  });

  it("a dense food stops at the portion's weight", async () => {
    const c = eater();
    const ham = piece(5, matter(1600, { protein: 200_000 }));
    await c.eat(ham);
    expect(ham.getMass().rawValue()).toBeCloseTo(4.6, 9);
  });

  it("⭐ no room refuses the whole bite: nothing goes in and nothing comes off", async () => {
    const c = eater();
    c.setSolidVolume(METABOLIC_DEFAULTS.SOLID_CAP_LITRES - 0.1);
    const loaf = piece(0.8, matter(280, BREAD));
    expect(await c.eat(loaf)).toMatchObject({ ok: false, reason: "too-full" });
    expect(c.solidVolume).toBeCloseTo(METABOLIC_DEFAULTS.SOLID_CAP_LITRES - 0.1, 9);
    expect(c.digestionPools).toEqual({});
    expect(loaf.getMass().rawValue()).toBe(0.8);
    expect(loaf.getBites()).toBe(0);
  });

  it("⭐ a plate of stew feeds what it always fed; a thin broth feeds less", () => {
    const stew = matter(1000, { water: 874_000, carb: 48_600, fat: 18_300, protein: 45_000 });
    const c = eater();
    c.ingest(stew, Quantity.of(0.4, "L"), "solid");
    const pools = c.digestionPools;
    expect((pools.carb ?? 0) + (pools.fat ?? 0)).toBeCloseTo(24, 0);
    expect(pools.protein).toBeCloseTo(28, 0);
    const thin = eater();
    thin.ingest(matter(1000, { water: 990_000, protein: 4_500 }), Quantity.of(0.4, "L"), "solid");
    expect(thin.digestionPools.protein).toBeCloseTo(2.8, 1);
  });

  it("a mana draught's carbohydrate stays where it was: 60 points a liter, each kind", () => {
    const draught = matter(1080, { water: 780_000, sugar: 90_000, carb: 90_000 }, true);
    const c = eater();
    c.ingest(draught, Quantity.of(0.25, "L"), "liquid");
    expect(c.digestionPools.sugar).toBeCloseTo(15, 9);
    expect(c.digestionPools.carb).toBeCloseTo(15, 9);
  });

  it("the label states what is in the piece: an egg's six grams of protein", () => {
    expect(new BlendLabel(null, matter(1031, EGG)).amounts(0.05).protein).toBeCloseTo(6_300, 6);
  });
});

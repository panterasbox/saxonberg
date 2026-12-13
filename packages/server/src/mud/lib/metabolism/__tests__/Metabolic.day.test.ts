/**
 * ⭐ A body's day in GAME time (one-clock W3, D7): the basal rates are
 * derived from three meals and about 1.8 L of drink a game day, so the
 * felt bands move inside an ordinary stretch of play. Eight game hours
 * from half-fed and fully watered reads *hungry* and *thirsty*; one plain
 * portion and one drink clear both.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Creature } from "../../creature/Creature";
import Food from "../../../platform/idea/material/Food";
import { Quantity } from "../../quantity";
import { WorldClockApi } from "../../../api/worldclock";
import "../../../platform/idea/registry/WorldClockRegistry";
import { makeStuff } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { METABOLIC_DEFAULTS } from "../Metabolic";

let clockS = 0;

function advance(c: Creature, gameSec: number, chunkSec = 3000): void {
  let remaining = gameSec;
  while (remaining > 0) {
    const s = Math.min(chunkSec, remaining);
    clockS += s;
    c.getReserve("endurance"); // force the lazy reconcile
    remaining -= s;
  }
}

function food(name: string, nutrients: string[]): Food {
  return makeStuff(() => {
    const m = new Food();
    m.setName(name);
    m.setNutrients(nutrients);
    return m;
  }) as unknown as Food;
}

const level = (c: Creature, key: string): number => c.getReserve(key)!.current.rawValue();

describe("a body's day on the one clock", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it("eight game hours from 50 satiation and 100 hydration read hungry and thirsty; a portion and a drink clear both", () => {
    const c = makeStuff(() => new Creature());
    c.setMass(Quantity.of(METABOLIC_DEFAULTS.REFERENCE_MASS_KG, "kg"));
    c.adjustReserve("satiation", Quantity.of(50 - level(c, "satiation"), "%"));
    c.adjustReserve("hydration", Quantity.of(100 - level(c, "hydration"), "%"));
    c.getReserve("endurance"); // seed the stamp
    expect(c.bodyState().hunger).toBe("fed");
    expect(c.bodyState().thirst).toBe("fine");

    advance(c, 8 * 3600);
    // 480 game minutes: about 26 satiation and 72 hydration.
    expect(level(c, "satiation")).toBeCloseTo(50 - 480 * METABOLIC_DEFAULTS.BASAL_SATIATION_PER_MIN, 0);
    expect(level(c, "hydration")).toBeCloseTo(100 - 480 * METABOLIC_DEFAULTS.BASAL_HYDRATION_PER_MIN, 0);
    expect(c.bodyState().hunger).toBe("hungry");
    expect(c.bodyState().thirst).toBe("thirsty");

    // One plain portion (0.4 L ≈ 24 points) and a drink of water (0.25 L ≈ 30).
    c.ingest(food("bread", ["carb"]), Quantity.of(METABOLIC_DEFAULTS.EAT_PORTION_LITRES, "L"), "solid");
    c.ingest(food("water", ["water"]), Quantity.of(0.25, "L"), "liquid");
    advance(c, 30 * 60, 600); // absorbed inside half a game hour
    expect(c.bodyState().hunger).toBe("fed");
    expect(c.bodyState().thirst).toBe("fine");
  });
});

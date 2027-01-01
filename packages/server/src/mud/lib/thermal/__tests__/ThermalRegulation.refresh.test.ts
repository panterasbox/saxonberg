/**
 * ⭐ `refreshAmbient` (sleep finalize drive): the seat's warmth is a runtime
 * offset, so a body just restored meets its room bare until something
 * re-stamps it — and the night a return bills read the air before anything
 * had: every logout night in a bed was slept without the quilt. The refresh
 * resolves the air, warmth included, and never moves the body's clock.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Place from "../../stuff/Place";
import Biome from "../../biome/Biome";
import Furniture from "../../../platform/thing/Furniture";
import { Creature } from "../../creature/Creature";
import { Quantity } from "../../quantity";
import { WorldClockApi } from "../../../api/worldclock";
import { BiomeApi } from "../../../api/biome";
import { ContainmentApi } from "../../../api/containment";
import { StuffApi } from "../../../api/stuff";
import { makeStuff, makeStuffAtPath } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import "../../../platform/idea/registry/WorldClockRegistry";

class TestRoom extends Place {}

const ROOM_K = 290;
const now = 1_000_000;

function room(): TestRoom {
  makeStuffAtPath(() => {
    const b = new Biome();
    b.setDefaultTemperature(Quantity.of(ROOM_K, "K"));
    b.setDefaultPressure(Quantity.of(101_325, "Pa"));
    b.setDefaultHumidity(Quantity.of(50, "%"));
    b.setDefaultGravity(Quantity.of(9.81, "m/s²"));
    b.setDefaultWind(Quantity.of(0, "m/s"));
    b.setDefaultAtmosphere("air");
    return b;
  }, "/nature/idea/biome/universe");
  const biome = makeStuffAtPath(() => {
    const b = new Biome();
    b.setExtendsBiomePath("/nature/idea/biome/universe");
    return b;
  }, "/nature/idea/biome/indoor/bedroom");
  const r = makeStuff(() => new TestRoom());
  r.setBiome(biome);
  return r;
}

interface Seen {
  effectiveAmbientK: number;
  thermalRegStamp: number | null;
}
const seen = (c: Creature): Seen => c as unknown as Seen;

describe("ThermalRegulation.refreshAmbient", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    BiomeApi.invalidateRootBiomeCache();
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
    BiomeApi.invalidateRootBiomeCache();
  });

  it("⭐ a body on a warm bed meets the room plus the quilt, and its clock stays where it was", async () => {
    const r = room();
    const bed = makeStuff(() => new Furniture());
    bed.setWarmth(12);
    const c = makeStuff(() => {
      const b = new Creature();
      b.setMass(Quantity.of(70, "kg"));
      return b;
    });
    await ContainmentApi.move(c, r);
    await c.restamp();
    expect(seen(c).effectiveAmbientK).toBeCloseTo(ROOM_K, 0);

    // In the bed, as a restore leaves it: occupied, nothing re-stamped.
    (c as unknown as { getOccupiedHost: () => unknown }).getOccupiedHost = () => bed;
    const stamp = seen(c).thermalRegStamp;
    await c.refreshAmbient();
    expect(seen(c).effectiveAmbientK).toBeCloseTo(ROOM_K + 12, 0);
    expect(seen(c).thermalRegStamp).toBe(stamp);
    // The offset is carried: the next slice re-reads the room and keeps it.
    c.reconcileThermalRegulation();
    expect(c.heatBudget().airK).toBeCloseTo(ROOM_K + 12, 0);
  });
});

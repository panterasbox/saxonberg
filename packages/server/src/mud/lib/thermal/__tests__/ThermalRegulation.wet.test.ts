/**
 * ThermalRegulation ← wetness coupling (weather Wave 2). A wet body loses
 * heat faster in the cold: `effectiveAmbient()` folds an extra fraction of
 * the core→ambient gap scaled by the stored saturation (the wet-collapse
 * coupling). Read synchronously off the gauge at re-stamp. A dry body is
 * byte-identical to pre-Wave-2. See docs/subsystems/weather.md.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Place from "../../stuff/Place";
import Biome from "../../biome/Biome";
import { Creature } from "../../creature/Creature";
import { Quantity } from "../../quantity";
import { WorldClockApi } from "../../../api/worldclock";
import { BiomeApi } from "../../../api/biome";
import { ContainmentApi } from "../../../api/containment";
import { StuffApi } from "../../../api/stuff";
import {
  makeStuff,
  makeStuffAtPath,
} from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import "../../../platform/idea/registry/WorldClockRegistry";

class TestRoom extends Place {}

const COLD_K = 265; // well below the ~310 K endotherm setpoint

const now = 1_000_000;

function installRootBiome(): void {
  makeStuffAtPath(() => {
    const b = new Biome();
    b.setDefaultTemperature(Quantity.of(COLD_K, "K"));
    b.setDefaultPressure(Quantity.of(101_325, "Pa"));
    b.setDefaultHumidity(Quantity.of(50, "%"));
    b.setDefaultGravity(Quantity.of(9.81, "m/s²"));
    b.setDefaultWind(Quantity.of(0, "m/s"));
    b.setDefaultAtmosphere("air");
    return b;
  }, "/nature/idea/biome/universe");
}

function coldRoom(): TestRoom {
  const biome = makeStuffAtPath(() => {
    const b = new Biome();
    b.setExtendsBiomePath("/nature/idea/biome/universe");
    return b;
  }, "/nature/idea/biome/indoor/cell");
  const room = makeStuff(() => new TestRoom());
  room.setBiome(biome);
  return room;
}

async function regBody(room: TestRoom): Promise<Creature> {
  const c = makeStuff(() => {
    const b = new Creature();
    b.setMass(Quantity.of(1, "kg"));
    return b;
  });
  await ContainmentApi.move(c, room);
  return c;
}

function effAmb(c: Creature): number {
  return (c as unknown as { effectiveAmbientK: number }).effectiveAmbientK;
}

describe("ThermalRegulation ← wetness coupling", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    BiomeApi.invalidateRootBiomeCache();
    installRootBiome();
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
  });

  afterEach(() => {
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
    BiomeApi.invalidateRootBiomeCache();
  });

  it("⭐ a wet body loses heat faster: its conductance is higher in the same air (cast-in-winter D1)", async () => {
    const room = coldRoom();
    const wet = await regBody(room);
    const dry = await regBody(room);
    (wet as unknown as { wet(n: number): void }).wet(1); // soaked

    await wet.restamp();
    await dry.restamp();

    // The wet is the budget's conductance, not a colder air: both bodies
    // stand in the same air, and the wet one leaks heat faster.
    expect(effAmb(wet)).toBeCloseTo(effAmb(dry), 6);
    const g = (c: Creature): number =>
      (c as unknown as { heatBudget(): { conductanceWPerK: number } }).heatBudget().conductanceWPerK;
    expect(g(wet)).toBeGreaterThan(g(dry) * 1.5);
  });

  it("a dry body is unaffected by the coupling", async () => {
    const room = coldRoom();
    const dry = await regBody(room);
    await dry.restamp();
    // No wet fold: effective ambient tracks the cold biome (+/- warmth=0).
    expect(effAmb(dry)).toBeCloseTo(COLD_K, 0);
  });
});

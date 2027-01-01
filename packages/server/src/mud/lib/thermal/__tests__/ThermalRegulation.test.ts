/**
 * Step 5.2–5.7 — Option-C thermoregulation. The body drives
 * `coreTemperature`: within the thermoneutral band it pins at setpoint
 * for free; below it spends satiation (and shivers); above it spends
 * hydration (and sweats); out of fuel it drifts and the cascade spawns
 * hypothermia / hyperthermia → death. An ectotherm never defends a
 * setpoint — its core floats to the effective ambient (cold → torpor).
 *
 * The effective ambient is set directly (`setEffectiveAmbientK`) to
 * bypass the async biome resolve — the per-slice reconcile reads that
 * cache synchronously, which is exactly the production contract.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Creature } from "../../creature/Creature";
import Species from "../../species/Species";
import BodyPlan from "../../../platform/idea/species/BodyPlan";
import { Quantity } from "../../quantity";
import { WorldClockApi } from "../../../api/worldclock";
import "../../../platform/idea/registry/WorldClockRegistry";
import { TemplatePaths } from "../../paths";
import {
  makeStuff,
  makeStuffAtPath,
} from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { standShippedConditions } from "../../vitals/__tests__/conditions";
import Fauna from '../../species/Fauna';

let clockS = 0;
function advance(c: Creature, gameSec: number, chunkSec = 3000): void {
  let remaining = gameSec;
  while (remaining > 0) {
    const s = Math.min(chunkSec, remaining);
    clockS += s;
    c.reconcileThermalRegulation(); // the body's own wake (D17: a read no longer advances it)
    remaining -= s;
  }
}

const core = (c: Creature): number =>
  c.getVitalSign("coreTemperature").rawValue();
const sat = (c: Creature): number =>
  c.getReserve("satiation")?.current.rawValue() ?? 0;
const hyd = (c: Creature): number =>
  c.getReserve("hydration")?.current.rawValue() ?? 0;

type RegBody = Creature & {
  setEffectiveAmbientK(k: number): void;
  thermalRegStamp: number;
};

let speciesCounter = 0;
function ectothermSpecies(): Species {
  speciesCounter += 1;
  const bp = makeStuffAtPath(() => {
    const b = new BodyPlan();
    return b;
  }, `/nature/idea/species/BodyPlan/_reg/ecto-${speciesCounter}`) as unknown as BodyPlan;
  const sp = makeStuffAtPath(() => {
    const s = new Fauna();
    s.setBodyPlan(bp);
    // ⭐ Physiology is the species' (idea-rows D10), not the plan's.
    s.setThermalStrategy("ectotherm");
    return s;
  }, `/nature/idea/species/_reg/ecto-${speciesCounter}`) as unknown as Species;
  return sp;
}

function body(opts: { ambientK: number; ecto?: boolean }): RegBody {
  return makeStuff(() => {
    const c = new Creature() as RegBody;
    c.setMass(Quantity.of(1, "kg")); // small → fast drift τ for the test
    if (opts.ecto) c.setSpecies(ectothermSpecies());
    c.setEffectiveAmbientK(opts.ambientK);
    return c;
  }) as RegBody;
}

describe("ThermalRegulationMixin — Option-C dead-band", () => {
  beforeEach(async () => {
    await standShippedConditions(); // load-on-use W6: the shipped roster, as a world loads it with the body
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it("within the band: core pins at setpoint at zero reserve cost", () => {
    const c = body({ ambientK: 310 });
    c.reconcileThermalRegulation(); // seed
    const satBefore = sat(c);
    advance(c, 1800);
    expect(core(c)).toBeCloseTo(310, 1);
    expect(sat(c)).toBeCloseTo(satBefore, 1); // no fuel spent
  });

  it("below the band: satiation falls and the core holds at setpoint", () => {
    // ⚠ 290 K, not 270. A naked body's comfort floor is 302 K, so this
    // is a 12 K gap — inside the 20 K that shivering can actually
    // cover, which is the regime where "holds at setpoint" is a true
    // sentence. The envelope build (W1) capped shivering at five times
    // basal metabolism, and at 270 K a naked body is 32 K under its
    // floor and simply cannot hold: see the sibling test below.
    const c = body({ ambientK: 290 });
    c.reconcileThermalRegulation();
    const satBefore = sat(c);
    advance(c, 600);
    expect(core(c)).toBeCloseTo(310, 0); // held while affordable
    expect(sat(c)).toBeLessThan(satBefore); // burned fuel to hold
  });

  it("⭐⭐ past what shivering can cover: the core FALLS, and the body does not starve doing it", () => {
    // Shivering peaks at ~5× basal metabolism, so there is a gap past
    // which a body is losing whatever it spends. The shipped model was
    // uncapped and linear, so a cold enough room simply drained the
    // tank at whatever rate the arithmetic asked and the body **starved
    // to death in a snowdrift** — the wrong death twice over, because
    // cold kills by cooling you and hypothermia is rescuable.
    const c = body({ ambientK: 270 }); // 32 K under a naked body's floor
    c.reconcileThermalRegulation();
    const satBefore = sat(c);
    advance(c, 600);
    expect(core(c)).toBeLessThan(309); // losing, not holding
    expect(sat(c)).toBeLessThan(satBefore); // still shivering
    expect(sat(c)).toBeGreaterThan(satBefore - 10); // but capped, not drained
  });

  it("above the band: hydration falls (sweating to hold)", () => {
    const c = body({ ambientK: 330 });
    c.reconcileThermalRegulation();
    const hydBefore = hyd(c);
    advance(c, 600);
    expect(hyd(c)).toBeLessThan(hydBefore);
  });

  it("out of fuel in the cold: core drifts down → hypothermia spawns", () => {
    const c = body({ ambientK: 250 });
    c.adjustReserve("satiation", Quantity.of(-100, "%")); // empty the tank
    c.reconcileThermalRegulation();
    advance(c, 3600, 1200); // a game-hour, in sub-far-past chunks
    expect(core(c)).toBeLessThan(301); // drifted below survivableMin
    expect(
      c.hasCondition(
        (x) =>
          x.kind === "affliction" &&
          x.templatePath === TemplatePaths.thermalHypothermia,
      ),
    ).toBe(true);
  });

  it("⚠⚠ a SHADE drifts with the air and takes no thermal harm (ceramics run 31)", () => {
    // An undead body runs no living processes: its core drifts, and the
    // cascade must not put it in the dying window — the death it reached
    // divided the identity again, twelve times over a winter.
    const c = body({ ambientK: 250 });
    c.setLifecycleState("undead");
    c.reconcileThermalRegulation();
    advance(c, 6 * 3600, 1200);
    expect(core(c)).toBeLessThan(301);
    expect(
      c.hasCondition(
        (x) =>
          x.kind === "affliction" &&
          x.templatePath === TemplatePaths.thermalHypothermia,
      ),
    ).toBe(false);
    expect(c.hasCondition((x) => x.kind === "dying")).toBe(false);
  });

  it("an ectotherm's core floats to the effective ambient (no setpoint)", () => {
    const c = body({ ambientK: 300, ecto: true });
    c.reconcileThermalRegulation();
    advance(c, 3600, 1200);
    // Not pinned at 310 — it has drifted toward the cooler ambient.
    expect(core(c)).toBeLessThan(309);
  });

  it("a cold ectotherm falls into torpor (alive, immobile)", () => {
    const c = body({ ambientK: 270, ecto: true });
    c.reconcileThermalRegulation();
    advance(c, 3600, 1200);
    expect(core(c)).toBeLessThan(301);
    expect(
      c.hasCondition(
        (x) =>
          x.kind === "affliction" &&
          x.templatePath === TemplatePaths.thermalTorpor,
      ),
    ).toBe(true);
    // Alive, not dead — torpor immobilizes, it does not kill.
    expect(c.getLifecycleState()).not.toBe("dead");
  });
});

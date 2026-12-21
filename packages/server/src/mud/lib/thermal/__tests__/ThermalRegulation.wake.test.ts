/**
 * ⭐⭐ Reading a body no longer changes it; bodies wake on the game clock
 * (organism-biology D17, W6b).
 *
 * The core temperature used to integrate on READ — so a body nobody looked
 * at never cooled, and every `look` moved it. Now the read is a pure
 * projection (the same slices run on a probe), the reconcile is the only
 * writer, and a resident body arms a game-clock wake at its next
 * threshold crossing, never more than an hour away. The far-past guard
 * drops a gap only for a body that had NO wake armed: absence is not
 * billed, but a wake that fires late still cools the frog through the
 * night. A player's body is never billed for a gap.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { Creature } from "../../creature/Creature";
import { HasInteractiveMixin } from "../../connection/HasInteractive";
import type Interactive from "../../../platform/idea/Interactive";
import { Quantity } from "../../quantity";
import { WorldClockApi } from "../../../api/worldclock";
import "../../../platform/idea/registry/WorldClockRegistry";
import { EventApi } from "../../../api/event";
import EventRegistry from "../../../platform/idea/registry/EventRegistry";
import "../../../platform/idea/EventSubscriptions";
import { Stuff } from "../../stuff/Stuff";
import { StuffApi } from "../../../api/stuff";
import { THERMAL_DEFAULTS } from "../Thermal";
import { standShippedConditions } from "../../vitals/__tests__/conditions";
import { makeStuff } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import type { RestRead } from "../../vitals/Vitals";

let clockS = 0;

type RegBody = Creature & {
  setEffectiveAmbientK(k: number): void;
  setCachedHumidity(v: number): void;
  thermalRegStamp: number;
  thermalWakeAtS: number;
};

class PlayerBody extends HasInteractiveMixin(Creature) {
  static _mixinName = "WakeTestPlayerBody";
}

const core = (c: Creature): number => c.getVitalSign("coreTemperature").rawValue();

/** Move the clock without firing anything — a restart, a day's jump. */
function jump(gameSec: number): void {
  clockS += gameSec;
  WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
}

/** Move the clock and fire every wake the interval holds. */
function run(gameSec: number): void {
  WorldClockApi._advanceForTesting(WorldClockApi.toRealSeconds(gameSec) * 1000);
  clockS += gameSec;
  WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
}

function body<T extends RegBody>(make: () => T, ambientK: number, kg = 70): T {
  return makeStuff(() => {
    const c = make();
    c.setMass(Quantity.of(kg, "kg"));
    c.setEffectiveAmbientK(ambientK);
    c.setCachedHumidity(30);
    return c;
  }) as T;
}

/**
 * A small body on a hot day with an empty waterskin — nothing to sweat, so
 * it drifts toward the ambient (the weather-onset test's body).
 */
/**
 * ⭐ A body that keeps time with nobody there (cast-in-winter D9): since W5
 * an unwatched body holds no wake, so the wake's own tests use one that is
 * always simulated (a `live` NPC's answer).
 */
class KeptTime extends Creature {
  static _mixinName = 'KeptTimeCreature';
  public override isAlwaysSimulated(): boolean {
    return true;
  }
}

function hotDry<T extends RegBody>(make: () => T = () => new KeptTime() as unknown as T): T {
  const c = body(make, 320, 1);
  c.adjustReserve("hydration", Quantity.of(-100, "%"));
  return c;
}

async function standEventRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, "/platform/idea/registry/EventRegistry");
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

describe("W6b — a read is a projection, the reconcile the only writer", () => {
  beforeEach(async () => {
    await standShippedConditions();
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => WorldClockApi._resetForTesting());

  it("⭐ #357: under a held rest read the core is projected ONCE per instant — and live again outside it", () => {
    const c = hotDry();
    c.reconcileThermalRegulation(); // seed
    jump(4 * 3600);
    const solve = vi.spyOn(c as unknown as { regSolve(...a: unknown[]): unknown }, "regSolve");
    try {
      const free = core(c);
      solve.mockClear();
      c.holdRest({ phrase: "on the floor", quality: 1 } as unknown as RestRead);
      // A metabolic reconcile's slices, all at the one instant.
      for (let i = 0; i < 50; i++) expect(core(c)).toBe(free);
      expect(solve.mock.calls.length).toBe(1);
      jump(60); // the next instant is a new projection
      core(c);
      expect(solve.mock.calls.length).toBe(2);
      c.holdRest(null);
      core(c);
      core(c);
      expect(solve.mock.calls.length).toBe(4);
    } finally {
      c.holdRest(null);
      solve.mockRestore();
    }
  });

  it("⭐⭐ reading the core changes nothing — not the stamp, not the stored value", () => {
    const c = hotDry();
    c.reconcileThermalRegulation(); // seed
    const stamp = c.thermalRegStamp;
    const wake = c.thermalWakeAtS;
    const conditions = JSON.stringify(c.getConditions());
    const water = c.getReserve("hydration")!.current.rawValue();
    jump(4 * 3600); // far enough that the projection crosses the hyperthermia onset
    const a = core(c);
    expect(a).toBeGreaterThan(THERMAL_DEFAULTS.SETPOINT_K + THERMAL_DEFAULTS.HYPERTHERMIA_ONSET_K);
    const b = core(c);
    expect(b).toBe(a);
    expect(c.thermalRegStamp).toBe(stamp); // the read did not stamp
    expect(c.thermalWakeAtS).toBe(wake);
    expect(JSON.stringify(c.getConditions())).toBe(conditions); // nor spawn the condition it projects
    expect(c.getReserve("hydration")!.current.rawValue()).toBe(water);
  });

  it("⭐⭐ the projection IS what the reconcile stores — one formula", () => {
    const c = hotDry();
    c.reconcileThermalRegulation();
    jump(1800);
    const projected = core(c);
    expect(projected).not.toBe(THERMAL_DEFAULTS.SETPOINT_K); // it moved (a hot day, nothing to sweat)
    c.reconcileThermalRegulation();
    expect(core(c)).toBeCloseTo(projected, 9);
  });

  it("a read before the first reconcile is the stored value — nothing to project from", () => {
    const c = hotDry();
    expect(core(c)).toBe(THERMAL_DEFAULTS.SETPOINT_K);
    expect(c.thermalRegStamp).toBe(0);
  });

  it("a unit world with no event bus arms no wake", () => {
    const c = hotDry();
    c.reconcileThermalRegulation();
    jump(600);
    c.reconcileThermalRegulation();
    expect(c.thermalWakeAtS).toBe(0);
  });
});

describe("W6b — bodies wake on the game clock", () => {
  beforeAll(standEventRegistry);
  beforeEach(async () => {
    await standShippedConditions();
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => WorldClockApi._resetForTesting());

  it("⭐ an unwatched body holds no wake (cast-in-winter D9) — it is reconciled when somebody looks", () => {
    const c = hotDry(() => new Creature() as unknown as RegBody);
    c.reconcileThermalRegulation();
    jump(120);
    c.reconcileThermalRegulation();
    expect(c.thermalWakeAtS).toBe(0);
  });

  it("⭐ a reconcile arms a wake, never more than one game hour away", () => {
    const c = hotDry();
    c.reconcileThermalRegulation();
    jump(120);
    c.reconcileThermalRegulation();
    const nowS = WorldClockApi.getNow().rawValue();
    expect(c.thermalWakeAtS).toBeGreaterThan(nowS);
    expect(c.thermalWakeAtS - nowS).toBeLessThanOrEqual(3600);
  });

  it("⭐⭐ nobody reads it and it still cools — the wake is the writer", () => {
    const c = hotDry();
    c.reconcileThermalRegulation();
    jump(120);
    c.reconcileThermalRegulation(); // armed
    const stamp = c.thermalRegStamp;
    run(3 * 3600); // three hours, no read
    expect(c.thermalRegStamp).toBeGreaterThan(stamp); // a wake reconciled it
    expect(core(c)).toBeGreaterThan(THERMAL_DEFAULTS.SETPOINT_K); // and the day reached it
    expect(c.thermalWakeAtS).toBeGreaterThan(0); // and re-armed
  });

  it("⭐⭐ a whole-day gap is integrated for a body nobody plays, wake armed or not (cast-in-winter D8)", () => {
    const billed = hotDry();
    const absent = hotDry();
    for (const c of [billed, absent]) c.reconcileThermalRegulation();
    jump(120);
    for (const c of [billed, absent]) c.reconcileThermalRegulation();
    expect(billed.thermalWakeAtS).toBeGreaterThan(0);
    absent.setThermalWakeAtS(0); // a body stood up with no wake (a fresh load)
    const before = core(absent);

    jump(24 * 3600); // a day, nothing fired
    billed.reconcileThermalRegulation();
    absent.reconcileThermalRegulation();

    expect(core(billed)).toBeGreaterThan(before); // the day was billed
    expect(core(absent)).toBeGreaterThan(before); // so was this one: only a player is spared
  });

  // ⭐ Rule changed (sleep D14): this was "a player's body is never billed
  // for a gap — its absence is a logout". A logout is billed as a night at
  // the return now (`Avatar.wakeFromAbsence`); a connected body lives its gap.
  it("⭐ a connected player's body is billed its whole gap (sleep D14)", () => {
    const p = hotDry(() => new PlayerBody() as unknown as RegBody & PlayerBody);
    p.addInteractive({} as unknown as Interactive); // connected
    p.reconcileThermalRegulation();
    jump(120);
    p.reconcileThermalRegulation();
    const before = core(p);
    jump(24 * 3600);
    p.reconcileThermalRegulation();
    expect(core(p)).not.toBe(before);
  });

  it("⭐ linkdead disarms and does not re-arm — frozen until the reconnect's re-stamp", () => {
    const p = hotDry(() => new PlayerBody() as unknown as RegBody & PlayerBody);
    const session = {} as unknown as Interactive;
    p.addInteractive(session);
    p.reconcileThermalRegulation();
    jump(120);
    p.reconcileThermalRegulation();
    expect(p.thermalWakeAtS).toBeGreaterThan(0);

    p.removeInteractive(session); // linkdead
    jump(120);
    p.reconcileThermalRegulation();
    expect(p.thermalWakeAtS).toBe(0);
    const frozen = core(p);
    run(3 * 3600);
    expect(p.thermalWakeAtS).toBe(0);
    expect(core(p)).toBe(frozen); // the read projects nothing for a frozen body
  });
});

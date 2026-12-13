/**
 * MetabolicMixin in-session clock freeze — metabolism reads presence
 * only (no connection-layer work). Linkdead freezes the clock (the body
 * lingers in-world but doesn't tick); reconnect integrates only the
 * post-reconnect span (no "reconnect starving"); a far-past gap
 * (logout/relog, paused server) accrues nothing (the fairness override:
 * real-life absence never starves you). There is no away-recovery.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Creature } from "../../creature/Creature";
import { HasInteractiveMixin } from "../../connection/HasInteractive";
import type Interactive from "../../../platform/idea/Interactive";
import { Quantity } from "../../quantity";
import { WorldClockApi } from "../../../api/worldclock";
import "../../../platform/idea/registry/WorldClockRegistry";
import { makeStuff } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { Postures } from "../../slot/Postured";
import { standShippedConditions } from "../../vitals/__tests__/conditions";

class TestBody extends HasInteractiveMixin(Creature) {
  static _mixinName = "TestBody";
}

let clockS = 0;

function advance(b: TestBody, gameSec: number, chunkSec = 3000): void {
  let remaining = gameSec;
  while (remaining > 0) {
    const s = Math.min(chunkSec, remaining);
    clockS += s;
    b.getReserve("endurance"); // force the lazy reconcile
    remaining -= s;
  }
}

const Q = (n: number) => Quantity.of(n, "%");
const sat = (b: TestBody) => b.getReserve("satiation")!.current.rawValue();
const end = (b: TestBody) => b.getReserve("endurance")!.current.rawValue();
const connect = (b: TestBody) =>
  b.addInteractive({} as unknown as Interactive);

describe("MetabolicMixin clock freeze — presence", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it("freezes the clock while linkdead (no drain from absence)", () => {
    const b = makeStuff(() => new TestBody()); // no interactive ⇒ linkdead
    expect(b.isLinkdead()).toBe(true);
    sat(b); // seed
    advance(b, 12000); // 200 game-min away
    expect(sat(b)).toBeCloseTo(100, 1); // no drain — clock frozen
  });

  it("on reconnect, integrates only post-reconnect time", () => {
    const b = makeStuff(() => new TestBody());
    sat(b); // seed (linkdead)
    advance(b, 12000); // a long linkdead absence — frozen
    expect(sat(b)).toBeCloseTo(100, 1);

    connect(b);
    advance(b, 600); // 10 game-min of present play
    const drop = 100 - sat(b);
    // Only the 10 post-reconnect minutes drained (~0.055%/min), not the
    // 200 absent minutes (~11).
    expect(drop).toBeGreaterThan(0);
    expect(drop).toBeLessThan(1);
  });

  // ⭐ Rule changed (sleep D14): this was "a far-past gap (logout/relog)
  // accrues nothing" — the guard that dropped a present player's long gap.
  // A logout is billed as a night at the return now (`Avatar.wakeFromAbsence`,
  // bounded, with a floor); a body that is PRESENT across a long gap lived it.
  it("a far-past gap on a present body accrues the whole gap (sleep D14)", async () => {
    // A gap this long empties the hydration bar (one-clock W3), so the
    // thirst condition it spawns must be resident.
    await standShippedConditions();
    const b = makeStuff(() => new TestBody());
    connect(b); // present
    sat(b); // seed
    clockS += 50000; // ~13.9 game-hours
    expect(sat(b)).toBeLessThan(100);
  });

  it("no away-recovery: a linkdead body at rest does not rebuild endurance", () => {
    const b = makeStuff(() => new TestBody());
    b.setPosture(Postures.Lie);
    b.adjustReserve("endurance", Q(-50)); // 50
    expect(b.isLinkdead()).toBe(true);
    end(b); // seed
    advance(b, 6000); // 100 game-min "asleep" (logged out / linkdead)
    expect(end(b)).toBeCloseTo(50, 1); // no recovery while absent
  });
});

describe("introduceToxin brings the body current first (pain drive finding)", () => {
  beforeEach(async () => {
    await standShippedConditions(); // analgesia's clearance is its row's
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => WorldClockApi._resetForTesting());

  it("an injected dose after a quiet hour is not cleared by that hour", () => {
    const b = makeStuff(() => new TestBody());
    connect(b);
    sat(b); // stamp the clock
    clockS += 3600; // an hour nobody read
    b.introduceToxin("analgesia", 2);
    sat(b); // the next read
    expect(b.toxinBurdens["analgesia"] ?? 0).toBeGreaterThan(1.9);
  });

  it("…and the condition is there at once, before anything else reconciles", () => {
    const b = makeStuff(() => new TestBody());
    connect(b);
    sat(b);
    b.introduceToxin("analgesia", 2);
    expect(
      b.conditions.some((c) => c.kind === "affliction" && c.templatePath.endsWith("/analgesia")),
    ).toBe(true);
  });
});

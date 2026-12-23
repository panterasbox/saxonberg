/**
 * `Mobile.teleport`'s two options (eternal-city D7, D10):
 *   - `hauling: "carry"` takes a hitched cart along, hitch standing; the
 *     default still severs, and says so;
 *   - `cause` words each side's line for the rooms (alpha-places W9 — the
 *     mover reads no line saying they moved), and a carried cart is said
 *     in it.
 *
 * And `Mobile.traverse`'s carried crossing (#301, sweep-1 review): a body
 * something else carries through a way says nothing (a rider, in its
 * mount's line) unless the carrier gives its own words (`cause`, `by`).
 * A teleport has no way — it is a jump to a place, never "through" an exit.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { buildAllModes } from "../../locomotion/__tests__/test-helpers";
import { MobileMixin } from "../Mobile";
import { ContainableMixin } from "../Containable";
import { SensorMixin } from "../../message/Sensor";
import { NamedMixin } from "../../description/Named";
import { HaulerMixin } from "../../slot/Hauler";
import { Idea } from "../../stuff/Idea";
import CartesianZone from "../../../platform/idea/zone/CartesianZone";
import Location from "../../place/Location";
import { StuffApi } from "../../../api/stuff";
import Exit from "../../boundary/Exit";
import { ContainmentApi } from "../../../api/containment";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { makeStuff } from "../../security/__tests__/test-setup";
import { cart } from "../../slot/__tests__/haulage-fixtures";
import { ExecutionContextApi } from "../../../api/execution-context";
import { CombatLogic } from "../../../platform/idea/api/CombatLogic";

/** The bare crossing is a participant contract: a throw is the fight's (CombatLogic). */
function asThrower<T>(fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.run(null, CombatLogic, "throw", undefined, fn);
}

class Hauler extends HaulerMixin(MobileMixin(SensorMixin(NamedMixin(ContainableMixin(Idea))))) {
  static _mixinName = "TeleportHauler";
  received: unknown[] = [];
  protected override handleMessage(msg: unknown): void {
    this.received.push(msg);
  }
}
class Watcher extends NamedMixin(SensorMixin(ContainableMixin(Idea))) {
  static _mixinName = "TeleportWatcher";
  received: unknown[] = [];
  protected override handleMessage(msg: unknown): void {
    this.received.push(msg);
  }
}

function tworoom(): { locA: Location; locB: Location } {
  const zone = makeStuff(() => new CartesianZone());
  const locA = makeStuff(() => new Location());
  const locB = makeStuff(() => new Location());
  zone.addLocation(locA, 0, 0, 0);
  zone.addLocation(locB, 5, 5, 0);
  return { locA, locB };
}

describe("Mobile.teleport — hauling and the cause's words", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    buildAllModes();
  });
  afterEach(() => StuffApi.clearAll());

  it('hauling: "carry" brings the hitched cart along, still hitched', () => {
    const { locA, locB } = tworoom();
    const mover = makeStuff(() => new Hauler());
    mover.setName("Sasha");
    ContainmentApi.move(mover, locA);
    const c = cart();
    ContainmentApi.move(c, locA);
    mover.hitch(c);

    mover.teleport(locB, { hauling: "carry" });

    expect(mover.getContainer()).toBe(locB);
    expect(c.getContainer()).toBe(locB);
    expect(mover.getHauledCart()).toBe(c);
    expect(JSON.stringify(mover.received)).not.toContain("slip free");
  });

  it("the default still severs the hitch, and says so", () => {
    const { locA, locB } = tworoom();
    const mover = makeStuff(() => new Hauler());
    mover.setName("Sasha");
    ContainmentApi.move(mover, locA);
    const c = cart();
    ContainmentApi.move(c, locA);
    mover.hitch(c);

    mover.teleport(locB);

    expect(c.getContainer()).toBe(locA);
    expect(mover.isHitched()).toBe(false);
    expect(JSON.stringify(mover.received)).toContain("slip free");
  });

  it("the cause words both rooms' lines, the carried cart is in them, and the mover reads none", () => {
    const { locA, locB } = tworoom();
    const mover = makeStuff(() => new Hauler());
    mover.setName("Sasha");
    ContainmentApi.move(mover, locA);
    const c = cart();
    ContainmentApi.move(c, locA);
    mover.hitch(c);
    const left = makeStuff(() => new Watcher());
    ContainmentApi.move(left, locA);
    const there = makeStuff(() => new Watcher());
    ContainmentApi.move(there, locB);

    mover.teleport(locB, {
      hauling: "carry",
      cause: { out: "{{ mover }} pulls the lever{{ with }}.", in: "{{ mover }} is standing beside it{{ with }}." },
    });

    expect(mover.received.length).toBe(0);
    expect(JSON.stringify(left.received)).toMatch(/pulls the lever, with /);
    expect(JSON.stringify(there.received)).toMatch(/is standing beside it, with /);
  });
});

describe("Mobile.traverse — a carried crossing in its carrier's words", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    buildAllModes();
  });
  afterEach(() => StuffApi.clearAll());

  async function joined(): Promise<{ locA: Location; locB: Location; exit: Exit }> {
    const zone = makeStuff(() => new CartesianZone());
    const locA = makeStuff(() => new Location());
    const locB = makeStuff(() => new Location());
    zone.addLocation(locA, 0, 0, 0);
    zone.addLocation(locB, 0, 1, 0);
    const exit = makeStuff(() => new Exit({ direction: "south", source: locA, destination: locB }));
    await locA.addExit(exit);
    return { locA, locB, exit };
  }

  function cast(locA: Location, locB: Location) {
    const mover = makeStuff(() => new Hauler());
    mover.setName("Sasha");
    ContainmentApi.move(mover, locA);
    const thrower = makeStuff(() => new Hauler());
    thrower.setName("Bruno");
    ContainmentApi.move(thrower, locA);
    const left = makeStuff(() => new Watcher());
    ContainmentApi.move(left, locA);
    const there = makeStuff(() => new Watcher());
    ContainmentApi.move(there, locB);
    return { mover, thrower, left, there };
  }

  const plain = (w: Watcher) => JSON.stringify(w.received).replace(/<[^>]*>/g, "");

  it("⭐ with a cause, both rooms read the carrier's words, and `{{ by }}` names who sent them", async () => {
    const { locA, locB, exit } = await joined();
    const { mover, thrower, left, there } = cast(locA, locB);

    const went = await asThrower(() => mover.traverse(exit, "walk", {
      by: thrower,
      cause: { out: "{{ by }} hurls {{ mover }} out.", in: "{{ mover }} comes sprawling in." },
    }));

    expect(went.ok).toBe(true);
    expect(mover.getContainer()).toBe(locB);
    expect(plain(left)).toMatch(/Bruno hurls Sasha out\./);
    expect(plain(there)).toMatch(/Sasha comes sprawling in\./);
  });

  it("`silent` says nothing — a rider is said in its mount's line", async () => {
    const { locA, locB, exit } = await joined();
    const { mover, left, there } = cast(locA, locB);

    const went = await asThrower(() => mover.traverse(exit, "walk", { silent: true }));

    expect(went.ok).toBe(true);
    expect(mover.getContainer()).toBe(locB);
    expect(plain(left)).not.toMatch(/Sasha/);
    expect(plain(there)).not.toMatch(/Sasha/);
  });

  it("the way's own say still holds: a blocked way refuses the carried body, and it stays", async () => {
    const { locA, locB, exit } = await joined();
    const { mover } = cast(locA, locB);
    exit.setBlocked(true);

    const went = await asThrower(() => mover.traverse(exit, "walk", {
      cause: { out: "{{ mover }} goes.", in: "{{ mover }} comes." },
    }));

    expect(went.ok).toBe(false);
    expect(mover.getContainer()).toBe(locA);
  });
});

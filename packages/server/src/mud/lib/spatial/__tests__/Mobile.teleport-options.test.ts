/**
 * `Mobile.teleport`'s two options (eternal-city D7, D10):
 *   - `hauling: "carry"` takes a hitched cart along, hitch standing; the
 *     default still severs, and says so;
 *   - `cause` words each side's line for the rooms (alpha-places W9 — the
 *     mover reads no line saying they moved), and a carried cart is said
 *     in it.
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
import { ContainmentApi } from "../../../api/containment";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { makeStuff } from "../../security/__tests__/test-setup";
import { cart } from "../../slot/__tests__/haulage-fixtures";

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

  it("⭐ `by` reaches the cause's words — a body thrown by somebody else (the bum-rush, #301)", () => {
    const { locA, locB } = tworoom();
    const mover = makeStuff(() => new Hauler());
    mover.setName("Sasha");
    ContainmentApi.move(mover, locA);
    const thrower = makeStuff(() => new Hauler());
    thrower.setName("Bruno");
    ContainmentApi.move(thrower, locA);
    const left = makeStuff(() => new Watcher());
    ContainmentApi.move(left, locA);

    mover.teleport(locB, { by: thrower, cause: { out: "{{ by }} hurls {{ mover }} out." } });

    expect(mover.getContainer()).toBe(locB);
    expect(JSON.stringify(left.received).replace(/<[^>]*>/g, '')).toMatch(/Bruno hurls Sasha out\./);
  });
});

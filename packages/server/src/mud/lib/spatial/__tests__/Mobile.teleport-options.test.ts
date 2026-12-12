/**
 * `Mobile.teleport`'s two options (eternal-city D7, D10):
 *   - `hauling: "carry"` takes a hitched cart along, hitch standing; the
 *     default still severs, and says so;
 *   - `narration` replaces a side's lines per audience, `null` silencing one.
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
import { Mml } from "../../../api/mml";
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

describe("Mobile.teleport — hauling and narration", () => {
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

  it("narration replaces the lines it names and silences a null", () => {
    const { locA, locB } = tworoom();
    const mover = makeStuff(() => new Hauler());
    mover.setName("Sasha");
    ContainmentApi.move(mover, locA);
    const left = makeStuff(() => new Watcher());
    ContainmentApi.move(left, locA);
    const there = makeStuff(() => new Watcher());
    ContainmentApi.move(there, locB);

    mover.teleport(locB, {
      narration: {
        out: { self: Mml.text("The console chimes."), peers: Mml.text("She pulls the lever.") },
        in: { self: null, peers: Mml.text("She is standing beside it.") },
      },
    });

    const self = JSON.stringify(mover.received);
    expect(self).toContain("The console chimes.");
    expect(self.match(/act\.move/g)?.length).toBe(1);
    expect(JSON.stringify(left.received)).toContain("She pulls the lever.");
    expect(JSON.stringify(there.received)).toContain("She is standing beside it.");
  });
});

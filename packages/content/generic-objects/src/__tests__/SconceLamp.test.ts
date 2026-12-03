/**
 * SconceLamp — the one class the furnishings line needed: a light that
 * goes on a WALL.
 *
 * Two facts, and they are the whole class. It is an `Adornment` (so it
 * lives in a room's fixture map, and the not-portable invariant refuses
 * to have it in a container's contents while it hangs there), and its
 * flux is coupled to its switch (dark off the shelf, lit when switched
 * on) — `ColdLight`'s rule, which it shares since thing-rows W5
 * (`SconceLamp` = `Adornment(ColdLight)`; it was a copy).
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach } from "vitest";
import SconceLamp from "../thing/SconceLamp";
import ColdLight from "@saxonberg/server/mud/platform/thing/ColdLight";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { Quantity } from "@saxonberg/server/mud/lib/quantity";
import Place from "@saxonberg/server/mud/lib/stuff/Place";
import { makeStuff } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Adornable } from "@saxonberg/server/mud/lib/boundary/Adornable";
import type { Adornment } from "@saxonberg/server/mud/lib/boundary/Adornment";
import type { Containable } from "@saxonberg/server/mud/lib/spatial/Containable";

function lamp(): SconceLamp {
  const s = makeStuff(() => new SconceLamp());
  s.setEmittedFlux(Quantity.of(160, "lumen"));
  return s;
}

describe("SconceLamp", () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  it("⭐ is a cold light you hang — and claims no slot, so `wear` refuses it", () => {
    const s = lamp();
    expect(s).toBeInstanceOf(ColdLight);
    // ColdLight is Wearable; the shipped wear gate refuses a thing that
    // claims no slot on the body (`no-slots`), and a sconce claims none.
    expect(MixinApi.isWearable(s as unknown as Stuff)).toBe(true);
    expect(Object.keys(s.getSlotClaims())).toHaveLength(0);
    expect(s.getSlotClaim("/stuff/idea/bodyplan/humanoid")).toEqual([]);
  });

  it("is dark off the shelf and lights when switched on", () => {
    const s = lamp();
    expect(s.isOn()).toBe(false);
    expect(s.getEmittedFlux().rawValue()).toBe(0);
    s.switchOn();
    expect(s.getEmittedFlux().rawValue()).toBeGreaterThan(0);
    s.switchOff();
    expect(s.getEmittedFlux().rawValue()).toBe(0);
  });

  it("hangs on a room's fixture map, and refuses to be in its contents while it does", () => {
    const s = lamp();
    const room = makeStuff(() => new Place());
    const host = room as unknown as Stuff & Adornable;

    expect(MixinApi.isAdornment(s as unknown as Stuff)).toBe(true);
    host.addFixture(s as unknown as Stuff & Adornment, "mounted:test");
    expect(host.getFixtures()).toHaveLength(1);
    expect(host.slotOfFixture(s as unknown as Stuff & Adornment)).toBe(
      "mounted:test",
    );
    expect(s.getMountSlot()).toBe("mounted:test");

    // The not-portable invariant: attached means attached.
    expect(() =>
      ContainmentApi.move(
        s as unknown as Stuff & Containable,
        room as unknown as never,
      ),
    ).toThrow();

    // Detached, it is ordinary carried inventory again.
    host.removeFixture(s as unknown as Stuff & Adornment);
    expect(s.getMountSlot()).toBeNull();
    ContainmentApi.move(
      s as unknown as Stuff & Containable,
      room as unknown as never,
    );
    expect(s.getContainer()).toBe(room);
  });
});

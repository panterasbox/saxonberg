/**
 * Step 1.9 — the surface-vs-contents sensory gate. `getSurfaceTemperature`
 * blends core↔ambient by the medium exposure, so a shut flask's exterior
 * reads ~ambient even though its contents scald (insulation observable as
 * the absence of exterior heat). Opening it collapses the barrier and the
 * surface reveals the heat. This is the fact of touch behind "measuring
 * requires unsealing" — and the band the `feel` burn hook gates on.
 *
 * ⭐ Only a flask is vacuum-insulated: a shut bottle of hot water feels
 * hot (thing-rows W1).
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Good from "../../stuff/Good";
import Material from "../../material/Material";
import { ThermalMixin } from "../Thermal";
import Flask from "../../../platform/thing/Flask";
import Package from "../../../platform/thing/Package";
import { Touch } from "../../perception/Touch";
import { Quantity } from "../../quantity";
import { StuffApi } from "../../../api/stuff";
import {
  makeStuff,
  makeStuffAtPath,
} from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";

class BareThermalThing extends ThermalMixin(Good) {
  static _mixinName = "BareThermalThing";
}

let matCounter = 0;
function glassMaterial(): Material {
  matCounter += 1;
  return makeStuffAtPath(() => {
    const m = new Material();
    m.setName(`glass-${matCounter}`);
    m.setSpecificHeat(Quantity.of(840, "J/(kg·K)"));
    m.setThermalConductivity(Quantity.of(1.0, "W/(m·K)"));
    return m;
  }, `/nature/idea/material/_senses/glass-${matCounter}`) as unknown as Material;
}

describe("ThermalMixin — surface-vs-contents (the sensory gate)", () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => {
    StuffApi.clearAll();
    matCounter = 0;
  });

  it("a shut flask's surface reads ~ambient though its contents scald", () => {
    const flask = makeStuff(() => {
      const f = new Flask();
      f.setMass(Quantity.of(0.5, "kg"));
      f.setMaterial(glassMaterial());
      f.setStampedTemperatureK(360); // scalding contents
      f.setLastAmbientK(295); // room
      return f;
    });
    // A flask defaults shut → vacuum barrier → surface ≈ ambient.
    expect(flask.isOpen()).toBe(false);
    const surface = flask.getSurfaceTemperature().rawValue();
    expect(surface).toBeLessThan(300); // not scalding to the touch
    expect(Touch.bandFor(surface)).not.toBe("scalding");
    // The contents themselves are still scalding.
    expect(Touch.bandFor(flask.getContentsTemperature().rawValue())).toBe(
      "scalding",
    );
  });

  it("opening the flask reveals the heat at the surface", () => {
    const flask = makeStuff(() => {
      const f = new Flask();
      f.setMass(Quantity.of(0.5, "kg"));
      f.setMaterial(glassMaterial());
      f.setStampedTemperatureK(360);
      f.setLastAmbientK(295);
      return f;
    });
    flask.setOpen(true); // barrier collapses to the air term
    const surface = flask.getSurfaceTemperature().rawValue();
    expect(surface).toBeGreaterThan(330); // now reads hot/scalding
  });

  it("⭐ a shut bottle's outside reads its contents: a cork is not a vacuum", () => {
    const bottle = makeStuff(() => {
      const b = new Package();
      b.setMass(Quantity.of(0.5, "kg"));
      b.setMaterial(glassMaterial());
      b.setStampedTemperatureK(360);
      b.setLastAmbientK(295);
      return b;
    });
    expect(bottle.isOpen()).toBe(false);
    const shut = bottle.getSurfaceTemperature().rawValue();
    expect(shut).toBeGreaterThan(330); // hot to the touch, corked or not
    bottle.setOpen(true);
    expect(bottle.getSurfaceTemperature().rawValue()).toBeCloseTo(shut, 6);
  });

  it("a bare hot object's surface reads close to its own core", () => {
    const mug = makeStuff(() => {
      const m = new BareThermalThing();
      m.setMass(Quantity.of(0.3, "kg"));
      m.setMaterial(glassMaterial());
      m.setStampedTemperatureK(330); // hot mug
      m.setLastAmbientK(295);
      return m;
    });
    const surface = mug.getSurfaceTemperature().rawValue();
    expect(surface).toBeGreaterThan(315); // bare → exterior ~ core
    expect(["warm", "hot"]).toContain(Touch.bandFor(surface));
  });
});

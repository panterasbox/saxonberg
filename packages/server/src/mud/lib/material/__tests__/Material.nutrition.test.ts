/**
 * Material — the Wave-2 nutrition shape: `toxicity` reshaped to
 * `{type, amount}[]` (the per-consumable dose; default-applier
 * round-trip like `composition`) and `nutrientAmounts` (the inspectable
 * profile). The label RENDER lives on `NutritionLabelMixin` (an opt-in
 * consumable affordance that rides the long-description augmenter seam),
 * NOT on `look` — so it shows only on things that carry a label and
 * only for an edible Material, viewer-blind.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Food from "../../../platform/idea/material/Food";
import Stone from "../../../platform/idea/material/Stone";
import Good from "../../stuff/Good";
import { NutritionLabelMixin } from "../../metabolism/NutritionLabel";
import { Stuff } from "../../stuff/Stuff";
import { MixinApi } from "../../../api/mixin";
import { Mixins } from "../../mixin";
import { StuffApi } from "../../../api/stuff";
import {
  makeStuff,
  makeStuffAtPath,
} from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { Quantity } from "../../quantity";

class LabelledThing extends NutritionLabelMixin(Good) {
  static _mixinName = "LabelledThing";
}

describe("Material — nutrition shape", () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it("toxicity round-trips as {type, amount}[]", () => {
    const m = makeStuff(() => new Food());
    m.setToxicity([{ type: "alcohol", amount: 14 }]);
    expect(m.getToxicity()).toEqual([{ type: "alcohol", amount: 14 }]);
  });

  it("setToxicity rejects malformed entries", () => {
    const m = makeStuff(() => new Food());
    expect(() =>
      m.setToxicity([{ type: "x", amount: -1 } as never]),
    ).toThrow(TypeError);
    expect(() => m.setToxicity([{ amount: 1 } as never])).toThrow(TypeError);
  });

  it("nutrientAmounts round-trips and rejects bad values", () => {
    const m = makeStuff(() => new Food());
    m.setNutrientAmounts({ carb: 20, sugar: 5 });
    expect(m.getNutrientAmounts()).toEqual({ carb: 20, sugar: 5 });
    expect(() => m.setNutrientAmounts({ carb: -3 })).toThrow(RangeError);
  });
});

describe("NutritionLabelMixin — the inspectable label", () => {
  let viewer: Stuff;

  function material(
    path: string,
    name: string,
    edible: boolean,
    nutrientAmounts: Record<string, number>,
    toxicity: { type: string; amount: number }[],
  ): Food | Stone {
    return makeStuffAtPath(() => {
      // Edible IS composing Edibility: a food carries the label's facts,
      // a stone has nowhere to put them.
      const m = edible ? new Food() : new Stone();
      m.setName(name);
      m.setKeywords([name]);
      m.setAppearance(`a ${name}`);
      if (MixinApi.hasEdibility(m)) m.setNutrientAmounts(nutrientAmounts);
      if (MixinApi.hasToxicity(m)) m.setToxicity(toxicity);
      return m;
    }, path) as unknown as Food | Stone;
  }

  function labelled(label: string, mat: Food | Stone): LabelledThing {
    return makeStuff(() => {
      const t = new LabelledThing();
      t.setShortDescription(label);
      t.setLongDescription(`It is ${label}.`);
      t.setMaterial(mat);
      // A kilogram, so the label prints the row's own per-kilogram figures.
      t.setMass(Quantity.of(1, "kg"));
      return t;
    });
  }

  beforeEach(() => {
    installV1QuantityMarshallers();
    viewer = makeStuff(() => new Good()) as unknown as Stuff;
  });
  afterEach(() => StuffApi.clearAll());

  it("composes the mixin / passes the predicate", () => {
    const t = labelled("a ration", material("/m/r", "ration", true, {}, []));
    expect(MixinApi.hasMixin(t, Mixins.NutritionLabel)).toBe(true);
  });

  it("appends the profile to the long description for an edible", () => {
    const apple = material(
      "/stuff/idea/material/food/apple",
      "apple",
      true,
      { carb: 20, sugar: 12 },
      [{ type: "cyanide", amount: 1 }],
    );
    const out = labelled("an apple", apple).getMarkupLong(viewer);
    expect(out).toContain("Nutrition:");
    expect(out).toContain("carb 20mg");
    expect(out).toContain("Contains:");
    expect(out).toContain("cyanide 1mg");
  });

  it("omits the profile for a non-edible material", () => {
    const granite = material(
      "/stuff/idea/material/element/granite",
      "granite",
      false,
      {},
      [],
    );
    const out = labelled("a chunk", granite).getMarkupLong(viewer);
    expect(out).not.toContain("Nutrition:");
    expect(out).not.toContain("Contains:");
  });

  it("a plain (un-labelled) Thing shows no profile even when edible", () => {
    const apple = material(
      "/stuff/idea/material/food/apple2",
      "apple",
      true,
      { carb: 20 },
      [],
    );
    const plain = makeStuff(() => {
      const t = new Good();
      t.setShortDescription("an apple");
      t.setLongDescription("It is an apple.");
      t.setMaterial(apple);
      return t;
    });
    expect(plain.getMarkupLong(viewer)).not.toContain("Nutrition:");
  });
});

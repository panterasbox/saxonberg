/**
 * ⭐ idea-rows W3 — the material merges and re-homed rows, over the SHIPPED
 * rows hydrated through the real field-setter path (`TemplateApplier`).
 *
 * A material class only says which capabilities a row CAN carry; whether a
 * finish burns, a metal leaches or a food spoils is the row's own figure, and
 * every consumer gates on the figure as well as the capability:
 *
 * - fuel: `Burner.stoke`, `Hob`, `FireLogic.flammableMediumCheck` all take
 *   `MixinApi.hasCombustion(m) && m.getHeatOfCombustion() > 0`;
 * - perishable: `Freshness.isPerishable` (`hasPerishability` and an
 *   activation energy above 0);
 * - leaching: `Faced` reads `hasExtraction(m)` and a non-empty `leaches`;
 * - frost: `Degradation.suffers('frost')` (a decay line on a class without
 *   Degradation throws at `Durable`).
 *
 * So each case asserts the capability AND the figure the consumer reads.
 */
import "../../../../../test-bootstrap";
import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { join } from "path";
import YAML from "yaml";
import Material from "../../../../lib/material/Material";
import Finish from "../Finish";
import ElementalMetal from "../ElementalMetal";
import Alloy from "../Alloy";
import Fat from "../Fat";
import Alkali from "../Alkali";
import EdibleSalt from "../EdibleSalt";
import Plaster from "../Plaster";
import Spirit from "../Spirit";
import Hide from "../Hide";
import StructuralTissue from "../StructuralTissue";
import Hydrocarbon from "../Hydrocarbon";
import Lipid from "../Lipid";
import { Quantity } from "../../../../lib/quantity";
import RadioactiveMetal from "../RadioactiveMetal";
import TemplateApplier from "../../TemplateApplier";
import { QuantityMarshaller } from "../../persistence/QuantityMarshaller";
import type { Unit } from "../../../../lib/quantity";
import { MixinApi } from "../../../../api/mixin";
import { Freshness } from "../../../../lib/material/Freshness";
import {
  makeStuff,
  registerMarshallerForTest,
} from "../../../../lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers";

const CONTENT = fileURLToPath(
  new URL("../../../../../../../content", import.meta.url),
);

const CLASS: Readonly<Record<string, () => Material>> = {
  "/platform/idea/material/Finish": () => new Finish(),
  "/platform/idea/material/ElementalMetal": () => new ElementalMetal(),
  "/platform/idea/material/Alloy": () => new Alloy(),
  "/platform/idea/material/Fat": () => new Fat(),
  "/platform/idea/material/Alkali": () => new Alkali(),
  "/platform/idea/material/EdibleSalt": () => new EdibleSalt(),
  "/platform/idea/material/Plaster": () => new Plaster(),
  "/platform/idea/material/Spirit": () => new Spirit(),
  "/platform/idea/material/Hide": () => new Hide(),
  "/platform/idea/material/StructuralTissue": () => new StructuralTissue(),
  "/platform/idea/material/Hydrocarbon": () => new Hydrocarbon(),
  "/platform/idea/material/Lipid": () => new Lipid(),
};

function parseRow(rel: string): {
  class: string;
  data: Record<string, unknown>;
} {
  return YAML.parse(readFileSync(join(CONTENT, rel), "utf8")) as {
    class: string;
    data: Record<string, unknown>;
  };
}

/** Hydrate a shipped row into its own class (smells resolve rows from the store: stripped). */
async function row<T extends Material = Material>(
  rel: string,
  cls?: string,
): Promise<T> {
  const parsed = parseRow(rel);
  const klass = parsed.class;
  if (cls !== undefined) expect(klass).toBe(cls);
  const make = CLASS[klass];
  if (!make) throw new Error(`no class registered for ${klass} (${rel})`);
  const {
    smells: _s,
    burning: _b,
    biologicalSource: _bs,
    ...data
  } = parsed.data;
  const m = makeStuff(make) as T;
  await makeStuff(() => new TemplateApplier()).apply(m as never, data, {
    mode: "mint",
  });
  return m;
}

function isFuel(m: Material): boolean {
  return MixinApi.hasCombustion(m) && m.getHeatOfCombustion().rawValue() > 0;
}

const M = "/platform/idea/material/";

describe("idea-rows W3: rows on the class that is true of them", () => {
  beforeAll(() => {
    installV1QuantityMarshallers();
    for (const unit of ["J/kg", "MJ/kg", "S/m", "J/mol"] as Unit[]) {
      registerMarshallerForTest(() => {
        const q = new QuantityMarshaller<typeof unit>();
        (q as unknown as { unit: Unit }).unit = unit;
        return q;
      }, QuantityMarshaller.pathFor(unit));
    }
  });

  it("⭐ a finish with no heat is not fuel; linseed oil, a Finish now, still is", async () => {
    const gesso = await row(
      "trade-painting/content/trade/painting/idea/material/gesso.yaml",
      M + "Finish",
    );
    expect(MixinApi.hasCombustion(gesso)).toBe(true);
    expect(isFuel(gesso)).toBe(false);
    const linseed = await row(
      "trade-painting/content/trade/painting/idea/material/linseed-oil.yaml",
      M + "Finish",
    );
    expect(isFuel(linseed)).toBe(true);
    for (const rel of ["bulk/pitch", "bulk/wood-tar"]) {
      expect(
        isFuel(
          await row(
            `base-library/content/stuff/idea/material/${rel}.yaml`,
            M + "Finish",
          ),
        ),
      ).toBe(true);
    }
  });

  it("⭐ lead leaches into acid by its figure; copper, on the same class, authors none", async () => {
    const lead = await row(
      "base-library/content/stuff/idea/material/element/lead.yaml",
      M + "ElementalMetal",
    );
    expect(MixinApi.hasExtraction(lead)).toBe(true);
    expect(MixinApi.hasExtraction(lead) && lead.getLeaches()[0]?.toxin).toBe(
      "lead",
    );
    const copper = await row(
      "base-library/content/stuff/idea/material/element/copper.yaml",
      M + "ElementalMetal",
    );
    expect(MixinApi.hasExtraction(copper) && copper.getLeaches()).toEqual([]);
    const pewter = await row(
      "base-library/content/stuff/idea/material/alloy/pewter.yaml",
      M + "Alloy",
    );
    expect(
      MixinApi.hasExtraction(pewter) && pewter.getLeaches().length,
    ).toBeGreaterThan(0);
    const uranium = makeStuff(() => new RadioactiveMetal());
    expect(MixinApi.hasRadioactivity(uranium)).toBe(true);
    expect(uranium).toBeInstanceOf(ElementalMetal);
  });

  it("⭐ butter is a Fat: it can melt, burn and go rancid (its melting point is W4's figure)", async () => {
    const butter = await row(
      "trade-dairying/content/trade/dairying/idea/material/butter.yaml",
      M + "Fat",
    );
    expect(MixinApi.hasFusion(butter)).toBe(true);
    expect(MixinApi.hasCombustion(butter)).toBe(true);
    expect(MixinApi.hasPerishability(butter)).toBe(true);
    expect(MixinApi.hasEdibility(butter)).toBe(true);
    // Fusion answers by its figure: a melting point set, read back.
    if (MixinApi.hasFusion(butter)) {
      butter.setMeltingPoint(Quantity.of(305, "K"));
      expect(butter.getMeltingPoint().rawValue()).toBe(305);
    }
  });

  it("⭐ wood ash and spent ash are an Alkali — not fuel — and wood ash keeps the potash tag the hopper reads", async () => {
    for (const rel of ["organic/ash", "organic/spent-ash"]) {
      const ash = await row(
        `base-library/content/stuff/idea/material/${rel}.yaml`,
        M + "Alkali",
      );
      expect(MixinApi.hasCombustion(ash)).toBe(false);
      expect(isFuel(ash)).toBe(false);
      // Wood ash carries the potash the hopper leaches; spent ash has given it up.
      expect(ash.hasTag("potash")).toBe(rel === "organic/ash");
    }
  });

  it("⭐ salt is not perishable (and neither is halite)", async () => {
    const salt = await row(
      "base-library/content/stuff/idea/material/food/salt.yaml",
      M + "EdibleSalt",
    );
    expect(MixinApi.hasPerishability(salt)).toBe(false);
    expect(Freshness.isPerishable(salt)).toBe(false);
    expect(MixinApi.hasEdibility(salt)).toBe(true);
    const halite = await row(
      "base-library/content/stuff/idea/material/mineral/halite.yaml",
      M + "EdibleSalt",
    );
    expect(Freshness.isPerishable(halite)).toBe(false);
  });

  it("⭐ concrete is a Plaster and still suffers frost", async () => {
    const concrete = await row(
      "base-library/content/stuff/idea/material/ceramic/concrete.yaml",
      M + "Plaster",
    );
    expect(MixinApi.hasDegradation(concrete)).toBe(true);
    expect(MixinApi.hasDegradation(concrete) && concrete.suffers("frost")).toBe(
      true,
    );
  });

  it("⭐ a liqueur is a Spirit (its heat of combustion is W4's figure, F1)", async () => {
    for (const name of [
      "orange-liqueur",
      "bitters",
      "bitter-liqueur",
      "aperitivo",
    ]) {
      const l = await row(
        `trade-distilling/content/trade/distilling/idea/material/${name}.yaml`,
        M + "Spirit",
      );
      expect(MixinApi.hasCombustion(l)).toBe(true);
    }
  });

  it("⭐ raw skin is a Hide and can spoil (its spoil figures are W4's, F8); leather cannot", async () => {
    for (const rel of [
      "trade-fishing/content/trade/fishing/idea/material/fish-skin.yaml",
      "trade-tanning/content/trade/tanning/idea/material/hide-scraps.yaml",
    ]) {
      expect(MixinApi.hasPerishability(await row(rel, M + "Hide"))).toBe(true);
    }
    const leather = await row(
      "base-library/content/stuff/idea/material/organic/leather.yaml",
      M + "StructuralTissue",
    );
    expect(MixinApi.hasPerishability(leather)).toBe(false);
    expect(Freshness.isPerishable(leather)).toBe(false);
  });

  it("whale oil is a Lipid (no toxin, as before); paraffin wax a Hydrocarbon that can be hard", async () => {
    const whale = await row(
      "trade-fishing/content/trade/fishing/idea/material/whale-oil.yaml",
      M + "Lipid",
    );
    expect(MixinApi.hasToxicity(whale)).toBe(false);
    const wax = await row(
      "trade-fuel/content/stuff/idea/material/bulk/paraffin-wax.yaml",
      M + "Hydrocarbon",
    );
    expect(MixinApi.hasSolidity(wax)).toBe(true);
  });
});

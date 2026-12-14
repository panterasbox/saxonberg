/**
 * ⭐⭐ The glass batch is MIXED, then FIRED — and neither is a recipe
 * (ceramics W0: R1 combining is one rule, M1 firing is one rule).
 *
 * The three retired rows (`glass-batch`, `glass-batch-amber`,
 * `remelt-cullet`) are replaced by: a batch pot (a kernel `CompoundingVessel`
 * row) that folds what is put in it by mass — so the batch's iron IS its
 * sand's iron, and charcoal in the pot is amber — and a batch MATERIAL
 * whose heat transition melts it to glass, keeping 72 % of its mass and
 * everything dissolved in it. Remelting a bottle is phase change, pinned in
 * the server's `Thermal.pool-composition` test.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { parse } from "yaml";
import Glass from "@saxonberg/server/mud/platform/idea/material/Glass";
import SolidFuel from "@saxonberg/server/mud/platform/idea/material/SolidFuel";
import Stone from "@saxonberg/server/mud/platform/idea/material/Stone";
import Material from "@saxonberg/server/mud/lib/material/Material";
import CompoundingVessel from "@saxonberg/server/mud/platform/thing/CompoundingVessel";
import Oven from "@saxonberg/server/mud/platform/thing/Oven";
import Good from "@saxonberg/server/mud/lib/stuff/Good";
import Place from "@saxonberg/server/mud/lib/stuff/Place";
import { KineticChange, type KineticSpec } from "@saxonberg/server/mud/lib/material/Kinetics";
import type { Burner } from "@saxonberg/server/mud/lib/fire/Burner";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import { chargeHot } from "@saxonberg/server/mud/lib/fire/__tests__/burner-fuel";
import { Quantity } from "@saxonberg/server/mud/lib/quantity";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { WorldClockApi } from "@saxonberg/server/mud/api/worldclock";
import { CraftingApi } from "@saxonberg/server/mud/api/crafting";
import "@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry";
import {
  makeStuff,
  makeStuffAtPath,
} from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers";
import Melt from "../thing/Melt";
import Sand from "../thing/Sand";

const here = dirname(fileURLToPath(import.meta.url));
const thingDir = join(here, "..", "..", "content", "trade", "glass", "thing");
const materialDir = join(here, "..", "..", "content", "trade", "glass", "idea", "material");
function row(dir: string, file: string): { class: string; data: Record<string, unknown> } {
  return parse(readFileSync(join(dir, file), "utf8"));
}

const IRON = "/stuff/idea/material/element/iron";
const CARBON = "/stuff/idea/material/element/carbon";

let seq = 0;
function mat<K extends Material = Material>(
  name: string,
  setup: (m: K) => void = () => undefined,
  make: () => K = () => new Material() as K,
): Material {
  seq += 1;
  return makeStuffAtPath(() => {
    const m = make();
    m.setName(name);
    m.setSpecificHeat(Quantity.of(840, "J/(kg·K)"));
    m.setThermalConductivity(Quantity.of(1, "W/(m·K)"));
    m.setDensity(Quantity.of(2000, "kg/m³"));
    setup(m);
    return m;
  }, `/stuff/idea/material/_test/batch-${name}-${seq}`) as unknown as Material;
}

class Lump extends Good {}

function piece<T extends Good>(make: () => T, m: Material, kg: number): T {
  const p = makeStuff(make);
  p.setMass(Quantity.of(kg, "kg"));
  p.setMaterial(m);
  return p;
}

describe("the shipped rows", () => {
  it("the batch material melts to glass by its own transition, keeping 72 %", () => {
    const r = row(materialDir, "batch.yaml");
    const specs = r.data["kinetics"] as KineticSpec[];
    expect(specs).toHaveLength(1);
    const t = new KineticChange(specs[0]!);
    expect(t.getMassRetained()).toBeCloseTo(0.72, 6);
    expect(t.getReferenceK()).toBe(1400);
    expect(t.getDiscipline()).toBe("glasswork");
    expect(t.getLadder().at(-1)?.becomes).toBe("/stuff/idea/material/glass/glass");
    // ⚠ A batch does not melt as a batch — it becomes glass, and glass melts.
    expect(r.data["meltingPoint"]).toBeUndefined();
  });

  it("the batch pot is a mixing vessel naming the batch rows; no recipe survives", () => {
    const pot = row(thingDir, "batch-pot.yaml");
    expect(pot.class).toBe("/platform/thing/CompoundingVessel");
    expect(pot.data["productMaterial"]).toBe("/trade/glass/idea/material/batch");
    expect(pot.data["productTemplate"]).toBe("/trade/glass/thing/batch");
    const batch = row(thingDir, "batch.yaml");
    expect(batch.class).toBe("/trade/glass/thing/Melt");
    expect(batch.data["makeup"]).toBeUndefined(); // computed, never authored
  });
});

describe("mix, then fire", () => {
  let clockS = 0;
  let glass: Material;
  let batchM: Material;
  let sandM: Material;
  let ashM: Material;
  let limeM: Material;
  let charcoalM: Material;

  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 12_000;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
    glass = mat<Glass>(
      "glass",
      (m) => {
        m.setTags(["glass"]);
        m.setMeltingPoint(Quantity.of(1300, "K"));
      },
      () => new Glass(),
    );
    batchM = mat<Stone>(
      "glass batch",
      (m) =>
        m.setKinetics([
          {
            key: "melt",
            rate: { referenceK: 1400, zK: 60, fullDoseS: 3600 },
            massRetained: 0.72,
            discipline: "glasswork",
            ladder: [{ atDegree: 1, becomes: glass.getTemplatePath()! }],
          },
        ]),
      () => new Stone(),
    );
    sandM = mat("sand");
    ashM = mat("ash");
    limeM = mat("quicklime");
    charcoalM = mat<SolidFuel>(
      "charcoal",
      (m) => m.setComposition([{ materialPath: CARBON, fraction: 0.9 }]),
      () => new SolidFuel(),
    );
    vi.spyOn(StuffApi, "clone").mockImplementation((async () => makeStuff(() => new Melt())) as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  function pot(): CompoundingVessel {
    const v = makeStuff(() => new CompoundingVessel());
    (v as unknown as { productMaterial: string }).productMaterial = batchM.getTemplatePath()!;
    (v as unknown as { productTemplate: string }).productTemplate = "/trade/glass/thing/batch";
    return v;
  }

  function sandOf(ironFraction: number, kg = 4): Sand {
    const s = piece(() => new Sand(), sandM, kg);
    s.setMakeup([{ materialPath: IRON, fraction: ironFraction }]);
    return s;
  }

  async function charge(v: CompoundingVessel, extras: Stuff[] = []): Promise<Melt> {
    for (const p of [sandOf(0.004), sandOf(0.004), piece(() => new Lump(), ashM, 4), piece(() => new Lump(), limeM, 4), ...extras]) {
      ContainmentApi.move(p as never, v as never);
    }
    const out = await CraftingApi.mintFromBuild({ charge: v });
    expect(out.ok).toBe(true);
    const product = (out as { output: Stuff }).output as Melt;
    expect(product).toBeInstanceOf(Melt);
    return product;
  }

  it("⭐ the pot's batch carries its SAND's iron, by mass — nothing authored it", async () => {
    const batch = await charge(pot());
    expect(batch.getMaterial()?.getTemplatePath()).toBe(batchM.getTemplatePath());
    expect(batch.getMass().rawValue()).toBeCloseTo(16, 6);
    // 8 kg of sand at 0.4 % iron in 16 kg of batch → 0.2 %.
    expect(batch.fractionOf(IRON)).toBeCloseTo(0.002, 6);
  });

  it("charcoal in the pot is the amber batch — carbon by mass", async () => {
    const batch = await charge(pot(), [piece(() => new Lump(), charcoalM, 1)]);
    expect(batch.fractionOf(CARBON)).toBeCloseTo((0.9 * 1) / 17, 6);
    expect(batch.fractionOf(CARBON) * 100).toBeGreaterThan(0.1); // Tinted's amber edge
  });

  it("fired above the liquidus, the same piece becomes glass — 72 % of it, iron and all", async () => {
    const batch = await charge(pot());
    const room = makeStuff(() => new Place());
    const kiln = makeStuff(() => new Oven());
    chargeHot(kiln as unknown as Stuff & Burner, 400);
    kiln.setBurnTemperatureK(1500);
    await ContainmentApi.move(kiln, room as never);
    if (!kiln.isLit()) kiln.ignite();
    await ContainmentApi.move(batch as never, kiln as never);
    await batch.restamp();
    batch.reconcileThermal();
    clockS += 6 * 3600;
    batch.getTemperature();
    expect(batch.isDestroyed()).toBe(false);
    expect(batch.getMaterial()?.getTemplatePath()).toBe(glass.getTemplatePath());
    expect(batch.getMass().rawValue()).toBeCloseTo(16 * 0.72, 3);
    // ⭐ (potash D12a) what stays concentrates: the gall and gases leave,
    // the iron does not — 0.002 of the batch is 0.002 / 0.72 of the glass.
    expect(batch.fractionOf(IRON)).toBeCloseTo(0.002 / 0.72, 6);
    expect(batch.isFluid()).toBe(true);
  });
});

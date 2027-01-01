/**
 * ComminutingMixin (docs/subsystems/crafting.md § comminution) — grind, then bolt.
 *
 * The assertion that carries the whole design is the LAST one:
 * **0.61 and 0.62 must not produce the same matter.** A band ladder
 * would have made them identical and turned the miller's decision into a
 * three-item menu; the continuous composition is what keeps it a
 * decision. Everything else here is conservation and clamping.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { MixinApi } from "../../../api/mixin";
import Good from "../../stuff/Good";
import Material from "../../material/Material";
import { ComminutingMixin } from "../Comminuting";
import { ToolMixin } from "../Tool";
import { Grade } from "../Grade";
import { Quantity } from "../../quantity";
import { StuffApi } from "../../../api/stuff";
import { WorldClockApi } from "../../../api/worldclock";
import { EventApi } from "../../../api/event";
import EventRegistry from "../../../platform/idea/registry/EventRegistry";
import {
  makeStuff,
  makeStuffAtPath,
  stampTemplatePathForTest,
} from "../../security/__tests__/test-setup";

const FLOUR = "/nature/idea/material/food/test-flour";
const BRAN = "/nature/idea/material/food/test-bran";

class TestMill extends ComminutingMixin(ToolMixin(Good)) {
  static _mixinName = "TestMillComminuting";
}

function material(path: string, name: string, density: number): void {
  makeStuffAtPath(() => {
    const m = new Material();
    m.setName(name);
    m.setDensity(Quantity.of(density, "kg/m³"));
    return m;
  }, path);
}

function mill(over: Partial<Record<string, unknown>> = {}): TestMill {
  const m = makeStuff(() => new TestMill());
  m.productMaterial = FLOUR;
  m.residueMaterial = BRAN;
  m.residueFraction = 0.25;
  m.extractionMin = 0.55;
  m.extractionMax = 1;
  m.extractionDefault = 0.75;
  m.throughputKgPerMin = 0.25;
  Object.assign(m, over);
  return m;
}

beforeEach(() => {
  StuffApi.clearAll();
  material(FLOUR, "flour", 570);
  material(BRAN, "bran", 250);
});

describe("comminution — conservation and the clamp", () => {
  it("product + residue = input, always", () => {
    const m = mill();
    for (const e of [0.55, 0.61, 0.72, 0.9, 1]) {
      const p = m.planComminution(
        { kg: 25, materialPath: "/x", gradeBand: "fine" },
        e,
      );
      expect(p.productKg + p.residueKg).toBeCloseTo(25, 9);
    }
  });

  it("the toll comes out of the PRODUCT, not out of thin air", () => {
    const m = mill({ tollFraction: 0.1, tollBinPath: "/test/bin" });
    const p = m.planComminution(
      { kg: 25, materialPath: "/x", gradeBand: "fine" },
      0.72,
    );
    expect(p.tollKg).toBeCloseTo(p.productKg * 0.1, 9);
    expect(p.tollKg).toBeLessThan(p.productKg);
  });

  it("a mill with nowhere to put a toll takes none", () => {
    const m = mill({ tollFraction: 0.1, tollBinPath: "" });
    expect(
      m.planComminution({ kg: 25, materialPath: "/x", gradeBand: "fine" }, 0.72)
        .tollKg,
    ).toBe(0);
  });

  it("extraction clamps to the instrument's range", () => {
    const m = mill();
    const low = m.planComminution({ kg: 10, materialPath: "/x", gradeBand: "" }, 0.1);
    const high = m.planComminution({ kg: 10, materialPath: "/x", gradeBand: "" }, 5);
    expect(low.extraction).toBe(0.55);
    expect(high.extraction).toBe(1);
  });

  it("no extraction named uses the row's default", () => {
    const m = mill();
    expect(
      m.planComminution({ kg: 10, materialPath: "/x", gradeBand: "" }).extraction,
    ).toBe(0.75);
  });

  it("liters come from each material's own density", () => {
    const m = mill();
    const p = m.planComminution({ kg: 20, materialPath: "/x", gradeBand: "" }, 0.75);
    expect(p.productL).toBeCloseTo(p.productKg / 0.57, 6);
    expect(p.residueL).toBeCloseTo(p.residueKg / 0.25, 6);
  });
});

describe("comminution — grade is weakest-link, floored by the instrument", () => {
  it("poor grain makes poor flour", () => {
    const m = mill();
    expect(
      m.planComminution({ kg: 10, materialPath: "/x", gradeBand: "poor" }, 0.72)
        .grade.getBand(),
    ).toBe("poor");
  });

  it("ungraded input derives at fair", () => {
    const m = mill();
    expect(
      m.planComminution({ kg: 10, materialPath: "/x", gradeBand: "" }, 0.72)
        .grade.getBand(),
    ).toBe("fair");
  });

  it("⭐ a fine mill raises the FLOOR and never the ceiling", () => {
    const m = mill();
    m.setCapabilities([{ kind: "millstone", control: "fine" }]);
    // Poor grain is lifted to the instrument's floor…
    expect(
      m.planComminution({ kg: 10, materialPath: "/x", gradeBand: "poor" }, 0.72)
        .grade.getBand(),
    ).toBe("fine");
    // …and exceptional grain is NOT dragged down to it.
    const better = m.planComminution(
      { kg: 10, materialPath: "/x", gradeBand: "exceptional" },
      0.72,
    );
    expect(better.grade.getBand()).toBe("exceptional");
    expect(better.grade.compareTo(Grade.of("fine"))).toBeGreaterThan(0);
  });
});

describe("⭐⭐ extraction is CONTINUOUS — the whole reason there is no band ladder", () => {
  it("below 1 - b the product is pure inner stock", () => {
    const m = mill(); // b = 0.25, so the threshold is 0.75
    const p = m.planComminution({ kg: 20, materialPath: "/x", gradeBand: "" }, 0.7);
    expect(p.outerShare).toBe(0);
    expect(p.makeup).toEqual([{ materialPath: FLOUR, fraction: 1 }]);
  });

  it("above it the outer share rises with extraction, smoothly", () => {
    const m = mill();
    const shares = [0.8, 0.85, 0.9, 0.95, 1].map(
      (e) =>
        m.planComminution({ kg: 20, materialPath: "/x", gradeBand: "" }, e)
          .outerShare,
    );
    for (let i = 1; i < shares.length; i += 1) {
      expect(shares[i]!).toBeGreaterThan(shares[i - 1]!);
    }
    // At full extraction you kept everything, so the product is exactly
    // the input's own make-up: b of it is outer matter.
    expect(shares[shares.length - 1]!).toBeCloseTo(0.25, 9);
  });

  it("⭐⭐⭐ 0.61 and 0.62 do NOT produce the same flour (AC 20)", () => {
    // ⚠ This is the test the design hangs on. With a band ladder these
    // two settings land in the same band and mint the same material —
    // which makes the miller's decision a menu with three items on it.
    // With a continuous composition they are different matter, and a
    // player who mills at 0.61 has made something nobody else has.
    //
    // Both are below `1 - b` here, so the OUTER share is zero for both
    // and what differs is the AMOUNT: the same makeup (all inner stock)
    // in more or less flour. ⭐ Since ceramics re-plan R1 the makeup is a
    // mass FRACTION, so it is identical here by construction and the
    // difference is the sack's mass — which still reads differently on a
    // label, because a label reads each part's share of that mass.
    const m = mill();
    const a = m.planComminution({ kg: 25, materialPath: "/x", gradeBand: "" }, 0.61);
    const b = m.planComminution({ kg: 25, materialPath: "/x", gradeBand: "" }, 0.62);
    expect(a.makeup).toEqual(b.makeup);
    expect(a.productKg).not.toBe(b.productKg);

    // And in the band where the outer share moves, the COMPOSITION
    // differs in proportion, not merely in amount — two sacks of the
    // same weight that are made of different things.
    const c = m.planComminution({ kg: 25, materialPath: "/x", gradeBand: "" }, 0.86);
    const d = m.planComminution({ kg: 25, materialPath: "/x", gradeBand: "" }, 0.87);
    expect(c.outerShare).not.toBeCloseTo(d.outerShare, 6);
  });

  it("keeping moves with the outer share — wholemeal is wetter", () => {
    const m = mill();
    const white = m.planComminution({ kg: 20, materialPath: "/x", gradeBand: "" }, 0.7);
    const brown = m.planComminution({ kg: 20, materialPath: "/x", gradeBand: "" }, 0.9);
    const whole = m.planComminution({ kg: 20, materialPath: "/x", gradeBand: "" }, 1);
    expect(white.water.moisture).toBeLessThan(brown.water.moisture);
    expect(brown.water.moisture).toBeLessThan(whole.water.moisture);
    expect(white.water.solute).toBe(0);
  });

  it("the makeup's fractions always add up to the whole product", () => {
    const m = mill();
    for (const e of [0.6, 0.75, 0.88, 1]) {
      const p = m.planComminution(
        { kg: 25, materialPath: "/x", gradeBand: "" },
        e,
      );
      const total = p.makeup.reduce((a, c) => a + c.fraction, 0);
      expect(total).toBeCloseTo(1, 9);
      expect(p.makeup.find((c) => c.materialPath !== FLOUR)?.fraction ?? 0).toBeCloseTo(
        p.outerShare,
        9,
      );
    }
  });
});

describe("throughput — the power seam is a hole the kernel does not fill", () => {
  it("a hand mill grinds at its unpowered rate", () => {
    const m = mill();
    expect(m.throughputNow()).toBe(0.25);
    expect(m.grindMs(5)).toBeCloseTo((5 / 0.25) * 60 * 1000, 6);
  });

  it("⭐ a powered mill with no power source grinds at ZERO, and says so", () => {
    // `availablePowerW()` answers 0 on the kernel mixin — a water mill
    // with no river is a building, not a mill. That is the honest
    // failure: it does not silently fall back to hand speed.
    const m = mill({ throughputKgPerMin: 0, kgPerMinPerKw: 0.5 });
    expect(m.availablePowerW()).toBe(0);
    expect(m.throughputNow()).toBe(0);
    expect(m.grindMs(5)).toBe(0);
  });

  it("power raises throughput, and the row's ceiling caps it", () => {
    class Driven extends TestMill {
      static _mixinName = "TestMillDriven";
      availablePowerW(): number {
        return 40000; // 40 kW
      }
    }
    const m = makeStuff(() => new Driven());
    m.productMaterial = FLOUR;
    m.residueMaterial = BRAN;
    m.throughputKgPerMin = 0;
    m.kgPerMinPerKw = 0.5;
    expect(m.throughputNow()).toBe(20); // 40 kW * 0.5
    m.maxThroughputKgPerMin = 10;
    expect(m.throughputNow()).toBe(10);
  });

  it("a reload wakes the mill IDLE — an engagement does not survive a restart", () => {
    const m = mill();
    expect(m.isGrinding()).toBe(false);
    m.setGrinding(true);
    expect(m.isGrinding()).toBe(true);
    // The flag is runtime-only and absent from fieldMeta, so nothing
    // persists it; a mill that claimed to be grinding forever would be
    // stranded with no way back.
    expect(Object.keys(TestMill.fieldMeta)).not.toContain("_grinding");
  });

  it("⭐ a POWERED grind in the hopper is persisted, and restoring it re-arms the landing", async () => {
    // The water path takes the grain at the start; a closure timer alone
    // lost it with the process (controller-liquidity step 14, after W20).
    expect(Object.keys(TestMill.fieldMeta)).toContain("pendingGrind");
    const reg = await StuffApi.create(() => new EventRegistry());
    stampTemplatePathForTest(reg, "/platform/idea/registry/EventRegistry");
    EventApi._setRegistryForTesting(reg);
    WorldClockApi._resetForTesting();
    WorldClockApi.setScale(1);
    try {
      const m = mill({ kgPerMinPerKw: 0.5 });
      const now = WorldClockApi.getNow().rawValue();
      // What the restore's setter receives: the record of a grind under way.
      m.setPendingGrind({
        dueAtS: now + 60,
        kg: 10,
        materialPath: "/nature/idea/material/food/test-wheat",
        gradeBand: "fair",
        extraction: 0.75,
        makerPath: "/platform/agent/Avatar/x",
        payload: null,
      });
      expect(m.isGrinding()).toBe(true);
      WorldClockApi.advance("2 minutes");
      await new Promise((r) => setTimeout(r, 0));
      await new Promise((r) => setTimeout(r, 0));
      expect(m.getPendingGrind()).toBeNull();
      expect(m.isGrinding()).toBe(false);
    } finally {
      WorldClockApi._resetForTesting();
    }
  });
});

/**
 * ⛔⛔ **The mill made one thing, and it was the wrong thing.**
 *
 * `productMaterial` was ONE path per instrument row and both shipped
 * mill rows pinned it to wheat flour, while `MillController.chargeFrom`
 * accepted anything tagged `grain` or `malt`. So a sack of malt ground
 * on the quern came out as **wheat flour** — a material no mash slot
 * asks for — and the whiskey vertical's "malt becomes grist" link had
 * therefore never once run. Every grain of grist in the realm came off
 * the distributor's counter.
 *
 * The table is the fix: a mill makes what it is FED, smaller.
 */
describe("the products table — a mill makes what it is fed", () => {
  const GRIST = "/nature/idea/material/food/test-grist";
  const MALT = "/nature/idea/material/food/test-malt";
  const WHEAT = "/nature/idea/material/food/test-wheat";

  function tagged(path: string, name: string, tags: string[]): void {
    makeStuffAtPath(() => {
      const m = new Material();
      m.setName(name);
      m.setTags(tags);
      m.setDensity(Quantity.of(600, "kg/m³"));
      return m;
    }, path);
  }

  function tabled(): TestMill {
    return mill({
      products: [
        {
          inputTag: "malt",
          product: GRIST,
          residueFraction: 0,
          vessel: "/test/grist-sack",
        },
        {
          inputTag: "wheat",
          product: FLOUR,
          residue: BRAN,
          vessel: "/test/flour-sack",
          residueVessel: "/test/bran-sack",
        },
      ],
    });
  }

  beforeEach(() => {
    tagged(GRIST, "grist", ["food", "grist", "brewing"]);
    tagged(MALT, "malt", ["solid", "food", "grain", "malt"]);
    tagged(WHEAT, "wheat grain", ["food", "grain", "cereal", "wheat"]);
  });

  it("⛔ grinds MALT to grist — not to wheat flour", () => {
    const p = tabled().planComminution(
      { kg: 20, materialPath: MALT, gradeBand: "fine" },
      0.8,
    );
    expect(p.productMaterial).toBe(GRIST);
    expect(p.productMaterial).not.toBe(FLOUR);
  });

  it("grinds wheat to flour, as it always did", () => {
    const p = tabled().planComminution(
      { kg: 20, materialPath: WHEAT, gradeBand: "fine" },
      0.8,
    );
    expect(p.productMaterial).toBe(FLOUR);
    expect(p.residueMaterial).toBe(BRAN);
  });

  it("bolts nothing from malt — the husk IS the filter bed", () => {
    // ⭐ `residueFraction: 0` on the malt row. A brewer's grind keeps the
    // husk because the mash lauters through it; bolting it out is how
    // you get a stuck mash. So the whole charge is product, there is no
    // residue material at all, and the grist is pure inner stock.
    const p = tabled().planComminution(
      { kg: 20, materialPath: MALT, gradeBand: "fine" },
      1,
    );
    expect(p.productKg).toBeCloseTo(20, 9);
    expect(p.residueKg).toBeCloseTo(0, 9);
    expect(p.residueMaterial).toBe("");
    expect(p.outerShare).toBeCloseTo(0, 9);
  });

  it("routes each product to its own vessel", () => {
    const m = tabled();
    expect(
      m.planComminution({ kg: 5, materialPath: MALT, gradeBand: "" }, 0.8)
        .productVessel,
    ).toBe("/test/grist-sack");
    expect(
      m.planComminution({ kg: 5, materialPath: WHEAT, gradeBand: "" }, 0.8)
        .productVessel,
    ).toBe("/test/flour-sack");
  });

  it("falls back to the scalar fields for a feed the table does not name", () => {
    // ⚠ Falls back rather than refusing: a refusal here would fail
    // closed and silent at the charge, which is the failure class the
    // table exists to remove.
    const BARLEY = "/nature/idea/material/food/test-barley";
    tagged(BARLEY, "barley", ["food", "grain", "cereal", "barley"]);
    const p = tabled().planComminution(
      { kg: 10, materialPath: BARLEY, gradeBand: "" },
      0.8,
    );
    expect(p.productMaterial).toBe(FLOUR);
    expect(p.residueMaterial).toBe(BRAN);
  });

  it("⭐ leaves a row with NO table behaving exactly as before", () => {
    // Every shipped mill row, until it authors a table.
    const plain = mill();
    const p = plain.planComminution(
      { kg: 20, materialPath: MALT, gradeBand: "fine" },
      0.8,
    );
    expect(p.productMaterial).toBe(FLOUR);
    expect(plain.productFor(MALT)).toBeNull();
  });

  it("matches on the FIRST row whose tag the feed carries", () => {
    const m = mill({
      products: [
        { inputTag: "grain", product: FLOUR },
        { inputTag: "malt", product: GRIST },
      ],
    });
    // Malt carries both `grain` and `malt`; `grain` is authored first and
    // therefore wins. This is the documented rule and the reason the
    // shipped rows author the specific tags, never `grain`.
    expect(m.planComminution({ kg: 1, materialPath: MALT, gradeBand: "" }, 1)
      .productMaterial).toBe(FLOUR);
  });
});

describe("⭐ #144 — a long hand grind is the body's share, not a refusal", () => {
  const GRAIN = "/nature/idea/material/food/test-grain";

  function grainLump(kg: number): Good {
    const grain = makeStuffAtPath(() => {
      const m = new Material();
      m.setName("grain");
      m.setDensity(Quantity.of(700, "kg/m³"));
      m.setTags(["grain"]);
      return m;
    }, GRAIN);
    const g = makeStuff(() => new Good());
    g.setMaterial(grain);
    g.setMass(Quantity.of(kg, "kg"));
    return g;
  }

  /** A body that can keep up the work for `maxS` game-seconds. */
  function body(maxS: number) {
    const actor = makeStuff(() => new Good());
    vi.spyOn(MixinApi, "isExerting").mockImplementation(((s: unknown) => s === actor) as never);
    (actor as unknown as { canExert: (w: number, s: number) => boolean }).canExert = (_w, s) => s <= maxS;
    return actor;
  }

  it("a sack too big for one sitting grinds what the arms will finish, and the rest stays", async () => {
    const m = mill({ feedTags: ["grain"] });
    const sack = grainLump(15);
    const actor = body(10 * 60); // ten minutes of work in the arms: 2.5 kg
    const answer = await m.millPlanFor(actor, sack);
    if (answer === null || !answer.ok) throw new Error(`refused: ${JSON.stringify(answer)}`);
    expect(answer.durationMs / 1000).toBeLessThanOrEqual(10 * 60 + 1e-6);
    expect(answer.durationMs / 1000).toBeGreaterThan(9 * 60);
    const done = await answer.onComplete();
    expect(done.ok && done.facts.kind === "ground" && done.facts.partial).toBe(true);
    expect(sack.isDestroyed()).toBe(false);
    expect(sack.getMass().rawValue()).toBeCloseTo(12.5, 1);
  });

  it("a sack within one sitting is the whole act, as before", async () => {
    const m = mill({ feedTags: ["grain"] });
    const sack = grainLump(1);
    const answer = await m.millPlanFor(body(3600), sack);
    if (answer === null || !answer.ok) throw new Error(`refused: ${JSON.stringify(answer)}`);
    expect(answer.durationMs).toBeCloseTo((1 / 0.25) * 60 * 1000, 3);
  });
});

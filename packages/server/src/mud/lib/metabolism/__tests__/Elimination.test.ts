/**
 * ⭐ The body fills (sanitation W1, N1, N2, D1–D5): a body whose kind makes
 * waste fills a bladder and a bowel on metabolism's own slice — the
 * kidney's share of the water it loses, what a full reserve cannot hold, a
 * diuretic's draw, and the residue its food leaves — and feels it in words.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Creature } from "../../creature/Creature";
import Condition from "../../../platform/idea/Condition";
import Food from "../../../platform/idea/material/Food";
import Animal from "../../../platform/idea/species/Animal";
import Fauna from "../../species/Fauna";
import type Species from "../../species/Species";
import type Material from "../../material/Material";
import type { ToxinBehavior } from "../Metabolic";
import { Quantity } from "../../quantity";
import { Postures } from "../../slot/Postured";
import { WorldClockApi } from "../../../api/worldclock";
import { AppApi } from "../../../api/app";
import { MessageApi } from "../../../api/message";
import "../../../platform/idea/registry/WorldClockRegistry";
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";

/** Air a naked body lying down neither shivers nor sweats in (#317). */
const NEUTRAL_AIR_K = 302;

let clockS = 0;
let seq = 0;
let lines: string[] = [];

/** Advance the one clock, reading every body in step (each its own gap). */
function advance(bodies: Creature | Creature[], gameSec: number, chunkSec = 600): void {
  const all = Array.isArray(bodies) ? bodies : [bodies];
  let remaining = gameSec;
  while (remaining > 0) {
    const s = Math.min(chunkSec, remaining);
    clockS += s;
    for (const c of all) c.getReserve("endurance"); // force the lazy reconcile
    remaining -= s;
  }
}

function kind(makesWaste = true): Species {
  const s = makeStuff(() => (makesWaste ? new Animal() : new Fauna()));
  stampTemplatePathForTest(s, `/nature/idea/species/test/waste-${(seq += 1)}`);
  return s;
}

/** A 70 kg body of a kind that makes waste, fully fed and watered, in neutral air. */
/** A person-shaped body: it holds it (an animal goes where it stands at `need`, D28). */
class Person extends Creature {
  protected override holdsIt(): boolean {
    return true;
  }
}

function body(o: { makesWaste?: boolean; kg?: number; species?: boolean; holds?: boolean } = {}): Creature {
  const c = makeStuff(() => (o.holds === false ? new Creature() : new Person()));
  if (o.species !== false) c.setSpecies(kind(o.makesWaste ?? true));
  c.setMass(Quantity.of(o.kg ?? 70, "kg"));
  c.setEffectiveAmbientK(NEUTRAL_AIR_K);
  c.setPosture(Postures.Lie);
  for (const key of ["satiation", "hydration"]) {
    const r = c.getReserve(key)!;
    c.adjustReserve(key, Quantity.of(r.capacity.rawValue() - r.current.rawValue(), "%"));
  }
  c.getReserve("endurance"); // seed the stamp
  return c;
}

function food(name: string, o: { nutrients: string[]; amounts?: Record<string, number>; density?: number }): Material {
  return makeStuff(() => {
    const m = new Food();
    m.setName(name);
    m.setNutrients(o.nutrients);
    if (o.amounts) m.setNutrientAmounts(o.amounts);
    if (o.density) m.setDensity(Quantity.of(o.density, "kg/m³"));
    return m;
  }) as unknown as Material;
}

const water = (): Material => food("water", { nutrients: ["water"] });
const hydration = (c: Creature): number => c.getReserve("hydration")!.current.rawValue();

const ALCOHOL: ToxinBehavior = {
  toxinType: "alcohol",
  storeRaw: true,
  absorptionRate: 0.5,
  clearanceRate: 0.12,
  potency: 1,
  bands: [{ threshold: 0.03, severity: 1 }],
};

describe("the body fills (sanitation W1)", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    lines = [];
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
    vi.spyOn(MessageApi, "scene").mockImplementation(() => {
      const chain = {
        topic: () => chain,
        toSelf: (m: unknown) => { lines.push(String(m)); return chain; },
        toPeers: () => chain,
        send: () => undefined,
      };
      return chain as never;
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  describe("who (D4)", () => {
    it("a kind that makes waste fills; a kind without it, or a body of no kind, never does", () => {
      const yes = body();
      const no = body({ makesWaste: false });
      const none = body({ species: false });
      advance([yes, no, none], 4 * 3600);
      expect(yes.producesWaste()).toBe(true);
      expect(yes.getBladderL()).toBeGreaterThan(0.15);
      for (const c of [no, none]) {
        expect(c.producesWaste()).toBe(false);
        expect(c.getBladderL()).toBe(0);
        expect(c.urgeBand()).toBe("none");
        expect(c.bodyState().relief).toBeUndefined();
      }
    });

    it("the setting off: no body fills, and the row says nothing", () => {
      vi.spyOn(AppApi, "setting").mockImplementation((key: string) => (key === "body.relief.mode" ? "off" : ""));
      const c = body();
      advance(c, 8 * 3600);
      expect(c.producesWaste()).toBe(false);
      expect(c.getBladderL()).toBe(0);
    });
  });

  describe("the fill (D1, D2)", () => {
    it("⭐ an ordinary day: two trips in 8.5 game hours, not three", () => {
      const c = body();
      let trips = 0;
      for (let t = 0; t < 8.5 * 3600; t += 600) {
        advance(c, 600);
        // Kept watered as a person would be, never past what the reserve holds.
        if (hydration(c) <= 70) c.ingest(water(), Quantity.of(0.25, "L"), "liquid");
        if (c.urgeBand() !== "none") {
          trips++;
          c.emptyUnseen();
        }
      }
      expect(trips).toBe(2);
    });

    it("what a body holds scales with its mass", () => {
      const small = body({ kg: 35 });
      small.setBladderL(0.15);
      expect(small.urgeBand()).toBe("could"); // 30 % of 0.25 L would not be; 0.15 is 60 %
      const big = body();
      big.setBladderL(0.15);
      expect(big.urgeBand()).toBe("none");
    });

    it("drink more and you go more: what a full reserve cannot hold spills to the bladder", () => {
      const drinker = body();
      const dry = body();
      drinker.ingest(water(), Quantity.of(0.5, "L"), "liquid");
      advance([drinker, dry], 3600);
      expect(drinker.getBladderL() - dry.getBladderL()).toBeGreaterThan(0.3);
    });

    it("⭐ beer before water: alcohol draws water out of hydration into the bladder", () => {
      makeStuffAtPath(() => {
        const cond = new Condition();
        cond.setName("intoxicated");
        cond.setProgression({ law: "burden" });
        cond.setToxinBehavior(ALCOHOL);
        return cond;
      }, "/platform/idea/Condition/metabolism/alcohol");
      const ale = makeStuff(() => {
        const m = new Food();
        m.setName("ale");
        m.setNutrients(["water"]);
        m.setToxicity([{ type: "alcohol", amount: 14 }]);
        return m;
      }) as unknown as Material;
      const beer = body();
      const plain = body();
      for (const c of [beer, plain]) c.adjustReserve("hydration", Quantity.of(-60, "%"));
      beer.ingest(ale, Quantity.of(0.568, "L"), "liquid");
      plain.ingest(water(), Quantity.of(0.568, "L"), "liquid");
      advance([beer, plain], 3600);
      // 14 g at 0.01 L/g: about 0.14 L more, and less water kept.
      expect(beer.getBladderL() - plain.getBladderL()).toBeCloseTo(0.14, 1);
      expect(hydration(beer)).toBeLessThan(hydration(plain));
    });

    it("coffee too: caffeine routes, inert, and draws as it is absorbed", () => {
      const coffee = food("coffee", { nutrients: ["caffeine", "water"] });
      const cup = body();
      const plain = body();
      for (const c of [cup, plain]) c.adjustReserve("hydration", Quantity.of(-60, "%"));
      cup.ingest(coffee, Quantity.of(0.25, "L"), "liquid");
      plain.ingest(water(), Quantity.of(0.25, "L"), "liquid");
      advance([cup, plain], 3600);
      // 25 points at 0.004 L a point.
      expect(cup.getBladderL() - plain.getBladderL()).toBeCloseTo(0.1, 2);
    });

    it("a night's sleep from empty wakes able to use a restroom, and no more", () => {
      const c = body();
      vi.spyOn(c, "isSleeping").mockReturnValue(true);
      advance(c, 8 * 3600);
      expect(c.urgeBand()).toBe("could");
    });

    it("a dry body keeps its water: under the thirst line the kidney's share falls", () => {
      const wet = body();
      const dry = body();
      dry.adjustReserve("hydration", Quantity.of(-75, "%"));
      advance([wet, dry], 3600);
      // From 25 % to 16 %: about two-thirds the share, on average.
      expect(dry.getBladderL()).toBeLessThan(wet.getBladderL() * 0.75);
    });

    it("the bladder holds what it holds, and no more", () => {
      const c = body();
      c.ingest(water(), Quantity.of(1.5, "L"), "liquid");
      advance(c, 3 * 3600);
      expect(c.getBladderL()).toBeCloseTo(0.5, 2); // 0.5 L at the body's mass, which its stocks move a little
      expect(c.urgeBand()).toBe("now");
    });
  });

  describe("fiber (D3)", () => {
    it("⭐ bread and prunes leave the bowel fuller than milk of the same mass", () => {
      const bread = food("bread", { nutrients: ["carb", "protein"], amounts: { carb: 500000, protein: 85000 }, density: 280 });
      const prune = food("prune", {
        nutrients: ["water", "sugar", "carb", "protein"],
        amounts: { water: 300000, sugar: 380000, carb: 190000, protein: 22000, fat: 4000 },
        density: 1100,
      });
      const milk = food("milk", { nutrients: ["water", "sugar"], amounts: { fat: 34000, protein: 33000, sugar: 48000, water: 870000 }, density: 1030 });
      const a = body();
      const b = body();
      const kg = 0.2;
      a.ingest(bread, Quantity.of(kg / 0.28 / 2, "L"), "solid");
      a.ingest(prune, Quantity.of(kg / 1.1 / 2, "L"), "solid");
      b.ingest(milk, Quantity.of(kg / 1.03, "L"), "liquid");
      expect(a.getGutTransitKg()).toBeCloseTo(0.1 * 0.415 + 0.1 * 0.104, 3);
      expect(b.getGutTransitKg()).toBeCloseTo(0.2 * 0.015, 3);
      advance([a, b], 6 * 3600);
      expect(a.getBowelKg()).toBeGreaterThan(b.getBowelKg() * 5);
      expect(a.getBowelKg()).toBeGreaterThan(0.04);
    });

    it("a row with no amounts leaves nothing; vomit clears what had not gone through", () => {
      const c = body();
      c.ingest(water(), Quantity.of(0.5, "L"), "liquid");
      expect(c.getGutTransitKg()).toBe(0);
      c.ingest(food("bread", { nutrients: ["carb"], amounts: { carb: 500000 }, density: 280 }), Quantity.of(0.4, "L"), "solid");
      expect(c.getGutTransitKg()).toBeGreaterThan(0);
      c.vomit();
      expect(c.getGutTransitKg()).toBe(0);
    });
  });

  describe("the urge, in words (D5)", () => {
    it("⭐ bands at 40 · 70 · 90 %; the row says restroom; each cue once on the way down", () => {
      const c = body();
      c.noteBodyState();
      expect(lines).toEqual([]);
      c.setBladderL(0.21);
      expect(c.urgeBand()).toBe("could");
      expect(c.bodyWords()).toContain("restroom");
      c.noteBodyState();
      c.noteBodyState();
      c.setBladderL(0.36);
      c.noteBodyState();
      c.setBladderL(0.46);
      c.noteBodyState();
      expect(lines).toEqual(["You could use a restroom.", "You really need to go.", "You need to go now."]);
      c.emptyUnseen();
      c.noteBodyState();
      expect(lines).toHaveLength(3); // going says its own line, not the cue
      expect(c.bodyWords()).not.toContain("restroom");
    });

    it("the bowel counts as the bladder does, and a cramping gut reads now", () => {
      const c = body();
      c.setBowelKg(0.3);
      expect(c.urgeBand()).toBe("need");
      c.setBowelKg(0);
      c.setBowelWaterL(0.05);
      expect(c.urgeBand()).toBe("now");
    });

    it("⭐ the need is news at a session's first beat — a fresh body at could says so", () => {
      const c = body();
      c.setBladderL(0.21);
      c.noteBodyState();
      expect(lines).toEqual(["You could use a restroom."]);
    });
  });

  describe("the hold (D5)", () => {
    it("a body that does not hold it accrues nothing; one that does accrues awake at now, and starts again under it", () => {
      class Holder extends Creature {
        protected override holdsIt(): boolean {
          return true;
        }
      }
      const animal = body({ holds: false });
      animal.setBladderL(0.46);
      advance(animal, 3600);
      expect(animal.getUrgentDwellS()).toBe(0);
      // ⭐ …because it went where it stood at `need` (W9, D28).
      expect(animal.getBladderL()).toBeLessThan(0.46);

      const p = makeStuff(() => new Holder());
      p.setSpecies(kind());
      p.setMass(Quantity.of(70, "kg"));
      p.setEffectiveAmbientK(NEUTRAL_AIR_K);
      p.getReserve("endurance");
      p.setBladderL(0.46);
      advance(p, 3600);
      expect(p.getUrgentDwellS()).toBeCloseTo(3600, -2);
      // Asleep it holds still: neither accrues nor starts again.
      const asleep = vi.spyOn(p, "isSleeping").mockReturnValue(true);
      advance(p, 3600);
      expect(p.getUrgentDwellS()).toBeCloseTo(3600, -2);
      asleep.mockRestore();
      p.emptyUnseen();
      advance(p, 600);
      expect(p.getUrgentDwellS()).toBe(0);
    });

    it("the restore doors refuse what no body holds", () => {
      const c = body();
      expect(() => c.setBladderL(-1)).toThrow(RangeError);
      expect(() => c.setUrgentDwellS(Number.NaN)).toThrow(RangeError);
    });
  });
});

/**
 * ⭐ `relieve` and the limit (sanitation W2, D6–D8): the body decides what is
 * due and where it may go — a vessel (a cup takes the bladder only), where
 * you stand — and refuses by a reason row; held too long it goes anyway; a
 * sleeper that holds it wakes; a gut infection's water leaves by the bowel,
 * and its waste carries the organism onto the hands, with whose it was.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Creature } from "../../creature/Creature";
import { KeptAnimal } from "../../creature/KeptAnimal";
import Condition from "../../../platform/idea/Condition";
import Food from "../../../platform/idea/material/Food";
import Residue from "../../../platform/idea/material/Residue";
import Animal from "../../../platform/idea/species/Animal";
import Receptacle from "../../../platform/thing/Receptacle";
import Toilet from "../../../platform/thing/Toilet";
import Vessel from "../../../platform/thing/Vessel";
import Sheet from "../../../platform/thing/Sheet";
import type { WasteLoad } from "../../supply/WasteSink";
import Place from "../../stuff/Place";
import Location from "../../../platform/place/Location";
import type Exit from "../../boundary/Exit";
import { ParcelApi } from "../../../api/parcel";
import { ContainmentApi } from "../../../api/containment";
import { SoilableMixin } from "../../cleanliness/Soilable";
import type Species from "../../species/Species";
import type { Stuff } from "../../stuff/Stuff";
import type { ExcretionDone, ExcretionPlan, ExcretionRefusal } from "../Elimination";
import { Quantity } from "../../quantity";
import { Postures } from "../../slot/Postured";
import { WorldClockApi } from "../../../api/worldclock";
import { MessageApi } from "../../../api/message";
import { StuffApi } from "../../../api/stuff";
import "../../../platform/idea/registry/WorldClockRegistry";
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest, withRootContext } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { installDirtKinds } from "../../cleanliness/__tests__/soil-fixtures";
import { DirtKinds } from "../../cleanliness/DirtKind";
import { NarrativeLogic } from "../../../platform/idea/api/NarrativeLogic";
import type { BeatOccurrence } from "../../narrative/Beat";
import type { AfflictionRecord } from "../../../platform/idea/Condition";

/** ⭐ Run `fn` as `who` — a write naming its doer is made by the doer (finalize audit). */
const as = <T,>(who: unknown, fn: () => T): T => withRootContext(who, 'test', fn);

const NEUTRAL_AIR_K = 302;
const URINE = "/nature/idea/material/bulk/urine";
const WASTE = "/nature/idea/material/organic/waste";

const DIRT = [
  { key: "urine", adjective: "urine-stained", form: "film", answersTo: ["surfactant"], waterLifts: 0.8 },
  { key: "feces", adjective: "fouled", form: "film", answersTo: ["surfactant"], waterLifts: 0.6 },
];

/** A place whose own ground takes dirt — what the body stands on. */
class Ground extends SoilableMixin(Place) {}

let clockS = 0;
let seq = 0;
let self: string[] = [];
let peers: string[] = [];

function advance(c: Creature, gameSec: number, chunkSec = 600): void {
  let remaining = gameSec;
  while (remaining > 0) {
    const s = Math.min(chunkSec, remaining);
    clockS += s;
    c.getReserve("endurance");
    remaining -= s;
  }
}

function kind(): Species {
  const s = makeStuff(() => new Animal());
  stampTemplatePathForTest(s, `/nature/idea/species/test/relieve-${(seq += 1)}`);
  return s;
}

/** A person-shaped body: it holds it. */
class Holder extends Creature {
  protected override holdsIt(): boolean {
    return true;
  }
}

function body<C extends Creature>(make: () => C = () => new Holder() as unknown as C): C {
  const c = makeStuff(make);
  c.setSpecies(kind());
  c.setMass(Quantity.of(70, "kg"));
  c.setEffectiveAmbientK(NEUTRAL_AIR_K);
  c.setPosture(Postures.Lie);
  for (const key of ["satiation", "hydration"]) {
    const r = c.getReserve(key)!;
    c.adjustReserve(key, Quantity.of(r.capacity.rawValue() - r.current.rawValue(), "%"));
  }
  c.getReserve("endurance");
  return c;
}

/** Stand `c` on a soilable patch of ground. */
function standOn(c: Creature): Ground {
  const g = makeStuff(() => new Ground());
  ContainmentApi.move(c as never, g as never);
  return g;
}

function vessel(capL: number, name: string): Receptacle {
  const v = makeStuff(() => new Receptacle());
  v.setShortDescription(name);
  v.setKeywords([name]);
  v.setInteriorCapacity(Quantity.of(capL, "L"));
  return v;
}

async function go(c: Creature, where: "here" | Stuff | null, only: "bladder" | "bowel" | null = null): Promise<ExcretionDone> {
  const plan = await c.excretionPlanFor({ where, only });
  if (!plan.ok) throw new Error(`refused: ${plan.reason}`);
  const out = await (plan as ExcretionPlan).onComplete();
  if (!out.ok) throw new Error(`refused late: ${out.reason}`);
  return out.facts;
}

async function refusal(c: Creature, where: "here" | Stuff | null, only: "bladder" | "bowel" | null = null): Promise<ExcretionRefusal> {
  const plan = await c.excretionPlanFor({ where, only });
  if (plan.ok) throw new Error("expected a refusal");
  return plan;
}

describe("relieve (sanitation W2)", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installDirtKinds(DIRT as Record<string, unknown>[]);
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    self = [];
    peers = [];
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
    vi.spyOn(MessageApi, "scene").mockImplementation(() => {
      const chain = {
        topic: () => chain,
        toSelf: (m: unknown) => {
          self.push(String(m));
          return chain;
        },
        to: () => chain,
        toPeers: (m: unknown) => {
          peers.push(String(m));
          return chain;
        },
        send: () => undefined,
      };
      return chain as never;
    });
    // An animal kind sleeps on its rhythm through the hours below.
    if (!StuffApi.findByTemplatePath("/platform/idea/Condition/dormancy/asleep")) {
      makeStuffAtPath(() => {
        const cond = new Condition();
        cond.setName("asleep");
        cond.setSignature([{ kind: "sleep" } as never]);
        return cond;
      }, "/platform/idea/Condition/dormancy/asleep");
    }
    if (!StuffApi.findByTemplatePath(URINE)) {
      makeStuffAtPath(() => {
        const m = new Food();
        m.setName("urine");
        return m;
      }, URINE);
    }
    if (!StuffApi.findByTemplatePath(WASTE)) {
      makeStuffAtPath(() => {
        const m = new Residue();
        m.setName("waste");
        return m;
      }, WASTE);
    }
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  describe("what is due (D6)", () => {
    it("nothing due: You don't need to go; and only the one asked for", async () => {
      const c = body();
      expect((await refusal(c, "here")).reason).toBe("relief-not-due");
      c.setBowelKg(0.2);
      expect((await refusal(c, "here", "bladder")).reason).toBe("relief-not-due");
    });

    it("a kind that does not go: You don't do that", async () => {
      const c = makeStuff(() => new Creature());
      c.setMass(Quantity.of(70, "kg"));
      expect((await refusal(c, "here")).reason).toBe("relief-does-not");
    });

    it("bare, with no toilet in reach: none here (and how to go anyway)", async () => {
      const c = body();
      c.setBladderL(0.3);
      const r = await refusal(c, null);
      expect(r.reason).toBe("relief-none-here");
    });
  });

  describe("no toilet here: the premises' word (D14; review R1d)", () => {
    const ELSEWHERE = "The nearest is the public convenience on the market square.";

    function inRoom(c: Creature, path: string): Location {
      const room = makeStuffAtPath(() => new Location(), path);
      ContainmentApi.move(c as never, room as never);
      return room;
    }

    /** A way here by `name`, built or not — what the room's own `getExit` answers. */
    function wayHere(room: Location, name: string, unbuilt: boolean): void {
      const way = { isUnbuilt: () => unbuilt, getDirection: () => name } as unknown as Exit;
      vi.spyOn(room, "getExit").mockImplementation((d: string) => (d === name ? way : undefined));
    }

    it("⭐ the way the premises names for this place, standing built: through that door", async () => {
      const c = body();
      c.setBladderL(0.3);
      const room = inRoom(c, "/town/cafe");
      wayHere(room, "restroom", false);
      const ask = vi.spyOn(ParcelApi, "amenityOf").mockReturnValue({
        via: "restroom",
        answer: { kind: "elsewhere", words: ELSEWHERE, at: null },
      });
      const r = await refusal(c, null);
      expect(ask).toHaveBeenCalledWith("/town/cafe", "restroom", "/town/cafe");
      expect(r).toEqual({ ok: false, reason: "relief-through-door", facts: { way: "restroom" } });
    });

    it("a way that is unbuilt or gone falls through to what stands without it", async () => {
      const c = body();
      c.setBladderL(0.3);
      const room = inRoom(c, "/town/cafe");
      wayHere(room, "restroom", true);
      vi.spyOn(ParcelApi, "amenityOf").mockReturnValue({
        via: "restroom",
        answer: { kind: "elsewhere", words: ELSEWHERE, at: "/town/convenience" },
      });
      expect(await refusal(c, null)).toEqual({
        ok: false,
        reason: "relief-elsewhere",
        facts: { words: ELSEWHERE, at: "/town/convenience" },
      });
      vi.spyOn(ParcelApi, "amenityOf").mockReturnValue({ via: "north", answer: { kind: "none", nearest: ELSEWHERE } });
      expect(await refusal(c, null)).toEqual({ ok: false, reason: "relief-none-here", facts: { nearest: ELSEWHERE } });
      vi.spyOn(ParcelApi, "amenityOf").mockReturnValue({ via: null, answer: { kind: "unanswered" } });
      expect(await refusal(c, null)).toEqual({ ok: false, reason: "relief-none-here", facts: {} });
    });
  });

  describe("here (D6)", () => {
    it("⭐ where you stand: the ground urine-stained and fouled, the stocks empty, the hands dirtied", async () => {
      const c = body();
      const g = standOn(c);
      c.setBladderL(0.4);
      c.setBowelKg(0.3);
      const done = await go(c, "here");
      expect(done).toMatchObject({ sink: "here", bladder: true, bowel: true, paper: false, urine: "pale" });
      expect(g.soilKinds("")).toEqual(expect.arrayContaining([DirtKinds.URINE, DirtKinds.FECES]));
      expect(g.soilBand("")).not.toBe("clean");
      expect(c.getBladderL()).toBe(0);
      expect(c.getBowelKg()).toBe(0);
      expect(c.urgeBand()).toBe("none");
      expect(c.handCleanliness()).toBeLessThan(0.6);
    });

    it("the urine line reads the body's own water: pale · yellow · dark", async () => {
      const c = body();
      standOn(c);
      c.setBladderL(0.3);
      c.adjustReserve("hydration", Quantity.of(-80, "%"));
      expect((await go(c, "here")).urine).toBe("dark");
    });
  });

  describe("at a toilet (W3, D9)", () => {
    /** A toilet beside the body, its flush answered by `flushes`. */
    function atToilet(c: Creature, answer: "flushed" | "kept" | "full"): { toilet: Toilet; taken: WasteLoad[] } {
      const g = standOn(c);
      const toilet = makeStuff(() => new Toilet());
      ContainmentApi.move(toilet as never, g as never);
      const taken: WasteLoad[] = [];
      vi.spyOn(toilet, "take").mockImplementation(async (load: WasteLoad) => {
        taken.push(load);
        return answer;
      });
      return { toilet, taken };
    }

    it("⭐ bare relieve uses the toilet you stand at: one load, flushed, the urine read", async () => {
      const c = body();
      const { taken } = atToilet(c, "flushed");
      c.setBladderL(0.4);
      c.setBowelKg(0.25);
      const done = await go(c, null);
      expect(done).toMatchObject({ sink: "toilet", toilet: "flushed", bladder: true, bowel: true, urine: "pale", paper: false });
      expect(taken).toHaveLength(1);
      expect(taken[0]!.urineL).toBeCloseTo(0.4, 6);
      expect(taken[0]!.solidsKg).toBeCloseTo(0.25, 6);
      expect(c.getBladderL()).toBe(0);
      expect(c.getBowelKg()).toBe(0);
      // ⭐ Going leaves something on your hands (no paper here: a good deal).
      expect(c.handCleanliness()).toBeLessThan(1);
    });

    it("⭐ the roll in a holder beside the toilet is paper to hand: a few sheets spent, hands less dirty (W8)", async () => {
      const c = body();
      const { toilet } = atToilet(c, "flushed");
      const place = toilet.getContainer() as Stuff;
      const holder = makeStuff(() => new Vessel());
      ContainmentApi.move(holder as never, place as never);
      const paperMaterial = makeStuffAtPath(() => new Residue(), `/nature/idea/material/organic/test-paper-${(seq += 1)}`);
      paperMaterial.setTags(["toilet-paper"]);
      const roll = makeStuff(() => new Sheet());
      roll.setMaterial(paperMaterial);
      roll.setQuantity(200);
      ContainmentApi.move(roll as never, holder as never);
      c.setBowelKg(0.25);
      const done = await go(c, null, "bowel");
      expect(done).toMatchObject({ sink: "toilet", bowel: true, paper: true });
      expect(roll.getQuantity()).toBeLessThan(200);
    });

    it("a toilet that won't flush: the bowl keeps it, and the body still went", async () => {
      const c = body();
      atToilet(c, "kept");
      c.setBladderL(0.4);
      const done = await go(c, null);
      expect(done).toMatchObject({ sink: "toilet", toilet: "kept", bladder: true });
      expect(c.getBladderL()).toBe(0);
    });

    it("a full bowl takes nothing: nothing went", async () => {
      const c = body();
      atToilet(c, "full");
      c.setBladderL(0.4);
      const done = await go(c, null);
      expect(done).toMatchObject({ sink: "toilet", toilet: "full", bladder: false, bowel: false });
      expect(c.getBladderL()).toBeCloseTo(0.4, 6);
    });
  });

  describe("into a vessel (D6)", () => {
    it("⭐ a cup takes the bladder only: filled, and the bowel stays due", async () => {
      const c = body();
      standOn(c);
      const cup = vessel(0.3, "cup");
      c.setBladderL(0.45);
      c.setBowelKg(0.3);
      const done = await go(c, cup);
      expect(done).toMatchObject({ sink: "vessel", vessel: "cup", filled: true, bladder: true, bowel: false });
      expect(cup.getBulkMaterialPath("interior")).toBe(URINE);
      expect(cup.getBulkAmount("interior").rawValue()).toBeCloseTo(0.3, 3);
      expect(c.getBladderL()).toBeCloseTo(0.15, 3); // what would not fit stays
      expect(c.getBowelKg()).toBeCloseTo(0.3, 3);
    });

    it("A cup won't do for that; The cup isn't empty", async () => {
      const c = body();
      const cup = vessel(0.3, "cup");
      c.setBowelKg(0.3);
      const r = await refusal(c, cup, "bowel");
      expect(r).toMatchObject({ reason: "relief-wont-do", facts: { vessel: "cup", article: "a" } });
      c.setBladderL(0.3);
      cup.setBulkMaterial("interior", StuffApi.findByTemplatePath(URINE) as never);
      cup.setBulkAmount("interior", Quantity.of(0.2, "L"));
      expect((await refusal(c, cup, "bladder")).reason).toBe("relief-not-empty");
    });

    it("⭐ a chamber pot takes both, as waste; full, it says so; holding beer, it is not empty", async () => {
      const c = body();
      standOn(c);
      const pot = vessel(2.5, "chamber pot");
      c.setBladderL(0.4);
      c.setBowelKg(0.3);
      const done = await go(c, pot);
      expect(done).toMatchObject({ sink: "vessel", vessel: "chamber pot", filled: false, bladder: true, bowel: true });
      expect(pot.getBulkMaterialPath("interior")).toBe(WASTE);
      expect(c.getBowelKg()).toBe(0);
      pot.setBulkAmount("interior", Quantity.of(2.5, "L"));
      c.setBladderL(0.3);
      expect((await refusal(c, pot)).reason).toBe("relief-vessel-full");
      const beer = StuffApi.findByTemplatePath("/nature/idea/material/test/beer") ?? makeStuffAtPath(() => {
        const m = new Food();
        m.setName("beer");
        return m;
      }, "/nature/idea/material/test/beer");
      const bucket = vessel(10, "bucket");
      bucket.setBulkMaterial("interior", beer as never);
      bucket.setBulkAmount("interior", Quantity.of(1, "L"));
      expect((await refusal(c, bucket)).reason).toBe("relief-not-empty");
    });
  });

  describe("the limit (D5)", () => {
    it("⭐ held at now past the long hold: it goes where it stands, once, plainly", () => {
      const p = body(() => new Holder());
      const g = standOn(p);
      p.setBladderL(0.48);
      p.setUrgentDwellS(18 * 3600 - 300);
      advance(p, 1200);
      expect(self).toContain("You can't hold it any longer.");
      expect(peers.some((l) => l.includes("can't hold it any longer."))).toBe(true);
      expect(g.soilKinds("")).toContain(DirtKinds.URINE);
      expect(p.getBladderL()).toBeLessThan(0.05); // went, and has begun to fill again
      expect(p.getUrgentDwellS()).toBe(0);
      const said = self.filter((l) => l === "You can't hold it any longer.").length;
      advance(p, 1200);
      expect(self.filter((l) => l === "You can't hold it any longer.").length).toBe(said);
    });

    it("an animal that does not hold it never meets the limit: it goes where it stands (W9, D28)", () => {
      const c = body(() => new Creature());
      const floor = standOn(c);
      c.setBladderL(0.48);
      c.setBowelKg(0.3);
      c.setUrgentDwellS(18 * 3600);
      advance(c, 1200);
      expect(self).not.toContain("You can't hold it any longer.");
      expect(c.getBladderL()).toBeLessThan(0.05);
      expect(c.getBowelKg()).toBeLessThan(0.05);
      // On the floor, as urine and manure, nobody's.
      expect(floor.soilLoad("/platform/dirt/urine", "")).toBeGreaterThan(0);
      expect(floor.soilLoad("/platform/dirt/manure", "")).toBeGreaterThan(0);
      expect(floor.hasLeftBy()).toBe(false);
    });
  });

  describe("the 'need' wake (D5)", () => {
    it("⭐ a sleeper that holds it wakes at now — the first need that wakes one", () => {
      const p = body(() => new Holder());
      p.setBladderL(0.48);
      vi.spyOn(p, "isSleeping").mockReturnValue(true);
      const wake = vi.spyOn(p, "wake").mockReturnValue({ ok: true });
      advance(p, 600);
      expect(wake).toHaveBeenCalledWith("need");
    });
  });

  describe("a housetrained kept animal (D28, pulled forward)", () => {
    it("goes off stage at need: no deposit, no hold, never the limit", () => {
      const pilot = body(() => new KeptAnimal());
      pilot.setHousetrained(true);
      const g = standOn(pilot);
      pilot.setBladderL(0.4);
      advance(pilot, 600);
      expect(pilot.getBladderL()).toBe(0);
      expect(pilot.getUrgentDwellS()).toBe(0);
      expect(g.soilKinds("")).toEqual([]);
    });
  });

  describe("a gut infection (D8)", () => {
    function infect(c: Creature, key = "salmonella"): void {
      if (!StuffApi.findByTemplatePath(`/platform/idea/Condition/pathogen/${key}`)) makeStuffAtPath(() => {
        const cond = new Condition();
        cond.setName(`${key}osis`);
        cond.setSignature([{ kind: "reserve", reserve: "hydration", pctPerHour: -4, via: "bowel" }]);
        cond.setPathogenBehavior({ reach: "infect", inoculum: 0.03, infectiousDose: 0.02 } as never);
        return cond;
      }, `/platform/idea/Condition/pathogen/${key}`);
      c.afflict({
        kind: "affliction",
        templatePath: `/platform/idea/Condition/pathogen/${key}`,
        stage: 1,
        elapsed: 0,
        pathogenLoad: 0.6,
        symptomsAt: 0,
      });
    }

    it("⭐ its water leaves by the bowel: a cramp, said each time it comes back", async () => {
      const c = body();
      standOn(c);
      c.noteBodyState();
      infect(c);
      advance(c, 3600);
      expect(c.isCramping()).toBe(true);
      expect(c.getBowelWaterL()).toBeGreaterThan(0);
      expect(c.urgeBand()).toBe("now");
      expect(self).toContain("Your stomach cramps. You need to go now.");
      await go(c, "here");
      expect(c.isCramping()).toBe(false);
      const said = self.filter((l) => l === "Your stomach cramps. You need to go now.").length;
      advance(c, 3600);
      expect(self.filter((l) => l === "Your stomach cramps. You need to go now.").length).toBe(said + 1);
    });

    it("⭐ its waste carries the organism, from this body, onto the floor and the hands; a wash takes it", async () => {
      const c = body();
      stampTemplatePathForTest(c, "/platform/agent/Avatar/carrier");
      const g = standOn(c);
      infect(c);
      c.setBowelKg(0.2);
      await go(c, "here", "bowel");
      expect(g.carriedLoadsAt("").get("salmonella")).toMatchObject({ load: 1 });
      const on = c.handInoculum();
      expect(on.organisms()).toEqual(["salmonella"]);
      expect(on.get("salmonella")?.from).toBe(c.getIdentityPath() ?? c.getTemplatePath());
      c.washHands();
      expect(c.handInoculum().isEmpty()).toBe(true);
    });

    it("⭐ hands that come up clean carry nothing, though a trace of film is left on them (W10)", async () => {
      const c = body();
      stampTemplatePathForTest(c, "/platform/agent/Avatar/carrier-2");
      standOn(c);
      infect(c);
      c.setBowelKg(0.2);
      await go(c, "here", "bowel");
      expect(c.handInoculum().organisms()).toEqual(["salmonella"]);
      // The feces taken off; a trace of something else stays (a soap film's share).
      // (This test body has no hand parts: its hands are its whole site.)
      for (const h of c.handSites().length > 0 ? c.handSites() : [""]) {
        as(c, () => c.removeSoil(DirtKinds.URINE, 1, h, c));
        c.soil(DirtKinds.URINE, 0.01, null, h);
        as(c, () => c.removeSoil(DirtKinds.FECES, 1, h, c));
        expect(c.soilBand(h)).toBe("clean");
        expect(c.soilLoad(DirtKinds.URINE, h)).toBeGreaterThan(0.005);
      }
      expect(c.handInoculum().isEmpty()).toBe(true);
    });

    const SALMONELLA = "/platform/idea/Condition/pathogen/salmonella";
    const affliction = (c: Creature): AfflictionRecord | undefined =>
      c.getConditions().find((r): r is AfflictionRecord => r.kind === "affliction" && r.templatePath === SALMONELLA);

    it("⭐ trace (D19): a meal carried by somebody's hands starts an infection that names them; told once, as it begins", async () => {
      const beats: BeatOccurrence[] = [];
      vi.spyOn(NarrativeLogic.prototype, "occurred").mockImplementation(async (occ: readonly BeatOccurrence[]) => {
        beats.push(...occ);
      });
      const cook = "/platform/agent/Avatar/cook";
      const sick = body();
      stampTemplatePathForTest(sick, "/platform/agent/Avatar/sick");
      infect(sick);
      // An infection grows by its row's logistic law (the `infection` kind's).
      StuffApi.findByTemplatePath<Condition>(SALMONELLA)!.setProgression({ law: "logistic" } as never);
      sick.relieve(affliction(sick)!);
      sick.takeInPathogens(
        { salmonella: 0.5 },
        { handCarried: { salmonella: { load: 0.5, from: cook, actId: null } } } as never,
      );
      const rec = affliction(sick);
      expect(rec?.carriedFrom).toBe(cook);
      advance(sick, 600);
      sick.getConditions();
      await new Promise((r) => setTimeout(r, 5));
      expect(beats.map((b) => [b.beat, b.roles, b.params.organism])).toEqual([
        ["trace", { carrier: cook, sick: "/platform/agent/Avatar/sick" }, "salmonella"],
      ]);
      expect(affliction(sick)?.carriedFrom).toBeUndefined();
      advance(sick, 600);
      sick.getConditions();
      await new Promise((r) => setTimeout(r, 5));
      expect(beats).toHaveLength(1);
    });

    it("trace: your own hands in your own food names nobody", () => {
      const c = body();
      stampTemplatePathForTest(c, "/platform/agent/Avatar/self-cook");
      infect(c);
      c.relieve(affliction(c)!);
      c.takeInPathogens(
        { salmonella: 0.5 },
        { handCarried: { salmonella: { load: 0.5, from: "/platform/agent/Avatar/self-cook", actId: null } } } as never,
      );
      expect(affliction(c)?.carriedFrom).toBeUndefined();
    });
  });
});

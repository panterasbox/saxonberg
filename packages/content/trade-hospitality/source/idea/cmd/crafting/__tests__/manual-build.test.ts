/**
 * Manual-build verbs as engaged activities — the integration capstone.
 *
 * Drives the real controllers (`pour` / `strain`) via direct `execute`
 * over hand-built models, then advances the game clock to fire the
 * engaged completion. Covers the plan's P4 ACs: a step claims/releases
 * the `hands` slot; the effect lands **at completion** (not dispatch);
 * matter is conserved across a build (bottles drain by the poured
 * measure; the strain conserves into the glass); the terminal step mints
 * a graded, stamped drink via the one quality model; and a barge-in
 * (cancel) mid-step leaves partial matter standing (the step's effect
 * never lands).
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import PourController from "@saxonberg/server/mud/platform/idea/cmd/bulk/PourController";
import StrainController from "../StrainController";
import { CommandApi } from "@saxonberg/server/mud/api/command";
import type { CommandContext } from "@saxonberg/server/mud/api/command";
import type { MqlOneResult } from "@saxonberg/server/mud/api/mql";
import { CommandDefinition } from "@saxonberg/server/mud/lib/command/CommandDefinition";
import { SchedulerApi } from "@saxonberg/server/mud/api/scheduler";
import { WorldClockApi } from "@saxonberg/server/mud/api/worldclock";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { BulkableApi } from "@saxonberg/server/mud/api/bulk";
import type { GradeBand } from "@saxonberg/server/mud/lib/craft/Grade";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { mockPersistenceStore } from "@saxonberg/server/mud/platform/idea/cmd/crafting/__tests__/branch-fixtures";
import { Quantity } from "@saxonberg/server/mud/lib/quantity";
import Food from "@saxonberg/server/mud/platform/idea/material/Food";
import { Idea } from "@saxonberg/server/mud/lib/stuff/Idea";
import { EventApi } from "@saxonberg/server/mud/api/event";
import EventRegistry from "@saxonberg/server/mud/platform/idea/registry/EventRegistry";
import { CommandGiverMixin } from "@saxonberg/server/mud/lib/command/CommandGiver";
import { EngagedMixin } from "@saxonberg/server/mud/lib/activity/Engaged";
import { SensorMixin } from "@saxonberg/server/mud/lib/message/Sensor";
import { ContainerMixin } from "@saxonberg/server/mud/lib/spatial/Container";
import { ContainableMixin } from "@saxonberg/server/mud/lib/spatial/Containable";
import GradedReceptacle from "@saxonberg/server/mud/platform/thing/GradedReceptacle";
import CraftVessel from "@saxonberg/server/mud/platform/thing/CraftVessel";
import CocktailShaker from "../../../../thing/CocktailShaker";
import RecipeCatalogue from "@saxonberg/server/mud/platform/idea/catalogue/RecipeCatalogue";
import { rememberDisciplines } from "@saxonberg/server/mud/lib/advancement/__tests__/discipline-fixtures";
import { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import {
  makeStuff,
  makeStuffAtPath,
} from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import { TestHarnessApi } from "@saxonberg/server/mud/api/test-harness";

const GIN = "/nature/idea/material/spirit/gin";
const VERMOUTH = "/nature/idea/material/spirit/vermouth";
const MARTINI_MAT = "/nature/idea/material/cocktail/martini";
const MIXED_MAT = "/platform/idea/material/blend";
const BITTERS = "/nature/idea/material/bitters";

class TestActor extends CommandGiverMixin(
  SensorMixin(EngagedMixin(ContainerMixin(ContainableMixin(Idea)))),
) {
  protected handleMessage(): void {}
  protected handleEnvelope(): void {}
}

let store: Record<string, Record<string, unknown>[]>;

function registerMaterial(
  path: string,
  name: string,
  tags: string[],
  servingKg = 0,
): void {
  makeStuffAtPath(() => {
    const m = new Food();
    m.setName(name);
    m.setTags(tags);
    m.setKeywords(tags.slice(-1)); // primary keyword = the category tag
    // ⭐ A pour is one serving (re-plan R1-D4): the row's bar measure at
    // its density — 60 ml of gin, 10 ml of dry vermouth, 2 ml of bitters.
    m.setDensity(Quantity.of(1000, "kg/m³"));
    if (servingKg > 0) m.setServingKg(servingKg);
    return m;
  }, path);
}

function makeBottle(materialPath: string, band: string, amountL: number) {
  const b = makeStuff(() => new GradedReceptacle());
  (b as unknown as { interiorBulk: boolean }).interiorBulk = true;
  (b as unknown as { interiorMaterial: string }).interiorMaterial = materialPath;
  b.setInteriorCapacity(Quantity.of(1, "L"));
  b.setInteriorAmount(Quantity.of(amountL, "L"));
  // The gin's grade is the GIN's — its payload's (matter-model-overlaps D2).
  BulkableApi.slotFor(b, undefined)!.setPayload({ grade: band as GradeBand });
  return b;
}

function makeGlass() {
  const g = makeStuff(() => new CraftVessel());
  (g as unknown as { interiorBulk: boolean }).interiorBulk = true;
  g.setInteriorCapacity(Quantity.of(0.3, "L"));
  return g;
}

const stubCommand = CommandDefinition.fromYaml(
  "verbs: [pour]\ncontroller: x\ndescription: d\n",
  "<test>",
);

function makeContext(actor: TestActor, room: Stuff, verb: string): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: actor as never,
    location: room as never,
    commandText: verb,
    executionId: "t",
    commandId: "t",
    verb,
    command: stubCommand,
  });
}

/** Build an MqlOneResult-shaped model field. */
function ref(stuff: Stuff | null, raw: string): MqlOneResult {
  return { stuff, raw } as unknown as MqlOneResult;
}

let room: TestActor;
let actor: TestActor;

beforeEach(async () => {
  store = { recipes: [] };
  WorldClockApi._resetForTesting();
  WorldClockApi.setScale(1);
  WorldClockApi._setNowProviderForTesting(() => 1000);
  SchedulerApi._clearAllForTesting();
  StuffApi.clearAll();
  // The scheduler subscribes to StuffDestructed (the host-destruction hook)
  // on start → the EventRegistry must be bootstrapped.
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, "/platform/idea/registry/EventRegistry");
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
  mockPersistenceStore(store);

  registerMaterial(GIN, "house gin", ["spirit", "gin"], 0.06);
  registerMaterial(VERMOUTH, "dry vermouth", ["spirit", "vermouth"], 0.01);
  registerMaterial(BITTERS, "bitters", ["bitters"], 0.002);
  registerMaterial(MARTINI_MAT, "martini", ["cocktail"]);
  registerMaterial(MIXED_MAT, "mixed drink", ["cocktail"]);

  store.recipes!.push({
    recipeId: "martini",
    name: "Gin Martini",
    keywords: ["martini"],
    inputSlots: [
      { slot: "base", category: "gin", minGrade: "fair", measureL: 0.06 },
      { slot: "mod", category: "vermouth", minGrade: "fair", measureL: 0.01 },
    ],
    toolCapabilities: ["mixing-glass"],
    outputTemplate: "/trade/hospitality/thing/serving-vessel/coupe",
    outputMaterial: MARTINI_MAT,
    baseGradeBand: "",
  });
  const catalogue = makeStuffAtPath(
    () => new RecipeCatalogue(),
    "/platform/idea/catalogue/RecipeCatalogue",
  );
  await catalogue.warm();
  // CraftingApi's other need, the discipline dictionary — stood at boot
  // in a running world. Left cold, the Api gate stands it on the strain's
  // completion, which lands the mint after the test has looked.
  await rememberDisciplines();

  room = makeStuff(() => new TestActor());
  actor = makeStuff(() => new TestActor());
  ContainmentApi.move(actor, room);
});

afterEach(() => {
  SchedulerApi._clearAllForTesting();
  WorldClockApi._resetForTesting();
  vi.restoreAllMocks();
});

async function flush(): Promise<void> {
  // Drain all microtasks queued by a completion (incl. strain's async
  // mint chain) by bouncing off a real macrotask.
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

describe("pour as an engaged activity", () => {
  it("claims the hands slot, then debits + banks at completion (not dispatch)", async () => {
    const bottle = makeBottle(GIN, "fine", 0.7);
    const shaker = makeStuff(() => new CocktailShaker());
    ContainmentApi.move(bottle, room);
    ContainmentApi.move(shaker, room);

    const controller = makeStuff(() => new PourController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute({ source: ref(bottle, "gin"), target: ref(shaker, "shaker") } as never, ctx$)))(makeContext(actor, room, "pour"));

    // Engaged immediately; the effect has NOT landed yet.
    expect(actor.hasEngagement("hands")).toBe(true);
    expect(shaker.isBuildEmpty()).toBe(true);
    expect(BulkableApi.slotFor(bottle, undefined)!.getAmount().rawValue()).toBeCloseTo(0.7, 6);

    // Complete on the game clock: debit one serving of gin (0.06), bank a
    // gin contribution.
    WorldClockApi._advanceForTesting(3000);
    await flush();

    expect(actor.hasEngagement("hands")).toBe(false); // slot released
    expect(BulkableApi.slotFor(bottle, undefined)!.getAmount().rawValue()).toBeCloseTo(0.64, 6);
    expect(shaker.getContributions()).toHaveLength(1);
    // ⭐ The contribution carries the material's AUTHORED TAGS, which is
    // what a recipe slot matches on. It used to carry a `category`
    // synthesized from the material's first keyword — see
    // docs/antipatterns.md § Keywords Where You Mean Identity.
    expect(shaker.getContributions()[0]).toMatchObject({ gradeBand: "fine" });
    expect(shaker.getContributions()[0]!.tags).toContain("gin");
  });

  it("a second build step conflicts while the hands slot is held", async () => {
    const bottle = makeBottle(GIN, "fine", 0.7);
    const shaker = makeStuff(() => new CocktailShaker());
    ContainmentApi.move(bottle, room);
    ContainmentApi.move(shaker, room);
    const controller = makeStuff(() => new PourController());

    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute({ source: ref(bottle, "gin"), target: ref(shaker, "shaker") } as never, ctx$)))(makeContext(actor, room, "pour"));
    const ctx2 = makeContext(actor, room, "pour");
    await TestHarnessApi.actAs(ctx2.commandGiver, () => makeStuff(() => new PourController()).execute(
      { source: ref(bottle, "gin"), target: ref(shaker, "shaker") } as never,
      ctx2,
    ));
    expect(
      ctx2.getNotes().some((n) => n.kind === "controller-rejected"),
    ).toBe(true);
  });

  it("a barge-in (cancel) mid-pour leaves the matter standing (no debit)", async () => {
    const bottle = makeBottle(GIN, "fine", 0.7);
    const shaker = makeStuff(() => new CocktailShaker());
    ContainmentApi.move(bottle, room);
    ContainmentApi.move(shaker, room);

    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new PourController()).execute({ source: ref(bottle, "gin"), target: ref(shaker, "shaker") } as never, ctx$)))(makeContext(actor, room, "pour"));
    // Barge in before the pour completes.
    SchedulerApi.cancelAll(actor);
    WorldClockApi._advanceForTesting(3000);
    await flush();

    // The pour's effect never landed: bottle full, build empty.
    expect(BulkableApi.slotFor(bottle, undefined)!.getAmount().rawValue()).toBeCloseTo(0.7, 6);
    expect(shaker.isBuildEmpty()).toBe(true);
  });
});

describe("a pour is one serving (re-plan R1-D4)", () => {
  async function pourOnce(materialPath: string, amount?: string): Promise<number> {
    const bottle = makeBottle(materialPath, "fine", 0.7);
    const shaker = makeStuff(() => new CocktailShaker());
    ContainmentApi.move(bottle, room);
    ContainmentApi.move(shaker, room);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new PourController()).execute({
        source: ref(bottle, "x"),
        target: ref(shaker, "shaker"),
        ...(amount ? { amount } : {}),
      } as never, ctx$)))(makeContext(actor, room, "pour"));
    WorldClockApi._advanceForTesting(3000);
    await flush();
    return shaker.getBuildVolumeL();
  }

  it("gin pours 60 ml, dry vermouth 10 ml, bitters 2 ml", async () => {
    expect(await pourOnce(GIN)).toBeCloseTo(0.06, 6);
    expect(await pourOnce(VERMOUTH)).toBeCloseTo(0.01, 6);
    expect(await pourOnce(BITTERS)).toBeCloseTo(0.002, 6);
  });

  it("`--amount 30ml` measures instead", async () => {
    expect(await pourOnce(VERMOUTH, "30ml")).toBeCloseTo(0.03, 6);
  });
});

describe("strain as the terminal mint", () => {
  it("conserves a full build into a graded, stamped drink", async () => {
    const gin = makeBottle(GIN, "fine", 0.7);
    const vermouth = makeBottle(VERMOUTH, "fair", 0.7);
    const shaker = makeStuff(() => new CocktailShaker());
    const glass = makeGlass();
    for (const s of [gin, vermouth, shaker, glass]) ContainmentApi.move(s, room);

    // Pour gin, then vermouth (two completed engaged steps).
    for (const bottle of [gin, vermouth]) {
      await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new PourController()).execute({ source: ref(bottle, "x"), target: ref(shaker, "shaker") } as never, ctx$)))(makeContext(actor, room, "pour"));
      WorldClockApi._advanceForTesting(3000);
      await flush();
    }
    // Conservation: each bottle drained one serving — gin 0.06, vermouth
    // 0.01 — and the buffer holds 0.07, the martini's own proportion.
    expect(BulkableApi.slotFor(gin, undefined)!.getAmount().rawValue()).toBeCloseTo(0.64, 6);
    expect(BulkableApi.slotFor(vermouth, undefined)!.getAmount().rawValue()).toBeCloseTo(0.69, 6);
    expect(shaker.getBuildVolumeL()).toBeCloseTo(0.07, 6);

    // Strain into the glass.
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new StrainController()).execute({ vessel: ref(shaker, "shaker"), glass: ref(glass, "glass") } as never, ctx$)))(makeContext(actor, room, "strain"));
    WorldClockApi._advanceForTesting(2500);
    await flush();

    // Terminal: the glass is a graded, recipe-stamped martini; buffer cleared.
    expect(MixinApi.isCrafted(glass)).toBe(true);
    const slot = BulkableApi.slotFor(glass, undefined)!;
    expect(slot.getMaterialPath()).toBe(MARTINI_MAT);
    expect(slot.getAmount().rawValue()).toBeCloseTo(0.07, 6); // mass conserved
    // The mark is the DRINK's — its payload's (matter-model-overlaps D2).
    expect(slot.getPayload()?.grade).toBe("fair");
    expect(slot.getPayload()?.craftedAt).toBeTypeOf("number");
    expect((glass as unknown as { getMaker(): string }).getMaker()).toBe("");
    expect(shaker.isBuildEmpty()).toBe(true);
  });
});

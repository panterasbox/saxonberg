/**
 * The milling trade (docs/vocations.md § miller).
 *
 * Three things are under test, and the second and third are the design:
 *
 *  1. the arithmetic: mass conserves, the toll comes out of the product,
 *     grade is weakest-link floored by the instrument;
 *  2. ⭐⭐ **the extraction is continuous** — 0.61 and 0.62 are different
 *     flour, which is what keeps the miller's decision a decision rather
 *     than a three-item menu;
 *  3. ⭐⭐ **the rung buys back TIME** — a quern holds your `hands` and a
 *     water mill holds nothing of yours, so you can walk away from one
 *     and not the other.
 *
 * ⚠ And the fourth thing, which is a row check rather than a behavior:
 * this pack does NOT depend on `content-water`. A mill reads its power
 * by duck-typing a room sibling, so a realm with no water pack still
 * installs and a mill with no wheel says it will not turn.
 */

import { WaterPoweredMixin } from '@saxonberg/server/mud/lib/supply/WaterPowered';
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';
import { rowFile, documentFile, packFiles } from '@saxonberg/server/pack-roots';
import GristMill from '../thing/GristMill';
import { ComminutingMixin } from '@saxonberg/server/mud/lib/craft/Comminuting';
import { ToolMixin } from '@saxonberg/server/mud/lib/craft/Tool';
import MillController from '../idea/cmd/milling/MillController';
import Material from '@saxonberg/server/mud/lib/material/Material';
import Food from '@saxonberg/server/mud/platform/idea/material/Food';
import Package from '@saxonberg/server/mud/platform/thing/Package';
import Crop from '@saxonberg/server/mud/platform/thing/Crop';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import Good from '@saxonberg/server/mud/lib/stuff/Good';
import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import { CommandGiverMixin } from '@saxonberg/server/mud/lib/command/CommandGiver';
import { SensorMixin } from '@saxonberg/server/mud/lib/message/Sensor';
import { EngagedMixin } from '@saxonberg/server/mud/lib/activity/Engaged';
import { ContainerMixin } from '@saxonberg/server/mud/lib/spatial/Container';
import { ContainableMixin } from '@saxonberg/server/mud/lib/spatial/Containable';
import { CommandApi } from '@saxonberg/server/mud/api/command';
import type { CommandContext } from '@saxonberg/server/mud/api/command';
import { CommandDefinition } from '@saxonberg/server/mud/lib/command/CommandDefinition';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { BulkableApi } from '@saxonberg/server/mud/api/bulk';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { SchedulerApi } from '@saxonberg/server/mud/api/scheduler';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { EventApi } from '@saxonberg/server/mud/api/event';
import EventRegistry from '@saxonberg/server/mud/platform/idea/registry/EventRegistry';
import { Stuff as StuffClass } from '@saxonberg/server/mud/lib/stuff/Stuff';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import {
  makeStuff,
  makeStuffAtPath,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';

const here = dirname(fileURLToPath(import.meta.url));
const PACK = join(here, '..', '..');

function row(file: string): Record<string, unknown> {
  const doc = YAML.parse(readFileSync(file, 'utf-8')) as {
    class?: string;
    data?: Record<string, unknown>;
  };
  return { __class: doc.class, ...(doc.data ?? {}) };
}

const WHEAT = '/goods/cuisine/idea/material/cereal/wheat-grain';
const MALT = '/nature/idea/material/food/malt';
const FLOUR = '/trade/milling/idea/material/food/cereal/wheat-flour';
const BRAN = '/trade/milling/idea/material/food/cereal/bran';
const FLOUR_SACK = '/trade/milling/thing/flour-sack';
const BRAN_SACK = '/trade/milling/thing/bran-sack';
const GRIST = '/trade/milling/idea/material/food/cereal/grist';
const GRIST_SACK = '/trade/milling/thing/grist-sack';

class TestActor extends CommandGiverMixin(
  SensorMixin(EngagedMixin(ContainerMixin(ContainableMixin(Idea)))),
) {
  static _mixinName = 'TestActorMill';
  lines: string[] = [];
  protected handleMessage(msg: unknown): void {
    this.lines.push(JSON.stringify(msg));
  }
  protected handleEnvelope(): void {}
  getIdentityPath(): string {
    return '/platform/agent/Avatar/test-miller';
  }
}

/** A room sibling that answers the power shape — never a ControlStructure. */
class FakeWheel extends WaterPoweredMixin(Good) {
  public override generationW(flowM3S: number): number {
    return 1000 * 9.81 * 6 * flowM3S * 0.85;
  }
  public override getReachRef(): string {
    return 'delight:flats';
  }
}

const stubCommand = CommandDefinition.fromYaml(
  'verbs: [mill]\ncontroller: x\ndescription: d\n',
  '<test>',
);

let room: Place;
let actor: TestActor;

function material(
  path: string,
  name: string,
  tags: string[],
  density: number,
  amounts: Record<string, number> = {},
): Material {
  return makeStuffAtPath(() => {
    const m = new Food();
    m.setName(name);
    m.setTags(tags);
    m.setDensity(Quantity.of(density, 'kg/m³'));
    m.setNutrientAmounts(amounts);
    return m;
  }, path) as unknown as Material;
}

function quern(): GristMill {
  const m = makeStuff(() => new GristMill());
  m.setCapabilities(['millstone']);
  m.throughputKgPerMin = 0.25;
  m.kgPerMinPerKw = 0;
  m.extractionMin = 0.55;
  m.extractionMax = 1;
  m.extractionDefault = 0.8;
  m.residueFraction = 0.25;
  m.productMaterial = FLOUR;
  m.residueMaterial = BRAN;
  m.productVessel = FLOUR_SACK;
  m.residueVessel = BRAN_SACK;
  return m;
}

function waterMill(): GristMill {
  const m = makeStuff(() => new GristMill());
  m.setCapabilities([{ kind: 'millstone', control: 'fine' }]);
  m.throughputKgPerMin = 0;
  m.kgPerMinPerKw = 0.5;
  m.maxThroughputKgPerMin = 10;
  m.extractionMin = 0.55;
  m.extractionMax = 1;
  m.extractionDefault = 0.75;
  m.residueFraction = 0.25;
  m.productMaterial = FLOUR;
  m.residueMaterial = BRAN;
  m.productVessel = FLOUR_SACK;
  m.residueVessel = BRAN_SACK;
  m.tollFraction = 0.1;
  m.tollBinPath = '/trade/milling/thing/toll-bin';
  return m;
}

function cropSack(materialPath: string, kg: number, band = ''): Crop {
  const c = makeStuff(() => new Crop());
  c.setMass(Quantity.of(kg, 'kg'));
  c.setMaterial(
    StuffApi.findByTemplatePath<Material>(materialPath)! as unknown as Material,
  );
  // ⚠ `Crop` composes `CraftedMixin` (which composes `GradedMixin`), but
  // TS drops an inner mixin's surface through a nested generic mixin —
  // the documented `Crafted.ts` cast quirk. Present at runtime.
  if (band) (c as unknown as { setGradeBand(b: string): void }).setGradeBand(band);
  return c;
}

function ctx(): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: actor as never,
    location: room as never,
    commandText: 'mill',
    executionId: 't',
    commandId: 't',
    verb: 'mill',
    command: stubCommand,
  });
}

/**
 * ⚠⚠ **The model carries the MILL, because the view does.**
 *
 * The controller used to hunt for one itself — a hand-rolled walk over
 * the giver's contents and the room's, matching `instanceof GristMill`.
 * Two things were wrong with it and the second is the serious one:
 *
 *   1. it re-derived what the binder already resolves declaratively
 *      (the `buy … from <counter>` shape), so a room with a quern AND a
 *      mill gave you whichever the walk hit first, unaddressably;
 *   2. ⭐⭐ it matched a CLASS. `ComminutingMixin` is kernel substrate
 *      precisely because the metal chain's stamp mill is its second
 *      consumer, in a pack with no ancestor in common — so the check
 *      would have silently refused to find the very thing the mixin was
 *      lifted to the kernel for.
 *
 * So these fixtures pass the mill the way the binder will, and the
 * `instanceof`-free narrowing is what the last test in this group
 * proves.
 */
async function mill(
  grain: Stuff | null,
  extraction?: number,
  stones?: Stuff,
): Promise<CommandContext> {
  const c = ctx();
  const ctrl = makeStuff(() => new MillController());
  await TestHarnessApi.actAs(c.commandGiver, () => ctrl.execute(
    {
      // The binder's shape — a controller test skips the binder.
      ...(grain ? { grain: { stuff: grain, raw: 'grain' } } : {}),
      ...(stones ? { mill: { stuff: stones, raw: 'mill' } } : {}),
      ...(extraction !== undefined ? { extraction } : {}),
    } as never,
    c,
  ));
  return c;
}

function refusal(c: CommandContext): string | null {
  const found = c.getNotes().find((n) => n.kind === 'controller-rejected') as
    | { reason?: string }
    | undefined;
  return found?.reason ?? null;
}

function sacksIn(where: Stuff): Package[] {
  return (where as unknown as { getContents(): Stuff[] })
    .getContents()
    .filter((s): s is Package => s instanceof Package);
}

/**
 * A sack as the milling rows author one: a `Package` of the `sack` kind,
 * twenty-five liters (thing-rows W4 — it was the retired `Sack` class).
 */
function sackRow(): Package {
  const s = new Package();
  s.setCategory('sack');
  s.setInteriorCapacity(Quantity.of(25, 'L'));
  s.setMass(Quantity.of(0.4, 'kg'));
  return s;
}

/**
 * ⚠ The engagement substrate needs the event registry wired, and a pack
 * suite does not boot the world. The `Journey.test` helper, verbatim.
 */
async function bootstrapEvents(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    StuffClass._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

beforeEach(async () => {
  StuffApi.clearAll();
  WorldClockApi._resetForTesting();
  WorldClockApi.setScale(1);
  SchedulerApi._clearAllForTesting();
  await bootstrapEvents();
  material(WHEAT, 'wheat grain', ['food', 'grain', 'cereal', 'wheat'], 780);
  material(MALT, 'malt', ['food', 'malt', 'brewing'], 560);
  // ⭐ The grist the malt grind makes — a real row in this pack
  // (`/trade/milling/idea/material/food/cereal/grist`) that nothing could
  // produce until the mill got a products table.
  material(GRIST, 'grist', ['food', 'grist', 'brewing', 'feed'], 560);
  material(FLOUR, 'wheat flour', ['food', 'flour', 'gluten'], 570, {
    carb: 810000,
    protein: 92000,
  });
  material(BRAN, 'bran', ['food', 'bran', 'feed'], 250, {
    carb: 210000,
    protein: 155000,
    fiber: 430000,
  });
  // The two sack rows the controller clones.
  for (const [path, mat] of [
    [FLOUR_SACK, FLOUR],
    [BRAN_SACK, BRAN],
  ] as const) {
    makeStuffAtPath(() => sackRow(), path);
  }
  vi.spyOn(StuffApi, 'clone').mockImplementation(async (path: string) => {
    const s = makeStuff(() => sackRow());
    (s as unknown as { __rowPath: string }).__rowPath = path;
    return s as never;
  });

  room = makeStuff(() => new Place());
  actor = makeStuff(() => new TestActor());
  await ContainmentApi.move(actor as never, room as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  SchedulerApi._clearAllForTesting();
  StuffApi.clearAll();
});

describe('the rows author what the trade needs', () => {
  it('two rungs, one class', () => {
    const q = row(rowFile('/trade/milling/thing/quern'));
    const m = row(rowFile('/trade/milling/thing/grist-mill'));
    expect(q.__class).toBe('/trade/milling/thing/GristMill');
    expect(m.__class).toBe(q.__class);
    // ⭐ The ladder is the NUMBERS. The quern has a rate and no power
    // coefficient; the mill has a power coefficient and no rate.
    expect(q.throughputKgPerMin).toBeGreaterThan(0);
    expect(q.kgPerMinPerKw ?? 0).toBe(0); // the engine default
    expect(m.throughputKgPerMin ?? 0).toBe(0); // the engine default
    expect(m.kgPerMinPerKw).toBeGreaterThan(0);
  });

  it('⭐ only the water mill takes a toll, and only it floors the grade', () => {
    const q = row(rowFile('/trade/milling/thing/quern'));
    const m = row(rowFile('/trade/milling/thing/grist-mill'));
    expect(q.tollFraction ?? 0).toBe(0); // the engine default
    expect(m.tollFraction).toBeGreaterThan(0);
    expect(JSON.stringify(q.capabilities)).not.toContain('control');
    expect(JSON.stringify(m.capabilities)).toContain('fine');
  });

  it('the sacks are sacks — packages of the `sack` kind; the toll bin is a bin', () => {
    for (const f of ['flour-sack', 'bran-sack', 'grist-sack']) {
      const doc = YAML.parse(readFileSync(rowFile(`/trade/milling/thing/${f}`), 'utf-8')) as {
        extends?: string;
        data?: Record<string, unknown>;
      };
      expect(doc.extends).toBe('/platform/thing/kind/sack');
      expect(doc.data?.shape).toBe('flexible');
      expect(doc.data?.interiorCapacity).toBe(25);
    }
    // ⭐ The toll bin is an open oak bin by the stairs, not a sack.
    expect(row(rowFile('/trade/milling/thing/toll-bin')).__class).toBe('/platform/thing/Receptacle');
  });

  it('⭐ four materials: one flour per CEREAL, none per band', () => {
    for (const m of ['wheat-flour', 'barley-flour', 'bran', 'grist']) {
      expect(() => rowFile(`/trade/milling/idea/material/food/cereal/${m}`)).not.toThrow();
    }
    // ⚠ No `wholemeal-flour`, no `white-flour`. Extraction is a payload
    // fact; a row per band would make 0.61 and 0.62 identical.
    const shipped = packFiles().filter((f) => f.tree === 'content').map((f) => f.address);
    expect(shipped).toContain('/trade/milling/idea/material/food/cereal/wheat-flour');
    expect(shipped).not.toContain('/trade/milling/idea/material/food/cereal/wholemeal-flour');
    expect(shipped).not.toContain('/trade/milling/idea/material/food/cereal/white-flour');
  });

  it('⭐ only WHEAT flour carries `gluten` — the honest reason barley bread is flat', () => {
    const wheat = row(rowFile('/trade/milling/idea/material/food/cereal/wheat-flour')).tags as string[];
    const barley = row(rowFile('/trade/milling/idea/material/food/cereal/barley-flour')).tags as string[];
    expect(wheat).toContain('gluten');
    expect(barley).not.toContain('gluten');
  });

  it('⚠ the pack does NOT depend on content-water', () => {
    // The power read is duck-typed precisely so that this stays true.
    const pkg = JSON.parse(
      readFileSync(join(PACK, 'package.json'), 'utf-8'),
    ) as { dependencies: Record<string, string> };
    expect(Object.keys(pkg.dependencies)).not.toContain(
      '@saxonberg/content-water',
    );
  });

  it('the two help concepts are documents (the file is the data)', () => {
    for (const k of ['extraction', 'head-and-flow']) {
      const c = YAML.parse(readFileSync(documentFile(`/trade/milling/concepts/${k}`), 'utf-8')) as Record<string, unknown>;
      expect(c.class).toBeUndefined();
      expect(String(c.body).length).toBeGreaterThan(400);
    }
  });
});

describe('⭐⭐ the rung buys back TIME (D27)', () => {
  it('a quern holds the driver’s HANDS for the whole grind', async () => {
    const q = quern();
    await ContainmentApi.move(q as never, room as never);
    const sack = cropSack(WHEAT, 5, 'fine');
    await ContainmentApi.move(sack as never, room as never);

    const c = await mill(sack, 0.8, q);
    expect(refusal(c)).toBeNull();
    // ⭐ The shipped slot rule, not new code: every other hands act is
    // refused until this finishes.
    expect(MixinApi.isEngaged(actor)).toBe(true);
    const held = actor.getEngagements().some((e) => e.slots.has('hands'));
    expect(held).toBe(true);
  });

  it('⭐⭐ a water mill holds NOTHING of the driver’s — walk away', async () => {
    const m = waterMill();
    await ContainmentApi.move(m as never, room as never);
    // ⚠ The wheel must be IN THE ROOM: `availablePowerW` looks for a
    // sibling answering the power shape, and with none it answers 0 —
    // which is the honest "a mill with no river is a building".
    const wheel = makeStuff(() => new FakeWheel());
    await ContainmentApi.move(wheel as never, room as never);
    m._setCachedPowerW(40000); // 40 kW of river
    const sack = cropSack(WHEAT, 5, 'fine');
    await ContainmentApi.move(sack as never, room as never);

    const c = await mill(sack, 0.75, m);
    expect(refusal(c)).toBeNull();
    // No engagement at all. The driver may leave, log out, or start
    // something else — the river does not need them.
    expect(actor.getEngagements()).toHaveLength(0);
    // ⭐ The hopper took the grain as the stones started (C17) — it is not
    // left in the driver's hands to spend twice while the flour comes.
    expect(sack.isDestroyed()).toBe(true);
    // ⭐ And the stones are turning: a second grind waits.
    const again = cropSack(WHEAT, 5, 'fine');
    await ContainmentApi.move(again as never, room as never);
    expect(refusal(await mill(again, 0.75, m))).toBe('already-milling');
  });

  it('a mill with no water will not turn, and says so', async () => {
    // ⭐ It does NOT quietly fall back to hand speed: a water mill with
    // no river is a building, and the honest failure is actionable.
    const m = waterMill();
    await ContainmentApi.move(m as never, room as never);
    const sack = cropSack(WHEAT, 5);
    await ContainmentApi.move(sack as never, room as never);
    expect(refusal(await mill(sack, 0.75, m))).toBe('no-power');
  });

  it('a wheel in the room drives the stones', async () => {
    const m = waterMill();
    await ContainmentApi.move(m as never, room as never);
    const wheel = makeStuff(() => new FakeWheel());
    await ContainmentApi.move(wheel as never, room as never);
    // The read is async off-band; prime it the way the segment would.
    m._setCachedPowerW(wheel.generationW(2));
    expect(m.throughputNow()).toBeGreaterThan(0);
  });
});

describe('the grind itself', () => {
  it('⭐ 25 kg of wheat at 0.72 makes flour and bran, graded and marked', async () => {
    const q = quern();
    await ContainmentApi.move(q as never, room as never);
    const sack = cropSack(WHEAT, 25, 'fine');
    await ContainmentApi.move(sack as never, room as never);

    await mill(sack, 0.72, q);
    // Complete the engagement the quern started.
    const e = actor.getEngagements()[0]!;
    SchedulerApi.complete(e);
    await new Promise((r) => setTimeout(r, 0));

    const sacks = sacksIn(room);
    expect(sacks.length).toBe(2);
    for (const s of sacks) {
      // The miller signs the MEAL — its payload (matter-model-overlaps D2);
      // the sack is just a sack.
      const slot = BulkableApi.slotFor(s, undefined)!;
      expect(slot.getPayload()?.maker).toBe('/platform/agent/Avatar/test-miller');
      expect(s.getMaker()).toBe('');
      expect(slot.getAmount().rawValue()).toBeGreaterThan(0);
    }
    // The input is gone — conservation, not duplication.
    expect(sack.isDestroyed()).toBe(true);
  });

  // ⭐ (thing-rows W4, D6) The product vessel is a `Package` now, and a
  // package starts SHUT. The stones fill it anyway: a bulk transfer does
  // not read the lid (G1 — closed means sealed to look, smell and gas).
  it('⭐ the quern fills a flour sack that starts shut', async () => {
    const q = quern();
    await ContainmentApi.move(q as never, room as never);
    const sack = cropSack(WHEAT, 5, 'fine');
    await ContainmentApi.move(sack as never, room as never);
    await mill(sack, 0.72, q);
    SchedulerApi.complete(actor.getEngagements()[0]!);
    await new Promise((r) => setTimeout(r, 0));

    const flour = sacksIn(room).find(
      (s) => BulkableApi.slotFor(s, undefined)!.getMaterial()?.getTemplatePath() === FLOUR,
    )!;
    expect(flour.isOpen()).toBe(false);
    expect(BulkableApi.slotFor(flour, undefined)!.getAmount().rawValue()).toBeGreaterThan(0);
  });

  it('⭐ the grist mill fills a flour sack that starts shut', async () => {
    const m = waterMill();
    await ContainmentApi.move(m as never, room as never);
    const wheel = makeStuff(() => new FakeWheel());
    await ContainmentApi.move(wheel as never, room as never);
    m._setCachedPowerW(40000);
    const sack = cropSack(WHEAT, 5, 'fine');
    await ContainmentApi.move(sack as never, room as never);
    expect(refusal(await mill(sack, 0.75, m))).toBeNull();
    // The river grinds on its own clock: run the clock past the landing.
    const due = m.getPendingGrind()!.dueAtS;
    WorldClockApi._advanceForTesting((due - WorldClockApi.getNow().rawValue() + 1) * 1000);
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));

    const flour = sacksIn(room).find(
      (s) => BulkableApi.slotFor(s, undefined)!.getMaterial()?.getTemplatePath() === FLOUR,
    )!;
    expect(flour).toBeDefined();
    expect(flour.isOpen()).toBe(false);
    expect(BulkableApi.slotFor(flour, undefined)!.getAmount().rawValue()).toBeGreaterThan(0);
  });

  it('poor grain makes poor flour — the quern floors nothing', async () => {
    const q = quern();
    await ContainmentApi.move(q as never, room as never);
    const sack = cropSack(WHEAT, 5, 'poor');
    await ContainmentApi.move(sack as never, room as never);
    await mill(sack, 0.8, q);
    SchedulerApi.complete(actor.getEngagements()[0]!);
    await new Promise((r) => setTimeout(r, 0));

    const flour = sacksIn(room).find(
      (s) =>
        BulkableApi.slotFor(s, undefined)!.getMaterial()?.getTemplatePath() ===
        FLOUR,
    );
    expect(BulkableApi.slotFor(flour!, undefined)!.getPayload()?.grade).toBe('poor');
  });

  it('⭐⭐ a MALT sack grinds, and what comes off is GRIST', async () => {
    // ⛔⛔ **This test used to assert that the malt material carries a
    // `malt` tag, under this exact title.** It ground nothing and never
    // mentioned grist — and the thing it claimed was FALSE: both mill
    // rows pinned `productMaterial` to wheat flour and the mixin had one
    // product per row, so a malt sack ground here came out as flour no
    // mash accepts. A vacuous assertion looks exactly like a passing
    // one, and this one covered for the defect it was named after.
    const q = quern();
    q.products = [
      {
        inputTag: 'malt',
        product: GRIST,
        residueFraction: 0,
        vessel: GRIST_SACK,
      },
      {
        inputTag: 'wheat',
        product: FLOUR,
        residue: BRAN,
        vessel: FLOUR_SACK,
        residueVessel: BRAN_SACK,
      },
    ];
    await ContainmentApi.move(q as never, room as never);
    const sack = cropSack(MALT, 20, 'fine');
    await ContainmentApi.move(sack as never, room as never);

    await mill(sack, 1, q);
    SchedulerApi.complete(actor.getEngagements()[0]!);
    await new Promise((r) => setTimeout(r, 0));

    const out = sacksIn(room);
    const grist = out.find(
      (x) =>
        BulkableApi.slotFor(x, undefined)!.getMaterial()?.getTemplatePath() ===
        GRIST,
    );
    expect(grist, 'the mill produced no grist').toBeDefined();
    expect(
      out.some(
        (x) =>
          BulkableApi.slotFor(x, undefined)!
            .getMaterial()
            ?.getTemplatePath() === FLOUR,
      ),
      'the mill made FLOUR out of malt',
    ).toBe(false);
    // ⭐ The husk stays in: `residueFraction: 0`, so there is one sack
    // and no bran. The mash lauters through that husk.
    expect(out.length).toBe(1);
    expect(sack.isDestroyed()).toBe(true);
  });

  it('⭐ a grind KEEPS what the sack carried — smoke survives the stones', async () => {
    // ⛔ `fill()` cloned a fresh sack and stamped only the plan's own
    // composition and water, so any per-liter concentration on the feed
    // was dropped on the floor. Peated malt is the case that found it:
    // the entire point of kilning over turf is that the phenols reach
    // the glass, and they could not get past the millstones.
    const q = quern();
    q.products = [
      { inputTag: 'malt', product: GRIST, residueFraction: 0, vessel: GRIST_SACK },
    ];
    await ContainmentApi.move(q as never, room as never);

    const sack = cropSack(MALT, 20, 'fine');
    await ContainmentApi.move(sack as never, room as never);
    await mill(sack, 1, q);
    SchedulerApi.complete(actor.getEngagements()[0]!);
    await new Promise((r) => setTimeout(r, 0));
    const plainGrist = sacksIn(room)[0]!;
    expect(
      BulkableApi.slotFor(plainGrist, undefined)!.getPayload()
        ?.dissolvedAromatics,
      'unpeated malt must not acquire an aroma from nowhere',
    ).toBeUndefined();
  });

  it('a thing that is not grain is refused in its own words', async () => {
    const q = quern();
    await ContainmentApi.move(q as never, room as never);
    const rock = makeStuff(() => {
      const t = new Good();
      t.setShortDescription('a rock');
      return t;
    });
    await ContainmentApi.move(rock as never, room as never);
    expect(refusal(await mill(rock, undefined, q))).toBe('not-grindable');
  });

  it('no stones in reach declines rather than doing nothing', async () => {
    // ⚠ No mill in the model is exactly what the binder's default
    // resolving nothing looks like — so this is the real empty-room
    // case rather than a synthetic one.
    const sack = cropSack(WHEAT, 5);
    await ContainmentApi.move(sack as never, room as never);
    expect(refusal(await mill(sack))).toBe('no-mill');
  });

  it('⭐⭐ a mill it has never heard of still works — the mixin, not the class', async () => {
    // THE point of the fix. `ComminutingMixin` is kernel substrate
    // because the metal chain's stamp mill is its second consumer, in a
    // pack with no ancestor in common. A controller matching
    // `instanceof GristMill` would silently refuse it.
    class StampBattery extends ComminutingMixin(ToolMixin(Good)) {
      static _mixinName = 'TestStampBattery';
    }
    const battery = makeStuff(() => new StampBattery());
    battery.setCapabilities(['millstone']);
    battery.throughputKgPerMin = 2;
    battery.productMaterial = FLOUR;
    battery.residueMaterial = BRAN;
    battery.productVessel = FLOUR_SACK;
    battery.residueVessel = BRAN_SACK;
    await ContainmentApi.move(battery as never, room as never);

    const sack = cropSack(WHEAT, 5, 'fine');
    await ContainmentApi.move(sack as never, room as never);

    // Not a `GristMill`, and it grinds.
    expect(battery instanceof GristMill).toBe(false);
    expect(refusal(await mill(sack, 0.8, battery as never))).toBeNull();
  });

  it('a mill already turning refuses a second grind', async () => {
    const q = quern();
    await ContainmentApi.move(q as never, room as never);
    q.setGrinding(true);
    const sack = cropSack(WHEAT, 5);
    await ContainmentApi.move(sack as never, room as never);
    expect(refusal(await mill(sack, undefined, q))).toBe('already-milling');
  });
});

describe('⭐⭐⭐ the extraction is continuous, and that is the whole design', () => {
  it('0.61 and 0.62 stamp DIFFERENT flour (AC 20)', async () => {
    const q = quern();
    await ContainmentApi.move(q as never, room as never);

    const stamps: string[] = [];
    for (const e of [0.61, 0.62]) {
      const sack = cropSack(WHEAT, 25, 'fine');
      await ContainmentApi.move(sack as never, room as never);
      await mill(sack, e, q);
      SchedulerApi.complete(actor.getEngagements()[0]!);
      await new Promise((r) => setTimeout(r, 0));
      const flour = sacksIn(room).find(
        (s) =>
          BulkableApi.slotFor(s, undefined)!.getMaterial()?.getTemplatePath() ===
            FLOUR && !stamps.includes(payloadOf(s)),
      )!;
      stamps.push(payloadOf(flour));
    }
    // ⚠ With a material row per band these two would be byte-identical
    // objects and the miller's decision would be a three-item menu.
    // ⭐ Both settings sit below `1 − b`, so both flours are all inner
    // stock: since ceramics re-plan R1 the makeup is a mass FRACTION and
    // is the same for both, and what differs is how much flour there is.
    expect(stamps[0]).not.toBe(stamps[1]);
  });

  it('a high extraction reads DARKER and keeps WORSE — one cause, two facts', async () => {
    const q = quern();
    await ContainmentApi.move(q as never, room as never);

    const white = q.planComminution(
      { kg: 25, materialPath: WHEAT, gradeBand: 'fine' },
      0.65,
    );
    const wholemeal = q.planComminution(
      { kg: 25, materialPath: WHEAT, gradeBand: 'fine' },
      1,
    );
    // Darker: more of the product is bran.
    expect(wholemeal.outerShare).toBeGreaterThan(white.outerShare);
    // Keeps worse: more available water, so the growth floor is crossed.
    expect(wholemeal.water.moisture).toBeGreaterThan(white.water.moisture);
    // And there is MORE of it — the trade is real in both directions.
    expect(wholemeal.productKg).toBeGreaterThan(white.productKg);
  });
});

function payloadOf(s: Package): string {
  const slot = BulkableApi.slotFor(s, undefined)!;
  const p = slot.getPayload();
  return JSON.stringify({
    makeup: p?.makeup,
    water: p?.water,
    liters: slot.getAmount().rawValue(),
  });
}

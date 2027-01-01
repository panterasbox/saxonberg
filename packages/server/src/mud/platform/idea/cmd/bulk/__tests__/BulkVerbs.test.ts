/**
 * Bulk verb roster — drives the requirements acceptance roster through
 * the real controllers (fill / sip / drink / pour / spill), asserting
 * state transitions, clamp / mismatch / drain-through outcomes, and
 * that the `ingest` seam fires. Models are hand-built `MqlOneResult`s
 * (MQL resolution is covered in `api/__tests__/bulk-mql.test.ts`).
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import FillController from '../FillController';
import PourController from '../PourController';
import { PourTargetMixin } from '../../../../../lib/bulk/PourTarget';
import SpillController from '../SpillController';
import DrinkController from '../DrinkController';
import SipController from '../SipController';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { NamedMixin } from '../../../../../lib/description/Named';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { PerceptionMixin } from '../../../../../lib/perception/Perception';
import { BulkableMixin } from '../../../../../lib/bulk/Bulkable';
import { UnboundedSourceMixin } from '../../../../../lib/bulk/UnboundedSource';
import { Idea } from '../../../../../lib/stuff/Idea';
import Good from '../../../../../lib/stuff/Good';
import Floor from '../../../../thing/Floor';
import Place from '../../../../../lib/stuff/Place';
import Material from '../../../../../lib/material/Material';
import { Stuff } from '../../../../../lib/stuff/Stuff';
import { Quantity } from '../../../../../lib/quantity';
import { StuffApi } from '../../../../../api/stuff';
import { ShadowApi } from '../../../../../api/shadow';
import { ContainmentApi } from '../../../../../api/containment';
import { BulkableApi } from '../../../../../api/bulk';
import { MessageApi } from '../../../../../api/message';
import { IdentifiableMixin } from '../../../../../lib/identification/Identifiable';
import { Appearance } from '../../../../../lib/identification/Appearance';
import { MagicApi } from '../../../../../api/magic';
import { WorldClockApi } from '../../../../../api/worldclock';
import '../../../registry/WorldClockRegistry';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { VesselKindMixin } from '../../../../../lib/bulk/VesselKind';
import { SealableMixin } from '../../../../../lib/spatial/Sealable';
import {
  CommandApi,
  type CommandContext,
  type ModelData,
} from '../../../../../api/command';
import type { MqlOneResult, MqlQuantity } from '../../../../../api/mql';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../../../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../../../../api/test-harness';

// `Perception` as well as `Sensor`: `RecognitionApi.describe` refuses to
// resolve a viewer-aware identity for anything that cannot run perception
// queries, and the drink prose reads through it.
class TestActor extends PerceptionMixin(
  SensorMixin(
    CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea)))),
  ),
) {
  static _mixinName = 'TestActor';
  public ingested: Array<{ material: string; liters: number }> = [];
  ingest(material: Material, q: Quantity<'L'>): void {
    this.ingested.push({ material: material.getName(), liters: q.rawValue() });
  }
}

class Receptacle extends BulkableMixin(Good) {
  static _mixinName = 'Receptacle';
}

/** A stoppered bottle: a vessel kind that seals. */
class SealedVesselKind extends SealableMixin(VesselKindMixin(BulkableMixin(Good))) {
  static _mixinName = 'SealedVesselKind';
}

/** A substance you can learn — the potion case (magic-items D24/D26). */
class IdentifiableMaterial extends IdentifiableMixin(Material) {}

class UnboundedReceptacle extends UnboundedSourceMixin(BulkableMixin(Good)) {
  static _mixinName = 'UnboundedReceptacle';
}

function material(path: string, name: string): Material {
  return makeStuffAtPath(() => {
    const m = new Material();
    m.setName(name);
    m.setKeywords([name]);
    m.setAppearance(`some ${name}`);
    return m;
  }, path) as unknown as Material;
}

function vessel(
  label: string,
  opts: {
    material?: Material;
    amountL?: number;
    capacityL?: number;
    closure?: 'open' | 'liquidTight' | 'sealed';
    unbounded?: boolean;
  },
): Stuff {
  return makeStuff(() => {
    const v = opts.unbounded ? new UnboundedReceptacle() : new Receptacle();
    v.setShortDescription(label);
    v.interiorBulk = true;
    if (opts.closure) v.setClosure(opts.closure);
    if (opts.capacityL !== undefined)
      v.setInteriorCapacity(Quantity.of(opts.capacityL, 'L'));
    if (opts.material) v.setBulkMaterial('interior', opts.material);
    if (opts.amountL !== undefined)
      v.setBulkAmount('interior', Quantity.of(opts.amountL, 'L'));
    return v;
  }) as unknown as Stuff;
}

/** Capture what a controller says to the actor, as flat text. */
function captureSelfLines(): string[] {
  const said: string[] = [];
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b = {
      topic: () => b,
      toSelf: (m: { toMarkup?: () => string }) => {
        said.push(typeof m?.toMarkup === 'function' ? m.toMarkup() : String(m));
        return b;
      },
      toPeers: () => b,
      send: () => undefined,
    };
    return b as never;
  });
  return said;
}

function floorIn(loc: Stuff): Stuff {
  const floor = makeStuff(() => {
    const f = new Floor();
    f.surfaceBulk = true;
    return f;
  });
  (loc as unknown as { addFixture(f: Stuff): boolean }).addFixture(floor);
  return floor as unknown as Stuff;
}

function ctxFor(actor: Stuff, loc: Stuff, verb: string): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: actor as never,
    location: loc as never,
    commandText: verb,
    executionId: 'test',
    commandId: 'test',
    verb,
    command: CommandDefinition.fromYaml(
      `verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`,
      '<test>',
    ),
  });
}

function one(stuff: Stuff | null, raw: string, extra?: Partial<MqlOneResult>): MqlOneResult {
  return { stuff, raw, ...extra } as MqlOneResult;
}

function model(fields: Record<string, MqlOneResult>): never {
  return fields as ModelData as never;
}

function amountL(v: Stuff): number {
  return (v as unknown as { getBulk(a: string): { getAmount(): Quantity<'L'> } })
    .getBulk('interior')
    .getAmount()
    .rawValue();
}

function surfaceAmountL(floor: Stuff): number {
  return (floor as unknown as { getBulk(a: string): { getAmount(): Quantity<'L'> } })
    .getBulk('surface')
    .getAmount()
    .rawValue();
}

const MEASURE = (value: number, unit: 'cup' | 'L'): MqlQuantity => ({
  value: { kind: 'measure', value, unit },
  mode: 'lenient',
});

describe('Bulk verbs — command YAML views load + validate', () => {
  it.each([
    ['platform/cmd/bulk/fill.yaml', 'fill', '/platform/idea/cmd/bulk/FillController'],
    ['platform/cmd/bulk/pour.yaml', 'pour', '/platform/idea/cmd/bulk/PourController'],
    ['platform/cmd/bulk/spill.yaml', 'spill', '/platform/idea/cmd/bulk/SpillController'],
    ['platform/cmd/bulk/drink.yaml', 'drink', '/platform/idea/cmd/bulk/DrinkController'],
    ['platform/cmd/bulk/sip.yaml', 'sip', '/platform/idea/cmd/bulk/SipController'],
  ])('%s parses, exposes %s, binds %s', (file, verb, controller) => {
    const cmd = CommandApi.getCommand(file);
    expect(cmd).not.toBeNull();
    expect(cmd!.verbs).toContain(verb);
    expect(cmd!.controller).toBe(controller);
  });
});

describe('Bulk verbs — fill / sip / drink', () => {
  let actor: Stuff & { ingested: Array<{ material: string; liters: number }> };
  let loc: Stuff;
  let urn: Stuff;
  let thermos: Stuff;
  let coffee: Material;

  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
    loc = makeStuff(() => new Place()) as unknown as Stuff;
    floorIn(loc);
    actor = makeStuff(() => new TestActor()) as never;
    (actor as unknown as { setName(n: string): void }).setName('bob');
    ContainmentApi.move(actor as never, loc as never);
    coffee = material('/nature/idea/material/bulk/coffee', 'coffee');
    urn = vessel('a coffee urn', { material: coffee, unbounded: true });
    ContainmentApi.move(urn as never, loc as never);
    thermos = vessel('a steel thermos', { capacityL: 0.5 });
    ContainmentApi.move(thermos as never, actor as never);
  });

  afterEach(() => vi.restoreAllMocks());

  it('fills the thermos to capacity from the unbounded urn', async () => {
    const c = makeStuff(() => new FillController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => c.execute(model({ target: one(thermos, 'thermos'), source: one(urn, 'urn') }), ctx$)))(ctxFor(actor, loc, 'fill'));
    expect(amountL(thermos)).toBeCloseTo(0.5);
  });

  it('sip drops the amount by one sip and fires ingest; drink empties it', async () => {
    // Prime the thermos.
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new FillController()).execute(model({ target: one(thermos, 'thermos'), source: one(urn, 'urn') }), ctx$)))(ctxFor(actor, loc, 'fill'));
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new SipController()).execute(model({ target: one(thermos, 'thermos') }), ctx$)))(ctxFor(actor, loc, 'sip'));
    expect(amountL(thermos)).toBeCloseTo(0.47);
    expect(actor.ingested).toHaveLength(1);
    expect(actor.ingested[0]).toEqual({ material: 'coffee', liters: 0.03 });

    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new DrinkController()).execute(model({ target: one(thermos, 'thermos') }), ctx$)))(ctxFor(actor, loc, 'drink'));
    expect(amountL(thermos)).toBeCloseTo(0);
    expect(actor.ingested).toHaveLength(2);

    // Refill works — the urn is unbounded.
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new FillController()).execute(model({ target: one(thermos, 'thermos'), source: one(urn, 'urn') }), ctx$)))(ctxFor(actor, loc, 'fill'));
    expect(amountL(thermos)).toBeCloseTo(0.5);
  });

  it('⭐ a source FIXED in place gives a draught — you do not drink a butt dry', async () => {
    const butt = vessel('a water butt', { capacityL: 200 });
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new FillController()).execute(model({ target: one(butt, 'butt'), source: one(urn, 'urn') }), ctx$)))(ctxFor(actor, loc, 'fill'));
    (butt as unknown as { fixedInPlace: boolean }).fixedInPlace = true;
    ContainmentApi.move(butt as never, loc as never);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new DrinkController()).execute(model({ target: one(butt, 'butt') }), ctx$)))(ctxFor(actor, loc, 'drink'));
    expect(amountL(butt)).toBeCloseTo(199.75);
  });

  it('drink takes a NAMED MEASURE, not just the whole slot', async () => {
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new FillController()).execute(model({ target: one(thermos, 'thermos'), source: one(urn, 'urn') }), ctx$)))(ctxFor(actor, loc, 'fill'));
    expect(amountL(thermos)).toBeCloseTo(0.5);

    // `drink thermos --amount 1cup`. An OPTION, not an inline measure:
    // the shape-matcher only extracts a leading quantity for greedy
    // plural args (`drop 5 coin` works; `pour 2 cups urn into mug`
    // never has), so for a singular arg the option is the only
    // unambiguous door. Before this the controller drank everything,
    // and the only sizes a player could ask for were "all" and sip's
    // fixed 0.03 L — which made the continuous dose model unreachable.
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new DrinkController()).execute(model({
        amount: '1cup' as never,
        target: one(thermos, 'thermos'),
      }), ctx$)))(ctxFor(actor, loc, 'drink'));
    expect(amountL(thermos)).toBeGreaterThan(0); // NOT drained
    expect(actor.ingested.at(-1)!.liters).toBeCloseTo(0.24, 2);

    // …and with no measure it still finishes the container.
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new DrinkController()).execute(model({ target: one(thermos, 'thermos') }), ctx$)))(ctxFor(actor, loc, 'drink'));
    expect(amountL(thermos)).toBeCloseTo(0);
  });

  it('drink coffee resolves through via.bulk to the holder', async () => {
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new FillController()).execute(model({ target: one(thermos, 'thermos'), source: one(urn, 'urn') }), ctx$)))(ctxFor(actor, loc, 'fill'));
    const ctx = ctxFor(actor, loc, 'drink');
    await TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new DrinkController()).execute(
      model({
        target: one(thermos, 'coffee', { via: { bulk: { affordance: 'interior' } } }),
      }),
      ctx,
    ));
    expect(amountL(thermos)).toBeCloseTo(0);
    expect(actor.ingested.at(-1)?.material).toBe('coffee');
  });
});

describe('Bulk verbs — pour clamp / mismatch / drain; spill', () => {
  let actor: Stuff;
  let loc: Stuff;
  let floor: Stuff;
  let waterSrc: Stuff;
  let mug: Stuff;
  let colander: Stuff;
  let water: Material;
  let coffee: Material;

  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
    loc = makeStuff(() => new Place()) as unknown as Stuff;
    floor = floorIn(loc);
    actor = makeStuff(() => new TestActor()) as unknown as Stuff;
    (actor as unknown as { setName(n: string): void }).setName('bob');
    ContainmentApi.move(actor as never, loc as never);
    water = material('/nature/idea/material/bulk/water', 'water');
    coffee = material('/nature/idea/material/bulk/coffee', 'coffee');
    waterSrc = vessel('a water tap', { material: water, unbounded: true });
    ContainmentApi.move(waterSrc as never, loc as never);
    mug = vessel('a ceramic mug', { capacityL: 0.35 });
    ContainmentApi.move(mug as never, actor as never);
    colander = vessel('a tin colander', { capacityL: 0.5, closure: 'open' });
    ContainmentApi.move(colander as never, loc as never);
  });

  afterEach(() => vi.restoreAllMocks());

  it('pour --amount 2cups → mug gains ~0.35 L (clamped at capacity)', async () => {
    const ctx = ctxFor(actor, loc, 'pour');
    await TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new PourController()).execute(
      model({
        // `--amount 2cups` — the option, not an inline measure. The
        // inline form never parsed for a singular arg; see
        // `BulkableApi.amountFromOption`.
        amount: '2cups' as never,
        source: one(waterSrc, 'water'),
        target: one(mug, 'mug'),
      }),
      ctx,
    ));
    // 2 cups ≈ 0.473 L; mug capacity 0.35 → clamped.
    expect(amountL(mug)).toBeCloseTo(0.35);
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'quantity-clamped' }),
    );
  });

  it('⭐ pour --amount 100g is a hundred grams of it, by its density', async () => {
    const pour = async (amount: string): Promise<ReturnType<typeof ctxFor>> => {
      const ctx = ctxFor(actor, loc, 'pour');
      await TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new PourController()).execute(
        model({ amount: amount as never, source: one(waterSrc, 'water'), target: one(mug, 'mug') }), ctx));
      return ctx;
    };
    const water = (waterSrc as unknown as Receptacle).getBulkMaterial('interior')!;
    water.setDensity(Quantity.of(0, 'kg/m³'));
    // Nobody has weighed it, or it is no amount at all: refused, and nothing is poured.
    for (const amount of ['100g', 'plenty']) {
      expect((await pour(amount)).getNotes()).toContainEqual(expect.objectContaining({ kind: 'refused', reason: 'not-a-measure' }));
      expect(amountL(mug)).toBe(0);
    }
    water.setDensity(Quantity.of(2000, 'kg/m³'));
    await pour('100g');
    expect(amountL(mug)).toBeCloseTo(0.05, 9);
  });

  it('⛔ drink --amount of what is no amount drinks nothing', async () => {
    const ctx = ctxFor(actor, loc, 'drink');
    await TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new DrinkController()).execute(
      model({ amount: 'plenty' as never, target: one(waterSrc, 'water') }), ctx));
    expect((actor as TestActor).ingested).toEqual([]);
    expect(ctx.getNotes()).toContainEqual(expect.objectContaining({ kind: 'refused', reason: 'not-a-measure' }));
  });

  it('pour --amount 99cups --exact → declined, rejected note', async () => {
    const ctx = ctxFor(actor, loc, 'pour');
    await TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new PourController()).execute(
      model({
        // `--amount 99cups --exact`: strict mode, reachable from a
        // player for the first time.
        amount: '99cups' as never,
        exact: true as never,
        source: one(waterSrc, 'water'),
        target: one(mug, 'mug'),
      }),
      ctx,
    ));
    expect(amountL(mug)).toBeCloseTo(0);
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'quantity-clamped-rejected' }),
    );
  });

  it('⭐ pour into a brim-full mug → it says the MUG is full, not that there is nothing to pour', async () => {
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new PourController()).execute(model({ source: one(waterSrc, 'water'), target: one(mug, 'mug') }), ctx$)))(ctxFor(actor, loc, 'pour'));
    expect(amountL(mug)).toBeCloseTo(0.35);
    const jug = vessel('a water jug', { material: water, amountL: 1, capacityL: 2 });
    ContainmentApi.move(jug as never, actor as never);
    const lines = captureSelfLines();
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new PourController()).execute(model({ source: one(jug, 'jug'), target: one(mug, 'mug') }), ctx$)))(ctxFor(actor, loc, 'pour'));
    expect(amountL(jug)).toBeCloseTo(1);
    expect(lines.join(' ')).toMatch(/already full/);
    expect(lines.join(' ')).not.toMatch(/nothing to pour/);
  });

  it('pour coffee into a water-holding mug → material mismatch', async () => {
    // Seed the mug with water first.
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new PourController()).execute(model({ source: one(waterSrc, 'water'), target: one(mug, 'mug') }), ctx$)))(ctxFor(actor, loc, 'pour'));
    expect(amountL(mug)).toBeGreaterThan(0);
    const coffeeSrc = vessel('a coffee pot', { material: coffee, amountL: 1, capacityL: 2 });
    ContainmentApi.move(coffeeSrc as never, loc as never);

    const ctx = ctxFor(actor, loc, 'pour');
    await TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new PourController()).execute(
      model({ source: one(coffeeSrc, 'coffee'), target: one(mug, 'mug') }),
      ctx,
    ));
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'target-declined', reason: 'material-mismatch' }),
    );
  });

  it('pour water into an open colander → drains through to a floor puddle', async () => {
    const ctx = ctxFor(actor, loc, 'pour');
    await TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new PourController()).execute(
      model({
        // `--amount 2cups` — the option, not an inline measure. The
        // inline form never parsed for a singular arg; see
        // `BulkableApi.amountFromOption`.
        amount: '2cups' as never,
        source: one(waterSrc, 'water'),
        target: one(colander, 'colander'),
      }),
      ctx,
    ));
    expect(amountL(colander)).toBeCloseTo(0);
    expect(surfaceAmountL(floor)).toBeGreaterThan(0);
  });

  it('spill mug → mug empties; a puddle pools on the floor', async () => {
    // Fill the mug with water first.
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new PourController()).execute(model({
        source: one(waterSrc, '1 cup water', { quantity: MEASURE(1, 'cup') }),
        target: one(mug, 'mug'),
      }), ctx$)))(ctxFor(actor, loc, 'pour'));
    const before = amountL(mug);
    expect(before).toBeGreaterThan(0);

    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new SpillController()).execute(model({ target: one(mug, 'mug') }), ctx$)))(ctxFor(actor, loc, 'spill'));
    expect(amountL(mug)).toBeCloseTo(0);
    expect(surfaceAmountL(floor)).toBeCloseTo(before);
  });
});

/** A potion bank, cited by path as a row cites arcana's. */
const POTION_BANK = '/system/arcana/descriptor-banks/potion';

describe('Bulk verbs — drink prose, and the two article rules', () => {
  let actor: Stuff;
  let loc: Stuff;

  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
    Appearance.clearMemo();
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => 100000);
    MagicApi.descriptorBanks().remember(
      POTION_BANK,
      MagicApi.descriptorBanks().parse({ primary: ['crimson'], secondary: ['iridescent'] }, POTION_BANK),
    );
    loc = makeStuff(() => new Place()) as unknown as Stuff;
    floorIn(loc);
    actor = makeStuff(() => new TestActor()) as unknown as Stuff;
    (actor as unknown as { setName(n: string): void }).setName('bob');
    ContainmentApi.move(actor as never, loc as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
    Appearance.clearMemo();
  });

  /** The potion shape: identity rides the MATERIAL, not the flask. */
  function draught(): Material {
    return makeStuffAtPath(() => {
      const m = new IdentifiableMaterial();
      m.setName('veiling draught');
      m.setKeywords(['draught']);
      void m.setDescriptorClass(POTION_BANK);
      m.setIdentifiedName('a veiling draught');
      return m;
    }, '/nature/idea/material/potion/drink-test') as unknown as Material;
  }

  async function drink(holder: Stuff): Promise<string[]> {
    const said = captureSelfLines();
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new DrinkController()).execute(model({ target: one(holder, 'it') }), ctx$)))(ctxFor(actor, loc, 'drink'));
    return said;
  }

  it('⭐ a drink whose words bring an article is said once with "the"', async () => {
    const coffee = material('/nature/idea/material/bulk/coffee2', 'coffee');
    const mug = vessel('a mug', { material: coffee, amountL: 0.3, capacityL: 0.5 });
    ContainmentApi.move(mug as never, actor as never);
    // Words with no article of their own keep the verb's.
    expect((await drink(mug)).join(' ')).toContain('You drink the some coffee');
    const coupe = vessel('a coupe', { material: coffee, amountL: 0.1, capacityL: 0.2 });
    BulkableApi.slotFor(coupe, undefined)!.setPayload({ appearance: 'a crystal-clear martini, beaded with cold' });
    ContainmentApi.move(coupe as never, actor as never);
    expect((await drink(coupe)).join(' ')).toContain('You drink the crystal-clear martini, beaded with cold.');
  });

  it('an identifiable substance carries its OWN article', async () => {
    const potion = draught();
    const flask = vessel('a flask', { material: potion, amountL: 0.25, capacityL: 0.25 });
    ContainmentApi.move(flask as never, actor as never);
    // The per-viewer phrase is a FULL noun phrase ("an iridescent crimson
    // potion"), so a second article would read "You drink the an …".
    const said = (await drink(flask)).join(' ');
    expect(said).toContain('You drink an iridescent crimson potion');
    expect(said).not.toContain('the an');
  });
});

describe('Bulk verbs — look composes Material.appearance', () => {
  let actor: Stuff;
  let loc: Stuff;
  let floor: Stuff;
  let water: Material;

  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
    loc = makeStuff(() => new Place()) as unknown as Stuff;
    floor = floorIn(loc);
    actor = makeStuff(() => new TestActor()) as unknown as Stuff;
    (actor as unknown as { setName(n: string): void }).setName('bob');
    ContainmentApi.move(actor as never, loc as never);
    water = material('/nature/idea/material/bulk/water', 'water');
  });

  const markupLong = (s: Stuff): string =>
    (s as unknown as { getMarkupLong(v: Stuff): string }).getMarkupLong(actor);

  it('look <holder> appends the interior contents via appearance', () => {
    const mug = vessel('a ceramic mug', { material: water, amountL: 0.2, capacityL: 0.35 });
    expect(markupLong(mug)).toContain('It holds some water.');
  });

  it('⭐ a VESSEL says how full it is and whether it is stopped (client-surface D10)', () => {
    const v = makeStuff(() => {
      const x = new SealedVesselKind();
      x.setShortDescription('a bottle');
      x.interiorBulk = true;
      x.setCategory('bottle');
      x.setInteriorCapacity(Quantity.of(1, 'L'));
      x.setBulkMaterial('interior', water);
      x.setBulkAmount('interior', Quantity.of(0.8, 'L'));
      return x;
    }) as unknown as Stuff;
    const sealable = v as unknown as { isOpen(): boolean; setOpen(o: boolean): void };
    sealable.setOpen(false);
    expect(markupLong(v)).toContain('It holds some water, nearly full, sealed.');
    sealable.setOpen(true);
    expect(markupLong(v)).toContain('open.');
  });

  it('a plain receptacle (no vessel kind) says no level — Sealable alone would speak for a door', () => {
    const mug = vessel('a ceramic mug', { material: water, amountL: 0.2, capacityL: 0.35 });
    expect(markupLong(mug)).toContain('It holds some water.');
  });

  it('an empty holder adds nothing to its description', () => {
    const mug = vessel('a ceramic mug', { capacityL: 0.35 });
    expect(markupLong(mug)).not.toContain('It holds');
  });

  it('a floor puddle surfaces on the floor description and in the room view', async () => {
    const src = vessel('a tap', { material: water, unbounded: true });
    ContainmentApi.move(src as never, loc as never);
    const mug = vessel('a ceramic mug', { capacityL: 0.35 });
    ContainmentApi.move(mug as never, actor as never);
    // Fill the mug then spill it onto the floor.
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new PourController()).execute(model({ source: one(src, 'water'), target: one(mug, 'mug') }), ctx$)))(ctxFor(actor, loc, 'pour'));
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new SpillController()).execute(model({ target: one(mug, 'mug') }), ctx$)))(ctxFor(actor, loc, 'spill'));
    expect(markupLong(floor)).toContain('A puddle of some water pools here.');
    expect(BulkableApi.floorPuddleSummary(loc)).toBe(
      'A puddle of some water pools on the floor.',
    );
  });
});

describe('⭐ PourTargetMixin (controllers-are-io D12)', () => {
  it('the default refuses; composed twice, it hands the question down', () => {
    class Plain extends PourTargetMixin(Idea) {}
    const plain = makeStuff(() => new Plain());
    const req = { by: plain, source: plain };
    expect(plain.receivePour(req)).toMatchObject({ ok: false, reason: 'not-a-pour-target' });
    class Holder extends PourTargetMixin(Idea) {
      public override receivePour(): never {
        throw new Error('the holder was asked');
      }
    }
    class Pot extends PourTargetMixin(Holder) {}
    expect(() => makeStuff(() => new Pot()).receivePour(req)).toThrow('the holder was asked');
  });
});

/**
 * ⭐ A bare `Thing` is fixed in place (thing-rows D10, census 2): the class a
 * row names for a wall, a byre or a seep is part of its place, and every
 * reader of `isFixedInPlace()` treats it so with nothing on the row — `get`
 * refuses it, `ready` uses it where it stands, a belayer takes turns round
 * it, and it does not bob out of a bucket under water. A `Good` is the
 * carried rung and reads movable; a row can still say `fixedInPlace: false`.
 *
 * (Ship's `cargoKg` reader has its case beside the ship harness, in
 * `platform/idea/__tests__/ShipWarren.test.ts`. `Marked`, `Bulkable` and
 * mining's `Assaying` read their OWN host, which a bare `Thing` never is.)
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Thing from '../../../platform/thing/Thing';
import Good from '../../../platform/thing/Good';
import Location from '../../../platform/place/Location';
import Rope from '../../../platform/thing/Rope';
import RopeEnd from '../../../platform/thing/RopeEnd';
import Fiber from '../../../platform/idea/material/Fiber';
import GetController from '../../../platform/idea/cmd/inventory/GetController';
import { Character } from '../../character/Character';
import { ContainerMixin } from '../Container';
import { ContainableMixin } from '../Containable';
import { CommandGiverMixin } from '../../command/CommandGiver';
import { NamedMixin } from '../../description/Named';
import { SensorMixin } from '../../message/Sensor';
import { Idea } from '../../stuff/Idea';
import { CommandDefinition } from '../../command/CommandDefinition';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { SchedulerApi } from '../../../api/scheduler';
import { BiomeApi, type MediumRead } from '../../../api/biome';
import { CommandApi, type ModelData } from '../../../api/command';
import { TestHarnessApi } from '../../../api/test-harness';
import { Quantity } from '../../quantity';
import { makeStuff, makeStuffAtPath, seedKernelContentStore } from '../../security/__tests__/test-setup';
import { rememberJoint } from '../../craft/__tests__/joint-fixtures';
import { installV1QuantityMarshallers, installV1QuantityTagTables } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { makeBody, withHands } from '../../slot/__tests__/carrying-fixture';
import { installShapes, material, place, thing, Item, OpenBox } from './size-fixture';
import type { Stuff } from '../../stuff/Stuff';

/** A bare `Thing`, as a row naming `/platform/thing/Thing` gets it: nothing set. */
function bare(name: string): Thing {
  const t = makeStuff(() => new Thing());
  t.setShortDescription(name);
  return t;
}

/** A concrete acting body (`Character` is abstract). */
class Body extends Character {}

class Giver extends SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea))))) {
  static _mixinName = 'FixedTestGiver';
}

describe('a bare Thing is fixed in place (thing-rows D10)', () => {
  beforeEach(() => {
    installV1QuantityTagTables();
    installV1QuantityMarshallers();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('reads fixed by its class; a Good reads movable; a row can still say false', () => {
    const wall = bare('yard wall');
    expect(wall.isFixedInPlace()).toBe(true);
    expect(makeStuff(() => new Good()).isFixedInPlace()).toBe(false);
    wall.setFixedInPlace(false);
    expect(wall.isFixedInPlace()).toBe(false);
  });

  it('GetController: `get` refuses it, and the world still moves it', async () => {
    const room = makeStuff(() => new Location());
    const other = makeStuff(() => new Location());
    const giver = makeStuff(() => new Giver());
    ContainmentApi.move(giver, room);
    const wall = bare('yard wall');
    ContainmentApi.move(wall, room);
    const ctx = CommandApi.createCommandContext({
      commandGiver: giver as never,
      location: room as never,
      commandText: 'get wall',
      executionId: 'test',
      commandId: 'test',
      verb: 'get',
      command: CommandDefinition.fromYaml('verbs: [get]\ncontroller: NoopController\ndescription: stub\n', '<test>'),
    });
    const controller = makeStuff(() => new GetController());
    const model = { targets: { stuff: [wall], raw: 'wall' } } as ModelData as unknown as Parameters<GetController['execute']>[0];
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(model, ctx));
    expect(wall.getContainer()).toBe(room);
    expect(ctx.getNotes().some((n) => n.kind === 'controller-rejected' && n.reason === 'fixed-in-place')).toBe(true);
    ContainmentApi.move(wall, other);
    expect(wall.getContainer()).toBe(other);
  });

  // ⚠ Not discriminating alone: a bare Thing is not Slottable, which
  // `readyRefusal` also answers *used where it stands*. Pinned so a change
  // to either half of that read shows here.
  it('Carrying: `ready` uses it where it stands, never not-on-you', () => {
    const { me } = makeBody();
    const room = makeStuff(() => new Location());
    ContainmentApi.move(me, room);
    const gutter = bare('gutter');
    ContainmentApi.move(gutter, room);
    expect(me.ready(gutter)?.ok ?? true).toBe(true);
    expect(gutter.getContainer()).toBe(room);
  });

  it('BelayEngagement: a belayer takes turns round it as a post', async () => {
    vi.spyOn(SchedulerApi, 'start').mockImplementation(((e: { onStart(): void }) => {
      e.onStart();
      return { ok: true };
    }) as unknown as typeof SchedulerApi.start);
    seedKernelContentStore();
    const realClone = StuffApi.clone.bind(StuffApi);
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string, ...rest: unknown[]) => {
      if (path === '/platform/thing/rope-end') return makeStuff(() => new RopeEnd());
      return (realClone as (...a: unknown[]) => unknown)(path, ...rest);
    }) as unknown as typeof StuffApi.clone);
    rememberJoint('/platform/joints/bowline', { key: 'bowline', label: 'tied in a bowline', strength: 0.6 });
    const hemp = makeStuffAtPath(() => new Fiber(), '/test/material/hemp-fixed');
    hemp.setName('hemp');
    hemp.setToughness(Quantity.of(4, 'MJ/m³'));
    hemp.setDensity(Quantity.of(1480, 'kg/m³'));
    const belayWords = async (fixture: Stuff): Promise<string> => {
      const room = makeStuff(() => new Location());
      ContainmentApi.move(fixture as never, room);
      const rigger = withHands(makeStuff(() => new Body()));
      rigger.setMass(Quantity.of(70, 'kg'));
      const climber = withHands(makeStuff(() => new Body()));
      climber.setMass(Quantity.of(80, 'kg'));
      ContainmentApi.move(rigger as never, room);
      ContainmentApi.move(climber as never, room);
      const line = makeStuffAtPath(() => new Rope(), '/platform/thing/rope');
      line.setMaterial(hemp);
      line.setLengthM(20);
      line.setDiameterMm(12);
      ContainmentApi.move(line as never, rigger as never);
      expect((await line.tieTo(rigger as unknown as Stuff, climber as unknown as Stuff, null)).ok).toBe(true);
      const out = line.belayFor(rigger as unknown as Stuff, climber as unknown as Stuff);
      if (!out.ok) throw new Error(`belay refused: ${out.reason}`);
      return out.line ?? '';
    };
    expect(await belayWords(bare('byre'))).toMatch(/round .*byre.* three times/);
    expect(await belayWords(makeStuff(() => new Good()))).toMatch(/round your hips/);
  });

  it('Container: under water it stays in an open bucket where a cork item bobs out', () => {
    installShapes();
    const cork = material('/nature/idea/material/_fixed/cork', 240);
    const room = place(3, 'ceiling', 'walled');
    const bucket = thing(() => new OpenBox(), { kg: 1, box: { width: 0.3, depth: 0.3, height: 0.3 } });
    ContainmentApi.move(bucket, room);
    const float = thing(() => new Item(), { material: cork, kg: 0.01 });
    const post = bare('cork post');
    post.setMaterial(cork);
    post.setMass(Quantity.of(0.01, 'kg'));
    ContainmentApi.move(float, bucket);
    ContainmentApi.move(post, bucket);
    vi.spyOn(BiomeApi, 'mediumFor').mockReturnValue({
      tag: 'water', substance: 'water', immersed: true, atSurface: false,
      temperatureK: null, depthM: 2, waterRef: null,
    } as unknown as MediumRead);
    vi.spyOn(BiomeApi, 'densityOf').mockReturnValue(Quantity.of(1000, 'kg/m³'));
    expect(bucket.reconcilePressing()).toEqual([float]);
    expect(post.getContainer()).toBe(bucket);
  });
});

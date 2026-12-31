/**
 * Which juice she presses next, read off the room in one pass: the first of the
 * seat's `presses` that has run low while there is fruit for it.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { brain as restocks } from '../restocks';
import type { BrainContext } from '../brain';
import { BulkableMixin } from '../../bulk/Bulkable';
import { TangibleMixin } from '../../material/Tangible';
import { EmployedMixin } from '../../employment/Employed';
import { CommandGiverMixin } from '../../command/CommandGiver';
import { SensorMixin } from '../../message/Sensor';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import { MobileMixin } from '../../spatial/Mobile';
import { NamedMixin } from '../../description/Named';
import { Idea } from '../../stuff/Idea';
import Place from '../../stuff/Place';
import Material from '../../material/Material';
import { Quantity } from '../../quantity';
import { ContainmentApi } from '../../../api/containment';
import { CraftingApi } from '../../../api/crafting';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';

let materials = 0;
let amounts = 0;

class Keeper extends EmployedMixin(
  SensorMixin(CommandGiverMixin(MobileMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea)))))),
) {
  static _mixinName = 'PressTestKeeper';
  public pressed: string[] = [];
  override shiftState(): never {
    return 'on-shift' as never;
  }
  override async executeCommand(text: string): Promise<never> {
    this.pressed.push(text);
    return undefined as never;
  }
}
class Bottle extends BulkableMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = 'PressTestBottle';
  override getBulkMaterial(a: 'interior' | 'surface'): Material | null {
    materials += 1;
    return super.getBulkMaterial(a);
  }
  override getBulkAmount(a: 'interior' | 'surface'): Quantity<'L'> {
    amounts += 1;
    return super.getBulkAmount(a);
  }
}
class Fruit extends TangibleMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = 'PressTestFruit';
}

const PRESSES = [
  { juice: 'lime-juice', by: 'mix press-lime', keepL: 0.25 },
  { juice: 'lemon-juice', by: 'mix press-lemon', keepL: 0.25 },
  { juice: 'orange-juice', by: 'mix press-orange', keepL: 0.5 },
];
let bar: Place;
let keeper: Keeper;
const rows = new Map<string, Material>();

function stuffOf(tag: string): Material {
  let m = rows.get(tag);
  if (!m) {
    m = makeStuffAtPath(() => {
      const made = new Material();
      made.setName(tag);
      made.setTags([tag]);
      return made;
    }, `/stuff/test/material/${tag}`);
    rows.set(tag, m);
  }
  return m;
}
function bottle(tag: string, liters: number): void {
  const b = makeStuff(() => new Bottle());
  b.interiorBulk = true;
  b.setInteriorCapacity(Quantity.of(1, 'L'));
  b.setBulkMaterial('interior', stuffOf(tag));
  b.setBulkAmount('interior', Quantity.of(liters, 'L'));
  ContainmentApi.move(b as never, bar as never);
}
function fruit(tag: string): void {
  const f = makeStuff(() => new Fruit());
  f.setMaterial(stuffOf(tag));
  ContainmentApi.move(f as never, bar as never);
}
const ctx = (presses: unknown): BrainContext =>
  ({ host: keeper, config: { presses }, state: {} }) as unknown as BrainContext;
/** What one beat presses, or null. */
async function pressed(presses: unknown = PRESSES): Promise<string | null> {
  keeper.pressed = [];
  await restocks.act(ctx(presses));
  return keeper.pressed[0] ?? null;
}

beforeEach(() => {
  StuffApi.clearAll();
  rows.clear();
  bar = makeStuff(() => new Place());
  keeper = makeStuffAtPath(() => new Keeper(), '/test/press/keeper');
  ContainmentApi.move(keeper as never, bar as never);
  vi.spyOn(CraftingApi, 'recipes').mockReturnValue({
    getRecipe: (id: string) => ({ getInputSlots: () => [{ category: id.replace('press-', '') }] }),
  } as never);
});
afterEach(() => vi.restoreAllMocks());

describe('the day\'s juice', () => {
  it('the first that is low and has its fruit; every bottle of it counts', async () => {
    fruit('lime');
    fruit('lemon');
    expect(await pressed()).toBe('mix press-lime');
    bottle('lime-juice', 0.1);
    expect(await pressed()).toBe('mix press-lime');
    bottle('lime-juice', 0.2);
    expect(await pressed()).toBe('mix press-lemon');
    bottle('lemon-juice', 0.25);
    // Orange is low, and there is no orange.
    expect(await pressed()).toBeNull();
    fruit('orange');
    expect(await pressed()).toBe('mix press-orange');
  });

  it('a seat with none to press, or a line half written, presses nothing', async () => {
    fruit('lime');
    expect(await pressed([])).toBeNull();
    expect(await pressed([{ juice: 'lime-juice', by: 'mix press-lime' }])).toBeNull();
  });

  it('⭐ each bottle is read once however many juices the seat keeps, and measured only if it is one', async () => {
    fruit('orange');
    for (let i = 0; i < 20; i += 1) bottle('gin', 0.7);
    bottle('lime-juice', 0.5);
    bottle('lemon-juice', 0.5);
    materials = 0;
    amounts = 0;
    expect((await restocks.urgency(ctx(PRESSES))).band).toBe('wanted');
    expect(materials).toBe(22);
    // The two that hold a juice: is there any, and how much.
    expect(amounts).toBe(4);
  });
});

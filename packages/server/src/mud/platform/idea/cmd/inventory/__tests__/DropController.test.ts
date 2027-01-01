/**
 * DropController tests — bareword and quantity-bearing paths.
 *
 * The quantity-bearing path defers to `StackableApi.applyQuantity`,
 * which calls `StackableApi.split` → `StuffApi.clone(...)` for
 * partial-stack splits. Tests stub `StuffApi.clone` so the
 * Persistence-layer domain collection doesn't need to be set up.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import DropController from '../DropController';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { NamedMixin } from '../../../../../lib/description/Named';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { StackableMixin } from '../../../../../lib/stuff/Stackable';
import { Idea } from '../../../../../lib/stuff/Idea';
import Place from '../../../../../lib/stuff/Place';
import { Stuff } from '../../../../../lib/stuff/Stuff';
import { MixinApi } from '../../../../../api/mixin';
import { StuffApi } from '../../../../../api/stuff';
import { ShadowApi } from '../../../../../api/shadow';
import { ContainmentApi } from '../../../../../api/containment';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import {
  CommandApi,
  type CommandContext,
  type ModelData,
} from '../../../../../api/command';
import type { MqlManyResult, MqlQuantity } from '../../../../../api/mql';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../../../../lib/security/__tests__/test-setup';
import type { FieldMeta } from '../../../../../lib/mixin';
import { TestHarnessApi } from '../../../../../api/test-harness';

// Compose a giver that's both CommandGiver and Container — drop's
// inventory check needs it.
class TestGiver extends SensorMixin(
  CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea))))
) {
  static _mixinName = 'TestGiver';
}

class Coin extends StackableMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = 'Coin';
  static fieldMeta: FieldMeta = {
    quantity: { persistent: true },
    name: { persistent: true },
    metal: { persistent: true, stackIdentity: true },
  };
  public metal: 'gold' | 'silver' | 'copper' = 'copper';
}

class Sword extends ContainableMixin(NamedMixin(Idea)) {
  static _mixinName = 'Sword';
}

class Pouch extends ContainerMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = 'Pouch';
}

const COIN_PATH = '/platform/thing/issued/Coin'; // the zorkmid's coin row (Currency.coinRow)

function stubCoinClone() {
  return vi
    .spyOn(StuffApi, 'clone')
    .mockImplementation(async (path: string) => {
      const c = makeStuffAtPath(() => {
        const coin = new Coin();
        coin.setName('coin');
        return coin;
      }, path);
      return c as unknown as Stuff;
    }) as ReturnType<typeof vi.spyOn>;
}

function stubCommand(verb: string): CommandDefinition {
  return CommandDefinition.fromYaml(
    `verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`,
    '<test>'
  );
}

function makeContext(giver: TestGiver, location: Place): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: location as never,
    commandText: 'drop',
    executionId: 'test',
    commandId: 'test',
    verb: 'drop',
    command: stubCommand('drop'),
  });
}

type DropExecModel = Parameters<DropController['execute']>[0];

function makeModel(targets: MqlManyResult): DropExecModel {
  return { targets } as ModelData as unknown as DropExecModel;
}

function makeResult(
  stuff: Stuff[],
  raw: string,
  quantity?: MqlQuantity
): MqlManyResult {
  const out: MqlManyResult = { stuff, raw };
  if (quantity) out.quantity = quantity;
  return out;
}

describe('DropController — bareword path (no quantity)', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });

  it('drops a single item from inventory to the location', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const sword = makeStuff(() => {
      const s = new Sword();
      s.setName('sword');
      return s;
    });
    ContainmentApi.move(sword, giver);

    const controller = makeStuff(() => new DropController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(makeResult([sword], 'sword')), ctx$)))(makeContext(giver, loc));
    expect(sword.getContainer()).toBe(loc);
  });

  // ⚠ (#150) The validator binds anything CARRIED at any depth; the
  // controller filtered on direct contents, so a thing in a pocket bound,
  // was skipped, and the drop said "Nothing dropped." with no reason.
  it('drops a thing carried in a pocket, not only one in hand', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const pouch = makeStuff(() => {
      const p = new Pouch();
      p.setName('pouch');
      return p;
    });
    ContainmentApi.move(pouch, giver);
    const sword = makeStuff(() => {
      const s = new Sword();
      s.setName('sword');
      return s;
    });
    ContainmentApi.move(sword, pouch);

    const controller = makeStuff(() => new DropController());
    const ctx = makeContext(giver, loc);
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(makeModel(makeResult([sword], 'sword')), ctx));
    expect(sword.getContainer()).toBe(loc);
    expect(ctx.getNotes()).not.toContainEqual(
      expect.objectContaining({ reason: 'nothing-dropped' }),
    );
  });

  it('reports failure when nothing matches the raw query', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);

    const controller = makeStuff(() => new DropController());
    const ctx = makeContext(giver, loc);
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(
      makeModel(makeResult([], 'turnips')),
      ctx,
    ));
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({
        kind: 'empty-result',
        field: 'targets',
        query: 'turnips',
      }),
    );
  });
});

describe('DropController — quantity-bearing path', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('drops 5 of a 30-coin stack (lenient count)', async () => {
    stubCoinClone();
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const stack = makeStuffAtPath(() => {
      const c = new Coin();
      c.setName('coin');
      return c;
    }, COIN_PATH);
    stack.setQuantity(30);
    ContainmentApi.move(stack, giver);

    const controller = makeStuff(() => new DropController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(
        makeResult([stack], 'coins', {
          value: { kind: 'count', n: 5 },
          mode: 'lenient',
        })
      ), ctx$)))(makeContext(giver, loc));
    expect(stack.getQuantity()).toBe(25);
  });

  it('clamps when the lenient count exceeds available units (partial)', async () => {
    stubCoinClone();
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const stack = makeStuffAtPath(() => {
      const c = new Coin();
      c.setName('coin');
      return c;
    }, COIN_PATH);
    stack.setQuantity(10);
    ContainmentApi.move(stack, giver);

    const controller = makeStuff(() => new DropController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(
        makeResult([stack], 'coins', {
          value: { kind: 'count', n: 99 },
          mode: 'lenient',
        })
      ), ctx$)))(makeContext(giver, loc));
  });

  it('rejects strictly when the count exceeds supply', async () => {
    stubCoinClone();
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const stack = makeStuffAtPath(() => {
      const c = new Coin();
      c.setName('coin');
      return c;
    }, COIN_PATH);
    stack.setQuantity(10);
    ContainmentApi.move(stack, giver);

    const controller = makeStuff(() => new DropController());
    const ctx = makeContext(giver, loc);
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(
      makeModel(
        makeResult([stack], 'coins', {
          value: { kind: 'count', n: 99 },
          mode: 'strict',
        })
      ),
      ctx,
    ));
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({
        kind: 'quantity-clamped-rejected',
        field: 'targets',
        available: 10,
      }),
    );
    // Strict rejects without acting — the stack stays intact.
    expect(stack.getQuantity()).toBe(10);
    expect(stack.getContainer()).toBe(giver);
  });

  it('drops everything with all-kind', async () => {
    stubCoinClone();
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const stack = makeStuffAtPath(() => {
      const c = new Coin();
      c.setName('coin');
      return c;
    }, COIN_PATH);
    stack.setQuantity(10);
    ContainmentApi.move(stack, giver);

    const controller = makeStuff(() => new DropController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(
        makeResult([stack], 'coins', {
          value: { kind: 'all' },
          mode: 'lenient',
        })
      ), ctx$)))(makeContext(giver, loc));
    expect(stack.getContainer()).toBe(loc);
    expect(stack.getQuantity()).toBe(10);
  });

  it('reports empty-result when no candidates are in inventory', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);

    const controller = makeStuff(() => new DropController());
    const ctx = makeContext(giver, loc);
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(
      makeModel(
        makeResult([], 'turnips', {
          value: { kind: 'count', n: 2 },
          mode: 'lenient',
        })
      ),
      ctx,
    ));
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({
        kind: 'empty-result',
        field: 'targets',
        query: 'turnips',
      }),
    );
  });

  it('distributes a multi-match count across two stacks (apples + oranges shape)', async () => {
    stubCoinClone();
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const gold = makeStuffAtPath(() => {
      const c = new Coin();
      c.setName('coin');
      c.metal = 'gold';
      return c;
    }, COIN_PATH);
    gold.setQuantity(2);
    const silver = makeStuffAtPath(() => {
      const c = new Coin();
      c.setName('coin');
      c.metal = 'silver';
      return c;
    }, COIN_PATH);
    silver.setQuantity(2);
    ContainmentApi.move(gold, giver);
    ContainmentApi.move(silver, giver);

    const controller = makeStuff(() => new DropController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(
        makeResult([gold, silver], 'coins', {
          value: { kind: 'count', n: 3 },
          mode: 'lenient',
        })
      ), ctx$)))(makeContext(giver, loc));
    // Two operands: the 2-stack of gold (full), and a 1-split from silver.
    expect(gold.getContainer()).toBe(loc);
    expect(silver.getQuantity()).toBe(1); // 2 - 1 split-off
  });
});

describe('DropController — the fall', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });
  afterEach(() => vi.restoreAllMocks());

  it('⭐ a piece gone before it lands (merged into a floor stack) lands nothing, and throws nothing out', async () => {
    // Run 16 of the ceramics drive: `drop 1 brick` onto the hacks merged
    // the brick into the stack there; the detached fall then read the mass
    // of a destroyed piece, and the unhandled rejection took the world down.
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const brick = makeStuff(() => {
      const s = new Sword();
      s.setName('brick');
      return s;
    });
    ContainmentApi.move(brick, giver);
    const tangible = MixinApi.isTangible;
    vi.spyOn(MixinApi, 'isTangible').mockImplementation(
      ((o: Stuff) => o === (brick as unknown as Stuff) || tangible(o)) as typeof MixinApi.isTangible,
    );
    // A destroyed piece has no mass to read.
    vi.spyOn(brick as unknown as Stuff, 'isDestroyed').mockReturnValue(true);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const controller = makeStuff(() => new DropController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(makeResult([brick], 'brick')), ctx$)))(makeContext(giver, loc));
    await new Promise((res) => setTimeout(res, 10));
    expect(warn).not.toHaveBeenCalledWith('DropController: the fall failed:', expect.anything());
  });
});

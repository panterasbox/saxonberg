/**
 * GetController tests — mirror of DropController coverage focused on
 * the environment-to-inventory direction. The two controllers share
 * the same `StackableApi.applyQuantity` workhorse, so this suite
 * checks the source/destination flip plus a few unique-to-get cases.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import GetController from '../GetController';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { NamedMixin } from '../../../../../lib/description/Named';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { StackableMixin } from '../../../../../lib/stuff/Stackable';
import { Idea } from '../../../../../lib/stuff/Idea';
import Place from '../../../../../lib/stuff/Place';
import { Stuff } from '../../../../../lib/stuff/Stuff';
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

/** An open container standing in the room — never sealed, nobody's. */
class Rack extends ContainerMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = 'Rack';
}

/** A rack that keeps what is in it — the bank's till's shape (money-sweep review). */
class SecuredRack extends Rack {
  public canRemoveContainable(): { ok: false; reason: string } {
    return { ok: false, reason: 'The till is secured — withdraw through the teller.' };
  }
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
    commandText: 'get',
    executionId: 'test',
    commandId: 'test',
    verb: 'get',
    command: stubCommand('get'),
  });
}

type GetExecModel = Parameters<GetController['execute']>[0];

function makeModel(targets: MqlManyResult): GetExecModel {
  return { targets } as ModelData as unknown as GetExecModel;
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

describe('GetController — bareword path (no quantity)', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });

  it('reaches one level into an open container standing in the room (the rack\'s coupe)', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const rack = makeStuff(() => new Rack());
    ContainmentApi.move(rack, loc);
    const sword = makeStuff(() => {
      const s = new Sword();
      s.setName('sword');
      return s;
    });
    ContainmentApi.move(sword, rack);

    const controller = makeStuff(() => new GetController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(makeResult([sword], 'sword')), ctx$)))(makeContext(giver, loc));
    expect(sword.getContainer()).toBe(giver);
  });

  // ⭐ `get X from Y` (sugar, 2026-10-26): the targets bind every X here,
  // one level into open containers; the source keeps only what Y holds.
  describe('from a named holder', () => {
    function twoRacks() {
      const loc = makeStuff(() => new Place());
      const giver = makeStuff(() => new TestGiver());
      ContainmentApi.move(giver, loc);
      const racks = [0, 1].map(() => {
        const r = makeStuff(() => new Rack());
        ContainmentApi.move(r, loc);
        return r;
      });
      const swords = racks.map((r) => {
        const s = makeStuff(() => {
          const sw = new Sword();
          sw.setName('sword');
          return sw;
        });
        ContainmentApi.move(s, r);
        return s;
      });
      return { loc, giver, racks, swords };
    }
    const fromModel = (targets: MqlManyResult, source: Stuff | null, raw = 'rack') =>
      ({ targets, source: { stuff: source, raw } }) as ModelData as unknown as GetExecModel;

    it('takes only what the named holder holds', async () => {
      const { loc, giver, racks, swords } = twoRacks();
      const controller = makeStuff(() => new GetController());
      await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(fromModel(makeResult(swords, 'sword'), racks[1]!), ctx$)))(makeContext(giver, loc));
      expect(swords[1]!.getContainer()).toBe(giver);
      expect(swords[0]!.getContainer()).toBe(racks[0]);
    });

    it('says so when the holder holds none of it, and takes nothing', async () => {
      const { loc, giver, racks, swords } = twoRacks();
      ContainmentApi.move(swords[1]!, loc);
      const controller = makeStuff(() => new GetController());
      const ctx = makeContext(giver, loc);
      await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(
        fromModel(makeResult([swords[1]!], 'sword'), racks[1]!),
        ctx,
      ));
      expect(swords[1]!.getContainer()).toBe(loc);
      expect(ctx.getNotes()).toContainEqual(
        expect.objectContaining({ kind: 'empty-result', field: 'targets', query: 'sword' }),
      );
    });

    it('refuses a holder that is not here', async () => {
      const { loc, giver, swords } = twoRacks();
      const controller = makeStuff(() => new GetController());
      const ctx = makeContext(giver, loc);
      await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(fromModel(makeResult(swords, 'sword'), null, 'chest'), ctx));
      expect(swords.every((s) => s.getContainer() !== giver)).toBe(true);
      expect(ctx.getNotes()).toContainEqual(
        expect.objectContaining({ kind: 'empty-result', field: 'source', query: 'chest' }),
      );
    });
  });

  // ⭐ The narrow test that replaced a wall screen's `canMove` veto (the
  // `Screen` class is since retired; `fixedInPlace` is the row's word and
  // any Containable can set it). A bolted-down
  // thing refuses *an agent taking it* and nothing else: the same object
  // still moves through `ContainmentApi.move`, which is what a remodel,
  // a `place` and an author rearranging scenery all use.
  it('refuses to pick up something fixed in place, and still lets the world move it', async () => {
    const loc = makeStuff(() => new Place());
    const other = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const bench = makeStuff(() => {
      const b = new Sword();
      b.setName('bench');
      b.setFixedInPlace(true);
      return b;
    });
    ContainmentApi.move(bench, loc);

    const controller = makeStuff(() => new GetController());
    const ctx = makeContext(giver, loc);
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(makeModel(makeResult([bench], 'bench')), ctx));
    expect(bench.getContainer()).toBe(loc);
    expect(
      ctx
        .getNotes()
        .some((n) => n.kind === 'controller-rejected' && n.reason === 'fixed-in-place'),
    ).toBe(true);

    // Not immovable — only unpocketable. The remodel still lands.
    ContainmentApi.move(bench, other);
    expect(bench.getContainer()).toBe(other);
  });

  // ⭐ money-sweep review: `get zorkmids` in a bank reached the till's coin,
  // and its veto came out as "Something went wrong".
  it('refuses what its container keeps, in the container\'s own words — never a throw', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const till = makeStuff(() => new SecuredRack());
    ContainmentApi.move(till, loc);
    const sword = makeStuff(() => {
      const s = new Sword();
      s.setName('sword');
      return s;
    });
    ContainmentApi.move(sword, till);

    const controller = makeStuff(() => new GetController());
    const ctx = makeContext(giver, loc);
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(makeModel(makeResult([sword], 'sword')), ctx));
    expect(sword.getContainer()).toBe(till);
    // Refused through the `refused-by-container` row, which says the
    // container's own sentence.
    const refused = ctx.getNotes().find((n) => (n as { reason?: string }).reason === 'refused-by-container');
    expect(refused).toBeDefined();
    expect(JSON.stringify(refused)).toContain('The till is secured — withdraw through the teller.');
  });

  // ⭐ sanitation W9: a refused get said its reason AND "Nothing picked up.",
  // and two refused matches said the reason twice. Once, and nothing else.
  it('says a container\'s refusal once, and nothing after it, however many matches it refuses', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const till = makeStuff(() => new SecuredRack());
    ContainmentApi.move(till, loc);
    const swords = [1, 2].map(() => {
      const s = makeStuff(() => {
        const x = new Sword();
        x.setName('sword');
        return x;
      });
      ContainmentApi.move(s, till);
      return s;
    });
    const controller = makeStuff(() => new GetController());
    const ctx = makeContext(giver, loc);
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(makeModel(makeResult(swords, 'sword')), ctx));
    const reasons = ctx.getNotes().map((n) => (n as { reason?: string }).reason);
    expect(reasons.filter((r) => r === 'refused-by-container')).toHaveLength(1);
    expect(reasons).not.toContain('nothing-picked-up');
  });

  // ⭐ `get crock from kiln`: only what is in the named source is taken.
  // Before `from` was an argument, "from kiln" was two more words for the
  // targets to match — the ceramics drives lifted at the kiln every time,
  // and `get "plant pot" from kiln` took the potter's stamp off the bench.
  it('takes only what is in the named source, and leaves the rest of the matches', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const kiln = makeStuff(() => new Rack());
    ContainmentApi.move(kiln, loc);
    const inside = makeStuff(() => {
      const s = new Sword();
      s.setName('pot');
      return s;
    });
    ContainmentApi.move(inside, kiln);
    const loose = makeStuff(() => {
      const s = new Sword();
      s.setName('potter stamp');
      return s;
    });
    ContainmentApi.move(loose, loc);

    const controller = makeStuff(() => new GetController());
    const model = makeModel(makeResult([inside, loose, kiln as unknown as Stuff], 'pot'));
    (model as unknown as { source: unknown }).source = { stuff: kiln, raw: 'kiln' };
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(model, ctx$)))(makeContext(giver, loc));
    expect(inside.getContainer()).toBe(giver);
    expect(loose.getContainer()).toBe(loc);
    expect(kiln.getContainer()).toBe(loc);
  });

  it('says so when nothing by that name is in the source', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const kiln = makeStuff(() => new Rack());
    ContainmentApi.move(kiln, loc);
    const loose = makeStuff(() => {
      const s = new Sword();
      s.setName('pot');
      return s;
    });
    ContainmentApi.move(loose, loc);

    const controller = makeStuff(() => new GetController());
    const ctx = makeContext(giver, loc);
    const model = makeModel(makeResult([loose], 'pot'));
    (model as unknown as { source: unknown }).source = { stuff: kiln, raw: 'kiln' };
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(model, ctx));
    expect(loose.getContainer()).toBe(loc);
    expect(ctx.getNotes().some((n) => n.kind === 'empty-result')).toBe(true);
  });

  it('moves a single item from the location into inventory', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const sword = makeStuff(() => {
      const s = new Sword();
      s.setName('sword');
      return s;
    });
    ContainmentApi.move(sword, loc);

    const controller = makeStuff(() => new GetController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(makeResult([sword], 'sword')), ctx$)))(makeContext(giver, loc));
    expect(sword.getContainer()).toBe(giver);
  });

  it('reports failure when nothing matches the raw query', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);

    const controller = makeStuff(() => new GetController());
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

describe('GetController — quantity-bearing path', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ⭐ A bolted-down match must not eat the quantity slot. `get 1
  // crowsfoot` matches both the crowsfoot STOCK and the crowsfoot
  // bottles standing in it; spending the one slot on the immovable
  // counter and reporting `fixed-in-place` is not what was asked. A
  // live drive hit exactly this the moment the fixtures became fixed.
  it('skips a fixed-in-place match and takes the takeable one', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const counter = makeStuff(() => {
      const c = new Rack();
      c.setName('crowsfoot');
      return c;
    });
    (counter as unknown as { setFixedInPlace(b: boolean): void }).setFixedInPlace(true);
    ContainmentApi.move(counter, loc);
    const bottle = makeStuff(() => {
      const b = new Sword();
      b.setName('crowsfoot');
      return b;
    });
    ContainmentApi.move(bottle, loc);

    const controller = makeStuff(() => new GetController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(
        makeResult([counter, bottle] as never, 'crowsfoot', {
          value: { kind: 'count', n: 1 },
          mode: 'lenient',
        }),
      ), ctx$)))(makeContext(giver, loc));
    expect(bottle.getContainer()).toBe(giver);
    expect(counter.getContainer()).toBe(loc);
  });

  // ⭐ DISCRETE items, not a stack. The coin case below splits one stack;
  // this is N separate things sharing a keyword — a floor stock's dozen
  // grapefruits, a rack's dozen coupes — and it is the case the
  // `consigns` beat depends on. A bare `get <kw>` binds them ALL
  // (`greedy: true`), which is how a hand's inventory grew without
  // bound and made every later `consign` slower than the last; the beat
  // asks `get 1 <kw>` so its authored `batch` means something.
  it('takes exactly ONE of several discrete things sharing a keyword', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const swords = Array.from({ length: 5 }, () => {
      const sw = makeStuff(() => {
        const x = new Sword();
        x.setName('sword');
        return x;
      });
      ContainmentApi.move(sw, loc);
      return sw;
    });

    const controller = makeStuff(() => new GetController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(
        makeResult(swords as never, 'swords', {
          value: { kind: 'count', n: 1 },
          mode: 'lenient',
        }),
      ), ctx$)))(makeContext(giver, loc));

    const carried = giver.getContents().filter((c) => swords.includes(c as never));
    expect(carried.length).toBe(1);
    expect(loc.getContents().filter((c) => swords.includes(c as never)).length).toBe(4);
  });

  it('picks up 5 of a 30-coin pile (lenient count)', async () => {
    stubCoinClone();
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const pile = makeStuffAtPath(() => {
      const c = new Coin();
      c.setName('coin');
      return c;
    }, COIN_PATH);
    pile.setQuantity(30);
    ContainmentApi.move(pile, loc);

    const controller = makeStuff(() => new GetController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(
        makeResult([pile], 'coins', {
          value: { kind: 'count', n: 5 },
          mode: 'lenient',
        })
      ), ctx$)))(makeContext(giver, loc));
    // 5 ended up in inventory; remaining 25 are still on the floor.
    expect(pile.getQuantity()).toBe(25);
  });

  it('clamps a lenient overflow', async () => {
    stubCoinClone();
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const pile = makeStuffAtPath(() => {
      const c = new Coin();
      c.setName('coin');
      return c;
    }, COIN_PATH);
    pile.setQuantity(10);
    ContainmentApi.move(pile, loc);

    const controller = makeStuff(() => new GetController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(
        makeResult([pile], 'coins', {
          value: { kind: 'count', n: 99 },
          mode: 'lenient',
        })
      ), ctx$)))(makeContext(giver, loc));
    expect(pile.getContainer()).toBe(giver);
  });

  it('rejects strict overcount', async () => {
    stubCoinClone();
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const pile = makeStuffAtPath(() => {
      const c = new Coin();
      c.setName('coin');
      return c;
    }, COIN_PATH);
    pile.setQuantity(10);
    ContainmentApi.move(pile, loc);

    const controller = makeStuff(() => new GetController());
    const ctx = makeContext(giver, loc);
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(
      makeModel(
        makeResult([pile], 'coins', {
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
    expect(pile.getQuantity()).toBe(10);
    expect(pile.getContainer()).toBe(loc);
  });

  it('reports empty-result when no candidates are in the room', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);

    const controller = makeStuff(() => new GetController());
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

  it('all-kind picks up everything available', async () => {
    stubCoinClone();
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const pile = makeStuffAtPath(() => {
      const c = new Coin();
      c.setName('coin');
      return c;
    }, COIN_PATH);
    pile.setQuantity(7);
    ContainmentApi.move(pile, loc);

    const controller = makeStuff(() => new GetController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(
        makeResult([pile], 'coins', {
          value: { kind: 'all' },
          mode: 'lenient',
        })
      ), ctx$)))(makeContext(giver, loc));
    expect(pile.getContainer()).toBe(giver);
    expect(pile.getQuantity()).toBe(7);
  });
});

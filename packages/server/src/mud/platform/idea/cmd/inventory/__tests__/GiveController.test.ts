/**
 * GiveController tests — inter-Agent item transfer. The recipient
 * must be an Agent (gated by `requires: class:Agent`); the guarantee
 * lets the controller go straight to `ContainmentApi.move` into the
 * recipient's general inventory.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, vi } from 'vitest';
import GiveController from '../GiveController';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { NamedMixin } from '../../../../../lib/description/Named';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { Agent } from '../../../../../lib/stuff/Agent';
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
import type { MqlOneResult } from '../../../../../api/mql';
import { makeStuff, makeStuffAtPath } from '../../../../../lib/security/__tests__/test-setup';
import Coin from '../../../../thing/Coin';
import { NPC } from '../../../../../lib/npc/NPC';
import { MixinApi } from '../../../../../api/mixin';
import { TestHarnessApi } from '../../../../../api/test-harness';

class TestGiver extends SensorMixin(
  CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea)))),
) {
  static _mixinName = 'TestGiver';
}

/**
 * Test recipient — extends Agent (so the `class:Agent` semantics
 * match) and composes Container so the give path can hand items
 * into it. v1 Agents (Character / Avatar) all compose Container; the
 * test mirrors that shape.
 */
class TestRecipient extends SensorMixin(
  ContainerMixin(ContainableMixin(NamedMixin(Agent))),
) {
  static _mixinName = 'TestRecipient';
}

class TestItem extends ContainableMixin(NamedMixin(Idea)) {
  static _mixinName = 'TestItem';
}

function stubCommand(verb: string): CommandDefinition {
  return CommandDefinition.fromYaml(
    `verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`,
    '<test>',
  );
}

function makeContext(giver: TestGiver, location: Place): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: location as never,
    commandText: 'give',
    executionId: 'test',
    commandId: 'test',
    verb: 'give',
    command: stubCommand('give'),
  });
}

type GiveExecModel = Parameters<GiveController['execute']>[0];

function makeModel(
  item: MqlOneResult,
  recipient: MqlOneResult,
): GiveExecModel {
  return { item, recipient } as ModelData as unknown as GiveExecModel;
}

function one(stuff: Stuff | null, raw: string, prep?: string): MqlOneResult {
  const out: MqlOneResult = { stuff, raw };
  if (prep) out.prep = prep;
  return out;
}

describe('GiveController', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });

  it('give item to recipient: item lands in recipient inventory', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const alice = makeStuff(() => {
      const a = new TestRecipient();
      a.setName('alice');
      return a;
    });
    ContainmentApi.move(alice, loc);
    const apple = makeStuff(() => {
      const t = new TestItem();
      t.setName('apple');
      return t;
    });
    ContainmentApi.move(apple, giver);

    const controller = makeStuff(() => new GiveController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(one(apple, 'apple'), one(alice, 'alice', 'to')), ctx$)))(makeContext(giver, loc));

    expect(apple.getContainer()).toBe(alice);
  });

  it('give item recipient (no preposition) works identically', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const alice = makeStuff(() => {
      const a = new TestRecipient();
      a.setName('alice');
      return a;
    });
    ContainmentApi.move(alice, loc);
    const apple = makeStuff(() => {
      const t = new TestItem();
      t.setName('apple');
      return t;
    });
    ContainmentApi.move(apple, giver);

    const controller = makeStuff(() => new GiveController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(one(apple, 'apple'), one(alice, 'alice')), ctx$)))(makeContext(giver, loc));

    expect(apple.getContainer()).toBe(alice);
  });

  it('empty item resolution → empty-result note, no move', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const alice = makeStuff(() => {
      const a = new TestRecipient();
      a.setName('alice');
      return a;
    });
    ContainmentApi.move(alice, loc);

    const controller = makeStuff(() => new GiveController());
    const ctx = makeContext(giver, loc);
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(
      makeModel(one(null, 'turnips'), one(alice, 'alice', 'to')),
      ctx,
    ));

    const notes = ctx.getNotes();
    expect(
      notes.some(
        (n) =>
          n.kind === 'empty-result' &&
          (n as { field?: string }).field === 'item',
      ),
    ).toBe(true);
  });

  it('empty recipient resolution → empty-result note for recipient', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    const apple = makeStuff(() => {
      const t = new TestItem();
      t.setName('apple');
      return t;
    });
    ContainmentApi.move(apple, giver);

    const controller = makeStuff(() => new GiveController());
    const ctx = makeContext(giver, loc);
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(
      makeModel(one(apple, 'apple'), one(null, 'phantom', 'to')),
      ctx,
    ));

    const notes = ctx.getNotes();
    expect(
      notes.some(
        (n) =>
          n.kind === 'empty-result' &&
          (n as { field?: string }).field === 'recipient',
      ),
    ).toBe(true);
    // Item stayed in giver's inventory.
    expect(apple.getContainer()).toBe(giver);
  });

  it('⭐ coin handed to one of the world’s own people is passed on, the sum given; a loan is not', async () => {
    try {
      const loc = makeStuff(() => new Place());
      const giver = makeStuff(() => new TestGiver());
      ContainmentApi.move(giver, loc);
      const tolla = makeStuff(() => new NPC());
      ContainmentApi.move(tolla as never, loc);
      const passed = vi.spyOn(tolla, 'passOn').mockResolvedValue(undefined);
      const give = async (lend: boolean): Promise<void> => {
        const purse = makeStuffAtPath(() => {
          const c = new Coin();
          c._stampForTesting({ currency: 'zorkmid', quantity: 300 });
          return c;
        }, '/platform/thing/issued/Coin');
        ContainmentApi.move(purse, giver);
        const model = { ...makeModel(one(purse, 'coin'), one(tolla, 'tolla', 'to')), lend } as GiveExecModel;
        const controller = makeStuff(() => new GiveController());
        await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(model, ctx$)))(makeContext(giver, loc));
      };
      await give(true);
      expect(passed).not.toHaveBeenCalled();
      await give(false);
      expect(passed.mock.calls.map(([m]) => m.minor)).toEqual([300]);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('⭐ give 50 zorkmids: coin is named by VALUE — ⊙50 changes hands (PG2)', async () => {
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Coin(), path)) as unknown as typeof StuffApi.clone);
    try {
      const loc = makeStuff(() => new Place());
      const giver = makeStuff(() => new TestGiver());
      ContainmentApi.move(giver, loc);
      const iffy = makeStuff(() => {
        const a = new TestRecipient();
        a.setName('iffy');
        return a;
      });
      ContainmentApi.move(iffy, loc);
      const purse = makeStuffAtPath(() => {
        const c = new Coin();
        c._stampForTesting({ currency: 'zorkmid' });
        return c;
      }, '/platform/thing/issued/Coin');
      purse._stampForTesting({ quantity: 10_000 }); // ⊙100 — raw fixture state (setQuantity is gated)
      ContainmentApi.move(purse, giver);

      const controller = makeStuff(() => new GiveController());
      const item: MqlOneResult = {
        stuff: purse,
        raw: '50 zorkmids',
        quantity: { value: { kind: 'count', n: 50 }, mode: 'lenient' },
      };
      await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel(item, one(iffy, 'iffy', 'to')), ctx$)))(makeContext(giver, loc));

      const valueIn = (holder: Stuff): number =>
        [...(holder as unknown as { getContents(): Stuff[] }).getContents()]
          .reduce((n, c) => n + (MixinApi.isCash(c) ? c.getValueMinor() : 0), 0);
      expect(valueIn(iffy)).toBe(5000);
      expect(valueIn(giver)).toBe(5000);
    } finally {
      vi.restoreAllMocks();
    }
  });
});

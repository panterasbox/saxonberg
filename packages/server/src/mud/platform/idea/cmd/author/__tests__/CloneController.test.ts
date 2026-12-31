/**
 * CloneController tests — pin the hydrate-first refactor's
 * destination-resolution precedence: --into, --here, hydration
 * self-placement (Layer 3), giver-fallback (Layer 4).
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import CloneController from '../CloneController';
import { Idea } from '../../../../../lib/stuff/Idea';
import Place from '../../../../../lib/stuff/Place';
import { Stuff } from '../../../../../lib/stuff/Stuff';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { NamedMixin } from '../../../../../lib/description/Named';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { StuffApi } from '../../../../../api/stuff';
import { ShadowApi } from '../../../../../api/shadow';
import { ContainmentApi } from '../../../../../api/containment';
import { MessageApi } from '../../../../../api/message';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import {
  CommandApi,
  type CommandContext,
} from '../../../../../api/command';
import type { MqlOneResult } from '../../../../../api/mql';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../../../../lib/security/__tests__/test-setup';
import { AccessApi } from '../../../../../api/access';
import { TestHarnessApi } from '../../../../../api/test-harness';

class TestGiver extends SensorMixin(
  CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea))))
) {
  static _mixinName = 'TestGiver';
}

class TestContainable extends ContainableMixin(NamedMixin(Idea)) {
  static _mixinName = 'TestContainable';
}

// A Container + Containable destination (could stand in for an inventory).
class TestContainer extends ContainerMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = 'TestContainer';
}

// Non-Containable Stuff for the "left unplaced" path.
class TestNonContainable extends NamedMixin(Idea) {
  static _mixinName = 'TestNonContainable';
}

function stubClone(produce: () => Stuff): void {
  vi.spyOn(StuffApi, 'clone').mockImplementation(
    async () => produce() as never
  );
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
    commandText: 'clone',
    executionId: 'test',
    commandId: 'test',
    verb: 'clone',
    command: stubCommand('clone'),
  });
}

type CloneExecModel = Parameters<CloneController['execute']>[0];

function makeModel(opts: Partial<CloneExecModel>): CloneExecModel {
  return opts as CloneExecModel;
}

function captureTells() {
  // Mock MessageApi.scene to capture text passed through.
  const calls: string[] = [];
  vi.spyOn(MessageApi, 'scene').mockImplementation(
    () =>
      ({
        topic: () => ({
          toSelf: (m: { toMarkup?: () => string }) => {
            const text =
              typeof m?.toMarkup === 'function' ? m.toMarkup() : String(m);
            calls.push(text);
            return { send: () => undefined };
          },
        }),
      }) as never
  );
  return calls;
}

describe('CloneController.execute — hydrate-first', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
    /*
     * ⚠ This file is about CLONE PLACEMENT, not authorization — so the
     * permission answer is stubbed rather than assumed.
     *
     * It used to be assumed: `AccessApi.can` returned true whenever no
     * `AccessRegistry` was registered, which is every test here. That
     * fail-open is gone (a missing authority is not a grant), so the
     * dependency is now declared where a reader can see it.
     */
    vi.spyOn(AccessApi, "can").mockResolvedValue(true);
    vi.spyOn(AccessApi, "canAtPath").mockResolvedValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('reports unplaced for a non-Containable template', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);

    const cloned = makeStuffAtPath(
      () => new TestNonContainable(),
      '/test/non-containable'
    );
    stubClone(() => cloned);

    const tells = captureTells();
    const controller = makeStuff(() => new CloneController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel({ template: '/test/non-containable' }), ctx$)))(makeContext(giver, loc));

    expect(tells.length).toBe(1);
    expect(tells[0]).toMatch(/not Containable, left unplaced/);
  });

  it('C28: copies 2..N that cannot be placed are REPORTED by id, never dropped in silence', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);
    stubClone(() => makeStuffAtPath(() => new TestNonContainable(), '/test/non-containable'));

    const tells = captureTells();
    const controller = makeStuff(() => new CloneController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel({ template: '/test/non-containable', count: 3 }), ctx$)))(makeContext(giver, loc));

    const unplaced = tells.find((t) => /left unplaced: /.test(t));
    expect(unplaced).toBeDefined();
    expect(unplaced!.match(/not Containable/g)?.length).toBe(2);
  });

  it('places in --into when explicit override provided', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);

    const target = makeStuff(() => {
      const c = new TestContainer();
      c.setName('target');
      return c;
    });
    ContainmentApi.move(target, loc);

    const child = makeStuffAtPath(
      () => {
        const t = new TestContainable();
        t.setName('child');
        return t;
      },
      '/test/child'
    );
    stubClone(() => child);

    const tells = captureTells();
    const into: MqlOneResult = { stuff: target as never, raw: 'target' };
    const controller = makeStuff(() => new CloneController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel({ template: '/test/child', into }), ctx$)))(makeContext(giver, loc));

    expect(child.getContainer()).toBe(target);
    expect(tells.length).toBe(1);
    expect(tells[0]).toMatch(/into/);
  });

  it('places in --here environment', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);

    const child = makeStuffAtPath(
      () => {
        const t = new TestContainable();
        t.setName('thing');
        return t;
      },
      '/test/thing'
    );
    stubClone(() => child);

    captureTells();
    const controller = makeStuff(() => new CloneController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel({ template: '/test/thing', here: true }), ctx$)))(makeContext(giver, loc));

    expect(child.getContainer()).toBe(loc);
  });

  it('accepts hydration self-placement when no override given', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);

    // The "self-placed" container the template would have moved to.
    const target = makeStuff(() => {
      const c = new TestContainer();
      c.setName('treasury');
      return c;
    });
    ContainmentApi.move(target, loc);

    const child = makeStuffAtPath(
      () => {
        const t = new TestContainable();
        t.setName('artifact');
        return t;
      },
      '/test/artifact'
    );
    // Simulate the clone placing itself (a TPA console's seatIn) in target
    // BEFORE the controller gets it back from clone.
    stubClone(() => {
      ContainmentApi.move(child, target);
      return child;
    });

    const tells = captureTells();
    const controller = makeStuff(() => new CloneController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel({ template: '/test/artifact' }), ctx$)))(makeContext(giver, loc));

    // Layer 3: hydration placed it; no additional move.
    expect(child.getContainer()).toBe(target);
    expect(tells.length).toBe(1);
    expect(tells[0]).toMatch(/placed by template into/);
  });

  it('falls back to giver inventory when no override AND no self-placement', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);

    const child = makeStuffAtPath(
      () => {
        const t = new TestContainable();
        t.setName('trinket');
        return t;
      },
      '/test/trinket'
    );
    stubClone(() => child);

    captureTells();
    const controller = makeStuff(() => new CloneController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel({ template: '/test/trinket' }), ctx$)))(makeContext(giver, loc));

    expect(child.getContainer()).toBe(giver);
  });

  it('Layer 1 (--into) overrides hydration self-placement and notes the override', async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, loc);

    const declared = makeStuff(() => {
      const c = new TestContainer();
      c.setName('declared');
      return c;
    });
    ContainmentApi.move(declared, loc);

    const override = makeStuff(() => {
      const c = new TestContainer();
      c.setName('override');
      return c;
    });
    ContainmentApi.move(override, loc);

    const child = makeStuffAtPath(
      () => {
        const t = new TestContainable();
        t.setName('sword');
        return t;
      },
      '/test/sword'
    );
    stubClone(() => {
      ContainmentApi.move(child, declared);
      return child;
    });

    const tells = captureTells();
    const into: MqlOneResult = { stuff: override as never, raw: 'override' };
    const controller = makeStuff(() => new CloneController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel({ template: '/test/sword', into }), ctx$)))(makeContext(giver, loc));

    expect(child.getContainer()).toBe(override);
    expect(tells.length).toBe(1);
    expect(tells[0]).toMatch(/overrode template's container/);
  });

  /**
   * ⭐⭐ **A row nothing has instanced yet is still clonable.**
   *
   * The access check resolves title through a live REPRESENTATIVE at the
   * source path. With no live instance there is none, so `zoneOf(null)`
   * gave the empty path, `ownerOf('')` gave null, and the clone was
   * refused to everybody — **a row was not clonable until somebody had
   * already cloned it**, which is a bootstrap nobody can perform.
   *
   * It was not hypothetical. `/system/transport/thing/coach` is a
   * shipped row that no locality places, so no player in the game could
   * stand up a coach. Found by the base-class narrowing drive, which
   * needed one.
   */
  describe('⭐⭐ the KIND decides, not wherever a copy stands (the ceramics drive)', () => {
    it('a live copy on somebody else\'s ground does not refuse the clone', async () => {
      const loc = makeStuff(() => new Place());
      const giver = makeStuff(() => new TestGiver());
      ContainmentApi.move(giver, loc);
      // A copy of the kind already stands somewhere — under a town's title
      // the giver does not hold. The old gate walked THAT copy's zone.
      makeStuffAtPath(() => new TestContainable(), '/test/flask');
      const can = vi.spyOn(AccessApi, 'can').mockResolvedValue(false);
      const canAtPath = vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
      const child = makeStuff(() => new TestContainable());
      stubClone(() => {
        ContainmentApi.move(child, loc);
        return child;
      });

      await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new CloneController()).execute(makeModel({ template: '/test/flask', here: true }), ctx$)))(makeContext(giver, loc));

      expect(canAtPath).toHaveBeenCalledWith(giver, 'clone', '/test/flask');
      expect(can, 'no representative copy is consulted').not.toHaveBeenCalled();
      expect(child.getContainer()).toBe(loc);
    });
  });

  describe('⭐⭐ a template with no live instance', () => {
    it('asks the PATH question instead, and a titled path answers', async () => {
      const loc = makeStuff(() => new Place());
      const giver = makeStuff(() => new TestGiver());
      ContainmentApi.move(giver, loc);

      // No instance of `/test/coach` exists anywhere — which is the
      // whole case.
      const can = vi.spyOn(AccessApi, 'can').mockResolvedValue(false);
      const canAtPath = vi
        .spyOn(AccessApi, 'canAtPath')
        .mockResolvedValue(true);

      const child = makeStuffAtPath(() => {
        const t = new TestContainable();
        t.setName('coach');
        return t;
      }, '/test/coach-instance');
      stubClone(() => {
        ContainmentApi.move(child, loc);
        return child;
      });

      const controller = makeStuff(() => new CloneController());
      await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel({ template: '/test/coach', here: true }), ctx$)))(makeContext(giver, loc));

      expect(
        canAtPath,
        'with no representative, the path-targeted gate is the question',
      ).toHaveBeenCalledWith(giver, 'clone', '/test/coach');
      expect(can, 'and the representative gate is not consulted').not.toHaveBeenCalled();
      expect(child.getContainer()).toBe(loc);
    });

    it('⚠ and untitled STILL fails closed — this is not a hole', async () => {
      const loc = makeStuff(() => new Place());
      const giver = makeStuff(() => new TestGiver());
      ContainmentApi.move(giver, loc);
      vi.spyOn(AccessApi, 'can').mockResolvedValue(false);
      vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(false);

      let cloned = false;
      stubClone(() => {
        cloned = true;
        return makeStuff(() => new TestContainable());
      });

      const controller = makeStuff(() => new CloneController());
      await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(makeModel({ template: '/test/nowhere', here: true }), ctx$)))(makeContext(giver, loc));
      expect(cloned, 'an untitled path clones nothing').toBe(false);
    });
  });
});

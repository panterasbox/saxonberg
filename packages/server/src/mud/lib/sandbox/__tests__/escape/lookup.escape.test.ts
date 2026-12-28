/**
 * Escape battery — LOOKUP: MQL resolution hygiene + the proxy
 * backstop. Circle-context MQL (`reachable`) never resolves a field
 * object even when one is physically present in the pool's walk; the
 * omni/system mode sees everything; and even a leaked reference denies
 * at dispatch. Fails without the resolver's `filterScopeCompatible`
 * pass (and, independently, without the proxy check).
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '../../../../api/stuff';
import { stampTemplatePathForTest } from '../../../security/__tests__/test-setup';
import Location from '../../../../platform/place/Location';
import { MqlApi } from '../../../../api/mql';
import { ContainmentApi } from '../../../../api/containment';
import { ContainerMixin } from '../../../spatial/Container';
import { ContainableMixin } from '../../../spatial/Containable';
import Place from '../../../stuff/Place';
import {
  ExecutionContextApi,
  OMNI_SCOPE,
} from '../../../../api/execution-context';
import { SecurityError } from '../../../security/errors';
import { Idea } from '../../../stuff/Idea';
import type { Stuff } from '../../../stuff/Stuff';
import type { CommandGiver } from '../../../command/CommandGiver';

/*
 * ⚠ **20 s, not vitest's 5 s default.** Every sandbox test stands up a
 * circle and runs at least one session ceremony, which costs seconds —
 * so on a loaded full-suite run they time out in ones and twos while
 * passing in isolation, which reads as a flake and is really a budget.
 * The measurement and the argument for raising it per FILE rather than
 * globally live in `escape/round-trip.test.ts`.
 */
vi.setConfig({ testTimeout: 20_000 });


const SCOPE = '/home/escape-tester';

class TestActor extends ContainerMixin(ContainableMixin(Idea)) {}
class Contraband extends ContainableMixin(Idea) {
  public snatch(): void {}
}

function reachableFrom(actor: Stuff): Stuff[] {
  return MqlApi.resolveMany('~reachable', {
    commandGiver: actor as unknown as Stuff & CommandGiver,
    scope: '~reachable',
  }).stuff;
}

describe('sandbox-escape: lookup', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  afterEach(() => {
    ExecutionContextApi._clearForTesting();
  });

  async function stageRoomWithContraband(): Promise<{
    actor: TestActor;
    circleItem: Contraband;
    fieldItem: Contraband;
  }> {
    // The circle's little world (room, actor, an in-scope item)…
    const staged = (await ExecutionContextApi.runRootGuarded(
      null,
      'stage',
      async () => {
        const room = await StuffApi.create(() => new Place());
        const actor = await StuffApi.create(() => new TestActor());
        const circleItem = await StuffApi.create(() => new Contraband());
        ContainmentApi.move(actor, room);
        ContainmentApi.move(circleItem, room);
        return { actor, circleItem, room };
      },
      'rethrow',
      { acting: { boundary: 'test' }, circleScope: SCOPE }
    ))!;
    // …with one FIELD object physically smuggled into the pool's walk
    // by system context (the adversarial setup).
    const fieldItem = await StuffApi.create(() => new Contraband());
    ExecutionContextApi.runRoot(
      null,
      'smuggle',
      () => {
        ContainmentApi.move(fieldItem, staged.room);
      },
      { acting: { boundary: 'test' }, circleScope: OMNI_SCOPE }
    );
    return { actor: staged.actor, circleItem: staged.circleItem, fieldItem };
  }

  it('circle-context reachable excludes the field object; omni sees it', async () => {
    const { actor, circleItem, fieldItem } = await stageRoomWithContraband();

    ExecutionContextApi.runRoot(
      null,
      'escape',
      () => {
        const ids = reachableFrom(actor).map((s) => s.stuffId);
        expect(ids).toContain(circleItem.stuffId);
        expect(ids).not.toContain(fieldItem.stuffId);
      },
      { acting: { boundary: 'test' }, circleScope: SCOPE }
    );

    ExecutionContextApi.runRoot(
      null,
      'maintenance',
      () => {
        const ids = reachableFrom(actor).map((s) => s.stuffId);
        expect(ids).toContain(fieldItem.stuffId);
      },
      { acting: { boundary: 'test' }, circleScope: OMNI_SCOPE }
    );
  });

  it('⭐ a place standing in a circle does not end a search of rows outside in the boundary\'s error', async () => {
    const inside = (await ExecutionContextApi.runRootGuarded(
      null, 'stage', () => StuffApi.create(() => new Location()), 'rethrow', { acting: { boundary: 'test' }, circleScope: SCOPE },
    ))!;
    stampTemplatePathForTest(inside, '/test/place/hall', true);
    const own = await StuffApi.create(() => new TestActor());
    // `goto` searches so; a place is asked for its details as it is scored.
    const search = (): string[] =>
      MqlApi.resolveMany('hall', { commandGiver: own as unknown as Stuff & CommandGiver, scope: '/test/**' }).stuff.map((x) => x.stuffId);
    expect(search).not.toThrow();
    expect(search()).not.toContain(inside.stuffId);
  });

  it('the backstop: a leaked reference still denies on dispatch', async () => {
    const { fieldItem } = await stageRoomWithContraband();
    ExecutionContextApi.runRoot(
      null,
      'escape',
      () => {
        expect(() => fieldItem.snatch()).toThrow(SecurityError);
      },
      { acting: { boundary: 'test' }, circleScope: SCOPE }
    );
  });
});

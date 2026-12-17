/**
 * ReactController — the emote-expression's sigils (species finalize, audit
 * 8): the verb goes in BARE (`react nod`, reactions.md) and asks the
 * catalog; ⭐ `:` is FREE-FORM, as everywhere since the sigil reversal
 * (emotes.md) — it never names a catalog emote, even one that exists.
 */

import '../../../../../../../test-bootstrap';
import { describe, it, expect, vi, afterEach } from 'vitest';
import ReactController from '../ReactController';
import { Idea } from '../../../../../../lib/stuff/Idea';
import { ContainerMixin } from '../../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../../lib/spatial/Containable';
import { SensorMixin } from '../../../../../../lib/message/Sensor';
import { SoulMixin } from '../../../../../../lib/social/Soul';
import { NamedMixin } from '../../../../../../lib/description/Named';
import { ContainmentApi } from '../../../../../../api/containment';
import { ReactionApi } from '../../../../../../api/reaction';
import { SoulApi } from '../../../../../../api/soul';
import { StuffApi } from '../../../../../../api/stuff';
import { CommandApi, type CommandContext, type CommandModel } from '../../../../../../api/command';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import { makeStuff } from '../../../../../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';

class Room extends ContainerMixin(Idea) {}
class Reactor extends SoulMixin(SensorMixin(NamedMixin(ContainableMixin(Idea)))) {}

function context(giver: Stuff, room: Room): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: room as never,
    commandText: 'react',
    executionId: 'test',
    commandId: 'test',
    verb: 'react',
    command: CommandDefinition.fromYaml('verbs: [react]\ncontroller: social/ReactController\ndescription: stub\n', '<test>'),
    interactive: { id: 'iact-react', lastDeliveredAct: () => 'act-1' } as never,
  });
}

async function react(expression: string) {
  const room = makeStuff(() => new Room());
  const reactor = makeStuff(() => new Reactor());
  ContainmentApi.move(reactor as never, room as never);
  vi.spyOn(ReactionApi, 'isReactableAct').mockReturnValue(true);
  vi.spyOn(ReactionApi, 'scopeOf').mockReturnValue(`location:${room.stuffId}`);
  // The catalog is watched: a bare word asks it, `:` must never reach it.
  const resolve = vi.spyOn(SoulApi, 'resolve').mockResolvedValue(null);
  const free = vi.fn();
  vi.spyOn(reactor, 'emoteFree').mockImplementation(free);
  const ctx = context(reactor, room);
  const controller = makeStuff(() => new ReactController());
  await TestHarnessApi.actAs(reactor, () => controller.execute({ expression } as CommandModel as never, ctx));
  return { reactor, free, resolve };
}

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('react — the expression', () => {
  it('⭐ `:` reacts free-form, word for word, and never asks the catalog', async () => {
    const { free, resolve } = await react(':grins from ear to ear');
    expect(resolve).not.toHaveBeenCalled();
    expect(free).toHaveBeenCalledWith('grins from ear to ear', undefined, 'act-1');
  });

  it('a bare word asks the catalog for that emote', async () => {
    const { resolve } = await react('nod');
    expect(resolve).toHaveBeenCalledWith('nod');
  });
});

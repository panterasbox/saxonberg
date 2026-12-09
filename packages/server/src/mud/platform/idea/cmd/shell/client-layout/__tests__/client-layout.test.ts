/**
 * The `client-layout` controllers — the arrangement axis, one per
 * subcommand (controller-liquidity W7b; its own verb since W16).
 *
 * Acceptance criterion 6: arrangements resolve against **the active
 * mode's shipped defaults plus this player's saved ones**, not a frozen
 * list; `save` names one; a name belonging to another mode is refused
 * *with that mode named*; and a saved name can never silently shadow a
 * shipped default.
 *
 * The push wire is spied so the test runs without a backend.
 */

import "../../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, vi } from 'vitest';
import ClientLayoutListController from '../ClientLayoutListController';
import ClientLayoutRecallController from '../ClientLayoutRecallController';
import ClientLayoutSaveController from '../ClientLayoutSaveController';
import ClientLayoutForgetController from '../ClientLayoutForgetController';
import { HasInteractiveMixin } from '../../../../../../lib/connection/HasInteractive';
import { ClientStateMixin } from '../../../../../../lib/connection/ClientState';
import { SaxonbergClientMixin } from '../../../../../../lib/connection/SaxonbergClient';
import { CommandGiverMixin } from '../../../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../../../lib/message/Sensor';
import { ContainerMixin } from '../../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../../lib/spatial/Containable';
import { Idea } from '../../../../../../lib/stuff/Idea';
import Place from '../../../../../../lib/stuff/Place';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import {
  CommandApi,
  type CommandContext,
  type ModelData,
} from '../../../../../../api/command';
import { StuffApi } from '../../../../../../api/stuff';
import { ShadowApi } from '../../../../../../api/shadow';
import { ContainmentApi } from '../../../../../../api/containment';
import { makeStuff } from '../../../../../../lib/security/__tests__/test-setup';
import type { ArrangementSpec } from '@saxonberg/types';
import { MAX_SAVED_ARRANGEMENTS_PER_MODE } from '@saxonberg/types';
import { TestHarnessApi } from '../../../../../../api/test-harness';

class TestActor extends SaxonbergClientMixin(ClientStateMixin(HasInteractiveMixin(
  SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(Idea)))),
))) {
  static _mixinName = 'TestActor';
}

function stubCommand(): CommandDefinition {
  return CommandDefinition.fromYaml(
    `verbs: [client-layout]\ncontroller: ClientLayoutRecallController\ndescription: stub\n`,
    '<test>',
  );
}

function makeContext(actor: TestActor, location: Place): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: actor as never,
    location: location as never,
    commandText: 'client-layout',
    executionId: 'test',
    commandId: 'test',
    verb: 'client-layout',
    command: stubCommand(),
  });
}

interface LayoutModel extends ModelData {
  name?: string;
  target?: string;
}

/**
 * The dispatcher's pick, from the words the old single model carried:
 * `save`/`forget`/`list` are stanzas whose name is `target`; anything
 * else is the recall (the fallthrough).
 */
function controllerFor(model: { name?: string; target?: string }): {
  controller: { execute(m: never, c: never): unknown };
  model: { name?: string };
} {
  switch (model.name) {
    case 'save':
      return { controller: makeStuff(() => new ClientLayoutSaveController()), model: { name: model.target } };
    case 'forget':
      return { controller: makeStuff(() => new ClientLayoutForgetController()), model: { name: model.target } };
    case 'list':
      return { controller: makeStuff(() => new ClientLayoutListController()), model: {} };
    default:
      return { controller: makeStuff(() => new ClientLayoutRecallController()), model: { name: model.name } };
  }
}

describe('the client-layout controllers', () => {
  let actor: TestActor;
  let location: Place;
  let pushSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    location = makeStuff(() => new Place());
    actor = makeStuff(() => new TestActor());
    ContainmentApi.move(actor, location);
    pushSpy = vi
      .spyOn(actor, 'pushClientStateUpdate')
      .mockImplementation(() => {});
  });

  async function run(model: LayoutModel): Promise<CommandContext> {
    const picked = controllerFor(model);
    const ctx = makeContext(actor, location);
    await ((ctx$) => TestHarnessApi.actAs((ctx$ as { commandGiver: unknown }).commandGiver, () => picked.controller.execute(picked.model as never, ctx$)))(ctx as never);
    return ctx;
  }

  function rejection(ctx: CommandContext): string | undefined {
    return ctx.getNotes().find((n) => n.kind === 'controller-rejected')
      ?.reason;
  }

  function saved(): Record<string, Record<string, ArrangementSpec>> {
    return actor.getClientState('cockpit.savedArrangements');
  }

  it('recalls a shipped arrangement of the active mode, and pushes', async () => {
    actor.setClientState('cockpit.mode', 'watch');
    const ctx = await run({ name: 'streamer' });
    expect(actor.getCockpitArrangement()).toBe('streamer');
    expect(ctx.getStatus()).toBe('ok');
    // The push is how the client learns; without it the switch only
    // lands on the next reconnect.
    expect(pushSpy).toHaveBeenCalledWith(
      'cockpit.arrangements',
      expect.objectContaining({ watch: 'streamer' }),
    );
  });

  it('does not push when it refuses', async () => {
    await run({ name: 'nonesuch' });
    expect(pushSpy).not.toHaveBeenCalled();
  });

  /*
   * The compatibility projection. The shipped client still swaps its
   * frame off `cockpit.layout`, so the arrangement axis has to keep
   * that key painted until the client reads mode + arrangement itself.
   */
  it('projects the legacy layout key for the shipped client', async () => {
    actor.setClientState('cockpit.mode', 'watch');
    await run({ name: 'streamer' });
    expect(actor.getClientState('cockpit.layout')).toBe('streamer');

    await run({ name: 'viewer' });
    expect(actor.getClientState('cockpit.layout')).toBe('livestream-viewer');
  });

  /*
   * Criterion 6's headline: NOT a frozen list. `wide` is not a shipped
   * name anywhere, so it can only resolve because the player saved it.
   */
  it('resolves a saved arrangement, not just the shipped set', async () => {
    const refused = await run({ name: 'wide' });
    expect(rejection(refused)).toBe('unknown-arrangement');

    await run({ name: 'save', target: 'wide' });
    expect(saved().explore?.wide).toEqual({ cards: [] });

    const ok = await run({ name: 'wide' });
    expect(rejection(ok)).toBeUndefined();
    expect(actor.getCockpitArrangement()).toBe('wide');
  });

  /*
   * A dead end ("unknown arrangement") would be a lie to a player who
   * has that name one door over. The refusal names the mode.
   */
  it('refuses a name from another mode, naming that mode', async () => {
    // `viewer` ships with watch; the actor is in explore.
    const ctx = await run({ name: 'viewer' });
    expect(rejection(ctx)).toBe('wrong-mode-arrangement');
    const detail = ctx
      .getNotes()
      .find((n) => n.kind === 'controller-rejected')?.detail;
    expect(detail).toContain('watch');
    expect(actor.getCockpitArrangement()).toBe('default');
  });

  /*
   * Shadowing is refused at SAVE time, where it can still be explained,
   * rather than resolved silently at recall time in favour of whichever
   * happened to be checked first.
   */
  it('⭐ save records each card\'s shape and place, in units — never a subject card (client-surface D5)', async () => {
    const controller = makeStuff(() => new ClientLayoutSaveController());
    const ctx = CommandApi.createCommandContext({
      commandGiver: actor as never,
      location: location as never,
      commandText: 'client-layout save wide',
      executionId: 'test',
      commandId: 'test',
      verb: 'client-layout',
      command: stubCommand(),
      interactive: {
        listCards: () => [
          { instanceId: 'c1', cardId: 'who', key: 'who', pinned: true, live: false, size: 'medium', minimized: false, placed: { col: 1, row: 0 } },
          { instanceId: 'c2', cardId: 'news', key: 'news', pinned: false, live: false, size: 'unit', minimized: true },
          { instanceId: 'c3', cardId: 'subject', key: 'look', pinned: false, live: true, size: 'unit', minimized: false, role: 'here' },
          { instanceId: 'c4', cardId: 'terminal', key: 'cockpit terminal All', pinned: true, live: false, size: 'medium', minimized: false, role: 'primary', terminal: { filter: { view: 'All' }, barId: 'bar-1', primary: true } },
          { instanceId: 'c5', cardId: 'terminal', key: 'cockpit terminal #gossip', pinned: true, live: false, size: 'unit', minimized: false, terminal: { filter: { channel: 'gossip' }, barId: 'bar-2', primary: false } },
        ],
      } as never,
    });
    await ((ctx$) => TestHarnessApi.actAs((ctx$ as { commandGiver: unknown }).commandGiver, () => controller.execute({ name: 'wide' } as never, ctx$)))(ctx as never);
    expect(saved().explore?.wide).toEqual({
      cards: [
        { cardId: 'who', size: 'medium', pinned: true, placed: { col: 1, row: 0 } },
        { cardId: 'news', size: 'unit', pinned: false, minimized: true },
        // ⭐ Every terminal, with its filter and whether it is the primary.
        { cardId: 'terminal', size: 'medium', pinned: true, terminal: { filter: { view: 'All' }, primary: true } },
        { cardId: 'terminal', size: 'unit', pinned: true, terminal: { filter: { channel: 'gossip' } } },
      ],
    });
  });

  /*
   * ⭐ Drive step 9's controller half: a layout NAMED `list` — which used
   * to be caught before names and could never be recalled — saves and
   * recalls (`client-layout save list` / `client-layout recall list`).
   */
  it('⭐ a layout named `list` saves and recalls', async () => {
    const save = await run({ name: 'save', target: 'list' });
    expect(rejection(save)).toBeUndefined();
    expect(saved().explore?.list).toBeDefined();
    await run({ name: 'default' });
    const recalled = makeStuff(() => new ClientLayoutRecallController());
    const ctx = makeContext(actor, location);
    await ((ctx$) => TestHarnessApi.actAs((ctx$ as { commandGiver: unknown }).commandGiver, () => recalled.execute({ name: 'list' } as never, ctx$)))(ctx as never);
    expect(rejection(ctx)).toBeUndefined();
    expect(actor.getCockpitArrangement()).toBe('list');
  });

  it('never lets a saved name shadow a shipped default', async () => {
    actor.setClientState('cockpit.mode', 'watch');
    const ctx = await run({ name: 'save', target: 'viewer' });
    expect(rejection(ctx)).toBe('bad-arrangement-name');
    expect(saved().watch?.viewer).toBeUndefined();
  });

  it('bounds a player-supplied name', async () => {
    const tooLong = await run({ name: 'save', target: 'x'.repeat(33) });
    expect(rejection(tooLong)).toBe('bad-arrangement-name');

    // A blank name never reaches here from the binder (the stanza's
    // `name` is required); handed one, the name rule refuses it.
    const empty = await run({ name: 'save', target: '   ' });
    expect(rejection(empty)).toBe('bad-arrangement-name');

    expect(Object.keys(saved().explore ?? {})).toEqual([]);
  });

  describe('forget', () => {
    beforeEach(async () => {
      await run({ name: 'save', target: 'wide' });
    });

    it('drops a saved arrangement', async () => {
      const ctx = await run({ name: 'forget', target: 'wide' });
      expect(rejection(ctx)).toBeUndefined();
      expect(saved().explore?.wide).toBeUndefined();
    });

    it('falls back to the mode default when forgetting the active one', async () => {
      expect(actor.getCockpitArrangement()).toBe('wide');
      await run({ name: 'forget', target: 'wide' });
      expect(actor.getCockpitArrangement()).toBe('default');
    });

    it('refuses to forget a shipped arrangement', async () => {
      const ctx = await run({ name: 'forget', target: 'default' });
      expect(rejection(ctx)).toBe('shipped-arrangement');
    });

    it('refuses to forget one you never saved', async () => {
      const ctx = await run({ name: 'forget', target: 'narrow' });
      expect(rejection(ctx)).toBe('unknown-arrangement');
    });
  });

  it('lists the union, marking origin and the active one', async () => {
    actor.setClientState('cockpit.mode', 'watch');
    await run({ name: 'save', target: 'wide' });
    const names = actor.getArrangementNames('watch');
    expect(names).toEqual(['viewer', 'streamer', 'wide']);
    expect(actor.isShippedArrangement('watch', 'viewer')).toBe(true);
    expect(actor.isShippedArrangement('watch', 'wide')).toBe(false);

    const ctx = await run({ name: 'list' });
    expect(rejection(ctx)).toBeUndefined();
    expect(ctx.getStatus()).toBe('ok');
  });

  it('keeps saved arrangements scoped per mode', async () => {
    await run({ name: 'save', target: 'wide' });
    actor.setClientState('cockpit.mode', 'chat');
    // Saved in explore, so it must not resolve in chat...
    const ctx = await run({ name: 'wide' });
    expect(rejection(ctx)).toBe('wrong-mode-arrangement');
    // ...and the same name may be saved independently here.
    await run({ name: 'save', target: 'wide' });
    expect(saved().chat?.wide).toBeDefined();
    expect(saved().explore?.wide).toBeDefined();
  });

  /*
   * ⚠ The COUNT is capped, not just the name. `save` writes a
   * player-chosen key into a PERSISTED map, so uncapped it is unbounded
   * growth of the player's own stored document — self-inflicted, which
   * is exactly why it is easy to leave open and easy to regret.
   *
   * ⭐ Overwriting an existing name stays allowed at the cap, because
   * it adds no key. A cap that blocked re-saving a layout you already
   * have would be punishing the wrong act.
   */
  it('caps how many arrangements one mode can hold, but still allows overwrite', async () => {
    for (let i = 0; i < MAX_SAVED_ARRANGEMENTS_PER_MODE; i += 1) {
      await run({ name: 'save', target: `layout-${i}` });
    }
    expect(Object.keys(saved().explore ?? {}).length).toBe(
      MAX_SAVED_ARRANGEMENTS_PER_MODE,
    );

    await run({ name: 'save', target: 'one-too-many' });
    expect(saved().explore?.['one-too-many']).toBeUndefined();

    // …but the one already there can still be re-saved.
    await run({ name: 'save', target: 'layout-0' });
    expect(saved().explore?.['layout-0']).toBeDefined();
    expect(Object.keys(saved().explore ?? {}).length).toBe(
      MAX_SAVED_ARRANGEMENTS_PER_MODE,
    );
  });
});

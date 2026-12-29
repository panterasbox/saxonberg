/**
 * The `client-shelf` controllers — `list | pin | unpin | first <row>`,
 * one per subcommand (controller-liquidity W7b;
 * its own verb since W16).
 *
 * These tests drive a bound model directly and so **skip the binder**;
 * the refusals of an unknown action or row are the VIEW's now (`row` is a
 * enum `values:` equal to `SHELF_ROW_IDS`), asserted here through the real
 * cockpit view and in `api/__tests__/cockpit-verb.test.ts`.
 *
 * ⭐ The refusals matter more than the writes here. The shelf is a
 * closed vocabulary; a verb that accepted an unknown row would persist
 * a name nothing can render, and one that refused without naming the
 * known set would leave the player guessing at it.
 */

import '../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import ClientShelfListController from '../ClientShelfListController';
import ClientShelfPinController from '../ClientShelfPinController';
import ClientShelfUnpinController from '../ClientShelfUnpinController';
import ClientShelfFirstController from '../ClientShelfFirstController';
import { CommandLineApi } from '../../../../../../api/command-line';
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
import { SHELF_ROW_IDS, DEFAULT_SHELF } from '@saxonberg/types';
import { TestHarnessApi } from '../../../../../../api/test-harness';

const SHELF_KEY = 'cockpit.shelf';

class TestActor extends SaxonbergClientMixin(ClientStateMixin(HasInteractiveMixin(
  SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(Idea)))),
))) {
  static _mixinName = 'TestActor';
  public received: Array<{ topic?: string; body?: string }> = [];
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as { topic?: string; body?: string });
  }
}

function stubCommand(): CommandDefinition {
  return CommandDefinition.fromYaml(
    `verbs: [client-shelf]\ncontroller: ClientShelfListController\ndescription: stub\n`,
    '<test>',
  );
}

function makeContext(actor: TestActor, location: Place): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: actor as never,
    location: location as never,
    commandText: 'client-shelf',
    executionId: 'test',
    commandId: 'test',
    verb: 'client-shelf',
    command: stubCommand(),
  });
}

interface ShelfModel extends ModelData {
  action?: string;
  row?: string;
}

/** The real view's verdict on a typed line — the refusals moved there. */
async function viewRefusal(
  line: string,
): Promise<{ error: string; summary?: string; available?: string[] } | null> {
  if (!CommandApi.getCommand('platform/cmd/shell/client/client-shelf.yaml')) await CommandApi.preloadAll();
  const view = CommandApi.getCommand('platform/cmd/shell/client/client-shelf.yaml')!;
  const asm = CommandApi.assemble(CommandLineApi.parsePipeline(line).commands[0]!, view, {
    commandGiver: {} as never,
    location: {} as never,
  });
  return 'error' in asm
    ? (asm as { error: string; summary?: string; available?: string[] })
    : null;
}

const SHELF = {
  list: ClientShelfListController,
  pin: ClientShelfPinController,
  unpin: ClientShelfUnpinController,
  first: ClientShelfFirstController,
} as const;

describe('the client-shelf controllers', () => {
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

  async function run(model: ShelfModel): Promise<CommandContext> {
    const Ctor = SHELF[(model.action ?? 'list') as keyof typeof SHELF];
    const controller = makeStuff(() => new Ctor());
    const ctx = makeContext(actor, location);
    await ((ctx$) => TestHarnessApi.actAs((ctx$ as { commandGiver: unknown }).commandGiver, () => controller.execute(model as never, ctx$)))(ctx as never);
    return ctx;
  }

  function shelf(): string[] {
    return actor.getClientState<string[]>(SHELF_KEY);
  }

  function lastBody(): string {
    const frames = actor.received;
    return JSON.stringify(frames[frames.length - 1] ?? {});
  }

  function rejected(ctx: CommandContext): string | undefined {
    const note = ctx
      .getNotes()
      .find((n) => n.kind === 'controller-rejected') as
      | { reason?: string }
      | undefined;
    return note?.reason;
  }

  /*
   * ⭐ **Never default-pin a widget that does not do anything yet.** The
   * default is the three WIRED rows, not all nine — a new player's first
   * impression should not be six dead boxes, however truthfully each one
   * explains itself. The honesty convention still lands, in the widget
   * menu, where a player is actually asking what a row would show.
   */
  it('⭐ starts with only the wired rows pinned', () => {
    expect(shelf()).toEqual([...DEFAULT_SHELF]);
    // `body` joined the default when it started answering (nutrition-
    // and-fitness), `aether` when IT did (aether-devices): the five WIRED
    // rows, never the whole catalogue.
    expect(shelf()).toEqual(['play', 'renown', 'skill', 'body', 'aether']);
    expect(SHELF_ROW_IDS).toHaveLength(11);
  });

  /*
   * ⚠ And the hatched six are absent from the default, by name. A
   * regression here would put a dead widget in front of every new
   * player, which is exactly what this default exists to prevent.
   */
  it('⚠ default-pins no hatched row', () => {
    for (const row of ['make', 'coin', 'status', 'time', 'online', 'docket']) {
      expect(shelf(), `${row} was default-pinned`).not.toContain(row);
    }
  });

  describe('pin', () => {
    it('adds a hatched row, at the end, and pushes the update', async () => {
      // `coin` is NOT default-pinned (it is one of the hatched six), so
      // this is the real path a player takes to add one.
      expect(shelf()).not.toContain('coin');
      pushSpy.mockClear();

      const ctx = await run({ action: 'pin', row: 'coin' });

      expect(shelf()).toContain('coin');
      expect(shelf()[shelf().length - 1]).toBe('coin');
      expect(pushSpy).toHaveBeenCalledWith(SHELF_KEY, expect.any(Array));
      expect(ctx.getStatus()).toBe('ok');
    });

    /*
     * ⚠ Not an error — the state the player asked for is the state they
     * have. What must not happen is the row appearing twice, which the
     * schema validator would then reject on the next write.
     */
    it('pinning twice does not duplicate the row', async () => {
      await run({ action: 'pin', row: 'coin' });
      const before = [...shelf()];
      await run({ action: 'pin', row: 'coin' });
      expect(shelf()).toEqual(before);
      expect(shelf().filter((r) => r === 'coin')).toHaveLength(1);
    });
  });

  describe('unpin', () => {
    it('removes the row and leaves the rest in order', async () => {
      // A DEFAULT-pinned row, since those are the ones a player has to
      // remove rather than add.
      await run({ action: 'unpin', row: 'renown' });
      expect(shelf()).not.toContain('renown');
      expect(shelf()).toHaveLength(DEFAULT_SHELF.length - 1);
      expect(shelf()).toEqual(
        [...DEFAULT_SHELF].filter((r) => r !== 'renown'),
      );
    });

    it('unpinning what is not there is a no-op, not a corruption', async () => {
      // `coin` starts unpinned, so this is the no-op path directly.
      const before = [...shelf()];
      await run({ action: 'unpin', row: 'coin' });
      expect(shelf()).toEqual(before);
    });
  });

  /*
   * ⭐ **`first` is the shelf gaining an ORDER**, and the reason it
   * exists is a phone: the mobile bar shows `shelf.slice(0, 3)`, so
   * choosing what rides a narrow bar IS reordering the shelf. Until
   * this action the order was whatever pin-sequence happened to leave
   * behind, and there was no way to change it — on either form factor.
   */
  describe('first', () => {
    it('moves a pinned row to the front, keeping the rest in order', async () => {
      // `skill` is default-pinned third of the four.
      expect(shelf()).toEqual(['play', 'renown', 'skill', 'body', 'aether']);
      const ctx = await run({ action: 'first', row: 'skill' });
      expect(shelf()).toEqual(['skill', 'play', 'renown', 'body', 'aether']);
      expect(pushSpy).toHaveBeenCalledWith(SHELF_KEY, expect.any(Array));
      expect(ctx.getStatus()).toBe('ok');
    });

    /*
     * ⚠ The one-intention case. "Put coin on my bar" is a single
     * thought; making the player type `pin coin` and then `first coin`
     * would be two commands for it.
     */
    it('⚠ pins an UNPINNED row, at the front', async () => {
      expect(shelf()).not.toContain('coin');
      await run({ action: 'first', row: 'coin' });
      expect(shelf()[0]).toBe('coin');
      expect(shelf()).toEqual(['coin', 'play', 'renown', 'skill', 'body', 'aether']);
    });

    it('on a row already first is a no-op that does not duplicate it', async () => {
      const before = [...shelf()];
      pushSpy.mockClear();
      await run({ action: 'first', row: 'play' });
      expect(shelf()).toEqual(before);
      expect(shelf().filter((r) => r === 'play')).toHaveLength(1);
      // Not merely idempotent in the result — it does not WRITE. An
      // identical array pushed back would re-save for nothing.
      expect(pushSpy).not.toHaveBeenCalled();
    });

    it('an unknown row is the view\'s refusal, naming the known set', async () => {
      const bad = await viewRefusal('client-shelf first nonesuch');
      expect(bad?.error).toBe('bind');
      for (const row of SHELF_ROW_IDS) expect(bad?.summary).toContain(row);
      expect(shelf()).toEqual([...DEFAULT_SHELF]);
    });

    it('no row is the view\'s refusal', async () => {
      expect((await viewRefusal('client-shelf first'))?.error).toBe('shape');
    });

    /*
     * ⭐ And it does not become a back door onto the closed vocabulary:
     * identity and connection are still not shelf rows.
     */
    it('⭐ cannot promote identity or connection onto the shelf', async () => {
      for (const row of ['identity', 'connection']) {
        const bad = await viewRefusal(`client-shelf first ${row}`);
        expect(bad?.error, `${row} was accepted`).toBe('bind');
      }
      expect(shelf()).toEqual([...DEFAULT_SHELF]);
    });
  });

  describe('refusals', () => {
    it('refuses an unknown row, NAMING the known rows (the view)', async () => {
      const bad = await viewRefusal('client-shelf pin nonesuch');
      expect(bad?.error).toBe('bind');
      // The binder names the closed set — a refusal that says only "no"
      // leaves the vocabulary a guessing game.
      for (const row of SHELF_ROW_IDS) expect(bad?.summary).toContain(row);
      expect(shelf()).toEqual([...DEFAULT_SHELF]);
    });

    /*
     * ⭐ The AC's "identity and connection cannot be unpinned", asserted
     * from the direction a player would actually attack it. They are
     * not rows with a protection rule — they are not rows at all, which
     * is a stronger guarantee than a rule that could be edited away.
     */
    it('⭐ refuses identity and connection — they are not widgets', async () => {
      for (const row of ['identity', 'connection']) {
        const bad = await viewRefusal(`client-shelf unpin ${row}`);
        expect(bad?.error, `${row} was accepted as a shelf row`).toBe('bind');
      }
      expect(shelf()).toEqual([...DEFAULT_SHELF]);
    });

    it('refuses an unknown action, naming the known ones (the view)', async () => {
      const bad = await viewRefusal('client-shelf obliterate coin');
      expect(bad?.error).toBe('unknown-subcommand');
      // ⚠ Including `first` — a new action that the refusal did not
      // name would be a vocabulary the player cannot discover.
      expect(bad?.available?.sort()).toEqual(['first', 'list', 'pin', 'unpin']);
    });

    it('refuses pin / unpin with no row (the view)', async () => {
      expect((await viewRefusal('client-shelf pin'))?.error).toBe('shape');
    });
  });

  describe('list', () => {
    /*
     * ⚠ The CATALOGUE, not just what is pinned. A player cannot pin a
     * row the verb never mentioned, so the unpinned ones have to appear
     * — marked as absent rather than omitted.
     */
    it('prints all ten rows with their pinned-ness', async () => {
      actor.received.length = 0;
      const ctx = await run({ action: 'list' });

      const body = lastBody();
      for (const row of SHELF_ROW_IDS) {
        expect(body, `${row} missing from the catalogue`).toContain(row);
      }
      // ⚠ Four of ten by default — `list` is how a player DISCOVERS
      // the six that are not on their bar, which matters more now that
      // they no longer start there.
      expect(body).toContain(`${DEFAULT_SHELF.length} of ${SHELF_ROW_IDS.length} pinned`);
      expect(ctx.getStatus()).toBe('ok');
    });

    it('bare `client-shelf` lists', async () => {
      await run({});
      expect(lastBody()).toContain('pinned');
    });

    /*
     * ⭐ `list` reports PINNED-NESS, never live-or-hatched. Hatched-ness
     * is a property of the client's wiring — the server cannot know
     * which of the fields it sends the client actually paints, and a
     * verb printing a guess would be the confident wrong answer this
     * whole build exists to eliminate.
     */
    it('⭐ reports pinned-ness, not a guess at what the client painted', async () => {
      await run({ action: 'list' });
      const body = lastBody();
      expect(body).not.toMatch(/hatch|not wired|unwired/i);
    });
  });
});

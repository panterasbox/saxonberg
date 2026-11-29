/**
 * The `press` controllers (one per form, controller-liquidity W7a) map the bound model onto
 * `PressApi.publish / edit / retract` (never the registry). Output is
 * captured by spying `Mml.fromMarkup` (it calls through) + a no-op scene
 * chainable, the ConfigController.test.ts harness. `PressApi` and
 * `AppApi.setting` are stubbed — no Mongo, no warmed AppSettings.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import PressReadController from '../PressReadController';
import PressPostController from '../PressPostController';
import PressEditController from '../PressEditController';
import PressRetractController from '../PressRetractController';
import type { PressControllerBase } from '../PressControllerBase';
import { PressApi } from '../../../../../api/press';
import { AppApi } from '../../../../../api/app';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { makeStuff } from '../../../../../lib/security/__tests__/test-setup';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { WorldClockApi } from '../../../../../api/worldclock';
import { Refusal } from '../../../../../lib/errors';

const PUBLISHER = '/compact/press';

interface ReleaseModel extends CommandModel {
  headline?: string;
  body?: string;
  id?: string;
  as?: string;
  visibility?: string;
  source?: string;
  kind?: string;
  pin?: boolean;
  expires?: number;
  on?: string;
  at?: string;
  zone?: string;
}

/** A minimal Release stand-in (only `getReleaseId` is read by the controller). */
function fakeRelease(id: string): { getReleaseId(): string } {
  return { getReleaseId: () => id };
}

describe('the press controllers', () => {
  let ctx: CommandContext;
  let output: string[];
  let note: ReturnType<typeof vi.fn>;
  let publish: MockInstance<(...args: never[]) => unknown>;
  let edit: MockInstance<(...args: never[]) => unknown>;
  let retract: MockInstance<(...args: never[]) => unknown>;

  beforeEach(() => {
    vi.restoreAllMocks();

    // Generous length caps by default — individual tests override.
    vi.spyOn(AppApi, 'setting').mockReturnValue('100000');

    publish = vi
      .spyOn(PressApi, 'publish')
      .mockResolvedValue(fakeRelease('b-1') as never);
    edit = vi
      .spyOn(PressApi, 'edit')
      .mockResolvedValue(fakeRelease('b-1') as never);
    retract = vi
      .spyOn(PressApi, 'retract')
      .mockResolvedValue(fakeRelease('b-1') as never);

    output = [];
    const realFromMarkup = Mml.fromMarkup.bind(Mml);
    vi.spyOn(Mml, 'fromMarkup').mockImplementation((s: string) => {
      output.push(s);
      return realFromMarkup(s);
    });
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      // ⭐ `meta({ carded: true })` — the marker `shell.result` filters
      // on. Present so a stub does not have to know about it to pass.
      b.meta = () => b;
      b.toSelf = () => b;
      b.send = () => {};
      return b as never;
    });

    note = vi.fn();
    ctx = { commandGiver: {} as never, note } as unknown as CommandContext;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** The dispatcher's pick: bare → the read shape, else the stanza's controller. */
  function run(model: ReleaseModel) {
    let ctrl: PressControllerBase;
    switch (model.subcommand) {
      case 'edit':
        ctrl = makeStuff(() => new PressEditController());
        break;
      case 'retract':
        ctrl = makeStuff(() => new PressRetractController());
        break;
      case 'post':
        ctrl = makeStuff(() => new PressPostController());
        break;
      default:
        ctrl = (model.headline ?? '').trim()
          ? makeStuff(() => new PressPostController())
          : makeStuff(() => new PressReadController());
    }
    return TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model as never, ctx));
  }

  it('⚠ refuses to guess a publisher — --as is required, never defaulted', async () => {
    // Picking one would turn a refusal ("you hold no publishing position
    // anywhere") into a silent downgrade ("...so here is the one you do").
    await run({ headline: 'Server maintenance' });
    expect(publish).not.toHaveBeenCalled();
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'publisher-required' }),
    );
  });

  it('publish maps the model onto PressApi.publish (no actor passed)', async () => {
    await run({
      as: PUBLISHER,
      headline: 'Server maintenance',
      kind: 'notice',
    });
    expect(publish).toHaveBeenCalledTimes(1);
    // ⚠ No `realm` on the request — it derives from the publisher, so the
    // controller has nothing to pass and no way to override it.
    expect(publish).toHaveBeenCalledWith({
      publisher: PUBLISHER,
      headline: 'Server maintenance',
      kind: 'notice',
      pinned: false,
      expiresAt: 0,
    });
    expect(note).not.toHaveBeenCalled();
    expect(output.join('\n')).toContain("Published release 'b-1'");
  });

  it('⭐ a quoted headline publishes without its quotes — post and edit (the binder keeps a trailing slice verbatim)', async () => {
    await run({ subcommand: 'post', as: PUBLISHER, headline: '"Walk notice x"' } as ReleaseModel);
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ headline: 'Walk notice x' }));
    await run({ subcommand: 'edit', id: 'b-1', headline: "'Revised'" } as ReleaseModel);
    expect(edit).toHaveBeenCalledWith('b-1', { headline: 'Revised' });
    // An interior quote is the headline's own.
    await run({ subcommand: 'post', as: PUBLISHER, headline: 'Mayor says "no"' } as ReleaseModel);
    expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ headline: 'Mayor says "no"' }));
  });

  it('reads the overlaid body side-channel into the publish request', async () => {
    await run({
      as: PUBLISHER,
      headline: 'Patch notes',
      body: 'The long-form MML body.',
      kind: 'changelog',
    });
    expect(publish).toHaveBeenCalledWith({
      publisher: PUBLISHER,
      headline: 'Patch notes',
      kind: 'changelog',
      pinned: false,
      expiresAt: 0,
      body: 'The long-form MML body.',
    });
  });

  it('threads --pin and a parsed --expires into the request', async () => {
    // ⭐ Game time (D-A10): the expiry is the world clock's now + the duration.
    const before = WorldClockApi.getNow().rawValue();
    await run({
      as: PUBLISHER,
      headline: 'Event tonight',
      kind: 'event',
      pin: true,
      expires: 2 * 3_600,
    });
    expect(publish).toHaveBeenCalledTimes(1);
    const arg = publish.mock.calls[0]![0] as unknown as {
      pinned: boolean;
      expiresAt: number;
    };
    expect(arg.pinned).toBe(true);
    expect(arg.expiresAt).toBeGreaterThanOrEqual(before + 2 * 3_600);
  });

  it('rejects an over-long headline (void return + ctx.note), no publish', async () => {
    vi.spyOn(AppApi, 'setting').mockReturnValue('5');
    const result = await run({
      as: PUBLISHER,
      headline: 'this headline is far too long',
      kind: 'notice',
    });
    expect(result).toBeUndefined();
    expect(publish).not.toHaveBeenCalled();
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'controller-rejected',
        reason: 'headline-too-long',
      }),
    );
  });

  it('rejects an unknown visibility', async () => {
    await run({
      as: PUBLISHER,
      headline: 'h',
      visibility: 'everyone-on-earth',
      kind: 'notice',
    });
    expect(publish).not.toHaveBeenCalled();
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'controller-rejected',
        reason: 'bad-visibility',
      }),
    );
  });

  it('threads a --visibility narrowing and a repost --source through', async () => {
    await run({
      as: PUBLISHER,
      headline: 'What the Ministry said',
      kind: 'repost',
      visibility: 'members',
      source: '/compact/executive',
    });
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'repost',
        visibility: 'members',
        source: '/compact/executive',
      }),
    );
  });

  /**
   * ⭐ `press post` with no headline still refuses — but BARE `press`
   * no longer does, because bare `press` is the READ now (the news, and
   * the command that opens the `news` card).
   *
   * ⚠ The old shape refused on both, which made the news the one
   * shipped surface a player could not ask for: the ticker arrived on
   * connect and no verb showed it again. A card whose only birth path
   * is an arrangement contradicts *a command opens a card; nothing else
   * does*.
   */
  it('rejects a missing headline on an explicit `post`', async () => {
    await run({ subcommand: 'post', as: PUBLISHER, kind: 'notice' });
    expect(publish).not.toHaveBeenCalled();
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'headline-required' }),
    );
  });

  it('⭐ bare `press` READS instead of refusing', async () => {
    await run({});
    expect(publish).not.toHaveBeenCalled();
    // No refusal at all — it answered the question it was asked.
    expect(note).not.toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'headline-required' }),
    );
  });

  it('passes --on/--at/--zone through unread, and words a refusal by its row', async () => {
    const refuse = vi.fn();
    (ctx as unknown as { refuse: unknown }).refuse = refuse;
    await run({ as: PUBLISHER, headline: 'Town hall', kind: 'event', on: '2026-12-08', at: '18:00', zone: 'UTC' });
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({ eventOn: '2026-12-08', eventAt: '18:00', eventZone: 'UTC' }),
    );
    publish.mockRejectedValueOnce(new Refusal('event-time-needs-zone') as never);
    await run({ as: PUBLISHER, headline: 'Town hall', kind: 'event', on: '2026-12-08', at: '18:00' });
    expect(refuse).toHaveBeenCalledWith(expect.objectContaining({ reason: 'event-time-needs-zone' }));
    expect(note).not.toHaveBeenCalledWith(expect.objectContaining({ reason: 'publish-failed' }));
  });

  it('edit passes only the event parts given', async () => {
    await run({ subcommand: 'edit', id: 'b-1', at: '19:00' } as ReleaseModel);
    expect(edit).toHaveBeenCalledWith('b-1', { eventAt: '19:00' });
  });

  it('edit maps id + patch onto PressApi.edit', async () => {
    await run({
      subcommand: 'edit',
      id: 'b-1',
      headline: 'Revised headline',
      pin: true,
    } as ReleaseModel);
    expect(edit).toHaveBeenCalledTimes(1);
    expect(edit).toHaveBeenCalledWith('b-1', {
      headline: 'Revised headline',
      pinned: true,
    });
    expect(note).not.toHaveBeenCalled();
  });

  it('edit on an unknown id rejects', async () => {
    edit.mockResolvedValue(null as never);
    await run({
      subcommand: 'edit',
      id: 'missing',
      headline: 'x',
    } as ReleaseModel);
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'no-such-release' }),
    );
  });

  it('retract maps id onto PressApi.retract', async () => {
    await run({ subcommand: 'retract', id: 'b-1' } as ReleaseModel);
    expect(retract).toHaveBeenCalledWith('b-1');
    expect(note).not.toHaveBeenCalled();
    expect(output.join('\n')).toContain("Retracted release 'b-1'");
  });
});

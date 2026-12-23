/**
 * ⭐ `cms [<path>]` (cms W2): the controller asks `CmsApi.locate` and
 * renders — refused in the row's words; one tree → the card opens on that
 * node; several → on a search for the path; bare → at the roots, with no
 * target. The card is one singleton keyed `cms`, whatever was typed.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import CmsController from '../CmsController';
import { CmsApi } from '../../../../../api/cms';
import { CardApi } from '../../../../../api/card';
import { CommandApi, type CommandContext } from '../../../../../api/command';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { Idea } from '../../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../../api/stuff';
import { makeStuff } from '../../../../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../../../../api/test-harness';

class Giver extends CommandGiverMixin(SensorMixin(Idea)) {
  protected override handleMessage(_msg: unknown): void {}
}

/** Run `cms` as the giver would type it. */
function run(_giver: Giver, model: { path?: string }, ctx: CommandContext): Promise<void> {
  return TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new CmsController()).execute(model, ctx)) as Promise<void>;
}

function ctxFor(giver: Giver, text: string): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as unknown as CommandContext['commandGiver'],
    location: null as never,
    commandText: text,
    executionId: 't',
    commandId: 'c',
    verb: 'cms',
    command: CommandDefinition.fromYaml('verbs: [cms]\ncontroller: NoopController\ndescription: stub\nopens_card: cms\n', '<test>'),
  });
}

/** The card opens (it would need a connection otherwise). */
function spyOpen() {
  return vi.spyOn(CardApi, 'open').mockReturnValue('card-1');
}

describe('CmsController', () => {
  let giver: Giver;
  let open: ReturnType<typeof spyOpen>;

  beforeEach(() => {
    giver = makeStuff(() => new Giver());
    open = spyOpen();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('a bare cms opens the card with no target', async () => {
    const locate = vi.spyOn(CmsApi, 'locate').mockResolvedValue({ ok: true, nodes: [] });
    await run(giver, {}, ctxFor(giver, 'cms'));
    expect(locate).toHaveBeenCalledWith(undefined);
    expect(open).toHaveBeenCalledWith(expect.anything(), 'cms', { key: 'cms' });
  });

  it('a path one tree holds opens the card on it', async () => {
    vi.spyOn(CmsApi, 'locate').mockResolvedValue({ ok: true, nodes: [{ backend: 'content', path: '/trade/glass' }] });
    await run(giver, { path: '/trade/glass' }, ctxFor(giver, 'cms /trade/glass'));
    expect(open).toHaveBeenCalledWith(expect.anything(), 'cms', {
      key: 'cms',
      payload: { kind: 'cmsTarget', open: { backend: 'content', path: '/trade/glass' } },
    });
  });

  it('a path several trees hold opens the card on a search for it', async () => {
    vi.spyOn(CmsApi, 'locate').mockResolvedValue({
      ok: true,
      nodes: [{ backend: 'content', path: '/wiki' }, { backend: 'document', path: '/wiki' }],
    });
    await run(giver, { path: '/wiki' }, ctxFor(giver, 'cms /wiki'));
    expect(open).toHaveBeenCalledWith(expect.anything(), 'cms', { key: 'cms', payload: { kind: 'cmsTarget', search: '/wiki' } });
  });

  it('a refusal opens nothing and is worded by its row', async () => {
    vi.spyOn(CmsApi, 'locate').mockResolvedValue({ ok: false, reason: 'cms-nothing-at', facts: { path: '/nowhere' } });
    const ctx = ctxFor(giver, 'cms /nowhere');
    await run(giver, { path: '/nowhere' }, ctx);
    expect(open).not.toHaveBeenCalled();
    expect(ctx.getNotes()).toContainEqual(expect.objectContaining({ kind: 'refused', reason: 'cms-nothing-at' }));
  });
});

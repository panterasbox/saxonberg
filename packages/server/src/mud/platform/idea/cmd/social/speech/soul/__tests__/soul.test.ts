/**
 * The `soul` controllers (one per subcommand) — the author face over the emote catalogue: `soul
 * search <term>` renders what `SoulApi.search` finds; `soul edit <verb>
 * searchTerms <list>` patches `searchTerms` (the field that replaced
 * `aliases`); `soul show` prints `search terms:`.
 */

import '../../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import SoulDisableController from '../SoulDisableController';
import SoulEditController from '../SoulEditController';
import SoulEnableController from '../SoulEnableController';
import SoulListController from '../SoulListController';
import SoulSearchController from '../SoulSearchController';
import SoulShowController from '../SoulShowController';
import { SoulApi } from '../../../../../../../api/soul';
import { MessageApi } from '../../../../../../../api/message';
import { AccessApi } from '../../../../../../../api/access';
import { Mml } from '../../../../../../../api/mml';
import { Emote } from '../../../../../../../lib/social/Emote';
import { Refusal } from '../../../../../../../lib/errors';
import { makeStuff } from '../../../../../../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../../../../../../lib/stuff/Stuff';
import type { CommandContext } from '../../../../../../../api/command';
import { TestHarnessApi } from '../../../../../../../api/test-harness';

let captured: string;

function captureBody(): void {
  captured = '';
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.meta = () => b;
    b.toSelf = (body: Mml) => {
      captured = body.toString();
      return b;
    };
    b.send = () => {};
    return b as never;
  });
}

function ctx(): CommandContext {
  return { commandGiver: { name: 'member' } as unknown as Stuff, note: vi.fn() } as unknown as CommandContext;
}

function emote(verb: string, searchTerms: string[] = []): Emote {
  const e = new Emote();
  e.verb = verb;
  e.searchTerms = searchTerms;
  e.grammar = { slots: {}, template: `${verb}s` };
  return e;
}

/** The soul committee holds /expression: `member` does, `nobody` does not. */
function stubCommittee(): void {
  vi.spyOn(AccessApi, 'canAtPath').mockImplementation(
    async (subject) => (subject as { name?: string }).name === 'member',
  );
  vi.spyOn(SoulApi, 'resolveAny').mockResolvedValue(null);
}

function ctxAs(name: string): CommandContext {
  return { commandGiver: { name } as unknown as Stuff, note: vi.fn() } as unknown as CommandContext;
}

beforeEach(() => {
  captureBody();
  stubCommittee();
});
afterEach(() => vi.restoreAllMocks());

describe('soul — one controller per subcommand', () => {
  it('soul search <term> lists what the catalogue search finds', async () => {
    const search = vi.spyOn(SoulApi, 'search').mockResolvedValue([emote('greet', ['hi'])]);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new SoulSearchController()).execute({ subcommand: 'search', verb: 'hi' } as never, ctx$)))(ctx());
    expect(search).toHaveBeenCalledWith('hi');
    expect(captured).toContain("'hi' finds (1)");
    expect(captured).toContain('greet');
  });

  it('soul search reports an empty result honestly', async () => {
    vi.spyOn(SoulApi, 'search').mockResolvedValue([]);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new SoulSearchController()).execute({ subcommand: 'search', verb: 'zzz' } as never, ctx$)))(ctx());
    expect(captured).toContain("No emote matches 'zzz'");
  });

  it('soul edit <verb> template <t> sends a PARTIAL grammar — the catalogue keeps the slots (C72)', async () => {
    const edit = vi.spyOn(SoulApi, 'edit').mockResolvedValue(emote('greet'));
    const c = ctx();
    await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new SoulEditController()).execute(
      { subcommand: 'edit', verb: 'greet', field: 'template', value: '{{ actor }} beams.' } as never,
      c,
    ));
    expect(edit).toHaveBeenCalledWith('greet', { grammar: { template: '{{ actor }} beams.' } });
  });

  it('soul edit <verb> searchTerms <list> patches searchTerms', async () => {
    const edit = vi.spyOn(SoulApi, 'edit').mockResolvedValue(emote('greet', ['hi', 'hello']));
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new SoulEditController()).execute({ subcommand: 'edit', verb: 'greet', field: 'searchTerms', value: '[hi, hello]' } as never, ctx$)))(ctx());
    expect(edit).toHaveBeenCalledWith('greet', { searchTerms: ['hi', 'hello'] });
    expect(captured).toContain("Updated emote 'greet'");
  });

  it('soul edit rejects the retired aliases field', async () => {
    const c = ctx();
    await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new SoulEditController()).execute(
      { subcommand: 'edit', verb: 'greet', field: 'aliases', value: '[hi]' } as never,
      c,
    ));
    expect(c.note).toHaveBeenCalledWith(expect.objectContaining({ reason: 'unknown-field' }));
  });

  it('a committee member disables and enables; a non-member is refused the mutations; anyone lists', async () => {
    const set = vi.spyOn(SoulApi, 'setDisabled').mockResolvedValue(true);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new SoulDisableController()).execute({ subcommand: 'disable', verb: 'wave' } as never, ctx$)))(ctx());
    expect(set).toHaveBeenCalledWith('wave', true);
    expect(captured).toContain("Disabled emote 'wave'");
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new SoulEnableController()).execute({ subcommand: 'enable', verb: 'wave' } as never, ctx$)))(ctx());
    expect(set).toHaveBeenLastCalledWith('wave', false);

    // ⭐ The title gate is the document store's (W8 — no controller
    // pre-check): the catalogue's write refuses, and the verb words it.
    const refused = new Refusal('document-access-denied', { path: '/x' }, { message: "you don't have permission to write that document" });
    set.mockRejectedValueOnce(refused);
    const c = ctxAs('nobody');
    await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new SoulDisableController()).execute({ subcommand: 'disable', verb: 'nod' } as never, c));
    expect(c.note).toHaveBeenCalledWith(expect.objectContaining({ reason: 'not-soul-committee' }));
    expect(captured).toContain('soul committee holds the emote catalogue');
    vi.spyOn(SoulApi, 'edit').mockRejectedValueOnce(refused);
    const c2 = ctxAs('nobody');
    await TestHarnessApi.actAs(c2.commandGiver, () => makeStuff(() => new SoulEditController()).execute({ subcommand: 'edit', verb: 'nod', field: 'emoji', value: '👋' } as never, c2));
    expect(c2.note).toHaveBeenCalledWith(expect.objectContaining({ reason: 'not-soul-committee' }));

    vi.spyOn(SoulApi, 'all').mockResolvedValue([emote('greet')]);
    const c3 = ctxAs('nobody');
    await TestHarnessApi.actAs(c3.commandGiver, () => makeStuff(() => new SoulListController()).execute({ subcommand: 'list' } as never, c3));
    expect(c3.note).not.toHaveBeenCalled();
    expect(captured).toContain('Catalog (1)');
  });

  it('soul show prints the search terms, and marks a disabled emote', async () => {
    const e = emote('greet', ['hi', 'hello']);
    e.disabled = true;
    vi.spyOn(SoulApi, 'resolveAny').mockResolvedValue(e);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new SoulShowController()).execute({ subcommand: 'show', verb: 'greet' } as never, ctx$)))(ctx());
    expect(captured).toContain('(disabled)');
  });

  it('soul show prints the search terms', async () => {
    vi.spyOn(SoulApi, 'resolveAny').mockResolvedValue(emote('greet', ['hi', 'hello']));
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new SoulShowController()).execute({ subcommand: 'show', verb: 'greet' } as never, ctx$)))(ctx());
    expect(captured).toContain('search terms: hi, hello');
    expect(captured).not.toContain('aliases');
  });
});

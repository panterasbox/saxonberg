/**
 * `ignore` and `block` (moderation-go-live W7, D9): the person the words
 * name — by name, or by a line on your screen — goes on your own list, and
 * `--lift` takes them off. Input and output only; the list is the person's.
 */

import '../../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ContactsIgnoreController from '../ContactsIgnoreController';
import ContactsBlockController from '../ContactsBlockController';
import Avatar from '../../../../../../agent/PrimaryAvatar';
import { CommandApi, type CommandContext } from '../../../../../../../api/command';
import { CommandDefinition } from '../../../../../../../lib/command/CommandDefinition';
import { ModerationApi } from '../../../../../../../api/moderation';
import { StuffApi } from '../../../../../../../api/stuff';
import { TestHarnessApi } from '../../../../../../../api/test-harness';
import { Refusal } from '../../../../../../../lib/errors';
import { makeStuff, makeStuffAtPath } from '../../../../../../../lib/security/__tests__/test-setup';
import { IGNORED_LIST, BLOCKED_LIST } from '../../../../../../../lib/social/Contacts';

let bea: Avatar;

function context(verb: string, gutter: Record<number, string> = {}): CommandContext {
  const ctx = CommandApi.createCommandContext({
    commandGiver: bea as never,
    location: null,
    commandText: verb,
    executionId: 'x',
    commandId: 'x',
    verb,
    command: CommandDefinition.fromYaml(`verbs: [${verb}]\ncontroller: system/X\ndescription: stub\n`, '<test>'),
  });
  (ctx as { interactive?: unknown }).interactive = { resolveGutter: (n: number) => gutter[n] ?? null };
  return ctx;
}

async function run(ctrl: ContactsIgnoreController | ContactsBlockController, model: Record<string, unknown>, ctx: CommandContext): Promise<CommandContext> {
  await TestHarnessApi.actAs(bea, () => ctrl.execute(model as never, ctx));
  return ctx;
}

const refusedWith = (ctx: CommandContext): string | undefined =>
  (ctx.getNotes().find((n) => n.kind === 'refused') as { reason?: string } | undefined)?.reason;

beforeEach(() => {
  StuffApi.clearAll();
  bea = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/bea');
  bea.setPlayerId('bea');
  vi.spyOn(CommandApi, 'wordReason').mockResolvedValue(null);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('ignore / block', () => {
  it('⭐ by name: the person goes on the list; again says so; --lift takes them off', async () => {
    vi.spyOn(ModerationApi, 'resolveSubject').mockResolvedValue({ key: 'account:u-cal', playerId: 'cal', name: 'Cal' });
    const ignore = makeStuff(() => new ContactsIgnoreController());
    await run(ignore, { who: 'cal' }, context('ignore'));
    expect(bea.contactsByLabel(IGNORED_LIST).map((e) => (e as { playerId: string }).playerId)).toEqual(['cal']);
    await run(ignore, { who: 'cal' }, context('ignore'));
    expect(vi.mocked(CommandApi.wordReason).mock.calls.map((c) => c[0])).toEqual(['ignore-added', 'ignore-already']);
    await run(ignore, { who: 'cal', lift: true }, context('ignore'));
    expect(bea.contactsByLabel(IGNORED_LIST)).toEqual([]);
    expect(vi.mocked(CommandApi.wordReason).mock.calls.at(-1)?.[0]).toBe('ignore-lifted');
  });

  it('by line: the speaker of the line on this screen', async () => {
    vi.spyOn(ModerationApi, 'subjectOfLine').mockReturnValue({ key: 'account:u-cal', playerId: 'cal', name: 'Cal' });
    const block = makeStuff(() => new ContactsBlockController());
    await run(block, { msg: '7' }, context('block', { 7: 'cmd-7' }));
    expect(ModerationApi.subjectOfLine).toHaveBeenCalledWith('cmd-7');
    expect(bea.contactsByLabel(BLOCKED_LIST)).toHaveLength(1);
    expect(bea.contactsByLabel(IGNORED_LIST)).toHaveLength(0);
  });

  it('refuses a line that names nobody, a name nobody answers to, and no one at all', async () => {
    const block = makeStuff(() => new ContactsBlockController());
    expect(refusedWith(await run(block, { msg: '9' }, context('block')))).toBe('list-no-such-line');
    vi.spyOn(ModerationApi, 'resolveSubject').mockResolvedValue(new Refusal('moderation-no-such-person', { name: 'zed' }));
    expect(refusedWith(await run(block, { who: 'zed' }, context('block')))).toBe('moderation-no-such-person');
    expect(refusedWith(await run(block, {}, context('block')))).toBe('list-needs-person');
    expect(bea.contactsByLabel(BLOCKED_LIST)).toEqual([]);
  });

  it('⛔ a line that did not say who spoke puts nobody on the list (D25)', async () => {
    vi.spyOn(ModerationApi, 'subjectOfLine').mockReturnValue(new Refusal('list-speaker-unknown', {}));
    const ignore = makeStuff(() => new ContactsIgnoreController());
    expect(refusedWith(await run(ignore, { msg: '3' }, context('ignore', { 3: 'cmd-3' })))).toBe('list-speaker-unknown');
    expect(bea.contactsByLabel(IGNORED_LIST)).toEqual([]);
  });
});

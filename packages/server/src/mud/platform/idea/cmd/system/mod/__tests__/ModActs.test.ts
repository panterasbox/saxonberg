/**
 * `mod ban` / `mod mute` (moderation-go-live D25): conflicting options are
 * refused, never settled; a ban asks for a yes only when the record says
 * it does.
 */

import '../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ModBanController from '../ModBanController';
import ModMuteController from '../ModMuteController';
import Avatar from '../../../../../agent/PrimaryAvatar';
import { CommandApi, type CommandContext } from '../../../../../../api/command';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import { ModerationApi, type ActDone, type BanEvidence } from '../../../../../../api/moderation';
import { StuffApi } from '../../../../../../api/stuff';
import { MessageApi } from '../../../../../../api/message';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { makeStuff, makeStuffAtPath } from '../../../../../../lib/security/__tests__/test-setup';

let seat: Avatar;
let asked: string[];

function context(): CommandContext {
  const ctx = CommandApi.createCommandContext({
    commandGiver: seat as never,
    location: null,
    commandText: 'mod',
    executionId: 'x',
    commandId: 'x',
    verb: 'mod',
    command: CommandDefinition.fromYaml('verbs: [mod]\ncontroller: system/X\ndescription: stub\n', '<test>'),
  });
  (ctx as { interactive?: unknown }).interactive = {
    promptConfirm: async (q: string) => {
      asked.push(q);
      return true;
    },
  };
  return ctx;
}

const refusedWith = (ctx: CommandContext): string | undefined =>
  (ctx.getNotes().find((n) => n.kind === 'refused') as { reason?: string } | undefined)?.reason;

const evidence: BanEvidence = { name: 'Iffy', characterAge: null, accountAge: null, priorEntries: 0, priorActs: [] };
const done = { ok: true, entry: 1, act: 'ban', class: 'hold', until: null, clamped: false, seat: 's', node: 'realm', name: 'Iffy', publicLine: 'x' } as ActDone;

beforeEach(() => {
  StuffApi.clearAll();
  asked = [];
  seat = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/seat');
  vi.spyOn(ModerationApi, 'twitchOffer').mockResolvedValue(null);
  vi.spyOn(ModerationApi, 'act').mockResolvedValue(done);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

async function run(ctrl: ModBanController | ModMuteController, model: Record<string, unknown>): Promise<CommandContext> {
  const ctx = context();
  await TestHarnessApi.actAs(seat, () => ctrl.execute(model as never, ctx));
  return ctx;
}

describe('mod ban / mod mute — the options, and the yes', () => {
  it('⛔ two ban levels, or --slow with --emote-only, are refused — nothing is entered', async () => {
    const ban = makeStuff(() => new ModBanController());
    expect(refusedWith(await run(ban, { who: 'iffy', account: true, network: true }))).toBe('moderation-flags-conflict');
    const mute = makeStuff(() => new ModMuteController());
    expect(refusedWith(await run(mute, { who: 'iffy', slow: '10', emoteOnly: true }))).toBe('moderation-flags-conflict');
    expect(ModerationApi.act).not.toHaveBeenCalled();
  });

  it('⭐ a ban asks for a yes only when the evidence says it does', async () => {
    const ban = makeStuff(() => new ModBanController());
    vi.spyOn(ModerationApi, 'evidence').mockResolvedValue({ ...evidence, confirm: false });
    await run(ban, { who: 'iffy', realm: true });
    expect(asked).toEqual([]);
    vi.mocked(ModerationApi.evidence).mockResolvedValue({ ...evidence, confirm: true });
    await run(ban, { who: 'iffy', account: true });
    expect(asked).toHaveLength(1);
    expect(ModerationApi.act).toHaveBeenCalledTimes(2);
  });
});

describe('a sentence, in the seat\'s words (hiring audit)', () => {
  function capture(): string[] {
    const said: string[] = [];
    const chain = {
      topic: () => chain,
      toSelf: (m: unknown) => (said.push(String(m)), chain),
      toPeers: () => chain,
      send: () => undefined,
    };
    vi.spyOn(MessageApi, 'scene').mockReturnValue(chain as never);
    return said;
  }

  it('⭐ says it is a sentence — nobody reviews it after; the jury entered it', async () => {
    vi.mocked(ModerationApi.act).mockResolvedValue({ ...done, class: 'sentence' } as ActDone);
    vi.spyOn(ModerationApi, 'evidence').mockResolvedValue({ ...evidence, confirm: false });
    const ban = capture();
    await run(makeStuff(() => new ModBanController()), { who: 'iffy', account: true });
    expect(ban.join('\n')).toMatch(/Recorded as a sentence\.\n/);
    expect(ban.join('\n')).not.toMatch(/reviewed/);
    vi.restoreAllMocks();
    vi.spyOn(ModerationApi, 'twitchOffer').mockResolvedValue(null);
    vi.spyOn(ModerationApi, 'act').mockResolvedValue({ ...done, act: 'mute', class: 'sentence' } as ActDone);
    const mute = capture();
    await run(makeStuff(() => new ModMuteController()), { who: 'iffy' });
    expect(mute.join('\n')).toMatch(/Recorded as a sentence\.\n/);
    expect(mute.join('\n')).not.toMatch(/reviewed/);
  });
});

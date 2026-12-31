/**
 * ⭐ A blocked sender reads the recipient as somebody who is not in the world
 * (moderation-go-live D9): `dm bea …` from someone Bea blocks is
 * BYTE-IDENTICAL to `dm bea …` while Bea is signed out. ⭐ A contact who is
 * signed out is reached (the inbox build, ruling 13), so to somebody who keeps
 * Bea both are a message sent; to anybody else both are the binder's own
 * shortage outcome. Compared as whole dispatch envelopes and every line the
 * sender is shown, and nothing reaches Bea.
 */

import '../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import DmController from '../DmController';
import Avatar from '../../../../../agent/PrimaryAvatar';
import Locale from '../../../../../place/Locale';
import { CommandApi, type CommandContext } from '../../../../../../api/command';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import { ContainmentApi } from '../../../../../../api/containment';
import { StuffApi } from '../../../../../../api/stuff';
import { RecordApi } from '../../../../../../api/record';
import { MixinApi } from '../../../../../../api/mixin';
import { Notice } from '../../../../../../lib/social/Notice';
import { SocialApi } from '../../../../../../api/social';
import { PlayerApi } from '../../../../../../api/player';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { makeStuff, makeStuffAtPath, asModule } from '../../../../../../lib/security/__tests__/test-setup';
import { BLOCKED_LIST } from '../../../../../../lib/social/Contacts';
import type { MessageFrame } from '@saxonberg/types';

const HERE = dirname(fileURLToPath(import.meta.url));
const DM = join(
  HERE, '..', '..', '..', '..', '..', '..', '..', '..', '..', 'content', 'platform', 'content', 'platform', 'cmd', 'social', 'speech', 'dm.yaml',
);

function avatar(id: string, name: string, room: Locale): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${id}`);
  av.setPlayerId(id);
  av.setName(name);
  ContainmentApi.move(av, room);
  return av;
}

function context(cal: Avatar, room: Locale): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: cal as never,
    location: room as never,
    commandText: 'dm bea hello',
    executionId: 'dm-1',
    commandId: 'dm-1',
    verb: 'dm',
    command: CommandDefinition.fromYaml(readFileSync(DM, 'utf8'), 'dm.yaml'),
  });
}

/** The envelope the dispatcher emits for a context (CommandGiver's template). */
function envelopeOf(ctx: CommandContext): unknown {
  return {
    type: 'dispatch-response',
    dispatchId: ctx.commandId,
    outcome: { status: ctx.getStatus(), notes: ctx.getNotes() },
  };
}

/** Bind `dm bea hello` with the real binder; run the controller if it binds. */
async function dmBea(cal: Avatar, room: Locale): Promise<CommandContext> {
  const ctx = context(cal, room);
  const bound = await CommandApi.resolveModel({ target: 'bea', message: 'hello' }, ctx);
  if (bound.result !== 'failed') {
    const controller = makeStuff(() => new DmController());
    await TestHarnessApi.actAs(cal, () => controller.execute(bound.resolved as never, ctx));
  }
  return ctx;
}

let square: Locale;
let parlor: Locale;
let delivered: Array<{ owner: unknown; frame: MessageFrame }>;

beforeEach(() => {
  StuffApi.clearAll();
  square = makeStuffAtPath(() => new Locale(), '/test/place/square');
  parlor = makeStuffAtPath(() => new Locale(), '/test/place/parlor');
  delivered = [];
  vi.spyOn(RecordApi, 'record').mockImplementation(((owner: unknown, frame: MessageFrame) => {
    delivered.push({ owner, frame });
  }) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

const BEA_ID = '/platform/agent/Avatar/bea';
const keep = (who: Avatar, playerId: string, label = 'friends'): void => {
  who.addContact({ kind: 'avatar', playerId, label, source: 'self', addedAt: 0 });
};
const meets = (who: Avatar, other: Avatar, name: string): void =>
  asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', () => who.learnIdentityOf(other, name));

describe('dm to a contact who is signed out, and to someone who blocks you', () => {
  let filed: { to: string; spec: Record<string, unknown> }[];
  beforeEach(() => {
    filed = [];
    // The line is the phone's; whether it reaches is another file's question.
    vi.spyOn(MixinApi, 'isActive').mockReturnValue(true);
    vi.spyOn(Avatar.prototype, 'sendOrHold').mockReturnValue(null);
    vi.spyOn(Avatar.prototype, 'missesFrame').mockReturnValue(false);
    vi.spyOn(PlayerApi, 'nameInFullOf').mockImplementation(async (id) => (id === 'bea' ? 'Bea Smallberries' : id === 'beatrix' ? 'Beatrix Poole' : null));
    vi.spyOn(SocialApi, 'notification').mockImplementation(async (to, spec) => {
      filed.push({ to, spec: spec as never });
    });
  });
  const lines = (who: Avatar): string[] => delivered.filter((d) => d.owner === who).map((d) => String(d.frame.body));
  const seen = (who: Avatar): string => JSON.stringify(delivered.filter((d) => d.owner === who).map((d) => ({ ...d.frame, id: '', meta: null })));

  it('⭐ a signed-out contact is found by name and the message is kept for them, signed as a stranger would see them', async () => {
    const cal = avatar('cal', 'Cal', square);
    keep(cal, 'bea');
    const ctx = await dmBea(cal, square);
    expect(ctx.getStatus()).toBe('ok');
    expect(lines(cal).map((l) => l.replace(/<[^>]*>/g, ''))).toEqual([expect.stringMatching(/ → Bea Smallberries: hello$/)]);
    expect(filed).toEqual([{ to: BEA_ID, spec: expect.objectContaining({ from: '/platform/agent/Avatar/cal', cohort: [], facts: { text: 'hello' } }) }]);
    expect(String(filed[0]!.spec.who), 'never a name they may not know').not.toMatch(/cal/i);
    expect(filed[0]!.spec, 'whether they can be shown it is asked as it is filed').not.toHaveProperty('shown');
  });

  it('⭐⭐ to a contact, a block is byte-identical to being signed out, and nothing reaches Bea', async () => {
    const calA = avatar('cal', 'Cal', square);
    keep(calA, 'bea');
    const absent = envelopeOf(await dmBea(calA, square));
    const absentSaw = seen(calA).replaceAll(calA.stuffId, 'CAL');

    StuffApi.clearAll();
    delivered = [];
    square = makeStuffAtPath(() => new Locale(), '/test/place/square');
    parlor = makeStuffAtPath(() => new Locale(), '/test/place/parlor');
    const calB = avatar('cal', 'Cal', square);
    keep(calB, 'bea');
    const bea = avatar('bea', 'Bea', parlor);
    keep(bea, 'cal', BLOCKED_LIST);
    expect(JSON.stringify(envelopeOf(await dmBea(calB, square)))).toBe(JSON.stringify(absent));
    expect(seen(calB).replaceAll(calB.stuffId, 'CAL')).toBe(absentSaw);
    expect(delivered.some((d) => d.owner === bea)).toBe(false);
  });

  it('⭐ to anybody else, a block is byte-identical to there being nobody: refused, in the binder\'s words', async () => {
    const calA = avatar('cal', 'Cal', square);
    const nobody = await dmBea(calA, square);
    expect(nobody.getStatus()).toBe('declined');
    expect(nobody.getNotes()).toEqual([
      { kind: 'validator-failed', field: 'target', validator: 'cardinality:insufficient', detail: '`dm` needs at least 1, and that is 0.' },
    ]);
    // Beside him, met, no contact of his, and she blocks him.
    const bea = avatar('bea', 'Bea', square);
    meets(calA, bea, 'Bea');
    keep(bea, 'cal', BLOCKED_LIST);
    expect(JSON.stringify(envelopeOf(await dmBea(calA, square)))).toBe(JSON.stringify(envelopeOf(nobody)));
    expect(filed).toEqual([]);
  });

  it('a name typed whole is the contact who is signed out, not somebody here it only begins; a tie is whoever is here', async () => {
    const cal = avatar('cal', 'Cal', square);
    keep(cal, 'bea');
    const beatrix = avatar('beatrix', 'Beatrix', square);
    meets(cal, beatrix, 'Beatrix');
    const actAs = <T>(fn: () => T): T => TestHarnessApi.actAs(cal, fn) as T;
    expect(await actAs(() => cal.addressees([beatrix], 'bea'))).toEqual({ here: [], away: [{ identity: BEA_ID, name: 'Bea Smallberries' }], count: 1 });
    expect(await actAs(() => cal.addressees([beatrix], 'beatrix'))).toEqual({ here: [beatrix], away: [], count: 1 });
    expect(await actAs(() => cal.addressees([beatrix], 'beatrix,bea'))).toEqual({ here: [beatrix], away: [{ identity: BEA_ID, name: 'Bea Smallberries' }], count: 2 });
    expect(await actAs(() => cal.addressees([], 'me'))).toEqual({ here: [], away: [], count: 0 });
    expect(await actAs(() => cal.addressees([], '~friends'))).toEqual({ here: [], away: [], count: 0 });
  });

  it('⭐ one here and one signed out: both are sent it, and each line names the other only as its reader knows them', async () => {
    const cal = avatar('cal', 'Cal', square);
    keep(cal, 'bea');
    const dee = avatar('dee', 'Dee', square);
    meets(cal, dee, 'Dee');
    keep(cal, 'dee');
    const ctx = context(cal, square);
    const bound = await CommandApi.resolveModel({ target: 'dee,bea', message: 'hello' }, ctx);
    const controller = makeStuff(() => new DmController());
    await TestHarnessApi.actAs(cal, () => controller.execute((bound as { resolved: unknown }).resolved as never, ctx));
    expect(lines(cal).map((l) => l.replace(/<[^>]*>/g, ''))).toEqual([expect.stringMatching(/ → Dee, Bea Smallberries: hello$/)]);
    expect(filed.map((f) => [f.to, f.spec.cohort])).toEqual([
      ['/platform/agent/Avatar/dee', [BEA_ID]],
      [BEA_ID, ['/platform/agent/Avatar/dee']],
    ]);
    expect(seen(dee), 'Dee never met Bea').not.toMatch(/bea|smallberries/i);
  });

  it('⭐ reply answers the message that waited, and whoever has signed out since when they are a contact', async () => {
    const bea = avatar('bea', 'Bea', square);
    vi.spyOn(SocialApi, 'phoneList').mockResolvedValue([
      new Notice({ n: 3, list: 'phone', reason: 'message-said', facts: { text: 'to everyone' }, from: '/platform/agent/Avatar/zed', at: 3 }),
      new Notice({ n: 2, list: 'phone', reason: 'message-said', facts: { text: 'hello' }, from: '/platform/agent/Avatar/cal', cohort: ['/platform/agent/Avatar/dee'], at: 2 }),
    ]);
    const answers = (one = false) => TestHarnessApi.actAs(bea, () => bea.whoToAnswer(one));
    expect(await answers(), 'neither is here, and neither is a contact').toEqual({ here: [], away: [], count: 0 });
    const cal = avatar('cal', 'Cal', square);
    vi.mocked(PlayerApi.nameInFullOf).mockResolvedValue('Dee Poole');
    keep(bea, 'dee');
    expect(await answers()).toEqual({ here: [cal], away: [{ identity: '/platform/agent/Avatar/dee', name: 'Dee Poole' }], count: 2 });
    expect(await answers(true)).toEqual({ here: [cal], away: [], count: 1 });
  });

  /** Put a hood on `who`: what a look sees of them now. */
  const hood = (who: Avatar): void => {
    who.setDisguise({ appearsAs: 'hooded figure', covers: ['face'], masksIdentity: true });
  };

  it('⭐⭐ a contact under a hood is sent it by the name they were called, and nothing says who is under it (sweep-2 D211)', async () => {
    const calA = avatar('cal', 'Cal', square);
    keep(calA, 'bea');
    const absent = envelopeOf(await dmBea(calA, square));
    const absentSaw = seen(calA).replaceAll(calA.stuffId, 'CAL');

    StuffApi.clearAll();
    delivered = [];
    filed = [];
    square = makeStuffAtPath(() => new Locale(), '/test/place/square');
    const cal = avatar('cal', 'Cal', square);
    keep(cal, 'bea');
    const bea = avatar('bea', 'Bea', square);
    meets(cal, bea, 'Bea Smallberries');
    hood(bea);
    expect(JSON.stringify(envelopeOf(await dmBea(cal, square)))).toBe(JSON.stringify(absent));
    expect(seen(cal).replaceAll(cal.stuffId, 'CAL')).toBe(absentSaw);
    expect(filed.map((f) => f.to)).toEqual([BEA_ID]);
    // ⭐ It is said to her as any message is, and she is there and can answer.
    expect(lines(bea).map((l) => l.replace(/<[^>]*>/g, ''))).toEqual([expect.stringMatching(/ → you: hello$/)]);
    expect(filed[0]!.spec).toHaveProperty('shown');
    expect(await TestHarnessApi.actAs(bea, () => bea.whoToAnswer(false))).toEqual({ here: [cal], away: [], count: 1 });
    // Blocked by her, the hooded one in front of him is nobody a message reaches.
    keep(bea, 'cal', BLOCKED_LIST);
    expect(await TestHarnessApi.actAs(cal, () => cal.addressees([bea], 'hooded'))).toEqual({ here: [], away: [], count: 0 });
  });

  it('⭐ a message sent under a hood says so where it is kept, and is not answered by name once its sender has gone', async () => {
    const cal = avatar('cal', 'Cal', square);
    const bea = avatar('bea', 'Bea', square);
    meets(bea, cal, 'Cal');
    keep(bea, 'cal');
    hood(cal);
    await TestHarnessApi.actAs(cal, () => cal.message({ here: [bea], away: [], count: 1 }, 'psst'));
    expect(filed).toEqual([{ to: BEA_ID, spec: expect.objectContaining({ veiled: true, who: 'A hooded figure' }) }]);
    expect(seen(bea)).not.toMatch(/"displayName":"Cal"/);
    const answers = () => TestHarnessApi.actAs(bea, () => bea.whoToAnswer(false));
    expect(await answers(), 'still in it, they are answered as what they look like').toEqual({ here: [cal], away: [], count: 1 });
    // ⭐ Out of it, the reply's own line would name them: nobody is answered.
    cal.setDisguise(null as never);
    expect(await answers()).toEqual({ here: [], away: [], count: 0 });
    hood(cal);
    StuffApi.destruct(cal);
    expect(await answers()).toEqual({ here: [], away: [], count: 0 });
  });

  it('⭐ whoever put a hood on after writing is answered by name, never as the figure in it', async () => {
    const cal = avatar('cal', 'Cal', square);
    const bea = avatar('bea', 'Bea', square);
    await TestHarnessApi.actAs(cal, () => cal.message({ here: [bea], away: [], count: 1 }, 'hi'));
    hood(cal);
    const to = () => TestHarnessApi.actAs(bea, () => bea.whoToAnswer(false));
    expect(await to(), 'a stranger').toEqual({ here: [], away: [{ identity: '/platform/agent/Avatar/cal', name: 'someone' }], count: 1 });
    vi.spyOn(bea, 'knownNameOf').mockReturnValue('Cal');
    expect(await to()).toEqual({ here: [], away: [{ identity: '/platform/agent/Avatar/cal', name: 'Cal' }], count: 1 });
    delivered = [];
    await TestHarnessApi.actAs(bea, async () => bea.message(await bea.whoToAnswer(false), 'hello'));
    expect(lines(bea).join()).not.toMatch(/hood/);
    expect(lines(cal), 'and it reaches them').toHaveLength(1);
  });

  it('⭐⭐ a hooded figure and a name in one line never say whether they are one person', async () => {
    const cal = avatar('cal', 'Cal', square);
    keep(cal, 'bea');
    const said: string[] = [];
    for (const under of ['bea', 'dee']) {
      const who = avatar(under, under, square);
      hood(who);
      delivered = [];
      filed = [];
      const to = await TestHarnessApi.actAs(cal, () => cal.addressees([who], 'hooded,bea'));
      await TestHarnessApi.actAs(cal, () => cal.message(to, 'hi'));
      said.push(seen(cal).replaceAll(who.stuffId, 'HOOD'));
      expect(lines(who), 'told once').toHaveLength(1);
      expect(filed.map((f) => f.to).sort(), 'and kept once').toEqual([...new Set([BEA_ID, `/platform/agent/Avatar/${under}`])].sort());
      StuffApi.destruct(who);
    }
    expect(said[0]).toBe(said[1]);
  });

  it('⭐ kept for somebody away, a hooded sender is signed as they look, not by their job; and nobody called by a hood is in what is kept', async () => {
    const cal = avatar('cal', 'Cal', square);
    keep(cal, 'bea');
    const dee = avatar('dee', 'Dee', square);
    hood(dee);
    hood(cal);
    await TestHarnessApi.actAs(cal, async () => cal.message(await cal.addressees([dee], 'hooded,bea'), 'psst'));
    const kept = filed.find((f) => f.to === BEA_ID)!.spec;
    expect(kept.who).toBe('A hooded figure');
    expect(JSON.stringify(kept.cohort)).not.toContain('dee');
  });

  it('⭐ the newest message was from a hood: `reply` answers nobody, and never the one before it', async () => {
    const bea = avatar('bea', 'Bea', square);
    avatar('cal', 'Cal', square);
    vi.spyOn(SocialApi, 'phoneList').mockResolvedValue([
      new Notice({ n: 2, list: 'phone', reason: 'message-said', facts: { text: 'psst' }, who: 'A hooded figure', cohort: [], at: 2 }),
      new Notice({ n: 1, list: 'phone', reason: 'message-said', facts: { text: 'hello' }, from: '/platform/agent/Avatar/cal', cohort: [], at: 1 }),
    ]);
    expect(await TestHarnessApi.actAs(bea, () => bea.whoToAnswer(false))).toEqual({ here: [], away: [], count: 0 });
  });
});

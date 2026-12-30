/**
 * The inbox (forums W3, D8, G8, G10; the inbox build) — what
 * `SocialLogic` files, skips, coalesces, words, marks and prunes, over the
 * kept transport's in-memory fake and the shipped `news` and reason rows.
 *
 *   - an NPC, the sender themself, and a recipient who blocks the sender
 *     are told nothing (a blocked sender's mention files nothing);
 *   - an `--anon` line's notice carries no `from` — the record cannot name
 *     the sender;
 *   - a followed thread is one unread notice however many posts it gains;
 *   - `@here` (`keep: false`) files nothing;
 *   - ⭐ a mention in a private place tells only a reader of it;
 *   - ⭐ an account's entry is filed with nobody in the world, is read from
 *     any of its characters, and read once for all;
 *   - `inbox read <#>` names the listing's number, newest first; `all`
 *     marks every unread one; a number it does not show is refused;
 *   - each list keeps 500 and drops a read entry past 30 days; over, what was
 *     read goes first, then the oldest of whoever has the most there;
 *   - ⭐ a channel's line taken out is taken out of every entry that quotes it;
 *   - ⭐ only a person at a client in the world has read what is told live.
 *
 * The logic is driven unwrapped, with the shipped rows' own producers as the
 * caller; the gate itself is `api/__tests__/social.notice.test.ts`'s.
 */

import '../../../../../test-bootstrap';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { parse as parseYaml } from 'yaml';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import InboxRegistry from '../../registry/InboxRegistry';
import { SocialLogic, type NoticeSpec } from '../SocialLogic';
import { CourtLogic } from '../CourtLogic';
import { FloorLogic } from '../FloorLogic';
import { ForumsLogic } from '../ForumsLogic';
import Interactive from '../../Interactive';
import { HasInteractiveMixin } from '../../../../lib/connection/HasInteractive';
import { SensorMixin } from '../../../../lib/message/Sensor';
import Good from '../../../../lib/stuff/Good';
import { SandboxApi } from '../../../../api/sandbox';
import { ProxyApi } from '../../../../api/proxy';
import { ParcelApi } from '../../../../api/parcel';
import { PlayerApi } from '../../../../api/player';
import { PressApi } from '../../../../api/press';
import { MixinApi } from '../../../../api/mixin';
import { StuffApi } from '../../../../api/stuff';
import { PersistableApi } from '../../../../api/persistable';
import { SubscriptionApi } from '../../../../api/subscription';
import { Mml } from '../../../../api/mml';
import { CommandApi } from '../../../../api/command';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { CourtApi } from '../../../../api/court';
import { EmploymentApi } from '../../../../api/employment';
import { DocumentApi } from '../../../../api/document';
import { AccessApi } from '../../../../api/access';
import { ModuleApi } from '../../../../api/module';
import { User } from '../../../../lib/identity/User';
import { makeStuff } from '../../../../lib/security/__tests__/test-setup';
import { installKeptFake, type KeptFake } from '../../../../lib/document/__tests__/kept-fake';
import type { StoredDocument } from '../../../../lib/document/StoredDocument';
import type { Notice } from '../../../../lib/social/Notice';
import type { Stuff } from '../../../../lib/stuff/Stuff';

const AVA = '/platform/agent/Avatar/ava';
const AVA_TWO = '/platform/agent/Avatar/ava-two';
const BO = '/platform/agent/Avatar/bo';
const NPC = '/test/agent/barkeep';
const ACCOUNT = 'user-ava';
const DAY = 24 * 3600 * 1000;

const CONTENT = join(process.cwd(), '../content/platform/content');

let logic: SocialLogic;
let kept: KeptFake;
let stored: Record<string, unknown>;

/** The shipped rows of one directory, by the path they land at. */
function rows(dir: string): Map<string, Record<string, unknown>> {
  const at = join(CONTENT, dir);
  const out = new Map<string, Record<string, unknown>>();
  for (const file of readdirSync(at, { recursive: true }) as string[]) {
    if (!file.endsWith('.yaml')) continue;
    out.set(`/platform/${dir}/${file.slice(0, -5)}`, parseYaml(readFileSync(join(at, file), 'utf8')) as Record<string, unknown>);
  }
  return out;
}
const NEWS = rows('news');
const REASONS = rows('reasons');

/** A holder as the inbox reads one: an identity path. */
function holder(path: string): Stuff {
  return { getIdentityPath: () => path } as unknown as Stuff;
}

/** A holder played from an account. */
function played(path: string, userId = ACCOUNT): Stuff {
  const id = path.slice(path.lastIndexOf('/') + 1);
  return {
    getIdentityPath: () => path,
    getPlayerId: () => id,
    getUser: () => ({ _id: userId, anonymous: false, playerIds: ['ava', 'ava-two'], createdAt: new Date(0) }),
  } as unknown as Stuff;
}

function mention(over: Partial<NoticeSpec> & { who?: string; where?: string } = {}): NoticeSpec {
  const { who = 'Bo', where = '#floor', ...rest } = over;
  return {
    kind: '/platform/news/mentions',
    reason: 'notify-mentioned',
    facts: { who, where },
    from: BO,
    place: '/test/subjects/floor',
    excerpt: 'agreed @Ava — see the Votes Act, which is long enough to be cut somewhere',
    ...rest,
  };
}

function reply(who: string, where: string): NoticeSpec {
  return mention({ kind: '/platform/news/replies', reason: 'notify-replied', facts: { who, where } });
}

function followed(thread: string, title: string): NoticeSpec {
  return {
    kind: '/platform/news/followed',
    reason: 'notify-followed',
    facts: { title },
    from: BO,
    place: '/test/subjects/floor',
    thread,
  };
}

function lapsed(n: number): NoticeSpec {
  return { kind: '/platform/news/court', reason: 'court-notice-lapsed', facts: { case: n } };
}

/** The forums file it. */
const file = (who: string, spec: NoticeSpec): Promise<void> => logic.notice(who, spec, ForumsLogic);
/** The court files it. */
const rule = (who: string, spec: NoticeSpec): Promise<void> => logic.notice(who, spec, CourtLogic);

const words = (n: Notice): string => Mml.stripTags(n.line().toString());

/** Ava's notices as stored. */
function filed(): Record<string, unknown>[] {
  return [...kept.docs]
    .filter(([path, d]) => d.kind === 'notice' && path.startsWith('/home/ava/inbox/'))
    .map(([, d]) => d.data);
}

beforeEach(() => {
  vi.restoreAllMocks();
  ModuleApi._stampForTest(ForumsLogic, '/platform/idea/api/ForumsLogic#ForumsLogic');
  ModuleApi._stampForTest(CourtLogic, '/platform/idea/api/CourtLogic#CourtLogic');
  kept = installKeptFake();
  stored = {};
  vi.spyOn(DocumentApi, 'shippedOfKind').mockImplementation(async (_kind, at) => {
    const data = NEWS.get(at ?? '');
    return data === undefined ? [] : [{ getPath: () => at, getData: () => data } as unknown as StoredDocument];
  });
  const court = { facts: { case: 'number' }, says: 'Case {{ case }} lapsed: the hold ended before the court decided.' };
  const reasons = CommandApi.reasons();
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => {
    const row = code === 'court-notice-lapsed' ? court : [...REASONS].find(([at]) => at.endsWith(`/${code}`))?.[1];
    if (row === undefined) return null;
    const reason = reasons.parse(row, `/platform/reasons/notify/${code}`);
    expect(reason.mismatch(facts)).toBeNull();
    return { line: reason.say(facts), topic: reason.getTopic() };
  });
  vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
  // What waits on somebody is `SocialLogic.arrival.test`'s.
  vi.spyOn(EmploymentApi, 'waitingOn').mockResolvedValue([]);
  vi.spyOn(CourtApi, 'waitingOn').mockResolvedValue([]);
  vi.spyOn(User, 'findById').mockImplementation((async (id: string) =>
    id === ACCOUNT ? { compactCharacterId: () => 'ava' } : { compactCharacterId: () => null }) as never);
  vi.spyOn(PlayerApi, 'isAvatarIdentityPath').mockImplementation((p) => typeof p === 'string' && p.startsWith('/platform/agent/Avatar/'));
  vi.spyOn(PressApi, 'onSignIn').mockReturnValue([]);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: { getUser?: unknown }) => s.getUser !== undefined) as never);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(undefined);
  vi.spyOn(PlayerApi, 'avatarsOfUser').mockReturnValue([]);
  vi.spyOn(ParcelApi, 'homePathFor').mockImplementation((p) =>
    typeof p === 'string' && p.startsWith('/platform/agent/Avatar/') ? `/home/${p.slice(p.lastIndexOf('/') + 1)}` : null,
  );
  vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
  vi.spyOn(PersistableApi, 'storedField').mockImplementation(async (scope) => stored[scope]);
  vi.spyOn(SubscriptionApi, 'poke').mockImplementation(() => undefined);
  vi.spyOn(AccessApi, 'readersOf').mockResolvedValue({ mode: 'public' } as Awaited<ReturnType<typeof AccessApi.readersOf>>);
  logic = ProxyApi.unwrap(makeStuff(() => new SocialLogic()) as unknown as Stuff) as unknown as SocialLogic;
  // Its memory, unwrapped with it: these ask what it does, not who may call it.
  const memory = ProxyApi.unwrap(makeStuff(() => new InboxRegistry()) as unknown as Stuff);
  const single = StuffApi.singletonSync.bind(StuffApi);
  vi.spyOn(StuffApi, 'singletonSync').mockImplementation(((path: string, mint: () => Stuff) =>
    path === '/platform/idea/registry/InboxRegistry' ? memory : single(path, mint)) as never);
});

describe('⭐ who is told (D8)', () => {
  it('a mention files one unread notice under the recipient’s home, an excerpt cut at a word', async () => {
    await file(AVA, mention());
    const [n] = filed();
    expect(filed()).toHaveLength(1);
    expect(n).toMatchObject({
      kind: '/platform/news/mentions',
      reason: 'notify-mentioned',
      facts: { who: 'Bo', where: '#floor' },
      from: BO,
      list: 'inbox',
      n: 1,
      wipedWithAccounts: true,
    });
    expect(n!.readAt).toBeUndefined();
    expect(n).not.toHaveProperty('account');
    expect(String(n!.excerpt)).toMatch(/…$/);
    expect(String(n!.excerpt).length).toBeLessThanOrEqual(41);
  });

  it('⭐ an excerpt leaves out what a spoiler covers', async () => {
    await file(AVA, mention({ excerpt: '@Ava <spoiler level="1">the boss is a mimic</spoiler> right?' }));
    expect(filed()[0]!.excerpt).toBe('@Ava … right?');
  });

  it('an NPC, the sender themself and a recipient who blocks the sender are told nothing', async () => {
    await file(NPC, mention());
    await file(BO, mention());
    stored[AVA] = [{ kind: 'avatar', playerId: 'bo', label: 'blocked', source: 'self', addedAt: 1 }];
    await file(AVA, mention());
    // ⭐ Signing anonymously does not get past a block.
    await file(AVA, mention({ anonymous: true, who: 'A weaver' }));
    expect([...kept.docs.keys()]).toEqual([]);
  });

  it('an --anon line’s notice carries no `from`', async () => {
    await file(AVA, mention({ anonymous: true, who: 'A weaver' }));
    const [n] = filed();
    expect(n).not.toHaveProperty('from');
    expect(n!.facts).toEqual({ who: 'A weaver', where: '#floor' });
    expect(JSON.stringify(n)).not.toContain(BO);
  });

  it('a followed thread is ONE unread notice however many posts it gains', async () => {
    await file(AVA, followed('t1', 'Weekly sittings?'));
    await file(AVA, followed('t1', 'Weekly sittings?'));
    await file(AVA, followed('t2', 'Other'));
    expect(filed().filter((n) => n.thread === 't1')).toHaveLength(1);
    expect(filed()).toHaveLength(2);
  });

  it('⭐ a followed thread’s notice is read by its own key — never the whole inbox — and opens again once read', async () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(1_000);
    await file(AVA, followed('t1', 'Weekly sittings?'));
    expect(kept.docs.has('/home/ava/inbox/thread-t1')).toBe(true);
    await logic.markInboxRead(holder(AVA), 'all');
    const listed = vi.mocked(DocumentApi.listKept);
    listed.mockClear();
    now.mockReturnValue(2_000);
    await file(AVA, followed('t1', 'Weekly sittings?'));
    // An absent recipient's inbox is not listed at all by a notice.
    expect(listed).not.toHaveBeenCalled();
    const again = kept.docs.get('/home/ava/inbox/thread-t1')!.data;
    expect(again).toMatchObject({ thread: 't1', at: 2_000 });
    expect(again.readAt).toBeUndefined();
    expect(filed()).toHaveLength(1);
  });

  it('⭐ two posts to one followed thread at once are one notice, and a read of everything as another lands leaves that one unread', async () => {
    const post = followed('t1', 'Weekly sittings?');
    await Promise.all([file(AVA, post), file(AVA, post)]);
    expect(filed()).toHaveLength(1);
    await Promise.all([logic.markInboxRead(holder(AVA), 'all'), file(AVA, mention())]);
    expect(filed().find((n) => n.thread === 't1')!.readAt).toEqual(expect.any(Number));
    expect(filed().find((n) => n.kind === '/platform/news/mentions')!.readAt).toBeUndefined();
  });

  it('@here (keep: false) files nothing', async () => {
    await file(AVA, mention({ keep: false }));
    expect(filed()).toHaveLength(0);
  });
});

describe('⭐ a private place tells only its readers (forums /finalize audit)', () => {
  beforeEach(() => {
    vi.mocked(AccessApi.readersOf).mockResolvedValue({ mode: 'private' } as Awaited<ReturnType<typeof AccessApi.readersOf>>);
  });

  it('a mention of somebody who may not read the board files nothing — no excerpt, no place', async () => {
    vi.mocked(PlayerApi.findAvatarByPlayerId).mockReturnValue(holder(AVA) as never);
    const reads = vi.spyOn(AccessApi, 'mayReadAs').mockResolvedValue(false);
    await file(AVA, mention({ place: '/guild/weavers/board' }));
    expect(reads).toHaveBeenCalledWith(expect.anything(), '/guild/weavers/board');
    expect([...kept.docs.keys()]).toEqual([]);
  });

  it('an absent person fails closed: nobody to ask, nothing filed', async () => {
    const reads = vi.spyOn(AccessApi, 'mayReadAs').mockResolvedValue(true);
    await file(AVA, mention({ place: '/guild/weavers/board' }));
    expect(reads).not.toHaveBeenCalled();
    expect(filed()).toHaveLength(0);
  });

  it('a direct message is no path: its recipient is told, never asked of readersOf (the drive, W5)', async () => {
    const readers = vi.mocked(AccessApi.readersOf);
    readers.mockClear();
    await file(AVA, mention({ place: `dm:${BO}`, where: 'a direct message' }));
    expect(readers).not.toHaveBeenCalled();
    expect(filed()).toHaveLength(1);
    expect(filed()[0]).toMatchObject({ place: `dm:${BO}` });
  });

  it('a reader of the board is still told', async () => {
    vi.mocked(PlayerApi.findAvatarByPlayerId).mockReturnValue(holder(AVA) as never);
    vi.spyOn(AccessApi, 'mayReadAs').mockResolvedValue(true);
    await file(AVA, mention({ place: '/guild/weavers/board' }));
    expect(filed()).toHaveLength(1);
    expect(filed()[0]).toMatchObject({ place: '/guild/weavers/board' });
  });
});

describe('⭐ an account’s news (the inbox build, D3)', () => {
  it('is filed with nobody in the world, under the Compact character’s home, and read from any character', async () => {
    await rule(ACCOUNT, lapsed(8));
    expect([...kept.docs.keys()]).toEqual(['/home/ava/inbox/1']);
    expect(filed()[0]).toMatchObject({ account: ACCOUNT, reason: 'court-notice-lapsed', facts: { case: 8 } });

    const { entries: second } = await logic.inboxOf(played(AVA_TWO));
    expect(second.map(words)).toEqual(['Case 8 lapsed: the hold ended before the court decided.']);
    // Its own home lists it once, though the key finds it too.
    expect((await logic.inboxOf(played(AVA))).entries).toHaveLength(1);
    // Somebody else's account finds nothing.
    expect((await logic.inboxOf(played(BO, 'user-bo'))).entries).toEqual([]);
  });

  it('reading it on one character reads it on all', async () => {
    await rule(ACCOUNT, lapsed(8));
    expect(await logic.markInboxRead(played(AVA_TWO), '1')).toEqual({ ok: true, marked: 1 });
    expect((await logic.inboxOf(played(AVA))).entries[0]!.isUnread()).toBe(false);
    expect(await logic.inboxState(played(AVA))).toMatchObject({ unread: 0 });
  });

  it('⭐ an account with no character keeps nothing, and that is said', async () => {
    await rule('user-nobody', lapsed(8));
    expect(kept.docs.size).toBe(0);
    expect(DiagnosticApi.record).toHaveBeenCalledWith(expect.objectContaining({ path: '/platform/news/court' }));
  });
});

describe('⭐ a feed forwarded to the inbox (D2)', () => {
  const line = (text: string, shown: boolean, from?: string) => ({
    via: '/compact/court/verdicts', channel: 'verdicts', text, shown, ...(from !== undefined ? { from } : {}),
  });

  it('names the channel and says the line, unread unless their own screen said it; a sender they block is not kept', async () => {
    await logic.forwarded(AVA, line('Case 7 upheld', false));
    await logic.forwarded(AVA, line('Case 8 lifted', true));
    await logic.forwarded(NPC, line('Case 9 lifted', false));
    stored[AVA] = [{ kind: 'avatar', playerId: 'bo', label: 'blocked', source: 'self', addedAt: 1 }];
    await logic.forwarded(AVA, line('Bo says hello', false, BO));
    const { entries } = await logic.inboxOf(holder(AVA));
    expect(entries.map((n) => [words(n), n.isUnread()]).sort()).toEqual([
      ['#verdicts: Case 7 upheld', true],
      ['#verdicts: Case 8 lifted', false],
    ]);
  });
});

describe('⭐ a channel’s line taken out', () => {
  const GONE = '<em>removed by a moderator</em>';
  const feed = (over: object): Parameters<SocialLogic['forwarded']>[1] => ({
    via: '/compact/court/verdicts', channel: 'verdicts', text: 'Bo says a slur', shown: false, ...over,
  });

  it('every inbox that quotes it reads what the channel reads, read or not; nothing else is touched', async () => {
    await logic.forwarded(AVA, feed({ line: 'cmd-1' }));
    await logic.forwarded(AVA, feed({ line: 'cmd-2', text: 'Case 7 upheld' }));
    await file(BO, mention({ from: AVA, excerpt: 'a slur, @Bo', line: 'cmd-1' }));
    await logic.markInboxRead(holder(BO), 'all');
    const listed = vi.mocked(DocumentApi.listKept);
    listed.mockClear();
    await logic.retractLine('cmd-1', GONE);
    // Found by its key: no inbox is read through for it.
    expect(listed).not.toHaveBeenCalled();
    expect((await logic.inboxOf(holder(AVA))).entries.map(words).sort()).toEqual([
      '#verdicts: Case 7 upheld',
      '#verdicts: removed by a moderator',
    ]);
    const [theirs] = (await logic.inboxOf(holder(BO))).entries;
    expect([theirs!.getExcerpt(), theirs!.isUnread(), words(theirs!)]).toEqual(['removed by a moderator', false, 'Bo mentioned you in #floor']);
    await logic.retractLine('', GONE);
  });

  it('a kept line is found by it with the index every kind’s card has', () => {
    const kind = parseYaml(readFileSync(join(CONTENT, 'kinds/notice.yaml'), 'utf8')) as { fields: Record<string, { index?: string }> };
    expect(kind.fields.line!.index).toBe('line');
  });
});

describe('⭐ who is there to hear it', () => {
  class Body extends HasInteractiveMixin(SensorMixin(Good)) {
    override getIdentityPath(): string {
      return AVA;
    }
  }
  const bill = (n: number): Promise<void> => logic.notice(AVA, { kind: '/platform/news/bills', reason: 'floor-notice-law', facts: { n } }, FloorLogic);
  const window = (token: boolean): Interactive =>
    makeStuff(() => new Interactive('s', 's', { _id: ACCOUNT } as never, token ? ({ getId: () => 't' } as never) : null));

  it('⭐ a person whose client is in the world; never an agent on a token, nor a client still at the door, or on its way to another body', async () => {
    ModuleApi._stampForTest(FloorLogic, '/platform/idea/api/FloorLogic#FloorLogic');
    const ava = makeStuff(() => new Body()) as unknown as Body;
    vi.mocked(PlayerApi.findAvatarByPlayerId).mockReturnValue(ava as never);
    vi.spyOn(SandboxApi, 'activeBodyFor').mockReturnValue(null as never);
    const heard = vi.spyOn(ava, 'onMessage').mockImplementation(() => undefined);
    const agent = window(true);
    agent.setHolder(ava);
    agent.markWelcomed();
    ava.addInteractive(agent);
    await bill(1);
    const hers = window(false);
    hers.setHolder(ava);
    ava.addInteractive(hers);
    await bill(2);
    hers.markWelcomed();
    await bill(3);
    // Crossed to another body, and not yet given its world.
    hers.setHolder(makeStuff(() => new Body()) as unknown as Body);
    await bill(4);
    expect(filed().map((n) => [(n.facts as { n: number }).n, n.readAt === undefined])).toEqual([[1, true], [2, true], [3, false], [4, true]]);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe('⭐ the listing, the marks, the bounds (G8, G10)', () => {
  it('inbox read <#> names the listing’s number, newest first; all marks every unread one', async () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(1_000);
    await file(AVA, mention({ who: 'Old' }));
    now.mockReturnValue(2_000);
    await file(AVA, reply('Wren', 'tavern-talk'));
    now.mockReturnValue(3_000);
    await file(AVA, followed('t', 'Weekly sittings?'));
    const { entries: listed } = await logic.inboxOf(holder(AVA));
    // ⭐ The shipped forum sentences, word for word, from their rows.
    expect(listed.map(words)).toEqual([
      'New reply in "Weekly sittings?" (followed)',
      'Wren replied to your post in tavern-talk',
      'Old mentioned you in #floor',
    ]);
    expect(Mml.stripTags(listed[1]!.sentence().toString())).toBe('Wren replied to your post in tavern-talk.');
    expect(await logic.markInboxRead(holder(AVA), '3')).toEqual({ ok: true, marked: 1 });
    const { entries: after } = await logic.inboxOf(holder(AVA));
    expect(after.map((n) => n.isUnread())).toEqual([true, true, false]);
    expect(await logic.markInboxRead(holder(AVA), '40')).toEqual({ ok: false, reason: 'inbox-no-entry', facts: { which: '40' } });
    expect(await logic.markInboxRead(holder(AVA), 'all')).toEqual({ ok: true, marked: 2 });
    expect((await logic.inboxOf(holder(AVA))).entries.every((n) => !n.isUnread())).toBe(true);
  });

  it('⭐ a sender is named as the reader knows them now, and one who wrote under a hood never is (sweep-2 D211)', async () => {
    await file(AVA, mention({ who: 'A weaver' }));
    await file(AVA, mention({ who: 'A hooded figure', veiled: true }));
    vi.spyOn(MixinApi, 'isBeliefStore').mockReturnValue(true);
    const ava = { ...holder(AVA), knownNameOf: () => 'mitch' } as unknown as Stuff;
    expect((await logic.inboxOf(ava)).entries.map(words).sort()).toEqual([
      'A hooded figure mentioned you in #floor',
      'Mitch mentioned you in #floor',
    ]);
  });

  it('⭐⭐ what is kept of a line written under a hood names nobody, whoever reads the document itself', async () => {
    await file(AVA, mention({ who: 'A hooded figure', veiled: true, place: `dm:${BO}` }));
    const entry = kept.docs.get('/home/ava/inbox/1')!.data;
    expect(entry).toMatchObject({ facts: { who: 'A hooded figure' } });
    expect(JSON.stringify(entry)).not.toContain(BO);
  });

  it('⭐ told `once`, it is filed and said once, however often the act is finished', async () => {
    const twice = mention({ once: '/compact/legislature/bills/7#3' });
    await file(AVA, twice);
    await file(AVA, twice);
    await file(AVA, mention({ once: '/compact/legislature/bills/7#4' }));
    const at = [...kept.docs.keys()].filter((p) => p.startsWith('/home/ava/inbox/'));
    expect(at).toHaveLength(2);
    // Where it is filed says no more than it does.
    expect(at.join()).not.toMatch(/bill|legislature/);
    expect((await logic.inboxOf(holder(AVA))).entries).toHaveLength(2);
    // Read, it is still there to be found: the same news is not news again.
    await logic.markInboxRead(holder(AVA), 'all');
    await file(AVA, twice);
    expect((await logic.inboxOf(holder(AVA))).entries.filter((n) => n.isUnread())).toHaveLength(0);
  });

  it('a typed tag in a name or a title is shown as text', async () => {
    await file(AVA, followed('t', '<bold>x</bold>'));
    expect((await logic.inboxOf(holder(AVA))).entries[0]!.line().toString()).toContain('&lt;bold&gt;x&lt;/bold&gt;');
  });

  it('⭐ an entry whose row is gone is left out and said, and the numbers still match', async () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(1_000);
    await file(AVA, mention({ who: 'Bo' }));
    now.mockReturnValue(2_000);
    await file(AVA, mention({ who: 'Gone' }));
    kept.docs.get('/home/ava/inbox/2')!.data.reason = 'no-such-row';
    expect((await logic.inboxOf(holder(AVA))).entries.map(words)).toEqual(['Bo mentioned you in #floor']);
    expect(DiagnosticApi.record).toHaveBeenCalledWith(expect.objectContaining({ path: '/home/ava/inbox/2' }));
    await logic.markInboxRead(holder(AVA), '1');
    expect(kept.docs.get('/home/ava/inbox/1')!.data.readAt).toBe(2_000);
    expect(kept.docs.get('/home/ava/inbox/2')!.data.readAt).toBeUndefined();
  });

  it('keeps the newest 500, and drops a read notice older than 30 days', async () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(0);
    await file(AVA, mention({ who: 'Ancient' }));
    await logic.markInboxRead(holder(AVA), 'all');
    await file(AVA, mention({ who: 'Unread' }));
    now.mockReturnValue(31 * DAY);
    await file(AVA, mention({ who: 'Fresh' }));
    // An absent person's inbox is kept to its bounds when it is read; an unread one waits.
    await logic.inboxOf(holder(AVA));
    const names = (): unknown[] => filed().map((n) => (n.facts as { who: string }).who);
    expect(names()).toEqual(['Unread', 'Fresh']);
    vi.mocked(DocumentApi.listKept).mockClear();
    for (let i = 0; i < 505; i++) await file(AVA, mention({ who: `P${i}` }));
    expect(filed()).toHaveLength(500);
    await logic.inboxOf(holder(AVA));
    expect(filed()).toHaveLength(500);
    expect(names()).not.toContain('Fresh');
  });

  it('⭐ a list under its bound is never read to file one more, however high its numbers have gone', async () => {
    const DOT = '/platform/agent/Avatar/dot';
    const listed = vi.mocked(DocumentApi.listKept);
    for (let n = 1; n <= 40; n++) await file(DOT, mention({ who: `P${n}` }));
    expect(listed).not.toHaveBeenCalled();
    kept.docs.set('/home/dot/inbox/3000', { kind: 'notice', data: { ...kept.docs.get('/home/dot/inbox/1')!.data, n: 3000 } });
    await logic.inboxOf(holder(DOT));
    listed.mockClear();
    for (let n = 0; n < 40; n++) await file(DOT, mention({ who: `Q${n}` }));
    expect(listed).not.toHaveBeenCalled();
  });

  /** Fill the list with `n` unread mentions of one sender, the oldest first. */
  const flood = async (n: number, who: string, from: string): Promise<void> => {
    for (let i = 0; i < n; i++) {
      vi.mocked(Date.now).mockReturnValue(Date.now() + 1);
      await file(AVA, mention({ who, from }));
    }
  };

  it.each([
    ['away', false],
    ['at play', true],
  ])('⭐ one sender cannot push out what anybody else said unread: %s', async (_where, present) => {
    vi.spyOn(Date, 'now').mockReturnValue(40 * DAY);
    if (present) vi.mocked(PlayerApi.findAvatarByPlayerId).mockReturnValue(holder(AVA) as never);
    await logic.inboxOf(holder(AVA));
    await flood(1, 'Cy', '/platform/agent/Avatar/cy');
    await rule(ACCOUNT, lapsed(1));
    await flood(505, 'Bo', BO);
    const names = filed().map((n) => (n.facts as { who?: string }).who ?? 'the court');
    expect(names).toHaveLength(500);
    expect(names.slice(0, 2)).toEqual(['Cy', 'the court']);
  });

  it('⭐ what was read goes before anything unread, the oldest of it first', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(40 * DAY);
    await logic.inboxOf(holder(AVA));
    await flood(3, 'Cy', '/platform/agent/Avatar/cy');
    // The newest of the three, so not the first to go by its age.
    await logic.markInboxRead(holder(AVA), '1');
    await flood(499, 'Bo', BO);
    expect(filed()).toHaveLength(500);
    expect(filed().map((n) => n.n).slice(0, 3)).toEqual([1, 2, 5]);
    expect(filed().every((n) => n.readAt === undefined)).toBe(true);
  });

  it('⭐ the two lists are kept to their bounds apart', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(40 * DAY);
    const entry = (n: number, over: Record<string, unknown> = {}): Record<string, unknown> => ({
      n, list: 'phone', app: '/platform/idea/app/messages', key: 'message', reason: 'notify-mentioned', facts: { who: 'Bo', where: '#floor' }, at: n, ...over,
    });
    for (let n = 1; n <= 501; n++) kept.docs.set(`/home/ava/phone/${n}`, { kind: 'notice', data: entry(n) });
    kept.docs.set('/home/ava/phone/502', { kind: 'notice', data: entry(502, { readAt: 1 }) });
    await file(AVA, mention());
    // A full phone leaves the inbox alone: its own newest 500 stay, the read one past 30 days goes.
    expect(await logic.inboxState(holder(AVA))).toEqual({ unread: 1, mentions: 1, phone: 500, total: 501, alerts: 0 });
    expect(kept.docs.has('/home/ava/phone/1')).toBe(false);
    expect(kept.docs.has('/home/ava/phone/502')).toBe(false);
    expect(kept.docs.has('/home/ava/phone/2')).toBe(true);
    expect((await logic.inboxOf(holder(AVA))).entries).toHaveLength(1);
  });

  it('the counts are of the unread', async () => {
    await file(AVA, mention());
    await file(AVA, reply('Bo', 'floor'));
    await file(AVA, followed('a', 'A'));
    expect(await logic.inboxState(holder(AVA))).toEqual({ unread: 3, mentions: 2, phone: 0, total: 3, alerts: 0 });
  });
});

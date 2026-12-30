/**
 * StreamLogic — the first-ever arrival (broadcast D7). The account's
 * provider identities decide it: the first call files one `stream-arrival`
 * per identity and welcomes the character on every on-air host's crawl
 * (and counts them on that broadcast's tally); a second call — a returning
 * player, or a second character of the same account — finds the filing and
 * does nothing; an account that gained a second identity is still known by
 * its first; a guest (no account) is nobody's news.
 */

import '../../../../../test-bootstrap';
import { spySaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StreamApi } from '../../../../api/stream';

import { StandingApi } from '../../../../api/standing';
import { StuffApi } from '../../../../api/stuff';
import { TrackedApi } from '../../../../api/tracked';
import { MixinApi } from '../../../../api/mixin';
import { CommandApi } from '../../../../api/command';
import { AccessApi } from '../../../../api/access';
import { User } from '../../../../lib/identity/User';
import { AccountLink } from '../../../../lib/identity/AccountLink';
import { PlayerApi } from '../../../../api/player';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { findDocuments } from '../../../../lib/document/__tests__/document-query';
import { CompactApi } from '../../../../api/compact';
import { VoteApi } from '../../../../api/vote';
import { EventApi } from '../../../../api/event';
import { AppApi } from '../../../../api/app';
import RodneyTickerController from '../../cmd/stream/rodney/RodneyTickerController';
import { ExecutionContextApi } from '../../../../api/execution-context';
import TipController from '../../cmd/employment/TipController';
import type { AlertDraft } from '../../../../lib/livestream/AlertPreset';
import Avatar from '../../../../lib/character/Avatar';
import { SecurityError } from '../../../../lib/security/errors';
import type { ArrivalNote } from '../../../../api/stream';

/** A body tells of its own first arrival (D61): call as an `Avatar` whose player the note names. */
function asBody<T>(playerId: string, fn: () => T): T {
  const body = Object.create(Avatar.prototype) as object;
  Object.defineProperty(body, 'getPlayerId', { value: () => playerId });
  return ExecutionContextApi.runRoot(body, 'enter', fn, { acting: { system: 'test' } });
}

function arrive(a: ArrivalNote): Promise<void> {
  return asBody(a.playerId, () => StreamApi.noteArrival(a));
}

let store: Map<string, Record<string, unknown>>;
let offered: Array<{ key: string; source: string; text: string }>;
let counted: number;
let republished: number;
let raised: AlertDraft[];
let phase: string;
/** The host's show zone. ⚠ The goal cache is the process's, keyed by zone and month: each test reads its own zone. */
let showZone: string;
/** Runs once inside the next save (a read racing the arrival's write). */
let afterSave: (() => Promise<void>) | null = null;
/** Each account's sign-in links, by provider: the site's id. */
let users: Record<string, { google?: string; twitch?: string; kick?: string }>;

const arrivals = () => [...store.values()].filter((d) => d.kind === 'stream-arrival');

beforeEach(() => {
  StuffApi.clearAll();
  store = new Map();
  offered = [];
  counted = 0;
  republished = 0;
  raised = [];
  phase = 'live';
  showZone = 'America/Los_Angeles';
  afterSave = null;
  users = {
    u1: { google: 'google-g1' },
    u2: { google: 'google-g1', twitch: 'twitch-t1' },
    u3: { google: 'google-g3', twitch: 'twitch-t3' },
    u4: { google: 'google-g4' },
  };
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) =>
    (col === 'documents' ? findDocuments(store.values(), query) : []) as never,
  );
  vi.spyOn(pm, 'save').mockImplementation(async (_col: string, doc: Record<string, unknown>) => {
    const id = (doc._id as string | undefined) ?? `id-${store.size}`;
    store.set(id, { ...doc, _id: id });
    if (afterSave) await afterSave();
    return id;
  });
  spySaveMany(pm);
  vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
  vi.spyOn(User, 'findById').mockImplementation(async (id: string) => (users[id] ?? null) as never);
  // An account's links (D31): one per sign-in provider it holds.
  vi.spyOn(AccountLink, 'find').mockImplementation((async (q: Record<string, unknown>) =>
    Object.entries(users[String(q.userId)] ?? {}).map(([provider, externalId]) =>
      Object.assign(new AccountLink(), { userId: q.userId, provider, externalId, purposes: ['login'] }),
    )) as never);
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code: string, facts: Readonly<Record<string, unknown>>) =>
    ({ line: { toString: () => `${code}:${String(facts.name)}${facts.stream ? ' (stream)' : ''}` }, topic: 'system' }) as never,
  );
  const host = {
    getStreamerId: () => 'host',
    getStreamPhase: () => phase,
    raiseAlert: (draft: AlertDraft) => raised.push(draft),
    offerCrawlLine: (line: { key: string; source: string; text: string }) => offered.push(line),
    countForBroadcast: (_what: string, n: number) => {
      counted += n;
    },
    getStreamProgram: () => '/platform/programs/the-show',
    getBroadcastZone: () => showZone,
    republishShow: () => {
      republished += 1;
    },
    // The stream is the person's Rodney's (broadcast W7): this fake is both.
    crawlWaiting: () => ({ events: [], follows: [] }),
    getTickerLines: () => [],
    passCrawl: (g: { standing: Array<{ source: string; text: string }> }) => g.standing.map((c) => ({ source: c.source, text: c.text })),
    getHost: () => host,
    isConnected: () => true,
    getHostedApps: () => [host],
    getHostedApp: (is: (a: unknown) => boolean) => (is(host) ? host : null),
  };
  // The one stream there is, its person on the line.
  vi.spyOn(TrackedApi, 'members').mockImplementation(((_d: unknown, key: string) =>
    new Set(key === 'up' && phase === 'offline' ? [] : [host])) as never);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((pid: string) => (pid === 'host' ? host : undefined) as never);
  vi.spyOn(MixinApi, 'isAetherHost').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isBroadcastHost').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isBroadcastRecorder').mockReturnValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('StreamApi.noteArrival', () => {
  it('⛔ only the arriving body tells of its arrival — not the world, not another body (D61)', async () => {
    const note = { playerId: 'p1', userId: 'u1', name: 'Iffy', door: 'stream' as const };
    expect(() => StreamApi.noteArrival(note)).toThrow(SecurityError);
    expect(() => asBody('p2', () => StreamApi.noteArrival(note))).toThrow(SecurityError);
    expect(arrivals()).toEqual([]);
  });

  it('⭐ two characters of one account arriving at once are welcomed and counted ONCE (D61)', async () => {
    await Promise.all([
      arrive({ playerId: 'p1', userId: 'u1', name: 'Iffy', door: 'stream' }),
      arrive({ playerId: 'p1b', userId: 'u1', name: 'Iffy2', door: 'stream' }),
    ]);
    expect(offered).toHaveLength(1);
    expect(counted).toBe(1);
  });

  it('⭐ files the first arrival by identity and welcomes it on every on-air crawl, once', async () => {
    await arrive({ playerId: 'p1', userId: 'u1', name: 'Iffy', door: 'stream' });
    expect(arrivals()).toHaveLength(1);
    expect(arrivals()[0]).toMatchObject({ path: expect.stringMatching(/^\/platform\/stream-arrivals\/[0-9a-f]{64}$/) });
    expect((arrivals()[0]!.data as Record<string, unknown>).streamAt).toEqual(expect.any(Number));
    expect(offered).toEqual([{ key: 'arrival:p1', source: 'arrivals', text: 'ticker-welcome:Iffy (stream)' }]);
    expect(counted).toBe(1);
    // …and the Saxonberg arrival alert, always a character (D9).
    expect(raised).toEqual([{ kind: 'arrival', linked: true, rehearsal: false, vars: { name: 'Iffy' } }]);

    // ⚠ The second call — a returning player after a restart: no welcome, no count.
    await arrive({ playerId: 'p1', userId: 'u1', name: 'Iffy', door: 'stream' });
    expect(arrivals()).toHaveLength(1);
    expect(offered).toHaveLength(1);
    expect(counted).toBe(1);
    expect(raised).toHaveLength(1);
  });

  it('a second character of the same account is not welcomed again — nor is an identity added later', async () => {
    await arrive({ playerId: 'p1', userId: 'u1', name: 'Iffy', door: null });
    // u2 holds the same Google identity plus a Twitch one: it is the same person.
    await arrive({ playerId: 'p2', userId: 'u2', name: 'Odo', door: 'twitch' });
    expect(offered.map((o) => o.key)).toEqual(['arrival:p1']);
    expect(counted).toBe(1);
  });

  it('files one arrival per identity, and stores the door only when one was named', async () => {
    await arrive({ playerId: 'p2', userId: 'u2', name: 'Odo', door: null });
    expect(arrivals()).toHaveLength(2);
    for (const a of arrivals()) expect(a.data).not.toHaveProperty('streamAt');
    expect(offered[0]!.text).toBe('ticker-welcome:Odo');
  });

  it('a guest (no account) is nobody\'s news', async () => {
    await arrive({ playerId: 'pg', userId: null, name: 'Guest', door: 'stream' });
    await arrive({ playerId: 'pg', userId: 'nobody', name: 'Guest', door: 'stream' });
    expect(arrivals()).toHaveLength(0);
    expect(offered).toHaveLength(0);
    expect(counted).toBe(0);
  });
});

describe('StreamApi.goalMetrics (broadcast D8)', () => {
  const NOW = Date.UTC(2026, 11, 10, 12, 0);
  const month = (value: number) => ({ 'stream-arrivals-month': { value, period: '2026-12' } });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('⭐ counts characters that came in by the door this month — one per account, never a doorless arrival', async () => {
    showZone = 'Asia/Tokyo';
    // u3 holds two identities: two documents, one character.
    await arrive({ playerId: 'p3', userId: 'u3', name: 'Bea', door: 'stream' });
    await arrive({ playerId: 'p4', userId: 'u4', name: 'Cal', door: null });
    expect(arrivals()).toHaveLength(3);
    expect(await StreamApi.goalMetrics('host')).toEqual(month(1));
  });

  it("is the show's own month: last month's arrival stays and is not counted; a new one bumps the cache and re-publishes", async () => {
    // 30 November, 23:00 in Los Angeles — already 1 December in UTC, still November for this show.
    const lastMonth = Date.UTC(2026, 11, 1, 7, 0);
    store.set('old', {
      _id: 'old',
      path: `/platform/stream-arrivals/${'a'.repeat(64)}`,
      kind: 'stream-arrival',
      data: { at: lastMonth, door: 'stream', streamAt: lastMonth },
      keys: { streamAt: lastMonth },
    });
    expect(await StreamApi.goalMetrics('host')).toEqual(month(0));
    await arrive({ playerId: 'p1', userId: 'u1', name: 'Iffy', door: 'stream' });
    expect(republished).toBe(1);
    const find = vi.mocked(PersistenceManager.get().find);
    find.mockClear();
    expect(await StreamApi.goalMetrics('host')).toEqual(month(1));
    expect(find, 'the arrival dropped the cached count: the next read recounts').toHaveBeenCalled();
    find.mockClear();
    expect(await StreamApi.goalMetrics('host')).toEqual(month(1));
    expect(find, 'then the count is the cache, not a re-read').not.toHaveBeenCalled();
  });

  it('⚠ a read landing between the arrival\'s write and its end never counts it twice (D61)', async () => {
    showZone = 'Europe/Paris';
    // u3 holds two identities: the read lands after the first (counted) write.
    afterSave = async () => {
      afterSave = null;
      await StreamApi.goalMetrics('host');
    };
    await arrive({ playerId: 'p3', userId: 'u3', name: 'Bea', door: 'stream' });
    expect(await StreamApi.goalMetrics('host')).toEqual(month(1));
  });

  it('a doorless arrival neither bumps nor re-publishes nor raises the arrival alert; a host not resident reads nothing', async () => {
    await arrive({ playerId: 'p4', userId: 'u4', name: 'Cal', door: null });
    expect(republished).toBe(0);
    // ⚠ The alert says "arrived from the stream" — never for an arrival that did not.
    expect(raised).toEqual([]);
    expect(await StreamApi.goalMetrics('elsewhere')).toEqual({});
  });
});

describe('StreamApi.tickerPreset / tickerPresets', () => {
  const put = (name: string, data: Record<string, unknown>) =>
    store.set(name, { _id: name, path: `/platform/ticker-presets/${name}`, kind: 'ticker-preset', data });

  it('reads one preset by its name, and lists them in their own order', async () => {
    put('ending', { words: 'That is the show', order: 4 });
    put('brb', { words: 'Back in a few', order: 1 });
    put('zany', { words: 'An author\'s own' });
    expect(await StreamApi.tickerPreset('BRB')).toMatchObject({ name: 'brb', words: 'Back in a few' });
    expect(await StreamApi.tickerPreset('nope')).toBeNull();
    expect(await StreamApi.tickerPreset('../brb')).toBeNull();
    expect((await StreamApi.tickerPresets()).map((p) => p.name)).toEqual(['brb', 'ending', 'zany']);
  });
});

/** Only `tip` tells the stream a tip was given: call as the tip controller. */
function asTipVerb<T>(fn: () => T): T {
  const verb = Object.create(TipController.prototype) as object;
  return ExecutionContextApi.runRoot(verb, 'execute', fn, { acting: { system: 'test' } });
}

describe('StreamApi.noteTip (the tip ruling)', () => {
  it('⭐ a tip to a host on air raises the tip alert, naming the CHARACTER who tipped — never the account\'s Compact character (D62)', async () => {
    const face = vi.spyOn(CompactApi, 'publicFaceOf');
    await asTipVerb(() => StreamApi.noteTip({ recipientPlayerId: 'host', tipperName: 'Odo the Alt' }));
    expect(raised).toEqual([{ kind: 'tip', linked: true, rehearsal: false, vars: { name: 'Odo the Alt' } }]);
    expect(face).not.toHaveBeenCalled();
  });

  it('a tip to anyone else — or to a host off air — raises nothing', async () => {
    await asTipVerb(() => StreamApi.noteTip({ recipientPlayerId: 'barkeep', tipperName: 'Iffy' }));
    phase = 'offline';
    await asTipVerb(() => StreamApi.noteTip({ recipientPlayerId: 'host', tipperName: 'Iffy' }));
    expect(raised).toEqual([]);
  });

  it('⛔ nothing but the tip verb tells the stream a tip was given', () => {
    expect(() => StreamApi.noteTip({ recipientPlayerId: 'host', tipperName: 'Iffy' })).toThrow();
  });
});

describe("the crawl's poll lines — only this host's (G5, D61)", () => {
  beforeEach(() => {
    vi.spyOn(EventApi, 'on').mockReturnValue({ unsubscribe: () => {} } as never);
    vi.spyOn(AppApi, 'setting').mockReturnValue('');
    vi.spyOn(VoteApi, 'onAir').mockImplementation(async (pid: string) =>
      pid === 'host' ? [{ poll: 7, question: 'Best trade?', jury: false, tally: null }] : [],
    );
    vi.spyOn(VoteApi, 'list').mockResolvedValue([
      { poll: 7, state: 'open', jury: false, case: null, question: 'Best trade?' },
      { poll: 8, state: 'open', jury: false, case: null, question: 'Another host asks' },
      { poll: 9, state: 'open', jury: true, case: 4, question: 'Case 4' },
    ] as never);
  });

  const asTickerVerb = <T>(fn: () => T): T =>
    ExecutionContextApi.runRoot(Object.create(RodneyTickerController.prototype) as object, 'execute', fn, {
      acting: { system: 'test' },
    });

  it("⭐ `rodney ticker` lists this host's own poll — never another host's, nor a jury it does not hold", async () => {
    const listing = await asTickerVerb(() => StreamApi.tickerListing('host'));
    expect(listing.lines.filter((l) => l.source === 'polls' || l.source === 'court')).toHaveLength(1);
    expect(VoteApi.onAir).toHaveBeenCalledWith('host');
  });

  it('⭐ the overlay\'s pass carries the same one line, asked at the network boundary', async () => {
    const backend = class OverlaySocket {};
    const lines = await ExecutionContextApi.runRoot(backend, 'processUserMessage', () => StreamApi.nextCrawlPass('host'), {
      acting: { system: 'test' },
    });
    expect(lines.filter((l) => l.source === 'polls')).toHaveLength(1);
  });

  it('⭐ the logic\'s bus listeners live on the singleton: a hot reload\'s destruct drops them, the fresh one registers its own (D61)', async () => {
    const unsubscribed: number[] = [];
    let n = 0;
    vi.mocked(EventApi.on).mockImplementation((() => {
      const id = n++;
      return { unsubscribe: () => unsubscribed.push(id) };
    }) as never);
    StuffApi.clearAll();
    // The capital terms line is the capital logic's (its own listener, its own test).
    vi.spyOn(StandingApi, 'fundTickerLine').mockResolvedValue(null);
    await asTickerVerb(() => StreamApi.tickerListing('host'));
    // chat, reactions, the court's verdict and an office changing hands (archive D37).
    expect(n).toBe(4);
    await asTickerVerb(() => StreamApi.tickerListing('host'));
    expect(n, 'registered once per singleton').toBe(4);
    StuffApi.destruct(StuffApi.findByTemplatePath('/platform/idea/api/stream')!);
    expect(unsubscribed.sort()).toEqual([0, 1, 2, 3]);
    await asTickerVerb(() => StreamApi.tickerListing('host'));
    expect(n).toBe(8);
  });

  it('⛔ the listing is the ticker verb\'s, and the pass the overlay socket\'s — nobody else asks (D61)', () => {
    expect(() => StreamApi.tickerListing('host')).toThrow(SecurityError);
    expect(() => asBody('host', () => StreamApi.nextCrawlPass('host'))).toThrow(SecurityError);
  });
});

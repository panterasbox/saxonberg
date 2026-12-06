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
import { StuffApi } from '../../../../api/stuff';
import { SocialApi } from '../../../../api/social';
import { MixinApi } from '../../../../api/mixin';
import { CommandApi } from '../../../../api/command';
import { AccessApi } from '../../../../api/access';
import { User } from '../../../../lib/identity/User';
import { GoogleProfile } from '../../../../lib/identity/GoogleProfile';
import { TwitchProfile } from '../../../../lib/identity/TwitchProfile';
import { KickProfile } from '../../../../lib/identity/KickProfile';
import { PlayerApi } from '../../../../api/player';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { findDocuments } from '../../../../lib/document/__tests__/document-query';
import { CompactApi } from '../../../../api/compact';
import { ExecutionContextApi } from '../../../../api/execution-context';
import TipController from '../../cmd/employment/TipController';
import type { AlertDraft } from '../../../../lib/livestream/AlertPreset';

let store: Map<string, Record<string, unknown>>;
let offered: Array<{ key: string; source: string; text: string }>;
let counted: number;
let republished: number;
let raised: AlertDraft[];
let phase: string;
/** The host's show zone. ⚠ The goal cache is the process's, keyed by zone and month: each test reads its own zone. */
let showZone: string;
let users: Record<string, { googleProfileId?: string; twitchProfileId?: string; kickProfileId?: string }>;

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
  users = {
    u1: { googleProfileId: 'g1' },
    u2: { googleProfileId: 'g1', twitchProfileId: 't1' },
    u3: { googleProfileId: 'g3', twitchProfileId: 't3' },
    u4: { googleProfileId: 'g4' },
  };
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) =>
    (col === 'documents' ? findDocuments(store.values(), query) : []) as never,
  );
  vi.spyOn(pm, 'save').mockImplementation(async (_col: string, doc: Record<string, unknown>) => {
    const id = (doc._id as string | undefined) ?? `id-${store.size}`;
    store.set(id, { ...doc, _id: id });
    return id;
  });
  spySaveMany(pm);
  vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
  vi.spyOn(User, 'findById').mockImplementation(async (id: string) => (users[id] ?? null) as never);
  vi.spyOn(GoogleProfile, 'findById').mockImplementation(async (id: string) => ({ googleId: `google-${id}` }) as never);
  vi.spyOn(TwitchProfile, 'findById').mockImplementation(async (id: string) => ({ twitchUserId: `twitch-${id}` }) as never);
  vi.spyOn(KickProfile, 'findById').mockImplementation(async () => null as never);
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code: string, facts: Readonly<Record<string, unknown>>) =>
    ({ line: { toString: () => `${code}:${String(facts.name)}${facts.stream ? ' (stream)' : ''}` }, topic: 'system' }) as never,
  );
  const host = {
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
    getHostedApps: () => [host],
  };
  vi.spyOn(SocialApi, 'online').mockReturnValue([host] as never);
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
  it('⭐ files the first arrival by identity and welcomes it on every on-air crawl, once', async () => {
    await StreamApi.noteArrival({ playerId: 'p1', userId: 'u1', name: 'Iffy', door: 'stream' });
    expect(arrivals()).toHaveLength(1);
    expect(arrivals()[0]).toMatchObject({ path: expect.stringMatching(/^\/platform\/stream-arrivals\/[0-9a-f]{64}$/) });
    expect((arrivals()[0]!.data as Record<string, unknown>).streamAt).toEqual(expect.any(Number));
    expect(offered).toEqual([{ key: 'arrival:p1', source: 'arrivals', text: 'ticker-welcome:Iffy (stream)' }]);
    expect(counted).toBe(1);
    // …and the Saxonberg arrival alert, always a character (D9).
    expect(raised).toEqual([{ kind: 'arrival', linked: true, rehearsal: false, vars: { name: 'Iffy' } }]);

    // ⚠ The second call — a returning player after a restart: no welcome, no count.
    await StreamApi.noteArrival({ playerId: 'p1', userId: 'u1', name: 'Iffy', door: 'stream' });
    expect(arrivals()).toHaveLength(1);
    expect(offered).toHaveLength(1);
    expect(counted).toBe(1);
    expect(raised).toHaveLength(1);
  });

  it('a second character of the same account is not welcomed again — nor is an identity added later', async () => {
    await StreamApi.noteArrival({ playerId: 'p1', userId: 'u1', name: 'Iffy', door: null });
    // u2 holds the same Google identity plus a Twitch one: it is the same person.
    await StreamApi.noteArrival({ playerId: 'p2', userId: 'u2', name: 'Odo', door: 'twitch' });
    expect(offered.map((o) => o.key)).toEqual(['arrival:p1']);
    expect(counted).toBe(1);
  });

  it('files one arrival per identity, and stores the door only when one was named', async () => {
    await StreamApi.noteArrival({ playerId: 'p2', userId: 'u2', name: 'Odo', door: null });
    expect(arrivals()).toHaveLength(2);
    for (const a of arrivals()) expect(a.data).not.toHaveProperty('streamAt');
    expect(offered[0]!.text).toBe('ticker-welcome:Odo');
  });

  it('a guest (no account) is nobody\'s news', async () => {
    await StreamApi.noteArrival({ playerId: 'pg', userId: null, name: 'Guest', door: 'stream' });
    await StreamApi.noteArrival({ playerId: 'pg', userId: 'nobody', name: 'Guest', door: 'stream' });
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
    await StreamApi.noteArrival({ playerId: 'p3', userId: 'u3', name: 'Bea', door: 'stream' });
    await StreamApi.noteArrival({ playerId: 'p4', userId: 'u4', name: 'Cal', door: null });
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
    await StreamApi.noteArrival({ playerId: 'p1', userId: 'u1', name: 'Iffy', door: 'stream' });
    expect(republished).toBe(1);
    const find = vi.mocked(PersistenceManager.get().find);
    find.mockClear();
    expect(await StreamApi.goalMetrics('host')).toEqual(month(1));
    expect(find, 'the bumped count is the cache, not a re-read').not.toHaveBeenCalled();
  });

  it('a doorless arrival neither bumps nor re-publishes nor raises the arrival alert; a host not resident reads nothing', async () => {
    await StreamApi.noteArrival({ playerId: 'p4', userId: 'u4', name: 'Cal', door: null });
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
  beforeEach(() => {
    vi.spyOn(CompactApi, 'publicFaceOf').mockImplementation(async (pid: string) => (pid === 'tipper' ? { name: 'Iffy' } : null));
  });

  it('⭐ a tip to a host on air raises the tip alert, naming the tipper\'s Compact character', async () => {
    await asTipVerb(() => StreamApi.noteTip({ recipientPlayerId: 'host', tipperPlayerId: 'tipper' }));
    expect(raised).toEqual([{ kind: 'tip', linked: true, rehearsal: false, vars: { name: 'Iffy' } }]);
  });

  it('a tip to anyone else — or to a host off air — raises nothing', async () => {
    await asTipVerb(() => StreamApi.noteTip({ recipientPlayerId: 'barkeep', tipperPlayerId: 'tipper' }));
    phase = 'offline';
    await asTipVerb(() => StreamApi.noteTip({ recipientPlayerId: 'host', tipperPlayerId: 'tipper' }));
    expect(raised).toEqual([]);
  });

  it('a tipper with no Compact character is named by nobody — no alert', async () => {
    await asTipVerb(() => StreamApi.noteTip({ recipientPlayerId: 'host', tipperPlayerId: 'guest' }));
    expect(raised).toEqual([]);
  });

  it('⛔ nothing but the tip verb tells the stream a tip was given', () => {
    expect(() => StreamApi.noteTip({ recipientPlayerId: 'host', tipperPlayerId: 'tipper' })).toThrow();
  });
});

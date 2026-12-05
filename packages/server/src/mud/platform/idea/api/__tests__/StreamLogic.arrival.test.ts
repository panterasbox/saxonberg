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
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { findDocuments } from '../../../../lib/document/__tests__/document-query';

let store: Map<string, Record<string, unknown>>;
let offered: Array<{ key: string; source: string; text: string }>;
let counted: number;
let users: Record<string, { googleProfileId?: string; twitchProfileId?: string; kickProfileId?: string }>;

const arrivals = () => [...store.values()].filter((d) => d.kind === 'stream-arrival');

beforeEach(() => {
  StuffApi.clearAll();
  store = new Map();
  offered = [];
  counted = 0;
  users = {
    u1: { googleProfileId: 'g1' },
    u2: { googleProfileId: 'g1', twitchProfileId: 't1' },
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
    getStreamPhase: () => 'live',
    offerCrawlLine: (line: { key: string; source: string; text: string }) => offered.push(line),
    countForBroadcast: (_what: string, n: number) => {
      counted += n;
    },
  };
  vi.spyOn(SocialApi, 'online').mockReturnValue([host] as never);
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

    // ⚠ The second call — a returning player after a restart: no welcome, no count.
    await StreamApi.noteArrival({ playerId: 'p1', userId: 'u1', name: 'Iffy', door: 'stream' });
    expect(arrivals()).toHaveLength(1);
    expect(offered).toHaveLength(1);
    expect(counted).toBe(1);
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

/**
 * A gift becomes lines (capital-faucet D5, D6, D11; rulings 4, 9–11): one
 * gift line per money event — minted at the posted rate, or with why it
 * earns nothing — the founder's match for every minted supporter unit (held
 * gifts too, never the founder's own), and the plus one, once. Prime subs
 * are held by Twitch itself. The founder's majority holds after every write.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CapitalApi, type CapitalEntry } from '../capital';
import { InfluenceApi } from '../influence';
import { CompactApi } from '../compact';
import { DocumentApi } from '../document';
import { PersistApi } from '../persist';
import { StuffApi } from '../stuff';
import { AccessApi } from '../access';
import { ExecutionContextApi } from '../execution-context';
import CapitalStandings from '../../platform/idea/standings/CapitalStandings';
import CapitalLine from '../../lib/standing/CapitalLine';
import { StreamLogic } from '../../platform/idea/api/StreamLogic';
import { User } from '../../lib/identity/User';
import { TwitchProfile } from '../../lib/identity/TwitchProfile';
import { Stuff } from '../../lib/stuff/Stuff';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { readFileSync } from 'fs';
import { parse } from 'yaml';

const ON_AIR = { title: 'The Bobalu Show', startedAt: Date.parse('2026-01-02T18:00:00Z'), zone: 'UTC' };
const AT = Date.parse('2026-01-02T19:00:00Z');

let saved: CapitalLine[];
let posted: boolean;
let rate: number;
/** Twitch user id → user id. */
let links: Map<string, string>;
const users: Record<string, string> = { u1: 'wren', founder: 'bob' };

function splitRow(service: string): Record<string, unknown> {
  const url = new URL(`../../../../../content/platform/content/compact/capital/splits/${service}.yaml`, import.meta.url);
  return { ...(parse(readFileSync(url, 'utf-8')) as Record<string, unknown>), channel: 'bobalu' };
}

function userRow(id: string): User {
  const u = new User();
  u._id = id;
  u.playerIds = [users[id]!];
  (u as unknown as { compactCharacterId: () => string }).compactCharacterId = () => users[id]!;
  return u;
}

function asSystem<T>(fn: () => Promise<T> | T): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, 'test', async () => fn(), { acting: { system: 'test' } }) as Promise<T>;
}
function fromStream(entry: Partial<CapitalEntry>): Promise<void> {
  const full: CapitalEntry = {
    service: 'twitch',
    channel: 'bobalu',
    kind: 'sub',
    supporterId: '111',
    supporterDisplay: 'wren_tv',
    money: { tier: '1000' },
    at: AT,
    onAir: ON_AIR,
    ...entry,
  };
  return ExecutionContextApi.runRoot(StreamLogic, 'test', () => CapitalApi.record(full), { acting: { system: 'test' } }) as Promise<void>;
}
const units = (subject: string) => InfluenceApi.standingOf(`/platform/agent/Avatar/${subject}`, 'capital').scalar;
const gifts = () => saved.filter((l) => l.kind === 'gift');

beforeEach(async () => {
  StuffApi.clearAll();
  saved = [];
  posted = true;
  rate = 1;
  links = new Map([['111', 'u1'], ['999', 'founder']]);
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  vi.spyOn(CapitalLine, 'all').mockImplementation(async () =>
    posted ? [CapitalLine.of({ n: 1, day: '2026-01-01', at: 1, kind: 'post', version: 1, rate, era: 'beta', edition: '/e' })] : []);
  vi.spyOn(CapitalLine, 'lastNumber').mockImplementation(async () => saved.reduce((m, l) => Math.max(m, l.n), posted ? 1 : 0));
  vi.spyOn(CapitalLine, 'ofEvent').mockImplementation(async (s, id) => saved.find((l) => l.source?.service === s && l.source?.eventId === id) ?? null);
  vi.spyOn(CapitalLine.prototype, 'save').mockImplementation(async function (this: CapitalLine) {
    saved.push(this);
  });
  vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => {
    const m = /^\/compact\/capital\/splits\/(\w+)$/.exec(path);
    return m ? ({ getData: () => splitRow(m[1]!) } as never) : null;
  }) as never);
  vi.spyOn(TwitchProfile, 'findByTwitchUserId').mockImplementation(async (id: string) => (links.has(id) ? ({ _id: `tp-${id}` } as TwitchProfile) : null));
  vi.spyOn(User, 'find').mockImplementation((async (q: Record<string, unknown>) => {
    const tw = String(q['twitchProfileId'] ?? '').replace(/^tp-/, '');
    const id = links.get(tw);
    return id ? [userRow(id)] : [];
  }) as never);
  vi.spyOn(User, 'findById').mockImplementation((async (id: string) => (users[id] ? userRow(id) : null)) as never);
  vi.spyOn(CompactApi, 'charterBeneficiary').mockResolvedValue({ userId: 'founder' });
  vi.spyOn(AccessApi, 'requireShown').mockImplementation(() => undefined);
  const standings = makeStuffAtPath(() => new CapitalStandings(), '/platform/idea/standings/CapitalStandings');
  await asSystem(() => standings.warm());
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('a linked tier-1 sub, live, under posted terms', () => {
  it('mints $2.49 at rate 1, matched, plus one the first time', async () => {
    await fromStream({ eventId: 'e1' });
    expect(saved.map((l) => l.kind)).toEqual(['gift', 'match', 'plus-one']);
    expect(saved[0]).toMatchObject({
      n: 2,
      holder: 'twitch:111',
      outcome: 'minted',
      units: 249,
      money: { currency: 'USD', paid: 499, kept: 250, net: 249 },
      terms: { version: 1, rate: 1 },
      era: 'beta',
      broadcast: { title: 'The Bobalu Show' },
      label: 'sub (tier 1)',
      words: 'paid $4.99 on Twitch · Twitch kept $2.50 · $2.49 reached the project',
    });
    expect(saved[1]).toMatchObject({ holder: 'charter:match', cites: 2, units: 249 });
    expect(saved[2]).toMatchObject({ holder: 'charter:match', units: 100 });
    expect(units('wren')).toBe(2.49);
    expect(units('bob')).toBe(3.49);
  });

  it('a second gift writes no second plus one; the majority holds', async () => {
    await fromStream({ eventId: 'e1' });
    await fromStream({ eventId: 'e2', kind: 'bits', money: {}, count: 500 });
    expect(saved.filter((l) => l.kind === 'plus-one')).toHaveLength(1);
    expect(gifts()[1]).toMatchObject({ units: 500, label: '500 bits', words: '$5.00 reached the project (Twitch pays a cent a bit)' });
    expect(units('wren')).toBe(7.49);
    expect(units('wren') + 1).toBeLessThanOrEqual(units('bob'));
  });

  it('a redelivered event is one line', async () => {
    await fromStream({ eventId: 'e1' });
    await fromStream({ eventId: 'e1' });
    expect(gifts()).toHaveLength(1);
  });

  it('a gift sub credits the gifter at the tier price per sub', async () => {
    await fromStream({ kind: 'gift', count: 5 });
    expect(gifts()[0]).toMatchObject({ holder: 'twitch:111', units: 1247, label: '5 gift subs (tier 1)' });
  });

  it('at rate 2 the same sub earns twice', async () => {
    rate = 2;
    await asSystem(() => (StuffApi.findByTemplatePath('/platform/idea/standings/CapitalStandings') as CapitalStandings).warm());
    await fromStream({});
    expect(gifts()[0]).toMatchObject({ units: 498, terms: { rate: 2 } });
  });
});

describe('what earns nothing (but is recorded)', () => {
  it('off air', async () => {
    await fromStream({ onAir: null, kind: 'bits', money: {}, count: 500 });
    expect(saved).toHaveLength(1);
    expect(gifts()[0]).toMatchObject({ outcome: 'off-air', label: '500 bits on Twitch' });
    expect(gifts()[0]!.units).toBeUndefined();
    expect(units('wren')).toBe(0);
  });

  it('no terms posted', async () => {
    posted = false;
    await asSystem(() => (StuffApi.findByTemplatePath('/platform/idea/standings/CapitalStandings') as CapitalStandings).warm());
    await fromStream({});
    expect(gifts()[0]).toMatchObject({ outcome: 'no-terms', label: 'sub (tier 1)' });
  });

  it('a yen Super Chat: support, not US dollars', async () => {
    await fromStream({ service: 'youtube', kind: 'superchat', money: { amountMicros: 1_000_000_000, currency: 'JPY' } });
    expect(gifts()[0]).toMatchObject({ outcome: 'not-usd', money: { currency: 'JPY', amount: 100000 }, label: '¥1,000 Super Chat' });
  });

  it('anonymous', async () => {
    await fromStream({ supporterId: '', supporterDisplay: '' });
    expect(gifts()[0]).toMatchObject({ outcome: 'anonymous' });
    expect(gifts()[0]!.holder).toBeUndefined();
  });

  it('a channel no split names as receiving is not a capital fact', async () => {
    await fromStream({ channel: 'someone_else' });
    expect(saved).toHaveLength(0);
  });
});

describe('who the match goes to (ruling 11) and Prime (ruling 10)', () => {
  it('a held (unlinked) gift is matched as it is made', async () => {
    await fromStream({ supporterId: '555' });
    expect(saved.map((l) => l.kind)).toEqual(['gift', 'match', 'plus-one']);
    expect(units('bob')).toBe(3.49);
  });

  it("the founder's own gift is not matched", async () => {
    await fromStream({ supporterId: '999' });
    expect(saved.map((l) => l.kind)).toEqual(['gift']);
    expect(units('bob')).toBe(2.49);
  });

  it('a Prime sub is held by Twitch itself: counts for nobody, not matched', async () => {
    await fromStream({ money: { tier: '1000', prime: true } });
    expect(saved.map((l) => l.kind)).toEqual(['gift']);
    expect(gifts()[0]).toMatchObject({ holder: 'twitch:prime', units: 250, label: 'Prime sub' });
    expect(units('wren')).toBe(0);
  });
});

describe('the door', () => {
  it('is the stream logic’s alone', () => {
    expect(() => CapitalApi.record({} as CapitalEntry)).toThrow(/denied/);
  });
});

/**
 * A gift becomes lines (capital-faucet D5, D6, D11; rulings 4, 9–11): one
 * gift line per money event — minted at the posted rate, or with why it
 * earns nothing — the founder's match for every minted supporter unit (held
 * gifts too, never the founder's own), and the plus one, once. Prime subs
 * are held by Twitch itself. The founder's majority holds after every write.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StandingApi, type FundGift, type StandingAnswer } from '../standing';
import { CompactApi } from '../compact';
import { DocumentApi } from '../document';
import { PlayerApi } from '../player';
import { PersistApi } from '../persist';
import { StuffApi } from '../stuff';
import { AccessApi } from '../access';
import { SocialApi } from '../social';
import { ExecutionContextApi } from '../execution-context';
import LedgerStandings from '../../platform/idea/standings/LedgerStandings';
import StandingLine from '../../lib/standing/StandingLine';
import LawCatalogue from '../../platform/idea/catalogue/LawCatalogue';
import { AwardClause } from '../../lib/governance/Law';
import { StandingLogic } from '../../platform/idea/api/StandingLogic';
import LaborEvent from '../../lib/standing/LaborEvent';
import { StandingWeek } from '../../lib/standing/StandingWeek';
import { AppApi } from '../app';
import { StreamLogic } from '../../platform/idea/api/StreamLogic';
import { CompactLogic } from '../../platform/idea/api/CompactLogic';
import { CapitalSplit } from '../../lib/livestream/CapitalSplit';
import { ProseApi } from '../prose';
import { Mml } from '../mml';
import Avatar from '../../platform/agent/PrimaryAvatar';
import { User } from '../../lib/identity/User';
import { AccountLink } from '../../lib/identity/AccountLink';
import { Stuff } from '../../lib/stuff/Stuff';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { readFileSync } from 'fs';
import { parse } from 'yaml';
import { documentFile } from '../../../../scripts/pack-roots';

const ON_AIR = { title: 'The Bobalu Show', startedAt: Date.parse('2026-01-02T18:00:00Z'), zone: 'UTC' };
const AT = Date.parse('2026-01-02T19:00:00Z');

let saved: StandingLine[];
let posted: boolean;
let rate: number;
/** Twitch user id → user id. */
let links: Map<string, string>;
const users: Record<string, string> = { u1: 'wren', founder: 'bob' };

function splitRow(service: string): Record<string, unknown> {
  // (the shipped row, with the run's receiving channel)
  const file = documentFile(`/compact/executive/organization/capital/splits/${service}`);
  return { ...(parse(readFileSync(file, 'utf-8')) as Record<string, unknown>), channel: 'bobalu' };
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
/** A raw money event, as the readers send it (the intake values it). */
interface RawSupport {
  service: string;
  channel: string;
  kind: string;
  supporterId: string;
  supporterDisplay: string;
  count?: number;
  money: { tier?: string; prime?: boolean; sticker?: boolean; amountMicros?: number; currency?: string; level?: string };
  eventId?: string;
  at: number;
  onAir: FundGift['onAir'];
}

/** Liquid → plain words, as the intake renders a split row's templates. */
const words = (t: string, vars: Record<string, unknown>) => Mml.stripTags(ProseApi.format(t, vars).toString()).trim();
const usd = (c: number, cur = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur }).format(c / 100);

/**
 * The intake's valuation, done here as the fixture builder (the stream
 * logic's is module-private; the split's arithmetic has its own test, the
 * drive the whole path): a gift on a channel the split does not name is no
 * capital fact; else it is valued and worded by its row, then recorded.
 */
function fromStream(entry: Partial<RawSupport>): Promise<void> {
  const raw: RawSupport = {
    service: 'twitch', channel: 'bobalu', kind: 'sub', supporterId: '111', supporterDisplay: 'wren_tv',
    money: { tier: '1000' }, at: AT, onAir: ON_AIR, ...entry,
  };
  const split = new CapitalSplit(splitRow(raw.service));
  if (split.channel !== raw.channel) return Promise.resolve();
  const m = raw.money;
  const product = m.prime ? 'prime' : m.sticker ? 'supersticker' : raw.kind;
  const value = split.valueOf(product, { ...(raw.count !== undefined ? { count: raw.count } : {}), ...(m.tier ? { tier: m.tier } : {}), ...(m.level ? { level: m.level } : {}), ...(m.amountMicros !== undefined ? { amountMicros: m.amountMicros } : {}), ...(m.currency ? { currency: m.currency } : {}) }, raw.at);
  const vars: Record<string, unknown> = {
    count: raw.count ?? 1, tierWord: m.tier ? String(Number(m.tier) / 1000) : '', level: m.level ?? '',
    amount: m.amountMicros !== undefined && m.currency ? usd(Math.round(m.amountMicros / 10_000), m.currency) : '',
    ...(value.ok ? { ...(value.paid !== undefined ? { paid: usd(value.paid) } : {}), ...(value.kept !== undefined ? { kept: usd(value.kept) } : {}), net: usd(value.net) } : {}),
  };
  const label = value.label ? words(value.label, vars) : product;
  const gift: FundGift = {
    ...(product === 'prime' ? { holder: 'twitch:prime' } : raw.supporterId ? { holder: `${raw.service}:${raw.supporterId}` } : {}),
    ...(raw.supporterDisplay ? { display: raw.supporterDisplay } : {}),
    source: { service: raw.service, channel: raw.channel, product, ...(raw.eventId ? { eventId: raw.eventId } : {}), ...(raw.count !== undefined ? { count: raw.count } : {}), ...(m.tier ? { tier: m.tier } : {}) },
    value: value.ok
      ? { ok: true, ...(value.paid !== undefined ? { paid: value.paid } : {}), ...(value.kept !== undefined ? { kept: value.kept } : {}), net: value.net, split: { path: `/compact/executive/organization/capital/splits/${raw.service}`, from: value.from } }
      : value.outcome === 'not-usd'
        ? { ok: false, outcome: 'not-usd', currency: value.currency, amount: value.amount }
        : { ok: false, outcome: 'unpriced', currency: 'USD' },
    label,
    heldLabel: (value.held ?? value.label) ? words((value.held ?? value.label)!, vars) : label,
    ...(value.ok ? { words: words(value.words, vars) } : {}),
    at: raw.at,
    onAir: raw.onAir,
  };
  return ExecutionContextApi.runRoot(StreamLogic, 'test', () => StandingApi.recordGift(gift), { acting: { system: 'test' } }) as Promise<void>;
}
const units = (subject: string) => StandingApi.standingOf(`/platform/agent/Avatar/${subject}`, 'capital').scalar;
const gifts = () => saved.filter((l) => l.kind === 'gift');

beforeEach(async () => {
  StuffApi.clearAll();
  saved = [];
  posted = true;
  rate = 1;
  links = new Map([['111', 'u1'], ['999', 'founder']]);
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  vi.spyOn(StandingLine, 'all').mockImplementation(async () => [
    ...(posted ? [StandingLine.of({ n: 1, day: '2026-01-01', at: 1, kind: 'post', version: 1, rate, era: 'alpha', edition: '/e' })] : []),
    ...saved,
  ]);
  vi.spyOn(StandingLine, 'lastNumber').mockImplementation(async () => saved.reduce((m, l) => Math.max(m, l.n), posted ? 1 : 0));
  vi.spyOn(StandingLine, 'ofEvent').mockImplementation(async (s, id) => saved.find((l) => l.source?.service === s && l.source?.eventId === id) ?? null);
  vi.spyOn(StandingLine.prototype, 'save').mockImplementation(async function (this: StandingLine) {
    saved.push(this);
  });
  vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => {
    const m = /^\/compact\/capital\/splits\/(\w+)$/.exec(path);
    return m ? ({ getData: () => splitRow(m[1]!) } as never) : null;
  }) as never);
  // An account answers for the Twitch identities its links hold (D31).
  vi.spyOn(AccountLink, 'find').mockImplementation((async (q: Record<string, unknown>) =>
    [...links]
      .map(([externalId, userId]) =>
        Object.assign(new AccountLink(), { userId, provider: 'twitch', externalId, purposes: ['login', 'broadcast'] }))
      .filter((l) => Object.entries(q).every(([k, v]) => (l as unknown as Record<string, unknown>)[k] === v))) as never);
  vi.spyOn(User, 'findById').mockImplementation((async (id: string) => (users[id] ? userRow(id) : null)) as never);
  vi.spyOn(StandingLine, 'ofHolders').mockImplementation(async (holders) =>
    saved.filter((l) => l.holder !== undefined && holders.includes(l.holder)).sort((a, b) => b.n - a.n));
  vi.spyOn(StandingLine, 'numbered').mockImplementation(async (n) => saved.find((l) => l.n === n) ?? null);
  vi.spyOn(CompactApi, 'publicFaceOf').mockImplementation(async (playerId) => ({ name: playerId === 'wren' ? 'Wren' : 'Bob' }));
  vi.spyOn(CompactApi, 'charterBeneficiary').mockResolvedValue({ userId: 'founder' });
  vi.spyOn(User, 'find').mockImplementation((async (q: { playerIds?: string }) =>
    Object.entries(users).filter(([, p]) => p === q.playerIds).map(([id]) => userRow(id))) as never);
  vi.spyOn(SocialApi, 'notice').mockResolvedValue(undefined);
  vi.spyOn(AccessApi, 'requireShown').mockImplementation(() => undefined);
  const standings = makeStuffAtPath(() => new LedgerStandings(), '/platform/idea/standings/LedgerStandings');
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
      era: 'alpha',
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
    await asSystem(() => (StuffApi.findByTemplatePath('/platform/idea/standings/LedgerStandings') as LedgerStandings).warm());
    await fromStream({});
    expect(gifts()[0]).toMatchObject({ units: 498, terms: { rate: 2 } });
  });
});

describe('⭐ a holder is told when support becomes standing (the inbox build, D14)', () => {
  const linked = (): Promise<void> =>
    ExecutionContextApi.runRoot(CompactLogic, 'test', () => StandingApi.accountChanged('u1'), { acting: { system: 'test' } }) as Promise<void>;
  const told = (): unknown[] => vi.mocked(SocialApi.notice).mock.calls.map(([who, { reason, facts, ...rest }]) => {
    // ⭐ Whose it is, the words, their three facts and what opens it; nothing else goes with it.
    expect(rest).toEqual({ kind: '/platform/news/standing', opens: { runs: 'standing' } });
    return [who, reason, facts];
  });

  it('⭐ a gift on a linked account is told at once, with the ledger’s own figures', async () => {
    await fromStream({ eventId: 'e1' });
    expect(told()).toEqual([['u1', 'standing-attached', { units: '2.49', money: '$4.99', platforms: 'Twitch' }]]);
    expect(units('wren')).toBe(2.49);
  });

  it('⭐ an unlinked giver is told when they link: every gift in one line, once', async () => {
    links.delete('111');
    await fromStream({ eventId: 'e1' });
    await fromStream({ eventId: 'e2', kind: 'bits', money: {}, count: 950 });
    await fromStream({ eventId: 'e3', kind: 'bits', money: {}, count: 100, onAir: null });
    expect(told()).toEqual([]);
    links.set('111', 'u1');
    await Promise.all([linked(), linked()]);
    expect(told()).toEqual([['u1', 'standing-attached', { units: '11.99', money: '$14.49', platforms: 'Twitch' }]]);
    expect(units('wren')).toBe(11.99);
    await linked();
    expect(told()).toHaveLength(1);
  });

  it('gifts from two platforms are one line that names both', async () => {
    links.delete('111');
    await fromStream({ eventId: 'e1' });
    await fromStream({ eventId: 'e2', service: 'youtube', kind: 'superchat', money: { amountMicros: 25_000_000, currency: 'USD' } });
    vi.mocked(AccountLink.find).mockImplementation((async (q: Record<string, unknown>) =>
      ['twitch', 'youtube']
        .map((provider) => Object.assign(new AccountLink(), { userId: 'u1', provider, externalId: '111', purposes: ['login', 'broadcast'] }))
        .filter((l) => Object.entries(q).every(([k, v]) => (l as unknown as Record<string, unknown>)[k] === v))) as never);
    await linked();
    expect(told()).toEqual([['u1', 'standing-attached-many', { units: '19.99', money: '$29.99', platforms: 'Twitch and YouTube' }]]);
  });

  it('a gift that earns nothing, and one Twitch holds, tell nobody', async () => {
    await fromStream({ onAir: null });
    await fromStream({ eventId: 'p1', money: { tier: '1000', prime: true } });
    expect(told()).toEqual([]);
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
    await asSystem(() => (StuffApi.findByTemplatePath('/platform/idea/standings/LedgerStandings') as LedgerStandings).warm());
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

describe('the ledger, in the terms’ words (W3)', () => {
  async function asPerson(userId: string, fn: () => Promise<StandingAnswer>): Promise<string[] | StandingAnswer> {
    const body = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${users[userId]}`);
    vi.spyOn(body, 'getUser').mockReturnValue(userRow(userId));
    const answer = await (ExecutionContextApi.runRoot(Stuff, 'test', fn, { acting: { actor: body } }) as Promise<StandingAnswer>);
    return answer.ok ? answer.lines : answer;
  }

  it('a supporter reads their minted lines, newest first, after the terms’ heading', async () => {
    await fromStream({ eventId: 'e1' });
    await fromStream({ eventId: 'e2', kind: 'bits', money: {}, count: 500 });
    const lines = (await asPerson('u1', () => StandingApi.ledger('ledger', 'fund'))) as string[];
    expect(lines.slice(0, 2)).toEqual([
      'Your capital ledger — alpha capital standing. It votes now. It may not count after Ratification —',
      'that is decided at Ratification. Your gift and your founding-supporter mark are permanent.',
    ]);
    expect(lines[2]).toBe('#f-0005  2026-01-02  The Bobalu Show · 500 bits  $5.00 reached the project (Twitch pays a cent a bit) · ×1 → 5.00 units');
    expect(lines[3]).toBe('#f-0002  2026-01-02  The Bobalu Show · sub (tier 1)  paid $4.99 on Twitch · Twitch kept $2.50 · $2.49 reached the project · ×1 → 2.49 units');
  });

  it("the founder's ledger carries the matches and the plus one", async () => {
    await fromStream({ eventId: 'e1' });
    const lines = await asPerson('founder', () => StandingApi.ledger('ledger'));
    // Every chamber, newest first, Fund's in its terms' words (W1: no heading without --chamber fund).
    expect(lines).toContain("#f-0003  2026-01-02  matched: Wren's sub (tier 1) (#f-0002), founding charter term 3 → 2.49 units");
    expect(lines).toContain("#f-0004  2026-01-02  plus one: the founder's majority, founding charter term 3 → 1.00 unit");
  });

  it('--held lists what earns nothing, with why', async () => {
    await fromStream({ onAir: null, kind: 'bits', money: {}, count: 500 });
    expect(await asPerson('u1', () => StandingApi.ledger('held'))).toEqual([
      '#f-0002  2026-01-02  500 bits on Twitch — given off air: support, earns no standing',
    ]);
    expect(await asPerson('u1', () => StandingApi.ledger('ledger'))).toMatchObject({ ok: false, reason: 'standing-ledger-empty' });
    expect(await asPerson('u1', () => StandingApi.ledger('ledger', 'fund'))).toEqual([
      "No capital yet. Support given while the stream is live, from an account you've linked, counts here.",
    ]);
  });

  it('nothing held reads as all counted', async () => {
    await fromStream({});
    expect(await asPerson('u1', () => StandingApi.ledger('held'))).toEqual(["Nothing held — your linked accounts' support is all counted."]);
  });
});

describe('the founding-supporter deed (W4, D12)', () => {
  it('a linked giver in the world gets the deed on their first minted gift, once', async () => {
    const body = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/wren');
    const deed = vi.spyOn(body, 'recordChronicleOnce').mockResolvedValue();
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((id) => (id === 'wren' ? body : undefined));
    await fromStream({ eventId: 'e1' });
    expect(deed).toHaveBeenCalledWith('founding-supporter', {
      template: "Became a founding supporter of Pantera's Box, during {{ show }}.",
      vars: { show: 'The Bobalu Show' },
    });
  });

  it('a gift that earns nothing writes no deed', async () => {
    const body = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/wren');
    const deed = vi.spyOn(body, 'recordChronicleOnce').mockResolvedValue();
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(body);
    await fromStream({ onAir: null });
    expect(deed).not.toHaveBeenCalled();
  });
});

describe("the Receiver-General's filing (W4, D14; ruling 12)", () => {
  let seat: Avatar;
  function asSeat<T>(fn: () => Promise<T>): Promise<T> {
    return ExecutionContextApi.runRoot(Stuff, 'test', fn, { acting: { actor: seat } }) as Promise<T>;
  }
  beforeEach(() => {
    seat = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/rg');
    vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (who) => who === seat);
    vi.spyOn(CompactApi, 'offices').mockResolvedValue([
      { getKey: () => 'receiver-general', getKeeps: () => ['fund'] },
      { getKey: () => 'prime-minister', getKeeps: () => ['make'] },
    ] as never);
  });

  it('reverses a line and its match; both stay; a second reversal is refused', async () => {
    await fromStream({ eventId: 'e1' });
    const answer = await asSeat(() => StandingApi.reverse('#0002', 'TW-REF-88231', 'refunded by Twitch'));
    expect(answer).toEqual({
      ok: true,
      lines: [
        "Reversed: −2.49 units from wren_tv's line #f-0002 of 2026-01-02 (Twitch reference TW-REF-88231).",
        'Both lines stay on the ledger.',
      ],
    });
    expect(saved.filter((l) => l.kind === 'reversal').map((l) => [l.cites, l.units, l.holder])).toEqual([
      [2, -249, 'twitch:111'],
      [3, -249, 'charter:match'],
    ]);
    expect(units('wren')).toBe(0);
    expect(units('bob')).toBe(1);
    // ⭐ Whoever it counted for is told, once; the founder's match is no gift of theirs.
    expect(vi.mocked(SocialApi.notice).mock.calls.slice(1)).toEqual([
      ['u1', { kind: '/platform/news/standing', reason: 'standing-reversed', facts: { units: '2.49', money: '$4.99' }, opens: { runs: 'standing' } }],
    ]);
    expect(await asSeat(() => StandingApi.reverse('2', 'x', 'again'))).toEqual({
      ok: false,
      reason: 'standing-already-reversed',
      facts: { line: '#f-0002', by: '#f-0005' },
    });
  });

  it('refuses a line that does not exist, and one that carries no standing', async () => {
    await fromStream({ onAir: null });
    expect(await asSeat(() => StandingApi.reverse('#1099', 'x', 'y'))).toMatchObject({ reason: 'standing-no-line', facts: { line: 1099 } });
    expect(await asSeat(() => StandingApi.reverse('#0002', 'x', 'y'))).toMatchObject({ reason: 'standing-not-reversible' });
  });

  it('anyone else is refused, for reversing and for listing', async () => {
    const other = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/ash');
    const asOther = <T>(fn: () => Promise<T>) => ExecutionContextApi.runRoot(Stuff, 'test', fn, { acting: { actor: other } }) as Promise<T>;
    expect(await asOther(() => StandingApi.reverse('#0002', 'x', 'y'))).toMatchObject({ reason: 'standing-reverse-not-seat' });
    expect(await asOther(() => StandingApi.lines('twitch:prime'))).toMatchObject({ reason: 'standing-lines-not-seat' });
  });

  it('lists the Prime subs Twitch holds, with the running total', async () => {
    await fromStream({ eventId: 'p1', money: { tier: '1000', prime: true } });
    await fromStream({ eventId: 'p2', money: { tier: '1000', prime: true } });
    const answer = await asSeat(() => StandingApi.lines('twitch:prime'));
    expect(answer.ok && answer.lines).toEqual([
      'Fund and Make lines under twitch:prime, newest first:',
      '#f-0003  2026-01-02  The Bobalu Show · Prime sub  Twitch paid $2.50 for it (Prime Gaming) · held by Twitch, counts for nobody · ×1 → 2.50 units',
      '#f-0002  2026-01-02  The Bobalu Show · Prime sub  Twitch paid $2.50 for it (Prime Gaming) · held by Twitch, counts for nobody · ×1 → 2.50 units',
      'Total: 5.00 units.',
    ]);
  });

  it("finds an unlinked giver by the name they gave under", async () => {
    vi.spyOn(AccountLink, 'find').mockResolvedValue([]);
    vi.spyOn(StandingLine, 'ofDisplay').mockImplementation(async (service, name) =>
      saved.filter((l) => l.source?.service === service && l.display?.toLowerCase() === name.toLowerCase()));
    await fromStream({ supporterId: '555', supporterDisplay: 'BlueHeron_TV' });
    const answer = await asSeat(() => StandingApi.lines('twitch:blueheron_tv'));
    expect(answer.ok && answer.lines[1]).toMatch(/^#f-0002 .* sub \(tier 1\)/);
    expect(await asSeat(() => StandingApi.lines('twitch:nobody'))).toMatchObject({ reason: 'standing-no-holder', facts: { who: 'twitch:nobody' } });
  });
});

describe('a merit award (ruling 16)', () => {
  let pm: Avatar;
  let wren: Avatar;
  const asPm = <T>(fn: () => Promise<T>) => ExecutionContextApi.runRoot(Stuff, 'test', fn, { acting: { actor: pm } }) as Promise<T>;
  beforeEach(() => {
    pm = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/pm');
    wren = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/wren');
    vi.spyOn(wren, 'getUser').mockReturnValue(userRow('u1'));
    vi.spyOn(PlayerApi, 'findAvatarByName').mockImplementation((n: string) => (n === 'wren' ? wren : undefined));
    vi.spyOn(CompactApi, 'offices').mockResolvedValue([
      { getKey: () => 'receiver-general', getKeeps: () => ['fund'] },
      { getKey: () => 'prime-minister', getKeeps: () => ['make'] },
    ] as never);
    vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (who, office) => office === 'prime-minister' && who === pm);
    vi.spyOn(CompactApi, 'seatWords').mockResolvedValue('the Prime Minister (Bob)');
    // The Standing Act's merit clause (B.3): pledged by the executive, under a ceiling.
    const merit = new AwardClause(
      { citation: 'standing-act/B.3', provision: 'B.3', title: 'The Standing Act', version: 'v1', text: '' },
      'merit', 'make', null, null, false, true, null, null, [], '/compact/executive', 2000,
    );
    vi.spyOn(LawCatalogue.prototype, 'awards').mockImplementation(async (trigger?: string) => (trigger === undefined || trigger === 'merit' ? [merit] : []));
  });

  it('the Prime Minister awards Make standing: pledged by the executive, minted at the week\'s close', async () => {
    const answer = await asPm(() => StandingApi.award('make', 'wren', '5', 'built the harbor survey'));
    // ⭐ Named as the office typed it — never the account's Compact character (an alt stays unlinked).
    expect(answer.ok && answer.lines[0]).toBe(`Awarded: 5.00 units of Make standing to ${wren.getPresentation()} (#m-0002) — built the harbor survey.`);
    expect(answer.ok && answer.lines[0]).not.toContain('Wren (');
    expect(saved[0]).toMatchObject({ stock: 'labor', kind: 'pledge', body: '/compact/executive', holder: '/platform/agent/Avatar/wren', units: 500 });
    // A pledge counts toward nobody until it mints (D13).
    expect(StandingApi.standingOf('/platform/agent/Avatar/wren', 'labor').scalar).toBe(0);
    const logic = StuffApi.singletonSync('/platform/idea/api/standing', () => new StandingLogic());
    // The week's close (W5): the current week, closed now — no play kept, so no draw.
    const opens = JSON.stringify({ day: 'saturday', hour: 10, zone: 'America/Los_Angeles' });
    vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) => (key === 'standing.week.opens' ? opens : undefined)) as never);
    vi.spyOn(StandingLine, 'find').mockImplementation((async (q: { kind?: string; week?: string }) =>
      saved.filter((l) => l.kind === q.kind && (q.week === undefined || l.week === q.week))) as never);
    vi.spyOn(LaborEvent, 'find').mockResolvedValue([]);
    vi.spyOn(LawCatalogue.prototype, 'parameter').mockResolvedValue(null);
    const week = new StandingWeek(opens).weekOf(Date.now())!.name;
    await ExecutionContextApi.runRoot(StandingApi, 'test', () => logic.closeWeek(week), { acting: { system: 'test' } });
    expect(saved[1]).toMatchObject({ stock: 'labor', kind: 'award', cites: 2, units: 500, reason: 'built the harbor survey' });
    expect(StandingApi.standingOf('/platform/agent/Avatar/wren', 'labor').scalar).toBe(5);
    expect(units('wren')).toBe(0);
  });

  it('Fund is never awarded; an office that does not keep Make is refused; a bad amount is refused', async () => {
    expect(await asPm(() => StandingApi.award('fund', 'wren', '5', 'x'))).toMatchObject({ reason: 'standing-fund-not-awarded' });
    expect(await asPm(() => StandingApi.award('sway', 'wren', '5', 'x'))).toMatchObject({ reason: 'standing-no-chamber' });
    expect(await asPm(() => StandingApi.award('make', 'wren', '-3', 'x'))).toMatchObject({ reason: 'standing-award-units' });
    expect(await asPm(() => StandingApi.award('make', 'nobody', '3', 'x'))).toMatchObject({ reason: 'standing-no-holder' });
    const other = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/ash');
    expect(await ExecutionContextApi.runRoot(Stuff, 'test', () => StandingApi.award('make', 'wren', '5', 'x'), { acting: { actor: other } }))
      .toMatchObject({ reason: 'standing-award-not-seat', facts: { chamber: 'make' } });
  });

  it('the Prime Minister reverses an award; the Receiver-General may not', async () => {
    await asPm(() => StandingApi.award('make', 'wren', '5', 'built the harbor survey'));
    const answer = await asPm(() => StandingApi.reverse('2', 'appeal-1', 'the survey was not hers'));
    expect(answer.ok).toBe(true);
    // Not yet minted: the pledge is released (D15).
    expect(saved.find((l) => l.kind === 'release')).toMatchObject({ stock: 'labor', cites: 2 });
  });

  it("only Fund has terms", async () => {
    expect(await asPm(() => StandingApi.post('make'))).toMatchObject({ reason: 'standing-no-terms', facts: { chamber: 'make' } });
  });
});

describe('the door', () => {
  it('is the stream logic’s alone', () => {
    expect(() => StandingApi.recordGift({} as FundGift)).toThrow(/denied/);
  });
});

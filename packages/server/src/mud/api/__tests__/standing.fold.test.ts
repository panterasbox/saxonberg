/**
 * One ledger for three chambers (standing plan W1, D21, D22): Make and Play
 * are lines of the standing ledger, folded with Fund's. Make and Play fade
 * at the Standing Act's half-life from each line's own instant; membership
 * (`fades: false`) and Fund never fade; a reversal cancels its line exactly;
 * each chamber bands on its own ladder; membership is paid once per account.
 *
 * ⭐ The acceptance: a fold replayed from the ledger equals the live fold.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StandingApi } from '../standing';
import type { StandingFact } from '../standing';
import { CompactApi } from '../compact';
import { DocumentApi } from '../document';
import { PersistApi } from '../persist';
import { StuffApi } from '../stuff';
import { AccessApi } from '../access';
import { AppApi } from '../app';
import { ExecutionContextApi } from '../execution-context';
import LedgerStandings from '../../platform/idea/standings/LedgerStandings';
import { StandingLogic } from '../../platform/idea/api/StandingLogic';
import LawCatalogue from '../../platform/idea/catalogue/LawCatalogue';
import { AwardClause } from '../../lib/governance/Law';
import StandingLine from '../../lib/standing/StandingLine';
import { User } from '../../lib/identity/User';
import { Stuff } from '../../lib/stuff/Stuff';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';

const WREN = '/platform/agent/Avatar/wren';
const DAY = 86_400_000;
const H = 14 * 86_400;
const PLAY = [
  ['dormant', 0], ['nascent', 1], ['emerging', 10], ['familiar', 15], ['regular', 25],
  ['established', 35], ['prominent', 55], ['pillar', 80], ['luminary', 100],
].map(([name, min]) => ({ name, min }));
const MAKE = [
  ['dormant', 0], ['nascent', 1], ['emerging', 30], ['familiar', 100], ['regular', 300],
  ['established', 1000], ['prominent', 3000], ['pillar', 10000], ['luminary', 30000],
].map(([name, min]) => ({ name, min }));

const MEMBERSHIP = new AwardClause(
  { citation: 'standing-act/B.4', provision: 'B.4', title: 'The Standing Act', version: 'v1', text: 'Membership: {amount} Play on an account\'s first arrival, once; it never fades.' },
  'first-arrival', 'play', 10, null, true, false, null, null, [], null, null,
);

let saved: StandingLine[];
let now: number;
let standings: LedgerStandings;

function asSystem<T>(fn: () => Promise<T> | T): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, 'test', async () => fn(), { acting: { system: 'test' } }) as Promise<T>;
}

/** The fact as `StandingApi` hands it to its logic (the arriving body's gate is the Api's). */
function fact(f: StandingFact): Promise<number> {
  const logic = StuffApi.singletonSync('/platform/idea/api/standing', () => new StandingLogic());
  return ExecutionContextApi.runRoot(StandingApi, 'test', () => logic.fact(f), { acting: { system: 'test' } }) as Promise<number>;
}

function write(fields: Partial<StandingLine> & Pick<StandingLine, 'kind'>): StandingLine {
  const n = saved.length + 1;
  const line = StandingLine.of({ n, day: '2026-12-21', at: now, ...fields } as never);
  saved.push(line);
  return line;
}

beforeEach(async () => {
  StuffApi.clearAll();
  saved = [];
  now = Date.UTC(2026, 11, 21, 12);
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  vi.spyOn(StandingLine, 'all').mockImplementation(async () => [...saved]);
  vi.spyOn(StandingLine, 'lastNumber').mockImplementation(async () => saved.reduce((m, l) => Math.max(m, l.n), 0));
  vi.spyOn(StandingLine.prototype, 'save').mockImplementation(async function (this: StandingLine) {
    saved.push(this);
  });
  vi.spyOn(StandingLine, 'ofHolders').mockImplementation(async (holders) =>
    saved.filter((l) => l.holder !== undefined && holders.includes(l.holder)).sort((a, b) => b.n - a.n));
  vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) => {
    if (key === 'standing.halfLifeSeconds') return String(H);
    if (key === 'standing.bands.play') return JSON.stringify(PLAY);
    if (key === 'standing.bands.make') return JSON.stringify(MAKE);
    return undefined;
  }) as never);
  vi.spyOn(LawCatalogue.prototype, 'awards').mockImplementation(async (trigger?: string) =>
    trigger === undefined || trigger === 'first-arrival' ? [MEMBERSHIP] : []);
  vi.spyOn(User, 'findById').mockResolvedValue(null);
  vi.spyOn(CompactApi, 'charterBeneficiary').mockResolvedValue(null);
  vi.spyOn(DocumentApi, 'read').mockResolvedValue(null);
  vi.spyOn(AccessApi, 'requireShown').mockImplementation(() => undefined);
  vi.spyOn(AccessApi, 'requireReader').mockImplementation(() => undefined);
  standings = makeStuffAtPath(() => new LedgerStandings(), '/platform/idea/standings/LedgerStandings');
  await asSystem(() => standings.warm());
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

const play = (): number => StandingApi.standingOf(WREN, 'consumer').scalar;
const make = (): number => StandingApi.standingOf(WREN, 'labor').scalar;

describe('the fold — one ledger for three chambers', () => {
  it('⭐ membership: 10 Play on first arrival, once per account, never fading', async () => {
    expect(await fact({ kind: 'first-arrival', subject: WREN, account: 'account:u1' })).toBe(1);
    expect(await fact({ kind: 'first-arrival', subject: WREN, account: 'account:u1' })).toBe(0);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ stock: 'consumer', kind: 'award', holder: WREN, units: 1000, rule: 'standing-act/B.4', fades: false });
    expect(play()).toBe(10);
    now += 365 * DAY;
    expect(play()).toBe(10);
    expect(StandingApi.standingOf(WREN, 'consumer').band.name).toBe('emerging');
  });

  it('a second character of the same account is not paid again — even as a new Compact character', async () => {
    await fact({ kind: 'first-arrival', subject: WREN, account: 'account:u1' });
    expect(await fact({ kind: 'first-arrival', subject: '/platform/agent/Avatar/alt', account: 'account:u1' })).toBe(0);
    // …and the paid set survives a refold.
    await asSystem(() => standings.warm());
    expect(await fact({ kind: 'first-arrival', subject: '/platform/agent/Avatar/alt', account: 'account:u1' })).toBe(0);
  });

  it('absent law pays nothing (D4)', async () => {
    vi.spyOn(LawCatalogue.prototype, 'awards').mockResolvedValue([]);
    expect(await fact({ kind: 'first-arrival', subject: WREN, account: 'account:u2' })).toBe(0);
    expect(saved).toHaveLength(0);
  });

  it('Make fades at the half-life from the line\'s own instant; a reversal cancels it exactly', async () => {
    write({ stock: 'labor', kind: 'award', holder: WREN, units: 40_000 });
    await asSystem(() => standings.warm());
    expect(make()).toBe(400);
    now += H * 1000;
    expect(make()).toBeCloseTo(200, 9);
    write({ stock: 'labor', kind: 'reversal', holder: WREN, cites: 1, units: -40_000 });
    await asSystem(() => standings.warm());
    expect(make()).toBeCloseTo(0, 9);
  });

  it('Fund never fades', async () => {
    write({ stock: 'capital', kind: 'award', holder: WREN, units: 500, era: 'alpha' });
    await asSystem(() => standings.warm());
    now += 10 * H * 1000;
    expect(StandingApi.standingOf(WREN, 'capital').scalar).toBe(5);
  });

  it('⭐ nine band words, each chamber on its own ladder', async () => {
    const words = new Set<string>();
    for (const band of PLAY) {
      StandingApi.stageStandingForTest(WREN, 'consumer', Number(band.min));
      words.add(StandingApi.standingOf(WREN, 'consumer').band.name);
    }
    StandingApi.stageStandingForTest(WREN, 'consumer', null);
    expect([...words].sort()).toEqual(PLAY.map((b) => b.name).sort());
    StandingApi.stageStandingForTest(WREN, 'labor', 100);
    expect(StandingApi.standingOf(WREN, 'labor').band.name).toBe('familiar'); // the head floor, on Make's ladder
    StandingApi.stageStandingForTest(WREN, 'labor', null);
  });

  it('⭐⭐ a fold replayed from the ledger equals the live fold', async () => {
    // Live: a membership fact, then lines written as days pass.
    await fact({ kind: 'first-arrival', subject: WREN, account: 'account:u1' });
    now += 3 * DAY;
    write({ stock: 'labor', kind: 'award', holder: WREN, units: 12_345, at: now });
    write({ stock: 'consumer', kind: 'award', holder: WREN, units: 200, at: now, rule: 'standing-act/B.2', act: 'first-walk:x' });
    await asSystem(() => standings.warm());
    now += 5 * DAY;
    write({ stock: 'labor', kind: 'reversal', holder: WREN, cites: 2, units: -12_345, at: now });
    write({ stock: 'labor', kind: 'award', holder: WREN, units: 777, at: now });
    // The live fold takes the last two as they land; then replay the whole ledger.
    await asSystem(() => standings.warm());
    now += 2 * DAY;
    const live = { play: play(), make: make(), fund: StandingApi.standingOf(WREN, 'capital').scalar };
    StuffApi.clearAll();
    standings = makeStuffAtPath(() => new LedgerStandings(), '/platform/idea/standings/LedgerStandings');
    await asSystem(() => standings.warm());
    const replayed = { play: play(), make: make(), fund: StandingApi.standingOf(WREN, 'capital').scalar };
    expect(replayed.play).toBeCloseTo(live.play, 9);
    expect(replayed.make).toBeCloseTo(live.make, 9);
    expect(replayed.fund).toBe(live.fund);
    expect(live.play).toBeCloseTo(10 + 2 * Math.pow(2, -7 / 14), 9);
    expect(live.make).toBeCloseTo(7.77 * Math.pow(2, -2 / 14), 9);
  });
});

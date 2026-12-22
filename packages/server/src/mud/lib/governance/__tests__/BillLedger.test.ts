/**
 * BillLedger — a bill's record read at one moment (floor D3, D11, D15, D16;
 * G7, G8, N1, N2): every stage transition as a pure function of versions,
 * events and the clock. A crossing that still carries at its window's end
 * certifies, one that does not is void and a later crossing opens a new
 * window; certification is final; a hold stops self-certification and a
 * release lets it run; two houses pass, one does not; a third house during
 * the Prime Minister's window changes nothing; a veto then a third house,
 * and a veto with three already certified; silence; both lapses.
 */

import { describe, it, expect } from 'vitest';
import { BillLedger, type BillEvent, type BillRecord, type FloorWindows } from '../BillLedger';
import { HouseCount, type HouseBallot, type HouseMember } from '../../vote/HouseCount';
import type { BodyShape } from '../Body';

const DAY = 86_400;
const WEEK = 7 * DAY;
const WINDOWS: FloorWindows = {
  secondLapseS: 14 * DAY,
  floorLapseS: 60 * DAY,
  certifyWindowS: 3 * DAY,
  vetoWindowS: WEEK,
};
/** A build period of zero: a position weighs its full standing at once, so a crossing is the moment of the cast. */
const RULE = { carryShare: 1 / 3, quorumShare: 1 / 3, buildPeriodS: 0 };
/** The Compact's shape (its body's declaration): three houses, two pass a bill. */
const COMPACT: BodyShape = { houses: ['capital', 'labor', 'consumer'], passes: 2, executive: true };
/** A guild's shape: one house of heads, one certification passes, no executive (bodies D131). */
const GUILD: BodyShape = { houses: ['members'], passes: 1, executive: false };
type Stock = string;

const T0 = 1_000_000;
const SECOND = T0 + DAY;

function bill(events: BillEvent[] = [], extra: Partial<BillRecord> = {}): BillRecord {
  return {
    n: 12,
    title: 'Consumer standing from tips',
    target: '/compact/law/standing-act',
    author: '/platform/agent/Avatar/ash',
    filedAtS: T0,
    versions: [{ version: 1, body: { title: 'x' }, author: '/platform/agent/Avatar/ash', filedAtS: T0 }],
    events,
    wipedWithAccounts: true,
    ...extra,
  };
}

const seconded: BillEvent = { kind: 'seconded', version: 1, by: '/platform/agent/Avatar/wren', atS: SECOND, vote: '/v/7' };

/** A house's count: one member holding `answer` since `sinceS` (or nobody). */
function count(answer: 1 | 2 | null, sinceS = SECOND): HouseCount {
  const roll: HouseMember[] = [{ subject: 'a', scalar: 100 }];
  const ballots: HouseBallot[] = answer === null ? [] : [{ subject: 'a', answer, sinceS }];
  return new HouseCount(ballots, roll, { ...RULE, atS: sinceS });
}

/** Every house's count: `carrying` houses supported since `sinceS`, the rest empty. */
function counts(carrying: Stock[], sinceS = SECOND): Map<Stock, HouseCount> {
  const out = new Map<Stock, HouseCount>();
  for (const h of COMPACT.houses) out.set(h, count(carrying.includes(h) ? 1 : null, sinceS));
  return out;
}

const kinds = (events: BillEvent[]): string[] =>
  events.map((e) => ('house' in e ? `${e.kind}:${e.house}` : 'how' in e ? `${e.kind}:${e.how}` : e.kind));

describe('stages without a count (D3)', () => {
  it('seeks a second, goes on the floor at its second, and lapses unseconded', () => {
    expect(new BillLedger(bill(), COMPACT).stateAt(T0 + 1, WINDOWS).stage).toBe('seeking-a-second');
    expect(new BillLedger(bill([seconded]), COMPACT).stateAt(SECOND, WINDOWS).stage).toBe('on-the-floor');
    const lapsed = new BillLedger(bill(), COMPACT).stateAt(T0 + 14 * DAY, WINDOWS);
    expect(lapsed.stage).toBe('lapsed');
    expect(lapsed.lapsed).toEqual({ atS: T0 + 14 * DAY, how: 'unseconded' });
    // The lapse is appended by `due`, with its true time.
    expect(new BillLedger(bill(), COMPACT).due(T0 + 20 * DAY, WINDOWS, null).events).toEqual([
      { kind: 'lapsed', atS: T0 + 14 * DAY, how: 'unseconded' },
    ]);
  });

  it('an event it does not know throws (P3)', () => {
    expect(() => new BillLedger(bill([{ kind: 'mystery' } as unknown as BillEvent]), COMPACT)).toThrow(/does not know/);
  });
});

describe('a crossing, its window, its certification (D15, N1)', () => {
  it('a crossing that still carries at the window\'s end certifies itself', () => {
    const due = new BillLedger(bill([seconded]), COMPACT).due(SECOND + 4 * DAY, WINDOWS, counts(['capital']));
    expect(kinds(due.events)).toEqual(['crossed:capital', 'certified:capital']);
    const cert = due.events[1]!;
    expect(cert).toMatchObject({ atS: SECOND + 3 * DAY, by: 'itself', support: 100, oppose: 0 });
  });

  it('inside the window it waits, and the next deadline is the window\'s end', () => {
    const due = new BillLedger(bill([seconded]), COMPACT).due(SECOND + DAY, WINDOWS, counts(['capital']));
    expect(kinds(due.events)).toEqual(['crossed:capital']);
    expect(due.nextS).toBe(SECOND + 3 * DAY);
    const after = new BillLedger(bill([seconded, ...due.events]), COMPACT);
    expect(after.houseAt('capital', WINDOWS.certifyWindowS)).toEqual({
      kind: 'waiting',
      crossedAtS: SECOND,
      deadlineS: SECOND + 3 * DAY,
    });
  });

  it('N1: a crossing that no longer carries at its end is void; a later crossing opens a new window', () => {
    const crossed: BillEvent = { kind: 'crossed', version: 1, house: 'capital', atS: SECOND };
    // The member now opposes: at the window's end it does not carry.
    const opposed = new Map<Stock, HouseCount>([['capital', count(2, SECOND + DAY)]]);
    const due = new BillLedger(bill([seconded, crossed]), COMPACT).due(SECOND + 4 * DAY, WINDOWS, opposed);
    expect(kinds(due.events)).toEqual(['voided:capital']);
    expect(due.events[0]!.atS).toBe(SECOND + 3 * DAY);
    // They support again: a new crossing, and a new window from it.
    const voided = due.events[0]!;
    const again = new Map<Stock, HouseCount>([['capital', count(1, SECOND + 5 * DAY)]]);
    const next = new BillLedger(bill([seconded, crossed, voided]), COMPACT).due(SECOND + 6 * DAY, WINDOWS, again);
    expect(kinds(next.events)).toEqual(['crossed:capital']);
    expect(next.events[0]!.atS).toBe(SECOND + 5 * DAY);
    expect(next.nextS).toBe(SECOND + 8 * DAY);
  });

  it('a certification is final — nothing is due for that house again', () => {
    const cert: BillEvent = { kind: 'certified', version: 1, house: 'capital', atS: SECOND, by: 'itself', support: 100, oppose: 0 };
    const opposed = new Map<Stock, HouseCount>([['capital', count(2)]]);
    const ledger = new BillLedger(bill([seconded, cert]), COMPACT);
    expect(ledger.due(SECOND + 30 * DAY, WINDOWS, opposed).events.filter((e) => 'house' in e)).toEqual([]);
    expect(ledger.houseAt('capital', WINDOWS.certifyWindowS).kind).toBe('certified');
  });

  it('a hold stops self-certification; a release past the window decides it at the release', () => {
    const crossed: BillEvent = { kind: 'crossed', version: 1, house: 'capital', atS: SECOND };
    const held: BillEvent = { kind: 'held', version: 1, house: 'capital', atS: SECOND + DAY, by: 'w', reason: 'a recusal' };
    const heldLedger = new BillLedger(bill([seconded, crossed, held]), COMPACT);
    expect(heldLedger.due(SECOND + 10 * DAY, WINDOWS, counts(['capital'])).events).toEqual([]);
    expect(heldLedger.houseAt('capital', WINDOWS.certifyWindowS)).toMatchObject({ kind: 'held', reason: 'a recusal' });
    const released: BillEvent = { kind: 'released', version: 1, house: 'capital', atS: SECOND + 10 * DAY, by: 'w' };
    const due = new BillLedger(bill([seconded, crossed, held, released]), COMPACT).due(SECOND + 10 * DAY, WINDOWS, counts(['capital']));
    expect(kinds(due.events)).toEqual(['certified:capital']);
    expect(due.events[0]!.atS).toBe(SECOND + 10 * DAY);
  });

  it('a release inside the window lets it run to the window\'s end', () => {
    const crossed: BillEvent = { kind: 'crossed', version: 1, house: 'capital', atS: SECOND };
    const held: BillEvent = { kind: 'held', version: 1, house: 'capital', atS: SECOND + DAY, by: 'w', reason: 'r' };
    const released: BillEvent = { kind: 'released', version: 1, house: 'capital', atS: SECOND + 2 * DAY, by: 'w' };
    const due = new BillLedger(bill([seconded, crossed, held, released]), COMPACT).due(SECOND + 2 * DAY, WINDOWS, counts(['capital']));
    expect(due.events).toEqual([]);
    expect(due.nextS).toBe(SECOND + 3 * DAY);
  });
});

describe('passage and the Prime Minister (D16, G7, N2)', () => {
  const cert = (house: Stock, atS: number): BillEvent => ({
    kind: 'certified',
    version: 1,
    house,
    atS,
    by: 'itself',
    support: 100,
    oppose: 0,
  });

  it('one house certified does not pass; two do, and the window opens', () => {
    expect(new BillLedger(bill([seconded, cert('capital', SECOND)]), COMPACT).stateAt(SECOND + DAY, WINDOWS).stage).toBe('on-the-floor');
    const two = new BillLedger(bill([seconded, cert('capital', SECOND), cert('consumer', SECOND + DAY)]), COMPACT);
    const state = two.stateAt(SECOND + DAY, WINDOWS);
    expect(state.stage).toBe('passed');
    expect(state.passedAtS).toBe(SECOND + DAY);
    expect(two.due(SECOND + 2 * DAY, WINDOWS, counts([])).nextS).toBe(SECOND + DAY + WEEK);
  });

  it('two houses crossing together pass the bill in one reading', () => {
    const due = new BillLedger(bill([seconded]), COMPACT).due(SECOND + 4 * DAY, WINDOWS, counts(['capital', 'consumer']));
    expect(kinds(due.events)).toEqual(['crossed:capital', 'crossed:consumer', 'certified:capital', 'certified:consumer']);
    expect(new BillLedger(bill([seconded, ...due.events]), COMPACT).stateAt(SECOND + 4 * DAY, WINDOWS).stage).toBe('passed');
  });

  it('silence enacts at the window\'s end', () => {
    const passed = [seconded, cert('capital', SECOND), cert('consumer', SECOND)];
    const due = new BillLedger(bill(passed), COMPACT).due(SECOND + 8 * DAY, WINDOWS, counts([]));
    expect(due.events).toEqual([{ kind: 'enacted', version: 1, atS: SECOND + WEEK, how: 'silence' }]);
    expect(new BillLedger(bill([...passed, ...due.events]), COMPACT).stateAt(SECOND + 8 * DAY, WINDOWS).stage).toBe('enacted-by-silence');
  });

  it('a third house during the window changes nothing — silence still enacts at the same moment', () => {
    const passed = [seconded, cert('capital', SECOND), cert('consumer', SECOND)];
    const due = new BillLedger(bill(passed), COMPACT).due(SECOND + 8 * DAY, WINDOWS, counts(['labor']));
    expect(kinds(due.events)).toEqual(['crossed:labor', 'certified:labor', 'enacted:silence']);
    expect(due.events.at(-1)!.atS).toBe(SECOND + WEEK);
  });

  it('a veto, then a third house: overridden at the third certification', () => {
    const vetoed: BillEvent = { kind: 'vetoed', version: 1, atS: SECOND + DAY, by: 'pm', reason: 'not yet' };
    const record = [seconded, cert('capital', SECOND), cert('consumer', SECOND), vetoed];
    expect(new BillLedger(bill(record), COMPACT).stateAt(SECOND + DAY, WINDOWS).stage).toBe('vetoed');
    // No silence after a veto, and no floor lapse for a bill that passed.
    expect(new BillLedger(bill(record), COMPACT).due(SECOND + 100 * DAY, WINDOWS, counts([])).events).toEqual([]);
    const due = new BillLedger(bill(record), COMPACT).due(SECOND + 10 * DAY, WINDOWS, counts(['labor'], SECOND + 2 * DAY));
    expect(kinds(due.events)).toEqual(['crossed:labor', 'certified:labor', 'enacted:overridden']);
    expect(due.events.at(-1)!.atS).toBe(SECOND + 5 * DAY);
  });

  it('N2: a veto with all three houses already certified is overridden at once', () => {
    const vetoed: BillEvent = { kind: 'vetoed', version: 1, atS: SECOND + DAY, by: 'pm', reason: 'r' };
    const record = [seconded, cert('capital', SECOND), cert('consumer', SECOND), cert('labor', SECOND), vetoed];
    const due = new BillLedger(bill(record), COMPACT).due(SECOND + DAY, WINDOWS, counts([]));
    expect(due.events).toEqual([{ kind: 'enacted', version: 1, atS: SECOND + DAY, how: 'overridden' }]);
    expect(new BillLedger(bill([...record, ...due.events]), COMPACT).stateAt(SECOND + DAY, WINDOWS).stage).toBe('overridden');
  });

  it('a signature ends it: nothing more is due', () => {
    const signed: BillEvent = { kind: 'enacted', version: 1, atS: SECOND + DAY, how: 'signed', by: 'pm' };
    const ledger = new BillLedger(bill([seconded, cert('capital', SECOND), cert('consumer', SECOND), signed]), COMPACT);
    expect(ledger.stateAt(SECOND + DAY, WINDOWS).stage).toBe('signed');
    expect(ledger.due(SECOND + 100 * DAY, WINDOWS, counts(['labor']))).toEqual({ events: [], nextS: null });
  });

  it('every version\'s vote is listed, for "ever took a position" (G8)', () => {
    const v2: BillEvent = { kind: 'seconded', version: 2, by: 'b', atS: SECOND + DAY, vote: '/v/9' };
    const ledger = new BillLedger(
      bill([seconded, v2], {
        versions: [
          { version: 1, body: {}, author: 'a', filedAtS: T0 },
          { version: 2, body: {}, author: 'a', filedAtS: T0 + 1 },
        ],
      }),
      COMPACT,
    );
    expect(ledger.votes()).toEqual(['/v/7', '/v/9']);
  });
});

describe('the floor lapse (D15)', () => {
  it('a bill that has not passed lapses at its first second plus the floor lapse', () => {
    const due = new BillLedger(bill([seconded]), COMPACT).due(SECOND + 61 * DAY, WINDOWS, counts([]));
    expect(due.events).toEqual([{ kind: 'lapsed', atS: SECOND + 60 * DAY, how: 'floor' }]);
    expect(new BillLedger(bill([seconded]), COMPACT).due(SECOND + DAY, WINDOWS, counts([])).nextS).toBe(SECOND + 60 * DAY);
  });

  it('a house crossing after the lapse is not recorded', () => {
    const late = new BillLedger(bill([seconded]), COMPACT).due(SECOND + 70 * DAY, WINDOWS, counts(['capital'], SECOND + 65 * DAY));
    expect(kinds(late.events)).toEqual(['lapsed:floor']);
  });
});

describe('told once (G12)', () => {
  it('a notice is told once, by what it tells', () => {
    const told: BillEvent = { kind: 'told', what: 'seconded:1', atS: SECOND };
    const ledger = new BillLedger(bill([seconded, told]), COMPACT);
    expect(ledger.told('seconded:1')).toBe(true);
    expect(ledger.told('lapsed')).toBe(false);
  });
});

describe('the roll read now never reaches back before the last reading (D74)', () => {
  it('a crossing is stamped no earlier than the last reading', () => {
    // Supported since the second; a standing granted after a reading at
    // SECOND + DAY makes the count carry — read the roll now and the
    // crossing would land at the second, before the grant.
    const lastReading = SECOND + DAY;
    const due = new BillLedger(bill([seconded]), COMPACT).due(SECOND + 2 * DAY, WINDOWS, counts(['capital']), lastReading);
    expect(kinds(due.events)).toEqual(['crossed:capital']);
    expect(due.events[0]!.atS).toBe(lastReading);
    expect(due.nextS).toBe(lastReading + WINDOWS.certifyWindowS);
  });

  it('with no reading to floor it, the crossing keeps its true time', () => {
    const due = new BillLedger(bill([seconded]), COMPACT).due(SECOND + 2 * DAY, WINDOWS, counts(['capital']));
    expect(due.events[0]!.atS).toBe(SECOND);
  });

  it('a floor before the true crossing moves nothing', () => {
    // Supported from SECOND + DAY: the true crossing is after the reading at SECOND.
    const due = new BillLedger(bill([seconded]), COMPACT).due(SECOND + 2 * DAY, WINDOWS, counts(['capital'], SECOND + DAY), SECOND);
    expect(due.events[0]!.atS).toBe(SECOND + DAY);
  });
});

describe('⭐ a body with no executive (bodies W10, D131)', () => {
  it("its passes-th certification enacts, at that certification's moment — no window, no veto", () => {
    const crossed: BillEvent = { kind: 'crossed', version: 1, house: 'members', atS: SECOND };
    const one = new Map<Stock, HouseCount>([['members', count(1)]]);
    const due = new BillLedger(bill([seconded, crossed]), GUILD).due(SECOND + 4 * DAY, WINDOWS, one);
    expect(kinds(due.events)).toEqual(['certified:members', 'enacted:passed']);
    expect(due.events[1]).toMatchObject({ atS: SECOND + 3 * DAY, how: 'passed' });
    expect(due.nextS).toBeNull();
    const state = new BillLedger(bill([seconded, crossed, ...due.events]), GUILD).stateAt(SECOND + 4 * DAY, WINDOWS);
    expect(state.stage).toBe('enacted-by-passing');
  });

  it('a certification by its seat enacts at once', () => {
    const cert: BillEvent = { kind: 'certified', version: 1, house: 'members', atS: SECOND + DAY, by: '/platform/agent/Avatar/wren', support: 100, oppose: 0 };
    const due = new BillLedger(bill([seconded, cert]), GUILD).due(SECOND + DAY, WINDOWS, new Map([['members', count(1)]]));
    expect(due.events).toEqual([{ kind: 'enacted', version: 1, atS: SECOND + DAY, how: 'passed' }]);
  });
});

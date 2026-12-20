/**
 * ElectionLedger — a house's election of its Speaker read at one moment
 * (floor D30; E1–E3): phases as a pure function of the record; standing
 * refused once nominations close; a ballot refused while they are open;
 * the closing count crossing, waiting its window and closing nominations
 * (N1's void too); the vote's close asking for its count; attestation
 * refused for anyone but the seated Clerk — the Prime Minister above all,
 * with the Clerk's seat vacant (the duty passes to nobody).
 */

import { describe, it, expect } from 'vitest';
import { ElectionLedger, type ElectionEvent, type ElectionRecord } from '../ElectionLedger';
import { HouseCount, type HouseBallot, type HouseMember } from '../../vote/HouseCount';

const DAY = 86_400;
const WINDOW = 3 * DAY;
const RULE = { carryShare: 1 / 3, quorumShare: 1 / 3, buildPeriodS: 0 };
const T0 = 1_000_000;
const WREN = '/platform/agent/Avatar/wren';
const ASH = '/platform/agent/Avatar/ash';

function election(events: ElectionEvent[]): ElectionRecord {
  return { house: 'capital', n: 1, events, wipedWithAccounts: true };
}

const stood: ElectionEvent[] = [
  { kind: 'stood', subject: WREN, statement: 'every count published', atS: T0 },
  { kind: 'stood', subject: ASH, statement: '…', atS: T0 + 1 },
];

/** The closing count: one member holding `answer` (1 close, 2 keep) since `sinceS`, or nobody. */
function closing(answer: 1 | 2 | null, sinceS = T0 + 10): HouseCount {
  const roll: HouseMember[] = [{ subject: 'a', scalar: 100 }];
  const ballots: HouseBallot[] = answer === null ? [] : [{ subject: 'a', answer, sinceS }];
  return new HouseCount(ballots, roll, { ...RULE, atS: sinceS });
}

const opened: ElectionEvent = { kind: 'closing-opened', vote: '/v/3', atS: T0 + 10 };

describe('phases (D30)', () => {
  it('nominations, then the vote, then the seat — a pure function of the events', () => {
    expect(new ElectionLedger(election(stood)).phase(WINDOW)).toMatchObject({
      kind: 'nominations',
      candidates: [{ subject: WREN }, { subject: ASH }],
      closing: null,
    });
    const voting = [...stood, opened, { kind: 'closed', atS: T0 + 100, support: 100, keep: 0 } as ElectionEvent, {
      kind: 'vote-opened', vote: '/v/4', atS: T0 + 100, closesAtS: T0 + 100 + 7 * DAY, candidates: [WREN, ASH],
    } as ElectionEvent];
    expect(new ElectionLedger(election(voting)).phase(WINDOW)).toMatchObject({ kind: 'voting', vote: '/v/4', runoff: false, closedAtS: T0 + 100 });
    const seated = [...voting, { kind: 'counted', vote: '/v/4', atS: T0 + 100 + 7 * DAY, winner: WREN, tied: [] } as ElectionEvent, {
      kind: 'seated', subject: WREN, atS: T0 + 100 + 7 * DAY, vote: '/v/4',
    } as ElectionEvent];
    expect(new ElectionLedger(election(seated)).phase(WINDOW)).toMatchObject({ kind: 'seated', subject: WREN, attested: null });
  });

  it('a withdrawal takes a candidate off; an event it does not know throws (P3)', () => {
    const ledger = new ElectionLedger(election([...stood, { kind: 'withdrew', subject: ASH, atS: T0 + 5 }]));
    expect(ledger.candidates().map((c) => c.subject)).toEqual([WREN]);
    expect(() => new ElectionLedger(election([{ kind: 'mystery' } as unknown as ElectionEvent]))).toThrow(/does not know/);
  });

  it('a tie runs off among the tied; a runoff nobody voted in reopens nominations, the candidates still standing', () => {
    const vote: ElectionEvent = { kind: 'vote-opened', vote: '/v/4', atS: T0 + 100, closesAtS: T0 + 200, candidates: [WREN, ASH] };
    const tie: ElectionEvent = { kind: 'counted', vote: '/v/4', atS: T0 + 200, winner: null, tied: [WREN, ASH] };
    const runoff: ElectionEvent = { kind: 'runoff-opened', vote: '/v/5', atS: T0 + 200, closesAtS: T0 + 300, candidates: [WREN, ASH] };
    const base = [...stood, opened, { kind: 'closed', atS: T0 + 100, support: 100, keep: 0 } as ElectionEvent, vote, tie, runoff];
    expect(new ElectionLedger(election(base)).phase(WINDOW)).toMatchObject({ kind: 'voting', vote: '/v/5', runoff: true });
    // Its close asks for the count.
    expect(new ElectionLedger(election(base)).due(T0 + 300, WINDOW, null).action).toEqual({ kind: 'count', vote: '/v/5', atS: T0 + 300 });
    const reopened = [
      ...base,
      { kind: 'counted', vote: '/v/5', atS: T0 + 300, winner: null, tied: [] } as ElectionEvent,
      { kind: 'reopened', atS: T0 + 300, why: 'empty-runoff' } as ElectionEvent,
    ];
    const phase = new ElectionLedger(election(reopened)).phase(WINDOW);
    expect(phase).toMatchObject({ kind: 'nominations', closing: null, reopened: { why: 'empty-runoff' } });
    expect(phase.kind === 'nominations' && phase.candidates.map((c) => c.subject)).toEqual([WREN, ASH]);
    // A fresh round: its closing vote is new.
    expect(new ElectionLedger(election(reopened)).closingVote()).toBeNull();
  });
});

describe('the closing count — a bill\'s (E1, D15, N1)', () => {
  it('crosses, waits its window, and closes nominations if it still carries — opening the vote then', () => {
    const due = new ElectionLedger(election([...stood, opened])).due(T0 + 10 + 4 * DAY, WINDOW, closing(1));
    expect(due.events.map((e) => e.kind)).toEqual(['crossed', 'closed']);
    expect(due.events[1]).toMatchObject({ atS: T0 + 10 + WINDOW, support: 100, keep: 0 });
    expect(due.action).toEqual({ kind: 'open-vote', atS: T0 + 10 + WINDOW, candidates: [WREN, ASH] });
  });

  it('inside its window it waits; the next deadline is the window\'s end', () => {
    const due = new ElectionLedger(election([...stood, opened])).due(T0 + 10 + DAY, WINDOW, closing(1));
    expect(due.events.map((e) => e.kind)).toEqual(['crossed']);
    expect(due.action).toBeNull();
    expect(due.nextS).toBe(T0 + 10 + WINDOW);
  });

  it('a crossing that no longer carries at its window\'s end is void (N1)', () => {
    const crossed: ElectionEvent = { kind: 'crossed', atS: T0 + 10 };
    // Keep now held, not close: it no longer carries.
    const due = new ElectionLedger(election([...stood, opened, crossed])).due(T0 + 10 + 4 * DAY, WINDOW, closing(2));
    expect(due.events).toEqual([{ kind: 'voided', atS: T0 + 10 + WINDOW }]);
    expect(due.action).toBeNull();
  });

  it('keep carries nothing; no position, nothing due', () => {
    expect(new ElectionLedger(election([...stood, opened])).due(T0 + 30 * DAY, WINDOW, closing(2)).events).toEqual([]);
    expect(new ElectionLedger(election(stood)).due(T0 + 30 * DAY, WINDOW, null)).toEqual({ events: [], action: null, nextS: null });
  });

  it('⭐ D74: no crossing before the last reading', () => {
    const due = new ElectionLedger(election([...stood, opened])).due(T0 + DAY, WINDOW, closing(1), T0 + 500);
    expect(due.events).toEqual([{ kind: 'crossed', atS: T0 + 500 }]);
  });
});

describe('the acts, refused by the record', () => {
  const voting: ElectionEvent[] = [
    ...stood,
    opened,
    { kind: 'closed', atS: T0 + 100, support: 100, keep: 0 },
    { kind: 'vote-opened', vote: '/v/4', atS: T0 + 100, closesAtS: T0 + 200, candidates: [WREN, ASH] },
  ];

  it('standing: refused once nominations close, with no statement, and twice', () => {
    expect(new ElectionLedger(election(voting)).standRefusal('/platform/agent/Avatar/bea', 'me')).toBe('floor-election-nominations-closed');
    expect(new ElectionLedger(election(stood)).standRefusal('/platform/agent/Avatar/bea', '  ')).toBe('floor-election-no-statement');
    expect(new ElectionLedger(election(stood)).standRefusal(WREN, 'again')).toBe('floor-election-already-stand');
    expect(new ElectionLedger(election(stood)).standRefusal('/platform/agent/Avatar/bea', 'me')).toBeNull();
  });

  it('withdrawing: only a candidate, only while nominations are open', () => {
    expect(new ElectionLedger(election(stood)).withdrawRefusal('/platform/agent/Avatar/bea')).toBe('floor-election-not-standing');
    expect(new ElectionLedger(election(voting)).withdrawRefusal(WREN)).toBe('floor-election-nominations-closed');
    expect(new ElectionLedger(election(stood)).withdrawRefusal(WREN)).toBeNull();
  });

  it('a ballot: refused while nominations are open, taken while the vote is', () => {
    expect(new ElectionLedger(election(stood)).ballotRefusal()).toBe('floor-election-vote-nominations-open');
    expect(new ElectionLedger(election(voting)).ballotRefusal()).toBeNull();
    expect(new ElectionLedger(election(voting)).closingRefusal()).toBe('floor-election-nominations-closed');
  });

  it('⭐ E3: attestation is the SEATED Clerk\'s alone — refused for the Prime Minister with the Clerk\'s seat vacant', () => {
    const seated: ElectionEvent[] = [
      ...voting,
      { kind: 'counted', vote: '/v/4', atS: T0 + 200, winner: WREN, tied: [] },
      { kind: 'seated', subject: WREN, atS: T0 + 200, vote: '/v/4' },
    ];
    const ledger = new ElectionLedger(election(seated));
    // The Clerk's seat vacant: nobody attests — not the Prime Minister,
    // whose office would carry an appointed seat's duties.
    expect(ledger.attestRefusal('pm', null)).toBe('floor-election-attest-not-clerk');
    expect(ledger.attestRefusal('pm', 'clerk')).toBe('floor-election-attest-not-clerk');
    expect(ledger.attestRefusal('clerk', 'clerk')).toBeNull();
    expect(new ElectionLedger(election(voting)).attestRefusal('clerk', 'clerk')).toBe('floor-election-attest-nothing');
    const attested = new ElectionLedger(election([...seated, { kind: 'attested', by: 'clerk', atS: T0 + 300 }]));
    expect(attested.attestRefusal('clerk', 'clerk')).toBe('floor-election-already-attested');
  });
});

/**
 * ⭐ Reconcile on read, made cheap.
 *
 * W7: reads queued behind one another share ONE walk of the floor — a
 * reconcile already queued and not yet started is joined.
 *
 * W8 (D101, D102): a walk reads each house's roll once; a read that finds
 * the floor settled — nothing written since the last walk, the game clock
 * short of the earliest moment anything falls due, the settings the same —
 * does not walk it again and reads no roll. A write, the clock reaching
 * that moment, a changed setting or a standing change (D108 — the
 * `StandingApi.revision` counter) makes the next read walk.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { FloorLogic } from '../FloorLogic';
import { StandingApi } from '../../../../api/standing';
import { VoteApi } from '../../../../api/vote';
import { SubscriptionApi } from '../../../../api/subscription';
import { makeStuff } from '../../../../lib/security/__tests__/test-setup';
import { Body } from '../../../../lib/governance/Body';

/** The Compact's body — three houses, each its stock's roll (bodies W9). */
const COMPACT = new Body('/compact/legislature', {
  name: 'legislature',
  calendarName: 'the Compact',
  houses: (['capital', 'labor', 'consumer'] as const).map((key) => ({
    key,
    name: `${key} house`,
    short: key,
    roll: { kind: 'stock' as const, stock: key },
    counts: 'votes-act/4.4',
    seat: { title: 'Speaker', name: null, office: `speaker-${key}-house` },
  })),
  passes: 2,
  rule: {},
  executive: { office: 'prime-minister', veto: true },
  attests: { office: 'clerk-of-the-courts' },
  laws: '/compact/law',
  crawl: true,
  resultsFeed: null,
});

/** The logic's private walk and write signal, reached through its prototype as the test's observation seam. */
interface Walk {
  reconcile(body: Body): Promise<void>;
  written(body: Body): void;
}

interface Rig {
  walk: Walk;
  bills: ReturnType<typeof vi.fn>;
  rolls: ReturnType<typeof vi.fn>;
  clock: { now: number; due: number | null; window: number };
}

function logic(): Rig {
  const proto = FloorLogic.prototype as unknown as Record<string, unknown>;
  const clock = { now: 1000, due: null as number | null, window: 3600 };
  const bills = vi.fn(async () => []);
  vi.spyOn(proto as never, 'body' as never).mockImplementation((async () => COMPACT) as never);
  vi.spyOn(proto as never, 'openBills' as never).mockImplementation(bills as never);
  vi.spyOn(proto as never, 'reconcileElection' as never).mockImplementation((async () => clock.due) as never);
  vi.spyOn(proto as never, 'windows' as never).mockImplementation((() => ({ certifyWindowS: clock.window })) as never);
  vi.spyOn(proto as never, 'rule' as never).mockImplementation((() => ({})) as never);
  vi.spyOn(proto as never, 'numberSetting' as never).mockImplementation((() => 1) as never);
  vi.spyOn(proto as never, 'nowS' as never).mockImplementation((() => clock.now) as never);
  vi.spyOn(proto as never, 'arm' as never).mockImplementation((() => {}) as never);
  // The methods are bound from law when a body is read; the body here is handed in.
  vi.spyOn(proto as never, 'rollRef' as never).mockImplementation(((_b: Body, h: { roll: { stock: string } }) => ({
    source: { kind: 'stock', stock: h.roll.stock },
    weighs: 'standing',
  })) as never);
  const rolls = vi.fn(async () => []);
  vi.spyOn(VoteApi, 'rollOf').mockImplementation(rolls as never);
  vi.spyOn(SubscriptionApi, 'poke').mockImplementation(() => {});
  const walk = makeStuff(() => new FloorLogic()) as unknown as Walk;
  return { walk, bills, rolls, clock };
}

const STAGED = '/platform/agent/Avatar/floor-revision';

afterEach(() => {
  vi.restoreAllMocks();
  StandingApi.stageStandingForTest(STAGED, 'capital', null);
});

describe('FloorLogic — one reconcile for the reads queued behind it (W7)', () => {
  it('three reads asked at once walk the floor once', async () => {
    const { walk, bills } = logic();
    await Promise.all([walk.reconcile(COMPACT), walk.reconcile(COMPACT), walk.reconcile(COMPACT)]);
    expect(bills).toHaveBeenCalledTimes(1);
  });

  it('a read asked once a walk has started waits for it, then finds the floor settled', async () => {
    const { walk, bills } = logic();
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    bills.mockImplementationOnce(async () => {
      await gate;
      return [];
    });
    const first = walk.reconcile(COMPACT);
    await vi.waitFor(() => expect(bills).toHaveBeenCalledTimes(1));
    const second = walk.reconcile(COMPACT);
    release();
    await Promise.all([first, second]);
    expect(bills).toHaveBeenCalledTimes(1);
  });
});

describe('FloorLogic — a settled floor is not walked again (W8, D101–D102)', () => {
  it('a walk reads each house\'s roll once', async () => {
    const { walk, rolls } = logic();
    await walk.reconcile(COMPACT);
    expect(rolls).toHaveBeenCalledTimes(3);
    expect(rolls.mock.calls.map((c) => (c[0] as { source: { stock: string } }).source.stock).sort()).toEqual(['capital', 'consumer', 'labor']);
  });

  it('a second read with nothing due walks nothing and reads no roll', async () => {
    const { walk, bills, rolls } = logic();
    await walk.reconcile(COMPACT);
    await walk.reconcile(COMPACT);
    expect(bills).toHaveBeenCalledTimes(1);
    expect(rolls).toHaveBeenCalledTimes(3);
  });

  it('a write makes the next read reconcile', async () => {
    const { walk, bills, rolls } = logic();
    await walk.reconcile(COMPACT);
    walk.written(COMPACT);
    await walk.reconcile(COMPACT);
    expect(bills).toHaveBeenCalledTimes(2);
    expect(rolls).toHaveBeenCalledTimes(6);
    // … and, nothing written since, the read after it does not.
    await walk.reconcile(COMPACT);
    expect(bills).toHaveBeenCalledTimes(2);
  });

  it('a read before the next deadline skips; one at it walks', async () => {
    const { walk, bills, clock } = logic();
    clock.due = 1500;
    await walk.reconcile(COMPACT);
    clock.now = 1499;
    await walk.reconcile(COMPACT);
    expect(bills).toHaveBeenCalledTimes(1);
    clock.now = 1500;
    await walk.reconcile(COMPACT);
    expect(bills).toHaveBeenCalledTimes(2);
  });

  it('a changed window makes the next read reconcile', async () => {
    const { walk, bills, clock } = logic();
    await walk.reconcile(COMPACT);
    clock.window = 7200;
    await walk.reconcile(COMPACT);
    expect(bills).toHaveBeenCalledTimes(2);
  });

  it('a walk something wrote during does not settle the floor', async () => {
    const { walk, bills } = logic();
    bills.mockImplementationOnce(async () => {
      walk.written(COMPACT);
      return [];
    });
    await walk.reconcile(COMPACT);
    await walk.reconcile(COMPACT);
    expect(bills).toHaveBeenCalledTimes(2);
  });

  it('⭐ a standing change makes the next read reconcile — and only the next (D108)', async () => {
    const { walk, bills, rolls } = logic();
    await walk.reconcile(COMPACT);
    StandingApi.stageStandingForTest(STAGED, 'capital', 40);
    await walk.reconcile(COMPACT);
    expect(bills).toHaveBeenCalledTimes(2);
    expect(rolls).toHaveBeenCalledTimes(6); // the rolls re-read with the new figure
    await walk.reconcile(COMPACT);
    expect(bills).toHaveBeenCalledTimes(2);
  });

  it('a walk a standing changed during does not settle the floor (D108)', async () => {
    const { walk, bills } = logic();
    bills.mockImplementationOnce(async () => {
      StandingApi.stageStandingForTest(STAGED, 'capital', 7);
      return [];
    });
    await walk.reconcile(COMPACT);
    await walk.reconcile(COMPACT);
    expect(bills).toHaveBeenCalledTimes(2);
  });
});

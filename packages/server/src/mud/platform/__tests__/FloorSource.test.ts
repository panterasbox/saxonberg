/**
 * ⭐ The floor's source (floor S16) — the Govern screen's one wire:
 *
 * - each scope's snapshot is `FloorApi`'s own read (the docket, one bill,
 *   the houses, the elections), never a count of the source's own;
 * - a poke re-reads ONCE per beat, however many pokes and screens, and
 *   pushes the scope's answer whole, under the scope's word, only when it
 *   changed;
 * - a bill the read refuses is refused at the open, and ends the
 *   subscription when it goes (the nightly wipe);
 * - a scope it does not answer is refused (it resolves to no read).
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../lib/stuff/Idea';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { StuffApi } from '../../api/stuff';
import { SubscriptionApi } from '../../api/subscription';
import { FloorApi, type FloorDocket, type BillView } from '../../api/floor';
import { Refusal } from '../../lib/errors';
import Interactive from '../idea/Interactive';
import FloorSource from '../idea/source/FloorSource';
import { SUBSCRIPTION_SOURCES, type FloorSnapshot } from '@saxonberg/types';

type Env = {
  type: string;
  subscriptionId: string;
  reason?: string;
  changes?: { op: string; key: string; fields?: FloorSnapshot }[];
};

class Body extends Idea {}

function session(sink: Env[]): Interactive {
  const body = makeStuff(() => new Body());
  const s = makeStuff(
    () => new Interactive(`sock-${Math.random()}`, 'sess', { _id: 'u' } as never),
  ) as unknown as Interactive;
  vi.spyOn(s, 'getHolder').mockReturnValue(body as never);
  vi.spyOn(s, 'sendEnvelope').mockImplementation((tpl: unknown) => {
    sink.push(tpl as Env);
  });
  return s;
}

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 5));

const docket = (n: number): FloorDocket => ({
  seeking: [{ n, title: 'Consumer standing from tips', author: 'Ash', filed: '2 Teliminus', seconder: null, houses: null, pmUntil: null }],
  floor: [],
  awaiting: [],
  recently: [],
});

const deltas = (sink: Env[]): Env[] => sink.filter((e) => e.type === 'subscription-delta');

describe('FloorSource — the Govern screen’s wire (floor S16)', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    makeStuffAtPath(() => new FloorSource(), SUBSCRIPTION_SOURCES.floor);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('the docket snapshot is FloorApi.docket; two pokes and two screens cost one read; a change goes whole under its scope', async () => {
    let n = 12;
    const read = vi.spyOn(FloorApi, 'docket').mockImplementation(async () => docket(n));
    const sinkA: Env[] = [];
    const sinkB: Env[] = [];
    const snap = (await session(sinkA).subscribe('a', SUBSCRIPTION_SOURCES.floor, { scope: 'docket' })) as FloorSnapshot;
    await session(sinkB).subscribe('b', SUBSCRIPTION_SOURCES.floor, { scope: 'docket' });
    expect(snap).toEqual({ scope: 'docket', docket: docket(12) });

    n = 14;
    read.mockClear();
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null);
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null);
    await tick();
    expect(read).toHaveBeenCalledTimes(1);
    for (const sink of [sinkA, sinkB]) {
      expect(deltas(sink)).toHaveLength(1);
      expect(deltas(sink)[0]!.changes).toEqual([{ op: 'replace', key: 'docket', fields: { scope: 'docket', docket: docket(14) } }]);
    }

    // Nothing changed: nothing is sent.
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null);
    await tick();
    expect(deltas(sinkA)).toHaveLength(1);
  });

  it('each scope is its own read: one bill, the houses (all or one), the elections (all or one)', async () => {
    const bill = { n: 12, title: 'Consumer standing from tips' } as BillView;
    vi.spyOn(FloorApi, 'bill').mockImplementation(async (which) => (which === '12' ? bill : new Refusal('floor-no-such-bill', { n: which })));
    vi.spyOn(FloorApi, 'chambers').mockResolvedValue([]);
    const one = vi.spyOn(FloorApi, 'chamber').mockResolvedValue({ house: 'Capital' } as never);
    vi.spyOn(FloorApi, 'elections').mockResolvedValue([]);
    vi.spyOn(FloorApi, 'election').mockResolvedValue(new Refusal('floor-no-such-house', { word: 'gentry' }));
    const sink: Env[] = [];
    const s = session(sink);
    expect(await s.subscribe('b', SUBSCRIPTION_SOURCES.floor, { scope: 'bill', bill: 12 })).toEqual({ scope: 'bill', bill });
    expect(await s.subscribe('c', SUBSCRIPTION_SOURCES.floor, { scope: 'chamber' })).toEqual({ scope: 'chamber', chambers: [] });
    expect(await s.subscribe('c1', SUBSCRIPTION_SOURCES.floor, { scope: 'chamber', house: 'capital' })).toEqual({
      scope: 'chamber',
      chambers: [{ house: 'Capital' }],
    });
    expect(one).toHaveBeenCalledWith('capital');
    expect(await s.subscribe('e', SUBSCRIPTION_SOURCES.floor, { scope: 'election' })).toEqual({ scope: 'election', elections: [] });

    // A read that refuses is a refused open, in the source's word.
    expect(await s.subscribe('x', SUBSCRIPTION_SOURCES.floor, { scope: 'bill', bill: 99 })).toBeNull();
    expect(await s.subscribe('y', SUBSCRIPTION_SOURCES.floor, { scope: 'election', house: 'gentry' })).toBeNull();
    // A scope it does not answer.
    expect(await s.subscribe('z', SUBSCRIPTION_SOURCES.floor, { scope: 'treasury' })).toBeNull();
    const errors = sink.filter((e) => e.type === 'subscription-error').map((e) => [e.subscriptionId, e.reason]);
    expect(errors).toEqual([
      ['x', 'resolve'],
      ['y', 'resolve'],
      ['z', 'resolve'],
    ]);
  });

  it('a bill that goes (the nightly wipe) ends its subscription in a word', async () => {
    let gone = false;
    vi.spyOn(FloorApi, 'bill').mockImplementation(async () =>
      gone ? new Refusal('floor-no-such-bill', { n: '12' }) : ({ n: 12 } as BillView),
    );
    const sink: Env[] = [];
    const s = session(sink);
    await s.subscribe('b', SUBSCRIPTION_SOURCES.floor, { scope: 'bill', bill: 12 });
    gone = true;
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null);
    await tick();
    expect(sink.filter((e) => e.type === 'subscription-error').map((e) => e.reason)).toEqual(['resolve']);
    expect(s.hasSubscription('b')).toBe(false);
  });

  it('a poke with nobody subscribed reads nothing', async () => {
    const read = vi.spyOn(FloorApi, 'docket');
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null);
    await tick();
    expect(read).not.toHaveBeenCalled();
  });
});

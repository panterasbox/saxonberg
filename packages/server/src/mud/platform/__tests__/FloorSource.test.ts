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
 * - a scope it does not answer is refused (it resolves to no read);
 * - ⭐ `mine` (W8b, owner 2026-12-11) is read by each subscription's OWN
 *   body as itself and pushed to that subscription alone: a floor poke
 *   re-reads every `mine`, a body's poke (its ballot) re-reads only that
 *   body's and no public scope; a session driving no citizen holds nothing;
 *   and neither `FloorApi.mine` nor `ownFloor` answers anybody else.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../lib/stuff/Idea';
import { Stuff } from '../../lib/stuff/Stuff';
import { CitizenMixin } from '../../lib/governance/Citizen';
import { ExecutionContextApi } from '../../api/execution-context';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { StuffApi } from '../../api/stuff';
import { SubscriptionApi } from '../../api/subscription';
import { FloorApi, type FloorDocket, type BillView } from '../../api/floor';
import { Refusal } from '../../lib/errors';
import Interactive from '../idea/Interactive';
import FloorSource from '../idea/source/FloorSource';
import { SUBSCRIPTION_SOURCES, type FloorMine, type FloorSnapshot } from '@saxonberg/types';

type Env = {
  type: string;
  subscriptionId: string;
  reason?: string;
  changes?: { op: string; key: string; fields?: FloorSnapshot }[];
};

class Body extends Idea {}

/** A citizen body, known by a word — what `FloorApi.mine` (stubbed) answers for whoever is acting. */
class Person extends CitizenMixin(Idea) {
  public who = '';
  public getWho(): string {
    return this.who;
  }
}

function person(who: string): Person {
  const p = makeStuffAtPath(() => new Person(), `/test/person/${who}`);
  p.who = who;
  return p;
}

function session(sink: Env[], holder?: Stuff): Interactive {
  const body = holder ?? makeStuff(() => new Body());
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
  executive: 'Prime Minister',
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

  it("⭐ `mine` is each viewer's own, read as their own body and pushed to them alone (W8b)", async () => {
    const held = new Map<string, FloorMine>([
      ['ash', { positions: [{ n: 12, side: 'support' }], ballots: [], seats: ['capital'], executive: false }],
      ['wren', { positions: [], ballots: [{ key: 'labor', names: ['Wren', 'Ash'] }], seats: [], executive: true }],
    ]);
    const asked: string[] = [];
    const mine = vi.spyOn(FloorApi, 'mine').mockImplementation(async () => {
      const actor = ExecutionContextApi.getActor();
      const who = actor instanceof Person ? actor.getWho() : '?';
      asked.push(who);
      return held.get(who)!;
    });
    const docketRead = vi.spyOn(FloorApi, 'docket').mockImplementation(async () => docket(12));
    const ash = person('ash');
    const wren = person('wren');
    const sinkA: Env[] = [];
    const sinkW: Env[] = [];
    const a = session(sinkA, ash);
    const w = session(sinkW, wren);
    expect(await a.subscribe('m', SUBSCRIPTION_SOURCES.floor, { scope: 'mine' })).toEqual({ scope: 'mine', mine: held.get('ash') });
    expect(await w.subscribe('m', SUBSCRIPTION_SOURCES.floor, { scope: 'mine' })).toEqual({ scope: 'mine', mine: held.get('wren') });
    await a.subscribe('d', SUBSCRIPTION_SOURCES.floor, { scope: 'docket' });
    expect(asked).toEqual(['ash', 'wren']);

    // Wren casts a ballot: only Wren's `mine` is read again, and no public scope.
    held.set('wren', { ...held.get('wren')!, ballots: [{ key: 'labor', names: ['Ash'] }] });
    asked.length = 0;
    docketRead.mockClear();
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, wren);
    await tick();
    expect(asked).toEqual(['wren']);
    expect(docketRead).not.toHaveBeenCalled();
    expect(deltas(sinkA)).toHaveLength(0);
    expect(deltas(sinkW)).toHaveLength(1);
    expect(deltas(sinkW)[0]!.changes).toEqual([{ op: 'replace', key: 'mine', fields: { scope: 'mine', mine: held.get('wren') } }]);

    // A floor write: every `mine` is read again, each as its own body; unchanged ones send nothing.
    held.set('ash', { ...held.get('ash')!, positions: [{ n: 12, side: 'oppose' }] });
    asked.length = 0;
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null);
    await tick();
    expect(asked.sort()).toEqual(['ash', 'wren']);
    const pushedToAsh = deltas(sinkA).flatMap((e) => e.changes ?? []).filter((c) => c.key === 'mine');
    expect(pushedToAsh).toEqual([{ op: 'replace', key: 'mine', fields: { scope: 'mine', mine: held.get('ash') } }]);
    expect(deltas(sinkW)).toHaveLength(1);
    // ⭐ Nothing of one viewer's ever reaches the other's session.
    expect(JSON.stringify(sinkA)).not.toContain('Labor');
    expect(JSON.stringify(sinkW)).not.toContain('"Capital"');
    expect(mine).toHaveBeenCalled();
  });

  it('a session driving no citizen holds nothing of its own', async () => {
    const mine = vi.spyOn(FloorApi, 'mine');
    const sink: Env[] = [];
    expect(await session(sink).subscribe('m', SUBSCRIPTION_SOURCES.floor, { scope: 'mine' })).toEqual({
      scope: 'mine',
      mine: { positions: [], ballots: [], seats: [], executive: false },
    });
    expect(mine).not.toHaveBeenCalled();
  });

  it("⭐ nobody else reads a body's own part: `ownFloor` is the source's alone, `FloorApi.mine` the acting citizen's alone", async () => {
    const ash = person('ash');
    const wren = person('wren');
    await expect((async () => ash.ownFloor())()).rejects.toThrow(/denied/i);
    // Wren's code, Ash acting: refused — a body reads only itself.
    await expect(
      (async () => ExecutionContextApi.runRoot(wren, 'test', () => FloorApi.mine(), { acting: { actor: ash } }))(),
    ).rejects.toThrow(/denied/i);
    // ⭐ Ash's own code, Ash acting: admitted — the read itself then asks for a player's body.
    await expect(
      (async () => ExecutionContextApi.runRoot(ash, 'test', () => FloorApi.mine(), { acting: { actor: ash } }))(),
    ).rejects.toThrow(/floor-not-compact/);
    // Code that is no citizen's: refused.
    await expect((async () => FloorApi.mine())()).rejects.toThrow(/denied/i);
  });

  it('a poke with nobody subscribed reads nothing', async () => {
    const read = vi.spyOn(FloorApi, 'docket');
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null);
    await tick();
    expect(read).not.toHaveBeenCalled();
  });
});

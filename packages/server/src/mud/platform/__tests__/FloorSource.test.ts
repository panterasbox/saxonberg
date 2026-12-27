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
 *   and neither `FloorApi.mine` nor `ownFloor` answers anybody else;
 * - ⭐⭐ a scope naming a body (`in`, bodies D141, D178) is read per viewer,
 *   as each subscription's own body: a reader and a non-reader of a private
 *   body subscribed to one scope in ONE flush each get their own answer —
 *   never one read shared — and a write to one body re-reads only the
 *   scopes that body's poke reaches;
 * - ⭐ `bodies` (bodies D157) is each viewer's own too: a member of the
 *   guild and somebody off its roll subscribed in one flush each get their
 *   own list, read as themselves, re-read at any body's write.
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
import { SUBSCRIPTION_SOURCES, type FloorBody, type FloorMine, type FloorSnapshot } from '@saxonberg/types';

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
  seeking: [{ n, title: 'Consumer standing from tips', author: 'Ash', filed: { at: 1_800_000_000_000, words: 'Fri Jan 15, 12:00 AM' }, seconder: null, houses: null, pmUntil: null }],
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
    expect(one).toHaveBeenCalledWith('capital', undefined);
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
    await expect((async () => ash.ownFloor(async () => 'read'))()).rejects.toThrow(/denied/i);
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
    // ⭐ Through the source, the body's own read passes `mine`'s gate (the body is
    // the caller, acting as itself) — and the read then asks for a player's body.
    const sink: Env[] = [];
    expect(await session(sink, ash).subscribe('m', SUBSCRIPTION_SOURCES.floor, { scope: 'mine', in: 'assembly' })).toBeNull();
    expect(sink.map((e) => [e.type, e.reason, (e as { detail?: string }).detail])).toEqual([
      ['subscription-error', 'resolve', 'refused: floor-not-compact'],
    ]);
  });

  it("⭐⭐ D178: a body's scope is read per viewer — a reader and a non-reader in one flush, never sharing a read", async () => {
    const PRIVATE = '/world/testbed/assembly';
    const readers = new Set(['wren']);
    const asked: Array<[string, string | undefined]> = [];
    let n = 1;
    vi.spyOn(FloorApi, 'docket').mockImplementation(async (inBody?: string) => {
      const actor = ExecutionContextApi.getActor();
      const who = actor instanceof Person ? actor.getWho() : '-';
      asked.push([who, inBody]);
      // The logic's own read gate, as the acting body asks it: a private body's books are its readers' alone.
      if (inBody !== undefined && !readers.has(who)) return new Refusal('document-read-denied', { path: PRIVATE });
      return docket(n);
    });
    const wren = person('wren');
    const ash = person('ash');
    const sinkW: Env[] = [];
    const sinkA: Env[] = [];
    const w = session(sinkW, wren);
    const a = session(sinkA, ash);
    expect(await w.subscribe('d', SUBSCRIPTION_SOURCES.floor, { scope: 'docket', in: 'assembly' })).toEqual({ scope: 'docket', docket: docket(1) });
    // Ash may not read it: refused at the open, as the read refuses.
    expect(await a.subscribe('d', SUBSCRIPTION_SOURCES.floor, { scope: 'docket', in: 'assembly' })).toBeNull();
    // Ash watches the Compact's docket (no `in`): shared, read with no viewer.
    await a.subscribe('c', SUBSCRIPTION_SOURCES.floor, { scope: 'docket' });
    expect(asked).toEqual([
      ['wren', 'assembly'],
      ['ash', 'assembly'],
      ['-', undefined],
    ]);

    // Ash becomes a reader and subscribes; one write to the body: ONE flush,
    // each viewer's own read, as themselves — two reads, not one shared.
    readers.add('ash');
    await a.subscribe('d2', SUBSCRIPTION_SOURCES.floor, { scope: 'docket', in: 'assembly' });
    readers.delete('ash');
    n = 2;
    asked.length = 0;
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null, { body: PRIVATE, isDefault: false });
    await tick();
    expect(asked.sort()).toEqual([
      ['ash', 'assembly'],
      ['wren', 'assembly'],
    ]);
    // The reader gets the books; the one who no longer reads loses the subscription in a word — and never the books.
    expect(deltas(sinkW).flatMap((e) => e.changes ?? [])).toEqual([{ op: 'replace', key: 'docket', fields: { scope: 'docket', docket: docket(2) } }]);
    expect(deltas(sinkA)).toHaveLength(0);
    expect(a.hasSubscription('d2')).toBe(false);
    // The Compact's docket was not this body's write: not re-read.
    expect(a.hasSubscription('c')).toBe(true);

    // A Compact write reaches the Compact's scope alone.
    asked.length = 0;
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null, { body: '/compact/legislature', isDefault: true });
    await tick();
    expect(asked).toEqual([['-', undefined]]);
  });

  it("⭐ D157: `bodies` is each viewer's own — a member of the guild and a non-member in one flush", async () => {
    const COMPACT: FloorBody = { path: '/compact/legislature', name: 'legislature', isDefault: true };
    const GUILD: FloorBody = { path: '/guild/moderators', name: "Moderators' Guild", isDefault: false };
    const members = new Set(['wren']);
    const asked: string[] = [];
    vi.spyOn(FloorApi, 'myBodies').mockImplementation(async () => {
      const actor = ExecutionContextApi.getActor();
      const who = actor instanceof Person ? actor.getWho() : '?';
      asked.push(who);
      return members.has(who) ? [COMPACT, GUILD] : [COMPACT];
    });
    const wren = person('wren');
    const ash = person('ash');
    const sinkW: Env[] = [];
    const sinkA: Env[] = [];
    const w = session(sinkW, wren);
    const a = session(sinkA, ash);
    expect(await w.subscribe('b', SUBSCRIPTION_SOURCES.floor, { scope: 'bodies' })).toEqual({ scope: 'bodies', bodies: [COMPACT, GUILD] });
    expect(await a.subscribe('b', SUBSCRIPTION_SOURCES.floor, { scope: 'bodies' })).toEqual({ scope: 'bodies', bodies: [COMPACT] });

    // Ash is admitted; a write to the guild: ONE flush, each viewer's own read, as themselves.
    members.add('ash');
    asked.length = 0;
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null, { body: GUILD.path, isDefault: false });
    await tick();
    expect(asked.sort()).toEqual(['ash', 'wren']);
    expect(deltas(sinkA).flatMap((e) => e.changes ?? [])).toEqual([
      { op: 'replace', key: 'bodies', fields: { scope: 'bodies', bodies: [COMPACT, GUILD] } },
    ]);
    // Wren's list did not change: nothing sent.
    expect(deltas(sinkW)).toHaveLength(0);

    // A Compact write re-reads it too; a poke of Wren's own body re-reads Wren's alone.
    asked.length = 0;
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null, { body: COMPACT.path, isDefault: true });
    await tick();
    expect(asked.sort()).toEqual(['ash', 'wren']);
    asked.length = 0;
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, wren);
    await tick();
    expect(asked).toEqual(['wren']);
    // ⭐ Nothing of the member's list reached the non-member while they were off the roll.
    expect(JSON.stringify(sinkA.slice(0, 1))).not.toContain('Moderators');
  });

  it('a session driving no citizen is on no body\'s roll', async () => {
    const read = vi.spyOn(FloorApi, 'myBodies');
    expect(await session([]).subscribe('b', SUBSCRIPTION_SOURCES.floor, { scope: 'bodies' })).toEqual({ scope: 'bodies', bodies: [] });
    expect(read).not.toHaveBeenCalled();
  });

  it("⭐ `FloorApi.myBodies` is the acting citizen's alone", async () => {
    const ash = person('ash');
    const wren = person('wren');
    await expect(
      (async () => ExecutionContextApi.runRoot(wren, 'test', () => FloorApi.myBodies(), { acting: { actor: ash } }))(),
    ).rejects.toThrow(/denied/i);
    await expect((async () => FloorApi.myBodies())()).rejects.toThrow(/denied/i);
  });

  it('a poke with nobody subscribed reads nothing', async () => {
    const read = vi.spyOn(FloorApi, 'docket');
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null);
    await tick();
    expect(read).not.toHaveBeenCalled();
  });
});

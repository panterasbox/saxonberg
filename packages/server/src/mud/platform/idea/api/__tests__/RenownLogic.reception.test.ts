/**
 * ⭐ Reception, audience-shaped (audience-writes W1, D1–D5): an utterance's
 * receptions are written in ONE `saveMany`, each listener counts once per
 * game day, a failure un-admits rather than swallowing a day, the window is
 * pruned in the pass's tick and rebuilt from the log at boot.
 *
 * Harness: the RenownLogic.test.ts shape (a transient EventRegistry, an
 * in-memory collection), with a `find` that answers `$gt` — the warm's query.
 */

import "../../../../../test-bootstrap";
import { spySaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { RenownApi } from '../../../../api/renown';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { EventApi } from '../../../../api/event';
import EventRegistry from '../../registry/EventRegistry';
import { StuffApi } from '../../../../api/stuff';
import { ProxyApi } from '../../../../api/proxy';
import RenownStandings from '../../standings/RenownStandings';
import { makeStuffAtPath, asSystem } from '../../../../lib/security/__tests__/test-setup';
import { Stuff } from '../../../../lib/stuff/Stuff';
import { ReactionApi } from '../../../../api/reaction';
import { MixinApi } from '../../../../api/mixin';
import { PlayerApi } from '../../../../api/player';
import { PartyApi } from '../../../../api/party';
import { ReactionFiredEvent } from '../../../../lib/events/ReactionFiredEvent';
import { WorldClockApi } from '../../../../api/worldclock';
import { ScheduleApi } from '../../../../api/schedule';
import type { ScheduleHandle } from '../../../../api/schedule';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { CommReceivedEvent } from '../../../../lib/events/CommReceivedEvent';
import type { RenownLogic } from '../RenownLogic';

const SPEAKER = '/platform/agent/Avatar/speaker';
const L1 = '/platform/agent/Avatar/L1';
const L2 = '/platform/agent/Avatar/L2';
const DAY = 86_400;

let store: Map<string, Record<string, unknown>>;
let idCounter = 0;
/** The injected REAL clock (ms); game time derives from it at the clock's rate. */
let realMs = 100_000_000;
let tick: (() => void) | null = null;

/** Equality, plus the `$gt` the warm asks with. */
function matches(d: Record<string, unknown>, query: Record<string, unknown>): boolean {
  return Object.entries(query).every(([k, v]) => {
    if (v !== null && typeof v === 'object' && '$gt' in (v as object)) {
      return (d[k] as number) > ((v as { $gt: number }).$gt);
    }
    return d[k] === v;
  });
}

/** Game seconds now. */
const gameNow = (): number => WorldClockApi.getNow().rawValue();

/** Move the game clock forward by `s` game seconds (through the real clock, at its rate). */
function advanceGame(s: number): void {
  const g0 = gameNow();
  realMs += 1000;
  const perRealSecond = gameNow() - g0;
  realMs += (s * 1000) / perRealSecond - 1000;
}

async function makeRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

async function flush(): Promise<void> {
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
}

function received(perceiverId: string, commandId: string): void {
  EventApi.fire(new CommReceivedEvent({ perceiverId, commandId }));
}

/** One utterance heard by `listeners`, delivered in one synchronous loop (as a Scene does). */
function utterance(commandId: string, ...listeners: string[]): void {
  for (const l of listeners) received(l, commandId);
}

async function bootRenown(): Promise<void> {
  const s =
    StuffApi.findByTemplatePath<RenownStandings>('/platform/idea/standings/RenownStandings') ??
    makeStuffAtPath(() => new RenownStandings(), '/platform/idea/standings/RenownStandings');
  await s.warm();
}

/** The window's own map — raw state, read through the observation seam on purpose. */
function window(): Map<string, number> {
  const logic = StuffApi.findByTemplatePath<RenownLogic>('/platform/idea/api/renown')!;
  return (logic as never as Record<symbol, { receptionSeen: Map<string, number> }>)[ProxyApi.RAW_TARGET]!.receptionSeen;
}

const receptions = (): Promise<unknown[]> => asSystem(() => RenownApi.eventsFor(SPEAKER));
const batchesTo = (pm: PersistenceManager): number[] =>
  vi.mocked(pm.saveMany).mock.calls.filter(([c]) => c === 'renown_events').map(([, w]) => w.length);

beforeEach(async () => {
  store = new Map();
  idCounter = 0;
  realMs = 100_000_000;
  tick = null;
  StuffApi.clearAll();
  EventApi._clearAllForTesting();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (_col: string, query: Record<string, unknown>) => [...store.values()].filter((d) => matches(d, query)) as never,
  );
  vi.spyOn(pm, 'save').mockImplementation(async (_col: string, doc: Record<string, unknown>) => {
    const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
    store.set(id, { ...doc, _id: id });
    return id;
  });
  spySaveMany(pm);
  WorldClockApi._setNowProviderForTesting(() => realMs);
  vi.spyOn(ScheduleApi, 'recurring').mockImplementation((_ms, fn) => {
    tick = fn as () => void;
    return { id: 'test-handle' } as unknown as ScheduleHandle;
  });
  vi.spyOn(ReactionApi, 'actInfo').mockImplementation((commandId) =>
    commandId.startsWith('c') ? { subjectId: SPEAKER, scope: 'channel:study-group' } : null,
  );
  await makeRegistry();
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
});

describe('reception — once per utterance, once per listener per game day (audience-writes W1)', () => {
  it('five lines to two listeners write two rows, in ONE saveMany', async () => {
    await bootRenown();
    const pm = PersistenceManager.get();
    for (let i = 1; i <= 5; i++) {
      utterance(`c${i}`, L1, L2);
      await flush();
      advanceGame(60);
    }
    const rows = (await receptions()) as Array<{ source: string; kind: string }>;
    expect(rows.map((r) => r.source).sort()).toEqual([L1, L2]);
    expect(batchesTo(pm)).toEqual([2]);
  });

  it('a line a game day later counts again, once per listener', async () => {
    await bootRenown();
    utterance('c1', L1, L2);
    await flush();
    advanceGame(DAY - 10);
    utterance('c2', L1, L2);
    await flush();
    expect(await receptions()).toHaveLength(2);
    advanceGame(20);
    utterance('c3', L1, L2);
    await flush();
    expect(await receptions()).toHaveLength(4);
  });

  it('⭐ being heard in a circle does not hold the pair out of the field\'s count: those rows go with the circle', async () => {
    await bootRenown();
    ExecutionContextApi.runRoot(null, 'in a circle', () => utterance('c1', L1), { acting: { system: 'test' }, circleScope: '/home/somebody' });
    await flush();
    utterance('c2', L1);
    await flush();
    expect(await receptions()).toHaveLength(2);
  });

  it('a batch whose write throws un-admits every listener in it', async () => {
    await bootRenown();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const pm = PersistenceManager.get();
    vi.mocked(pm.saveMany).mockRejectedValueOnce(new Error('write failed'));
    utterance('c1', L1, L2);
    await flush();
    expect(await receptions()).toHaveLength(0);
    expect(window().size).toBe(0);
    expect(err).toHaveBeenCalled();
    utterance('c2', L1, L2);
    await flush();
    expect(await receptions()).toHaveLength(2);
  });

  it('a database gone between admission and the write un-admits the batch (never silently)', async () => {
    await bootRenown();
    const pm = PersistenceManager.get();
    // Admission sees a database; the closing write does not.
    vi.mocked(pm.isConnected).mockReturnValueOnce(true).mockReturnValueOnce(false);
    utterance('c1', L1);
    await flush();
    expect(await receptions()).toHaveLength(0);
    expect(window().has(`${SPEAKER}|${L1}`)).toBe(false);
    utterance('c2', L1);
    await flush();
    expect(await receptions()).toHaveLength(1);
  });

  it("the pass's tick prunes exactly the pairs a full window old", async () => {
    await bootRenown();
    utterance('c1', L1);
    await flush();
    advanceGame(DAY / 2);
    utterance('c2', L2);
    await flush();
    advanceGame(DAY / 2 + 10);
    expect(tick, 'the recompute schedule armed').not.toBeNull();
    tick!();
    expect([...window().keys()]).toEqual([`${SPEAKER}|${L2}`]);
  });

  it('a restart rebuilds the window from the log, ignoring seeded rows', async () => {
    const now = gameNow();
    store.set('heard', { _id: 'heard', subject: SPEAKER, source: L1, kind: 'reception', signal: { commandId: 'old' }, at: now - 3600, groups: [], locality: null });
    store.set('stale', { _id: 'stale', subject: SPEAKER, source: L2, kind: 'reception', signal: { commandId: 'older' }, at: now - DAY - 1, groups: [], locality: null });
    store.set('seed', { _id: 'seed', subject: SPEAKER, source: '/test/somewhere', kind: 'reception', signal: { seeded: true }, at: now - 10, groups: [], locality: '/test/somewhere' });
    await bootRenown();
    expect([...window().entries()]).toEqual([[`${SPEAKER}|${L1}`, now - 3600]]);
    utterance('c1', L1, L2);
    await flush();
    // L1 heard the speaker an hour ago, before the restart: only L2 counts.
    const fresh = ((await receptions()) as Array<{ _id?: string; source: string }>).filter((r) => !['heard', 'stale', 'seed'].includes(r._id ?? ''));
    expect(fresh.map((r) => r.source)).toEqual([L2]);
  });

  it('RenownApi.append of one row still writes it (a batch of one)', async () => {
    await bootRenown();
    await RenownApi.append({ subject: SPEAKER, source: L1, kind: 'reaction', signal: { emote: 'applaud' } });
    expect(await receptions()).toHaveLength(1);
  });
});

/**
 * W2 (D6): the group scope, read from memory. Bodies are stubs behind
 * `StuffApi.findById`, and the mixin predicates answer for them — the
 * test is about which memberships `resolveGroups` reads, not about
 * Contacts or Party themselves (their own suites own those).
 */
describe('reception — the group scope from memory (audience-writes W2)', () => {
  interface Body {
    stuffId: string;
    identity: string;
    playerId?: string;
    groups?: Array<{ ref: string; name: string; memberIds: string[] }>;
    party?: string;
    boom?: boolean;
  }
  const bodies = new Map<string, Body>();
  const parties = new Map<string, Set<string>>();

  function body(b: Body): Body {
    bodies.set(b.stuffId, b);
    return b;
  }
  const proxy = (b: Body): Record<string, unknown> => ({
    stuffId: b.stuffId,
    getIdentityPath: () => b.identity,
    getPlayerId: () => b.playerId,
    residentGroups: () => b.groups ?? [],
    partyMemberId: () => b.playerId ?? b.identity,
    getActivePartyPath: () => b.party ?? '',
    __body: b,
  });
  const of = (o: unknown): Body => (o as { __body: Body }).__body;

  beforeEach(() => {
    bodies.clear();
    parties.clear();
    vi.spyOn(StuffApi, 'findById').mockImplementation(((id: string) => {
      const b = bodies.get(id);
      return b ? proxy(b) : undefined;
    }) as never);
    vi.spyOn(MixinApi, 'isContacts').mockImplementation(((o: unknown) => {
      if (of(o).boom) throw new Error('memberships unreadable');
      return of(o).groups !== undefined;
    }) as never);
    vi.spyOn(MixinApi, 'isPartyMember').mockImplementation(((o: unknown) => of(o).party !== undefined) as never);
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((o: unknown) => of(o).playerId !== undefined) as never);
    vi.spyOn(PartyApi, 'partyAt').mockImplementation(((path: string) =>
      path ? { isMember: (id: string) => parties.get(path)?.has(id) ?? false, partyRef: () => `party:${path}` } : null) as never);
    vi.mocked(ReactionApi.actInfo).mockImplementation((commandId) =>
      commandId.startsWith('c') ? { subjectId: 's-speaker', scope: 'location:nowhere' } : null,
    );
  });

  const SPK = '/platform/agent/Avatar/p-spk';
  const LIS = '/platform/agent/Avatar/p-lis';
  const groupsOf = async (source: string): Promise<string[]> => {
    const rows = (await asSystem(() => RenownApi.eventsFor(SPK))) as Array<{ source: string; groups: string[] }>;
    return rows.find((r) => r.source === source)?.groups ?? ['(no row)'];
  };

  it('two players in one managed group listed by playerId: the managed ref', async () => {
    const g = { ref: '/test/groups/g1', name: 'Wrens', memberIds: ['p-spk', 'p-lis'] };
    body({ stuffId: 's-speaker', identity: SPK, playerId: 'p-spk', groups: [g] });
    body({ stuffId: 's-lis', identity: LIS, playerId: 'p-lis', groups: [g] });
    await bootRenown();
    utterance('c1', 's-lis');
    await flush();
    expect(await groupsOf(LIS)).toEqual(['/test/groups/g1']);
  });

  it('listed by identity path: the managed ref too', async () => {
    const g = { ref: '/test/groups/g2', name: 'Guild', memberIds: [SPK, LIS] };
    body({ stuffId: 's-speaker', identity: SPK, playerId: 'p-spk', groups: [g] });
    body({ stuffId: 's-lis', identity: LIS, playerId: 'p-lis', groups: [g] });
    await bootRenown();
    utterance('c1', 's-lis');
    await flush();
    expect(await groupsOf(LIS)).toEqual(['/test/groups/g2']);
  });

  it('two members of one active party: the party ref', async () => {
    parties.set('/platform/idea/Party/x1', new Set(['p-spk', 'p-lis']));
    body({ stuffId: 's-speaker', identity: SPK, playerId: 'p-spk', groups: [], party: '/platform/idea/Party/x1' });
    body({ stuffId: 's-lis', identity: LIS, playerId: 'p-lis', groups: [], party: '/platform/idea/Party/x1' });
    await bootRenown();
    utterance('c1', 's-lis');
    await flush();
    expect(await groupsOf(LIS)).toEqual(['party:/platform/idea/Party/x1']);
  });

  it("the speaker's active party lists the listener (the listener's is another): the party ref", async () => {
    parties.set('/platform/idea/Party/spk', new Set(['p-spk', 'p-lis']));
    parties.set('/platform/idea/Party/lis', new Set(['p-lis']));
    body({ stuffId: 's-speaker', identity: SPK, playerId: 'p-spk', groups: [], party: '/platform/idea/Party/spk' });
    body({ stuffId: 's-lis', identity: LIS, playerId: 'p-lis', groups: [], party: '/platform/idea/Party/lis' });
    await bootRenown();
    utterance('c1', 's-lis');
    await flush();
    expect(await groupsOf(LIS)).toEqual(['party:/platform/idea/Party/spk']);
  });

  it('no shared group: none', async () => {
    body({ stuffId: 's-speaker', identity: SPK, playerId: 'p-spk', groups: [{ ref: '/test/groups/g3', name: 'A', memberIds: ['p-spk'] }] });
    body({ stuffId: 's-lis', identity: LIS, playerId: 'p-lis', groups: [{ ref: '/test/groups/g4', name: 'B', memberIds: ['p-lis'] }] });
    await bootRenown();
    utterance('c1', 's-lis');
    await flush();
    expect(await groupsOf(LIS)).toEqual([]);
  });

  it("an NPC listener in a player's group: the ref, read from the player's side", async () => {
    const NPC = '/test/somewhere/agent/jory';
    body({ stuffId: 's-speaker', identity: SPK, playerId: 'p-spk', groups: [{ ref: '/test/groups/g5', name: 'Staff', memberIds: ['p-spk', NPC] }] });
    body({ stuffId: 's-npc', identity: NPC });
    await bootRenown();
    utterance('c1', 's-npc');
    await flush();
    expect(await groupsOf(NPC)).toEqual(['/test/groups/g5']);
  });

  it('a reaction takes the same path', async () => {
    const g = { ref: '/test/groups/g6', name: 'Wrens', memberIds: ['p-spk', 'p-lis'] };
    body({ stuffId: 's-speaker', identity: SPK, playerId: 'p-spk', groups: [g] });
    body({ stuffId: 's-lis', identity: LIS, playerId: 'p-lis', groups: [g] });
    await bootRenown();
    EventApi.fire(
      new ReactionFiredEvent({
        reactorId: 's-lis', subjectId: 's-speaker', commandId: 'r-1', emote: 'applaud', tags: [], scope: 'location:nowhere', selfReaction: false,
      }),
    );
    await flush();
    expect(await groupsOf(LIS)).toEqual(['/test/groups/g6']);
  });

  it('no group lookup reaches the database', async () => {
    body({ stuffId: 's-speaker', identity: SPK, playerId: 'p-spk', groups: [] });
    body({ stuffId: 's-lis', identity: LIS, playerId: 'p-lis', groups: [] });
    await bootRenown();
    const pm = PersistenceManager.get();
    vi.mocked(pm.find).mockClear();
    utterance('c1', 's-lis');
    await flush();
    expect(vi.mocked(pm.find).mock.calls.filter(([c]) => c === 'groups')).toEqual([]);
  });

  it('a listener whose scope cannot be resolved is not counted, and is not held out of the window', async () => {
    const OTHER = '/platform/agent/Avatar/p-other';
    body({ stuffId: 's-speaker', identity: SPK, playerId: 'p-spk' });
    const bad = body({ stuffId: 's-lis', identity: LIS, playerId: 'p-lis', groups: [], boom: true });
    body({ stuffId: 's-other', identity: OTHER, playerId: 'p-other', groups: [] });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await bootRenown();
    utterance('c1', 's-lis', 's-other');
    await flush();
    const rows = (await asSystem(() => RenownApi.eventsFor(SPK))) as Array<{ source: string }>;
    expect(rows.map((r) => r.source)).toEqual([OTHER]);
    expect(window().has(`${SPK}|${LIS}`)).toBe(false);
    expect(err).toHaveBeenCalled();
    bad.boom = false;
    utterance('c2', 's-lis', 's-other');
    await flush();
    const after = (await asSystem(() => RenownApi.eventsFor(SPK))) as Array<{ source: string }>;
    expect(after.map((r) => r.source).sort()).toEqual([LIS, OTHER].sort());
  });
});

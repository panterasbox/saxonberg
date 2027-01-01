/**
 * Belief persistence (Wave 8) — the lazily-hydrated, per-record working
 * set. Covers: hydrate → render → write-through → evict → re-hydrate
 * roundtrip; a new encounter is a single-record upsert; a null-`knownAs`
 * stranger is NOT written through; the naming path does no Mongo read.
 *
 * Mongo is faked with an in-memory collection (no mongodb-memory-server),
 * mirroring the Document-test mocking style.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  BeliefStoreMixin,
  DISCOVERY,
  RECOGNITION,
  REGARD,
} from '../BeliefStore';
import BeliefDocument from '../BeliefDocument';
import { Idea } from '../../stuff/Idea';
import { SingletonMixin } from '../../stuff/Singleton';
import { PersistableMixin } from '../../persistence/Persistable';
import { StuffApi } from '../../../api/stuff';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import {
  makeStuffAtPath,
  withRootContext,
} from '../../security/__tests__/test-setup';

class Viewer extends BeliefStoreMixin(Idea) {}
/** A `Cast`-shaped viewer: one live instance per row, so the row path IS unique. */
class SingletonViewer extends SingletonMixin(BeliefStoreMixin(Idea)) {}

// In-memory fake of the `beliefs` collection, keyed by `_id`. We stub PM's
// friendly surface (find / save / delete) — the same wrapper methods
// `BeliefDocument` uses — rather than any raw Mongo interface.
let store: Map<string, Record<string, unknown>>;
let idCounter = 0;
// Minimal structural type — we only clear them and pass them to expect().
let saveSpy: { mockClear: () => void; mock: { calls: unknown[][] } };
let findSpy: { mockClear: () => void };

const flush = () => new Promise((r) => setTimeout(r, 0));

let counter = 0;
/**
 * An **Avatar-shaped** viewer: the shared `/platform/agent/Avatar` row as
 * its lineage plus a minted per-instance identity — the D17 split, and
 * the thing a player actually is.
 *
 * ⚠ This used to register at `/platform/agent/Avatar/pN` as its TEMPLATE
 * path with no minted identity, which looks like an Avatar and is
 * structurally a generic clone. That was invisible while the belief
 * viewer key was `getIdentityPath()` unconditionally; it stopped being
 * invisible when the key had to be durable-UNIQUE, because a fixture
 * whose identity is its lineage is exactly the case that may not persist.
 */
function makeViewerAt(): InstanceType<typeof Viewer> {
  return makeStuffAtPath(
    () => new Viewer(),
    '/platform/agent/Avatar',
    `/platform/agent/Avatar/p${counter++}`,
  );
}
function registerReferent(path: string): Idea {
  return makeStuffAtPath(() => new Idea(), path);
}

beforeEach(() => {
  store = new Map();
  idCounter = 0;
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  findSpy = vi
    .spyOn(pm, 'find')
    .mockImplementation(async (_col: string, query: Record<string, unknown>) =>
      [...store.values()].filter((d) =>
        Object.entries(query).every(([k, v]) => d[k] === v),
      ) as never,
    );
  saveSpy = vi
    .spyOn(pm, 'save')
    .mockImplementation(async (_col: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
      store.set(id, { ...doc, _id: id });
      return id;
    });
  vi.spyOn(pm, 'delete').mockImplementation(async (_col: string, id: string) => {
    store.delete(id);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('belief persistence (the mixin viewer face)', () => {
  it('the flush persists a learned record as a single upsert', async () => {
    const viewer = makeViewerAt();
    registerReferent('/obj/npc/tolla');
    viewer.know(RECOGNITION, '/obj/npc/tolla', { knownAs: 'Tolla' });
    await withRootContext(viewer, 'flush', () =>
      viewer.evictAndFlushBeliefs(),
    );
    expect(store.size).toBe(1);
    const doc = [...store.values()][0]!;
    expect(doc.knownAs).toBe('Tolla');
    expect(doc.viewerId).toBe(viewer.getIdentityPath());
  });

  it('does NOT write through a null-knownAs stranger record', async () => {
    const viewer = makeViewerAt();
    registerReferent('/obj/npc/stranger');
    viewer.know(RECOGNITION, '/obj/npc/stranger', { knownAs: null });
    await withRootContext(viewer, 'flush', () =>
      viewer.evictAndFlushBeliefs(),
    );
    expect(store.size).toBe(0);
  });

  it('hydrate → render → write-through → evict → re-hydrate roundtrip', async () => {
    registerReferent('/obj/npc/tolla');

    // Session 1: learn Tolla, which writes through.
    const AVATAR_ROW = '/platform/agent/Avatar';
    const path = '/platform/agent/Avatar/roundtrip';
    const s1 = makeStuffAtPath(() => new Viewer(), AVATAR_ROW, path);
    s1.know(RECOGNITION, '/obj/npc/tolla', { knownAs: 'Tolla' });
    await flush(); // let the fire-and-forget write settle
    expect(store.size).toBe(1);

    // Evict clears the in-memory map (final flush is idempotent).
    await withRootContext(s1, 'evict', () => s1.evictAndFlushBeliefs());
    expect(s1.allBeliefs()).toHaveLength(0);
    StuffApi.unregister(s1);

    // Session 2: a fresh viewer at the same durable key re-hydrates.
    // ⭐ Through the DECLARED SOURCE, which is what the clone pipeline
    // runs at mint. It used to drive `hydrateBeliefs()`, an avatar-only
    // `SelfOnly` method that `Avatar.enter` called; both retired
    // 2026-10-01 once the pipeline covered every path (see
    // `entryPoints.test.ts` for the three facts that proved it).
    const s2 = makeStuffAtPath(() => new Viewer(), AVATAR_ROW, path);
    expect((await Viewer.hydrateFromSource(s2 as never)).status).toBe(
      'hydrated',
    );
    const rec = s2.recall(RECOGNITION, '/obj/npc/tolla');
    expect(rec?.knownAs).toBe('Tolla');
  });

  it('the naming path (recall) performs no Mongo read', async () => {
    registerReferent('/obj/npc/tolla');
    const viewer = makeViewerAt();
    viewer.know(RECOGNITION, '/obj/npc/tolla', { knownAs: 'Tolla' });
    await flush();

    // Recall is pure in-memory — clear the call history and assert the
    // persistence surfaces stay untouched.
    findSpy.mockClear();
    saveSpy.mockClear();
    const rec = viewer.recall(RECOGNITION, '/obj/npc/tolla');
    expect(rec?.knownAs).toBe('Tolla');
    expect(findSpy).not.toHaveBeenCalled();
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('⭐ what has landed is not written again at the flush', async () => {
    const viewer = makeViewerAt();
    registerReferent('/obj/npc/tolla');
    viewer.know(RECOGNITION, '/obj/npc/tolla', { knownAs: 'Tolla' });
    await flush();
    const wrote = saveSpy.mock.calls.length;
    expect(wrote).toBe(1);
    await withRootContext(viewer, 'flush', () => viewer.evictAndFlushBeliefs());
    expect(saveSpy.mock.calls.length).toBe(wrote);
  });

  it('⭐ two learnings of one new record in one turn file one row, and the next body of the person reads both', async () => {
    const viewer = makeViewerAt();
    registerReferent('/obj/npc/tolla');
    viewer.know(RECOGNITION, '/obj/npc/tolla', { knownAs: 'Tolla' });
    viewer.know(RECOGNITION, '/obj/npc/tolla', { believedKind: 'human' } as never);
    // No wait: the read is what waits for the writes under way.
    const next = makeStuffAtPath(() => new Viewer(), '/platform/agent/ShadeAvatar', viewer.getIdentityPath()!);
    await Viewer.hydrateFromSource(next as never);
    expect(next.knownNameOf('/obj/npc/tolla')).toBe('Tolla');
    expect(store.size).toBe(1);
  });

  it('⭐ a body that waited while another lived reads what it learned and what it forgot, and keeps its own', async () => {
    const own = makeViewerAt();
    registerReferent('/obj/npc/tolla');
    registerReferent('/obj/npc/remy');
    registerReferent('/obj/npc/wren');
    own.know(RECOGNITION, '/obj/npc/remy', { knownAs: 'Remy' });
    own.know(DISCOVERY, '/obj/npc/wren', { found: true });
    await flush();
    // The body worn in the circle: the same person, at another body.
    const worn = makeStuffAtPath(() => new Viewer(), '/platform/agent/sandbox/SandboxAvatar', own.getIdentityPath()!);
    await Viewer.hydrateFromSource(worn);
    worn.know(RECOGNITION, '/obj/npc/tolla', { knownAs: 'Tolla' });
    worn.forget(RECOGNITION, '/obj/npc/remy');
    expect(own.recall(RECOGNITION, '/obj/npc/tolla')).toBeNull();
    await own.rereadBeliefs();
    expect(own.recall(RECOGNITION, '/obj/npc/tolla')?.knownAs).toBe('Tolla');
    expect(own.recall(RECOGNITION, '/obj/npc/remy')).toBeNull();
    expect(own.recall(DISCOVERY, '/obj/npc/wren')?.payload.found, 'never on record, so never lost').toBe(true);
  });

  it('forget deletes the persisted record', async () => {
    registerReferent('/obj/npc/tolla');
    const viewer = makeViewerAt();
    viewer.know(RECOGNITION, '/obj/npc/tolla', { knownAs: 'Tolla' });
    await flush();
    expect(store.size).toBe(1);

    viewer.forget(RECOGNITION, '/obj/npc/tolla');
    await flush();
    expect(store.size).toBe(0);
  });
});

describe('belief persistence — regard realm', () => {
  it('writes through a BARE regard record (null knownAs survives isLearned)', async () => {
    const viewer = makeViewerAt();
    registerReferent('/obj/npc/bob');
    viewer.know(REGARD, '/obj/npc/bob', { regard: 5 });
    await withRootContext(viewer, 'flush', () =>
      viewer.evictAndFlushBeliefs(),
    );
    expect(store.size).toBe(1);
    const doc = [...store.values()][0]!;
    expect((doc.payload as { regard?: number }).regard).toBe(5);
    expect(doc.knownAs).toBeNull();
  });

  it('does NOT write through a neutral (regard: 0) record', async () => {
    const viewer = makeViewerAt();
    registerReferent('/obj/npc/bob');
    viewer.know(REGARD, '/obj/npc/bob', { regard: 0 });
    await withRootContext(viewer, 'flush', () =>
      viewer.evictAndFlushBeliefs(),
    );
    expect(store.size).toBe(0);
  });

  it('player (Avatar) holder round-trips regard through evict/re-hydrate', async () => {
    registerReferent('/obj/npc/bob');
    const row = '/platform/agent/Avatar';
    const path = '/platform/agent/Avatar/regard-roundtrip';
    const s1 = makeStuffAtPath(() => new Viewer(), row, path);
    s1.know(REGARD, '/obj/npc/bob', { regard: 12 });
    await flush();
    expect(store.size).toBe(1);

    await withRootContext(s1, 'evict', () => s1.evictAndFlushBeliefs());
    expect(s1.allBeliefs()).toHaveLength(0);
    StuffApi.unregister(s1);

    const s2 = makeStuffAtPath(() => new Viewer(), row, path);
    expect((await Viewer.hydrateFromSource(s2 as never)).status).toBe(
      'hydrated',
    );
    expect(s2.recall(REGARD, '/obj/npc/bob')?.payload.regard).toBe(12);
  });

  it('named-NPC holder write-through reaches the collection (no hydrate asserted)', async () => {
    registerReferent('/obj/npc/bob');
    // ⭐ A SINGLETON NPC viewer — the `Cast` rung. One live instance per
    // row, so the row path is a durable-unique key and write-through
    // persists. ⚠ A plain (non-singleton) NPC fixture would NOT persist
    // now, and that is the point of the rule: two of them cloned from one
    // row would otherwise share one record.
    const npc = makeStuffAtPath(() => new SingletonViewer(), '/obj/npc/gus');
    npc.know(REGARD, '/obj/npc/bob', { regard: -8 });
    await flush();
    const rows = await BeliefDocument.find({ viewerId: '/obj/npc/gus' });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.payload.regard).toBe(-8);
  });

  it('reverse {realm, referent} query returns all viewers regarding a subject', async () => {
    registerReferent('/obj/npc/bob');
    // ⭐ Two players SHARE the Avatar row and differ only by minted
    // identity — the exact shape that makes a durable-unique key
    // necessary. Keying on the row would collapse them into one record.
    const a = makeStuffAtPath(
      () => new Viewer(),
      '/platform/agent/Avatar',
      '/platform/agent/Avatar/alice',
    );
    const c = makeStuffAtPath(
      () => new Viewer(),
      '/platform/agent/Avatar',
      '/platform/agent/Avatar/carol',
    );
    a.know(REGARD, '/obj/npc/bob', { regard: 4 });
    c.know(REGARD, '/obj/npc/bob', { regard: 9 });
    await flush();

    const toward = await BeliefDocument.find({
      realm: REGARD,
      referent: '/obj/npc/bob',
    });
    expect(toward).toHaveLength(2);
    expect(toward.map((d) => d.payload.regard).sort((x, y) => x! - y!)).toEqual([
      4, 9,
    ]);
  });
});

/* ────────────────────────────────────────────────────────────────────
 * The durable-unique viewer key, the role mask, and the keyed slice.
 * ⭐⭐ Together these are one rule: **identity and durability arrive
 * together, or neither** — and a viewer whose identity is not unique by
 * itself gets no durable memory at all.
 * ──────────────────────────────────────────────────────────────────── */

/** An `Extra`-shaped viewer: a role, not a person. */
class RoleViewer extends BeliefStoreMixin(Idea) {
  public override keepsPersonalRegard(): boolean {
    return false;
  }
}

/** A keyed persistable viewer — a named animal's shape. */
class KeyedViewer extends PersistableMixin(BeliefStoreMixin(Idea)) {}

describe('the durable-unique viewer key (D1)', () => {
  it('two role-fillers cloned from ONE row write nothing, and hold nothing', async () => {
    const bob = registerReferent('/obj/npc/bob-roles');
    // ⚠ THE failure this rule exists for: both sentries' identity path
    // IS the shared row, so the old key collapsed them onto one Mongo
    // record and they overwrote each other's opinion of you.
    const s1 = makeStuffAtPath(() => new RoleViewer(), '/platform/agent/Extra');
    const s2 = makeStuffAtPath(() => new RoleViewer(), '/platform/agent/Extra');
    s1.adjustRegard(bob, 20);
    s2.adjustRegard(bob, -20);
    await flush();

    expect(store.size).toBe(0);
    // ⭐ And nothing accumulates even in memory: a role has no opinion to
    // hold, so there is no record to flush, hydrate or diverge.
    expect(s1.allBeliefs()).toHaveLength(0);
    expect(s2.allBeliefs()).toHaveLength(0);
    expect(s1.regardFor(bob)).toBe(0);
  });

  it('a generic clone accumulates regard in MEMORY and writes nothing', async () => {
    const bob = registerReferent('/obj/npc/bob-stray');
    // The unnamed stray. Its regard is what makes winning it over
    // possible; its lack of a record is what "an unnamed animal is free"
    // means. Both halves are asserted here.
    const stray = makeStuffAtPath(() => new Viewer(), '/nature/agent/cat');
    stray.adjustRegard(bob, 7);
    stray.adjustRegard(bob, 5);
    await flush();

    expect(stray.regardFor(bob)).toBe(12);
    expect(store.size).toBe(0);
  });

  it('a singleton NPC and a minted Avatar both persist', async () => {
    const bob = registerReferent('/obj/npc/bob-both');
    const cast = makeStuffAtPath(() => new SingletonViewer(), '/obj/npc/tolla-both');
    const player = makeViewerAt();
    cast.adjustRegard(bob, 3);
    player.adjustRegard(bob, 4);
    await flush();

    expect(store.size).toBe(2);
  });
});

describe('the keyed host carries its own memory (D2)', () => {
  it('a keyed host captures its beliefs and round-trips them', async () => {
    const bob = registerReferent('/obj/npc/bob-keyed');
    const pet = makeStuffAtPath(() => new KeyedViewer(), '/nature/agent/cat');
    pet.setPersistenceKey('mouse-1');
    pet.adjustRegard(bob, 42);
    await flush();

    // ⭐ It does NOT write to the beliefs collection — it persists itself.
    expect(store.size).toBe(0);

    const slice = KeyedViewer.captureSlice(pet as never, {} as never);
    expect('beliefs' in slice && slice.beliefs).toHaveLength(1);

    const reborn = makeStuffAtPath(() => new KeyedViewer(), '/nature/agent/cat');
    reborn.setPersistenceKey('mouse-1');
    await KeyedViewer.hydrateSlice(reborn as never, slice, {} as never);
    expect(reborn.regardFor(bob)).toBe(42);
  });

  it('a viewer whose memory IS in the collection contributes an empty slice', () => {
    // Byte-identical records for every host that already had one: an
    // Avatar's beliefs are durable by identity, so its slice stays empty
    // and nothing is written twice.
    const player = makeViewerAt();
    const slice = KeyedViewer.captureSlice(player as never, {} as never);
    expect('beliefs' in slice && slice.beliefs).toHaveLength(0);
  });
});

/**
 * ⭐⭐ **The defect that shipped, and the framework that fixes it.**
 *
 * A `Cast` is a singleton, so its template path is a durable viewer key
 * (`viewerKey` row 3) and its regard has been written through on every
 * change since the belief store shipped. Nothing ever read it back: the
 * only driver of the per-mixin framework was
 * `PersistableLogic.restoreState`, which runs a layer's hook **only when
 * the host's record carries that layer's slice** — and a singleton has no
 * record at all. So the rows accumulated in Mongo and an NPC's opinion of
 * you reset on every restart, invisibly: no error, no warning, and every
 * unit test that exercised the hook exercised it on a fixture.
 *
 * `BeliefStoreMixin.hydrationSource` + `hydrateFromSource` are the fix,
 * and the thing that makes them reach a singleton is that the CLONE
 * PIPELINE drives them — record or no record.
 */
describe('a singleton reads its memory back at mint (the shipped defect)', () => {
  it('⭐ destruct + re-mint recovers the regard, with no record and no hook', async () => {
    const bob = registerReferent('/obj/npc/bob-restart');
    const PATH = '/obj/npc/tolla-restart';

    // A live NPC forms an opinion. The write-through is what already
    // worked; the collection has the row.
    const before = makeStuffAtPath(() => new SingletonViewer(), PATH);
    before.adjustRegard(bob, 7);
    await flush();
    expect(store.size).toBe(1);

    // The restart. `makeStuffAtPath` stands a fresh instance at the same
    // path the way a reboot's first clone does — a different object, no
    // record, nothing carried across in memory.
    StuffApi.destruct(before);

    const after = makeStuffAtPath(() => new SingletonViewer(), PATH);
    // Before the fix this is where it ended: a brand-new empty map.
    expect(after.regardFor(bob)).toBe(0);

    // The source is what the clone pipeline runs. Drive it directly here
    // (this suite builds its hosts through `makeStuffAtPath`, not
    // `clone`); `hydration-source.test.ts` proves the pipeline calls it.
    const outcome = await SingletonViewer.hydrateFromSource(after as never);
    expect(outcome.status).toBe('hydrated');
    expect(after.regardFor(bob)).toBe(7);
  });

  it('a host that keeps its own record SKIPS — or the beliefs land twice', async () => {
    // `viewerKey` row 1. Its beliefs ride `captureSlice` into
    // `holder_snapshots`; reading the collection here as well would load
    // them from two places and let the copies diverge on the next touch.
    const pet = makeStuffAtPath(() => new KeyedViewer(), '/stuff/agent/cat-src');
    pet.setPersistenceKey('mouse-src');
    const outcome = await KeyedViewer.hydrateFromSource(pet as never);
    expect(outcome.status).toBe('skipped');
  });

  it('⭐ an Avatar does NOT skip — its beliefs ARE in the collection', async () => {
    // `viewerKey` row 2. The contrast with the case above is the whole
    // point of the row table: a minted identity is durable and unique, so
    // its memory lives in `beliefs`, while a keyed persistable host's
    // rides its own record. Reading the wrong one of those twice is the
    // divergence the table exists to prevent.
    const player = makeViewerAt();
    const outcome = await KeyedViewer.hydrateFromSource(player as never);
    expect(outcome.status).toBe('hydrated');
  });

  it('a generic clone with no durable identity SKIPS — its regard is session-local', async () => {
    // `viewerKey` row 4, and a feature rather than a shortfall: a
    // stray's opinion of you accumulates in memory and is forgotten at
    // reboot. ⭐ At mint a to-be-named animal is THIS row and skips, so
    // nothing loads twice; being named promotes it to row 1.
    const stray = makeStuffAtPath(() => new Viewer(), '/obj/stray/one');
    const outcome = await Viewer.hydrateFromSource(stray as never);
    expect(outcome.status).toBe('skipped');
  });
});

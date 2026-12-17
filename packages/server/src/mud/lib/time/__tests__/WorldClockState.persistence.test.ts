/**
 * WorldClockState persistence tests — the snapshot → save →
 * loadOrSeed → restore round-trip that gives continuous game-time
 * across a restart (acceptance AC3), plus the fresh-DB zero seed.
 *
 * PersistenceManager is stubbed with hand-built fakes (the
 * `Document.test.ts` pattern); no MongoDB.
 */

import "../../../../test-bootstrap";
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WorldClockState } from '../WorldClockState';
import { WorldClockApi } from '../../../api/worldclock';
import { AppApi } from '../../../api/app';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { StuffApi } from '../../../api/stuff';
import { TemplatePaths } from '../../paths';
import type WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import { ExecutionContextApi } from '../../../api/execution-context';
import { SecurityError } from '../../security/errors';

interface PMStubs {
  saves: Array<{ collection: string; doc: Record<string, unknown> }>;
  setFindResult(docs: Record<string, unknown>[]): void;
}

function stubPM(): PMStubs {
  const saves: PMStubs['saves'] = [];
  let nextFindResult: Record<string, unknown>[] = [];

  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'save').mockImplementation(async (collection, doc) => {
    saves.push({ collection, doc: doc as Record<string, unknown> });
    return 'inserted-id';
  });
  spySaveMany(pm);
  vi.spyOn(pm, 'find').mockImplementation(async () => nextFindResult);

  return {
    saves,
    setFindResult: (docs) => {
      nextFindResult = docs;
    },
  };
}

describe('WorldClockState persistence (AC3)', () => {
  let pm: PMStubs;

  beforeEach(() => {
    vi.restoreAllMocks();
    pm = stubPM();
    WorldClockApi._resetForTesting();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  it('fresh DB seeds a zero clock (no _id); restore runs at the default scale', async () => {
    pm.setFindResult([]);
    const state = await WorldClockState.loadOrSeed();
    expect(state.elapsedGameTimeS).toBe(0);
    expect(state._id).toBeUndefined();

    WorldClockApi.restore({
      elapsedGameTimeS: state.elapsedGameTimeS,
      lastShutdownRealMs: state.lastShutdownRealMs,
    });
    expect(WorldClockApi.getNow().rawValue()).toBe(0);
    expect(WorldClockApi.getScale()).toBe(WorldClockApi.DEFAULT_SCALE);
  });

  it('snapshot → save → reload → restore yields continuous game-time', async () => {
    // Stand the clock up at a known elapsed game-time.
    WorldClockApi.restore({ elapsedGameTimeS: 3600, lastShutdownRealMs: 999 });
    const snap = WorldClockApi.snapshot();
    expect(snap.elapsedGameTimeS).toBe(3600);
    expect(snap).not.toHaveProperty('scale');

    // Shutdown write.
    pm.setFindResult([]);
    const state = await WorldClockState.loadOrSeed();
    state.elapsedGameTimeS = snap.elapsedGameTimeS;
    state.lastShutdownRealMs = snap.lastShutdownRealMs;
    await state.save();

    expect(pm.saves).toHaveLength(1);
    const savedDoc = pm.saves[0]!.doc;
    expect(pm.saves[0]!.collection).toBe('world_state');
    expect(savedDoc.elapsedGameTimeS).toBe(3600);
    expect(savedDoc).not.toHaveProperty('scale');

    // Next boot: the row is found, restored into a fresh clock.
    pm.setFindResult([savedDoc]);
    const reloaded = await WorldClockState.loadOrSeed();
    expect(reloaded.elapsedGameTimeS).toBe(3600);

    WorldClockApi._resetForTesting();
    WorldClockApi.restore({
      elapsedGameTimeS: reloaded.elapsedGameTimeS,
      lastShutdownRealMs: reloaded.lastShutdownRealMs,
    });
    expect(WorldClockApi.getNow().rawValue()).toBe(3600);
    expect(WorldClockApi.getScale()).toBe(WorldClockApi.DEFAULT_SCALE);
  });

  it('a restore resumes at the default scale whatever a test set before', () => {
    WorldClockApi.setScale(8);
    WorldClockApi.restore({ elapsedGameTimeS: 60, lastShutdownRealMs: 0 });
    expect(WorldClockApi.getScale()).toBe(WorldClockApi.DEFAULT_SCALE);
  });

  it('loadOrSeed returns the existing singleton row when present', async () => {
    pm.setFindResult([{ elapsedGameTimeS: 42, lastShutdownRealMs: 7 }]);
    const state = await WorldClockState.loadOrSeed();
    expect(state.elapsedGameTimeS).toBe(42);
    expect(state.lastShutdownRealMs).toBe(7);
  });

  it('a live row with a stale `scale: 12` loads, boots at the constant, and saves (one-clock R6)', async () => {
    // The live world_state row was written while the scale was stored.
    // The key is never read: the boot runs at DEFAULT_SCALE, and the
    // shutdown save writes only the persistent fields.
    pm.setFindResult([
      { _id: 'live-row', elapsedGameTimeS: 7200, scale: 12, lastShutdownRealMs: 1 },
    ]);
    const state = await WorldClockState.loadOrSeed();
    expect(state.elapsedGameTimeS).toBe(7200);
    expect(state).not.toHaveProperty('scale');

    const registry = StuffApi.findByTemplatePath<WorldClockRegistry>(
      TemplatePaths.worldClockRegistry,
    )!;
    await registry.onCreate();
    expect(WorldClockApi.getScale()).toBe(WorldClockApi.DEFAULT_SCALE);
    expect(WorldClockApi.DEFAULT_SCALE).toBe(4.25);
    expect(WorldClockApi.getNow().rawValue()).toBe(7200);

    await WorldClockApi.shutdown();
    expect(pm.saves).toHaveLength(1);
    expect(pm.saves[0]!.collection).toBe('world_state');
    expect(pm.saves[0]!.doc.elapsedGameTimeS).toBe(7200);
    expect(pm.saves[0]!.doc).not.toHaveProperty('scale');
  });

  it('onCreate restores the persisted anchor; shutdown() persists the snapshot', async () => {
    pm.setFindResult([{ elapsedGameTimeS: 7200, lastShutdownRealMs: 1 }]);

    // The self-warming boot: the manifest clone's onCreate runs
    // `this.boot()` (SelfOnly arm). The lazy test registry stands in
    // for the manifest clone.
    const registry = StuffApi.findByTemplatePath<WorldClockRegistry>(
      TemplatePaths.worldClockRegistry,
    )!;
    expect(registry).toBeTruthy();
    await registry.onCreate();
    expect(WorldClockApi.getScale()).toBe(WorldClockApi.DEFAULT_SCALE);
    expect(WorldClockApi.getNow().rawValue()).toBe(7200);

    await WorldClockApi.shutdown();
    expect(WorldClockApi.isPaused()).toBe(true);
    expect(pm.saves).toHaveLength(1);
    expect(pm.saves[0]!.collection).toBe('world_state');
    expect(pm.saves[0]!.doc.elapsedGameTimeS).toBe(7200);
  });

  it('⭐ a boot into a closed world holds the clock at its restored instant until the world opens (live-ops drive 6)', async () => {
    pm.setFindResult([{ elapsedGameTimeS: 7200, lastShutdownRealMs: 1 }]);
    const registry = StuffApi.findByTemplatePath<WorldClockRegistry>(
      TemplatePaths.worldClockRegistry,
    )!;
    AppApi.closeWorld();
    try {
      await registry.onCreate();
      expect(WorldClockApi.isPaused()).toBe(true);
      WorldClockApi._advanceForTesting(600_000);
      expect(WorldClockApi.getNow().rawValue(), 'ten real minutes of boot move nothing').toBe(7200);
      WorldClockApi.resume();
      AppApi.openWorld();
      expect(WorldClockApi.isPaused()).toBe(false);
      expect(WorldClockApi.getNow().rawValue()).toBe(7200);
    } finally {
      AppApi.openWorld();
    }
  });

  it('shutdown() is SystemRoot-gated and registry.boot() is caller-gated — denied under any caller frame', () => {
    // The allow paths (empty stack → null caller for shutdown; the
    // SelfOnly onCreate arm for boot) are exercised above. Here:
    // any in-world / scheduled / network context runs under a frame
    // with a non-null target, so it must be rejected — no one in-game
    // can re-anchor the clock or freeze world-time.
    const caller = { id: 'in-world-actor' };
    expect(() =>
      ExecutionContextApi.runRoot(caller, 'attack', () =>
        WorldClockApi.shutdown(), { acting: { boundary: 'test' } }
      )
    ).toThrow(SecurityError);
    const registry = StuffApi.findByTemplatePath<WorldClockRegistry>(
      TemplatePaths.worldClockRegistry,
    )!;
    expect(() =>
      ExecutionContextApi.runRoot(caller, 'attack', () => registry.boot(), { acting: { boundary: 'test' } })
    ).toThrow(SecurityError);
    expect(pm.saves).toHaveLength(0);
  });
});

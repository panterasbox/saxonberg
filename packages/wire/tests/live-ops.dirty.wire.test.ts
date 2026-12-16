/**
 * ⭐⭐ **Live ops — the drive** (the live-ops build), against the real socket
 * and a real restart. Each wave adds its steps here (the plan's *Waves*).
 *
 * W1 — the version and the ledger: a world's boot writes a `boot` row to
 * `update_events` naming the running build, a stop on purpose writes a
 * `stop` row, and the next boot reads it — `crash: false`. A boot whose
 * newest row is not a `stop` would read `crash: true`.
 *
 * Run (after `reset:db`): `WIRE_BOOT=1 WIRE_PORT=<port> WIRE_BOOT_TIMEOUT=2400000
 * npx vitest run tests/live-ops.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect } from 'vitest';
import { declareFile, restartWorld, storedRows } from '../src/harness';

export const DIRTY_REASON = 'writes boot and stop rows to update_events, which a reset keeps';

declareFile({
  file: 'live-ops.dirty.wire.test.ts',
  packs: ['platform'],
  dirtyReason: DIRTY_REASON,
});

type Row = Record<string, unknown> & { kind: string; at: number };

const ledger = (): Row[] => (storedRows('update_events') as Row[]).sort((a, b) => a.at - b.at);

suite('live ops — W1: the version and the ledger', () => {
  it("a world's second boot writes a boot row reading the first's stop", async () => {
    const before = ledger();
    const firstBoot = before.filter((r) => r.kind === 'boot').at(-1);
    expect(firstBoot, 'the running world wrote a boot row').toBeDefined();
    expect(firstBoot!.sha).toMatch(/^[0-9a-f]{40}$/);
    expect(firstBoot!.version).toMatch(/^\d{4}\.\d{2}\+[0-9a-f]{7}$/);
    expect(firstBoot!.tookMs).toBeGreaterThan(0);
    // Per-kind fields are absent on the other kinds.
    expect(firstBoot).not.toHaveProperty('saved');

    const stopped = await restartWorld();
    expect(stopped?.killed, 'the stop finished its save').toBe(false);

    const after = ledger().filter((r) => r.at > firstBoot!.at);
    const stop = after.find((r) => r.kind === 'stop');
    expect(stop, 'the stop on purpose wrote a stop row').toBeDefined();
    expect(stop!.saved).toEqual(expect.any(Number));
    expect(stop!.saveMs).toEqual(expect.any(Number));
    expect(stop!.planned).toBe(false);
    expect(stop).not.toHaveProperty('crash');

    const secondBoot = after.filter((r) => r.kind === 'boot').at(-1);
    expect(secondBoot, 'the second boot wrote a boot row').toBeDefined();
    expect(secondBoot!.at).toBeGreaterThan(stop!.at);
    expect(secondBoot!.crash, "the second boot read the first's stop").toBe(false);
    expect(secondBoot!.version).toBe(firstBoot!.version);
  }, 2_400_000);
});

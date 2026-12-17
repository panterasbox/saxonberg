/**
 * ⭐⭐ **Live ops — the drive** (the live-ops build), against the real socket
 * and a real restart. Each wave adds its steps here (the plan's *Waves*).
 *
 * W1 — the version and the ledger: a world's boot writes a `boot` row to
 * `update_events` naming the running build, a stop on purpose writes a
 * `stop` row, and the next boot reads it — `crash: false`. A boot whose
 * newest row is not a `stop` would read `crash: true`.
 *
 * W5 — dependent reload: a real mixin (`lib/mould/Mould`, a set of six
 * files) is edited on disk and reloaded with every file that imports it
 * (`testharness reload-set`); a mould handed after the reload answers with
 * the new code, and one handed before it keeps the old. The file is put
 * back afterwards; the running world keeps the edited copy until it stops.
 *
 * Run (after `reset:db`): `WIRE_BOOT=1 WIRE_PORT=<port> WIRE_BOOT_TIMEOUT=2400000
 * npx vitest run tests/live-ops.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { declareFile, restartWorld, storedRows, standIn, hand, TESTBED, HALL } from '../src/harness';

export const DIRTY_REASON = 'writes boot and stop rows to update_events, which a reset keeps';

declareFile({
  file: 'live-ops.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'trade-ceramics'],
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

/** The mixin W0 named: six files reach it (itself, the kernel `Mould`, a hoop, a pot, a cone, a pan). */
const MOULD = fileURLToPath(new URL('../../server/src/mud/lib/mould/Mould.ts', import.meta.url));
const PLASTER_MOULD = '/trade/ceramics/thing/mould/plaster-mould';

suite('live ops — W5: dependent reload', () => {
  it('a mixin reloads with every file that imports it: new objects get the new code, standing ones keep the old', async () => {
    const w = await standIn(HALL, 'lo-w5', { wizard: true, committees: [TESTBED] });
    const pour = async (id: string): Promise<number> => {
      const r = await w.cmd(`eval --parcel ${TESTBED} --on #${id} return this.getPourDurationS()`);
      const said = (await r.said()).trim();
      expect(r.status, `eval on #${id}: ${said}`).toBe('ok');
      return Number(/-?\d+(\.\d+)?$/.exec(said.split('\n').at(-1) ?? '')?.[0]);
    };
    const original = readFileSync(MOULD, 'utf8');
    try {
      const standing = await hand(w, PLASTER_MOULD);
      const before = await pour(standing);
      expect(Number.isFinite(before)).toBe(true);

      const edited = original.replace(
        'public getPourDurationS(): number {\n      return this.pourDurationS;',
        'public getPourDurationS(): number {\n      return this.pourDurationS + 1000;',
      );
      expect(edited, 'the edit found its line').not.toBe(original);
      writeFileSync(MOULD, edited);

      const r = await w.cmd(`testharness reload-set packages/server/src/mud/lib/mould/Mould.ts`);
      const said = (await r.said()).trim();
      expect(r.status, said).toBe('ok');
      expect(said).toMatch(/^Reloaded 6 file\(s\) as generation \d+ in \d+ ms: Mould\.ts, /);

      const fresh = await hand(w, PLASTER_MOULD);
      expect(await pour(fresh), 'a mould made after the reload runs the new mixin').toBe(before + 1000);
      expect(await pour(standing), 'a mould standing before the reload keeps the old').toBe(before);
    } finally {
      writeFileSync(MOULD, original);
      w.close();
    }
  }, 300_000);
});

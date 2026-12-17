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
 * W2 — the boot repairs (drive 13, 14, 16): a stale unique index added by
 * hand is dropped at the next boot and named on its `boot` row, every pack
 * installing (#281); a pack's title moved to a former holder is re-granted
 * at the next boot and no row is left out, moved to a player the rows under
 * it are left out and named (#46); two `archive copy` runs in one minute
 * land two copies, neither overwritten, and the nightly copy stays (#255).
 *
 * Run (after `reset:db`): `WIRE_BOOT=1 WIRE_PORT=<port> WIRE_BOOT_TIMEOUT=2400000
 * npx vitest run tests/live-ops.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import {
  declareFile,
  restartWorld,
  stopWorld,
  storedRows,
  standIn,
  hand,
  expectOk,
  plain,
  stageIndex,
  indexNames,
  resetArchiveFixture,
  runArchiveTool,
  archiveCopies,
  TESTBED,
  HALL,
} from '../src/harness';

export const DIRTY_REASON =
  'writes boot and stop rows to update_events, which a reset keeps; W2 re-keys the archive and writes ' +
  'archive_events rows, which a reset never takes';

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

/** The newest `boot` row on the ledger. */
const newestBoot = (): Row => ledger().filter((r) => r.kind === 'boot').at(-1)!;

const CERAMICS = '/trade/ceramics';

suite('live ops — W2: the boot repairs', () => {
  it('13 — a stale unique index added by hand: the next boot drops it and names it, and every pack installs', async () => {
    // A boot on a database holding only what the docs declare drops nothing.
    const before = newestBoot();
    expect(before.indexesDropped, 'a fresh world drops no index').toEqual([]);
    expect(before.installErrors).toEqual([]);

    // The index the live world died of (#281): the retired per-kind recipe loop's.
    stageIndex('documents', { kind: 1, 'data.recipeId': 1 }, {
      name: 'stale_recipe_id',
      unique: true,
      partialFilterExpression: { 'data.recipeId': { $exists: true } },
    });
    expect(indexNames('documents')).toContain('stale_recipe_id');

    await restartWorld();
    const boot = newestBoot();
    expect(boot.at).toBeGreaterThan(before.at);
    expect(boot.indexesDropped).toEqual(['documents.stale_recipe_id']);
    expect(boot.installErrors, 'every pack installs').toEqual([]);
    expect(indexNames('documents')).not.toContain('stale_recipe_id');
  }, 2_400_000);

  it("14 — a pack's title moved to a former holder is re-granted and no row is left out; moved to a player, the rows are left out and named", async () => {
    const owner = (): Record<string, unknown> =>
      (storedRows('parcels', { extent: CERAMICS })[0]?.owner ?? {}) as Record<string, unknown>;
    expect(owner()).toEqual({ kind: 'organization', templatePath: '/compact/trade' });

    // A former holder: a group the title only ever reached by a pack's grant.
    let w = await standIn(HALL, 'lo-w2', { wizard: true, committees: [TESTBED] });
    let r = await w.cmd(`testharness title-drift ${CERAMICS} group:ceramics-maintainers`);
    expect(r.status, await r.said()).toBe('ok');
    w.close();
    await restartWorld();
    let boot = newestBoot();
    expect(boot.titlesRegranted).toEqual([`trade-ceramics: ${CERAMICS}`]);
    expect(boot.rowsLeftOut, 'no row is left out').toEqual([]);
    expect(boot.installErrors).toEqual([]);
    expect(owner()).toEqual({ kind: 'organization', templatePath: '/compact/trade' });
    const chain = (storedRows('parcel_events', { extent: CERAMICS }) as Row[]).sort((a, b) => a.at - b.at);
    expect(chain.at(-1)).toMatchObject({
      event: 'grant',
      from: { kind: 'group', name: 'ceramics-maintainers' },
      to: { kind: 'organization', templatePath: '/compact/trade' },
    });

    // A buyer: the title is a sale, the rows under it are left out and named.
    w = await standIn(HALL, 'lo-w2b', { wizard: true, committees: [TESTBED] });
    r = await w.cmd(`testharness title-drift ${CERAMICS} player:/platform/agent/Avatar/lo-w2-buyer`);
    expect(r.status, await r.said()).toBe('ok');
    w.close();
    await restartWorld();
    boot = newestBoot();
    expect(boot.titlesRegranted).toEqual([]);
    const leftOut = boot.rowsLeftOut as string[];
    expect(leftOut.length, 'the rows under the sold extent are named').toBeGreaterThan(0);
    for (const line of leftOut) {
      expect(line).toMatch(/^trade-ceramics: \/trade\/ceramics\/\S+ — held by player '\/platform\/agent\/Avatar\/lo-w2-buyer'$/);
    }
    expect(boot.installErrors).toEqual([]);

    // Put it back for what follows (a sale back to the pack's holder).
    w = await standIn(HALL, 'lo-w2c', { wizard: true, committees: [TESTBED] });
    r = await w.cmd(`testharness title-drift ${CERAMICS} org:/compact/trade`);
    expect(r.status, await r.said()).toBe('ok');
    w.close();
  }, 3_600_000);

  it('16 — `archive copy` twice in one minute: two copies, neither overwritten, the nightly copy still kept', async () => {
    // A fresh fixture and a key the world reads at its start.
    await stopWorld();
    resetArchiveFixture();
    const made = runArchiveTool(['keygen']);
    if (made.status !== 0) {
      // This database kept an earlier run's key (archive_events survive a reset).
      expect(made.out).toMatch(/already has a key/);
      expect(runArchiveTool(['rekey', 'live-ops drive 16']).status).toBe(0);
    }
    await restartWorld();
    const w = await standIn(HALL, 'lo-w2d', { wizard: true, committees: [TESTBED] });
    expectOk(await w.cmd('testharness archive-night'));
    const nightly = archiveCopies().box.filter((n) => !n.endsWith('-hand.age'));
    expect(nightly).toHaveLength(1);
    const handBefore = archiveCopies().box.filter((n) => n.endsWith('-hand.age'));

    const t0 = Date.now();
    const first = runArchiveTool(['copy']);
    const second = runArchiveTool(['copy']);
    expect(first.status, first.out).toBe(0);
    expect(second.status, second.out).toBe(0);
    expect(Date.now() - t0, 'both copies inside one minute').toBeLessThan(60_000);

    const after = archiveCopies();
    const made2 = after.box.filter((n) => n.endsWith('-hand.age') && !handBefore.includes(n));
    expect(made2, 'two copies, two names').toHaveLength(2);
    expect(new Set(made2).size).toBe(2);
    for (const n of made2) expect(after.offBox, 'each landed off the box too').toContain(n);
    for (const n of nightly) expect(after.box, 'the nightly copy is still kept').toContain(n);

    const log = await w.cmd('archive log');
    const said = plain(await log.said());
    expect(log.status, said).toBe('ok');
    const copies = said.split('\n').filter((l) => /\bcopy\b/.test(l) && /box \+ off-box/.test(l));
    expect(copies.length, said).toBeGreaterThanOrEqual(3);
    w.close();
  }, 2_400_000);
});

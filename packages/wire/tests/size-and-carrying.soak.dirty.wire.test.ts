/**
 * ⛔ **A SOAK file** (a span step — `pnpm wire:soak`, run by the soak lane
 * after merge, never in a blocking run). The span twin of
 * `size-and-carrying.dirty.wire.test.ts`, per testing.md § The soak lane.
 *
 * The size-and-carrying soak drive (requirements § The drive, Soak drive):
 *
 *   1. *span* — Twelve game hours of an expedition, walked in real time: the
 *      food and water carried are consumed on the body's own clock, and the
 *      pack lightens; the burden line follows.
 *
 * The walker sets out from the Old Steading with two days' food and water
 * in a backpack on their back and walks the steading's ground through the
 * day, taking a meal and a drink at each stop the way a walker does — out
 * of the pack (`remove backpack`, `eat`, `drink`, `wear backpack`). The day
 * runs on the world's own clock: real time, not a jump. What the
 * drive holds the world to is that what was eaten and drunk is GONE from
 * the pack and the weight `query --ledger --weight me:I` gives falls stop by stop,
 * with the burden line in words never heavier than it was.
 *
 * Its staged twin is the blocking drive's step 17 (a four-hour clock jump).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  hand,
  dress,
  isOwnedTestWorld,
  advanceWorldClock,
  worldClockNow,
  realMsFor,
} from '../src/harness';

export const DIRTY_REASON =
  'hands a walker two days of rations and water and leaves the empty ' +
  'pack and its scraps at the Old Steading';

declareFile({
  file: 'size-and-carrying.soak.dirty.wire.test.ts',
  packs: ['cuisine', 'platform', 'generic-objects', 'test-fixtures', 'species'],
  dirtyReason: DIRTY_REASON,
});

const YARD = '/world/newbie-wilds/steading/yard';
/** The two ways a person with a pack simply walks: west is the pond, and the cottage's door wants a stoop (#179). */
const WAYS = ['north', 'south'] as const;
const BACK = { south: 'north', north: 'south' } as const;

const BURDEN_ORDER = ['light', 'a fair load', 'well laden', 'heavily burdened', 'more than you can bear'];
const record: string[] = [];
let walker: Session;

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

async function say(text: string): Promise<string> {
  const r = await walker.cmd(text);
  const w = squash(await r.said());
  record.push(`${text} → ${r.status} · ${w.slice(0, 200)}`);
  return w;
}

/**
 * ⚠ (soak, 12-21 — #179) A line whose act takes the hands for a while —
 * `wear`, `remove` — waited out to its end, or the next line meets hands
 * still busy (taking the pack off is ~32 s).
 */
async function sayAndWait(text: string): Promise<string> {
  const r = await walker.cmd(text);
  const w = squash(await r.said());
  record.push(`${text} → ${r.status} · ${w.slice(0, 200)}`);
  const started = (r.notes as Array<{ kind?: string; engagementId?: string }>).find((n) => n.kind === 'engagement-started');
  if (started?.engagementId) await walker.awaitActivity(started.engagementId, 300_000).catch(() => undefined);
  return w;
}

/**
 * The pack's weight as `query --ledger --weight me:I` gives it, and the burden
 * word. ⚠ The ledger opens the pack and weighs each thing IN it (`Packed: a
 * canvas backpack: a wrapped ration pack (0.5 kg, …), …`), so its weight is
 * their sum; read as one number it was the first ration's, 0.5 kg at every
 * stop (#179).
 */
async function packRead(): Promise<{ kg: number; burden: number }> {
  const w = await say('query --ledger --weight me:I');
  const packed = /Packed:.*?backpack:(.*)$/i.exec(w)?.[1];
  const kg =
    packed === undefined ? NaN : [...packed.matchAll(/([0-9]+(?:\.[0-9]+)?) kg/g)].reduce((sum, m) => sum + Number(m[1]), 0);
  const word = BURDEN_ORDER.findIndex((b) => new RegExp(b, 'i').test(w));
  return { kg, burden: word };
}

afterAll(() => {
  walker?.close();
  // eslint-disable-next-line no-console
  console.log(`\n[size-and-carrying soak] record:\n${record.map((l) => `  · ${l}`).join('\n')}`);
});

suite.skipIf(!isOwnedTestWorld())('size and carrying — the soak drive', () => {
  beforeAll(async () => {
    // Set out at first light.
    const now = await worldClockNow();
    const tod = (((now % 86_400) + 86_400) % 86_400) / 3600;
    const wait = ((6 - tod + 24) % 24) * 3600;
    if (wait > 60) await advanceWorldClock(`${Math.ceil(wait / 60)} minutes`);
    walker = await Session.open(uniqueHandle('scsoak'), { startLocation: YARD });
    await walker.drainProse();
    // Twelve hours outdoors, from first light: dressed for it.
    await dress(walker);
    // ⚠ (soak, 12-21 — #179) Packed one thing at a time: two hands hold
    // two things, so handing all nine before packing left most of them
    // routed to the floor. The pack is set down to be filled, then worn —
    // and the wearing waited out.
    const pack = await hand(walker, '/stuff/thing/gear/backpack');
    await say(`drop #${pack}`);
    for (let i = 0; i < 6; i++) {
      const ration = await hand(walker, '/goods/cuisine/thing/larder/ration-stock');
      await say(`put #${ration} in #${pack}`);
    }
    for (let i = 0; i < 2; i++) {
      const pail = await hand(walker, '/stuff/thing/vessel/pail', { interiorMaterial: '/stuff/idea/material/bulk/water', interiorAmount: 2 });
      await say(`put #${pail} in #${pack}`);
    }
    await say(`get #${pack}`);
    await sayAndWait(`wear #${pack}`);
  }, 600_000);

  it('1. [span · player] twelve game hours walking: what was eaten and drunk is gone from the pack, and the burden line follows', async () => {
    const start = await packRead();
    expect(Number.isFinite(start.kg), 'the pack has a weight').toBe(true);
    let last = start;
    // Six stops through the day, two game hours of walking between them,
    // walked in real time at the world's own scale.
    const leg = await realMsFor(2 * 3600);
    for (let stop = 0; stop < 6; stop++) {
      const way = WAYS[stop % WAYS.length]!;
      const went = await walker.cmd(`go ${way}`);
      expect(went.status, `stop ${stop + 1}: go ${way} — ${squash(await went.said())}`).toBe('ok');
      await new Promise((r) => setTimeout(r, leg));
      await say(`go ${BACK[way]}`);
      await sayAndWait('remove backpack');
      await say('eat ration');
      await say('drink from pail');
      await sayAndWait('wear backpack');
      const now = await packRead();
      expect(now.kg, `stop ${stop + 1}: the pack lightens`).toBeLessThan(last.kg);
      expect(now.burden, `stop ${stop + 1}: the burden line is never heavier`).toBeLessThanOrEqual(last.burden);
      last = now;
    }
    expect(last.kg).toBeLessThan(start.kg);
    // The envelope holds the six legs at the slowest scale the world has run.
  }, 14_400_000);
});

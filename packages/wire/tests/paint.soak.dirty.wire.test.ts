/**
 * Paint — the SOAK drive: the span steps the blocking drive stages
 * (`paint.dirty.wire.test.ts`), run on the real clock by the soak lane
 * after merge. No merge waits on these.
 *
 *  - 7. a year of weather takes the cottage's limewash, then the fabric
 *    wears (pinned rain, the clock moved a game year in five-hour steps
 *    would be too slow — the soak moves it in long jumps);
 *  - 14. a heap of oily rags in the colorman's shed warms over days and
 *    catches;
 *
 * ⚠⚠ `.dirty.`: it moves the clock for a season and burns rags in the
 * colorman's shed — none of it produced again.
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  hand,
  dress,
  advanceWorldClock,
  pinWeather,
  unpinWeather,
} from '../src/harness';

export const DIRTY_REASON =
  "moves the clock for a season over the towpath cottage and burns oily rags in the colorman's " +
  'shed — none of it produced again';

declareFile({
  file: 'paint.soak.dirty.wire.test.ts',
  packs: [
    'test-fixtures',
    'residence',
    'trade-painting',
    'trade-chandlery',
    'trade-milling',
    'trade-farming',
    'trade-quarrying',
    'trade-shopkeeping',
    'water',
    'nature',
  ],
  dirtyReason: DIRTY_REASON,
});

const BANK_HALL = '/world/terminus/city/counting-houses/banking-hall';
const SHOP = '/world/terminus/city/wharfside/colorman/place/shop';
const SHED = '/world/terminus/city/wharfside/colorman/place/shed';
const TOWPATH = '/world/terminus/country/valley-road/towpath';
/** A light that is no flame: the shed is a dark lean-to, and oil is about to be in it. */
const GLOWCAP = '/world/terminus/hills/rejection/thing/glowcap-jar';

const squash = (t: string) => plain(t).replace(/\s+/g, ' ').trim();
const open: Session[] = [];

async function say(s: Session, line: string): Promise<string> {
  await s.drainProse();
  const r = await s.cmd(line);
  const said = squash(await r.said());
  // eslint-disable-next-line no-console -- the drive's own record
  console.log(`  [soak] ${line} → ${r.status}: ${said.slice(0, 300)}`);
  return said;
}

async function days(n: number): Promise<void> {
  for (let d = 0; d < n; d++) {
    for (let h = 0; h < 24; h += 6) await advanceWorldClock('6 hours');
  }
}

afterAll(async () => {
  for (const s of open) s.close();
  await unpinWeather(TOWPATH).catch(() => {});
});

suite('paint — the soak drive', () => {
  it('7. the weather takes the limewash, and then the fabric', async () => {
    await pinWeather('rain', TOWPATH, 'alive');
    /** One look by a passer-by, who does not stand there between looks. */
    const pass = async (line: string): Promise<string> => {
      const s = await Session.open(uniqueHandle('pns'), { startLocation: TOWPATH });
      try {
        return await say(s, line);
      } finally {
        s.close();
      }
    };
    const before = await pass('look cottage');
    expect(before, before).toMatch(/limewash/i);
    // ⭐ Looked at every twenty-five days, and nobody left out in the rain
    // between (#328). A coat weathers when it is READ, and a read walks at most
    // the last thirty days of weather (painting.md: "a long absence integrates
    // the tail the weather walk keeps") — two looks three hundred days apart
    // gave a limewash of eight months one month of rain, and it read sound.
    let after = '';
    for (let day = 25; day <= 325 && !/paint has gone/i.test(after); day += 25) {
      await days(25);
      after = await pass('analyze condition cottage');
      console.log(`  [soak] day ${day}: ${after.slice(0, 200)}`);
    }
    expect(after, after).toMatch(/paint has gone/i);
  }, 6 * 3_600_000);

  it('14. a heap of oily rags warms over days and catches', async () => {
    const handle = uniqueHandle('pnr');
    const s0 = await Session.open(handle, { startLocation: BANK_HALL });
    expectOk(await s0.cmd('bank open'));
    const gov = await Session.open('founder', { startLocation: BANK_HALL });
    expectOk(await gov.cmd(`reserve override 100 to ${handle} "wire: paint soak"`));
    gov.close();
    s0.close();
    const s = await Session.open(handle, { startLocation: SHOP });
    open.push(s);
    await dress(s);
    expect(await say(s, 'buy "pot of ochre paint"')).toMatch(/You buy/);
    expect(await say(s, 'buy rags')).toMatch(/You buy/);
    await say(s, 'north');
    await say(s, 'north');
    // The shed by its name: a query for `ref` carries no template path (#328).
    expect(await say(s, 'look here')).toMatch(/the colorman's shed/i);
    // ⭐ Oily one at a time (paint D15: "a rag is dipped one at a time, so the
    // heap is what is dropped together"), in the shed, so whatever a full hand
    // sets down is on the heap already. ⚠ `in pot`: a phrase is quoted, and
    // `in ochre paint` read "paint" as the face to dip.
    const HEAP = 4;
    for (let i = 0; i < HEAP; i++) {
      const rows = (await s.query('me:I:rag', { fields: ['quantity'] })) as { stuffId?: string; quantity?: unknown }[];
      const clean = rows.sort((x, y) => Number(y.quantity ?? 1) - Number(x.quantity ?? 1))[0]?.stuffId;
      expect(clean, 'a rag in hand to dip').toBeDefined();
      const dip = await s.cmd(`dip #${clean} in pot`);
      const said = squash(await dip.said());
      console.log(`  [soak] dip rag ${i + 1} → ${dip.status}: ${said.slice(0, 200)}`);
      expect(dip.status, said).toBe('ok');
      const begun = dip.notes.find((n) => n.kind === 'engagement-started') as { engagementId?: string } | undefined;
      if (begun?.engagementId) await s.awaitActivity(begun.engagementId, 120_000);
    }
    await say(s, 'drop pot');
    for (const row of (await s.query('me:I:rag', { fields: 'ref' })) as { stuffId: string }[]) {
      // One that went to a pocket is had out first: `drop` lets go of what a hand holds.
      await s.cmd(`ready #${row.stuffId}`);
      const down = await s.cmd(`drop #${row.stuffId}`);
      expect(down.status, squash(await down.said())).toBe('ok');
    }
    await hand(s, GLOWCAP);
    /** The heap as it reads now — every rag stack, by itself (a bare `look rags` asks which) — and the room. */
    const heap = async (): Promise<string> => {
      const rows = (await s.query('~here:i:rag', { fields: 'detail' }).catch(() => [])) as {
        displayName?: unknown;
        longDescription?: unknown;
      }[];
      const rags = rows.map((x) => `${String(x.displayName ?? '')}: ${String(x.longDescription ?? '')}`).join(' / ');
      return squash(`${rags} | ${await s.prose('look here')}`);
    };
    const laid = await heap();
    console.log(`  [soak] the heap: ${laid.slice(0, 500)}`);
    const BURNING = /\b(burning|burnt|burns|on fire|flames?|alight|ash(es)?|charred)\b/i;
    expect(laid, 'not alight yet').not.toMatch(BURNING);
    // ⭐ And somebody stays: the shed keeps nothing — `look` says so — and a
    // place nobody is in restages overnight, rags and all.
    let l = laid;
    for (let quarter = 0; quarter < 160 && !BURNING.test(l); quarter++) {
      await advanceWorldClock('6 hours');
      l = await heap();
      if (quarter % 4 === 3) console.log(`  [soak] day ${(quarter + 1) / 4}: ${l.slice(0, 300)}`);
    }
    expect(l, l).toMatch(BURNING);
  }, 6 * 3_600_000);
});

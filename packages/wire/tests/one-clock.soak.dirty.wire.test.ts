/**
 * ⛔ **A SOAK file** (span steps — `pnpm wire:soak one-clock`, run by the soak
 * lane after merge, never in a blocking run). The span twin of
 * `one-clock.dirty.wire.test.ts`: the requirements' two soak steps
 * (the one-clock build, MR !881; its plan is retired — see git history).
 *
 * 1. **A weekend away** — 8½ game days (a real weekend at 4.25×) with nobody
 *    caring for what you keep: an animal shut in the hall with no food or
 *    water is in trouble, and a peace lily in its starter pot, dry after about
 *    four days, is dead (pace-slate § 5b). Its staged twin is blocking steps
 *    9 and 12, and the arithmetic is husbandry's and metabolism's unit tests.
 * 2. **A season** — a crop's season runs in GAME days: a carrot sown in the
 *    warm season is not yet grown at seventy game days and is grown by ninety
 *    (its row: mature at 84), and its harvest is logged for the lane to set
 *    beside master's (the yield is read off the plant's worst stretch, so a
 *    rate that moved would show there).
 *
 * ⚠ Every checkpoint reads a state the span changed (a band, a reserve, a
 * stage line) and the first of each pair reads it before the change.
 *
 * ⚠ `.dirty.`: it starves a cloned cat, lets a lily die, grows and lifts a
 * carrot, and shuts the hall's doors for a weekend (opened again after).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  plain,
  expectOk,
  hand,
  dress,
  advanceLiving,
  toSeasonDay,
  pinWeather,
  unpinWeather,
  TESTBED,
  HALL,
  YARD,
  CAT,
} from '../src/harness';

export const DIRTY_REASON =
  'starves a cloned cat and lets a cloned lily die in the hall, grows and harvests a carrot in the yard, ' +
  'and moves the world clock by a season';

declareFile({
  file: 'one-clock.soak.dirty.wire.test.ts',
  packs: ['cuisine', 'platform', 'test-fixtures', 'generic-objects', 'species', 'trade-farming', 'base-library'],
  dirtyReason: DIRTY_REASON,
});

const STARTER_POT = '/trade/farming/thing/pot/starter';
const LARGE_POT = '/trade/farming/thing/pot/large';
const CARROT_SEED = '/goods/cuisine/thing/seed/carrot';
const POTTING_SOIL = '/stuff/idea/material/bulk/potting-soil';

let wiz: Session;
const log = (label: string, text: string): void => console.info(`[one-clock soak] ${label}: ${text.slice(0, 900)}`);

async function say(text: string): Promise<string> {
  return plain(await (await wiz.cmd(text)).said());
}

/** A wizard eval on the testbed, its value JSON-shaped (the organism-sleep drive's `ev`). */
async function ev<T = unknown>(expr: string): Promise<T> {
  const r = await wiz.cmd(`eval --parcel ${TESTBED} JSON.stringify(${expr})`);
  let said = (await r.said()).trim();
  const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 8 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
    said += `\n${await wiz.listen(1_000)}`;
  }
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  return JSON.parse(JSON.parse(m![1]!) as string) as T;
}
const byId = (id: string): string => `StuffApi.findById('${id}')`;

/** Clone `path` where the wizard stands; its runtime id. */
async function cloneHere(path: string): Promise<string> {
  const said = await (await wiz.cmd(`clone ${path} --here`)).said();
  const id = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1] ?? '';
  expect(id, said).not.toBe('');
  return id;
}

/** The plant in a pot's slot: its band and the pot's soil moisture. */
async function potted(pot: string): Promise<{ band: string | null; moisture: number | null }> {
  return ev(
    `(() => { const p = ${byId(pot)}; const plant = p.getOccupant('plant'); ` +
      `return { band: plant ? plant.getConditionBand() : null, moisture: p.soilMoistureFraction() }; })()`,
  );
}

/** How an animal is doing: its lifecycle, any dying, and its two stocks, %. */
async function animal(id: string): Promise<{ state: string; dying: boolean; hydration: number | null; satiation: number | null }> {
  return ev(
    `(() => { const b = ${byId(id)}; if (!b) return { state: 'gone', dying: false, hydration: null, satiation: null }; ` +
      `const pct = (k) => { const r = b.getReserve(k); return r ? 100 * r.current.rawValue() / r.capacity.rawValue() : null; }; ` +
      `return { state: b.getLifecycleState(), dying: b.isDying(), hydration: pct('hydration'), satiation: pct('satiation') }; })()`,
  );
}

beforeAll(async () => {
  // ⭐ Seated on the scaffold's committee, as the blocking twin's founder is:
  // unseated, the first `clone` and `goto` were refused and neither span ever
  // ran (#338).
  wiz = await Session.open('founder', { startLocation: HALL, wizard: true, committees: [TESTBED] });
  // S2 stands a spring in an open yard.
  await dress(wiz);
  await wiz.drainProse();
}, 300_000);

afterAll(async () => {
  await unpinWeather(YARD).catch(() => undefined);
  wiz?.close();
});

suite('one clock — the spans', () => {
  it('S1 · a weekend away: the animal is in trouble and the lily is dead', async () => {
    const lilyPot = await cloneHere(STARTER_POT);
    const cat = await cloneHere(CAT);
    // Shut in: nothing to eat or drink in the hall, and no way out to find it.
    await say('close doors');
    const start = await potted(lilyPot);
    log('S1 start', JSON.stringify({ lily: start, cat: await animal(cat) }));
    expect(start.band).toMatch(/thriving|healthy/);

    await advanceLiving('3 days', []);
    const day3 = await potted(lilyPot);
    const cat3 = await animal(cat);
    log('S1 day 3', JSON.stringify({ lily: day3, cat: cat3 }));
    // Still watered at three days (the pot holds about four): not dead yet.
    expect(day3.band).not.toBe('dead');
    expect(day3.moisture as number).toBeGreaterThan(0);
    expect(cat3.state).toBe('alive');

    await advanceLiving('132 hours', []); // to 8½ game days
    const end = await potted(lilyPot);
    const catEnd = await animal(cat);
    log('S1 day 8.5', JSON.stringify({ lily: end, cat: catEnd }));
    expect(end.band).toBe('dead');
    // In trouble: dead or dying, or out of water.
    const trouble =
      catEnd.state === 'dead' || catEnd.state === 'gone' || catEnd.dying || (catEnd.hydration ?? 100) <= 0;
    expect(trouble, JSON.stringify(catEnd)).toBe(true);
    await say('open doors');
  }, 3_600_000);

  it('S2 · a season: a carrot sown in the warm season is grown in its own game days', async () => {
    await toSeasonDay(10, 20); // spring: sown now, lifted by midsummer
    expectOk(await wiz.cmd(`goto ${YARD}`));
    await pinWeather(YARD, 'clear', 'alive');
    const pot = await hand(wiz, LARGE_POT, { interiorMaterial: POTTING_SOIL, interiorAmount: 3 });
    const seed = await hand(wiz, CARROT_SEED);
    expectOk(await wiz.cmd(`drop #${pot}`));
    expectOk(await wiz.cmd(`plant #${seed} in #${pot}`));
    // Watered every third day (the care is staged; the clock is the subject).
    const tend = async (days: number): Promise<void> => {
      for (let d = 0; d < days; d += 3) {
        await say(`testharness soil-moisture #${pot} 1`);
        await advanceLiving(`${Math.min(3, days - d)} days`, []);
      }
    };
    await tend(70);
    const at70 = await say('look carrots');
    log('S2 day 70', at70);
    expect(at70).not.toMatch(/It is fully grown\./);
    await tend(20);
    const at90 = await say('look carrots');
    log('S2 day 90', at90);
    expect(at90).toMatch(/It is fully grown\./);
    const lifted = await wiz.cmd('harvest carrots');
    const said = plain(await lifted.said());
    // ⭐ The lane sets this line beside master's run.
    log('S2 harvest', said);
    expectOk(lifted);
    expect(said).toMatch(/carrot/i);
    // Ninety days, four jumps each.
  }, 10_800_000);
});

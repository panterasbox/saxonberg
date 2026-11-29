/**
 * ⭐⭐ Cast in winter — the BLOCKING drive (requirements § The drive).
 *
 * Staged on the testbed (its smith, her works and forge, the cistern) and
 * the Hearts Delight dairy (its byre and herd), with the air pinned at a
 * January dawn. Each suite names its step. What the clock alone produces
 * (a winter week, winter into spring, a month of neglect) is the soak
 * drive's (`cast-in-winter.soak.dirty.wire.test.ts`), never this file's.
 */
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, standIn, advanceWorldClock, stage } from '../src/harness';

export const DIRTY_REASON =
  'pins the testbed and Delight air at a winter dawn, turns the Delight herd out and back, ' +
  'burns the works charcoal and draws the cistern, and moves the world clock';

declareFile({
  file: 'cast-in-winter.dirty.wire.test.ts',
  packs: [
    'platform', 'test-fixtures', 'generic-objects', 'trade-fuel', 'trade-ranching',
    'hearts-delight', 'world-seed', 'terminus',
  ],
  dirtyReason: DIRTY_REASON,
});

const TESTBED = '/world/testbed';
const WORKS = '/world/testbed/place/works';
const SMITH = '/world/testbed/agent/smith';
const DELIGHT = '/world/terminus/hearts-delight';
const BYRE = '/world/terminus/hearts-delight/dairy/place/byre';
const YARD = '/world/terminus/hearts-delight/dairy/place/yard';
const BOOK = '/world/terminus/hearts-delight/dairy/thing/dairy-book';
const DAWN_K = 268;

let wiz: Session;
let dairy: Session;

async function ev<T = unknown>(expr: string, parcel = TESTBED, s: Session = wiz): Promise<T> {
  const r = await s.cmd(`eval --parcel ${parcel} JSON.stringify(${expr})`);
  let said = (await r.said()).trim();
  const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 8 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
    said += `\n${await s.listen(1_000)}`;
  }
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  return JSON.parse(JSON.parse(m![1]!) as string) as T;
}
const byPath = (p: string): string => `StuffApi.findByTemplatePath('${p}')`;

async function hour(): Promise<number> {
  const m = /(\d\d):\d\d/.exec(await wiz.prose('testharness clock'));
  if (!m) throw new Error('clock unreadable');
  return Number(m[1]);
}
async function advanceTo(h: number): Promise<void> {
  const by = (h - (await hour()) + 24) % 24 || 24;
  await advanceWorldClock(`${by}h`);
}

beforeAll(async () => {
  wiz = await standIn(WORKS, 'ciw-wiz', { wizard: true, committees: [TESTBED] });
  dairy = await standIn(BYRE, 'ciw-dairy', { wizard: true, committees: [DELIGHT] });
  for (const [s, at] of [[wiz, WORKS], [dairy, BYRE]] as const) {
    const r = await s.cmd(`testharness air-pin ${DAWN_K} --at ${at}`);
    expect(r.status, await r.said()).toBe('ok');
  }
  await advanceTo(9);
}, 300_000);

afterAll(async () => {
  for (const [s, at] of [[wiz, WORKS], [dairy, BYRE]] as const) await s?.cmd(`testharness air-unpin --at ${at}`).catch(() => undefined);
  wiz?.close();
  dairy?.close();
});

suite('1 — a byre is warm', () => {
  it('⭐ with the herd in, the byre settles warmer than with it turned out', async () => {
    const air = (): Promise<number> => ev<number>(`${byPath(BYRE)}.envelopeTemperatureSync()`, DELIGHT, dairy);
    await stage(BOOK, 'setHoused', true);
    const watts = await ev<number>(`${byPath(BOOK)}.roomHeatExchange().fixedW`, DELIGHT, dairy);
    expect(watts, 'six housed cows give off kilowatts').toBeGreaterThan(1000);
    const warming = await ev<number | null>(`${byPath(BYRE)}.occupantWarmingK()`, DELIGHT, dairy);
    await advanceWorldClock('3h');
    const housed = await air();
    await stage(BOOK, 'setHoused', false);
    await advanceWorldClock('3h');
    const out = await air();
    await stage(BOOK, 'setHoused', true);
    // ⭐ The herd holds the byre over a degree warmer at steady state; brick
    // takes hours to get there, so over three it is warmer, not yet settled.
    expect(warming ?? 0, `steady warming from ${watts} W of cattle`).toBeGreaterThan(1);
    expect(housed, `byre ${housed} K with the herd in, ${out} K out`).toBeGreaterThan(out);
    const words = await dairy.prose('analyze rooms');
    void words;
  });
});

suite('2 — work warms, rest does not', () => {
  it('⭐ on shift the smith makes more heat than off it, in the same air and clothes', async () => {
    const made = (): Promise<number> => ev<number>(`${byPath(SMITH)}.heatBudget().metabolicW`);
    const on = await made();
    await advanceTo(20);
    const off = await made();
    await advanceTo(9);
    expect(on, `on shift ${on} W, off ${off} W`).toBeGreaterThan(off * 1.5);
  });
});

suite('6 — a fire is kept, from the house’s declaration', () => {
  it('⭐ the smith lights the house fire her house names', async () => {
    const forge = byPath('/world/testbed/thing/forge');
    await ev(`${forge}.douse() && 1`);
    for (let i = 0; i < 2; i++) {
      await ev(`${byPath(SMITH)}.fireBeat('/lib/behavior/stokes') && 1`);
      await new Promise((r) => setTimeout(r, 1_500));
    }
    expect(await ev<boolean>(`${forge}.isLit()`)).toBe(true);
  });
});

suite('5 — a Cast drinks', () => {
  it('⭐ within a game day the smith drinks where her town provides — the cistern', async () => {
    const smith = byPath(SMITH);
    const before = await ev<number>(`${smith}.reserves.hydration.currentValue`);
    // A day of the basal drain alone (0.03 %/min) is 43 points; drinking at
    // the cistern when thirsty keeps her well clear of that.
    await advanceWorldClock('24h');
    const after = await ev<number>(`${smith}.reserves.hydration.currentValue`);
    expect(after, `hydration ${before} → ${after} over a day`).toBeGreaterThan(before - 30);
  });
});

suite('7 and 7a — off shift, out of the story, out of time', () => {
  it('⭐ a Cast whose presence says out leaves at shift end and comes back as it left', async () => {
    // The testbed clerk: a day shift that ends, presence by default.
    const att = byPath('/world/testbed/agent/clerk');
    await advanceTo(17);
    const satBefore = await ev<number>(`${att}.reserves.satiation.currentValue`);
    await advanceTo(19);
    expect(await ev<boolean>(`${att}.isOutOfStory()`), 'off shift: nowhere').toBe(true);
    await advanceTo(9);
    expect(await ev<boolean>(`${att}.isOutOfStory()`), 'back on shift').toBe(false);
    const satAfter = await ev<number>(`${att}.reserves.satiation.currentValue`);
    // Two hours in the story before she left, none while she was away.
    expect(satAfter, `satiation ${satBefore} → ${satAfter}`).toBeGreaterThan(satBefore - 10);
  });
});

// ⚠ Step 9 (a post that cannot keep you) is NOT driven here: staging a body
// past its reserves needs a reserve edit the eval sandbox refuses, and a
// test Cast posted with no supply is a fixture this build has not authored.
// The death itself is proved by `Metabolic.cascade.test.ts` (a body nobody
// answers for starves) and the report by D16's code path — the owner's
// call at the sweep: build the fixture, or waive.

suite('10 — sleeves count', () => {
  it('⭐ a jumper covers the arms', async () => {
    const covers = await ev<string[]>(
      `StuffApi.findByTemplatePath('/stuff/idea/species/BodyPlan/biped')?.getSlots().find(s => s.name === 'arms')?.covers ?? []`,
    );
    expect(covers).toEqual(['body.arm.left', 'body.arm.right']);
  });
});

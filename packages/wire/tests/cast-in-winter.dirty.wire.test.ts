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
import { Session, declareFile, standIn, advanceWorldClock, stage, restartWorld } from '../src/harness';

export const DIRTY_REASON =
  'pins the testbed and Delight air at a winter dawn, turns the Delight herd out and back, ' +
  'burns the works charcoal and draws the cistern, and moves the world clock';

declareFile({
  file: 'cast-in-winter.dirty.wire.test.ts',
  packs: [
    'platform',
    'test-fixtures',
    'nature',
    'trade-fuel',
    'trade-ranching',
  ],
  dirtyReason: DIRTY_REASON,
});

const TESTBED = '/world/testbed';
const WORKS = '/world/testbed/place/works';
const SMITH = '/world/testbed/agent/smith';
const DELIGHT = '/world/terminus/country/hearts-delight';
const BYRE = '/world/terminus/country/hearts-delight/dairy/place/byre';
const YARD = '/world/terminus/country/hearts-delight/dairy/place/yard';
const BOOK = '/world/terminus/country/hearts-delight/dairy/thing/dairy-book';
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

/**
 * App settings are the founder's (the sugar soak's precedent), not a parcel
 * wizard's. A dial the law sets (the Commerce Act sets the unpaid stand)
 * refuses `config` (`set-by-law`); the test world stages it directly.
 */
async function setSettings(pairs: Array<[string, string | number]>): Promise<void> {
  const founder = await Session.open('founder', { startLocation: WORKS });
  try {
    for (const [key, value] of pairs) {
      const r = await founder.cmd(`testharness setting ${key} ${value}`);
      expect(r.status, await r.said()).toBe('ok');
    }
  } finally {
    founder.close();
  }
}

beforeAll(async () => {
  wiz = await standIn(WORKS, 'ciw-wiz', { wizard: true, committees: [TESTBED] });
  dairy = await standIn(BYRE, 'ciw-dairy', { wizard: true, committees: [DELIGHT] });
  for (const [s, at] of [[wiz, WORKS], [dairy, BYRE]] as const) {
    const r = await s.cmd(`testharness air-pin ${DAWN_K} --at ${at}`);
    expect(r.status, await r.said()).toBe('ok');
  }
  // ⚠ Staged: the testbed's houses have no takings, so across this file's
  // staged days (step 9 alone jumps three) the smith and the clerk went
  // unpaid long enough to QUIT — and a hand who has quit neither comes back
  // on shift (step 7) nor wears the seat's kit (step 14). This drive is
  // about warmth, not wages: hold the stand open, restored at the end.
  await setSettings([['employment.unpaidStandGameDays', 60]]);
  // ⚠ And an eval that brings a body unread for days current integrates
  // the whole gap: correct, and slower than the 5 s default (step 7). The
  // budget is the wizard's own session setting.
  const t = await wiz.cmd('settings set eval.timeoutMs 60000');
  expect(t.status, await t.said()).toBe('ok');
  await advanceTo(9);
}, 300_000);

afterAll(async () => {
  await wiz?.cmd(`testharness air-unpin --at ${WORKS}`).catch(() => undefined);
  await setSettings([['employment.unpaidStandGameDays', 3]]).catch(() => undefined);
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
    const forge = byPath('/world/testbed/thing/firebox/forge');
    await ev(`${forge}.douse() && 1`);
    for (let i = 0; i < 2; i++) {
      await ev(`${byPath(SMITH)}.fireBeat('/lib/behavior/stokes') && 1`);
      await new Promise((r) => setTimeout(r, 1_500));
    }
    // What a red needs to say: where she is, whether she is at work, what there is to burn, what she is busy with.
    const how = await ev<string>(
      `[s => JSON.stringify({ at: s.getContainer() ? s.getContainer().getTemplatePath() : null, onShift: s.isOnShift(), doing: s.getIntention(), ` +
        `bed: ${forge}.fuelRemaining(), carried: s.getContents().map(g => g.getTemplatePath()), ` +
        `here: ${byPath(WORKS)}.getContents().map(g => g.getTemplatePath()) })][0](${byPath(SMITH)})`,
    );
    expect(await ev<boolean>(`${forge}.isLit()`), how).toBe(true);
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
    // ⚠ Reconcile-on-read: the raw stock is only as current as the body's
    // last reconcile (days stale here, once), so bring it current first —
    // or the first read after her return bills every unread in-story hour.
    // Both integrators: an unwatched body's THERMAL stamp lags too, and its
    // shivering is spent from satiation at the next thermal read.
    const sat = (): Promise<number> =>
      ev<number>(`(${att}.reconcileThermalRegulation(), ${att}.reconcileMetabolism(), ${att}.reserves.satiation.currentValue)`);
    const satBefore = await sat();
    await advanceTo(19);
    expect(await ev<boolean>(`${att}.isOutOfStory()`), 'off shift: nowhere').toBe(true);
    await advanceTo(9);
    expect(await ev<boolean>(`${att}.isOutOfStory()`), 'back on shift').toBe(false);
    const satAfter = await sat();
    // Two hours in the story before she left, none while she was away.
    expect(satAfter, `satiation ${satBefore} → ${satAfter}`).toBeGreaterThan(satBefore - 10);
  });
});

suite('9 — a post that cannot keep you', () => {
  it('⭐ a stray with no work, no home and no commons dies of neglect where it stands, and it is reported', async () => {
    const STRAY = byPath('/world/testbed/agent/stray');
    const FIELD = '/world/testbed/place/bare-field';
    // The annex is its own Locality with no commons; pin a hard winter night there.
    const r = await wiz.cmd(`testharness air-pin 248 --at ${FIELD}`);
    expect(r.status, await r.said()).toBe('ok');
    let band = '';
    for (let i = 0; i < 6 && band !== 'dead'; i++) {
      await advanceWorldClock('12h');
      await ev(`(${STRAY}.reconcileThermalRegulation(), ${STRAY}.reconcileMetabolism(), 1)`);
      band = await ev<string>(`${STRAY}.getConditionBand()`);
    }
    await wiz.cmd(`testharness air-unpin --at ${FIELD}`);
    expect(['dead', 'dying'], `the stray is ${band}`).toContain(band);
    // ⭐ Where it stood: nothing moved it, nothing spared it.
    expect(await ev<string>(`${STRAY}.getContainer()?.getTemplatePath() ?? ''`)).toBe(FIELD);
    // ⚠ The listing arrives on the diagnostics channel, not as room prose.
    const listed = await wiz.cmd('errors');
    const said = await listed.said();
    expect(`${said}\n${wiz.diagnostics()}`).toMatch(/died of (hypothermia|dehydration|starvation)/);
  });
});

suite('10 — sleeves count', () => {
  it('⭐ a jumper covers the arms', async () => {
    const covers = await ev<string[]>(
      `StuffApi.findByTemplatePath('/nature/idea/species/BodyPlan/biped')?.getSlots().find(s => s.name === 'arms')?.covers ?? []`,
    );
    expect(covers).toEqual(['body.arm.left', 'body.arm.right']);
  });
});

suite('15 — light', () => {
  it('⭐ the new warming shanty can be seen in at night', async () => {
    const shanty = await standIn('/world/terminus/hills/hollow-mere/place/shanty', 'ciw-light');
    try {
      await advanceTo(23);
      const look = await shanty.prose('look');
      expect(look).not.toMatch(/pitch dark/i);
      expect(look).toMatch(/warming shanty|brazier|pegs/i);
    } finally {
      shanty.close();
    }
  });
});

suite('14 — restart', () => {
  it('⭐ a restart mid-shift reads back the body, the clothes and the place', async () => {
    const smith = byPath(SMITH);
    await advanceTo(10);
    const worn = await ev<number>(`${smith}.getContents().length`);
    const core = await ev<number>(`${smith}.getVitalSign('coreTemperature').rawValue()`);
    const where = await ev<string>(`${smith}.getContainer()?.getTemplatePath() ?? ''`);
    wiz.close();
    dairy.close();
    await restartWorld();
    wiz = await standIn(WORKS, 'ciw-wiz2', { wizard: true, committees: [TESTBED] });
    const s2 = byPath(SMITH);
    expect(await ev<number>(`${s2}.getContents().length`), 'nothing doubled, nothing lost').toBe(worn);
    expect(Math.abs((await ev<number>(`${s2}.getVitalSign('coreTemperature').rawValue()`)) - core)).toBeLessThan(1);
    expect(await ev<string>(`${s2}.getContainer()?.getTemplatePath() ?? ''`), 'not woken in the lounge').toBe(where);
  }, 2_000_000); // ⚠ above the harness's 30 min boot budget: a restart under load outlasted 900 s
});

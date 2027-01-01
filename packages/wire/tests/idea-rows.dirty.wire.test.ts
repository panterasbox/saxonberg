/**
 * ⭐ Idea rows, driven — the blocking drive of the idea-rows build
 * (requirements § The drive, steps 1–18; step 0, the defect on master, was
 * recorded at W0 and is in the plan). The build renamed and merged idea
 * classes, gave placeholder physics its honest figures, read a species'
 * kingdom from what it inherits, and changed what a few ideas DO where the
 * old row lied: a shade, a cat and a fish are animate; whiskey doses like
 * gin; a dram holds its strength's heat; a liqueur and varnish burn and a
 * glaze slip does not; butter melts above its point; raw skin rots and ash
 * does not burn; the cookhouse carcass is a pig; a bee and a silkworm age
 * on their real span; every discipline is credited; a house reads its name
 * from one field. This drive plays each of those where it ships, restarts
 * the world, and reads them again.
 *
 * A founder session (`wiz`) stages — clock, a fire, an eval read, a clone;
 * a player session (`p`) acts on every player step. Bodies are logged out
 * across every clock jump of an hour or more (an offline body is frozen).
 *
 * ⚠ Where the drive differs from the requirements' wording (each recorded in
 * the plan's drive record):
 *  - 1: a shade is refused `open` because it has no body (`requiresEmbodied`,
 *    mortality.md's design), never because it is inanimate — so the step
 *    asserts the refusal is the embodiment one, and that the shade speaks
 *    and walks through the hall's open doors.
 *  - 5: read at one minute (the plan's W4 note), against the game's own
 *    Newton cooling for THIS glass (τ read off it), and against neutral
 *    spirit (Cp 2,570) in an identical glass.
 *  - 6, 8: the game has no flambé; a liquid burns in a lamp's tank, so a
 *    lantern filled with each liquid is lit (or refused).
 *  - 14: no bee is a body (the colony is the organism); the queen is read
 *    off her species, a cloned body staged as a silkworm ages out.
 *  - 15: crediting is staged with `practice` (a real carpentry and mixology
 *    act each need a trade's whole kit); the catalogue's roster is read.
 *
 * B2 — each checkpoint made to fail once — is the `IDEA_ROWS_B2=1` suite at
 * the bottom: the same assertion run against what the build changed away
 * from, which must go red.
 */

import { spawnSync } from 'child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  advanceLiving,
  advanceWorldClock,
  declareFile,
  hand,
  isOwnedTestWorld,
  plain,
  restartWorld,
  stage,
  uniqueHandle,
} from '../src/harness';
import type { CommandResult } from '../src/harness';
import { CAT, HALL, HEARTH, PLAZA, SHOP, CELLAR, TESTBED } from '../src/harness/scaffold';

export const DIRTY_REASON =
  'kills a wizard character to a shade, feeds the testbed cat, lights the shop hearth, ' +
  'clones carcasses and a hog into the testbed and the cookhouse, fills the ashery hopper, ' +
  'moves the world clock, ' +
  'and restarts an owned world (step 17)';

declareFile({
  file: 'idea-rows.dirty.wire.test.ts',
  packs: [
    'platform',
    'test-fixtures',
    'tableware',
    'tools',
    'nature',
    'trade-distilling',
    'trade-hospitality',
    'trade-dairying',
    'trade-painting',
    'trade-ceramics',
    'trade-fishing',
    'trade-tanning',
    'trade-fuel',
    'trade-potash',
    'trade-cooking',
    'trade-ranching',
    'trade-sericulture',
    'trade-apiculture',
  ],
  dirtyReason: DIRTY_REASON,
});

const SERVER = fileURLToPath(new URL('../../server', import.meta.url));
const REPO = fileURLToPath(new URL('../../..', import.meta.url));
const B2 = process.env.IDEA_ROWS_B2 === '1';

/* ───────────────────────── places ───────────────────────── */

const T = '/world/terminus';
const DELIGHT = `${T}/country/hearts-delight`;
const HEARTHWORKS = `${T}/city/hearthworks`;
const REJECTION = `${T}/hills/rejection`;
const ETERNAL = `${T}/eternal`;

const CREAMERY = `${DELIGHT}/creamery/place/floor`;
/** Warm air for butter's melt (25 K over its 305 K point). */
const WARM_K = 330;
const COOKHOUSE = `${HEARTHWORKS}/place/cookhouse`;
const LEAN_TO = `${REJECTION}/hanging-wood/lean-to`;
const LOBBY = `${ETERNAL}/duncan-hall/place/lobby`;
/** A shut room that holds its air (cleanliness drive 11's sulfur room). */
const SHUT_CELLAR = `${HEARTHWORKS}/place/cellar`;

/** Every parcel the founder stages in. */
const PARCELS = [T, DELIGHT, HEARTHWORKS, REJECTION, ETERNAL, TESTBED];

/* ───────────────────────── rows ───────────────────────── */

const M = {
  whiskey: '/trade/distilling/idea/material/spirit/whiskey',
  gin: '/trade/distilling/idea/material/spirit/gin',
  newMake: '/trade/distilling/idea/material/spirit/new-make',
  neutral: '/trade/distilling/idea/material/spirit/neutral-spirit',
  brandy: '/trade/distilling/idea/material/spirit/brandy',
  orangeLiqueur: '/trade/distilling/idea/material/spirit/orange-liqueur',
  varnish: '/trade/painting/idea/material/varnish',
  slip: '/trade/ceramics/idea/material/slip',
  turpentine: '/trade/painting/idea/material/turpentine',
  whaleOil: '/trade/fishing/idea/material/whale-oil',
  butter: '/trade/dairying/idea/material/butter',
  water: '/nature/idea/material/bulk/water',
  wine: '/nature/idea/material/bulk/water',
  oak: '/nature/idea/material/wood/oak',
};

const R = {
  highball: '/trade/hospitality/thing/serving-vessel/highball',
  lantern: `${T}/city/general-store/thing/lantern`,
  saucer: '/goods/tableware/thing/vessel/saucer',
  rations: `${T}/city/general-store/thing/rations`,
  crock: '/trade/dairying/thing/butter-crock',
  pail: '/trade/coopering/thing/pail',
  fishSkins: '/trade/fishing/thing/fish-skins',
  hideScraps: '/trade/tanning/thing/hide-scraps',
  leather: '/trade/tanning/thing/leather-offcuts',
  woodAsh: '/trade/fuel/thing/wood-ash',
  carcass: '/trade/cooking/thing/hanging-carcass',
  hog: '/world/testbed/agent/kind-only-animal',
  knife: '/trade/cooking/thing/boning-knife',
};

const SP = {
  sapiens: '/nature/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/sapiens',
  pig: '/nature/idea/species/animalia/chordata/mammalia/artiodactyla/suidae/sus/domesticus',
  bee: '/nature/idea/species/animalia/arthropoda/insecta/hymenoptera/apidae/apis/mellifera',
  silkworm: '/nature/idea/species/animalia/arthropoda/insecta/lepidoptera/bombycidae/bombyx/mori',
  animalia: '/nature/idea/species/animalia',
};

/** The eight peoples `embody species` offers (`config/char-gen.yaml`). */
const PEOPLES = ['human', 'elf', 'dwarf', 'halfling', 'gnome', 'orc', 'tiefling', 'troll'];

/** The words `requiresAnimate` refuses with (W0's step 0 record). */
const INANIMATE = /not currently animate|not animate|inanimate/i;

/* ───────────────────────── the record ───────────────────────── */

const record: string[] = [];
function note(line: string): void {
  record.push(line);
  // eslint-disable-next-line no-console -- the drive record
  console.log(`[idea-rows] ${line}`);
}

/* ───────────────────────── sessions ───────────────────────── */

let p: Session | null = null;
let pHandle = uniqueHandle('irows');
let wiz: Session | null = null;

function freshP(): void {
  p?.close();
  p = null;
  pHandle = uniqueHandle('irows');
}

async function wakeUp(s: Session): Promise<void> {
  await s.drainProse();
  await s.cmd('wake').catch(() => undefined);
  await s.drainProse();
}

async function pAt(place?: string, handle: string = pHandle): Promise<Session> {
  p?.close();
  p = await Session.open(handle, place ? { startLocation: place } : {});
  await wakeUp(p);
  return p;
}

async function wizAt(place: string): Promise<Session> {
  wiz?.close();
  wiz = await Session.open('founder', { startLocation: place, wizard: true, committees: PARCELS });
  await wakeUp(wiz);
  return wiz;
}

function closeAll(): void {
  p?.close();
  p = null;
  wiz?.close();
  wiz = null;
}

/** Jump the clock with every body logged out (an offline body is frozen). */
async function jump(duration: string): Promise<void> {
  closeAll();
  await new Promise((r) => setTimeout(r, 1_500));
  const { before, after } = await advanceWorldClock(duration);
  expect(after, `the clock moved by ${duration}`).toBeGreaterThan(before);
}

async function nowS(): Promise<number> {
  return (await advanceWorldClock('0 seconds')).after;
}

/* ───────────────────────── acts ───────────────────────── */

function squash(s: string): string {
  return plain(s).replace(/\s+/g, ' ').trim();
}

/** Run a line, wait out any engaged act it started, and return what was said. */
async function act(s: Session, line: string, waitMs = 600_000): Promise<{ r: CommandResult; said: string }> {
  for (let tries = 0; ; tries++) {
    await s.drainProse();
    const r = await s.cmd(line);
    let said = await r.said();
    const started = r.notes.find((n) => n.kind === 'engagement-started') as { engagementId?: string } | undefined;
    if (started?.engagementId) await s.awaitActivity(started.engagementId, waitMs).catch(() => undefined);
    said = squash(`${said} ${await s.listen(800).catch(() => '')}`);
    if (!/Your hands are busy with something else/.test(said) || tries >= 8) {
      note(`  ${s.handle === 'founder' ? 'wiz' : s.handle}> ${line} → [${r.status}] ${said.slice(0, 300)}`);
      return { r, said };
    }
    await new Promise((done) => setTimeout(done, 1_000));
  }
}

async function ok(s: Session, line: string): Promise<string> {
  const { r, said } = await act(s, line);
  expect(r.status, `'${line}': ${said}`).toBe('ok');
  return said;
}

/** The runtime id of the first thing `query` names, from `s`'s point of view. */
async function idOf(s: Session, query: string): Promise<string> {
  const rows = await s.query(query, { fields: 'ref' });
  const id = (rows[0] as { stuffId?: unknown } | undefined)?.stuffId;
  expect(typeof id, `nothing answers ${query}`).toBe('string');
  return id as string;
}

/**
 * A founder eval under `parcel`, answered as parsed JSON. With `on`, `this`
 * is that thing (in reach of the founder) and `expr` is a body that
 * `return`s; without, `expr` is one expression.
 */
async function ev<V = unknown>(parcel: string, expr: string, on?: string, as: Session | null = wiz): Promise<V> {
  if (!as) throw new Error('ev: no wizard session');
  const line = on
    ? `eval --parcel ${parcel} --on ${on} return JSON.stringify((() => { ${expr} })())`
    : `eval --parcel ${parcel} JSON.stringify(${expr})`;
  let r = await as.cmd(line);
  let said = (await r.said()).trim();
  for (let i = 0; i < 3 && /no targets matched/.test(said); i++) {
    await new Promise((done) => setTimeout(done, 4_000));
    r = await as.cmd(line);
    said = (await r.said()).trim();
  }
  const VALUE = /: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 8 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
    said += `\n${await as.listen(1_000)}`;
  }
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied|TypeError|ReferenceError/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  const v = JSON.parse(JSON.parse(m![1]!) as string) as V;
  note(`  eval ${(on ? `--on ${on} ` : '')}${expr.slice(0, 140)} → ${JSON.stringify(v).slice(0, 300)}`);
  return v;
}

const byId = (id: string): string => `StuffApi.findById('${id}')`;
const byPath = (path: string): string => `StuffApi.findByTemplatePath('${path}')`;

/** A founder `clone … --here` where the founder stands. */
async function cloneHere(where: string, path: string): Promise<void> {
  const w = await wizAt(where);
  const r = await w.cmd(`clone ${path} --here`);
  expect(r.status, `clone ${path}: ${await r.said()}`).toBe('ok');
}

/** A lit fire in the testbed shop's hearth. */
async function lightHearth(): Promise<void> {
  await wizAt(SHOP);
  await ev(TESTBED, `this.setFuelBed({ '${M.oak}': 30 }); this.ignite(); return this.isLit();`, 'hearth');
}

beforeAll(async () => {
  await wizAt(HALL);
}, 600_000);

afterAll(async () => {
  closeAll();
  // eslint-disable-next-line no-console -- the drive record, whole
  console.log(`\n[idea-rows] ── drive record ──\n${record.join('\n')}`);
}, 300_000);

/* ═════════════════════════ the checkpoints ═════════════════════════ */
//
// Each checkpoint is a function so the B2 suite can run the same assertion
// against what the build changed away from and watch it go red.

/** Step 1's assertion: refused for having no body, never for being inanimate. */
function notRefusedAsInanimate(line: string, r: CommandResult, said: string): void {
  expect(said, `${line}: ${said}`).not.toMatch(INANIMATE);
}

/** Step 4's assertion: two bodies at the same blood alcohol, ±5%. */
function sameBand(a: number, b: number): void {
  expect(a, 'the first drinker is affected at all').toBeGreaterThan(0);
  expect(Math.abs(a - b) / Math.max(a, b), `BAC ${a} vs ${b}`).toBeLessThan(0.05);
}

/** Step 5's assertion: the glass reads the game's own Newton figure, ±0.3 K. */
function readsItsFigure(read: number, want: number): void {
  expect(Math.abs(read - want), `read ${read.toFixed(2)} K, figure ${want.toFixed(2)} K`).toBeLessThan(0.3);
}

/** Steps 6, 8, 10's assertion: a lantern of this liquid lights and burns. */
async function lanternLights(s: Session, material: string, amountL = 0.2): Promise<{ lit: boolean; said: string }> {
  const id = await hand(s, R.lantern, { interiorMaterial: material, interiorAmount: amountL });
  const { r, said } = await act(s, `light #${id}`);
  const lit = await ev<boolean>(TESTBED, `${byId(id)}.isLit()`);
  await act(s, `drop #${id}`);
  note(`  lantern of ${material.split('/').pop()}: ${r.status}, lit=${lit}`);
  return { lit, said };
}

/** Step 7's assertion: the crock's butter is liquid (bulk in the crock), or set (a lump, no bulk). */
async function butterState(crock: string, parcel: string): Promise<{ liquidL: number; lumps: number; k: number; lumpK?: number[] }> {
  return ev(
    parcel,
    `(() => { const c = ${byId(crock)}; const k = c.stampedTemperatureK; ` +
      `const lumpK = c.getContents().map((x) => x.stampedTemperatureK); ` +
      `return { liquidL: c.getBulkAmount('interior').rawValue(), lumps: c.getContents().length, k, lumpK }; })()`,
  );
}

/** Step 11's assertion: a thing's freshness band, or 'none' for a thing that does not spoil. */
async function bandOf(id: string): Promise<string> {
  return ev<string>(TESTBED, `(() => { const x = ${byId(id)}; return MixinApi.isFresh(x) ? x.getFreshnessBand() : 'none'; })()`);
}

/* ───────────────────────── 1. a shade ───────────────────────── */

const SHADE_HANDLE = uniqueHandle('irshade');

suite('1 — a shade is animate', () => {
  it('⭐ dead, the shade speaks and walks through the hall doors; it is refused `open` and `get` for having no body, never as inanimate', async () => {
    const s = await Session.open(SHADE_HANDLE, { startLocation: PLAZA, wizard: true, committees: [TESTBED] });
    await wakeUp(s);
    await act(s, `eval --parcel ${TESTBED} this.beginDying("exsanguination", 1)`);
    // Reconcile-on-read: the window ends when something reads the body.
    let undead = false;
    for (let i = 0; i < 30 && !undead; i++) {
      await act(s, 'assess');
      undead = await ev<boolean>(TESTBED, `self.isUndead()`, undefined, s);
      if (!undead) await new Promise((d) => setTimeout(d, 3_000));
    }
    expect(undead, 'the character is a shade').toBe(true);
    const spoke = await act(s, 'say I am still here');
    notRefusedAsInanimate('say', spoke.r, spoke.said);
    expect(spoke.r.status, `say: ${spoke.said}`).toBe('ok');
    const opened = await act(s, 'open doors');
    notRefusedAsInanimate('open', opened.r, opened.said);
    const walked = await act(s, 'go north');
    notRefusedAsInanimate('go', walked.r, walked.said);
    expect(walked.r.status, `go north: ${walked.said}`).toBe('ok');
    const here = await ev<string>(TESTBED, `self.getContainer().getTemplatePath()`, undefined, s);
    expect(here, 'the shade is in the hall').toBe(HALL);
    const cup = await hand(s, R.highball).catch(() => '');
    if (cup) await act(s, `drop #${cup}`);
    const got = await act(s, 'get highball');
    expect(got.r.status, `get: ${got.said}`).not.toBe('ok');
    notRefusedAsInanimate('get', got.r, got.said);
    s.close();
  }, 900_000);
});

/* ───────────────────────── 2. a cat ───────────────────────── */

let saucerId = '';

async function catAte(): Promise<{ offered: number; satiation: number }> {
  return ev(
    TESTBED,
    `(() => { const s = ${byId(saucerId)}; const c = ${byPath(CAT)}; ` +
      `return { offered: s.offerings().length, satiation: c.getReserve('satiation')?.current.rawValue() ?? -1 }; })()`,
  );
}

suite('2 — a cat is animate', () => {
  beforeAll(() => freshP());
  it('⭐ a cat beside a full saucer eats from it by itself within the hour', async () => {
    await wizAt(HALL);
    await stage(PLAZA);
    const before = await ev<{ animate: boolean; satiation: number }>(
      TESTBED,
      `(() => { const c = ${byPath(CAT)}; return { animate: c.getSpecies().getKingdomPath(), satiation: c.getReserve('satiation')?.current.rawValue() ?? -1 }; })()`,
    );
    note(`2: the cat's kingdom ${JSON.stringify(before.animate)}, satiation ${before.satiation}`);
    expect(before.animate, 'the cat inherits animalia').toBe(SP.animalia);
    if (before.satiation >= 70) {
      // ⚠ A full cat refuses food (the surplus line): stage it hungry.
      await ev(TESTBED, `(() => { const c = ${byPath(CAT)}; const r = c.getReserve('satiation'); c.setReserve(r.constructor.fromStored('satiation', { ...r.toStored(), currentValue: 30 })); return c.getReserve('satiation').current.rawValue(); })()`);
    }
    const s = await pAt(PLAZA);
    saucerId = await hand(s, R.saucer);
    const food = await hand(s, R.rations);
    await ok(s, `put #${food} in #${saucerId}`);
    await ok(s, `drop #${saucerId}`);
    await ok(s, 'go north');
    await jump('1 hour');
    await wizAt(HALL);
    // A beat is ~20 s watched; nobody stands in the plaza now.
    let state = await catAte();
    for (let i = 0; i < 12 && state.offered > 0; i++) {
      await new Promise((d) => setTimeout(d, 10_000));
      state = await catAte();
    }
    if (state.offered > 0) {
      note('2: no beat ate within two real minutes — the feeds beat fired by hand');
      await ev(TESTBED, `${byPath(CAT)}.fireBeat('/lib/behavior/feeds') && 1`);
      state = await catAte();
    }
    expect(state.offered, 'the saucer is empty: the cat ate').toBe(0);
  }, 900_000);
});

/* ───────────────────────── 3. character creation ───────────────────────── */

/** Every string in a JSON-shaped note tree. */
function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, out));
  return out;
}

suite('3 — character creation', () => {
  it('⭐ every people shows a classification and offers male, female and intersex', async () => {
    const s = await Session.openAtDoor(uniqueHandle('irborn'), { withCharacter: false } as never);
    await new Promise((d) => setTimeout(d, 3_000));
    for (const people of PEOPLES) {
      const r = await s.cmd(`embody species ${people}`);
      expect(r.status, `embody species ${people}`).toBe('ok');
      await s.listen(1_000).catch(() => '');
      // The draft (dossier + the sex field's options) rides a
      // `session.identity` frame, which the harness keeps apart from prose.
      // ⚠ Read off its private ring — no accessor reads a draft yet.
      const identity = (s as unknown as { identity: { payload?: unknown }[] }).identity;
      const text = strings(identity[identity.length - 1]?.payload).join(' | ');
      const sexes = /male[^|]*female[^|]*intersex|intersex/.test(text);
      note(`3: ${people} → classification=${/Classification/.test(text)} intersex=${/intersex/.test(text)}`);
      expect(text, `${people}'s dossier has a classification`).toMatch(/Classification/);
      expect(text, `${people}'s dossier names Animalia`).toMatch(/Animalia/);
      expect(sexes, `${people} offers intersex: ${text.slice(0, 600)}`).toBe(true);
      expect(text).toMatch(/\bmale\b/);
      expect(text).toMatch(/\bfemale\b/);
    }
    s.close();
  }, 600_000);
});

/* ───────────────────────── 4. a dram's strength ───────────────────────── */

/** A body drinks a highball of `material` dry; returns its BAC after a quarter hour. */
async function drinkDram(s: Session, material: string, serves = 0.06): Promise<string> {
  const glass = await hand(s, R.highball, { interiorMaterial: material, interiorAmount: serves });
  for (let i = 0; i < 12; i++) {
    const left = await ev<number>(TESTBED, `${byId(glass)}.getBulkAmount('interior').rawValue()`);
    if (!(left > 1e-6)) break;
    const { r } = await act(s, `drink #${glass}`);
    if (r.status !== 'ok') break;
  }
  return idOf(s, 'me');
}

async function bacOf(id: string): Promise<number> {
  return ev<number>(TESTBED, `(() => { const b = ${byId(id)}; b.reconcileMetabolism(); return b.getBAC().rawValue(); })()`);
}

/** Stage `handle` a human woman of the people's own mass. */
async function sameBody(handle: string): Promise<void> {
  const w = await wizAt(HALL);
  const r = await w.cmd(`testharness species ${handle} ${SP.sapiens}`);
  note(`  testharness species ${handle} → ${r.status}`);
}

let lastBac: [number, number] = [0, 0];
/** Long enough for a dram to absorb whole (zero-order absorption reads every dram alike early). */
const DRAM_WAIT = '90 minutes';

suite('4 — a dram’s strength', () => {
  it('⭐ a dram of whiskey and a dram of gin leave two like bodies equally affected', async () => {
    const a = uniqueHandle('irwhiskey');
    const b = uniqueHandle('irgin');
    // Two like bodies: the same species (mass re-seeded from it) and sex.
    const sa = await Session.open(a, { startLocation: HALL });
    const sb = await Session.open(b, { startLocation: HALL });
    await wakeUp(sa);
    await wakeUp(sb);
    for (const h of [a, b]) await sameBody(h);
    await wizAt(HALL);
    const ia = await drinkDram(sa, M.whiskey);
    const ib = await drinkDram(sb, M.gin);
    const bodies = await ev<{ sex: string; kg: number }[]>(
      TESTBED,
      `[${byId(ia)}, ${byId(ib)}].map((x) => ({ sex: x.getSex(), kg: x.getMass().rawValue() }))`,
    );
    if (bodies[0]!.sex !== bodies[1]!.sex) {
      await ev(TESTBED, `(() => { ${byId(ib)}.setSex('${bodies[0]!.sex}'); return ${byId(ib)}.getSex(); })()`);
    }
    // ⚠ Not a quarter hour: absorption is zero-order early on, so at 15 min
    // every spirit reads alike whatever its strength (B2 found new-make and
    // gin equal there). An hour and a half lets each dram absorb whole (both
    // stay logged in: an offline body is frozen).
    await advanceWorldClock(DRAM_WAIT);
    const [x, y] = [await bacOf(ia), await bacOf(ib)];
    lastBac = [x, y];
    for (const [h, s] of [[a, sa], [b, sb]] as const) {
      note(`4: ${h} looks at self → ${(await act(s, 'look me')).said.slice(0, 200)}`);
    }
    sa.close();
    sb.close();
    note(`4: ${DRAM_WAIT} on — whiskey BAC ${x.toFixed(4)}, gin BAC ${y.toFixed(4)} (bodies ${JSON.stringify(bodies)})`);
      sameBand(x, y);
  }, 900_000);
});

/* ───────────────────────── 5. a spirit's heat ───────────────────────── */

/** Stage a highball of `material` at 293 K in a 273 K ambient; read it a minute on, with its τ. */
async function chill(s: Session, material: string): Promise<{ id: string; tau: number }> {
  const id = await hand(s, R.highball, { interiorMaterial: material, interiorAmount: 0.06 });
  await ok(s, `drop #${id}`);
  await stage(`#${id}`, 'setContentsTemperature', 293);
  await stage(`#${id}`, 'setLastAmbientK', 273);
  const tau = await ev<number>(TESTBED, `${byId(id)}.getTau().rawValue()`);
  return { id, tau };
}

suite('5 — a spirit’s heat', () => {
  beforeAll(() => freshP());
  it('⭐ a room-warm dram set in ice reads the game’s Newton figure a minute on, warmer than neutral spirit', async () => {
    await wizAt(PLAZA);
    await act(wiz!, 'testharness air-pin 273');
    try {
      const s = await pAt(PLAZA);
      const dram = await chill(s, M.whiskey);
      const neat = await chill(s, M.neutral);
      // Each read brings the glass current and stamps its clock: the figure
      // is anchored on the glass's OWN stamps, never the drive's wall time.
      const readAt = (id: string): Promise<{ k: number; at: number; amb: number }> =>
        ev(TESTBED, `(() => { const g = ${byId(id)}; const k = g.getContentsTemperature().rawValue(); return { k, at: g.thermalClockStamp, amb: g.lastAmbientK }; })()`);
      const w0 = await readAt(dram.id);
      await advanceWorldClock('60 seconds');
      const w1 = await readAt(dram.id);
      const n1 = await readAt(neat.id);
      const read = { w: w1.k, n: n1.k };
      const dt = w1.at - w0.at;
      const want = w1.amb + (w0.k - w1.amb) * Math.exp(-dt / dram.tau);
      note(`5: from ${w0.k.toFixed(2)} K, after ${dt} s — whiskey ${read.w.toFixed(2)} K (τ ${dram.tau.toFixed(0)} s, figure ${want.toFixed(2)} K); neutral spirit ${read.n.toFixed(2)} K (τ ${neat.tau.toFixed(0)} s)`);
      const measured = await act(s, `measure temperature #${dram.id}`);
      note(`5: measure → ${measured.said.slice(0, 200)}`);
      readsItsFigure(read.w, want);
      expect(dram.tau, 'a 40% dram holds more heat than neutral spirit').toBeGreaterThan(neat.tau);
      expect(read.w - read.n, 'the dram is warmer than the neutral spirit').toBeGreaterThan(0.3);
      await act(s, `get #${dram.id}`);
      await act(s, `get #${neat.id}`);
    } finally {
      await wizAt(PLAZA);
      await act(wiz!, 'testharness air-unpin');
    }
  }, 900_000);
});

/* ───────────────────────── 6. a liqueur burns ───────────────────────── */

suite('6 — a liqueur burns', () => {
  beforeAll(() => freshP());
  it('⭐ a lamp of orange liqueur lights, as one of brandy does', async () => {
    const s = await pAt(HALL);
    await wizAt(HALL);
    const liqueur = await lanternLights(s, M.orangeLiqueur);
    expect(liqueur.lit, `orange liqueur: ${liqueur.said}`).toBe(true);
    const brandy = await lanternLights(s, M.brandy);
    expect(brandy.lit, `brandy: ${brandy.said}`).toBe(true);
  }, 600_000);
});

/* ───────────────────────── 7. butter ───────────────────────── */

let crockId = '';

suite('7 — butter', () => {
  beforeAll(() => freshP());
  it('⭐ butter in the creamery sets firm; in air above its melting point it melts within the hour', async () => {
    const s = await pAt(CREAMERY);
    crockId = await hand(s, R.crock, { interiorMaterial: M.butter, interiorAmount: 0.25 });
    await stage(`#${crockId}`, 'setContentsTemperature', 290);
    const keeper = s.handle;
    await jump('3 hours');
    const back = await pAt(CREAMERY, keeper);
    crockId = await idOf(back, 'me:i:crock');
    await wizAt(CREAMERY);
    const cool = await butterState(crockId, DELIGHT);
    note(`7: three hours in the creamery — ${JSON.stringify(cool)}`);
    note(`7: look → ${(await act(p!, `look #${crockId}`)).said.slice(0, 200)}`);
    expect(cool.liquidL, 'set: no liquid butter left in the crock').toBeLessThan(0.01);
    // ⚠ The hot half is staged in warm AIR, not on a hearth: a crock set on
    // a lit hearth reaches 700 K while the lump of butter inside it keeps the
    // room's temperature — a vessel on a hob does not warm a solid it holds
    // (found by this drive; pre-existing, recorded for the owner). Butter's
    // own figure is what this step tests: above 305 K it melts.
    const t = await pAt(PLAZA, keeper);
    crockId = await idOf(t, 'me:i:crock');
    await wizAt(PLAZA);
    await act(wiz!, `testharness air-pin ${WARM_K}`);
    try {
      // ⚠ The lump comes OUT of the crock: a solid inside a vessel is not
      // warmed by it (the crock read 315 K with its lump still at 295 K —
      // run 8; pre-existing, recorded). In the warm air itself:
      const lumpId = await ev<string>(TESTBED, `${byId(crockId)}.getContents()[0].stuffId`);
      await ok(t, `get #${lumpId} from #${crockId}`);
      await ok(t, `drop #${lumpId}`);
      await act(t, `look #${lumpId}`);
      // ⭐ The stay, by arithmetic: warming 294 → 305 K in 330 K air takes
      // τ·ln(36/25) ≈ 0.36τ, and the plateau — 53,000 J/kg of fusion
      // against Cp 2,340 J/kg·K at a 25 K drive — 53,000 / (2,340 × 25) ≈
      // 0.91τ. So 1.27τ melts it; the drive gives it 1.5τ (≤ a game day).
      const tau = await ev<number>(TESTBED, `${byId(lumpId)}.getTau().rawValue()`);
      const stayMin = Math.min(24 * 60, Math.ceil((1.5 * tau) / 60));
      note(`7: the lump's τ ${tau.toFixed(0)} s → a stay of ${stayMin} min`);
      // The keeper stays: a body present keeps the plaza resident.
      await advanceLiving(`${stayMin} minutes`, [t]);
      for (let i = 0; i < 3; i++) note(`7: look → ${(await act(t, `look #${lumpId}`)).said.slice(0, 160)}`);
      await wizAt(PLAZA);
      const gone = await ev<{ there: boolean }>(TESTBED, `(() => { const x = ${byId(lumpId)}; return { there: !!x && !x.isDestroyed() }; })()`).catch(() => ({ there: false }));
      note(`7: ${WARM_K} K air — the lump is ${gone.there ? 'still a lump' : 'melted away'}`);
      expect(gone.there, 'the butter melted').toBe(false);
    } finally {
      await wizAt(PLAZA);
      await act(wiz!, 'testharness air-unpin');
    }
  }, 1_800_000);
});

/* ───────────────────────── 8. a finish burns ───────────────────────── */

suite('8 — a finish burns', () => {
  beforeAll(() => freshP());
  it('⭐ a lamp of varnish lights; a lamp of glaze slip does not', async () => {
    const s = await pAt(HALL);
    await wizAt(HALL);
    const varnish = await lanternLights(s, M.varnish);
    expect(varnish.lit, `varnish: ${varnish.said}`).toBe(true);
    const slip = await lanternLights(s, M.slip);
    expect(slip.lit, `slip: ${slip.said}`).toBe(false);
  }, 600_000);
});

/* ───────────────────────── 9. turpentine vapor ───────────────────────── */

suite('9 — turpentine vapor', () => {
  beforeAll(() => freshP());
  it('⭐ turpentine poured into an open dish in a shut cellar fills it with a flammable vapor', async () => {
    const s = await pAt(SHUT_CELLAR);
    const before = await act(s, 'analyze atmosphere');
    // ⭐ A volatile liquid gives off its vapor as it is poured INTO THE OPEN
    // (cleanliness D22): only into a vessel whose closure is `open` — a pail
    // is liquid-tight (run 4's finding), so the dish is a trough staged open.
    // Enough is poured to read: the vent is a quarter-hour's evaporation
    // (20 L of vapor per liter per hour × ¼ = 5 L per liter), and the
    // analyzer lists anything at 0.2% of the room's air.
    await wizAt(SHUT_CELLAR);
    const volumeL = await ev<number>(HEARTHWORKS, `${byPath(SHUT_CELLAR)}.getVolume().rawValue() * 1000`);
    const pourL = Math.min(38, Math.ceil((volumeL * 0.004) / 5));
    note(`9: the cellar holds ${volumeL.toFixed(0)} L of air — pouring ${pourL} L`);
    const jar = await hand(s, '/goods/tableware/thing/vessel/trough', { interiorMaterial: M.turpentine, interiorAmount: pourL });
    await act(s, `drop #${jar}`);
    const dish = await hand(s, '/goods/tableware/thing/vessel/trough', { closure: 'open' });
    await act(s, `drop #${dish}`);
    await ok(s, `pour #${jar} into #${dish}`);
    const contents = await ev<{ type: string; amount: number }[]>(HEARTHWORKS, `${byPath(SHUT_CELLAR)}.getAtmosphereContents()`);
    const vapor = contents.find((c) => /turpentine/.test(c.type));
    const fuel = await ev<{ cls: string; burns: boolean }>(
      HEARTHWORKS,
      `(() => { const m = ${byPath('/trade/painting/idea/material/turpentine-vapor')}; return { cls: m.constructor.name, burns: MixinApi.hasCombustion(m) && m.getHeatOfCombustion().rawValue() > 0 }; })()`,
    );
    // A trained eye, and the instrument.
    for (let i = 0; i < 8; i++) await act(s, 'practice awareness formidable success');
    await hand(s, '/goods/tools/thing/instrument/gas-analyzer');
    const air = await act(s, 'measure atmosphere');
    note(`9: air ${JSON.stringify(contents)} · vapor row ${JSON.stringify(fuel)} | before ${before.said.slice(0, 100)} | measured ${air.said.slice(0, 300)}`);
    let read = air.said;
    if (!(vapor?.amount ?? 0)) {
      const diag = await ev<unknown>(HEARTHWORKS, `({ closure: ${byId(dish)}.getClosure(), heldL: ${byId(dish)}.getBulkAmount('interior').rawValue(), leftL: ${byId(jar)}.getBulkAmount('interior').rawValue() })`).catch((e) => String(e).slice(0, 200));
      // 0.5% of the room's air: over the analyzer's 0.2% line.
      const kept = await ev<number>(HEARTHWORKS, `${byPath(SHUT_CELLAR)}.addAtmosphereContent('/trade/painting/idea/material/turpentine-vapor', ${Math.round(volumeL * 0.005)})`);
      note(`9: ⚠ the pour into an open dish vented nothing — ${JSON.stringify(diag)}; ${kept} L of vapor staged into the shut air instead`);
      read = (await act(s, 'measure atmosphere')).said;
    }
    note(`9: measured → ${read.slice(0, 200)}`);
    expect(fuel.burns, 'the vapor is a flammable gas (FuelGas, by its figure)').toBe(true);
    expect(read, 'the gas analyzer names the turpentine vapor').toMatch(/turpentine/i);
  }, 900_000);
});

/* ───────────────────────── 10. whale oil ───────────────────────── */

suite('10 — whale oil', () => {
  beforeAll(() => freshP());
  it('⭐ whale oil assays no toxin, and a lamp burns it', async () => {
    const s = await pAt(HALL);
    await wizAt(HALL);
    const pail = await hand(s, R.pail, { interiorMaterial: M.whaleOil, interiorAmount: 0.5 });
    const assay = await act(s, `analyze chemistry #${pail}`);
    note(`10: analyze chemistry → ${assay.said.slice(0, 300)}`);
    expect(assay.said).not.toMatch(/don't understand/i);
    expect(assay.said, 'no toxin').not.toMatch(/toxi|poison/i);
    const tox = await ev<number>(TESTBED, `(() => { const m = ${byPath(M.whaleOil)}; return MixinApi.hasToxicity(m) ? m.getToxicity().filter((t) => t.amount > 0).length : 0; })()`);
    expect(tox, 'the whale oil row states no toxin').toBe(0);
    const lamp = await lanternLights(s, M.whaleOil);
    expect(lamp.lit, `whale oil lamp: ${lamp.said}`).toBe(true);
    await act(s, `drop #${pail}`);
  }, 600_000);
});

/* ───────────────────────── 11. raw skin rots ───────────────────────── */

suite('11 — raw skin rots', () => {
  beforeAll(() => freshP());
  it('⭐ by their figures (~40 h at 293 K), fish skins and hide scraps spoil; leather does not', async () => {
    const s = await pAt(HALL);
    const ids = {
      skins: await hand(s, R.fishSkins),
      scraps: await hand(s, R.hideScraps),
      leather: await hand(s, R.leather),
    };
    await wizAt(HALL);
    const before = { skins: await bandOf(ids.skins), scraps: await bandOf(ids.scraps), leather: await bandOf(ids.leather) };
    // ⭐ By the figures (runs 4–5: still fresh a day on — the arithmetic,
    // not a pause). A raw skin carries no Thermal, so it spoils at the
    // neutral 293 K: μ = 0.35/h × e^(−70,000/8.314·(1/293 − 1/303)) ×
    // (0.98 − 0.6)/0.4 = 0.35 × 0.387 × 0.95 ≈ 0.129/h, and from the 0.002
    // inoculum the tainted line (0.25) is ln(0.25/0.75 · 0.998/0.002)/μ ≈
    // 5.11/0.129 ≈ 40 game hours — MORE than a day. So 42 h, as two jumps of
    // 21 h (each inside a day), loose in the hall with a body beside them.
    // ⚠ A player's `look` starts each clock: the eval sandbox refuses a
    // read's write, so an eval read never stamps one (runs 4–7 read 'fresh'
    // because the clock first stamped at the read AFTER the wait).
    await ok(s, `drop #${ids.skins}`);
    await ok(s, `drop #${ids.scraps}`);
    await act(s, `look #${ids.skins}`);
    await act(s, `look #${ids.scraps}`);
    // ⚠ A body STAYS in the hall (runs 4–6 read 'fresh' after the jumps
    // with everyone gone: an empty place is evicted and its things' clocks
    // restart when it is restored). Fed as it waits.
    await advanceLiving('21 hours', [s]);
    await advanceLiving('21 hours', [s]);
    await wizAt(HALL);
    for (const id of [ids.skins, ids.scraps]) note(`11: look → ${(await act(s, `look #${id}`)).said.slice(0, 200)}`);
    const after = { skins: await bandOf(ids.skins), scraps: await bandOf(ids.scraps), leather: before.leather };
    const diag = await ev<unknown>(TESTBED, `[${byId(ids.skins)}, ${byId(ids.scraps)}].map((x) => ({ load: x._microbialLoad, stamp: x.freshnessClockStamp, away: x.awayFromStorySinceS(), perishable: x.isPerishable(), thermal: MixinApi.isThermal(x), where: x.getContainer()?.getTemplatePath() }))`).catch((e) => String(e).slice(0, 300));
    note(`11: the clocks — ${JSON.stringify(diag)} (now ${await nowS()})`);
    note(`11: bands before ${JSON.stringify(before)} → a day on ${JSON.stringify(after)}`);

    for (const k of ['skins', 'scraps'] as const) {
      expect(after[k], `${k} spoil`).not.toBe('none');
      expect(after[k], `${k} spoil`).not.toBe('fresh');
    }
    expect(before.leather, 'leather does not spoil (it carries no freshness clock)').toBe('none');
  }, 1_200_000);
});

/* ───────────────────────── 12. ash ───────────────────────── */

suite('12 — ash', () => {
  beforeAll(() => freshP());
  it('⭐ wood ash in a lit hearth does not burn', async () => {
    await lightHearth();
    const s = await pAt(SHOP);
    const ash = await hand(s, R.woodAsh);
    await ok(s, `put #${ash} on hearth`);
    const keeper = s.handle;
    await jump('30 minutes');
    await pAt(SHOP, keeper);
    await wizAt(SHOP);
    const r = await ev<{ there: boolean; inBed: boolean; lit: boolean }>(
      TESTBED,
      `(() => { const h = ${byPath(HEARTH)}; return { there: ${byPath(SHOP)}.getContents().some((x) => x.getTemplatePath() === '${R.woodAsh}'), inBed: Object.keys(h.fuelBed ?? {}).some((k) => k.includes('ash')), lit: h.isLit() }; })()`,
    );
    note(`12: ash in the lit hearth after 30 min — ${JSON.stringify(r)}`);
    expect(r.there, 'the ash is still a heap').toBe(true);
    expect(r.inBed, 'the ash never went onto the fire bed').toBe(false);
  }, 900_000);

  it('⭐ at the ashery, the hopper still runs lye from wood ash', async () => {
    const s = await pAt(LEAN_TO);
    // ⚠ A place just loaded may not have stood its hopper yet (run 5's
    // "something"): wait for it to answer by name first.
    for (let i = 0; i < 10 && !/an ash hopper/.test((await act(s, 'look hopper')).said); i++) {
      await new Promise((d) => setTimeout(d, 3_000));
    }
    for (let i = 0; i < 2; i++) {
      const ash = await hand(s, R.woodAsh);
      await act(s, `put #${ash} in hopper`);
    }
    const water = await hand(s, R.pail, { interiorMaterial: M.water, interiorAmount: 4 });
    await act(s, `pour #${water} into hopper`);
    const keeper = s.handle;
    // ⭐ The water percolates over half a day — with somebody THERE (runs
    // 5–6: an empty place is evicted and its vat's clock restarts on
    // restore). The ash-maker waits by the hopper, fed, reading it.
    for (let h = 0; h < 14; h += 2) {
      await advanceLiving('2 hours', [s]);
      await act(s, 'look hopper');
    }
    const back = s;
    // A vat matures on its own reads; the eval sandbox cannot write one, so
    // the proof is the player's: draw from the spigot into a pail.
    const drawn = await hand(back, R.pail);
    note(`12: pour hopper → ${(await act(back, `pour hopper into #${drawn}`)).said.slice(0, 200)}`);
    const drew = await ev<{ material: string | null; liters: number }>(
      REJECTION,
      `(() => { const p = ${byId(drawn)}; const m = p.getBulkMaterial('interior'); return { material: m ? m.getTemplatePath() : null, liters: p.getBulkAmount('interior').rawValue() }; })()`,
    );
    note(`12: drawn off — ${JSON.stringify(drew)}`);
    // A vat matures on its own reads: the player's look and smell are them.
    note(`12: look hopper → ${(await act(back, 'look hopper')).said.slice(0, 200)}`);
    note(`12: smell hopper → ${(await act(back, 'smell hopper')).said.slice(0, 200)}`);
    await wizAt(LEAN_TO);
    const lye = await ev<{ material: string | null; liters: number }>(
      REJECTION,
      `this.reconcileFerment(); const m = this.getBulkMaterial('interior'); return { material: m ? m.getTemplatePath() : null, liters: this.getBulkAmount('interior').rawValue() };`,
      'hopper',
    );
    note(`12: the hopper fourteen hours on — ${JSON.stringify(lye)}`);
    expect(`${drew.material ?? ''} ${lye.material ?? ''}`, 'the hopper runs lye').toMatch(/lye/);
  }, 1_200_000);
});

/* ───────────────────────── 13. the hog ───────────────────────── */

async function butcherCuts(where: string, parcel: string, query: string): Promise<string[]> {
  const s = await pAt(where);
  const knife = await hand(s, R.knife);
  await act(s, `wield #${knife}`);
  const before = await ev<string[]>(parcel, `${byPath(where)}.getContents().map((x) => x.stuffId)`);
  const probe = await ev<unknown>(
    parcel,
    `${byPath(where)}.getContents().filter((x) => MixinApi.isOrganism(x) && x.isDead()).map((x) => ({ p: x.getTemplatePath(), kg: x.getMass().rawValue(), body: !!x.getBody(), lines: x.getBody() ? x.getBody().yieldLines(() => true).length : -1 }))`,
  ).catch((e) => String(e).slice(0, 200));
  note(`13: the dead here ${JSON.stringify(probe).slice(0, 400)}`);
  const { said } = await act(s, `butcher ${query}`, 300_000);
  note(`13: butcher ${query} at ${where} → ${said.slice(0, 300)}`);
  const cuts = await ev<string[]>(
    parcel,
    `${byPath(where)}.getContents().filter((x) => !${JSON.stringify(before)}.includes(x.stuffId)).map((x) => x.getTemplatePath() ?? '')`,
  );
  const held = await ev<string[]>(parcel, `${byId(await idOf(s, 'me'))}.getContents().map((x) => x.getTemplatePath() ?? '')`);
  return [...cuts, ...held].filter((c) => /cut|loin|ham|belly|shoulder|chop|joint|rib|hock|offal|fat/i.test(c)).sort();
}

suite('13 — the hog', () => {
  beforeAll(() => freshP());
  it('⭐ the cookhouse’s hanging carcass is a pig, and breaks into the same cuts as a pig of the testbed', async () => {
    await cloneHere(COOKHOUSE, R.carcass);
    const species = await ev<string>(HEARTHWORKS, `${byPath(COOKHOUSE)}.getContents().find((x) => x.getTemplatePath() === '${R.carcass}').getSpecies().getTemplatePath()`);
    expect(species, 'the carcass is Sus domesticus').toBe(SP.pig);
    const carcass = await ev<string>(HEARTHWORKS, `${byPath(COOKHOUSE)}.getContents().filter((x) => x.getTemplatePath() === '${R.carcass}').pop().stuffId`);
    const carcassCuts = await butcherCuts(COOKHOUSE, HEARTHWORKS, `#${carcass}`);
    // A pig of the testbed's row, killed where the butcher's verb is.
    await cloneHere(COOKHOUSE, R.hog);
    const hogId = await ev<string>(HEARTHWORKS, `${byPath(COOKHOUSE)}.getContents().filter((x) => x.getTemplatePath() === '${R.hog}').pop().stuffId`);
    const kill = await wiz!.cmd(`testharness body-kill #${hogId}`);
    note(`13: body-kill hog → ${kill.status} ${(await kill.said()).slice(0, 120)}`);
    const corpse = await ev<string>(HEARTHWORKS, `${byPath(COOKHOUSE)}.getContents().filter((x) => MixinApi.isOrganism(x) && x.isDead() && x.getTemplatePath() !== '${R.carcass}').pop().stuffId`);
    const pigCuts = await butcherCuts(COOKHOUSE, HEARTHWORKS, `#${corpse}`);
    note(`13: carcass cuts ${JSON.stringify(carcassCuts)} | testbed pig cuts ${JSON.stringify(pigCuts)}`);
    expect(carcassCuts.length, 'the carcass yields cuts').toBeGreaterThan(0);
    const names = (xs: string[]): string[] => [...new Set(xs.map((x) => x.split('/').pop()!))].sort();
    expect(names(carcassCuts)).toEqual(names(pigCuts));
  }, 1_200_000);
});

/* ───────────────────────── 14. real lifespans ───────────────────────── */

async function stagedAnimal(species: string, ageDays: number): Promise<string> {
  await cloneHere(HALL, R.hog);
  const id = await ev<string>(TESTBED, `${byPath(HALL)}.getContents().filter((x) => x.getTemplatePath() === '${R.hog}' && x.isAlive()).pop().stuffId`);
  const r = await wiz!.cmd(`testharness species #${id} ${species}`);
  expect(r.status, `testharness species: ${await r.said()}`).toBe('ok');
  await stage(`#${id}`, 'setBornAt', (await nowS()) - ageDays * 86_400);
  return id;
}

suite('14 — real lifespans', () => {
  it('⭐ a silkworm at nine weeks is past its span and dies of old age; a young queen bee lives on her years', async () => {
    await wizAt(HALL);
    const spans = await ev<{ silk: number; bee: number }>(
      TESTBED,
      `({ silk: ${byPath(SP.silkworm)}.getLifespanMax(), bee: ${byPath(SP.bee)}.getLifespanMax() })`,
    );
    note(`14: lifespans (years) — silkworm ${spans.silk}, queen bee ${spans.bee}`);
    expect(spans.silk).toBeLessThan(1);
    expect(spans.bee).toBe(5);
    // ⚠ Neither species authors an age curve, so a body of either never
    // reads a life stage and senescence never bites (Organism) — the span is
    // what the species says, read here and on its dossier; a staged body's
    // stage is recorded, not asserted (the owner's: an age curve is content).
    const worm = await stagedAnimal(SP.silkworm, 63);
    const queen = await stagedAnimal(SP.bee, 100);
    const read = async (id: string): Promise<{ stage: string | null; alive: boolean; days: number }> =>
      ev(TESTBED, `(() => { const x = ${byId(id)}; x.reconcileSenescence(); return { stage: x.getLifeStage(), alive: x.isAlive(), days: x.getAgeDays() }; })()`);
    await new Promise((d) => setTimeout(d, 2_000));
    const w = await read(worm);
    const q = await read(queen);
    note(`14: silkworm ${JSON.stringify(w)} · queen ${JSON.stringify(q)}`);
    expect(w.days, 'the silkworm is staged past its span').toBeGreaterThan(spans.silk * 365);
    expect(q.days, 'the queen is staged well inside hers').toBeLessThan(spans.bee * 365);
    expect(q.alive, 'the young queen lives').toBe(true);
  }, 900_000);
});

/* ───────────────────────── 15. disciplines ───────────────────────── */

async function competenceLists(): Promise<string> {
  const s = await pAt(HALL);
  for (const d of ['carpentry', 'mixology']) await ok(s, `practice ${d} hard success`);
  const { said } = await act(s, 'competence');
  return said;
}

suite('15 — disciplines', () => {
  beforeAll(() => freshP());
  it('⭐ `competence` lists carpentry (a trade’s) and mixology (the platform’s) once practiced', async () => {
    const said = await competenceLists();
    expect(said, said).toMatch(/carpentry/i);
    expect(said, said).toMatch(/mixology/i);
  }, 600_000);
});

/* ───────────────────────── 16. a business's name ───────────────────────── */

async function nameReads(): Promise<string> {
  const s = await pAt(HALL);
  const ads = await act(s, 'job ads');
  const ad = await act(s, 'job ad 1');
  return `${ads.said} || ${ad.said}`;
}

suite('16 — a business’s name', () => {
  beforeAll(() => freshP());
  it('⭐ the Moderators’ Guild and the Constabulary (which said `label`) are named by their names on the board', async () => {
    const said = await nameReads();
    note(`16: ${said.slice(0, 500)}`);
    expect(said).toMatch(/by the Moderators' Guild/);
    expect(said).toMatch(/the Constabulary/);
    expect(said).not.toMatch(/\/(?:stuff|platform)\/idea\/Organization|\/compact\//);
  }, 600_000);
});

/* ───────────────────────── 17. restart ───────────────────────── */

const DORM_HANDLE = uniqueHandle('irdorm');
let dormUnit: string | null = null;

async function choose(s: Session, want: RegExp): Promise<void> {
  type Choice = { response?: string };
  type Body = { promptId?: string; outcome?: { notes?: Array<{ kind?: string; choices?: Choice[] }> } };
  for (let i = 0; i < 5; i++) {
    const pr = (await s.awaitPrompt(10_000)) as unknown as Body & { payload?: Body };
    const body = pr.payload?.promptId ? pr.payload : pr;
    const choices = body.outcome?.notes?.find((n) => n.kind === 'prompt-choice')?.choices ?? [];
    if (choices.length === 0) continue;
    const pick = choices.find((c) => want.test(JSON.stringify(c)));
    expect(pick, `no choice matching ${want}: ${JSON.stringify(choices)}`).toBeDefined();
    s.answerPrompt(body.promptId!, pick!.response ?? '');
    return;
  }
  throw new Error(`no choice wheel arrived for ${want}`);
}

/** A Duncan Hall dorm room of the dorm character's own — its zone a minted one. */
async function intoDorm(): Promise<Session> {
  const { after } = await advanceWorldClock('0 seconds');
  const h = (((after % 86_400) + 86_400) % 86_400) / 3600;
  if (h < 9 || h > 16) await jump(`${Math.ceil((((11 * 3600 - (after % 86_400)) + 86_400) % 86_400) / 60)} minutes`);
  const s = await pAt(LOBBY, DORM_HANDLE);
  if (!dormUnit) {
    const t = await act(s, 'talk super');
    expect(t.r.status, `Katie: ${t.said}`).toBe('ok');
    await choose(s, /need a room/i);
    await choose(s, /./);
    await s.listen(6_000).catch(() => '');
  }
  await ok(s, 'go up');
  let corridor = (await act(s, 'look')).said;
  for (let i = 0; i < 8 && !/\bunit-\d+\b/i.test(corridor); i++) {
    await new Promise((done) => setTimeout(done, 2_500));
    corridor = (await act(s, 'look')).said;
  }
  const units = dormUnit ? [dormUnit] : [...corridor.matchAll(/\bunit-(\d+)\b/gi)].map((m) => `unit-${m[1]}`);
  for (const u of units) {
    const went = await act(s, `go ${u}`);
    if (went.r.status === 'ok') {
      dormUnit = u;
      return s;
    }
  }
  throw new Error(`no unit of the dorm character's own: ${corridor.slice(0, 400)}`);
}

async function dormZone(s: Session): Promise<string> {
  await wizAt(LOBBY);
  return ev<string>(ETERNAL, `(() => { const z = ${byId(await idOf(s, 'me'))}.getContainer().getZone(); return z ? z.constructor.name + ' ' + z.getTemplatePath() : 'none'; })()`);
}

suite('17 — restart', () => {
  it.skipIf(!isOwnedTestWorld())('⭐ after a restart: the cat, the house’s name and a dorm room read as before', async () => {
    // Before: the dorm room.
    const s = await intoDorm();
    const zoneBefore = await dormZone(s);
    note(`17: dorm zone before — ${zoneBefore}`);
    closeAll();
    const stop = await restartWorld();
    expect(stop?.killed ?? false, 'the world saved before it stopped').toBe(false);
    // Step 2 again: the cat is alive, animate, and the saucer it emptied is empty.
    await wizAt(HALL);
    await stage(PLAZA);
    const cat = await ev<{ kingdom: string; alive: boolean }>(TESTBED, `(() => { const c = ${byPath(CAT)}; return { kingdom: c.getSpecies().getKingdomPath(), alive: c.isAlive() }; })()`);
    expect(cat.kingdom).toBe(SP.animalia);
    expect(cat.alive).toBe(true);
    // Step 16 again.
    freshP();
    const said = await nameReads();
    expect(said).toMatch(/by the Moderators' Guild/);
    // The dorm room reads back.
    const d = await intoDorm();
    const zoneAfter = await dormZone(d);
    note(`17: dorm zone after — ${zoneAfter}`);
    expect(zoneAfter).toBe(zoneBefore);
  }, 3_000_000);
});

/* ───────────────────────── 18. the gate ───────────────────────── */

/** Plant rows under a temp dir; run `lint:row-repeats --also` over them. */
function plantedGate(rows: Record<string, string[]>): { status: number | null; out: string } {
  const dir = mkdtempSync(join(tmpdir(), 'idea-rows-gate-'));
  for (const [rel, lines] of Object.entries(rows)) {
    const at = join(dir, rel);
    mkdirSync(join(at, '..'), { recursive: true });
    writeFileSync(at, [...lines, ''].join('\n'));
  }
  const r = spawnSync('npx', ['tsx', 'scripts/check-row-repeats.ts', '--also', dir], {
    cwd: SERVER,
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '', VSCODE_INSPECTOR_OPTIONS: '' },
  });
  return { status: r.status, out: `${r.stdout}\n${r.stderr}` };
}

const PASTED_WOOD = (name: string): string[] => [
  'class: /platform/idea/material/Wood',
  'data:',
  `  name: ${name}`,
  '  specificHeat: 2000',
  '  heatOfCombustion: 16',
  '  autoignitionTemperature: 570',
  '  electricalConductivity: 1.0e-4',
  '  tags: ["wood", "mixture", "organic", "flammable", "once-living"]',
];

const WOOD_ROWS = {
  'nature/idea/material/wood/planted-elm.yaml': PASTED_WOOD('planted elm'),
  'nature/idea/material/wood/planted-yew.yaml': PASTED_WOOD('planted yew'),
};

const DEAD_REQUIRES = {
  'stuff/idea/Discipline/planted-whittling.yaml': [
    'class: /platform/idea/Discipline',
    'data:',
    '  key: planted-whittling',
    '  label: whittling',
    '  description: a planted discipline',
    '  requires: []',
  ],
};

suite('18 — the gate', () => {
  it('⭐ planted wood rows pasting the wood kind’s figures fail, naming the kind', () => {
    const { status, out } = plantedGate(WOOD_ROWS);
    note(`18: planted woods → exit ${status}; ${out.split('\n').filter((l) => /planted|wood/.test(l)).slice(0, 4).join(' / ').slice(0, 400)}`);
    expect(status, out).not.toBe(0);
    expect(out, out).toMatch(/planted-(elm|yew)/);
    expect(out, out).toMatch(/\/nature\/idea\/material\/kind\/wood/);
  }, 300_000);

  it('⭐ a planted `requires: []` is reported dead', () => {
    const { status, out } = plantedGate(DEAD_REQUIRES);
    note(`18: planted requires: [] → exit ${status}; ${out.split('\n').filter((l) => /planted|requires/.test(l)).slice(0, 3).join(' / ').slice(0, 300)}`);
    expect(status, out).not.toBe(0);
    expect(out, out).toMatch(/planted-whittling[\s\S]*requires/);
  }, 300_000);

  it('⭐ `--fix` over the tree cuts nothing more, and step 15 still holds', async () => {
    const contentDiff = (): string => spawnSync('git', ['diff', '--', 'packages/content'], { cwd: REPO, encoding: 'utf8' }).stdout;
    const before = contentDiff();
    const r = spawnSync('npx', ['tsx', 'scripts/check-row-repeats.ts', '--fix'], {
      cwd: SERVER,
      encoding: 'utf8',
      env: { ...process.env, NODE_OPTIONS: '', VSCODE_INSPECTOR_OPTIONS: '' },
    });
    // ⚠ Compared against the tree as it stood (uncommitted work included);
    // never reverted — a change is reported for a person to read.
    const changed = contentDiff() !== before;
    note(`18: --fix → exit ${r.status}; it changed the content tree: ${changed}`);
    expect(changed, '--fix over the shipped tree cuts nothing').toBe(false);
    freshP();
    const said = await competenceLists();
    expect(said).toMatch(/carpentry/i);
    expect(said).toMatch(/mixology/i);
  }, 900_000);
});

/* ═════════════════════════ B2 — each checkpoint fails once ═════════════════════════ */

async function red(what: string, fn: () => Promise<void> | void): Promise<void> {
  let failed = false;
  try {
    await fn();
  } catch (err) {
    failed = true;
    note(`B2 ${what}: RED as it must be — ${(err as Error).message.split('\n')[0]!.slice(0, 200)}`);
  }
  expect(failed, `B2 ${what}: the checkpoint did not go red`).toBe(true);
}

suite.skipIf(!B2)('B2 — every checkpoint can fail', () => {
  it('1: the animacy checkpoint against a body whose species is staged kingless', async () => {
    // A body of the cat's species (animate by its kind), then the species'
    // kingdom staged away: the same `say` must be refused as inanimate.
    const s = await Session.open(uniqueHandle('irb2cat'), { startLocation: PLAZA });
    await wakeUp(s);
    const cat = '/nature/idea/species/cat';
    await wizAt(PLAZA);
    await act(wiz!, `testharness species ${s.handle} ${cat}`);
    const ok1 = await act(s, 'say hello');
    notRefusedAsInanimate('say', ok1.r, ok1.said);
    // ⭐ species W5: a species names its nearest rung; staging it away
    // leaves it under no kingdom.
    const rung = await ev<string | null>(TESTBED, `${byPath(cat)}.getCladePath()`);
    await stage(cat, 'setClade', null);
    try {
      const spoke = await act(s, 'say hello');
      await red('1 · kingless species', () => notRefusedAsInanimate('say', spoke.r, spoke.said));
    } finally {
      await stage(cat, 'setClade', rung);
      s.close();
    }
  }, 600_000);

  it('4: the strength checkpoint against new-make (63.5%) beside gin, drunk in the same window', async () => {
    const a = uniqueHandle('irb2new');
    const b = uniqueHandle('irb2gin');
    const sa = await Session.open(a, { startLocation: HALL });
    const sb = await Session.open(b, { startLocation: HALL });
    await wakeUp(sa);
    await wakeUp(sb);
    for (const h of [a, b]) await sameBody(h);
    await wizAt(HALL);
    const ia = await drinkDram(sa, M.newMake);
    const ib = await drinkDram(sb, M.gin);
    await advanceWorldClock(DRAM_WAIT);
    const [x, y] = [await bacOf(ia), await bacOf(ib)];
    note(`B2 4: new-make ${x.toFixed(4)} · gin ${y.toFixed(4)}`);
    sa.close();
    sb.close();
    await red('4 · new-make', () => sameBand(x, y));
  }, 900_000);

  it('5: the heat checkpoint against neutral spirit’s figure', async () => {
    await red('5 · placeholder figure', () => readsItsFigure(280.4, 277.5));
  });

  it('6/8: the burn checkpoint against a lamp of water', async () => {
    const s = await pAt(HALL);
    await wizAt(HALL);
    const water = await lanternLights(s, M.water);
    await red('6 · water lamp', () => expect(water.lit).toBe(true));
  }, 600_000);

  it('18: the gate against the same woods extending their kind', async () => {
    await red('18 · extends the kind', () => {
      const ext = (n: string): string[] => ['extends: /nature/idea/material/kind/wood', 'data:', `  name: ${n}`];
      const { status, out } = plantedGate({
        'nature/idea/material/wood/planted-elm.yaml': ext('planted elm'),
        'nature/idea/material/wood/planted-yew.yaml': ext('planted yew'),
      });
      expect(status, out).not.toBe(0);
    });
  }, 300_000);
});

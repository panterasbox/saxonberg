/**
 * ⭐ Place rows, driven — the blocking drive of the place-rows build
 * (requirements § The drive, steps 1–8 and the gate). Rooms now inherit
 * their walls and roof from a construction kind or their building's
 * premises row, and daylight's color is the sky's: this drive walks the
 * rebuilt rooms by day and by night, reads what they are built of, checks
 * that no parent row became a place, restarts the world, and reads them
 * again. Every step is `instant` and `staged` (the clock set, the weather
 * pinned clear, a wizard placed); no step waits on the clock.
 */

import { spawnSync } from 'child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, advanceWorldClock, declareFile, isOwnedTestWorld, plain, restartWorld } from '../src/harness';

export const DIRTY_REASON =
  'moves the world clock to noon and midnight, pins the weather clear in three localities, and restarts an owned world (step 8)';

declareFile({
  file: 'place-rows.dirty.wire.test.ts',
  packs: ['platform', 'generic-objects', 'base-library', 'water', 'terminus', 'hearts-delight', 'test-fixtures'],
  dirtyReason: DIRTY_REASON,
});

const SERVER = fileURLToPath(new URL('../../server', import.meta.url));

const YARDS = '/world/terminus/city/goods-yards';
const DELIGHT = '/world/terminus/country/hearts-delight';
const WILDS = '/world/newbie-wilds';

const SUGAR = `${YARDS}/sugar-house/place`;
const CURING = `${SUGAR}/ground/curing-house`;
const BOILING = `${SUGAR}/ground/boiling-floor`;
const WORKS_FLOOR = `${YARDS}/rubber-works/place/ground/works/floor`;
const FARMSTEAD_YARD = `${DELIGHT}/place/farmstead-yard`;
const STEADING_YARD = `${WILDS}/steading/yard`;

const BRICK = '/stuff/idea/material/ceramic/brick';
const SLATE = '/stuff/idea/material/rock/slate';

/** Every parent row the build added — none may be a place. */
const PARENTS = [
  '/stuff/place/open-ground',
  '/stuff/place/brick-and-slate',
  '/stuff/place/thick-brick-and-slate',
  '/stuff/place/timber-shed',
  '/stuff/place/stone-steading',
  '/stuff/place/sawdust-packed',
  '/stuff/place/granite-and-slate',
  `${SUGAR}/premises`,
  `${YARDS}/rubber-works/place/premises`,
  '/world/terminus/city/market/bathhouse/place/premises',
  '/world/terminus/city/terminal/place/premises',
  '/world/terminus/country/waponi-woo/boiling-house/place/premises',
];

const COLD = /cold and blue, the colou?r of a north window/;
/** The two words `analyze light` uses for a place too dark to work in. */
const DARK = /pitch dark|barely enough to move by/;
const WORKABLE = /enough to work by|good working light|bright|glaring/;

let wiz: Session;

/** An eval under `parcel`, answered as parsed JSON (the agent-rows shape). */
async function ev<T = unknown>(expr: string, parcel: string): Promise<T> {
  const r = await wiz.cmd(`eval --parcel ${parcel} JSON.stringify(${expr})`);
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

const placeAt = (p: string): string => `StuffApi.findByTemplatePath('${p}')`;

/** Move the clock forward to `hour`:00 (today, or tomorrow if it has passed). */
async function toHour(hour: number): Promise<void> {
  const { after } = await advanceWorldClock('0 seconds');
  const tod = ((after % 86_400) + 86_400) % 86_400;
  const wait = (hour * 3600 - tod + 86_400) % 86_400;
  if (wait === 0) return;
  // ⭐ The body is logged out across the jump: an offline body is frozen,
  // so twelve game hours neither tire nor starve it (workflow.md § No merge
  // waits on the clock). Every caller `goto`s next.
  wiz.close();
  await advanceWorldClock(`${Math.ceil(wait / 60)} minutes`);
  await sessionOpen();
}

/** Places whose locality this drive has pinned clear (unpinned after). */
const pinned = new Set<string>();

/**
 * Go to `place` and hold its locality's sky clear, so a noon read is the
 * sky's and not a storm's. ⚠ The pin wants the place loaded, so it is set
 * from inside it, on arrival.
 */
const parcelOf = (place: string): string =>
  place.startsWith(DELIGHT) ? DELIGHT : place.startsWith(WILDS) ? WILDS : YARDS;

async function goto(place: string): Promise<void> {
  // ⚠ `goto <path>` finds only a LIVE place (an MQL path seed). A place
  // nobody has loaded yet is stood in by logging in THERE — the start
  // location loads it, as arriving would (loading it from a sandboxed
  // eval trips the jurisdiction check on its props).
  if (await ev<boolean>(`${placeAt(place)} != null`, parcelOf(place))) {
    const r = await wiz.cmd(`goto ${place}`);
    expect(r.status, await r.said()).toBe('ok');
  } else {
    wiz.close();
    await sessionOpen(place);
  }
  if (!pinned.has(place)) {
    const pin = await wiz.cmd('testharness weather-pin clear');
    expect(pin.status, await pin.said()).toBe('ok');
    pinned.add(place);
  }
}

async function analyzeLight(): Promise<string> {
  const said = plain(await (await wiz.cmd('analyze light')).said()).replace(/\s+/g, ' ');
  if (!/Light at/.test(said)) {
    // Diagnose rather than guess: is the body awake, and is the verb there?
    console.log('[drive] analyze light said:', said);
    console.log('[drive] look:', plain(await wiz.prose('look')).slice(0, 300));
    console.log('[drive] help analyze:', plain(await wiz.prose('help analyze')).slice(0, 300));
  }
  return said;
}

/** What the place is built of and whether the sky reaches it — one eval. */
interface Built {
  enclosure: unknown;
  roof: unknown;
  rain: boolean | null;
  sky: boolean | null;
}
async function built(place: string, parcel: string): Promise<Built> {
  return ev<Built>(
    `(() => { const p = ${placeAt(place)}; const x = BiomeApi.exposureOf(p);` +
      ` return { enclosure: p.getEnclosure(), roof: p.getRoof(),` +
      ` rain: x ? x.rainReaches() : null, sky: x ? x.skyVisible() : null }; })()`,
    parcel,
  );
}

const material = (spec: unknown): string | undefined =>
  (Array.isArray(spec) ? spec[0] : spec as { material?: string } | null)?.material;

async function sessionOpen(startLocation: string = CURING): Promise<void> {
  wiz = await Session.open('founder', {
    startLocation,
    wizard: true,
    committees: [YARDS, DELIGHT, WILDS],
  });
}

beforeAll(async () => {
  await sessionOpen();
  // `analyze light` names the light's color only to a competent eye (the
  // reading's discipline is awareness).
  for (let i = 0; i < 10; i++) await wiz.cmd('practice awareness hard success');
}, 600_000);

afterAll(async () => {
  for (const at of pinned) {
    await wiz?.cmd(`testharness weather-unpin --at ${at}`).catch(() => undefined);
  }
  wiz?.close();
});

/** Step 1's reading, reused by step 8. */
async function curingHouseByDay(): Promise<void> {
  await toHour(12);
  await goto(CURING);
  const look = plain(await wiz.prose('look'));
  expect(look, look).toMatch(/racked from end to end with stands/);
  const light = await analyzeLight();
  expect(light, light).toMatch(WORKABLE);
  expect(light, light).toMatch(COLD);
}

/** Step 2's reading, reused by step 8: brick under slate, and rain stays out. */
async function curingHouseBuilt(): Promise<void> {
  const b = await built(CURING, YARDS);
  expect(material(b.enclosure), JSON.stringify(b)).toBe(BRICK);
  expect(material(b.roof), JSON.stringify(b)).toBe(SLATE);
  expect(b.rain, JSON.stringify(b)).toBe(false);
}

/** Step 4's reading, reused by step 8: open ground under the sky's own light. */
async function farmsteadYardByDay(): Promise<void> {
  await toHour(12);
  await goto(FARMSTEAD_YARD);
  const light = await analyzeLight();
  expect(light, light).toMatch(WORKABLE);
  expect(light, light).toMatch(COLD);
  const b = await built(FARMSTEAD_YARD, DELIGHT);
  expect(b.sky, JSON.stringify(b)).toBe(true);
  expect(b.rain, JSON.stringify(b)).toBe(true);
}

suite('1 — the window-lit interior by day', () => {
  it('⭐ the curing house reads as before, lit by the sky at the sky’s color', curingHouseByDay, 300_000);
});

suite('2 — its walls and roof', () => {
  it('⭐ brick under slate, inherited from its premises, and rain does not reach it', curingHouseBuilt, 120_000);
});

suite('3 — the same room at night', () => {
  it('⭐ at midnight the curing house is too dark to work in', async () => {
    await toHour(0);
    await goto(CURING);
    const light = await analyzeLight();
    expect(light, light).toMatch(DARK);
  }, 300_000);
});

suite('4 — open ground', () => {
  it('⭐ the farmstead yard: daylight at the sky’s color, open above and to the rain', farmsteadYardByDay, 300_000);
});

suite('5 — an outdoor place at night', () => {
  it('⭐ the steading yard, open ground in the Wilds, is dark at midnight', async () => {
    await toHour(0);
    await goto(STEADING_YARD);
    const light = await analyzeLight();
    expect(light, light).toMatch(DARK);
    const b = await built(STEADING_YARD, WILDS);
    expect(b.enclosure, JSON.stringify(b)).toBe('none');
    expect(b.roof, JSON.stringify(b)).toBe('none');
  }, 300_000);
});

suite('6 — a second premises', () => {
  it('⭐ the rubber works floor: brick under slate, lit through its windows by day', async () => {
    await toHour(12);
    await goto(WORKS_FLOOR);
    const light = await analyzeLight();
    expect(light, light).toMatch(WORKABLE);
    expect(light, light).toMatch(COLD);
    const b = await built(WORKS_FLOOR, YARDS);
    expect(material(b.enclosure), JSON.stringify(b)).toBe(BRICK);
    expect(material(b.roof), JSON.stringify(b)).toBe(SLATE);
    expect(b.rain, JSON.stringify(b)).toBe(false);
  }, 300_000);
});

suite('7 — no parent is a place', () => {
  it('⭐ no kind or premises is a live place', async () => {
    // (That none is a map node or a way's destination is the registry's and
    // `lint:location-graph`'s, unit-tested; the map below is what a person sees.)
    for (const p of PARENTS) {
      expect(await ev<boolean>(`${placeAt(p)} != null`, YARDS), p).toBe(false);
    }
  }, 300_000);

  it('⭐ cloning a premises is refused: a kind, not a thing', async () => {
    const r = await wiz.cmd(`clone ${SUGAR}/premises --here`);
    const said = await r.said();
    expect(said, said).toMatch(/is a kind, not a thing/);
    expect(r.status).not.toBe('ok');
  }, 120_000);

  it('⭐ walked, the sugar house is on the map with no premises; `route` finds the rebuilt room', async () => {
    await goto(BOILING);
    for (const dir of ['north', 'south']) {
      const r = await wiz.cmd(dir);
      expect(r.status, `${dir}: ${await r.said()}`).toBe('ok');
    }
    // (The sugar house's rooms carry no address, so the map lists them under
    // no locality — as shipped. What it must never list is a premises.)
    const map = plain(await wiz.prose('map'));
    expect(map, map).toMatch(/You have a map of/);
    expect(map, map).not.toMatch(/premises/i);
    const r = await wiz.cmd('route to the curing house');
    const notes = (r.notes as Array<{ kind: string }> | undefined) ?? [];
    expect(notes.some((n) => n.kind === 'route-plan'), await r.said()).toBe(true);
  }, 300_000);
});

suite('8 — restart', () => {
  it.skipIf(!isOwnedTestWorld())('⭐ after a restart, steps 1, 2 and 4 read the same', async () => {
    await restartWorld();
    wiz.close();
    await sessionOpen();
    await curingHouseByDay();
    await curingHouseBuilt();
    await farmsteadYardByDay();
  }, 2_000_000); // ⚠ a restart under load outlasted 300 s on agent-rows' drive
});

suite('+ the gate', () => {
  it('⭐ a planted room pasting brick and slate fails, naming the kind to extend', () => {
    const dir = mkdtempSync(join(tmpdir(), 'place-rows-'));
    const at = join(dir, 'world', 'testbed', 'place');
    mkdirSync(at, { recursive: true });
    writeFileSync(
      join(at, 'pasted.yaml'),
      'class: /platform/place/Hall\ndata:\n' +
        `  enclosure: { material: ${BRICK}, thicknessM: 0.23 }\n` +
        `  roof: { material: ${SLATE}, thicknessM: 0.01 }\n`,
    );
    const r = spawnSync('npx', ['tsx', 'scripts/check-row-repeats.ts', '--also', dir], {
      cwd: SERVER,
      encoding: 'utf8',
      env: { ...process.env, NODE_OPTIONS: '', VSCODE_INSPECTOR_OPTIONS: '' },
    });
    const out = `${r.stdout}\n${r.stderr}`;
    expect(r.status, out).not.toBe(0);
    expect(out, out).toMatch(/\/world\/testbed\/place\/pasted.*extend `\/stuff\/place\/brick-and-slate`/);
  }, 300_000);
});

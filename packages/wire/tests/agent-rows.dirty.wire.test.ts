/**
 * ⭐⭐ Agent rows, driven — the blocking drive of agent-rows (requirements
 * § The drive; plan § Test & gate strategy), the scaffold half: everything
 * the testbed can stand in for, plus the two gate steps. The steps whose
 * SUBJECT is shipped content (the bar, the dairy, the mule, the frog) are
 * `agent-rows-content.dirty.wire.test.ts`.
 *
 * What it proves in a running world, that `rows:diff` cannot: a row that
 * states only its own still mints a whole creature — alive, dressed by its
 * kind, fending for itself — and the gate stops the copying it exists for.
 *
 * Steps (requirements numbering):
 *   2  working people work as before        short   · player (the smith)
 *   3  animals read as before               instant · player (the cat)
 *   4  a fish is still a fish               staged
 *   5  a new person from the kind alone     staged
 *   6  a new animal from its kind alone     staged
 *   7  a kind can't be cloned               instant · staged
 *   8  the gate stops a copied dead line    instant · staged
 *   9  the gate counts a pasted value       instant · staged
 *   10 restart                              short   · staged (owned world)
 *
 * There is no soak drive: nothing here runs on the clock.
 */

import { spawnSync } from 'child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  isOwnedTestWorld,
  restartWorld,
  standIn,
  advanceWorldClock,
} from '../src/harness';

export const DIRTY_REASON =
  'clones a named fixture person (a singleton) and leaves it standing, ' +
  'douses and relights the works forge, drinks from the testbed cistern, ' +
  'and moves the world clock — a second run meets the clone it left';

declareFile({
  file: 'agent-rows.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'species-and-names', 'trade-fishing'],
  dirtyReason: DIRTY_REASON,
});

const SERVER = fileURLToPath(new URL('../../server', import.meta.url));
const TESTBED = '/world/testbed';
const PLAZA = '/world/testbed/place/plaza';
const WORKS = '/world/testbed/place/works';
const SMITH = '/world/testbed/agent/smith';
const JACKET = '/stuff/thing/clothes/field-jacket';
const PERSON_KIND_CLOTHES = [
  '/stuff/thing/clothes/canvas-shoes',
  '/stuff/thing/clothes/jumper',
  '/stuff/thing/clothes/student-shirt',
  '/stuff/thing/clothes/student-trousers',
];

let wiz: Session;
let founder: Session;
let fisher: Session;

/** Run one EXPRESSION in `parcel` and hand back its JSON value (the agent-taxonomy drive's `ev`). */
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
const byId = (id: string): string => `StuffApi.findById('${id}')`;

async function hour(): Promise<number> {
  const m = /(\d\d):\d\d/.exec(await wiz.prose('testharness clock'));
  if (!m) throw new Error('clock unreadable');
  return Number(m[1]);
}
async function advanceTo(h: number): Promise<void> {
  const by = (h - (await hour()) + 24) % 24 || 24;
  await advanceWorldClock(`${by}h`);
}

/** `clone <row> --here` by `s`, returning the clone's id. */
async function cloneHere(path: string, s: Session = wiz): Promise<string> {
  const said = await (await s.cmd(`clone ${path} --here`)).said();
  const id = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1] ?? '';
  expect(id, said).not.toBe('');
  return id;
}

const worn = (who: string, parcel = TESTBED, s: Session = wiz): Promise<string[]> =>
  ev<string[]>(`${who}.getContents().map(g => g.getTemplatePath()).sort()`, parcel, s);
const alive = (who: string, parcel = TESTBED, s: Session = wiz): Promise<boolean> =>
  ev<boolean>(`${who}.isAlive()`, parcel, s);
const brains = (who: string, parcel = TESTBED, s: Session = wiz): Promise<string[]> =>
  ev<string[]>(`${who}.getBehaviors().map(b => b.brain)`, parcel, s);

/** Run the gate with `--also <dir>`; nothing is written into the tree. */
function gate(dir: string): ReturnType<typeof spawnSync> {
  return spawnSync('npx', ['tsx', 'scripts/check-row-repeats.ts', '--also', dir], {
    cwd: SERVER,
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '', VSCODE_INSPECTOR_OPTIONS: '' },
  });
}
/** Plant `rows` (`name → yaml`) under `<tmp>/world/testbed/agent/`. */
function plant(rows: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'row-repeats-'));
  const at = join(dir, 'world', 'testbed', 'agent');
  mkdirSync(at, { recursive: true });
  for (const [name, text] of Object.entries(rows)) writeFileSync(join(at, `${name}.yaml`), text);
  return dir;
}

let troutId = '';
let pellId = '';
let hogId = '';

/**
 * App settings are the founder's. ⭐ The testbed works takes nothing, so over
 * the staged days its smith would quit for unpaid wages (cast-in-winter's
 * finding); hold the stand open for the drive and put it back after.
 */
async function standDays(days: number): Promise<void> {
  const r = await founder.cmd(`testharness setting employment.unpaidStandGameDays ${days}`);
  expect(r.status, await r.said()).toBe('ok');
}

beforeAll(async () => {
  // ⭐ The wizard stands IN the works: the forge is tended only when somebody
  // is there to want it (`stokes` is presence-gated), and the clones it makes
  // `--here` stand by the cistern. The founder and the fisher look at the plaza.
  wiz = await standIn(WORKS, 'ar-wiz', { wizard: true, committees: [TESTBED] });
  founder = await Session.open('founder', { startLocation: PLAZA });
  await standDays(60);
  fisher = await Session.open('ar-fisher', { startLocation: PLAZA, committees: ['/trade/fishing'] });
  // The smith's day shift is [8, 18): stand the drive at 09:00.
  await advanceTo(9);
}, 300_000);

afterAll(async () => {
  await standDays(3).catch(() => undefined);
  for (const s of [wiz, founder, fisher]) s?.close();
});

suite('2 — working people work as before', () => {
  it('⭐ the smith is on shift in ONE seat jacket over the kind’s clothes, and keeps the forge', async () => {
    const on = await worn(byPath(SMITH));
    expect(on.filter((p) => p === JACKET), on.join()).toHaveLength(1);
    for (const p of PERSON_KIND_CLOTHES) expect(on, on.join()).toContain(p);
    expect(await alive(byPath(SMITH)), 'alive — the kind says so now').toBe(true);
    expect(await ev<boolean>(`${byPath(SMITH)}.isOnShiftFor('/world/testbed/idea/works')`)).toBe(true);
    const forge = byPath('/world/testbed/thing/firebox/forge');
    await ev(`${forge}.douse() && 1`);
    expect(await ev<boolean>(`${forge}.isLit()`), 'the forge is out').toBe(false);
    for (let i = 0; i < 3 && !(await ev<boolean>(`${forge}.isLit()`)); i++) {
      await ev(`${byPath(SMITH)}.fireBeat('/lib/behavior/stokes') && 1`);
      await new Promise((r) => setTimeout(r, 2_000));
    }
    const where = await ev<string>(`${byPath(SMITH)}.getContainer() ? ${byPath(SMITH)}.getContainer().getTemplatePath() : 'nowhere'`);
    expect(await ev<boolean>(`${forge}.isLit()`), `she lit it (she is at ${where})`).toBe(true);
  });
});

suite('3 — animals read as before', () => {
  it('⭐ the testbed cat is named as before, and alive', async () => {
    expect(await founder.prose('look')).toMatch(/\bthin cat\b/);
    expect(await alive(byPath('/world/testbed/agent/cat'))).toBe(true);
  });
});

suite('4 — a fish is still a fish', () => {
  it('⭐ a cloned brown trout is alive, feeds as a fish, and reads as a brown trout', async () => {
    troutId = await cloneHere('/trade/fishing/agent/brown-trout', fisher);
    const who = byId(troutId);
    expect(await alive(who, TESTBED, wiz)).toBe(true);
    expect(await brains(who), 'the fish kind’s brain').toContain('/lib/behavior/feeds');
    expect(await ev<string>(`${who}.constructor.name`)).toBe('Fish');
    expect(await founder.prose('look')).toMatch(/\ba brown trout\b/);
  });
});

suite('5 — a new person from the kind alone', () => {
  it('⭐ alive, in the kind’s four plain garments, seen by a stranger with the indefinite article', async () => {
    pellId = await cloneHere('/world/testbed/agent/kind-only-person');
    const who = byId(pellId);
    expect(await alive(who)).toBe(true);
    expect(await worn(who)).toEqual(PERSON_KIND_CLOTHES);
    // A stranger sees a named person by their description until introduced
    // (identity.md); the register is the engine default — the line the row
    // no longer states.
    const look = await wiz.prose('look');
    expect(look, look).toMatch(/\ba wiry gnome in a borrowed shirt\b/);
    expect(await ev<string>(`${who}.getName()`)).toBe('Pell');
  });

  it('⭐ it fends for itself: thirsty, it goes where the town provides and drinks', async () => {
    const who = byId(pellId);
    expect(await brains(who), 'the kind’s body-needs brain').toContain('/lib/behavior/fends');
    await ev(`(${who}.reserves.hydration.currentValue = 20) && 1`);
    const before = await ev<number>(`${who}.reserves.hydration.currentValue`);
    expect(before).toBeLessThan(30);
    await ev(`${who}.fireBeat('/lib/behavior/fends') && 1`);
    expect(await wiz.listen(6_000, { sinceDrain: true }), 'the drink is seen').toMatch(/wiry gnome in a borrowed shirt drinks from/);
    // ⭐ A drink reaches the reserve through digestion: bring the integrator
    // current before reading (cast-in-winter's finding).
    let after = before;
    for (let i = 0; i < 8 && after <= before; i++) {
      await new Promise((r) => setTimeout(r, 1_500));
      after = await ev<number>(`(${who}.reconcileMetabolism(), ${who}.reserves.hydration.currentValue)`);
    }
    expect(after, `hydration ${before} → ${after}`).toBeGreaterThan(before);
    expect(await ev<string>(`${who}.getContainer().getTemplatePath()`), 'where the town provides').toBe(WORKS);
  });
});

suite('6 — a new animal from its kind alone', () => {
  it('⭐ a hog row stating a species and its words stands alive, a wild animal', async () => {
    hogId = await cloneHere('/world/testbed/agent/kind-only-animal');
    const who = byId(hogId);
    expect(await alive(who)).toBe(true);
    expect(await ev<string>(`${who}.constructor.name`), 'the kind’s class').toBe('Beast');
    expect(await wiz.prose('look')).toMatch(/\ba bristly hog\b/);
  });
});

suite('7 — a kind can’t be cloned', () => {
  it('⭐ cloning the animal kind is refused with the line, and nothing appears', async () => {
    // The founder holds the commons (`clone` checks title first).
    const r = await founder.cmd('clone /stuff/agent/animal --here');
    const said = await r.said();
    expect(said, said).toMatch(/is a kind, not a thing/);
    expect(r.status).not.toBe('ok');
    expect(await founder.prose('look')).not.toMatch(/\banimal\b/i);
  });
});

suite('8, 9 — the gate', () => {
  it('⭐ 8: a row copying a dead line fails the gate, the row and both lines named', () => {
    const dir = plant({
      copied:
        'extends: /stuff/agent/person\nclass: /platform/agent/Extra\ndata:\n' +
        '  register: indefinite\n  institution: /world/testbed/idea/venue\n',
    });
    const r = gate(dir);
    const out = `${r.stdout}${r.stderr}`;
    expect(r.status, out.slice(0, 600)).toBe(1);
    const mine = out.split('\n').filter((l) => l.includes('copied.yaml'));
    expect(mine.some((l) => /class — restates its parent's class \/platform\/agent\/Extra/.test(l)), mine.join('\n')).toBe(true);
    expect(mine.some((l) => /data\.register — states the engine default \("indefinite"\)/.test(l)), mine.join('\n')).toBe(true);
    expect(mine.join('\n')).toMatch(/templates\.md § A row states only what is its own/);
  });

  const pasted = (n: number): Record<string, string> =>
    Object.fromEntries(
      Array.from({ length: n }, (_, i) => [
        `pasted-${i}`,
        'extends: /stuff/agent/person\ndata:\n  behaviors:\n' +
          '    - brain: /lib/behavior/idles\n      trigger: candidate\n' +
          '      config: { pool: [{ kind: free, value: "taps the counter twice." }] }\n',
      ]),
    );

  it('⭐ 9: three rows pasting one behavior raise the census and name all three', () => {
    const r = gate(plant(pasted(3)));
    const out = `${r.stdout}${r.stderr}`;
    expect(r.status, out.slice(0, 600)).toBe(1);
    expect(out).toMatch(/arm P — agent pasted lines: \d+, above the ceiling/);
    // The cluster's value is truncated in the finding; its rows are not.
    const line = out.split('\n').find((l) => l.includes('/world/testbed/agent/pasted-0')) ?? '';
    for (let i = 0; i < 3; i++) expect(line, out.slice(-1200)).toContain(`/world/testbed/agent/pasted-${i}`);
    expect(out).toMatch(/wants a parent/);
  });

  it('9 (control): two rows are not a pattern — the gate passes', () => {
    const r = gate(plant(pasted(2)));
    expect(r.status, `${r.stdout}${r.stderr}`.slice(0, 600)).toBe(0);
  });
});

suite('10 — restart', () => {
  it.skipIf(!isOwnedTestWorld())('⭐ after a restart: the smith wears one jacket; the clones are there at most once, alive', async () => {
    await restartWorld();
    for (const s of [wiz, founder, fisher]) s.close();
    wiz = await standIn(WORKS, 'ar-wiz2', { wizard: true, committees: [TESTBED] });
    founder = await Session.open('founder', { startLocation: PLAZA });
    const on = await worn(byPath(SMITH));
    expect(on.filter((p) => p === JACKET), on.join()).toHaveLength(1);
    expect(await alive(byPath(SMITH))).toBe(true);
    // ⭐ By template, not by id: a restart re-mints. Whether a clone is KEPT
    // is the place's choice (plan R7); what must never happen is a double.
    const counts = await ev<Record<string, { n: number; alive: boolean[]; worn: number[] }>>(
      `[ '/world/testbed/agent/kind-only-person', '/trade/fishing/agent/brown-trout', '/world/testbed/agent/kind-only-animal' ]` +
        `.reduce((acc, p) => { const all = [${byPath(PLAZA)}, ${byPath(WORKS)}].flatMap(r => r ? r.getContents() : []).filter(o => o.getTemplatePath() === p);` +
        ` acc[p] = { n: all.length, alive: all.map(o => o.isAlive()), worn: all.map(o => o.getContents().length) }; return acc; }, {})`,
    );
    for (const [p, c] of Object.entries(counts)) {
      expect(c.n, `${p}: ${JSON.stringify(c)}`).toBeLessThanOrEqual(1);
      for (const a of c.alive) expect(a, p).toBe(true);
    }
    const pell = counts['/world/testbed/agent/kind-only-person']!;
    for (const w of pell.worn) expect(w, 'Pell dressed, nothing doubled').toBe(3);
    console.log(`step 10 — kept after restart: ${JSON.stringify(counts)}`);
  }, 2_000_000); // ⚠ a restart under load outlasted 300 s on the first drive
});

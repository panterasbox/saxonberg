/**
 * ⭐⭐ **Decomposition, driven** — the clean half of the blocking drive
 * (requirements § The drive, steps 2, 5b, 6b, 7 and 10; plan D17).
 *
 * Stands in the scaffold's hall and plaza and clones the testbed TWINS
 * (`DECAY` in the scaffold — rows, never `clone` overrides): one sword row
 * and three histories, a bar and its pitted twin, a chest and its silt
 * twin, a frost-spalled brick. Everything it clones it destructs.
 *
 * ⚠ Every checkpoint reads a STATE back off the world — a mark, a mass, a
 * wet gauge, a `look` line — never only that a verb was not refused.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  standIn,
  hand,
  advanceWorldClock,
  pinWeather,
  unpinWeather,
  TESTBED,
  HALL,
  PLAZA,
  DECAY,
} from '../src/harness';

declareFile({
  file: 'decomposition.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'base-library', 'generic-objects'],
});

const WIRE_BRUSH = '/stuff/thing/gear/wire-brush';

/** A wizard on the testbed committee: it stages and reads. */
let w: Session;
/** The plaza wizard (step 10, out in the weather). */
let p: Session;

/**
 * Stand a twin in `s`'s hands. ⚠ `hand`, not `clone`: the testbed
 * committee holds title over the testbed's rows only, and `clone` refuses
 * a commons row (the wire brush) it holds none over.
 */
async function give(s: Session, path: string): Promise<void> {
  await hand(s, path);
}

/**
 * The value an `eval` printed. ⚠ It prints `<the thing's name>: <value>`,
 * and the weather can add a line of its own (*You're shivering.*), so the
 * value is the last line's, after the name.
 */
function valueOf(said: string): string {
  const lines = said.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
  const v = (lines[lines.length - 1] ?? '').replace(/^[^:]*?:\s/, '');
  try {
    const parsed: unknown = JSON.parse(v);
    return typeof parsed === 'string' ? parsed : JSON.stringify(parsed);
  } catch {
    return v;
  }
}

/** Read `code` off the thing that answers to `keyword` (in hand or in the room). */
async function read(s: Session, keyword: string, code: string): Promise<string> {
  const r = await s.cmd(`eval --parcel ${TESTBED} --on ${keyword} return ${code}`);
  const said = (await r.said()).trim();
  expect(r.status, `read ${keyword}: ${JSON.stringify(r.notes)} ${said}`).toBe('ok');
  return valueOf(said);
}

/** A number read off a thing. */
async function num(s: Session, keyword: string, code: string): Promise<number> {
  const said = await read(s, keyword, code);
  const n = Number(/-?\d+(\.\d+)?(e-?\d+)?/.exec(said)?.[0]);
  expect(Number.isFinite(n), `${code} on ${keyword}: ${said}`).toBe(true);
  return n;
}

/** What a player reads off a thing in reach: its description and every augmenter's line. */
async function examine(s: Session, keyword: string): Promise<string> {
  const rows = await s.query(keyword, { fields: 'detail' });
  return rows.map((r) => String((r as { longDescription?: unknown }).longDescription ?? '')).join('\n');
}

const marksOf = (s: Session, keyword: string, part?: string): Promise<string> =>
  read(s, keyword, `JSON.stringify(this.getDecayMarks(${part ? `'${part}'` : ''}).map((m) => m.mechanism + ':' + m.band))`);

beforeAll(async () => {
  w = await standIn(HALL, 'dc-w', { wizard: true, committees: [TESTBED] });
  p = await standIn(PLAZA, 'dc-p', { wizard: true, committees: [TESTBED] });
}, 180_000);

// What the drive was handed is the test characters', and the run's purge
// takes it with them.
afterAll(() => {
  w?.close();
  p?.close();
});

suite('decomposition — the clean half', () => {
  it('2 · rust costs metal: the pitted bar weighs less than the bar, and reads pitted', async () => {
    await give(w, DECAY.bar);
    await give(w, DECAY.barPitted);
    const sound = await num(w, 'iron', 'this.getMass().rawValue()');
    const lighter = await num(w, 'pitted', 'this.getMass().rawValue()');
    expect(sound).toBeCloseTo(10, 6);
    expect(lighter).toBeCloseTo(8.5, 6);
    expect(await marksOf(w, 'pitted')).toBe('["corrosion:pitted"]');
    expect(await examine(w, 'pitted')).toMatch(/It is badly worn: pitted with rust\./);
  });

  it('5b · a wire brush, named, takes the scale out of the pits; the pits and the lost weight stay', async () => {
    // The pitted bar from step 2, still in hand.
    await give(w, WIRE_BRUSH);
    const before = await num(w, 'pitted', 'this.getMass().rawValue()');
    // Not named: the soft-brush default binds nothing, and the bar refuses, naming the wire brush.
    const bare = await w.cmd('brush pitted');
    expect(`${await bare.said()} ${JSON.stringify(bare.notes)}`).toMatch(/wire brush/i);
    expect(await marksOf(w, 'pitted')).toBe('["corrosion:pitted"]');
    // Named.
    const named = await w.cmd('brush pitted with "wire brush"');
    await named.said();
    let marks = '';
    for (let i = 0; i < 20 && !/scoured/.test(marks); i++) {
      await new Promise((r) => setTimeout(r, 1000));
      marks = await read(w, 'pitted', 'JSON.stringify(this.getDecayMarks())');
    }
    expect(marks).toMatch(/"scoured":true/);
    expect(await num(w, 'pitted', 'this.getMass().rawValue()')).toBeCloseTo(before, 9);
    expect(await examine(w, 'pitted')).toMatch(/brushed out of it/);
  });

  it('6b · ⭐ one sword row, three histories, three states', async () => {
    await give(w, DECAY.swordBog);
    await give(w, DECAY.swordDamp);
    await give(w, DECAY.swordDry);
    expect(await marksOf(w, 'bog', 'blade')).toBe('[]');
    expect(await marksOf(w, 'bog', 'grip')).toBe('[]');
    expect(await marksOf(w, 'damp', 'blade')).toBe('["corrosion:pitted"]');
    expect(await marksOf(w, 'damp', 'grip')).toMatch(/rot:rotted through/);
    expect(await marksOf(w, 'dry', 'grip')).toBe('[]');
    // What the player reads: the damp one's grip is gone, its blade pitted.
    const look = await examine(w, 'damp');
    expect(look).toMatch(/The grip is rotted through\./);
    expect(look).toMatch(/The blade is pitted with rust\./);
    expect(await examine(w, 'bog')).not.toMatch(/rust|rotted/);
  });

  it('7 · waterlogged: the silt chest is soaked, heavier than its dry twin, and sound; the brick has spalled', async () => {
    await give(w, DECAY.chest);
    await give(w, DECAY.chestSilt);
    expect(await num(w, 'silt', 'this.getWetness()')).toBeGreaterThanOrEqual(0.9);
    expect(await num(w, 'silt', 'this.getMass().rawValue()')).toBeGreaterThan(await num(w, 'oak', 'this.getMass().rawValue()'));
    expect(await marksOf(w, 'silt')).toBe('[]');
    expect(await examine(w, 'silt')).not.toMatch(/soft|rot/);
    await give(w, DECAY.brickSpalled);
    // Spalled caps it below sound, so the frost is the condition's cause.
    expect(await examine(w, 'spalled')).toMatch(/It is badly worn: spalled\./);
  });

  it('10 · ⭐ no clock: a game day in the rain leaves the marks, the condition and the dry mass as they were', async () => {
    await give(p, DECAY.swordBog);
    await give(p, DECAY.swordDamp);
    // Laid out on the plaza, in the weather.
    await p.cmd('drop bog');
    await p.cmd('drop damp');
    await pinWeather('rain', PLAZA);
    try {
      const snap = async (keyword: string): Promise<string> =>
        read(p, keyword, "JSON.stringify([['blade','grip','pommel'].map((x) => this.getDecayMarks(x)), this.getCondition(), this.getDryMass().rawValue()])");
      const before = [await snap('bog'), await snap('damp')];
      await advanceWorldClock('1 days');
      const after = [await snap('bog'), await snap('damp')];
      expect(after).toEqual(before);
    } finally {
      await unpinWeather(PLAZA);
    }
  });
});

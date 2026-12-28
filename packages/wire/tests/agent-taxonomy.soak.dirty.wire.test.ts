/**
 * ⭐ The agents pass, soaked — requirements step 12, the SPAN twin of the
 * blocking drive's steps 6 and 11 (`agent-taxonomy.dirty.wire.test.ts`).
 *
 * Seven game days at the testbed works: every day the seat's `while: shift`
 * duty is live inside the smith's [8, 18) shift and not outside it, and the
 * holder's worn list keeps the same length — kit is neither lost nor
 * doubled by a week of shift flips and reconciles. Runs in the soak lane
 * after merge, never before (`docs/workflow.md` § No merge waits on the
 * clock). The arithmetic of the gate is proved in `NPC.seats.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, standIn, advanceWorldClock } from '../src/harness';

export const DIRTY_REASON =
  'moves the world clock a game week and burns the testbed works charcoal';

declareFile({
  file: 'agent-taxonomy.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'trade-fuel'],
  dirtyReason: DIRTY_REASON,
});

const TESTBED = '/world/testbed';
const WORKS = '/world/testbed/place/works';
const WORKS_HOUSE = '/world/testbed/idea/works';
const STOKES = '/lib/behavior/stokes';

let wiz: Session;

async function stage(target: string, code: string): Promise<string> {
  const r = await wiz.cmd(`eval --parcel ${TESTBED} --on ${target} return ${code}`);
  const said = (await r.said()).trim();
  expect(r.status, `eval --on ${target}: ${said}`).toBe('ok');
  // ⚠ (#236) The line names whose act it was — `Hedda: true` — and the value
  // is what follows; a line of the room's may stand beside it.
  const value = /^[^:\n]+: (.*)$/m.exec(said)?.[1]?.trim();
  expect(value, `eval --on ${target} answered no value: ${said}`).toBeDefined();
  return value!;
}

async function hour(): Promise<number> {
  const m = /(\d\d):\d\d/.exec(await wiz.prose('testharness clock'));
  if (!m) throw new Error('clock unreadable');
  return Number(m[1]);
}

async function advanceTo(h: number): Promise<void> {
  const by = (h - (await hour()) + 24) % 24 || 24;
  // In words the harness can cut into lived quarter-days: a jump it cannot
  // read goes whole, and a full water bar lasts about eleven hours.
  await advanceWorldClock(`${by} hours`);
}

beforeAll(async () => {
  wiz = await standIn(WORKS, 'at-soak', { wizard: true, committees: [TESTBED] });
}, 300_000);

afterAll(() => wiz?.close());

suite('12 — a week of shifts', () => {
  it('⭐ every day: on shift inside [8, 18), off outside it, the seat held throughout, the kit steady', async () => {
    let worn: number | null = null;
    for (let day = 0; day < 7; day++) {
      await advanceTo(10);
      expect(await stage('smith', `this.isOnShiftFor('${WORKS_HOUSE}')`), `day ${day} 10:00`).toBe('true');
      expect(await stage('smith', `this.getBehaviors().some(b => b.brain === '${STOKES}')`)).toBe('true');
      const n = Number(await stage('smith', 'this.getContents().length'));
      worn ??= n;
      expect(n, `day ${day}: the worn list changed length`).toBe(worn);
      await advanceTo(20);
      expect(await stage('smith', `this.isOnShiftFor('${WORKS_HOUSE}')`), `day ${day} 20:00`).toBe('false');
    }
  }, 1_800_000);
});

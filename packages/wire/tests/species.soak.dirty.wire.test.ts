/**
 * ⭐ The species soak drive — the requirements' two span steps, run by the
 * soak lane after merge (`pnpm wire:soak species`), never before one.
 *
 * - **S1** — an animal's traits drift and return to its breed's temperament
 *   over weeks. The testbed cat rests at its kind's leaning (curiosity +30);
 *   a contrary lean is staged as evidence (`testharness trait`), and a month
 *   of game days later the cat sits nearer its breed's resting point than
 *   the day the lean was staged. Staged twin: blocking step 14d (the
 *   lambret's resting point read) and the `TraitPosition` baseline unit.
 * - **S3** — familiarity grows from repeated encounters: a newcomer who
 *   meets the lambret on three different game days names it *a lambret*,
 *   untold and untaught. Staged twin: blocking step 6 (telling) and the
 *   encounter-threshold unit.
 *
 * ⚠ `.dirty.`: it leans the testbed cat for a month and clones Pilot into the
 * plaza (the purge takes him).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, plain, standIn, advanceWorldClock, nourish, PLAZA, TESTBED, CAT } from '../src/harness';

export const DIRTY_REASON = 'leans the testbed cat for a game month; clones Pilot into the plaza';

declareFile({
  file: 'species.soak.dirty.wire.test.ts',
  packs: ['platform', 'species-and-names', 'generic-objects', 'test-fixtures'],
  dirtyReason: DIRTY_REASON,
});

const PILOT = '/world/testbed/agent/lambret';
/** The cat's breed leaning on this axis (species-and-names' cat row). */
const AXIS = 'curiosity';
const RESTING = 30;

let wiz: Session;
const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();
const log = (line: string): void => console.info(`[species soak] ${line}`);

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

/**
 * A living cat in the plaza, by id. The soak world is shared and dirty: the cast cat
 * may have died or wandered off in an earlier drive (#360), so one is cloned here when
 * the plaza has none. A dead cat is a corpse at the same path with no `isAlive` (#361). `testharness trait cat` then reaches the one cat in the room.
 */
let catId = '';
async function ensureCat(): Promise<void> {
  catId = await ev<string>(
    `(StuffApi.findByTemplatePath('${PLAZA}').getContents().find(t => t.getTemplatePath() === '${CAT}' && MixinApi.isOrganism(t) && t.isAlive()) ?? { getId: () => '' }).getId()`,
  );
  if (catId) return;
  const said = await (await wiz.cmd(`clone ${CAT} --here`)).said();
  catId = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1] ?? '';
  expect(catId, said).toBeTruthy();
}

/** The cat's position on the axis, brought current. */
const catAt = async (): Promise<number> =>
  (await ev<{ position: number }>(`await StuffApi.findById('${catId}').traitPosition('${AXIS}')`)).position;

beforeAll(async () => {
  wiz = await standIn(PLAZA, 'sps-wiz', { wizard: true, committees: [TESTBED] });
  expect((await wiz.cmd('settings set eval.timeoutMs 120000')).status).toBe('ok');
}, 300_000);

afterAll(() => {
  if (wiz?.isOpen()) wiz.close();
});

suite('S1 · an animal returns to its breed’s temperament', () => {
  it('a contrary lean staged on the cat fades back toward its resting point over a month', async () => {
    await ensureCat();
    const rest = await catAt();
    log(`S1: at rest ${rest}`);
    expect((await wiz.cmd(`testharness trait cat ${AXIS} -60`)).status).toBe('ok');
    const leaned = await catAt();
    log(`S1: leaned ${leaned}`);
    expect(leaned).toBeLessThan(rest);
    // A month, a day at a time (the soak jump).
    await advanceWorldClock('30 days');
    const after = await catAt();
    log(`S1: a month on ${after}`);
    expect(after).toBeGreaterThan(leaned);
    expect(Math.abs(after - RESTING)).toBeLessThan(Math.abs(leaned - RESTING));
  }, 3_600_000);
});

suite('S3 · familiarity grows by encounter', () => {
  it('three encounters on three game days and a newcomer names the lambret untold', async () => {
    const handle = `wire-sps-meet-${Date.now().toString(36)}`;
    let pilot = '';
    const ensurePilot = async (): Promise<void> => {
      const here = pilot ? await ev<boolean>(`!!StuffApi.findById('${pilot}')`) : false;
      if (here) return;
      const said = await (await wiz.cmd(`clone ${PILOT} --here`)).said();
      pilot = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1] ?? '';
      expect(pilot, said).toBeTruthy();
    };
    for (let day = 0; day < 3; day++) {
      await ensurePilot();
      const s = await Session.open(handle, { startLocation: PLAZA });
      const seen = squash(await (await s.cmd('look')).said());
      log(`S3: day ${day} → ${seen.slice(0, 300)}`);
      expect(seen).toMatch(/Pilot, (something like a cat|a lambret)/);
      await nourish(s).catch(() => undefined);
      // An offline body is frozen across the jump.
      s.close();
      await new Promise((r) => setTimeout(r, 2_000));
      await advanceWorldClock('1 day');
    }
    await ensurePilot();
    const s = await Session.open(handle, { startLocation: PLAZA });
    const known = squash(await (await s.cmd('look')).said());
    log(`S3: after three days → ${known.slice(0, 300)}`);
    expect(known).toMatch(/Pilot, a lambret/);
    s.close();
  }, 3_600_000);
});

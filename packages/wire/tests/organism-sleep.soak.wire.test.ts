/**
 * ⭐ S1 · A week of nights — the organism-sleep build's soak drive (plan
 * § Test & gate strategy). A span: the soak lane's, after merge; never
 * blocking. It runs only under `pnpm wire:soak`.
 *
 * Seven game days on a running world, sampled at noon and at midnight,
 * nothing staged: every placed animal sleeps on its own rhythm (the
 * crepuscular cat and wolf mostly by day, the diurnal horse and ox by
 * night, the nocturnal frog by day), no person on stage ends a sample
 * *exhausted* off a watch, the rough sleepers lie where the author left
 * them (the porter at the shaft head), and nobody — person or animal —
 * dies of it (the stray's metabolism stays unread: pets.md § the guard).
 *
 * ⚠ Proportions, never a sample: a horse sleeps about three hours a day in
 * quarter-hour bouts, so any one sample may find it up. What the week
 * shows is WHEN each kind sleeps.
 *
 * Clean: the animals and people it reads are the testbed's own; it stages
 * nothing on them.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  standIn,
  nourish,
  advanceToHour,
  isOwnedTestWorld,
  TESTBED,
  SHAFT_HEAD,
  PLAZA,
  YARD,
  CAT,
  SLEEP,
} from '../src/harness';

declareFile({
  file: 'organism-sleep.soak.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'species-and-names', 'transport', 'trade-ranching'],
});

const DAYS = 7;
const MILD_K = 293;

/** Each animal and the hour it should mostly be found asleep at: 12 (rest by day) or 0 (rest by night). */
const ANIMALS: Array<{ path: string; restAt: 0 | 12 }> = [
  { path: CAT, restAt: 12 },
  { path: SLEEP.wolf, restAt: 12 },
  { path: SLEEP.frog, restAt: 12 },
  { path: SLEEP.horse, restAt: 0 },
  { path: SLEEP.ox, restAt: 0 },
];
const PEOPLE = [SLEEP.keeper, SLEEP.porter, SLEEP.watchman];

let wiz: Session;
const watchers: Session[] = [];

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
const byPath = (p: string): string => `StuffApi.findByTemplatePath('${p}')`;

beforeAll(async () => {
  wiz = await standIn(SHAFT_HEAD, 'osl-soak-wiz', { wizard: true, committees: [TESTBED] });
  // The animals are watched where they live, as a player nearby would.
  watchers.push(await standIn(PLAZA, 'osl-soak-plaza'), await standIn(YARD, 'osl-soak-yard'));
  await wiz.cmd(`testharness air-pin ${MILD_K} --at ${SHAFT_HEAD}`);
  await wiz.cmd('settings set eval.timeoutMs 60000');
}, 300_000);

afterAll(async () => {
  await wiz?.cmd(`testharness air-unpin --at ${SHAFT_HEAD}`).catch(() => undefined);
  wiz?.close();
  for (const s of watchers) s.close();
});

suite.skipIf(!isOwnedTestWorld())('S1 · a week of nights', () => {
  it('every animal sleeps on its rhythm; nobody ends exhausted; nobody dies', async () => {
    const tally = new Map<string, { rest: number; active: number }>(ANIMALS.map((a) => [a.path, { rest: 0, active: 0 }]));
    for (let sample = 0; sample < DAYS * 2; sample++) {
      const hour: 0 | 12 = sample % 2 === 0 ? 12 : 0;
      await advanceToHour(hour);
      for (const s of [wiz, ...watchers]) await nourish(s).catch(() => undefined);
      for (const a of ANIMALS) {
        expect(await ev<boolean>(`${byPath(a.path)}.isAlive()`), `${a.path} alive`).toBe(true);
        if (await ev<boolean>(`${byPath(a.path)}.isSleeping()`)) {
          const t = tally.get(a.path)!;
          if (hour === a.restAt) t.rest++;
          else t.active++;
        }
      }
      for (const p of PEOPLE) {
        expect(await ev<boolean>(`${byPath(p)}.isAlive()`), `${p} alive`).toBe(true);
        const onWatch = await ev<boolean>(`${byPath(p)}.onWatch(WorldClockApi.getNow().rawValue())`);
        const band = await ev<string>(`${byPath(p)}.sleepinessBand() ?? ''`);
        if (!onWatch) expect(band, `${p} at ${hour}:00 on day ${Math.floor(sample / 2)}`).not.toBe('exhausted');
      }
      // The rough sleeper stays where the author left him.
      expect(await ev<string>(`${byPath(SLEEP.porter)}.getContainer()?.getTemplatePath() ?? ''`)).toBe(SHAFT_HEAD);
    }
    for (const [path, t] of tally) {
      console.info(`[organism-sleep soak] ${path}: asleep ${t.rest}× in its rest, ${t.active}× in its day`);
      expect(t.rest, `${path} sleeps more in its rest than its day`).toBeGreaterThan(t.active);
    }
  }, 3_600_000);
});

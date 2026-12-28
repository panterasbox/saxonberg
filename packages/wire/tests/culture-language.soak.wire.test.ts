/**
 * ⭐ The culture-language soak drive — the requirements' three span steps
 * (MR !923; the requirements doc retired at its merge), run by
 * the soak lane after merge (`pnpm wire:soak culture-language`), never
 * before one.
 *
 * - **S1** — the clock runs into 1 Ingot on its own, from two days before (the
 *   date is staged to the eve of the eve; 1 Ingot is a weekday, so the head
 *   bartender's open is hers): `calendar` shows *Today is First Cut
 *   (Ninefold Hold).*, and at her shift's start Tolla lights the lamp, reads
 *   the count and gives the toast; at its end she takes the lamp down.
 *   Staged twin: blocking step 12 (the day staged; `testharness beat`).
 * - **S2** — a full game week of shifts by the clock, read hour by hour from
 *   the bar's roll call: every hour has its rostered bartender, the Friday
 *   swing has two, and Dave is never behind the bar (nobody is absent).
 *   Staged twin: blocking steps 13–14 and the roster-week unit.
 * - **S3** — across a season, a non-knower in the bar hears Tolla's mutters
 *   and greetings keep their forms, a staged knower's hold-tongue speech
 *   reaches them only as *… says something in the hold tongue.*, and no
 *   hold-tongue word ever reaches them but the two set phrases. Staged
 *   twin: blocking steps 6, 7 and 9.
 *
 * ⚠ It names the bar (`/world/lounge`): the bartenders, their roster and
 * Tolla's holiday are the build's subject, and the scaffold has no copy of
 * them (`lint:wire-content`, a test-only rise).
 *
 * Clean: the clock moves, Tolla's lamp is minted and taken down by her own
 * shift, regard and a language are staged on this file's own characters.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  plain,
  uniqueHandle,
  advanceWorldClock,
  worldClockNow,
  stage,
  stageSeason,
  SEASON_STAGE_TIMEOUT_MS,
  isOwnedTestWorld,
} from '../src/harness';

declareFile({
  file: 'culture-language.soak.wire.test.ts',
  packs: ['platform', 'cultures', 'panterasbox-lounge', 'species-and-names'],
});

const BAR = '/world/lounge/place/bar';
const TOLLA = '/world/lounge/agent/tolla';
const HOLD = '/culture/ninefold-hold/languages/hold-tongue';

const DAY = 86_400;
const YEAR = 360 * DAY;
/** 1 Ingot is the year's 211th day (index 210: seven months of thirty). */
const INGOT_1 = 210 * DAY;

const log = (line: string): void => console.info(`[culture-language soak] ${line}`);
const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

/** The calendar's weekday (0 = Oneday, the roster's Monday) and hour at `s`. */
function when(s: number): { weekday: number; hour: number } {
  const days = Math.floor(s / DAY);
  return { weekday: ((days % 7) + 7) % 7, hour: Math.floor((s % DAY) / 3600) };
}

/** Who the roster puts behind the bar at a weekday and hour (the requirements' § The roster). */
function rostered(weekday: number, hour: number): string[] {
  const out: string[] = [];
  if (hour >= 6 && hour < 14) out.push(weekday <= 4 ? 'Tolla Ninthall' : 'Bev Castellane');
  if (hour >= 14 && hour < 22) {
    if (weekday >= 1 && weekday <= 5) out.push('Ambrose Ennick');
    if (weekday === 6 || weekday === 0) out.push('Jory Merrow');
    if (weekday === 4) out.push('Bev Castellane');
  }
  if (hour >= 22) out.push([6, 0, 1, 2, 3].includes(weekday) ? 'Wren Harrowtide' : 'Jory Merrow');
  if (hour < 6) out.push(weekday <= 4 ? 'Wren Harrowtide' : 'Jory Merrow');
  return out;
}
const BARTENDERS = ['Tolla Ninthall', 'Jory Merrow', 'Ambrose Ennick', 'Wren Harrowtide', 'Bev Castellane'];

/** Jump to the next instant at `targetS` (mod a year, or a day when `period` is a day), lived. */
async function advanceTo(targetS: number, period: number): Promise<number> {
  const now = await worldClockNow();
  const into = ((now % period) + period) % period;
  let s = (targetS - into + period) % period;
  if (s < 60) s += period;
  const { after } = await advanceWorldClock(`${Math.round(s)} seconds`);
  return after;
}

/** The bar's roll call, read the way a person reads it: leave, come back, look. */
async function rollCall(s: Session): Promise<string> {
  await s.cmd('south');
  await s.cmd('north');
  await s.drainProse();
  return squash(await (await s.cmd('look')).said());
}

/** Who the roll call shows behind the bar. */
function behindTheBar(look: string): string[] {
  return [...BARTENDERS, 'Dave'].filter((n) => new RegExp(`${n}[^.;]*?, behind the bar`).test(look));
}

let wiz: Session;

beforeAll(async () => {
  // ⭐ Two days short of 1 Ingot, STAGED before anybody is made: climbed from
  // the year's first day it was 840 six-hour jumps, and S1 ran out its two
  // hours on the way (12-26). Two days, so the roster has turned over and the
  // cast has slept and eaten by its own clock before the day itself comes.
  await stageSeason(208, 210, 12);
  wiz = await Session.open(uniqueHandle('cls-wiz'), { startLocation: BAR, wizard: true, committees: ['/world/lounge'] });
}, SEASON_STAGE_TIMEOUT_MS + 300_000);

afterAll(() => {
  if (wiz?.isOpen()) wiz.close();
});

suite.skipIf(!isOwnedTestWorld())('culture-language · span', () => {
  it('S1 · the clock reaches 1 Ingot unaided; First Cut on the calendar; Tolla marks it on her shift', async () => {
    // To 05:30 on the next 1 Ingot that falls on a weekday (her opens are Mon–Fri).
    let at = await advanceTo(INGOT_1 + 5.5 * 3600, YEAR);
    while (when(at).weekday > 4) at = await advanceTo(INGOT_1 + 5.5 * 3600, YEAR);
    log(`S1: 1 Ingot at ${at} (weekday ${when(at).weekday})`);
    // A fresh session reads the calendar (a long jump drains a carried phone — W6).
    const p = await Session.open(uniqueHandle('cls-s1'), { startLocation: BAR });
    try {
      const cal = squash(await (await p.cmd('calendar')).said());
      log(`S1: calendar → ${cal.slice(0, 300)}`);
      expect(cal).toContain('Today is First Cut (Ninefold Hold).');
      await p.drainProse();
      // Her shift begins at 06:00 with the player in the room.
      await advanceWorldClock('1 hour');
      // She keeps the day on her own beat, not on the stroke of six: listen
      // for it, up to two minutes. Nothing here prompts her.
      let heard = squash(await p.listen(10_000, { sinceDrain: true }));
      for (let i = 0; i < 11 && !heard.includes('Gromm tarn'); i++) heard += ` ${squash(await p.listen(10_000, { sinceDrain: true }))}`;
      log(`S1: at the shift's start → ${heard.slice(0, 500)}`);
      expect(heard).toContain('Tolla Ninthall lights a lamp and sets it on the back bar.');
      expect(heard).toContain('Tolla Ninthall reads a count aloud in the hold tongue.');
      expect(heard).toContain('Tolla Ninthall raises her glass and says in the hold tongue, "Gromm tarn."');
      const lamp = squash(await (await p.cmd('look lamp')).said());
      expect(lamp).toContain('A small tallow lamp, burning on the back bar.');
      // To her shift's end: she takes it down.
      await p.drainProse();
      await advanceWorldClock('8 hours');
      let ended = squash(await p.listen(10_000, { sinceDrain: true }));
      for (let i = 0; i < 11 && !ended.includes('takes it down'); i++) ended += ` ${squash(await p.listen(10_000, { sinceDrain: true }))}`;
      log(`S1: at the shift's end → ${ended.slice(0, 300)}`);
      expect(ended).toContain('Tolla Ninthall puts out the lamp and takes it down.');
      expect((await p.cmd('look lamp')).status).not.toBe('ok');
    } finally {
      p.close();
    }
  }, 7_200_000);

  it('S2 · a full game week of shifts: every hour its rostered bartender, the Friday double, no cover', async () => {
    const p = await Session.open(uniqueHandle('cls-s2'), { startLocation: BAR });
    const misses: string[] = [];
    let doubles = 0;
    try {
      // From the next Oneday 00:30, an hour at a time, for 168 hours.
      await advanceTo(30 * 60, 7 * DAY);
      for (let i = 0; i < 168; i++) {
        if (i > 0) await advanceWorldClock('1 hour');
        const { weekday, hour } = when(await worldClockNow());
        const want = rostered(weekday, hour);
        const seen = behindTheBar(await rollCall(p));
        if (want.length === 2 && want.every((n) => seen.includes(n))) doubles++;
        const ok = want.every((n) => seen.includes(n)) && !seen.includes('Dave') && seen.every((n) => want.includes(n));
        if (!ok) misses.push(`day ${weekday} ${hour}:30 — want ${want.join(' + ')}, saw ${seen.join(' + ') || 'nobody'}`);
      }
      log(`S2: ${168 - misses.length}/168 hours as rostered; the Friday double seen ${doubles} h`);
      expect(misses, misses.join('\n')).toEqual([]);
      expect(doubles).toBe(8);
    } finally {
      p.close();
    }
  }, 14_400_000);

  it('S3 · a season: the mutters and greetings keep their forms; no hold word reaches a non-knower but the set phrases', async () => {
    const listener = await Session.open(uniqueHandle('cls-s3-ear'), { startLocation: BAR });
    const knower = await Session.open(uniqueHandle('cls-s3-knows'), { startLocation: BAR });
    const heard: string[] = [];
    const stop = listener.observe((frame) => {
      const text = JSON.stringify(frame);
      if (/hold tongue/i.test(text)) heard.push(squash(text.replace(/\\"/g, '"')));
    });
    try {
      // The knower is a wizard-staged speaker of the hold tongue; the listener
      // is Tolla's regular, so her arrival greeting is the set phrase.
      const knowerId = (await knower.queryOne('me', 'ref'))?.stuffId;
      expect(knowerId, 'the knower answers `me`').toBeTruthy();
      await stage(`#${String(knowerId)}`, 'addLanguage', HOLD);
      await stage(TOLLA, 'setRegard', { $character: listener.handle }, 25);
      let spoken = 0;
      for (let day = 0; day < 90; day++) {
        // Each game day at the open: the listener comes back in (a greeting);
        // the knower speaks the tongue (a private line); the day runs on.
        await advanceTo(9 * 3600, DAY);
        await listener.cmd('south');
        await listener.cmd('north');
        const r = await knower.cmd(`say --in hold Dakkir ul brund ${day}`);
        if (r.status === 'ok') spoken++;
      }
      await listener.listen(5_000, { sinceDrain: true });
      const lines = heard.join('\n');
      log(`S3: ${heard.length} hold-tongue frames heard; ${spoken} spoken by the knower`);
      expect(spoken).toBe(90);
      expect(lines).toMatch(/Tolla Ninthall mutters something in the hold tongue\./);
      expect(lines).toMatch(/Tolla Ninthall says in the hold tongue, "Dakk brund\."/);
      expect(lines).toMatch(/says something in the hold tongue\./);
      // Never the knower's words: no frame the listener got carries them.
      expect(lines).not.toMatch(/Dakkir|ul brund \d/);
    } finally {
      stop();
      listener.close();
      knower.close();
    }
  }, 14_400_000);
});

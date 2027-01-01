/**
 * ⛔ **A SOAK file** (span steps — `pnpm wire:soak sanitation`, run by the
 * soak lane after merge, never in a blocking run). The span twin of
 * `sanitation.dirty.wire.test.ts`: the requirements' five soak steps
 * (sanitation requirements § Soak drive).
 *
 * - **S1 · a week of lounge play** — people use the lounge restroom, now
 *   and then leave it worse than they found it, and Stew's round keeps it
 *   within its norm (`marked`) at the end of every day. With the seat left
 *   empty (Stew off stage — the last span, S6), it runs down.
 * - **S2 · a character over several sessions** — the urge fits a session
 *   (about two trips in two real hours, 8½ game hours) and never nags
 *   off-session: a night logged out comes back at no more than *could*.
 * - **S3 · toilets over a month of use** — the valve wears a little every
 *   flush, the toilet stops flushing within the month, and a plumber's
 *   `repair` makes it work again.
 * - **S4 · supplies over a week** — paper and soap run down, Stew restocks
 *   them from the bar's par, and the par is refilled by the runner job: the
 *   head bartender's `restocks` posts the carriage bounty, a runner buys at
 *   Market Street's restaurant supply, sets it on the receiving bench and
 *   turns it in.
 * - **S5 · the Wharfside outfall over a game week** — every flush in the
 *   city lifts the outfall's load and is gone within hours; the river read
 *   with a test kit (`analyze water`) never reads worse on the estuary reach
 *   than on the bank under the outfall (decay and dilution); a week of use
 *   leaves no standing rise.
 * - **S6 · the seat left empty** — Stew off stage (the founder's
 *   `testharness vanish`), three days of the same use: the restroom is past
 *   its norm.
 *
 * ⚠ Order: S3 (the month) runs before S4 so the month's wear starts on a
 * near-new valve, and S4's fifty-odd flushes start on a mended one. S6 is
 * last because it takes Stew away.
 *
 * ⚠ The lessons this build's drives paid for (sanitation W10a/W10b, build-3):
 * every jump is ≤ 6 game hours; nobody but the founder stays signed in
 * across one (a visitor is opened for its visit and closed); the founder
 * stands in the warm bar and is fed at every step (`advanceLiving`), which
 * also empties its body (`emptyUnseen`), so it never meets its own limit.
 *
 * ⚠ `.dirty.`: it soils the lounge restroom and the registry office, spends
 * the restroom's paper and soap, wears and mends a toilet, posts and fills
 * a carriage bounty on the bar's account, and takes Stew off stage.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  advanceLiving,
  advanceWorldClock,
  advanceToHour,
  fundedAccount,
  hand,
  nourish,
  stage,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'soils the lounge restroom and the registry office, spends the restroom paper and soap, wears and mends a ' +
  "toilet, posts and fills a carriage bounty on Dave's Bar's account, and takes Stew off stage";

declareFile({
  file: 'sanitation.soak.dirty.wire.test.ts',
  packs: [
    'platform',
    'nature',
    'furniture',
    'tools',
    'arcana',
    'water',
    'panterasbox-lounge',
    'test-fixtures',
    'eternal-city',
    'trade-hospitality',
    'trade-haulage',
    'trade-chandlery',
    'trade-plumbing',
    'trade-tailoring',
    'saxonberg',
  ],
  dirtyReason: DIRTY_REASON,
});

// ── where and what ───────────────────────────────────────────────────────────

const BAR = '/world/lounge/place/bar';
const RESTROOM = '/world/lounge/place/restroom';
const STEW = '/world/lounge/agent/stew';
// The head-bartender seat's holders (culture-language D8): Tolla on the weekday
// opens, Bev on the weekend opens.
const TOLLA = '/world/lounge/agent/tolla';
const BEV = '/world/lounge/agent/bev';
const DAVE = '/world/lounge/agent/dave';
const BACK_BAR = '/trade/hospitality/thing/back-bar';
const STALL = '/goods/furniture/thing/fixture/stall';
const TOILET = '/goods/furniture/thing/fixture/toilet';
const HOLDER = '/goods/furniture/thing/fixture/paper-holder';
const SOAP_DISH = '/world/lounge/thing/soap-dish';
const PAPER_ROLL = '/world/eternal-city/restaurant-supply/thing/toilet-paper';
const SOAP_BAR = '/trade/chandlery/thing/soap-bar';
const SUPPLY = '/world/eternal-city/restaurant-supply/place/restaurant-supply';
const REGISTRY_OFFICE = '/world/terminus/city/registry/office';
const OUTFALL = '/world/terminus/city/wharfside/thing/city-outfall';
const AT_OUTFALL = '/world/terminus/city/wharfside/bank';
const DOWNSTREAM = '/world/terminus/coast/estuary/reach';
const TEST_KIT = '/system/water/thing/test-kit';
const NEEDLE_CASE = '/trade/tailoring/thing/needle-case';
const HIDE = '/goods/tools/thing/hide-stock';

const FLUSHED = 'You use the toilet, and flush.';
const WONT_FLUSH = "The toilet won't flush.";
const INTO_STALL = 'You step into the stall and close the door.';
const HERE = 'You relieve yourself where you stand.';

// ── reading ──────────────────────────────────────────────────────────────────

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '')
    .join('\n');

const log = (label: string, text: string): void =>
  console.info(`[sanitation soak] ${label}: ${text.replace(/\n/g, ' ⏎ ').slice(0, 1200)}`);

async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()}\n${await s.listen(ms).catch(() => '')}`);
  log(`${s.handle} > ${line} (${r.status})`, text);
  return { r, text };
}

let founder: Session;

/** The founder's `eval` in `parcel`, its value JSON-shaped (a promise is awaited). */
async function ev<T = unknown>(expr: string, parcel = '/world/lounge'): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await founder.cmd(
        `eval --parcel ${parcel} Promise.resolve(${expr}).then((v) => JSON.stringify(v ?? null))`,
      );
      let said = (await r.said()).trim();
      const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
      for (let i = 0; i < 10 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
        said += `\n${await founder.listen(1_000)}`;
      }
      expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied/i);
      const m = VALUE.exec(said);
      expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
      return JSON.parse(JSON.parse(m![1]!) as string) as T;
    } catch (err) {
      // A world settling a long jump answers late: one dispatch that times out is retried.
      if (attempt >= 2 || !/no dispatch-response/.test(String(err))) throw err;
    }
  }
}

/** A body's runtime id. */
async function idOf(s: Session): Promise<string> {
  const rows = await s.query('me', { fields: 'ref' });
  const id = (rows[0] as { stuffId?: string } | undefined)?.stuffId ?? '';
  expect(id, `no id for ${s.handle}`).not.toBe('');
  return id;
}

/** Stage what a body holds (its own fields — `stage` calls `set*` only). */
async function holds(s: Session, what: { bladderL?: number; bowelKg?: number }): Promise<void> {
  const id = await idOf(s);
  if (what.bladderL !== undefined) await stage(`#${id}`, 'setBladderL', what.bladderL);
  if (what.bowelKg !== undefined) await stage(`#${id}`, 'setBowelKg', what.bowelKg);
}

/** The urge band a body's BODY row shows (undefined = nothing to go). */
async function urge(s: Session): Promise<string | undefined> {
  const rows = await s.query('me', { fields: ['bodyState'] });
  return (rows[0] as { bodyState?: { relief?: string } } | undefined)?.bodyState?.relief;
}

/** ⭐ The clock, lived: `hours` in jumps of at most six, the founder fed at each. */
async function live(hours: number): Promise<void> {
  for (let left = hours; left > 0; left -= 6) await advanceLiving(`${Math.min(6, left)} hours`, []);
}

/** A visitor for one visit: opened at `place`, fed (setup), closed by the caller. */
async function visitor(prefix: string, place: string): Promise<Session> {
  const s = await Session.open(uniqueHandle(`san-soak-${prefix}`), { startLocation: place });
  await s.drainProse();
  await nourish(s);
  return s;
}

/** Stew's deliberation, now — the shipped seam his beat timer runs — and the ten minutes he dwells. */
async function stewBeats(n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    const alive = await ev<boolean>(`StuffApi.findByTemplatePath('${STEW}') !== null`);
    if (!alive) return;
    await ev(`StuffApi.findByTemplatePath('${STEW}').fireBeat('/lib/behavior/tidies')`);
    await advanceWorldClock('11 minutes');
  }
}

/** Soil bands, best first (`SOIL_BANDS`), and what the restroom expects: *marked* (sanitation D16). */
const BANDS = ['clean', 'marked', 'soiled', 'filthy'];
const NORM = BANDS.indexOf('marked');

/**
 * The restroom's upkeep, read as a commons (sanitation D145): its worst surface's band, and how many are
 * past the norm. ⚠ (soak lane, 12-28) `Commons.past()` asks the law catalogue for the house rule, which an
 * `eval` in the lounge's parcel may not; the drive reads the surfaces and holds them to the norm itself.
 */
async function upkeep(): Promise<{ band: string; past: number }> {
  const bands = await ev<string[]>(
    `(async () => { const r = StuffApi.findByTemplatePath('${RESTROOM}'); ` +
      `const Commons = await StuffApi.resolveExport('/lib/cleanliness/Commons', 'Commons'); ` +
      `return (await new Commons(r).surfaces()).map((t) => t.soilBand()); })()`,
  );
  const ranks = bands.map((b) => BANDS.indexOf(b));
  expect(ranks, `a band this drive does not know: ${bands.join(', ')}`).not.toContain(-1);
  return { band: BANDS[Math.max(0, ...ranks)]!, past: ranks.filter((r) => r > NORM).length };
}

/** The restroom's toilets: id, the valve's condition, broken. */
async function toilets(): Promise<Array<{ id: string; valve: number; broken: boolean }>> {
  return ev(
    `StuffApi.findByTemplatePath('${RESTROOM}').getContents().filter((s) => s.getTemplatePath() === '${STALL}')` +
      `.flatMap((s) => s.getContents().filter((t) => t.getTemplatePath() === '${TOILET}'))` +
      `.map((t) => ({ id: t.stuffId, valve: (t.getParts().find((l) => l.role === 'wear') ?? { condition: 1 }).condition, broken: t.isBroken() }))`,
  );
}

/** Sheets in each stall's holder, in stall order. */
async function sheets(): Promise<number[]> {
  return ev(
    `StuffApi.findByTemplatePath('${RESTROOM}').getContents().filter((s) => s.getTemplatePath() === '${STALL}')` +
      `.map((s) => s.getContents().filter((h) => h.getTemplatePath() === '${HOLDER}')` +
      `.flatMap((h) => h.getContents()).reduce((n, r) => n + r.getQuantity(), 0))`,
  );
}

/** Soap in each dish, kg. */
async function soap(): Promise<number[]> {
  return ev(
    `StuffApi.findAllByTemplatePath('${SOAP_DISH}').map((d) => d.getContents().reduce((n, b) => n + b.getMass().rawValue(), 0))`,
  );
}

/** What stands on the back bar: paper sheets (the par's exemplar row) and soap bars. */
async function onTheRail(): Promise<{ paper: number; soap: number }> {
  return ev(
    `(() => { const all = StuffApi.findByTemplatePath('${BAR}').getContents()` +
      `.find((t) => t.getTemplatePath() === '${BACK_BAR}').getPlaced(); ` +
      `const of = (path) => all.filter((t) => t.getTemplatePath() === path); ` +
      `return { paper: of('${PAPER_ROLL}').reduce((n, t) => n + t.getQuantity(), 0), soap: of('${SOAP_BAR}').length }; })()`,
  );
}

/** One use of the first free stall by a visitor: a flush (`bowel` spends paper). */
async function visitStall(s: Session, opts: { bowel?: boolean } = {}): Promise<string> {
  const went = await say(s, 'go stall');
  if (!went.text.split('\n').includes(INTO_STALL)) return went.text;
  await holds(s, { bladderL: 0.3, bowelKg: opts.bowel ? 0.15 : 0 });
  const { text } = await say(s, opts.bowel ? 'relieve --bowel' : 'relieve');
  await say(s, 'out');
  return text;
}

beforeAll(async () => {
  founder = await Session.open('founder', {
    startLocation: BAR,
    wizard: true,
    committees: ['/world/lounge', '/world/terminus'],
  });
  await founder.drainProse();
  // A long jump's backlog: an eval may wait on a settling world.
  await founder.cmd('settings set eval.timeoutMs 60000');
  // By day: the lounge's people are on shift, the city's shops open.
  await advanceToHour(9);
}, 600_000);

afterAll(() => {
  if (founder?.isOpen()) founder.close();
});

suite('sanitation — the spans', () => {
  it('S1 [span] · a week of lounge play: Stew keeps the restroom within its norm', async () => {
    const days: Array<{ day: number; band: string; past: number }> = [];
    for (let day = 1; day <= 7; day++) {
      for (let quarter = 0; quarter < 4; quarter++) {
        // Ordinary use: two flushes a quarter, and once a day somebody does not make the stall.
        const a = await visitor('s1', RESTROOM);
        await visitStall(a, { bowel: quarter === 1 });
        await visitStall(a);
        if (quarter === 2) {
          await holds(a, { bladderL: 0.3, bowelKg: 0 });
          expect((await say(a, 'relieve here')).text.split('\n')).toContain(HERE);
        }
        a.close();
        await stewBeats(6);
        await live(6);
      }
      const u = await upkeep();
      days.push({ day, ...u });
      log(`S1 day ${day}`, JSON.stringify(u));
      // Stew is still on the books: a seat that went unpaid walks off the job.
      expect(await ev<boolean>(`StuffApi.findByTemplatePath('${STEW}') !== null`)).toBe(true);
    }
    log('S1 week', JSON.stringify(days));
    // At the end of every day, nothing in the restroom is past what it expects.
    for (const d of days) expect(d.past, JSON.stringify(d)).toBe(0);
  }, 6 * 3_600_000);

  it('S2 [span] · a character over three sessions: about two trips a session, never nagged off-session', async () => {
    const handle = uniqueHandle('san-soak-reg');
    const trips: number[] = [];
    for (let session = 1; session <= 3; session++) {
      let s = await Session.open(handle, { startLocation: BAR });
      await s.drainProse();
      // Back from a night away: no more than a night's worth.
      const back = await urge(s);
      log(`S2 session ${session} back`, String(back));
      expect(back === undefined || back === 'could', `session ${session} began at ${back}`).toBe(true);
      // An ordinary session: fed and watered at its start (the founder's pool, which leaves the body's
      // stocks alone); to the restroom when the urge says so.
      await say(founder, `testharness pool ${handle} satiation 80`, 200);
      await say(founder, `testharness pool ${handle} hydration 80`, 200);
      let n = 0;
      for (let hour = 0; hour < 9; hour++) {
        await advanceWorldClock('1 hour');
        const band = await urge(s);
        if (band !== undefined) {
          expect((await say(s, 'south')).r.status).toBe('ok');
          expect((await say(s, 'down')).r.status).toBe('ok');
          expect((await say(s, 'go stall')).text.split('\n')).toContain(INTO_STALL);
          const { text } = await say(s, 'relieve');
          expect(text.startsWith(FLUSHED), text).toBe(true);
          await say(s, 'out');
          // A stall leaves a little on the hands (sanitation step 9): wash at
          // the basin, as S4's visitors do, or the morning `look me` reads
          // "urine-stained" — a hand left unwashed, not an accident.
          const w = await s.cmd('wash');
          const begun = w.notes.find((x) => (x as { kind?: string }).kind === 'engagement-started') as
            | { engagementId?: string }
            | undefined;
          if (begun?.engagementId) await s.awaitActivity(begun.engagementId);
          await say(s, 'up');
          await say(s, 'north');
          n += 1;
        }
      }
      trips.push(n);
      log(`S2 session ${session}`, `${n} trips`);
      // ⭐ Once more before bed, for both (#395). A bare `relieve` goes with
      // what is due, and the urge read is the fuller of the two stocks: a
      // bowel never yet due filled over three sessions and read *need* on the
      // third morning, which was that week's bread and not the night's.
      // The answers are printed: *not due* is a fine one.
      expect((await say(s, 'south')).r.status).toBe('ok');
      expect((await say(s, 'down')).r.status).toBe('ok');
      expect((await say(s, 'go stall')).text.split('\n')).toContain(INTO_STALL);
      for (const only of ['--bladder', '--bowel']) {
        const { text } = await say(s, `relieve ${only}`);
        log(`S2 session ${session} before bed ${only}`, `${text.split('\n')[0]} · then ${String(await urge(s))}`);
      }
      await say(s, 'out');
      const washed = await s.cmd('wash');
      const washing = washed.notes.find((x) => (x as { kind?: string }).kind === 'engagement-started') as
        | { engagementId?: string }
        | undefined;
      if (washing?.engagementId) await s.awaitActivity(washing.engagementId);
      s.close();
      // The night away, logged out.
      await live(15);
      s = await Session.open(handle, { startLocation: BAR });
      // Never at the limit across it: nothing soiled, no accident told.
      const look = (await say(s, 'look me')).text;
      expect(look).not.toMatch(/urine-stained|fouled/);
      s.close();
    }
    log('S2 trips', JSON.stringify(trips));
    // About two a session: one to three, never none and never a stream of them.
    for (const n of trips) expect(n).toBeGreaterThanOrEqual(1);
    for (const n of trips) expect(n).toBeLessThanOrEqual(3);
  }, 6 * 3_600_000);

  it('S3 [span] · toilets over a month: wear arrives, and a repaired toilet works again', async () => {
    const start = await toilets();
    log('S3 start', JSON.stringify(start));
    let brokenDay = 0;
    let broken = '';
    for (let day = 1; day <= 30 && brokenDay === 0; day++) {
      // Three uses a day, each taking the first free stall.
      const u = await visitor('s3', RESTROOM);
      for (let i = 0; i < 3; i++) {
        const said = await visitStall(u);
        if (said.split('\n').includes(WONT_FLUSH)) brokenDay = day;
      }
      u.close();
      await stewBeats(3);
      await live(24);
      const now = await toilets();
      log(`S3 day ${day}`, JSON.stringify(now));
      broken = now.find((t) => t.broken)?.id ?? '';
      if (broken !== '' && brokenDay === 0) brokenDay = day;
    }
    // Wear arrived within the month, in the valve, a little at a time.
    expect(brokenDay, 'no toilet wore out in a month of use').toBeGreaterThan(0);
    const worn = (await toilets()).find((t) => t.broken);
    expect(worn, 'a broken toilet').toBeTruthy();
    expect(worn!.valve).toBeLessThan(start.find((t) => t.id === worn!.id)?.valve ?? 1);
    // A plumber mends it (as blocking step 15), and it flushes again.
    const plumber = await visitor('s3-plumber', RESTROOM);
    await say(founder, `testharness competence ${plumber.handle} plumbing competent`, 200);
    await hand(plumber, NEEDLE_CASE);
    await hand(plumber, HIDE);
    let inIt = false;
    for (let i = 0; i < 3 && !inIt; i++) {
      expectOk((await say(plumber, 'go stall')).r);
      const here = await ev<string>(
        `StuffApi.findById('${await idOf(plumber)}').getContainer().getContents().find((t) => t.getTemplatePath() === '${TOILET}')?.stuffId ?? ''`,
      );
      inIt = here === worn!.id;
      if (!inIt) {
        // Not this one: lock it, so the next `go stall` takes the next.
        await say(plumber, 'lock stall');
        await say(plumber, 'out');
      }
    }
    expect(inIt, 'the plumber reached the broken toilet').toBe(true);
    const r = await plumber.cmd('repair toilet');
    log('S3 repair', squash(await r.said()));
    expectOk(r);
    const started = r.notes.find((x) => (x as { kind?: string }).kind === 'engagement-started') as
      | { engagementId?: string }
      | undefined;
    if (started?.engagementId) await plumber.awaitActivity(started.engagementId);
    expect((await say(plumber, 'look toilet')).text).not.toMatch(/It is broken/);
    await holds(plumber, { bladderL: 0.3, bowelKg: 0 });
    expect((await say(plumber, 'relieve')).text.startsWith(FLUSHED)).toBe(true);
    await say(plumber, 'out');
    plumber.close();
  }, 12 * 3_600_000);

  it('S4 [span] · supplies over a week: run down, restocked from the par, the par refilled by the runner job', async () => {
    const start = { sheets: await sheets(), soap: await soap(), rail: await onTheRail() };
    log('S4 start', JSON.stringify(start));
    let emptied = false;
    let soapRanOut = false;
    for (let day = 1; day <= 7; day++) {
      // Eight visits a day that spend paper (four sheets a time) and wash with soap.
      for (let quarter = 0; quarter < 4; quarter++) {
        const v = await visitor('s4', RESTROOM);
        for (let i = 0; i < 2; i++) {
          await visitStall(v, { bowel: true });
          const w = await v.cmd('wash');
          const begun = w.notes.find((x) => (x as { kind?: string }).kind === 'engagement-started') as
            | { engagementId?: string }
            | undefined;
          if (begun?.engagementId) await v.awaitActivity(begun.engagementId);
        }
        v.close();
        const nowSheets = await sheets();
        const nowSoap = await soap();
        if (nowSheets.some((n) => n === 0)) emptied = true;
        if (nowSoap.some((kg) => kg <= 0)) soapRanOut = true;
        await stewBeats(4);
        await live(6);
      }
      log(`S4 day ${day}`, JSON.stringify({ sheets: await sheets(), soap: await soap(), rail: await onTheRail() }));
    }
    // Paper and soap ran down.
    expect(emptied, 'a holder ran out of paper in a week').toBe(true);
    const soapNow = await soap();
    expect(soapNow.reduce((a, b) => a + b, 0)).toBeLessThan(start.soap.reduce((a, b) => a + b, 0) + (soapRanOut ? 1 : 0));
    log('S4 soap', JSON.stringify({ start: start.soap, now: soapNow, ranOut: soapRanOut }));

    // ── the par, refilled by the runner job ──
    // The head bartender (or Dave, covering) reads the par sheet and posts the carriage.
    await advanceToHour(10);
    const runner = await Session.open(uniqueHandle('san-soak-runner'), { startLocation: BAR });
    await runner.drainProse();
    let board = '';
    for (let i = 0; i < 12 && !/\[\d+\][^\n]*(paper|soap)/i.test(board); i++) {
      for (const keeper of [TOLLA, BEV, DAVE]) {
        await ev(`StuffApi.findByTemplatePath('${keeper}')?.fireBeat('/lib/behavior/restocks') ?? null`).catch(() => null);
      }
      board = (await say(runner, 'job')).text;
      if (!/\[\d+\][^\n]*(paper|soap)/i.test(board)) await advanceWorldClock('1 hour');
    }
    const gigs = [...board.matchAll(/\[(\d+)\]([^\n]*)/g)].filter((m) => /paper|soap/i.test(m[2]!));
    log('S4 board', board);
    // ⚠ Seen on a fresh world (W10c's probe): the rail starts empty and the house's advance (170) funds the first
    // lines it reads — gin 83, vodka 73, sugar 4 — so the restroom's lines wait on the till; and Stew's seat draws
    // 24 a day from the same account. A red here names that, not the restroom.
    expect(gigs.length, `the par posted no carriage bounty for the restroom's paper or soap — the board:\n${board}`).toBeGreaterThan(0);
    const railBefore = await onTheRail();
    // The runner fronts the goods: an account to buy with, Market Street, and back.
    runner.close();
    await fundedAccount(runner.handle, 60, 'sanitation soak S4 — the runner');
    let r2 = await Session.open(runner.handle, { startLocation: SUPPLY });
    await r2.drainProse();
    for (const [, n, what] of gigs) {
      const count = Number(/supply (\d+)/.exec(what!)?.[1] ?? '1');
      const isPaper = /paper/i.test(what!);
      const bought = await say(r2, isPaper ? `buy paper ${count}` : `buy soap ${count}`);
      log(`S4 buy for [${n}]`, bought.text);
      expectOk(bought.r);
    }
    r2.close();
    r2 = await Session.open(runner.handle, { startLocation: BAR });
    await r2.drainProse();
    for (const what of ['paper', 'soap']) {
      if (!gigs.some(([, , w]) => new RegExp(what, 'i').test(w!))) continue;
      expectOk((await say(r2, `put ${what} on bench`)).r);
    }
    for (const [, n] of gigs) {
      const done = await say(r2, `job complete ${n}`);
      expectOk(done.r);
    }
    r2.close();
    // The keeper lands the bench onto the rail, and the rail holds more than before.
    for (let i = 0; i < 4; i++) {
      for (const keeper of [TOLLA, BEV, DAVE]) {
        await ev(`StuffApi.findByTemplatePath('${keeper}')?.fireBeat('/lib/behavior/restocks') ?? null`).catch(() => null);
      }
      await advanceWorldClock('20 minutes');
    }
    const railAfter = await onTheRail();
    log('S4 rail', JSON.stringify({ before: railBefore, after: railAfter }));
    expect(railAfter.paper + railAfter.soap).toBeGreaterThan(railBefore.paper + railBefore.soap);
    // …and Stew restocks the empty holder from it.
    await stewBeats(12);
    const end = await sheets();
    log('S4 end', JSON.stringify({ sheets: end, soap: await soap(), rail: await onTheRail() }));
    expect(end.every((n) => n > 0), JSON.stringify(end)).toBe(true);
  }, 8 * 3_600_000);

  it('S5 [span] · the Wharfside outfall over a game week: each flush passes in hours; downstream carries less', async () => {
    founder.close();
    founder = await Session.open('founder', {
      startLocation: REGISTRY_OFFICE,
      wizard: true,
      committees: ['/world/lounge', '/world/terminus'],
    });
    await founder.drainProse();
    expectOk((await say(founder, `clone ${TOILET} --here`)).r);
    const load = (): Promise<number> =>
      ev<number>(`StuffApi.findByTemplatePath('${OUTFALL}').dischargeLoad().load`, '/world/terminus');
    const standing = await ev<number>(`StuffApi.findByTemplatePath('${OUTFALL}').dischargeLoadPerSecond`, '/world/terminus');
    /**
     * ⭐ The river, read as a person reads it: a visitor with the water pack's test kit runs `analyze water` on the
     * bank below the outfall and on the estuary reach. Its fitness line is banded — nothing · traces · fouled.
     */
    const FIT = ['the kit finds nothing in it; fit to drink', 'traces of an outfall above here, thinned out', 'fouled — an outfall above here; unfit to drink unboiled'];
    const fitness = async (place: string): Promise<number> => {
      const w = await visitor('s5-kit', place);
      await hand(w, TEST_KIT);
      const said = (await say(w, 'analyze water', 1_500)).text.split('\n');
      w.close();
      const at = FIT.findIndex((line) => said.includes(line));
      expect(at, `no fitness line at ${place}: ${said.join(' | ')}`).toBeGreaterThanOrEqual(0);
      return at;
    };
    const river = async (): Promise<{ at: number; below: number }> => ({ at: await fitness(AT_OUTFALL), below: await fitness(DOWNSTREAM) });
    const first = await load();
    log('S5 start', JSON.stringify({ standing, load: first, river: await river() }));
    const peaks: number[] = [];
    const settled: number[] = [];
    for (let day = 1; day <= 7; day++) {
      for (let quarter = 0; quarter < 4; quarter++) {
        const u = await visitor('s5', REGISTRY_OFFICE);
        await holds(u, { bladderL: 0.3, bowelKg: 0.2 });
        expect((await say(u, 'relieve')).text.startsWith(FLUSHED)).toBe(true);
        u.close();
        const peak = await load();
        peaks.push(peak);
        // The flush rose the outfall's load.
        expect(peak).toBeGreaterThan(standing);
        if (quarter === 0) {
          // …and the river below it never reads worse than the bank under the outfall (decay and dilution).
          const rv = await river();
          expect(rv.below, JSON.stringify(rv)).toBeLessThanOrEqual(rv.at);
        }
        await live(6);
        settled.push(await load());
      }
      log(`S5 day ${day}`, JSON.stringify({ peaks: peaks.slice(-4), settled: settled.slice(-4) }));
    }
    // Six hours on, every flush had passed: back within 1 % of the standing discharge.
    for (const s of settled) expect(Math.abs(s - standing) / standing).toBeLessThan(0.01);
    // A week of use leaves no standing rise.
    expect(Math.abs((await load()) - first) / standing).toBeLessThan(0.01);
  }, 6 * 3_600_000);

  it('S6 [span] · the seat left empty: with Stew off stage the restroom runs down', async () => {
    founder.close();
    founder = await Session.open('founder', {
      startLocation: BAR,
      wizard: true,
      committees: ['/world/lounge', '/world/terminus'],
    });
    await founder.drainProse();
    const stew = await ev<string>(`StuffApi.findByTemplatePath('${STEW}')?.stuffId ?? ''`);
    // ⚠ (soak lane, 12-24) `testharness vanish` refuses a person since
    // sweep-1 (#348): "end a body with `testharness body-kill`". The seat is
    // left empty the same way — nobody tidies the restroom.
    if (stew !== '') expect((await say(founder, `testharness body-kill #${stew}`, 300)).r.status).toBe('ok');
    for (let day = 1; day <= 3; day++) {
      for (let quarter = 0; quarter < 4; quarter++) {
        const a = await visitor('s6', RESTROOM);
        await visitStall(a, { bowel: quarter === 1 });
        await visitStall(a);
        if (quarter === 2) {
          await holds(a, { bladderL: 0.3, bowelKg: 0 });
          expect((await say(a, 'relieve here')).text.split('\n')).toContain(HERE);
        }
        a.close();
        await live(6);
      }
      log(`S6 day ${day}`, JSON.stringify(await upkeep()));
    }
    const u = await upkeep();
    expect(u.past, JSON.stringify(u)).toBeGreaterThan(0);
  }, 4 * 3_600_000);
});

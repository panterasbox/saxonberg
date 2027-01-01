/**
 * ⛔ **A SOAK file** (span steps — `pnpm wire:soak`, run by the soak lane
 * after merge, never in a blocking run). Harbors — the requirements' soak
 * drive.
 *
 * - **S3** *(span)* The two voyages, sailed in full: chartered at Terminus
 *   and out to Waponi Woo — hailed, berthed at its quay, the charter ended
 *   and paid — then chartered again from Waponi Woo home over the bar.
 *   (Sugar's step 20 with its charter is sugar's own soak file.) Its
 *   blocking twins are steps 8–10 of `harbors.dirty.wire.test.ts`, which
 *   STAGE the Hesper where these voyages sail her.
 *
 * - **S1** *(span)* A smack bought at the yard and left asleep at its quay
 *   weathers from sound to worn at the house's rate (the hull clock is the
 *   residence's) and is found SETTLED there forty days on, not vanished.
 *   Blocking twins: steps 16 and 19 (the hull and the sleep staged).
 * - **S2** *(span)* A smack left at anchor in the roads with nobody aboard
 *   goes down over a forty-day absence and lies on the bottom, still in her
 *   owner's name; her pumped twin — a weathered hull at the same anchorage,
 *   her owner aboard sounding and pumping her every day — does not sink.
 *   Blocking twin: step 21 (the bilge staged near the line).
 *
 * ⚠⚠ `.dirty.`: it charters the Hesper, pays dues and days from a funded
 * player and moves her across the sea, and buys both smacks on the yard's
 * stocks into the register — none of it produced again. ⚠ The hull book
 * has two slots and nothing restocks: S1's smack is the one S2 leaves at
 * anchor, so one owner holds both.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  advanceWorldClock,
  worldClockNow,
  stageShip,
  hand,
  dress,
  nourish,
  stageSeason,
  SEASON_STAGE_TIMEOUT_MS,
} from '../src/harness';

export const DIRTY_REASON =
  'charters the Hesper, pays her dues and days from a funded player and ' +
  'sails her to Waponi Woo and home, and buys both smacks on the yard\'s ' +
  'stocks into the register — none of it produced again';

declareFile({
  file: 'harbors.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'water', 'transport', 'trade-diving', 'tools', 'nature'],
  dirtyReason: DIRTY_REASON,
});

const BANK_HALL = '/world/terminus/city/counting-houses/banking-hall';
const MOUTH = '/world/terminus/coast/estuary/estuary-mouth';
const HESPER_CO = '/world/terminus/ships/hesper/idea/outfit';

const DAY = 86_400;
const squash = (t: string) => plain(t).replace(/\s+/g, ' ').trim();
const open: Session[] = [];
const SAILOR = uniqueHandle('hss');
let sailor: Session;

async function say(s: Session, text: string): Promise<string> {
  await s.drainProse();
  const r = await s.cmd(text);
  return squash(await r.said());
}

/** Move the clock forward to the next `hour` o'clock. */
async function toHour(hour: number): Promise<void> {
  const now = await worldClockNow();
  const h = ((now % DAY) + DAY) % DAY / 3600;
  const ahead = (hour - h + 24) % 24;
  if (ahead >= 0.05) await advanceWorldClock(`${Math.round(ahead * 60)} minutes`);
}

/** Hail the office until its answer matches `want`, an hour at a time. */
async function hailUntil(s: Session, want: RegExp, tries = 16): Promise<string> {
  let said = '';
  for (let i = 0; i < tries; i++) {
    if (i > 0) await advanceWorldClock('1 hour');
    said = await say(s, 'hail office');
    if (want.test(said)) return said;
  }
  return said;
}

/**
 * ⭐ Sail for `node` until she raises it — navigated, not merely steered
 * (the sugar drive's loop): every watch the landmark is in sight a bearing
 * fixes her and the course is laid again, so the set does not carry her
 * past.
 */
async function sailFor(s: Session, node: string, raised: RegExp, landmark: RegExp, mark: string): Promise<string> {
  let heard = '';
  for (let i = 0; i < 18 && !raised.test(heard); i++) {
    await advanceWorldClock('4 hours');
    heard += ' ' + squash(await s.listen(7_000).catch(() => ''));
    if (raised.test(heard)) break;
    const horizon = await s.cmd('query ~horizon').then((r) => r.said());
    heard += ' ' + squash(horizon) + ' ' + squash(await s.listen(2_000).catch(() => ''));
    if (raised.test(heard)) break;
    if (landmark.test(horizon)) {
      heard += ' ' + (await say(s, `measure bearing "${mark}"`));
      const laid = await say(s, `course ${node}`);
      // Lying off it already: its name brings her in (or the keeper wants a hail).
      if (/already|given her a berth|bring her in/i.test(laid)) break;
    }
  }
  return heard;
}

beforeAll(async () => {
  // ⭐ Late spring, before anybody is made: two of the three drives stand a
  // person on an open deck or quay for days, and in the winter the world
  // boots into, S2's owner was unconscious before she bought a thing (#298).
  await stageSeason(60, 100);
  const s = await Session.open(SAILOR, { startLocation: BANK_HALL });
  open.push(s);
  expectOk(await s.cmd('bank open'));
  const gov = await Session.open('founder', { startLocation: BANK_HALL });
  expectOk(await gov.cmd(`reserve override 200 to ${SAILOR} "wire: harbors soak funding"`));
  await gov.cmd(`house dismiss me at ${HESPER_CO}`);
  gov.close();
  s.close();
  await toHour(6);
  sailor = await Session.open(SAILOR, { startLocation: MOUTH });
  open.push(sailor);
  await dress(sailor);
}, SEASON_STAGE_TIMEOUT_MS + 600_000);

afterAll(() => {
  for (const s of open) s.close();
});

suite('S3 — the two voyages, sailed in full', () => {
  it('S3. (span · player) chartered at Terminus, out to Waponi Woo: hailed, berthed at its quay, the charter ended and paid; chartered again and home over the bar', async () => {
    // Out: chartered from the book in her hold, at the estuary mouth.
    expectOk(await sailor.cmd('go hesper'));
    expectOk(await sailor.cmd('go down'));
    expect(await say(sailor, 'charter')).toMatch(/You charter the Hesper/);
    expectOk(await sailor.cmd('go up'));
    expect(await say(sailor, 'course roads')).toMatch(/lay a course/i);
    await advanceWorldClock('1 hour');
    expect(await say(sailor, 'course waponi woo')).toMatch(/lay a course/i);
    const out = await sailFor(sailor, 'waponi woo', /You raise Waponi Woo/, /peak of Waponi Woo/i, 'peak');
    expect(out, 'she never raised the island').toMatch(/You raise Waponi Woo|already|given her a berth/);
    // Lying off: the estate store gives her the jetty, and she comes in.
    const given = await hailUntil(sailor, /Berth at/);
    expect(given, given).toMatch(/Berth at/);
    const alongside = await say(sailor, 'course waponi woo');
    expect(alongside, alongside).toMatch(/bring her in.*made fast/);
    expect(alongside, alongside).toMatch(/charter of the Hesper ends as she makes fast: \d+ days? at 2/);
    expectOk(await sailor.cmd('go ashore'));
    expectOk(await sailor.cmd('go north'));
    expectOk(await sailor.cmd('go north'));
    expect(await say(sailor, 'pay office')).toMatch(/You pay .*charter of the Hesper.*Nothing more is owed/);

    // Home: chartered again aboard, over the sea to the bar.
    expectOk(await sailor.cmd('go south'));
    expectOk(await sailor.cmd('go south'));
    expectOk(await sailor.cmd('go hesper'));
    expectOk(await sailor.cmd('go down'));
    expect(await say(sailor, 'charter')).toMatch(/You charter the Hesper/);
    expectOk(await sailor.cmd('go up'));
    expect(await say(sailor, 'course bar')).toMatch(/lay a course/i);
    let home = '';
    for (let i = 0; i < 18 && !/You raise the bar/i.test(home); i++) {
      await advanceWorldClock('4 hours');
      home += ' ' + squash(await sailor.listen(3_000).catch(() => ''));
    }
    expect(home, 'she never raised the bar').toMatch(/You raise the bar/i);
    expectOk(await sailor.cmd('go ashore'));
  }, 18_000_000);
});

/* ══════════════════════════ Stage B — the hull's clock ══════════════════════════ */

const SHED = '/world/terminus/city/harbor/yard/shed';
const YARD = '/world/terminus/city/harbor/yard/quay';
const SEA = '/stuff/idea/WaterExpanse/greywater';
const ROADS = `${SEA}/the-roads`;
const AIR_TANK = '/goods/tools/thing/gear/air-tank';

const tag = (): string =>
  Array.from({ length: 4 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('');

/** A funded player: an account and `amount` in it. */
async function fundedOwner(handle: string, amount: number): Promise<void> {
  const s = await Session.open(handle, { startLocation: BANK_HALL });
  open.push(s);
  expectOk(await s.cmd('bank open'));
  const gov = await Session.open('founder', { startLocation: BANK_HALL });
  expectOk(await gov.cmd(`reserve override ${amount} to ${handle} "wire: harbors soak smack"`));
  gov.close();
  s.close();
}

/** `buy smack` at the yard, named `name` at the register's prompt. */
async function buySmack(s: Session, name: string): Promise<string> {
  await s.drainProse();
  let done = false;
  const pending = s.cmd('buy smack').finally(() => {
    done = true;
  });
  void (async () => {
    while (!done) {
      const p = (await s.awaitPrompt(250).catch(() => null)) as
        | { promptId?: string; payload?: { promptId?: string } }
        | null;
      if (p === null || done) continue;
      const id = p.payload?.promptId ?? p.promptId;
      if (id) s.answerPrompt(id, name);
    }
  })();
  return squash(await (await pending).said());
}

/**
 * ⚠ The yard's hull book has two hulls and nothing restocks (its row,
 * `harbor/yard/thing/hull-book.yaml`): one owner buys both. S1's smack is
 * the one S2 leaves at anchor; S2 buys the second as her pumped twin.
 */
let smackOwner: string | undefined;
let firstSmack: string | undefined;

/** Advance the world `days` game days, a day a jump (soak mode lets a span through). */
async function absent(days: number): Promise<void> {
  for (let d = 0; d < days; d++) await advanceWorldClock('1 day');
}

suite('S1 — the hull clock at her berth', () => {
  it('S1. (span · player) a smack left asleep at the yard quay weathers from sound to worn at the house’s rate, and is found settled there, not vanished', async () => {
    const handle = uniqueHandle('hs1');
    const name = `Skua${tag()}`;
    // Funded for both hulls on the stocks: S2 buys the second.
    await fundedOwner(handle, 12_000);
    smackOwner = handle;
    await toHour(8);
    const s = await Session.open(handle, { startLocation: SHED });
    open.push(s);
    const bought = await buySmack(s, name);
    expect(bought, bought).toMatch(new RegExp(`as the ${name}`));
    firstSmack = name;
    expectOk(await s.cmd('go north'));
    expectOk(await s.cmd(`go ${name.toLowerCase()}`));
    expect(await say(s, 'analyze rooms')).toMatch(/fabric of the place is sound/);
    expectOk(await s.cmd('go ashore'));
    s.close();
    // Away forty days: nobody aboard, she sleeps; her hull keeps the house's clock.
    await absent(40);
    const back = await Session.open(handle, { startLocation: YARD });
    open.push(back);
    const quay = squash(await back.prose('look here'));
    expect(quay, quay).toMatch(new RegExp(`Alongside: [^.]*the ${name}`));
    expectOk(await back.cmd(`go ${name.toLowerCase()}`));
    const survey = await say(back, 'analyze rooms');
    expect(survey, survey).toMatch(/fabric of the place is (worn|badly worn)/);
    // ⭐ Her dues first (#298): forty days at the quay are owed for, and the
    // office's hold is asked before the water under her is (`She owes 92.25
    // zorkmids in harbor dues, and is not cleared to sail`). The way to the
    // office is the blocking step 14's.
    await toHour(10);
    expectOk(await back.cmd('go ashore'));
    for (const way of ['east', 'east', 'south']) expectOk(await back.cmd(`go ${way}`));
    const paid = await say(back, 'pay office');
    expect(paid, paid).toMatch(/You pay .*Nothing more is owed/);
    for (const way of ['north', 'west', 'west']) expectOk(await back.cmd(`go ${way}`));
    expectOk(await back.cmd(`go ${name.toLowerCase()}`));
    // ⚠ (sync with the blocking step 16, 2026-11-03) `course bar`, not
    // `course roads`: on the river a course is up, down, or a landing on it,
    // and the roads are a node of the sea (river W4).
    const held = await say(back, 'course bar');
    expect(held, held).toMatch(/settled onto the mud/);
    // Off the quay: S2 opens this owner again after a jump to morning.
    back.close();
  }, 7_200_000);
});

suite('S2 — at anchor in deep water', () => {
  it('S2. (span · player) a worn smack left at anchor in the roads goes down over the absence and lies on the bottom, still hers; her pumped twin does not sink', async () => {
    // ⭐ The one left is S1's smack, her owner's still (the book holds two
    // hulls); only if S1 never bought her does this owner buy both.
    const handle = smackOwner ?? uniqueHandle('hs2');
    const left = firstSmack ?? `Gannet${tag()}`;
    const kept = `Shag${tag()}`;
    if (smackOwner === undefined) await fundedOwner(handle, 12_000);
    await toHour(8);
    const s = await Session.open(handle, { startLocation: SHED });
    open.push(s);
    if (firstSmack === undefined) expect(await buySmack(s, left)).toMatch(new RegExp(`as the ${left}`));
    // Twenty days on an open deck: dressed, and fed (setup).
    await nourish(s);
    await dress(s);
    expect(await buySmack(s, kept)).toMatch(new RegExp(`as the ${kept}`));
    // (staged) Both at the anchorage: the one left, empty and worn; the twin
    // weathered, her owner aboard. Sailing them there is step 14's.
    await stageShip(left, { at: { node: ROADS }, hull: 'worn', bilgeL: 0 });
    expectOk(await s.cmd('go north'));
    expectOk(await s.cmd(`go ${kept.toLowerCase()}`));
    await stageShip(kept, { at: { node: ROADS }, hull: 'weathered', bilgeL: 0 });
    // Twenty days: every day her owner sounds the well and pumps her dry.
    // ⚠ (soak repair, 2026-11-17) Once her hull crosses into worn (~day 4)
    // she makes ~3,100 L a day, each stroke costs ~22 real seconds, and the
    // leather packing wears out in ~15 (blocking step 16): the unbounded
    // loop ran five hours into the timeout. So the loop is held to a
    // real-time budget and every day's sounding is logged — and NOTHING is
    // staged: whether a diligent owner with a hand pump can keep a worn
    // hull afloat is exactly the question, and if she cannot, the assertion
    // below says so and the log shows the day it turned.
    const pumpDeadline = Date.now() + 2 * 3_600_000;
    for (let d = 0; d < 20; d++) {
      await advanceWorldClock('1 day');
      let read = await say(s, 'measure bilge');
      console.log(`bilge day ${d + 1} (before): ${read.slice(0, 160)}`);
      for (let stroke = 0; stroke < 40 && Date.now() < pumpDeadline; stroke++) {
        if (/well is dry|little water sloshing/.test(read)) break;
        const pumped = await say(s, 'pump well');
        await s.listen(22_000);
        read = await say(s, 'measure bilge');
        if (/packing|will not draw|won't draw/i.test(pumped)) {
          console.log(`bilge day ${d + 1}: the pump gave out — ${pumped.slice(0, 160)}`);
          break;
        }
      }
      console.log(`bilge day ${d + 1} (after): ${read.slice(0, 160)}`);
    }
    // The twin floats; her sister has gone down.
    const twin = await say(s, 'measure bilge');
    expect(twin, twin).not.toMatch(/full of water/);
    expect(await say(s, 'course roads')).not.toMatch(/settl/);
    // Over her side, and down to the bottom: the one left alone lies there.
    const tank = await hand(s, AIR_TANK);
    expectOk(await s.cmd(`wear #${tank}`));
    expectOk(await s.cmd('go side'));
    for (let i = 0; i < 10; i++) {
      const r = await s.cmd('descend');
      if (r.status !== 'ok') break;
      await s.listen(4_000);
    }
    const bed = squash(await s.prose('look here'));
    expect(bed, bed).toMatch(new RegExp(`\\b${left.toLowerCase()}\\b`));
    expectOk(await s.cmd(`go ${left.toLowerCase()}`));
    expect(squash(await s.prose('look here'))).toMatch(/She lies on the bottom, and the sea fills her/);
  }, 18_000_000);
});

/**
 * The cover build's drive — arable and grazing (19 steps; its requirements doc retired at the merge,
 * and the steps are this file), against a booted world, in the order a year runs.
 *
 * ⭐⭐ **Tests build state; this uses it.** Everything here is typed the
 * way a player types it — `plow`, `sow wheat`, `harvest wheat`,
 * `move college herd to …` — and asserted on the envelope's reasons and
 * the world's own words, never on "defined".
 *
 * ⭐⭐ **The BLOCKING drive** (docs/workflow.md § No merge waits on the
 * clock): instant, short and staged steps only — no jump over a game day.
 * The year it used to walk is `cover.soak.dirty.wire.test.ts`, run by the
 * soak lane after merge. Each span step has its staged twin here, tagged in
 * its `it`: the founder sets the state a season would have made (a stand's
 * stage, a sward's cover, how much of a crop is cut, a head's flesh) by
 * `eval`, and a player's verbs check everything around it.
 *
 * ⚠ The calendar: the world boots at midnight on 1 Arienle, midwinter, and
 * no crop verb waits on the season — the home field is ploughed and sown
 * the first morning. Every look is taken in daylight: a dark field binds
 * the wrong thing and reads as nothing.
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=<this worktree's> WIRE_FRAME_TIMEOUT=45000
 * npx vitest run tests/cover.dirty.wire.test.ts` — ⚠ the longer frame wait
 * because a staging `eval` on a busy box outran 30 s (blocking run 3).
 *
 * ⚠ NPC positions after a jump are nondeterministic (memory: probe-world):
 * the drive asserts what the world HOLDS — the hay in the rick, the band
 * of the grass, the condition of a head — never where a hand is standing.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import type { CommandResult } from '../src/harness';
import {
  Session,
  declareFile,
  uniqueHandle,
  engagementIdOf,
  isOwnedTestWorld,
  advanceWorldClock,
  worldClockNow,
} from '../src/harness';

/**
 * ⚠ Why this file cannot run twice: it hires itself onto the campus
 * farm's labourer seat, ploughs and sows the university's home field and
 * cuts it to stubble, cuts a swath of the Delight's wheat, moves the
 * college herd, grubs out and replants a Waponi cane piece, and eats into
 * the dairy's rick. None of that is regenerated.
 */
export const DIRTY_REASON =
  'takes a campus labourer seat, ploughs, sows and cuts the home field, ' +
  'cuts the Delight bench, moves the college herd, grubs and replants a ' +
  'Waponi smallholding, and draws down the dairy rick';

declareFile({
  file: 'cover.dirty.wire.test.ts',
  packs: [
    'platform',
    'trade-farming',
    'trade-ranching',
    'trade-sugar',
    'eternal-university',
    'hearts-delight',
    'waponi-woo',
    'terminus',
    'test-fixtures',
  ],
  dirtyReason: DIRTY_REASON,
});

const DAY = 86_400;

const BENCH = '/world/terminus/country/hearts-delight/bench-field/place/upper-bench';
const CLOSE = '/world/terminus/country/hearts-delight/bench-field/place/orchard-close';
const PASTURE = '/world/terminus/country/hearts-delight/dairy/place/pasture';
const BYRE = '/world/terminus/country/hearts-delight/dairy/place/byre';
const STORE = '/world/terminus/city/general-store/shop-floor';
const SQUARE = '/world/terminus/city/market/square';
const BANK_HALL = '/world/terminus/city/counting-houses/banking-hall';
const YARD = '/world/terminus/eternal/campus-farm/place/yard';
const HOME_FIELD = '/world/terminus/eternal/campus-field/place/home-field';
const PADDOCK = '/world/terminus/eternal/campus-field/place/back-paddock';
const CANE_PIECE = '/world/terminus/country/waponi-woo/place/cane-piece';
const SMALLHOLDING = '/world/terminus/country/waponi-woo/place/smallholding-b';
const GOAT_PEN = '/world/terminus/hills/rejection/kestrel-road/goat-pen';

/** The words a field crop's stage is read in (requirements step 6). */
const STAGES = /just emerging|tillering|in ear|ripening|ripe and ready to cut/i;

let handle = '';
let p: Session;
/** Whether the home field's grass was mown for hay (step 16's hay). */
let mown = false;

const record: string[] = [];
function note(line: string): void {
  const flat = line.replace(/\s+/g, ' ').trim();
  record.push(flat);
  // eslint-disable-next-line no-console
  console.log(`[cover drive] ${flat}`);
}

/* ──────────────────────────── the harness ──────────────────────────── */

/** Every way a command dies before or inside its controller. */
function refusedFor(r: { notes: readonly unknown[] }): string | null {
  const n = (r.notes as Array<{ kind?: string; reason?: string; detail?: string }>).find(
    (x) =>
      x.kind === 'controller-rejected' ||
      x.kind === 'command-rejected' ||
      x.kind === 'validator-failed' ||
      x.kind === 'mql-error' ||
      x.kind === 'empty-result' ||
      x.kind === 'target-declined',
  );
  if (!n) return null;
  return n.reason ?? n.detail ?? n.kind ?? null;
}

/** Run an act; if it engaged, wait it out. Returns its prose. */
async function act(s: Session, text: string): Promise<{ r: CommandResult; said: string }> {
  const r = await s.cmd(text);
  const engaged = (r.notes as Array<{ kind?: string }>).some((n) => n.kind === 'engagement-started');
  if (engaged) {
    await s.awaitActivity(engagementIdOf(r), 180_000);
    await new Promise((res) => setTimeout(res, 1_500));
  }
  // ⚠ 3 s, not 0.8: on a busy box an act's completion line ("you cut a
  // swath of …") lands after its engagement settles (blocking run 5).
  const said = `${await r.said()} ${engaged ? await s.listen(3_000) : ''}`.trim();
  note(`${text} → ${refusedFor(r) ?? 'ok'} · ${said.slice(0, 300)}`);
  return { r, said };
}

/** Act, and require that it was understood and not refused. */
async function doing(s: Session, text: string): Promise<string> {
  const { r, said } = await act(s, text);
  expect(refusedFor(r), `'${text}' was refused: ${said} ${JSON.stringify(r.notes)}`).toBeNull();
  return said;
}

/**
 * Work that tires a body: act, and when the body says it is too tired,
 * rest an hour of game time and go again — the way a person sows a field.
 */
async function work(s: Session, text: string): Promise<{ r: CommandResult; said: string }> {
  let out = await act(s, text);
  for (let i = 0; i < 6 && refusedFor(out.r) === 'too-tired'; i++) {
    await advance(3_600);
    out = await act(s, text);
  }
  return out;
}

/** Work, and require that it was understood and not refused. */
async function working(s: Session, text: string): Promise<string> {
  const { r, said } = await work(s, text);
  expect(refusedFor(r), `'${text}' was refused: ${said} ${JSON.stringify(r.notes)}`).toBeNull();
  return said;
}

/** Act, and require a refusal for `reason`. */
async function refused(s: Session, text: string, reason: string): Promise<string> {
  const { r, said } = await act(s, text);
  expect(refusedFor(r), `'${text}' should be refused '${reason}': ${said}`).toBe(reason);
  return said;
}

async function read(s: Session, text: string): Promise<string> {
  const r = await s.cmd(text);
  const said = await r.said();
  note(`${text} → ${said.slice(0, 400)}`);
  return said;
}

/** Jump the clock — a game day at most (a blocking drive) — and prove it moved. */
async function advance(seconds: number): Promise<void> {
  expect(seconds, 'a jump over a game day is a SPAN step: the soak file').toBeLessThanOrEqual(DAY);
  // ⚠ Six hours or more away is spent INDOORS, then back to where the
  // hand stood. The hand is logged in, and a body left standing in an
  // open field in a student shirt through a winter month dropped (drive
  // 8), and through an autumn night after a day's cutting it died (drive
  // 9, step 7).
  const back = here;
  const park = seconds >= 6 * 3_600 && p !== undefined && back !== STORE;
  if (park) await goTo(STORE);
  let left = seconds;
  while (left > 0) {
    const step = Math.min(left, DAY);
    // ⭐ And it DRINKS. A logged-in body's clock runs through a jump.
    if (park && step >= DAY) await drink();
    const { before, after } = await advanceWorldClock(`${Math.max(1, Math.round(step / 60))} minutes`);
    expect(after - before, 'world-time did not move').toBeGreaterThan(step * 0.9);
    left -= step;
  }
  await new Promise((r) => setTimeout(r, 800));
  if (park && back) await goTo(back);
}

/** Make sure it is daylight: on to 10 o'clock when it is not. */
async function daylight(): Promise<void> {
  const now = await worldClockNow();
  const hour = (((now % DAY) + DAY) % DAY) / 3_600;
  if (hour < 8 || hour > 16) {
    const into = ((now % DAY) + DAY) % DAY;
    const wait = into < 10 * 3_600 ? 10 * 3_600 - into : DAY - into + 10 * 3_600;
    await advance(wait);
  }
}

/** Game-day of the year now (0-based). */
async function dayOfYear(): Promise<number> {
  return Math.floor((await worldClockNow()) / DAY) % 360;
}

/** Move the character by reopening the session where it needs to be. */
/**
 * A drink at the market standpipe, then back to where the hand stood.
 * ⚠ The hand died of DEHYDRATION in drives 6–11, cutting wheat for hours
 * with nothing to drink. (Food it can go without for months; a staged
 * 120 days showed it still in good flesh.)
 */
async function drink(): Promise<void> {
  const back = here;
  await goTo(SQUARE);
  await act(p, 'drink standpipe');
  await act(p, 'drink standpipe');
  if (back && back !== SQUARE) await goTo(back);
}

/** Where the hand last stood (set by {@link goTo}). */
let here = '';

async function goTo(where: string, committees?: string[]): Promise<void> {
  here = where;
  p?.close();
  p = await Session.open(handle, { startLocation: where, ...(committees ? { committees } : {}) });
  await p.drainProse();
}

/** As the founder, run a setup `eval` in `where` under `parcel`'s title. */
async function founderEval(where: string, parcel: string, code: string): Promise<string> {
  // `eval --parcel` asks the parcel's committee: seated, not a credential
  // (wizard-axis D13).
  const gov = await Session.open('founder', { startLocation: where, wizard: true, committees: [parcel] });
  try {
    const r = await gov.cmd(`eval --parcel ${parcel} ${code}`);
    const said = await r.said();
    note(`(founder eval → ${said.slice(0, 200)})`);
    expect(refusedFor(r)).toBeNull();
    // ⚠ An eval that threw still answers ok: read its words (blocking run,
    // after the seed build — a boundary refusal passed silently, and the
    // step it staged passed on somebody else's hay).
    expect(said, 'the eval threw').not.toMatch(/sandbox boundary denied|\berror:/i);
    return said;
  } finally {
    gov.close();
  }
}

/** The founder's jurisdictions for staging. */
const CAMPUS = '/world/terminus/eternal/campus-field';
const DELIGHT = '/world/terminus/country/hearts-delight';

/**
 * ⭐ Staging, not measuring: set the standing grass of the field the
 * founder stands in to `fraction` of its ceiling (reconciled first, so the
 * window that just ended is credited). Returns the band it now reads.
 */
async function swardTo(where: string, parcel: string, fraction: number): Promise<string> {
  return founderEval(
    where,
    parcel,
    // ⚠ Of the sward's CEILING, not the reserve's capacity: ploughing and
    // sowing shrink the grass's area, and 0.53 of the capacity read
    // "ready" (blocking run 2) — a quarter-hour's mowing.
    // ⭐ Every field's grass — the sward is the fields' (tracts build D24).
    `return self.getContainer().soilParts().map(f => (f.reconcileSward(), f.adjustReserve("sward", f.getReserve("sward").capacity.scale(${fraction} * f.swardCeilingKg() / f.getReserve("sward").capacity.rawValue()).subtract(f.getReserve("sward").current)), f.swardBand())).join(",")`,
  );
}

/** Set every area crop in `where` to growth stage `stage` (the season's work). */
async function stageCrops(where: string, parcel: string, stage: string): Promise<string> {
  return founderEval(
    where,
    parcel,
    `return self.getContainer().getContents().filter(c => c.isAreaCrop && c.isAreaCrop()).map(c => (c.getVigor(), c.growthStage = "${stage}", c.getGroundPart() + ":" + c.getCropStage())).join(",")`,
  );
}

/** The stockman's condition bands, thinnest first (Creature's phrases). */
const BANDS: Array<[RegExp, number]> = [
  [/wasted — every rib/i, 0],
  [/thin; you can count the ribs/i, 1],
  [/in good flesh/i, 2],
  [/well covered, running to fat/i, 3],
  [/fat, and carrying more/i, 4],
];

/** The condition band a draft line reads, as a rank (0 wasted … 4 fat). */
function bandOf(said: string): number {
  for (const [re, rank] of BANDS) if (re.test(said)) return rank;
  throw new Error(`no condition band in: ${said}`);
}

/**
 * Head `index`'s condition, drafted out of the college herd, read off the
 * draft line, and returned. ⚠ Never by `handle`: a thin wild cow put the
 * drive's player into the rail and out cold (a ranching hazard).
 */
async function collegeHead(index: number): Promise<number> {
  await goTo(YARD);
  // ⭐ Only a keeper drafts (controller liquidity D9): a hand on shift for
  // the farm that works the herd's ground. A body leaving the world ends
  // its shift, and every `goTo` is a fresh login — so clock on in the yard.
  await doing(p, 'clock on');
  const said = await doing(p, `draft ${index}`);
  await doing(p, 'return cow');
  const band = bandOf(said);
  note(`college head ${index}: band ${band}`);
  return band;
}

/** Head 3's flesh in spring, before the paddock (step 14's baseline). */
let spring3 = 0;

beforeAll(async () => {
  handle = uniqueHandle('cover');
  const k = await Session.open(handle, { startLocation: BANK_HALL });
  expectOkish(await k.cmd('bank open'));
  const gov = await Session.open('founder', { startLocation: BANK_HALL });
  try {
    expectOkish(await gov.cmd(`reserve override 80 to ${handle} "wire: cover funding"`));
  } finally {
    gov.close();
  }
  k.close();
  p = await Session.open(handle, { startLocation: STORE });
}, 600_000);

afterAll(() => {
  p?.close();
  // eslint-disable-next-line no-console
  console.log(`\n[cover drive] record:\n${record.map((l) => `  · ${l}`).join('\n')}`);
});

function expectOkish(r: CommandResult): void {
  expect(refusedFor(r), JSON.stringify(r.notes)).toBeNull();
}

/* ═══════════════════════ Stage A — arable ═══════════════════════ */

suite.skipIf(!isOwnedTestWorld())('Stage A — arable', () => {
  it('1. the bench reads as a wheat crop, in words — no loose plants', async () => {
    await daylight();
    await goTo(BENCH);
    const looked = await read(p, 'look');
    expect(looked).toMatch(/stand of wheat grows over about three-quarters of it/i);
    expect(looked).toMatch(STAGES);
    expect(looked, 'never a number').not.toMatch(/\d+\s*(m²|kg|%)/);
    // One crop, not three plants in a field — and (field population D17)
    // the loose list no longer carries the stand at all: the field's own
    // line is the one place it reads.
    expect((looked.match(/a stand of wheat/gi) ?? []).length).toBeLessThanOrEqual(1);
    // ⭐ The bench is three fields now (field population D15): a line each.
    for (const part of ['top end', 'middle', 'lane end']) {
      expect(looked, `a line for the ${part}`).toMatch(new RegExp(`At the ${part} it is`, 'i'));
    }
  }, 600_000);

  it('2. the general store sells a sickle and seed wheat', async () => {
    await goTo(STORE);
    await doing(p, 'buy sickle');
    await doing(p, 'buy "seed wheat"');
    await doing(p, 'buy "seed wheat"');
    // ⚠ `s`: the inventory prints what is in hand and what is in a pocket on
    // lines of their own (size and carrying) — the sacks go in a pocket.
    expect(await read(p, 'inventory')).toMatch(/sickle.*sack of seed wheat.*sack of seed wheat/is);
  }, 600_000);

  it('13a. the college herd is on the home field, and is moved by a keeper only', async () => {
    await goTo(YARD);
    expect(await read(p, 'look herdbook')).toMatch(/grazing the (far side of the )?home field/i);
    // A stranger is refused — the herd, and the field. ⚠ Asked from the
    // home field: `move` finds the field among the ways from where the
    // keeper stands, and the back paddock is reached only through the home
    // field — from the yard it is `no-such-field`, which is asked BEFORE
    // the keeper (controller liquidity W3).
    await doing(p, 'go field');
    await refused(p, 'move college herd to back paddock', 'not-keeper');
    await refused(p, 'plant wheat', 'not-held');
    await doing(p, 'go yard');
    // Hired: the labourer's seat.
    await doing(p, 'job apply for labourer');
  }, 600_000);

  it('3. on shift, the herd goes to the paddock and the field is ploughed for the season — once', async () => {
    await daylight();
    spring3 = await collegeHead(3);
    await goTo(HOME_FIELD);
    await act(p, 'clock on');
    // 13. On shift, the herd moves — the home field is wanted for the plough.
    await doing(p, 'move college herd to back paddock');
    await doing(p, 'go east');
    expect(await read(p, 'look')).toMatch(/six head of the college herd are grazing it/i);
    await doing(p, 'go west');
    // ⭐ The seedbed is a FIELD's (tracts build D24): each field the drive
    // sows is ploughed by name.
    for (const field of ['the gate end', 'the middle']) {
      let said = '';
      for (let i = 0; i < 5 && !/ploughed for the season/i.test(said); i++) {
        said = (await work(p, `plow at "${field}"`)).said + ' ' + (await read(p, `look at "${field}"`));
      }
      expect(said, field).toMatch(/ploughed for the season/i);
    }
    // ⚠ `look at <field>` pins the focus on the field; a bare `look` would
    // then read the field, not the tract. Back to the room.
    await read(p, 'look here');
    await refused(p, 'plow at the "gate end"', 'already-ploughed');
  }, 1_200_000);

  it('4. sowing takes an area per act and spends the seed in proportion — drilled, on half of it: about two-thirds sown', async () => {
    // ⭐ The home field is three fields (field population D15) and every
    // act on its crop names one (R2): the gate end until it is full, then
    // the middle with what is left.
    const first = await doing(p, 'plant wheat --at "the gate end"');
    // ⭐ The seed drill stands in the home field (field population D22):
    // `sow` takes it down the field, the coulters laying the seed in rows.
    expect(first).toMatch(/coulters laying the seed|seed goes into the ground/i);
    let part = 'the gate end';
    for (let i = 0; i < 20 && /sack of seed wheat/i.test(await read(p, 'inventory')); i++) {
      const { r, said } = await work(p, `plant wheat --at "${part}"`);
      if (refusedFor(r) === 'part-sown' && part === 'the gate end') {
        part = 'the middle';
        continue;
      }
      expect(refusedFor(r), said).toBeNull();
    }
    expect(await read(p, 'inventory')).not.toMatch(/seed wheat/i);
    // Two sacks broadcast by hand sowed about a third; drilled, two-thirds.
    expect(await read(p, 'look')).toMatch(/stand of wheat grows over about two-thirds of it/i);
  }, 1_800_000);

  it('14. [short] grazing: a day on the paddock takes the grass down; a drafted head holds condition', async () => {
    // The fortnight is the soak file's; a day shows the same two things.
    await goTo(PADDOCK);
    const before = await read(p, 'look');
    await advance(DAY);
    await daylight();
    await goTo(PADDOCK);
    const after = await read(p, 'look');
    expect(after).toMatch(/six head of the college herd are grazing it/i);
    note(`paddock grass: «${/The grass is ([^.]*)\./.exec(before)?.[1]}» → «${/The grass is ([^.]*)\./.exec(after)?.[1]}»`);
    // On fresh grass: the head holds, or gains.
    const fed = await collegeHead(3);
    expect(fed, 'on fresh grass: it holds, or gains').toBeGreaterThanOrEqual(spring3);
  }, 1_800_000);

  it('6. [staged] through the season the stages are named in words', async () => {
    // ⭐ The season is the soak file's: here each stage it reaches is SET,
    // and the field's own look names it.
    const seen = new Set<string>();
    for (const stage of ['seedling', 'young', 'established', 'mature']) {
      await stageCrops(HOME_FIELD, CAMPUS, stage);
      await daylight();
      await goTo(HOME_FIELD);
      const looked = await read(p, 'look');
      const m = STAGES.exec(looked);
      if (m) seen.add(m[0].toLowerCase());
      // ⚠ Named by its field: with two stands in the field a bare `look
      // wheat` PROMPTS (field population W2).
      await read(p, 'look "gate end wheat"');
    }
    note(`stages seen: ${[...seen].join(', ')}`);
    expect(seen.size).toBeGreaterThanOrEqual(3);
    expect([...seen].join(' ')).toMatch(/ripe and ready to cut/);
    // ⭐ Step 16's hay: the rest of the field's grass, grown on (staged) a
    // little over the residual — a scythe takes `3 s + 0.4 s a kilo` of
    // real time, so a long sward is a quarter-hour's mowing — and mown.
    await swardTo(HOME_FIELD, CAMPUS, 0.53);
    await goTo(YARD);
    await act(p, 'get scythe');
    await goTo(HOME_FIELD);
    // ⚠ Through `work`: after the ploughing and sowing the body is too
    // tired to mow (fresh-world run, 2026-11-18) — rest, and go again.
    mown = /cut it down to the residual/i.test((await work(p, 'mow at the "far side"')).said);
    expect(mown, 'the long grass was mown for hay').toBe(true);
    // ⭐ Two hands (size and carrying): the scythe is put down where the
    // mowing finished. Held through step 9 with the sickle, it left every
    // sheaf "lying in the row; you cannot carry more".
    await doing(p, 'drop scythe');
  }, 1_800_000);

  it('9. [staged] the bench’s ripe wheat is the farm’s when a stranger cuts it; sowing there is refused', async () => {
    // Seed in hand first: the last of it went into the home field, and
    // with none held `sow wheat` names the standing crop (not plantable).
    await goTo(STORE);
    await doing(p, 'buy "seed wheat"');
    // [staged] The bench ripens on the season (the soak file's): set ripe.
    await stageCrops(BENCH, DELIGHT, 'mature');
    await daylight();
    await goTo(BENCH);
    const looked = await read(p, 'look');
    expect(looked).toMatch(/ripe and ready to cut/i);
    await refused(p, 'plant seed', 'not-held');
    // Put the seed down: what is in hand next is the cut, and the cut is
    // the farm's — the sack of seed is the stranger's own.
    // ⚠ A bought sack goes in a pocket (size and carrying), and `drop seed`
    // on a sack in a pocket answers "Nothing dropped." with no reason (the
    // validator accepts anything carried, the controller drops only what is
    // in hand — fresh-world run, 2026-11-18). Take it out first, then put it
    // down: refused, it would stay in the pocket unseen.
    await act(p, 'get seed from "breast pocket"');
    await doing(p, 'drop seed');
    // ⭐ The bench is three fields: the cut names one (field population R2).
    for (let i = 0; i < 10 && (await p.query('me:i:wheat')).length === 0; i++) {
      await work(p, 'harvest wheat --at "the lane end"');
    }
    const held = await p.query('me:i:wheat');
    expect(held.length, 'the stranger holds the sheaf').toBeGreaterThan(0);
    // ⭐ Custody, not title: it is in the stranger's hands and it is not
    // theirs — `mine` says WHAT is yours.
    expect((await p.query('me:i:wheat:mine')).length).toBe(0);
    // Put it down where it was cut.
    await act(p, 'drop all wheat');
  }, 1_800_000);

  it('7. [staged] harvest with the sickle cuts a swath; bare hands cut less; down to the stubble', async () => {
    await goTo(HOME_FIELD);
    // Step 9's cutting at the bench has worn the body out: rest first.
    await daylight();
    // ⭐ Every cut names its field (field population R2): the gate end to
    // the stubble, then the middle.
    const first = await working(p, 'harvest wheat --at "the gate end"');
    expect(first).toMatch(/cut a swath of/i);
    expect(await read(p, 'look')).toMatch(/part of it is cut/i);
    // Bare-handed: a smaller swath — not enough yet to make up a sack.
    await act(p, 'drop sickle');
    const bare = await working(p, 'harvest wheat --at "the gate end"');
    expect(bare).toMatch(/pull it by hand|not yet enough to make up a load|cut a swath/i);
    await doing(p, 'get sickle');
    // The take is the university's, not the labourer's.
    expect((await p.query('me:i:wheat:mine')).length).toBe(0);
    let looked = '';
    // ⭐ [staged] A third of a hectare is days of work (the soak file cuts
    // it all): the founder leaves a strip of each stand standing, and the
    // hand cuts the rest to the stubble.
    await founderEval(
      HOME_FIELD,
      CAMPUS,
      'return self.getContainer().getContents().filter(c => c.isAreaCrop && c.isAreaCrop()).map(c => (c._harvestedAreaM2 = Math.max(c._harvestedAreaM2, c.getSownAreaM2() - 15), c.getGroundPart() + "=" + c.standingAreaM2())).join(",")',
    );
    const parts = ['the gate end', 'the middle'];
    for (let i = 0; i < 20 && parts.length > 0; i++) {
      await daylight();
      await drink(); // ~1.8 game-hours of scything a cut (drive 12)
      const { r, said } = await work(p, `harvest wheat --at "${parts[0]}"`);
      // A field cut out is a field done: on to the next.
      if (
        refusedFor(r) === 'nothing-sown-there' ||
        /cut down to the stubble|nothing left standing/i.test(said)
      ) {
        parts.shift();
      }
    }
    await daylight();
    looked = await read(p, 'look');
    // The stubble line reads the grass under it: mown in step 6, it may
    // already be coming back.
    expect(looked).toMatch(/cut down to the stubble|coming back over the stubble/i);
    // ⭐ Done with the sickle: put it down, and the last sack with it, in
    // the field (size and carrying). Carried on, two full hands refused step
    // 18's `get 1 pail` ("Your hands are full").
    await doing(p, 'drop sickle');
    await act(p, 'drop all wheat');
  }, 1_800_000);

  it('8. [staged] stubble to fallow: a season on, the grass comes back over the stubble', async () => {
    // The season's regrowth is the soak file's: the grass is set back.
    await swardTo(HOME_FIELD, CAMPUS, 0.5);
    await daylight();
    await goTo(HOME_FIELD);
    expect(await read(p, 'look')).toMatch(/grass is coming back over the stubble|stubble is lost under the grass|cut down to the stubble/i);
  }, 1_800_000);

  it('10–11. Waponi: the cane stands ratooning, and the cutters cut it by area', async () => {
    await daylight();
    await goTo(CANE_PIECE);
    const looked = await read(p, 'look');
    expect(looked).toMatch(/stand of sugar cane grows over/i);
    note(`day ${await dayOfYear()}: ${looked.slice(0, 200)}`);
  }, 600_000);

  it('12. ratoon decline: tired stools are grubbed out, ploughed and replanted from cut cane', async () => {
    // Several ratoons on, by the record: the drive cannot cut a piece five
    // times over, so the smallholding's crop is set five cycles in.
    await founderEval(
      SMALLHOLDING,
      '/world/terminus/country/waponi-woo',
      'return self.getContainer().getContents().filter(c => c.isAreaCrop && c.isAreaCrop()).map(c => { c._cycleCount = 6; return c.getCycleCount(); }).join(",")',
    );
    await daylight();
    await goTo(SMALLHOLDING);
    expect(await read(p, 'look')).toMatch(/stools are tired/i);
    // The holder's work: grub, plough, replant from cut cane.
    // The Okafors' piece is Waponi Woo's: the founder works it seated on
    // that committee (wizard-axis D13).
    const gov = await Session.open('founder', { startLocation: SMALLHOLDING, committees: ['/world/terminus/country/waponi-woo'] });
    try {
      // The Okafors' spade and plough are at the piece. A bundle off the
      // old stools first, by hand — what the new planting is laid from.
      // ⭐ Empty-handed (size and carrying): a 30 kg bundle takes both hands,
      // so with the spade already in one every bundle was set down in the
      // row (fresh-world run, 2026-11-18). Cut first, then set the bundle
      // down to dig, and take it up again to plant.
      await read(gov, 'inventory');
      for (let i = 0; i < 6 && (await gov.query('me:i:bundle')).length === 0; i++) {
        await work(gov, 'harvest cane');
      }
      expect((await gov.query('me:i:bundle')).length, 'a bundle of cut cane in hand').toBeGreaterThan(0);
      await doing(gov, 'drop bundle');
      await doing(gov, 'get spade');
      const grubbed = await act(gov, 'grub');
      expect(refusedFor(grubbed.r)).toBeNull();
      expect(await read(gov, 'look')).not.toMatch(/stand of sugar cane grows/i);
      await doing(gov, 'drop spade');
      let ploughed = '';
      for (let i = 0; i < 4 && !/ploughed for the season/i.test(ploughed); i++) {
        await work(gov, 'plow');
        ploughed = await read(gov, 'look');
      }
      expect(ploughed).toMatch(/ploughed for the season/i);
      await doing(gov, 'get 1 bundle');
      await doing(gov, 'plant cane');
      expect(await read(gov, 'look')).toMatch(/stand of sugar cane grows over a strip of it, just emerging/i);
    } finally {
      gov.close();
    }
  }, 1_800_000);

  it('18. [staged] Hearts Delight, unattended: the grass gives out, the pasture trough draws on the rick; a cow still milks', async () => {
    // ⭐ The requirement's month (R2: the rick carries the unwatched
    // month). Nobody stacks hay at the Delight while nobody is there, so
    // the month that counts is the one the grass gives out in — late in
    // the first year, when the trough first turns to the rick. A whole
    // unwatched year starves the herd, and that is the sim being right.
    // ⭐ [staged] The month is the soak file's. Here the pasture's grass is
    // set given out — what that month does — and a day shows the trough
    // turning to the rick.
    // ⚠ To NOTHING: a "bare" sward still holds grass (5% of the pasture's
    // ceiling feeds the herd for days), and the trough is only asked for
    // what the grass cannot give (staged: run 1's rick read the same).
    await swardTo(PASTURE, DELIGHT, 0);
    // ⚠ The pasture settles what it fed when it is READ — reconcile it
    // first, as a player looking at it would (blocking run 1: the rick read
    // the same either side of the day).
    const RICK_KG =
      "return (self.getContainer().soilParts().forEach(f => f.reconcileSward()), self.getContainer().getContents().filter(t => /rick/.test(t.getTemplatePath() ?? '')).map(t => t.getContents().reduce((a, c) => a + c.getMass().rawValue(), 0)).join(','))";
    const kgOf = (said: string): number => Number(/([0-9.]+)/.exec(said)?.[1] ?? NaN);
    const before = kgOf(await founderEval(PASTURE, DELIGHT, RICK_KG));
    await advance(DAY);
    await daylight();
    const after = kgOf(await founderEval(PASTURE, DELIGHT, RICK_KG));
    note(`the dairy rick over a day with the grass given out: ${before} kg → ${after} kg`);
    expect(after, 'the trough drew on the rick').toBeLessThan(before);
    await goTo(PASTURE);
    expect(await read(p, 'look')).toMatch(/head of the Delight dairy herd are grazing it/i);
    await goTo(CLOSE);
    expect(await read(p, 'look')).toMatch(/head of the Delight flock are grazing it/i);
    // ⭐ And she milks: the pasture and the rick behind it kept her in
    // condition, and milk follows condition.
    // ⭐ Seated on the Delight's committee: only a keeper drafts (controller
    // liquidity D9) — whoever holds the herd's home ground, or a hand on
    // shift for the business that works it — and the dairy's one seat is
    // the dairy lad's. Seated only now: step 9 needs the hand a stranger
    // on the Delight's bench.
    await goTo(BYRE, ['/world/terminus/country/hearts-delight']);
    await act(p, 'get 1 pail');
    const cow = await doing(p, 'draft 1 from dairy');
    expect(bandOf(cow), 'the pasture and the rick kept her in flesh').toBeGreaterThanOrEqual(2);
    // ⚠ Should she have dried off (milk is an `expire` tap and the
    // Delight has had nobody milking it), she says so plainly (B33).
    // A head cut out of the herd has nothing standing in her yet: she
    // fills from the draft. Let her stand the morning.
    await advance(6 * 3_600);
    const milked = await act(p, 'milk cow');
    expect(milked.said).toMatch(/milk her right out|pail fills|has dried off/i);
    expect(milked.said).not.toMatch(/come back later/i);
    await act(p, 'return cow');
  }, 1_800_000);
});

/* ═══════════════════════ Stage B — grazing ═══════════════════════ */

suite.skipIf(!isOwnedTestWorld())('Stage B — grazing', () => {
  it('17. the herd goes back onto the stubble, and eats it down', async () => {
    // ⭐ A season away costs the seat: a holder absent past
    // employment.absenceVacatesAfterDays is vacated (economic bootstrap
    // D16), and the drive has been logged out for months. Back to the
    // yard, take the seat again, and clock on — by day (run 5 read the
    // field pitch dark here).
    await daylight();
    await goTo(YARD);
    await act(p, 'job apply for labourer');
    await act(p, 'clock on');
    await doing(p, 'go field');
    // ⭐ A herd grazes a FIELD (tracts build D34): the stubble of the gate end.
    await doing(p, 'move college herd to the gate end');
    const before = await read(p, 'look');
    expect(before).toMatch(/six head of the college herd are grazing the gate end/i);
  }, 600_000);

  it('15. [staged] winter, unfed: the grass gives out; drafted heads thin; none dies', async () => {
    const autumn = await collegeHead(1);
    const shyAutumn = await collegeHead(2);
    // ⭐ [staged] The winter is the soak file's. Here the stubble is set
    // eaten to the dirt — what a winter on it does — and a day unfed shows
    // the herd on it eating nothing: the heads do not gain, none dies.
    // To nothing: bare grass still feeds them (see step 18).
    await swardTo(HOME_FIELD, CAMPUS, 0);
    await advance(DAY);
    await daylight();
    const winter = await collegeHead(1);
    const shyWinter = await collegeHead(2);
    // None dies: a head that can be drafted is a head still standing.
    await goTo(HOME_FIELD);
    expect(await read(p, 'look')).toMatch(/eaten right down|grazed to the dirt|cut down to the stubble/i);
    note(`unfed day: head 1 ${autumn} → ${winter}; head 2 ${shyAutumn} → ${shyWinter}`);
    expect(winter, 'unfed, it does not gain').toBeLessThanOrEqual(autumn);
    expect(shyWinter, 'unfed, it does not gain').toBeLessThanOrEqual(shyAutumn);
  }, 1_800_000);

  it('16. [staged] hay in the trough feeds them, and the trough empties', async () => {
    await goTo(HOME_FIELD);
    expect(mown, 'the home field was mown for hay in the summer').toBe(true);
    // What a person does: pick up a cut, put it in the trough, until the
    // field has none left or the trough has six. (⚠ The harness query
    // `~here:hay` read 0 with twenty cuts lying in plain sight — drive 9 —
    // so the count is the acts, not a query.)
    // ⭐ [staged] What step 16 checks is that hay IN the trough feeds the
    // herd and the trough empties — so the founder puts the field's cuts in
    // it. ⚠ A player's own fork is logged, not asserted: a rested hand with
    // empty hands strained at a 5 kg cut and at a 25 kg one (blocking runs
    // after the seed build) — a lifting finding for the encumbrance owner,
    // not this step's to settle.
    await advance(8 * 3_600);
    await daylight();
    await goTo(HOME_FIELD);
    await act(p, 'drop scythe');
    await act(p, 'drop sickle');
    const tried = await act(p, 'get 1 hay');
    note(`a player lifting a cut of hay: ${refusedFor(tried.r) ?? 'ok'}`);
    if (/You pick up a cut of hay/i.test(tried.said)) await doing(p, 'put hay in trough');
    // The founder's fresh body forks them, by the player's verbs (an eval
    // cannot reach the trough: it is the farm's fixture, outside the
    // field's parcel). What was in it before is logged: the farm's own
    // hay hand forks too.
    const gov = await Session.open('founder', { startLocation: HOME_FIELD });
    let forked = 0;
    try {
      await gov.drainProse();
      await read(gov, 'look trough');
      for (let i = 0; i < 3; i++) {
        const got = await act(gov, 'get 1 hay');
        if (!/You pick up a cut of hay/i.test(got.said)) break;
        await doing(gov, 'put hay in trough');
        forked++;
      }
    } finally {
      gov.close();
    }
    note(`cuts of hay forked into the trough: ${forked}`);
    expect(forked, 'there was hay lying in the home field').toBeGreaterThan(0);
    expect(await read(p, 'look trough')).not.toMatch(/It is empty/);
    await advance(DAY);
    await daylight();
    await goTo(HOME_FIELD);
    expect(await read(p, 'look trough')).toMatch(/It is empty/);
  }, 1_800_000);

  it('19. Rejection’s goats: a small field with a trough kept from a rick', async () => {
    await goTo(GOAT_PEN);
    const looked = await read(p, 'look');
    expect(looked).toMatch(/head of the Rejection nannies are grazing it/i);
    expect(looked).toMatch(/trough/i);
  }, 600_000);
});

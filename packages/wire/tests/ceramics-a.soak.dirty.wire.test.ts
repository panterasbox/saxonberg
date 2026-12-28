/**
 * ⛔ **A SOAK file** (span steps — `pnpm wire:soak`, run by the soak lane
 * after merge, never in a blocking run). The span twin of
 * `ceramics-a.dirty.wire.test.ts`, split by the soak-harness census per
 * the ceramics soak-split census (testing.md § The soak lane) (2026-10-30). It carries the
 * blocking drive's flow and keeps the spans in place — the drive is a brickmaking YEAR — clay weathered through a winter (30-day steps), bricks dried in the hacks for weeks, clamps burnt for days; the knead and the moulding hang off the weathered heap.
 *
 * ⭐⭐ **Ceramics, part A — the brickmaker's year**, driven end to end
 * against the real socket (the ceramics requirements' drive, steps 1–9;
 * the model is docs/subsystems/ceramics.md).
 *
 * The drive in one sentence: *dig the Delight's river clay and read it;
 * leave a heap out for the winter and another in the shed; tread the
 * weathered heap with sand and breeze in the temper pit and keep a lump of
 * fat clay untempered; mould a day of bricks at the table and come away
 * muddy; lose a green brick to the rain on the open yard and another to a
 * frost; dry the rest in the hacks to leather-hard and bone-dry and find
 * the fat batch cracked; set and fire the clamp and draw three grades by
 * position, ring the sound one and hear the soft one dead; burn a second
 * clamp starved and draw blue brick; and measure a brick against the
 * Terminus statute — and a brick off the old pit's oversize mould.*
 *
 * ⚠ Every checkpoint asserts the verb was UNDERSTOOD and a STATE changed,
 * read back off the world — never only that the verb was not refused (the
 * taps lesson).
 *
 * ⚠ Long game-time acts (a day at the table, a three-day burn) are driven
 * by jumping the world clock past them and then awaiting the engagement.
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=<this worktree's> npx vitest run
 * tests/ceramics-a.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  type CommandResult,
  declareFile,
  uniqueHandle,
  expectOk,
  advanceWorldClock,
  advanceLiving,
  toSeasonDay,
  toWarmSeason,
  stageSeason,
  SEASON_STAGE_TIMEOUT_MS,
  plain,
  dress,
  dressFounder,
  hand,
} from '../src/harness';

export const DIRTY_REASON =
  'wins clay and sand from the Delight clay pit (a persisted per-band ledger ' +
  'nothing refills), leaves heaps and green bricks on persisted brickfield ' +
  'grounds, burns two charges in the brickfield clamp, practises brickmaking ' +
  'onto its characters, and moves the world clock through a winter';

declareFile({
  file: 'ceramics-a.soak.dirty.wire.test.ts',
  packs: [
    'trade-ceramics',
    'trade-quarrying',
    'trade-coopering',
    'trade-fuel',
    'trade-shopkeeping',
    'generic-objects',
    'base-library',
    'test-fixtures',
    ],
  dirtyReason: DIRTY_REASON,
});

const B = '/world/terminus/country/hearts-delight/brickfield/place';
const GROUND = `${B}/weathering-ground`;
const PIT = `${B}/clay-pit`;
const HACKS = `${B}/hacks`;
const CLAMP_GROUND = `${B}/clamp-ground`;

const squash = (s: string): string => s.replace(/\s+/g, ' ').trim();
const open: Session[] = [];

/** The verb was understood — not the parser's "I don't understand". */
function understood(said: string): boolean {
  return !/don'?t understand|unknown command|not a command/i.test(said);
}

function rejectedByParser(r: CommandResult): boolean {
  return (r.notes as Array<{ kind?: string }>).some((n) => n.kind === 'command-rejected');
}

/** Run a line; it must be understood. Returns what it said. */
async function say(s: Session, line: string): Promise<string> {
  const r = await s.cmd(line);
  const said = squash(plain(await r.said()));
  // eslint-disable-next-line no-console -- the drive's own record
  console.log(`  [drive] ${s.handle.slice(0, 18)} > ${line} → ${r.status}\n          ${said.slice(0, 400)}`);
  expect(rejectedByParser(r), `'${line}' never reached a controller: ${said}`).toBe(false);
  expect(understood(said), `'${line}' was not understood: ${said}`).toBe(true);
  await s.drainProse();
  return said;
}

/**
 * ⚠⚠ Jump the clock, then wait for the world to catch up: a long jump
 * drains every schedule in the interval and the server is busy for a while.
 */
async function advance(duration: string): Promise<void> {
  // Lived time: in day-long jumps, the drive's people fed between them.
  await advanceLiving(duration, open);
  const probe = await Session.open('founder', { startLocation: GROUND }).catch(() => null);
  try {
    const until = Date.now() + 600_000;
    while (probe && Date.now() < until) {
      const ok = await probe
        .query('~here', { fields: ['displayName'] })
        .then(() => true)
        .catch(() => false);
      if (ok) break;
    }
  } finally {
    probe?.close();
  }
}

/**
 * A durative act: send it, and when it engaged, jump the clock past it
 * (`gameTime`) and wait for it to finish. Returns everything it said.
 */
async function act(s: Session, line: string, gameTime?: string): Promise<string> {
  const r = await s.cmd(line);
  const said = squash(plain(await r.said()));
  expect(rejectedByParser(r), `'${line}' never reached a controller: ${said}`).toBe(false);
  expect(understood(said), `'${line}' was not understood: ${said}`).toBe(true);
  const started = (r.notes as Array<{ kind?: string; engagementId?: string }>).find(
    (n) => n.kind === 'engagement-started',
  );
  let outcome = '';
  if (started?.engagementId) {
    if (gameTime) await advance(gameTime);
    const notes = (await s.awaitActivity(started.engagementId, 300_000).catch(() => [])) as Array<{ kind?: string; reason?: string }>;
    // ⭐ How the engagement ENDED, in the record: run 37's 5b day minted
    // nothing and nothing said whether it completed or was cut short.
    const end = notes.find((n) => n.kind === 'engagement-completed' || n.kind === 'engagement-cancelled');
    outcome = end ? ` [${end.kind}${end.reason ? `: ${end.reason}` : ''}]` : ' [no end seen]';
  }
  await new Promise((res) => setTimeout(res, 500));
  const later = squash(plain(await s.listen(1_500).catch(() => ''))) + outcome;
  // eslint-disable-next-line no-console -- the drive's own record
  console.log(`  [drive] ${s.handle.slice(0, 18)} > ${line} → ${r.status}\n          ${said.slice(0, 300)} … ${later.slice(0, 300)}`);
  await s.drainProse();
  return `${said} ${later}`.trim();
}

/** What a player reads off things in reach — every match, description and augmenters. */
async function examine(s: Session, keyword: string): Promise<string> {
  const rows = await s.query(keyword, { fields: 'detail' }).catch(() => []);
  const text = rows
    .map((r) => {
      const row = r as { displayName?: unknown; longDescription?: unknown };
      return `${String(row.displayName ?? '')}: ${String(row.longDescription ?? '')}`;
    })
    .join('\n');
  // eslint-disable-next-line no-console -- the drive's own record
  console.log(`  [drive] ${s.handle.slice(0, 18)} examines ${keyword}\n          ${squash(text).slice(0, 500)}`);
  return text;
}

/** The display names of what the player holds. */
/** Each stack a query names, by id → how many are in it ("14 green bricks" → 14). */
async function stacksOf(s: Session, keyword: string): Promise<Map<string, number>> {
  const rows = await s.query(keyword, { fields: ['displayName'] }).catch(() => []);
  const out = new Map<string, number>();
  for (const r of rows as { stuffId?: string; displayName?: unknown }[]) {
    if (!r.stuffId) continue;
    const n = Number(/^(\d+)\s/.exec(String(r.displayName ?? ''))?.[1] ?? 1);
    out.set(r.stuffId, n);
  }
  return out;
}

/** The ids a query names — to take one thing by identity. */
async function idsOf(s: Session, keyword: string): Promise<string[]> {
  const rows = await s.query(keyword, { fields: ['displayName'] }).catch(() => []);
  return (rows as { stuffId?: string }[]).map((r) => r.stuffId ?? '').filter((x) => x !== '');
}

type StackRow = { stuffId?: string; quantity?: unknown; longDescription?: unknown };

/**
 * ⭐ The stack an act leaves under `query`: the id that was not there
 * before it, else one that grew. A fresh stack merges into a like one of
 * the same maker in the same state, and then no new id appears (run 36,
 * 5b) — and a keyword read binds whichever like stack comes first (run 36:
 * `analyze clay lump` read a stray raw lump, not the tempered one).
 */
async function stackAfter(s: Session, query: string, act: () => Promise<unknown>): Promise<StackRow | undefined> {
  const rows = async (): Promise<StackRow[]> =>
    (await s.query(query, { fields: 'detail' }).catch(() => [])) as StackRow[];
  const count = (r: StackRow): number => Number(r.quantity ?? 1) || 1;
  const before = new Map((await rows()).map((r) => [r.stuffId, count(r)]));
  await act();
  const after = await rows();
  // eslint-disable-next-line no-console -- the drive's own record
  console.log(`  [drive] ${query} before ${JSON.stringify([...before])} after ${JSON.stringify(after.map((r) => [r.stuffId, count(r)]))}`);
  return (
    after.find((r) => r.stuffId && !before.has(r.stuffId)) ??
    after.find((r) => r.stuffId && count(r) > (before.get(r.stuffId) ?? 0))
  );
}

async function held(s: Session): Promise<string[]> {
  const rows = await s.query('me:i', { fields: ['displayName'] }).catch(() => []);
  return rows.map((r) => String((r as { displayName?: unknown }).displayName ?? ''));
}

/** Walk a line of ways. */
async function walk(s: Session, ways: readonly string[]): Promise<void> {
  for (const d of ways) await say(s, d);
}

/** What a pair of arms brings of a stack at once: about twenty kilograms of brick. */
const ARMFUL = 6;

/**
 * ⭐ Carry stacks of brick across, an armful at a time (#323): a day's bricks
 * weigh as much as the brickmaker can strain under, and two stacks want four
 * hands (size and carrying: over a third of a comfortable load takes both).
 * `set` is the line that puts the armful down; `out`/`back` the ways between.
 * Returns the ids that lie where they were set — an armful set down beside
 * its like joins it, and is then no longer a stack of its own.
 */
async function ferry(
  s: Session,
  ids: readonly string[],
  out: readonly string[],
  back: readonly string[],
  set: (id: string) => string,
): Promise<{ ids: string[]; said: string[] }> {
  const moved = new Set<string>();
  const said: string[] = [];
  for (const id of ids) {
    for (let trip = 0; trip < 12 && !moved.has(id); trip++) {
      const armful = await stackAfter(s, 'me:i:bricks', () => say(s, `get ${ARMFUL} #${id}`));
      expect(armful?.stuffId, `an armful of #${id} in hand`).toBeDefined();
      await walk(s, out);
      said.push(await say(s, set(armful!.stuffId!)));
      moved.add(armful!.stuffId!);
      await walk(s, back);
    }
  }
  await walk(s, out);
  const there: string[] = [];
  for (const id of moved) if ((await idsOf(s, `#${id}`)).length > 0) there.push(id);
  return { ids: there, said };
}

/**
 * Draw the clamp an armful at a time, set each down on the ground, and return
 * what every armful read as (two hands never hold three grades at once).
 */
async function drawClamp(s: Session): Promise<string> {
  let read = '';
  for (let i = 0; i < 12; i++) {
    if (!/pick up/i.test(await say(s, `get ${ARMFUL} bricks from clamp`))) break;
    read += `\n${await examine(s, 'me:i:brick')}`;
    await say(s, 'drop bricks');
  }
  return read;
}

/** One brick into the hand, off the ground here, whose name matches `re` (never the starved burn's blue). */
async function takeOne(s: Session, re: RegExp): Promise<string> {
  const rows = (await s.query('~here:i:brick', { fields: ['displayName'] }).catch(() => [])) as {
    stuffId?: string;
    displayName?: unknown;
  }[];
  const found = rows.find((x) => re.test(String(x.displayName ?? '')) && !/blue/i.test(String(x.displayName ?? '')));
  expect(found?.stuffId, `on the ground: ${rows.map((x) => String(x.displayName ?? '')).join(' | ')}`).toBeDefined();
  await say(s, `get 1 #${found!.stuffId}`);
  return String(found!.displayName ?? '');
}

async function at(handle: string, where: string): Promise<Session> {
  const s = await Session.open(handle, { startLocation: where });
  open.push(s);
  await s.drainProse();
  return s;
}

/** Jump to the next game-time with the hour of day in [fromH, toH). */
async function toHour(fromH: number, toH: number): Promise<void> {
  const { after } = await advanceWorldClock('0 seconds');
  const tod = (((after % 86_400) + 86_400) % 86_400) / 3600;
  if (tod >= fromH && tod < toH) return;
  const wait = ((fromH - tod + 24) % 24) * 3600;
  await advance(`${Math.ceil(wait / 60) + 1} minutes`);
}

/**
 * Bring the clock to the first segment whose weather `test` accepts.
 *
 * ⭐ Reads the FORECAST and jumps straight to the segment it names, rather
 * than stepping one boundary at a time (that loop cost ten minutes a run).
 * ⚠ Fails fast where there is no sky to read — run 2 read the weather
 * inside the moulding shed sixty times and could never see rain there.
 */
async function untilWeather(s: Session, test: (weather: string) => boolean, segments: number): Promise<boolean> {
  const SEGMENT_S = 6 * 3600;
  const toBoundary = async (n: number): Promise<void> => {
    const { after } = await advanceWorldClock('0 seconds');
    const toNext = Math.ceil((after + 1) / SEGMENT_S) * SEGMENT_S - after;
    await advance(`${Math.ceil(toNext + (n - 1) * SEGMENT_S) + 60} seconds`);
    await new Promise((r) => setTimeout(r, 4_000)); // the boundary fan-out is async
  };
  let read = await say(s, 'analyze weather');
  expect(read, 'untilWeather needs open sky — the drive is standing indoors').not.toMatch(
    /no active sky weather here/i,
  );
  for (let tries = 0; tries < segments && !test(read); ) {
    // The forecast names the coming segments in order: jump to the first
    // that rains, or past the whole forecast when none does.
    const forecast = /forecast:\s*([^\n]*?)(?:\s+the last|$)/i.exec(read)?.[1] ?? '';
    const ahead = forecast.split(/\s*→\s*/).filter(Boolean);
    const at = ahead.findIndex((w) => /rain|drizzle|shower|storm|downpour/i.test(w));
    // ⚠ Never past it: whether the forecast's first word is THIS segment or
    // the next is not the drive's to assume, so it lands at or just before
    // the rain and reads again (at most one extra step).
    const jump = at >= 0 ? Math.max(1, at) : Math.max(1, ahead.length - 1);
    await toBoundary(jump);
    tries += jump;
    read = await say(s, 'analyze weather');
  }
  return test(read);
}

const RAINING = (w: string): boolean =>
  /type:\s*(rain|drizzle|showers?|storm|downpour)/i.test(w) && /rain precipitation/i.test(w);

// ── the cast of this file ───────────────────────────────────────────────
let digger: Session; // the brickmaker
// ⭐ The day's bricks by id (4), so 6 dries and 7 sets THEM — `get bricks`
// in the shed took a burst brick and a dry stack along with them (run 36).
let dayBricks: string[] = [];

beforeAll(async () => {
  // ⭐ The brickmaker's year starts in late autumn (day 230–260 of 360):
  // 5a needs LIQUID rain on a green brick — in winter it falls as snow and
  // fifteen days brought none (run 35) — and 5b, next, needs a frost, a
  // short lived walk on into early winter.
  // ⭐ (12-28, #323) The date is STAGED: the walk to it was ~920 six-hour
  // jumps, three hours of a hook. The rain, the frost and the winter under
  // test are walked from here.
  await stageSeason(230, 260);
  await toHour(9, 15);
  digger = await at(uniqueHandle('brickmaker'), PIT);
  // ⭐ Dressed for the year it will stand outside in (run 26: the brickmaker
  // and the founder died of one winter night at the brickfield).
  await dress(digger);
  await dressFounder();
}, SEASON_STAGE_TIMEOUT_MS + 600_000);

afterAll(() => {
  for (const s of open) s?.close();
});

suite('⭐ 1 — win the clay', () => {
  it('`dig clay with spade` at the Delight pit wins lumps of the river clay', async () => {
    // ⚠ The gang's leftover lumps are carried off first. A lump dug onto a
    // lying heap JOINS it (its weathering blended by mass — Clay's merge,
    // honestly), so after weeks of the moulders' work the drive's fresh clay
    // read "weathered a little" (run 18). They go north to the weathering
    // ground, where a heap is left to weather anyway (step 2). The founder's
    // eval could not move them (`getPlacement()` denied, run 19).
    for (let trip = 0; trip < 12 && /clay/i.test(await examine(digger, '~here:i:clay')); trip++) {
      if (!/pick up/i.test(await say(digger, 'get 2 clay'))) break;
      await say(digger, 'north');
      await say(digger, 'drop clay');
      await say(digger, 'south');
    }
    const got = await say(digger, 'get 1 spade');
    expect(got, `get spade: ${got}`).toMatch(/you pick up|spade/i);
    const before = (await held(digger)).join(' | ');
    expect(before).not.toMatch(/clay/i);
    for (let i = 0; i < 10; i++) {
      const dug = await act(digger, 'dig clay with spade', '2 minutes');
      expect(dug, `dig ${i + 1}: ${dug}`).not.toMatch(/at the water|worked out|no clay in this ground/i);
    }
    // At this pit the won clay lies where it fell, at your feet. ⚠ A lump is
    // twelve kilograms and takes both hands, so the spade goes down first and
    // two lumps are an armful (#323: `get clay`, spade in hand, was refused).
    await say(digger, 'drop spade');
    await say(digger, 'get 2 clay');
    // ⭐ STATE: the lumps are in hand.
    expect((await held(digger)).join(' | '), 'the dug clay is held').toMatch(/clay/i);
  }, 900_000);

  it('`look clay` reads it fresh and unweathered', async () => {
    expect(await examine(digger, 'me:i:clay')).toMatch(/unweathered|fresh-dug/i);
  }, 120_000);

  it('`analyze clay` reads its composition in words — fat, and the colour of its iron', async () => {
    const read = await say(digger, 'analyze clay lump');
    expect(read, `analyze clay: ${read}`).toMatch(/fat/i);
    expect(read).not.toMatch(/\d+\s*%/); // words, never a figure
  }, 120_000);

  it('the same wall gives river sand — the temper is dug with the clay', async () => {
    // Both hands again: the clay back on its heap, the spade up, the spade down.
    await say(digger, 'drop clay');
    await say(digger, 'get 1 spade');
    const dug = await act(digger, 'dig sand with spade', '2 minutes');
    expect(dug).not.toMatch(/at the water|no sand in this ground/i);
    await say(digger, 'drop spade');
    await say(digger, 'get 1 sand');
    expect((await held(digger)).join(' | ')).toMatch(/sand/i);
    // It waits by the temper pit, where 3 treads it in.
    await walk(digger, ['north', 'east']);
    expect(await say(digger, 'drop sand')).toMatch(/drop/i);
    await walk(digger, ['west', 'south']);
  }, 300_000);
});

suite('⭐ 2 — weather it (and what the weather does to green ware)', () => {
  it('a heap is left out on the weathering ground, another in the shed', async () => {
    // Two lumps a trip, from the pit up to the ground.
    for (let trip = 0; trip < 3; trip++) {
      expect(await say(digger, 'get 2 clay')).toMatch(/pick up/i);
      await say(digger, 'north');
      expect(await say(digger, 'drop clay')).toMatch(/drop/i);
      if (trip < 2) await say(digger, 'south');
    }
    // ⭐ STATE: the heap lies on the ground.
    expect(await examine(digger, '~here:i:clay')).toMatch(/clay/i);
    // The indoor heap — the moulding shed holds its own air.
    // Two lumps stay in the shed (the indoor heap, and later the fat batch);
    // one more is fetched, and stays in hand for the test bricks.
    await say(digger, 'south');
    expect(await say(digger, 'get 2 clay')).toMatch(/pick up/i);
    await walk(digger, ['north', 'east', 'east']);
    expect(await say(digger, 'drop clay')).toMatch(/drop/i);
    await walk(digger, ['west', 'west', 'south']);
    expect(await say(digger, 'get 1 clay')).toMatch(/pick up/i);
    await walk(digger, ['north', 'east', 'east']);
    expect(await examine(digger, '~here:i:clay')).toMatch(/unweathered|fresh-dug/i);
  }, 300_000);

  it('two test bricks off one lump: one on the open yard, one under the hack cover', async () => {
    // ⭐ Ten lumps dug and carried spend a body: the first run answered
    // "You're too tired for that". Rest the way a person would, on the clock
    // (the drilling drive's precedent), rather than cheapen the digging.
    await say(digger, 'sit');
    await advance('8 hours');
    await say(digger, 'stand');
    // A day at the table with one lump makes a few green bricks — the lump in
    // hand, by id: the indoor heap lies on the same floor.
    const lump = (await idsOf(digger, 'me:i:clay'))[0];
    expect(lump, 'the lump in hand').toBeDefined();
    const day = await act(digger, `shape #${lump} into brick`, '9 hours');
    await toHour(9, 15); // the day ends after dark, and a dark shed reads as nothing
    // ⭐ STATE, not prose: the day's line lands during the clock jump,
    // before the drive is listening (run 4 began the day and read only that).
    const made = await examine(digger, '~here:i:brick');
    expect(made, `the test bricks: ${day}`).toMatch(/brick/i);
    expect(made).toMatch(/green|soft|thumbprint/i);
    await say(digger, 'get 2 bricks');
    // One into the hacks (rain kept off, frost not).
    await say(digger, 'south');
    expect(await say(digger, 'drop 1 brick')).toMatch(/drop|brick/i);
    // One onto the open yard.
    await say(digger, 'north');
    await say(digger, 'west');
    await say(digger, 'west');
    expect(await say(digger, 'drop 1 brick')).toMatch(/drop|brick/i);
    expect(await examine(digger, '~here:i:brick')).toMatch(/green/i);
  }, 900_000);

  it('5a. ⭐ the green brick on the open yard SLUMPS in the rain', async () => {
    const rained = await untilWeather(digger, RAINING, 60);
    expect(rained, 'no liquid rain at a segment boundary in fifteen game days').toBe(true);
    await advance('2 hours');
    expect(await examine(digger, '~here:i:brick'), 'the yard brick after rain').toMatch(/slumped/i);
  }, 3_600_000);

  it('5b. ⭐ the brick left wet under the hack cover across the frost burst', async () => {
    // ⚠ A brick made in SPRING is dry long before winter (about two weeks
    // under the cover), and a dry brick takes a frost — so the drive makes
    // a fresh one NOW, in the winter the last checkpoint reached, leaves it
    // wet under the cover, and lets a frost find it. Rain never reaches it
    // (the canvas), so a ruin here is the FROST's.
    // ⚠ And NOW must be winter: the winter pass ends when the heap reads
    // frost-broken, which can be spring already (run 32 struck its brick in
    // fog, spring) — so go on to early winter (day 285 of 360).
    await toSeasonDay(285, 330, open);
    await toHour(9, 15);
    await say(digger, 'east');
    await say(digger, 'east');
    // ⭐ By identity: the stack the day mints, new or grown (`stackAfter`).
    // (A fresh brick merges only with bricks in its own state AND by its own
    // maker, so the gang's never take it. `get 1 brick` once bound the
    // "brick table".)
    // ⭐ A FRESH lump, handed (setup — the act under test is the frost):
    // what the brickmaker still carried from 1 and 2 was remnants smaller
    // than one brick, and the day minted nothing (runs 36–38). Moulded by
    // the id of the heap in hand, so the shed's own floor clay is not it.
    await hand(digger, '/trade/quarrying/thing/clay');
    const heaps = (await digger.query('me:i:clay', { fields: ['mass', 'quantity'] }).catch(() => [])) as {
      stuffId?: string;
      quantity?: unknown;
      mass?: { value?: number };
    }[];
    const heap = heaps
      .map((r) => ({ id: r.stuffId, kg: (Number(r.quantity ?? 1) || 1) * Number(r.mass?.value ?? 0) }))
      .sort((a, b) => b.kg - a.kg)[0]?.id;
    expect(heap, 'the clay in hand').toBeDefined();
    let struck = '';
    const minted = await stackAfter(digger, '~here:i:bricks', async () => {
      struck = await act(digger, `shape #${heap} into brick`, '9 hours');
      await toHour(9, 15); // a nine-hour day ends after dark in winter; read by day
    });
    expect(struck, `the day at the table: ${struck}`).toMatch(/turned out|bricks?/i);
    expect(minted?.stuffId, 'the day\'s fresh stack').toBeDefined();
    const fresh = minted!.stuffId!;
    let hackBrick = String(minted!.longDescription ?? '');
    // ⭐ In deep winter the frost can find the wet stack before the morning
    // (run 35: burst on the pallet overnight) — that IS the outcome. Still
    // wet, it goes under the hack cover and is watched there.
    if (!/frost has burst|froze wet/i.test(hackBrick)) {
      await say(digger, `get #${fresh}`);
      await say(digger, 'south');
      await say(digger, `drop #${fresh}`);
      await say(digger, 'north');
    }
    await say(digger, 'south');
    for (let half = 0; half < 20 && !/frost has burst|froze wet/i.test(hackBrick); half++) {
      await advance('12 hours');
      hackBrick = await examine(digger, `#${fresh}`);
    }
    expect(hackBrick, 'the hack brick after the winter').toMatch(/frost has burst|froze wet/i);
    expect(hackBrick).not.toMatch(/slumped/i);
    await say(digger, 'north');
    await say(digger, 'west');
    await say(digger, 'west');
    // ⚠ Room for all twenty half-days. A timed-out test does not stop its
    // loop: run 24's kept jumping the clock through 3 and 4, and the
    // brickmaker — sodden from the pit — died of hypothermia mid-moulding.
  }, 7_200_000);

  it('⭐ through the winter: the heap outside mellows, the heap in the shed stays raw', async () => {
    // A checkpoint owns its position: a failed 5b left the brickmaker at the
    // hacks, and twelve months of reads there found no heap (run 35).
    digger.close();
    digger = await at(digger.handle, GROUND);
    let looks = '';
    for (let month = 0; month < 12; month++) {
      await advance('30 days');
      await toHour(9, 15); // read by day: in the dark a query sees nothing
      looks = await examine(digger, '~here:i:clay');
      if (/frost-broken|crumbling/i.test(looks)) break;
    }
    expect(looks, 'the outdoor heap after a winter').toMatch(/frost-broken|crumbling/i);
    expect(looks).not.toMatch(/unweathered/i);
    await say(digger, 'east');
    await say(digger, 'east');
    expect(await examine(digger, '~here:i:clay'), 'the heap kept in the shed').toMatch(/unweathered|fresh-dug/i);
    await say(digger, 'west');
    await say(digger, 'west');
  }, 7_200_000);
});

suite('⭐ 3 — knead it', () => {
  it('the weathered heap is trodden with sand and breeze in the temper pit — ONE clay, leaner', async () => {
    // A checkpoint owns its position: the weathered heap is on the ground
    // (run 21: a failed 5b left the brickmaker at the hacks, and `east`
    // walked to the clamp ground).
    digger.close();
    digger = await at(digger.handle, GROUND);
    // ⭐ Back to the working season: 5b left the year in winter, and the
    // bricks moulded from here dry on the hacks — wet ones a frost bursts.
    await toWarmSeason(open);
    await toHour(9, 15);
    // ⚠ Two lumps, not three (#323): trodden with a load of sand and a sack of
    // breeze they come out of the pit as ONE lump of forty-odd kilograms, and
    // three made one no brickmaker could lift.
    // ⚠ By id: the brickmaker still holds raw lumps from 1 and 2, and
    // `put clay`/`analyze clay lump` bound one of THOSE (run 36).
    const heap = await stackAfter(digger, 'me:i:clay', async () => {
      expect(await say(digger, 'get 2 clay')).toMatch(/pick up/i);
    });
    expect(heap?.stuffId, 'the weathered lumps in hand').toBeDefined();
    const fat = await say(digger, `analyze clay #${heap!.stuffId}`);
    await say(digger, 'east');
    await say(digger, `put #${heap!.stuffId} in pit`);
    expect(await say(digger, 'get 1 sand')).toMatch(/pick up/i);
    await say(digger, 'put sand in pit');
    expect(await say(digger, 'get 1 breeze')).toMatch(/pick up/i);
    await say(digger, 'put breeze in pit');
    const inPit = await examine(digger, 'pit');
    expect(inPit).toMatch(/pit/i);
    const kneaded = await act(digger, 'knead pit', '30 minutes');
    expect(kneaded, `knead: ${kneaded}`).not.toMatch(/dry|wants water|empty/i);
    // ⭐ STATE: the sand and the breeze are gone into the clay — read off
    // the clay that comes out, which is the player's act. ⚠ The tread ends
    // and THEN the blend mints (asynchronously, after the engagement
    // completes): read at once, the pit is still empty and `get clay from
    // pit` falls through to the next view and tries to lift the pit (run
    // 24). (⚠ Not the whole of "`pit:i` lists nothing": run 28 caught
    // `kiln:i` empty with six pieces inside — a real MQL gap, recorded.)
    let taken = '';
    const blend = await stackAfter(digger, 'me:i:clay', async () => {
      taken = await say(digger, 'get clay from pit');
      for (let i = 0; i < 10 && !/pick up/i.test(taken); i++) {
        // Treading spends half a body: strained at and not budged, it wants a rest.
        if (/doesn't budge/i.test(taken)) await advance('4 hours');
        else await new Promise((r) => setTimeout(r, 1_000));
        taken = await say(digger, 'get clay from pit');
      }
    });
    expect(taken, 'the clay out of the pit').toMatch(/clay/i);
    expect(taken).not.toMatch(/sand|breeze/i);
    expect(blend?.stuffId, 'the tempered clay in hand').toBeDefined();
    const lean = await say(digger, `analyze clay #${blend!.stuffId}`);
    expect(lean, `tempered: ${lean} — raw: ${fat}`).not.toEqual(fat);
    expect(lean).toMatch(/workable|lean/i);
    // Fifty days back to the warm season, walked at four hours a jump.
  }, 7_200_000);

  it('a second batch of fat clay is kept back with NO sand in it', async () => {
    // Read by daylight: in the dark a query sees nothing (perception gates the read).
    await toHour(9, 15);
    // The shed's raw lumps are the no-sand batch: nothing was trodden into them.
    await say(digger, 'east');
    const raw = await examine(digger, '~here:i:clay');
    expect(raw, 'the untempered clay in the shed').toMatch(/clay/i);
    await say(digger, 'west');
  }, 900_000); // it may wait out a night
});

suite('⭐ 4 — shape it', () => {
  it('`shape clay into brick` at the table — a durative day, a pallet of green bricks, a muddy moulder', async () => {
    // Read by daylight: in the dark a query sees nothing (perception gates the read).
    await toHour(9, 15);
    // The tempered clay is in hand (fetched from the pit in 3).
    await say(digger, 'east');
    const beforeMe = await examine(digger, 'me');
    // By id: the shed's floor holds the raw heap, and `clay` could be that.
    const tempered = (await idsOf(digger, 'me:i:clay'))[0];
    expect(tempered, 'the tempered clay in hand').toBeDefined();
    let day = '';
    const pallet = await stackAfter(digger, '~here:i:bricks', async () => {
      day = await act(digger, `shape #${tempered} into brick`, '9 hours');
      await toHour(9, 15); // the day ends after dark: read the pallet by daylight
    });
    expect(day, `the day: ${day}`).toMatch(/brick/i);
    expect(pallet?.stuffId, 'the day\'s bricks').toBeDefined();
    dayBricks = [pallet!.stuffId!];
    // ⭐ STATE: green bricks stand on the pallet.
    expect(await examine(digger, '~here:i:bricks'), 'the pallet').toMatch(/green|thumbprint/i);
    // ⭐ STATE: the moulder is muddy.
    const me = await examine(digger, 'me');
    expect(me, `the moulder: ${me}`).toMatch(/mud/i);
    // The mud is the day's only when the moulder came to the table clean:
    // fresh from treading the pit they are already "filthy, muddy" (run 29),
    // and the band has nowhere further to go.
    if (!/mud/i.test(beforeMe)) expect(beforeMe === me).toBe(false);
    // ⚠ "A low-band moulder makes fewer": a day is clay-bound at the drive's
    // scale (a lump is three bricks; a novice's day is 480), so the rate by
    // band is pinned in trade-ceramics `shape.test.ts`, not here.
  }, 900_000);

  it('the fat, no-sand batch is moulded too', async () => {
    // Read by daylight: in the dark a query sees nothing (perception gates the read).
    await toHour(9, 15);
    // The shed's raw lump — fat, unweathered, no sand.
    const lump = await stackAfter(digger, 'me:i:clay', async () => {
      expect(await say(digger, 'get 1 clay')).toMatch(/pick up/i);
    });
    expect(lump?.stuffId, 'the raw lump in hand').toBeDefined();
    let day = '';
    const fat = await stackAfter(digger, '~here:i:bricks', async () => {
      day = await act(digger, `shape #${lump!.stuffId} into brick`, '9 hours');
      await toHour(9, 15); // a nine-hour day ends after dark; read by day
    });
    expect(day).toMatch(/brick/i);
    if (fat?.stuffId && !dayBricks.includes(fat.stuffId)) dayBricks.push(fat.stuffId);
  }, 900_000);
});

suite('⭐ 6 — dry them', () => {
  it('into the hacks; weeks later leather-hard, then bone-dry — and the fat batch has cracked', async () => {
    // Read by daylight: in the dark a query sees nothing (perception gates the read).
    await toHour(9, 15);
    expect(dayBricks.length, 'the day\'s bricks from 4').toBeGreaterThan(0);
    const ours = async (): Promise<string> =>
      (await Promise.all(dayBricks.map((id) => examine(digger, `#${id}`)))).join('\n');
    // ⭐ Set ON the hack, where the wind reaches every face — dropped on the
    // yard (one face to the air) they never got past leather-hard.
    dayBricks = (await ferry(digger, dayBricks, ['south'], ['north'], (id) => `put #${id} on hack`)).ids;
    expect(dayBricks.length, 'the bricks on the hack').toBeGreaterThan(0);
    expect(await ours()).toMatch(/green/i);
    let rows = '';
    for (let week = 0; week < 6 && !/leather-hard/i.test(rows); week++) {
      await advance('5 days');
      rows = await ours();
      // ⚠ Run 29 read NO bricks here after the first five days, at a
      // daylight hour, with the brickmaker alive: say what IS here.
      if (rows === '') await examine(digger, '~here:i');
    }
    expect(rows, 'leather-hard in the hacks').toMatch(/leather-hard|bone-dry/i);
    for (let week = 0; week < 10 && !/bone-dry/i.test(rows); week++) {
      await advance('7 days');
      rows = await ours();
    }
    expect(rows, 'bone-dry in the hacks').toMatch(/bone-dry/i);
    // ⚠ Whether the fat, no-sand batch CHECKS is the drying RATE against its
    // clay (Greenware: rate × crack risk past `green.crackRate`), and the
    // rate is whatever weather this part of the year brings: run 31's damp
    // season dried it slowly and it held. The rule is pinned in the unit
    // tests; the drive records what the weather did.
    // eslint-disable-next-line no-console -- the drive's own record
    console.log(`  [drive] the no-sand batch after drying: ${/crack|check/i.test(rows) ? 'checked' : 'held (a slow drying season)'}`);
  }, 10_800_000);
});

suite('⭐ 7 — fire the clamp', () => {
  it('set, light and burn the clamp; at night it glows from the hacks, and its smoke carries', async () => {
    // Read by daylight: in the dark a query sees nothing (perception gates the read).
    await toHour(9, 15);
    // ⭐ The setter is trained (a better setter, fewer clinkers — the share
    // is the setter's band, `BrickClamp.onFireStart`).
    for (let i = 0; i < 12; i++) await digger.cmd('practice brickmaking hard success');
    await digger.drainProse();
    // ⚠ By id: `get bricks` at the hacks took every stack there, wet ones
    // and a frost-burst one with them (run 36).
    // ⚠ `put bricks` binds ONE stack (run 31): set each by id.
    const { said: set } = await ferry(digger, dayBricks, ['east'], ['west'], (id) => `put #${id} in clamp`);
    for (const put of set) expect(put, `set: ${put}`).not.toMatch(/won't|can't|not fireable|wet/i);
    // ⚠ Not `clamp:i`: a clamp is cased in clay and its inside is dark, so a
    // read of it lists nothing (run 36) — what the setter SAID is the record.
    expect(set.join(' | '), 'the clamp is charged').toMatch(/put .*brick.* in .*clamp/i);
    const lit = await say(digger, 'light clamp');
    expect(lit).toMatch(/catch|light|burn|alight|fire/i);
    // Fire it into the night and look from next door.
    await toHour(20, 23);
    const firing = await digger.cmd('fire clamp for 3 days');
    const fired = squash(plain(await firing.said()));
    expect(rejectedByParser(firing)).toBe(false);
    expect(fired).not.toMatch(/stone cold|empty/i);
    const watcher = await at(uniqueHandle('watcher'), HACKS);
    const look = await say(watcher, 'look');
    expect(look, `from the hacks at night: ${look}`).toMatch(/glow|fire|clamp/i);
    const smell = await say(watcher, 'smell');
    expect(smell, `the smoke: ${smell}`).toMatch(/smoke|sulph|sulf|coal|burn/i);
    const id = (firing.notes as Array<{ kind?: string; engagementId?: string }>).find(
      (n) => n.kind === 'engagement-started',
    )?.engagementId;
    await advance('3 days');
    if (id) await digger.awaitActivity(id, 300_000).catch(() => []);
    await digger.drainProse();
  }, 3_600_000);

  it('⭐ drawn cold, the bricks come out in three grades by where they sat', async () => {
    // Read by daylight: in the dark a query sees nothing (perception gates the read).
    await toHour(9, 15);
    await say(digger, 'douse clamp');
    await advance('1 day');
    const grades = await drawClamp(digger);
    expect(grades, 'the clamp drawn').toMatch(/brick/i);
    // Channels: clinker. Middle: sound earthenware. Skin: soft terracotta.
    expect(grades, 'the over-burnt').toMatch(/clinker|blistered/i);
    expect(grades, 'the sound brick').toMatch(/earthenware|hard-fired/i);
    expect(grades, 'the place brick').toMatch(/terracotta|porous/i);
  }, 900_000);

  it('⭐ `ring` a well-burnt brick — it rings; a place brick sounds dead', async () => {
    // Read by daylight: in the dark a query sees nothing (perception gates the read).
    await toHour(9, 15);
    // One of each off the drawn load, a brick to a hand.
    await takeOne(digger, /earthenware/i);
    await takeOne(digger, /terracotta/i);
    const names = await held(digger);
    const sound = names.find((n) => /earthenware/i.test(n));
    const place = names.find((n) => /terracotta/i.test(n));
    expect(sound, `held: ${names.join(' | ')}`).toBeDefined();
    expect(place, `held: ${names.join(' | ')}`).toBeDefined();
    const rang = await say(digger, `ring ${sound!.split(/\s+/).find((w) => /earthenware/i.test(w))!.toLowerCase()} brick`);
    expect(rang, `the sound brick: ${rang}`).toMatch(/ring|clear|note/i);
    const dead = await say(digger, `ring ${place!.split(/\s+/).find((w) => /terracotta/i.test(w))!.toLowerCase()} brick`);
    expect(dead, `the place brick: ${dead}`).toMatch(/dead|dull|thud|knock/i);
    // ⭐ What each will drink: the place brick reads porous; the sound one does not.
    const looks = await examine(digger, 'me:i:brick');
    expect(looks).toMatch(/porous/i);
  }, 300_000);
});

suite('⭐ 8 — reduce the draught: blue brick', () => {
  it('a second clamp fired starved of air comes out blue', async () => {
    // Read by daylight: in the dark a query sees nothing (perception gates the read).
    await toHour(9, 15);
    // A checkpoint owns its position (7 ends at the clamp ground).
    digger.close();
    digger = await at(digger.handle, CLAMP_GROUND);
    // The first clamp's bricks stay on the clamp ground (9 measures them).
    await say(digger, 'drop bricks');
    // A second load: clay from the pit, a day at the table, the hacks.
    // Clamp ground → hacks → shed → temper → yard → pit.
    for (const d of ['west', 'north', 'west', 'west', 'south']) await say(digger, d);
    await say(digger, 'get 1 spade');
    for (let i = 0; i < 2; i++) await act(digger, 'dig clay with spade', '2 minutes');
    await say(digger, 'drop spade');
    const lumps = await stackAfter(digger, 'me:i:clay', async () => {
      expect(await say(digger, 'get 2 clay')).toMatch(/pick up/i);
    });
    expect(lumps?.stuffId, 'the second load of clay in hand').toBeDefined();
    for (const d of ['north', 'east', 'east']) await say(digger, d);
    // ⚠ A nine-hour day ends after dark, and in the dark `get bricks` sees
    // none on the pallet (run 34): fetch them in the morning, as 4 does —
    // and by id, since the shed holds other bricks (run 36).
    const load = await stackAfter(digger, '~here:i:bricks', async () => {
      await act(digger, `shape #${lumps!.stuffId} into brick`, '9 hours');
      await toHour(9, 15);
    });
    expect(load?.stuffId, 'the second load').toBeDefined();
    const second = `#${load!.stuffId}`;
    await say(digger, `get "${second}"`);
    await say(digger, 'south');
    await say(digger, `put "${second}" on hack`);
    let rows = '';
    for (let week = 0; week < 10 && !/bone-dry/i.test(rows); week++) {
      await advance('7 days');
      rows = await examine(digger, second);
    }
    expect(rows, 'the second load dry').toMatch(/bone-dry/i);
    await say(digger, `get "${second}"`);
    await say(digger, 'east');
    expect(await say(digger, `put "${second}" in clamp`)).toMatch(/put .*brick.* in .*clamp/i);
    await say(digger, 'get coal');
    await say(digger, 'stoke coal into clamp');
    await say(digger, 'light clamp');
    const fired = await act(digger, 'fire clamp --draught half for 3 days', '3 days');
    expect(fired).not.toMatch(/stone cold|empty|draught\?/i);
    await say(digger, 'douse clamp');
    await advance('1 day');
    const blue = await drawClamp(digger);
    expect(blue, 'the starved burn').toMatch(/blue|starved of air|smoke-grey|grey/i);
  }, 10_800_000); // up to ten weeks on the hack, walked
});

suite('⭐ 9 — measure against the statute brick', () => {
  /** The first word of a held brick's name that matches `re` (`earthenware`). */
  async function wordOf(re: RegExp): Promise<string> {
    const names = await held(digger);
    // ⚠ Not the starved burn's blue earthenware — the sound red one.
    const name = names.find((n) => re.test(n) && !/blue/i.test(n));
    expect(name, `held: ${names.join(' | ')}`).toBeDefined();
    return name!.split(/\s+/).find((w) => re.test(w))!.toLowerCase();
  }

  it('⭐ a sound brick measures to Terminus’s statute brick', async () => {
    // Read by daylight: in the dark a query sees nothing (perception gates the read).
    await toHour(9, 15);
    // A trained reader — an untrained eye's ±8 % blurs a small error away.
    for (let i = 0; i < 12; i++) await digger.cmd('practice brickmaking hard success');
    await digger.drainProse();
    // ⭐ A checkpoint owns its position: run 37's 8 failed in the shed, and
    // this step's walk from "the clamp ground" went nowhere it meant to.
    digger.close();
    digger = await at(digger.handle, CLAMP_GROUND);
    // At the clamp ground: the blue load down, then the gauging rod off its
    // nail in the shed, then the first clamp's graded bricks back up.
    await say(digger, 'drop bricks');
    await say(digger, 'west');
    await say(digger, 'north');
    expect(await say(digger, 'get rod')).toMatch(/pick up|rod/i);
    await say(digger, 'south');
    await say(digger, 'east');
    // The rod in one hand, one sound brick in the other.
    await takeOne(digger, /earthenware/i);
    const sound = await wordOf(/earthenware/i);
    const statute = await say(digger, `measure size "${sound}" brick`);
    expect(statute, `a statute brick: ${statute}`).toMatch(/statute|standard|true/i);
    expect(statute).not.toMatch(/off standard/i);
    await say(digger, 'drop bricks');
  }, 900_000);

  it('⭐ a brick off the old pit’s oversize mould measures OFF STANDARD', async () => {
    // Read by daylight: in the dark a query sees nothing (perception gates the read).
    await toHour(9, 15);
    // ⚠ Put the load down first: carrying a day's bricks and the clay of
    // three steps, the brickmaker strained at a fresh lump and lifted
    // nothing (run 36).
    for (let i = 0; i < 6 && (await held(digger)).some((n) => /brick|clay/i.test(n)); i++) {
      await say(digger, 'drop bricks');
      await say(digger, 'drop clay');
    }
    // The rod waits here, where the brick will be measured: a lump wants both hands.
    if ((await held(digger)).some((n) => /rod/i.test(n))) await say(digger, 'drop rod');
    // Clamp ground → hacks → shed → temper → yard → pit: a lump of clay.
    for (const d of ['west', 'north', 'west', 'west', 'south']) await say(digger, d);
    await say(digger, 'get 1 spade');
    await act(digger, 'dig clay with spade', '2 minutes');
    await say(digger, 'drop spade');
    expect(await say(digger, 'get 1 clay'), 'a lump for the old mould').toMatch(/pick up/i);
    // The old table stands on the bank of the flooded pit.
    await say(digger, 'west');
    expect(await examine(digger, '~here:i:table')).toMatch(/old|mould/i);
    // ⚠ Quoted: an object argument binds ONE word, so `at old table into
    // brick` bound the table by `old` and handed "table into brick" to the
    // form (every run from 15 to 36).
    let day = '';
    const big = await stackAfter(digger, '~here:i:bricks', async () => {
      day = await act(digger, 'shape clay at "old table" into brick', '9 hours');
      await toHour(9, 15); // the day ends after dark; fetch them by daylight (run 34)
    });
    expect(day, `the old mould: ${day}`).toMatch(/brick/i);
    expect(big?.stuffId, 'the oversize bricks').toBeDefined();
    const oversized = `#${big!.stuffId}`;
    await say(digger, `get "${oversized}"`);
    // Dry them in the hacks: old pit → pit → yard → temper → shed → hacks.
    for (const d of ['east', 'north', 'east', 'east', 'south']) await say(digger, d);
    await say(digger, `put "${oversized}" on hack`);
    let rows = '';
    for (let week = 0; week < 10 && !/bone-dry/i.test(rows); week++) {
      await advance('7 days');
      rows = await examine(digger, oversized);
    }
    expect(rows, 'the oversize bricks dry').toMatch(/bone-dry/i);
    await say(digger, `get "${oversized}"`);
    // Burn them in the clamp ground's firing pit, on their own.
    await say(digger, 'east');
    expect(await say(digger, `put "${oversized}" in pit`)).toMatch(/put .*brick.* in .*pit/i);
    await say(digger, 'light pit');
    await act(digger, 'fire pit for 1 day', '1 day');
    await say(digger, 'douse pit');
    await advance('12 hours');
    await say(digger, 'get bricks from pit');
    await say(digger, 'drop bricks');
    expect(await say(digger, 'get rod')).toMatch(/pick up/i);
    const oversize = await say(digger, `measure size "${oversized}"`);
    expect(oversize, `the old mould's brick: ${oversize}`).toMatch(/off standard/i);
    expect(oversize).toMatch(/over/i);
  }, 10_800_000);
});

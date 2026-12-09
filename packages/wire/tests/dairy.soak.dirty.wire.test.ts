/**
 * ⛔ **A SOAK file** (span steps — `pnpm wire:soak`, run by the soak lane
 * after merge, never in a blocking run). The span twin of
 * `dairy.dirty.wire.test.ts`, split by the soak-harness census (2026-10-30):
 * the wheel's three weeks on the rack (16–19), the ewe's season walked to
 * her milk (25), the dry cow's four-day rest (26), and the goats' curd
 * soured in half-day steps (24). Each depends on the whole chain before
 * it (a HARD wheel is only stamped by the curd's set), so this file
 * carries the blocking drive's flow as its setup and keeps the spans in
 * place; the blocking file keeps everything around them.
 *
 * ⭐⭐ **The dairy, driven end to end** — the dairy build's exit criterion,
 * run against the real socket: the requirements' drive script, in order
 * (docs/requirements/dairy-requirements.md § The drive, retired at the
 * sweep; the subsystems are docs/subsystems/dairying.md and mould.md).
 *
 * In one sentence: *on the Delight's flats a bull calf will not milk and
 * gives a vell to the knife, a cow fills a washed pail, milk left warm
 * turns while milk in the cheese room keeps; at the co-op creamery the
 * cream rises in a pan, the skim draws off and stops, the cream breaks in a
 * churn down in the cool; milk scalded on the fire and pitched from the
 * whey crock and renneted sets a firm curd, the whey draws off and starts
 * the next batch, the curd pressed in a hoop comes out a wheel, and the
 * wheel ripens on the cheese-room rack and splits into wedges for the
 * shelf; copper run into a crucible is poured into a mould and comes out
 * an ingot (the ice pan's block is not drivable here — see 19b); an unwashed hand
 * makes a stranger ill; and three nannies at Rejection give a goat's
 * cheese by the same acts.*
 *
 * ⚠⚠ **Assert UNDERSTOOD AND CHANGED, never "not refused."** Every
 * checkpoint reads prose or state back.
 *
 * ⚠ **Daylight.** The byre and the creamery are lit by their openings, so
 * after dark every object reads *something*. The acts still bind (the
 * binder does not need a name), but a checkpoint that reads a NAME runs at
 * noon — which is why most waits here end at the next noon.
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2013 WIRE_BOOT_TIMEOUT=900000
 * WIRE_FRAME_TIMEOUT=45000 npx vitest run tests/dairy.dirty.wire.test.ts`
 */

import { describe as suite, it, expect, beforeAll, afterAll, vi } from 'vitest';
import type { CommandResult } from '../src/harness';
import {
  Session,
  declareFile,
  uniqueHandle,
  engagementIdOf,
  isOwnedTestWorld,
  advanceWorldClock,
  worldClockNow,
  hand,
} from '../src/harness';

/**
 * ⚠ Why this file cannot run twice: it drafts and slaughters a bull calf,
 * uses up the creamery's starter and rennet, fills and spends the pans, the
 * churn, the vat and both hoops, leaves wheels on the cheese-room racks and
 * a wedge on the co-op shelf, carries the byre's pail away, burns the
 * smelter's charcoal, and makes a second
 * character ill.
 */
export const DIRTY_REASON =
  'slaughters the calf register’s bull calf, spends the creamery’s starter, ' +
  'rennet, pans, churn, vat and hoops, leaves wheels on the racks and a ' +
  'wedge on the shelf, carries off the byre’s pail, burns the smelter’s ' +
  'charcoal, and infects a second character';

/**
 * ⚠ A day advanced in a world this busy takes minutes of wall time, and
 * several checkpoints wait a day or a fortnight: the harness's five-minute
 * default timed the hoop out mid-press and every later answer arrived for
 * the wrong question.
 */
vi.setConfig({ testTimeout: 1_800_000 });

declareFile({
  file: 'dairy.soak.dirty.wire.test.ts',
  packs: [
    'platform',
    'base-library',
    'generic-objects',
    'world-seed',
    'terminus',
    'hearts-delight',
    'rejection',
    'trade-ranching',
    'trade-cooking',
    'trade-dairying',
    'trade-smelting',
    'trade-mining',
    'hearthworks',
  ],
  dirtyReason: DIRTY_REASON,
});

const YARD = '/world/terminus/country/hearts-delight/dairy/place/yard';
const BYRE = '/world/terminus/country/hearts-delight/dairy/place/byre';
const CREAMERY = '/world/terminus/country/hearts-delight/creamery/place/floor';
const CHEESE_ROOM = '/world/terminus/country/hearts-delight/creamery/place/cheese-room';
const GOAT_PEN = '/world/terminus/hills/rejection/kestrel-road/goat-pen';
const DRY = '/world/terminus/hills/rejection/place/the-dry';
const SMELTER = '/world/terminus/hills/rejection/place/smelter';
const FUEL_YARD = '/world/terminus/hills/rejection/place/fuel-yard';
const BANK_HALL = '/world/terminus/city/counting-houses/banking-hall';
const COOKHOUSE = '/world/terminus/city/hearthworks/place/cookhouse';
const FARMSTEAD = '/world/terminus/country/hearts-delight/place/farmstead-yard';
const DELIGHT = '/world/terminus/country/hearts-delight';

let k: Session;
let handle = '';

const record: string[] = [];
function note(line: string): void {
  const flat = line.replace(/\s+/g, ' ').trim();
  record.push(flat);
  // eslint-disable-next-line no-console
  console.log(`[dairy drive] ${flat}`);
}

/* ──────────────────────────── the harness ──────────────────────────── */

function secondsOf(duration: string): number {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(second|minute|hour|day)s?\s*$/.exec(duration);
  expect(m, `unparseable duration '${duration}'`).toBeTruthy();
  const units: Record<string, number> = { second: 1, minute: 60, hour: 3_600, day: 86_400 };
  return Number(m![1]) * (units[m![2] as string] ?? 0);
}

async function advance(duration: string): Promise<void> {
  const { before, after } = await advanceWorldClock(duration);
  expect(after - before, `advance ${duration}: world-time did not move`).toBeGreaterThan(
    secondsOf(duration) * 0.9,
  );
  await new Promise((r) => setTimeout(r, 500));
}

/** Advance to the next time the clock reads `hour` o'clock. */
async function untilHour(hour: number): Promise<void> {
  const DAY = 86_400;
  const now = await worldClockNow();
  const into = ((now % DAY) + DAY) % DAY;
  const target = hour * 3_600;
  const wait = into < target ? target - into : DAY - into + target;
  await advance(`${Math.max(1, Math.ceil(wait / 60))} minutes`);
}

/**
 * Type a command; if the binder asks *which one?*, answer it WHILE the
 * command is still in flight — preferring a LIVING thing over a body (a
 * slaughtered calf reads "the body of a cow" and answers to `cow`), then
 * the first.
 *
 * ⚠ Answer in flight, never after: the harness only reports a prompt when
 * the dispatch times out, and the original command's reply then lands
 * after nothing is waiting for it — re-sending the command after answering
 * prompted again and handed every later checkpoint the wrong reply.
 */
const answeredPrompts = new Set<string>();

async function say(s: Session, text: string): Promise<CommandResult> {
  type Match = { stuffId?: string; displayName?: string };
  type P = { promptId?: string; outcome?: { notes?: Array<{ matches?: Match[] }> } };
  let settled = false;
  const reply = s.cmd(text).finally(() => {
    settled = true;
  });
  while (!settled) {
    let pending: P & { payload?: P };
    try {
      pending = (await Promise.race([
        s.awaitPrompt(1_000),
        reply.then(
          () => null,
          () => null,
        ),
      ])) as unknown as P & { payload?: P };
    } catch {
      continue;
    }
    if (!pending) break;
    const payload = pending.payload?.promptId ? pending.payload : pending;
    const matches = payload.outcome?.notes?.flatMap((n) => n.matches ?? []) ?? [];
    const pick =
      matches.find((m) => m.stuffId && !/body/i.test(m.displayName ?? '')) ??
      matches.find((m) => m.stuffId);
    // ⚠ A refresh of a prompt already answered arrives as a frame with no
    // matches; answering nothing for it and stopping left the REAL prompt
    // unanswered and the session wedged behind it (run 26). Skip it, and
    // never answer the same prompt twice.
    if (!payload.promptId || !pick?.stuffId || answeredPrompts.has(payload.promptId)) continue;
    answeredPrompts.add(payload.promptId);
    note(`(asked which, for '${text}': ${matches.map((m) => m.displayName).join(' / ')} → ${pick.displayName})`);
    s.answerPrompt(payload.promptId, pick.stuffId);
  }
  return reply;
}

async function read(s: Session, text: string): Promise<string> {
  const r = await say(s, text);
  return r.said();
}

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

/** Run an act; if it engaged, wait it out. Returns its own prose. */
async function act(s: Session, text: string): Promise<{ r: CommandResult; said: string }> {
  const r = await say(s, text);
  const engaged = (r.notes as Array<{ kind?: string }>).some((n) => n.kind === 'engagement-started');
  if (engaged) {
    await s.awaitActivity(engagementIdOf(r), 120_000);
    await new Promise((res) => setTimeout(res, 2_500));
  }
  const said = await r.said();
  note(`${text} → ${refusedFor(r) ?? 'ok'} · ${said.slice(0, 260)}`);
  return { r, said };
}

/** Act, and require that it was understood and not refused. */
async function doing(s: Session, text: string): Promise<string> {
  const { r, said } = await act(s, text);
  expect(refusedFor(r), `'${text}' was refused: ${said} ${JSON.stringify(r.notes)}`).toBeNull();
  return said;
}

/**
 * Empty the pail. ⚠ A spill onto a floor already holding a puddle of
 * something else is refused (`material-mismatch` — a bulk finding), and a
 * yard's puddle may be RAIN, so the spill alone is weather-dependent;
 * whatever it leaves is drunk.
 */
async function emptyPail(): Promise<void> {
  // `me:i:pail` — the pail in hand, never a dairy hand's (run 20: `look
  // pail` in the yard asked *which?* and was never answered).
  await act(k, 'spill me:i:pail');
  for (let i = 0; i < 8 && /It holds/.test(await read(k, 'look me:i:pail')); i++) {
    await act(k, 'drink me:i:pail');
  }
}

/** Move the character by reopening the session where it needs to be. */
async function goTo(where: string): Promise<void> {
  k?.close();
  k = await Session.open(handle, { startLocation: where });
  await k.drainProse();
}

async function carried(s: Session): Promise<string> {
  return read(s, 'inventory');
}

/** Read a vessel's temperature off the thermometer, in K. */
async function kelvinOf(s: Session, what: string): Promise<number> {
  const line = await read(s, `measure temperature "${what}"`);
  const m = /([0-9]+(?:\.[0-9]+)?)\s*K\b/.exec(line);
  expect(m, `no temperature in: ${line}`).toBeTruthy();
  return Number(m![1]);
}

/**
 * As the founder, clone `path` onto the floor of `where` (setup only).
 * ⚠ Not `eval` — a clone inside the eval sandbox dies at the boundary
 * (`fromStored` denied) and the dispatch never answers.
 */
async function mint(where: string, path: string, count = 1): Promise<void> {
  // `clone` asks the KIND's title: the one kind minted here (the copper
  // ore) is Rejection's, so the founder sits on its committee.
  const gov = await Session.open('founder', { startLocation: where, committees: ['/world/terminus/hills/rejection'] });
  try {
    for (let i = 0; i < count; i++) {
      const r = await gov.cmd(`clone ${path} --here`);
      expect(refusedFor(r), `founder clone ${path}: ${await r.said()}`).toBeNull();
    }
    await gov.drainProse();
  } finally {
    gov.close();
  }
}

/**
 * Make sure it is light: advance to noon only if the clock is outside the
 * working day. A dark room binds the wrong thing — `can` found the
 * character's canvas shoes when the milk can could not be seen (run 13).
 */
async function daylight(): Promise<void> {
  const now = await worldClockNow();
  const hour = (((now % 86_400) + 86_400) % 86_400) / 3_600;
  if (hour < 9 || hour > 15.5) await untilHour(12);
}

/**
 * ⭐ Keep the creamery lit (thing-rows G2): its lantern burns oil — about a
 * pint a night — and a room lit only by it is dark once the oil is gone,
 * until somebody fills and lights it. By the curd's set the drive has
 * counted about twenty lantern-hours, so a reading there would be a dark
 * room's. The founder does what the lamplighter would: fills it from a pail
 * of lamp oil and lights it (the shipped verbs; a no-op top-up when full).
 */
async function relightCreamery(): Promise<void> {
  const gov = await Session.open('founder', { startLocation: CREAMERY });
  try {
    await gov.drainProse();
    await hand(gov, '/stuff/thing/vessel/pail', { interiorMaterial: '/stuff/idea/material/bulk/lamp-oil', interiorAmount: 1 });
    const filled = await gov.cmd('fill lantern from me:i:pail');
    note(`(founder: fill lantern → ${refusedFor(filled) ?? 'ok'} · ${(await filled.said()).slice(0, 120)})`);
    const lit = await gov.cmd('light lantern');
    // Already burning is an answer too ("already lit"): what must not happen
    // is the room left dark.
    note(`(founder: light lantern → ${refusedFor(lit) ?? 'ok'} · ${(await lit.said()).slice(0, 120)})`);
    await gov.cmd('drop me:i:pail');
    await gov.drainProse();
  } finally {
    gov.close();
  }
}

/** As the founder, run a setup `eval` in `where` under `parcel`'s title. */
async function founderEval(where: string, parcel: string, code: string): Promise<void> {
  // `eval --parcel` asks the parcel's committee: seated, not a credential
  // (wizard-axis D13).
  const gov = await Session.open('founder', { startLocation: where, wizard: true, committees: [parcel] });
  try {
    const r = await gov.cmd(`eval --parcel ${parcel} ${code}`);
    note(`(founder eval → ${(await r.said()).slice(0, 120)})`);
    expect(refusedFor(r)).toBeNull();
  } finally {
    gov.close();
  }
}

beforeAll(async () => {
  handle = uniqueHandle('dairyman');
  // A consignment pays into an account — the co-op shelf will not take a
  // wedge from somebody with nowhere to be paid (correctly). Opened first:
  // a wedge carried to the bank through a winter street froze and turned
  // (run 21 — the climate build's freeze reaches what you carry).
  k = await Session.open(handle, { startLocation: BANK_HALL });
  await k.drainProse();
  const opened = await k.cmd('bank open');
  expect(refusedFor(opened)).toBeNull();
  k.close();
  // ⭐ Seated on the committees over the herds' home ground: since
  // controller liquidity (D9) only a keeper drafts — whoever holds the
  // herd's home ground, or a hand on shift for the business that works it.
  // The dairy book, the calf register and the flock are the Delight's; the
  // nannies' home is Rejection's goat pen (a stranger's `draft` is refused
  // `not-keeper`). A seat is a group row, so it outlives every `goTo`.
  k = await Session.open(handle, {
    startLocation: BYRE,
    committees: ['/world/terminus/country/hearts-delight', '/world/terminus/hills/rejection'],
  });
  await k.drainProse();
}, 300_000);

afterAll(() => {
  k?.close();
  // eslint-disable-next-line no-console
  console.log(`\n[dairy drive] RECORD\n${record.map((l) => `  ${l}`).join('\n')}\n`);
});

/* ───────────── 0. the clock ───────────── */

suite.skipIf(!isOwnedTestWorld())('0. the clock', () => {
  it('starts in the small hours, so the herd is full by noon', async () => {
    await untilHour(0);
  });
});

/* ───────────── 1–3. the farm ───────────── */

suite('1–3. the dairy farm, and a cow into a washed pail', () => {
  it('⭐ draft a cow out of the herd book at midnight', async () => {
    const said = await doing(k, 'draft 0 from dairy');
    expect(said).toMatch(/number 0/i);
  });

  it('…and by noon she is full', async () => {
    await untilHour(12);
  });

  it('⭐ the yard and the byre are a dairy farm — and nothing about a college', async () => {
    await goTo(YARD);
    const yard = await read(k, 'look');
    note(`look (dairy yard) → ${yard.slice(0, 300)}`);
    expect(yard).toMatch(/byre/i);
    expect(yard).not.toMatch(/universit|college|campus/i);
    await say(k, 'east');
    await k.drainProse();
    const byre = await read(k, 'look');
    expect(byre).toMatch(/herd book/i);
    expect(byre).toMatch(/calf register/i);
  });

  it('⭐ `look cow` — her condition, and that she is in milk', async () => {
    const cow = await read(k, 'look cow');
    note(`look cow → ${cow}`);
    expect(cow).toMatch(/in full milk|wants milking|heavy/i);
  });

  it('⭐ `wash pail`, then `milk cow into pail` — litres of milk', async () => {
    await doing(k, 'get 1 pail');
    const washed = await doing(k, 'wash me:i:pail');
    expect(washed).toMatch(/wash/i);
    const milked = await doing(k, 'milk cow into me:i:pail');
    expect(milked).toMatch(/litre|pail|milk/i);
    expect(milked).not.toMatch(/on the floor|nothing to catch/i);
    const pail = await read(k, 'look me:i:pail');
    note(`look pail → ${pail}`);
    expect(pail).toMatch(/white|milk/i);
    await doing(k, 'return cow');
  });
});

/* ───────────── 6–9. the creamery: cream, skim, butter ───────────── */

suite('6–9. the co-op creamery: the cream rises, the skim comes off, the butter comes', () => {
  it('⭐ the creamery has its pans, churn, vat, hoops, crock and rennet; stairs down', async () => {
    await goTo(CREAMERY);
    const room = await read(k, 'look');
    note(`look (creamery) → ${room.slice(0, 500)}`);
    for (const thing of [/setting pan/i, /churn/i, /cheese vat/i, /hoop/i, /starter crock/i, /rennet/i]) {
      expect(room).toMatch(thing);
    }
    expect(room).toMatch(/down/i);
    expect(room).not.toMatch(/universit|college/i);
  });

  it('⭐ spoilage samples: a jug left here in the warm, a crock in the cheese room', async () => {
    await doing(k, 'get thermometer');
    // ⭐ Two hands (size and carrying): the pail is in one, and every vessel
    // the drive lifts from here on wants the other. The thermometer goes
    // where the game's own refusal says to put it — it reads from an open
    // pocket.
    await doing(k, 'put thermometer in "breast pocket"');
    await doing(k, 'get jug');
    await doing(k, 'pour me:i:pail into jug --amount 1L');
    await doing(k, 'drop jug');
    await doing(k, 'get butter-crock');
    await doing(k, 'pour me:i:pail into butter-crock --amount 1L');
    await say(k, 'down');
    await k.drainProse();
    await doing(k, 'drop butter-crock');
    await say(k, 'up');
    await k.drainProse();
  });

  it('⭐ `pour pail into pan` — and the pan stands', async () => {
    await doing(k, 'pour me:i:pail into pan --amount 4L');
    const pan = await read(k, 'look pan');
    note(`look pan (just set) → ${pan}`);
    expect(pan).toMatch(/stands|nothing has separated|white/i);
  });
});

/* ───────────── 10–12. heat, and the curd ───────────── */

suite('10–12. scald it on the fire, cool it, pitch it, rennet it', () => {
  it('⭐ `pour pail into vat`; `put vat on hearth` sets it on the fire', async () => {
    await doing(k, 'pour me:i:pail into vat');
    // `heat <pot>` retired (controller liquidity W7c): a vessel that is not
    // a build is SET ON the fire, which is `put` — and `put` sets down what
    // you HOLD (`scope: inventory`), so the vat is lifted first.
    await doing(k, 'get vat');
    const heat = await doing(k, 'put vat on hearth');
    expect(heat).toMatch(/set .* on|fire|hearth/i);
  });

  it('⭐⭐ the thermometer climbs to about 63 °C — then it comes off the heat', async () => {
    let k0 = await kelvinOf(k, 'vat');
    note(`vat on the fire: ${k0} K`);
    // ⚠ Half-minute steps: a 3 L vat on a 4 kW hearth gains ~19 K a
    // minute, so a five-minute step crossed the whole 333–355 K band in
    // one (the ceramics finalize found it).
    for (let i = 0; i < 40 && k0 < 336; i++) {
      await advance('30 seconds');
      k0 = await kelvinOf(k, 'vat');
    }
    note(`vat reached ${k0} K`);
    expect(k0).toBeGreaterThanOrEqual(333);
    expect(k0).toBeLessThan(355);
    await doing(k, 'get vat');
    await doing(k, 'drop vat');
  });

  it('…and cools below the culture’s kill before it is pitched', async () => {
    let k0 = await kelvinOf(k, 'vat');
    for (let i = 0; i < 24 && k0 > 312; i++) {
      await advance('10 minutes');
      k0 = await kelvinOf(k, 'vat');
    }
    note(`vat cooled to ${k0} K`);
    expect(k0).toBeLessThanOrEqual(316);
  });

  it('⭐⭐ `pour crock into vat` pitches it; `pour rennet into vat` turns it', async () => {
    const pitched = await act(k, 'pour starter into vat --amount 0.5L');
    expect(refusedFor(pitched.r)).toBeNull();
    const renneted = await act(k, 'pour rennet into vat --amount 0.1L');
    expect(refusedFor(renneted.r)).toBeNull();
    const vat = await read(k, 'look vat');
    note(`look vat (pitched, renneted) → ${vat}`);
    expect(vat).toMatch(/renneted|bubbl|working|beads/i);
  });
});

/* ───────────── 7–9 (afternoon). the cream, the skim, the churn ───────────── */

suite('7–9 (afternoon). the pan has separated; skim off; churn the cream cool', () => {
  it('⭐ a few hours on, `look pan` — it has stood, and separated', async () => {
    // Wait on the STATE, not the clock: the pan stands `restDays` from its
    // fill, and the fill's hour moves with how long the scald took.
    let pan = await read(k, 'look pan');
    for (let i = 0; i < 16 && !/has stood/i.test(pan); i++) {
      await advance('30 minutes');
      pan = await read(k, 'look pan');
    }
    note(`look pan (afternoon) → ${pan}`);
    expect(pan).toMatch(/has stood, and separated/i);
  });

  it('⭐⭐ `pour pan into pail` — the skim comes off and STOPS; the cream is left', async () => {
    const drawn = await doing(k, 'pour pan into me:i:pail');
    note(`skim: ${drawn}`);
    const pail = await read(k, 'look me:i:pail');
    expect(pail).toMatch(/It holds thin and faintly blue/i);
    const pan = await read(k, 'look pan');
    note(`look pan (skimmed) → ${pan}`);
    // ⚠ The CONTENTS line, never the prose: the pan's own description says
    // *"while the cream comes up"*, which matched `/cream/` on a pan still
    // holding skim. Cream reads as its appearance (`cream.yaml`).
    expect(pan).toMatch(/It holds thick, rich and pale yellow/i);
    expect(pan).not.toMatch(/It holds thin and faintly blue/i);
  });

  it('⭐⭐ the churn, carried down where it is cool, breaks the cream into butter', async () => {
    await doing(k, 'pour pan into churn');
    await doing(k, 'get churn');
    await say(k, 'down');
    await k.drainProse();
    await doing(k, 'drop churn');
    // ⚠ Two hours, not "until the thermometer says so": the reading is a
    // bracket, and the cheese room cannot take it below the break.
    await advance('2 hours');
    const t = await kelvinOf(k, 'churn');
    note(`cream in the churn at ${t} K`);
    const churned = await doing(k, 'churn');
    // ⚠ Only the break: *"nothing comes of it. Only cream will churn."*
    // matched `/come/` on a churn of skim.
    expect(churned).toMatch(/The butter has come/i);
    expect(churned).not.toMatch(/will not come|greasy|Only cream will churn/i);
  });

  it('⭐ `pour churn into can` — buttermilk; the butter stays', async () => {
    await doing(k, 'get churn');
    await say(k, 'up');
    await k.drainProse();
    await doing(k, 'drop churn');
    await daylight();
    const drawn = await doing(k, 'pour churn into milk-can');
    note(`buttermilk: ${drawn}`);
    const churn = await read(k, 'look churn');
    note(`look churn (drawn) → ${churn}`);
    // The contents line: the churn's prose *"smell of old butter"* matched
    // `/butter/` on an empty churn.
    expect(churn).toMatch(/It holds pale gold and close-grained/i);
  });
});

/* ───────────── 5. milk that spoils ───────────── */

suite('5. milk left warm turns; milk in the cheese room keeps', () => {
  it('⭐⭐ a day or so on, the warm jug has turned and the cellar crock has not', async () => {
    await goTo(CREAMERY);
    // Wait on the TURN (bounded): how fast warm milk goes depends on how
    // warm the room is, which is now the season's and the walls'. ⚠ A nose
    // reads spoilage as the ROT aroma (`Freshness.ts`, `ROT_AROMA`), banded
    // by strength — *"smells faintly of rot"* — so `\brot`, not `rotten`.
    let warm = await read(k, 'smell jug');
    for (let i = 0; i < 4 && !/sour|off|turn|taint|spoil|rank|\brot|foul/i.test(warm); i++) {
      await advance('6 hours');
      warm = await read(k, 'smell jug');
    }
    note(`smell jug (warm) → ${warm}`);
    await say(k, 'down');
    await k.drainProse();
    const cool = await read(k, 'smell butter-crock');
    note(`smell crock (the cheese room) → ${cool}`);
    expect(warm).toMatch(/sour|off|turn|taint|spoil|rank|\brot|foul/i);
    expect(cool).not.toMatch(/sour|off|turn|taint|spoil|rank|\brot|foul/i);
    await doing(k, 'get butter-crock');
    await doing(k, 'spill butter-crock');
    await say(k, 'up');
    await k.drainProse();
  });

  it('⭐ the butter left in the churn goes into the crock', async () => {
    await doing(k, 'pour churn into butter-crock');
    const crock = await read(k, 'look butter-crock');
    note(`look butter-crock → ${crock}`);
    // The contents line: a BUTTER crock's name matched `/butter/` empty.
    expect(crock).toMatch(/It holds pale gold and close-grained/i);
    // Left on the creamery floor for the cook to collect.
    await doing(k, 'drop butter-crock');
  });
});

/* ───────────── 12–15. curd, whey, starter, hoop, wheel ───────────── */

suite('12–15. the curd has set; the whey starts the next batch; the hoop makes a wheel', () => {
  it('⭐ `look vat` — the curd has set', async () => {
    await goTo(CREAMERY);
    await relightCreamery();
    // Wait on the STATE: how fast a curd sets is the room's to say.
    // ⚠ Two-hour steps and no wait for daylight: a SET curd is no longer
    // a working batch, so its spoilage gauge is not held — every hour it
    // sits unworked is load the wheel carries (run 23: the wheel smelled
    // "faintly off" when cut). A cheesemaker drains it when it is ready.
    let vat = await read(k, 'look vat');
    for (let i = 0; i < 36 && !/still|done/i.test(vat); i++) {
      await advance('2 hours');
      vat = await read(k, 'look vat');
    }
    note(`look vat (set) → ${vat}`);
    expect(vat).toMatch(/still|done|whey|thin|green/i);
  });

  it('⭐⭐ `pour vat into pail` — the whey comes off; the curd is left', async () => {
    await doing(k, 'spill me:i:pail');
    const drawn = await doing(k, 'pour vat into me:i:pail');
    note(`whey: ${drawn}`);
    const pail = await read(k, 'look me:i:pail');
    expect(pail).toMatch(/green|thin|whey/i);
    const vat = await read(k, 'look vat');
    note(`look vat (whey off) → ${vat}`);
    expect(vat).toMatch(/curd|white|springy/i);
  });

  it('⭐⭐ the whey becomes next time’s starter — `pour pail into crock`', async () => {
    await doing(k, 'pour me:i:pail into starter');
    const crock = await read(k, 'look starter');
    note(`look starter crock → ${crock}`);
    expect(crock).toMatch(/sediment|creams|culture|stirs/i);
  });

  it('⭐⭐ `pour vat into hoop`; `put stone on hoop`; it draws down; a WHEEL', async () => {
    await doing(k, 'pour vat into hoop');
    // ⚠ The press stone takes both hands (size and carrying, !576): the
    // pail goes down first, the game's own advice, and comes back after.
    await doing(k, 'drop me:i:pail');
    await doing(k, 'get stone');
    const stone = await doing(k, 'put stone on hoop');
    expect(stone).toMatch(/stone/i);
    await doing(k, 'get pail');
    const filled = await read(k, 'look hoop');
    note(`look hoop (filled) → ${filled}`);
    // Out of the hoop the moment it has set — the same reason.
    let set = await read(k, 'look hoop');
    for (let i = 0; i < 12 && !/has set/i.test(set); i++) {
      await advance('2 hours');
      set = await read(k, 'look hoop');
    }
    note(`look hoop (set) → ${set}`);
    expect(set).toMatch(/set|wheel/i);
    await doing(k, 'get stone');
    // Set the stone down: the pail is in one hand, the wheel wants the other.
    await doing(k, 'drop stone');
    const got = await doing(k, 'get wheel');
    expect(got).toMatch(/wheel/i);
    expect(await carried(k)).toMatch(/wheel/i);
  });

  it('⭐ the wheel is salted at the trough (`cure wheel`)', async () => {
    const cured = await doing(k, 'cure wheel');
    note(`cure wheel → ${cured}`);
    expect(cured).toMatch(/salt/i);
    // The new wheel goes down on the cheese-room rack.
    await say(k, 'down');
    await k.drainProse();
    await doing(k, 'put wheel on rack');
    await say(k, 'up');
    await k.drainProse();
  });
});

/* ───────────── 11. a batch taken to the boil sets badly ───────────── */

suite('11. a second batch taken to the boil: its curd sets badly, said in words', () => {
  it('⭐ a fresh pail from the herd', async () => {
    await goTo(BYRE);
    await untilHour(0);
    await doing(k, 'draft 4 from dairy');
    await untilHour(12);
    await act(k, 'spill me:i:pail');
    const milked = await doing(k, 'milk cow into me:i:pail');
    expect(milked).not.toMatch(/on the floor|nothing to catch/i);
    await doing(k, 'return cow');
  });

  it('⭐⭐ boiled on the fire, cooled, pitched — and the curd sets BADLY', async () => {
    await goTo(CREAMERY);
    // The whole pail: the vat takes 25 L, and a pail left half full is a
    // pail that cannot be emptied on a wet floor.
    await doing(k, 'pour me:i:pail into vat');
    // `put` sets down what you hold: lift the vat onto the fire.
    await doing(k, 'get vat');
    await doing(k, 'put vat on hearth');
    let t = await kelvinOf(k, 'vat');
    for (let i = 0; i < 40 && t < 362; i++) {
      await advance('5 minutes');
      t = await kelvinOf(k, 'vat');
    }
    note(`the second batch reached ${t} K`);
    expect(t).toBeGreaterThanOrEqual(356);
    await doing(k, 'get vat');
    await doing(k, 'drop vat');
    for (let i = 0; i < 30 && t > 312; i++) {
      await advance('10 minutes');
      t = await kelvinOf(k, 'vat');
    }
    await doing(k, 'pour starter into vat --amount 0.5L');
    let vat = await read(k, 'look vat');
    for (let i = 0; i < 12 && !/still|done/i.test(vat); i++) {
      await advance('6 hours');
      vat = await read(k, 'look vat');
    }
    await daylight();
    vat = await read(k, 'look vat');
    note(`look vat (boiled batch, set) → ${vat}`);
    expect(vat).toMatch(/set badly|slack and grainy/i);
  });
});

/* ───────────── 24. the second venue ───────────── */

suite('24. Rejection’s goats: the same acts, a different milk, no new verb', () => {
  it('⭐⭐ draft a nanny, milk her, set a soft goat’s cheese', async () => {
    await goTo(GOAT_PEN);
    await untilHour(6);
    await doing(k, 'draft 0 from nannies');
    await untilHour(12);
    const pen = await read(k, 'look');
    expect(pen).toMatch(/goat|pen/i);
    // The byre's pail, still in hand — taking the pen's too makes every
    // later `pail` ask *which?* (run 21). Washed at the pen's butt.
    await doing(k, 'wash me:i:pail');
    const milked = await doing(k, 'milk goat into me:i:pail');
    expect(milked).not.toMatch(/on the floor|nothing to catch/i);
    const pail = await read(k, 'look me:i:pail');
    note(`goat's milk → ${pail}`);
    // ⚠ The pen is open air on a hill, and the world boots in winter (the
    // climate build: 268 K at a clear dawn) — milk will not sour below
    // 283 K. The cheese is set where a stove is kept in: the vat, the
    // starter and the hoop go to the Dry.
    // ⭐ One at a time (size and carrying): the pail of milk is in one hand,
    // so each goes over in the other.
    for (const vessel of ['vat', 'starter', 'hoop']) {
      await goTo(GOAT_PEN);
      await doing(k, `get ${vessel}`);
      await goTo(DRY);
      await doing(k, `drop ${vessel}`);
    }
    await doing(k, 'pour me:i:pail into vat');
    // ⚠ The pen's crock was last fed at boot and a whey culture starves in
    // six days — it is dead, correctly. The craft's own remedy: raw milk
    // left open sours on its own (the curd's wild lactic flora, a day's
    // lag), and its whey starts the crock again.
    const crock = await read(k, 'look starter');
    note(`look crock (the pen's, a month unfed) → ${crock}`);
    // Wait on the STATE: how fast it sours is the room's to say.
    let vat = await read(k, 'look vat');
    for (let i = 0; i < 8 && !/still|done/i.test(vat); i++) {
      await advance('12 hours');
      vat = await read(k, 'look vat');
    }
    await daylight();
    vat = await read(k, 'look vat');
    note(`look vat (goat's curd) → ${vat}`);
    expect(vat).toMatch(/still|done|whey|green|thin/i);
    await act(k, 'spill starter');
    await doing(k, 'pour vat into starter');
    const started = await read(k, 'look starter');
    note(`look crock (backslopped) → ${started}`);
    await doing(k, 'pour vat into hoop');
    await advance('1 day');
    await untilHour(12);
    note(`look hoop (the goats', a day) → ${await read(k, 'look hoop')}`);
    // ⚠ `get X from Y` has no `from`: every word binds, so it takes the
    // hoop too — or ONLY the hoop when nothing set (run 10). A plain `get`
    // reaches into the open hoop.
    await doing(k, 'get wheel');
    const taste = await read(k, 'taste wheel');
    note(`taste goat's wheel → ${taste}`);
    expect(taste).toMatch(/goat/i);
    // Left in the Dry: carried on, it makes the cow's `wheel` ask which.
    await doing(k, 'drop wheel');
  });
});

/* ───────────── 16–19. the cheese room: ripening, splitting, selling ───────────── */

suite('16–19. the wheel ripens on the rack; it splits into wedges; a wedge sells', () => {
  it('⭐ down to the cheese room; `look wheel` on the rack — young', async () => {
    await goTo(CHEESE_ROOM);
    const young = await read(k, 'look wheel');
    note(`look wheel (new) → ${young}`);
    expect(young).toMatch(/young/i);
  });

  it('⭐⭐ three weeks on, `look wheel` and `taste wheel` read its ripening in words', async () => {
    // A hard cheese comes on at about eighteen days at 284 K (the
    // profile's 0.3 at 0.0167/day) — a fortnight is honestly still young.
    // ⚠ In three-day steps with a look between: one 21-day jump leaves the
    // server grinding its catch-up (94% CPU, run 27) and the next command
    // waits behind it past any timeout.
    for (let i = 0; i < 7; i++) {
      await advance('3 days');
      await read(k, 'look');
    }
    await untilHour(12);
    const look = await read(k, 'look wheel');
    const taste = await read(k, 'taste wheel');
    note(`look wheel (three weeks) → ${look}`);
    note(`taste wheel (three weeks) → ${taste}`);
    expect(look).toMatch(/coming on|rind|ripe/i);
    // No figure in the ripening — the words only. (The look's ownership
    // line names the character, whose handle has digits: master's
    // assembly build.)
    expect(look.replace(/── Owned by[^\n]*/g, '')).not.toMatch(/[0-9]/);
    expect(taste).toMatch(/milk|cheese/i);
  });

  it('⭐⭐ `split wheel` — a wedge; `consign wedge` on the co-op shelf', async () => {
    // ⭐ Two hands (size and carrying): the wheel in one, the knife in the
    // other — the empty pail waits on the cheese-room floor.
    await doing(k, 'drop me:i:pail');
    await doing(k, 'get wheel');
    await doing(k, 'get knife');
    // Name the edge: the view's default tool is the FIRST tool carried, and
    // the drive has had the creamery's thermometer since day one.
    const split = await doing(k, 'split wheel with knife');
    expect(split).toMatch(/wedge/i);
    note(`smell wedge (just cut) → ${await read(k, 'smell wedge')}`);
    note(`smell wheel (just cut) → ${await read(k, 'smell wheel')}`);
    // The wedge comes away into the hand; the rest goes back on the rack.
    await doing(k, 'put wheel on rack');
    await doing(k, 'drop knife');
    // With both hands full the wedge went to a pocket or the floor: to hand
    // (refused, harmlessly, when it is already there), and the pail with it.
    await act(k, 'get wedge');
    await doing(k, 'get 1 pail');
    expect(await carried(k), 'the wedge is carried up').toMatch(/wedge/i);
    await say(k, 'up');
    await k.drainProse();
    await goTo(CREAMERY);
    const listed = await doing(k, 'shelf consign wedge --ask 12');
    note(`consign wedge → ${listed}`);
    const shelf = await read(k, 'look shelf');
    expect(shelf).toMatch(/wedge|cheese/i);
  });
});

/* ───────────── 20. the kitchen takes butter as its fat ───────────── */

suite('20. butter fries roots at the cookhouse, as a fat', () => {
  it('⭐⭐ butter into the pot, two bundles of roots, the fire, and a plate', async () => {
    await goTo(CREAMERY);
    await doing(k, 'get butter-crock');
    await goTo(COOKHOUSE);
    await untilHour(12);
    // The cookhouse oven is cold until somebody feeds it. ⚠ Its cordwood is
    // shared with every file that cooks there (cooking, food-safety,
    // cleanliness each take a log), so bring one, as cleanliness does.
    await mint(COOKHOUSE, '/stuff/thing/items/dry-log');
    await act(k, 'get log');
    // ⚠ Fuel first: `stoke log into oven` (the view's own help says
    // `stoke hearth with charcoal`, which binds the charcoal as the fire).
    await doing(k, 'stoke log into oven');
    await act(k, 'light oven');
    // ⚠ `add`, not `pour`: two views claim `pour`, and into a pot the BULK
    // one wins — the butter went into the pot's interior, the build never
    // saw it, and the two roots matched ROASTED roots (run 14). `add` is
    // the build step's own word (a standard measure, 0.06 L).
    const fat = await doing(k, 'pour butter-crock to pot');
    note(`butter into the pot → ${fat}`);
    await doing(k, 'drop butter-crock');
    await doing(k, 'pour roots to pot');
    await doing(k, 'pour roots to pot');
    await doing(k, 'heat pot');
    const plated = await doing(k, 'plate pot into dish');
    note(`plate → ${plated}`);
    // The plate line names the vessel; the DISH says what it holds.
    const dish = await read(k, 'look dish');
    note(`look dish → ${dish}`);
    expect(dish).toMatch(/fried crisp|glossy/i);
    expect(dish).not.toMatch(/pot luck/i);
  });
});

/* ───────────── 25. ewe's milk, in season ───────────── */

suite('25. on the bench at the Delight, in season: ewe’s milk', () => {
  it('⭐⭐ a ewe milks only in her season — and in it, she fills the pail', async () => {
    await goTo(FARMSTEAD);
    await untilHour(0);
    await act(k, 'spill me:i:pail');
    await doing(k, 'draft 0 from flock');
    await untilHour(12);
    let milked = await act(k, 'milk ewe into me:i:pail');
    for (let i = 0; i < 20 && /^season-/.test(refusedFor(milked.r) ?? ''); i++) {
      note(`ewe out of season (${refusedFor(milked.r)}): ${milked.said}`);
      await doing(k, 'return ewe');
      await advance('15 days');
      await untilHour(0);
      await doing(k, 'draft 0 from flock');
      await untilHour(12);
      milked = await act(k, 'milk ewe into me:i:pail');
    }
    expect(refusedFor(milked.r)).toBeNull();
    const pail = await read(k, 'look me:i:pail');
    note(`ewe's milk → ${pail}`);
    expect(pail).toMatch(/thick|white|ewe/i);
    await doing(k, 'return ewe');
  });
});

/* ───────────── 26. the herd: a cow dries off, rests, comes back ───────────── */

suite('26. a cow left unmilked dries off; back in the book she rests; then she is in milk', () => {
  it('⭐⭐ a cow drafted and left unmilked dries off — `look cow` says so', async () => {
    await goTo(BYRE);
    await untilHour(0);
    await doing(k, 'draft 2 from dairy');
    await untilHour(12);
    const full = await read(k, 'look cow');
    note(`look cow (drafted, noon) → ${full}`);
    expect(full).not.toMatch(/dried off/i);
    await advance('1 day');
    const cow = await read(k, 'look cow');
    note(`look cow (a day unmilked) → ${cow}`);
    expect(cow).toMatch(/dried off/i);
  });

  it('⭐⭐ `return cow`; `draft 2` at once — still dry', async () => {
    await doing(k, 'return cow');
    await doing(k, 'draft 2 from dairy');
    const cow = await read(k, 'look cow');
    note(`look cow (redrafted at once) → ${cow}`);
    expect(cow).toMatch(/dried off/i);
  });

  it('⭐⭐ after the rest, drafted again, she is back in milk', async () => {
    await doing(k, 'return cow');
    await advance('4 days');
    await untilHour(0);
    await doing(k, 'draft 2 from dairy');
    await untilHour(12);
    const cow = await read(k, 'look cow');
    note(`look cow (after the rest) → ${cow}`);
    expect(cow).not.toMatch(/dried off/i);
    expect(cow).toMatch(/milk/i);
    await doing(k, 'return cow');
  });
});

/* ───────────── 22–23. raw milk and a stranger ───────────── */

suite('22–23. an unwashed hand, raw milk, and a stranger who drinks it', () => {
  let stranger: Session;

  it('⭐ a cow milked by hands fouled in the byre and never washed', async () => {
    // ⚠ The ewe's milk is spilled in the yard: a floor already holding a
    // puddle of another milk refuses a second (a bulk finding).
    await goTo(YARD);
    await emptyPail();
    await goTo(BYRE);
    // ⚠ There is no hands clock (cleanliness W0 retired it): a hand is as
    // dirty as the last acts left it. A cow's take puts a share of the
    // byre floor's manure on the milker's hands AFTER the take
    // (`Producing.soilTheTaker`), and the milk is inoculated only by a
    // hand already past the dirty threshold (`stampTheHand`). So the
    // hands are fouled the dairy's own way — milking other cows first,
    // unwashed — until they read filthy.
    // ⚠ Only a TAKE soils the hand, and a head cut out of the herd has
    // nothing standing in her: she fills from the draft (fresh-world run,
    // 2026-11-18 — 0 and 4 milked at once said "nothing in her yet", and
    // nothing soiled the hands). So one cow at a time — two drafted make
    // `milk cow` ask which — each let stand nine hours before she is
    // milked. Bounded: the herd's other heads, not 2 (rested in step 26).
    await daylight();
    let me = await read(k, 'look me');
    for (const cow of [1, 5, 0, 4]) {
      if (/hands are filthy/i.test(me)) break;
      await doing(k, `draft ${cow} from dairy`);
      await advance('9 hours');
      await act(k, 'milk cow into me:i:pail');
      await doing(k, 'return cow');
      await emptyPail();
      // A body reads only by day: at night `look me` is "someone".
      await daylight();
      me = await read(k, 'look me');
    }
    note(`look me (hands, before the milking) → ${me}`);
    expect(me).toMatch(/hands are filthy/i);
    await doing(k, 'draft 3 from dairy');
    // She fills from the draft, as the fouling cows did.
    await advance('9 hours');
    const milked = await doing(k, 'milk cow into me:i:pail');
    expect(milked).not.toMatch(/on the floor|nothing to catch/i);
    await doing(k, 'return cow');
  });

  it('⭐⭐ the stranger drinks it raw, and falls ill', async () => {
    // Set down in the yard, where no other pail hangs: the byre has three,
    // and a stranger cannot be named by a handle to be handed one.
    await goTo(YARD);
    await doing(k, 'drop me:i:pail');
    stranger = await Session.open(uniqueHandle('stranger'), {
      startLocation: YARD,
    });
    await stranger.drainProse();
    await doing(stranger, 'get 1 pail');
    const drank = await act(stranger, 'drink pail');
    expect(refusedFor(drank.r)).toBeNull();
    await advance('18 hours');
    const self = await read(stranger, 'look me');
    note(`the stranger, eighteen hours on → ${self.slice(0, 400)}`);
    const diagnosed = await read(stranger, 'assess');
    note(`assess → ${diagnosed.slice(0, 400)}`);
    expect(`${self} ${diagnosed}`).toMatch(/sick|ill|fever|nause|cramp|gut|infect|unwell|diarr/i);
    stranger.close();
  });
});

/* ───────────── 4 / AC 2, AC 9. the bull calf ───────────── */

suite('4. a bull calf will not milk — and gives the creamery its rennet', () => {
  it('⭐ draft the calf register’s number 1: a bull calf', async () => {
    // ⚠ Last of the byre's acts: his body answers to `cow` afterwards.
    await goTo(BYRE);
    await untilHour(12);
    await doing(k, 'get 1 pail');
    const said = await doing(k, 'draft 1 from calves');
    expect(said).toMatch(/number 1/i);
  });

  it('⭐⭐ `milk bull` is refused in the animal’s own words — a male does not milk', async () => {
    const { r, said } = await act(k, 'milk bull into me:i:pail');
    expect(refusedFor(r)).toBe('wrong-sex');
    expect(said).toMatch(/male does not milk|nothing to give/i);
  });

  it('⭐ AC 9 — slaughtered and butchered young, he gives a VELL', async () => {
    await doing(k, 'slaughter bull');
    const butchered = await doing(k, 'butcher body with knife');
    expect(butchered.length).toBeGreaterThan(0);
    await doing(k, 'get vell');
    expect(await carried(k)).toMatch(/vell/i);
  });

  it('the pail is left in the byre', async () => {
    await doing(k, 'drop me:i:pail');
  });
});



/* ───────────── 19a. the ingot mould ───────────── */

suite('19a. the smelt fills the crucible; the smelter pours the mould', () => {
  it('⭐⭐ copper runs into the crucible; poured into the mould it sets as an INGOT', async () => {
    await mint(SMELTER, '/world/terminus/hills/rejection/thing/copper-ore', 3);
    // A cloned ore row is grade 0 — hewing writes the grade. Rejection's
    // oxide cap, as the smelt test uses.
    await founderEval(
      SMELTER,
      '/world/terminus/hills/rejection',
      `return JSON.stringify(self.getContainer().getContents()` +
        `.filter(o => o.getTemplatePath() === '/world/terminus/hills/rejection/thing/copper-ore')` +
        `.map(o => { o.setGrade(0.07); return o.getGrade(); }))`,
    );
    await goTo(SMELTER);
    await untilHour(12);
    await doing(k, 'get crucible');
    await doing(k, 'put crucible in furnace');

    // A run wants two baskets IN THE CHARGE (the reductant) and a lit bed
    // of its own — four baskets, and the smelter props two. The fuel yard
    // next door props four (run 14). Fetched AFTER the crucible and ore
    // are in: six baskets in the arms and the crucible will not lift
    // (run 20).
    await goTo(FUEL_YARD);
    // ⚠ `charcoal` also names the turfed clamp, which will not lift — the
    // act reports that refusal while the four baskets come up. Read the
    // hands, not the refusal.
    await act(k, 'get charcoal');
    expect(await carried(k)).toMatch(/charcoal/i);
    // Four baskets are the run: two in the charge, two for the bed. The
    // smelter's own two stay where they are — a seventh and eighth basket
    // will not lift (run 21).
    await goTo(SMELTER);
    await doing(k, 'stoke charcoal into furnace');
    await doing(k, 'stoke charcoal into furnace');
    await doing(k, 'light furnace');
    await act(k, 'pump bellows');
    // ⚠ Preheat: 0.17 kg of copper tapped into a COLD crucible sets on
    // contact — run 29 poured nothing straight after the tap. A smelter
    // brings the pot up with the furnace first, and charges AFTER: a
    // charge in a burning furnace burns (run 31's preheat ate a basket).
    await advance('30 minutes');
    // `malachite`: `ore` also names the ore buyer, who will not lift (run
    // 28). Picked up only now: the three lumps no longer stack (the
    // assembly merge), and carried to the fuel yard they left room for
    // three baskets, not four (run 32). Charged a lump at a time.
    // The smelter's own two baskets make up the charge: what else the
    // character carries leaves room for three from the yard (run 33).
    await act(k, 'get charcoal');
    await doing(k, 'put charcoal in furnace');
    await doing(k, 'put charcoal in furnace');
    await doing(k, 'get malachite');
    for (let i = 0; i < 3; i++) await doing(k, 'put malachite in furnace');
    const smelt = await act(k, 'smelt');
    note(`smelt → ${smelt.said}`);
    expect(refusedFor(smelt.r)).toBeNull();
    // ⚠ The smelt is engaged: the tap comes on its own clock. On a slow
    // box it landed after the reply and the pour ran before the metal did
    // (run 40). A smelter pours when the metal has run — wait for the tap.
    let tapped = smelt.said;
    for (let i = 0; i < 12 && !/tap the furnace/i.test(tapped); i++) {
      tapped += await k.listen(10_000);
    }
    expect(tapped).toMatch(/tap the furnace/i);
    note(`look crucible (tapped) → ${await read(k, 'look crucible')}`);
    // Poured at once, the bellows still going (a second `pump` eases them
    // OFF — run 29).
    const poured = await act(k, 'pour crucible into mould');
    note(`pour crucible into mould → ${poured.said}`);
    expect(refusedFor(poured.r)).toBeNull();
    await advance('2 hours');
    const mould = await read(k, 'look mould');
    note(`look mould (cooled) → ${mould}`);
    expect(mould).toMatch(/set/i);
    // `bar`: `ingot` also names the ingot MOULD.
    const got = await doing(k, 'get bar');
    expect(got).toMatch(/ingot/i);
  });
});

/* ───────────── 19b. the ice pan — not drivable in this world ───────────── */

/*
 * ⚠ The requirements' step 19b (water in the ice pan sets as a block) is
 * NOT driven, and the reason is a finding, not a skip. Water is
 * `liquid`-tagged, so only a cold store freezes it (mould.md), and the
 * world's one freezer is the infirmary's compartment INSIDE the blood
 * fridge, with the ice pan inside that: two open containers deep. `get`
 * reaches one level into an open container and its target must stand in
 * the location, so no verb can take the pan out, or the block out of it
 * (probed: `get fridge:i:freezer:i:pan` → "you don't see an ice pan
 * here"). The founder holds no title at the ward to bring another. The
 * freeze into the pan's shape is pinned by the mould unit tests; reach
 * depth is spatial's (→ cold-chain-slate).
 */

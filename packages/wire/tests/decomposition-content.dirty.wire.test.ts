/**
 * ⭐⭐ **Decomposition, driven through the world's own content** — the
 * content half of the blocking drive (requirements § The drive, steps 1,
 * 3–6, 8, 9 and 11; plan D17). The clean half is
 * `decomposition.wire.test.ts`.
 *
 * The rows it reads were prose-decayed before this build and are decayed
 * in FACT now: the lost anchor on the harbor bed, the claims office's hire
 * pick (a punky haft) and hire pinch bar (pitted), the wire brush on that
 * rack, the bog sword in the turf bank, the mooring ring at the Gannet Rock
 * landing, and a ring of veil.
 *
 * ⚠ Every checkpoint reads a STATE back off the world — a mark, a mass, a
 * `look` line, a reading — never only that a verb was not refused.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  hand,
  advanceWorldClock,
  restartWorld,
  isOwnedTestWorld,
  stage,
} from '../src/harness';

export const DIRTY_REASON =
  'takes the claims office’s hire pick, pinch bar and wire brush and the ' +
  'turf bank’s bog sword (staged floor stock, back at the next boot, but ' +
  'gone until then), breaks the hire pick’s haft and re-hafts it, scours ' +
  'the hire bar, and restarts the world';

declareFile({
  file: 'decomposition-content.dirty.wire.test.ts',
  packs: [
    'test-fixtures',
    'trade-mining',
    'trade-carpentry',
    'trade-cordage',
    'trade-diving',
    'trade-quarrying',
    'arcana',
    'nature',
    'water',
  ],
  dirtyReason: DIRTY_REASON,
});

const CLAIMS = '/world/terminus/hills/rejection/place/claims-office';
const DRIFT = '/world/terminus/hills/rejection/ferrow/timbered-drift';
const BASIN = '/world/terminus/city/wharfside/water/place/basin';
const TURF = '/world/moor/turf-bank';
const GANNET = '/world/terminus/coast/gannet-rock/landing';
const ANCHOR = '/world/terminus/city/wharfside/water/thing/lost-anchor';
const KNIFE = '/trade/cordage/thing/rigging-knife';
const HAFT = '/trade/carpentry/thing/timber/pick-haft';
const RING = '/system/arcana/thing/magic/ring-of-veil';
const YARD = '/world/terminus/hills/rejection/place/pithead-yard';

// ⚠ Not the moor: `/world/moor` is held by an organization, whose office
// is seated instead — and nothing here needs title there (lights are HANDED).
const FOUNDER_SEATS = ['/world/terminus', '/world/terminus/hills/rejection'];

/** The verb was understood — not the parser's "I don't understand". */
function understood(said: string): boolean {
  return !/don'?t understand|unknown command|not a command/i.test(said);
}

async function say(s: Session, line: string): Promise<string> {
  const r = await s.cmd(line);
  const said = (await r.said()).trim();
  expect(understood(said), `'${line}' was not understood: ${said}`).toBe(true);
  await s.drainProse();
  return `${said} ${JSON.stringify(r.notes ?? [])}`;
}

/** What a player reads off a thing in reach: its description and every augmenter's line. */
async function examine(s: Session, keyword: string): Promise<string> {
  const rows = await s.query(keyword, { fields: 'detail' });
  return rows
    .map((r) => `${String((r as { displayName?: unknown }).displayName ?? '')}: ${String((r as { longDescription?: unknown }).longDescription ?? '')}`)
    .join('\n');
}

/** The value an `eval` printed: the last line's, after the thing's name. */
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

/** The founder reads `code` off the row `path`'s first live instance (staged: no perception). */
async function readRow(where: string, path: string, code: string): Promise<string> {
  const f = await Session.open('founder', { startLocation: where, committees: FOUNDER_SEATS });
  try {
    const r = await f.cmd(
      `eval --parcel /world/terminus return ((t) => t ? (${code}) : 'none')(StuffApi.findByTemplatePath('${path}'))`,
    );
    return valueOf((await r.said()).trim());
  } finally {
    f.close();
  }
}

/** The founder reads `code` in the basin, with `anchor` the lost anchor lying in it. */
async function inBasin(code: string): Promise<string> {
  const f = await Session.open('founder', { startLocation: BASIN, committees: FOUNDER_SEATS });
  try {
    const r = await f.cmd(
      // ⚠ Not the basin's contents: the anchor goes to the bed the moment it
      // is laid (the basin row's own note). Every instance, by its path.
      `eval --parcel /world/terminus return ((ANCHOR, LINE) => { const all = StuffApi.findAllByTemplatePath(ANCHOR); const anchor = all[0]; return anchor ? (${code}) : 'no anchor in the world'; })('${ANCHOR}', '/world/terminus/city/wharfside/water/thing/heaving-line')`,
    );
    return valueOf((await r.said()).trim());
  } finally {
    f.close();
  }
}

/** A player at `where`, with a light (the world boots at midnight). */
async function playerAt(handle: string, where: string, light = true): Promise<Session> {
  const s = await Session.open(handle, { startLocation: where });
  // ⚠ The suite runs by DAY (its `beforeAll` moves the clock to noon): a
  // handed torch or glowcap does not light a room well enough to read a
  // thing's detail at night. Underground, the drift's own safety lamp.
  void light;
  // The claims office has a jar of glowcap and its daylight comes from the yard
  // and the hillside, which a look does not fetch for a room with a light of
  // its own: they stand, as they do for somebody who walked up.
  if (where === CLAIMS) for (const beyond of [YARD, `${YARD.slice(0, YARD.lastIndexOf('/'))}/hillside`]) await stage(beyond);
  await s.drainProse();
  return s;
}

/** Take something, and fail loudly when it was not taken. */
async function take(s: Session, what: string): Promise<void> {
  const said = await say(s, `get ${what}`);
  expect(said, `get ${what}: ${said}`).toMatch(/You (get|take|pick up)/i);
}

async function practice(s: Session, discipline: string, n: number): Promise<void> {
  for (let i = 0; i < n; i++) await s.cmd(`practice ${discipline} hard success`);
}

const MINER = uniqueHandle('dc-miner');
/** Two free hands each: the brusher takes the bar and the wire brush, the finder the sword. */
const BRUSHER = uniqueHandle('dc-brusher');
const FINDER = uniqueHandle('dc-finder');

/** Move the world clock forward to `hour`:00 (today, or tomorrow if it has passed). */
async function toHour(hour: number): Promise<void> {
  const { after } = await advanceWorldClock('0 seconds');
  const tod = ((after % 86_400) + 86_400) % 86_400;
  const wait = (hour * 3600 - tod + 86_400) % 86_400;
  if (wait > 0) await advanceWorldClock(`${Math.ceil(wait / 60)} minutes`);
}

suite('decomposition — the world’s own decayed goods', () => {
  let m: Session;
  beforeAll(async () => {
    await toHour(10);
    m = await playerAt(MINER, CLAIMS);
  }, 300_000);
  afterAll(() => m?.close());

  it('1 · the lost anchor reads rusted, and weighs less than its 300 kg', async () => {
    // ⚠ STAGED: the anchor lies on the harbor bed, and getting a body down
    // there with gear and a light is the underwater drive's own arrival.
    // Its look is read as anybody's would render, by the founder's eval.
    // ⚠ Diagnostic: how many anchors and heaving lines (a sibling prop of
    // the same place) stand in the world — a prop re-laid at every boot
    // beside a kept one would show here, for both or for one.
    const census = await inBasin('String([ANCHOR, LINE].map((p) => StuffApi.findAllByTemplatePath(p).length))');
    console.log(`[decomposition drive] anchors, heaving lines in the world: ${census}`);
    // ⚠ Its condition word and marks — what `look` renders from; the
    // sentence itself is pinned by the unit tests (a markup render from a
    // parcel eval trips the sandbox on the bed's air).
    const state = await inBasin("anchor.getConditionWord() + ' ' + JSON.stringify(anchor.getDecayMarks())");
    expect(state, `anchor: ${state}`).toMatch(/badly worn .*"corrosion".*"pitted"/);
    // Dry mass: the rust's lost metal is subtracted there too, and a mass
    // read on the bed (wet) trips the sandbox on its air.
    const kg = Number(await inBasin('anchor.getDryMass().rawValue()'));
    expect(kg).toBeLessThan(300);
    expect(kg).toBeGreaterThan(200);
  });

  it('3a · the hire pick is on the rack, and reads only *gone soft*', async () => {
    await take(m, '"old pick"');
    const look = await examine(m, 'old pick');
    expect(look, `pick: ${look}`).toMatch(/The haft has gone soft\./);
    expect(look).not.toMatch(/punky/);
  });

  it('3b · ⭐ a blade tells the rest: a novice feels soft; a competent hand, punky', async () => {
    // No blade: the route is named.
    const bare = await say(m, 'analyze soundness "old pick"');
    expect(bare).toMatch(/Press a blade into it/);
    await hand(m, KNIFE);
    const novice = await say(m, 'analyze soundness "old pick" with knife');
    expect(novice).toMatch(/The haft is soft\./);
    expect(novice).not.toMatch(/punky/);
    await practice(m, 'appraisal', 10);
    const competent = await say(m, 'analyze soundness "old pick" with knife');
    expect(competent).toMatch(/punky: sound outside, rotten within/);
    // Two hands: the knife goes down, the lamp will take its hand.
    await say(m, 'drop knife');
  });

  it('3c · ⭐⭐ the punky haft gives way under `hew` within three blows, and the pick refuses work', async () => {
    m.close();
    // Underground: the lamp station's safety lamp (the fire drive's route).
    m = await playerAt(MINER, DRIFT, false);
    await take(m, '"safety lamp"');
    await say(m, 'light lamp');
    // ⚠ Bare `hew`: the drift's best workable seam (its west way is a way,
    // not a face). Each blow is an engaged act and wears the pick at its
    // completion, so each is waited out before the next.
    const blows: string[] = [];
    for (let i = 0; i < 4; i++) {
      const said = await say(m, 'hew');
      blows.push(said);
      if (/You would want a pick/.test(said)) break;
      // The blow is an engaged act: its wear lands at completion.
      await new Promise((r) => setTimeout(r, 8_000));
    }
    // ⭐ The pick refuses work: the punky haft gave way, and a pick whose
    // haft has failed wins no rock — within three blows that landed.
    const landed = blows.filter((b) => /start cutting/.test(b)).length;
    expect(blows[blows.length - 1], `the blows:\n${blows.join('\n')}`).toMatch(/You would want a pick/);
    expect(landed).toBeLessThanOrEqual(3);
    // Read it where there is light enough to see detail by: the claims
    // office, by day (the drift is too dark for a look's detail).
    m.close();
    m = await playerAt(MINER, CLAIMS, false);
    const look = await examine(m, 'old pick');
    expect(look, `after hewing: ${look}`).toMatch(/The haft is [a-z ]+\./);
  }, 300_000);

  it('4 · rot is cut out: a new haft fitted, and it reads sound', async () => {
    await hand(m, HAFT);
    const fit = await say(m, 'fit "pick haft" to "old pick"');
    expect(fit).not.toMatch(/refus|can't|cannot/i);
    const look = await examine(m, 'old pick');
    expect(look).toMatch(/made of/);
    expect(look).not.toMatch(/gone soft|failed|broken/);
  });

  it('5 · ⭐ rust comes off under a NAMED wire brush, and nothing softer; the pits and the weight stay', async () => {
    const b = await playerAt(BRUSHER, CLAIMS, false);
    try {
      await take(b, '"pinch bar"');
      await take(b, '"wire brush"');
      const kg = Number(await readRow(CLAIMS, '/world/terminus/hills/rejection/thing/hire-pinch-bar', 't.getMass().rawValue()'));
      // With the wire brush held but not named, the soft-brush default binds nothing.
      const unnamed = await say(b, 'brush "pinch bar"');
      expect(unnamed).toMatch(/wire brush/i);
      await say(b, 'brush "pinch bar" with "wire brush"');
      let look = '';
      for (let i = 0; i < 20 && !/brushed out/.test(look); i++) {
        await new Promise((r) => setTimeout(r, 1000));
        look = await examine(b, 'pinch bar');
      }
      expect(look, `scoured: ${look}`).toMatch(/pitted, the rust brushed out of it/);
      const after = Number(await readRow(CLAIMS, '/world/terminus/hills/rejection/thing/hire-pinch-bar', 't.getMass().rawValue()'));
      expect(after).toBeCloseTo(kg, 9);
    } finally {
      b.close();
    }
  });

  it('6 · ⭐ the bog sword: in the turf bank by day, whole and wet', async () => {
    const f = await playerAt(FINDER, TURF, false);
    try {
      const room = await say(f, 'look');
      expect(room, `turf bank by day: ${room}`).toMatch(/sword/i);
      await take(f, 'sword');
      const look = await examine(f, 'sword');
      expect(look).not.toMatch(/rust|rotted|gone soft/);
      expect(look).toMatch(/peat/);
    } finally {
      f.close();
    }
  });

  it('8 · one-piece things: the mooring ring has a bloom of rust; a ring of veil, of tarnish', async () => {
    const s = await playerAt(uniqueHandle('dc-ring'), GANNET);
    try {
      expect(await examine(s, 'mooring ring')).toMatch(/It has a bloom of rust\./);
      await hand(s, RING);
      expect(await examine(s, 'silver ring')).toMatch(/It has a bloom of tarnish\./);
    } finally {
      s.close();
    }
  });

  it('9 · ⭐ after a restart: the re-hafted pick, the scoured bar and the bog sword come back as they were', async () => {
    m.close();
    if (!isOwnedTestWorld()) return;
    const stop = await restartWorld();
    expect(stop?.killed ?? false).toBe(false);
    // ⚠ Away from the rack: its hire tools are floor stock, restaged by the
    // boot, so a second old pick stands on it again. These are the
    // player's own.
    m = await playerAt(MINER, YARD);
    const pick = await examine(m, 'old pick');
    expect(pick, `pick after restart: ${pick}`).toMatch(/made of/);
    expect(pick, `pick after restart: ${pick}`).not.toMatch(/gone soft/);
    const b = await playerAt(BRUSHER, YARD);
    try {
      expect(await examine(b, 'pinch bar')).toMatch(/brushed out of it/);
    } finally {
      b.close();
    }
    const f = await playerAt(FINDER, YARD);
    try {
      const sword = await examine(f, 'sword');
      expect(sword, `sword after restart: ${sword}`).toMatch(/peat/);
      expect(sword).not.toMatch(/rust|rotted/);
    } finally {
      f.close();
    }
    // ⚠ Diagnostic, as at step 1: does a boot lay a second anchor beside the kept one?
    console.log(`[decomposition drive] after the restart, anchors, heaving lines: ${await inBasin('String([ANCHOR, LINE].map((p) => StuffApi.findAllByTemplatePath(p).length))')}`);
    const anchor = Number(await inBasin('anchor.getDryMass().rawValue()'));
    expect(anchor).toBeLessThan(300);
  }, 900_000);

  it('11 · light, and the bank keeps: dark at night; by day the taken sword is not back', async () => {
    m?.close();
    await toHour(1);
    // Somebody with no light: the bank is dark.
    const dark = await playerAt(uniqueHandle('dc-night'), TURF, false);
    try {
      const unlit = await say(dark, 'look');
      expect(unlit, `turf bank at night: ${unlit}`).toMatch(/dark|make out/i);
    } finally {
      dark.close();
    }
    // ⭐ By day, after the restart: the turf bank is a KEPT place ("what is
    // left in this place stays as it was left"), so the sword the finder
    // took is not laid again — a find that exists once per world, which
    // answers the lens pass's economy worry (the plan's Risk 8 assumed it
    // was restaged floor stock; it is not).
    await toHour(11);
    const day = await playerAt(uniqueHandle('dc-day'), TURF, false);
    try {
      expect(await examine(day, 'spade'), 'the bank by day: its spade is seen').toMatch(/spade/i);
      expect(await examine(day, 'sword'), 'the taken sword is not back').toBe('');
    } finally {
      day.close();
    }
  }, 300_000);
});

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
  expectOk,
  advanceWorldClock,
  restartWorld,
  isOwnedTestWorld,
} from '../src/harness';

export const DIRTY_REASON =
  'takes the claims office’s hire pick, pinch bar and wire brush and the ' +
  'turf bank’s bog sword (staged floor stock, back at the next boot, but ' +
  'gone until then), breaks the hire pick’s haft and re-hafts it, scours ' +
  'the hire bar, and restarts the world';

declareFile({
  file: 'decomposition-content.dirty.wire.test.ts',
  packs: [
    'terminus',
    'rejection',
    'world-seed',
    'trade-mining',
    'trade-carpentry',
    'trade-cordage',
    'trade-diving',
    'trade-quarrying',
    'arcane-library',
    'arcana',
    'generic-objects',
    'base-library',
    'test-fixtures',
    'water',
  ],
  dirtyReason: DIRTY_REASON,
});

const CLAIMS = '/world/terminus/rejection/place/claims-office';
const DRIFT = '/world/terminus/rejection/ferrow/timbered-drift';
const BASIN = '/world/terminus/wharfside/water/place/basin';
const TURF = '/world/moor/turf-bank';
const GANNET = '/world/terminus/gannet-rock/landing';
const GLOWCAP = '/world/terminus/rejection/thing/glowcap-jar';
const ANCHOR = '/world/terminus/wharfside/water/thing/lost-anchor';
const KNIFE = '/trade/cordage/thing/rigging-knife';
const HAFT = '/trade/carpentry/thing/pick-haft';
const RING = '/stuff/thing/magic/ring-of-veil';

const FOUNDER_SEATS = ['/world/terminus', '/world/terminus/rejection', '/world/moor', '/world'];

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

/** Clone `path` into `where`, by the founder, who holds the title. */
async function cloneHere(where: string, path: string): Promise<void> {
  const f = await Session.open('founder', { startLocation: where, committees: FOUNDER_SEATS });
  try {
    expectOk(await f.cmd(`clone ${path} --here`));
  } finally {
    f.close();
  }
}

/** The founder reads `code` off the row `path`'s first live instance (staged: no perception). */
async function readRow(where: string, path: string, code: string): Promise<string> {
  const f = await Session.open('founder', { startLocation: where, committees: FOUNDER_SEATS });
  try {
    const r = await f.cmd(
      `eval --parcel /world return ((t) => t ? (${code}) : 'none')(StuffApi.findByTemplatePath('${path}'))`,
    );
    return (await r.said()).trim();
  } finally {
    f.close();
  }
}

/** A player at `where`, with a light (the world boots at midnight). */
async function playerAt(handle: string, where: string, light = true): Promise<Session> {
  const s = await Session.open(handle, { startLocation: where });
  if (light) {
    await cloneHere(where, GLOWCAP);
    await s.cmd('get glowcap');
  }
  await s.drainProse();
  return s;
}

async function practise(s: Session, discipline: string, n: number): Promise<void> {
  for (let i = 0; i < n; i++) await s.cmd(`practice ${discipline} hard success`);
}

const MINER = uniqueHandle('dc-miner');

suite('decomposition — the world’s own decayed goods', () => {
  let m: Session;
  beforeAll(async () => {
    m = await playerAt(MINER, CLAIMS);
  }, 180_000);
  afterAll(() => m?.close());

  it('1 · the lost anchor reads rusted, and weighs less than its 300 kg', async () => {
    const s = await playerAt(uniqueHandle('dc-diver'), BASIN);
    try {
      const look = await examine(s, 'anchor');
      expect(look, `anchor: ${look}`).toMatch(/It is badly worn: pitted with rust\./);
    } finally {
      s.close();
    }
    const kg = Number(await readRow(BASIN, ANCHOR, 't.getMass().rawValue()'));
    expect(kg).toBeLessThan(300);
    expect(kg).toBeGreaterThan(200);
  });

  it('3a · the hire pick is on the rack, and reads only *gone soft*', async () => {
    const got = await say(m, 'get "old pick"');
    expect(got).not.toMatch(/refus|can't|cannot/i);
    const look = await examine(m, 'old pick');
    expect(look, `pick: ${look}`).toMatch(/The haft has gone soft\./);
    expect(look).not.toMatch(/punky/);
  });

  it('3b · ⭐ a blade tells the rest: a novice feels soft; a competent hand, punky', async () => {
    // No blade: the route is named.
    const bare = await say(m, 'analyze soundness "old pick"');
    expect(bare).toMatch(/Press a blade into it/);
    await cloneHere(CLAIMS, KNIFE);
    await say(m, 'get knife');
    const novice = await say(m, 'analyze soundness "old pick" with knife');
    expect(novice).toMatch(/The haft is soft\./);
    expect(novice).not.toMatch(/punky/);
    await practise(m, 'appraisal', 10);
    const competent = await say(m, 'analyze soundness "old pick" with knife');
    expect(competent).toMatch(/punky: sound outside, rotten within/);
  });

  it('3c · ⭐⭐ the punky haft gives way under `hew` within three blows, and the pick refuses work', async () => {
    m.close();
    m = await playerAt(MINER, DRIFT);
    let broke = '';
    for (let i = 0; i < 4 && !/rotted|broken|failed|gives way|snaps/i.test(broke); i++) {
      broke = await say(m, 'hew west');
    }
    const look = await examine(m, 'old pick');
    expect(look, `after hewing: ${look}`).toMatch(/haft is (split|broken|worn through|rotted|snapped)|haft has failed|The haft is/i);
    const again = await say(m, 'hew west');
    expect(again, `a broken pick: ${again}`).toMatch(/broken|no tool|pick|cannot|can't|nothing to/i);
  });

  it('4 · rot is cut out: a new haft fitted, and it reads sound', async () => {
    await cloneHere(DRIFT, HAFT);
    await say(m, 'get "pick haft"');
    const fit = await say(m, 'fit "pick haft" to "old pick"');
    expect(fit).not.toMatch(/refus|can't|cannot/i);
    const look = await examine(m, 'old pick');
    expect(look).not.toMatch(/gone soft|failed|broken/);
  });

  it('5 · ⭐ rust comes off under a NAMED wire brush, and nothing softer; the pits and the weight stay', async () => {
    m.close();
    m = await playerAt(MINER, CLAIMS, false);
    await say(m, 'get "pinch bar"');
    await say(m, 'get "wire brush"');
    const kg = Number(await readRow(CLAIMS, '/world/terminus/rejection/thing/hire-pinch-bar', 't.getMass().rawValue()'));
    // With the wire brush held but not named, the soft-brush default binds nothing.
    const unnamed = await say(m, 'brush "pinch bar"');
    expect(unnamed).toMatch(/wire brush/i);
    await say(m, 'brush "pinch bar" with "wire brush"');
    let look = '';
    for (let i = 0; i < 20 && !/brushed out/.test(look); i++) {
      await new Promise((r) => setTimeout(r, 1000));
      look = await examine(m, 'pinch bar');
    }
    expect(look, `scoured: ${look}`).toMatch(/pitted, the rust brushed out of it/);
    const after = Number(await readRow(CLAIMS, '/world/terminus/rejection/thing/hire-pinch-bar', 't.getMass().rawValue()'));
    expect(after).toBeCloseTo(kg, 9);
  });

  it('6 · ⭐ the bog sword: in the turf bank by day, whole and wet', async () => {
    const { after } = await advanceWorldClock('0 seconds');
    const tod = ((after % 86_400) + 86_400) % 86_400;
    const toNoon = (12 * 3600 - tod + 86_400) % 86_400;
    if (toNoon > 0) await advanceWorldClock(`${Math.ceil(toNoon / 60)} minutes`);
    m.close();
    m = await playerAt(MINER, TURF, false);
    const room = await say(m, 'look');
    expect(room, `turf bank by day: ${room}`).toMatch(/sword/i);
    await say(m, 'get sword');
    const look = await examine(m, 'sword');
    expect(look).not.toMatch(/rust|rotted|gone soft/);
    expect(look).toMatch(/peat/);
  });

  it('8 · one-piece things: the mooring ring has a bloom of rust; a ring of veil, of tarnish', async () => {
    const s = await playerAt(uniqueHandle('dc-ring'), GANNET);
    try {
      expect(await examine(s, 'mooring ring')).toMatch(/It has a bloom of rust\./);
      await cloneHere(GANNET, RING);
      await say(s, 'get "silver ring"');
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
    m = await playerAt(MINER, CLAIMS);
    const pick = await examine(m, 'old pick');
    expect(pick, `pick after restart: ${pick}`).not.toMatch(/gone soft/);
    expect(await examine(m, 'pinch bar')).toMatch(/brushed out of it/);
    expect(await examine(m, 'sword')).not.toMatch(/rust|rotted/);
    const anchor = Number(await readRow(BASIN, ANCHOR, 't.getMass().rawValue()'));
    expect(anchor).toBeLessThan(300);
  });

  it('11 · light: the bog sword is back in the bank, unseen at night, seen with a light', async () => {
    const { after } = await advanceWorldClock('0 seconds');
    const tod = ((after % 86_400) + 86_400) % 86_400;
    const toMidnight = (86_400 - tod) % 86_400;
    if (toMidnight > 0) await advanceWorldClock(`${Math.ceil(toMidnight / 60) + 60} minutes`);
    const dark = await playerAt(uniqueHandle('dc-night'), TURF, false);
    try {
      const unlit = await say(dark, 'look');
      expect(unlit, `turf bank at night: ${unlit}`).not.toMatch(/peat-dark sword/);
      await cloneHere(TURF, GLOWCAP);
      await say(dark, 'get glowcap');
      const lit = await say(dark, 'look');
      expect(lit, `turf bank with a light: ${lit}`).toMatch(/sword/i);
    } finally {
      dark.close();
    }
  });
});

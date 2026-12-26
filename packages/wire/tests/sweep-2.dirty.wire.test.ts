/**
 * ⭐ **Sweep 2 — the foundation, the blocking drive** (the steps no shipped
 * drive asserts, by the requirements' own numbers). Every wave adds its own;
 * W6b's (9, 10, 30) and W6c's (6, 7, 8):
 *
 * - step 6 — sign out and back in on one boot, at once, carrying things (#158),
 *   and nothing is sent to a body that is gone (#64);
 * - step 7 — a line typed before the world has answered runs (#131);
 * - step 8 — a guest goes, and leaves nothing behind (#48);
 * - #373 — a place that will not stand never keeps a player out;
 * - step 9 — a group changes after a member signed out: nothing errors (#265);
 * - step 10 — a hand on shift signs out: off shift on return, the wage posted
 *   to the moment they left and not an hour more;
 * - step 10, the death — a hand dies on shift: the wage is paid to the death,
 *   once, however often the dead come back;
 * - step 30 — a teleport within your extent.
 *
 * People: the founder (who funds the testbed bank), P (the bank's officer, on
 * the testbed committee), B (its teller), C (nobody's member until step 9).
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2019 npx vitest run tests/sweep-2.dirty.wire.test.ts`.
 */

import { readFileSync } from 'fs';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  arrive,
  advanceWorldClock,
  BANK,
  TESTBED,
  BANK_BUSINESS,
  SERVER_URL,
} from '../src/harness';
import type { CommandResult } from '../src/harness';
import { WIRE_LOG } from '../src/runner/boot';

export const DIRTY_REASON =
  'appropriates fifty from the treasury to the testbed bank and pays two shifts from it, hires a teller, ' +
  'kills a character and moves the world clock';

declareFile({
  file: 'sweep-2.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'saxonberg'],
  dirtyReason: DIRTY_REASON,
});

let founder: Session;
let p: Session;
let b: Session;
let c: Session;
const bName = uniqueHandle('s2-b');
const cName = uniqueHandle('s2-c');
/** A ship's room, stood up only by the ship's own warren — alone, its zone refuses it. */
const CABIN = '/stuff/place/ship/smack/cabin';

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  return { r, text: squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`) };
}

/** What the house has paid out in wages, as its officer reads it. */
async function wagesPaid(): Promise<number> {
  const { r, text } = await say(p, 'house pnl');
  expectOk(r);
  const m = /wages?: \D*?(\d+(?:\.\d+)?)/i.exec(text);
  return m ? Number(m[1]) : 0;
}

/** What the server has logged since `from` that a teardown must never cause. */
function trouble(from: number): string[] {
  return readFileSync(WIRE_LOG, 'utf8')
    .slice(from)
    .split('\n')
    .filter((l) => /change listener threw|could not re-read groups|the leaving settle failed|did not settle/.test(l));
}
/** What the server has logged since `from` of a sign-in going wrong. */
function signInTrouble(from: number): string[] {
  return readFileSync(WIRE_LOG, 'utf8')
    .slice(from)
    .split('\n')
    .filter((l) => /\[inert\] onEnvelope|denied admitWhile|test-login failed|Error in handleUserConnect/.test(l));
}

/**
 * Open a socket on `cookie` and send `lines` the instant it opens, waiting for
 * nothing — no roster, no welcome. Resolves with the LAST line's own outcome
 * (it carries the token its dispatch echoes) and all the prose that came.
 */
async function typeAtOnce(cookie: string, lines: string[]): Promise<{ status: string; prose: string }> {
  const ws = new WebSocket(SERVER_URL().replace(/^http/, 'ws'), { headers: { cookie } });
  const bodies: string[] = [];
  try {
    const status = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`'${lines.at(-1)}' was never answered: ${squash(bodies.join(' '))}`)),
        60_000,
      );
      ws.on('error', reject);
      ws.on('open', () => {
        for (const [i, text] of lines.entries()) {
          ws.send(JSON.stringify({ type: 'command', payload: { text, ref: i === lines.length - 1 ? 'last' : 'other' } }));
        }
      });
      ws.on('message', (data) => {
        const f = JSON.parse(String(data)) as { type?: string; body?: string; ref?: string; outcome?: { status: string } };
        if (typeof f.body === 'string') bodies.push(f.body);
        if (f.type === 'dispatch-response' && f.ref === 'last') {
          clearTimeout(timer);
          resolve(f.outcome?.status ?? '?');
        }
      });
    });
    return { status, prose: squash(bodies.join(' ')) };
  } finally {
    ws.close(4000);
  }
}

const logEnd = (): number => readFileSync(WIRE_LOG, 'utf8').length;

describe('sweep 2 — the foundation, driven', () => {
  beforeAll(async () => {
    founder = await Session.open('founder', { startLocation: BANK, wizard: true, committees: [TESTBED] });
    p = await Session.open(uniqueHandle('s2-p'), { startLocation: BANK, committees: [TESTBED] });
    b = await Session.open(bName, { startLocation: BANK });
    c = await Session.open(cName, { startLocation: BANK });
    for (const x of [p, b, c]) await say(x, 'introduce');
    await arrive(b);
    expect((await say(b, 'bank open')).text).toMatch(/account/i);
    expectOk((await say(p, `house appoint me to officer at ${BANK_BUSINESS}`)).r);
    expectOk((await say(p, `house appoint ${bName} to teller at ${BANK_BUSINESS}`)).r);
    expectOk((await say(founder, `treasury appropriate 50 to ${BANK_BUSINESS}`)).r);
  });

  afterAll(async () => {
    for (const s of [founder, p, b, c]) s?.close();
  });

  it('step 6 [instant] — sign out and back in on one boot: they enter normally, with what they carried (#158)', async () => {
    const from = logEnd();
    // What they have on them, without how their body feels (a cold night shivers).
    const onThem = async (): Promise<string> => (await say(c, 'inventory')).text.replace(/^.*?(?=(?:Held|Ready|Packed|Worn):)/, '');
    const carried = await onThem();
    expect(carried).toMatch(/Worn:/);
    for (let i = 0; i < 3; i++) {
      await c.signOut();
      expect((await say(p, 'who')).text, 'they are gone').not.toContain(cName);
      c = await Session.open(cName);
      expect((await say(c, 'look')).text).toContain('testbed bank');
      expect(await onThem()).toBe(carried);
    }
    expect(signInTrouble(from)).toEqual([]);
  }, 180_000);

  it('step 7 [instant] — the first command, typed the moment you enter, runs (#131)', async () => {
    const { cookie, playerId } = c;
    await c.signOut();
    const player = await typeAtOnce(cookie, [`play ${playerId}`, 'look']);
    expect(player.status, player.prose).toBe('ok');
    expect(player.prose).toMatch(/Welcome back,/);
    c = await Session.open(cName);

    const door = await fetch(`${SERVER_URL()}/auth/guest`, { method: 'POST' });
    const guest = await typeAtOnce(
      door.headers.getSetCookie().map((x) => x.split(';')[0]).join('; '),
      ['look'],
    );
    expect(guest.status, guest.prose).toBe('ok');
    expect(guest.prose).toMatch(/Welcome, Guest/);
    expect(guest.prose).not.toMatch(/I don't understand|No active character/);
  }, 180_000);

  it('step 8 [instant] — a guest goes: nothing it wore is left behind, and it comes back dressed (#48)', async () => {
    const stays = await Session.guest();
    let goes = await Session.guest();
    const line = (t: string, head: string): string => new RegExp(`── ${head}: (.*?)(?= ── |$)`).exec(t)?.[1] ?? '';
    const before = (await say(stays, 'look')).text;
    const wornBy = async (g: Session): Promise<string> => /Worn: .*$/.exec((await say(g, 'inventory')).text)?.[0] ?? '';
    const worn = await wornBy(goes);
    const garments = (/Worn: (.*?)$/.exec(worn)?.[1] ?? '')
      .split(/,| and /)
      .map((g) => g.replace(/^\s*(?:a pair of|an?|the) /, '').replace(/[\s.]+$/, ''))
      .filter(Boolean);
    expect(garments.length, worn).toBeGreaterThan(1);
    const { cookie } = goes;
    await goes.signOut();
    const after = (await say(stays, 'look')).text;
    expect(line(after, 'Here'), 'the two stood together, and one is gone').not.toBe(line(before, 'Here'));
    expect(line(after, 'You also see')).toBe(line(before, 'You also see'));
    for (const g of garments) expect(after, `the ${g} on the floor`).not.toContain(g);
    goes = await Session.guest({ cookie });
    expect(await wornBy(goes)).toBe(worn);
    for (const s of [goes, stays]) await s.signOut();
  }, 180_000);

  it('#373 [staged] — a place that will not stand: they are in, told so, and its keeper has the fault', async () => {
    const lost = uniqueHandle('s2-lost');
    const s = await Session.open(lost, { startLocation: CABIN });
    expect(squash(s.arrival())).toContain(
      'Something is wrong with the cabin. Whoever keeps it has been told.',
    );
    expect((await say(s, 'look')).r.status).toBe('ok');
    // (`errors` answers on the diagnostic channel, beside the echo.)
    await say(founder, `errors ${CABIN}`);
    expect(founder.diagnostics()).toMatch(/joins a copy, never the row/);
    await s.signOut();
  }, 120_000);

  it('step 9 [instant] — a member signs out, then the group changes: nothing errors (#265)', async () => {
    expect((await say(p, 'group make tellers')).text).toMatch(/You made the group/);
    expect((await say(p, `group add tellers ${bName}`)).text.toLowerCase()).toContain('is now a member of tellers');
    // B's next session listens to the group; then B goes.
    await b.signOut();
    b = await Session.open(bName, { startLocation: BANK });
    expect((await say(b, 'group list')).text).toContain('/groups/tellers');
    await b.signOut();
    const from = logEnd();
    const added = await say(p, `group add tellers ${cName}`);
    expectOk(added.r);
    expect(added.text.toLowerCase(), added.text).toContain('is now a member of tellers');
    await new Promise((res) => setTimeout(res, 1_000));
    expect(trouble(from)).toEqual([]);
    b = await Session.open(bName, { startLocation: BANK });
  }, 120_000);

  it('step 10 [short] — a hand on shift signs out: off shift on return, paid to the moment they left', async () => {
    const from = logEnd();
    const before = await wagesPaid();
    const on = await say(b, 'clock on');
    expect(on.text, on.text).toContain('You clock on at the testbed bank.');
    await advanceWorldClock('2 hours');
    await b.signOut();
    const atLeaving = await wagesPaid();
    expect(atLeaving, `wages ${before} → ${atLeaving}`).toBeGreaterThan(before);
    // Five hours nobody stood there.
    await advanceWorldClock('5 hours');
    b = await Session.open(bName, { startLocation: BANK });
    const off = await say(b, 'clock off');
    expect(off.text, off.text).not.toContain('You clock off');
    expect(await wagesPaid(), 'the absence is not paid').toBe(atLeaving);
    expect(trouble(from)).toEqual([]);
  }, 420_000);

  it('step 10, the death [staged] — a hand dies on shift: paid to the death, once', async () => {
    const from = logEnd();
    const before = await wagesPaid();
    const on = await say(b, 'clock on');
    expect(on.text, on.text).toContain('You clock on at the testbed bank.');
    await advanceWorldClock('1 hour');
    const staged = await say(founder, `testharness body-dying ${bName} asphyxiation`);
    expect(staged.text, staged.text).toMatch(/is dying of/);
    await advanceWorldClock('1 hour');
    await new Promise((res) => setTimeout(res, 4_000));
    const atDeath = await wagesPaid();
    expect(atDeath, `wages ${before} → ${atDeath}`).toBeGreaterThan(before);
    // Dead, signed out and back twice: each return stands the record up.
    for (let i = 0; i < 2; i++) {
      await b.signOut();
      await advanceWorldClock('1 hour');
      b = await Session.open(bName, { startLocation: BANK });
      await say(b, 'look');
    }
    expect(await wagesPaid(), 'the time dead is not paid').toBe(atDeath);
    expect(trouble(from)).toEqual([]);
  }, 600_000);

  it('step 30 [instant] — a teleport within your extent works as shipped', async () => {
    await say(founder, 'goto /world/testbed/place/market', 1_500);
    const look = await say(founder, 'look');
    expect(look.text, look.text).toMatch(/market/i);
  }, 60_000);
});

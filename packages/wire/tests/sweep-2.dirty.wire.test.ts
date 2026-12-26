/**
 * ⭐ **Sweep 2 — the foundation, the blocking drive** (the steps no shipped
 * drive asserts, by the requirements' own numbers). Every wave adds its own;
 * W6b's (9, 10, 30), W6c's (6, 7, 8), W7's (1–5, 11, 31, 39 — who is
 * online) and W9's (12, 13, 21, 22, 24 — work and money; 14 and 23, which
 * want a house and a bank of the reference world, are `hiring.dirty`'s). 38 and 40 — back in your own place after a restart — are
 * `zone-instancing.dirty`'s: it is the drive with a house, a let room and a
 * ship to come back to:
 *
 * - steps 1–3, 5 — `who` across a drop, a return, a second window and a
 *   sign-out, what a watcher who asked to be told hears of each, and the
 *   order it lists people in;
 * - step 4 — a player in a circle is still online, and can walk out (#378);
 * - step 11 — ten online: `who` lists each once, at once;
 * - step 31 — `look` in a room with somebody broadcasting says so;
 * - step 22 — a payment and a purchase: each account moves by exactly that;
 * - step 12 — `job apply`: whoever appoints for it is told while they are on,
 *   and an application filed while they are away files the same;
 * - step 13 — `house appoint` of somebody online and somebody signed out;
 *   `house decline`;
 * - step 21 — a watch claimed off the board: whoever stands the post is found;
 * - step 24 — the stones take grain, and a thing a recipe says they take, and
 *   nothing else (the smithy's by-hand build is `crafting`'s);
 * - step 39 — after a restart, `who`, the active members, the balances, the
 *   jobs, the applications and the open gig read as before;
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
  PLAZA,
  SHOP,
  fundedAccount,
  SERVER_URL,
  restartWorld,
} from '../src/harness';
import type { CommandResult } from '../src/harness';
import { WIRE_LOG } from '../src/runner/boot';

export const DIRTY_REASON =
  'appropriates fifty from the treasury to the testbed bank and pays two shifts from it, hires a teller, ' +
  'kills a character, hires at the testbed chandlery, leaves a gig posted and ' +
  'moves the world clock';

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
/** A room with a wardrobe — the way into its author's circle. */
const DORM = '/stuff/place/room/bedroom';
/** A ship's room, stood up only by the ship's own warren — alone, its zone refuses it. */
const CABIN = '/stuff/place/ship/smack/cabin';

const MARKET = '/world/testbed/place/market';
const CHANDLERY = '/world/testbed/idea/chandlery';

/** Funded, for the money steps; and who they pay. */
let rich: Session;
let payee: Session;
const richName = uniqueHandle('s2-rich');
const payeeName = uniqueHandle('s2-payee');
/** Two people after the chandlery's work. */
let d: Session;
let e: Session;
const dName = uniqueHandle('s2-d');
const eName = uniqueHandle('s2-e');

const squash = (t: string): string =>
  plain(t).replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ').trim();

/** What an account holds, as its owner reads it at the counter. */
async function balance(s: Session): Promise<number> {
  const text = (await say(s, 'bank balance')).text;
  const m = /balance is (-?\d+(?:\.\d+)?)/i.exec(text);
  if (!m) throw new Error(`bank balance said ${JSON.stringify(text)}`);
  return Number(m[1]);
}

/** Apply through an ad, answering each question it asks in turn. Returns the application's number. */
async function applyFor(s: Session, ad: string, job: string, answers: readonly string[]): Promise<string> {
  const ads = (await say(s, 'job ads')).text;
  const n = new RegExp(`(\\d+)\\.? ${ad}`).exec(ads)?.[1];
  if (n === undefined) throw new Error(`no ad '${ad}' in: ${ads}`);
  await s.drainProse();
  s.clearCaptures();
  const pending = s.cmd(`job apply ${n} --for ${job}`);
  for (const answer of answers) {
    let prompt = await s.awaitPrompt(30_000);
    while (JSON.stringify(prompt).includes('prompt-dismissed')) prompt = await s.awaitPrompt(30_000);
    s.answerPrompt(prompt.promptId, answer);
  }
  const r = await pending;
  const text = squash(`${await r.said()} ${await s.listen(600).catch(() => '')}`);
  expectOk(r);
  const filed = /Your application (\d+) to the testbed chandlery is filed/.exec(text)?.[1];
  if (filed === undefined) throw new Error(`job apply said ${text}`);
  return filed;
}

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

/** How many times `who` lists `name` to `asker`. */
async function listed(asker: Session, name: string): Promise<number> {
  return (await say(asker, 'who')).text.split(name).length - 1;
}

/** Whether `who` lists `first` above `second` to `asker`, who must see both. */
async function above(asker: Session, first: string, second: string): Promise<boolean> {
  const text = (await say(asker, 'who')).text;
  expect(text, 'both are listed').toContain(first);
  expect(text, 'both are listed').toContain(second);
  return text.indexOf(first) < text.indexOf(second);
}

/** What `asker` hears next that names `name`. */
async function heardOf(asker: Session, name: string, act: () => Promise<unknown> | unknown): Promise<string> {
  await asker.drainProse();
  await act();
  // From the drain on: the line can land while the act is still finishing.
  const text = squash(await asker.listen(2_500, { sinceDrain: true }).catch(() => ''));
  return text.includes(name) ? text : '';
}

/** Until `check` passes, or ten seconds — a socket's close is heard a moment after it is asked. */
async function soon(check: () => Promise<boolean>): Promise<boolean> {
  for (let i = 0; i < 20; i++) {
    if (await check()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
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
    for (const s of [founder, p, b, c, rich, payee, d, e]) s?.close();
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
    const wornBy = async (g: Session): Promise<string> => /Worn: [^.]*/.exec((await say(g, 'inventory')).text)?.[0].trim() ?? '';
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

  it('steps 1, 2, 3, 5 [instant] — who, across a drop, a return, a second window and a sign-out', async () => {
    const name = uniqueHandle('s2-w');
    let w = await Session.open(name, { startLocation: BANK });
    await say(w, 'introduce');
    const laterName = uniqueHandle('s2-later');
    const later = await Session.open(laterName, { startLocation: BANK });
    await say(later, 'introduce');
    // P asks to be told of everybody's comings and goings.
    expectOk((await say(p, 'notify set everyone-else --login show --disconnect show')).r);
    expect(await listed(p, name)).toBe(1);
    expect(await listed(p, bName)).toBe(1);
    expect(await above(p, name, laterName), 'listed in the order they came').toBe(true);

    // 1 — the window closes: gone from who, still in the room.
    expect(await heardOf(p, name, () => w.drop())).toMatch(/disconnected/);
    expect(await soon(async () => (await listed(p, name)) === 0)).toBe(true);
    expect((await say(p, 'look')).text).toContain(name);
    // 2 — back: both listed, and the one line is the shipped return.
    const back = await heardOf(p, name, async () => {
      w = await Session.open(name);
    });
    expect(back).toMatch(/reconnected/);
    expect(back).not.toMatch(/entered the game|disconnected/);
    expect(await listed(p, name)).toBe(1);
    expect(await above(p, name, laterName), 'a drop and a return keep their place').toBe(true);

    // 3 — a second window: once, and nobody is told; either may close.
    let second!: Session;
    expect(await heardOf(p, name, async () => {
      second = await Session.open(name, { cookie: w.cookie });
    })).toBe('');
    expect(await listed(p, name)).toBe(1);
    expect(await heardOf(p, name, () => w.drop())).toBe('');
    expect(await listed(p, name)).toBe(1);
    expect((await say(second, 'look')).r.status).toBe('ok');

    // 5 — the sign-out: off the list at once, with its own line.
    expect(await heardOf(p, name, () => second.signOut())).toMatch(/left the game/);
    expect(await listed(p, name)).toBe(0);
    expect((await say(p, 'look')).text).not.toContain(name);
    await later.signOut();
    expectOk((await say(p, 'notify set everyone-else --login silent --disconnect silent')).r);
  }, 240_000);

  it('step 4 [staged] — a player in a circle is still online, acts in there, walks out, and is gone once they sign out in there', async () => {
    const name = uniqueHandle('s2-circle');
    // Home, where the wardrobe is. P never met them, so `who` is read by the id it prints.
    const s = await Session.open(name, { startLocation: DORM });
    const id = `@${s.playerId}`;
    const ok = async (line: string): Promise<string> => {
      const { r, text } = await say(s, line, 1_500);
      expect(r.status, `${line}: ${text}`).toBe('ok');
      return text;
    };
    try {
      const home = /Exits?:.*wardrobe/i;
      expect(await ok('look')).toMatch(home);
      expect(await listed(p, id)).toBe(1);
      await ok('go wardrobe');
      expect(await listed(p, id), 'in the circle').toBe(1);
      // A line typed in there runs, and the way out is a way out (#378).
      // ⚠ Not every verb: whatever opens a card (`look`, `who`, `map`, `help`)
      // still ends in an error — the plan's *Parked for the owner* has the list.
      for (const line of ['cockpit', 'say hello']) await ok(line);
      await ok('go out');
      expect(await ok('look'), 'home again').toMatch(home);
      expect(await listed(p, id), 'back out').toBe(1);
      await ok('go wardrobe');
    } finally {
      await s.signOut();
    }
    expect(await listed(p, id), 'signed out from the circle').toBe(0);
  }, 240_000);

  it('step 11 [staged] — ten online: who answers at once, each of them once', async () => {
    const crowd: Session[] = [];
    const names: string[] = [];
    try {
      for (let i = 0; i < 10; i++) {
        names.push(uniqueHandle(`s2-ten${i}`));
        crowd.push(await Session.open(names[i]!, { startLocation: BANK }));
        await say(crowd[i]!, 'introduce', 50);
      }
      const at = Date.now();
      const r = await p.cmd('who');
      const text = squash(await r.said());
      const took = Date.now() - at;
      for (const n of names) expect(text.split(n).length - 1, n).toBe(1);
      expect(took, `who took ${took} ms`).toBeLessThan(3_000);
    } finally {
      for (const s of crowd) s.close();
    }
  }, 400_000);

  it('step 31 [instant] — look, with somebody broadcasting in the room', async () => {
    const REACHES = 'A broadcast reaches this place.';
    // An earlier drive can have left the founder's own broadcast up.
    await say(founder, 'rodney off');
    expect((await say(p, 'look')).text).not.toContain(REACHES);
    const name = uniqueHandle('s2-host');
    let host = await Session.open(name, { startLocation: BANK, streamer: true });
    await say(host, 'introduce');
    expectOk((await say(host, 'rodney start in 5m')).r);
    const during = await say(p, 'look');
    expect(during.text).toContain(REACHES);
    expect(during.text).toContain(name);
    // The host's line drops: a stream with nobody on it reaches nobody.
    host.drop();
    expect(await soon(async () => !(await say(p, 'look')).text.includes(REACHES))).toBe(true);
    host = await Session.open(name);
    expect((await say(p, 'look')).text).toContain(REACHES);
    expectOk((await say(host, 'rodney off')).r);
    expect((await say(p, 'look')).text).not.toContain(REACHES);
    await host.signOut();
  }, 180_000);

  it('step 22 [instant] — a payment and a purchase: each account moves by exactly that', async () => {
    await fundedAccount(richName, 60, 'wire: sweep-2 money');
    rich = await Session.open(richName, { startLocation: BANK });
    payee = await Session.open(payeeName, { startLocation: BANK });
    for (const x of [rich, payee]) await say(x, 'introduce');
    expect((await say(payee, 'bank open')).text).toMatch(/account/i);
    expect(await balance(rich)).toBe(60);
    expect(await balance(payee)).toBe(0);

    const paid = await say(rich, `pay ${payeeName} 7`);
    expect(paid.text, paid.text).toMatch(/^You pay 7 zorkmids to /);
    expect(await balance(rich)).toBe(53);
    expect(await balance(payee)).toBe(7);

    rich.close();
    rich = await Session.open(richName, { startLocation: SHOP });
    const bought = await say(rich, 'buy rope');
    const price = Number(/for (\d+(?:\.\d+)?) zorkmids?/.exec(bought.text)?.[1] ?? NaN);
    expect(price, bought.text).toBeGreaterThan(0);
    rich.close();
    rich = await Session.open(richName, { startLocation: BANK });
    expect(await balance(rich), `a rope at ${price}`).toBe(53 - price);
    expect(await balance(payee)).toBe(7);
  }, 300_000);

  it('step 12 [instant] — job apply: whoever appoints is told while on; away, it files the same', async () => {
    const from = logEnd();
    d = await Session.open(dName, { startLocation: MARKET });
    e = await Session.open(eName, { startLocation: MARKET });
    for (const x of [d, e]) await say(x, 'introduce');
    await p.drainProse();
    const dApp = await applyFor(d, 'Shop hands', 'hand', ['I know rope.', '']);
    const told = squash(await p.listen(2_500, { sinceDrain: true }).catch(() => ''));
    expect(told, told).toMatch(new RegExp(`${dName} applied through Shop hands: hand`, 'i'));
    // Nobody else who is on hears it: B and C appoint nobody.
    expect(squash(await c.listen(500, { sinceDrain: true }).catch(() => ''))).not.toMatch(/applied through/);

    await p.signOut();
    const eApp = await applyFor(e, 'Shop hands', 'porter', ['I can lift.', '', 'yes']);
    expect(Number(eApp)).toBeGreaterThan(Number(dApp));
    p = await Session.open(p.handle, { startLocation: BANK, committees: [TESTBED] });
    const list = await say(p, 'house applications');
    expect(list.text, list.text).toMatch(new RegExp(dName, 'i'));
    expect(list.text, list.text).toMatch(new RegExp(eName, 'i'));
    // Fresh lines for both: an answered question leaves its dismissal in the old one's queue.
    for (const x of [d, e]) x.close();
    d = await Session.open(dName, { startLocation: MARKET });
    e = await Session.open(eName, { startLocation: MARKET });
    expect(trouble(from)).toEqual([]);
  }, 300_000);

  it('step 13 [instant] — house appoint, of somebody on and of somebody signed out; house decline', async () => {
    const at = async (name: string): Promise<string> => {
      const list = (await say(p, 'house applications')).text;
      return new RegExp(`(\\d+)\\.? ${name}`, 'i').exec(list)?.[1] ?? '';
    };
    const dNo = await at(dName);
    const eNo = await at(eName);
    expect(dNo, 'D is on the list').not.toBe('');
    expect(eNo, 'E is on the list').not.toBe('');
    p.close();
    p = await Session.open(p.handle, { startLocation: MARKET, committees: [TESTBED] });
    for (const x of [d, e]) await say(x, 'introduce');
    const hired = await say(p, `house appoint ${dName} to hand at ${CHANDLERY}`);
    expect(hired.text, hired.text).toMatch(new RegExp(`${dName} is now hand at the testbed chandlery`, 'i'));
    expect((await say(d, 'job')).text + (await say(d, 'job application')).text).toMatch(/hand at the testbed chandlery: appointed/i);

    await e.signOut();
    const away = await say(p, `house appoint ${eName} to porter at ${CHANDLERY}`);
    expect(away.r.status, 'nobody is hired behind their back').not.toBe('ok');
    const declined = await say(p, `house decline ${eNo} at chandlery --note "We have a porter."`);
    expectOk(declined.r);
    e = await Session.open(eName, { startLocation: MARKET });
    expect((await say(e, 'job application')).text).toMatch(/porter at the testbed chandlery: declined/i);
  }, 300_000);

  it('step 21 [short] — a watch claimed off the board: whoever stands the post is found, and paid', async () => {
    rich.close();
    rich = await Session.open(richName, { startLocation: PLAZA });
    const posted = await say(rich, 'job post watch here for 1 hours for 4');
    expectOk(posted.r);
    const gig = /Posted gig (\d+)/.exec(posted.text)?.[1] ?? '';
    expect(gig, posted.text).not.toBe('');
    d.close();
    d = await Session.open(dName, { startLocation: BANK });
    expect((await say(d, 'bank open')).text).toMatch(/account/i);
    const before = await balance(d);
    d.close();
    d = await Session.open(dName, { startLocation: PLAZA });
    expectOk((await say(d, `job claim ${gig}`)).r);
    const early = await say(d, `job complete ${gig}`);
    expect(early.r.status, 'nobody has stood it yet').not.toBe('ok');
    // The sweep looks every thirty real seconds and pays a look at most what
    // it could have seen: stand there across a few of them.
    let done = early;
    for (let i = 0; i < 12 && done.r.status !== 'ok'; i++) {
      await new Promise((res) => setTimeout(res, 32_000));
      await advanceWorldClock('20 minutes');
      done = await say(d, `job complete ${gig}`);
    }
    expect(done.r.status, done.text).toBe('ok');
    d.close();
    d = await Session.open(dName, { startLocation: BANK });
    expect(await balance(d)).toBe(before + 4);
  }, 900_000);

  it('step 24 [instant] — the stones take a thing because a recipe says so', async () => {
    await say(founder, `goto ${PLAZA}`, 1_500);
    expectOk((await say(founder, 'clone /trade/milling/thing/quern --here')).r);
    expectOk((await say(founder, 'clone /trade/quarrying/thing/ochre-clay --here')).r);
    const ground = await say(founder, 'mill ochre', 1_500);
    expect(ground.text, ground.text).not.toMatch(/not grain|will not take|nothing to mill/i);
    expect(ground.r.status, ground.text).toBe('ok');
    // Grain takes the stones' own way, by how much of it is wanted.
    expectOk((await say(founder, 'clone /trade/farming/thing/crop/wheat --here')).r);
    const flour = await say(founder, 'mill wheat 0.72', 1_500);
    expect(flour.r.status, flour.text).toBe('ok');
    // And what no recipe takes, they refuse.
    const cloth = await say(founder, 'mill shirt', 1_500);
    expect(cloth.r.status, cloth.text).not.toBe('ok');
  }, 180_000);

  it('step 30 [instant] — a teleport within your extent works as shipped', async () => {
    await say(founder, 'goto /world/testbed/place/market', 1_500);
    const look = await say(founder, 'look');
    expect(look.text, look.text).toMatch(/market/i);
  }, 60_000);

  it('step 39 [staged] — after a restart, who and the active members read as before it', async () => {
    const members = async (): Promise<string> => /active members: ([a-z-]+)/.exec((await say(founder, 'reserve')).text)?.[1] ?? '';
    for (const s of [b, c]) s.drop();
    expect(await soon(async () => (await listed(p, cName)) === 0)).toBe(true);
    c = await Session.open(cName);
    const who = async (): Promise<number[]> => [await listed(p, bName), await listed(p, cName)];
    // Money and work, as those they belong to read them (W9).
    rich.close();
    rich = await Session.open(richName, { startLocation: PLAZA });
    const gig = /Posted gig (\d+)/.exec((await say(rich, 'job post watch here for 5 hours for 2')).text)?.[1] ?? '';
    expect(gig).not.toBe('');
    const work = async (): Promise<Record<string, unknown>> => ({
      balances: [await balance(d), await balance(payee)],
      jobs: (await say(d, 'job application')).text,
      declined: (await say(e, 'job application')).text,
      roster: (await say(p, `house roster ${CHANDLERY}`)).text,
      gig: (await say(rich, 'job')).text.includes(`[${gig}]`),
    });
    const books = await work();
    const before = { who: await who(), members: await members() };
    expect(before.who, 'B is linkdead, C is on').toEqual([0, 1]);
    expect(before.members).not.toBe('');
    await restartWorld();
    founder = await Session.open('founder', { cookie: founder.cookie });
    p = await Session.open(p.handle, { cookie: p.cookie });
    c = await Session.open(cName, { cookie: c.cookie });
    d = await Session.open(dName, { cookie: d.cookie });
    e = await Session.open(eName, { cookie: e.cookie });
    rich = await Session.open(richName, { cookie: rich.cookie });
    payee = await Session.open(payeeName, { cookie: payee.cookie });
    await say(p, 'look');
    expect(await work()).toEqual(books);
    expect({ who: await who(), members: await members() }).toEqual(before);
    b = await Session.open(bName, { cookie: b.cookie });
    expect(await who()).toEqual([1, 1]);
  }, 1_800_000);
});

/**
 * ⭐ **Sweep 2 — the foundation, the blocking drive** (the steps no shipped
 * drive asserts, by the requirements' own numbers). Every wave adds its own;
 * W6b's (9, 10, 30), W6c's (6, 7, 8), W7's (1–5, 11, 31, 39 — who is
 * online) and W9's (12, 13, 21, 22, 24 — work and money; W10a's are 15, 16, 18, 19, 20 and 37, W10b's 33, 34 and 35, with 17 `court.dirty`'s; 14 and 23, which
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
 * - steps 15, 16 — a release posted from a publishing seat and refused without
 *   one; `committee show` is who is in the office's seats and signed in;
 * - step 33 — the chronicle of a house (the donation window is `blood-economy.dirty`’s);
 * - step 34 — a folder's children in the CMS and with `ls`; a wiki search;
 *   `recall` of a post, by whoever may read it and nobody else;
 * - step 35 — `mod queue` and `conduct log`: a report is open until answered;
 * - step 37 — an argument board with objections: the rail and the lens agree;
 * - step 18 — a house's roll is who has standing in it, as each award and
 *   reversal lands (the bill filed, seconded and signed is `floor.dirty`'s);
 * - step 39 — after a restart, `who`, the active members, the balances, the
 *   jobs, the applications and the open gig read as before;
 * - step 20 — the vote opened before that restart closes with nobody reading:
 *   it is weighed by the roll at its close (#319);
 * - step 19 — whoever it seated may do what its Speaker does at once, and nobody else;
 *   they close their account, and the seat is vacant and can be filled again;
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
 * - step 30 — a teleport within your extent;
 * - step 25 — a pet is not given the name of somebody online; step 26 — a crew
 *   mustered again; step 27 — a cursed reading names the same wrong kind twice;
 *   step 28 — a titled good used up takes its title with it; step 32 — a veil
 *   reaches whoever has the veiled one open; step 36 — a room's row is saved
 *   and the map and the route still find the room.
 *
 * People: the founder (who funds the testbed bank), P (the bank's officer, on
 * the testbed committee), B (its teller), C (nobody's member until step 9).
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2019 npx vitest run tests/sweep-2.dirty.wire.test.ts`.
 */

import { readFileSync } from 'fs';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  arrive,
  advanceWallClock,
  advanceWorldClock,
  BANK,
  TESTBED,
  BANK_BUSINESS,
  PLAZA,
  SHOP,
  fundedAccount,
  SERVER_URL,
  nourish,
  restartWorld,
  CAT,
  EXITS,
  hand,
  storedRows,
} from '../src/harness';
import type { CommandResult } from '../src/harness';
import { WIRE_LOG } from '../src/runner/boot';

export const DIRTY_REASON =
  'appropriates fifty from the treasury to the testbed bank and pays two shifts from it, hires a teller, ' +
  'kills a character, hires at the testbed chandlery, leaves a gig posted, posts a release, awards Make ' +
  'standing and reverses some of it, files three reports and a mute, seats a Speaker of the Labor House, shortens the floor’s windows and ' +
  'moves the world clock';

declareFile({
  file: 'sweep-2.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'furniture', 'nature', 'saxonberg', 'compact-law', 'arcana'],
  dirtyReason: DIRTY_REASON,
});

let founder: Session;
let p: Session;
let b: Session;
let c: Session;
const bName = uniqueHandle('s2-b');
const cName = uniqueHandle('s2-c');
/** A room with a wardrobe — the way into its author's circle. */
const DORM = '/goods/furniture/place/room/bedroom';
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
/** The Make awards step 18 lands, by whom — reversed after the close. */
const awards = { c: '', d: '' };
/** The report step 35 leaves open, read back after the restart. */
let openReport = 0;

/** The Prime Minister's office: a seat in it posts as it. */
const EXECUTIVE = '/compact/executive/organization/prime-minister';
/** The Ministry of Trade: its people are the committee of what it holds. */
const MINISTRY = '/compact/executive/organization/trade';
const HELD = '/trade/brewing';

/** What steps 27, 28 and 32 hand over. */
const WAND = '/system/arcana/thing/magic/wand-of-stonefist';
const RING = '/system/arcana/thing/magic/ring-of-veil';
const VEILING = '/system/arcana/thing/magic/potion-of-veiling';
const RATIONS = '/goods/cuisine/thing/larder/prunes';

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
/** Whose deaths the server has logged since `from`: this drive's people, by name. */
function diedSince(from: number): string[] {
  return readFileSync(WIRE_LOG, 'utf8')
    .slice(from)
    .split('\n')
    .filter((l) => l.startsWith('[death] ') && /^\[death\] (founder|wire-s2-)/.test(l));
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
    founder = await Session.open('founder', { startLocation: BANK, wizard: true, committees: [TESTBED], offices: ['prime-minister'] });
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
    // The last line of an entry, so it is read from the whole of it (`arrival()` stops at the first quiet).
    expect(squash(s.entered())).toContain(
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

  // Before step 10 moves the clock most of a day: milling is work, and a founder who has not drunk since faints at the stones.
  it('step 24 [instant] — the stones take a thing because a recipe says so', async () => {
    await say(founder, `goto ${PLAZA}`, 1_500);
    expectOk((await say(founder, 'clone /trade/milling/thing/quern --here')).r);
    expectOk((await say(founder, 'clone /trade/quarrying/thing/ochre-clay --here')).r);
    const ground = await say(founder, 'mill ochre', 1_500);
    expect(ground.text, ground.text).not.toMatch(/not grain|will not take|nothing to mill/i);
    expect(ground.r.status, ground.text).toBe('ok');
    // Grain takes the stones' own way, by how much of it is wanted.
    expectOk((await say(founder, 'clone /goods/cuisine/thing/crop/wheat --here')).r);
    const flour = await say(founder, 'mill wheat 0.72', 1_500);
    expect(flour.r.status, flour.text).toBe('ok');
    // And what no recipe takes, they refuse.
    const cloth = await say(founder, 'mill shirt', 1_500);
    expect(cloth.r.status, cloth.text).not.toBe('ok');
    await say(founder, `goto ${BANK}`, 1_500);
  }, 180_000);

  it('step 10 [short] — a hand on shift signs out: off shift on return, paid to the moment they left', async () => {
    // Eleven hours go by in this step and the next. Whoever has not eaten by then dies of it: the founder starved
    // in the next step.
    for (const x of [founder, p, c]) await nourish(x);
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
    for (const x of [founder, p, c]) await nourish(x);
    const from = logEnd();
    const before = await wagesPaid();
    // Whom B knows, living: the dead know them too (review, parked 15).
    const alive = (await say(b, 'who')).text;
    const known = [p, c].map((s) => s.handle).filter((name) => alive.includes(name));
    expect(known, alive).not.toEqual([]);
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
      const dead = (await say(b, 'who')).text;
      for (const name of known) expect(dead, `a shade knows ${name}`).toContain(name);
    }
    expect(await wagesPaid(), 'the time dead is not paid').toBe(atDeath);
    expect(trouble(from)).toEqual([]);
    // Nobody else died of the hours: said here, where it would happen, and not six steps on.
    expect(diedSince(from).filter((x) => !x.includes(bName))).toEqual([]);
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

    // 3, first — a second window before any return has been told: the one below comes
    // inside the relay's cadence cap, which would hide a line (the walk found one).
    let early!: Session;
    expect(await heardOf(p, name, async () => {
      early = await Session.open(name, { cookie: w.cookie });
    })).toBe('');
    expect(await listed(p, name)).toBe(1);
    expect(await heardOf(p, name, () => early.drop())).toBe('');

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
    // Step 10 moved the clock most of a day and this moves it again.
    await nourish(founder);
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

  it('step 30 [instant] — a teleport within your extent works as shipped', async () => {
    await nourish(founder);
    await say(founder, 'goto /world/testbed/place/market', 1_500);
    const look = await say(founder, 'look');
    expect(look.text, look.text).toMatch(/market/i);
  }, 60_000);

  it('step 25 [staged] — a pet does not take the name of somebody online; a free name it takes', async () => {
    // Steps 10 and 21 moved the clock most of a day; whoever acts from here on has eaten and drunk in it.
    for (const x of [founder, p, c]) await nourish(x);
    // The bond is staged (naming is the animal's to allow): a second cat, in the hall, that has followed P home.
    const made = await say(founder, `clone ${CAT} --here`);
    const cat = /\(([^)\s]+)\)/.exec(made.text.split('→')[1] ?? '')?.[1];
    expect(cat, made.text).toBeDefined();
    const bond = await say(
      founder,
      `eval --parcel ${TESTBED} ((c, me) => (c.handling = 0.7, c.adjustRegard(me, 100), c.rememberFollowed(me), 'bonded'))` +
        `(StuffApi.findById('${cat}'), StuffApi.findByIdentityPath('/platform/agent/Avatar/${p.playerId}')[0])`,
    );
    expect(bond.text, bond.text).toContain('bonded');
    const taken = await say(p, `name #${cat} ${bName}`);
    expect(taken.r.status, taken.text).not.toBe('ok');
    expect(taken.text, taken.text).toContain('Somebody already goes by that name.');
    const free = `Mouse${Date.now().toString(36).replace(/[^a-z]/g, '')}`;
    const named = await say(p, `name #${cat} ${free}`);
    expectOk(named.r);
    expect(named.text, named.text).toContain(`${free}.`);
    expect((await say(p, `look #${cat}`)).text).toContain(free);
  }, 120_000);

  it('step 26 [instant] — a crew stood down and mustered again lists who is in it', async () => {
    const crew = `Wardens${Date.now().toString(36)}`;
    expectOk((await say(p, `party form ${crew} --durable`)).r);
    expectOk((await say(p, `party invite ${cName}`)).r);
    expectOk((await say(c, 'party accept')).r);
    expectOk((await say(p, 'party standdown')).r);
    const back = await say(p, `party muster ${crew}`);
    expectOk(back.r);
    const show = await say(p, 'party show');
    expect(show.text, show.text).toContain(crew);
    expect(show.text, show.text).toContain('2 member(s)');
    expectOk((await say(p, 'party disband')).r);
  }, 120_000);

  it('step 27 [staged] — a cursed reading names a kind that exists and is not this one: the same one, twice', async () => {
    // Staged as a cursed wand of identify. ⚠ No scroll does it: `recite` never
    // asks what a scroll of identify is for, and spends it on nothing (on
    // master too; recorded in the plan for an issue).
    // Read by somebody with nothing else to do: a cursed wand is not let go of.
    const reader = await Session.open(uniqueHandle('s2-reader'), { startLocation: BANK });
    const thing = await hand(reader, RING);
    const wand = await hand(reader, WAND, { carriedSpellPath: '/system/arcana/idea/magic/Spell/identify', blessingBand: 'cursed' });
    const said: string[] = [];
    for (let i = 0; i < 2; i++) {
      const { text } = await say(reader, `zap #${wand} at #${thing}`, 3_000);
      const name = /The letters crawl, and you know it: (.+?)\.(?:\s|$)/.exec(text)?.[1];
      expect(name, text).toBeDefined();
      said.push(name!);
    }
    expect(said[0]).toBe(said[1]);
    expect(said[0], 'never its own kind, and a real one').not.toMatch(/veil|entirely harmless/i);
    reader.close();
  }, 120_000);

  it('step 28 [instant] — a titled good is used up, and its title goes with it', async () => {
    const mine = () => storedRows('chattel', { 'owner.templatePath': `/platform/agent/Avatar/${p.playerId}` }).map((x) => String(x.chattelId));
    const before = new Set(mine());
    const pack = await hand(p, RATIONS);
    expect(await soon(async () => mine().some((x) => !before.has(x))), 'the good is titled to who holds it').toBe(true);
    const title = mine().find((x) => !before.has(x))!;
    const eaten = await say(p, `eat #${pack}`);
    expect(eaten.text, eaten.text).toMatch(/You eat /);
    expect(await soon(async () => !mine().includes(title)), 'eaten: nobody holds it').toBe(true);
    expect(storedRows('chattel', { chattelId: title }), 'and no title to it stands').toEqual([]);
  }, 120_000);

  it('step 32 [staged] — somebody is veiled: whoever looks, and whoever has them open, reads the figure', async () => {
    // Somebody with nothing else to do: the veil outlasts the step, and whoever wears it is nobody's `house appoint`.
    // Step 13 left P at the market, where nobody introduces themselves to them; step 36 walks out of the bank.
    p.close();
    p = await Session.open(p.handle, { startLocation: BANK, committees: [TESTBED] });
    const veiled = uniqueHandle('s2-veiled');
    const v = await Session.open(veiled, { startLocation: BANK });
    await say(v, 'introduce');
    const id = String((await v.query('me', { fields: ['displayName'] }))[0]?.stuffId ?? '');
    expect((await say(p, `look #${id}`)).text).toContain(veiled);
    const sub = await p.subscribe(SUBSCRIPTION_SOURCES.mql, { query: `#${id}`, cardinality: 'one', fields: ['displayName', 'shortDescription'] });
    expect(sub.type, JSON.stringify(sub)).toBe('subscription-result');
    const flask = await hand(v, VEILING);
    await p.drainProse();
    p.clearCaptures();
    const drank = await say(v, `drink #${flask}`, 3_000);
    expect(drank.text, drank.text).toContain('The veil settles');
    // Pushed to whoever has them open, unasked …
    const pushed = await p.awaitEnvelope('subscription-delta', (e) => JSON.stringify(e).includes('veiled, indistinct figure'), 20_000);
    expect(JSON.stringify(pushed)).toContain(id);
    // … and read by whoever looks.
    const seen = await say(p, `look #${id}`);
    expect(seen.text, seen.text).toContain('veiled, indistinct figure');
    expect(seen.text, seen.text).not.toContain(veiled);
    v.close();
  }, 120_000);

  it('step 36 [staged] — a room’s row is saved: the map and the route still find the room', async () => {
    const headers = { cookie: founder.cookie };
    const { token } = (await (await fetch(`${SERVER_URL()}/api/cms/csrf`, { headers })).json()) as { token: string };
    const read = (await (
      await fetch(`${SERVER_URL()}/api/cms/read?backend=content&path=${encodeURIComponent(BANK)}`, { headers })
    ).json()) as { content?: string; body?: string; version?: string };
    // Known by walking it: out to the plaza, and the way back is asked for.
    expectOk((await say(p, `go ${EXITS.bank.plaza}`)).r);
    // The plan alone: the plaza's cat says things too.
    const route = async () => /The way to .* so any time given is a floor/.exec((await say(p, 'route to the testbed bank')).text)?.[0] ?? '';
    const map = async () => /You have a map of: testbed — \d+ places?/.exec((await say(p, 'map')).text)?.[0] ?? '';
    const before = { route: await route(), map: await map() };
    expect(before.route, before.route).toMatch(/The way to the testbed bank: west/);
    expect(before.map, before.map).toMatch(/testbed — \d+ places?/);
    const res = await fetch(`${SERVER_URL()}/api/cms/write`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
      body: JSON.stringify({ backend: 'content', path: BANK, body: read.content ?? read.body, version: read.version }),
    });
    expect(res.status, await res.clone().text()).toBe(200);
    expect({ route: await route(), map: await map() }).toEqual(before);
    const back = await say(p, `go ${EXITS.plaza.bank}`);
    expect(back.text, back.text).toContain('the testbed bank');
  }, 180_000);

  it('step 15 [instant] — press post with a publishing seat, and without one', async () => {
    // A hire is made to somebody's face: both stand in the bank.
    founder = await Session.open('founder', { startLocation: BANK });
    d.close();
    d = await Session.open(dName, { startLocation: BANK });
    await say(d, 'introduce');
    const post = (): Promise<{ r: CommandResult; text: string }> => say(d, `press post "Bridge open ${dName}" --as ${EXECUTIVE} --kind notice`);
    const refused = await post();
    expect(refused.r.status, refused.text).not.toBe('ok');
    expectOk((await say(founder, `house appoint ${dName} to communications-director at ${EXECUTIVE}`)).r);
    const posted = await post();
    expectOk(posted.r);
    expect(posted.text).toMatch(/Published/);
    expectOk((await say(founder, `house dismiss ${dName} at ${EXECUTIVE}`)).r);
    expect((await post()).r.status).not.toBe('ok');
  }, 180_000);

  it('step 16 [instant] — committee show is who is in the organization’s seats, signed in', async () => {
    expect(diedSince(0).filter((x) => x.startsWith('[death] founder')), 'a dead founder knows nobody (parked 15)').toEqual([]);
    const here = async (): Promise<string> => {
      const { r, text } = await say(p, `committee show ${HELD}`);
      expectOk(r);
      const m = /Members here now: (.*?) Channel:/.exec(text)?.[1];
      if (m === undefined) throw new Error(`committee show said ${text}`);
      return m;
    };
    expect(await here()).not.toContain(cName);
    expectOk((await say(founder, `house appoint ${cName} to clerk at ${MINISTRY}`)).r);
    const now = await here();
    expect(now.split(cName).length - 1, now).toBe(1);
    const seats = (await say(founder, `house roster ${MINISTRY}`)).text;
    expect(seats, seats).toContain(cName);
    // Signed out, they are not here; back, they are.
    c.close();
    expect(await soon(async () => !(await here()).includes(cName))).toBe(true);
    c = await Session.open(cName, { startLocation: BANK });
    expect(await here()).toContain(cName);
    expectOk((await say(founder, `house dismiss ${cName} at ${MINISTRY}`)).r);
    expect(await here()).not.toContain(cName);
  }, 180_000);

  // B is dead from step 10 on, and the dead make no subjects: D asks.
  it('step 37 [instant] — an argument board with objections: the lens counts them', async () => {
    // A new account's pace is automod's to teach, not this step's.
    for (const key of ['burst', 'perMinute']) expectOk((await say(founder, `testharness setting moderation.automod.newAccount.${key} 100`)).r);
    const at = `/home/${d.playerId}/subjects/s2-tolls`;
    expectOk((await say(d, `subject make ${at}`)).r);
    expectOk((await say(d, `forum on ${at} --ordered`)).r);
    const idIn = (text: string): string => {
      const id = /#([0-9a-f]{4,24})/.exec(text)?.[1];
      if (id === undefined) throw new Error(`no entry in: ${text}`);
      return id;
    };
    const claim = await say(d, `forum post ${at} "The bridge should be free"`);
    expectOk(claim.r);
    const root = idIn(claim.text);
    const records = async (): Promise<Array<Record<string, unknown>>> => {
      const answer = (await d.subscribe('/platform/idea/registry/ForumSubscriptionRegistry', { scope: { kind: 'subjects', id: '' } })) as {
        snapshot: { records: Array<Record<string, unknown>> };
      };
      return answer.snapshot.records;
    };
    const rail = async (): Promise<unknown> => (await records()).find((x) => x.path === at)?.openObjections;
    expect(await rail()).toBe(0);
    const objection = await say(d, `forum reply ${root} --con somebody has to mend it`);
    expectOk(objection.r);
    expectOk((await say(d, `forum reply ${root} --con and to light it`)).r);
    expect(await rail()).toBe(2);
    // An objection that is itself objected to no longer stands open.
    expectOk((await say(d, `forum reply ${idIn(objection.text)} --con the toll never paid for that`)).r);
    const board = (await d.subscribe('/platform/idea/registry/ForumSubscriptionRegistry', {
      scope: { kind: 'board', id: at, organizer: 'ordered' },
    })) as { snapshot: { records: Array<Record<string, unknown>> } };
    const open = board.snapshot.records.filter((x) => x.openObjection === true).length;
    expect(await rail(), JSON.stringify(board.snapshot.records)).toBe(open);
  }, 180_000);

  it('step 33 [instant] — the chronicle of a house (the donation window is `blood-economy.dirty`’s)', async () => {
    const house = await say(founder, 'chronicle the testbed chandlery');
    expectOk(house.r);
    expect(house.text, house.text).toMatch(/chandlery has lost nobody and answers for nothing/i);
  }, 120_000);

  it('step 34 [instant] — a folder lists its children, in the CMS and with ls; a wiki search works; recall finds a post, for whoever may read it', async () => {
    const home = `/home/${d.playerId}`;
    const board = `${home}/subjects/s2-tolls`;
    const tree = async (s: Session, path: string): Promise<{ status: number; entries: Array<{ path: string; kind: string }> }> => {
      const res = await fetch(`${SERVER_URL()}/api/cms/tree?backend=document&path=${encodeURIComponent(path)}`, { headers: { cookie: s.cookie } });
      return { status: res.status, entries: ((await res.json()) as { entries?: Array<{ path: string; kind: string }> }).entries ?? [] };
    };
    // One level each: the home names the folder, the folder names the board.
    expect((await tree(d, home)).entries).toContainEqual(expect.objectContaining({ path: `${home}/subjects`, kind: 'folder' }));
    expect((await tree(d, home)).entries.map((x) => x.path)).not.toContain(board);
    expect((await tree(d, `${home}/subjects`)).entries).toContainEqual(expect.objectContaining({ path: board, kind: 'leaf' }));
    expect((await say(d, 'ls ~/subjects')).text).toContain(board);
    // Another's home names nothing to a stranger.
    expect((await tree(c, `${home}/subjects`)).status).toBe(403);
    expect((await say(d, 'cd ~/subjects')).text).toContain(`You are in ${home}/subjects/.`);
    expect((await say(d, 'cd ~/no-such-folder')).text).toContain(`no folder at ${home}/no-such-folder`);
    await say(d, 'cd');
    // Part of a word: what the text index does not know, the fallback finds.
    const wiki = await say(d, 'recall --scope wiki ambre');
    expect(wiki.text, wiki.text).toMatch(/lambret/i);
    const mine = await say(d, 'recall --scope forums somebod mend');
    expect(mine.text, mine.text).toMatch(/somebody has to mend it/);
    // ⭐ The board is in D's home, and private: C is told of no such post, and no such board.
    const theirs = await say(c, 'recall --scope forums somebod mend');
    expect(theirs.text, theirs.text).not.toMatch(/has to mend it/);
    const rail = async (): Promise<string[]> =>
      ((await c.subscribe('/platform/idea/registry/ForumSubscriptionRegistry', { scope: { kind: 'subjects', id: '' } })) as {
        snapshot: { records: Array<{ path: string }> };
      }).snapshot.records.map((x) => x.path);
    expect(await rail()).not.toContain(board);
    // Opened, C reads both at once; shut again, neither.
    expectOk((await say(d, `title readers ${board} public`)).r);
    expect(await rail()).toContain(board);
    expect((await say(c, 'recall --scope forums somebod mend')).text).toMatch(/somebody has to mend it/);
    expectOk((await say(d, `title readers ${board} private`)).r);
    expect(await rail()).not.toContain(board);
    expect((await say(c, 'recall --scope forums somebod mend')).text).not.toMatch(/has to mend it/);
  }, 240_000);

  it('step 35 [instant] — the queue and the log: a report is in the queue until it is answered, and an act is in the log', async () => {
    const file = async (note: string): Promise<number> => {
      const { r, text } = await say(c, `conduct report ${dName} --rule 2 --note "${note}"`);
      expectOk(r);
      return Number(/Your report is filed \(entry (\d+)\)/.exec(text)?.[1] ?? NaN);
    };
    const queue = async (): Promise<number[]> => [...(await say(founder, 'mod queue')).text.matchAll(/#(\d+) · /g)].map((m) => Number(m[1]));
    const before = await queue();
    const [first, second, third] = [await file('the first'), await file('the second'), await file('the third')];
    // Newest first, over whatever was there.
    expect(await queue()).toEqual([third, second, first, ...before]);
    expectOk((await say(founder, `mod dismiss ${second}`)).r);
    expect(await queue()).toEqual([third, first, ...before]);
    const act = await say(founder, `mod mute --report ${third} --for 5m --rule 2`);
    expectOk(act.r);
    const muted = Number(/Entry (\d+)/i.exec(act.text)?.[1] ?? NaN);
    expect(await queue()).toEqual([first, ...before]);
    // The act is in the log; what was dismissed and what is open are not.
    const log = (await say(d, 'conduct log')).text;
    expect(log, log).toMatch(new RegExp(`#${muted} · [^#]*muted`));
    expect(log).not.toMatch(new RegExp(`#${first} · `));
    expect((await say(d, `conduct log --before ${muted}`)).text).not.toMatch(new RegExp(`#${muted} · `));
    expectOk((await say(founder, `mod mute --entry ${muted} --lift`)).r);
    openReport = first;
  }, 240_000);

  it('step 18 [staged] — a house’s roll is who has standing in it, as each award and reversal lands; the vote for its Speaker opens', async () => {
    for (const [key, seconds] of [
      ['conviction.buildPeriodSeconds', 3600],
      ['legislature.certifyWindowSeconds', 3600],
      ['legislature.speakerVoteSeconds', 82_800],
    ] as const) expectOk((await say(founder, `testharness setting ${key} ${seconds}`)).r); // law-set dials: `config` refuses them
    const members = async (): Promise<number> => Number(/Members: ([\d,]+)/.exec((await say(founder, 'chamber labor')).text)?.[1]?.replace(/,/g, ''));
    for (const x of [d, e, payee]) x?.close();
    d = await Session.open(dName, { startLocation: BANK });
    e = await Session.open(eName, { startLocation: BANK });
    payee = await Session.open(payeeName, { startLocation: BANK });
    const before = await members();
    const paid: ReadonlyArray<readonly [string, number]> = [[cName, 300], [dName, 400], [eName, 300], [payeeName, 500]];
    for (const [who, units] of paid) {
      const made = await say(founder, `standing award make ${who} ${units} kept the lamps lit`);
      expect(made.r.status, made.text).toBe('ok');
    }
    // A merit award is a promise until the week closes, and a promise puts nobody on a roll.
    expect(await members()).toBe(before);
    expectOk((await say(founder, 'testharness close-week', 1_500)).r);
    expect(await members()).toBe(before + 4);
    /** The number of the line that award became, off its holder's own ledger. */
    const lineOf = async (s: Session): Promise<string> => {
      const { text } = await say(s, 'standing --ledger');
      const line = /#(m-\d+) \d\d-\d\d merit award/.exec(text)?.[1];
      if (line === undefined) throw new Error(`the ledger said ${text}`);
      return line;
    };
    awards.c = await lineOf(c);
    awards.d = await lineOf(d);
    // One is reversed: off the roll at once.
    expectOk((await say(founder, `standing reverse ${await lineOf(payee)} s2-1 the wrong hand`)).r);
    expect(await members()).toBe(before + 3);

    expectOk((await say(d, 'election stand labor "The lamps stay lit."')).r);
    expectOk((await say(e, 'election stand labor "And the drains run."')).r);
    // Nobody holds the seat, so nobody may do what its Speaker does.
    expect((await say(d, 'chamber hold 1 "a word"')).text).toContain("Only the house's Speaker holds its count.");
    for (const s of [c, d, e]) expectOk((await say(s, 'election close labor')).r);
    await advanceWallClock('70 minutes');
    await say(c, 'election labor');
    await advanceWallClock('70 minutes');
    const open = await say(c, 'election labor');
    expect(open.text, open.text).toContain('The vote is open until');
    expectOk((await say(d, `election vote labor ${dName}`)).r);
    expectOk((await say(c, `election vote labor ${dName}`)).r);
    expectOk((await say(e, `election vote labor ${eName}`)).r);
  }, 600_000);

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
    expect((await say(founder, 'mod queue')).text, 'the open report is open still').toMatch(new RegExp(`#${openReport} · `));
    b = await Session.open(bName, { cookie: b.cookie });
    expect(await who()).toEqual([1, 1]);
  }, 1_800_000);

  it('steps 20, 19 [staged] — the vote closed while nobody read it: weighed by the roll at its close (#319), and whoever it seats is its Speaker', async () => {
    // The floor keeps real time, and the restart lost its wake: the window ends and nobody has read it.
    await advanceWallClock('1 day');
    // After the close, two of the three lose what they held.
    for (const line of [awards.c, awards.d]) expectOk((await say(founder, `standing reverse ${line} s2-2 after the close`)).r);
    const told = await say(c, 'election labor');
    expect(told.text, told.text).toMatch(new RegExp(`Speaker of the Labor House — ${dName}, seated`, 'i'));
    expect(told.text, told.text).toMatch(new RegExp(`Round 1: ${dName} 70% · ${eName} 30% of the weight cast`, 'i'));
    // ⭐ Step 19: the seat's authority is the new holder's at once, and nobody else's.
    expect((await say(e, 'chamber hold 1 "a word"')).text).toContain("Only the house's Speaker holds its count.");
    const speaker = await say(d, 'chamber hold 1 "a word"');
    expect(speaker.text, speaker.text).not.toContain("Only the house's Speaker");
    // Past the question of who may: there is no such count waiting.
    expect(speaker.r.status).not.toBe('ok');
    expect((await say(c, 'office')).text).toMatch(new RegExp(`speaker of the labor house[^.]*${dName}`, 'i'));

    // ⭐ The Speaker closes their account: the seat is vacant, and the house may elect again (review, parked 14).
    const closed = await fetch(`${SERVER_URL()}/auth/age`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: d.cookie },
      body: JSON.stringify({ under: true }),
    });
    expect(await closed.json()).toEqual({ closed: true });
    const empty = await say(c, 'chamber labor');
    expect(empty.text, empty.text).toMatch(/Speaker: vacant/i);
    const again = await say(c, 'election labor');
    expect(again.text, again.text).toMatch(/vacant\. Nominations open: nobody standing/i);
    expectOk((await say(e, 'election stand labor "The drains still run."')).r);
    expect((await say(c, 'election labor')).text).toContain(eName);
  }, 600_000);
});

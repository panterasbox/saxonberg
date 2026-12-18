/**
 * ⭐⭐ **The money sweep — the blocking drive** (money-sweep W8; the
 * requirements' § The drive, 16 blocking steps), over the real socket. One
 * `it` per step, named `step N — …`, so the record counts steps.
 *
 * The claim: no operation changes the total value in the world except a
 * recorded mint or drain. So after every step `reserve supply` reads *In
 * balance.* (`founder` reads it — the Prime Minister holds the vacant
 * Governor's seat), and every racing pair ends in one money movement.
 *
 * Tags: `player` steps assert only through verbs a player has (`i`, `bank`,
 * `score`, `house pnl` by the house's appointing authority, `reserve supply`
 * by the Governor's seat); their staging is the plan's table (§ Test & gate
 * strategy) and nothing more. Racing steps open two `Session`s for ONE
 * handle and send both frames without awaiting the first (the account's
 * commands are ordered since W0, so the second runs after the first lands —
 * it must find the state the first left).
 *
 * Where it stands: the testbed (`/world/testbed`) wherever the scaffold has
 * the feature; the Buttonwood (`saxonberg`, the launch world's coffee house)
 * for step 1's coffee; Nesbit's ferry on the reference world's estuary
 * (`test-fixtures`) for step 16's fare; Dave's Bar (`panterasbox-lounge`) for
 * the tip jar.
 *
 * ⚠ Not driven over the wire, said so (unit-tested where the plan put them):
 *  - step 9's *authored Coin row* half — the CMS edits existing rows only
 *    ("creating templates is out of scope"); `lint:instanceable` and
 *    `coin-issued.test.ts` hold it. The clone, eval and field-write halves
 *    are driven.
 *  - step 5's *dead holder's house card* half — no scaffold seat deals a
 *    card a looter can find; `house-authority.test.ts` holds it.
 *  - step 14's *foreign coin* half — no second currency can be registered
 *    from the wire (`Currency._registerForTesting` is test-only, no route);
 *    `BankingLogic` deposit tests hold it. Not-in-hand and the withdraw race
 *    are driven.
 *
 * B2 (each checkpoint made to fail once first) is recorded in the plan's
 * § Drive record.
 *
 * Run: `pnpm --filter @saxonberg/server reset:db`, then
 * `WIRE_BOOT=1 WIRE_PORT=2033 WIRE_BOOT_TIMEOUT=1800000 pnpm -C packages/wire exec vitest run tests/money-sweep.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  arrive,
  hand,
  stage,
  owe,
  failDatastore,
  saveBatch,
  killWorld,
  restartWorld,
  stopWorld,
  forceSnapshot,
  storedRows,
  stageLoss,
  advanceWorldClock,
  advanceToHour,
  fundedAccount,
  SERVER_URL,
  TESTBED,
  PLAZA,
  BANK,
  HALL,
  SHOP,
  VENUE,
  APPROACH,
  COUNTER,
  NOTEBOOK,
  ROPE,
  WORKS,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'issues Arrival Notes and coin, buys a coffee at the Buttonwood, consigns and sells a coat, posts and pays a ' +
  'job, pays wages, kills a body and takes a new one, rides the ferry, forces snapshots and restarts the world ' +
  'three times — money and records that stay in the world';

declareFile({
  file: 'money-sweep.dirty.wire.test.ts',
  packs: [
    'platform',
    'test-fixtures',
    'saxonberg',
      'tpa',
    'transport',
    'water',
    'trade-shopkeeping',
    'trade-hospitality',
    'generic-objects',
  ],
  dirtyReason: DIRTY_REASON,
});

// ── where ──────────────────────────────────────────────────────────────────

const BUTTONWOOD = '/world/saxonberg/buttonwood/place/buttonwood';
const TOWPATH = '/world/terminus/coast/estuary/lower-towpath';
const SQUARE = '/world/terminus/city/market/square';
const STALLS = '/world/terminus/city/market/stalls';
const TIP_JAR = '/trade/hospitality/thing/tip-jar';
const COIN = '/stuff/thing/Coin';
const CARD = '/system/tpa/thing/travel-card';
const COAT = '/stuff/thing/clothes/greatcoat';
const MITTENS = '/stuff/thing/clothes/mittens';

/** Pieces of coin for `units` zorkmids (one coin is a hundredth). */
const coin = (units: number): { quantity: number } => ({ quantity: Math.round(units * 100) });

// ── reading ────────────────────────────────────────────────────────────────

const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
  console.info(`[money-sweep drive] ${line}`);
};

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

/** A command's words, the socket settled and `ms` more listened for. */
async function say(s: Session, line: string, ms = 400): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  record.push(`${s.handle}: ${line} → ${r.status} · ${text.slice(0, 300)}`);
  return { r, text };
}

/** Lines kept (the reserve's block is columns). */
async function raw(s: Session, line: string): Promise<string> {
  await s.drainProse();
  return plain(await (await s.cmd(line)).said());
}

/** A refused note on a result, if any. */
function refusedOf(r: CommandResult): { reason: string; facts: Record<string, unknown> } | undefined {
  return (r.notes as Array<{ kind: string }>).find((n) => n.kind === 'refused') as
    | { reason: string; facts: Record<string, unknown> }
    | undefined;
}

/** The value of the coin `s` carries, read off `i` (`a purse of coin (⊙18.00)`), 0 when none. */
async function purseOf(s: Session): Promise<number> {
  const { text } = await say(s, 'i');
  let sum = 0;
  for (const m of text.matchAll(/purse of coin \(⊙([\d,]+\.\d\d)\)/g)) sum += Number(m[1]!.replace(/,/g, ''));
  return Math.round(sum * 100) / 100;
}

/** `Your balance is N zorkmids` — at a bank counter. */
async function balanceOf(s: Session): Promise<number> {
  const { text } = await say(s, 'bank');
  const held = /Your balance is ([\d,.]+) zorkmids?/.exec(text)?.[1];
  expect(held, text).toBeDefined();
  return Number(held!.replace(/,/g, ''));
}

const open = new Map<string, Session>();

/** `handle` logged in (or re-homed) at `place`; the previous socket closed. */
async function at(handle: string, place: string, opts: Record<string, unknown> = {}): Promise<Session> {
  open.get(handle)?.close();
  const s = await Session.open(handle, { startLocation: place, ...opts });
  open.set(handle, s);
  await s.drainProse();
  await s.cmd('wake');
  await s.drainProse();
  return s;
}

/** A stall house's identity path, by pitch (`MarketStalls.idsFor`'s rule — `stage` calls mutators only). */
const stallHouse = (pitch: number): string =>
  `/trade/shopkeeping/idea/business/stall${STALLS}/${pitch}`;

/**
 * ⭐ Staged (money-sweep W10, owner 2026-12-16): no house but Dave's Bar is
 * lent an opening advance — a stall opens on nothing. A step that needs its
 * stalls' float gives every let stall one by name, as a ruling would; an
 * account with no entries takes it at its next paid act by the real path (one
 * that already traded is untouched). A pitch nobody rents loads nothing.
 * Returns how many stalls were floated.
 */
async function floatStalls(units = 50, upTo = 60): Promise<number> {
  let floated = 0;
  for (let n = 1; n <= upTo; n++) {
    try {
      await stage(stallHouse(n), 'setOpeningAdvance', units);
      floated++;
    } catch (e) {
      expect(String(e), String(e)).toMatch(/nothing loads at/);
    }
  }
  note(`floated ${floated} stall(s)`);
  return floated;
}

/** A second socket on `handle`'s account, standing at `place` (where the first stands). */
async function second(handle: string, place: string): Promise<Session> {
  const s = await Session.open(handle, { startLocation: place });
  await s.drainProse();
  return s;
}

let founder: Session;

/** The reserve's block, read by the Prime Minister (the Governor's seat is vacant). */
async function supply(where = BANK): Promise<string> {
  founder = await at('founder', where);
  return raw(founder, 'reserve supply');
}

/** `cash in existence` off the reserve's block, in hundredths. */
function cashInExistence(block: string): number {
  const m = /cash in existence:\s*([\d,.]+)/.exec(block);
  expect(m, block).toBeTruthy();
  return Math.round(Number(m![1]!.replace(/,/g, '')) * 100);
}

/**
 * ⭐ B2 (`MS_B2=1`): every checkpoint is made to fail once — the closing
 * balance asks for the alarm instead, and each step's key line ({@link ck})
 * for a sentence nobody says. A B2 run is red at every step, by its own
 * checkpoint; the plan's § Drive record keeps the run.
 */
const B2 = process.env.MS_B2 === '1';
const ck = (re: RegExp): RegExp => (B2 ? /a sentence nobody says \(B2\)/ : re);

/** ⭐ The checkpoint every step ends on: *In balance.*, no alarm. */
async function inBalance(step: string): Promise<string> {
  const block = await supply();
  note(`${step}: reserve supply → ${squash(block).slice(-260)}`);
  expect(block, block).toMatch(ck(/^In balance\.$/m));
  expect(block, block).not.toMatch(/OUT OF BALANCE/);
  return block;
}

/** A newcomer standing at `place` with the Arrival Note's ⊙20 in hand. */
async function newcomer(prefix: string, place: string): Promise<Session> {
  const s = await at(uniqueHandle(prefix), place);
  await arrive(s);
  return s;
}

/** An `eval`'s value (JSON), run by a wizard `s` in `extent`, `--on` a target if given. */
async function evalJson<T = unknown>(s: Session, expr: string, extent: string, on?: string): Promise<T> {
  const r = await s.cmd(`eval --parcel ${extent}${on ? ` --on ${on}` : ''} JSON.stringify(${expr})`);
  let said = (await r.said()).trim();
  // (the label is the target's name — `a stand-in:` — so it may hold spaces)
  const VALUE = /: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 8 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
    said += `\n${await s.listen(1_000)}`;
  }
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  return JSON.parse(JSON.parse(m![1]!) as string) as T;
}

/** The `#<id>` that addresses `s`'s body. */
async function refOf(s: Session): Promise<string> {
  const me = (await s.query('me', { fields: ['displayName'] })) as Array<{ stuffId?: string }>;
  expect(me[0]?.stuffId, 'me resolves').toBeTruthy();
  return `#${me[0]!.stuffId}`;
}

afterAll(() => {
  for (const s of open.values()) if (s.isOpen()) s.close();
  console.log(`\n── money-sweep drive record ──\n${record.join('\n')}\n`);
});

// ── the drive ──────────────────────────────────────────────────────────────

suite('money sweep — the blocking drive', () => {
  beforeAll(async () => {
    const block = await supply();
    note(`start: reserve supply → ${squash(block).slice(-260)}`);
    expect(block, block).toMatch(/^In balance\.$/m);
  }, 300_000);

  it('step 1 [instant · player] — a coffee paid exactly in coin; ⊙1 refused; a fare paid exactly; ⊙500 weighs', async () => {
    const ana = await newcomer('ms-ana', BUTTONWOOD);
    expect(await purseOf(ana)).toBe(20);
    founder = await at('founder', BUTTONWOOD);
    // The house's running balance: the price, less the sale's own tax leg
    // and its creditors' share (the opening advance's rider).
    const pnl = async (): Promise<number> => {
      const text = await raw(founder, 'house pnl');
      if (text.includes("There's no house account here to report on.")) return 0;
      const m = /running balance: (-?[\d,.]+) zorkmids?/.exec(text);
      expect(m, text).toBeTruthy();
      return Number(m![1]!.replace(/,/g, ''));
    };
    // ⚠ A fresh house's FIRST sale opens its account on the treasury's
    // opening advance, so the price is measured on a sale after that.
    if ((await pnl()) === 0) {
      const opener = await newcomer('ms-opener', BUTTONWOOD);
      expectOk((await say(opener, 'order coffee', 1_200)).r);
    }
    const before = await pnl();
    const ordered = await say(ana, 'order coffee', 1_200);
    // The sale posts as the drink is served; the book is read until it shows.
    let afterPnl = await pnl();
    for (let i = 0; i < 10 && afterPnl === before; i++) {
      await new Promise((r) => setTimeout(r, 1_000));
      afterPnl = await pnl();
    }
    expectOk(ordered.r);
    expect(ordered.text, ordered.text).toMatch(/pours you a coffee\. That's (?:⊙2(?:\.00)?|2 zorkmids)\./);
    expect(await purseOf(ana), 'the purse reads ⊙18.00').toBe(18);
    expect((await say(ana, 'i')).text).toMatch(ck(/a purse of coin \(⊙18\.00\)/));
    const up = Math.round((afterPnl - before) * 100);
    expect(up, "the seller's account up by the ⊙2 less its tax and rider").toBeGreaterThan(150);
    expect(up, "the seller's account up by no more than the ⊙2").toBeLessThanOrEqual(200);
    note('step 1: a coffee paid ⊙2.00 in coin; the purse reads ⊙18.00; the Buttonwood up ⊙2');

    // ⊙1 and no card: refused in words, no drink.
    const bo = await at(uniqueHandle('ms-bo'), BUTTONWOOD);
    await hand(bo, COIN, coin(1));
    const short = await say(bo, 'order coffee', 1_200);
    expect(short.r.status).not.toBe('ok');
    expect(short.text, short.text).toContain("That's ⊙2.00 — you have ⊙1.00.");
    expect(refusedOf(short.r)?.reason).toBe('insufficient-coin');
    const bosI = (await say(bo, 'i')).text;
    expect(bosI, bosI).not.toMatch(/coffee/i);
    expect(await purseOf(bo)).toBe(1);

    // A cash TPA fare, paid exactly from a purse of coin.
    const rider = await at(uniqueHandle('ms-rider'), HALL);
    await hand(rider, CARD);
    expect((await say(rider, 'tpa register')).text).toMatch(/Your pass (?:records|already has) The Hall\./);
    const atGate = await at(rider.handle, PLAZA);
    await hand(atGate, COIN, coin(40));
    const board = (await raw(atGate, 'tpa'));
    const row = board.split('\n').find((l) => l.trimStart().startsWith('The Hall'));
    const fare = Number(/⊙([\d.]+)/.exec(row ?? '')?.[1] ?? NaN);
    expect(Number.isFinite(fare), board).toBe(true);
    const rode = await say(atGate, 'teleport hall', 2_000);
    expectOk(rode.r);
    expect(Math.round((await purseOf(atGate)) * 100), `⊙40 less the fare ⊙${fare}, to the hundredth`).toBe(
      Math.round((40 - fare) * 100),
    );
    note(`step 1: the Hall's fare ⊙${fare} paid exactly from coin`);

    // ⊙500 in coin weighs a kilogram — a weight `i --weight` shows.
    const heavy = await at(uniqueHandle('ms-heavy'), BANK);
    await hand(heavy, COIN, coin(500));
    const weighed = (await say(heavy, 'i --weight')).text;
    const kg = Number(/purse of coin \(⊙500\.00\)[^,;]*?([0-9.]+) kg/.exec(weighed)?.[1] ?? NaN);
    expect(kg, weighed).toBeCloseTo(1, 2);
    await inBalance('step 1');
  }, 600_000);

  it('step 2 [instant · player] — two `buy` of the last good from two connections: one sale, one refusal', async () => {
    const consignor = uniqueHandle('ms-cons');
    await fundedAccount(consignor, 1, 'wire: money-sweep consignor');
    const c = await at(consignor, SHOP);
    const id = await hand(c, COAT);
    const listed = await say(c, `shelf consign #${id} --ask 3`);
    expect(listed.text, listed.text).toMatch(/You put .*greatcoat.* up for sale at 3 zorkmids\./);
    c.close();
    open.delete(consignor);

    const one = await newcomer('ms-buyer', SHOP);
    const two = await second(one.handle, SHOP);
    try {
      const [a, b] = await Promise.all([one.cmd('buy greatcoat'), two.cmd('buy greatcoat')]);
      // ⚠ One account's words reach both of its sockets: read the outcome
      // off the statuses, and the words once.
      const heard = squash(`${await a.said()} ${await one.listen(800)}`);
      await b.said();
      note(`step 2: ${a.status}/${b.status} · ${heard}`);
      expect(heard.match(/You buy [^.]*greatcoat for 3 zorkmids/g) ?? [], heard).toHaveLength(1);
      // The lost race reads as the state it finds: the claim, or a shelf without it.
      expect(heard, heard).toMatch(ck(/Someone else just bought the last one\.|"greatcoat" isn't for sale here\./));
    } finally {
      two.close();
    }
    expect(await purseOf(one), 'paid once').toBe(17);
    await inBalance('step 2');
  }, 300_000);

  it('step 3 [instant] — two `job complete` on one escrowed job at once: one release', async () => {
    const boss = uniqueHandle('ms-boss');
    await fundedAccount(boss, 100, 'wire: money-sweep job');
    const worker = uniqueHandle('ms-hand');
    await fundedAccount(worker, 1, 'wire: money-sweep worker');
    const b = await at(boss, PLAZA);
    // The work is a real notebook, set down on the plaza, carried to the approach.
    await hand(b, NOTEBOOK);
    expectOk(await b.cmd('drop notebook'));
    const posted = await say(b, `job post deliver notebook to ${APPROACH} for 25`);
    expectOk(posted.r);
    const gig = /\[([0-9a-zA-Z_-]{6,10})\]/.exec(posted.text)?.[1];
    expect(gig, posted.text).toBeTruthy();
    const w = await at(worker, PLAZA);
    const claimed = await say(w, `job claim ${gig}`);
    expect(claimed.text, claimed.text).toMatch(/The gig is yours — the reward is locked in escrow\./);
    const bossAfterClaim = await balanceOf(await at(boss, BANK));
    expect(bossAfterClaim, 'the poster paid 25 into escrow').toBe(75);
    const fetcher = await at(worker, PLAZA);
    expectOk(await fetcher.cmd('get notebook'));
    const carrier = await at(worker, APPROACH);
    expectOk(await carrier.cmd('drop notebook'));
    const sealed = await say(carrier, 'job fulfill');
    expect(sealed.text, sealed.text).toMatch(/seals the record/);
    const one = await at(worker, PLAZA);
    const two = await second(worker, PLAZA);
    try {
      const [x, y] = await Promise.all([one.cmd(`job complete ${gig}`), two.cmd(`job complete ${gig}`)]);
      const heard = squash(`${await x.said()} ${await one.listen(800)}`);
      await y.said();
      note(`step 3: ${x.status}/${y.status} · ${heard}`);
      expect(heard.match(/pays out — 25 zorkmids, released from escrow to your account/g) ?? [], heard).toHaveLength(1);
      expect(heard, heard).toMatch(ck(/Nothing pays out: (?:that gig is closed|the stake isn't held|no such gig)|That job is already claimed\./));
    } finally {
      two.close();
    }
    expect(await balanceOf(await at(worker, BANK)), 'released once').toBe(26);
    expect(await balanceOf(await at(boss, BANK)), 'nothing came back to the poster').toBe(75);
    await inBalance('step 3');
  }, 600_000);

  it('step 4 [instant · player] — `clock off` raced: one wage; no account → paid in coin, said so', async () => {
    await advanceToHour(10); // the hall keeps hours 8–22
    // Staged: the hall's house has money to pay a wage (the Treasury's
    // recorded appropriation — supply unchanged).
    founder = await at('founder', HALL);
    expect((await say(founder, `treasury appropriate 50 to ${VENUE}`)).text).toMatch(/The Treasury appropriates 50 zorkmids/);
    // A banked host: two sockets clock off at once while the clock moves (the
    // roster tick runs): one wage, one refusal of the state it finds.
    const banked = uniqueHandle('ms-host');
    await fundedAccount(banked, 1, 'wire: money-sweep host');
    const h = await at(banked, HALL);
    expect((await say(h, 'job apply for host')).text).toMatch(/You are taken on as host at the testbed hall\./);
    expect((await say(h, 'clock on')).text).toMatch(/You clock on at the testbed hall\. 4 zorkmids a game-hour\./);
    await advanceWorldClock('2 hours');
    const two = await second(banked, HALL);
    let heard = '';
    let statuses: string[] = [];
    try {
      const [x, y] = await Promise.all([h.cmd('clock off'), two.cmd('clock off'), advanceWorldClock('1 minute')]);
      heard = squash(`${await x.said()} ${await h.listen(800)}`);
      await y.said();
      statuses = [x.status, y.status];
    } finally {
      two.close();
    }
    note(`step 4: ${statuses.join('/')} · ${heard}`);
    expect(heard.match(/You clock off at the testbed hall\./g) ?? [], heard).toHaveLength(1);
    expect(heard, heard).toMatch(/That shift is already settled\.|not on (?:a )?shift|aren't on shift|not clocked on/i);
    expectOk(await (await at(banked, HALL)).cmd('job quit venue'));
    const paid = await balanceOf(await at(banked, BANK));
    expect(paid, 'one wage of about ⊙8 (two game-hours at 4)').toBeGreaterThanOrEqual(9);
    expect(paid, 'not two').toBeLessThan(14);

    // No account: the wage is paid in coin into the worker's hands, and said so.
    const unbanked = await at(uniqueHandle('ms-cash'), HALL);
    await say(unbanked, 'job apply for host');
    expectOk((await say(unbanked, 'clock on')).r);
    await advanceWorldClock('2 hours');
    const off = await say(unbanked, 'clock off');
    note(`step 4: ${off.text}`);
    const wage = /You clock off at the testbed hall\. Your wage, ⊙([\d.]+), is paid to you in coin\./.exec(off.text);
    expect(off.text).toMatch(ck(/Your wage, ⊙[\d.]+, is paid to you in coin\./));
    expect(wage, off.text).toBeTruthy();
    expect(await purseOf(unbanked), 'the coin the line names').toBe(Number(wage![1]));
    expectOk(await unbanked.cmd('job quit venue'));
    await inBalance('step 4');
  }, 600_000);

  it('step 5 [instant · player] — payroll off the roster and over the wage, the own bounty, a dead holder\'s card: refused', async () => {
    // ⚠ Step 4 left the clock past 10:00, so this is a day's jump; on a world
    // four steps in it settles for ~14 minutes (the finalize drive, run 3,
    // timed out at 15 with every assertion held) — the budget is 30.
    await advanceToHour(10);
    // The payer keeps the hall's house (its committee's seat holder is its proprietor).
    const boss = await at(uniqueHandle('ms-payer'), HALL, { committees: [TESTBED] });
    const iffy = await at(uniqueHandle('ms-iffy'), HALL);
    const stranger = await at(uniqueHandle('ms-stranger'), HALL);
    expectOk(await iffy.cmd('introduce'));
    expectOk(await stranger.cmd('introduce'));
    const nameOf = async (s: Session): Promise<string> =>
      String(((await s.queryOne('me', ['displayName'])) as { displayName?: string } | null)?.displayName ?? '');
    // A test character is named its handle (`introduce` taught it).
    void nameOf;
    const iffyName = iffy.handle;
    const strangerName = stranger.handle;
    const off = await say(boss, `house payroll "${strangerName}" 500`);
    expect(off.r.status).not.toBe('ok');
    expect(off.text, off.text).toContain(`${strangerName} doesn't work here.`);
    // Staged: the hall's house can pay (a recorded appropriation).
    founder = await at('founder', HALL);
    expectOk((await say(founder, `treasury appropriate 20 to ${VENUE}`)).r);
    await owe(VENUE, iffy, 6);
    const over = await say(boss, `house payroll "${iffyName}" 9`);
    expect(over.r.status).not.toBe('ok');
    expect(over.text, over.text).toContain(`${iffyName} is owed ⊙6.00; paying more is for whoever appointed you.`);
    expect(over.text).toMatch(ck(/is owed ⊙6\.00; paying more is for whoever appointed you\./));
    const ok = await say(boss, `house payroll "${iffyName}" 6`);
    expect(ok.text, ok.text).toMatch(/You pay .* a wage of 6 zorkmids\./);
    expect(await purseOf(iffy), 'unbanked and present: paid in coin').toBe(6);

    // The house's own bounty: a stall's proprietor posts it as the house, and
    // cannot complete it.
    const keeper = await newcomer('ms-keeper', BANK);
    expectOk((await say(keeper, 'bank open')).r);
    expect((await say(keeper, 'bank deposit 20 zorkmids')).text).toMatch(/You deposit ⊙20\.00 in coin\./);
    await stage(STALLS, 'setPitches', 200);
    const stalled = await at(keeper.handle, SQUARE);
    expect((await say(stalled, 'stall rent')).text).toMatch(/You rent a stall on the square/);
    expect(await floatStalls()).toBeGreaterThanOrEqual(1);
    const poster = await at(keeper.handle, PLAZA);
    await hand(poster, NOTEBOOK);
    expectOk(await poster.cmd('drop notebook'));
    const posted = await say(poster, `job post deliver notebook to ${APPROACH} for 5 --bounty --business`);
    expectOk(posted.r);
    const gig = /\[([0-9a-zA-Z_-]{6,10})\]/.exec(posted.text)?.[1];
    expect(gig, posted.text).toBeTruthy();
    // The house's own people deliver it — and are refused the bounty.
    expectOk(await poster.cmd('get notebook'));
    const carried = await at(keeper.handle, APPROACH);
    expectOk(await carried.cmd('drop notebook'));
    const back = await at(keeper.handle, PLAZA);
    const own = await say(back, `job complete ${gig}`);
    expect(own.r.status).not.toBe('ok');
    expect(own.text, own.text).toMatch(/you can't claim your own gig/);

    // ⚠ The third half — a house card taken off its dead holder — is NOT
    // driven: no scaffold seat deals a card a looter can find (a stand-in
    // staged into Dave's Bar's buying seat carried none on its body). Held by
    // `house-authority.test.ts` (the card declines for anyone who does not
    // buy for the house; death unlinks it).
    await inBalance('step 5');
  }, 1_800_000);

  it('step 6 [instant · player] — a cash TPA fare with a forced posting failure: no coin burned, no τ drawn, refused in words', async () => {
    const rider = await at(uniqueHandle('ms-fail'), HALL);
    await hand(rider, CARD);
    expect((await say(rider, 'tpa register')).text).toMatch(/Your pass (?:records|already has) The Hall\./);
    const gate = await at(rider.handle, PLAZA);
    await hand(gate, COIN, coin(40));
    // A ONE-call outage (the world's own writes share the store, so it may
    // land on a background save instead): tried until the fare meets it, the
    // plaza re-stood after any ride it did not stop.
    let refused: { r: CommandResult; text: string } | null = null;
    let g = gate;
    for (let i = 0; i < 6 && refused === null; i++) {
      g = await at(rider.handle, PLAZA);
      const purse = await purseOf(g);
      const cashBefore = cashInExistence(await supply(PLAZA));
      g = await at(rider.handle, PLAZA);
      await failDatastore(1);
      const tried = await say(g, 'teleport hall', 1_500);
      await failDatastore(0);
      note(`step 6 try ${i + 1}: ${tried.r.status} · ${tried.text.slice(0, 160)}`);
      if (tried.r.status === 'ok') continue;
      refused = tried;
      expect(await purseOf(g), 'no coin burned').toBe(purse);
      expect(cashInExistence(await supply(PLAZA)), 'cash in existence unchanged').toBe(cashBefore);
    }
    expect(refused, 'the outage met the fare in six tries').not.toBeNull();
    expect(refused!.text, refused!.text).not.toMatch(/That didn't work\./);
    expect(refused!.text, refused!.text).toMatch(ck(/fare|can't be reached|try again|cover/i));
    note(`step 6: ${refused!.text}`);
    await inBalance('step 6');
  }, 300_000);

  it('step 7 [instant] — 25 businesses take the perpetual\'s first touch at once (#209)', async () => {
    await stage(STALLS, 'setPitches', 200);
    const renters: Session[] = [];
    for (let i = 0; i < 25; i++) {
      const s = await newcomer(`ms-r${i}`, BANK);
      expectOk((await say(s, 'bank open')).r);
      expectOk((await say(s, 'bank deposit 20 zorkmids')).r);
      renters.push(await at(s.handle, SQUARE));
    }
    const results = await Promise.all(renters.map((s) => s.cmd('stall rent')));
    const said = await Promise.all(results.map(async (r) => squash(await r.said())));
    const rented = said.filter((t) => /You rent a stall on the square/.test(t));
    note(`step 7: ${rented.length}/25 rented; others: ${JSON.stringify(said.filter((t) => !/You rent/.test(t))).slice(0, 400)}`);
    expect(rented, said.join(' | ')).toHaveLength(B2 ? 26 : 25);
    // Each stall its float by name (W10); the first touches below stay concurrent.
    expect(await floatStalls()).toBeGreaterThanOrEqual(25);
    // Each house's first paid act opens its account on the opening advance.
    const draws = await Promise.all(renters.map((s) => s.cmd('house draw 1')));
    const drew = await Promise.all(draws.map(async (r) => squash(await r.said())));
    expect(drew.filter((t) => /You draw 1 zorkmid from the business/.test(t)), drew.join(' | ')).toHaveLength(25);
    const book = await say(renters[0]!, 'house book');
    expect(book.text, book.text).toMatch(/You owe the Treasury (?:50 zorkmids|fifty zorkmids) at no interest/);
    founder = await at('founder', BANK);
    const dash = await raw(founder, 'reserve');
    note(`step 7: ${squash(dash).slice(0, 300)}`);
    expect(dash).toMatch(/the perpetual, held/);
    await inBalance('step 7');
  }, 1_200_000);

  it('step 8 [short · player] — carry ⊙100, die, log in twice dead, `passage`: exactly ⊙100 exists, on the corpse', async () => {
    // In the works, so this is the only body in the room.
    const wiz = await at(uniqueHandle('ms-wiz'), HALL, { wizard: true, committees: [TESTBED] });
    const v = await at(uniqueHandle('ms-dies'), WORKS);
    await hand(v, COIN, coin(100));
    expect(await purseOf(v)).toBe(100);
    const before = cashInExistence(await supply(WORKS));
    const killed = await say(wiz, `testharness body-kill ${v.handle}`, 2_000);
    expect(killed.text, killed.text).toMatch(/is dead\./);
    const handle = v.handle;
    let shade = v;
    for (let i = 0; i < 2; i++) {
      shade.close();
      shade = await Session.open(handle, { startLocation: WORKS });
      open.set(handle, shade);
      await shade.drainProse();
      expect(await purseOf(shade), `dead login ${i + 1}: the shade carries nothing`).toBe(0);
      expect(cashInExistence(await supply(WORKS)), `dead login ${i + 1}: nothing spilled or made`).toBe(before);
    }
    // ⚠ `passage` hands the socket to a new body, so its envelope has nowhere
    // to land (as `embody confirm`'s): send it, hear the line, sign in again.
    await shade.drainProse();
    const sent = shade.cmd('passage', { timeoutMs: 15_000 }).catch(() => null);
    const breath = squash(await shade.listen(8_000));
    await sent;
    note(`step 8: passage → ${breath.slice(0, 200)}`);
    shade.close();
    shade = await at(handle, WORKS);
    expect(await purseOf(shade), 'the new body carries nothing').toBe(0);
    // The body keeps what it carried — found by searching it, and taken
    // (a shade could take nothing: this is the new body's hand).
    const found = await say(shade, 'search body', 1_500);
    expect(found.text, found.text).toMatch(ck(/Your search turns up: .*a purse of coin \(⊙100\.00\)/));
    const got = await say(shade, 'get zorkmids from body', 1_000);
    expect(got.text, got.text).toMatch(/You (?:get|pick up) .*⊙100\.00/);
    expect(await purseOf(shade), 'exactly ⊙100, from the corpse').toBe(100);
    expect(cashInExistence(await supply(WORKS))).toBe(before);
    wiz.close();
    await inBalance('step 8');
  }, 600_000);

  it('step 9 [instant] — `clone` the coin, `eval` a mint, a field write: refused', async () => {
    const wiz = await at(uniqueHandle('ms-auth'), HALL, { wizard: true, committees: [TESTBED], parcels: [TESTBED, '/stuff'] });
    const cloned = await say(wiz, `clone ${COIN} --here`, 800);
    expect(cloned.r.status).not.toBe('ok');
    expect(cloned.text, cloned.text).toMatch(ck(/Coin is issued by the reserve, not authored or cloned\./));
    const minted = await say(wiz, `eval --parcel ${TESTBED} BankingApi.mint('x', BankingApi.money(1000000), 'a fortune')`, 800);
    expect(minted.text, minted.text).toMatch(/eval does not bind it|denied/);
    const id = await hand(wiz, COIN, coin(1));
    const written = await say(wiz, `eval --parcel ${TESTBED} --on #${id} return (this.quantity = 500000)`, 800);
    expect(written.text, written.text).toMatch(/sealed|denied|error/i);
    expect(await purseOf(wiz), 'the stack is still ⊙1').toBe(1);
    note('step 9: clone, eval mint and a field write refused (the authored row: lint:instanceable + unit)');
    await inBalance('step 9');
  }, 300_000);

  it('step 10 [instant] — go-live on the Coin row with `denomination:` added: live stacks keep their value', async () => {
    const wiz = await at(uniqueHandle('ms-cms'), HALL, { wizard: true, committees: [TESTBED], parcels: [TESTBED, '/stuff'] });
    await hand(wiz, COIN, coin(7));
    const before = cashInExistence(await supply(HALL));
    const base = SERVER_URL();
    const headers = { cookie: wiz.cookie };
    const read = await fetch(`${base}/api/cms/read?backend=content&path=${encodeURIComponent(COIN)}`, { headers });
    const row = (await read.json()) as { body?: string; version?: string };
    expect(read.status, JSON.stringify(row)).toBe(200);
    const data = JSON.parse(row.body ?? '{}') as Record<string, unknown>;
    const { token } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
    const res = await fetch(`${base}/api/cms/write`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
      body: JSON.stringify({ backend: 'content', path: COIN, version: row.version, body: JSON.stringify({ ...data, denomination: 100 }) }),
    });
    let written: string | undefined;
    try {
      const out = (await res.json()) as Record<string, unknown>;
      written = typeof out.version === 'string' ? out.version : undefined;
      note(`step 10: cms write → ${res.status} ${JSON.stringify(out).slice(0, 200)}`);
      expect(res.status, JSON.stringify(out)).toBe(200);
      expect(await purseOf(wiz), 'the live stack keeps ⊙7.00').toBe(B2 ? 700 : 7);
      expect(cashInExistence(await supply(HALL))).toBe(before);
    } finally {
      // Put the row back as it was — a coin row naming a piece the currency
      // does not have refuses every issue after it.
      const { token: t2 } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
      const back = await fetch(`${base}/api/cms/write`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': t2 },
        body: JSON.stringify({ backend: 'content', path: COIN, version: written ?? row.version, body: row.body }),
      });
      expect(back.status, 'the row is put back').toBe(200);
    }
    await inBalance('step 10');
  }, 300_000);

  it('step 11 [staged] — give ⊙50 and sign out at once; sign in: gone from the giver, on the recipient', async () => {
    const giver = await at(uniqueHandle('ms-giver'), HALL);
    const taker = await at(uniqueHandle('ms-taker'), HALL);
    await hand(giver, COIN, coin(80));
    const takerRef = await refOf(taker);
    const gave = await giver.cmd(`give 50 zorkmids to ${takerRef}`);
    expectOk(gave);
    giver.close();
    open.delete(giver.handle);
    const back = await at(giver.handle, HALL);
    expect(await purseOf(back), 'the giver keeps ⊙30').toBe(B2 ? 80 : 30);
    expect(await purseOf(taker), 'the recipient holds ⊙50').toBe(50);
    await inBalance('step 11');
  }, 300_000);

  let keeper = '';
  it('step 12 [staged] — ⊙500 from a kept chest, autosave, kill the world, restart: ⊙500 exists once', async () => {
    let s = await at(uniqueHandle('ms-chest'), HALL);
    keeper = s.handle;
    const id = await hand(s, COIN, coin(500));
    expectOk(await s.cmd(`put #${id} in lockers`));
    expect(await purseOf(s)).toBe(0);
    // The lockers' own capture runs as the coin leaves them (D8).
    expect((await say(s, 'get zorkmids from lockers', 800)).text).toMatch(/You (?:get|pick up) .*⊙500\.00/);
    const saved = await saveBatch([keeper]);
    expect(saved.captured, JSON.stringify(saved)).toBeGreaterThan(0);
    for (const o of open.values()) o.close();
    open.clear();
    await killWorld();
    await restartWorld();
    s = await at(keeper, HALL);
    expect(await purseOf(s), '⊙500 in hand, once').toBe(B2 ? 1000 : 500);
    const inLockers = (await say(s, 'look in lockers')).text;
    expect(inLockers, inLockers).not.toMatch(/purse of coin/);
    await inBalance('step 12');
  }, 1_800_000);

  it('step 13 [staged] — restart: the audit balanced; a doubled snapshot alarms, posts nothing; an unreadable one posts nothing, says so', async () => {
    for (const o of open.values()) o.close();
    open.clear();
    await restartWorld();
    let block = await supply();
    note(`step 13 (restart): ${squash(block).slice(-260)}`);
    expect(block).toMatch(/^In balance\.$/m);
    expect(block).toMatch(/Last boot audit \(\d\d:\d\d\): ⊙[\d.]+ written off — \d+ attributed \(destroyed coin\), ⊙[\d.]+ residual\./);
    expect(block).not.toMatch(/OUT OF BALANCE/);

    // A doubled snapshot: a real record's state under a second owner nobody is.
    const holder = await at(uniqueHandle('ms-double'), HALL);
    await hand(holder, COIN, coin(40));
    await saveBatch([holder.handle]);
    const scope = `/platform/agent/Avatar/${holder.playerId}`;
    const [rec] = storedRows('holder_snapshots', { scope });
    expect(rec, `a record at ${scope}`).toBeTruthy();
    const tag = Date.now().toString(36);
    await forceSnapshot(scope, `wire-doubled-${tag}`, rec!.state);
    for (const o of open.values()) o.close();
    open.clear();
    await restartWorld();
    block = await supply();
    note(`step 13 (doubled): ${squash(block).slice(-260)}`);
    expect(block, block).toMatch(ck(/⚠ OUT OF BALANCE: ⊙40(?:\.00)? more in the world than was ever issued\. Not posted — this is a bug\./));
    expect(block, block).not.toMatch(/written off/);

    // Undo it with the world down, then an unreadable record.
    for (const o of open.values()) o.close();
    open.clear();
    await stopWorld();
    stageLoss('holder_snapshots', { owner: `wire-doubled-${tag}` });
    await restartWorld();
    await forceSnapshot(`/wire/unreadable-${tag}`, 'wire', 'not a state');
    for (const o of open.values()) o.close();
    open.clear();
    await restartWorld();
    block = await supply();
    note(`step 13 (unreadable): ${squash(block).slice(-260)}`);
    expect(block, block).toMatch(/Last boot audit \(\d\d:\d\d\): incomplete — nothing written off\./);
    expect(block, block).not.toMatch(/OUT OF BALANCE/);

    // And put the world back: the unreadable record gone, one clean boot.
    for (const o of open.values()) o.close();
    open.clear();
    await stopWorld();
    stageLoss('holder_snapshots', { scope: `/wire/unreadable-${tag}` });
    await restartWorld();
    block = await inBalance('step 13');
    expect(block).toMatch(/Last boot audit \(\d\d:\d\d\): ⊙[\d.]+ written off/);
  }, 3_600_000);

  it('step 14 [instant] — deposit coin not in hand: refused; two withdraws at once: never debited without the coin', async () => {
    const s = await newcomer('ms-bank', BANK);
    expectOk((await say(s, 'bank open')).r);
    expect((await say(s, 'bank deposit 20 zorkmids')).text).toMatch(/You deposit ⊙20\.00 in coin\./);
    await hand(s, COIN, coin(5));
    expectOk((await say(s, 'drop zorkmids')).r);
    const floor = await say(s, 'bank deposit 5 zorkmids');
    expect(floor.r.status).not.toBe('ok');
    expect(floor.text, floor.text).toMatch(ck(/You need the coin in hand to deposit it\./));
    // (The floor coin stays: `get zorkmids` in the bank also reaches the
    // till's coin, whose veto is not worded — a finding, not this step.)
    expect(await balanceOf(s)).toBe(20);

    const two = await second(s.handle, BANK);
    try {
      const [a, b] = await Promise.all([s.cmd('bank withdraw 15'), two.cmd('bank withdraw 15')]);
      const heard = squash(`${await a.said()} ${await s.listen(800)}`);
      await b.said();
      note(`step 14: ${a.status}/${b.status} · ${heard}`);
      expect(heard.match(/You withdraw 15 zorkmids in cash/g) ?? [], heard).toHaveLength(1);
      expect(heard, heard).toMatch(/Your balance is under 15 zorkmids|can't cover 15 zorkmids/);
    } finally {
      two.close();
    }
    expect(await balanceOf(s), 'debited once').toBe(5);
    expect(await purseOf(s), 'the coin for it, once').toBe(15);
    await inBalance('step 14');
  }, 300_000);

  it('step 15 [instant] — a failed supplier-terms payment shows in `house book`; the stocking pump earns nothing', async () => {
    await advanceToHour(10);
    // Staged: the counter's rope line BUYS (a line that `buys` — its bid
    // derives from its ask).
    await stage(COUNTER, 'setStockLines', [
      { itemTemplatePath: NOTEBOOK, par: 3 },
      { itemTemplatePath: ROPE, par: 2, buys: true },
    ]);
    const buyerH = uniqueHandle('ms-pump');
    await fundedAccount(buyerH, 1, 'wire: money-sweep pump');
    const buyer = await at(buyerH, SHOP);
    await hand(buyer, COIN, coin(40));

    // The pump: buy a rope, sell it to the house, buy it back — never at a profit.
    expect((await say(buyer, 'buy rope')).text).toMatch(/You buy a rope for 3 zorkmids/);
    const before = (await purseOf(buyer)) + (await balanceOf(await at(buyerH, BANK)));
    const back = await at(buyerH, SHOP);
    const sold = await say(back, 'sell rope');
    const bid = Number(/You sell a rope to the house for ([\d.]+) zorkmids?/.exec(sold.text)?.[1] ?? NaN);
    expect(Number.isFinite(bid), sold.text).toBe(true);
    const rebought = await say(back, 'buy rope');
    const ask = Number(/You buy a rope for ([\d.]+) zorkmids?/.exec(rebought.text)?.[1] ?? NaN);
    expect(Number.isFinite(ask), rebought.text).toBe(true);
    expect(bid, `the bid ${bid} is under the ask ${ask}`).toBeLessThan(ask);
    const after = (await purseOf(back)) + (await balanceOf(await at(buyerH, BANK)));
    expect(after, 'sell-then-buy-back loses money').toBeLessThan(before);
    note(`step 15: the pump — sold at ${bid}, bought back at ${ask}`);

    // Terms: the shop prices mittens at ⊙1 (staged — a line no drive buys);
    // a supplier leaves a pair on the shop's terms owed ⊙1000. The buyer pays
    // the shop's ⊙1, and the house cannot pay the supplier: the debt stands
    // on the book.
    await stage(COUNTER, 'setPrice', MITTENS, 1);
    await stage(COUNTER, 'setPurchasing', 'terms');
    try {
      const supplierH = uniqueHandle('ms-supplier');
      await fundedAccount(supplierH, 1, 'wire: money-sweep supplier');
      const supplier = await at(supplierH, SHOP);
      const pair = await hand(supplier, MITTENS);
      const listed = await say(supplier, `shelf consign #${pair} --ask 1000 on counter`);
      expect(listed.text, listed.text).toMatch(/on the shop's terms/);
      const shopper = await at(uniqueHandle('ms-mitts'), SHOP);
      await hand(shopper, COIN, coin(5));
      const termsBuy = await say(shopper, 'buy mittens', 1_500);
      note(`step 15: ${termsBuy.text}`);
      expect(termsBuy.text, termsBuy.text).toMatch(/You buy a pair of wool mittens for 1 zorkmid/);
    } finally {
      await stage(COUNTER, 'setPurchasing', 'consignment');
    }
    const wiz = await at(uniqueHandle('ms-books'), SHOP, { committees: [TESTBED] });
    const book = await say(wiz, 'house book');
    note(`step 15: ${book.text.slice(0, 400)}`);
    expect(book.text, book.text).toMatch(ck(/arrears: [^,]+, 1,?000(?:\.00)?/));
    await stage(COUNTER, 'setStockLines', [
      { itemTemplatePath: NOTEBOOK, par: 3 },
      { itemTemplatePath: ROPE, par: 2 },
    ]);
    await inBalance('step 15');
  }, 600_000);

  it('step 16 [instant] — a failed ferry fare: no ride; `collect` from the tip jar: the message matches the coin', async () => {
    // In the ferryman's hours (06–20): he poles, and the fare is his house's.
    // A rider who poled herself would owe nobody.
    await advanceToHour(10);
    let rider = await at(uniqueHandle('ms-ferry'), TOWPATH);
    // The roster stands the ferryman at the landing: wait for him.
    for (let i = 0; i < 9 && !/ferryman/i.test((await say(rider, 'look')).text); i++) {
      await advanceWorldClock('10 minutes');
      rider = await at(rider.handle, TOWPATH);
    }
    expect((await say(rider, 'look')).text, 'the ferryman is at his landing').toMatch(/ferryman/i);
    // (The crossing's first line comes before its fare is asked: listen on.)
    let crossed = await say(rider, 'go across', 6_000);
    for (let i = 0; i < 12 && /timetable|Boarding is called|far bank/.test(crossed.text); i++) {
      if (/far bank/.test(crossed.text)) await say(rider, 'ring bell');
      await advanceWorldClock('10 minutes');
      crossed = await say(rider, 'go across', 6_000);
    }
    note(`step 16: ${crossed.text}`);
    expect(crossed.text, crossed.text).toMatch(ck(/That's ⊙2\.00 — you have ⊙0\.00\./));
    expect((await say(rider, 'look')).text, 'no ride: still on the towpath').toMatch(/towpath/i);

    // A tip jar in the hall (the venue keeps it); a host on shift empties it.
    await advanceToHour(10);
    const host = await at(uniqueHandle('ms-tipped'), HALL);
    await say(host, 'job apply for host');
    expectOk((await say(host, 'clock on')).r);
    await hand(host, TIP_JAR);
    expectOk((await say(host, 'drop jar')).r);
    const patron = await at(uniqueHandle('ms-tipper'), HALL);
    await hand(patron, COIN, coin(5));
    const tipped = await say(patron, 'tip 5');
    note(`step 16: ${tipped.text}`);
    expectOk(tipped.r);
    const scooped = await say(host, 'collect');
    const m = /You scoop ([\d.]+) zorkmids? out of the tip jar\./.exec(scooped.text);
    expect(m, scooped.text).toBeTruthy();
    expect(await purseOf(host), 'the coin the message names').toBe(Number(m![1]));
    expect(Number(m![1])).toBe(5);
    await say(host, 'clock off');
    await say(host, 'job quit venue');
    await inBalance('step 16');
  }, 600_000);
});


/**
 * ⭐⭐ The hundredth drive — money is stored in hundredths of a zorkmid
 * (power-utility W0, D14, plan § M1's table, steps 1–10).
 *
 * The claim: every money feature still reads as it did for a WHOLE amount
 * (`3 zorkmids`, `20 zorkmids`, `1 zorkmid`), and a COMPUTED amount — a tax,
 * a wage by the minute, a fee by the kilogram, a network fee by a rate —
 * now reads exactly, with two decimals (`0.24 zorkmids`, `3.25`). Parsers
 * still take whole amounts only (`Name a whole amount.`).
 *
 * Every checkpoint asserts the amount string itself, never just `ok` (B2).
 *
 * ## Where it stands
 *
 * In the scaffold (`/world/testbed`) wherever the scaffold has the feature:
 * the shop's counter (a rope at 3), the bank, the hall's `host` seat (a
 * wage), stated `pay`, the shop venue's P&L (the sales tax).
 *
 * ⚠ In content where the feature exists ONLY there (lint:wire-content counts
 * this file once):
 *  - the Terminus market square's pitch book — the one shipped place a
 *    PLAYER becomes a house's proprietor (`stall rent`), so `house draw`,
 *    the opening advance and a proprietor's `house book` / `pnl` / `payroll`;
 *  - the Terminus harbor office's book and the Hesper — berth dues (`pay
 *    office`);
 *  - the TPA's departure gate A and its 15-zorkmid route to the newbie-wilds
 *    crossroads — the network fee;
 *  - Nesbit's ferry crossing on the Kestrel — the ferry fare;
 *  - the Hollow Mere icehouse's stack — the storage fee by the kilogram;
 *  - the goods yards' assay bench — the assay fee;
 *  - the Wharfside pilot — the pilot's fee.
 *
 * ⚠ Not staged here, said so: piecework (no scaffold or shipped seat pays by
 * the piece over a verb a drive can reach in a blocking step), an EFT tip
 * (needs a `fulfills` seat on shift beside the patron — the bar's, which this
 * drive leaves to the bar's own drives), a FRACTIONAL cash charge (coin pays
 * it exactly since money-sweep D5; no fractional charge a drive reaches
 * settles in coin), the local share of a sales tax (the testbed holds no
 * locality treasury). Their arithmetic is unit-tested (`settlement.test`,
 * `BankingLogic` tax split).
 *
 * `.dirty.`: it mints accounts, rents a stall on the Terminus square, issues
 * Arrival Notes, charters and berths the Hesper, rides the TPA, crosses the
 * ferry and leaves an ice block's keeping paid.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  expectNote,
  standIn,
  fundedAccount,
  arrive,
  hand,
  dress,
  stageShip,
  advanceWorldClock,
  worldClockNow,
  TESTBED,
  BANK,
  HALL,
  SHOP,
  realMsFor,
  owe,
  stage,
} from '../src/harness';


export const DIRTY_REASON =
  'mints test accounts and issues Arrival Notes (repaid only by a wage), rents a stall ' +
  "on the Terminus market square (its pitch stays let to the purged keeper until the " +
  'next reconcile), charters and berths the Hesper at the Town Quay, rides the paid TPA ' +
  "route to the crossroads, crosses Nesbit's ferry, and pays an ice block's keeping out " +
  'of the Hollow Mere stack — money that stays in the world';

declareFile({
  file: 'hundredth.dirty.wire.test.ts',
  packs: [
    'platform',
    'test-fixtures',
    'trade-shopkeeping',
    'transport',
    'tpa',
    'water',
    'trade-mining',
    'trade-ice',
    'generic-objects',
  ],
  dirtyReason: DIRTY_REASON,
});

// ── where, in content (see the header) ────────────────────────────────────
const SQUARE = '/world/terminus/city/market/square';
const GATE_A = '/world/terminus/city/terminal/place/departure-gate-a';
const CROSSROADS_HUB = '/world/newbie-wilds/crossroads/hub';
const TRAVEL_CARD = '/system/tpa/thing/travel-card';
const TOWPATH = '/world/terminus/coast/estuary/lower-towpath';
const ICEHOUSE_PLATFORM = '/world/terminus/hills/hollow-mere/icehouse/place/platform';
const ICE_BLOCK = '/stuff/thing/casting/ice-block';
const YARDS = '/world/terminus/city/goods-yards/yard';
const ORE = '/world/terminus/hills/rejection/thing/copper-ore';
const WHARFSIDE_BANK = '/world/terminus/city/wharfside/bank';
// The harbor (the harbors drive's own staging, copied).
const MOUTH = '/world/terminus/coast/estuary/estuary-mouth';
const HESPER = '/world/terminus/ships/hesper/structure';
const HESPER_CO = '/world/terminus/ships/hesper/idea/outfit';
const SEA = '/stuff/idea/WaterExpanse/greywater';
const BAR = `${SEA}/bar`;
const ISLAND = `${SEA}/waponi-woo`;

const DAY = 86_400;
const opened: Session[] = [];
const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();
const log = (label: string, text: string): void =>
  console.info(`[hundredth drive] ${label}: ${text.slice(0, 600)}`);

/** A money figure as the renderer prints it: whole, or two decimals. */
const MONEY = String.raw`\d+(?:\.\d\d)?`;

async function at(handle: string, where: string, opts: { committees?: string[] } = {}): Promise<Session> {
  const s = await Session.open(handle, { startLocation: where, ...opts });
  opened.push(s);
  await s.drainProse();
  // ⭐ Since the sleep build an offline body sleeps through its absence;
  // a re-homed character wakes, as a player coming back would (a no-op
  // when already awake).
  await s.cmd('wake');
  await s.drainProse();
  return s;
}

/** A command's prose, squashed to one line. */
async function say(s: Session, text: string): Promise<string> {
  await s.drainProse();
  return squash(await (await s.cmd(text)).said());
}

/** A command's prose, lines kept (a statement's columns are two spaces). */
async function raw(s: Session, text: string): Promise<string> {
  await s.drainProse();
  return plain(await (await s.cmd(text)).said());
}

/**
 * The house `keeper` is proprietor of, by its identity path — staging (a
 * minted house has no row path of its own), read by the keeper's own `eval`
 * (a test session may hold the wizard axis; its own body is in its reach).
 */
async function stallOf(keeper: string): Promise<string> {
  const k = await Session.open(keeper, { startLocation: SQUARE, wizard: true });
  try {
    const said = await raw(
      k,
      `eval --parcel /world/terminus JSON.stringify(EmploymentApi.businessOfProprietor(self)?.getIdentityPath() ?? null)`,
    );
    const m = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m.exec(said);
    const path = m ? (JSON.parse(JSON.parse(m[1]!) as string) as string | null) : null;
    if (!path) throw new Error(`stallOf(${keeper}): eval said ${said.slice(-300)}`);
    return path;
  } finally {
    k.close();
  }
}

/** Sign out and let the sign-out land before anything else happens. */
async function leave(s: Session): Promise<void> {
  s.close();
  await new Promise((r) => setTimeout(r, 2_500));
}

/** One category's net on `house pnl` (`  tax: -0.24 zorkmids`), 0 when absent. */
function pnlLine(pnl: string, category: string): number {
  const m = new RegExp(`^\\s*${category}: (-?${MONEY}) zorkmids?\\s*$`, 'm').exec(pnl);
  return m ? Number(m[1]) : 0;
}

/** Move the clock forward to the next `hour` o'clock (under a day — `short`). */
async function toHour(hour: number): Promise<void> {
  const now = await worldClockNow();
  const h = (((now % DAY) + DAY) % DAY) / 3600;
  const ahead = (hour - h + 24) % 24;
  if (ahead < 0.05) return;
  await advanceWorldClock(`${Math.round(ahead * 60)} minutes`);
}

afterAll(() => {
  for (const s of opened) s?.close();
});

// ── the people ─────────────────────────────────────────────────────────────
/** The newcomer: arrives on the Arrival Note, rents a stall, keeps a house. */
const KEEPER = uniqueHandle('hun-keeper');
/** The banker: funded, banks, pays, rides, crosses, stores. */
const BANKER = uniqueHandle('hun-banker');
/** The worker: takes the hall's host seat, is paid a wage by the minute. */
const WORKER = uniqueHandle('hun-worker');

beforeAll(async () => {
  await fundedAccount(BANKER, 600, 'wire: hundredth drive');
  await fundedAccount(WORKER, 1, 'wire: hundredth drive');
}, 600_000);

/**
 * ⛔ DEFERRED — issue #202 (owner ruling 2026-12-03). The drive's first run
 * (power-utility, at `463816145d`) went 0 of 10, and none of it was the
 * money arithmetic it asserts: stale drive code and world state — `bank
 * statement` read away from the branch (an app's verb since the Exchange
 * build), no free pitch on the square, `P&amp;L` undecoded by the plain
 * reader, a till that cannot make exact change, a payee not seen, `dress`
 * declined, the icehouse keeper absent. The body stays for #202.
 */
suite.skip('the hundredth', () => {
  // ── 1 ───────────────────────────────────────────────────────────────────
  // pace: instant · player
  it('step 1 — a retail buy: the receipt reads 3 zorkmids, and so does the statement', async () => {
    const s = await at(BANKER, SHOP);
    const bought = await say(s, 'buy rope');
    log('buy rope', bought);
    // The counter's price row is `rope: 3` (test-fixtures counter.yaml); the
    // receipt tail is `(<money>[, <bank>])` (EmploymentLogic.settleSale).
    expect(bought).toMatch(/You buy .*rope/i);
    expect(bought).toMatch(/\(3 zorkmids(?:, [\w-]+)?\)/);
    expect(bought).not.toMatch(/3\.00/);
    const statement = await raw(s, 'bank statement 3');
    log('statement', statement);
    expect(statement).toMatch(/^ {2}-3 zorkmids {2}/m);
    await leave(s);
  }, 180_000);

  // ── 2 ───────────────────────────────────────────────────────────────────
  // pace: instant · staged (`arrive` is char-gen's `embody confirm` act)
  it('step 2 — the Arrival Note is twenty zorkmids; a new house opens on nothing, and on its own advance once it names one', async () => {
    let s = await at(KEEPER, BANK);
    await arrive(s);
    const wallet = await say(s, 'wallet');
    log('wallet', wallet);
    // ContractLogic: a note in WORDS for a whole amount.
    expect(wallet).toMatch(/You hold an Arrival Note for twenty zorkmids, at no interest, to the Treasury/);
    expectOk(await s.cmd('bank open'));
    expectOk(await s.cmd('bank deposit coins'));
    expect(await say(s, 'bank')).toMatch(/^Your balance is 20 zorkmids\.$/);
    await leave(s);
    // A stall on the square: 5 zorkmids of rent from the account
    // (stalls.yaml `rentMinor: 500`), and a house the keeper is proprietor of.
    s = await at(KEEPER, SQUARE);
    const rented = await say(s, 'stall rent');
    log('stall rent', rented);
    expect(rented).toMatch(/You rent a stall on the square/);
    expect(await say(s, 'bank')).toMatch(/^Your balance is 15 zorkmids\.$/);
    // The house's first paid act opens its account — on NOTHING (money-sweep
    // W10): only Dave's Bar's row names a Treasury opening advance, and a
    // stall's house names none, so the first draw is refused.
    const refused = await say(s, 'house draw 1');
    log('house draw 1 (no advance)', refused);
    expect(refused).toMatch(/The business can't cover that draw\./);
    // ⭐ Staged: the stall's own advance, as an owner ruling by name would
    // set it on the house — the account still has no entries, so the next
    // paid act takes it through the real path.
    await stage(await stallOf(KEEPER), 'setOpeningAdvance', 50);
    const drew = await say(s, 'house draw 1');
    log('house draw 1', drew);
    expect(drew).toMatch(/^You draw 1 zorkmid from the business into your own account/);
    const book = await raw(s, 'house book');
    log('house book', book);
    expect(book).toMatch(/You owe the Treasury 50 zorkmids at no interest \(the Treasury's opening advance\)\./);
    await leave(s);
  }, 300_000);

  // ── 3 ───────────────────────────────────────────────────────────────────
  // pace: short · player (a shift of ~25 real seconds — five game minutes)
  it('step 3 — a wage by the minute reads in hundredths; a tip still asks for a whole amount', async () => {
    const s = await at(WORKER, HALL);
    try {
      const taken = await say(s, 'job apply for host');
      expect(taken).toMatch(/taken on as host/);
      expectOk(await s.cmd('clock on'));
      const shift = await realMsFor(300); // five game minutes, stood in real time
      await new Promise((r) => setTimeout(r, shift));
      const off = await say(s, 'clock off');
      expect(off).toMatch(/You clock off at .*The wage settles to your account/);
      // `wageRate: 4` an hour for five-odd game minutes: a fraction of a
      // zorkmid, computed — so it reads with two decimals.
      let statement = '';
      for (let i = 0; i < 6 && !/ wage {2}/.test(statement); i++) {
        await new Promise((r) => setTimeout(r, 1_000));
        statement = await raw(s, 'bank statement 3');
      }
      log('worker statement', statement);
      expect(statement).toMatch(/^ {2}\+\d+\.\d\d zorkmids {2}wage {2}\(balance /m);
      // TipController: the parser still takes whole amounts only.
      const tip = await s.cmd('tip 2.5');
      expectNote(tip, 'controller-rejected', { reason: 'bad-amount' });
      expect(squash(await tip.said())).toBe('Tip how much? Name a whole amount.');
    } finally {
      await s.cmd('job quit');
      await leave(s);
    }
  }, 300_000);

  // ── 4 ───────────────────────────────────────────────────────────────────
  // pace: instant · player (the house's P&L read by its committee seat)
  it('step 4 — sales tax: 8% of a 3-zorkmid rope is 0.24, the first computed fraction on a book', async () => {
    const keeper = await at(uniqueHandle('hun-venue'), SHOP, { committees: [TESTBED] });
    const before = await raw(keeper, 'house pnl');
    log('venue P&L before', before);
    expect(before).toMatch(/^P&L:/);
    const s = await at(BANKER, SHOP);
    expect(await say(s, 'buy rope')).toMatch(/\(3 zorkmids(?:, [\w-]+)?\)/);
    const after = await raw(keeper, 'house pnl');
    log('venue P&L after', after);
    // banking.salesTaxRate 0.08 × 300 minor = 24 → `tax` falls by 0.24.
    expect(pnlLine(after, 'tax') - pnlLine(before, 'tax')).toBeCloseTo(-0.24, 2);
    expect(after).toMatch(/^\s*tax: -\d+\.\d\d zorkmids$/m);
    await leave(s);
    await leave(keeper);
  }, 180_000);

  // ── 5 ───────────────────────────────────────────────────────────────────
  // pace: instant · player
  it('step 5 — the bank: deposit, withdraw, transfer, statement and the daily cap read whole', async () => {
    const s = await at(BANKER, BANK);
    const w = await at(WORKER, BANK);
    expect(await say(s, 'bank withdraw 7')).toBe('You withdraw 7 zorkmids in cash.');
    // BankWithdrawController: a fraction is not a typed amount.
    expect(await say(s, 'bank withdraw 2.5')).toBe('Name a whole amount.');
    const deposited = await say(s, 'bank deposit coins');
    expect(deposited).toMatch(/^You deposit .*\.$/);
    expect(await say(s, `bank transfer 5 to ${WORKER}`)).toMatch(/^You transfer 5 zorkmids to /);
    const statement = await raw(s, 'bank statement 4');
    log('banker statement', statement);
    expect(statement).toMatch(/^ {2}-5 zorkmids {2}.*\(balance \d+(?:\.\d\d)? zorkmids\)$/m);
    expect(statement).toMatch(/^ {2}-7 zorkmids {2}/m);
    expect(statement).not.toMatch(/\.00 zorkmid/);
    // banking.withdrawalDailyCap 500 — the refusal names it, and what was drawn.
    const capped = await say(s, 'bank withdraw 501');
    log('over the cap', capped);
    expect(capped).toMatch(/today's cash limit of 500 zorkmids \(you've drawn 7 zorkmids\)/);
    await leave(w);
    await leave(s);
  }, 180_000);

  // ── 6 ───────────────────────────────────────────────────────────────────
  // pace: instant · player (stated) · short · staged (the berth: the harbors
  // drive's staging — the Hesper chartered, staged off the bar, berthed)
  it('step 6 — `pay` a stated sum reads whole; `pay office` pays berth dues priced by the meter-day', async () => {
    const s = await at(BANKER, BANK);
    const w = await at(WORKER, BANK);
    expect(await say(s, `pay ${WORKER} 4`)).toMatch(/^You pay 4 zorkmids to .* from your/);
    await leave(w);
    await leave(s);

    // The Hesper's master seat is held by nobody: the line lets her by charter.
    const gov = await at('founder', WHARFSIDE_BANK, { committees: ['/world/terminus'] });
    await gov.cmd(`house dismiss me at ${HESPER_CO}`);
    await leave(gov);
    await toHour(8); // the harbormaster's hours
    const sailor = await at(BANKER, MOUTH);
    await dress(sailor);
    expectOk(await sailor.cmd('go hesper'));
    await stageShip(HESPER, { at: { node: ISLAND } });
    expectOk(await sailor.cmd('go down'));
    expect(await say(sailor, 'charter')).toMatch(/You charter the Hesper/);
    expectOk(await sailor.cmd('go up'));
    await stageShip(HESPER, { at: { node: BAR } });
    let answer = '';
    for (let i = 0; i < 14 && !/Berth at/.test(answer); i++) {
      if (i > 0) await advanceWorldClock('1 hour');
      answer = await say(sailor, 'hail office');
    }
    expect(answer, answer).toMatch(/Berth at the Town Quay/);
    expect(await say(sailor, 'course town-quay')).toMatch(/for the Town Quay/);
    let heard = '';
    for (let i = 0; i < 12 && !/made fast/.test(heard); i++) {
      const hearing = sailor.listen(8_000);
      await advanceWorldClock('10 minutes');
      heard += ` ${squash(await hearing)}`;
    }
    expect(heard, heard).toMatch(/made fast/);
    // A few hours alongside: dues accrue by the meter-day, a fraction of a day.
    expectOk(await sailor.cmd('go ashore'));
    expect(squash(await sailor.prose('look here'))).toMatch(/Town Quay/);
    await advanceWorldClock('3 hours');
    expectOk(await sailor.cmd('go south'));
    const paid = await say(sailor, 'pay office');
    log('pay office', paid);
    // PayController.paidLine: `<money> in harbor dues for the Hesper (<tail>)`.
    expect(paid).toMatch(new RegExp(`^You pay ${MONEY} zorkmids? in harbor dues for the Hesper`));
    expect(paid).toMatch(/Nothing more is owed at /);
    expect(paid).not.toMatch(/\.\d{3}/);
    await leave(sailor);
  }, 1_200_000);

  // ── 7 ───────────────────────────────────────────────────────────────────
  // pace: instant · player (the stall of step 2)
  it("step 7 — the house's draw, payroll, book and P&L read whole", async () => {
    const s = await at(KEEPER, SQUARE);
    const w = await at(WORKER, SQUARE);
    expect(await say(s, 'house draw 2')).toMatch(/^You draw 2 zorkmids from the business into your own account/);
    // ⭐ money-sweep Q3: `house payroll` pays only what the house owes, so the
    // wage stands on the stall's book first (a minted house: found by id).
    await owe(await stallOf(KEEPER), w, 3);
    const paid = await say(s, `house payroll ${WORKER} 3`);
    log('payroll', paid);
    expect(paid).toMatch(/^You pay .* a wage of 3 zorkmids\.$/);
    const pnl = await raw(s, 'house pnl');
    log('stall P&L', pnl);
    // 50 advanced − 1 (step 2) − 2 − 3.
    expect(pnl).toMatch(/running balance: 44 zorkmids$/m);
    const book = await raw(s, 'house book');
    expect(book).toMatch(/You owe the Treasury 50 zorkmids at no interest \(the Treasury's opening advance\)\./);
    expect(book).toMatch(/Wages in arrears:\n {2}none/);
    await leave(w);
    await leave(s);
  }, 180_000);

  // ── 8 ───────────────────────────────────────────────────────────────────
  // pace: instant · staged (registration at the far gate; the travel card handed)
  it('step 8 — a TPA fare of 15 plus mana: the network fee is 3.25', async () => {
    let s = await at(BANKER, CROSSROADS_HUB);
    expect(await say(s, 'tpa register')).toMatch(/records|registered|already/i);
    await leave(s);
    s = await at(BANKER, GATE_A);
    await hand(s, TRAVEL_CARD);
    const city = await at('founder', GATE_A, { committees: ['/world/terminus'] });
    const before = await raw(city, 'house pnl');
    log('gate P&L before', before);
    expect(before).toMatch(/^P&L:/);
    const rode = await say(s, 'teleport crossroads');
    log('teleport crossroads', rode);
    const statement = await raw(s, 'bank statement 2');
    log('rider statement', statement);
    const fare = new RegExp(`^ {2}-(${MONEY}) zorkmids? {2}TPA fare`, 'm').exec(statement);
    expect(fare, statement).not.toBeNull();
    const total = Number(fare![1]);
    // The route's fee is 15; the mana leg rides on top at the gate's rate.
    expect(total).toBeGreaterThanOrEqual(15);
    const after = await raw(city, 'house pnl');
    log('gate P&L after', after);
    // The departure gate keeps all but the TPA's network fee:
    // min(15, 1 + floor(15 × 0.15)) = 3.25 — the fraction W0 made exact.
    const kept = pnlLine(after, 'fare') - pnlLine(before, 'fare');
    expect(total - kept).toBeCloseTo(3.25, 2);
    await leave(city);
    await leave(s);
  }, 300_000);

  // ── 9 ───────────────────────────────────────────────────────────────────
  // pace: short · player (the crossing takes as long as the pole takes her)
  it('step 9 — the ferry fare reads 2 zorkmids', async () => {
    const s = await at(BANKER, TOWPATH);
    await dress(s);
    const r = await s.cmd('go across');
    const said = squash(await r.said());
    log('go across', said);
    expect(r.status, `the crossing at Nesbit did not go (open water and the ferry this side are needed): ${said}`).toBe('ok');
    let there = '';
    for (let i = 0; i < 12 && !/Nesbit's landing/i.test(there); i++) {
      await s.listen(5_000);
      there = squash(await s.prose('look here'));
    }
    const statement = await raw(s, 'bank statement 3');
    log('ferry statement', statement);
    // nesbit-ferry/exits/crossing.yaml `fareMinor: 200`.
    expect(statement).toMatch(/^ {2}-2 zorkmids {2}a ferry fare {2}/m);
    await leave(s);
  }, 600_000);

  // ── 10 ──────────────────────────────────────────────────────────────────
  // pace: instant · player (an ice block handed; the keeper on shift)
  it('step 10 — the storage fee by the kilogram, the assay fee and the pilot fee', async () => {
    // Storage: the icehouse stack's terms are 1 zorkmid a kilogram.
    const s = await at(BANKER, ICEHOUSE_PLATFORM);
    const block = await hand(s, ICE_BLOCK);
    const dep = await say(s, `store deposit #${block}`);
    log('store deposit', dep);
    expect(dep).toMatch(/and 1 zorkmid a kilogram to take it out\./);
    const out = await say(s, 'store withdraw block');
    log('store withdraw', out);
    const fee = new RegExp(`You pay (${MONEY}) zorkmids? for the keeping\\.`).exec(out);
    expect(fee, out).not.toBeNull();
    // A 4 kg block less any shrinkage: a fee of at most 4, by the kilogram.
    expect(Number(fee![1])).toBeGreaterThan(0);
    expect(Number(fee![1])).toBeLessThanOrEqual(4);
    await leave(s);

    // Assay: the yard bench chalks 40; a newcomer with nothing cannot meet it.
    const poor = await at(uniqueHandle('hun-poor'), YARDS);
    const ore = await hand(poor, ORE, { grade: 0.24 });
    await poor.drainProse();
    const asked = await poor.cmd(`assay #${ore} at the bench`);
    let assay = squash(await asked.said());
    for (let i = 0; i < 6 && !/40 zorkmids/.test(assay); i++) assay += ` ${squash(await poor.listen(1_500))}`;
    log('assay', assay);
    expect(assay).toMatch(/(?:price chalked by the bench is|names a price of) 40 zorkmids/);

    // The pilot: 5, in coin.
    await leave(poor);
    const mate = await at(uniqueHandle('hun-mate'), WHARFSIDE_BANK);
    expect(await say(mate, 'pilot')).toMatch(/wants 5 zorkmids for what they know, and you haven't the coin\./);
    await arrive(mate);
    expect(await say(mate, 'pilot')).toMatch(/takes your coin and tells you the water/);
    await leave(mate);
  }, 300_000);
});

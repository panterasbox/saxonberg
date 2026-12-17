/**
 * ⭐⭐ The first-hour drive — the exit criterion for the first-hour build: the
 * requirements' nineteen blocking steps (docs/requirements/first-hour-
 * requirements.md § The drive), every one `instant`.
 *
 * ⚠ It stands on the testbed (D15), not in Terminus: the requirements put
 * step 10 at Gate A and step 16 at the Terminus ticket office, and a wire
 * file may not name shipped places (`lint:wire-content`). Here the Plaza
 * Gate is the departure gate (a free stop, a priced stop with an arrival
 * surcharge, and a stop nobody is born knowing) and the shop's ticket window
 * is the office, served by a wire character hired into the transit house's
 * ticket seat. The browser walk does those two steps where the requirements
 * put them, at /finalize.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  standIn,
  declareFile,
  plain,
  hand,
  fundedAccount,
  restartWorld,
  uniqueHandle,
  PLAZA,
  HALL,
  SHOP,
  BANK,
  WORKS,
  APPROACH,
  LOT,
  TESTBED,
  TPA,
  NOTEBOOK,
  GREETER,
} from '../src/harness';

export const DIRTY_REASON =
  'opens and funds accounts, takes a seat, buys and spends tickets, rides paid routes and records stops on passes, ' +
  'and restarts the world; a re-run meets the passes and the money its last run left';

declareFile({
  file: 'first-hour.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'arcana', 'tpa'],
  dirtyReason: DIRTY_REASON,
});

const CARD = '/system/tpa/thing/travel-card';
const BACKPACK = '/stuff/thing/gear/backpack';

const opened: Session[] = [];
const log = (label: string, text: string): void => console.info(`[first-hour drive] ${label}: ${text.slice(0, 1200)}`);

async function say(s: Session, text: string): Promise<string> {
  // The client decodes entities; the drive reads what a person reads.
  return plain(await (await s.cmd(text)).said())
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

/** Open (or re-open, which re-homes) `handle` at `where`. */
async function at(handle: string, where: string, opts: Record<string, unknown> = {}): Promise<Session> {
  const s = await Session.open(handle, { startLocation: where, ...opts });
  opened.push(s);
  await s.drainProse();
  return s;
}

/** A fresh player at `where`, carrying a travel card (a pass, D11). */
async function traveller(prefix: string, where: string): Promise<Session> {
  const s = await standIn(where, `fh-${prefix}`);
  opened.push(s);
  await s.drainProse();
  await hand(s, CARD);
  return s;
}

/** The figure on `score`'s Money line for the testbed bank, in zorkmids. */
function balanceOn(sheet: string): number {
  const m = /Money +.*?⊙([\d.]+) at /.exec(sheet);
  expect(m, `no balance on the sheet: ${sheet}`).toBeTruthy();
  return Number(m![1]);
}

/** A stop's fare on a board, in zorkmids (0 for `free`). */
function fareOn(board: string, stop: string): number {
  const row = board.split('\n').find((l) => l.trimStart().startsWith(stop));
  expect(row, `no row for ${stop}: ${board}`).toBeTruthy();
  const m = /⊙([\d.]+)/.exec(row!);
  return m ? Number(m[1]) : 0;
}

/** The `@<id>` a stranger may type for `s` (from their own sheet). */
async function addressOf(s: Session): Promise<string> {
  const at = /@\S+/.exec(await say(s, 'score'))?.[0];
  expect(at, 'no address on the sheet').toBeTruthy();
  return at!;
}

/** Walk away and back: re-open at `where`. */
async function move(s: Session, where: string): Promise<Session> {
  s.close();
  return at(s.handle, where);
}

let ana: Session; // the drive's player, hired into the ticket seat at step 4
let anaAddress = ''; // `@<id>` — what a stranger may type for her
let buyer: Session; // buys and rides tickets
let wiz: Session; // holds the testbed committee — the author of the testbed

beforeAll(async () => {
  wiz = await standIn(PLAZA, 'fh-wiz', { committees: [TESTBED] });
  opened.push(wiz);
  await wiz.drainProse();
}, 120_000);

afterAll(async () => {
  for (const s of opened) if (s.isOpen()) s.close();
});

suite('first hour — score and the TPA', () => {
  it('step 1 [instant · player] — score: the Compact header, the card, the glance, the standing', async () => {
    ana = await traveller('ana', PLAZA);
    const sheet = await say(ana, 'score');
    log('1', sheet);
    anaAddress = /@\S+/.exec(sheet)?.[0] ?? '';
    expect(anaAddress).not.toBe('');
    expect(sheet).toMatch(/ — your Compact character/);
    expect(sheet).toMatch(/ +Body +\S/);
    expect(sheet).toMatch(/ +Carrying +/);
    expect(sheet).toMatch(/ +Money +/);
    expect(sheet).toMatch(/ +Work +none yet/);
    expect(sheet).toMatch(/Your standing/);
    expect(sheet.indexOf('Work')).toBeLessThan(sheet.indexOf('Your standing'));
  }, 120_000);

  it('step 2 [staged · player] — Carrying names what is in hand and the bag; Body is words, never a figure', async () => {
    await hand(ana, BACKPACK);
    await hand(ana, NOTEBOOK);
    const sheet = await say(ana, 'score');
    log('2', sheet);
    log('2 i', await say(ana, 'i'));
    const carrying = /Carrying +(.*)/.exec(sheet)?.[1] ?? '';
    expect(carrying).toMatch(/ in your \w+ hand/);
    expect(carrying).toMatch(/backpack \((empty|one thing|\d+ things)\)/);
    const body = /Body +(.*)/.exec(sheet)?.[1] ?? '';
    expect(body).not.toMatch(/\d/);
  }, 120_000);

  it('step 3 [player] — an account: Money shows the balance at the bank by name', async () => {
    ana.close();
    await fundedAccount(ana.handle, 60);
    ana = await at(ana.handle, PLAZA);
    const sheet = await say(ana, 'score');
    log('3', sheet);
    expect(sheet).toMatch(/Money +.*⊙60 at \S/);
  }, 180_000);

  it('step 4 [staged · player] — a seat: Work names the position and the house', async () => {
    ana = await move(ana, SHOP);
    const hired = await say(ana, 'job apply for ticket-clerk');
    log('4 hire', hired);
    const sheet = await say(ana, 'score');
    log('4', sheet);
    expect(sheet).toMatch(/Work +clerk at the testbed transit/);
  }, 120_000);

  it('step 5 [player] — on a second character the header names the Compact character', async () => {
    const second = await at(ana.handle, PLAZA, { characters: 2, character: 1 });
    const sheet = await say(second, 'score');
    log('5', sheet);
    expect(sheet).toMatch(/speaks for your account in the Compact \(`player compact` to change\)/);
    second.close();
  }, 120_000);

  it('step 6 [player ×2] — another player: their card, no glance, no standing', async () => {
    const stranger = await traveller('stranger', SHOP);
    const card = await say(stranger, `score ${anaAddress}`);
    log('6', card);
    expect(card).toMatch(/renown: \w+/); // her card, not a refusal
    expect(card).not.toMatch(/Body +|Carrying +|Money +|Your standing/);
    stranger.close();
  }, 120_000);

  it('step 7 [player] — an NPC to a player: the public card only', async () => {
    ana = await move(ana, PLAZA);
    const card = await say(ana, 'score greeter');
    log('7', card);
    expect(card).not.toMatch(/You author|Body +|Money +/);
  }, 120_000);

  it('step 8 [staged] — the testbed\'s author reads its NPC whole, in its own pronouns', async () => {
    const card = await say(wiz, 'score greeter');
    log('8', card);
    expect(card).toMatch(/^\(You author \/world\/testbed — the whole sheet\.\)/m);
    expect(card).toMatch(/Body +\S/);
    expect(card).toMatch(/Carrying +.*(his|her|their|its) /);
    expect(card).toMatch(/Work +\S/);
    expect(card).not.toMatch(/Your standing/);
    void GREETER;
  }, 120_000);

  it('step 9 [player] — profile is not a verb', async () => {
    const out = await say(ana, 'profile greeter');
    log('9', out);
    expect(out).toMatch(/profile/i);
    expect(out).not.toMatch(/renown|regard/i);
  }, 120_000);

  it('step 10 [player] — the board: a free stop, a priced stop with its parts, a stop not on the pass', async () => {
    // Staged: the works and the hall on the pass, by `tpa register` there.
    ana = await move(ana, WORKS);
    expect(await say(ana, 'tpa register')).toMatch(/Your pass records The Works\./);
    ana = await move(ana, HALL);
    expect(await say(ana, 'tpa register')).toMatch(/Your pass records The Hall\./);
    ana = await move(ana, PLAZA);
    const board = await say(ana, 'tpa');
    log('10', board);
    expect(board).toMatch(/^Departures — /m);
    expect(board).toMatch(/The Works +free +✓/);
    expect(board).toMatch(/The Hall +⊙[\d.]+ +✓/);
    expect(board).toMatch(/The Yard +⊙[\d.]+ +✗ not yet — reach it once on foot, or ride on a ticket/);
    expect(board).toMatch(/Mana is on the gate's meter \(`teleport <stop> --channel` to bring your own\)\./);
    expect(board).toMatch(/Ride with `teleport <stop>`\./);
    const parts = /The Hall ⊙([\d.]+): gate ([\d.]+) · network ([\d.]+) · arrival ([\d.]+) · mana ([\d.]+)/.exec(board);
    expect(parts, board).toBeTruthy();
    const [, total, ...p] = parts!.map(Number);
    const sum = p.reduce((a, b) => a + b, 0);
    // Coin and card both pay exact (one coin at the hundredth) — the parts sum to the price.
    expect(Math.abs(sum - total!)).toBeLessThan(1);
  }, 180_000);

  it('step 11 [player] — a paid ride takes the board\'s fare; nothing is recorded', async () => {
    const board = await say(ana, 'tpa');
    const fare = fareOn(board, 'The Hall');
    const before = balanceOn(await say(ana, 'score'));
    const rode = await say(ana, 'teleport hall');
    log('11', rode);
    expect(rode).not.toMatch(/Your pass records/);
    const after = balanceOn(await say(ana, 'score'));
    expect(Number((before - after).toFixed(2))).toBe(fare);
  }, 180_000);

  it('step 12 [player] — tpa register: already; at a departures-only terminal, refused', async () => {
    ana = await move(ana, HALL);
    expect(await say(ana, 'tpa register')).toMatch(/Your pass already has The Hall\./);
    ana = await move(ana, LOT);
    expect(await say(ana, 'tpa register')).toMatch(/This terminal only sends — there's nothing to record\./);
  }, 120_000);

  it('step 13 [player] — register is not a verb; bare teleport asks where', async () => {
    ana = await move(ana, PLAZA);
    const reg = await say(ana, 'register');
    log('13 register', reg);
    expect(reg).not.toMatch(/records|registered/i);
    expect(await say(ana, 'teleport')).toMatch(/Teleport where\? Name a stop — at a terminal, `tpa` reads the board\./);
    ana = await move(ana, APPROACH);
    const away = await say(ana, 'teleport');
    expect(away).toMatch(/Teleport where\?/);
    expect(away).not.toMatch(/tpa/);
  }, 120_000);

  it('step 14 [staged] — no pass: the board says so and still shows every fare; tpa register refuses', async () => {
    const bare = await standIn(PLAZA, 'fh-nopass');
    opened.push(bare);
    await bare.drainProse();
    log('14 i', await say(bare, 'i'));
    const board = await say(bare, 'tpa');
    log('14', board);
    if (!/You carry no travel pass/.test(board)) {
      // A fresh body that carries a phone has a pass: put the carriers down.
      await say(bare, 'drop phone');
      await say(bare, 'drop card');
    }
    const again = await say(bare, 'tpa');
    expect(again).toMatch(/You carry no travel pass — your phone shows it; without one you can read the board but not ride\./);
    expect(again).toMatch(/The Hall +⊙[\d.]+/);
    expect(again).not.toMatch(/✗/);
    expect(await say(bare, 'tpa register')).toMatch(/This terminal only sends|You carry no travel pass to record onto\./);
    bare.close();
  }, 120_000);

  it('step 15 [staged] — beyond means: the priced stop reads ✗ you can\'t cover it, and the ride is refused', async () => {
    const poor = await traveller('poor', HALL);
    expect(await say(poor, 'tpa register')).toMatch(/Your pass records The Hall\./);
    const moved = await move(poor, PLAZA);
    await say(moved, 'drop coins');
    const board = await say(moved, 'tpa');
    log('15', board);
    expect(board).toMatch(/The Hall +⊙[\d.]+ +✗ you can't cover it/);
    const rode = await say(moved, 'teleport hall');
    expect(rode).toMatch(/can't cover the fare/);
    moved.close();
  }, 180_000);

  it('step 16 [player] — a ticket at the window, from the clerk on shift; nobody, nowhere, beyond means', async () => {
    ana = await move(ana, SHOP);
    log('16 clock', await say(ana, 'clock on'));
    buyer = await traveller('buyer', SHOP);
    buyer.close();
    await fundedAccount(buyer.handle, 60);
    buyer = await at(buyer.handle, SHOP);
    const before = balanceOn(await say(buyer, 'score'));
    const sold = await say(buyer, 'tpa ticket yard');
    log('16', sold);
    expect(sold).toMatch(/prints you a ticket to The Yard from Plaza Gate for ⊙[\d.]+\./);
    const paid = Number(/for ⊙([\d.]+)\./.exec(sold)![1]);
    expect(Number((before - balanceOn(await say(buyer, 'score'))).toFixed(2))).toBe(paid);
    expect(await say(buyer, 'i')).toMatch(/TPA ticket \(Plaza Gate → The Yard\)/);
    // A second, for steps 18 and 19.
    expect(await say(buyer, 'tpa ticket yard')).toMatch(/prints you a ticket/);
    expect(await say(buyer, 'tpa ticket nowhere')).toMatch(/The TPA doesn't run to "nowhere" from here\./);
    const broke = await traveller('broke', SHOP);
    await say(broke, 'drop coins');
    expect(await say(broke, 'tpa ticket yard')).toMatch(/You can't cover ⊙[\d.]+\./);
    broke.close();
    log('16 clock off', await say(ana, 'clock off'));
    expect(await say(buyer, 'tpa ticket yard')).toMatch(/Nobody's selling tickets right now\./);
  }, 240_000);

  it('step 17 [player] — the board says ✓ ticket; the ride takes it and records the stop, once', async () => {
    buyer = await move(buyer, PLAZA);
    const board = await say(buyer, 'tpa');
    log('17 board', board);
    expect(board).toMatch(/The Yard +⊙[\d.]+ +✓ ticket/);
    const rode = await say(buyer, 'teleport yard');
    log('17', rode);
    // ⭐ W9: the ride is its own news — nothing says the ticket was handed
    // over; the inventory below shows it was taken.
    expect(rode).not.toMatch(/hand over/);
    expect(rode).toMatch(/Your pass records The Yard\./);
    expect(await say(buyer, 'teleport plaza')).not.toMatch(/records/);
    const again = await say(buyer, 'teleport yard');
    expect(again).not.toMatch(/hand over|records/);
    expect(await say(buyer, 'i')).toMatch(/TPA ticket \(Plaza Gate → The Yard\)/); // the second is kept
  }, 180_000);

  it('step 18 [staged] — a bearer ticket rides for whoever holds it; at the wrong gate it is refused by name', async () => {
    // The kept ticket, handed on.
    const friend = await traveller('friend', SHOP);
    buyer = await move(buyer, SHOP);
    log('18 give', await say(buyer, `give ticket to ${await addressOf(friend)}`));
    expect(await say(friend, 'i')).toMatch(/TPA ticket/);
    // At the hall's gate, which runs to the yard too: not this ticket's gate.
    const f2 = await move(friend, HALL);
    expect(await say(f2, 'teleport yard')).toMatch(/That ticket is for Plaza Gate\./);
    expect(await say(f2, 'i')).toMatch(/TPA ticket/);
    const f3 = await move(f2, PLAZA);
    const rode = await say(f3, 'teleport yard');
    log('18', rode);
    // The ride took it (W9: nothing says so; the inventory does).
    expect(await say(f3, 'i')).not.toMatch(/TPA ticket/);
    f3.close();
  }, 180_000);

  it('step 19 [staged] — after a restart: a held ticket still rides; both recorded stops are still ✓; money and work as before', async () => {
    // One more ticket, held across the restart.
    ana = await move(ana, SHOP);
    await say(ana, 'clock on');
    buyer = await move(buyer, SHOP);
    expect(await say(buyer, 'tpa ticket yard')).toMatch(/prints you a ticket/);
    // Handed to somebody who has never been to the yard, who keeps it across the restart.
    const keeper = await traveller('keeper', SHOP);
    log('19 give', await say(buyer, `give ticket to ${await addressOf(keeper)}`));
    expect(await say(keeper, 'i')).toMatch(/TPA ticket \(Plaza Gate → The Yard\)/);
    const money = balanceOn(await say(buyer, 'score'));
    const work = /Work +(.*)/.exec(await say(ana, 'score'))?.[1];
    ana.close();
    buyer.close();
    keeper.close();
    await restartWorld();
    wiz = await standIn(PLAZA, 'fh-wiz2', { committees: [TESTBED] });
    opened.push(wiz);
    ana = await at(ana.handle, PLAZA);
    const board = await say(ana, 'tpa');
    log('19 board', board);
    expect(board).toMatch(/The Hall +⊙[\d.]+ +✓/); // by tpa register
    expect(/Work +(.*)/.exec(await say(ana, 'score'))?.[1]).toBe(work);
    buyer = await at(buyer.handle, PLAZA);
    expect(balanceOn(await say(buyer, 'score'))).toBe(money);
    const yardBoard = await say(buyer, 'tpa');
    expect(yardBoard).toMatch(/The Yard +⊙[\d.]+ +✓/); // recorded by a ticket ride (step 17)
    // The kept ticket still rides, and records the stop.
    const k = await at(keeper.handle, PLAZA);
    expect(await say(k, 'i')).toMatch(/TPA ticket \(Plaza Gate → The Yard\)/);
    const rode = await say(k, 'teleport yard');
    log('19 ride', rode);
    expect(rode).toMatch(/Your pass records The Yard\./);
    expect(await say(k, 'i')).not.toMatch(/TPA ticket/);
    void BANK;
    void uniqueHandle;
  }, 600_000);
});

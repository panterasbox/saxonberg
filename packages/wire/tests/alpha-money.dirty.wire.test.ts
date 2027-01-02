/**
 * ⭐⭐ The alpha's money: this build's drive, grown wave by wave.
 *
 * W5: a place's coffers by hand. Everything is typed by a player over the wire,
 * and read back in the approved words. ⭐ Every step ends with the Governor's
 * `reserve supply`, which must say that the four sums agree.
 *
 * W9: the alpha's real places, first, on a world nobody has put money into: the
 * requirements' steps 1, 2, 3, 5, 6, 8, 10 and 13 at Dave's Bar, on Market Street
 * and at the treasury. ⚠ Two things are staged, and W8 and W10 end both: the
 * three settings that make money by themselves are set to nothing first, and a
 * newcomer's 50 is the Minister's to give.
 *
 * W5: a place's coffers by hand, every refusal among them.
 *
 * W7: a shift, its wage set aside before it is worked, at the testbed's toll. It
 * has what the bar cannot be asked to show: a seat two players may take, a hand
 * with no bank, and a wage big enough to tell an hour from two.
 */

import { afterAll, afterEach, beforeAll, describe as suite, expect, it } from 'vitest';
import WebSocket from 'ws';
import { SERVER_URL, Session, advanceWorldClock, declareFile, expectOk, fundedAccount, nourishCast, restartWorld, stage, storedRows, uniqueHandle } from '../src/harness';

declareFile({
  file: 'alpha-money.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'panterasbox-lounge', 'eternal-city', 'saxonberg', 'tpa'],
  dirtyReason: 'wants a world nobody has put money into; makes money, and leaves some of it in the bar’s coffers; seats players among those who hold the lounge and the testbed’s annex, and one behind the bar',
});

/** The testbed's annex: ground with a holder, and no house. */
const LOT = '/world/testbed/annex/place/lot';
/** A part of Saxonberg, which pays from the treasury. */
const COURT = '/world/saxonberg/courthouse/place/courthouse';
const GROUP = '/world/terminus/groups/testbed-annex';

let governor: Session;
/** Holds the lot. */
let mara: Session;
/** Holds nothing. Banks. */
let ben: Session;
/** Holds nothing, and has no bank. */
let cleo: Session;
const name: Record<'mara' | 'ben' | 'cleo', string> = { mara: uniqueHandle('mara'), ben: uniqueHandle('ben'), cleo: uniqueHandle('cleo') };

/** The Governor's, who is signed in again after a restart. */
const office = { gov: uniqueHandle('gov') };

/** Typed, and everything it said. */
const says = (s: Session, line: string): Promise<string> => s.prose(line);

/** A figure off the line that says what these coffers hold. */
function holds(said: string): number {
  const found = /holds ([\d,.]*\d)/.exec(said)?.[1];
  if (found === undefined) throw new Error(`no figure in ${JSON.stringify(said)}`);
  return Number(found.replace(/,/g, ''));
}

/** The four sums, off `reserve supply`. */
async function sums(): Promise<{ coffers: number; players: number; jobs: number; total: number }> {
  let said = await says(governor, 'reserve supply');
  // A body saved while the records were being read leaves a count that could not be
  // finished, and no line: counted again. ⛔ One that says they do not agree is an answer.
  for (let i = 0; i < 5 && !said.includes('Coffers '); i++) said = await says(governor, 'reserve supply');
  const m = /Coffers ([\d,.]+) · with players ([\d,.]+) · held for jobs ([\d,.]+) · elsewhere ([\d,.]+)\. Put in: ([\d,.]*\d)\. They agree\./.exec(said);
  expect(m, said).not.toBeNull();
  const [coffers, players, jobs, elsewhere, put] = m!.slice(1).map((f) => Number(f.replace(/,/g, '')));
  expect(Math.round((coffers! + players! + jobs! + elsewhere!) * 100)).toBe(Math.round(put! * 100));
  return { coffers: coffers!, players: players!, jobs: jobs!, total: put! };
}

/** Sign `who` in again, somewhere else. */
async function at(who: 'mara' | 'ben' | 'cleo', place: string, opts: object = {}): Promise<Session> {
  return Session.open(name[who], { startLocation: place, ...opts });
}

/** Everybody who holds the lot. */
async function rollOf(s: Session): Promise<string> {
  return says(s, `group show ${GROUP}`);
}

/** The Governor's seat, at the Court, which pays from the treasury. */
async function seatGovernor(): Promise<void> {
  governor = await Session.open(office.gov, { startLocation: COURT, offices: ['central-bank-governor'] });
}

beforeAll(seatGovernor, 600_000);

afterAll(() => {
  for (const s of [governor, mara, ben, cleo]) s?.close();
});

/** ⭐ Step 14 of the requirements' drive: after every step, the sums agree. */
afterEach(async () => {
  await sums();
}, 900_000);

/** What they are called at the start of a line. */
let called = '';
/** What the lot's coffers should hold now: kept beside each act, and read back. */
let kept = 0;
const n = (units: number): string => units.toLocaleString('en-US');
/** The approved line's tail. */
const now = (): string => `${called} holds ${n(kept)}.`;

/** The most any one of `s`'s accounts, or their hand, holds: what `put` tells somebody who asks too much. */
async function mostOf(s: Session): Promise<number> {
  const said = await says(s, 'coffers put 900000 "too much"');
  const have = /^You have ([\d,.]*\d)\.$/m.exec(said.trim())?.[1];
  expect(have, said).toBeDefined();
  return Number(have!.replace(/,/g, ''));
}

const BAR = '/world/lounge/place/bar';
const LOUNGE = '/world/lounge/place/lounge';
const CARTER = '/world/eternal-city/trade-court/agent/carter';
const BRANCH = '/world/eternal-city/goodkin/place/goodkin';
const TREASURY = '/compact/executive/organization/treasury';
const cents = (x: number): number => Math.round(x * 100) / 100 || 0;

suite('⭐⭐ the alpha’s places (requirements’ drive 1, 2, 3, 5, 6, 8, 10, 13)', () => {
  /** Holds the lounge, and so the bar. */
  let holder: Session;
  /** Keeps the treasury. */
  let minister: Session;
  /** Somebody in for a drink, who banks at Goodkin. */
  let guest: Session;
  /** Works there. */
  let hand: Session;
  const people = { holder: uniqueHandle('dora'), minister: uniqueHandle('fisc'), guest: uniqueHandle('ned'), hand: uniqueHandle('joan') };

  /** Put three of them where a step wants them. */
  async function stand(where: { holder: string; guest: string; hand: string }): Promise<void> {
    for (const s of [holder, guest, hand]) s.close();
    holder = await Session.open(people.holder, { startLocation: where.holder });
    guest = await Session.open(people.guest, { startLocation: where.guest });
    hand = await Session.open(people.hand, { startLocation: where.hand });
  }
  async function signIn(): Promise<void> {
    holder = await Session.open(people.holder, { startLocation: BAR, committees: ['/world/lounge'] });
    minister = await Session.open(people.minister, { startLocation: COURT, offices: ['minister-of-finance'] });
    guest = await Session.open(people.guest, { startLocation: BAR });
    hand = await Session.open(people.hand, { startLocation: BAR });
  }
  const bar = async (): Promise<number> => holds(await says(holder, 'coffers'));
  const treasury = async (): Promise<number> => holds(await says(minister, 'coffers'));
  /** What the bar has put aside for the jobs it has posted and not yet paid. */
  async function posted(): Promise<number> {
    const held = storedRows('bank_accounts', { owner: { $regex: '^contract:' } });
    const theirs = orders();
    return held.filter((a) => theirs.some((o) => a.accountId === o.escrowAccountId)).reduce((sum, a) => sum + Number(a.balance), 0) / 100;
  }
  /** Every job the bar has posted. */
  const orders = (): Record<string, unknown>[] => storedRows('contracts', { 'issuer.templatePath': '/world/lounge/idea/business' });
  /** All of it: in the coffers, or set aside out of them. ⚠ Its keeper orders on her own beat, so a figure of one alone is only ever a moment's. */
  async function ofBar(): Promise<number> {
    for (;;) {
      const [before, held, after] = [await bar(), await posted(), await bar()];
      if (before === after) return cents(before + held);
    }
  }
  const waitingFor = async (what: string, done: () => Promise<boolean>, forMs: number): Promise<void> => {
    for (const until = Date.now() + forMs; Date.now() < until; ) {
      if (await done()) return;
      await holder.listen(5_000);
    }
    throw new Error(`waited ${forMs / 1000} s for ${what}`);
  };

  beforeAll(async () => {
    await signIn();
    // ⚠ W8 and W10 delete what these set to nothing: until then each makes money, or gives it, by itself.
    for (const row of ['reserve.stagedFloat', 'reserve.moneyPerActiveMember']) expectOk(await governor.cmd(`reserve set ${row} 0`));
    expectOk(await minister.cmd('treasury set treasury.arrivalPrincipal 0'));
  }, 2_400_000);
  afterAll(() => {
    for (const s of [holder, minister, guest, hand]) s?.close();
  });

  it('⭐⭐ a world nobody has put money into: no money anywhere, and the bar’s people at work', async () => {
    expect((await sums()).total).toBe(0);
    const opening = await says(holder, 'coffers');
    expect(opening).toContain("Dave's Bar holds 0 zorkmids.");
    // ⭐ In the bar it is the bar's own, and from the lounge it is another's.
    expect(opening).not.toContain('This ground pays from');
    expect(await says(minister, 'coffers')).toMatch(/The treasury holds 0 zorkmids\./i);
    await advanceWorldClock('7 hours');
    const room = await says(guest, 'look');
    const page = await says(holder, 'coffers');
    console.log(`alpha-money: the bar with nothing in it\n${room}\n${page}\n${await says(guest, 'job ads')}\n${await says(guest, 'job')}`);
    expect(room).toMatch(/Tolla|Ambrose|Wren|Bev|Jory|bartender/);
    expect(page).toMatch(/Paid out and straight back today: [\d.,]+ \(.*wages/);
    expect([await bar(), (await sums()).total]).toEqual([0, 0]);
    // It has ordered nothing it cannot pay for.
    expect(orders()).toEqual([]);
  }, 2_400_000);

  it('⭐⭐ step 1: the two sums are put in by hand, straight into the places’ coffers, and the book says who and why', async () => {
    const said = await says(governor, `reserve override 1000 to "dave's bar" "to open with"`);
    expect(said).toContain("into Dave's Bar's account");
    expect(await says(governor, `reserve override 5000 to ${TREASURY} "for a hundred newcomers"`)).toContain("into the treasury's account");
    const now = await sums();
    expect([cents(now.coffers + now.jobs), now.players, now.total]).toEqual([6_000, 0, 6_000]);
    expect([await ofBar(), await treasury()]).toEqual([1_000, 5_000]);
    const book = await says(holder, 'coffers book');
    const theirs = await says(minister, 'coffers book');
    console.log(`alpha-money: put in\n${said}\n${book}\n${theirs}`);
    expect(book).toMatch(/to open with \+1,000/);
    expect(theirs).toMatch(/for a hundred newcomers \+5,000/);
  });

  it('⭐ everybody on that ground is told whose they pay from; nobody else reads them', async () => {
    guest.close();
    guest = await Session.open(people.guest, { startLocation: BRANCH });
    expect(await says(guest, 'coffers')).toContain("This ground pays from the treasury's coffers. You are not a member there.");
    hand.close();
    hand = await Session.open(people.hand, { startLocation: '/world/eternal-city/grocer/place/grocer' });
    expect(await says(hand, 'coffers')).toContain("This ground pays from Dave's Bar's coffers. You are not a member there.");
    hand.close();
    hand = await Session.open(people.hand, { startLocation: BAR });
    expect(await says(hand, 'coffers')).toContain('You are not a member here.');
  });

  it('⛔ a company’s commands send you to the coffers', async () => {
    guest.close();
    guest = await Session.open(people.guest, { startLocation: BAR });
    for (const s of [holder, guest]) {
      for (const line of ['house draw 5', 'house book', 'house pnl', `house payroll ${people.hand} 5`]) {
        expect(await says(s, line), line).toContain("Dave's Bar is paid from its coffers. Type `coffers`.");
      }
    }
  });

  it('⛔⛔ step 13: the Minister spends no other ground’s money, and the Land Bank has no account for a person', async () => {
    const before = [await ofBar(), await treasury()];
    for (const from of ['"dave\'s bar"', '/world/eternal-city/grocer']) {
      expect(await says(minister, `treasury appropriate 10 to ${TREASURY} --from ${from}`)).toContain("That is Dave's Bar's money, and not the Compact's. Money Act 1.3.");
    }
    guest.close();
    guest = await Session.open(people.guest, { startLocation: BRANCH });
    const no = 'The Land Bank keeps money for ground and not for people. Goodkin, on Market Street, will have you.';
    expect(await says(guest, 'bank open at "land bank"')).toContain(no);
    expect(await says(guest, 'bank')).not.toMatch(/Your balance/);
    expect([await ofBar(), await treasury()]).toEqual(before);
  });

  it('⭐⭐ step 2: a night with nobody there: wages and stock are paid, and the bar has its thousand', async () => {
    // Nobody in the bar: one of them in the lounge, whose ground pays from the bar's too, and
    // one on the dock, or there is no street for its carrier to work.
    await stand({ holder: LOUNGE, guest: '/world/eternal-city/trade-court/place/trade-court', hand: LOUNGE });
    expect(await says(holder, 'coffers')).toMatch(/This ground pays from Dave's Bar's coffers\.\s+Dave's Bar holds/);
    const start = await treasury();
    for (let h = 0; h < 24; h += 6) await advanceWorldClock('6 hours');
    // ⭐ Its opening orders are up, out of its coffers.
    const onBoard = await posted();
    console.log(`alpha-money: a night on, ${onBoard} is set aside for its orders\n${await says(holder, 'coffers')}\n${await says(holder, 'job')}`);
    expect(orders().length).toBeGreaterThanOrEqual(4);
    expect(await ofBar()).toBe(1_000);
    // ⭐ And the street's carrier goes to fill them: what he buys, and his ride, are lines that come straight back.
    // ⚠ [staged] Fed and warm, as the clock jumped over his meals, and he sees to himself first. ⚠ He buys and he
    // rides, and does not yet find his way from the lounge to the bar's bench (#487).
    await nourishCast(CARTER);
    const founder = await Session.open('founder', { startLocation: LOUNGE, wizard: true });
    expectOk(await founder.cmd('testharness air-pin 296 --at /world/eternal-city/trade-court/place/trade-court'));
    founder.close();
    await waitingFor('the carter to buy and to ride', async () => ['a purchase', 'TPA fare'].every((memo) => storedRows('bank_ledger', { memo, toParty: CARTER }).length > 0), 1_800_000);
    const page = await says(holder, 'coffers');
    const book = await says(holder, 'coffers book');
    console.log(`alpha-money: and the carter out\n${page}\n${book}`);
    expect(await ofBar()).toBe(1_000);
    expect(page).toMatch(/Paid out and straight back today: [\d.,]+ \(.*stock/);
    expect(book).toMatch(/the carter, a purchase [\d.,]+/);
    // ⚠ Power bought in leaves the world, out of the treasury: never out of the bar's.
    const spent = cents(start - (await treasury()));
    console.log(`alpha-money: the night's power cost the treasury ${spent}`);
    expect(spent).toBeGreaterThanOrEqual(0);
    expect(spent).toBeLessThan(50);
  }, 3_600_000);

  it('⭐⭐ step 3: somebody buys a gin and tonic: three less to them, and three more between the bar and the Compact', async () => {
    await stand({ holder: BAR, guest: BRANCH, hand: BAR });
    expectOk(await guest.cmd('bank open'));
    expect(await says(minister, `treasury appropriate 50 to ${people.guest}`)).toMatch(/appropriates 50/);
    guest.close();
    guest = await Session.open(people.guest, { startLocation: BAR });
    const before = { bar: await ofBar(), fisc: await treasury(), players: (await sums()).players };
    const said = await says(guest, 'order gin-tonic');
    await waitingFor('the drink', async () => /gin|highball|tonic/i.test(await says(guest, 'inventory')), 600_000);
    const after = { bar: await ofBar(), fisc: await treasury(), players: (await sums()).players };
    const page = await says(holder, 'coffers');
    console.log(`alpha-money: a drink: ${said.trim()}\n${JSON.stringify({ before, after })}\n${page}`);
    expect(cents(before.players - after.players)).toBe(3);
    const toBar = cents(after.bar - before.bar);
    const toCompact = cents(after.fisc - before.fisc);
    expect(cents(toBar + toCompact)).toBe(3);
    expect([toBar, toCompact]).toEqual([2.76, 0.24]);
    expect(page).toContain(`${people.guest}, a gin and tonic +3`);
  }, 2_400_000);

  it('⭐⭐ step 5: a shift behind the bar is paid by the hour, from the bar’s coffers', async () => {
    expectOk(await hand.cmd('introduce'));
    // ⚠ [staged] Dave does the hiring, every seat behind the bar is filled, and no player holds his say.
    await stage('/world/lounge/idea/business', 'appoint', { $character: people.hand }, 'bartender');
    const before = await ofBar();
    expect(await says(hand, 'clock on')).toContain("You clock on at Dave's Bar.");
    expect(await ofBar()).toBe(cents(before - 1));
    await advanceWorldClock('2 hours');
    const off = await says(hand, 'clock off');
    const paid = Number(/Your wage, ⊙([\d.]+), is paid to you in coin/.exec(off)?.[1]);
    const page = await says(holder, 'coffers');
    console.log(`alpha-money: ${off.trim()}\n${page}`);
    expect(paid).toBeGreaterThanOrEqual(2);
    expect(paid).toBeLessThan(3);
    expect(await ofBar()).toBe(cents(before - paid));
    expect(page).toContain(`${people.hand}, a shift -${paid}`);
  }, 2_400_000);

  it('⛔⛔ a buyer who is not a player tries, on their own beat, to pay people with the bar’s money, and is refused', async () => {
    const stager = await Session.open(uniqueHandle('stager'), { startLocation: BAR, committees: ['/world/testbed'] });
    const made = await says(stager, 'clone /world/testbed/agent/unseated/free-handed --here');
    const id = /→ [^(]*\(([^)]+)\)/.exec(made)?.[1];
    expect(id, made).toBeTruthy();
    await stage('/world/lounge/idea/business', 'appoint', { $stuff: id }, 'head-bartender');
    const before = { bar: await ofBar(), players: (await sums()).players };
    // Nobody reads what a buyer with no hands on a keyboard is told: it is kept for whoever holds the ground.
    const refusals = (): string[] => storedRows('diagnostics', { channel: 'call-security', path: '/world/lounge/idea/business' }).map((d) => String(d.message));
    await waitingFor('the refusal', async () => refusals().length > 0, 900_000);
    expect(refusals()[0]).toMatch(/^a payment out of the coffers of .* was refused: a seat buys stock and posts orders, and never pays a person \(\/world\/testbed\/agent\/unseated\/free-handed, /);
    console.log(`alpha-money: the free-handed buyer\n${refusals().join('\n')}\n${await says(holder, 'coffers book')}`);
    expect({ bar: await ofBar(), players: (await sums()).players }).toEqual(before);
    expectOk(await stager.cmd(`destruct #${id}`));
    stager.close();
  }, 2_400_000);

  it('⭐⭐ step 6: whoever holds it takes some out, and no more than there is', async () => {
    const had = await ofBar();
    expect(await says(holder, 'coffers take 200 "a new sign"')).toMatch(/Taken: 200, for a new sign\. Dave's Bar holds [\d.,]+\./);
    const said = await says(holder, 'coffers take 5000 "why not"');
    expect(said).toMatch(/Dave's Bar holds [\d.,]+\./);
    expect(said).not.toContain('Taken');
    expect(await ofBar()).toBe(cents(had - 200));
  });

  it('⭐⭐ step 8: the coffers are emptied: no player has a shift, and the bar stays open with its people at work', async () => {
    // ⚠ Her keeper may order between the look and the take: then it is asked again.
    let took = '';
    for (let i = 0; i < 5 && !took.includes("Dave's Bar holds 0."); i++) took = await says(holder, `coffers take ${await bar()} "everything"`);
    expect(took).toContain("Dave's Bar holds 0.");
    expect(await says(hand, 'clock on')).toContain('The coffers cannot cover your shift, so there is no work today.');
    await advanceWorldClock('2 hours');
    const room = await says(hand, 'look');
    const page = await says(holder, 'coffers');
    console.log(`alpha-money: the bar emptied\n${room}\n${page}\n${await says(hand, 'job ads')}`);
    expect(room).toMatch(/Tolla|Ambrose|Wren|Bev|Jory|bartender/);
    // Open: and what somebody pays there is the first thing in them again.
    const had = await ofBar();
    await says(guest, 'order gin-tonic');
    await waitingFor('the sale', async () => (await ofBar()) > had, 600_000);
    expect(cents((await ofBar()) - had)).toBe(2.76);
  }, 2_400_000);

  it('⭐⭐ step 10: the world stops in the middle of a shift there: nothing lost, nothing paid twice', async () => {
    expect(await says(holder, 'coffers put 100 "to start again"')).toContain("Dave's Bar holds");
    const before = await ofBar();
    expect(await says(hand, 'clock on')).toContain("You clock on at Dave's Bar.");
    await advanceWorldClock('90 minutes');
    await sums();
    const stop = await restartWorld();
    await seatGovernor();
    await signIn();
    const off = await says(hand, 'clock off');
    const paid = Number(/Your wage, ⊙([\d.]+), is paid to you in coin/.exec(off)?.[1]);
    console.log(`alpha-money: a stop at the bar (${JSON.stringify(stop)}): ${off.trim()}`);
    expect(paid).toBeGreaterThanOrEqual(1.5);
    expect(paid).toBeLessThan(3);
    expect(await ofBar()).toBe(cents(before - paid));
    expect(await says(hand, 'clock off')).toContain("You're not on shift.");
  }, 3_600_000);
});

/** Ground nobody trades on, so that nothing moves there but what the drive moves. */
suite('coffers, by hand (requirements § The surface)', () => {
  beforeAll(async () => {
    await fundedAccount(name.mara, 1_500, 'the drive');
    await fundedAccount(name.ben, 50, 'the drive');
    // ⚠ All of them before the Governor: each borrows the seat, and leaves it empty.
    await fundedAccount(who.reeve, 500, 'the drive');
    await fundedAccount(who.hand, 1, 'the drive');
    governor.close();
    await seatGovernor();
    mara = await at('mara', LOT, { committees: ['/world/testbed/annex'] });
    ben = await at('ben', LOT);
    cleo = await at('cleo', LOT);
    // Strangers have no name to be paid by.
    for (const s of [mara, ben, cleo]) expectOk(await s.cmd('introduce'));
    console.log(`alpha-money: the lot is held by: ${await rollOf(mara)}`);
  }, 600_000);

  it('its help is there to read', async () => {
    const help = await says(ben, 'help coffers');
    expect(help).toContain('coffers put');
    expect(help).toMatch(/Anybody may put money in/);
  });

  it('⭐ bare `coffers` says what there is, to one who holds the ground', async () => {
    const said = await says(mara, 'coffers');
    kept = holds(said);
    called = /^(.*) holds /m.exec(said)![1]!.trim();
    expect(said).toContain(`${called} holds ${n(kept)} zorkmids.`);
  });

  it('⭐ anybody puts in, out of their bank', async () => {
    const before = await sums();
    kept += 1_000;
    expect(await says(mara, 'coffers put 1,000 "to open the bar"')).toContain(`Put in: 1,000, for opening the bar. ${now()}`);
    kept += 20;
    expect(await says(ben, 'coffers put 20 "for the roof"')).toContain(`Put in: 20, for the roof. ${now()}`);
    const after = await sums();
    expect([after.coffers - before.coffers, after.players - before.players, after.total]).toEqual([1_020, -1_020, before.total]);
  });

  it('⛔ and is told what they have, where neither bank nor hand covers it', async () => {
    for (const s of [ben, cleo]) {
      const have = await mostOf(s);
      expect(await says(s, `coffers put ${have + 1} "more"`)).toContain(`You have ${n(have)}.`);
    }
    expect(holds(await says(mara, 'coffers'))).toBe(kept);
  });

  it('⛔ nobody but those who hold the ground reads it, or takes from it', async () => {
    for (const line of ['coffers', 'coffers book', 'coffers take 5 "why not"', `coffers pay ${name.cleo} 5 "why not"`]) {
      const said = await says(ben, line);
      expect(said, line).toContain('You are not a member here.');
      expect(said, line).not.toMatch(/holds/);
    }
  });

  it('⭐ whoever holds it takes some out, and no more than there is', async () => {
    kept -= 200;
    expect(await says(mara, 'coffers take 200 "a new sign"')).toContain(`Taken: 200, for a new sign. ${now()}`);
    const said = await says(mara, `coffers take ${kept + 1} "why not"`);
    expect(said).toContain(now());
    expect(said).not.toContain('Taken');
  });

  it('⛔ and says what it is for, and how much', async () => {
    for (const line of ['coffers take 5', 'coffers take 5 ""', 'coffers put 5', `coffers pay ${name.ben} 5`]) {
      expect(await says(mara, line), line).toContain('Say what it is for.');
    }
    expect(await says(mara, 'coffers take lots "a party"')).toMatch(/How much\?/);
    expect(holds(await says(mara, 'coffers'))).toBe(kept);
  });

  it('⭐ a player with a bank is paid into it', async () => {
    const before = await sums();
    kept -= 20;
    expect(await says(mara, `coffers pay ${name.ben} 20 "found the missing keg"`)).toContain(`has 20, for finding the missing keg. ${now()}`);
    const after = await sums();
    expect([after.coffers - before.coffers, after.players - before.players]).toEqual([-20, 20]);
  });

  it('⭐ one with no bank gets it in coin, if they are here; and coin in the hand goes in as money in a bank does', async () => {
    const had = await mostOf(cleo);
    kept -= 15;
    expect(await says(mara, `coffers pay ${name.cleo} 15 "a song"`)).toContain(`has 15, for a song. ${now()}`);
    expect(await mostOf(cleo)).toBe(had + 15);
    kept += 5;
    expect(await says(cleo, 'coffers put 5 "half a song back"')).toContain(now());
    expect(await mostOf(cleo)).toBe(had + 10);
  });

  it('⛔ and nothing, if they are somewhere else', async () => {
    expectOk(await mara.cmd(`contacts add ${name.cleo} friends`));
    cleo.close();
    cleo = await at('cleo', COURT);
    expect(await says(mara, `coffers pay ${name.cleo} 15 "another"`)).toContain('has no bank account, and is not here to be handed it.');
    expect(holds(await says(mara, 'coffers'))).toBe(kept);
  });

  it('⛔ nobody there is by that name', async () => {
    expect(await says(mara, 'coffers pay zzyzx 5 "why"')).toContain("There's no one called 'zzyzx' to pay.");
  });

  it('⭐ today’s lines are on it, and `coffers book` has every one with its act', async () => {
    const said = await says(mara, 'coffers');
    // The spaces as they were sent: a drive's prose folds them.
    const sent = mara.allFrames().map((f) => f.body).join('\n');
    expect(said).toContain(`${name.mara}, a new sign -200`);
    expect(said).toContain(`${name.ben}, found the missing keg -20`);
    expect(said).toContain(`${name.ben}, for the roof +20`);
    const book = await says(mara, 'coffers book');
    expect(book.split('\n').filter((l) => l.includes(`${name.mara}, a new sign -200 `) && /-200 \S+$/.test(l))).toHaveLength(1);
    console.log(`alpha-money: coffers\n${sent}\ncoffers book\n${book}`);
  });

  it('⭐ ground with none of its own says whose it pays from', async () => {
    expect(await says(cleo, 'coffers')).toContain("This ground pays from the treasury's coffers. You are not a member there.");
  });

  it('⛔ an agent takes nothing and pays nobody, and may put in', async () => {
    const secret = /\b(sbg_[A-Za-z0-9_-]{43})\b/.exec(await says(mara, 'token issue runner --scope read,run'))?.[1];
    expect(secret, 'a token').toBeTruthy();
    for (const line of ['coffers take 5 "why not"', `coffers pay ${name.ben} 5 "why not"`]) {
      expect(await throughToken(secret!, line), line).toMatchObject([{ kind: 'refused', reason: 'agent-refused' }]);
    }
    kept += 5;
    expect(await throughToken(secret!, 'coffers put 5 "by an agent"')).toEqual([]);
    expect(holds(await says(mara, 'coffers'))).toBe(kept);
  });

  it('⛔ with two who hold the ground, one alone takes nothing', async () => {
    ben.close();
    ben = await at('ben', LOT, { committees: ['/world/testbed/annex'] });
    expect(await says(ben, 'coffers')).toContain(`${called} holds ${n(kept)} zorkmids.`);
    for (const s of [mara, ben]) {
      expect(await says(s, 'coffers take 100 "a party"')).toContain('Somebody else has to say yes to that one.');
    }
    expect(await says(mara, `coffers pay ${name.ben} 5 "a party"`)).toContain('Somebody else has to say yes to that one.');
    expect(holds(await says(mara, 'coffers'))).toBe(kept);
  });
});

/** The house at the testbed that pays from its ground's coffers. */
const TOLL = '/world/testbed/place/toll-hut';
/** Zorkmids an hour, in the seat a player may take there. */
const RATE = 4;
const NOT_HIRING = 'Not hiring: the coffers are empty.';
const NO_WORK = 'The coffers cannot cover your shift, so there is no work today.';
const ENDS = 'The coffers cannot cover another hour, so your shift ends here. You are paid for what you worked.';

/** The toll's: who holds its ground, and two who work there. */
const who = { reeve: uniqueHandle('reeve'), hand: uniqueHandle('hand'), mate: uniqueHandle('mate') };

suite('⭐⭐ a shift, its wage set aside before it is worked (requirements’ drive 5, 8, 10)', () => {
  /** Holds the testbed. */
  let reeve: Session;
  /** Works there, and banks. */
  let hand: Session;
  /** Works there, and has no bank. */
  let mate: Session;

  async function signIn(): Promise<void> {
    reeve = await Session.open(who.reeve, { startLocation: TOLL, committees: ['/world/testbed'] });
    hand = await Session.open(who.hand, { startLocation: TOLL });
    mate = await Session.open(who.mate, { startLocation: TOLL });
  }
  const inCoffers = async (): Promise<number> => holds(await says(reeve, 'coffers'));
  const cents = (x: number): number => Math.round(x * 100) / 100 || 0;
  /**
   * What `of` has been paid, and what their shifts have taken out of the coffers: off
   * their own purse, and off the book's lines of theirs. ⚠ Not off the four sums: the
   * rest of the world goes on posting jobs and paying its own while the clock jumps.
   */
  async function shifts(of: 'hand' | 'mate'): Promise<{ paid: number; out: number }> {
    return { paid: await mostOf(of === 'hand' ? hand : mate), out: await takenFor(of) };
  }
  /** …and the second alone, which the book says whoever is signed in. */
  async function takenFor(of: 'hand' | 'mate'): Promise<number> {
    const lines = [...(await says(reeve, 'coffers book')).matchAll(new RegExp(`${who[of]}, a shift ([+-][\\d,.]*\\d)`, 'g'))];
    return cents(-lines.reduce((sum, m) => sum + Number(m[1]!.replace(/,/g, '')), 0));
  }
  /** What has moved for `of` since `before`; what is out and not paid is held for them. */
  async function since(of: 'hand' | 'mate', before: { paid: number; out: number }): Promise<{ paid: number; held: number }> {
    const now = await shifts(of);
    const paid = cents(now.paid - before.paid);
    return { paid, held: cents(now.out - before.out - paid) };
  }

  beforeAll(async () => {
    await signIn();
  }, 600_000);
  afterAll(() => {
    for (const s of [reeve, hand, mate]) s?.close();
  });

  it('⛔ with nothing in the coffers, no player is offered work, and the keeper works on', async () => {
    const all = await inCoffers();
    if (all > 0) expect(await says(reeve, `coffers take ${all} "to start from nothing"`)).toContain('holds 0.');
    expect(await says(hand, 'look')).toContain(NOT_HIRING);
    const ads = await says(hand, 'job ads');
    expect(ads).toMatch(/hand — the testbed toll: Not hiring: the coffers are empty\./);
    expect(await says(hand, 'job apply')).toContain(NOT_HIRING);
    expect(await says(hand, 'clock on')).toContain("You don't hold a job there.");
    const before = await shifts('hand');
    await advanceWorldClock('2 hours');
    expect(await says(hand, 'look')).toMatch(/toll keeper/);
    expect(await since('hand', before)).toEqual({ paid: 0, held: 0 });
  });

  it('⭐ with something in them there is work, and taking it is not yet a shift', async () => {
    expect(await says(reeve, 'coffers put 100 "to open the toll"')).toContain('holds 100.');
    expect(await says(hand, 'job ads')).toMatch(/hand — the testbed toll: hires on the spot/);
    for (const s of [hand, mate]) expect(await says(s, 'job apply')).toMatch(/taken on as hand/);
    expect((await shifts('hand')).out).toBe(0);
  });

  it('⭐⭐ step 5: the first hour is set aside as the shift starts, and it is paid by the hour', async () => {
    const before = await shifts('hand');
    expect(await says(hand, 'clock on')).toContain('You clock on at the testbed toll.');
    expect(await since('hand', before)).toEqual({ paid: 0, held: RATE });
    await advanceWorldClock('90 minutes');
    const mid = await since('hand', before);
    expect(mid.paid).toBe(0);
    expect(mid.held).toBeGreaterThan(RATE);
    expect(await says(hand, 'clock off')).toMatch(/You clock off at the testbed toll\. The wage settles to your account/);
    const done = await since('hand', before);
    expect(done.held).toBe(0);
    expect(done.paid).toBeGreaterThanOrEqual(1.5 * RATE);
    expect(done.paid).toBeLessThan(2.5 * RATE);
    const page = await says(reeve, 'coffers');
    expect(page.split('\n').filter((l) => l.includes('a shift -'))).toEqual([expect.stringContaining(`, a shift -${done.paid}`)]);
    console.log(`alpha-money: after a shift\n${page}\n${await says(reeve, 'coffers book')}`);
  });

  it('⭐ the clock jumps over several hours: each is paid, and once', async () => {
    const before = await shifts('hand');
    await says(hand, 'clock on');
    await advanceWorldClock('6 hours');
    await says(hand, 'clock off');
    const done = await since('hand', before);
    expect(done.held).toBe(0);
    expect(done.paid).toBeGreaterThanOrEqual(6 * RATE);
    expect(done.paid).toBeLessThan(7 * RATE);
    expect(await says(hand, 'clock off')).toContain("You're not on shift.");
  });

  it('⭐ with no bank it is paid in coin; and quitting part way pays what was worked', async () => {
    const before = await shifts('mate');
    await says(mate, 'clock on');
    await advanceWorldClock('30 minutes');
    expect(await says(mate, 'clock off')).toMatch(/is paid to you in coin/);
    const first = await since('mate', before);
    expect(first.held).toBe(0);
    await says(mate, 'clock on');
    await advanceWorldClock('30 minutes');
    await says(mate, 'job quit');
    const both = await since('mate', before);
    expect(both.held).toBe(0);
    expect(both.paid).toBeGreaterThan(first.paid);
    expect(await says(mate, 'job apply')).toMatch(/taken on as hand/);
  });

  it('⭐ signing out part way: one with no bank has it kept for them, and is paid as they next clock on', async () => {
    const before = await shifts('mate');
    await says(mate, 'clock on');
    await advanceWorldClock('30 minutes');
    await mate.signOut();
    // Out of the coffers, and in nobody's purse: it is held for them.
    const kept = cents((await takenFor('mate')) - before.out);
    expect(kept).toBeGreaterThanOrEqual(RATE / 2);
    expect(kept).toBeLessThan(RATE);
    mate = await Session.open(who.mate, { startLocation: TOLL });
    const had = await mostOf(mate);
    const coin = (said: string): number => Number(/Your wage, ⊙([\d.]+), is paid to you in coin/.exec(said)?.[1] ?? 0);
    expect(coin(await says(mate, 'clock on'))).toBe(kept);
    const more = coin(await says(mate, 'clock off'));
    expect(cents((await takenFor('mate')) - before.out)).toBe(cents(kept + more));
    // ⭐ Paid in coin again and again, they have one purse, and it is all of what they have (#486).
    expect((await says(mate, 'inventory')).match(/purse of coin/g)).toHaveLength(1);
    expect(await mostOf(mate)).toBe(cents(had + kept + more));
  });

  it('⭐⭐ step 8: the coffers are emptied under somebody working: paid for it all, and the shift ends; the keeper works on', async () => {
    // ⚠ Hours before 18:00 on a fresh world, when the testbed's companies pay their
    // hands' day into these coffers: that would fund the hour this step must not have.
    const before = await shifts('hand');
    expect(await says(hand, 'clock on')).toContain('You clock on');
    expect(await says(reeve, `coffers take ${await inCoffers()} "everything"`)).toContain('holds 0.');
    hand.clearCaptures();
    const heard = (): string => hand.allFrames().map((f) => f.body).join('\n');
    // ⭐ The hour already held is theirs: part way through it, past a roster pass or not, they work on.
    await advanceWorldClock('40 minutes');
    expect(heard()).not.toContain(ENDS);
    expect(await since('hand', before)).toEqual({ paid: 0, held: RATE });
    await advanceWorldClock('20 minutes');
    for (let i = 0; i < 20 && !heard().includes(ENDS); i++) await hand.listen(1_000);
    expect(heard()).toContain(ENDS);
    expect(await since('hand', before)).toEqual({ paid: RATE, held: 0 });
    expect(await says(hand, 'clock off')).toContain("You're not on shift.");
    expect(await says(hand, 'clock on')).toContain(NO_WORK);
    // A seat is open again, for anybody who looks.
    expect(await says(mate, 'job quit')).not.toBe('');
    expect(await says(hand, 'look')).toContain(NOT_HIRING);
    await advanceWorldClock('1 hour');
    expect(await says(hand, 'look')).toMatch(/toll keeper/);
    expect((await since('hand', before)).held).toBe(0);
  });

  it('⭐⭐ step 10: the world stops in the middle of a shift, as it should and as it should not: nothing lost, nothing paid twice', async () => {
    expect(await says(reeve, 'coffers put 200 "to start again"')).toContain('The testbed');
    for (const graceMs of [undefined, 0]) {
      const before = await shifts('hand');
      expect(await says(hand, 'clock on')).toContain('You clock on');
      await advanceWorldClock('90 minutes');
      await sums();
      // ⚠ A world that is killed comes back at the clock it last kept (every five minutes), and
      // an hour and a half jumped since would never have been.
      if (graceMs === 0) await hand.listen(310_000);
      const stop = await restartWorld(graceMs === undefined ? {} : { graceMs });
      governor = await Session.open(office.gov, { startLocation: COURT, offices: ['central-bank-governor'] });
      await sums();
      await signIn();
      const back = hand.allFrames().map((f) => f.body).filter((b) => /clock off/.test(b));
      const off = await says(hand, 'clock off');
      const done = await since('hand', before);
      console.log(`alpha-money: a stop (${JSON.stringify(stop)}) mid-shift; back: ${JSON.stringify(back)}; then: ${off.trim()}; ${JSON.stringify(done)}`);
      expect(done.held).toBe(0);
      // An hour and a half, and never the time the world was coming back.
      expect(done.paid).toBeGreaterThanOrEqual(1.5 * RATE);
      expect(done.paid).toBeLessThan(3 * RATE);
      expect(await says(hand, 'clock off')).toContain("You're not on shift.");
    }
  }, 6_000_000);
});

/** Type `line` through an access token, as a program does; the notes that came back. */
async function throughToken(secret: string, line: string): Promise<{ kind: string; reason?: string }[]> {
  const ws = new WebSocket(SERVER_URL().replace(/^http/, 'ws'), { headers: { authorization: `Bearer ${secret}` } });
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no answer through the token to '${line}'`)), 60_000);
      ws.once('error', reject);
      ws.on('message', (data) => {
        const frame = JSON.parse(String(data)) as { type?: string; topic?: string; forced?: boolean; outcome?: { notes: { kind: string; reason?: string }[] } };
        if (frame.topic === 'session.link') ws.send(JSON.stringify({ type: 'command', payload: { text: line } }));
        if (frame.type !== 'dispatch-response' || frame.forced) return;
        clearTimeout(timer);
        resolve(frame.outcome!.notes.filter((n) => n.kind === 'refused'));
      });
    });
  } finally {
    ws.close();
  }
}

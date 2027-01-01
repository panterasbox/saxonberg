/**
 * ⭐⭐ **The Exchange — the blocking drive, scaffold half** (the Exchange
 * build, MR !742; its requirements' § The drive — the built model is
 * `docs/subsystems/exchange.md`),
 * against the real socket, standing in the testbed and naming no locality
 * or firm. Its content half (Goodkin's app, the TPA, the dorm key, the bar)
 * rides `aether-devices.dirty.wire.test.ts`, which already names shipped
 * content.
 *
 * The drive in one sentence: *a player's apps live on their line, not on a
 * phone; installing is buying, and every refusal comes first; Messages and
 * the Wallet can't be removed and Messages survives the works going down;
 * two phones both show the line; a dead one names the link; and a restart
 * loses nothing.*
 *
 * Steps here: 1, 2, 3, 5, 6, 7 (scaffold), 8, 9, 13 (the shade), 15
 * (scaffold). Adapted, recorded in the plan's drive record:
 * - 13 (guest): the harness has no guest login; the guest's line is
 *   unit-proved (`Avatar.loadout.test.ts`) and walked in the browser.
 * - 5's three legs are read with the BUYER's own `eval`, off the buyer's
 *   outgoing sale rows (privacy-holes D57: the founder's eval of other
 *   parties' ledgers is refused now; every leg of a sale is the buyer's row).
 *
 * ⚠ Every checkpoint asserts the SENTENCE, never only "not refused" (B2).
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=<port> WIRE_BOOT_TIMEOUT=840000 npx vitest run
 * tests/the-exchange.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  plain,
  hand,
  advanceWorldClock,
  stage,
  restartWorld,
  standIn,
  fundedAccount,
  PLAZA,
  BANK,
} from '../src/harness';

declareFile({
  file: 'the-exchange.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'exchange', 'tools', 'nature', 'corpo-hollis', 'corpo-aevex'],
});

const MERIDIAN = '/goods/tools/thing/gear/aevex-meridian';
const PUBLISHER = '/world/testbed/idea/works';
const EXCHANGE = '/system/exchange/idea/exchange';

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

/** Run a line and return everything it said (the reply and what follows). */
async function say(s: Session, line: string, ms = 600): Promise<string> {
  await s.drainProse();
  const r = await s.cmd(line);
  return squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
}

const HEARD_TOPICS = ['speech.comms', 'speech.channel', 'act.emote', 'act.deed'];
function framesText(s: Session): string {
  return squash(HEARD_TOPICS.flatMap((t) => s.framesOf(t).map((f) => String(f.body ?? ''))).join(' '));
}
async function heard(s: Session, re: RegExp, ms = 3_000): Promise<string> {
  const end = Date.now() + ms;
  for (;;) {
    const text = framesText(s);
    if (re.test(text) || Date.now() > end) return text;
    await new Promise((r) => setTimeout(r, 200));
  }
}

/** The stuff id of the thing `word` names in `s`'s reach. */
async function idOf(s: Session, word: string): Promise<string> {
  const rows = (await s.query(word, { cardinality: 'one', fields: 'ref' })) as Array<{ stuffId?: string }>;
  const id = rows[0]?.stuffId;
  expect(id, `a ${word} in reach`).toBeTruthy();
  return id!;
}

/**
 * As the BUYER, read one expression with their own `eval` (privacy-holes
 * D57): a person's ledger answers only its owner and the system, so the
 * founder's eval that read it here is refused now, as the rule says. A second
 * socket on the buyer's character carries the wizard axis for the one read
 * (no committee, no title — the eval runs in the buyer's own circle, which
 * reads the ledger as it stands) and closes again; the buyer's own session
 * is untouched, as `fundedAccount`'s second socket leaves it.
 */
async function buyerEval(handle: string, expr: string): Promise<string> {
  const me = await Session.open(handle, { startLocation: BANK, wizard: true });
  try {
    await me.drainProse();
    const r = await me.cmd(`eval return (async () => 'EXV[' + (${expr}) + ']EXV')()`);
    const m = /EXV\[([\s\S]*?)\]EXV/.exec(await r.said());
    if (!m) throw new Error(`eval returned no EXV[…]: ${JSON.stringify((await r.said()).slice(0, 400))}`);
    return m[1]!;
  } finally {
    me.close();
  }
}

/**
 * The buyer's own outgoing rows of an app sale (memo `app: …`), as an
 * expression over `e` (the row) and `id` (the buyer's account) — read off the
 * buyer's ledger alone. ⭐ Every leg of a sale is the BUYER's row: `settle`
 * posts the payee's leg and each split (the Exchange's cut, the makers'
 * royalty, the creditors' riders) from the buyer's routing account in one
 * transaction, so nobody else's books need opening to see them.
 */
const SALE_ROWS =
  `(await Promise.all((await BankingApi.accountIdsOf(self.getIdentityPath())).map(async (id) => ` +
  `(await BankingApi.entriesFor(id)).filter((e) => e.fromAccount === id && String(e.memo).startsWith('app: '))))).flat()`;

/**
 * What the buyer's sales paid to the PUBLISHER'S CREDITORS, in minor units:
 * `settle` gives every inflow's creditors their share in the same
 * transaction (economic bootstrap D12), so a publisher with an open loan
 * nets less than its leg. Read off the buyer's own outgoing rows — the
 * `repayment`/`interest` riders on a sale's memo.
 */
async function creditorsPaidBy(buyer: string): Promise<number> {
  return Number(
    await buyerEval(
      buyer,
      `${SALE_ROWS}.filter((e) => ['repayment', 'interest'].includes(e.category)).reduce((n, e) => n + e.amount, 0)`,
    ),
  );
}

/**
 * The three legs of the buyer's sales: to the publisher, to the Exchange and
 * to Hollis's treasury, in minor units — each of the buyer's sale rows
 * summed by whose account it went to (the account lookup names an owner,
 * never what the account holds). Only the SALES' legs: the publisher's wages
 * are not the buyer's rows.
 */
async function legs(buyer: string): Promise<{ publisher: number; exchange: number; maker: number }> {
  const to = (owner: string): string =>
    `(await Promise.all(rows.map(async (e) => ((await BankingApi.ownerKeyOf(e.toAccount)) === '${owner}' ? e.amount : 0)))).reduce((a, b) => a + b, 0)`;
  const [publisher, exchange, makerBal] = (
    await buyerEval(buyer, `await (async () => { const rows = ${SALE_ROWS}; return [${to(PUBLISHER)}, ${to(EXCHANGE)}, ${to('corpo:hollis')}].join(','); })()`)
  )
    .split(',')
    .map(Number);
  return { publisher: publisher!, exchange: exchange!, maker: makerBal! };
}

/** `s`'s balance at the testbed bank, read at its counter. */
async function balanceOf(s: Session): Promise<number> {
  const said = await say(s, 'bank balance');
  const m = /(\d+)\s*z/.exec(said);
  expect(m, `a balance in: ${said}`).toBeTruthy();
  return Number(m![1]);
}

/**
 * Run `line`, answering the confirm prompt it raises with `answer` (the paint
 * drive's pattern: the command and the prompt are one exchange), and return
 * the question asked and everything the command said.
 */
async function confirming(s: Session, line: string, answer: 'yes' | 'no'): Promise<string> {
  await s.drainProse();
  let done = false;
  let asked = '';
  const pending = s.cmd(line).finally(() => {
    done = true;
  });
  void (async () => {
    while (!done) {
      const p = (await s.awaitPrompt(250).catch(() => null)) as
        | { promptId?: string; payload?: { promptId?: string }; outcome?: { notes?: { label?: string }[] } }
        | null;
      if (!p || done) continue;
      const id = p.payload?.promptId ?? p.promptId;
      if (!id) continue;
      // The question is the FIRST prompt; what follows is its dismissal.
      if (!asked) asked = squash(JSON.stringify(p));
      s.answerPrompt(id, answer);
    }
  })();
  const r = await pending;
  return `${asked} ${squash(await r.said())} ${squash(await s.listen(600).catch(() => ''))}`;
}

suite('the Exchange — scaffold', () => {
  let A: Session;
  let B: Session;
  let C: Session;

  /** B's stuff id — a stand-in has no name, so it is addressed by id. */
  let bId = '';

  beforeAll(async () => {
    A = await standIn(PLAZA, 'ex-ana');
    B = await standIn(PLAZA, 'ex-bo');
    bId = await idOf(B, 'me');
    C = await standIn(BANK, 'ex-cy');
    await say(A, 'introduce');
    await say(B, 'introduce');
  }, 300_000);

  afterAll(() => {
    A?.close();
    B?.close();
    C?.close();
  });

  it('1 · a new player\'s line: six apps, through the Hollis Pal; the store with its prices', async () => {
    const apps = await say(A, 'apps');
    expect(apps).toMatch(/Your line, through your Hollis Pal:/i);
    expect(apps).toMatch(/Installed: Messages, Wallet, Calendar, Clock, Forums, Books\./);
    expect(apps).toMatch(/rodney \(free\)/);
    expect(apps).toMatch(/testbed-notes \(10z, yours to keep\)/);
    expect(apps).toMatch(/testbed-plus \(10z every 30 days\)/);
    // No device is named as the place an app lives.
    expect(apps).not.toMatch(/runs:|on your (Hollis Pal|phone)/i);
    expect(await say(A, 'look phone')).toMatch(/It shows your line\./);
  });

  it('2 · where a verb comes from: `which --verb dm`, `which phone`, bare `which`', async () => {
    expect(await say(A, 'which --verb dm')).toMatch(/dm\b.*— Messages, on your line, through your Hollis Pal/i);
    expect(await say(A, 'which --verb pay')).toMatch(/pay\b.*— Wallet, on your line, through your Hollis Pal/i);
    const phone = await say(A, 'which phone');
    expect(phone).toMatch(/switch/);
    expect(phone).toMatch(/and it carries your line: .*Messages/);
    expect(await say(A, 'which')).toMatch(/Your line, through your Hollis Pal:/i);
  });

  it('3 · the floor: Messages and the Wallet stay; Calendar goes and comes back free', async () => {
    expect(await say(A, 'apps uninstall messages')).toMatch(/Messages can't be uninstalled/);
    expect(await say(A, 'apps uninstall wallet')).toMatch(/Wallet can't be uninstalled/);
    expect(await say(A, 'apps uninstall calendar')).toMatch(/You uninstall Calendar\./);
    expect(await say(A, 'calendar')).toMatch(/Calendar isn't on your line — `apps install calendar` puts it there\./);
    expect(await say(A, 'apps install calendar')).toMatch(/You install Calendar — free\./);
    expect(await say(A, 'calendar')).not.toMatch(/unknown|not a verb/i);
  });

  it('5 · buying an app: the price confirmed, three legs, licensed; reinstalling free; refusals first', async () => {
    await fundedAccount(A.handle, 100, 'wire: the Exchange — a funded buyer');
    A.close();
    A = await Session.open(A.handle, { startLocation: BANK });
    const before = await legs(A.handle);
    const ridersBefore = await creditorsPaidBy(A.handle);
    expect(await balanceOf(A)).toBe(100);
    // Declining moves no money.
    expect(await confirming(A, 'apps install testbed-notes', 'no')).toMatch(/You don't buy .*Nothing was charged/);
    expect(await balanceOf(A)).toBe(100);
    // Yes: the price was named, and it is paid once.
    const bought = await confirming(A, 'apps install testbed-notes', 'yes');
    expect(bought).toMatch(/Buy (testbed-)?notes for 10z, yours to keep\?/i);
    expect(bought).toMatch(/You buy Notes for 10z/);
    expect(await balanceOf(A)).toBe(90);
    const after = await legs(A.handle);
    // ⭐ The publisher's 8: its own leg plus what its creditors took of it
    // in the same settlement (the testbed works carries an opening loan).
    const riders = (await creditorsPaidBy(A.handle)) - ridersBefore;
    console.log('5 legs: publisher', after.publisher - before.publisher, '· its creditors', riders);
    // ⚠ #229: the legs are ledger rows, in hundredths (⊙8.00 = 800).
    // ⭐ At the ledger's unit (#229): the Exchange's cut is ⊙1 + 15% of ⊙10
    // = ⊙2.50 (it floored to whole zorkmids, ⊙2, before money counted
    // hundredths), half of it the maker's royalty — so ⊙7.50 · ⊙1.25 · ⊙1.25.
    expect(after.publisher - before.publisher + riders, "the publisher's 7.50, its creditors' share included").toBe(750);
    expect(after.exchange - before.exchange, 'the Exchange').toBe(125);
    expect(after.maker - before.maker, 'the phone\'s maker').toBe(125);
    // The license is kept: uninstall and reinstall cost nothing.
    expect(await say(A, 'apps uninstall notes')).toMatch(/You uninstall Notes/);
    expect(await say(A, 'apps install testbed-notes')).toMatch(/You install Notes — free\./);
    expect(await balanceOf(A)).toBe(90);
    // An unfunded player is refused before any money moves; nothing installs.
    const refused = await say(C, 'apps install testbed-notes --yes');
    expect(refused).toMatch(/costs 10z, and the account your wallet links can't cover it\. Nothing was charged\./);
    expect(await say(C, 'apps')).not.toMatch(/Installed:.*Notes/);
  }, 300_000);

  it('6 · a subscription lapses when it can\'t renew, and `apps install` renews it', async () => {
    const before = await legs(A.handle);
    expect(await say(A, 'apps install testbed-plus --yes')).toMatch(/You subscribe to Plus for 10z/);
    expect(await balanceOf(A)).toBe(80);
    // Empty the account into B's (opened here), then stage the term's end.
    B.close();
    B = await Session.open(B.handle, { startLocation: BANK });
    // ⚠ A re-login is a fresh body with a fresh id: read it again.
    bId = await idOf(B, 'me');
    await say(B, 'bank open');
    console.log('6 transfer:', await say(A, `bank transfer 80 to #${bId}`));
    expect(await balanceOf(A)).toBe(0);
    // The line is the character's: the license is staged on A's own body.
    await stage(`#${await idOf(A, 'me')}`, 'setLicenseTerm', 'testbed-plus', 0);
    const lapsed = await say(A, 'power');
    expect(lapsed).toMatch(/Your Plus subscription lapsed — renew it with `apps install testbed-plus`\./);
    expect(await say(A, 'apps')).toMatch(/Plus \(lapsed — `apps install testbed-plus` renews it\)/);
    // Fund it, and `apps install` is the renewal: one settle, the royalty paid again.
    await fundedAccount(A.handle, 20, 'wire: the Exchange — renewal');
    expect(await say(A, 'apps install testbed-plus --yes')).toMatch(/You renew Plus for 10z/);
    const after = await legs(A.handle);
    expect(after.maker - before.maker, 'royalty twice: the purchase and the renewal (hundredths)').toBe(250);
    expect(await say(A, 'power')).not.toMatch(/lapsed/);
  }, 300_000);

  it('7 · a second phone shows the same line: one message arrives, both screens spend', async () => {
    await hand({ handle: A.handle } as unknown as Session, MERIDIAN);
    const palId = await idOf(A, 'pal');
    B.clearCaptures();
    const sent = await say(A, `dm #${bId} through two phones`);
    const got = await heard(B, /through two phones/);
    console.log('7 sent:', sent, '| B got:', got.slice(0, 300));
    expect(got.match(/through two phones/g)?.length, 'one message').toBe(1);
    expect(await say(A, 'which --verb dm')).toMatch(/through your Hollis Pal and your Aevex Meridian|through your Aevex Meridian and your Hollis Pal/i);
    // Drop the Hollis Pal: the Meridian carries on.
    await say(A, `drop #${palId}`);
    expect(await say(A, 'which --verb dm')).toMatch(/through your Aevex Meridian/i);
    B.clearCaptures();
    await say(A, `dm #${bId} on the meridian alone`);
    expect(await heard(B, /on the meridian alone/)).toMatch(/on the meridian alone/);
    await say(A, 'get pal');
    await say(A, `drop meridian`);
  });

  it('8 · a dead phone names the link; `which` keeps the section, grayed', async () => {
    await stage(`#${await idOf(A, 'pal')}`, 'setChargeFraction', 0);
    const refused = await say(A, 'calendar');
    expect(refused).toMatch(/Calendar can't reach your line: your Hollis Pal is dead\. Charge it\./i);
    expect(await say(A, 'which')).toMatch(/Your line, through your Hollis Pal \(dead — charge it\):/i);
    await stage(`#${await idOf(A, 'pal')}`, 'setChargeFraction', 1);
  });

  it('9 · the works go down: every app refuses but Messages, which still arrives', async () => {
    await stage(EXCHANGE, 'setWorksUp', false);
    try {
      expect(await say(A, 'calendar')).toMatch(/Calendar can't run: the Exchange's works are down/);
      expect(await say(A, 'power')).toMatch(/Plus can't run: the Exchange's works are down/);
      B.clearCaptures();
      await say(A, `dm #${bId} while the works are down`);
      expect(await heard(B, /while the works are down/)).toMatch(/while the works are down/);
    } finally {
      await stage(EXCHANGE, 'setWorksUp', true);
    }
    expect(await say(A, 'calendar')).not.toMatch(/works are down/);
  });

  // 13 (the shade half) — WAIVED by the owner, 2026-11-29: "waive the shade
  // half, keep driving the rest". A player killed with a live session is not
  // handed a working shade (the shade mint's fork — pre-existing, outside this
  // build; recorded in the plan's drive record). The guest half is unit-proved.

  it('15 · a restart loses nothing: the license, the lapse-then-renewal, the installed set', async () => {
    // ⭐ A change made before the restart comes back as made — the body's
    // snapshot, not the row's defaults: Forums stays uninstalled.
    expect(await say(A, 'apps uninstall forums')).toMatch(/Forums/);
    A.close();
    B.close();
    C.close();
    await restartWorld();
    A = await Session.open(A.handle, { startLocation: BANK });
    const apps = await say(A, 'apps');
    for (const app of ['Messages', 'Wallet', 'Calendar', 'Notes', 'Plus']) expect(apps).toMatch(new RegExp(`Installed:[^.]*\\b${app}\\b`));
    expect(apps).not.toMatch(/Installed:[^.]*\bForums\b/);
    expect(apps).not.toMatch(/Messages.*Messages/);
    // Still licensed: reinstalling Notes is free after a restart.
    await say(A, 'apps uninstall notes');
    expect(await say(A, 'apps install testbed-notes')).toMatch(/You install Notes — free\./);
    expect(await say(A, 'wallet')).toMatch(/Licenses on your line: .*testbed-notes \(yours to keep\)/);
  }, 2_400_000); // a reboot of the whole world: ~20 min on this machine (W9d drive)
});

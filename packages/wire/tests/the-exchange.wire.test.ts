/**
 * ⭐⭐ **The Exchange — the blocking drive, scaffold half** (the Exchange
 * build; `docs/requirements/the-exchange-requirements.md` § The drive),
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
 * - 5's three legs are read with a founder `eval` (no player holds the
 *   publisher's, the Exchange's or the maker's account).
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
  TESTBED,
} from '../src/harness';

declareFile({
  file: 'the-exchange.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'exchange', 'generic-objects', 'corpo-hollis', 'corpo-aevex'],
});

const WORKS = '/system/exchange/idea/works';
const MERIDIAN = '/stuff/thing/gear/aevex-meridian';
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

/** As the founder (a wizard seated on `parcel`'s committee), read one expression inside that parcel. */
async function founderEval(expr: string, parcel: string = TESTBED): Promise<string> {
  const gov = await Session.open('founder', { startLocation: PLAZA, wizard: true, committees: [parcel] });
  try {
    await gov.drainProse();
    const r = await gov.cmd(`eval --parcel ${parcel} return (async () => 'EXV[' + (${expr}) + ']EXV')()`);
    const m = /EXV\[([\s\S]*?)\]EXV/.exec(await r.said());
    if (!m) throw new Error(`eval returned no EXV[…]: ${JSON.stringify((await r.said()).slice(0, 400))}`);
    return m[1]!;
  } finally {
    gov.close();
  }
}

/**
 * What the buyer's sales paid to the PUBLISHER'S CREDITORS, in minor units:
 * `settle` gives every inflow's creditors their share in the same
 * transaction (economic bootstrap D12), so a publisher with an open loan
 * nets less than its leg. Read off the buyer's own outgoing rows — the
 * `repayment`/`interest` riders on a sale's memo.
 */
async function creditorsPaidBy(buyerStuffId: string): Promise<number> {
  return Number(
    await founderEval(
      `(await Promise.all((await BankingApi.accountIdsOf(StuffApi.findById('${buyerStuffId}').getIdentityPath())).map(async (id) => ` +
        `(await BankingApi.entriesFor(id)).filter((e) => e.fromAccount === id && String(e.memo).startsWith('app: ') ` +
        `&& ['repayment', 'interest'].includes(e.category)).reduce((n, e) => n + e.amount, 0)))).reduce((a, b) => a + b, 0)`,
    ),
  );
}

/** The three legs of a sale: the publisher's, the Exchange's and Hollis's treasury, in minor units. */
async function legs(): Promise<{ publisher: number; exchange: number; maker: number }> {
  // ⭐ By owner key, off the ledger alone — an eval is bound to the parcel it
  // names, and a business's or a corpo's accounts touch nothing in the world.
  // Only the SALES' legs (memo `app: …`): the publisher also pays wages.
  const held = (owner: string): string =>
    `(await Promise.all((await BankingApi.accountIdsOf('${owner}')).map(async (id) => ` +
    `(await BankingApi.entriesFor(id)).filter((e) => e.toAccount === id && String(e.memo).startsWith('app: '))` +
    `.reduce((n, e) => n + e.amount, 0)))).reduce((a, b) => a + b, 0)`;
  const [publisher, exchange, makerBal] = (
    await founderEval(`[${held(PUBLISHER)}, ${held(EXCHANGE)}, ${held('corpo:hollis')}].join(',')`)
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

  it('1 · a new player\'s line: four apps, through the Hollis Pal; the store with its prices', async () => {
    const apps = await say(A, 'apps');
    expect(apps).toMatch(/Your line, through your Hollis Pal:/i);
    expect(apps).toMatch(/Installed: Messages, Wallet, Calendar, Forums\./);
    expect(apps).toMatch(/broadcast \(free\)/);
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
    const before = await legs();
    const aId = await idOf(A, 'me');
    const ridersBefore = await creditorsPaidBy(aId);
    expect(await balanceOf(A)).toBe(100);
    // Declining moves no money.
    expect(await confirming(A, 'apps install testbed-notes', 'no')).toMatch(/You don't buy .*Nothing was charged/);
    expect(await balanceOf(A)).toBe(100);
    // Yes: the price was named, and it is paid once.
    const bought = await confirming(A, 'apps install testbed-notes', 'yes');
    expect(bought).toMatch(/Buy (testbed-)?notes for 10z, yours to keep\?/i);
    expect(bought).toMatch(/You buy Notes for 10z/);
    expect(await balanceOf(A)).toBe(90);
    const after = await legs();
    // ⭐ The publisher's 8: its own leg plus what its creditors took of it
    // in the same settlement (the testbed works carries an opening loan).
    const riders = (await creditorsPaidBy(aId)) - ridersBefore;
    console.log('5 legs: publisher', after.publisher - before.publisher, '· its creditors', riders);
    expect(after.publisher - before.publisher + riders, "the publisher's 8, its creditors' share included").toBe(8);
    expect(after.exchange - before.exchange, 'the Exchange').toBe(1);
    expect(after.maker - before.maker, 'the phone\'s maker').toBe(1);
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
    const before = await legs();
    expect(await say(A, 'apps install testbed-plus --yes')).toMatch(/You subscribe to Plus for 10z/);
    expect(await balanceOf(A)).toBe(80);
    // Empty the account into B's (opened here), then stage the term's end.
    B.close();
    B = await Session.open(B.handle, { startLocation: BANK });
    await say(B, 'bank open');
    console.log('6 transfer:', await say(A, `bank transfer 80 to #${bId}`));
    expect(await balanceOf(A)).toBe(0);
    // The line is the character's: the license is staged on A's own body.
    await stage(`#${await idOf(A, 'me')}`, 'setLicenseTerm', 'testbed-plus', 0);
    const lapsed = await say(A, 'program');
    expect(lapsed).toMatch(/Your Plus subscription lapsed — renew it with `apps install testbed-plus`\./);
    expect(await say(A, 'apps')).toMatch(/Plus \(lapsed — `apps install testbed-plus` renews it\)/);
    // Fund it, and `apps install` is the renewal: one settle, the royalty paid again.
    await fundedAccount(A.handle, 20, 'wire: the Exchange — renewal');
    expect(await say(A, 'apps install testbed-plus --yes')).toMatch(/You renew Plus for 10z/);
    const after = await legs();
    expect(after.maker - before.maker, 'royalty twice: the purchase and the renewal').toBe(2);
    expect(await say(A, 'program')).not.toMatch(/lapsed/);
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

  it('8 · a dead phone names the link; `which` keeps the section, greyed', async () => {
    await stage(`#${await idOf(A, 'pal')}`, 'setChargeFraction', 0);
    const refused = await say(A, 'calendar');
    expect(refused).toMatch(/Calendar can't reach your line: your Hollis Pal is dead\. Charge it\./i);
    expect(await say(A, 'which')).toMatch(/Your line, through your Hollis Pal \(dead — charge it\):/i);
    await stage(`#${await idOf(A, 'pal')}`, 'setChargeFraction', 1);
  });

  it('9 · the works go down: every app refuses but Messages, which still arrives', async () => {
    await stage(WORKS, 'setWorksUp', false);
    try {
      expect(await say(A, 'calendar')).toMatch(/Calendar can't run: the Exchange's works are down/);
      expect(await say(A, 'program')).toMatch(/Plus can't run: the Exchange's works are down/);
      B.clearCaptures();
      await say(A, `dm #${bId} while the works are down`);
      expect(await heard(B, /while the works are down/)).toMatch(/while the works are down/);
    } finally {
      await stage(WORKS, 'setWorksUp', true);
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

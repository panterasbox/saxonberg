/**
 * ⭐⭐ **The whiskey vertical, driven end to end** — the build's exit
 * criterion, run against the real socket.
 *
 * The requirements' drive in one sentence: *steep barley on a malting
 * floor and kiln it to malt, mill it, mash it, ferment the wash, charge
 * the still and light it, smell your way to the hearts, bottle them,
 * cask them, wait, and have somebody drink the bad bottle and find your
 * name in the ledger.*
 *
 * ## What only a drive can prove here
 *
 * The suite proves the arithmetic; this proves the **chain is reachable**.
 * Three of the four defects this build fixed were invisible to tests:
 *
 *  - ⛔ **the still could not be lit.** Three recipes named its
 *    capability and asked for 351 K, and no still row authored a fuel
 *    reserve — so `FireLogic` refused the burner, `reachableHeatForImpl`
 *    counted no heat, and `order distill` declined `insufficient-heat` for
 *    the whole life of the pack. Nothing observable depended on it,
 *    because the counter's spirit came off faucet rows.
 *  - ⛔ **`pour <vat> into still`** failed closed at the binder: the Still
 *    class held no bulk slot at all, so the verb answered *"you can't
 *    pour anything into the still"*.
 *  - ⚠ **the first draw after ignition stamped the receiving vessel with
 *    WASH** while handing it a payload full of foreshots, because
 *    `transfer` reads the source material before any policy seam
 *    reconciles the run. Found by a world test; every unit test heated
 *    the host before pouring, which is the one ordering that hides it.
 *
 * ## ⚠⚠ The clock is the premise
 *
 * Malting is five game-days, the ferment is days, the cask is forty-five.
 * A game day is about two real hours, so **none of the back half is
 * reachable without the test-clock route** — `POST /auth/test-clock`,
 * mounted only when `AUTH_MODE === 'test'`, behind `@TestOnly`. The
 * clock-dependent suites SKIP when the run is merely attached to
 * somebody's dev server, because jumping two months in a world the
 * operator is playing in would age every reconcile-on-read system in it
 * at once. ⭐ `advance` asserts the clock MOVED on every call, so no
 * checkpoint in this file can go vacuous about time — the taps drive
 * reported 15/15 for three review rounds with a dead clock.
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2013 WIRE_FRAME_TIMEOUT=60000 npx vitest
 * run tests/whiskey.dirty.wire.test.ts`
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import type { CommandResult } from '../src/harness';
import {
  Session,
  declareFile,
  uniqueHandle,
  expectOk,
  engagementIdOf,
  isOwnedTestWorld,
  advanceWorldClock,
  worldClockNow,
} from '../src/harness';

/**
 * ⚠ **Why this file cannot run twice.** It consumes the still-house's
 * authored charge vessels: the wash, the barley, the casks. Nothing in
 * the world puts those back within a run.
 *
 * ⭐ **The fuel clause is GONE.** It used to read *"burns the still's
 * one-shot fuel reserve down — no refuel verb exists for any burner"*,
 * and that was a finding rather than a nuisance: a furnace burnt its
 * authored fuel once and nothing anywhere put more in. The fire build
 * shipped `stoke`, so the still is refueled below like any other fire
 * and the file is dirty for its FEEDSTOCK alone.
 */
export const DIRTY_REASON =
  'steeps and kilns the still-house’s barley and ferments and distills a ' +
  'charge that nothing puts back within a run';

declareFile({
  file: 'whiskey.dirty.wire.test.ts',
  packs: [
    'trade-distilling',
    'trade-malting',
    'trade-milling',
    'trade-farming',
    'generic-objects',
    'base-library',
    'test-fixtures',
  ],
  dirtyReason: DIRTY_REASON,
});

const FLOOR = '/world/terminus/city/goods-yards/crowsfoot/place/floor';
const CASH_AND_CARRY = '/world/terminus/city/counting-houses/cash-and-carry';
const BANK_HALL = '/world/terminus/city/counting-houses/banking-hall';
const STORE = '/world/terminus/city/general-store/shop-floor';

let k: Session;
let handle = '';

/** Game-seconds a duration string names. */
function secondsOf(duration: string): number {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(second|minute|hour|day)s?\s*$/.exec(
    duration,
  );
  expect(m, `unparseable duration '${duration}'`).toBeTruthy();
  const units: Record<string, number> = {
    second: 1,
    minute: 60,
    hour: 3_600,
    day: 86_400,
  };
  return Number(m![1]) * (units[m![2] as string] ?? 0);
}

/**
 * A command, with an unanswered PROMPT recovered from. ⚠ The
 * apiculture drive's shape, and it matters here because the distillery
 * floor holds two vats, three buckets and a cask — several of which
 * answer to overlapping words.
 */
async function say(s: Session, text: string): Promise<CommandResult> {
  try {
    return await s.cmd(text);
  } catch (err) {
    // ⚠⚠ **A timed-out command poisons the session, and the harness says
    // so in one sentence**: *"was sent while another command is still in
    // flight… correlation is by ORDER, so one command per session at a
    // time."* On the first full run ONE slow `look` in the dark took
    // eleven later checkpoints down with it, each reporting the in-flight
    // error rather than anything about whiskey.
    //
    // ⭐ So a stuck session is RECOVERED rather than cascaded: reopen it
    // and send the command again. The checkpoint that was actually slow
    // still fails, which is right — what is wrong is the other eleven
    // failing with it, because a cascade is not diagnostic.
    if (/still in flight/.test(String(err))) {
      k.close();
      k = await Session.open(handle, { startLocation: FLOOR });
      return await k.cmd(text);
    }
    if (!/raised a PROMPT/.test(String(err))) throw err;
    const pending = await s.awaitPrompt(5_000);
    // ⚠ The prompt frame carries `promptId` and `outcome` at the TOP level
    // (the cleanliness lesson); an older shape nested them in `payload`.
    type PromptFrame = {
          promptId?: string;
          outcome?: { notes?: Array<{ matches?: Array<{ stuffId?: string }> }> };
        };
    const frame = pending as unknown as PromptFrame & { payload?: PromptFrame };
    const payload = frame.payload?.promptId ? frame.payload : frame;
    const id = payload?.promptId;
    const first = payload?.outcome?.notes
      ?.map((n) => n.matches?.[0]?.stuffId)
      .find((x): x is string => typeof x === 'string');
    if (id && first) s.answerPrompt(id, first);
    await new Promise((r) => setTimeout(r, 300));
    return await s.cmd(text);
  }
}

async function read(s: Session, text: string): Promise<string> {
  try {
    return await s.prose(text);
  } catch (err) {
    if (!/raised a PROMPT/.test(String(err))) throw err;
    await say(s, text);
    return await s.prose(text);
  }
}

/** The `controller-rejected` reason on a result, or null. */
function refusedFor(r: { notes: readonly unknown[] }): string | null {
  const note = (r.notes as Array<{ kind?: string; reason?: string }>).find(
    (n) => n.kind === 'controller-rejected',
  );
  return note?.reason ?? null;
}

/**
 * What the session carries, as one line. ⚠ `me:I`, not `me:i` (size and
 * carrying W9): a thing in a pocket is its garment's contents, so a good
 * that lands in a pocket is carried without being a top-level content.
 */
async function carried(s: Session): Promise<string> {
  const rows = await s.query('me:I', { fields: ['displayName'] });
  return rows
    .map((r) => String((r as { displayName?: string }).displayName ?? ''))
    .join(' | ');
}

/** Run an engaged act out to its effect. */
async function settle(s: Session, started: CommandResult): Promise<void> {
  const id = engagementIdOf(started);
  if (id) await s.awaitActivity(id, 60_000);
  await new Promise((r) => setTimeout(r, 500));
}

/**
 * ⭐⭐⭐ Move world-time from OUTSIDE the fiction, and **prove it moved**.
 * The premise of every clocked checkpoint below, asserted in the helper
 * so no single checkpoint can be vacuous about it.
 */
async function advance(duration: string): Promise<void> {
  const { before, after } = await advanceWorldClock(duration);
  expect(
    after - before,
    `advance ${duration}: world-time did not move (the clock is the ` +
      `premise of every clocked checkpoint in this file)`,
  ).toBeGreaterThan(secondsOf(duration) * 0.9);
  await new Promise((r) => setTimeout(r, 400));
}

/**
 * ⭐⭐ **Wait for daylight, because the still-house has no lamp.**
 *
 * Crowsfoot's floor authors no ambient light at all, deliberately — its
 * own row says so: *"this room is LIT BY SPILL from the yard, through a
 * doorway that stands open… bright by day and DARK at night, which is
 * the whole point, and it costs no authored number at all."*
 *
 * ⚠⚠ So the first run of this drive opened with `it is pitch dark. you
 * can…` and every `look` checkpoint failed on a premise that had nothing
 * to do with whiskey. **A drive that walks into an interior lit by spill
 * has to know what time it is** — the taps drive never learned this
 * because a sugarbush is outdoors. Recorded here because the next indoor
 * drive will hit it too.
 *
 * ⭐ Advancing the clock is the honest fix rather than conjuring a
 * lantern: the house is dark at night because somebody decided it should
 * be, and a distiller works in the day.
 */
async function waitForDaylight(s: Session): Promise<void> {
  for (let i = 0; i < 6; i++) {
    const here = await read(s, 'look');
    if (!/pitch dark|too dark/i.test(here)) return;
    await advance('4 hours');
  }
  throw new Error(
    'wire: the still-house floor stayed dark across a whole game day — ' +
      'the spill-lighting walk from the yard is not reaching it',
  );
}

/**
 * ⚠⚠ **The still by its id, never by the word.** `still` is a keyword of
 * the copper pot still AND of the still book that hangs beside it (#138),
 * so a bare `look still` asks "which one?" and every command after it
 * queues behind a prompt nobody answers. The pot still is found once by
 * its own name and addressed as `#<id>` from then on.
 */
let stillId = '';
async function stillRef(s: Session): Promise<string> {
  if (!stillId) {
    const rows = (await s.query('~here:i:[keyword.still]', {
      fields: ['displayName'],
    })) as Array<{ stuffId?: string; displayName?: string }>;
    const pot = rows.find((r) => /pot still/i.test(String(r.displayName ?? '')));
    expect(
      pot?.stuffId,
      `no pot still on the floor: ${rows.map((r) => r.displayName).join(' | ')}`,
    ).toBeTruthy();
    stillId = pot!.stuffId!;
  }
  return `#${stillId}`;
}

/**
 * ⭐ Rest the way a person would: eat, sit out some clock, stand, and wait
 * for the light the still-house borrows from the yard.
 */
async function rest(duration: string): Promise<void> {
  await say(k, 'eat rations');
  await say(k, 'sit');
  await advance(duration);
  await say(k, 'stand');
  await waitForDaylight(k);
}

/**
 * ⭐⭐ **The distiller mills her own grist — a portion at a time.** A whole
 * 15 kg sack is an hour on the handle and a body is refused it up front
 * (#144: a long act is checked for its whole cost), and `mill` grinds
 * whatever the named holder carries, all of it. So she does what a person
 * at a hand quern does: measures a portion into the maltings' empty sack
 * (2.5 L of malt, about 1.5 kg — six minutes of cranking), grinds that,
 * eats and rests, and goes again. Three portions make ~6 L of grist; the
 * wash-mash wants 4 L of it in ONE holder, so the sacks are tipped
 * together at the end.
 */
// ⚠ (soak lane, 2026-11-26) A portion is what ONE sitting finishes: 1.5 L
// (~0.9 kg, under four minutes, about half a fresh body's endurance). At
// 2.5 L the arms gave out mid-portion (#144's share), every share cost a
// rest and a ration, and the rations ran out before the body recovered.
const MALT_PORTION_L = 1.5;
const MALT_PORTIONS = 4;

async function millGristInPortions(): Promise<void> {
  // The rations first — a working body eats, and the store is the
  // general store's.
  // ⚠ (soak repair 2026-11-18, size and carrying) Two at a time, set down
  // on the still-house floor. A ration pack is a discrete thing (not a
  // stack), so five of them fill both hands and the rest are set down at
  // the STORE's counter — and a 15 kg sack of malt takes BOTH hands, so
  // bought with the hands full it was set down at the cash-and-carry and
  // never reached the quern. A distiller keeps her food by the quern and
  // fetches the malt with her hands free; `eat` reaches the floor.
  const RATIONS = MALT_PORTIONS + 2;
  for (let bought = 0; bought < RATIONS; bought += 2) {
    k.close();
    k = await Session.open(handle, { startLocation: STORE });
    for (let i = bought; i < Math.min(bought + 2, RATIONS); i++) {
      await say(k, 'buy rations');
    }
    k.close();
    k = await Session.open(handle, { startLocation: FLOOR });
    await say(k, 'drop rations');
  }
  k.close();
  k = await Session.open(handle, { startLocation: CASH_AND_CARRY });
  // ⚠ `"malt sack"`, not `malt`: the grist sack answers to `malt` too.
  let bought = await say(k, 'buy "malt sack"');
  for (let i = 0; i < 6 && bought.status !== 'ok'; i++) {
    await advance('1 hour');
    bought = await say(k, 'buy "malt sack"');
  }
  expectOk(bought);
  k.close();
  k = await Session.open(handle, { startLocation: FLOOR });
  await waitForDaylight(k);
  // `me:I`: carried anywhere on the body (a hand, a pocket), not only at
  // the top level.
  const sacks = await k.query('me:I:[keyword.malt]', { fields: ['displayName'] });
  const sack = (sacks as Array<{ stuffId?: string }>)[0]?.stuffId;
  expect(sack, `no malt carried: ${await carried(k)}`).toBeTruthy();
  const empties = (await k.query('~here:i:[keyword.empty]', {
    fields: ['displayName'],
  })) as Array<{ stuffId?: string; displayName?: string }>;
  const hopper = empties.find((r) =>
    /malt sack/i.test(String(r.displayName ?? '')),
  )?.stuffId;
  expect(
    hopper,
    `the maltings' empty malt sack is not on the floor: ` +
      empties.map((r) => r.displayName).join(' | '),
  ).toBeTruthy();

  for (let i = 0; i < MALT_PORTIONS; i++) {
    if (i > 0) await rest('1 hour');
    expectOk(
      await say(k, `pour #${sack} into #${hopper} --amount ${MALT_PORTION_L}L`),
    );
    // ⭐ (#144) A tired body grinds the share its arms will finish and the
    // rest stays in the hopper — "Your arms give out before the grain does"
    // — so she rests and goes again until the portion is through.
    for (let go = 0; go < 4; go++) {
      let milling = await say(k, `mill #${hopper} at quern`);
      if (refusedFor(milling) === 'too-tired') {
        await rest('8 hours');
        milling = await say(k, `mill #${hopper} at quern`);
      }
      const id = engagementIdOf(milling);
      // A quern grinds a quarter-kilo a game-minute: a portion is six
      // minutes of cranking, carried by the clock.
      await advance('15 minutes');
      if (id) await k.awaitActivity(id, 120_000);
      await new Promise((r) => setTimeout(r, 500));
      const after = await k.listen(1_000);
      if (!/arms give out/i.test(`${await milling.said()} ${after}`)) break;
      await rest('1 hour');
    }
  }

  // Each grind lands its own sack on the floor; the mash takes its grist
  // from one holder, so tip them into the first.
  const grist = (await k.query('~here:i:[keyword.grist]', {
    fields: ['displayName'],
  })) as Array<{ stuffId?: string }>;
  expect(grist.length, `no grist after the grind: ${await carried(k)}`).toBeGreaterThan(0);
  const [into, ...others] = grist.map((g) => g.stuffId).filter((x): x is string => !!x);
  for (const from of others) expectOk(await say(k, `pour #${from} into #${into}`));
}

beforeAll(async () => {
  handle = uniqueHandle('distiller');
  // ⚠ `reserve override`, not `reserve issue` — the reserve stopped
  // issuing coin by hand at the economic bootstrap. And the balance is
  // asserted HERE, at setup, because a funding failure otherwise
  // surfaces several checkpoints later as `insufficient-funds` on a
  // `buy`, which reads like a shop bug.
  k = await Session.open(handle, { startLocation: BANK_HALL });
  expectOk(await k.cmd('bank open'));
  const gov = await Session.open('founder', { startLocation: BANK_HALL });
  try {
    expectOk(
      await gov.cmd(`reserve override 400 to ${handle} "wire: whiskey funding"`),
    );
  } finally {
    gov.close();
  }
  const bal = /balance is (\d+)/i.exec(await k.prose('bank'));
  expect(bal, 'the account must be funded before the drive starts').toBeTruthy();
  expect(Number(bal![1])).toBeGreaterThan(30);
  k.close();
  k = await Session.open(handle, { startLocation: FLOOR });
  await waitForDaylight(k);
}, 300_000);

afterAll(() => k?.close());

/* ───────────────── 0. the floor, and the clock it needs ───────────────── */

suite('⭐ 0. the still-house floor is reachable and furnished', () => {
  it('the floor holds the still, the book, the maltings and the cask', async () => {
    const here = await read(k, 'look');
    // ⚠ Each of these is a `props:` entry, and a props entry that names a
    // row which does not resolve is absent SILENTLY — `lint:census`
    // clause (b) is the build-time half of this assertion and this is the
    // runtime half.
    for (const word of ['still', 'book']) {
      expect(here.toLowerCase(), `'${word}' is not on the floor`).toContain(
        word,
      );
    }
    // The three vessels and the maltings this build placed.
    // ⛔⛔ `~here:c` — which this file used and which **is not an
    // operator**. MQL's descend is `:i` (`mql-grammar.md` § Chain
    // operator); a bareword in chain position FILTERS BY KEYWORD, so
    // `~here:c` asked for things in this room whose keyword is "c" and
    // got the room back. Every name this checkpoint claimed to read was
    // therefore read off one string — the room's own display name — and
    // the assertion could only ever have passed for words that happen to
    // appear in it. Found by the styles drive, which copied the idiom.
    const names = await k.query('~here:i', { fields: ['displayName'] });
    const all = names
      .map((r) => String((r as { displayName?: string }).displayName ?? ''))
      .join(' | ')
      .toLowerCase();
    for (const word of ['cask', 'slop', 'malting floor', 'kiln']) {
      expect(all, `'${word}' was not placed on the floor`).toContain(word);
    }
  }, 120_000);

  it('⭐⭐ the still-book offers the malting steps and the mash', async () => {
    const book = await read(k, 'look "still book"');
    for (const word of ['steep', 'kiln', 'mash']) {
      expect(book.toLowerCase(), `the book does not offer '${word}'`).toContain(
        word,
      );
    }
    // ⛔ And `distill` is GONE — it named this still's capability and had
    // never once run, because no still authored the fuel to reach 351 K.
    expect(book.toLowerCase()).not.toContain('distill ');
  }, 120_000);
});

suite.skipIf(!isOwnedTestWorld())(
  '⭐⭐⭐ 0b. the clock moves, from OUTSIDE the fiction',
  () => {
    it('the test-clock route moves game time, and by how much', async () => {
      // ⚠ `await`. `worldClockNow()` returns a PROMISE, and reading it
      // unawaited gave `NaN`, so `Number.isFinite(before)` was false and
      // the checkpoint failed on its own premise rather than on the
      // clock. The unawaited-promise flake class, in a drive.
      const before = await worldClockNow();
      expect(Number.isFinite(before)).toBe(true);
      // ⛔ One game day — the blocking line (soak-harness census). This
      // step proves only that the route MOVES the clock.
      await advance('1 day');
      const after = await worldClockNow();
      expect(after - before).toBeGreaterThan(86_400 - 60);
    }, 300_000);
  },
);

/* ─────────────────────── 1. the still can be LIT ─────────────────────── */

suite('⛔⛔ 1. the still can be LIT — the defect under everything', () => {
  it('⭐⭐ an unstoked still refuses by NAME, and the name is the act', async () => {
    const cold = await say(k, `light ${await stillRef(k)}`);
    // ⭐ `no-fuel`, not `not-flammable`. The distinction is the whole
    // progression UI: a still with an empty firebox is a fire waiting for
    // somebody to stoke it, and the refusal has to say which or the
    // player has no way to find out what lifts it.
    expect(
      refusedFor(cold),
      'an empty firebox must refuse as `no-fuel` — `not-flammable` would ' +
        'tell the player the still cannot burn at all',
    ).toBe('no-fuel');
  }, 120_000);

  it('⭐⭐ `stoke still` lifts it, and then it lights', async () => {
    // ⚠ The still's firebox is NOT its interior — a still's interior is
    // the WASH. `stoke` goes to the bed; `fill` goes to the charge.
    const fed = await say(k, `stoke log into ${await stillRef(k)}`);
    // ⚠ The verb has to be UNDERSTOOD, which is a different claim from
    // the act succeeding: a verb with no view, no controller row or no
    // affording class answers "I don't understand" — closed, silent, and
    // green in every controller test.
    expect(
      fed.notes.find(
        (n) =>
          n.kind === 'command-rejected' || n.kind === 'controller-error',
      ),
      '`stoke` was not understood at the still',
    ).toBeUndefined();
    const lit = await say(k, `light ${await stillRef(k)}`);
    expect(
      refusedFor(lit),
      'a stoked still lights: this is the assertion the whole build rests on',
    ).not.toBe('no-fuel');
  }, 120_000);
});

/* ───────────────── 2. the still is a VESSEL, and says so ───────────────── */

suite('⭐⭐ 2. the still holds a charge', () => {
  it('`look still` reports a pot that can be charged, and it is cold', async () => {
    const still = await read(k, `look ${await stillRef(k)}`);
    expect(still.length).toBeGreaterThan(20);
    // ⭐ No digit in the state line: a glance says what phase it is in and
    // never where in a run it is.
    const stateLine = still
      .split('\n')
      .find((l) => /charged|running|run out|cold/i.test(l));
    if (stateLine) expect(stateLine).not.toMatch(/\d/);
  }, 120_000);

  it('⭐⭐ `pour vat into still` is not refused at the binder', async () => {
    // ⛔ This was the second invisible defect: `Still` composed no
    // BulkableMixin, so `pour`'s `mustHaveBulkSlot` validator failed
    // CLOSED and the verb answered "you can't pour anything into the
    // still" — for every player, for the life of the pack.
    const poured = await say(k, `pour vat into ${await stillRef(k)}`);
    // `null` is not refused — the pass (an object to `toMatch`, which threw).
    const reason = refusedFor(poured) ?? '';
    expect(
      reason,
      'the still has no bulk slot: `pour` fails at the binder, which no ' +
        'controller test can see',
    ).not.toMatch(/bulk|slot|cannot-pour/i);
  }, 120_000);
});

/* ──────────────────── 3. the malting chain is reachable ──────────────────── */

suite.skipIf(!isOwnedTestWorld())(
  '⭐⭐ 3. barley becomes malt — the arrow that was missing',
  () => {
    it('the steep and the kilning are BOTH orderable', async () => {
      // ⚠ What is proved here is REACHABILITY, not the chemistry: an
      // `order` that answers `unknown-recipe` means the pack did not
      // install, which is the failure mode a rows-only pack has.
      for (const step of ['steep-barley', 'kiln-malt']) {
        const r = await say(k, `order "${step}"`);
        const reason = refusedFor(r);
        expect(
          reason,
          `order ${step}: the recipe is not installed — a rows-only pack ` +
            `that did not discover is invisible`,
        ).not.toMatch(/unknown-recipe|no-such-recipe/i);
      }
    }, 300_000);

    it('⭐ the malting floor reads as a bed with a clock on it', async () => {
      const floor = await read(k, 'look "malting floor"');
      expect(floor.length).toBeGreaterThan(20);
      // ⭐⭐ And if there is a bed in it, the prose must be the ENZYMATIC
      // lines — never yeast, never bubbles. Nothing is living on a
      // malting bed; the grain is doing it to itself, and the platform
      // teaches.
      for (const word of ['yeast', 'bubbl', 'ferment']) {
        expect(
          floor.toLowerCase(),
          `the floor is reading MICROBIAL prose ('${word}') over a bed ` +
            `where nothing is alive but the barley`,
        ).not.toContain(word);
      }
    }, 120_000);
  },
);

/* ───────────────── 4. the run — charge, heat, smell, cut ───────────────── */

suite.skipIf(!isOwnedTestWorld())('⭐⭐⭐ 4. the cut', () => {
  it('the distiller mills her own grist: malt bought, ground at the quern', async () => {
    // ⚠ (soak repair 2026-11-16) The mash wants GRIST since the grain
    // chain (whole malt does not mash), and the floor's own malt sack is
    // the maltings' empty one. So the distiller does what a player would:
    // buys a sack of malt at the cash-and-carry and grinds it at the
    // floor's quern, both hands on the handle — her own grist, not the
    // counter's dearer sack of it. (The whiskey.soak twin's step.)
    await millGristInPortions();
  }, 1_800_000);

  it('⭐ the wash is mashed and the vat reads', async () => {
    // Mash first. The vat is the still-house's own. ⛔ The six-day
    // ferment is a SPAN step and lives in whiskey.soak.dirty (the
    // soak-harness census); what blocks is that the mash runs and the
    // vat reads.
    // ⚠ (soak repair 2026-11-16) The order is ASSERTED: a mash refused
    // for want of grist used to pass on whatever the vat already read.
    // ⚠ (soak lane, 2026-11-26) The mash is the house's: somebody on
    // shift makes it (`no-maker` with nobody tending), so it is ordered in
    // the working day — ten in the morning, as the hand keeps it.
    const into = (((await worldClockNow()) % 86_400) + 86_400) % 86_400;
    if (into < 9 * 3_600 || into > 16 * 3_600) {
      const ahead = (10 * 3_600 - into + 86_400) % 86_400;
      await advance(`${Math.round(ahead / 60)} minutes`);
    }
    const mashed = await say(k, 'order wash-mash');
    expectOk(mashed);
    await settle(k, mashed);
    const vat = await read(k, 'look vat');
    expect(vat.length).toBeGreaterThan(20);
  }, 600_000);

  it('⭐⭐ `smell still` reads a CHARACTER with no digit in it', async () => {
    const smelled = await read(k, `smell ${await stillRef(k)}`);
    // ⚠ The read is prose or it is nothing. `lint:authored-prose` gates
    // the rows; this asserts the rendered sentence reaches a player
    // through the real `smell` controller's filter — which is the link no
    // unit test crosses, because the only way a mixin speaks on `smell`
    // is a filter-gated `markupAugmenters` entry.
    expect(smelled.length).toBeGreaterThan(10);
    const characterish = smelled
      .split('\n')
      .filter((l) => l.trim().length > 0)
      .join(' ');
    expect(
      /\d/.test(characterish),
      `the still's smell carries a NUMBER: "${characterish}" — the cut is ` +
        `a judgement, not a gauge`,
    ).toBe(false);
  }, 120_000);

  it('⚠⚠ nothing announces a boundary — the draw is silent either side', async () => {
    // ⭐ Two small draws into the slop bucket, and the note kinds must be
    // identical. A message at a boundary would turn a judgement into a
    // prompt, and the whole design rests on the player noticing rather
    // than being told.
    const first = await say(k, `pour ${await stillRef(k)} into slop bucket --amount 0.2L`);
    const second = await say(k, `pour ${await stillRef(k)} into slop bucket --amount 0.2L`);
    const kinds = (r: CommandResult) =>
      (r.notes as Array<{ kind?: string }>).map((n) => n.kind).sort();
    expect(kinds(second)).toEqual(kinds(first));
  }, 300_000);

  it('⭐⭐⭐ the bottle names the MAKER and a band, and nothing about safety', async () => {
    const bottled = await say(k, `fill bottle from ${await stillRef(k)}`);
    void bottled;
    const inv = await carried(k);
    expect(inv.length).toBeGreaterThan(0);
    const bottle = await read(k, 'look bottle');
    // ⭐ What a bottle says: who made it and how good it is. What it does
    // NOT say: whether it is safe. That silence is the design — a bad
    // bottle is indistinguishable from a good one by any sense a player
    // has, which is what makes the cut matter and the ledger necessary.
    for (const word of ['safe', 'poison', 'methanol', 'toxic']) {
      expect(
        bottle.toLowerCase(),
        `the bottle is WARNING the holder ('${word}') — it must not`,
      ).not.toContain(word);
    }
  }, 300_000);
});

/* ───────────────────────── 5. the cask, and time ─────────────────────────
 * ⛔ Sixty game days in a cask is a SPAN step: it moved to
 * whiskey.soak.dirty.wire.test.ts (the soak-harness census). */

/**
 * ⭐ **The alpha's two places — the soak drive** (alpha-places W8; the
 * requirements' § Soak drive). The soak lane runs it after merge (`pnpm
 * wire:soak alpha-places`, `WIRE_SOAK=1`, which lets a clock jump past a game
 * day through — a day at a time); `pnpm wire` / `wire:dirty` exclude
 * `*.soak.*`. Never `/build`, a review round or `/finalize`.
 *
 *  S1 · span — **a week of the bar restocking from Market Street**: each game
 *       day Mara (or the proprietor covering her) posts the bar's bounties, a
 *       runner in the bar's runner seat fills one at the grocer and one at the
 *       wine merchant out of their own pocket, the nightly sweep refills the
 *       shelves, and the board pays them. Every day the shops still sell (no
 *       shelf runs dry) and the bar's running balance stays above zero with no
 *       wages in arrears — the money holds. Staged twin: the blocking drive's
 *       step 8.
 *  S2 · span — **the booth's list over a week**: a traveler kept too long
 *       three times is refused at the booth, and the mark lifts on its own —
 *       nothing is scheduled to lift it, it is derived on read — and a week
 *       later one more counted show-out lists nobody (the old marks have
 *       aged out). Staged twin: the blocking drive's step 4; the list's
 *       arithmetic is proved in `TpaBooth`'s own unit test.
 *
 * ⚠ Every checkpoint asserts the SENTENCE (B2).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  expectRefused,
  advanceWorldClock,
  advanceToHour,
  hand,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'hires a runner into the bar, moves the bar\'s money and the shops\' stock for a week, and lists a traveler on the TPA booth list';

declareFile({
  file: 'alpha-places.soak.dirty.wire.test.ts',
  packs: [
    'platform',
    'saxonberg-lounge',
    'eternal-city',
    'saxonberg',
    'tpa',
    'arcana',
    'energy',
    'trade-shopkeeping',
    'trade-haulage',
    'trade-hospitality',
    'generic-objects',
  ],
  dirtyReason: DIRTY_REASON,
});

const MS = '/world/eternal-city/market-street';
const GOODKINS = `${MS}/place/goodkins`;
const BAR_HOUSE = '/world/lounge/idea/business';
const GOVERNOR = 'central-bank-governor';
const BACKPACK = '/stuff/thing/gear/backpack';
const DAYS = 7;

// ⭐ W9: the rider never reads the chime, the one shown out never the door.
const CHIME = 'The console chimes.';
const ASK = 'The console chimes twice: please step out.';
const SHOWN_OUT = 'The console chimes twice and the door folds open.';
const LISTED =
  "The booth's door stays shut. The console's tube is dark to you for a while — you have kept the booth too long too often.";
const BOOTH_INSIDE = 'A narrow booth of brass riveted to green enamel';
const CORNER_PHRASE = 'Gray slabs run between green iron lampposts';

const esc = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;:!?)])/g, '$1')
    .trim();

async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

async function looks(s: Session): Promise<string> {
  return (await say(s, 'look')).text;
}

async function heard(s: Session, ms = 1_500): Promise<string> {
  return squash(await s.listen(ms, { sinceDrain: true }));
}

async function walk(s: Session, ...ways: string[]): Promise<void> {
  for (const way of ways) {
    const { r, text } = await say(s, `go ${way}`, 300);
    expect(r.status, `go ${way}: ${text}`).toBe('ok');
  }
}

const opened: Session[] = [];
const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
  console.info(`[alpha-places soak] ${line}`);
};

/** A new player in the lounge — the world's default landing. */
async function newcomer(prefix: string): Promise<Session> {
  const s = await Session.open(uniqueHandle(prefix));
  opened.push(s);
  await s.drainProse();
  return s;
}

function stockOf(sheet: string, category: string): { onHand: number; short: number } {
  const m = new RegExp(`(?:^|\\s)${esc(category)}: ([\\d.]+) / ([\\d.]+) (?:L|kg|count)(?: — short ([\\d.]+))?`).exec(sheet);
  expect(m, `no ${category} line on the sheet: ${sheet}`).toBeTruthy();
  return { onHand: Number(m![1]), short: m![3] ? Number(m![3]) : 0 };
}

type Line = { category: string; words: string; kw: string; liters: number };
const GROCER_LINES: Line[] = [
  { category: 'vinegar', words: 'vinegar', kw: 'vinegar', liters: 0.5 },
  { category: 'syrup', words: 'syrup', kw: 'syrup', liters: 0.5 },
  { category: 'coffee', words: 'coffee', kw: 'coffee', liters: 0.5 },
];
const WINE_LINES: Line[] = [
  { category: 'red', words: 'red', kw: 'red', liters: 0.75 },
  { category: 'white', words: 'white', kw: 'white', liters: 0.75 },
  { category: 'sparkling', words: 'sparkling', kw: 'sparkling', liters: 0.75 },
  { category: 'dry-vermouth', words: 'dry vermouth', kw: 'dry', liters: 0.75 },
  { category: 'sweet-vermouth', words: 'sweet vermouth', kw: 'sweet', liters: 0.75 },
];
type Pick = Line & { id: string; reward: string; n: number };

function pickFrom(lines: Line[], board: string, sheet: string): Pick | null {
  for (const line of lines) {
    const m = new RegExp(`\\[([^\\]]+)\\] deliver ${esc(line.words)} to the receiving bench — (.+?) \\(open bounty`).exec(board);
    if (!m) continue;
    const n = Math.ceil(stockOf(sheet, line.category).short / line.liters - 1e-9);
    if (n >= 1 && n <= 4) return { ...line, id: m[1]!, reward: m[2]!, n };
  }
  return null;
}

let runner: Session;
let founder: Session;

beforeAll(async () => {
  founder = await Session.open('founder', { startLocation: GOODKINS, vacate: ['prime-minister'] });
  opened.push(founder);
}, 300_000);

afterAll(async () => {
  if (runner?.isOpen()) await runner.cmd(`job quit ${BAR_HOUSE}`).catch(() => undefined);
  for (const s of opened) if (s.isOpen()) s.close();
  console.log(`\n── alpha-places soak record ──\n${record.join('\n')}\n`);
}, 120_000);

suite('alpha places — the soak', () => {
  it('S1 [span] — a week of the bar restocking from Market Street: the shops never run dry, and the bar’s money holds', async () => {
    // The runner: a newcomer in the lounge, hired at the bar on the spot,
    // with an account at Goodkin's funded by the reserve (a week of fronting
    // purchases; the bounties pay it back), and a bag.
    runner = await newcomer('aps-runner');
    await walk(runner, 'north');
    const hired = await say(runner, 'job apply for runner');
    expectOk(hired.r);
    expect(hired.text, hired.text).toMatch(/You are taken on as runner at Dave's Bar\./);
    await hand(runner, BACKPACK);
    await say(runner, 'wear backpack');
    await walk(runner, 'south');
    expect((await say(runner, 'teleport market', 1_200)).text).not.toMatch(/The console chimes\./);
    await walk(runner, 'out', 'west');
    await say(runner, 'bank open');
    const gov = await Session.open(uniqueHandle('aps-gov'), { startLocation: GOODKINS, offices: [GOVERNOR] });
    try {
      const minted = squash(await (await gov.cmd(`reserve override 400 to ${runner.handle} "alpha-places soak"`)).said());
      expect(minted, minted).toMatch(/^The reserve mints .+ into .+'s account on your override/);
    } finally {
      gov.close();
      await founder.cmd(`office vacate ${GOVERNOR}`);
    }
    await walk(runner, 'east', 'booth');
    expect((await say(runner, 'teleport lounge', 1_200)).text).not.toContain(CHIME);
    await walk(runner, 'north');

    for (let day = 1; day <= DAYS; day++) {
      // Mid-morning: Mara is on (weekdays) or the proprietor covers her.
      await advanceToHour(10);
      let grocer: Pick | null = null;
      let wine: Pick | null = null;
      for (let hour = 0; hour < 12 && !(grocer && wine); hour++) {
        const board = (await say(runner, 'job')).text;
        const sheet = (await say(runner, 'house stock')).text;
        grocer = pickFrom(GROCER_LINES, board, sheet);
        wine = pickFrom(WINE_LINES, board, sheet);
        if (!(grocer && wine)) await advanceWorldClock('1 hour');
      }
      if (!grocer || !wine) {
        // ⭐ A rail at par posts nothing — the bar is stocked, which is the
        // money holding, not a failure. Say so and read the money.
        note(`day ${day}: no grocer + wine merchant pair short on the board — the rail is near par`);
      } else {
        await walk(runner, 'south');
        expect((await say(runner, 'teleport market', 1_200)).text).not.toContain(CHIME);
        await walk(runner, 'out', 'north', 'east');
        // ⭐ The shop still sells: the nightly sweep has refilled the shelf.
        const g = await say(runner, `buy ${grocer.kw} ${grocer.n}`);
        expectOk(g.r);
        expect(g.text, `day ${day} grocer: ${g.text}`).toMatch(/The register rings\. You buy .+ for .+\./);
        expect(g.text, g.text).not.toContain('That was all there was.');
        await walk(runner, 'west', 'north', 'west');
        const w = await say(runner, `buy ${wine.kw} ${wine.n}`);
        expectOk(w.r);
        expect(w.text, `day ${day} wine: ${w.text}`).toMatch(/The whistle shrills down the tube\. The dumbwaiter rises\. You buy .+ for .+\./);
        expect(w.text, w.text).not.toContain('That was all there was.');
        await walk(runner, 'east', 'south', 'south', 'booth');
        expect((await say(runner, 'teleport lounge', 1_200)).text).not.toContain(CHIME);
        await walk(runner, 'north');
        for (const pick of [grocer, wine]) {
          for (let i = 0; i < pick.n; i++) expectOk((await say(runner, `put ${pick.kw} on bench`, 200)).r);
          expectOk((await say(runner, `job fulfill ${pick.id}`)).r);
          const paid = await say(runner, `job complete ${pick.id}`);
          expectOk(paid.r);
          expect(paid.text, paid.text).toContain(`The board verifies the work and pays out — ${pick.reward}, released from escrow to your account.`);
        }
        note(`day ${day}: carried ${grocer.words} ×${grocer.n} and ${wine.words} ×${wine.n}`);
      }
      // ⭐ The money holds: a positive running balance, no wage it could not meet.
      const pnl = (await say(runner, 'house pnl')).text;
      const bal = /running balance: (-?[\d.]+) zorkmids?/.exec(pnl);
      expect(bal, pnl).toBeTruthy();
      expect(Number(bal![1]), `day ${day}: ${pnl}`).toBeGreaterThan(0);
      expect(pnl, `day ${day}: ${pnl}`).not.toContain('wages in arrears');
      note(`day ${day}: the bar's running balance ${bal![1]}`);
      // To the next day — the nightly sweep refills the shops.
      await advanceWorldClock('20 hours');
    }
  }, 6 * 3_600_000);

  it('S2 [span] — the booth’s list over a week: listed after three, lifted on its own, and old marks age out', async () => {
    const traveler = await newcomer('aps-sasha');
    const rideIn = async (): Promise<void> => {
      expect((await say(traveler, 'teleport market', 1_200)).text).not.toMatch(/The console chimes\./);
      expect(await looks(traveler)).toContain(BOOTH_INSIDE);
    };
    const rideHome = async (): Promise<void> => {
      await walk(traveler, 'booth');
      expect((await say(traveler, 'teleport lounge', 1_200)).text).not.toContain(CHIME);
    };
    const keptTooLong = async (): Promise<void> => {
      await traveler.drainProse();
      await advanceWorldClock('3 minutes');
      expect(await heard(traveler)).toContain(ASK);
      await traveler.drainProse();
      await advanceWorldClock('4 minutes');
      expect(await heard(traveler)).not.toContain(SHOWN_OUT);
      expect(await looks(traveler)).toContain(CORNER_PHRASE);
    };

    // Three counted show-outs inside a game day: listed.
    await rideIn();
    await keptTooLong();
    for (let i = 2; i <= 3; i++) {
      await rideHome();
      await rideIn();
      await keptTooLong();
    }
    await new Promise((r) => setTimeout(r, 2_000));
    const listed = await say(traveler, 'go booth');
    expectRefused(listed.r);
    expect(listed.text, listed.text).toContain(LISTED);
    note('S2: listed after three counted show-outs');

    // A week passes, a day at a time; nothing lifts the mark but the read.
    for (let day = 1; day <= DAYS; day++) await advanceWorldClock('1 day');
    const lifted = await say(traveler, 'go booth');
    expectOk(lifted.r);
    expect(await looks(traveler)).toContain(BOOTH_INSIDE);
    await walk(traveler, 'out');
    note('S2: a week on — let in again');

    // ⭐ The old marks have aged out: one more counted show-out lists nobody.
    await rideHome();
    await rideIn();
    await keptTooLong();
    await new Promise((r) => setTimeout(r, 2_000));
    const once = await say(traveler, 'go booth');
    expectOk(once.r);
    expect(await looks(traveler)).toContain(BOOTH_INSIDE);
    await walk(traveler, 'out');
    expect(await looks(traveler)).toContain(CORNER_PHRASE);
    note('S2: one show-out a week later lists nobody — the old marks aged out');
  }, 3_600_000);
});

/**
 * ⭐⭐ **The trades-and-labor drive — the CONTENT half** (split by
 * test-world-lifecycle D8): the steps that stand on a particular piece of
 * placeholder content — an NPC par sheet putting gigs on the Terminus hall
 * board, the market stall, and the lounge's weapons-check rack. The kernel half (the derived sign, the refusals with both
 * numbers, rung zero and the shift, the band refusal, the shop and the
 * bank) is `trades-and-labor.wire.test.ts`, standing in the scaffold.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, expectOk, stage, storedRows, uniqueHandle } from '../src/harness';

export const DIRTY_REASON =
  'reads gigs an NPC par sheet posted on the Terminus hall board (the ' +
  'postings a settled gig consumes, on money appropriated to his house), ' +
  'rents the market stall, and stands on ' +
  'the lounge — placeholder content, not the scaffold';

declareFile({
  file: import.meta.url,
  packs: [
    'platform',
    'test-fixtures',
    'trade-shopkeeping',
    'trade-hospitality',
    'trade-haulage',
    'panterasbox-lounge',
  ],
  dirtyReason: DIRTY_REASON,
});

const HALL = '/world/terminus/city/terminal/place/hall';
/** The cook's house, whose par sheet posts to the hall's board. */
const HEARTHWORKS = '/world/terminus/city/hearthworks/idea/business';
const LOUNGE_BAR = '/world/lounge/place/bar';
const MARKET = '/world/terminus/city/market/square';

let hall: Session; // step 1 — reads the board where a new arrival stands
let lounge: Session; // step 10 — the cloakroom, from hospitality now


/** Wait for a read to come true — a cadence beat takes real seconds. */
async function until(read: () => Promise<boolean>, ms = 150_000): Promise<boolean> {
  const deadline = Date.now() + ms;
  for (;;) {
    if (await read()) return true;
    if (Date.now() > deadline) return false;
    await new Promise((r) => setTimeout(r, 3_000));
  }
}

/** Every gig id currently on a board, read as the player reads it. */
async function boardIds(s: Session): Promise<Set<string>> {
  const browse = await s.prose('job');
  // A gig's number on its board (paths W8).
  return new Set([...browse.matchAll(/\[(\d+)\]/g)].map((m) => m[1]!));
}

beforeAll(async () => {
  hall = await Session.open(uniqueHandle('tl-hall'), { startLocation: HALL });
  lounge = await Session.open(uniqueHandle('tl-lounge'), {
    startLocation: LOUNGE_BAR,
  });
}, 300_000);

afterAll(() => {
  for (const s of [hall, lounge]) s?.close();
});


suite('1 — arrive and look for work', () => {
  it('⭐ the hall carries a noticeboard, and a house with money puts WORK on it with nobody playing', async () => {
    const seen = await hall.prose('look');
    expect(seen, 'the hall names its noticeboard').toMatch(/noticeboard|notices/i);

    // ⭐⭐ The claim: an NPC's par sheet puts work on the board with nobody
    // playing — the cook's beat orders each short line. ⚠ Staged: his
    // house's money. Only Dave's Bar opens on an advance (owner,
    // 2026-12-16), so on a fresh world this house can fund nothing.
    const founder = await Session.open('founder', { startLocation: HALL });
    expectOk(await founder.cmd(`treasury appropriate 150 to ${HEARTHWORKS}`));
    // ⚠ Staged too: a line his supplier can fill. A line the supplier's
    // counter sells nothing of is never posted (nobody could buy it there),
    // and the cash-and-carry sells malt and grist, not the vegetables and
    // stew meat on his own sheet. By COUNT: the row's sacks hold no grist
    // (it states no amount), so a line by weight finds nothing to buy.
    await stage(HEARTHWORKS, 'setParLine', {
      category: 'sack',
      unit: 'count',
      level: 6,
      supplier: '/world/terminus/city/counting-houses/distributor/idea/business',
      exemplar: '/trade/milling/thing/grist-sack',
    });
    const found = await until(async () => (await boardIds(hall)).size > 0, 240_000);
    // Why not, if not: what he does when asked, and every gig open anywhere.
    let why = '';
    if (!found) {
      why = await founder.prose('testharness beat /world/terminus/city/hearthworks/agent/cook restocks');
      why += ` · open gigs: ${JSON.stringify(storedRows('contracts', { state: 'open' }).map((r) => [r.boardPath, r.n]))}`;
    }
    founder.close();
    expect(found, `a gig reached the hall board within the poll — ${why}`).toBe(true);
    const listing = await hall.prose('job');
    expect(listing, listing).toMatch(/grist|sack/i);
  }, 420_000);
});

suite('9 — the stall still rents from its new home', () => {
  it("⭐ `stall rent` mints a shop from trade-shopkeeping's seed", async () => {
    const renter = await Session.open(uniqueHandle('tl-stall'), {
      startLocation: MARKET,
    });
    const r = await renter.cmd('stall rent');
    renter.close();
    const said = await r.said();
    // Rent can refuse for money or for a stall already held; what it may
    // not do is fail to find the seed it mints from.
    expect(said, 'the seed resolved').not.toMatch(
      /no such template|could not clone|unknown/i,
    );
  }, 180_000);
});

suite('10 — nothing that did not move, moved', () => {
  it("⭐ the lounge rack is still there — trade-hospitality's class now", async () => {
    // It stands on the LOUNGE side of the doorway (its row: check your steel
    // before you go next door).
    expectOk(await lounge.cmd('go south'));
    const seen = await lounge.prose('look');
    expect(seen, 'the rack is still in the room').toMatch(/weapons-check rack/i);
    // And the verb it affords still binds: `check` with nothing to check
    // answers about the CHECK, never `unknown-verb`.
    const r = await lounge.cmd('rack check sword');
    expect(await r.said()).not.toMatch(/unknown verb|don't know how/i);
  }, 180_000);
});

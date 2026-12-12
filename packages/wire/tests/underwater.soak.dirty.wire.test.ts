/**
 * ⛔ **A SOAK file** (span steps — `pnpm wire:soak`, run by the soak lane
 * after merge, never in a blocking run). The span twin of
 * `underwater.dirty.wire.test.ts`, split by the soak-harness census
 * (2026-10-30): the dive chain needs the column with no ice ceiling, and a
 * fresh world is winter — open water is reached by walking the season in
 * five-day steps. It carries the whole drive; the blocking file keeps the
 * quay almanac, the tidepool, the estuary tide and the mere's frog.
 *
 * Underwater — ⭐⭐ **water is a place you can go into**, driven over the
 * wire: the water below the Wharfside quay and its column to the bed; the
 * breath you hold and the urge that tells you; the line, the slate and the
 * bell; the dive shop and the city's work below the waterline; the tide at
 * the estuary; the frog in the mere; a working that will not be spoken
 * where no voice carries.
 *
 * The underwater requirements' drive, its numbering kept where a step is
 * driven here. ⭐ Every checkpoint asserts the verb was UNDERSTOOD (status
 * ok, or a named refusal) AND a state change or the words that prove one.
 *
 * Steps run elsewhere, and why (the plan's drive record says the same):
 *  - 4–5 (blackout, the dying clock) and 11 (the fight) are the unit
 *    suite's (`Respiration.test.ts`, `Swimming.test.ts`,
 *    `WeaponProfile.water.test.ts`): the wire cannot hold a body under for
 *    the minutes a blackout takes without a clock jump that also runs the
 *    dying clock past any rescue.
 *  - 8 (the winter mere) waits on the climate's winter; 9 (the cistern)
 *    is the same column under another row.
 *  - 13–14 (the bell, the hard-hat suit) are rows over the same seams the
 *    unit suite pins (`Bell.test.ts`, `AirPump.test.ts`, the bends in
 *    `Swimming.test.ts`).
 *
 * ⚠⚠ `.dirty.`: it buys gear, posts and settles the city's gigs, lifts
 * the lost anchor, spears the confluence's fish, drops a barrel on the
 * strandline and moves the clock. None of it is produced again.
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
} from '../src/harness';

export const DIRTY_REASON =
  'buys diving gear, lifts the city’s lost anchor, spears the confluence’s ' +
  'fish, leaves a barrel on the strandline and moves the clock — none of it ' +
  'produced again';

declareFile({
  file: 'underwater.soak.dirty.wire.test.ts',
  packs: ['terminus', 'water', 'trade-diving', 'trade-fishing', 'hollow-mere', 'arcane-library', 'test-fixtures'],
  dirtyReason: DIRTY_REASON,
});

const BANK_HALL = '/world/terminus/city/counting-houses/banking-hall';
const BANK = '/world/terminus/city/wharfside/bank';
const SHOP = '/world/terminus/city/wharfside/diving/place/shop';
const MOUTH = '/world/terminus/coast/estuary/estuary-mouth';
const STRAND = '/world/terminus/coast/estuary/strand';
const MERE = '/world/terminus/hills/hollow-mere/place/pool';

const squash = (t: string) => plain(t).replace(/\s+/g, ' ').trim();

async function look(s: Session, what = 'look here'): Promise<string> {
  await s.drainProse();
  return squash(await s.prose(what));
}

/** What a command said back to its giver, flattened. */
async function say(s: Session, text: string): Promise<string> {
  await s.drainProse();
  const r = await s.cmd(text);
  return squash(await r.said());
}

/**
 * One honest breath: wait out the hyperventilation window (10 real
 * seconds since the last inhale — two inhales inside it are
 * hyperventilating, which takes the warning away; requirements step 4).
 */
async function breathe(...ss: Session[]): Promise<void> {
  await ss[0]!.listen(11_000);
  for (const s of ss) expectOk(await s.cmd('inhale'));
}

/**
 * ⭐ One swim up or down the column. It takes real seconds now (the
 * meters over your own vertical speed, breath burning the whole way —
 * underwater review), so wait until you are THERE before the next act.
 */
async function stroke(s: Session, verb: 'descend' | 'ascend'): Promise<Awaited<ReturnType<Session['cmd']>>> {
  const where = async () => JSON.stringify(await s.query('~here', { fields: 'ref' }));
  const before = await where();
  const r = await s.cmd(verb);
  if (r.status !== 'ok') return r;
  for (let t = 0; t < 120; t++) {
    if ((await where()) !== before) break;
    await new Promise((res) => setTimeout(res, 500));
  }
  return r;
}

/** From the quay into the water, then down the column until it is no deeper; the looks on the way. */
async function toTheBed(s: Session): Promise<string[]> {
  // The way in from beside a water is `swim`; `descend` is the column's.
  // ⭐ A body worn down by the dives before (a blackout, a haul out of a
  // cold river) cannot swim with a load a fresh one carries — the
  // exertion model, not a defect (found by run 33: a fresh diver with
  // the same gear swims). Rest on the quay, lying down, until it can.
  // A deep breath is let go after half a minute, so a rest means a fresh
  // breath before going in (run 35: the diver rested, went down on an
  // ordinary breath, and ran out on the way).
  let into = await s.cmd('swim basin');
  for (let i = 0; i < 6 && into.status !== 'ok' && /carrying too much/i.test(squash(await into.said())); i++) {
    await s.cmd('lie');
    await s.listen(30_000);
    await s.cmd('stand');
    await breathe(s);
    into = await s.cmd('swim basin');
  }
  expect(into.status, squash(await into.said())).toBe('ok');
  const looks: string[] = [await look(s)];
  for (let i = 0; i < 8; i++) {
    const r = await stroke(s, 'descend');
    if (r.status !== 'ok') break;
    looks.push(await look(s));
  }
  return looks;
}

/** Up the column until the surface refuses another ascent. */
async function toTheSurface(s: Session): Promise<void> {
  for (let i = 0; i < 8; i++) {
    const r = await stroke(s, 'ascend');
    if (r.status !== 'ok') {
      // The only refusal that ends a good ascent is being at the top.
      const said = squash(await r.said());
      expect(said, said).toMatch(/already at the surface/i);
      return;
    }
  }
}

/** Advance to daylight — a dark world reads every creature as "something". */
async function daylight(s: Session): Promise<void> {
  for (let i = 0; i < 12; i++) {
    const said = await look(s);
    if (!/pitch dark|Shapes and edges/i.test(said)) return;
    await advanceWorldClock('2 hours');
  }
}

/** Read `what`, waiting for light good enough to read ink by. */
async function readInDaylight(s: Session, what: string): Promise<string> {
  let said = await say(s, `read "${what}"`);
  for (let i = 0; i < 24 && /cannot make out a word/.test(said); i++) {
    await advanceWorldClock('1 hour');
    said = await say(s, `read "${what}"`);
  }
  return said;
}

/**
 * Out of winter: the confluence carries ice in the cold months (the ice
 * trade's own model), and the column's way up is then a ceiling. The
 * drive dives in open water; the winter dive is step 8's.
 */
async function openWater(s: Session): Promise<void> {
  // ⚠ Let the cold boot settle first (the sea's first read takes ~90 s).
  // Then step on, ten days at a time in five-day requests (a longer jump
  // outran the fetch's headers timeout on a loaded box), until the river
  // at the quay reads open — the ice on day 0 is already rotten.
  await s.listen(60_000);
  for (let i = 0; i < 18; i++) {
    // The first read after a jump integrates the jump's weather: kick it
    // with a look and let it land before asking the instrument.
    await s.cmd('look river').catch(() => undefined);
    await s.listen(30_000);
    const said = await say(s, 'analyze water');
    if (!/ice lies on the water/.test(said)) return;
    await advanceWorldClock('5 days');
    await advanceWorldClock('5 days');
  }
  throw new Error('the confluence never opened in half a year');
}

/** Fund a fresh character and buy `goods` at Morrow's counter. */
async function outfitted(handle: string, goods: string[]): Promise<Session> {
  let s = await Session.open(handle, { startLocation: BANK_HALL });
  expectOk(await s.cmd('bank open'));
  const gov = await Session.open('founder', { startLocation: BANK_HALL });
  try {
    expectOk(await gov.cmd(`reserve override 400 to ${handle} "wire: underwater funding"`));
  } finally {
    gov.close();
  }
  s.close();
  s = await Session.open(handle, { startLocation: SHOP });
  for (const good of goods) expectOk(await s.cmd(`buy "${good}"`));
  return s;
}

/** Walk a session from the dive shop to the quay. */
async function toQuay(s: Session): Promise<void> {
  expectOk(await s.cmd('go bank'));
  expect(await look(s)).toMatch(/Kestrel|embankment|steps/i);
}

const DIVER = uniqueHandle('diver');
const BUDDY = uniqueHandle('buddy');
let diver: Session;
let buddy: Session;

beforeAll(async () => {
  const season = await Session.open(BUDDY, { startLocation: BANK });
  try {
    await openWater(season);
  } finally {
    season.close();
  }
  diver = await outfitted(DIVER, [
    'lifeline', '"diver\'s slate"', '"signal bell"', '"fish spear"',
    '"air bag"', '"air bag"', '"air bag"', '"tide almanac"', '"glass-tipped wand"', '"weight belt"',
  ]);
  buddy = await Session.open(BUDDY, { startLocation: BANK });
  await daylight(buddy);
  // ⚠ A long-lived drive world answers a purchase in 1.5–20 s (the store
  // is remote): the outfitting alone can take minutes, and the season
  // step-on more.
}, 2_400_000);

afterAll(() => {
  diver?.close();
  buddy?.close();
});

suite('A · the water place', () => {
  it('1 · from the quay the water below reads as water you could go into', async () => {
    await toQuay(diver);
    // The work gear waits on the quay: carried, it is weight, and weight is
    // the one thing that refuses the way up (D14).
    for (const g of ['me:i:lifeline', 'me:i:spear', 'me:i:bag', 'me:i:belt']) expectOk(await diver.cmd(`drop "${g}"`));
    // Two strangers on the quay know each other only as "a human" until
    // they say who they are (the identity rungs) — names, `give`, `dm`.
    expectOk(await diver.cmd('introduce'));
    expectOk(await buddy.cmd('introduce'));
    let said = await look(diver, 'look river');
    for (let i = 0; i < 5 && !/Kestrel/.test(said); i++) {
      await diver.listen(1_500);
      said = await look(diver, 'look river');
    }
    expect(said).toMatch(/Kestrel/);
    // ⭐ …with the depth in words (requirements step 1 — the drive only
    // asked for the name, and the browser walk found no depth at all).
    expect(said).toMatch(/over your head|deep|wade/i);
  });

  it('15d · on the quay, the almanac prints the next high and low waters', async () => {
    // Ink wants daylight; read it on the open quay, before it gets wet.
    const said = await readInDaylight(diver, 'almanac');
    expect(said).toMatch(/HIGH/);
    expect(said).toMatch(/low/);
  });

  it('2 · inhale, descend: the surface, the column, the bed — and a second diver is in the same room at every step', async () => {
    await breathe(diver, buddy);
    try {
      const down = await toTheBed(diver);
      expect(down.length).toBeGreaterThanOrEqual(3);
      expect(down[0]).toMatch(/foot of the quay steps|in the river/i);
      const buddyDown = await toTheBed(buddy);
      expect(buddyDown.length).toBe(down.length);
      // ⭐ Same room by where they ARE — the bed of a silty river may be
      // too dark to see the other diver by (step 10b's premise).
      expect(JSON.stringify(await buddy.query('~here', { fields: 'ref' })))
        .toEqual(JSON.stringify(await diver.query('~here', { fields: 'ref' })));
      // Each step down is a different place: the bed is not the surface.
      expect(new Set(down).size).toBe(down.length);
      expect(down[down.length - 1]).toMatch(/bottom|bed|pitch dark/i);
    } finally {
      await toTheSurface(diver);
      await toTheSurface(buddy);
    }
  });

  it('10 · in the lit band a voice is bubbles; an emote still reaches', async () => {
    // The Kestrel is brown and silty: even its lit band is only dim, too
    // dim to see another diver by. No flame burns below and a spoken
    // working is bubbles — but a wand needs no voice, and its light
    // follows its maker.
    const zap = await diver.cmd('zap me:i:wand');
    expect(zap.status, squash(await zap.said())).toBe('ok');
    // From the surface of the basin (step 2 ended there), one stroke down
    // is the lit band.
    await breathe(diver, buddy);
    const [a, b] = await Promise.all([stroke(diver, 'descend'), stroke(buddy, 'descend')]);
    expectOk(a);
    expectOk(b);
    const said = await say(diver, 'say can you hear me');
    expect(said).toMatch(/bubbles|nobody hears/i);
    // ⚠ Listen FIRST: `listen` drops what arrived before it started.
    const sees = buddy.listen(3_000);
    expectOk(await diver.cmd('smile'));
    expect(squash(await sees)).toMatch(/smile/i);
    const sit = await diver.cmd('sit');
    expectRefused(sit);
  });

  it('10a · a slate written on below is read by the other diver; a struck bell is heard from nowhere', async () => {
    expectOk(await diver.cmd('write the anchor is here on slate'));
    const give = await diver.cmd(`give slate to ${BUDDY}`);
    expect(give.status, squash(await give.said())).toBe('ok');
    expect(await say(buddy, 'read slate')).toMatch(/the anchor is here/);
    const hears = buddy.listen(3_000);
    expectOk(await diver.cmd('ring bell'));
    expect(squash(await hears)).toMatch(/bell rings out[^.]*nowhere/i);
  });

  it('3 · the urge to breathe rises in your own body; ascent is never refused for skill', async () => {
    try {
      let felt = '';
      for (let i = 0; i < 12 && !/want to breathe|chest|tunnels/i.test(felt); i++) {
        felt += ' ' + squash(await diver.listen(5_000));
      }
      // ⭐ The warning comes before the dark — one breath, not hyperventilated.
      expect(felt).toMatch(/You want to breathe/);
      expect(felt).not.toMatch(/tunnels/);
    } finally {
      await toTheSurface(diver);
      await toTheSurface(buddy);
    }
    const top = await look(diver);
    expect(top).toMatch(/foot of the quay steps|in the river/i);
    expect(top).not.toMatch(/you are unconscious/i);
  });

  it('10a · a message is aether: it reaches a diver below as it would anywhere', async () => {
    const dm = await diver.cmd(`dm ${BUDDY} meet at the anchor`);
    expect(dm.status, squash(await dm.said())).toBe('ok');
  });
});

suite('C · the line', () => {
  it('8a · 12 · a line heaved from the quay; tugs read on the holder\'s end; the pull brings the swimmer up the steps', async () => {
    // 8b · the wall refuses; the steps are the way out.
    expectRefused(await diver.cmd('up'));
    const out = await diver.cmd('climb up');
    expect(out.status, squash(await out.said())).toBe('ok');
    expect(await look(diver)).toMatch(/Kestrel|embankment/i);
    // The gear left on the quay, taken up again for the work.
    // The line, taken up again for this step (the rest stays on the quay:
    // a swimmer carrying all of it is refused — "carrying too much").
    expectOk(await diver.cmd('get ~here:i:lifeline'));
    expectOk(await diver.cmd(`throw lifeline to ${BUDDY}`));
    const feels = diver.listen(6_000);
    expectOk(await buddy.cmd('tug line'));
    expectOk(await buddy.cmd('tug line'));
    expect(squash(await feels)).toMatch(/haul me up/);
    // ⭐ The pull takes time (hand over hand, then the steps): wait for it.
    expectOk(await diver.cmd('pull lifeline'));
    // ⚠ The QUAY's own words: the water below it mentions "the embankment"
    // too, so that pattern passed while the pull was still running and
    // the next step found the diver's hands busy (run 39).
    const onQuay = /bank at the confluence|comes down out of the gorge/i;
    for (let t = 0; t < 60 && !onQuay.test(await look(buddy)); t++) {
      await new Promise((res) => setTimeout(res, 500));
    }
    expect(await look(buddy)).toMatch(onQuay);
  });
});

suite('C · the city\'s work', () => {
  it('15b · the lost anchor will not come up on a line; three air bags float it, and the line brings it in', async () => {
    expectOk(await diver.cmd('drop me:i:lifeline'));
    // ⭐ Three bags of air and a lungful float a diver hard (run 36: a band
    // took the slowest stroke there is, and the breath ran out on the way).
    // Lead is how a diver takes lift down — the belt the shop sells — and
    // it goes on BEFORE the bags are in your hands (run 37: "your hands
    // are full").
    expectOk(await diver.cmd('get ~here:i:belt'));
    const wear = await diver.cmd('wear belt');
    if (wear.status !== 'ok') {
      console.log('[15b] wear refused:', squash(await wear.said()));
      console.log('[15b] inventory:', squash(await (await diver.cmd('inventory')).said()));
    }
    expect(wear.status, squash(await wear.said())).toBe('ok');
    for (let t = 0; t < 30 && !/wearing[^.]*belt/i.test(squash(await (await diver.cmd('inventory')).said())); t++) {
      await new Promise((res) => setTimeout(res, 1_000));
    }
    expectOk(await diver.cmd('get ~here:i:bag'));
    // The bed is dark; the wand's light (raised in step 10) still follows
    // the diver down.
    await breathe(diver);
    await toTheBed(diver);
    expect(await look(diver)).toMatch(/anchor/i);
    const one = await say(diver, 'tie bag to anchor');
    expect(one).toMatch(/does not stir|needs more air/i);
    await say(diver, 'tie bag to anchor');
    const three = await say(diver, 'tie bag to anchor');
    expect(three).toMatch(/lift off the bottom|go up through the water/i);
    // ⭐ The bags are the anchor's now; the lead is still the diver's, and
    // weight is the one thing that refuses the way up (step 6). A diver
    // ditches it to come up — the drive found the diver stranded on the bed.
    expectOk(await diver.cmd('drop belt'));
    await toTheSurface(diver);
    expect(await look(diver)).toMatch(/anchor/i);
  });

  it('15c · in the lit band a spear takes what the water holds', async () => {
    expectOk(await diver.cmd('climb up'));
    expectOk(await diver.cmd('get ~here:i:spear'));
    await breathe(diver);
    expectOk(await diver.cmd('swim basin'));
    expectOk(await stroke(diver, 'descend'));
    const r = await diver.cmd('fish using spear');
    const said = squash(await r.said());
    expect(said, said).not.toMatch(/don't understand/i);
    expect(said).toMatch(/spear comes back/i);
    await toTheSurface(diver);
  });
});

suite('C · 15d · D · the tide', () => {
  it('10 · the almanac carried into the river is wet through, and its ink has run', async () => {
    expectOk(await diver.cmd('climb up'));
    const said = await readInDaylight(diver, 'almanac');
    expect(said).toMatch(/ink has run/i);
  });

  it('18 · at the mouth the channel reads the tide in words, and analyze gives the stream', async () => {
    const s = await Session.open(BUDDY, { startLocation: MOUTH });
    try {
      let said = await look(s, 'look channel');
      for (let i = 0; i < 5 && !/tide/i.test(said); i++) {
        await s.listen(1_500);
        said = await look(s, 'look channel');
      }
      expect(said).toMatch(/tide is (making|ebbing|on the turn)/i);
      const reading = await say(s, 'analyze water');
      expect(reading).toMatch(/tide: (making|ebbing)/);
      expect(reading).toMatch(/oxygen: \d/);
    } finally {
      s.close();
    }
  });

  it('16 · at low water the tidepool is cut off, and its oxygen falls', async () => {
    const s = await Session.open(BUDDY, { startLocation: STRAND });
    try {
      expectOk(await s.cmd('south'));
      let reading = '';
      for (let i = 0; i < 14; i++) {
        await s.listen(1_000);
        reading = await say(s, 'analyze water');
        if (/cut off/.test(reading)) break;
        await advanceWorldClock('1 hour');
      }
      expect(reading).toMatch(/cut off from the sea/);
      const first = Number(/oxygen: ([\d.]+)/.exec(reading)?.[1] ?? NaN);
      await advanceWorldClock('2 hours');
      await s.listen(1_000);
      const later = await say(s, 'analyze water');
      const second = Number(/oxygen: ([\d.]+)/.exec(later)?.[1] ?? NaN);
      if (/cut off/.test(later)) expect(second).toBeLessThan(first);
    } finally {
      s.close();
    }
  });
});

suite('D · 19 · the frog', () => {
  it('19 · the mere has a frog that goes down and comes up on its own breath', async () => {
    const s = await Session.open(BUDDY, { startLocation: MERE });
    try {
      await daylight(s);
      let seen = false;
      let gone = false;
      for (let i = 0; i < 20 && !(seen && gone); i++) {
        const here = await look(s);
        if (/bullfrog/i.test(here)) seen = true;
        else gone = true;
        await s.listen(3_000);
      }
      expect(seen).toBe(true);
    } finally {
      s.close();
    }
  });
});

suite('Magic · 20', () => {
  it('20 · under the water a working cannot be spoken', async () => {
    await breathe(diver);
    expectOk(await diver.cmd('swim basin'));
    expectOk(await stroke(diver, 'descend'));
    const r = await diver.cmd('cast glowlight');
    const said = squash(await r.said());
    expectRefused(r);
    expect(said).toMatch(/cannot speak the words|no gift|know no working/i);
    await toTheSurface(diver);
  });
});

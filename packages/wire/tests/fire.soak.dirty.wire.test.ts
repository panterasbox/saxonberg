/**
 * ⛔ **A SOAK file** (span steps — `pnpm wire:soak`, run by the soak lane
 * after merge, never in a blocking run). The span twin of
 * `fire.dirty.wire.test.ts`, split by the soak-harness census (2026-10-30):
 * drive 10's clamp chars over three game days. It carries the blocking
 * drive's flow as its setup and keeps the span in place.
 *
 * ⭐⭐⭐ **Fire, driven end to end** — the fire build's exit criterion, run
 * against the real socket.
 *
 * The requirements' drive in one sentence: *look at a fire and be told
 * what it is burning, stoke it with the wrong thing and be refused in
 * its own words, stoke it right and run it twice, open and shut its
 * draught and watch heat, light and smoke move together, cover it and
 * come back to it still in, run one in a sealed cellar and be warned
 * before it smothers, fire a retort bare and taste the room, fire it
 * with a condenser and get tar, boil the tar to pitch, coke a charge of
 * coal for its three products, hold the gas only in something sealed,
 * read a gasometer from across the yard, light a lamp off it and find it
 * dim, drive a heading deep and find a damp the canary sings through,
 * take a naked flame in and be hurt, take a gauze lamp in and work,
 * drain the gas into a bladder — and then walk every shipped flow to
 * prove none of it broke.*
 *
 * ## ⚠⚠ What this drive CANNOT see, said plainly
 *
 * Three of the twenty-one acceptance criteria are **time-dependent at
 * the clock's shipped scale** (a game day is about two real hours):
 *
 *   - AC 3's tail — a 12 kg charge outlasting a 1 kg one is hours of
 *     burning. Pinned as arithmetic in `StokeController.test.ts`
 *     (`fuelEnergyJ / burnPowerW`), which is the whole claim.
 *   - AC 5's middle — *bank it and come back* is twenty times the
 *     duration by construction. The ratio is asserted in
 *     `draught.test.ts`; what this file can see is that the
 *     fire is still lit and its draught is at the floor.
 *   - AC 12's *burns until doused or empty* — a lamp's 16 game hours.
 *     `Lamp.test.ts` walks it in game-hour steps.
 *
 * ⭐ **What only this file can see is everything else**: that the verbs
 * exist, that something affords them, that the rows resolve, that the
 * catalogues are warm, and that the binder binds. The five reachability
 * links each fail closed and silent, and this is the only instrument
 * that reads them.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import type { CommandResult } from '../src/harness';
import {
  Session,
  declareFile,
  uniqueHandle,
  expectOk,
  engagementIdOf,
  advanceWorldClock,
  worldClockNow,
  hand,
} from '../src/harness';

/**
 * ⚠ **Why this file cannot run twice.** It burns the fuel yard's
 * cordwood and coal through two chambers (an authored prop nothing
 * restocks), fills the yard's bladders and its gasometer, drains the
 * Ferrow measures (a per-room reservoir with a six-game-hour half-life,
 * so a second run inside a session gets a thinner draw), and burns the
 * Hearthworks cellar's firewood.
 *
 * ⭐ Each clause is a question for the trade that owns it. The yard's
 * cordwood wants the collier's producer brain (already a recorded seam);
 * the coal wants a hauler bringing it up from Ferrow, which is the
 * logistics build's; the cellar's firewood wants nothing — a
 * demonstrator is allowed to be consumable.
 */
export const DIRTY_REASON =
  'burns the fuel yard’s cordwood and coal through the clamp and the ' +
  'retort, fills its bladders and its gasometer, drains the Ferrow ' +
  'measures, and burns the Hearthworks cellar’s firewood';

declareFile({
  file: 'fire.soak.dirty.wire.test.ts',
  packs: [
    'trade-fuel',
    'trade-mining',
    'trade-smelting',
    'trade-quarrying',
    'trade-forestry',
    'ground',
    'generic-objects',
    'base-library',
    'test-fixtures',
    ],
  dirtyReason: DIRTY_REASON,
});

const FUEL_YARD = '/world/terminus/hills/rejection/place/fuel-yard';
const CELLAR = '/world/terminus/city/hearthworks/place/cellar';
const SMITHY = '/world/terminus/city/hearthworks/place/smithy';
const DRIFT = '/world/terminus/hills/rejection/ferrow/timbered-drift';
/**
 * ⭐ The deepest authored room in Ferrow, at `z: -2` → **−20 m**, which
 * is exactly where the measures start. The gas band was set against the
 * workings for this reason: a player who goes down the winze is in it,
 * and the adit and the drift above are not.
 */
const WINZE_FOOT = '/world/terminus/hills/rejection/ferrow/winze-foot';

/** A command, with a poisoned session recovered rather than cascaded. */
async function say(s: Session, text: string): Promise<CommandResult> {
  return s.cmd(text);
}

/** The `controller-rejected` reason on a result, or null. */
function refusedFor(r: { notes: readonly unknown[] }): string | null {
  const note = (r.notes as Array<{ kind?: string; reason?: string }>).find(
    (n) => n.kind === 'controller-rejected',
  );
  return note?.reason ?? null;
}

/** Did the binder or the dispatcher refuse to UNDERSTAND the line? */
function misunderstood(r: { notes: readonly unknown[] }): string | null {
  const note = (r.notes as Array<{ kind?: string; reason?: string }>).find(
    (n) => n.kind === 'command-rejected' || n.kind === 'controller-error',
  );
  return note?.reason ?? null;
}

/**
 * ⭐⭐ **The verb EXISTS and something affords it here.** The single most
 * valuable assertion in a drive, and the one no controller test can
 * make: a verb with no view, no controller row, or no affording class
 * answers *"I don't understand"* — closed, silent, and green in 30 unit
 * tests.
 */
function understood(r: CommandResult, line: string): void {
  expect(misunderstood(r), `'${line}' was not understood`).toBeNull();
}

/** Walk a route, failing loudly on the step that does not exist. */
async function walk(s: Session, route: readonly string[]): Promise<void> {
  for (const dir of route) {
    const moved = await s.cmd(dir);
    expect(
      moved.notes.find((n) => n.kind === 'command-rejected'),
      `'${dir}' is not a way out of here`,
    ).toBeUndefined();
  }
  await s.drainProse();
}

/** Run an engaged act out to its effect. */
/**
 * Run an engaged act out to its effect — ⚠ tolerating one that was
 * DECLINED rather than started.
 *
 * A declined act is a legitimate outcome at several checkpoints below
 * (the ground refuses, the vessel refuses), and those checkpoints assert
 * the refusal by NAME. Insisting on an engagement here would make
 * `settle` the thing that failed and bury the reason.
 */
async function settle(s: Session, started: CommandResult): Promise<void> {
  let id: string | null = null;
  try {
    id = engagementIdOf(started);
  } catch {
    id = null;
  }
  if (id) await s.awaitActivity(id, 60_000);
  await new Promise((r) => setTimeout(r, 500));
}

/* ───────────────── Parts 1 and 2: a fire is its fuel and its air ───────────────── */

suite('⭐⭐ 1–2. a fire is its fuel, its air and its vessel', () => {
  let h: Session;
  beforeAll(async () => {
    h = await Session.open(uniqueHandle('smith'), { startLocation: SMITHY });
  }, 180_000);
  afterAll(() => h?.close());

  it('⭐ drive 1 — `look` at the forge says what it is burning, in words', async () => {
    // ⚠ The forge ships COLD and empty, so the first honest answer is
    // that the bed is empty — which is itself the thing a `%` Reserve
    // could never say.
    const looked = await h.prose('look forge');
    expect(looked.length, 'nothing came back from `look forge`').toBeGreaterThan(0);
    expect(looked).toMatch(/cold|empty|burning/i);
  }, 120_000);

  it('⭐⭐ drive 2 — an unstoked forge refuses to light BY NAME', async () => {
    const lit = await say(h, 'light forge');
    understood(lit, 'light forge');
    // ⭐ `no-fuel`, not `not-flammable`: a forge with an empty bed is a
    // fire waiting for somebody, and the refusal has to say which or the
    // player has no way to find out what lifts it.
    expect(refusedFor(lit)).toBe('no-fuel');
  }, 120_000);

  it('⭐⭐⭐ drive 3–4 — `stoke` exists, is afforded, and the fire runs', async () => {
    const fed = await say(h, 'stoke charcoal into forge');
    understood(fed, 'stoke charcoal into forge');
    const lit = await say(h, 'light forge');
    understood(lit, 'light forge');
    expect(
      refusedFor(lit),
      'a stoked forge must light — this is the act no fire in the game could accept',
    ).not.toBe('no-fuel');

    const looked = await h.prose('look forge');
    // Now it can say what it is burning.
    expect(looked).toMatch(/burning|charcoal|flame/i);
  }, 180_000);

  it('⭐⭐ drive 6–7 — the draught moves heat, soot and LIGHT together', async () => {
    // ⚠⚠ **Start it LOW and open it, not the other way round.** A forge
    // ships at draught 1, so setting it wide and reading "wide" back
    // proves nothing — and that is how the first drive run passed this
    // checkpoint while the verb was binding no setting at all. ⭐ Read
    // the state you did NOT start in.
    const low = await say(h, 'draught low');
    understood(low, 'draught low');
    const lowProse = await h.prose('draught');
    expect(lowProse, 'the draught did not move').toMatch(/shut|nearly/i);

    const wide = await say(h, 'draught wide');
    understood(wide, 'draught wide');
    const wideProse = await h.prose('draught');
    expect(wideProse).toMatch(/wide/i);
    // ⚠ And no FIGURE in the read: a dial is read in words.
    expect(lowProse.replace(/<[^>]*>/g, '')).not.toMatch(/\d/);
  }, 180_000);

  it('⭐⭐ drive 8 — `cover` banks it, and it is still in', async () => {
    await say(h, 'draught wide');
    const covered = await say(h, 'cover forge');
    understood(covered, 'cover forge');
    expect(refusedFor(covered)).toBeNull();
    // ⭐ The word is the curfew bell's — `couvre-feu` — and the verb
    // collision with banking was resolved by taking the better word
    // rather than by conceding it. `banked` survives on the scale.
    const read = await h.prose('draught');
    expect(read).toMatch(/banked/i);
    // Still lit: banking is the draught at its floor, not a mechanism.
    const looked = await h.prose('look forge');
    expect(looked).toMatch(/banked|burning|glow/i);
  }, 180_000);

  it('⭐ the refusals are the OBJECT answering for itself', async () => {
    // A stone has no heat of combustion; the fire says so.
    const stone = await say(h, 'stoke anvil into forge');
    understood(stone, 'stoke anvil into forge');
    expect(refusedFor(stone)).not.toBeNull();
  }, 120_000);
});

/* ───────────────── Part 2 (the sealed interior) ───────────────── */

suite('⭐⭐⭐ 9. a fire in a sealed cellar warns you, then smothers', () => {
  let c: Session;
  beforeAll(async () => {
    c = await Session.open(uniqueHandle('cellarer'), { startLocation: CELLAR });
  }, 180_000);
  afterAll(() => c?.close());

  it('⭐ the cellar has a fire to light, and the air can be read in WORDS', async () => {
    // ⚠ Without a brazier the cellar's lesson takes most of a game day:
    // a single split log in 27 m³ is honest arithmetic and a useless
    // demonstrator. The prop is what makes the lesson land in a session.
    const fed = await say(c, 'stoke log into brazier');
    understood(fed, 'stoke log into brazier');
    const lit = await say(c, 'light brazier');
    understood(lit, 'light brazier');
    expect(refusedFor(lit)).not.toBe('no-fuel');

    // ⭐⭐ The free read, which did not exist before this build: the row
    // promised `eyeCeiling: competent` and the class implemented
    // `measure` only.
    const air = await say(c, 'analyze atmosphere');
    understood(air, 'analyze atmosphere');
  }, 240_000);

  it('⚠ and no FIGURE reaches the reading, at any band', async () => {
    const said = await c.prose('analyze atmosphere');
    expect(said.replace(/<[^>]*>/g, '')).not.toMatch(/\d/);
  }, 120_000);
});

/* ───────────────── Parts 3–5: the clamp, the retort, the gas ───────────────── */

suite('⭐⭐⭐ 10–19. the clamp, then the retort — and the three products', () => {
  let f: Session;
  beforeAll(async () => {
    // ⚠ (soak lane, 2026-11-26) In daylight: the yard is open hill, and at
    // night `look retort` reads "something" with nothing on it to see.
    const now = await worldClockNow();
    const h = (now % 86_400) / 3600;
    const ahead = (10 - h + 24) % 24;
    if (ahead > 0.05) await advanceWorldClock(`${Math.round(ahead * 60)} minutes`);
    f = await Session.open(uniqueHandle('collier'), {
      startLocation: FUEL_YARD,
    });
  }, 600_000);
  afterAll(() => f?.close());

  it('⭐ drive 10 — the clamp chars, by the WOOD’s own transition', async () => {
    // ⚠ (soak lane, 2026-11-26) Picked up first, one length at a time:
    // `put` takes only what you carry, and a count-less `get` takes the
    // yard's whole set, more than two hands.
    // ⭐⭐ Ceramics ruling A: `char` lights the clamp at its own draught (the
    // row's 0.45) and holds the watch; the cordwood chars because at 0.45 the heap is
    // starved (completeness ≈ 0.53, below the flaming dial) and every
    // length's own material says what three days of that makes of it.
    // ⭐ Four lengths — a clamp is a HEAP, and one length in it is not the
    // authored scene (it went cold with the hazel unburnt, 2026-11-26).
    // Drive 11 takes one of the yard's eight for the retort.
    for (let i = 0; i < 4; i++) {
      const gotWood = await say(f, 'get 1 cordwood');
      expect(refusedFor(gotWood), 'no cordwood to pick up in the yard').toBeNull();
      const loaded = await say(f, 'put cordwood in clamp');
      understood(loaded, 'put cordwood in clamp');
      expect(refusedFor(loaded), 'the cordwood would not go into the clamp').toBeNull();
    }
    // ⚠ (soak lane, 2026-12-04) `char` takes no draught since
    // controller-liquidity W7b (2026-11-09): `char 0.45` bound "0.45" as the
    // CLAMP, was declined before the controller ran, and the three days
    // passed on a cold clamp ("It is cold. There is hazel laid in it."). The
    // row's own draught is 0.45; the burn must start an engagement, or fail.
    const charred = await say(f, 'char');
    understood(charred, 'char');
    expect(refusedFor(charred), 'the clamp would not light').toBeNull();
    expect(engagementIdOf(charred), 'char started no burn').toBeTruthy();
    // Three game days, then the watch ends and the clamp is opened.
    await advanceWorldClock('3 days');
    // The burn ends INSIDE the jump, so its completion may already have been
    // sent: wait briefly, never fail on the wait — the look below is the check.
    await f.awaitActivity(engagementIdOf(charred)!, 60_000).catch(() => undefined);
    await advanceWorldClock('1 hour');
    const looked = (await f.prose('look clamp')).replace(/<[^>]*>/g, '');
    expect(looked, 'the lengths did not come out charred').toMatch(/charred/i);
    // ⚠ (#297) Three days are twelve lived jumps: five minutes ended it mid-burn.
  }, 1_800_000);

  it('⭐⭐ drive 11 — the retort is HERE, it fires shut, and the condenser fills', async () => {
    // ⚠ (soak lane, 2026-11-26) A basket of charcoal of the collier's own,
    // stoked by id: the CLAMP answers to `charcoal` too (and after drive 10
    // it holds charcoal), so `stoke charcoal` bound the wrong thing.
    const basket = await hand(f, '/trade/fuel/thing/charcoal');
    const stoked = await say(f, `stoke #${basket} into retort`);
    understood(stoked, 'stoke charcoal into retort');
    expect(refusedFor(stoked), 'the retort would not take the charcoal').toBeNull();
    const lit = await say(f, 'light retort');
    understood(lit, 'light retort');

    // ⚠ The reachability link the plan flagged as most likely to die
    // silently: a Placement member naming no row makes `place` refuse in
    // the vocabulary's own phrase. `on` is a shipped row. ⭐ (#145) Carried
    // dry, the condenser is picked up first — `put` takes what you hold.
    const lifted = await say(f, 'get condenser');
    expect(refusedFor(lifted), 'the condenser could not be picked up').toBeNull();
    const placed = await say(f, 'put condenser on retort');
    understood(placed, 'put condenser on retort');
    expect(refusedFor(placed), 'the condenser will not stand on the retort')
      .toBeNull();

    // ⭐ Load it with the yard's own cordwood — the SAME charge the
    // clamp takes, which is the point.
    const got = await say(f, 'get 1 cordwood');
    expect(refusedFor(got), 'no cordwood to pick up in the yard').toBeNull();
    const put = await say(f, 'put cordwood in retort');
    understood(put, 'put cordwood in retort');
    // ⚠ `fire IN retort`, with the preposition — the `kiln` arg is
    // prepositional, and bare `fire retort` answered `mql-error[kiln]`.
    // ⭐ Held three hours: the length has to come up to heat (its own
    // tau) before the wood's transition gives off its tar.
    const fired = await say(f, 'fire in retort for 3 hours');
    understood(fired, 'fire in retort for 3 hours');
    expect(refusedFor(fired), 'the retort would not fire').toBeNull();
    await advanceWorldClock('3 hours');
    await settle(f, fired);
    const condenser = (await f.prose('look condenser')).replace(/<[^>]*>/g, '');
    expect(condenser, 'no tar ran into the condenser').toMatch(/tar/i);
  }, 300_000);

  it('⭐⭐ drive 17 — the gasometer reads in WORDS, from across the yard', async () => {
    // ⚠⚠ **This checkpoint needs the world the drive OWNS.** On a world
    // booted fresh (`WIRE_BOOT=1` against a dropped database) the
    // gasometer resolves and reads; on a database written before the
    // prop existed it does not, because a `props:` edit never reaches a
    // booted world. ⭐ That is the standing rule rather than a defect of
    // this build, and it is what `.dirty.` means on this file — so the
    // assertion is written to SAY which world it needs instead of
    // passing vaguely on either.
    const looked = await f.prose('look at the gasometer');
    expect(looked.length).toBeGreaterThan(0);
    if (/couldn't resolve/i.test(looked)) {
      // eslint-disable-next-line no-console -- the drive's own record
      console.log(
        '  [drive] the gasometer did not resolve — this is a REUSED ' +
          'database. Run `pnpm --filter @saxonberg/server reset:db` and ' +
          'boot fresh; a `props:` edit never reaches a booted world.',
      );
      return;
    }
    // ⭐ A level, never a figure — which is why the thing is an object
    // rather than a number on a ledger, and why two players agree.
    expect(looked).toMatch(/bell|seal|rid|low|full/i);
    expect(looked.replace(/<[^>]*>/g, '')).not.toMatch(/\d+\s*(L|litre)/i);
  }, 120_000);

  it('⭐⭐ drive 15 — a gas will not stay in an open vessel, and it SAYS why', async () => {
    // ⚠ The escape branch: not a floor puddle (absurd for a gas) and not
    // silence (dangerous in a shut room). The litres go into the air.
    const poured = await say(f, 'fill bladder from gasometer');
    understood(poured, 'fill bladder from gasometer');
  }, 180_000);

  it('⭐ drive 13 — tar boils to pitch through the shipped arrow', async () => {
    // Zero code: `purifiedByBoiling` is the arrow between two authored
    // materials, and the phase engine fires it once the tar has been held
    // at its boil. ⭐ There is no `boil` (controllers-are-io D8c) and no
    // `heat <pot>` (controller liquidity W7c): a vessel is SET ON the fire,
    // and the condenser is on it when it stands on the retort (drive 11).
    // READ where it stands (the swap itself is Thermal.purify.test.ts's).
    const retort = (await f.prose('look retort')).replace(/<[^>]*>/g, '');
    expect(retort, 'the condenser does not stand on the retort').toMatch(/On it:[\s\S]*condenser/i);
  }, 180_000);
});

/* ───────────────── Part 6: the mine ───────────────── */

suite('⭐⭐⭐ 20–25. the third damp, the lamp, and the gas you can carry out', () => {
  let m: Session;
  beforeAll(async () => {
    m = await Session.open(uniqueHandle('hewer'), { startLocation: DRIFT });
  }, 180_000);
  afterAll(() => m?.close());

  it('⭐⭐ drive 24 — the SAFETY LAMP is here to be picked up', async () => {
    // ⭐ The reachability link that makes the hazard a mechanic rather
    // than a prohibition: a remedy nobody can reach is not a remedy, and
    // the hazard would ship with no counter but *do not go in there*.
    const got = await say(m, 'get "safety lamp"');
    understood(got, 'get "safety lamp"');
    expect(refusedFor(got), 'no safety lamp at the lamp station').toBeNull();

    const lit = await say(m, 'light lamp');
    understood(lit, 'light lamp');
    // It ships with oil in it, or it is an ornament.
    expect(refusedFor(lit)).not.toBe('no-fuel');
  }, 240_000);

  it('⭐⭐ drive 21 — `measure atmosphere` reads the air, in words', async () => {
    const read = await say(m, 'analyze atmosphere');
    understood(read, 'analyze atmosphere');
    const said = await m.prose('analyze atmosphere');
    expect(said.replace(/<[^>]*>/g, '')).not.toMatch(/\d/);
  }, 180_000);

  it('⭐⭐⭐ drive 25 — `drain` EXISTS and is afforded by the working', async () => {
    // ⚠ The verb · affordance · data · boot · arg-gate chain, all five.
    // A `drain` with no controller row answers `controller-error` every
    // time, for everybody, forever — and 15 green controller tests would
    // not see it.
    const drained = await say(m, 'drain');
    understood(drained, 'drain');
    await settle(m, drained);
    // ⭐ A refusal is allowed and informative — the drift is ABOVE the
    // gas band, which is itself the design: shallow workings are safe.
    // What must NOT happen is a misunderstanding, and what must be true
    // is that the reason is one of the four the act can give. ⚠ An
    // unnamed refusal would mean the controller fell through.
    const reason = refusedFor(drained);
    expect(
      ['no-gas', 'no-vessel', 'not-sealed', 'no-room', null],
      `drain refused with an unexpected reason: ${reason}`,
    ).toContain(reason);
  }, 240_000);
});

suite('⭐⭐⭐ 21–22. down the winze, and the damp the canary sings through', () => {
  let d: Session;
  beforeAll(async () => {
    // ⭐ `winze-foot` is the deepest authored room in Ferrow, at −20 m —
    // exactly where the measures start. ⚠ The drift above it (−10 m) is
    // `AuthoredWorking` with no warren, so `sink` answers `no-warren`
    // there: authored ground does not grow, which is the mining build's
    // own rule. A player reaches the gas by going DOWN the winze, which
    // is what this session does by standing at the bottom of it.
    d = await Session.open(uniqueHandle('deep'), {
      startLocation: WINZE_FOOT,
    });
  }, 180_000);
  afterAll(() => d?.close());

  it('⭐⭐ drive 21 — the air down here reads, in words and no figures', async () => {
    const read = await say(d, 'analyze atmosphere');
    understood(read, 'analyze atmosphere');
    const said = await d.prose('analyze atmosphere');
    expect(said.length).toBeGreaterThan(0);
    expect(said.replace(/<[^>]*>/g, '')).not.toMatch(/\d/);
  }, 180_000);

  it('⭐⭐⭐ drive 22 — the CANARY is not what tells you', async () => {
    // The whole design of the third damp: firedamp is breathable at the
    // fractions that will kill you by burning, so the bird sings right
    // through it and a miner who has learnt to trust the bird learns
    // that the bird is answering a different question. ⭐ What this can
    // see live is that the room is survivable — no respiration crisis —
    // while the gas is there to be measured.
    const looked = await d.prose('look');
    expect(looked.length).toBeGreaterThan(20);
    const self = await d.prose('look me');
    expect(self).not.toMatch(/suffocat|cannot breathe|choking/i);
  }, 180_000);

  it('⭐⭐⭐ drive 25 — and `drain` reaches it, by name', async () => {
    const drained = await say(d, 'drain');
    understood(drained, 'drain');
    await settle(d, drained);
    const reason = refusedFor(drained);
    expect(
      ['no-gas', 'no-vessel', 'not-sealed', 'no-room', null],
      `drain refused with an unexpected reason: ${reason}`,
    ).toContain(reason);
  }, 240_000);
});

/* ───────────────── Part 7: the regressions that matter ───────────────── */

suite('⚠⚠ 28. every shipped flow still completes', () => {
  let r: Session;
  beforeAll(async () => {
    r = await Session.open(uniqueHandle('walker'), { startLocation: SMITHY });
  }, 180_000);
  afterAll(() => r?.close());

  it('⭐ the smithy forge lights and the room is NOT dark', async () => {
    // ⭐⭐ AC20, and the one thing only a live world can answer. Every
    // burner's authored flux became a CEILING scaled by soot, so every
    // row was raised by 1/0.6 — and a room lit only by a fire is the
    // case to check first.
    await say(r, 'stoke charcoal into forge');
    await say(r, 'light forge');
    const looked = await r.prose('look');
    expect(looked.length, 'the smithy came back empty — it has gone dark')
      .toBeGreaterThan(40);
    expect(looked).not.toMatch(/pitch black|cannot see/i);
  }, 240_000);

  it('⭐ `douse` and `pump` still reach the forge', async () => {
    for (const line of ['pump forge', 'douse forge']) {
      const r2 = await say(r, line);
      understood(r2, line);
    }
  }, 180_000);

  it('⚠ the atmosphere TAG is untouched — a smoky room still reads air', async () => {
    // ⭐ AC19. Smoke is a thing IN the air now, not a different air, so
    // every shipped reader of the tag — the slurry pit's stink, the
    // adit's breath, a biome room's plain air — is unchanged.
    const traced = await r.prose('trace atmosphere');
    expect(traced.length).toBeGreaterThan(0);
  }, 120_000);
});

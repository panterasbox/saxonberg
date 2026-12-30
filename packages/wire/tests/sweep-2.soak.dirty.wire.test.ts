/**
 * ⛔ **A SOAK file** (span steps — `pnpm wire:soak sweep-2`, run by the soak
 * lane after merge, never in a blocking run). The span twin of
 * `sweep-2.dirty.wire.test.ts`.
 *
 * ⭐ **Every tracked answer against a recount.** Sweep 2 replaced walks of the
 * world by collections kept current as things change. A blocking step proves a
 * tracker right after one change; what it cannot prove is that NOTHING was
 * missed in a week of them. So a week is lived — sign-ins, dropped lines,
 * sign-outs, a hire and a dismissal a day, the schedules and the weather of
 * seven game days — and at its end each tracker is recounted from its source
 * (`POST /auth/test-recount` → `TrackedApi.auditNamed`), and what a leak would show
 * in is held to what stood when the week began.
 *
 *  S0. *(short)* the recount reaches every shipped tracker, and each is right
 *      in the world as it opened. Run alone, it proves the file.
 *  S1. *(span)* the week.
 *  S2. *(short, after S1)* every tracker matches, and nothing grew without bound.
 *
 * ⚠ `extra` is a fault only in a tracker of LIVE bodies. One of a relation holds
 * what a dormant body's record still says, which a rebuild from the bodies that
 * stand cannot find (D97): those are logged, and never failed.
 *
 * ⚠ `.dirty.`: it hires and dismisses at the testbed bank, funds it, files a
 * report, and moves the world clock a week.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  advanceWorldClock,
  recount,
  hand,
  fundedAccount,
  isOwnedTestWorld,
  BANK,
  BANK_BUSINESS,
  PLAZA,
  TESTBED,
  type TrackerRecount,
} from '../src/harness';

export const DIRTY_REASON =
  'hires and dismisses a teller at the testbed bank each day for a week, pays them from fifty appropriated to it, mints five, ' +
  'files a report, and moves the world clock seven days';

declareFile({
  file: 'sweep-2.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'saxonberg', 'compact-law', 'energy', 'water', 'arcana', 'arcane-library'],
  dirtyReason: DIRTY_REASON,
});

/** Every tracker this build shipped, by name; whether its members are live bodies (`extra` is then a fault). */
const TRACKERS: Record<string, 'live' | 'relation'> = {
  'attendant.leased': 'live',
  'banking.accounts': 'relation',
  'banking.accountsByOwner': 'relation',
  'banking.branches': 'live',
  'employment.businesses': 'live',
  'employment.organizations': 'live',
  'employment.roster': 'relation',
  'energy.gridRows': 'live',
  'floor.seatHolder': 'relation',
  'magic.decoyKinds': 'live',
  'moderation.open': 'relation',
  'parcel.extents': 'live',
  'parcel.institutions': 'live',
  'place.occupied': 'live',
  'player.body': 'live',
  'player.online': 'live',
  'recipes.byCapability': 'live',
  'recipes.byInput': 'live',
  'standing.roll': 'relation',
  'stream.hosts': 'live',
  'subject.byHome': 'relation',
  'water.drainageRows': 'live',
};

const log = (label: string, text: string): void => console.info(`[sweep-2 soak] ${label}: ${text.slice(0, 1_500)}`);
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

let founder: Session;
let officer: Session;
const people = ['s2k-a', 's2k-b', 's2k-c'].map((x) => uniqueHandle(x));
const open = new Map<string, Session>();
/** What stood when the week began, with everybody signed out. */
let began: Awaited<ReturnType<typeof recount>> | null = null;

async function say(s: Session, text: string): Promise<string> {
  return plain(await (await s.cmd(text)).said());
}

const line = (k: TrackerRecount): string =>
  `${k.name} tracked ${k.tracked} recounted ${k.recounted} extra ${k.extra}` +
  `${k.missing.length > 0 ? ` MISSING ${k.missing.slice(0, 4).join(' | ')}` : ''} (${k.reads.calls} reads, at most ${k.reads.maxReturned})`;

/**
 * What a recount finds wrong. ⚠ A tracker whose source is read from the store
 * is compared with a moment just gone, so a change landing between the two
 * reads as a fault; a real one is still there when it is asked again.
 */
async function faults(label: string): Promise<{ wrong: string[]; seen: Awaited<ReturnType<typeof recount>> }> {
  let seen = await recount(Object.keys(TRACKERS));
  let wrong: string[] = [];
  for (let i = 0; i < 4; i++) {
    wrong = seen.trackers
      .filter((k) => k.missing.length > 0 || (TRACKERS[k.name] !== 'relation' && k.extra > 0))
      .map(line);
    if (wrong.length === 0) break;
    await pause(3_000);
    seen = await recount(Object.keys(TRACKERS));
  }
  log(label, `${JSON.stringify(seen.standing)}\n${seen.trackers.map(line).join('\n')}`);
  return { wrong, seen };
}

beforeAll(async () => {
  founder = await Session.open('founder', { startLocation: BANK, wizard: true, committees: [TESTBED], offices: ['prime-minister'] });
  officer = await Session.open(uniqueHandle('s2k-p'), { startLocation: BANK, committees: [TESTBED] });
  await say(officer, 'introduce');
  expectOk(await officer.cmd(`house appoint me to officer at ${BANK_BUSINESS}`));
  expectOk(await founder.cmd(`treasury appropriate 50 to ${BANK_BUSINESS}`));
}, 600_000);

afterAll(async () => {
  for (const s of [founder, officer, ...open.values()]) s?.close();
});

suite.skipIf(!isOwnedTestWorld())('sweep 2 — a week, and every tracker recounted', () => {
  it('S0 · [short] the recount reaches every shipped tracker, and each is right', async () => {
    // Read what nobody has asked for yet: a tracker keeps nothing until it is.
    await say(founder, 'mod queue');
    await say(founder, 'who');
    await say(founder, 'office');
    await say(officer, 'house');
    // An organization named by a word, not a path, reads the organizations by name.
    await say(founder, 'house roster at moderators');
    await say(officer, 'chamber labor');
    await founder.subscribe('/platform/idea/registry/ForumSubscriptionRegistry', { scope: { kind: 'subjects', id: '' } });
    // The kinds a cursed reading lies with (sweep-2 step 27). Read by somebody
    // with nothing else to do: a cursed wand is not let go of.
    const reader = await Session.open(uniqueHandle('s2k-reader'), { startLocation: BANK });
    const thing = await hand(reader, '/stuff/thing/magic/ring-of-veil');
    const wand = await hand(reader, '/stuff/thing/magic/wand-of-stonefist', {
      carriedSpellPath: '/stuff/idea/magic/Spell/identify',
      blessingBand: 'cursed',
    });
    expectOk(await reader.cmd(`zap #${wand} at #${thing}`));
    reader.close();
    // A payment is priced by its bank's branch.
    const payer = uniqueHandle('s2k-payer');
    await fundedAccount(payer, 5, 'wire: sweep-2 soak');
    expect(await say(officer, 'bank open')).toMatch(/account/i);
    const paying = await Session.open(payer, { startLocation: BANK });
    await say(officer, 'introduce'); // the payer has to know who they pay
    expect(await say(paying, `pay ${officer.handle} 1`)).toMatch(/You pay 1 zorkmid/);
    paying.close();
    const { wrong, seen } = await faults('S0');
    expect(wrong, 'each tracker matches its source').toEqual([]);
    expect(seen.unread, 'every shipped tracker has been read').toEqual([]);
  }, 600_000);

  it('S1 · a week of sign-ins, drops, sign-outs, a hire a day, the schedules and the weather', async () => {
    for (let day = 1; day <= 7; day++) {
      // Morning: everybody signs in; one is hired and clocks on.
      for (const h of people) {
        const s = await Session.open(h, { startLocation: PLAZA });
        open.set(h, s);
        await say(s, 'introduce');
      }
      const hand = people[day % people.length]!;
      await open.get(hand)!.signOut();
      open.set(hand, await Session.open(hand, { startLocation: BANK }));
      // The officer hires by name, and was not on the plaza to hear it.
      await say(open.get(hand)!, 'introduce');
      expectOk(await officer.cmd(`house appoint ${hand} to teller at ${BANK_BUSINESS}`));
      expectOk(await open.get(hand)!.cmd('clock on'));
      await advanceWorldClock('6 hours');

      // Noon: a line drops and is taken up again; another drops and is left.
      const [first, , third] = people as [string, string, string];
      open.get(first)!.drop();
      await pause(1_500);
      open.set(first, await Session.open(first));
      open.get(third)!.drop();
      await advanceWorldClock('6 hours');

      // Evening: the hand is let go, on shift or not; everybody signs out.
      expectOk(await officer.cmd(`house dismiss ${hand} at ${BANK_BUSINESS}`));
      await say(founder, `who`);
      await say(founder, 'mod queue');
      open.set(third, await Session.open(third));
      for (const h of people) await open.get(h)!.signOut();
      open.clear();
      await advanceWorldClock('12 hours');
      const { seen } = await faults(`S1 day ${day}`);
      if (day === 1) began = seen;
    }
  }, 14_400_000);

  it('S2 · [after S1] every tracker matches its recount, and nothing grew without bound', async () => {
    const { wrong, seen } = await faults('S2');
    expect(wrong, 'each tracker matches its source after the week').toEqual([]);
    expect(began, 'S1 ran').not.toBeNull();
    const size = (r: typeof seen, name: string): number => r.trackers.find((k) => k.name === name)?.tracked ?? 0;
    // The same people, signed out at the same hour: six days on, what stands
    // may move with the weather and the roster, and may not add up by the day.
    for (const what of ['schedules', 'subscriptions', 'feeds'] as const) {
      expect(seen.standing[what], what).toBeLessThanOrEqual(Math.ceil(began!.standing[what] * 1.25) + 20);
    }
    for (const name of ['employment.roster', 'place.occupied', 'player.body', 'player.online', 'attendant.leased']) {
      expect(size(seen, name), name).toBeLessThanOrEqual(Math.ceil(size(began!, name) * 1.1) + 10);
    }
  }, 900_000);
});

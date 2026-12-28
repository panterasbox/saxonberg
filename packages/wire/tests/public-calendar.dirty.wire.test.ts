/**
 * ⭐ The public calendar (front-page W2, D8–D11, D33) — the requirements'
 * calendar transcript, line for line, on a running world:
 *
 *  1  a fresh character's `calendar` lists the weekly broadcast (the
 *     saxonberg pack's shipped program) and ends *You follow: the Compact,
 *     the Office of the Prime Minister, the weekly broadcast from the Acting
 *     PM.*; `calendar --as /compact/legislature` reads *nominations open*;
 *  2  a Capital House vote opens (staged standing, shortened windows, the
 *     wall clock): the body's calendar dates it, the follower's `calendar`
 *     carries *Speaker of the Capital House — the vote closes — the
 *     Compact*, and `calendar add … --as` the body is refused as derived;
 *  3  `calendar follow` / `unfollow`, every line of the transcript;
 *  4  a restart keeps the follows;
 *  5  a shade holds its body's follows (the fork slice). ⚠ It cannot run
 *     `calendar` — the calendar is an app on a carried tuner, and a shade
 *     carries nothing (*Nothing you carry reaches your line — Calendar can't
 *     run.*) — so the drive reads the shade's follows as a wizard.
 *
 * The transcript's own dates are an illustration (2027-01-05 is a Tuesday):
 * the drive asserts each line's words with the world's real dates in their
 * place, and that the body's calendar, the follower's row and `election`
 * agree on the one instant.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  expectOk,
  stageStanding,
  advanceWallClock,
  restartWorld,
  PLAZA,
  TESTBED,
} from '../src/harness';

export const DIRTY_REASON =
  "opens a Speaker election in the Compact's Capital House (elections are kept until the nightly reset), " +
  'shortens the floor windows and kills a character';

declareFile({
  file: 'public-calendar.dirty.wire.test.ts',
  // `saxonberg` ships the weekly broadcast's program and the Moderators'
  // Guild's body; `compact-law` the laws the floor reads.
  packs: ['platform', 'test-fixtures', 'saxonberg', 'compact-law'],
  dirtyReason: DIRTY_REASON,
});

const COMPACT = '/compact/legislature';
const GUILD = '/guild/moderators';
const SHOW = 'The weekly broadcast from the Acting PM';
const FOLLOW_ALL = '  You follow: the Compact, the Office of the Prime Minister, the weekly broadcast from the Acting PM.';
/** `Sat 2027-01-09 10:00` — the entry form's day and time. */
const DAY_TIME = String.raw`[A-Z][a-z]{2} \d{4}-\d\d-\d\d \d\d:\d\d`;

/** The floor's windows the drive shortens (law-set dials: the test seam, as the floor drive does). */
const SHORT: ReadonlyArray<[string, number]> = [
  ['conviction.buildPeriodSeconds', 3600],
  ['legislature.certifyWindowSeconds', 3600],
];

/** MML stripped to its words — keeping every space, so a line reads exactly as written. */
const words = (s: string): string =>
  s
    .replace(/<[^>]*>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/**
 * A command's own reply, line by line, read off its raw frames — `said()` is
 * plain text with runs of spaces collapsed, and the transcript's indents and
 * its two spaces before *(in …)* are part of the line.
 */
async function lines(s: Session, line: string): Promise<string[]> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  await r.said();
  const raw = s
    .allFrames()
    // The reply's own topics: a room's comings and goings and the body's cues are not it.
    .filter((f) => /^(act|shell)\./.test(f.topic) && typeof f.body === 'string')
    .map((f) => f.body as string)
    .join('\n');
  return words(raw.replace(/\\n/g, '\n'))
    .split('\n')
    .filter((l) => l.trim().length > 0);
}

const escape = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

let pm: Session; // the Prime Minister: the floor's dials
let reader: Session; // a fresh character: the follower
let readerHandle = '';
const voters: Session[] = [];
const voterHandles: string[] = [];
const record: string[] = [];

suite('the public calendar — follow, unfollow, a body\'s elections, the broadcast', () => {
  beforeAll(async () => {
    pm = await Session.open(uniqueHandle('cal-pm'), { startLocation: PLAZA, offices: ['prime-minister'] });
    readerHandle = uniqueHandle('cal-reader');
    reader = await Session.open(readerHandle, { startLocation: PLAZA });
    for (const [prefix, weight] of [['cal-w', 660], ['cal-a', 900], ['cal-b', 300], ['cal-c', 640]] as const) {
      const h = uniqueHandle(prefix);
      voterHandles.push(h);
      voters.push(await Session.open(h, { startLocation: PLAZA }));
      await stageStanding(h, 'capital', weight);
    }
  }, 600_000);

  afterAll(async () => {
    for (const h of voterHandles) await stageStanding(h, 'capital', null).catch(() => undefined);
    for (const s of [pm, reader, ...voters]) if (s?.isOpen()) s.close();
    console.log(`\n── public calendar record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it("step 1 — a fresh character follows the defaults: the broadcast's row and *You follow:*; the Compact's calendar, undated", async () => {
    const day = await lines(reader, 'calendar');
    const at = day.indexOf('  Your entries:');
    expect(at, day.join('\n')).toBeGreaterThan(0);
    expect(day[at + 1], day.join('\n')).toMatch(
      new RegExp(`^    Sat \\d{4}-\\d\\d-\\d\\d 10:00 America/Los_Angeles: ${escape(SHOW)}  \\(in about .+\\)$`),
    );
    expect(day.at(-1)).toBe(FOLLOW_ALL);
    const body = await lines(reader, `calendar --as ${COMPACT}`);
    expect(body[0]).toBe("The Compact's calendar:");
    expect(body).toContain('  Speaker of the Labor House — nominations open');
    expect(body).toContain('  Speaker of the Capital House — nominations open');
    record.push(`1 green: ${day[at + 1]!.trim()} · ${FOLLOW_ALL.trim()}`);
  }, 120_000);

  it("step 2 — a Capital vote opens: dated on the Compact's calendar and in the follower's; `calendar add --as` the body refused", async () => {
    for (const [key, value] of SHORT) expectOk(await pm.cmd(`testharness setting ${key} ${value}`));
    const [w, a, b, c] = voters as [Session, Session, Session, Session];
    expect(words(await (await w.cmd(`election stand capital "Every count, the day it's certified."`)).said())).toContain('You stand for Speaker');
    expect(words(await (await a.cmd('election stand capital "Steady hands."')).said())).toContain('You stand for Speaker');
    for (const s of [a, b, c]) expect(words(await (await s.cmd('election close capital')).said())).toContain('You support closing nominations');
    await advanceWallClock('40 minutes');
    await reader.cmd('election capital');
    await advanceWallClock('1 hour');
    const election = words(await (await reader.cmd('election capital')).said());
    expect(election, election).toMatch(/The vote is open until/);

    const body = await lines(reader, `calendar --as ${COMPACT}`);
    expect(body[0]).toBe("The Compact's calendar:");
    const vote = body.find((l) => l.startsWith('  Speaker of the Capital House'));
    const m = new RegExp(
      `^  Speaker of the Capital House — the vote opened (${DAY_TIME}); closes (${DAY_TIME}) \\(America/Los_Angeles\\)$`,
    ).exec(vote ?? '');
    expect(m, body.join('\n')).not.toBeNull();
    expect(body).toContain('  Speaker of the Labor House — nominations open');
    const closes = m![2]!;

    const day = await lines(reader, 'calendar');
    expect(day).toContainEqual(
      expect.stringMatching(
        new RegExp(`^    ${escape(closes)} America/Los_Angeles: Speaker of the Capital House — the vote closes — the Compact  \\(in about .+\\)$`),
      ),
    );
    expect(day.at(-1)).toBe(FOLLOW_ALL);

    const add = await lines(reader, `calendar add 2027-02-01 Founding day --as ${COMPACT}`);
    expect(add).toEqual(["The Compact's calendar is kept by its elections; nobody writes on it."]);
    record.push(`2 green: ${vote!.trim()} · the follower's row closes ${closes}`);
  }, 300_000);

  it('step 3 — follow and unfollow, line for line', async () => {
    expect(await lines(reader, `calendar follow ${GUILD}`)).toEqual(["You follow the Moderators' Guild's calendar."]);
    expect(await lines(reader, `calendar follow ${GUILD}`)).toEqual(["You already follow the Moderators' Guild's calendar."]);
    expect(await lines(reader, 'calendar follow /world/testbed')).toEqual(['That keeps no calendar you can follow.']);
    expect(await lines(reader, `calendar unfollow ${COMPACT}`)).toEqual(["You no longer follow the Compact's calendar."]);
    expect(await lines(reader, `calendar unfollow ${COMPACT}`)).toEqual(["You don't follow the Compact's calendar."]);
    const day = await lines(reader, 'calendar');
    expect(day.some((l) => l.includes('Speaker of the Capital House')), day.join('\n')).toBe(false);
    expect(day.at(-1)).toBe(
      "  You follow: the Office of the Prime Minister, the weekly broadcast from the Acting PM, the Moderators' Guild.",
    );
    record.push(`3 green: ${day.at(-1)!.trim()}`);
  }, 120_000);

  it('step 4 — a restart keeps the follows', async () => {
    const before = (await lines(reader, 'calendar')).at(-1);
    await restartWorld();
    pm = await Session.open(pm.handle, { startLocation: PLAZA });
    reader = await Session.open(readerHandle, { startLocation: PLAZA });
    const after = (await lines(reader, 'calendar')).at(-1);
    expect(after).toBe(before);
    record.push(`4 green: after the restart — ${after!.trim()}`);
  }, 1_800_000);

  it("step 5 — a shade holds its body's follows", async () => {
    expectOk(await pm.cmd(`testharness body-kill ${readerHandle}`));
    await new Promise((r) => setTimeout(r, 3_000));
    const wiz = await Session.open(uniqueHandle('cal-wiz'), { startLocation: PLAZA, wizard: true, committees: [TESTBED] });
    try {
      // A shade types no `calendar`, so its two lists are read off the app on its line.
      const r = await wiz.cmd(
        `eval --parcel ${TESTBED} JSON.stringify((() => { const b = PlayerApi.findAvatarByPlayerId('${reader.playerId}'); ` +
          `const c = b.getHostedApp((a) => MixinApi.isCalendarKeeping(a)); ` +
          `return { path: b.getTemplatePath(), followed: c.calendarFollowed, unfollowed: c.calendarUnfollowed }; })())`,
      );
      const said = (await r.said()).trim();
      const m = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m.exec(said);
      expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
      const read = JSON.parse(JSON.parse(m![1]!) as string) as { path: string; followed: string[]; unfollowed: string[] };
      expect(read.path, 'the body is a shade').toMatch(/Shade/);
      // The Compact stays unfollowed, the Guild followed: the body's two lists, forked.
      expect(read).toMatchObject({ followed: [GUILD], unfollowed: [COMPACT] });
      record.push(`5 green: the shade (${read.path}) follows ${read.followed.join(', ')}, and not ${read.unfollowed.join(', ')}`);
    } finally {
      wiz.close();
    }
  }, 120_000);
});

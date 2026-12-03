/**
 * ⭐⭐ **The court — the blocking drive** (the court build;
 * docs/requirements/court-requirements.md § The drive), against the real
 * socket.
 *
 * Built a wave at a time and RUN ONCE, at code-complete (plan D14: a cold
 * boot here costs 15–27 minutes, so each wave writes its steps and W5 runs
 * the whole file). Landed so far:
 *
 * - **W0** — step 1 (Iffy, a constable, mutes Bea's line in Help for three
 *   days and asks the court for thirty: the hold's entry and *case N*;
 *   `court` lists it *filed*, by *a player*), step 2 (Bea was told at once;
 *   `court case N` shows her the act, the rule, the cited line, the proposal
 *   and her own name; Cal reads the same case and reads *a player*), step 14
 *   (the founder's own permanent ban is a sentence entered directly — no
 *   case; a constable's `--for permanent` with no `--propose` is still
 *   refused), and the LAPSE half of step 9 (a case on a one-hour hold, the
 *   sanction clock moved past its end: the next `court` read closes it
 *   *lapsed*, the accused and the moderator told once, the public log reads
 *   the lapse by seat). ⚠ Step 9's case is FILED, not contested — contesting
 *   is W2's, which makes it the contested case the step names and adds the
 *   jury poll's close.
 *   ⚠ Written, NOT run in W0 (D14).
 * - **W1** — step 11 (the founder, hosting a program of their own, asks
 *   *What should we build next week?*; three accounts vote and one changes
 *   its vote; `poll` and `poll <#>` show the live tallies; `poll end`
 *   records the totals; `poll <#>` reads it closed with them), step 12
 *   (Iffy, who hosts nothing, is refused `poll ask`; so is a seventh
 *   answer, a guest's vote and Iffy ending the founder's poll) and the
 *   poll half of step 10 (`poll vote` on a closed poll).
 *   ⚠ Written, NOT run in W1 (D14).
 *
 * People: the founder (the jury pool's founding pool of one, the High
 * Constable ex officio, the host), Iffy (a constable, hired from the
 * Moderators' Guild), Bea and Cal (players).
 *
 * ⚠ Every checkpoint asserts the SENTENCE, never only "not refused" (B2).
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2019 WIRE_BOOT_TIMEOUT=2400000 npx vitest run
 * tests/court.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle, plain, expectOk, PLAZA, SERVER_URL } from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'writes `court_cases`, `polls` and moderation record rows — all kept by a ' +
  'nightly reset — hires a constable, files a program, and moves the sanction clock';

declareFile({
  file: 'court.dirty.wire.test.ts',
  // `terminus` ships the Moderators' Guild a constable is hired from (hiring W4).
  packs: ['platform', 'test-fixtures', 'generic-objects', 'terminus'],
  dirtyReason: DIRTY_REASON,
});

/** The guild a constable is admitted to before the Constabulary appoints them (hiring W4). */
const GUILD = '/stuff/idea/Organization/the-moderators-guild';
const CONSTABULARY = '/compact/constabulary';

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

/** The refusal reason a dispatch carried, if any. */
function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (
      n.kind === 'refused' ||
      n.kind === 'command-rejected' ||
      n.kind === 'controller-rejected' ||
      n.kind === 'validator-failed'
    ) {
      return n.reason ?? n.kind ?? null;
    }
  }
  return null;
}

/** Run a line and return everything it said. */
async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

/** Everything `s` has been sent since its last clear, as one line. */
function heard(s: Session): string {
  return squash(s.allFrames().map((f) => String(f.body ?? '')).join(' '));
}

/** The entry number an act's answer gives (`Entry 12: …`). */
function entryOf(text: string): number {
  const n = /Entry (\d+):/.exec(text)?.[1];
  if (!n) throw new Error(`no entry number in: ${text}`);
  return Number(n);
}

/** The case number the seat's second line gives (`Asked the court for 30 days: case 7.`). */
function caseOf(text: string): number {
  const n = /Asked the court for [^:]+: case (\d+)\./.exec(text)?.[1];
  if (!n) throw new Error(`no case number in: ${text}`);
  return Number(n);
}

/** The poll number `poll ask` gives (`Poll 4 is open: …`). */
function pollOf(text: string): number {
  const n = /Poll (\d+) is open:/.exec(text)?.[1];
  if (!n) throw new Error(`no poll number in: ${text}`);
  return Number(n);
}

/** The gutter number of the newest line `s` heard on `topic` containing `words`. */
function gutterOf(s: Session, topic: string, words: string): number {
  const frame = s
    .framesOf(topic)
    .slice()
    .reverse()
    .find((f) => String(f.body ?? '').includes(words));
  const gutter = frame?.meta?.frameId;
  if (typeof gutter !== 'number') throw new Error(`no gutter number for "${words}" on ${topic}`);
  return gutter;
}

let founder: Session;
let iffy: Session;
let bea: Session;
let cal: Session;
let iffyName = '';
let beaName = '';
let calName = '';
const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
};

/** Mutes this run must end: lifted in afterAll so a rerun starts clean. */
const liveMutes: number[] = [];
/** Bans this run must end. */
const liveBans: number[] = [];

/** Step 1's case and its hold. */
let caseN = 0;
let holdN = 0;

suite('the court — W0: the case filed in the act that holds, the docket, one case, the lapse; W1: polls', () => {
  beforeAll(async () => {
    founder = await Session.open('founder', { startLocation: PLAZA });
    iffyName = uniqueHandle('court-iffy');
    iffy = await Session.open(iffyName, { startLocation: PLAZA, accountAgeS: 86_400 });
    beaName = uniqueHandle('court-bea');
    bea = await Session.open(beaName, { startLocation: PLAZA, accountAgeS: 86_400 });
    calName = uniqueHandle('court-cal');
    cal = await Session.open(calName, { startLocation: PLAZA, accountAgeS: 86_400 });
    for (const s of [founder, iffy, bea, cal]) await s.cmd('chat join help');
    for (const s of [iffy, bea, cal]) expectOk(await s.cmd('introduce'));
    // ⭐ Iffy is a constable: admitted to the Moderators' Guild, then
    // appointed by the founder (the High Constable).
    expectOk(await founder.cmd(`house appoint ${iffyName} to member at ${GUILD}`));
    expectOk(await founder.cmd(`house appoint ${iffyName} to constable at ${CONSTABULARY}`));
    await founder.cmd('testharness sanction-clock clear');
  }, 300_000);

  afterAll(async () => {
    for (const n of liveMutes) await founder?.cmd(`mod mute --entry ${n} --lift`).catch(() => undefined);
    for (const n of liveBans) await founder?.cmd(`mod ban --entry ${n} --lift`).catch(() => undefined);
    await founder?.cmd('testharness sanction-clock clear').catch(() => undefined);
    for (const s of [founder, iffy, bea, cal]) if (s?.isOpen()) s.close();
    console.log(`\n── court drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it('step 1 [instant · player] — Iffy mutes Bea\'s line in Help for 3 days and asks the court for 30: the entry and the case; `court` lists it filed, by *a player*', async () => {
    iffy.clearCaptures();
    expectOk(await bea.cmd('chat help this is the line they will cite'));
    await iffy.listen(1_000).catch(() => '');
    const gutter = gutterOf(iffy, 'speech.channel', 'this is the line they will cite');

    bea.clearCaptures();
    const act = await say(iffy, `mod mute --msg ${gutter} --for 3d --rule 1 --propose 30d`, 1_000);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/a constable muted someone in .+ under rule 1 for 3 days/);
    expect(act.text, act.text).toMatch(/Asked the court for 30 days: case \d+\./);
    holdN = entryOf(act.text);
    caseN = caseOf(act.text);
    liveMutes.push(holdN);

    const docket = await say(cal, 'court');
    expectOk(docket.r);
    expect(docket.text, docket.text).toMatch(/The court — \d+ open cases?/);
    const line = new RegExp(`\\b${caseN} a player muted in .+, rule 1 · proposed 30 days filed hold ends in (2|3) days`);
    expect(docket.text, docket.text).toMatch(line);
    expect(docket.text, '⛔ not named before they contest (G3)').not.toContain(beaName);
    note(`1 green: entry ${holdN}, case ${caseN}; the docket reads it filed, by a player`);
  }, 120_000);

  it('step 2 [instant · player] — Bea was told at once; `court case N` shows her the act, the rule, the cited line, the proposal and her own name; Cal reads *a player*', async () => {
    await bea.listen(1_000).catch(() => '');
    const told = heard(bea);
    expect(told, told).toContain(
      `A moderator asked the court to make your hold a sentence: case ${caseN} — muted in`,
    );
    expect(told, told).toMatch(new RegExp(`rule 1; proposed: 30 days\\. Accept it \\(\`?court plead ${caseN}\`?\\) or contest it`));
    expect(told, told).toContain('The hold stands meanwhile.');

    const own = await say(bea, `court case ${caseN}`);
    expectOk(own.r);
    expect(own.text, own.text).toMatch(new RegExp(`Case ${caseN} — ${beaName}, muted in .+ \\(rule 1\\) by a constable\\. Filed\\.`, 'i'));
    expect(own.text, own.text).toMatch(/Proposed: 30 days\. The hold ends in (2|3) days\./);
    expect(own.text, own.text).toMatch(/Evidence:.*this is the line they will cite/);

    const third = await say(cal, `court case ${caseN}`);
    expectOk(third.r);
    expect(third.text, third.text).toMatch(new RegExp(`Case ${caseN} — a player, muted in .+ \\(rule 1\\) by a constable\\. Filed\\.`));
    expect(third.text, third.text).toContain('this is the line they will cite');
    expect(third.text, '⛔ a non-party reads no name (G3)').not.toContain(beaName);

    const none = await say(cal, 'court case 999999');
    expect(reasonOf(none.r), JSON.stringify(none.r.notes)).toBe('no-such-name');
    note(`2 green: Bea told once at once; her own name and the cited line on case ${caseN}; Cal reads a player`);
  }, 120_000);

  it('step 14 [instant · player] — the founder\'s own permanent ban is a sentence entered directly, no case; a constable\'s `--for permanent` with no `--propose` is still refused', async () => {
    const direct = await say(founder, `mod ban ${calName} --at /world/testbed/building --for permanent --rule 2`, 1_000);
    expectOk(direct.r);
    expect(direct.text, direct.text).toMatch(/the High Constable banned someone in .+ under rule 2 permanently/);
    expect(direct.text, direct.text).toContain('Recorded as a sentence.');
    expect(direct.text, '⭐ the judge needs no case').not.toContain('Asked the court');
    liveBans.push(entryOf(direct.text));

    const refused = await say(iffy, `mod ban ${calName} --at /world/testbed/building --for permanent`);
    expect(reasonOf(refused.r), JSON.stringify(refused.r.notes)).toBe('moderation-needs-judge');
    expect(refused.text, refused.text).toMatch(/Only a jury may enter a permanent act/);
    // Lift the founder's ban now: the steps after it need Cal at the plaza.
    expectOk(await founder.cmd(`mod ban --entry ${liveBans.pop()} --lift`));
    note('14 green: the judge\'s permanent ban is a sentence with no case; a constable is refused one');
  }, 120_000);

  it('step 9 [staged] — the LAPSE half: a case whose hold ends undecided reads *lapsed* at the next read, both told once, the log records the lapse', async () => {
    cal.clearCaptures();
    const act = await say(iffy, `mod mute ${calName} --in help --for 1h --rule 2 --propose 1d`, 1_000);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/Asked the court for 1 day: case \d+\./);
    const lapsing = caseOf(act.text);
    liveMutes.push(entryOf(act.text));
    await cal.listen(1_000).catch(() => '');
    expect(heard(cal), heard(cal)).toContain(`A moderator asked the court to make your hold a sentence: case ${lapsing}`);

    // ⭐ The hold's natural end, staged: the sanction clock past the hour.
    // Nothing is scheduled — the next read of the court closes the case.
    const moved = await say(founder, 'testharness sanction-clock 2h');
    expect(moved.text, moved.text).toMatch(/runs 2h ahead/);
    cal.clearCaptures();
    iffy.clearCaptures();
    const docket = await say(bea, 'court');
    expectOk(docket.r);
    expect(docket.text, docket.text).not.toMatch(new RegExp(`\\b${lapsing} (a player|${calName}) `));
    // Step 1's case is still open (a three-day hold).
    expect(docket.text, docket.text).toMatch(new RegExp(`\\b${caseN} `));

    await cal.listen(1_000).catch(() => '');
    await iffy.listen(1_000).catch(() => '');
    const lapsedLine = `Case ${lapsing} lapsed: the hold ended before the court decided.`;
    expect(heard(cal), heard(cal)).toContain(lapsedLine);
    expect(heard(iffy), heard(iffy)).toContain(lapsedLine);

    const view = await say(bea, `court case ${lapsing}`);
    expect(view.text, view.text).toMatch(
      new RegExp(`Case ${lapsing} — a player, muted in .+ \\(rule 2\\) by a constable\\. Lapsed: the hold ended before the court decided\\.`),
    );

    // Told once: another read tells nobody again.
    cal.clearCaptures();
    await say(bea, 'court');
    await cal.listen(800).catch(() => '');
    expect(heard(cal), 'told once').not.toContain(lapsedLine);

    // The public log, signed out: the lapse by seat — never Cal.
    const log = await fetch(`${SERVER_URL()}/api/moderation/log`, { credentials: 'omit' });
    expect(log.status).toBe(200);
    const rows = (await log.json()) as Array<{ act: string; line: string }>;
    const lapse = rows.find((r) => r.act === 'court' && r.line.startsWith(`case ${lapsing} `));
    expect(lapse?.line, JSON.stringify(rows.slice(0, 5))).toBe(`case ${lapsing} · rule 2 · a constable · lapsed`);
    expect(JSON.stringify(rows), '⛔ the log never names the accused').not.toContain(calName);

    expect((await say(founder, 'testharness sanction-clock clear')).text).toMatch(/wall clock again/);
    note(`9 (lapse half) green: case ${lapsing} lapsed at the next read; Cal and Iffy told once; the log reads the lapse by seat`);
  }, 180_000);

  /** Step 11's poll — step 12 and step 10's poll half refuse on it. */
  let pollN = 0;

  it('step 11 [instant · player] — the founder (host) asks a poll; three accounts vote; `poll` and `poll <#>` show live tallies; `poll end`; `poll <#>` reads it closed with the totals', async () => {
    // ⭐ The host is the body whose stream runs a program whose pen it holds
    // (D10, G2): the founder files one and takes its chair.
    const program = `court-poll-${Date.now().toString(36)}`;
    await founder.cmd('apps install broadcast');
    expectOk(await founder.cmd(`program create ${program}`));
    expectOk(await founder.cmd(`program run ${program}`));

    const asked = await say(founder, 'poll ask "What should we build next week?" harbor mill bridge');
    expectOk(asked.r);
    expect(asked.text, asked.text).toMatch(
      /Poll \d+ is open: What should we build next week\? — 1 harbor · 2 mill · 3 bridge\./,
    );
    pollN = pollOf(asked.text);

    for (const [s, answer] of [[bea, 1], [cal, 2], [iffy, 1]] as const) {
      const voted = await say(s, `poll vote ${pollN} ${answer}`);
      expectOk(voted.r);
      expect(voted.text, voted.text).toContain(`Voted on poll ${pollN}. You can change it until it closes.`);
    }
    // Bea changes hers: one vote per account, replaced until it closes.
    expectOk((await say(bea, `poll vote ${pollN} 3`)).r);

    const list = await say(cal, 'poll');
    expectOk(list.r);
    expect(list.text, list.text).toContain('Open polls:');
    expect(list.text, list.text).toContain(`${pollN} What should we build next week? harbor 1 · mill 1 · bridge 1`);

    const one = await say(cal, `poll ${pollN}`);
    expectOk(one.r);
    expect(one.text, one.text).toContain(
      `Poll ${pollN} — What should we build next week? open 1 harbor 1 · 2 mill 1 · 3 bridge 1`,
    );

    const ended = await say(founder, `poll end ${pollN}`);
    expectOk(ended.r);
    expect(ended.text, ended.text).toContain(`Poll ${pollN} is closed: harbor 1 · mill 1 · bridge 1.`);

    const closed = await say(bea, `poll ${pollN}`);
    expectOk(closed.r);
    expect(closed.text, closed.text).toContain(
      `Poll ${pollN} — What should we build next week? closed harbor 1 · mill 1 · bridge 1`,
    );
    const after = await say(cal, 'poll');
    expect(after.text, '⭐ an ended poll is not open').not.toContain(`${pollN} What should we build next week?`);
    note(`11 green: poll ${pollN} asked by the host, three accounts voted (one changed), live tallies read, ended with its totals`);
  }, 180_000);

  it('step 12 [instant · player] — Iffy, who hosts nothing, is refused `poll ask`; so are a seventh answer, a guest\'s vote and ending someone else\'s poll; and (step 10) a vote on a closed poll', async () => {
    const notHost = await say(iffy, 'poll ask "Best snack?" chips dip');
    expect(reasonOf(notHost.r), JSON.stringify(notHost.r.notes)).toBe('poll-not-host');
    expect(notHost.text, notHost.text).toContain('Only the host of a show asks a poll.');

    const seven = await say(founder, 'poll ask "Best snack?" a b c d e f g');
    expect(reasonOf(seven.r), JSON.stringify(seven.r.notes)).toBe('poll-too-many-answers');
    expect(seven.text, seven.text).toContain('A poll takes at most six answers.');

    const one = await say(founder, 'poll ask "Best snack?" chips');
    expect(reasonOf(one.r), JSON.stringify(one.r.notes)).toBe('poll-needs-two-answers');
    expect(one.text, one.text).toContain('A poll needs at least two answers.');

    // A poll of the founder's still open, for the guest and for Iffy.
    const asked = await say(founder, 'poll ask "Best snack?" chips dip');
    expectOk(asked.r);
    const open = pollOf(asked.text);

    const noAnswer = await say(cal, `poll vote ${open} 9`);
    expect(reasonOf(noAnswer.r), JSON.stringify(noAnswer.r.notes)).toBe('poll-no-such-answer');
    expect(noAnswer.text, noAnswer.text).toContain(`Poll ${open} has no answer 9.`);

    const guest = await Session.guest();
    try {
      const g = await say(guest, `poll vote ${open} 1`);
      expect(reasonOf(g.r), JSON.stringify(g.r.notes)).toBe('poll-needs-account');
      expect(g.text, g.text).toContain('A poll needs an account — sign in to vote.');
    } finally {
      guest.close();
    }

    const notYours = await say(iffy, `poll end ${open}`);
    expect(reasonOf(notYours.r), JSON.stringify(notYours.r.notes)).toBe('poll-not-yours');
    expect(notYours.text, notYours.text).toContain(`Poll ${open} isn't yours to end.`);

    const missing = await say(cal, 'poll 999999');
    expect(reasonOf(missing.r), JSON.stringify(missing.r.notes)).toBe('poll-no-such-poll');
    expect(missing.text, missing.text).toContain('There is no poll 999999.');

    // Step 10's poll half: a vote on a closed poll.
    const late = await say(cal, `poll vote ${pollN} 2`);
    expect(reasonOf(late.r), JSON.stringify(late.r.notes)).toBe('poll-closed');
    expect(late.text, late.text).toContain(`Poll ${pollN} is closed.`);

    expectOk(await founder.cmd(`poll end ${open}`));
    note(`12 green: not the host, seven answers, one answer, no such answer, a guest, not yours, no such poll — all refused; (10) a vote on closed poll ${pollN} refused`);
  }, 180_000);
});

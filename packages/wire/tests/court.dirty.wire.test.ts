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
 * - **W2** — step 3 (Bea contests case N with a statement: on the record,
 *   named on the docket, the jury's poll listed with tallies hidden; the
 *   founder and Iffy told; contesting twice refused), step 4 (Dee and Cal
 *   vote on the jury's poll, Dee changes hers; tallies still hidden), step 5
 *   (the founder varies it to 7 days: the verdict with the jury's advice;
 *   the poll closed with its totals; Bea and Iffy told; Bea's mute now ends
 *   in 7 days), the court half of step 10 (the refusals; `conduct appeal`
 *   gone), step 9 made the CONTESTED case it names (Cal contests before the
 *   hold ends; the jury poll reads closed after the lapse), step 7 (Cal,
 *   signed out, banned with a proposal; shown at each sign-in; pleads: the
 *   sentence entered, no poll; Bea never reads Cal's name; Iffy told), step
 *   8 (a plain place ban on Bea contested by `--entry` files its case; the
 *   founder lifts it and Bea walks back in; `mod eject` takes no
 *   `--propose`) and the court half of step 15 (`help court`, `help mod`,
 *   `help conduct`: filing, pleading, contesting, deciding, lapsing — no
 *   `conduct appeal`).
 *   ⚠ Written, NOT run in W2 (D14).
 * - **W3** — the log half of step 6 (`conduct log` shows case N's outcome
 *   by seat, never Bea, and the constable seat's rate under it counts it)
 *   and step 17 (signed out, the web's log and rates routes: every
 *   outcome by seat, the rate counting the run's cases, no accused name
 *   and no statement). The rate is a running total, so the run reads its
 *   baseline first.
 *   ⚠ Written, NOT run in W3 (D14).
 * - **W4** — step 13 (the founder hosts a show and opens the overlay with
 *   their own token: while case N is contested, Court Day carries Bea by
 *   handle, rule 1 and her statement, the jury open; the founder's own poll
 *   rides it with its live tally and the jury's with its tally hidden, both
 *   rows in the rotation; a second host's overlay shows neither poll), the
 *   ticker half of step 6 (the verdict line on the founder's overlay, by
 *   handle) and step 13's absent half (with nothing contested, Court Day
 *   leaves the show). The overlay is read off a REAL broadcast socket, as
 *   `broadcast-ready.wire.test.ts` reads it; *vote in game* is the row's
 *   words, Rodney's — the walk sees them.
 *   ⚠ Written, NOT run in W4 (D14).
 * - **W5** — step 15 whole (`help court`, `help poll`, `help mod`,
 *   `help conduct`), step 16 (the restart: an open contested case with its
 *   statement and its jury's secret votes, a decided case and its verdict,
 *   a lapsed case with the sanction clock still moved, an open poll and a
 *   closed one with its totals, a notice owed to a signed-out accused — all
 *   read back; the secret votes proved by the verdict's advice after it),
 *   Dee made a LINKED account (step 4), step 7's *no verdict line* (proved
 *   against step 8's lift reaching the ticker), and the B2 pass: `mod eject
 *   --propose` refused as an unknown option, `conduct appeal` refused, the
 *   transcript's no-statement / vary-with-no-duration / the court's poll
 *   lines driven on open cases.
 *
 * People: the founder (the jury pool's founding pool of one, the High
 * Constable ex officio, the host), Iffy (a constable, hired from the
 * Moderators' Guild), Bea and Cal (players), and Dee (a viewer with an
 * account — the vote is the account's, whatever it links).
 *
 * ⚠ Every checkpoint asserts the SENTENCE, never only "not refused" (B2).
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2019 WIRE_BOOT_TIMEOUT=2400000 npx vitest run
 * tests/court.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import { Session, declareFile, uniqueHandle, plain, expectOk, expectRefused, restartWorld, PLAZA, EXITS, SERVER_URL } from '../src/harness';
import type { CapturedEnvelope, CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'writes `court_cases`, `polls` and moderation record rows — all kept by a ' +
  'nightly reset — hires a constable, files a program, and moves the sanction clock';

/**
 * ⭐ The jury is account tenure (archive D14): with `court.juryTenure` unset,
 * only the oldest account sits. The founder's account is aged to the
 * harness's limit (ten years) so it is the oldest whatever else the test
 * world holds.
 */
const JUROR_AGE_S = 10 * 365 * 86_400;

declareFile({
  file: 'court.dirty.wire.test.ts',
  // `saxonberg` ships the Moderators' Guild a constable is hired from (hiring W4; alpha-places D23).
  packs: ['platform', 'test-fixtures', 'generic-objects', 'saxonberg'],
  dirtyReason: DIRTY_REASON,
});

/** The guild a constable is admitted to before the Constabulary appoints them (hiring W4). */
const GUILD = '/guild/moderators';
const CONSTABULARY = '/compact/executive/organization/constabulary';

/**
 * Plain, one-spaced text, as a player reads it. ⚠ The court's rows write a
 * literal `<your statement>` as `&lt;…&gt;` (the MML parser would take it
 * for a tag) and the client decodes it; `plain` does not, so the entities
 * MML escapes are decoded here, `&amp;` last — hiring's squash.
 */
const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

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

/** The overlay's show, as much of it as the court's steps read (court D11). */
interface OverlayShow {
  panels: { key: string; when: string }[];
  court: { cases: { case: number; who: string; rule: string; statement: string | null; advice: string | null }[] } | null;
  polls: { poll: number; question: string; jury: boolean; tally: string | null }[];
}

/** A host's overlay — the broadcast socket opened with their own token, as OBS opens it. */
class Overlay {
  readonly heard: CapturedEnvelope[] = [];
  private waiters: (() => void)[] = [];
  private constructor(private readonly ws: WebSocket) {
    ws.on('message', (data) => {
      this.heard.push(JSON.parse(String(data)) as CapturedEnvelope);
      for (const w of this.waiters.splice(0)) w();
    });
  }

  static async open(token: string): Promise<Overlay> {
    const ws = new WebSocket(`${SERVER_URL().replace(/^http/, 'ws')}/?broadcast=${encodeURIComponent(token)}`);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
      ws.once('unexpected-response', (_req, res) => reject(new Error(`broadcast upgrade: ${res.statusCode}`)));
    });
    return new Overlay(ws);
  }

  /** The newest show heard, or null before the first. */
  latest(): OverlayShow | null {
    const last = this.heard.filter((e) => e.type === 'stream-state').at(-1);
    return last ? (last.state as OverlayShow) : null;
  }

  /** Wait for an envelope that matches, heard after `since` (an index). */
  async await(what: string, match: (e: CapturedEnvelope) => boolean, since = 0, timeoutMs = 15_000): Promise<CapturedEnvelope> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const hit = this.heard.slice(since).find(match);
      if (hit) return hit;
      const left = deadline - Date.now();
      if (left <= 0) {
        throw new Error(`the overlay never heard ${what}; heard ${JSON.stringify(this.heard.slice(since).map((e) => e.type))}`);
      }
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, left);
        this.waiters.push(() => {
          clearTimeout(t);
          resolve();
        });
      });
    }
  }

  /**
   * ⭐ Ask for the crawl's next pass, as Rodney does (broadcast D6): the
   * verdict line rides each on-air host's crawl, worded by the court.
   */
  async crawl(what: string): Promise<{ source: string; text: string }[]> {
    const since = this.heard.length;
    this.ws.send(JSON.stringify({ type: 'crawl-next' }));
    const e = await this.await(what, (x) => x.type === 'stream-event' && x.kind === 'crawl', since);
    return e.lines as { source: string; text: string }[];
  }

  /** The next show matching `pred`, heard after `since`. */
  async show(what: string, pred: (s: OverlayShow) => boolean, since = 0): Promise<OverlayShow> {
    const e = await this.await(what, (x) => x.type === 'stream-state' && pred(x.state as OverlayShow), since);
    return e.state as OverlayShow;
  }

  close(): void {
    this.ws.close();
  }
}

/** The raw overlay token a `rodney token` line printed (shown once). */
async function overlayToken(s: Session): Promise<string> {
  const issued = plain(await (await s.cmd('rodney token')).said());
  const token = issued.split(/\s+/).find((w) => /^[A-Za-z0-9_-]{40,}$/.test(w));
  expect(token, issued).toBeDefined();
  return token!;
}

/**
 * ⭐ The founder hosts a show (D10, G2: the body whose stream runs a program
 * whose pen it holds) — once, for step 13's overlay and step 11's poll.
 */
let hosting = false;
async function founderHosts(): Promise<void> {
  if (hosting) return;
  const program = `court-poll-${Date.now().toString(36)}`;
  await founder.cmd('apps install rodney');
  expectOk(await founder.cmd(`program create ${program}`));
  expectOk(await founder.cmd(`program run ${program}`));
  // On air: a verdict rides an on-air host's crawl (broadcast D6).
  expectOk(await founder.cmd('rodney start'));
  hosting = true;
}

let founder: Session;
let iffy: Session;
let bea: Session;
let cal: Session;
let dee: Session | undefined;
/** A second host, with a show of their own (step 13). */
let host2: Session | undefined;
/** The founder's overlay, and the second host's (step 13). */
let overlay: Overlay | undefined;
let overlay2: Overlay | undefined;
/** Where the founder's overlay stood before step 5's verdict. */
let beforeVerdict = 0;
let iffyName = '';
let beaName = '';
let calName = '';
let deeName = '';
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

/** Step 3's jury poll, opened by the contest. */
let juryPoll = 0;

/** The statements this run puts on the record — none may reach the public log. */
const STATEMENTS = [
  'I was quoting the bill back at him, read the line before it.',
  'it was a quote',
  'the ban was for the wrong person — that was my brother',
];

/** The cases step 17 reads in the public log: step 9's lapse, step 7's plea, step 8's lift. */
let lapsedCase = 0;
let pleadedCase = 0;
let liftedCase = 0;

/** One seat's reversal rate as the web serves it. */
interface SeatRate {
  seat: string;
  taken: number;
  reversed: number;
}

/** The constable seat's rate, signed out — zero when no case has been on its acts yet. */
async function constableRate(): Promise<SeatRate> {
  const res = await fetch(`${SERVER_URL()}/api/moderation/rates`, { credentials: 'omit' });
  expect(res.status).toBe(200);
  const rates = (await res.json()) as SeatRate[];
  return rates.find((r) => r.seat === 'a constable') ?? { seat: 'a constable', taken: 0, reversed: 0 };
}

/** A rate in the log's words (the `court-seat-rate` row's). */
const rateLine = (r: SeatRate): string =>
  `${r.seat} — ${r.taken} act${r.taken === 1 ? '' : 's'} taken to court · ${r.reversed} reversed or changed`;

/** The constable seat's rate before this run (the record is kept across runs). */
let baseline: SeatRate = { seat: 'a constable', taken: 0, reversed: 0 };

/** The building a place ban holds (the testbed's, as the moderation drive uses). */
const BUILDING_EXTENT = '/world/testbed/building';

suite('the court — the blocking drive, steps 1–17', () => {
  beforeAll(async () => {
    founder = await Session.open('founder', { accountAgeS: JUROR_AGE_S, startLocation: PLAZA });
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
    baseline = await constableRate();
  }, 300_000);

  afterAll(async () => {
    for (const n of liveMutes) await founder?.cmd(`mod mute --entry ${n} --lift`).catch(() => undefined);
    for (const n of liveBans) await founder?.cmd(`mod ban --entry ${n} --lift`).catch(() => undefined);
    await founder?.cmd('testharness sanction-clock clear').catch(() => undefined);
    overlay?.close();
    overlay2?.close();
    for (const s of [founder, iffy, bea, cal, dee, host2]) if (s?.isOpen()) s.close();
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
    expect(own.text, own.text).toMatch(new RegExp(`Case ${caseN} at .+ — ${beaName}, muted in .+ \\(rule 1\\) by a constable\\. Filed\\.`, 'i'));
    expect(own.text, own.text).toMatch(/Proposed: 30 days\. The hold ends in (2|3) days\./);
    expect(own.text, own.text).toMatch(/Evidence:.*this is the line they will cite/);

    const third = await say(cal, `court case ${caseN}`);
    expectOk(third.r);
    expect(third.text, third.text).toMatch(new RegExp(`Case ${caseN} at .+ — a player, muted in .+ \\(rule 1\\) by a constable\\. Filed\\.`));
    expect(third.text, third.text).toContain('this is the line they will cite');
    expect(third.text, '⛔ a non-party reads no name (G3)').not.toContain(beaName);

    const none = await say(cal, 'court case 999999');
    expect(reasonOf(none.r), JSON.stringify(none.r.notes)).toBe('court-no-such-case');
    expect(none.text, none.text).toContain('There is no case 999999.');
    note(`2 green: Bea told once at once; her own name and the cited line on case ${caseN}; Cal reads a player`);
  }, 120_000);

  it('step 3 [instant · player] — Bea contests case N: on the record; Cal now reads *Bea* on the docket; `poll` lists the jury\'s poll, tallies hidden; the founder and Iffy were told', async () => {
    founder.clearCaptures();
    iffy.clearCaptures();
    const statement = STATEMENTS[0]!;
    const contested = await say(bea, `court contest ${caseN} ${statement}`);
    expectOk(contested.r);
    expect(contested.text, contested.text).toContain(
      `Contested. Your statement is on the record; the court will decide case ${caseN}.`,
    );

    const docket = await say(cal, 'court');
    expect(docket.text, docket.text).toMatch(
      new RegExp(`\\b${caseN} ${beaName} muted in .+, rule 1 · proposed 30 days contested hold ends in (2|3) days`),
    );
    const view = await say(cal, `court case ${caseN}`);
    expect(view.text, view.text).toMatch(new RegExp(`Case ${caseN} at .+ — ${beaName}, muted in .+ \\(rule 1\\) by a constable\\. Contested\\.`));
    expect(view.text, view.text).toContain(`Statement (${beaName}): "${statement}"`);
    const pollLine = /The advisory jury: poll (\d+) under this case/.exec(view.text);
    expect(pollLine, view.text).not.toBeNull();
    juryPoll = Number(pollLine![1]);

    const polls = await say(cal, 'poll');
    expect(polls.text, polls.text).toContain(
      `Case ${caseN} at the court — poll ${juryPoll} (advisory jury): tallies hidden until close`,
    );

    await founder.listen(1_000).catch(() => '');
    await iffy.listen(1_000).catch(() => '');
    expect(heard(founder), heard(founder)).toMatch(
      new RegExp(`Case ${caseN} is contested and awaits the court: \`?court case ${caseN}\`?\\.`),
    );
    expect(heard(iffy), heard(iffy)).toContain(`Case ${caseN}: ${beaName} contested; the court will decide.`);

    const twice = await say(bea, `court contest ${caseN} and again`);
    expect(reasonOf(twice.r), JSON.stringify(twice.r.notes)).toBe('court-already-contested');
    expect(twice.text, twice.text).toContain(`Case ${caseN} is already contested.`);
    note(`3 green: case ${caseN} contested; Bea named on the docket; jury poll ${juryPoll} hidden; the founder and Iffy told`);
  }, 120_000);

  it('step 4 [instant · player] — Dee and Cal vote on the jury\'s poll; Dee changes hers; `poll` still shows the tallies hidden', async () => {
    // ⭐ Dee is a LINKED viewer: her account links a Twitch login, and she
    // votes in game (the vote is the account's, whatever it links).
    deeName = uniqueHandle('court-dee');
    dee = await Session.open(deeName, {
      startLocation: PLAZA,
      accountAgeS: 86_400,
      linked: { twitch: `e2e:${deeName.replace(/[^a-z0-9_-]/gi, '').toLowerCase()}` },
    });
    expectOk(await dee.cmd('introduce'));
    for (const [s, answer] of [[dee, 1], [cal, 3]] as const) {
      const voted = await say(s, `poll vote ${juryPoll} ${answer} --in cases/${caseN}`);
      expectOk(voted.r);
      expect(voted.text, voted.text).toContain(`poll ${juryPoll}.`);
    }
    // Dee changes hers (1 → 2): step 5's advice reads lift 1, not uphold 1.
    const changed = await say(dee, `poll vote ${juryPoll} 2 --in cases/${caseN}`);
    expectOk(changed.r);
    expect(changed.text, changed.text).toContain(`poll ${juryPoll}.`);
    // The jury's poll is the court's: nobody ends it by hand.
    const notTheirs = await say(founder, `poll end ${juryPoll} --in cases/${caseN}`);
    expect(reasonOf(notTheirs.r), JSON.stringify(notTheirs.r.notes)).toBe('poll-the-courts');
    expect(notTheirs.text, notTheirs.text).toContain(`Poll ${juryPoll} is the court's; it ends when case ${caseN} is decided.`);
    const polls = await say(bea, 'poll');
    expect(polls.text, polls.text).toContain(
      `Case ${caseN} at the court — poll ${juryPoll} (advisory jury): tallies hidden until close`,
    );
    expect(polls.text, '⛔ hidden until it closes').not.toMatch(/uphold \d/);
    const one = await say(bea, `poll ${juryPoll} --in cases/${caseN}`);
    expect(one.text, one.text).toContain(
      `Poll ${juryPoll} — Case ${caseN} — uphold, lift, or vary? open (advisory jury · tallies hidden until close)`,
    );
    note(`4 green: Dee and Cal voted on poll ${juryPoll}, Dee changed hers; still hidden`);
  }, 120_000);

  it('step 13 [instant · player] — the founder\'s overlay: Court Day while case N is contested; the founder\'s poll and the jury\'s as rows; a second host\'s overlay shows neither poll', async () => {
    await founderHosts();
    overlay = await Overlay.open(await overlayToken(founder));
    // ⭐ Court Day: case N by handle, the rule, the statement; the jury open.
    const contested = await overlay.show('Court Day with case N', (st) => (st.court?.cases ?? []).some((c) => c.case === caseN));
    expect(contested.court?.cases.find((c) => c.case === caseN)).toEqual({
      case: caseN,
      who: beaName,
      rule: 'rule 1',
      statement: STATEMENTS[0],
      advice: null,
    });
    expect(contested.panels.map((p) => [p.key, p.when])).toEqual(
      expect.arrayContaining([['court-day', 'court'], ['poll', 'poll']]),
    );

    // The founder asks a poll of their own: it rides their overlay with its
    // live tally; the jury's rides it hidden (the founder is the jury pool).
    const mark = overlay.heard.length;
    const asked = await say(founder, 'poll ask "Best snack?" chips dip');
    expectOk(asked.r);
    const ownPoll = pollOf(asked.text);
    expectOk((await say(cal, `poll vote ${ownPoll} 2`)).r);
    const both = await overlay.show(
      'the founder\'s poll with a vote, and the jury\'s',
      (st) => st.polls.some((p) => p.poll === ownPoll && p.tally === 'chips 0 · dip 1') && st.polls.some((p) => p.jury && p.poll === juryPoll),
      mark,
    );
    expect(both.polls.find((p) => !p.jury && p.poll === ownPoll)).toEqual({ poll: ownPoll, question: 'Best snack?', jury: false, tally: 'chips 0 · dip 1' });
    expect(both.polls.find((p) => p.jury && p.poll === juryPoll), '⛔ hidden until close').toEqual({
      poll: juryPoll,
      question: `Case ${caseN} — uphold, lift, or vary?`,
      jury: true,
      tally: null,
    });

    // A second host: neither the founder's poll nor the jury's.
    host2 = await Session.open(uniqueHandle('court-host2'), { startLocation: PLAZA, streamer: true });
    await host2.cmd('apps install rodney');
    const theirProgram = `court-host2-${Date.now().toString(36)}`;
    expectOk(await host2.cmd(`program create ${theirProgram}`));
    expectOk(await host2.cmd(`program run ${theirProgram}`));
    expectOk(await host2.cmd('rodney start'));
    overlay2 = await Overlay.open(await overlayToken(host2));
    const theirs = await overlay2.show('the second host\'s show', () => true);
    expect(theirs.polls, 'a second host shows neither poll').toEqual([]);
    // Court Day is on the overlay of a host who holds the court (the jury pool) — not this one (G5, P17).
    expect(theirs.court, 'a second host shows no Court Day').toBeNull();
    expect(JSON.stringify(overlay2.heard), '⛔ the jury\'s tallies never reach an overlay').not.toMatch(/"tally":"uphold/);

    // Ended: off the founder's overlay (step 11 asks its own).
    const endMark = overlay.heard.length;
    expectOk(await founder.cmd(`poll end ${ownPoll}`));
    // The jury's is numbered in its own case: it may share the number, and stays.
    await overlay.show('the founder\'s poll ended', (st) => !st.polls.some((p) => !p.jury && p.poll === ownPoll), endMark);
    beforeVerdict = overlay.heard.length;
    note(`13 green: Court Day carries case ${caseN} by handle; poll ${ownPoll} (live) and jury poll ${juryPoll} (hidden) on the founder's overlay; neither on a second host's`);
  }, 180_000);

  it('step 5 [instant · player] — the founder varies case N to 7 days: the verdict with the jury\'s advice; Bea\'s mute ends in 7 days; the poll closed with its totals; Bea and Iffy told', async () => {
    bea.clearCaptures();
    iffy.clearCaptures();
    const decided = await say(founder, `court decide ${caseN} vary 7d`);
    expectOk(decided.r);
    expect(decided.text, decided.text).toContain(
      `Case ${caseN} decided: varied to 7 days. The advisory jury said: uphold 0 · lift 1 · vary 1.`,
    );

    await bea.listen(1_000).catch(() => '');
    await iffy.listen(1_000).catch(() => '');
    expect(heard(bea), heard(bea)).toMatch(new RegExp(`The court decided case ${caseN}: your mute in .+ is varied to 7 days\\.`));
    expect(heard(iffy), heard(iffy)).toMatch(new RegExp(`The court decided case ${caseN}: the mute in .+ is varied to 7 days\\.`));

    // D3: seven days from when the act was recorded — Bea is still muted, for 7 days.
    const refused = await say(bea, 'chat help still muted?');
    expect(reasonOf(refused.r), JSON.stringify(refused.r.notes)).toBe('moderation-muted');
    expect(refused.text, refused.text).toMatch(/for 7 days more/);

    const closed = await say(cal, `poll ${juryPoll} --in cases/${caseN}`);
    expect(closed.text, closed.text).toContain(
      `Poll ${juryPoll} — Case ${caseN} — uphold, lift, or vary? closed uphold 0 · lift 1 · vary 1`,
    );
    const view = await say(cal, `court case ${caseN}`);
    expect(view.text, view.text).toMatch(new RegExp(`Case ${caseN} at .+ — ${beaName}, .+\\. Decided: varied to 7 days\\.`));
    expect(view.text, view.text).toContain(`The advisory jury: poll ${juryPoll} under this case, closed — uphold 0 · lift 1 · vary 1.`);
    note(`5 green: case ${caseN} varied to 7 days with the jury's advice; poll ${juryPoll} closed; Bea and Iffy told`);
  }, 120_000);

  it('step 6 [instant · player] (ticker half) + step 13 (absent half) — the verdict line on the founder\'s overlay, by handle; with nothing contested, Court Day leaves the show', async () => {
    const ov = overlay!;
    // ⭐ The verdict rides the crawl's next pass (broadcast D6), the line as the court worded it.
    const pass = await ov.crawl('the crawl after the verdict');
    const ticker = pass.find((l) => l.source === 'verdict');
    expect(ticker, JSON.stringify(pass)).toBeDefined();
    expect(ticker!.text).toMatch(new RegExp(`^COURT · case ${caseN} · ${beaName} · mute in .+ varied to 7 days$`));
    // Every on-air host's crawl: the second host's too.
    const theirs = await overlay2!.crawl('the second host\'s crawl after the verdict');
    expect(theirs.map((l) => l.text), JSON.stringify(theirs)).toContain(ticker!.text);
    const quiet = await ov.show('Court Day gone', (st) => st.court === null, beforeVerdict);
    expect(quiet.court).toBeNull();
    expect(quiet.polls.some((p) => p.jury && p.poll === juryPoll), 'the jury\'s poll closed').toBe(false);
    note(`6 (ticker half) + 13 (absent half) green: "${ticker!.text}" on both crawls; Court Day absent with nothing contested`);
  }, 120_000);

  it('step 6 [instant · player] (log half) — `conduct log` shows case N\'s outcome by seat, never Bea; the constable seat\'s rate under it counts it', async () => {
    const log = await say(cal, 'conduct log', 1_000);
    expectOk(log.r);
    expect(log.text, log.text).toContain('The moderation log, newest first');
    expect(log.text, log.text).toContain(`case ${caseN} · rule 1 · a constable · varied`);
    expect(log.text, '⛔ the log never names the accused').not.toContain(beaName);
    expect(log.text, '⛔ nor what they said').not.toContain(STATEMENTS[0]!);
    // Case N is the only case on a constable's acts this run so far: taken
    // to court, and varied — reversed or changed.
    const rate = { seat: 'a constable', taken: baseline.taken + 1, reversed: baseline.reversed + 1 };
    expect(log.text, log.text).toContain(rateLine(rate));
    note(`6 (log half) green: conduct log reads case ${caseN} varied by seat, never Bea; "${rateLine(rate)}"`);
  }, 120_000);

  it('step 10 [instant · player] — the court\'s refusals: Bea decides; Cal pleads Bea\'s case; deciding a decided case; `--entry` on someone else\'s entry; `conduct appeal` is gone', async () => {
    const notJury = await say(bea, `court decide ${caseN} uphold`);
    expect(reasonOf(notJury.r), JSON.stringify(notJury.r.notes)).toBe('court-only-jury');
    expect(notJury.text, notJury.text).toContain('Only the jury pool decides a case.');

    const notYours = await say(cal, `court plead ${caseN}`);
    expect(reasonOf(notYours.r), JSON.stringify(notYours.r.notes)).toBe('court-not-yours');
    expect(notYours.text, notYours.text).toContain(`Case ${caseN} isn't yours.`);

    const again = await say(founder, `court decide ${caseN} uphold`);
    expect(reasonOf(again.r), JSON.stringify(again.r.notes)).toBe('court-already-decided');
    expect(again.text, again.text).toContain(`Case ${caseN} was decided: varied to 7 days.`);

    const notCals = await say(cal, `court contest --entry ${holdN} it was not me`);
    expect(reasonOf(notCals.r), JSON.stringify(notCals.r.notes)).toBe('court-not-your-hold');
    expect(notCals.text, notCals.text).toContain(`Entry ${holdN} isn't a hold on your account.`);

    const noStatement = await say(bea, `court contest ${caseN}`);
    expect(reasonOf(noStatement.r), JSON.stringify(noStatement.r.notes)).toBe('court-already-decided');

    const help = await say(bea, 'help conduct');
    expect(help.text, help.text).not.toContain('conduct appeal');
    const gone = await say(bea, `conduct appeal ${holdN}`);
    expectRefused(gone.r);
    expect(gone.text, '⭐ the appeal retired into the court').not.toMatch(/appeal of entry|awaiting a second reviewer/);
    note('10 (court half) green: only the jury pool; not yours; already decided; not your hold; no conduct appeal');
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

  it('step 9 [staged] — a contested case whose hold ends undecided reads *lapsed* at the next read, both told once, the log records the lapse, the jury poll closed', async () => {
    cal.clearCaptures();
    const act = await say(iffy, `mod mute ${calName} --in help --for 1h --rule 2 --propose 1d`, 1_000);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/Asked the court for 1 day: case \d+\./);
    const lapsing = caseOf(act.text);
    lapsedCase = lapsing;
    liveMutes.push(entryOf(act.text));
    await cal.listen(1_000).catch(() => '');
    expect(heard(cal), heard(cal)).toContain(`A moderator asked the court to make your hold a sentence: case ${lapsing}`);

    // No statement: the transcript's line, on a case that is still open.
    const bare = await say(cal, `court contest ${lapsing}`);
    expect(reasonOf(bare.r), JSON.stringify(bare.r.notes)).toBe('court-needs-statement');
    expect(bare.text, bare.text).toContain(`Say why: \`court contest ${lapsing} <your statement>\`.`);

    // ⭐ The step's case is CONTESTED (W2): the jury's poll opens.
    const contested = await say(cal, `court contest ${lapsing} ${STATEMENTS[1]}`);
    expectOk(contested.r);
    expect(contested.text, contested.text).toContain(`Contested. Your statement is on the record; the court will decide case ${lapsing}.`);
    const viewOpen = await say(bea, `court case ${lapsing}`);
    const lapsePoll = Number(/The advisory jury: poll (\d+) under this case/.exec(viewOpen.text)?.[1] ?? 0);
    expect(lapsePoll, viewOpen.text).toBeGreaterThan(0);

    // ⭐ The hold's natural end, staged: the sanction clock past the hour.
    // Nothing is scheduled — the next read of the court closes the case.
    const moved = await say(founder, 'testharness sanction-clock 2h');
    expect(moved.text, moved.text).toMatch(/runs 2h ahead/);
    cal.clearCaptures();
    iffy.clearCaptures();
    const docket = await say(bea, 'court');
    expectOk(docket.r);
    // The lapsed case has left the docket (step 1's case was decided at step 5,
    // so the docket may be empty — the case's own read below proves the lapse).
    expect(docket.text, docket.text).not.toMatch(new RegExp(`\\b${lapsing} (a player|${calName}) `));

    await cal.listen(1_000).catch(() => '');
    await iffy.listen(1_000).catch(() => '');
    const lapsedLine = `Case ${lapsing} lapsed: the hold ended before the court decided.`;
    expect(heard(cal), heard(cal)).toContain(lapsedLine);
    expect(heard(iffy), heard(iffy)).toContain(lapsedLine);

    const view = await say(bea, `court case ${lapsing}`);
    expect(view.text, view.text).toMatch(
      new RegExp(`Case ${lapsing} at .+ — ${calName}, muted in .+ \\(rule 2\\) by a constable\\. Lapsed: the hold ended before the court decided\\.`),
    );
    // ⭐ The jury's poll closed at the lapse (W2).
    expect(view.text, view.text).toMatch(new RegExp(`The advisory jury: poll ${lapsePoll} under this case, closed — uphold 0 · lift 0 · vary 0\\.`));
    const pollRead = await say(bea, `poll ${lapsePoll} --in cases/${lapsing}`);
    expect(pollRead.text, pollRead.text).toContain(`Poll ${lapsePoll} — Case ${lapsing} — uphold, lift, or vary? closed`);
    expect((await say(bea, 'poll')).text, 'not open').not.toContain(`Case ${lapsing} —`);

    // Told once: another read tells nobody again.
    cal.clearCaptures();
    iffy.clearCaptures();
    await say(bea, 'court');
    await cal.listen(800).catch(() => '');
    await iffy.listen(200).catch(() => '');
    expect(heard(cal), 'told once').not.toContain(lapsedLine);
    expect(heard(iffy), 'told once').not.toContain(lapsedLine);

    // The public log, signed out: the lapse by seat — never Cal.
    const log = await fetch(`${SERVER_URL()}/api/moderation/log`, { credentials: 'omit' });
    expect(log.status).toBe(200);
    const rows = (await log.json()) as Array<{ act: string; line: string }>;
    const lapse = rows.find((r) => r.act === 'court' && r.line.startsWith(`case ${lapsing} `));
    expect(lapse?.line, JSON.stringify(rows.slice(0, 5))).toBe(`case ${lapsing} · rule 2 · a constable · lapsed`);
    expect(JSON.stringify(rows), '⛔ the log never names the accused').not.toContain(calName);

    expect((await say(founder, 'testharness sanction-clock clear')).text).toMatch(/wall clock again/);
    note(`9 green: contested case ${lapsing} lapsed at the next read; Cal and Iffy told once; jury poll ${lapsePoll} closed; the log reads the lapse by seat`);
  }, 180_000);

  it('step 7 [instant · player] — Cal, signed out, is banned with a proposal; reads the case at each sign-in until he pleads: the sentence entered, no poll; Bea never reads Cal\'s name; Iffy told', async () => {
    cal.close();
    // The session ends a moment after the socket closes.
    await new Promise((res) => setTimeout(res, 2_000));
    // The building, not the plaza: the steps after this one need Cal at the plaza, and a pleaded
    // sentence is the court's — nobody lifts it (the audit fix, asserted below).
    const act = await say(iffy, `mod ban ${calName} --at /world/testbed/building --for 1d --rule 2 --propose 14d`, 1_000);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/Asked the court for 14 days: case \d+\./);
    const pleaCase = caseOf(act.text);
    pleadedCase = pleaCase;
    const banEntry = entryOf(act.text);
    liveBans.push(banEntry);

    const filed = `A moderator asked the court to make your hold a sentence: case ${pleaCase} — banned from`;
    // ⭐ A case that awaits his act is shown at EACH sign-in until it is done.
    for (const visit of ['the first', 'the second']) {
      cal = await Session.open(calName, { accountAgeS: 86_400 });
      await cal.listen(1_500).catch(() => '');
      // What entering said (before the harness's first probe) AND what came after it.
      const atSignIn = `${squash(cal.arrival())} ${heard(cal)}`;
      expect(atSignIn, atSignIn).toContain('Waiting on you');
      expect(atSignIn, `${visit}: ${atSignIn}`).toContain(filed);
      if (visit === 'the second') break;
      cal.close();
      await new Promise((res) => setTimeout(res, 2_000));
    }

    iffy.clearCaptures();
    const plea = await say(cal, `court plead ${pleaCase}`);
    expectOk(plea.r);
    expect(plea.text, plea.text).toMatch(
      new RegExp(`Accepted\\. Case ${pleaCase} is closed and the sentence entered: banned from .+ for 14 days\\.`),
    );
    const polls = await say(bea, 'poll');
    expect(polls.text, '⭐ a plea opens no poll').not.toContain(`Case ${pleaCase} —`);
    const third = await say(bea, `court case ${pleaCase}`);
    expect(third.text, third.text).toMatch(
      new RegExp(`Case ${pleaCase} at .+ — a player, banned from .+ \\(rule 2\\) by a constable\\. Pleaded\\. Proposed: 14 days\\. Sentence entered: 14 days\\.`),
    );
    expect(third.text, '⛔ a plea never names the accused (G3)').not.toContain(calName);
    await iffy.listen(1_000).catch(() => '');
    expect(heard(iffy), heard(iffy)).toMatch(
      new RegExp(`Case ${pleaCase}: ${calName} accepted the proposed sentence — banned from .+ for 14 days\\.`),
    );

    // He has acted: the next sign-in asks nothing.
    cal.close();
    await new Promise((res) => setTimeout(res, 2_000));
    cal = await Session.open(calName, { accountAgeS: 86_400 });
    await cal.listen(1_500).catch(() => '');
    expect(`${squash(cal.arrival())} ${heard(cal)}`, 'done').not.toContain(filed);
    // ⭐ The verdict is final: a pleaded sentence is the court's, and no seat amends it — not
    // even the High Constable's (finalize audit, finding 1).
    const lift = await say(founder, `mod ban --entry ${liveBans.pop()} --lift`);
    expect(reasonOf(lift.r), JSON.stringify(lift.r.notes)).toBe('court-already-decided');
    expect(lift.text, lift.text).toContain(`Case ${pleaCase} was pleaded:`);
    note(`7 green: case ${pleaCase} shown at Cal's sign-ins until he acted, pleaded — 14 days entered, no poll, Cal unnamed to Bea; Iffy told`);
  }, 180_000);

  it('step 8 [instant · player] — a plain place ban on Bea (no proposal, *no line cited*) contested by `--entry` files its case; the founder lifts it and Bea walks back in; `mod eject` takes no `--propose`', async () => {
    expectOk(await bea.cmd(EXITS.plaza.hall));
    const ban = await say(iffy, `mod ban ${beaName} --at ${BUILDING_EXTENT} --for 1d --rule 2`, 1_000);
    expectOk(ban.r);
    expect(ban.text, ban.text).not.toContain('Asked the court');
    const banEntry = entryOf(ban.text);
    liveBans.push(banEntry);
    await bea.listen(1_000).catch(() => '');
    const refused = await say(bea, EXITS.plaza.hall);
    expect(refused.text, refused.text).toMatch(/You are banned from .+ by a constable \(rule 2\)/);
    expect(refused.text, refused.text).toMatch(new RegExp(`To contest, type .?court contest --entry ${banEntry} `));

    const contested = await say(bea, `court contest --entry ${banEntry} ${STATEMENTS[2]}`);
    expectOk(contested.r);
    const line = new RegExp(`Contested your hold \\(entry ${banEntry}\\): case (\\d+)\\. Your statement is on the record\\.`);
    expect(contested.text, contested.text).toMatch(line);
    const placeCase = Number(line.exec(contested.text)![1]);
    liftedCase = placeCase;
    const view = await say(cal, `court case ${placeCase}`);
    expect(view.text, view.text).toMatch(new RegExp(`Case ${placeCase} at .+ — ${beaName}, banned from .+ \\(rule 2\\) by a constable\\. Contested\\.`));
    expect(view.text, view.text).toContain('Evidence: no line cited.');

    const noLength = await say(founder, `court decide ${placeCase} vary`);
    expect(reasonOf(noLength.r), JSON.stringify(noLength.r.notes)).toBe('court-vary-needs-duration');
    expect(noLength.text, noLength.text).toContain(`Vary to what? \`court decide ${placeCase} vary <duration>\`.`);

    const lifted = await say(founder, `court decide ${placeCase} lift`);
    expectOk(lifted.r);
    expect(lifted.text, lifted.text).toContain(`Case ${placeCase} decided: lifted. The advisory jury said: uphold 0 · lift 0 · vary 0.`);
    liveBans.pop();
    expectOk(await bea.cmd(EXITS.plaza.hall));
    const where = await say(bea, 'look');
    expect(where.text, '⭐ Bea walks back in').not.toMatch(/You are banned/);

    // ⭐ Step 7's half: a plea reaches no ticker. The lift's verdict line is
    // the positive control — it arrived, and no line for the plea before it.
    const ov = overlay!;
    const pass = await ov.crawl('the crawl after the lift');
    const verdicts = pass.filter((l) => l.source === 'verdict').map((l) => l.text);
    const liftLine = verdicts.find((t) => t.startsWith(`COURT · case ${placeCase} · `));
    expect(liftLine, JSON.stringify(pass)).toBeDefined();
    expect(liftLine!).toMatch(new RegExp(`^COURT · case ${placeCase} · ${beaName} · ban .+ lifted`));
    expect(verdicts, '⭐ a plea is no verdict line (step 7)').not.toContainEqual(
      expect.stringContaining(`case ${pleadedCase} `),
    );

    // An eject takes no `--propose` (G1): the view offers no such option.
    const eject = await say(iffy, `mod eject ${calName} --at ${BUILDING_EXTENT} --propose 1d`);
    expectRefused(eject.r);
    expect(eject.text, eject.text).toMatch(/unknown option --propose/);
    expect(eject.text, eject.text).not.toMatch(/Entry \d+:|Asked the court/);
    note(`8 green: place ban ${banEntry} contested by --entry as case ${placeCase}; lifted; Bea back in; eject took no --propose`);
  }, 180_000);

  it('step 17 [instant · player] — signed out, the web\'s log shows the case outcomes by seat and the rates count them; no accused name, no statement', async () => {
    const res = await fetch(`${SERVER_URL()}/api/moderation/log`, { credentials: 'omit' });
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie'), 'anonymous').toBeNull();
    const rows = (await res.json()) as Array<{ act: string; line: string; court: { case: number; outcome: string } | null }>;
    const court = rows.filter((r) => r.act === 'court');
    const lines = court.map((r) => r.line);
    for (const line of [
      `case ${caseN} · rule 1 · a constable · varied`,
      `case ${lapsedCase} · rule 2 · a constable · lapsed`,
      `case ${pleadedCase} · rule 2 · a constable · pleaded`,
      `case ${liftedCase} · rule 2 · a constable · lifted`,
    ]) {
      expect(lines, line).toContain(line);
    }
    expect(court.find((r) => r.court?.case === pleadedCase)?.court).toEqual({ case: pleadedCase, outcome: 'pleaded' });

    const rates = await fetch(`${SERVER_URL()}/api/moderation/rates`, { credentials: 'omit' });
    expect(rates.status).toBe(200);
    const served = (await rates.json()) as SeatRate[];
    for (const r of served) expect(Object.keys(r).sort(), '⭐ a seat and two counts').toEqual(['reversed', 'seat', 'taken']);
    // This run took four cases on a constable's acts to court (varied,
    // lapsed, pleaded, lifted); two were reversed or changed.
    const constable = served.find((r) => r.seat === 'a constable');
    expect(constable, JSON.stringify(served)).toEqual({
      seat: 'a constable',
      taken: baseline.taken + 4,
      reversed: baseline.reversed + 2,
    });

    const text = JSON.stringify({ rows, served });
    for (const name of [beaName, calName]) expect(text, '⛔ never the accused').not.toContain(name);
    for (const said of STATEMENTS) expect(text, '⛔ never a statement').not.toContain(said);
    for (const key of ['subjectKey', 'playerId', 'handle', 'statement']) expect(text).not.toContain(`"${key}"`);
    expect((await fetch(`${SERVER_URL()}/api/moderation/rates?seat=constable`, { credentials: 'omit' })).status).toBe(400);
    note(`17 green: signed out, the log reads cases ${caseN}/${lapsedCase}/${pleadedCase}/${liftedCase} by seat; "${rateLine(constable!)}"; no name, no statement`);
  }, 120_000);

  /** Step 11's poll — step 12 and step 10's poll half refuse on it. */
  let pollN = 0;

  it('step 11 [instant · player] — the founder (host) asks a poll; three accounts vote; `poll` and `poll <#>` show live tallies; `poll end`; `poll <#>` reads it closed with the totals', async () => {
    // ⭐ The host is the body whose stream runs a program whose pen it holds
    // (D10, G2): the founder files one and takes its chair (step 13 did).
    await founderHosts();

    const asked = await say(founder, 'poll ask "What should we build next week?" harbor mill bridge');
    expectOk(asked.r);
    expect(asked.text, asked.text).toMatch(
      /Poll \d+ is open: What should we build next week\? — 1 harbor · 2 mill · 3 bridge\./,
    );
    pollN = pollOf(asked.text);

    for (const [s, answer] of [[bea, 1], [cal, 2], [iffy, 1]] as const) {
      const voted = await say(s, `poll vote ${pollN} ${answer}`);
      expectOk(voted.r);
      expect(voted.text, voted.text).toContain(`poll ${pollN}.`);
    }
    // Bea changes hers: one vote per account, replaced until it closes.
    expectOk((await say(bea, `poll vote ${pollN} 3`)).r);

    const list = await say(cal, 'poll');
    expectOk(list.r);
    expect(list.text, list.text).toContain(`The show — poll ${pollN}: "What should we build next week?" harbor 1 · mill 1 · bridge 1`);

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

  it('step 15 [instant · player] — `help court`, `help poll`, `help mod` describe filing, pleading, contesting, deciding, lapsing and polls; `help conduct` has no appeal', async () => {
    const court = await say(bea, 'help court', 1_000);
    expectOk(court.r);
    expect(court.text, court.text).toContain('COURT:');
    for (const words of [
      '--propose', // filing
      'court case',
      'court plead', // pleading
      'court contest', // contesting
      '--entry',
      'court decide', // deciding
      'uphold',
      'lift',
      'vary',
      'lapses', // lapsing
      'jury pool',
      'advisory jury',
      'poll vote',
      'a player',
    ]) {
      expect(court.text, `help court: ${words}`).toContain(words);
    }

    const poll = await say(bea, 'help poll', 1_000);
    expectOk(poll.r);
    expect(poll.text, poll.text).toContain('POLL:');
    for (const words of ['poll ask', 'poll vote', 'poll end', 'two to six answers', 'secret', 'advisory jury', 'hidden until it closes', 'the host']) {
      expect(poll.text, `help poll: ${words}`).toContain(words);
    }

    const mod = await say(bea, 'help mod', 1_000);
    expectOk(mod.r);
    expect(mod.text, mod.text).toContain('MOD:');
    for (const words of ['--propose', 'court plead', 'court contest', 'court decide', 'lapses']) {
      expect(mod.text, `help mod: ${words}`).toContain(words);
    }
    expect(mod.text, 'an eject is not a hold (G1)').toMatch(/mod eject`? takes no `?--propose/);

    const conduct = await say(bea, 'help conduct', 1_000);
    expectOk(conduct.r);
    expect(conduct.text, conduct.text).toContain('CONDUCT:');
    expect(conduct.text, 'the act on you is contested in the court').toContain('court contest --entry');
    expect(conduct.text, conduct.text).not.toMatch(/^\s*conduct appeal/m);
    for (const h of [court.text, poll.text, mod.text, conduct.text]) {
      expect(h, '⭐ no appeal left').not.toContain('conduct appeal');
    }
    note('15 green: help court, help poll and help mod describe filing, pleading, contesting, deciding, lapsing and polls; no `conduct appeal` anywhere');
  }, 120_000);

  /* ───────────── W5 — the restart (step 16) ───────────── */

  it('step 16 [staged] — restart the world: an open contested case and its statement, a decided case and its verdict, a lapsed case (the clock still moved), an open poll with its secret votes and a closed one with its totals, and a notice owed to a signed-out accused all read back', async () => {
    expect(caseN, 'step 5 decided case N').toBeGreaterThan(0);
    expect(pollN, 'step 11 closed an ordinary poll').toBeGreaterThan(0);
    expect((await say(founder, 'testharness sanction-clock clear')).text).toMatch(/wall clock again/);

    // ⭐ An open CONTESTED case, its statement, and its jury's votes — Dee,
    // muted in Help for three days with a proposal, contests.
    const d = dee!;
    await d.cmd('chat join help');
    const openAct = await say(iffy, `mod mute ${deeName} --in help --for 3d --rule 1 --propose 30d`, 1_000);
    expectOk(openAct.r);
    const openCase = caseOf(openAct.text);
    liveMutes.push(entryOf(openAct.text));
    const statement = 'across the restart, still my word';
    expectOk((await say(d, `court contest ${openCase} ${statement}`)).r);
    const openView = await say(cal, `court case ${openCase}`);
    const openPoll = Number(/The advisory jury: poll (\d+) under this case/.exec(openView.text)?.[1] ?? 0);
    expect(openPoll, openView.text).toBeGreaterThan(0);
    // Two secret votes: uphold and lift. The verdict after the restart reads them back.
    expectOk((await say(bea, `poll vote ${openPoll} 1 --in cases/${openCase}`)).r);
    expectOk((await say(cal, `poll vote ${openPoll} 2 --in cases/${openCase}`)).r);

    // ⭐ A case that waits on a signed-out accused: Eve signs out, then a
    // constable files a case on her hold.
    const eveName = uniqueHandle('court-eve');
    let eve = await Session.open(eveName, { startLocation: PLAZA, accountAgeS: 86_400 });
    expectOk(await eve.cmd('introduce'));
    await eve.cmd('chat join help');
    eve.close();
    await new Promise((res) => setTimeout(res, 2_000));
    const owedAct = await say(iffy, `mod mute ${eveName} --in help --for 3d --rule 1 --propose 7d`, 1_000);
    expectOk(owedAct.r);
    const owedCase = caseOf(owedAct.text);
    liveMutes.push(entryOf(owedAct.text));

    // ⭐ A LAPSED case, with the clock still moved across the restart: Cal,
    // muted in Help for an hour with a proposal; the clock two hours on.
    const lapseAct = await say(iffy, `mod mute ${calName} --in help --for 1h --rule 2 --propose 1d`, 1_000);
    expectOk(lapseAct.r);
    const lapseCase = caseOf(lapseAct.text);
    liveMutes.push(entryOf(lapseAct.text));
    expect(reasonOf((await say(cal, 'chat help muted for an hour')).r)).toBe('moderation-muted');
    const moved = await say(founder, 'testharness sanction-clock 2h');
    expect(moved.text, moved.text).toMatch(/runs 2h ahead \(kept across a restart\)/);
    expectOk((await say(bea, 'court')).r); // the read that lapses it (D6)
    const lapsedLine = new RegExp(`Case ${lapseCase} at .+ — a player, muted in .+ \\(rule 2\\) by a constable\\. Lapsed: the hold ended before the court decided\\.`);
    const lapsedBefore = await say(bea, `court case ${lapseCase}`);
    expect(lapsedBefore.text, lapsedBefore.text).toMatch(lapsedLine);

    // What reads back must equal what was read before — read by Bea, who
    // is owed nothing here (Cal is told his lapse at once), with only the
    // clock's *hold ends in …* left out (the restart takes minutes).
    const steady = (t: string): string => t.replace(/[Tt]he hold ends in [^.]+\./g, '');
    const before = {
      open: steady((await say(bea, `court case ${openCase}`)).text),
      decided: steady((await say(bea, `court case ${caseN}`)).text),
      openPoll: (await say(bea, `poll ${openPoll} --in cases/${openCase}`)).text,
      closedPoll: (await say(bea, `poll ${pollN}`)).text,
    };
    expect(before.open, before.open).toMatch(new RegExp(`Case ${openCase} at .+ — ${deeName}, muted in .+ \\(rule 1\\) by a constable\\. Contested\\.`));
    expect(before.open, before.open).toContain(`Statement (${deeName}): "${statement}"`);
    expect(before.decided, before.decided).toMatch(new RegExp(`Case ${caseN} at .+ — ${beaName}, .+\\. Decided: varied to 7 days\\.`));
    expect(before.openPoll, before.openPoll).toContain(`Poll ${openPoll} — Case ${openCase} — uphold, lift, or vary? open (advisory jury · tallies hidden until close)`);
    expect(before.closedPoll, before.closedPoll).toContain(`Poll ${pollN} — What should we build next week? closed harbor 1 · mill 1 · bridge 1`);

    for (const s of [founder, iffy, bea, cal, dee, host2]) if (s?.isOpen()) s.close();
    overlay?.close();
    overlay2?.close();
    overlay = undefined;
    overlay2 = undefined;
    const stop = await restartWorld();
    expect(stop?.killed ?? false, 'the shutdown save was not cut short').toBe(false);

    founder = await Session.open('founder', { accountAgeS: JUROR_AGE_S, startLocation: PLAZA });
    bea = await Session.open(beaName, { startLocation: PLAZA, accountAgeS: 86_400 });
    cal = await Session.open(calName, { startLocation: PLAZA, accountAgeS: 86_400 });
    for (const s of [founder, bea, cal]) await s.cmd('chat join help');

    // The open contested case and its statement; the decided case and its verdict.
    const open = await say(bea, `court case ${openCase}`);
    expect(steady(open.text), 'the open case reads back as it was').toBe(before.open);
    const decided = await say(bea, `court case ${caseN}`);
    expect(steady(decided.text), 'the decided case reads back as it was').toBe(before.decided);
    expect(decided.text, decided.text).toContain(`The advisory jury: poll ${juryPoll} under this case, closed — uphold 0 · lift 1 · vary 1.`);
    const docket = await say(cal, 'court');
    expect(docket.text, docket.text).toMatch(new RegExp(`\\b${openCase} ${deeName} muted in .+, rule 1 · proposed 30 days contested`));

    // The lapsed case stays lapsed, and so does its hold: the clock was kept.
    expect((await say(bea, `court case ${lapseCase}`)).text).toMatch(lapsedLine);
    const free = await say(cal, 'chat help the lapse held across the restart');
    expect(reasonOf(free.r), `case ${lapseCase}: ${JSON.stringify(free.r.notes)}`).toBeNull();

    // The open poll — its tallies still hidden; the closed one with its totals.
    expect((await say(bea, `poll ${openPoll} --in cases/${openCase}`)).text, 'the open poll reads back, hidden').toBe(before.openPoll);
    const list = await say(cal, 'poll');
    expect(list.text, list.text).toContain(`Case ${openCase} at the court — poll ${openPoll} (advisory jury): tallies hidden until close`);
    expect(list.text, '⛔ still secret').not.toMatch(new RegExp(`Case ${openCase} at the court — poll ${openPoll} .*uphold \\d`));
    expect((await say(bea, `poll ${pollN}`)).text, 'the closed poll reads back with its totals').toBe(before.closedPoll);

    // What waits on Eve: shown at each sign-in, across the restart too, once a time.
    const owed = `A moderator asked the court to make your hold a sentence: case ${owedCase} — muted in`;
    for (let visit = 1; visit <= 2; visit++) {
      eve = await Session.open(eveName, { accountAgeS: 86_400 });
      await eve.listen(1_500).catch(() => '');
      const atSignIn = `${squash(eve.arrival())} ${heard(eve)}`;
      expect(atSignIn, atSignIn).toContain(owed);
      expect(atSignIn.split(owed).length - 1, `once at sign-in ${visit}`).toBe(1);
      eve.close();
      await new Promise((res) => setTimeout(res, 2_000));
    }

    // ⭐ The secret votes survived: the verdict's advice counts them (uphold 1 · lift 1).
    const verdict = await say(founder, `court decide ${openCase} uphold`);
    expectOk(verdict.r);
    expect(verdict.text, verdict.text).toContain(
      `Case ${openCase} decided: upheld at 30 days. The advisory jury said: uphold 1 · lift 1 · vary 0.`,
    );
    expect((await say(founder, 'testharness sanction-clock clear')).text).toMatch(/wall clock again/);
    note(`16 green: after the restart case ${openCase} (contested, statement), case ${caseN} (varied, advice), case ${lapseCase} (lapsed, clock kept), poll ${openPoll} (hidden; its two votes counted at the verdict), poll ${pollN} (closed, totals) and what waits on Eve in case ${owedCase} (at each sign-in) all read back`);
  }, 2_400_000);
});

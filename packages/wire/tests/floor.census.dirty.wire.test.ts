/**
 * The floor's consumer census — every reader of a shared mechanism the
 * floor build changes, driven over the real socket (floor plan § A shared
 * mechanism changed). Each step is one consumer, proven still working
 * after the change.
 *
 * - **W1 — the vote substrate** (the conviction store folded in; a vote
 *   gains the legislature's settings, absent on every poll and jury):
 *   - **C-a1** — a host asks a poll, two accounts vote, it ends and its
 *     totals read; the host's overlay (`StreamShow.polls`) carries it live
 *     and drops it at the end;
 *   - **C-a2** — a contested case opens the court's advisory jury, a juror
 *     votes, the verdict closes it with its totals (`askFor` now forwards
 *     to `askOwned`).
 *   C-a3 (the Compact-character lock against a bill position) needs `bill`:
 *   a unit test in W1 (`PlayerCompactController.test.ts`), a step here in W4.
 *   C-a4 (the nightly wipe) is a server test (`vote.owned.test.ts`).
 * - **W2** adds C-b1 … C-b6 (subjects at paths).
 *
 * ⚠ `.dirty.`: the plan named this file `floor.census.wire.test.ts`; C-a2
 * hires a constable, mutes a player and files a case — rows the nightly
 * reset keeps — so the harness's own rule names it dirty (floor D39).
 *
 * People: the founder (the jury pool's founding pool of one, the host), a
 * constable, a player who is muted and contests, and two voters.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import { Session, declareFile, uniqueHandle, plain, expectOk, PLAZA, SERVER_URL } from '../src/harness';
import type { CapturedEnvelope, CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'writes `votes`, `ballots`, `court_cases` and moderation record rows — polls, juries and cases are kept ' +
  'by a nightly reset — hires a constable, files a program, and moves the sanction clock';

declareFile({
  file: 'floor.census.dirty.wire.test.ts',
  // `terminus` ships the Moderators' Guild a constable is hired from.
  packs: ['platform', 'test-fixtures', 'generic-objects', 'terminus'],
  dirtyReason: DIRTY_REASON,
});

/** The jury is account tenure (archive D14): the founder is aged to be the oldest account. */
const JUROR_AGE_S = 10 * 365 * 86_400;
const GUILD = '/stuff/idea/Organization/the-moderators-guild';
const CONSTABULARY = '/compact/constabulary';

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (n.kind === 'refused' || n.kind === 'command-rejected' || n.kind === 'controller-rejected' || n.kind === 'validator-failed') {
      return n.reason ?? n.kind ?? null;
    }
  }
  return null;
}

/** The newest line `s` heard on `topic` containing `words` — its gutter number. */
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

/** The overlay's polls (court D11, G5) — as much of the show as the census reads. */
interface OverlayShow {
  polls: { poll: number; question: string; jury: boolean; tally: string | null }[];
}

/** A host's overlay: the broadcast socket opened with their own token, as OBS opens it. */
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

  /** The next show matching `pred`, heard after `since`. */
  async show(what: string, pred: (s: OverlayShow) => boolean, since = 0, timeoutMs = 15_000): Promise<OverlayShow> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const hit = this.heard.slice(since).find((e) => e.type === 'stream-state' && pred(e.state as OverlayShow));
      if (hit) return hit.state as OverlayShow;
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`the overlay never showed ${what}`);
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, left);
        this.waiters.push(() => {
          clearTimeout(t);
          resolve();
        });
      });
    }
  }

  close(): void {
    this.ws.close();
  }
}

async function overlayToken(s: Session): Promise<string> {
  const issued = plain(await (await s.cmd('rodney token')).said());
  const token = issued.split(/\s+/).find((w) => /^[A-Za-z0-9_-]{40,}$/.test(w));
  expect(token, issued).toBeDefined();
  return token!;
}

let founder: Session;
let iffy: Session;
let bea: Session;
let cal: Session;
let dee: Session;
let overlay: Overlay | undefined;
let iffyName = '';
let beaName = '';
const liveMutes: number[] = [];
const record: string[] = [];

suite('the floor census — the vote substrate (W1)', () => {
  beforeAll(async () => {
    founder = await Session.open('founder', { accountAgeS: JUROR_AGE_S, startLocation: PLAZA });
    iffyName = uniqueHandle('census-iffy');
    iffy = await Session.open(iffyName, { startLocation: PLAZA, accountAgeS: 86_400 });
    beaName = uniqueHandle('census-bea');
    bea = await Session.open(beaName, { startLocation: PLAZA, accountAgeS: 86_400 });
    cal = await Session.open(uniqueHandle('census-cal'), { startLocation: PLAZA, accountAgeS: 86_400 });
    dee = await Session.open(uniqueHandle('census-dee'), { startLocation: PLAZA, accountAgeS: 86_400 });
    for (const s of [founder, iffy, bea, cal, dee]) await s.cmd('chat join help');
    for (const s of [iffy, bea, cal, dee]) expectOk(await s.cmd('introduce'));
    await founder.cmd('testharness sanction-clock clear');
  }, 300_000);

  afterAll(async () => {
    for (const n of liveMutes) await founder?.cmd(`mod mute --entry ${n} --lift`).catch(() => undefined);
    await founder?.cmd('testharness sanction-clock clear').catch(() => undefined);
    overlay?.close();
    for (const s of [founder, iffy, bea, cal, dee]) if (s?.isOpen()) s.close();
    console.log(`\n── floor census record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it('C-a1 — a host asks a poll, two accounts vote, it ends and its totals read; the host\'s overlay carries it, then drops it', async () => {
    const program = `census-poll-${Date.now().toString(36)}`;
    await founder.cmd('apps install rodney');
    expectOk(await founder.cmd(`program create ${program}`));
    expectOk(await founder.cmd(`program run ${program}`));
    expectOk(await founder.cmd('rodney start'));
    overlay = await Overlay.open(await overlayToken(founder));

    const mark = overlay.heard.length;
    const asked = await say(founder, 'poll ask "Build what next?" harbor mill');
    expectOk(asked.r);
    const n = Number(/Poll (\d+) is open:/.exec(asked.text)?.[1]);
    expect(n, asked.text).toBeGreaterThan(0);
    for (const [s, a] of [[cal, 1], [dee, 2]] as const) {
      const voted = await say(s, `poll vote ${n} ${a}`);
      expectOk(voted.r);
      expect(voted.text, voted.text).toContain(`Voted on poll ${n}. You can change it until it closes.`);
    }
    const live = await overlay.show('the poll with two votes', (st) => st.polls.some((p) => p.poll === n && p.tally === 'harbor 1 · mill 1'), mark);
    expect(live.polls.find((p) => p.poll === n)).toEqual({ poll: n, question: 'Build what next?', jury: false, tally: 'harbor 1 · mill 1' });

    const endMark = overlay.heard.length;
    const ended = await say(founder, `poll end ${n}`);
    expectOk(ended.r);
    await overlay.show('the poll ended', (st) => !st.polls.some((p) => p.poll === n), endMark);
    const read = await say(cal, `poll ${n}`);
    expect(read.text, read.text).toContain(`Poll ${n} — Build what next? closed harbor 1 · mill 1`);
    record.push(`C-a1 green: poll ${n} asked, voted twice, ended; totals harbor 1 · mill 1; on and off the overlay`);
  }, 180_000);

  it('C-a2 — a contested case opens the court\'s jury, a juror votes, the verdict closes it with its totals', async () => {
    expectOk(await founder.cmd(`house appoint ${iffyName} to member at ${GUILD}`));
    expectOk(await founder.cmd(`house appoint ${iffyName} to constable at ${CONSTABULARY}`));
    expectOk(await bea.cmd('chat help a line the census will cite'));
    await iffy.listen(1_000).catch(() => '');
    const gutter = gutterOf(iffy, 'speech.channel', 'a line the census will cite');
    const act = await say(iffy, `mod mute --msg ${gutter} --for 3d --rule 1 --propose 30d`, 1_000);
    expectOk(act.r);
    const caseN = Number(/Asked the court for [^:]+: case (\d+)\./.exec(act.text)?.[1]);
    liveMutes.push(Number(/Entry (\d+):/.exec(act.text)?.[1]));
    expect(caseN, act.text).toBeGreaterThan(0);

    const contested = await say(bea, `court contest ${caseN} it was a quote`);
    expectOk(contested.r);
    const view = await say(cal, `court case ${caseN}`);
    const jury = Number(/Advisory jury: poll (\d+), open — tallies hidden until it closes\./.exec(view.text)?.[1]);
    expect(jury, view.text).toBeGreaterThan(0);
    const listed = await say(cal, 'poll');
    expect(listed.text, listed.text).toContain(`${jury} Case ${caseN} — uphold, lift, or vary? (advisory jury · tallies hidden until close)`);

    const voted = await say(dee, `poll vote ${jury} 2`);
    expectOk(voted.r);
    expect(voted.text, voted.text).toContain(`Voted on poll ${jury}. You can change it until it closes.`);
    const notTheirs = await say(founder, `poll end ${jury}`);
    expect(reasonOf(notTheirs.r), JSON.stringify(notTheirs.r.notes)).toBe('poll-the-courts');

    const decided = await say(founder, `court decide ${caseN} vary 7d`);
    expectOk(decided.r);
    expect(decided.text, decided.text).toContain(`Case ${caseN} decided: varied to 7 days. The advisory jury said: uphold 0 · lift 1 · vary 0.`);
    const closed = await say(cal, `poll ${jury}`);
    expect(closed.text, closed.text).toContain(`Poll ${jury} — Case ${caseN} — uphold, lift, or vary? closed uphold 0 · lift 1 · vary 0`);
    expect(reasonOf((await say(dee, `poll vote ${jury} 1`)).r)).toBe('poll-closed');
    record.push(`C-a2 green: case ${caseN} contested; jury poll ${jury} voted, closed by the verdict with its totals`);
  }, 240_000);
});

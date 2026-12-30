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
 *   - **C-a3** (W4) — the Compact-character lock: `player compact` is
 *     refused while the account holds a bill position, allowed after
 *     `bill drop`.
 *   C-a4 (the nightly wipe) is a server test (`vote.owned.test.ts`).
 * - **W2 — subjects at paths** (a subject is a `subject` document at a
 *   path; forums and chat ride it; who reads it is the path's readers):
 *   - **C-b1** — `subject make` by name and by path (refused without the
 *     pen), `subject list`, `forum on`, post, reply, read, vote, `forum
 *     promote` to a child path, `subject children`, `subject close` (a post
 *     refused, the pointer shown), `recall` finds the post;
 *   - **C-b2** — `subject make`, `chat on`, join, post (a second player
 *     hears it only after `title readers <path> public`), history,
 *     anonymity, mute; `chat promote` of a group DM (its members read it);
 *   - **C-b3** — a new player posts on Help (`/world/saxonberg/post/channels/help`) and a
 *     moderator's act names it (`--in help`);
 *   - **C-b4** — `forum read standing-act` resolves the law's board at
 *     `/compact/legislature/floor/standing-act`;
 *   - **C-b5** — a party forms; its chat at `/home/<leader>/party` carries a
 *     line to both members only, and is closed when the party disbands;
 *   - **C-b6** — a committee's channel at `/compact/committees/<name>` is
 *     made and read by a member, refused to a stranger.
 *   C-a4's document half is a server test (`record.documents-wipe.test.ts`).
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
import { Session, declareFile, uniqueHandle, plain, expectOk, stageStanding, PLAZA, SERVER_URL } from '../src/harness';
import type { CapturedEnvelope, CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'writes `votes`, `ballots`, `court_cases` and moderation record rows — polls, juries and cases are kept ' +
  'by a nightly reset — hires a constable, files a program, and moves the sanction clock';

declareFile({
  file: 'floor.census.dirty.wire.test.ts',
  // `test-fixtures` ships the Moderators' Guild a constable is hired from (D212).
  // `compact-law` ships the Acts whose subjects sit on the floor (C-b4).
  packs: ['platform', 'test-fixtures', 'generic-objects', 'compact-law'],
  dirtyReason: DIRTY_REASON,
});

/** The jury is account tenure (archive D14): the founder is aged to be the oldest account. */
const JUROR_AGE_S = 10 * 365 * 86_400;
const GUILD = '/guild/moderators';
const CONSTABULARY = '/compact/executive/organization/constabulary';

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
let calName = '';
let deeName = '';
const liveMutes: number[] = [];
const record: string[] = [];

suite('the floor census — the vote substrate (W1)', () => {
  beforeAll(async () => {
    founder = await Session.open('founder', { accountAgeS: JUROR_AGE_S, startLocation: PLAZA });
    iffyName = uniqueHandle('census-iffy');
    iffy = await Session.open(iffyName, { startLocation: PLAZA, accountAgeS: 86_400 });
    beaName = uniqueHandle('census-bea');
    bea = await Session.open(beaName, { startLocation: PLAZA, accountAgeS: 86_400 });
    calName = uniqueHandle('census-cal');
    cal = await Session.open(calName, { startLocation: PLAZA, accountAgeS: 86_400 });
    deeName = uniqueHandle('census-dee');
    dee = await Session.open(deeName, { startLocation: PLAZA, accountAgeS: 86_400 });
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
      expect(voted.text, voted.text).toContain(`in the show's poll ${n}.`);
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
    // ⭐ paths D8: the jury is poll 1 kept under the case, reached with `--in cases/<n>`.
    const jury = Number(/The advisory jury: poll (\d+) under this case/.exec(view.text)?.[1]);
    expect(jury, view.text).toBe(1);
    const IN = `--in cases/${caseN}`;
    const listed = await say(cal, 'poll');
    expect(listed.text, listed.text).toContain(`Case ${caseN} at the court — poll ${jury} (advisory jury): tallies hidden until close`);

    const voted = await say(dee, `poll vote ${jury} 2 ${IN}`);
    expectOk(voted.r);
    expect(voted.text, voted.text).toContain(`You voted for "lift" in case ${caseN} at the court's poll ${jury}.`);
    const notTheirs = await say(founder, `poll end ${jury} ${IN}`);
    expect(reasonOf(notTheirs.r), JSON.stringify(notTheirs.r.notes)).toBe('poll-the-courts');

    const decided = await say(founder, `court decide ${caseN} vary 7d`);
    expectOk(decided.r);
    expect(decided.text, decided.text).toContain(`Case ${caseN} decided: varied to 7 days. The advisory jury said: uphold 0 · lift 1 · vary 0.`);
    const closed = await say(cal, `poll ${jury} ${IN}`);
    expect(closed.text, closed.text).toContain(`Poll ${jury} — Case ${caseN} — uphold, lift, or vary? closed uphold 0 · lift 1 · vary 0`);
    expect(reasonOf((await say(dee, `poll vote ${jury} 1 ${IN}`)).r)).toBe('poll-closed');
    record.push(`C-a2 green: case ${caseN} contested; jury poll ${jury} voted, closed by the verdict with its totals`);
  }, 240_000);

  /* ───────────── W2 — subjects at paths ───────────── */

  const stamp = (): string => Date.now().toString(36).slice(-6);
  const heard = (s: Session, words: string): boolean =>
    s.framesOf('speech.channel').some((f) => squash(String(f.body ?? '')).includes(words));
  const sid = async (s: Session): Promise<string> => {
    const me = await s.query('me', { fields: 'ref' });
    return `#${String((me[0] as { stuffId?: unknown } | undefined)?.stuffId ?? '')}`;
  };

  it('C-b1 — subject make by name and by path, list; forum on, post, reply, read, vote, promote to a child; children; close; recall', async () => {
    const name = `cb1${stamp()}`;
    const path = `/home/${bea.playerId}/${name}`;
    const made = await say(bea, `subject make ${name}`);
    expectOk(made.r);
    expect(made.text, made.text).toContain(`You made the subject ~/${name}. It is private, like your home.`);

    const noPen = await say(bea, `subject make /compact/census-${name}`);
    expect(reasonOf(noPen.r), JSON.stringify(noPen.r.notes)).toBe('subject-no-pen');
    expect(noPen.text, noPen.text).toContain(`You do not hold the pen at /compact/census-${name}.`);
    const byPath = await say(founder, `subject make /compact/census-${name}`);
    expectOk(byPath.r);
    expect(byPath.text, byPath.text).toContain(`Made /compact/census-${name} — public, like everything outside a home;`);
    const again = await say(bea, `subject make ${name}`);
    expect(again.text, again.text).toContain(`There is already a subject at ${path}.`);
    const reserved = await say(bea, 'subject make close');
    expect(reserved.text, reserved.text).toContain('close is a reserved word.');

    const listed = await say(bea, 'subject list');
    expect(listed.text, listed.text).toContain(`${path} [private]`);

    expectOk((await say(bea, `forum on ${name}`)).r);
    const outside = await say(cal, `forum post ${path} from outside`);
    expect(outside.text, outside.text).toContain(`There is no subject called ${path}.`);
    expectOk((await say(bea, `title readers ${path} public`)).r);

    const title = `census thread ${name}`;
    const posted = await say(bea, `forum post ${name} --title "${title}" the census reads this ${name}`);
    expectOk(posted.r);
    const thread = /#([0-9a-f]{4,24})/.exec(posted.text)?.[1] ?? '';
    expect(thread, posted.text).not.toBe('');
    expectOk((await say(cal, `forum reply ${thread} a reply from cal`)).r);
    const read = await say(cal, `forum read ${path}`);
    expect(read.text, read.text).toContain(title);
    const voted = await say(cal, `forum vote ${thread} up`);
    expectOk(voted.r);
    expect(voted.text, voted.text).toContain('Voted. Score now 2.');

    const promoted = await say(cal, `forum promote ${path} ${thread} sub`);
    expectOk(promoted.r);
    expect(promoted.text, promoted.text).toContain(`Promoted the thread to ${path}/sub.`);

    const notHers = await say(cal, `subject children ${path} holder`);
    expect(notHers.text, notHers.text).toContain(`Only the holder of ${path} sets that.`);
    const say1 = await say(bea, `subject children ${name} sometimes`);
    expect(say1.text, say1.text).toContain('Say anyone or holder.');
    const holderOnly = await say(bea, `subject children ${name} holder`);
    expectOk(holderOnly.r);
    expect(holderOnly.text, holderOnly.text).toContain(`Only you may open subjects under ${path}.`);
    const second = await say(bea, `forum post ${name} --title "second ${name}" another thread`);
    const thread2 = /#([0-9a-f]{4,24})/.exec(second.text)?.[1] ?? '';
    const refusedFork = await say(cal, `forum promote ${path} ${thread2} sub2`);
    expect(refusedFork.text, refusedFork.text).toContain(`Only the holder of ${path} opens subjects under it.`);

    const notHolder = await say(cal, `subject close ${path}`);
    expect(notHolder.text, notHolder.text).toContain(`Only the holder of ${path} closes it.`);
    const closed = await say(bea, `subject close ${name} ${path}/sub`);
    expectOk(closed.r);
    expect(closed.text, closed.text).toContain(`Closed ${path}. It continues at ${path}/sub.`);
    const twice = await say(bea, `subject close ${name}`);
    expect(twice.text, twice.text).toContain(`${path} is already closed.`);
    const late = await say(cal, `forum post ${path} too late`);
    expect(late.text, late.text).toContain(`${path} is closed. It continues at ${path}/sub.`);

    const found = await say(cal, `recall --scope forums ${name}`);
    expect(found.text, found.text).toContain(title);
    record.push(`C-b1 green: ${path} made, opened, posted, replied, voted, forked to ${path}/sub, held, closed; recall finds it`);
  }, 240_000);

  it('C-b2 — subject make, chat on, join, post heard only once public; history, anonymity, mute; chat promote of a group DM', async () => {
    const name = `cb2${stamp()}`;
    const path = `/home/${dee.playerId}/${name}`;
    expectOk((await say(dee, `subject make ${name}`)).r);
    const lit = await say(dee, `chat on ${name}`);
    expectOk(lit.r);
    expect(lit.text, lit.text).toContain(`Attached chat to '${path}'.`);
    const shut = await say(cal, `chat join ${path}`);
    expect(shut.text, shut.text).toContain(`There is no subject called ${path}.`);
    cal.clearCaptures();
    expectOk((await say(dee, `chat ${name} only dee may hear this`)).r);
    await cal.listen(800).catch(() => '');
    expect(heard(cal, 'only dee may hear this'), 'a private subject reaches no stranger').toBe(false);

    expectOk((await say(dee, `title readers ${path} public`)).r);
    expectOk((await say(cal, `chat join ${path}`)).r);
    cal.clearCaptures();
    expectOk((await say(dee, `chat ${name} now everyone may hear ${name}`)).r);
    await cal.listen(800).catch(() => '');
    expect(heard(cal, `now everyone may hear ${name}`), 'heard once public').toBe(true);
    const history = await say(cal, `chat history ${path}`);
    expect(history.text, history.text).toContain(`now everyone may hear ${name}`);
    const anon = await say(dee, `chat anonymity ${name} forbid`);
    expectOk(anon.r);
    expect(anon.text, anon.text).toContain(`'${path}' now shows every poster's name.`);
    const notHers = await say(cal, `chat anonymity ${path} permit`);
    expect(notHers.text, notHers.text).toContain(`You do not hold the pen at ${path}.`);
    expectOk((await say(cal, `chat mute ${path}`)).r);
    cal.clearCaptures();
    expectOk((await say(dee, `chat ${name} muted line ${name}`)).r);
    await cal.listen(800).catch(() => '');
    expect(heard(cal, `muted line ${name}`), 'a muted chat delivers nothing').toBe(false);

    // A group DM → a subject in the promoter's home, read by its members.
    // One object slot takes one word: the recipients are a union (`a,b`).
    const dm = await say(dee, `dm ${await sid(cal)},${await sid(bea)} a group thread ${name}`);
    expectOk(dm.r);
    const chats = await say(dee, 'chat list');
    const handle = /(\S+)\s+\[ad-hoc/.exec(chats.text)?.[1] ?? '';
    expect(handle, `${dm.text} | ${chats.text}`).not.toBe('');
    const promoted = await say(dee, `chat promote ${handle} grp${name}`);
    expectOk(promoted.r);
    const grp = `/home/${dee.playerId}/grp${name}`;
    expect(promoted.text, promoted.text).toContain(
      `Made ${grp} with its chat on. It is private, like your home; the conversation's members can read it.`,
    );
    expectOk((await say(bea, `chat join ${grp}`)).r);
    const stranger = await say(founder, `chat join ${grp}`);
    expect(stranger.text, stranger.text).toContain(`There is no subject called ${grp}.`);
    record.push(`C-b2 green: ${path} lit, private then public, history, anonymity, mute; ${handle} promoted to ${grp}`);
  }, 240_000);

  it('C-b3 — a new player posts on Help; a moderator\'s act names it', async () => {
    const newName = uniqueHandle('census-new');
    const fresh = await Session.open(newName, { startLocation: PLAZA, accountAgeS: 86_400 });
    try {
      expectOk(await fresh.cmd('introduce'));
      const line = `a newcomer asks ${stamp()}`;
      expectOk((await say(fresh, `chat help ${line}`)).r);
      await iffy.listen(800).catch(() => '');
      expect(heard(iffy, line), 'Help reaches who joined it').toBe(true);
      const act = await say(iffy, `mod mute ${newName} --in help --for 10m`);
      expectOk(act.r);
      expect(act.text, act.text).toMatch(/in Help/);
      liveMutes.push(Number(/Entry (\d+):/.exec(act.text)?.[1]));
      const refused = await say(fresh, 'chat help still here');
      expect(reasonOf(refused.r)).toBe('moderation-muted');
      record.push('C-b3 green: a newcomer posted on Help (the Post\'s channel since standing W4); the constable\'s mute named Help');
    } finally {
      fresh.close();
    }
  }, 180_000);

  it('C-b4 — `forum read standing-act` resolves the law\'s board on the floor', async () => {
    const byLeaf = await say(cal, 'forum read standing-act');
    expectOk(byLeaf.r);
    const byPath = await say(cal, 'forum read /compact/legislature/floor/standing-act');
    expectOk(byPath.r);
    const listed = await say(cal, 'subject list');
    expect(listed.text, listed.text).toContain('/compact/legislature/floor/standing-act [public]');
    expect(listed.text, listed.text).toContain('/compact/legislature/floor [public]');
    record.push('C-b4 green: standing-act resolves to /compact/legislature/floor/standing-act');
  }, 60_000);

  it('C-b5 — a party\'s chat at /home/<leader>/party reaches its members only, and closes at disband', async () => {
    const party = `wardens${stamp()}`;
    expectOk(await cal.cmd(`party form ${party}`));
    expectOk(await cal.cmd(`party invite ${deeName}`));
    expectOk(await dee.cmd('party accept'));
    const chat = `/home/${cal.playerId}/party`;
    for (const s of [dee, bea]) s.clearCaptures();
    const line = `party line ${party}`;
    expectOk((await say(cal, `chat ${chat} ${line}`)).r);
    await dee.listen(800).catch(() => '');
    await bea.listen(200).catch(() => '');
    expect(heard(dee, line), 'a member hears the party').toBe(true);
    expect(heard(bea, line), 'a stranger does not').toBe(false);
    expectOk(await cal.cmd('party disband'));
    const after = await say(cal, `chat ${chat} after the end`);
    expect(after.text, after.text).toContain(`${chat} is closed.`);
    record.push(`C-b5 green: ${chat} reached dee and not bea; closed at disband`);
  }, 180_000);

  it('C-b6 — a committee\'s channel at /compact/committees/<name> is made and read by a member, refused to a stranger', async () => {
    const member = await Session.open(uniqueHandle('census-cm'), {
      startLocation: '/world/testbed/place/works',
      committees: ['/world/testbed'],
    });
    try {
      const made = await say(member, 'committee channel');
      expectOk(made.r);
      const chan = /(\/compact\/committees\/[a-z0-9-]+)/.exec(made.text)?.[1] ?? '';
      expect(chan, made.text).not.toBe('');
      const line = `committee line ${stamp()}`;
      expectOk((await say(member, `chat ${chan} ${line}`)).r);
      const history = await say(member, `chat history ${chan}`);
      expect(history.text, history.text).toContain(line);
      const stranger = await say(cal, `chat join ${chan}`);
      expect(stranger.text, stranger.text).toContain(`There is no subject called ${chan}.`);
      record.push(`C-b6 green: ${chan} made and read by a member; refused to a stranger`);
    } finally {
      member.close();
    }
  }, 180_000);
  it('C-a3 — `player compact` is refused while the account holds a bill position, allowed after `bill drop`', async () => {
    const holderHandle = uniqueHandle('census-ca3');
    const first = await Session.open(holderHandle, { startLocation: PLAZA, characters: 2, character: 0 });
    const second = await Session.open(holderHandle, { startLocation: PLAZA, characters: 2, character: 1 });
    try {
      // A bill on the floor: bea drafts and files it, cal (with standing) seconds it.
      const title = `Census lock ${Date.now().toString(36).slice(-6)}`;
      const drafted = await say(bea, `bill draft "${title}"`);
      expectOk(drafted.r);
      const name = /bill file ([a-z0-9-]+)/.exec(drafted.text)?.[1] ?? '';
      expect(name, drafted.text).not.toBe('');
      const filed = await say(bea, `bill file ${name}`);
      const n = /Filed bill (\d+)/.exec(filed.text)?.[1] ?? '';
      expect(n, filed.text).not.toBe('');
      await stageStanding(calName, 'capital', 100);
      const seconded = await say(cal, `bill second ${n}`);
      expect(seconded.text, seconded.text).toContain(`Seconded bill ${n}. It is on the floor.`);
      // The holder's first character — a fresh account's Compact one — supports it.
      const held = await say(first, `bill support ${n}`);
      expect(held.text, held.text).toContain(`You support bill ${n}.`);
      // Its other character may not take the Compact over while the position is held …
      const locked = await second.cmd('player compact');
      expect(reasonOf(locked), JSON.stringify(locked.notes)).toBe('compact-vote-open');
      // … and may once it is dropped.
      const dropped = await say(first, `bill drop ${n}`);
      expect(dropped.text, dropped.text).toContain(`You no longer hold a position on bill ${n}.`);
      expectOk(await second.cmd('player compact'));
      record.push(`C-a3 green: bill ${n} — player compact refused (compact-vote-open) while supported; accepted after bill drop`);
    } finally {
      await first.cmd('player compact').catch(() => undefined);
      first.close();
      second.close();
      await stageStanding(calName, 'capital', null).catch(() => undefined);
    }
  }, 240_000);

  /* ───────────── bodies W9 — the bare subcommands, as they answer today ───────────── */

  /**
   * ⭐ The bodies extraction relaxes `election`'s `house` argument (W11,
   * D138): a Compact command that leaves the house out must answer exactly
   * what it answers now — the parser's own reply, pinned here first.
   */
  const ELECTION_SHAPE =
    "That doesn't match any known command shape: election <stand|withdraw|close|keep|drop|vote|attest> [args...].";
  const BARE: ReadonlyArray<readonly [line: string, text: string, reason: string | null]> = [
    ['election close', ELECTION_SHAPE, 'shape-fall-through'],
    ['election stand', ELECTION_SHAPE, 'shape-fall-through'],
    ['election vote', ELECTION_SHAPE, 'shape-fall-through'],
    ['election withdraw', ELECTION_SHAPE, 'shape-fall-through'],
    ['election attest', ELECTION_SHAPE, 'shape-fall-through'],
    ['chamber certify', "That doesn't match any known command shape: chamber <certify|hold|release> [args...].", 'shape-fall-through'],
  ];

  it('C-W9 — the bare election and chamber subcommands answer as they did', async () => {
    const heardNow: string[] = [];
    for (const line of ['election close', 'election stand', 'election vote', 'election withdraw', 'election attest', 'chamber certify']) {
      const answered = await say(bea, line);
      heardNow.push(JSON.stringify([line, answered.text, reasonOf(answered.r)]));
    }
    expect(heardNow).toEqual(BARE.map((b) => JSON.stringify(b)));
    record.push('C-W9 green: the six bare subcommands answer as recorded');
  }, 120_000);
});

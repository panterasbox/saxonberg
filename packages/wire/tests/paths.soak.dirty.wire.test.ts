/**
 * ⭐ **Paths — the soak drive** (the paths requirements' § Soak drive; plan
 * § Test & gate strategy). The soak lane runs it after merge (`pnpm wire:soak
 * paths.soak`, `WIRE_SOAK=1`); `pnpm wire` / `wire:dirty` exclude `*.soak.*`.
 * Never `/build`, a review round or `/finalize`.
 *
 *  S1 · span — an exclusive gig on the guild's members' board, claimed and
 *       left past the claim period (48 game-hours, `contract.claimExpiry…`,
 *       not shortened): the claim lapses and the gig goes back to open under
 *       **the same number** on the same board — the paper at
 *       `<board>/gigs/<n>` reads `open` again, and the board lists `[n]`.
 *       Staged twin: blocking steps 32–33; the arithmetic is ContractLogic's
 *       unit test.
 *  S2 · span — a case's hold ends before a verdict (a realm mute `--for 3d
 *       --propose 7d`, contested, the clock run past the 7 days): the case
 *       lapses at `/compact/court/cases/<n>` and its jury, at `…/jury`, is
 *       closed under it. Staged twin: blocking steps 26–27.
 *  S3 · span — across three nightly resets, nothing created at a player's
 *       home (a subject at `~/diary`) or at the guild's path (two
 *       applications at `/guild/moderators/hires/<n>`) is renumbered or
 *       moved; the next application files ABOVE the last number, never at 1.
 *
 * ⚠ S1 and S2 move the game clock with `advanceWorldClock` (a day per jump
 * under `WIRE_SOAK=1`), as the floor's soak drive does — no window is
 * shortened. ⚠ S3 forces the nightly reset three times (`forceReset` — the
 * reset warden's own enforced run, a game day apart): a run cannot wait
 * three real nights, and a soak world is not armed to reset by itself. It
 * needs a world this run owns (`WIRE_BOOT=1`), and it destroys every
 * account, so it runs LAST.
 *
 * Cast: Pat, the Prime Minister (`offices:`), who admits Alice and Bob to the
 * Moderators' Guild through its ad (the real door — no staging) and appoints
 * Alice a constable; Carol, a stranger. Case numbers and gig numbers are
 * read from what the world says, so a shared world's earlier cases do not
 * matter.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  storedRows,
  advanceWorldClock,
  advanceToHour,
  forceReset,
  fundedAccount,
  isOwnedTestWorld,
  PLAZA,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  "admits two players to the Moderators' Guild through its ad (hires are kept across resets), posts and " +
  'claims a gig on the members\' board, files and contests a court case, makes a subject at a home, moves ' +
  'the game clock by days and forces the nightly reset three times (every account is destroyed)';

declareFile({
  file: 'paths.soak.dirty.wire.test.ts',
  // `saxonberg` ships the guild, its roll, ad, hall and members' board;
  // `compact-law` the court's law and the Constabulary.
  packs: ['platform', 'test-fixtures', 'saxonberg', 'compact-law'],
  dirtyReason: DIRTY_REASON,
});

const GUILD = '/guild/moderators';
const GUILD_HALL = '/world/saxonberg/guild-hall/place/guild-hall';
const MEMBERS_ROOM = '/world/saxonberg/guild-hall/place/members-room';
const MEMBERS_BOARD = '/world/saxonberg/guild-hall/thing/members-board';
const CONSTABULARY = '/compact/executive/organization/constabulary';
const HIRES = `${GUILD}/hires/`;

/** The ad's questions, answered by their words (the blocking drive's). */
const ANSWERS: ReadonlyArray<[RegExp, string]> = [
  [/What would you like to do/, 'the floor'],
  [/moderated anywhere before/, 'never'],
  [/Why do you want to/, 'to help'],
  [/arguing in a public channel/, 'separate them and ask each what happened'],
  [/Anything else we should know/, 'no'],
  [/18 or over/, 'yes'],
  [/Off-platform handles/, ''],
];

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;:!?])/g, '$1')
    .trim();

async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  return { r, text: squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`) };
}

function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (n.kind === 'refused' || n.kind === 'command-rejected' || n.kind === 'controller-rejected' || n.kind === 'validator-failed') {
      return n.reason ?? n.kind ?? null;
    }
  }
  return null;
}

/** The words a prompt asks (its note's `label`). */
function labelOf(prompt: unknown): string {
  const m = /"label":"((?:[^"\\]|\\.)*)"/.exec(JSON.stringify(prompt));
  return m ? (JSON.parse(`"${m[1]!}"`) as string) : '';
}

/** The `prompt-*` note a prompt frame carries. */
function promptNote(prompt: unknown): { kind: string; message?: string } {
  const notes = (prompt as { outcome?: { notes?: Array<{ kind?: string; message?: string }> } }).outcome?.notes ?? [];
  const n = notes.find((x) => x.kind?.startsWith('prompt-'));
  return { kind: n?.kind ?? '', ...(n?.message !== undefined ? { message: n.message } : {}) };
}

/** `job apply` to the guild's ad, every question answered by its words. The application's number. */
async function applyToGuild(s: Session): Promise<number> {
  const ads = await say(s, 'job ads');
  const ad = /(\d+)\.? (?:The )?Moderators' Guild/.exec(ads.text)?.[1];
  expect(ad, ads.text).toBeTruthy();
  await s.drainProse();
  s.clearCaptures();
  const pending = s.cmd(`job apply ${ad!}`);
  for (;;) {
    const next = await Promise.race([s.awaitPrompt(20_000).catch(() => null), pending.then(() => null)]);
    if (next === null) break;
    // A frame closing the last question carries no label: skip it, as the
    // blocking drive's `applyWith` does; a refused answer stops the drive.
    const note = promptNote(next);
    if (note.kind === 'prompt-dismissed') continue;
    if (note.kind === 'prompt-validation-failed') {
      s.cancelPrompt(next.promptId);
      await pending.catch(() => undefined);
      throw new Error(`job apply: an answer was refused — ${note.message ?? '(no message)'} (${labelOf(next)})`);
    }
    const label = labelOf(next);
    const hit = ANSWERS.find(([re]) => re.test(label));
    if (!hit) throw new Error(`the ad asked a question this drive does not know: "${label}"`);
    s.answerPrompt(next.promptId, hit[1]);
  }
  const r = await pending;
  const text = squash(`${await r.said()} ${await s.listen(600).catch(() => '')}`);
  const m = /Your application (\d+) to the Moderators' Guild is filed\./.exec(text);
  expect(m, text).not.toBeNull();
  return Number(m![1]);
}

/** Sign `handle` back in at `at` (a login elsewhere re-homes a character) and wake them. */
async function reopen(s: Session | undefined, handle: string, at: string, opts: { offices?: string[] } = {}): Promise<Session> {
  if (s?.isOpen()) s.close();
  const back = await Session.open(handle, { startLocation: at, ...opts });
  await say(back, 'wake');
  return back;
}

/** One document's row by path, or null. */
function documentAt(path: string): Record<string, unknown> | null {
  return storedRows('documents', { path })[0] ?? null;
}

let pat: Session;
let alice: Session;
let bob: Session;
let carol: Session;
const handles: Record<string, string> = {};

suite('paths — the soak drive', () => {
  beforeAll(async () => {
    for (const who of ['pat', 'alice', 'bob', 'carol']) handles[who] = uniqueHandle(`paths-soak-${who}`);
    // By day: a person is named by sight, and `house appoint` reaches whoever stands in front of you.
    await advanceToHour(12);
    pat = await reopen(undefined, handles.pat!, GUILD_HALL, { offices: ['prime-minister'] });
    alice = await reopen(undefined, handles.alice!, GUILD_HALL);
    bob = await reopen(undefined, handles.bob!, GUILD_HALL);
    carol = await reopen(undefined, handles.carol!, PLAZA);
    for (const s of [pat, alice, bob, carol]) expectOk(await s.cmd('introduce'));
    // Alice and Bob join the guild through its ad; the Prime Minister admits them.
    for (const [who, s] of [['alice', alice], ['bob', bob]] as const) {
      await applyToGuild(s);
      const admitted = await say(pat, `house appoint ${handles[who]} to member at ${GUILD}`);
      expect(admitted.text, admitted.text).toMatch(/is now a member of the Moderators' Guild/);
    }
  }, 900_000);

  afterAll(async () => {
    for (const s of [pat, alice, bob, carol]) if (s?.isOpen()) s.close();
  }, 120_000);

  it('S1 [span] — a claimed gig left past its 48 game-hour claim period reopens under the same number on the same board', async () => {
    await fundedAccount(handles.alice!, 40, 'paths soak S1');
    alice = await reopen(alice, handles.alice!, MEMBERS_ROOM);
    const posted = await say(alice, 'job post watch the members room for 2 hours for 10');
    expectOk(posted.r);
    const n = Number(/Posted gig (\d+) on the members' board/.exec(posted.text)?.[1] ?? NaN);
    expect(Number.isNaN(n), posted.text).toBe(false);
    const PAPER = `${MEMBERS_BOARD}/gigs/${n}`;
    bob = await reopen(bob, handles.bob!, MEMBERS_ROOM);
    expectOk((await say(bob, `job claim ${n}`)).r);
    expect(storedRows('contracts', { boardPath: MEMBERS_BOARD, n })[0]?.state).toBe('claimed');
    // Bob walks away and leaves it: back to the plaza, then off.
    bob = await reopen(bob, handles.bob!, PLAZA);
    bob.close();
    alice = await reopen(alice, handles.alice!, PLAZA);
    alice.close();
    // Not yet: a day in, the claim stands.
    await advanceWorldClock('1 day');
    alice = await reopen(undefined, handles.alice!, MEMBERS_ROOM);
    const early = await say(alice, 'job');
    expect(storedRows('contracts', { boardPath: MEMBERS_BOARD, n })[0]?.state, early.text).toBe('claimed');
    alice = await reopen(alice, handles.alice!, PLAZA);
    alice.close();
    // Past the 48 game-hours: the next touch lapses the claim and reopens the gig.
    await advanceWorldClock('2 days');
    alice = await reopen(undefined, handles.alice!, MEMBERS_ROOM);
    const listed = await say(alice, 'job');
    expect(listed.text, listed.text).toMatch(new RegExp(`\\[${n}\\] watch`));
    const rows = storedRows('contracts', { boardPath: MEMBERS_BOARD, n });
    expect(rows, JSON.stringify(rows).slice(0, 300)).toHaveLength(1);
    expect(rows[0]!.state, JSON.stringify(rows[0]).slice(0, 300)).toBe('open');
    expect(rows[0]!.path).toBe(PAPER);
    const paper = documentAt(PAPER);
    expect(paper, PAPER).not.toBeNull();
    expect(((paper!.data ?? {}) as Record<string, unknown>).state).toBe('open');
    // Nothing else was filed for it: one paper, at its own number.
    const contractId = rows[0]!.contractId;
    expect(storedRows('contracts', { contractId })).toHaveLength(1);
    expect(storedRows('contract_events', { contractId, event: 'lapsed' }).length).toBeGreaterThanOrEqual(1);
  }, 3_600_000);

  it("S2 [span] — a case whose hold ends before a verdict lapses at /compact/court/cases/<n>, and its jury closes under it", async () => {
    // Pat appoints Alice a constable (she is in front of him at the plaza).
    pat = await reopen(pat, handles.pat!, PLAZA, { offices: ['prime-minister'] });
    alice = await reopen(alice, handles.alice!, PLAZA);
    carol = await reopen(carol, handles.carol!, PLAZA);
    const sworn = await say(pat, `house appoint ${handles.alice} to constable at ${CONSTABULARY}`);
    expect(reasonOf(sworn.r), sworn.text).toBeNull();
    const act = await say(alice, `mod mute ${handles.carol} --realm --for 3d --rule 2 --propose 7d`, 1_000);
    expect(reasonOf(act.r), act.text).toBeNull();
    const n = Number(/Asked the court for [^:]+: case (\d+)\./.exec(act.text)?.[1] ?? NaN);
    expect(Number.isNaN(n), act.text).toBe(false);
    const CASE = `/compact/court/cases/${n}`;
    const contested = await say(carol, `court contest ${n} it was a quote, read the line before it`);
    expect(reasonOf(contested.r), contested.text).toBeNull();
    // A jury now stands under the case, open.
    const jury = documentAt(`${CASE}/jury`);
    expect(jury, `${CASE}/jury`).not.toBeNull();
    expect(((jury!.data ?? {}) as Record<string, unknown>).closedAt ?? null).toBeNull();
    for (const s of [pat, alice, carol]) s.close();
    // The hold runs out (7 days) with no verdict. A hold runs on the
    // moderation (wall) clock, not the game clock, so the game jump alone
    // never ends it: move the sanction clock too, as court.dirty step 9 does.
    await advanceWorldClock('8 days');
    carol = await reopen(undefined, handles.carol!, PLAZA);
    const moved = await say(carol, 'testharness sanction-clock 8d');
    expect(moved.text, moved.text).toMatch(/runs 8d ahead/);
    let view: { r: CommandResult; text: string };
    try {
      view = await say(carol, `court case ${n}`);
    } finally {
      await carol.cmd('testharness sanction-clock clear').catch(() => undefined);
    }
    const kase = documentAt(CASE);
    expect(kase, CASE).not.toBeNull();
    expect(((kase!.data ?? {}) as Record<string, unknown>).state, view.text).toBe('lapsed');
    const closed = documentAt(`${CASE}/jury`);
    expect(closed?.path, 'the jury did not move').toBe(`${CASE}/jury`);
    expect(((closed!.data ?? {}) as Record<string, unknown>).closedAt ?? null, JSON.stringify(closed).slice(0, 300)).not.toBeNull();
  }, 3_600_000);

  it("S3 [span] — across three nightly resets nothing at a player's home or the guild's path is renumbered or moved", async () => {
    if (!isOwnedTestWorld()) {
      throw new Error('S3 forces the nightly reset (it destroys every account): it needs a world this run owns (WIRE_BOOT=1)');
    }
    // A subject at Alice's home, and the guild's applications so far.
    alice = await reopen(alice, handles.alice!, PLAZA);
    const home = /You are in (\/home\/[^\s/]+)\/ \(your home\)\./.exec((await say(alice, 'cd $HOME')).text)?.[1];
    expect(home, 'Alice has a home').toBeTruthy();
    expect((await say(alice, 'subject make diary')).text).toContain('~/diary');
    const DIARY = `${home!}/diary`;
    const kept = (): Array<[string, unknown]> =>
      storedRows('documents', { path: { $regex: `^(${DIARY.replace(/[/]/g, '\\/')}$|${HIRES.replace(/[/]/g, '\\/')})` } })
        .map((r) => [String(r.path), r.data] as [string, unknown])
        .sort(([a], [b]) => a.localeCompare(b));
    const before = kept();
    expect(before.map(([p]) => p), JSON.stringify(before).slice(0, 300)).toContain(DIARY);
    const hiresBefore = before.filter(([p]) => p.startsWith(HIRES));
    expect(hiresBefore.length, 'the guild has the two applications S1 filed').toBeGreaterThanOrEqual(2);
    const lastHire = Math.max(...hiresBefore.map(([p]) => Number(p.slice(HIRES.length).split('/')[0])));
    for (const s of [pat, alice, bob, carol]) if (s?.isOpen()) s.close();
    for (let night = 1; night <= 3; night++) {
      await advanceWorldClock('1 day');
      await forceReset();
      // Every row is where it was, with what it held.
      expect(kept(), `after reset ${night}`).toEqual(before);
    }
    // The guild numbers on from the last application, never from 1 again.
    const dave = await reopen(undefined, uniqueHandle('paths-soak-dave'), GUILD_HALL);
    try {
      const next = await applyToGuild(dave);
      expect(next).toBeGreaterThan(lastHire);
      expect(documentAt(`${HIRES}${next}`), `${HIRES}${next}`).not.toBeNull();
    } finally {
      dave.close();
    }
  }, 3_600_000);
});

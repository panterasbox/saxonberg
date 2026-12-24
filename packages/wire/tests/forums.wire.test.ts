/**
 * Forums and chat — the blocking drive (the forums requirements' § The drive,
 * retired at the sweep — `git show e8969598d3:docs/requirements/forums-requirements.md`;
 * what ships is docs/subsystems/forums.md + chat.md). It began as W0's #263 file
 * (`forums-markup`) and grew a suite per wave; W10 renamed it for the
 * feature and mapped every step.
 *
 * ## The drive, step by step
 *
 * | step | what | driven by (suite › test) |
 * |---|---|---|
 * | 1 | typed markup reaches a second player as text: chat, `say`, `dm` (#263) | drive 1 › `chat help`, `say`, `dm` |
 * | 1a | `tell` / `whisper` (Vocal, one hearer) | drive 1 › `1a` |
 * | 1b | a free-form emote | drive 1 › `1b` |
 * | 1c | `broadcast` [staged: the extent] | drive 1 › `1c` |
 * | 2 | `say hi *there* you` → italic, no asterisks (#87) | drive 2 › both tests |
 * | 3 | anyone starts `/forum/<name>`, holds it | W4 › `3` · its Post-mode listing: the walk |
 * | 4 | `subject make ~/subjects/<name>` | W4 › `4` |
 * | 5 | Bo's `forum pin` on Ava's thread → the pen line | W4 › `5` |
 * | 6 | flairs set, picked at post; the row's fields | W4 › `6` |
 * | 7 | `--quote`, an edit leaves the quote, `forum history` | W4 › `7` |
 * | 8 | `[[Votes Act]]` · `@Ava` · a web address in a reply → law ref, mention, web ref | drive 8 › `8`; W2 › `8`; W4 › `B` (thread/post refs) · the CLICK (opens, runs no command): the walk |
 * | 9 | forged `<mention>` / a raw command tag → text | drive 9; W2 › `8` (a typed `<ref>`) |
 * | 10 | the inbox: mention + reply, unread, the toast | W3 › `10` |
 * | 11 | [staged] away: the digest at login, `inbox` lists it | W3 › `11`; W4 › `C` (a forum mention) |
 * | 12 | muted channel, still notified | W3 › `12` |
 * | 13 | `@Re` asks which; `@here` without the seat refused | W3 › `13` (+ a blocked sender files nothing) |
 * | 14 | [staged] a first-hour account's link refused, the text kept | W2 › `14`; W6 › `14` (the composer's refusal + the draft) · the line under the composer: the walk |
 * | 15 | retract → *retracted by its author*; removal with its reason | W4 › `15`; W5 › the seat's `forum remove` (G4: `forum remove`, not `mod delete`) |
 * | 16 | lock refuses a reply (and an edit); move | W4 › `16` |
 * | 17 | chat edit / delete / pin / `chat pins` | W5 › `17` (+ the anonymous line, the reconnect backfill) |
 * | 18 | react to a post; it persists across a reload | W4 › `18` |
 * | 19 | Hot/New/Top; pinned first; unread clears | W4 › `19 (server)` (pinned first) · the sort and the unread mark on screen: the walk (the read mark's server half: drive 23) |
 * | 20 | Chat mode: channel list, stream, composer, members | W8 › the three `20` tests (scope, presence, the composer's sends) · the screen: the walk |
 * | 21 | the document editor; preview = the posted render | W6 › `21 (server)` · the editor: the walk |
 * | 22 | a draft comes back on another login | W6 › `22` |
 * | 23 | [staged] restart: everything reads back | drive 23 › `23` (an owned test world only — it reboots) |
 * | 24 | Govern opens a law's page and the docket; a bill's link + mention | W9b › `drive 24` · the Govern screen: the walk |
 * | 24a | the wiki renders unchanged | drive 24a › `24a` |
 * | AF | the audit fix wave: records kept by their events — an offline follower is told, `@channel` files to an away member, a member list moves on sign-in and sign-out | audit fix wave › its three tests |
 *
 * Every step has a wire test or names the walk for its screen half; none
 * is undriven. The walk is `e2e/tests/forums-walk.spec.ts`.
 *
 * Each step asserts on the bytes a player RECEIVES — the frame body, MML
 * before any client renders it — because #263 was in what crossed the
 * wire, not in how anyone drew it.
 *
 * Repeatable (clean): every actor is this run's own (`uniqueHandle`);
 * every board, channel, bill and poll it makes has this run's tag in its
 * name; the seats it stages MOVE to its own characters and the runner's
 * purge returns them, with what those characters filed; the one shared
 * setting it touches (`/forum`'s readers, P23) is put back in a
 * `finally`. Its subscriptions close with its sessions. Drive 23 reboots
 * the world, which a clean file may do (the-exchange, geography).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  expectOk,
  expectRefused,
  plain,
  restartWorld,
  isOwnedTestWorld,
  PLAZA,
  HALL,
  SERVER_URL,
  raiseAutomodDials,
} from '../src/harness';
import type { CapturedFrame, CommandResult } from '../src/harness';

declareFile({
  file: 'forums.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'wiki-starter'],
});

/** Old enough that the automod's new-account window lets them speak. */
const DAY_S = 86_400;

let ava: Session;
let bo: Session;
let boId = '';

/** A person as MQL names them by identity (`#<stuffId>`). */
async function idOf(s: Session): Promise<string> {
  const me = await s.query('me', { fields: 'ref' });
  return `#${String((me[0] as { stuffId?: unknown } | undefined)?.stuffId ?? '')}`;
}

/**
 * The body of the first frame `s` receives that carries `marker`, raw —
 * the MML as it crossed the wire. Fails the step if none arrives.
 */
async function bodyWith(s: Session, marker: string, ms = 4_000): Promise<string> {
  const end = Date.now() + ms;
  for (;;) {
    const hit = s.allFrames().find((f) => String(f.body ?? '').includes(marker));
    if (hit) return String(hit.body);
    if (Date.now() > end) {
      const seen = s.allFrames().map((f) => `${f.topic}: ${String(f.body ?? '')}`);
      throw new Error(`no frame carrying ${marker}; received:\n${seen.join('\n')}`);
    }
    await new Promise((r) => setTimeout(r, 150));
  }
}

/** `speaker` runs `line`; return what `hearer` received carrying `marker`. */
async function heard(speaker: Session, hearer: Session, line: string, marker: string): Promise<string> {
  await hearer.drainProse();
  hearer.clearCaptures();
  expectOk(await speaker.cmd(line));
  return bodyWith(hearer, marker);
}

/** The transcript's line: the tag shown as typed text, `*you*` italic. */
function expectTagAsTextAndItalic(body: string): void {
  expect(body, body).toContain('&lt;bold&gt;there&lt;/bold&gt;');
  expect(body, body).not.toContain('<bold>');
  expect(body, body).toContain('<em>you</em>');
}

beforeAll(async () => {
  ava = await Session.open(uniqueHandle('w0-ava'), { startLocation: PLAZA, accountAgeS: DAY_S });
  bo = await Session.open(uniqueHandle('w0-bo'), { startLocation: PLAZA, accountAgeS: DAY_S });
  boId = await idOf(bo);
  for (const s of [ava, bo]) await s.cmd('chat join help');
});

afterAll(() => {
  ava?.close();
  bo?.close();
});

suite('drive 1 — typed markup reaches a second player as text (#263)', () => {
  it('chat help — the approved line', async () => {
    const body = await heard(ava, bo, 'chat help hi <bold>there</bold> and *you* w0chat', 'w0chat');
    expectTagAsTextAndItalic(body);
  });

  it('say', async () => {
    const body = await heard(ava, bo, 'say hi <bold>there</bold> and *you* w0say', 'w0say');
    expectTagAsTextAndItalic(body);
  });

  it('dm — and a command link typed mid-line arrives as its label only', async () => {
    const body = await heard(
      ava,
      bo,
      `dm ${boId} hi <bold>there</bold> and *you* [free gold](mudcmd:look) w0dm`,
      'w0dm',
    );
    expectTagAsTextAndItalic(body);
    expect(body, body).toContain('free gold');
    expect(body, body).not.toContain('mudcmd');
    expect(body, body).not.toContain('<link');
  });

  it('1a · whisper (Vocal, one hearer)', async () => {
    const body = await heard(ava, bo, `whisper ${boId} hi <bold>there</bold> and *you* w0whisper`, 'w0whisper');
    expectTagAsTextAndItalic(body);
  });

  it('1b · a free-form emote', async () => {
    const body = await heard(ava, bo, ':waves <bold>x</bold> *hi* w0emote', 'w0emote');
    expect(body, body).toContain('&lt;bold&gt;x&lt;/bold&gt;');
    expect(body, body).not.toContain('<bold>');
    expect(body, body).toContain('<em>hi</em>');
  });

  it('1c · [staged] broadcast — the harness seats the speaker on the extent', async () => {
    const holder = await Session.open(uniqueHandle('w0-cal'), {
      startLocation: PLAZA,
      accountAgeS: DAY_S,
      committees: ['/world/testbed:owner'],
    });
    try {
      const body = await heard(
        holder,
        bo,
        'broadcast --at /world/testbed hi <bold>there</bold> and *you* w0broadcast',
        'w0broadcast',
      );
      expectTagAsTextAndItalic(body);
    } finally {
      holder.close();
    }
  });
});

suite('drive 2 — emphasis typed mid-line renders', () => {
  it('say x **y** z ~~w~~ — strong and strike mid-line', async () => {
    const body = await heard(ava, bo, 'say x **y** z ~~w~~ w0mid', 'w0mid');
    expect(body, body).toContain('<strong>y</strong>');
    expect(body, body).toContain('<strike>w</strike>');
  });

  it('say hi *there* you — italic mid-line, no asterisks (#87)', async () => {
    const body = await heard(ava, bo, 'say hi *there* you w0em', 'w0em');
    expect(body, body).toContain('<em>there</em>');
    expect(body, body).not.toContain('*there*');
  });
});

suite('drive 9 — a forged identity tag and a raw command tag are stored as text', () => {
  it('a typed <mention> and <link> reach the hearer escaped', async () => {
    const body = await heard(
      ava,
      bo,
      `chat help see <mention stuff-id="${boId.slice(1)}">@Bo</mention> and <link href="mudcmd:look">x</link> w0forge`,
      'w0forge',
    );
    expect(body, body).toContain('&lt;mention');
    expect(body, body).toContain('&lt;link');
    expect(body, body).not.toMatch(/<mention stuff-id="[^"]*">@Bo/);
    expect(body, body).not.toContain('href="mudcmd');
  });
});

suite('W2 — references only open (drives 8, 9, 14)', () => {
  it('8 · a bare address reaches the hearer as a web ref; a typed <ref> stays text (9)', async () => {
    const body = await heard(
      ava,
      bo,
      'chat help source https://example.com/x and <ref kind="help" to="x; give all">r</ref> w2web',
      'w2web',
    );
    expect(body, body).toContain('<ref kind="web" to="https://example.com/x">https://example.com/x</ref>');
    expect(body, body).toContain('&lt;ref kind=');
    expect(body, body).not.toContain('<ref kind="help"');
  });

  it('14 · a first-hour account cannot post a link — the line reaches nobody', async () => {
    const cy = await Session.open(uniqueHandle('w2-cy'), { startLocation: PLAZA });
    try {
      expectOk(await cy.cmd('chat join help'));
    // A plain post introduces Cy to the channel's readers (Ava and Bo already posted plainly).
    expectOk(await cy.cmd('chat help hello from cy w3hello'));
      const refused = await cy.cmd('chat help source https://example.com w2newacct');
      expectRefused(refused);
      expect(JSON.stringify(refused.notes)).toContain('automod-new-account-link');
    } finally {
      cy.close();
    }
  });
});

/**
 * The name a session's character goes by — its handle, capitalized (what
 * a channel that forbids anonymity signs its lines with). Not `me`'s
 * display name: that is how the world shows you to YOU.
 */
async function nameOf(s: Session): Promise<string> {
  return s.handle;
}

/** A name opening a line: its first letter capitalized. */
function opening(name: string): string {
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}

/** The first frame `s` receives whose flattened body includes `words`. */
async function frameSaying(s: Session, words: string, ms = 4_000): Promise<CapturedFrame> {
  const end = Date.now() + ms;
  for (;;) {
    const hit = s.allFrames().find((f) => decoded(String(f.body ?? '')).includes(words));
    if (hit) return hit;
    if (Date.now() > end) {
      const seen = s.allFrames().map((f) => `${f.topic}: ${plain(String(f.body ?? ''))}`);
      throw new Error(`no frame saying ${words}; received:\n${seen.join('\n')}`);
    }
    await new Promise((r) => setTimeout(r, 150));
  }
}

/** `s` runs `line`: the result and everything it was told, flattened. */
async function run(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  return { r, text: decoded(`${await r.said()} ${await s.listen(ms).catch(() => '')}`) };
}

/** Flattened, entities read back, whitespace folded. */
function decoded(t: string): string {
  return plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ');
}

/** The refusal reason a result carries. */
function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (n.kind === 'refused' || n.kind === 'controller-rejected' || n.kind === 'validator-failed') return n.reason ?? n.kind ?? null;
  }
  return null;
}

suite('W3 — mentions notify: the inbox, the digest, the toast (drives 10–13)', () => {
  let avaName = '';
  let boName = '';
  let cy: Session;
  let cyName = '';

  beforeAll(async () => {
    cy = await Session.open(uniqueHandle('w3-cy'), { startLocation: PLAZA, accountAgeS: DAY_S });
    expectOk(await cy.cmd('chat join help'));
    // A plain post introduces Cy to the channel's readers (Ava and Bo already posted plainly).
    expectOk(await cy.cmd('chat help hello from cy w3hello'));
    // Joining a channel introduces its members both ways: Ava knows Bo and Cy by name.
    avaName = await nameOf(ava);
    boName = await nameOf(bo);
    cyName = await nameOf(cy);
  });

  afterAll(() => cy?.close());

  it('10 · a mention reaches Ava stamped, with a toast; a reply to her post too; both wait unread', async () => {
    await ava.drainProse();
    ava.clearCaptures();
    expectOk(await bo.cmd(`chat help agreed @${avaName} w3ten`));
    const line = await bodyWith(ava, 'w3ten');
    expect(line, line).toContain(`<mention who="/platform/agent/Avatar/${ava.playerId}">@${avaName}</mention>`);
    const toast = await frameSaying(ava, `${opening(boName)} mentioned you in #help.`);
    expect(toast.topic).toBe('session.inbox');
    expect(toast.tags ?? []).toContain('attention:toast');

    // A reply to her post: a board of her own, open to everyone.
    const board = `w3b${Date.now().toString(36)}`;
    expectOk(await ava.cmd(`subject make ${board}`));
    expectOk(await ava.cmd(`forum on ${board}`));
    expectOk(await ava.cmd(`title readers /home/${ava.playerId}/${board} public`));
    const posted = await run(ava, `forum post ${board} --title "Weekly sittings?" should we w3post`);
    const thread = /#([0-9a-f]{4,24})…/.exec(posted.text)?.[1] ?? '';
    expect(thread, posted.text).not.toBe('');
    ava.clearCaptures();
    const reply = await run(bo, `forum reply ${thread} yes w3reply`);
    expect(reply.r.status, reply.text).toBe('ok');
    const replied = await frameSaying(ava, `${opening(boName)} replied to your post in ${board}.`);
    expect(replied.tags ?? []).toContain('attention:toast');

    const inbox = await run(ava, 'inbox');
    expect(inbox.text, inbox.text).toMatch(/Inbox — \d+ unread/);
    expect(inbox.text, inbox.text).toContain(`1 ● ${opening(boName)} replied to your post in ${board}`);
    expect(inbox.text, inbox.text).toContain(`● ${opening(boName)} mentioned you in #help`);
    expect(inbox.text, inbox.text).toContain('"agreed @');
    expect((await run(ava, 'inbox read 1')).text).toContain('You mark 1 entry read.');
  });

  it('11 · [staged] Ava away: Bo mentions her; she logs in to the digest, and inbox lists it', async () => {
    expect((await run(ava, 'inbox read all')).text).toMatch(/You mark \d+ (entry|entries) read\./);
    const handle = ava.handle;
    ava.close();
    await new Promise((done) => setTimeout(done, 2_500));
    expectOk(await bo.cmd(`chat help while you were out @${avaName} w3away`));
    // Back at the roster, every frame watched from before she enters: the
    // digest is told as she enters, ahead of any command of hers.
    const back = await Session.openAtRoster(handle, { startLocation: PLAZA, accountAgeS: DAY_S });
    const seen: string[] = [];
    back.session.observe((f) => seen.push(decoded(JSON.stringify(f))));
    ava = back.session;
    ava.playerId = back.playerId;
    // `play` is the handoff, walked as the harness walks it (into the world, a look answering).
    await ava.play(back.playerId);
    const end = Date.now() + 6_000;
    while (!seen.some((f) => f.includes('While you were away')) && Date.now() < end) {
      await new Promise((r) => setTimeout(r, 150));
    }
    const digest = seen.find((f) => f.includes('While you were away')) ?? seen.join('\n');
    expect(digest, digest).toContain('While you were away: 1 mention — ');
    expect(digest, digest).toContain('inbox');
    const inbox = await run(ava, 'inbox');
    expect(inbox.text, inbox.text).toContain(`1 ● ${opening(boName)} mentioned you in #help`);
    expect(inbox.text, inbox.text).toContain('Inbox — 1 unread');
  });

  it('12 · Ava mutes #help; Bo mentions her there — still notified', async () => {
    expectOk(await ava.cmd('chat mute help'));
    try {
      await ava.drainProse();
      ava.clearCaptures();
      expectOk(await bo.cmd(`chat help muted or not @${avaName} w3muted`));
      const toast = await frameSaying(ava, `${opening(boName)} mentioned you in #help.`);
      expect(toast.tags ?? []).toContain('attention:toast');
      // The line itself is muted: the mention is what reaches her.
      expect(ava.allFrames().some((f) => String(f.body ?? '').includes('w3muted'))).toBe(false);
    } finally {
      await ava.cmd('chat unmute help');
    }
  });

  it('13 · an @name two people answer to asks which; @here without the seat is refused — and files nothing', async () => {
    // The longest start Bo's and Cy's names share names them both.
    let shared = 0;
    while (shared < Math.min(boName.length, cyName.length) && boName[shared]!.toLowerCase() === cyName[shared]!.toLowerCase()) shared++;
    expect(shared, `${boName} / ${cyName}`).toBeGreaterThan(0);
    const word = boName.slice(0, Math.min(shared, 4)).replace(/[^A-Za-z0-9'-]+$/, '');
    const asked = await run(ava, `chat help @${word} w3which`);
    expectRefused(asked.r);
    expect(reasonOf(asked.r), JSON.stringify(asked.r.notes)).toBe('mention-ambiguous');
    expect(asked.text, asked.text).toContain(`Which ${word}?`);
    expect(asked.text, asked.text).toContain(`@${boName.split(/\s+/)[0]}`);
    expect(asked.text, asked.text).toContain(`@${cyName.split(/\s+/)[0]}`);
    expect(asked.text, asked.text).toMatch(/\. Write @.+ or @/);

    const before = (await run(bo, 'inbox')).text;
    const mass = await run(ava, `chat help @here and @${boName} w3here`);
    expectRefused(mass.r);
    expect(reasonOf(mass.r), JSON.stringify(mass.r.notes)).toBe('mention-mass-not-held');
    expect(mass.text, mass.text).toContain("Only Help's holder and its moderators can use @here.");
    // A mention inside a refused line files nothing.
    expect((await run(bo, 'inbox')).text).toBe(before);
  });

  it('a blocked sender’s mention files nothing', async () => {
    expectOk(await bo.cmd(`contacts block ${cyName}`));
    try {
      const before = (await run(bo, 'inbox')).text;
      expectOk(await cy.cmd(`chat help @${boName} w3blocked`));
      await new Promise((r) => setTimeout(r, 500));
      expect((await run(bo, 'inbox')).text).toBe(before);
    } finally {
      await bo.cmd(`contacts block ${cyName} --lift`).catch(() => undefined);
    }
  });
});

/** The forum source's snapshot records for `scope`, read by `s` through a fresh subscription. */
async function forumRecords(
  s: Session,
  scope: { kind: 'board' | 'thread'; id: string },
): Promise<Array<Record<string, unknown>>> {
  const answer = await s.subscribe('/platform/idea/registry/ForumSubscriptionRegistry', { scope });
  expect(answer.type, JSON.stringify(answer)).toBe('subscription-result');
  const snap = (answer as { snapshot?: { records?: Array<Record<string, unknown>> } }).snapshot;
  return snap?.records ?? [];
}

/** The short entry id a `forum post` / `forum reply` answer names (`#6b29…` — after W4). */
function entryIn(text: string): string {
  const id = /#([0-9a-f]{4,24})…/.exec(text)?.[1] ?? '';
  expect(id, text).not.toBe('');
  return id;
}

suite('W4 — the commons, flair, quote, retract, history, pin, lock, move (drives 3–7, 15, 16, 18, 19)', () => {
  const tag = Date.now().toString(36);
  const board = `tavern${tag}`;
  const other = `cellar${tag}`;
  let thread = '';
  /** The thread's full id — what a subscription scope names (the client always holds full ids). */
  let threadFull = '';
  let reply = '';

  it('3 · anyone starts a board under /forum; they hold it, public, forum and chat lit', async () => {
    const made = await run(ava, `subject make /forum/${board}`);
    expect(made.r.status, made.text).toBe('ok');
    expect(made.text, made.text).toContain(
      `You start /forum/${board}. It is yours; its forum and chat are open to everyone.`,
    );
    expect((await run(ava, `forum read ${board}`)).text).toContain(`No threads in ${board}.`);
    // A second, for the move.
    expect((await run(ava, `subject make /forum/${other}`)).r.status).toBe('ok');
    // A board's own children are its holder's business: no grant below a board.
    const deeper = await run(bo, `subject make /forum/${board}/sub`);
    expectRefused(deeper.r);
    expect(deeper.text, deeper.text).toContain(`You do not hold the pen at /forum/${board}/sub.`);
  });

  it('4 · `subject make ~/subjects/<name>` files under your home', async () => {
    const made = await run(ava, `subject make ~/subjects/notes${tag}`);
    expect(made.r.status, made.text).toBe('ok');
    expect(made.text, made.text).toContain(`You made the subject ~/subjects/notes${tag}. It is private, like your home.`);
  });

  it('6 · flairs: set by the holder, listed, picked at post; a flair the board lacks is refused', async () => {
    expect((await run(ava, `forum flairs ${board}`)).text).toContain(`Flairs in ${board}: none.`);
    expect((await run(ava, `forum flairs ${board} add proposal`)).text).toContain(
      `You add the flair "proposal" to ${board}.`,
    );
    expect((await run(ava, `forum flairs ${board} add news`)).text).toContain(`You add the flair "news" to ${board}.`);
    expect((await run(ava, `forum flairs ${board} remove news`)).text).toContain(
      `You remove the flair "news" from ${board}.`,
    );
    expect((await run(ava, `forum flairs ${board}`)).text).toContain(`Flairs in ${board}: proposal`);
    const notHeld = await run(bo, `forum flairs ${board} add rumor`);
    expectRefused(notHeld.r);
    expect(notHeld.text).toContain(`You do not hold the pen at /forum/${board}.`);

    const wrong = await run(ava, `forum post ${board} "Should the bar open Sundays?" --flair rumor`);
    expectRefused(wrong.r);
    expect(wrong.text, wrong.text).toContain(`${board} has no flair "rumor". Its flairs: proposal.`);

    const posted = await run(ava, `forum post ${board} "Should the bar open Sundays?" --flair proposal`);
    expect(posted.text, posted.text).toMatch(
      /Posted thread 'Should the bar open Sundays\?' \(#[0-9a-f]{4,24}…\) \[proposal\]\./,
    );
    thread = entryIn(posted.text);
    const row = (await forumRecords(bo, { kind: 'board', id: `/forum/${board}` }))[0] ?? {};
    threadFull = String(row.id ?? '');
    // ⭐ A short id is the END of the entry's id (owner, after W5: *"Short from the random end"*).
    expect(threadFull.endsWith(thread), `${threadFull} / ${thread}`).toBe(true);
    expect(row.flair, JSON.stringify(row)).toBe('proposal');
    expect(row.title).toBe('Should the bar open Sundays?');
    expect(row.snippet).toBe('Should the bar open Sundays?');
    expect(row.commentCount).toBe(0);
    expect(typeof row.score).toBe('number');
    expect(String(row.authorName ?? '')).not.toBe('');
    expect(typeof row.createdAt).toBe('number');
  });

  it('5 · Bo pins Ava’s thread — refused with the pen line', async () => {
    const pinned = await run(bo, `forum pin ${thread}`);
    expectRefused(pinned.r);
    expect(pinned.text, pinned.text).toContain(`You do not hold the pen at /forum/${board}.`);
  });

  it('7 · Bo replies with --quote; Ava edits; the quote is unchanged; history shows two versions', async () => {
    const replied = await run(bo, `forum reply ${thread} "Yes — Dave said so." --quote ${thread}`);
    expect(replied.text, replied.text).toMatch(/Replied \(#[0-9a-f]{4,24}…\)\./);
    reply = entryIn(replied.text);
    expectOk(await ava.cmd(`forum edit ${thread} Should the bar open Sundays and Mondays?`));
    const read = await run(bo, `forum read ${board} ${thread}`);
    expect(read.text, read.text).toContain('Should the bar open Sundays and Mondays?');
    // Bo's reply still quotes the version he quoted.
    const replyLine = read.text.slice(read.text.indexOf(reply));
    expect(replyLine, read.text).toContain('Should the bar open Sundays?');
    expect(replyLine, read.text).not.toContain('Mondays');
    expect(replyLine, read.text).toContain('Yes — Dave said so.');

    const history = await run(ava, `forum history ${thread}`);
    expect(history.text, history.text).toContain(`#${thread} — 2 versions`);
    expect(history.text, history.text).toMatch(/v2 \d\d:\d\d \(current\)/);
    expect(history.text, history.text).toMatch(/v1 \d\d:\d\d Should the bar open Sundays\?/);
  });

  it('B · [[thread:…]] and [[post:…]] stamp as references that open `forum read`; `forum read <entry>` opens its thread', async () => {
    const posted = await run(bo, `forum reply ${thread} see [[thread:${thread}]] and [[post:${reply}]] w4refs`);
    const id = entryIn(posted.text);
    const records = await forumRecords(ava, { kind: 'thread', id: threadFull });
    const body = String(records.find((r) => String(r.id).endsWith(id))?.body ?? '');
    expect(body, body).toContain(`<ref kind="thread" to="${threadFull}">Should the bar open Sundays?</ref>`);
    expect(body, body).toMatch(new RegExp(`<ref kind="post" to="[0-9a-f]*${reply}">`));
    const opened = await run(ava, `forum read ${reply}`);
    expect(opened.text, opened.text).toContain(`(#${thread}…)`);
    // A bill the docket does not have stays as typed.
    const bill = await run(bo, `forum reply ${thread} as in [[bill:987654]] w4bill`);
    const billBody = String(
      (await forumRecords(ava, { kind: 'thread', id: threadFull })).find((r) => String(r.id).endsWith(entryIn(bill.text)))?.body ?? '',
    );
    expect(billBody, billBody).toContain('[[bill:987654]]');
  });

  it('15 · retract: the author only, once; remove: the holder, with the reason shown', async () => {
    const notMine = await run(ava, `forum retract ${reply}`);
    expectRefused(notMine.r);
    expect(notMine.text).toContain("That isn't your post.");
    const retracted = await run(bo, `forum retract ${reply}`);
    expect(retracted.text, retracted.text).toContain('You retract your post. It now reads "retracted by its author".');
    const again = await run(bo, `forum retract ${reply}`);
    expectRefused(again.r);
    expect(again.text).toContain('That post is already retracted.');

    const off = entryIn((await run(bo, `forum reply ${thread} buy my wares w4spam`)).text);
    const byBo = await run(bo, `forum remove ${off} off-topic`);
    expectRefused(byBo.r);
    expect(byBo.text).toContain(`You do not hold the pen at /forum/${board}.`);
    const removed = await run(ava, `forum remove ${off} off-topic`);
    expect(removed.text, removed.text).toContain('You remove the post. It now reads "removed by a moderator — off-topic".');

    const read = await run(bo, `forum read ${board} ${thread}`);
    expect(read.text, read.text).toContain('retracted by its author');
    expect(read.text, read.text).toContain('removed by a moderator — off-topic');
    expect(read.text, read.text).not.toContain('Yes — Dave said so.');
    expect(read.text, read.text).not.toContain('buy my wares');
    const records = await forumRecords(bo, { kind: 'thread', id: threadFull });
    const sealed = records.find((r) => String(r.id).endsWith(off)) ?? {};
    expect(sealed.removed, JSON.stringify(sealed)).toBe('off-topic');
    expect(sealed.source).toBeUndefined();
    expect(records.find((r) => String(r.id).endsWith(reply))?.retracted).toBe(true);
  });

  it('16 · lock: no reply, no edit; unlock; move to another board the holder holds', async () => {
    expect((await run(ava, `forum lock ${thread}`)).text).toContain(
      'You lock "Should the bar open Sundays?". No new replies.',
    );
    const replyLocked = await run(bo, `forum reply ${thread} still? w4locked`);
    expectRefused(replyLocked.r);
    expect(replyLocked.text).toContain('That thread is locked — no new replies or edits.');
    const editLocked = await run(ava, `forum edit ${thread} changed`);
    expectRefused(editLocked.r);
    expect(editLocked.text).toContain('That thread is locked — no new replies or edits.');
    expect((await run(bo, `forum read ${board} ${thread}`)).text).toContain('Locked — no new replies.');
    expect((await run(ava, `forum unlock ${thread}`)).text).toContain(
      'You unlock "Should the bar open Sundays?".',
    );

    const toGeneral = await run(ava, `forum move ${thread} general`);
    expectRefused(toGeneral.r);
    expect(toGeneral.text).toContain('You do not hold the pen at /forum/general.');
    const moved = await run(ava, `forum move ${thread} ${other}`);
    expect(moved.text, moved.text).toContain(
      `You move "Should the bar open Sundays?" from ${board} to ${other}.`,
    );
    expect((await run(bo, `forum read ${board}`)).text).toContain(`No threads in ${board}.`);
    expect((await run(bo, `forum read ${other}`)).text).toContain(thread);
  });

  it('18 · a reaction on a post is saved with the full emote, read back on a fresh read of the thread', async () => {
    const reacted = await run(bo, `react smile --post ${thread}`);
    expect(reacted.r.status, reacted.text).toBe('ok');
    expect(reacted.text, reacted.text).toContain(`You react ;smile to #${thread}.`);
    const reader = await Session.open(uniqueHandle('w4-dee'), { startLocation: PLAZA, accountAgeS: DAY_S });
    try {
      const root = (await forumRecords(reader, { kind: 'thread', id: threadFull })).find((r) => String(r.id).endsWith(thread)) ?? {};
      const chips = (root.reactions ?? []) as Array<{ glyph: string; count: number; mine: boolean }>;
      expect(chips, JSON.stringify(root)).toHaveLength(1);
      expect(chips[0]!.count).toBe(1);
      expect(chips[0]!.mine).toBe(false);
      expect(JSON.stringify(root)).not.toContain(bo.playerId);
    } finally {
      reader.close();
    }
    const mine = (await forumRecords(bo, { kind: 'thread', id: threadFull })).find((r) => String(r.id).endsWith(thread)) ?? {};
    expect((mine.reactions as Array<{ mine: boolean }>)[0]!.mine).toBe(true);
    const taken = await run(bo, `react smile --post ${thread} --remove`);
    expect(taken.text, taken.text).toContain(`You take back your ;smile on #${thread}.`);
    const after = (await forumRecords(bo, { kind: 'thread', id: threadFull })).find((r) => String(r.id).endsWith(thread)) ?? {};
    expect(after.reactions, JSON.stringify(after)).toBeUndefined();
  });

  it('E · a short id names its entry — from the random end of its id; the full id too; no such id refuses', async () => {
    expect(thread.length).toBeGreaterThanOrEqual(4);
    expect(threadFull.endsWith(thread)).toBe(true);
    expect((await run(bo, `forum history #${thread}…`)).text).toContain(`#${thread} — `);
    expect((await run(bo, `forum history ${threadFull}`)).text).toContain(`#${thread} — `);
    // Two posts made a moment apart share the START of their ids (an id starts with its time),
    // never their short ids: each names its own entry. (A start two short ids share asks
    // which — the unit test, forums.test.ts, since random ends cannot be made to collide here.)
    const one = entryIn((await run(ava, `forum post ${board} "First of two" w5e1`)).text);
    const two = entryIn((await run(ava, `forum post ${board} "Second of two" w5e2`)).text);
    expect(one).not.toBe(two);
    expect((await run(bo, `forum history ${one}`)).text).toContain(`#${one} — `);
    expect((await run(bo, `forum history ${two}`)).text).toContain(`#${two} — `);
    const none = await run(bo, 'forum history 0000');
    expectRefused(none.r);
    expect(none.text).toContain("No entry '0000'.");
  });

  it('19 (server) · a pinned thread stays first; pin and unpin say so', async () => {
    const second = entryIn((await run(ava, `forum post ${other} "A newer thread" w4newer`)).text);
    const pin = await run(ava, `forum pin ${thread}`);
    expect(pin.text, pin.text).toContain(`You pin "Should the bar open Sundays?" to the top of ${other}.`);
    const rows = await forumRecords(bo, { kind: 'board', id: `/forum/${other}` });
    expect(String(rows[0]?.id).endsWith(thread), JSON.stringify(rows.map((r) => r.id))).toBe(true);
    expect(rows[0]?.pinned).toBe(true);
    expect(rows.find((r) => String(r.id).endsWith(second))?.pinned).toBeUndefined();
    expect((await run(bo, `forum read ${other}`)).text).toContain(`📌 Should the bar open Sundays?`);
    expect((await run(ava, `forum unpin ${thread}`)).text).toContain(
      'You unpin "Should the bar open Sundays?".',
    );
    expect(String((await forumRecords(bo, { kind: 'board', id: `/forum/${other}` }))[0]?.id).endsWith(second)).toBe(true);
  });

  it('P23 · [staged] the /forum holder cannot re-govern a granted board — the pen nor its readers', async () => {
    const pm = await Session.open(uniqueHandle('w4-pm'), {
      startLocation: PLAZA,
      accountAgeS: DAY_S,
      offices: ['prime-minister'],
    });
    try {
      const pin = await run(pm, `forum pin ${thread}`);
      expectRefused(pin.r);
      expect(pin.text).toContain(`You do not hold the pen at /forum/${other}.`);
      expectOk(await pm.cmd('title readers /forum private'));
      // At the read: a third person still reads the granted board.
      expect((await run(bo, `forum read ${other}`)).text).toContain(thread);
    } finally {
      await pm.cmd('title readers /forum public').catch(() => undefined);
      pm.close();
    }
  });

  it('C · [staged] a forum mention of someone away waits in their inbox', async () => {
    const avaName = await nameOf(ava);
    expect((await run(ava, 'inbox read all')).text).toMatch(/You mark \d+ (entry|entries) read\.|Your inbox is empty\./);
    const handle = ava.handle;
    ava.close();
    await new Promise((done) => setTimeout(done, 2_500));
    expectOk(await bo.cmd(`forum post ${board} "for you" @${avaName} have a look w4away`));
    const back = await Session.openAtRoster(handle, { startLocation: PLAZA, accountAgeS: DAY_S });
    ava = back.session;
    ava.playerId = back.playerId;
    await ava.play(back.playerId);
    const inbox = await run(ava, 'inbox');
    expect(inbox.text, inbox.text).toContain(`1 ● ${opening(await nameOf(bo))} mentioned you in ${board}`);
  });
});

/** The gutter number `s`'s screen shows for the first channel line carrying `marker`. */
async function gutterOf(s: Session, marker: string): Promise<number> {
  await bodyWith(s, marker);
  const f = s.framesOf('speech.channel').find((x) => String(x.body ?? '').includes(marker));
  const n = f?.meta?.frameId;
  expect(n, `a gutter number for ${marker}`).toBeTypeOf('number');
  return n as number;
}

/** The `commandId` behind the first channel line `s` received carrying `marker`. */
function commandOf(s: Session, marker: string): string {
  const f = s.framesOf('speech.channel').find((x) => String(x.body ?? '').includes(marker));
  return String((f?.meta as { commandId?: unknown } | undefined)?.commandId ?? '');
}

suite('W5 — chat edit, delete and pins (drive 17); G5; a DM mention; a seat removes a post', () => {
  const tag = Date.now().toString(36);
  const chan = `floor${tag}`;
  let boName = '';
  let avaName = '';

  beforeAll(async () => {
    boName = await nameOf(bo);
    avaName = await nameOf(ava);
    expectOk(await ava.cmd(`subject make /forum/${chan}`));
    for (const s of [ava, bo]) expectOk(await s.cmd(`chat join ${chan}`));
  });

  it('17 · edit → (edited) for both; pin by the holder only, listed; unpin; delete → retracted for both', async () => {
    await bo.drainProse();
    bo.clearCaptures();
    expectOk(await ava.cmd(`chat ${chan} agreed @${boName} w5line`));
    const mine = await gutterOf(ava, 'w5line');
    const boLine = await gutterOf(bo, 'w5line');
    const commandId = commandOf(bo, 'w5line');
    expect(commandId).not.toBe('');

    const edited = await run(ava, `chat edit ${mine} agreed @${boName}, weekly w5edit`);
    expect(edited.r.status, edited.text).toBe('ok');
    expect(edited.text, edited.text).toContain(`[${chan}] You: agreed @${boName}, weekly w5edit (edited)`);
    const told = await bo.awaitEnvelope<{ commandId?: string; body: string }>('line-retracted', (e) => e.commandId === commandId);
    expect(told.body, told.body).toContain('w5edit (edited)');
    expect(told.body, told.body).toContain(`[${chan}]`);

    const notHis = await run(bo, `chat edit ${boLine} hijack`);
    expectRefused(notHis.r);
    expect(notHis.text).toContain("That isn't your line.");

    const byBo = await run(bo, `chat pin ${boLine}`);
    expectRefused(byBo.r);
    expect(byBo.text).toContain(`You do not hold the pen at /forum/${chan}.`);
    bo.clearCaptures();
    expect((await run(ava, `chat pin ${mine}`)).text).toContain(`You pin line ${mine} in ${chan}.`);
    const marked = await bo.awaitEnvelope<{ commandId?: string; body: string }>('line-retracted', (e) => e.commandId === commandId);
    expect(marked.body, marked.body).toContain('<msg pinned="true">');
    const pins = await run(bo, `chat pins ${chan}`);
    expect(pins.text, pins.text).toContain(`Pinned in ${chan}:`);
    expect(pins.text, pins.text).toMatch(new RegExp(`${boLine} +${opening(avaName)}: agreed @${boName}, weekly w5edit · pinned by ${avaName}, 0m`));
    expect((await run(ava, `chat unpin ${mine}`)).text).toContain(`You unpin line ${mine} in ${chan}.`);
    expect((await run(bo, `chat pins ${chan}`)).text).toContain(`Nothing is pinned in ${chan}.`);

    bo.clearCaptures();
    expect((await run(ava, `chat delete ${mine}`)).text).toContain(`You retract your line in ${chan}.`);
    const gone = await bo.awaitEnvelope<{ commandId?: string; body: string }>('line-retracted', (e) => e.commandId === commandId);
    expect(plain(gone.body).trim()).toBe('retracted by its author');
    const again = await run(ava, `chat edit ${mine} back`);
    expectRefused(again.r);
    expect(again.text).toContain(`Line ${mine} is no longer in ${chan}'s history.`);
  });

  it('an anonymous line is editable by its author and nobody else, and no payload names them', async () => {
    await ava.drainProse();
    ava.clearCaptures();
    expectOk(await bo.cmd(`chat ${chan} --anon a quiet word w5anon`));
    const avaSees = await gutterOf(ava, 'w5anon');
    const boSees = await gutterOf(bo, 'w5anon');
    const commandId = commandOf(ava, 'w5anon');
    const refused = await run(ava, `chat edit ${avaSees} unmasked`);
    expectRefused(refused.r);
    expect(refused.text).toContain("That isn't your line.");
    ava.clearCaptures();
    expect((await run(bo, `chat edit ${boSees} a quieter word w5anon2`)).r.status).toBe('ok');
    const told = await ava.awaitEnvelope<Record<string, unknown>>('line-retracted', (e) => e.commandId === commandId);
    const wire = JSON.stringify(told) + JSON.stringify(ava.allFrames());
    expect(String(told.body), String(told.body)).toContain('w5anon2 (edited)');
    expect(wire).not.toContain(bo.playerId);
    expect(wire).not.toContain(boName);
  });

  it('a reconnect’s backfill carries the edited body', async () => {
    await ava.drainProse();
    ava.clearCaptures();
    expectOk(await bo.cmd(`chat ${chan} first draft w5back`));
    const n = await gutterOf(bo, 'w5back');
    const commandId = commandOf(bo, 'w5back');
    await gutterOf(ava, 'w5back');
    expectOk(await bo.cmd(`chat edit ${n} second draft w5back2`));
    await ava.awaitEnvelope<{ commandId?: string }>('line-retracted', (e) => e.commandId === commandId);
    const handle = ava.handle;
    ava.close();
    ava = await Session.open(handle, { startLocation: PLAZA, accountAgeS: DAY_S });
    const back = ava.connectionBackfill().filter((f) => f.commandId === commandId);
    expect(back.length, JSON.stringify(ava.connectionBackfill().slice(-5))).toBeGreaterThan(0);
    for (const f of back) expect(f.body).toContain('second draft w5back2 (edited)');
    expect(ava.connectionBackfill().some((f) => f.body.includes('first draft'))).toBe(false);
  });

  it('G5 · `score @<id>` opens the card of a player online elsewhere', async () => {
    const far = await Session.open(uniqueHandle('w5-far'), { startLocation: HALL, accountAgeS: DAY_S });
    try {
      const card = await run(ava, `score @${far.playerId}`);
      expect(card.r.status, card.text).toBe('ok');
      expect(card.text, card.text).not.toContain('Nobody here or online goes by');
    } finally {
      far.close();
    }
  });

  it('a mention in a DM files a notice: told at once and kept in the inbox', async () => {
    await bo.cmd('inbox read all');
    await bo.drainProse();
    bo.clearCaptures();
    const boId = await idOf(bo);
    expectOk(await ava.cmd(`dm ${boId} look here @${boName} w5dm`));
    const toast = await frameSaying(bo, `${opening(avaName)} mentioned you in a direct message.`);
    expect(toast.tags ?? []).toContain('attention:toast');
    const inbox = await run(bo, 'inbox');
    expect(inbox.text, inbox.text).toContain(`1 ● ${opening(avaName)} mentioned you in a direct message`);
  });

  it('[staged] a seat’s `forum remove` is on the moderation record; the holder’s own is not', async () => {
    const hc = await Session.open(uniqueHandle('w5-hc'), {
      startLocation: PLAZA,
      accountAgeS: DAY_S,
      offices: ['high-constable'],
    });
    try {
      const thread = entryIn((await run(ava, `forum post ${chan} "Weekly?" w5thread`)).text);
      const spam = entryIn((await run(bo, `forum reply ${thread} buy now w5spam`)).text);
      const own = entryIn((await run(bo, `forum reply ${thread} more w5spam2`)).text);
      const removed = await run(hc, `forum remove ${spam} off-topic`);
      expect(removed.text, removed.text).toContain('You remove the post. It now reads "removed by a moderator — off-topic".');
      expect((await run(ava, `forum remove ${own} off-topic`)).r.status).toBe('ok');
      const log = await run(hc, 'conduct log');
      const lines = log.text.split(/(?=#\d+)/).filter((l) => l.includes(`removed a post in ${chan}`));
      expect(lines.length, log.text).toBe(1);
      expect(lines[0], log.text).toContain('the High Constable');
    } finally {
      hc.close();
    }
  });
});

suite('W6 — the composer’s requests: drafts, the preview, the lists, a refusal that keeps the text (drives 14, 21, 22)', () => {
  const tag = Date.now().toString(36);
  const board = `porch${tag}`;
  const law = `sittings-act${tag}`;
  let threadFull = '';

  /** Ava's draft for `place` as `s` reads it — polled, since a draft-write has no answer. */
  async function draftOf(s: Session, place: string, want: (d: unknown) => boolean): Promise<Record<string, unknown> | null> {
    let last: Record<string, unknown> | null = null;
    for (let i = 0; i < 30; i++) {
      const r = await s.composerRequest<{ draft: Record<string, unknown> | null }>('draft-read', { place }, 'draft-result');
      last = r.draft;
      if (want(last)) return last;
      await new Promise((res) => setTimeout(res, 150));
    }
    return last;
  }

  beforeAll(async () => {
    expectOk(await ava.cmd(`subject make /forum/${board}`));
    // A law is a public subject directly under a floor (the Govern screen's rule) — one of Ava's own.
    expectOk(await ava.cmd(`subject make /forum/${board}/floor`));
    expectOk(await ava.cmd(`subject make /forum/${board}/floor/${law}`));
    expectOk(await ava.cmd(`forum on /forum/${board}/floor/${law}`));
  });

  it('22 · a draft kept as Ava types comes back on another login of her account; nobody else reads it; a taken send drops it', async () => {
    const place = `compose:forum reply w6${tag}`;
    ava.writeDraft(place, 'half a **thought** w6draft');
    const again = await Session.open(ava.handle, { cookie: ava.cookie, startLocation: PLAZA });
    try {
      const draft = await draftOf(again, place, (d) => d !== null);
      expect(draft, JSON.stringify(draft)).toMatchObject({ place, body: 'half a **thought** w6draft' });
      // Another account asking for the same place reads its own — none.
      const other = await bo.composerRequest<{ draft: unknown }>('draft-read', { place }, 'draft-result');
      expect(other.draft).toBeNull();
      // A send that was taken drops it (the composer's `draft-write null`).
      again.writeDraft(place, null);
      expect(await draftOf(ava, place, (d) => d === null)).toBeNull();
    } finally {
      again.close();
    }
  });

  it('21 (server) · the lists offer only what the stamp takes; the preview IS the posted render', async () => {
    // `[[` — the law, written as the stamp resolves it alone.
    const refs = await ava.composerRequest<{ references: Array<{ write: string; label: string; words: string }> }>(
      'compose-suggest',
      { kind: 'reference', word: 'sittings' },
      'compose-suggest-result',
    );
    const offered = refs.references.find((r) => r.write === `law:${law}`);
    expect(offered, JSON.stringify(refs)).toMatchObject({ label: law, words: 'the law' });
    // `@` — people Bo can name, each as a pick the stamp accepts; never a stranger.
    const avaName = await nameOf(ava);
    const people = await bo.composerRequest<{ mentions: Array<{ who: string; word: string }> }>(
      'compose-suggest',
      { kind: 'mention', word: avaName.slice(0, 4) },
      'compose-suggest-result',
    );
    expect(people.mentions.map((m) => m.who), JSON.stringify(people)).toContain(`/platform/agent/Avatar/${ava.playerId}`);
    const stranger = await bo.composerRequest<{ mentions: unknown[] }>(
      'compose-suggest',
      { kind: 'mention', word: `zz${tag}` },
      'compose-suggest-result',
    );
    expect(stranger.mentions).toEqual([]);

    const source = `## Plan w6\n\n- weekly\n  - sittings\n\nsee [[law:${law}]]`;
    const preview = await ava.composerRequest<{ body: string | null }>(
      'preview-render',
      { source, policy: 'rich' },
      'preview-result',
    );
    expect(preview.body, JSON.stringify(preview)).toContain('<h2>Plan w6</h2>');
    expect(preview.body).toContain('<list><li>weekly<list><li>sittings</li></list></li></list>');
    expect(preview.body).toContain(`<ref kind="law" to="/forum/${board}/floor/${law}">${law}</ref>`);
    // Nothing was stored: the board is still empty.
    expect((await run(ava, `forum read ${board}`)).text).toContain(`No threads in ${board}.`);

    const posted = await ava.cmdAsComposer(`forum post ${board}`, { body: source });
    expect(posted.status, JSON.stringify(posted)).toBe('ok');
    const row = (await forumRecords(ava, { kind: 'board', id: `/forum/${board}` }))[0] ?? {};
    threadFull = String(row.id ?? '');
    const root = (await forumRecords(ava, { kind: 'thread', id: threadFull })).find((r) => r.id === threadFull) ?? {};
    expect(root.body, JSON.stringify(root)).toBe(preview.body);
  });

  it('a picked mention rides `picks` to the stamp; a pick naming someone the writer cannot name refuses the line', async () => {
    const avaName = await nameOf(ava);
    const word = avaName.split(/\s+/)[0]!;
    const picked = await bo.cmdAsComposer(`forum reply ${threadFull}`, {
      body: `thanks @${word} w6pick`,
      picks: { [word]: `/platform/agent/Avatar/${ava.playerId}` },
    });
    expect(picked.status, JSON.stringify(picked)).toBe('ok');
    const forged = await bo.cmdAsComposer(`forum reply ${threadFull}`, {
      body: `thanks @${word} w6forged`,
      picks: { [word]: '/platform/agent/Avatar/nobody-at-all' },
    });
    expect(forged.status).not.toBe('ok');
    expect(JSON.stringify(forged.notes)).toContain('mention-unknown');
  });

  it('14 · Cy, an account under an hour old, replies with a link: refused with the reason in its line, and the draft stays', async () => {
    const cy = await Session.open(uniqueHandle('w6-cy'), { startLocation: PLAZA });
    try {
      const place = `compose:forum reply ${threadFull}`;
      cy.writeDraft(place, 'source https://example.com');
      expect(await draftOf(cy, place, (d) => d !== null)).not.toBeNull();
      const refused = await cy.cmdAsComposer(`forum reply ${threadFull}`, { body: 'source https://example.com' });
      expect(refused.status, JSON.stringify(refused)).toBe('declined');
      const note = refused.notes.find((n) => n.kind === 'refused') ?? {};
      expect(note.reason).toBe('automod-new-account-link');
      expect(plain(String(note.line ?? ''))).toBe("New accounts can't post links for their first 1 hour.");
      // The server keeps the draft; only a send that was taken drops it.
      expect(await draftOf(cy, place, (d) => d !== null)).toMatchObject({ body: 'source https://example.com' });
      // And the reply did not land.
      const rows = await forumRecords(ava, { kind: 'thread', id: threadFull });
      expect(JSON.stringify(rows)).not.toContain('example.com');
    } finally {
      cy.close();
    }
  });
});

suite('W8 — Chat mode, the server half (drive 20): the channel scope, chatReadAt, presence; the composer sends', () => {
  const tag = Date.now().toString(36);
  const chan = `lounge${tag}`;
  const path = `/forum/${chan}`;
  const FORUM = '/platform/idea/registry/ForumSubscriptionRegistry';
  type Delta = { subscriptionId?: string; changes: Array<{ op: string; key: string; fields?: Record<string, unknown> }> };
  let membersSub = '';

  beforeAll(async () => {
    expectOk(await ava.cmd(`subject make ${path}`));
    for (const s of [ava, bo]) expectOk(await s.cmd(`chat join ${chan}`));
  });

  it('20 · a channel scope lists its members, present ones marked; opening it reads the channel (chatReadAt)', async () => {
    const before = Date.now();
    const answer = await ava.subscribe(FORUM, { scope: { kind: 'channel', id: path } });
    expect(answer.type, JSON.stringify(answer)).toBe('subscription-result');
    membersSub = (answer as { subscriptionId: string }).subscriptionId;
    const records = (answer as { snapshot: { records: Array<{ id: string; name: string; present: boolean }> } }).snapshot.records;
    const ids = records.map((r) => r.id);
    expect(ids, JSON.stringify(records)).toContain(`/platform/agent/Avatar/${ava.playerId}`);
    expect(ids).toContain(`/platform/agent/Avatar/${bo.playerId}`);
    expect(records.every((r) => r.present && r.name !== '')).toBe(true);

    const subjects = await ava.subscribe(FORUM, { scope: { kind: 'subjects', id: '' } });
    const rows = (subjects as { snapshot: { records: Array<{ path: string; chatReadAt?: number }> } }).snapshot.records;
    const row = rows.find((r) => r.path === path);
    expect(row?.chatReadAt, JSON.stringify(row)).toBeGreaterThanOrEqual(before - 1_000);
  });

  it('20 · presence moves the list: a join adds a member, a dropped connection marks them absent', async () => {
    const cy = await Session.open(uniqueHandle('w8-cy'), { startLocation: PLAZA, accountAgeS: DAY_S });
    const cyId = `/platform/agent/Avatar/${cy.playerId}`;
    try {
      expectOk(await cy.cmd(`chat join ${chan}`));
      const added = await ava.awaitEnvelope<Delta>('subscription-delta', (e) =>
        e.subscriptionId === membersSub && e.changes.some((c) => c.key === cyId && c.op === 'add'),
      );
      expect(added.changes.find((c) => c.key === cyId)?.fields).toMatchObject({ present: true });
    } finally {
      cy.close();
    }
    const gone = await ava.awaitEnvelope<Delta>('subscription-delta', (e) =>
      e.subscriptionId === membersSub &&
      e.changes.some((c) => c.key === cyId && (c.op === 'remove' || c.fields?.present === false)),
    );
    expect(gone).toBeTruthy();
  });

  it('⭐ a private channel’s members reach no one who may not read it', async () => {
    const priv = `w8priv${tag}`;
    expectOk(await ava.cmd(`subject make ~/subjects/${priv}`));
    const mine = await ava.subscribe(FORUM, { scope: { kind: 'subjects', id: '' } });
    const at = (mine as { snapshot: { records: Array<{ path: string }> } }).snapshot.records.find((r) => r.path.endsWith(`/${priv}`))?.path ?? '';
    expect(at).not.toBe('');
    expectOk(await ava.cmd(`chat on ${at}`));
    const theirs = await bo.subscribe(FORUM, { scope: { kind: 'channel', id: at } });
    expect(theirs.type, JSON.stringify(theirs)).toBe('subscription-error');
    const own = await ava.subscribe(FORUM, { scope: { kind: 'channel', id: at } });
    expect(own.type, JSON.stringify(own)).toBe('subscription-result');
  });

  it('20 · the composer sends `chat <path>` and `dm <who>` with the message (and a channel’s picks) on fields; an edit too', async () => {
    const avaName = await nameOf(ava);
    const word = avaName.split(/\s+/)[0]!;
    bo.clearCaptures();
    const line = await bo.cmdAsComposer(`chat ${path}`, {
      message: `we should sit weekly @${word} ;wave w8line`,
      picks: { [word]: `/platform/agent/Avatar/${ava.playerId}` },
    });
    expect(line.status, JSON.stringify(line)).toBe('ok');
    const heardLine = await bodyWith(ava, 'w8line');
    expect(heardLine).toContain(`who="/platform/agent/Avatar/${ava.playerId}"`);

    const mine = await gutterOf(bo, 'w8line');
    const edited = await bo.cmdAsComposer(`chat edit ${mine}`, { message: 'we should sit weekly w8edit' });
    expect(edited.status, JSON.stringify(edited)).toBe('ok');

    const dm = await bo.cmdAsComposer(`dm ${await idOf(ava)}`, { message: 'a word in private w8dm' });
    expect(dm.status, JSON.stringify(dm)).toBe('ok');
    expect(await bodyWith(ava, 'w8dm')).toContain('w8dm');

    const empty = await bo.cmdAsComposer(`chat ${path}`, { message: '   ' });
    expect(empty.status).not.toBe('ok');
  });
});

suite('W9 — follow and unfollow; a release written rich (owner, after W7; forums W9)', () => {
  const tag = Date.now().toString(36);
  const board = `hall${tag}`;
  const FORUM = '/platform/idea/registry/ForumSubscriptionRegistry';

  /** `s`'s subject record for `path` on the rail. */
  async function railRecord(s: Session, path: string): Promise<Record<string, unknown> | undefined> {
    const answer = await s.subscribe(FORUM, { scope: { kind: 'subjects', id: '' } });
    expect(answer.type, JSON.stringify(answer)).toBe('subscription-result');
    const records = (answer as { snapshot?: { records?: Array<Record<string, unknown>> } }).snapshot?.records ?? [];
    return records.find((r) => r.path === path);
  }

  it('Bo follows Ava’s board — Home is what he chose — and unfollows it', async () => {
    expectOk(await ava.cmd(`subject make /forum/${board}`));
    // Never chosen: no `followed` (heard by default, not on Home).
    expect((await railRecord(bo, `/forum/${board}`))?.followed).toBeUndefined();
    const followed = await run(bo, `forum follow ${board}`);
    expect(followed.r.status, followed.text).toBe('ok');
    expect(followed.text, followed.text).toContain(`You follow ${board}.`);
    expect((await railRecord(bo, `/forum/${board}`))?.followed).toBe(true);
    const left = await run(bo, `forum unfollow ${board}`);
    expect(left.text, left.text).toContain(`You stop following ${board}.`);
    expect((await railRecord(bo, `/forum/${board}`))?.followed).toBe(false);
  });

  it('[staged] a release carries a heading, a law link and a mention, stamped; a typed command tag is text', async () => {
    const writer = await Session.open(uniqueHandle('w9-pen'), {
      startLocation: PLAZA,
      accountAgeS: DAY_S,
      offices: ['prime-minister'],
    });
    try {
      expectOk(await writer.cmd('house appoint me to communications-director at /compact/executive/organization/prime-minister'));
      // Learning Ava's name the ordinary way: a plain line in a channel they both read introduces her.
      expectOk(await writer.cmd('chat join help'));
      expectOk(await ava.cmd(`chat help hello w9intro${tag}`));
      const avaWord = (await nameOf(ava)).split(/\s+/)[0]!;
      // `--body` is an option (the side-channel cannot fill a flag): `\n` and `\"` are the tokenizer's escapes.
      const body = `## Weekly sittings\\n\\nUnder [[law:votes-act]], @${avaWord} chairs. <link href=\\"mudcmd:quit\\">go</link> w9rel${tag}`;
      const posted = await run(
        writer,
        `press post "Sittings ${tag}" --as /compact/executive/organization/prime-minister --body "${body}"`,
      );
      expect(posted.r.status, posted.text).toBe('ok');
      // Every reader's ticker carries the body as stamped.
      const feed = await bo.subscribe('/platform/idea/source/PressFeedSource');
      expect(feed.type, JSON.stringify(feed)).toBe('subscription-result');
      const snap = (feed as { snapshot?: unknown }).snapshot;
      const rows = (Array.isArray(snap) ? snap : ((snap as { records?: unknown[] } | undefined)?.records ?? [])) as Array<{
        body?: string;
      }>;
      const row = rows.map((r) => String(r.body ?? '')).find((b) => b.includes(`w9rel${tag}`)) ?? '';
      expect(row, row).toContain('<h2>Weekly sittings</h2>');
      // A law link opens the law's board (owner, after W2).
      expect(row, row).toMatch(/<ref kind="law" to="\/compact\/[^"]*\/votes-act">/);
      expect(row, row).toContain(`<mention who="/platform/agent/Avatar/${ava.playerId}"`);
      expect(row, row).not.toContain('<link href="mudcmd:quit');
    } finally {
      writer.close();
    }
  });
});

suite('W9b — embeds (law · help · poll), a private target, and a bill’s links and mentions (owner, after W8/W9)', () => {
  const tag = Date.now().toString(36);
  const board = `square${tag}`;
  let pm: Session;
  let poll = 0;
  let privateLaw = '';

  /** The CMS's read of a document: its JSON body (`s`'s own read rule). */
  async function readDocument(s: Session, path: string): Promise<Record<string, unknown>> {
    const res = await fetch(`${SERVER_URL()}/api/cms/read?backend=document&path=${encodeURIComponent(path)}`, {
      headers: { cookie: s.cookie },
    });
    const read = (await res.json()) as { content?: string; body?: string };
    return JSON.parse(read.content ?? read.body ?? '{}') as Record<string, unknown>;
  }

  /** The CMS's write of a document, naming the version it read. */
  async function writeDocument(s: Session, path: string, data: Record<string, unknown>): Promise<void> {
    const headers = { cookie: s.cookie };
    const { token } = (await (await fetch(`${SERVER_URL()}/api/cms/csrf`, { headers })).json()) as { token: string };
    const { version } = (await (
      await fetch(`${SERVER_URL()}/api/cms/stat?backend=document&path=${encodeURIComponent(path)}`, { headers })
    ).json()) as { version?: string };
    const res = await fetch(`${SERVER_URL()}/api/cms/write`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
      body: JSON.stringify({ backend: 'document', path, body: JSON.stringify(data), version: version ?? 'new' }),
    });
    expect(res.status, `write ${path}: ${await res.clone().text()}`).toBe(200);
  }

  /** Ava posts a thread titled `title` whose body is `body` (the composer's side-channel); its full id. */
  async function postThread(title: string, body: string): Promise<string> {
    const posted = await ava.cmdAsComposer(`forum post ${board} --title "${title}"`, { body });
    expect(posted.status, JSON.stringify(posted)).toBe('ok');
    const row = (await forumRecords(ava, { kind: 'board', id: `/forum/${board}` })).find((r) => r.title === title);
    expect(row, title).toBeDefined();
    return String(row!.id);
  }

  /** The root's body as `s` reads it — rendered for them, as it crossed the wire. */
  async function bodyFor(s: Session, thread: string): Promise<string> {
    const records = await forumRecords(s, { kind: 'thread', id: thread });
    return String(records.find((r) => r.id === thread)?.body ?? '');
  }

  beforeAll(async () => {
    pm = await Session.open(uniqueHandle('w9b-pm'), { startLocation: PLAZA, accountAgeS: DAY_S, offices: ['prime-minister'] });
    expectOk(await ava.cmd(`subject make /forum/${board}`));
    const asked = await run(pm, `poll ask "Which first w9b${tag}?" harbor mill`);
    poll = Number(/Poll (\d+) is open:/.exec(asked.text)?.[1] ?? 0);
    expect(poll, asked.text).toBeGreaterThan(0);
  });

  afterAll(() => pm?.close());

  it('a law’s provision: quoted under the law’s title and its id, for every reader; a typed <law> is text', async () => {
    const thread = await postThread(`Law ${tag}`, `Read this first:\n\n{{law:votes-act/4.2}}\n\n<law path="/compact/law/votes-act" provision="4.1"/> w9blaw`);
    const body = await bodyFor(bo, thread);
    expect(body, body).toMatch(/<blockquote><strong>[^<]*Votes Act 4\.2<\/strong>/);
    expect(body, body).toContain('&lt;law');
    expect(body, body).not.toContain('{{law:');
  });

  it('a help topic: `help chat`’s topic, stamped <help id>, read-only', async () => {
    const thread = await postThread(`Help ${tag}`, `How to talk:\n{{help:chat}}`);
    const body = await bodyFor(bo, thread);
    expect(body, body).toMatch(/<blockquote><strong>[^<]*chat[^<]*<\/strong>/);
    expect(body, body).not.toContain('mudcmd:');
  });

  it('⭐ a poll: the tally to everyone, a vote button per answer to an eligible reader; the button is `poll vote`; once ended, the tally only', async () => {
    const path = `/compact/executive/show/polls/${poll}`;
    const thread = await postThread(`Poll ${tag}`, `Have your say:\n{{poll:${path}}}`);
    const before = await bodyFor(bo, thread);
    expect(before, before).toContain(`Which first w9b${tag}?`);
    expect(before, before).toContain('harbor 0 · mill 0');
    const vote = `poll vote ${poll} 2 --in /compact/executive/show`;
    expect(before, before).toContain(`<link href="mudcmd:${encodeURIComponent(vote)}">mill</link>`);
    // The button's command, sent as the client sends a click.
    const voted = await run(bo, vote);
    expect(voted.r.status, voted.text).toBe('ok');
    expect(await bodyFor(bo, thread)).toContain('harbor 0 · mill 1');
    // Ended: nobody may vote — every reader reads the tally, and no button.
    expectOk(await pm.cmd(`poll end ${poll}`));
    const after = await bodyFor(bo, thread);
    expect(after, after).toContain('harbor 0 · mill 1');
    expect(after, after).not.toContain('mudcmd:');
  });

  it('⭐ a private target: “not available to you” to a reader who may not read it — nothing of it on the wire; its holder reads it', async () => {
    const drafted = await run(ava, `bill draft "Quiet rules ${tag}"`);
    privateLaw = /Drafted (\/home\/\S+\/bills\/[a-z0-9-]+)\./.exec(drafted.text)?.[1] ?? '';
    expect(privateLaw, drafted.text).not.toBe('');
    await writeDocument(ava, privateLaw, {
      title: `Quiet rules ${tag}`,
      instrument: 'directive',
      status: 'draft',
      version: 'v0',
      enactment: { process: 'enacted', body: 'the legislature', when: '' },
      articles: [{ id: '1', title: 'Quiet', provisions: [{ id: '1.1', text: `Whisper only w9bsecret${tag}.` }] }],
    });
    const thread = await postThread(`Private ${tag}`, `Mine:\n{{law:${privateLaw}/1.1}}`);
    const forBo = await bodyFor(bo, thread);
    expect(forBo, forBo).toContain('<em>not available to you</em>');
    expect(forBo, forBo).not.toContain(`w9bsecret${tag}`);
    expect(forBo, forBo).not.toContain(`Quiet rules ${tag}`);
    expect(forBo, forBo).not.toContain(privateLaw);
    const forAva = await bodyFor(ava, thread);
    expect(forAva, forAva).toContain(`Whisper only w9bsecret${tag}.`);
    // ⭐ A PUSH is rendered as its reader, not as the writer whose act woke it:
    // Ava (who may read the law) edits; Bo's open thread hears the edit.
    bo.clearCaptures();
    const edited = await ava.cmdAsComposer(`forum edit ${thread}`, { body: `Mine, again w9bedit${tag}:\n{{law:${privateLaw}/1.1}}` });
    expect(edited.status, JSON.stringify(edited)).toBe('ok');
    type Delta = { changes: Array<{ key: string; fields?: Record<string, unknown> }> };
    const pushed = await bo.awaitEnvelope<Delta>('subscription-delta', (e) =>
      e.changes.some((c) => c.key === thread && String(c.fields?.body ?? '').includes(`w9bedit${tag}`)),
    );
    const heard = JSON.stringify(pushed);
    expect(heard, heard).toContain('not available to you');
    expect(heard, heard).not.toContain(`w9bsecret${tag}`);
  });

  it('⭐ drive 24 — a bill carries a law link and a mention; its read renders them; the diff still compares the lines as written', async () => {
    // Bo speaks plainly where Ava reads, so she can name him.
    expectOk(await bo.cmd(`chat help hello w9bintro${tag}`));
    const boWord = (await nameOf(bo)).split(/\s+/)[0]!;
    const drafted = await run(ava, `bill draft "Sittings ${tag}" --amends votes-act`);
    const path = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./.exec(drafted.text);
    expect(path, drafted.text).not.toBeNull();
    const data = await readDocument(ava, path![1]!);
    const articles = data.articles as Array<{ provisions?: Array<{ id: string; text: string }> }>;
    const provision = articles.flatMap((a) => a.provisions ?? []).find((p) => p.id === '4.2');
    expect(provision, JSON.stringify(data).slice(0, 400)).toBeDefined();
    const was = provision!.text;
    provision!.text = `Under [[law:votes-act]], @${boWord} chairs. **not bold** w9bbill${tag}`;
    await writeDocument(ava, path![1]!, data);
    const filed = await run(ava, `bill file ${path![2]}`);
    const n = /Filed bill (\d+)/.exec(filed.text)?.[1];
    expect(n, filed.text).toBeTruthy();
    // Nobody is told of a mention in a bill (not ruled — as a release's).
    const answer = await bo.subscribe('/platform/idea/source/FloorSource', { scope: 'bill', bill: Number(n) });
    expect(answer.type, JSON.stringify(answer)).toBe('subscription-result');
    const view = (answer as { snapshot?: { bill?: { text: string[]; textMml: string[]; diff: Array<{ op: string; text: string }>; diffMml: string[] } } })
      .snapshot!.bill!;
    const at = view.text.findIndex((l) => l.includes(`w9bbill${tag}`));
    expect(at, JSON.stringify(view.text)).toBeGreaterThanOrEqual(0);
    // The line as written — what the diff compares.
    expect(view.text[at]).toBe(`4.2 Under [[law:votes-act]], @${boWord} chairs. **not bold** w9bbill${tag}`);
    const shown = view.textMml[at]!;
    expect(shown, shown).toMatch(/<ref kind="law" to="\/compact\/[^"]*\/votes-act">/);
    expect(shown, shown).toContain(`<mention who="/platform/agent/Avatar/${bo.playerId}">@${boWord}</mention>`);
    expect(shown, shown).toContain('**not bold**');
    expect(shown, shown).not.toContain('<strong>');
    const removed = view.diff.findIndex((d) => d.op === '-' && d.text.startsWith('4.2 '));
    const added = view.diff.findIndex((d) => d.op === '+' && d.text.includes(`w9bbill${tag}`));
    expect(view.diff[removed]?.text, JSON.stringify(view.diff)).toBe(`4.2 ${was}`.trimEnd());
    expect(view.diffMml[added], JSON.stringify(view.diffMml)).toContain('<mention who=');
    expect(view.diffMml[removed]).not.toContain('<ref');
  });
});

suite('audit fix wave — the records are kept by the events that change them', () => {
  const tag = Date.now().toString(36);
  const FORUM = '/platform/idea/registry/ForumSubscriptionRegistry';
  type Delta = { subscriptionId?: string; changes: Array<{ op: string; key: string; fields?: Record<string, unknown> }> };
  const settle = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

  /** `handle` signs back in (the roster, then `play`), as a returning player does. */
  async function back(handle: string): Promise<Session> {
    const again = await Session.openAtRoster(handle, { startLocation: PLAZA, accountAgeS: DAY_S });
    again.session.playerId = again.playerId;
    await again.session.play(again.playerId);
    return again.session;
  }

  it('⭐ a follower who has SIGNED OUT is told of a reply in a thread on the board they follow — the follower record', async () => {
    const board = `afw${tag}`;
    expectOk(await ava.cmd(`subject make /forum/${board}`));
    let dee = await Session.open(uniqueHandle('afw-dee'), { startLocation: PLAZA, accountAgeS: DAY_S });
    const handle = dee.handle;
    try {
      const followed = await run(dee, `forum follow ${board}`);
      expect(followed.text, followed.text).toContain(`You follow ${board}.`);
      const posted = await run(ava, `forum post ${board} --title "Sittings ${tag}" when shall we sit afwpost`);
      const thread = /#([0-9a-f]{4,24})…/.exec(posted.text)?.[1] ?? '';
      expect(thread, posted.text).not.toBe('');
      // Signed out: the body leaves the world — no loaded body follows the board now.
      dee.close();
      await settle(2_500);
      expectOk(await bo.cmd(`forum reply ${thread} weekly afwreply`));
      dee = await back(handle);
      const inbox = await run(dee, 'inbox');
      expect(inbox.text, inbox.text).toContain(`New reply in "Sittings ${tag}" (followed)`);
    } finally {
      dee.close();
    }
  });

  it('⭐ @channel reaches a member who has signed out — filed to their inbox', async () => {
    const chan = `afwc${tag}`;
    expectOk(await ava.cmd(`subject make /forum/${chan}`));
    let eve = await Session.open(uniqueHandle('afw-eve'), { startLocation: PLAZA, accountAgeS: DAY_S });
    const handle = eve.handle;
    try {
      expectOk(await eve.cmd(`chat join ${chan}`));
      eve.close();
      await settle(2_500);
      expectOk(await ava.cmd(`chat ${chan} @channel the vote opens at noon afwmass`));
      eve = await back(handle);
      const inbox = await run(eve, 'inbox');
      expect(inbox.text, inbox.text).toContain(`mentioned you in #${chan}`);
    } finally {
      eve.close();
    }
  });

  it('⭐ a channel’s member list moves on a sign-in and a sign-out — nobody joins or leaves anything', async () => {
    const chan = `afwm${tag}`;
    expectOk(await ava.cmd(`subject make /forum/${chan}`));
    const answer = await ava.subscribe(FORUM, { scope: { kind: 'channel', id: `/forum/${chan}` } });
    expect(answer.type, JSON.stringify(answer)).toBe('subscription-result');
    const sub = (answer as { subscriptionId: string }).subscriptionId;
    const fay = await Session.open(uniqueHandle('afw-fay'), { startLocation: PLAZA, accountAgeS: DAY_S });
    const fayId = `/platform/agent/Avatar/${fay.playerId}`;
    try {
      const added = await ava.awaitEnvelope<Delta>('subscription-delta', (e) =>
        e.subscriptionId === sub && e.changes.some((c) => c.key === fayId && c.op === 'add'),
      );
      expect(added.changes.find((c) => c.key === fayId)?.fields).toMatchObject({ present: true });
    } finally {
      fay.close();
    }
    const gone = await ava.awaitEnvelope<Delta>('subscription-delta', (e) =>
      e.subscriptionId === sub && e.changes.some((c) => c.key === fayId && c.op === 'remove'),
    );
    expect(gone).toBeTruthy();
  });
});

suite('drive 8 — a reply’s law link, mention and web address, each stamped to open and never to act', () => {
  const tag = Date.now().toString(36);
  const board = `d8${tag}`;

  it('8 · Bo writes [[Votes Act]], @Ava and https://example.com in a reply → a law ref, a mention, a web ref; no command link', async () => {
    // Bo learns Ava's name the ordinary way: a plain line where both read.
    expectOk(await ava.cmd(`chat help hello d8intro${tag}`));
    const avaWord = (await nameOf(ava)).split(/\s+/)[0]!;
    expectOk(await ava.cmd(`subject make /forum/${board}`));
    const thread = entryIn((await run(ava, `forum post ${board} "Weekly sittings ${tag}?"`)).text);
    const threadFull = String((await forumRecords(bo, { kind: 'board', id: `/forum/${board}` }))[0]?.id ?? '');
    expect(threadFull.endsWith(thread), threadFull).toBe(true);
    const replied = await run(bo, `forum reply ${thread} agreed @${avaWord} — see [[Votes Act]] and https://example.com d8reply`);
    expect(replied.r.status, replied.text).toBe('ok');
    const reply = entryIn(replied.text);
    const body = String(
      (await forumRecords(ava, { kind: 'thread', id: threadFull })).find((r) => String(r.id).endsWith(reply))?.body ?? '',
    );
    // A law link opens the law's board (owner, after W2).
    expect(body, body).toMatch(/<ref kind="law" to="\/compact\/[^"]*votes-act">Votes Act<\/ref>/);
    expect(body, body).toContain(`<mention who="/platform/agent/Avatar/${ava.playerId}">@${avaWord}</mention>`);
    expect(body, body).toMatch(/<ref kind="web" to="https:\/\/example\.com\/?">/);
    // A reference only opens: nothing in the body is a command the writer chose.
    expect(body, body).not.toContain('<link');
    expect(body, body).not.toContain('mudcmd:');
  });
});

suite('drive 24a — the wiki renders as it did', () => {
  it('24a · `wiki avatar` — its heading, its table and its compositions render; no tag reaches the reader as text', async () => {
    await ava.drainProse();
    ava.clearCaptures();
    const r = await ava.cmd('wiki avatar');
    expect(r.status).toBe('ok');
    const page = plain(await r.said());
    // The page itself, by its own title line (its prose says *does not exist*, so no not-found pattern is safe).
    expect(page, page).toContain('Avatar (main:avatar');
    expect(page, page).toContain('The three bodies');
    // The MML as it crossed the wire (`said()` is flattened): the frame carrying the page.
    const raw = await bodyWith(ava, 'Composition does not differ');
    expect(raw, raw.slice(0, 2_000)).toContain('<table');
    expect(raw, raw.slice(0, 2_000)).toMatch(/<h[123][ >]/);
    // A component resolves (the wiki's `all` policy) — never escaped into the reader's text.
    expect(raw).not.toContain('&lt;composition');
    expect(raw).not.toContain('<composition');
  });
});

/**
 * Drive 23 — the restart. Everything the drive stages here is read once
 * before and once after a reboot of the world: the board and its flairs,
 * a pinned thread, a locked one, an edit and its history, a saved
 * reaction, a chat pin (the pin keeps its line's text — chat lines
 * themselves are the ring's and are NOT expected back, plan § drive),
 * an inbox entry, a draft and a read mark (`newCount` is present only
 * while Ava's thread mark exists; `chatReadAt` while her channel's does).
 * Last in the file: it reboots the world.
 */
suite('drive 23 — [staged] a restart reads everything back', () => {
  const tag = Date.now().toString(36);
  const board = `keep${tag}`;
  const path = `/forum/${board}`;
  const place = `compose:forum reply keep${tag}`;
  const FORUM = '/platform/idea/registry/ForumSubscriptionRegistry';

  /** Ava's draft for `place`, polled — a draft-write has no answer. */
  async function draftOf(s: Session, want: (d: unknown) => boolean): Promise<Record<string, unknown> | null> {
    let last: Record<string, unknown> | null = null;
    for (let i = 0; i < 30; i++) {
      const r = await s.composerRequest<{ draft: Record<string, unknown> | null }>('draft-read', { place }, 'draft-result');
      last = r.draft;
      if (want(last)) return last;
      await new Promise((res) => setTimeout(res, 150));
    }
    return last;
  }

  /** `s`'s rail record for the board — `chatReadAt` rides it. */
  async function railRecord(s: Session): Promise<Record<string, unknown> | undefined> {
    const answer = await s.subscribe(FORUM, { scope: { kind: 'subjects', id: '' } });
    const records = (answer as { snapshot?: { records?: Array<Record<string, unknown>> } }).snapshot?.records ?? [];
    return records.find((r) => r.path === path);
  }

  it.skipIf(!isOwnedTestWorld())(
    '23 · subjects, flairs, pins (thread and chat), locks, edits and history, inbox, drafts, unread and saved reactions read back',
    async () => {
      // ── staged: everything the restart must keep ──
      // ⭐ A dozen writes by one person in seconds is a flood by automod's shipped
      // dials (burst 5, 12/min). This step measures persistence, not automod (the
      // automod steps do), so the dials are raised while it stages.
      // Its own two people: an earlier step's flood hold or acquaintance must not decide this one.
      ava.close();
      bo.close();
      ava = await Session.open(uniqueHandle('d23-ava'), { startLocation: PLAZA, accountAgeS: DAY_S });
      bo = await Session.open(uniqueHandle('d23-bo'), { startLocation: PLAZA, accountAgeS: DAY_S });
      const restoreAutomod = await raiseAutomodDials();
      const avaName = await nameOf(ava);
      const boName = await nameOf(bo);
      expectOk(await ava.cmd(`subject make ${path}`));
      for (const s of [ava, bo]) expectOk(await s.cmd(`chat join ${board}`));
      // Bo learns Ava's name the ordinary way — a plain line in a channel they both read — so
      // the step stands on its own, not on an earlier step having introduced them.
      expectOk(await ava.cmd(`chat ${board} hello d23intro${tag}`));
      expectOk(await ava.cmd(`forum flairs ${board} add proposal`));
      const thread = entryIn((await run(ava, `forum post ${board} "Kept ${tag}" --flair proposal`)).text);
      const closed = entryIn((await run(ava, `forum post ${board} "Closed ${tag}"`)).text);
      const rows = await forumRecords(bo, { kind: 'board', id: path });
      const threadFull = String(rows.find((r) => String(r.id).endsWith(thread))?.id ?? '');
      expect(threadFull, JSON.stringify(rows)).not.toBe('');
      expectOk(await ava.cmd(`forum edit ${thread} Kept and edited ${tag}`));
      expectOk(await ava.cmd(`forum lock ${closed}`));
      expectOk(await ava.cmd(`forum pin ${thread}`));
      expectOk(await bo.cmd(`react smile --post ${thread}`));

      // The read mark: Ava opens the thread (a thread scope marks it at open), then
      // leaves it — paused, as the client says when the card goes off screen — and
      // Bo replies twice, one of them naming her (the inbox entry).
      const opened = await ava.subscribe(FORUM, { scope: { kind: 'thread', id: threadFull } });
      expect(opened.type, JSON.stringify(opened)).toBe('subscription-result');
      ava.pauseSubscription((opened as { subscriptionId: string }).subscriptionId);
      await new Promise((r) => setTimeout(r, 500));
      expectOk(await bo.cmd(`forum reply ${thread} one more d23reply`));
      expectOk(await bo.cmd(`forum reply ${thread} for you @${avaName.split(/\s+/)[0]!} d23mention`));

      // A chat line Ava pins in her own channel; her channel read mark.
      expectOk(await ava.cmd(`chat ${board} we sit weekly d23pin`));
      const line = await gutterOf(ava, 'd23pin');
      expectOk(await ava.cmd(`chat pin ${line}`));
      const channel = await ava.subscribe(FORUM, { scope: { kind: 'channel', id: path } });
      expect(channel.type, JSON.stringify(channel)).toBe('subscription-result');

      // A draft, kept as she types.
      ava.writeDraft(place, 'half a **thought** d23draft');
      expect(await draftOf(ava, (d) => d !== null)).toMatchObject({ body: 'half a **thought** d23draft' });

      // ── the reads, before ──
      const before = {
        flairs: (await run(ava, `forum flairs ${board}`)).text,
        history: (await run(bo, `forum history ${thread}`)).text,
        pins: (await run(bo, `chat pins ${board}`)).text,
        inbox: (await run(ava, 'inbox')).text,
      };
      expect(before.flairs).toContain(`Flairs in ${board}: proposal`);
      expect(before.history).toContain(`#${thread} — 2 versions`);
      expect(before.pins, before.pins).toContain(`Pinned in ${board}:`);
      expect(before.pins, before.pins).toContain('we sit weekly d23pin');
      expect(before.inbox, before.inbox).toContain(`${opening(boName)} mentioned you in ${board}`);
      const boardBefore = await forumRecords(ava, { kind: 'board', id: path });
      const rootBefore = boardBefore.find((r) => String(r.id).endsWith(thread)) ?? {};
      expect(rootBefore.pinned, JSON.stringify(rootBefore)).toBe(true);
      expect(rootBefore.newCount, JSON.stringify(rootBefore)).toBe(2);
      const chatReadAt = (await railRecord(ava))?.chatReadAt;
      expect(chatReadAt, 'a channel read mark before the restart').toBeTypeOf('number');
      await restoreAutomod();

      // ── the restart ──
      const avaHandle = ava.handle;
      const boHandle = bo.handle;
      ava.close();
      bo.close();
      const stop = await restartWorld();
      expect(stop?.killed ?? false, 'the world saved before it stopped').toBe(false);
      ava = await Session.open(avaHandle, { startLocation: PLAZA, accountAgeS: DAY_S });
      bo = await Session.open(boHandle, { startLocation: PLAZA, accountAgeS: DAY_S });

      // ── the reads, after ──
      expect((await run(ava, `forum flairs ${board}`)).text).toContain(`Flairs in ${board}: proposal`);
      const history = (await run(bo, `forum history ${thread}`)).text;
      expect(history, history).toContain(`#${thread} — 2 versions`);
      expect(history, history).toMatch(/v1 \d\d:\d\d Kept /);
      const boardAfter = await forumRecords(ava, { kind: 'board', id: path });
      const root = boardAfter.find((r) => String(r.id).endsWith(thread)) ?? {};
      expect(String(boardAfter[0]?.id).endsWith(thread), JSON.stringify(boardAfter.map((r) => r.id))).toBe(true);
      expect(root.pinned, JSON.stringify(root)).toBe(true);
      expect(root.flair).toBe('proposal');
      // ⭐ Unread: a thread never opened carries no `newCount` — so its presence is
      // Ava's mark, outliving the restart (closing her session may have moved it on).
      expect(root.newCount, JSON.stringify(root)).toBeTypeOf('number');
      const chips = (root.reactions ?? []) as Array<{ glyph: string; count: number }>;
      expect(chips, JSON.stringify(root)).toHaveLength(1);
      expect(chips[0]!.count).toBe(1);
      const locked = await run(bo, `forum reply ${closed} still? d23locked`);
      expectRefused(locked.r);
      expect(locked.text).toContain('That thread is locked — no new replies or edits.');
      const pins = (await run(bo, `chat pins ${board}`)).text;
      expect(pins, pins).toContain(`Pinned in ${board}:`);
      expect(pins, pins).toContain('we sit weekly d23pin');
      const inbox = (await run(ava, 'inbox')).text;
      expect(inbox, inbox).toContain(`${opening(boName)} mentioned you in ${board}`);
      expect(inbox, inbox).toMatch(/Inbox — \d+ unread/);
      expect(await draftOf(ava, (d) => d !== null)).toMatchObject({ place, body: 'half a **thought** d23draft' });
      const readAfter = (await railRecord(ava))?.chatReadAt;
      expect(readAfter, 'the channel read mark after the restart').toBeTypeOf('number');
      expect(readAfter as number).toBeGreaterThanOrEqual(chatReadAt as number);
    },
    2_400_000, // a reboot of the whole world (the-exchange: ~20 min on this machine)
  );
});

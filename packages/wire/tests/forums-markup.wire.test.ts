/**
 * Forums W0 — #263: **no player-typed markup reaches another player's
 * screen as markup**, on any speech surface (forums requirements, drive
 * steps 1, 2 and 9; the plan's consumer census, consumers 1–5).
 *
 * The defect: the chat dialect of the markdown parser copied every
 * second word of a line verbatim, so a `<bold>` typed after a space
 * reached the hearer as a tag, and emphasis typed mid-line never
 * rendered. The fix parses a word after a space exactly like a word at
 * the start of a line, and strips a typed `mud*:` link to its label (a
 * click never runs a command a player typed).
 *
 * Each step asserts on the bytes the SECOND player receives — the frame
 * body, MML before any client renders it — because the failure was in
 * what crossed the wire, not in how anyone drew it.
 *
 * Repeatable: speech writes nothing the world keeps, and every actor is
 * this run's own.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle, expectOk, expectRefused, plain, PLAZA } from '../src/harness';
import type { CapturedFrame, CommandResult } from '../src/harness';

declareFile({
  file: 'forums-markup.wire.test.ts',
  packs: ['platform', 'test-fixtures'],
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
    const thread = /#([0-9a-f]{24})/.exec(posted.text)?.[1] ?? '';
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

/** The entry id a `forum post` / `forum reply` answer names. */
function entryIn(text: string): string {
  const id = /#([0-9a-f]{24})/.exec(text)?.[1] ?? '';
  expect(id, text).not.toBe('');
  return id;
}

suite('W4 — the commons, flair, quote, retract, history, pin, lock, move (drives 3–7, 15, 16, 18, 19)', () => {
  const tag = Date.now().toString(36);
  const board = `tavern${tag}`;
  const other = `cellar${tag}`;
  let thread = '';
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
      /Posted thread 'Should the bar open Sundays\?' \(#[0-9a-f]{24}\) \[proposal\]\./,
    );
    thread = entryIn(posted.text);
    const row = (await forumRecords(bo, { kind: 'board', id: `/forum/${board}` }))[0] ?? {};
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
    expect(replied.text, replied.text).toMatch(/Replied \(#[0-9a-f]{24}\)\./);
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
    const records = await forumRecords(ava, { kind: 'thread', id: thread });
    const body = String(records.find((r) => r.id === id)?.body ?? '');
    expect(body, body).toContain(`<ref kind="thread" to="${thread}">Should the bar open Sundays?</ref>`);
    expect(body, body).toContain(`<ref kind="post" to="${reply}">`);
    const opened = await run(ava, `forum read ${reply}`);
    expect(opened.text, opened.text).toContain(`(#${thread})`);
    // A bill the docket does not have stays as typed.
    const bill = await run(bo, `forum reply ${thread} as in [[bill:987654]] w4bill`);
    const billBody = String(
      (await forumRecords(ava, { kind: 'thread', id: thread })).find((r) => r.id === entryIn(bill.text))?.body ?? '',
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
    const records = await forumRecords(bo, { kind: 'thread', id: thread });
    const sealed = records.find((r) => r.id === off) ?? {};
    expect(sealed.removed, JSON.stringify(sealed)).toBe('off-topic');
    expect(sealed.source).toBeUndefined();
    expect(records.find((r) => r.id === reply)?.retracted).toBe(true);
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
    expectOk(await bo.cmd(`react smile --post ${thread}`));
    const reader = await Session.open(uniqueHandle('w4-dee'), { startLocation: PLAZA, accountAgeS: DAY_S });
    try {
      const root = (await forumRecords(reader, { kind: 'thread', id: thread })).find((r) => r.id === thread) ?? {};
      const chips = (root.reactions ?? []) as Array<{ glyph: string; count: number; mine: boolean }>;
      expect(chips, JSON.stringify(root)).toHaveLength(1);
      expect(chips[0]!.count).toBe(1);
      expect(chips[0]!.mine).toBe(false);
      expect(JSON.stringify(root)).not.toContain(bo.playerId);
    } finally {
      reader.close();
    }
    const mine = (await forumRecords(bo, { kind: 'thread', id: thread })).find((r) => r.id === thread) ?? {};
    expect((mine.reactions as Array<{ mine: boolean }>)[0]!.mine).toBe(true);
    expectOk(await bo.cmd(`react smile --post ${thread} --remove`));
    const after = (await forumRecords(bo, { kind: 'thread', id: thread })).find((r) => r.id === thread) ?? {};
    expect(after.reactions, JSON.stringify(after)).toBeUndefined();
  });

  it('19 (server) · a pinned thread stays first; pin and unpin say so', async () => {
    const second = entryIn((await run(ava, `forum post ${other} "A newer thread" w4newer`)).text);
    const pin = await run(ava, `forum pin ${thread}`);
    expect(pin.text, pin.text).toContain(`You pin "Should the bar open Sundays?" to the top of ${other}.`);
    const rows = await forumRecords(bo, { kind: 'board', id: `/forum/${other}` });
    expect(rows[0]?.id, JSON.stringify(rows.map((r) => r.id))).toBe(thread);
    expect(rows[0]?.pinned).toBe(true);
    expect(rows.find((r) => r.id === second)?.pinned).toBeUndefined();
    expect((await run(bo, `forum read ${other}`)).text).toContain(`📌 Should the bar open Sundays?`);
    expect((await run(ava, `forum unpin ${thread}`)).text).toContain(
      'You unpin "Should the bar open Sundays?".',
    );
    expect((await forumRecords(bo, { kind: 'board', id: `/forum/${other}` }))[0]?.id).toBe(second);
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

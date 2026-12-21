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

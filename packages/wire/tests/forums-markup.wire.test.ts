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
import { Session, declareFile, uniqueHandle, expectOk, expectRefused, PLAZA } from '../src/harness';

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
      const refused = await cy.cmd('chat help source https://example.com w2newacct');
      expectRefused(refused);
      expect(JSON.stringify(refused.notes)).toContain('automod-new-account-link');
    } finally {
      cy.close();
    }
  });
});

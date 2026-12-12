import { test, expect, request } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { mintSession, enterWorld, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ The privacy-holes walk — what a person SEES of the facts the wire
 * drive (`packages/wire/tests/privacy-holes.dirty.wire.test.ts`) proves, in
 * the real client, typed by a real Chromium:
 *
 *   1  B tries A's home: `ls` and `cat` are refused with the documents line,
 *      while A reads A's own Arrival Note
 *   2  A shows a folder of A's own home: `title readers` reads private, the
 *      papers folder set public — B reads the note — and back with
 *      `--inherit`, B refused again
 *   3  `privacy` lists what others see; A sets one kind (renown private) and
 *      B's card of A loses the renown band it showed a moment before
 *   4  K, a constable, opens A's home with a cause (`mod inspect`): the entry
 *      on K's screen, the notice with the contest line on A's, and K reads
 *      the note; then lifted
 *
 * Walked 2026-12-06 at code-complete, beside the blocking drive: four
 * stations of four green (the plan's § Drive record).
 *
 * Every wait is a polled transcript — no fixed pause.
 *
 * Run: a test-world server and vite pointed at it (the moderation walk's
 * recipe):
 *
 *   AUTH_MODE=test SAXONBERG_TEST_WORLD=1 … server on the worktree's port (a
 *   kept wire world serves: WIRE_KEEP_WORLD=1)
 *   VITE_SERVER_URL=http://localhost:<port> VITE_WS_URL=ws://localhost:<port> vite --port 5173
 *   E2E_SERVER_URL=http://localhost:<port> E2E_CLIENT_URL=http://localhost:5173 \
 *     pnpm --filter @saxonberg/e2e exec playwright test privacy-holes-walk
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const PLAZA = '/world/testbed/place/plaza';
/** The guild a constable is admitted to before the Constabulary appoints them. */
const GUILD = '/world/saxonberg/guild-hall/idea/the-moderators-guild';
const CONSTABULARY = '/compact/constabulary';
const tag = Date.now().toString(36);

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** POST a test route (the test world's staging seams). */
async function route(path: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
  const ctx = await request.newContext({ baseURL: SERVER_URL, timeout: 120_000 });
  try {
    const res = await ctx.post(path, { data });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    expect(res.ok(), `${path}: ${JSON.stringify(body)}`).toBe(true);
    return body;
  } finally {
    await ctx.dispose();
  }
}

async function enterAs(browser: Browser, handle: string) {
  const { state } = await mintSession({ handle, withCharacter: true, startLocation: PLAZA });
  const { context, page } = await enterWorld(browser, state, {});
  return { page, close: () => context.close() };
}

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Run `cmd`, wait for a reply matching `reply`; return what it added. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 30_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  await expect.poll(async () => (await transcript(page)).slice(before.length), { timeout }).toMatch(reply);
  return (await transcript(page)).slice(before.length);
}

/** Wait until the whole transcript matches `re` (a line someone else's act sent). */
async function waitFor(page: Page, re: RegExp, timeout = 30_000): Promise<RegExpExecArray> {
  await expect.poll(() => transcript(page), { timeout }).toMatch(re);
  return re.exec(await transcript(page))!;
}

test.describe('privacy holes — the walk', () => {
  test.setTimeout(480_000);

  test('another\'s home refused; a folder of one\'s own opened and closed; privacy listed and set; a constable\'s inspection and the member\'s notice', async ({ browser }) => {
    const aHandle = uniqueHandle('pw-a');
    const kHandle = uniqueHandle('pw-k');
    const founder = await enterAs(browser, 'founder');
    const a = await enterAs(browser, aHandle);
    const b = await enterAs(browser, uniqueHandle('pw-b'));
    const k = await enterAs(browser, kHandle);
    let entry = 0;
    try {
      for (const p of [a.page, b.page, k.page]) await runCommand(p, 'introduce');
      // A arrives as a newcomer does: the Arrival Note filed in A's home papers.
      const arrived = await route('/auth/test-arrive', { handle: aHandle });
      const note = String(arrived.paperPath ?? '');
      expect(note, JSON.stringify(arrived)).toMatch(/^\/home\/[^/]+\/papers\/arrival-note$/);
      const home = note.replace(/\/papers\/arrival-note$/, '');
      const refusal = (path: string): RegExp => new RegExp(escape(`You hold no title over ${path}, and it is not public.`));

      // 1 — A reads A's own; B is refused inside A's home, by both verbs.
      await sayAwaiting(a.page, `cat ${note}`, /An Arrival Note/);
      await sayAwaiting(b.page, `ls ${home}`, refusal(home));
      const refused = await sayAwaiting(b.page, `cat ${note}`, refusal(note));
      expect(refused, '⛔ not a word of the paper').not.toMatch(/An Arrival Note/);

      // 2 — a folder of A's own home, opened and closed again.
      await sayAwaiting(a.page, `title readers ${home}`, new RegExp(escape(`Readers of ${home}: private — you (the default for a home).`)));
      await sayAwaiting(a.page, `title readers ${home}/papers public`, new RegExp(escape(`${home}/papers and everything in it can now be read by anyone.`)));
      await sayAwaiting(b.page, `cat ${note}`, /An Arrival Note/);
      await sayAwaiting(a.page, `title readers ${home}/papers --inherit`, new RegExp(escape(`${home}/papers now follows ${home}: private.`)));
      await sayAwaiting(b.page, `cat ${note}`, refusal(note));

      // 3 — `privacy`, one kind set, and B's card of A before and after.
      const listed = await sayAwaiting(a.page, 'privacy', /What others can see about you:/);
      expect(listed).toMatch(/renown\s+public/);
      expect(listed).toMatch(/history\s+private/);
      // The footer renders its placeholders as text, not swallowed as markup (plan D86).
      expect(listed).toContain('Set one with: privacy <kind> <public|contacts|private|list:<name>>');
      await sayAwaiting(b.page, `score ${aHandle}`, /renown: \w+/);
      await sayAwaiting(a.page, 'privacy renown private', /Your renown can now be seen only by you\./);
      const after = await sayAwaiting(b.page, `score ${aHandle}`, /human|female|they/i);
      expect(after, '⛔ the renown band is gone from B\'s card').not.toMatch(/renown:/);

      // 4 — a constable opens A's home with a cause; A is told; K reads; lifted.
      await runCommand(founder.page, `house appoint ${kHandle} to member at ${GUILD}`);
      await waitFor(founder.page, /is now a member of the Moderators' Guild/i);
      await runCommand(founder.page, `house appoint ${kHandle} to constable at ${CONSTABULARY}`);
      await waitFor(founder.page, /is now constable at the Constabulary\./i);
      // K acts once K has been told — the seat is K's when K's own line says so.
      await waitFor(k.page, /You've been appointed constable at the Constabulary/i);
      await sayAwaiting(k.page, `cat ${note}`, refusal(note));
      const cause = `reported: a page of threats filed in their home (${tag})`;
      const opened = await sayAwaiting(
        k.page,
        `mod inspect ${aHandle} "${cause}"`,
        new RegExp(`Opened ${escape(aHandle)}'s home to the Constabulary for 1 day: "${escape(cause)}"\\. Entry (\\d+)\\.`, 'i'),
      );
      entry = Number(/Entry (\d+)\./.exec(opened)?.[1] ?? 0);
      expect(entry).toBeGreaterThan(0);
      await waitFor(a.page, new RegExp(`The Constabulary has opened your home to inspect it, until [^,]+, because: "${escape(cause)}"\\. Entry ${entry}\\.`));
      await expect(a.page.getByText(new RegExp(`court contest --entry ${entry}`)).last()).toBeVisible();
      await sayAwaiting(k.page, `cat ${note}`, /An Arrival Note/);
      await sayAwaiting(k.page, `mod inspect --entry ${entry} --lift`, new RegExp(`Entry ${entry} is changed\\.`));
      entry = 0;
      await sayAwaiting(k.page, `cat ${note}`, refusal(note));
    } finally {
      if (entry > 0) await runCommand(k.page, `mod inspect --entry ${entry} --lift`).catch(() => undefined);
      await Promise.all([founder, a, b, k].map((x) => x.close()));
    }
  });
});

import { test, expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { mintSession, enterWorld, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ The court walk — what a player and a viewer SEE of the facts the wire
 * drive (`packages/wire/tests/court.dirty.wire.test.ts`) proves: a real
 * Chromium on the real client, and Rodney (the overlay) on a real feed.
 *
 *   1  Iffy, a constable, mutes Bea in Help and asks the court for 30 days
 *      (`--propose`): the hold's entry and *case N* on Iffy's screen
 *   2  Bea is told on her screen; she contests with a statement and reads
 *      the case — *Contested*, her statement on the record, the advisory
 *      jury's poll open with its tallies hidden
 *   3  Cal votes on the jury's poll
 *   4  Rodney, pinned to Court Day: Bea by handle, rule 1, her statement,
 *      *jury: open*; pinned to the poll row: the question, *hidden until
 *      close* and *vote in game: poll vote P <#>* — words only Rodney renders
 *   5  the founder (the jury pool) varies case N to 7 days on their screen;
 *      Bea is told; Rodney's crawl carries `COURT · case N · <Bea> · mute in
 *      … varied to 7 days`
 *
 * Every wait is on a `data-testid` hook or a polled transcript — no fixed
 * pause.
 *
 * Run: a test-world server and vite pointed at it (the moderation walk's
 * recipe), and — for steps 4 and 5's overlay half — Rodney's own vite
 * server behind `RODNEY_URL`, started with `VITE_SAXONBERG_WS` at the same
 * server and `VITE_BROADCAST_TOKEN` set to a token the **founder** issued
 * (`rodney token` in game, as the founder — the walk never issues one, which
 * would replace it). Without `RODNEY_URL` the client half runs and the
 * overlay half is skipped, said in the report.
 *
 *   AUTH_MODE=test SAXONBERG_TEST_WORLD=1 … server on :2019
 *   VITE_SERVER_URL=http://localhost:2019 VITE_WS_URL=ws://localhost:2019 vite --port 5173 (the server allows only that origin)
 *   VITE_SAXONBERG_WS=ws://localhost:2019 VITE_BROADCAST_TOKEN=<founder's> pnpm -C packages/rodney dev
 *   E2E_SERVER_URL=http://localhost:2019 E2E_CLIENT_URL=http://localhost:5173 RODNEY_URL=http://localhost:<rodney> \
 *     pnpm --filter @saxonberg/e2e exec playwright test court-walk
 */

const PLAZA = '/world/testbed/place/plaza';
/** The guild a constable is admitted to before the Constabulary appoints them (hiring W4). */
const GUILD = '/world/saxonberg/guild-hall/idea/the-moderators-guild';
const CONSTABULARY = '/compact/constabulary';
const tag = Date.now().toString(36);

/** The founder's account aged to the harness's limit: the jury is account tenure, the oldest at first (archive D14). */
const JUROR_AGE_S = 10 * 365 * 86_400;

async function enterAs(browser: Browser, handle: string) {
  const { state } = await mintSession({
    handle,
    withCharacter: true,
    startLocation: PLAZA,
    ...(handle === 'founder' ? { accountAgeS: JUROR_AGE_S } : {}),
  });
  const { context, page } = await enterWorld(browser, state, {});
  return { page, close: () => context.close() };
}

/** Everything the page's transcript says, on one line per frame. */
async function transcript(page: Page): Promise<string> {
  return (await page.locator('[data-frame-id]').allInnerTexts()).join('\n');
}

/** Wait until the transcript matches `re`, and return the match. */
async function waitFor(page: Page, re: RegExp, timeout = 20_000): Promise<RegExpExecArray> {
  await expect.poll(() => transcript(page), { timeout }).toMatch(re);
  return re.exec(await transcript(page))!;
}

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test.describe('the court — the walk', () => {
  test.setTimeout(480_000);

  test('a case filed with --propose, contested and read; a jury vote; Court Day, the poll row and the verdict on Rodney', async ({ browser }) => {
    const rodney = process.env.RODNEY_URL;
    const iffyHandle = uniqueHandle('cw-iffy');
    const beaHandle = uniqueHandle('cw-bea');
    const founder = await enterAs(browser, 'founder');
    const iffy = await enterAs(browser, iffyHandle);
    const bea = await enterAs(browser, beaHandle);
    const cal = await enterAs(browser, uniqueHandle('cw-cal'));
    const overlay = rodney ? await browser.newContext({ viewport: { width: 1920, height: 1080 } }) : null;
    let hold = 0;
    try {
      // `house appoint` reaches whoever is nearby and introduced (hiring's lesson): introduce first.
      for (const p of [iffy.page, bea.page, cal.page]) await runCommand(p, 'introduce');
      // Iffy is a constable: admitted to the guild, appointed by the founder (the High Constable).
      await runCommand(founder.page, `house appoint ${iffyHandle} to member at ${GUILD}`);
      await waitFor(founder.page, /is now a member of the Moderators' Guild/i);
      await runCommand(founder.page, `house appoint ${iffyHandle} to constable at ${CONSTABULARY}`);
      await waitFor(founder.page, /is now constable at the Constabulary\./i);
      // The founder hosts a show: the overlay's poll row is the host's (G5).
      await runCommand(founder.page, 'apps install rodney');
      await runCommand(founder.page, `program create court-walk-${tag}`);
      await runCommand(founder.page, `program run court-walk-${tag}`);
      // On air: the verdict rides an on-air host's crawl (broadcast D6).
      await runCommand(founder.page, 'rodney start');
      for (const p of [iffy.page, bea.page, cal.page]) await runCommand(p, 'chat join help');

      // 1 — Iffy files in the act that holds.
      await runCommand(iffy.page, `mod mute ${beaHandle} --in help --for 3d --rule 1 --propose 30d`);
      const filed = await waitFor(iffy.page, /Asked the court for 30 days: case (\d+)\./);
      const caseN = Number(filed[1]);
      hold = Number(/Entry (\d+):/.exec(await transcript(iffy.page))?.[1] ?? 0);

      // 2 — Bea is told on her screen, contests, and reads her case.
      await waitFor(bea.page, new RegExp(`A moderator asked the court to make your hold a sentence: case ${caseN}`));
      await expect(bea.page.getByText(new RegExp(`court plead ${caseN}`)).last()).toBeVisible();
      const statement = `I was quoting the bill back at him ${tag}`;
      await runCommand(bea.page, `court contest ${caseN} ${statement}`);
      await waitFor(bea.page, new RegExp(`Contested\\. Your statement is on the record; the court will decide case ${caseN}\\.`));
      await runCommand(bea.page, `court case ${caseN}`);
      await waitFor(bea.page, new RegExp(`Case ${caseN} — ${escape(beaHandle)}, muted in .+ \\(rule 1\\) by a constable\\. Contested\\.`, 'i'));
      await waitFor(bea.page, new RegExp(escape(`"${statement}"`)));
      const jury = await waitFor(bea.page, /Advisory jury: poll (\d+), open — tallies hidden until it closes\./);
      const poll = Number(jury[1]);

      // 3 — Cal votes on the jury's poll.
      await runCommand(cal.page, `poll vote ${poll} 2`);
      await waitFor(cal.page, new RegExp(`Voted on poll ${poll}\\. You can change it until it closes\\.`));
      await runCommand(cal.page, 'poll');
      await waitFor(cal.page, new RegExp(`${poll}\\s+Case ${caseN} — uphold, lift, or vary\\?\\s+\\(advisory jury · tallies hidden until close\\)`));

      // 4 — Rodney: Court Day while contested, and the poll row with *vote in game*.
      let live: Page | null = null;
      if (overlay) {
        const pollRow = await overlay.newPage();
        await pollRow.goto(`${rodney}/live.html?pin=poll`);
        const row = pollRow.getByTestId('poll-row').filter({ hasText: `Poll ${poll}` });
        await expect(row).toBeVisible({ timeout: 60_000 });
        await expect(row).toContainText(`Case ${caseN} — uphold, lift, or vary?`);
        await expect(row).toContainText('hidden until close');
        await expect(row, '⭐ only Rodney renders it').toContainText(`vote in game: poll vote ${poll} <#>`);
        await expect(row, '⛔ hidden until close').not.toContainText(/uphold \d/);
        await pollRow.close();

        live = await overlay.newPage();
        await live.goto(`${rodney}/live.html?pin=court-day`);
        const contested = live.getByTestId('court-day-case').filter({ hasText: statement });
        await expect(contested).toBeVisible({ timeout: 60_000 });
        await expect(contested).toContainText(beaHandle);
        await expect(contested).toContainText('rule 1');
        await expect(contested).toContainText('jury: open');
      } else {
        test.info().annotations.push({ type: 'skipped', description: 'RODNEY_URL is not set: Court Day, the poll row and the crawl were not walked' });
      }

      // 5 — the founder decides; Bea is told; the verdict reaches Rodney's crawl.
      await runCommand(founder.page, `court decide ${caseN} vary 7d`);
      await waitFor(founder.page, new RegExp(`Case ${caseN} decided: varied to 7 days\\. The advisory jury said: uphold 0 · lift 1 · vary 0\\.`));
      await waitFor(bea.page, new RegExp(`The court decided case ${caseN}: your mute in .+ is varied to 7 days\\.`));
      if (live) {
        const line = new RegExp(`COURT · case ${caseN} · ${escape(beaHandle)} · mute in .+ varied to 7 days`, 'i');
        // ⭐ The crawl plays one pass at a time and asks for the next as it
        // leaves (broadcast D6): the verdict rides the next pass, as worded.
        await expect(live.getByTestId('crawl')).toContainText(line, { timeout: 120_000 });
        // Nothing contested by this walk any more: its row leaves Court Day.
        await expect(live.getByTestId('court-day-case').filter({ hasText: statement })).toHaveCount(0, { timeout: 30_000 });
      }
    } finally {
      if (hold > 0) await runCommand(founder.page, `mod mute --entry ${hold} --lift`).catch(() => undefined);
      await runCommand(founder.page, 'rodney off').catch(() => undefined);
      await overlay?.close().catch(() => undefined);
      for (const p of [iffy, bea, cal, founder]) await p.close().catch(() => undefined);
    }
  });
});

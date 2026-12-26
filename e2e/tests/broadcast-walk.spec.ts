import { test, expect } from '@playwright/test';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { answerAge, mintSession, enterWorld, routeSignIn, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ The broadcast walk — what the streamer and a viewer SEE of the facts
 * the wire drive (`packages/wire/tests/broadcast.dirty.wire.test.ts`)
 * proves: a real Chromium on the real client, and Rodney's live page (the
 * overlay) on a real feed, where the owner auditions the sounds.
 *
 *   1  `rodney start in 1m`, then `rodney live`: *Live. Chapter 1 at … — "the week".*
 *   2  `rodney mark`: the stream time and the window
 *   3  a labelled mark and a cut, both in `rodney log`
 *   7  `rodney ticker` lists the crawl; Rodney's crawl closes on the door line
 *   8  a newcomer arrives from the stream: welcomed on the crawl, the
 *      conversion goal panel one higher
 *  10  an own line, a preset, `--clear` on the crawl; an unknown preset refused
 *  11  an unlinked Twitch sub (the door words), a linked one (the Capital
 *      House's words), three follows (one crawl line, the community panel +3)
 *  12  eight gift subs (one alert, *8 names*), a raid (the Bobalu nameplate),
 *      a Kick sub and a YouTube membership
 *  13  `rodney alert --off`: a rehearsal waits; `--on` plays it;
 *      `rodney alert verdict` is a Saxonberg *Rehearsal*
 *  14  Settings shows Link YouTube, Link Twitch and Link Kick to a player;
 *      the streamer's Link Twitch asks for the follower read
 *
 * Every wait is on a `data-testid` hook or a polled transcript — no fixed
 * pause but the one that proves an alert is HELD (13).
 *
 * Run: a test-world server and vite pointed at it (the court walk's recipe),
 * and — for the overlay half — Rodney's own vite server behind `RODNEY_URL`,
 * started with `VITE_SAXONBERG_WS` at the same server and
 * `VITE_BROADCAST_TOKEN` set to a token the **founder** issued (`rodney
 * token` in game, as the founder — the walk never issues one, which would
 * replace it). The founder is the walk's streamer. Without `RODNEY_URL` the
 * client half runs and the overlay half is skipped, said in the report.
 *
 *   AUTH_MODE=test SAXONBERG_TEST_WORLD=1 … server on :2019
 *   VITE_SERVER_URL=http://localhost:2019 VITE_WS_URL=ws://localhost:2019 vite --port 5173
 *   VITE_SAXONBERG_WS=ws://localhost:2019 VITE_BROADCAST_TOKEN=<founder's> pnpm -C packages/rodney dev
 *   E2E_SERVER_URL=http://localhost:2019 E2E_CLIENT_URL=http://localhost:5173 RODNEY_URL=http://localhost:<rodney> \
 *     pnpm --filter @saxonberg/e2e exec playwright test broadcast-walk
 *
 * `WALK_SHOTS=<dir>` saves the goal panel and two alerts as PNGs there.
 */

const PLAZA = '/world/testbed/place/plaza';
const CLIENT_URL = process.env.E2E_CLIENT_URL ?? 'http://localhost:5173';
const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const tag = Date.now().toString(36);
const SHOW = `bw-${tag}`;
/** The founder's linked carriers for this run (the program's channels). */
const FOUNDER_TWITCH = `bwfounder${tag}`;
const FOUNDER_YOUTUBE = `UCbwfounder${tag}`;
/** test-login's staged Twitch id for a handle's linked account. */
const linkedTwitchId = (handle: string): string => `e2e:${handle.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'default'}`;

async function enterAs(browser: Browser, handle: string, linked?: { twitch?: string; kick?: string; youtube?: string }) {
  const { state } = await mintSession({ handle, withCharacter: true, startLocation: PLAZA, ...(linked ? { linked } : {}) });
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

/** Drive a staged platform (`TestHooks.stageTwitch` / `stageSupport`). */
async function stage(path: 'test-twitch' | 'test-platform', body: Record<string, unknown>): Promise<void> {
  const res = await fetch(`${SERVER_URL}/auth/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} ${JSON.stringify(body)} answered ${res.status}: ${await res.text()}`);
}

/** With `WALK_SHOTS` set, save a PNG of `page` there (the owner's look at the overlay). */
async function shot(page: Page, name: string): Promise<void> {
  const dir = process.env.WALK_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

/** Wait for an alert of `kind` to take the lower third, and read its words. */
async function alertPlays(live: Page, kind: string, timeout = 60_000): Promise<string> {
  const stage = live.getByTestId('alert-stage').and(live.locator(`[data-alert="${kind}"]`));
  await expect(stage).toBeVisible({ timeout });
  return stage.innerText();
}

test.describe('the broadcast — the walk', () => {
  test.setTimeout(900_000);

  test('the log, the crawl, the goal, alerts in three brands, and the three links', async ({ browser }) => {
    const rodney = process.env.RODNEY_URL;
    await stage('test-twitch', { op: 'install' });
    await stage('test-platform', { service: 'kick', op: 'install' });
    await stage('test-platform', { service: 'youtube', op: 'install' });
    const founder = await enterAs(browser, 'founder', { twitch: FOUNDER_TWITCH, kick: FOUNDER_TWITCH, youtube: FOUNDER_YOUTUBE });
    const fanHandle = uniqueHandle('bw-fan');
    const fanLogin = `bwfan${tag}`;
    const fan = await enterAs(browser, fanHandle, { twitch: fanLogin });
    const overlay = rodney ? await browser.newContext({ viewport: { width: 1920, height: 1080 } }) : null;
    let visitorCtx: BrowserContext | null = null;
    let live: Page | null = null;
    const f = founder.page;
    try {
      // The founder hosts a show on their Twitch, Kick and YouTube.
      for (const line of [
        'apps install rodney',
        `program create ${SHOW}`,
        `program channel ${SHOW} twitch`,
        `program channel ${SHOW} kick`,
        `program channel ${SHOW} youtube`,
        `program run ${SHOW}`,
        'config stream.statsPollMs 3000',
        `config defaultStartLocation ${PLAZA}`,
        'rodney agenda the week, glass, paper',
        'rodney segment the glass trade',
      ]) {
        await runCommand(f, line);
        await f.waitForTimeout(400);
      }
      const setup = await transcript(f);
      if (overlay) {
        live = await overlay.newPage();
        await live.goto(`${rodney}/live.html`);
      } else {
        test.info().annotations.push({ type: 'skipped', description: 'RODNEY_URL is not set: the crawl, the goal panel, the community panel and the alerts were not walked' });
      }

      // The founder's follower read, and a follower from before the show — the
      // baseline read at go-live, so nobody's news. Staged before `rodney live`
      // because the founder's grant persists: on a re-run the baseline is taken
      // at go-live, and a follower staged later would read as new.
      const old = `bwold${tag}`;
      await stage('test-twitch', { op: 'followers', channel: FOUNDER_TWITCH, grant: linkedTwitchId('founder'), followers: [{ id: `e2e:${old}`, login: old, name: old }] });

      // 1 — Starting Soon, then chapter 1 named for the first item.
      await runCommand(f, 'rodney start in 1m');
      await runCommand(f, 'rodney live');
      await waitFor(f, /Live\. Chapter 1 at \d+:\d\d:\d\d — "the week"\./);

      // 2 — a mark names the stream time and the window (and the recording
      // time when Rodney reports OBS; else it says why).
      await runCommand(f, 'rodney mark');
      await waitFor(f, /Marked \d+:\d\d:\d\d (\(recording \d+:\d\d:\d\d\) )?— the window \d+:\d\d:\d\d to \d+:\d\d:\d\d, in "the glass trade"\./);

      // 3 — a labelled mark and a cut, both in the log.
      await runCommand(f, 'rodney mark the kiln cracks');
      await waitFor(f, /Marked \d+:\d\d:\d\d "the kiln cracks" — \d+:\d\d:\d\d to \d+:\d\d:\d\d, in "the glass trade"\./);
      await runCommand(f, 'rodney cut');
      await waitFor(f, /Cut \d+:\d\d:\d\d — \d+:\d\d:\d\d to \d+:\d\d:\d\d comes out of the VOD\./);
      await runCommand(f, 'rodney log');
      await waitFor(f, /Tonight's broadcast — [^\n]+, started \d\d:\d\d, live \d+:\d\d:\d\d so far/);
      await waitFor(f, /chapter\s+Starting Soon/);
      await waitFor(f, /mark\s+the kiln cracks\s+\d+:\d\d:\d\d–\d+:\d\d:\d\d/);
      await waitFor(f, /cut\s+\d+:\d\d:\d\d–\d+:\d\d:\d\d/);

      // 7 — the listing, and the crawl closing on the door.
      await runCommand(f, 'rodney ticker');
      await waitFor(f, /The crawl now \(a line won't come back for 10 minutes\):/);
      await waitFor(f, /door\s+panterasbox\.com — sign in and you arrive in /);
      if (live) await expect(live.getByTestId('crawl')).toContainText('panterasbox.com', { timeout: 60_000 });

      // 8 — a newcomer from the stream: welcomed on the crawl, the goal one higher.
      // ⚠ ONE overlay page: the crawl is the streamer's (D6), so a second
      // crawling page (a `?pin=` preview) would take the welcome's pass. The
      // streamer holds the goal in the lower third, as on the night.
      let goalBefore = -1;
      if (live) {
        await runCommand(f, 'rodney pin conversion');
        await expect(live.getByTestId('goal-panel')).toBeVisible({ timeout: 60_000 });
        goalBefore = Number(/: (\d+) of 25/.exec(await live.getByTestId('goal-panel').innerText())?.[1] ?? -1);
        expect(goalBefore).toBeGreaterThanOrEqual(0);
        await shot(live, 'goal-panel');
      }
      visitorCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await visitorCtx.route(/player\.twitch\.tv|player\.kick\.com|youtube\.com\/embed/, (route) =>
        route.fulfill({ contentType: 'text/html', body: '<html><body>stub player</body></html>' }),
      );
      const v = await visitorCtx.newPage();
      await v.route('**/auth/status', async (route) => {
        const res = await route.fetch();
        const body = (await res.json()) as Record<string, unknown>;
        const providers = Array.isArray(body.providers) ? (body.providers as string[]) : [];
        await route.fulfill({ response: res, json: { ...body, providers: [...new Set([...providers, 'twitch'])] } });
      });
      const newcomer = uniqueHandle('bw-new');
      await routeSignIn(visitorCtx, 'twitch', newcomer, SERVER_URL);
      await v.goto(`${CLIENT_URL}/?from=twitch`);
      await expect(v.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
      await v.getByTestId('provider-twitch').click();
      await answerAge(v);
      const confirm = v.getByTestId('chargen-confirm');
      await expect(confirm).toBeVisible({ timeout: 60_000 });
      // One click each, and the press must show: a choice lost is a failure,
      // never tried again. (Run against the built client: on the dev server a
      // press reloads the fonts, the row jumps and the click is lost.)
      for (const label of ['Human', 'Female', 'they/them']) {
        const el = v.getByRole('button', { name: label, exact: true });
        await expect(el).toBeVisible({ timeout: 20_000 });
        await el.click();
        await expect(el).toHaveAttribute('aria-pressed', 'true', { timeout: 20_000 });
      }
      const useName = v.getByRole('button', { name: 'use this name', exact: true });
      if (await useName.isVisible().catch(() => false)) await useName.click();
      await expect(confirm).toBeEnabled({ timeout: 30_000 });
      await confirm.click();
      await expect(v.getByPlaceholder('Enter command...')).toBeVisible({ timeout: 60_000 });
      if (live) {
        await expect(live.getByTestId('crawl')).toContainText(/Welcome, .+ — straight from the stream!/, { timeout: 120_000 });
        await expect(live.getByTestId('goal-panel')).toContainText(`: ${goalBefore + 1} of 25`, { timeout: 60_000 });
        await runCommand(f, 'rodney unpin');
      }

      // 10 — an own line, a preset, then --clear; an unknown preset refused with the list.
      await runCommand(f, 'rodney ticker Free pizza in the lounge');
      await waitFor(f, /On the crawl every pass until you clear it or the broadcast ends\./);
      if (live) await expect(live.getByTestId('crawl')).toContainText('Free pizza in the lounge', { timeout: 120_000 });
      await runCommand(f, 'rodney ticker --preset brb');
      await waitFor(f, /On the crawl: "Back in a few — the lounge is open: panterasbox\.com"/);
      if (live) await expect(live.getByTestId('crawl')).toContainText('Back in a few', { timeout: 120_000 });
      await runCommand(f, 'rodney ticker --preset nope');
      await waitFor(f, /There's no ticker preset "nope"\. Presets: brb, soon, lounge, ending\./);
      await runCommand(f, 'rodney ticker --clear');
      await waitFor(f, /Your lines are off the crawl\./);
      if (live) await expect(live.getByTestId('crawl')).not.toContainText('Free pizza in the lounge', { timeout: 120_000 });

      // 11 — an unlinked sub (the door words), a linked one (the character), three follows.
      const stranger = `bwsub${tag}`;
      await stage('test-twitch', { op: 'support', channel: FOUNDER_TWITCH, notice: 'sub', chatter: { id: `e2e:${stranger}`, login: stranger, name: stranger } });
      if (live) {
        const words = await alertPlays(live, 'sub');
        expect(words).toContain(`${stranger} is entered among the show's subscribers.`);
        expect(words).toContain('Link your Twitch at panterasbox.com and the realm will know your name.');
        await expect(live.getByTestId('alert-stage')).toHaveCount(0, { timeout: 30_000 });
      }
      await stage('test-twitch', { op: 'support', channel: FOUNDER_TWITCH, notice: 'sub', chatter: { id: linkedTwitchId(fanHandle), login: fanLogin, name: fanLogin } });
      if (live) {
        const words = await alertPlays(live, 'sub');
        expect(words).toMatch(/^The Capital House records that .+ is entered among the show's subscribers\.$/);
        expect(words, 'the character, never the platform login').not.toContain(fanLogin);
        await expect(live.getByTestId('alert-stage')).toHaveCount(0, { timeout: 30_000 });
      }
      const followers = ['a', 'b', 'c'].map((n) => `bwfol${n}${tag}`);
      await stage('test-twitch', { op: 'followers', channel: FOUNDER_TWITCH, followers: followers.map((n) => ({ id: `e2e:${n}`, login: n, name: n })) });
      if (live) {
        await expect(live.getByTestId('crawl')).toContainText(/and 2 others are following — .+ is open: panterasbox\.com/, { timeout: 120_000 });
        await runCommand(f, 'rodney pin community');
        await expect(live.getByTestId('community-panel')).toContainText('+3 followers', { timeout: 60_000 });
        await runCommand(f, 'rodney unpin');
      }

      // 12 — eight gift subs from one gifter: one alert; then the raid's nameplate; Kick and YouTube too.
      const giver = `bwgiver${tag}`;
      for (let i = 0; i < 8; i++) {
        await stage('test-twitch', { op: 'support', channel: FOUNDER_TWITCH, notice: 'sub_gift', chatter: { id: `e2e:${giver}`, login: giver, name: giver } });
      }
      const raider = `bwraider${tag}`;
      await stage('test-twitch', { op: 'support', channel: FOUNDER_TWITCH, notice: 'raid', chatter: { id: `e2e:${raider}`, login: raider, name: raider }, viewers: 42 });
      if (live) {
        expect(await alertPlays(live, 'gift')).toContain(`${giver} has entered 8 names on the rolls.`);
        const raid = await alertPlays(live, 'raid');
        expect(raid).toContain(`The Capital House receives a delegation from ${raider}, 42 strong.`);
        await expect(live.locator('[data-testid="alert-stage"][data-brand="bobalu"]')).toBeVisible();
        await shot(live, 'alert-raid');
        await expect(live.getByTestId('alert-stage')).toHaveCount(0, { timeout: 30_000 });
      }
      const kfan = `bwkick${tag}`;
      await stage('test-platform', { service: 'kick', op: 'event', channel: FOUNDER_TWITCH, type: 'channel.subscription.new', payload: { subscriber: { user_id: `kick-${tag}`, username: kfan }, duration: 1 } });
      if (live) {
        expect(await alertPlays(live, 'sub')).toContain(`${kfan} is entered among the show's subscribers. Link your Kick at panterasbox.com`);
        await expect(live.getByTestId('alert-stage')).toHaveCount(0, { timeout: 30_000 });
      }
      // ⭐ The overlay half: the server reads a streamer's channels only while
      // their overlay is connected (`setOverlayReading`), so with no Rodney page
      // there is no YouTube read to wait for.
      if (live) {
        const ytfan = `YtFan${tag}`;
        // The member arrives down the streamer's open YouTube read — wait for it, as the wire drive does.
        await expect.poll(async () => {
          const res = await fetch(`${SERVER_URL}/auth/test-platform`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ service: 'youtube', op: 'state' }),
          });
          return ((await res.json()) as { youtubeReads?: number }).youtubeReads ?? 0;
        }, { timeout: 30_000, message: `the YouTube read is open — the show's setup said:\n${setup}` }).toBeGreaterThanOrEqual(1);
        await stage('test-platform', { service: 'youtube', op: 'event', item: { snippet: { type: 'newSponsorEvent', displayMessage: 'Welcome!' }, authorDetails: { channelId: `UCbwfan${tag}`, displayName: ytfan } } });
        expect(await alertPlays(live, 'member')).toContain(`${ytfan} is entered among the show's subscribers. Link your YouTube at panterasbox.com`);
        await expect(live.getByTestId('alert-stage')).toHaveCount(0, { timeout: 30_000 });
      }

      // 13 — the hold: a rehearsal waits, then plays; a verdict rehearsal in the Saxonberg brand.
      await runCommand(f, 'rodney alert --off');
      await waitFor(f, /Alerts held — they queue until `rodney alert --on`\. 0 waiting\./);
      await runCommand(f, 'rodney alert sub --unlinked');
      await waitFor(f, /Rehearsal: the basic sub alert is queued \(Pantera's Box, outline\)\./);
      if (live) {
        await live.waitForTimeout(3_000); // ⚠ the one fixed pause: proving nothing plays while held
        await expect(live.getByTestId('alert-stage')).toHaveCount(0);
      }
      await runCommand(f, 'rodney alert --on');
      await waitFor(f, /Alerts on — 1 waiting will play now\./);
      if (live) {
        expect(await alertPlays(live, 'sub')).toContain("Rehearsal is entered among the show's subscribers.");
        await expect(live.getByTestId('alert-stage')).toHaveCount(0, { timeout: 30_000 });
      }
      await runCommand(f, 'rodney alert verdict');
      await waitFor(f, /Rehearsal: the verdict alert is queued \(Saxonberg\)\./);
      if (live) {
        expect(await alertPlays(live, 'verdict')).toContain('Rehearsal');
        await expect(live.locator('[data-testid="alert-stage"][data-brand="saxonberg"]')).toBeVisible();
        await shot(live, 'alert-verdict');
      }

      // 14 — Settings shows the three links to a player; the streamer's Twitch link asks for the follower read.
      for (const [page, streamer] of [[fan.page, false], [f, true]] as const) {
        await page.getByLabel('Toggle settings card').click();
        const panel = page.locator('aside[aria-label="Settings"]');
        await expect(panel).toBeVisible();
        for (const [id, words] of [['link-youtube', 'Link YouTube'], ['link-twitch', 'Link Twitch'], ['link-kick', 'Link Kick']] as const) {
          await expect(panel.getByTestId(id)).toHaveText(words);
        }
        const href = (await panel.getByTestId('link-twitch').getAttribute('href')) ?? '';
        if (streamer) expect(decodeURIComponent(href)).toContain('moderator:read:followers');
        else expect(decodeURIComponent(href)).not.toContain('moderator:read:followers');
        await panel.getByLabel('Close settings').click();
      }
    } finally {
      await runCommand(f, 'rodney end').catch(() => undefined);
      await runCommand(f, 'config stream.statsPollMs 60000').catch(() => undefined);
      await visitorCtx?.close().catch(() => undefined);
      await overlay?.close().catch(() => undefined);
      for (const p of [fan, founder]) await p.close().catch(() => undefined);
    }
  });
});

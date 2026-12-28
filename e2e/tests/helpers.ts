import { request, expect } from '@playwright/test';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

/**
 * Shared E2E helpers.
 *
 * The governing rule here is **per-test isolation**: every test mints
 * its OWN avatar via the test-auth seam and drives a hand-built browser
 * context from it. Sharing one avatar across tests races on the server's
 * linkdead grace — a just-closed session lingers, so the next browser to
 * play that same avatar gets displaced back to the roster. A fresh
 * avatar per test sidesteps that entirely and lets specs run in
 * parallel. (This is the pattern `chargen.spec.ts` already uses; these
 * helpers generalize it so every spec can lean on it.)
 *
 * URLs come from `E2E_SERVER_URL` / `E2E_CLIENT_URL` (the client `goto`
 * uses Playwright's configured `baseURL`, which is `E2E_CLIENT_URL`).
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const TEST_AUTH_TOKEN = process.env.TEST_AUTH_TOKEN;

/** Per-run-unique handle so each login is a guaranteed-fresh user even
 * against a persistent local Mongo. */
export function uniqueHandle(prefix: string): string {
  return `e2e-${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

/**
 * Where this run's minted handles are recorded, for `global-teardown`
 * to purge. Gitignored (`.auth/`), truncated by `global-setup`.
 */
export const MINTED_HANDLES_LOG = resolve(
  new URL('..', import.meta.url).pathname,
  '.auth/minted-handles.log',
);

/**
 * Record a minted handle so teardown can remove the character.
 *
 * ⚠ **Records only `e2e-` handles.** `openWorldAsFounder` mints the
 * literal handle `founder`, which is a REAL founder by way of
 * `FOUNDER_GOOGLE_EMAIL` — deleting it would break every
 * authority-dependent spec. The purge script refuses it independently;
 * this keeps it out of the log in the first place.
 *
 * ⚠ Appends one line per handle so parallel workers cannot interleave a
 * partial write, and never throws — a harness bookkeeping failure must
 * not fail a test.
 */
export function recordMintedHandle(handle: string): void {
  if (!handle.startsWith('e2e-')) return;
  try {
    mkdirSync(dirname(MINTED_HANDLES_LOG), { recursive: true });
    appendFileSync(MINTED_HANDLES_LOG, `${handle}\n`, 'utf8');
  } catch {
    // Cleanup is best-effort; the stale sweep catches what this misses.
  }
}

/** The shape Playwright's `storageState()` returns. */
export type SessionState = Awaited<
  ReturnType<Awaited<ReturnType<typeof request.newContext>>['storageState']>
>;

/**
 * Log in once via the test-auth seam and capture the session cookie.
 *
 * `withCharacter: true` provisions a ready-to-play avatar (lands on the
 * roster → world); omit it for the zero-avatar → char-gen path. Retries
 * briefly because the world bootstrap can still be seeding right after
 * the server's `/` health route comes up (a fresh login may 500 for a
 * moment).
 */
export async function mintSession(
  opts: {
    handle?: string;
    withCharacter?: boolean;
    /** Optional spawn-room override (a template path, e.g. a stable
     * singleton room) so co-location tests bypass the elastic lounge
     * Warren. Only meaningful with `withCharacter`. */
    startLocation?: string;
    /** Confer the wizard AXIS on the provisioned character — authoring
     * TypeScript (`eval`, a `.ts` write) and nothing else; it confers no
     * title (wizard-axis D13). */
    wizard?: boolean;
    /** Seat the character on the committee over each extent
     * (`<extent>[:owner]`) — the authority to stage inside a locality. */
    committees?: string[];
    /** Seat the character in each office (the seat moves). */
    offices?: string[];
    /** A broadcaster: a program named for the handle, created and run by the character (stream arrival A2). */
    streamer?: boolean;
    /** Synthetic linked carrier accounts (stream arrival A-12). */
    linked?: { twitch?: string; kick?: string; youtube?: string; gitlab?: string };
    /** How many characters the account has (front-page-sources W7). */
    characters?: number;
    /** How old the account is, in seconds — the jury pool is account tenure (archive D14). */
    accountAgeS?: number;
    /** Offices to empty at sign-in, before `offices:` (archive D36) — a seat back to its holder by rule. */
    vacate?: string[];
    /** The given name the character goes by, when it is not to be the handle (`TestAuthRoutes`). */
    name?: string;
  } = {}
): Promise<{ state: SessionState; handle: string }> {
  const handle = opts.handle ?? uniqueHandle('user');
  const ctx = await request.newContext({ baseURL: SERVER_URL });
  let lastErr = '';
  for (let i = 0; i < 30; i++) {
    try {
      const res = await ctx.post('/auth/test-login', {
        data: {
          handle,
          ...(opts.withCharacter ? { withCharacter: true } : {}),
          ...(opts.startLocation
            ? { startLocation: opts.startLocation }
            : {}),
          ...(opts.wizard ? { wizard: true } : {}),
          ...(opts.committees?.length ? { committees: opts.committees } : {}),
          ...(opts.offices?.length ? { offices: opts.offices } : {}),
          ...(opts.streamer ? { streamer: true } : {}),
          ...(opts.linked ? { linked: opts.linked } : {}),
          ...(opts.characters ? { characters: opts.characters } : {}),
          ...(opts.accountAgeS !== undefined ? { accountAgeS: opts.accountAgeS } : {}),
          ...(opts.vacate?.length ? { vacate: opts.vacate } : {}),
          ...(opts.name ? { name: opts.name } : {}),
        },
        headers: TEST_AUTH_TOKEN ? { 'x-test-auth': TEST_AUTH_TOKEN } : {},
      });
      if (res.ok()) {
        const state = await ctx.storageState();
        await ctx.dispose();
        recordMintedHandle(handle);
        return { state, handle };
      }
      lastErr = `status ${res.status()}`;
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  await ctx.dispose();
  throw new Error(
    `mintSession: POST ${SERVER_URL}/auth/test-login never succeeded ` +
      `(${lastErr}). Is the server running with AUTH_MODE=test? ` +
      `See e2e/README.md.`
  );
}

/** The base command input (placeholder `Enter command...`). More precise
 * than `getByRole('textbox')`, which also matches the compose textarea
 * and prompt-mode inputs. */
export function commandInput(page: Page) {
  return page.getByPlaceholder('Enter command...');
}

/**
 * Build a fresh browser context from a captured session and enter the
 * world: load the client, click the lone roster "Play" card if the
 * roster is showing (a user with a character lands there since char-gen
 * shipped), and wait for the cockpit's command input.
 */
export async function enterWorld(
  browser: Browser,
  state: SessionState,
  /**
   * Extra `newContext` options — in practice a `viewport` (and
   * `hasTouch` / `deviceScaleFactor`) for the phone-chrome specs.
   *
   * ⚠ The viewport has to be set on the CONTEXT, not by resizing after
   * `goto`: the chrome picks its composition from a `matchMedia`
   * subscription at mount, and a page that loaded wide and was resized
   * narrow exercises the resize path rather than the load path. Both
   * are worth driving; a helper that could only do the second would
   * hide a first-paint bug.
   */
  contextOptions: Parameters<Browser['newContext']>[0] = {},
  /**
   * Runs against the fresh context BEFORE its first page is created —
   * the only window in which `addInitScript` can reach the app's own
   * module scope.
   *
   * ⚠ Used by the dropped-link spec to keep a handle on the sockets the
   * page opens. `websocketClient` is module-private and CDP's offline
   * emulation does **not** close an already-open WebSocket (measured:
   * `connection.link` stays `connected` indefinitely), so instrumenting
   * the transport from outside is the only way to drive a real drop
   * without a test-only seam in the product.
   */
  onContext?: (context: BrowserContext) => Promise<void>
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    ...contextOptions,
    storageState: state,
  });
  if (onContext) await onContext(context);
  const page = await context.newPage();
  await page.goto('/');
  const roster = page.getByTestId('roster-screen');
  const input = commandInput(page);
  // ⚠ 30 s, not the 5 s default: a loaded world answers its first page
  // slowly (organism-biology walk, a second login at load 14).
  await expect(roster.or(input).first()).toBeVisible({ timeout: 30_000 });

  // Enter the world, resiliently. Clicking "Play" sends `play <id>` over
  // the WebSocket; if the socket isn't open yet the command is dropped
  // and the roster just stays up. So we retry the click until the
  // cockpit's command input actually appears (the enter button only
  // exists on the real picker, not the transient "Connecting…" state, so
  // a missing button between attempts is fine — the next poll re-checks).
  //
  // ⚠ The button reads "Enter as <name>" — a single-character account
  // opens straight on the detail pane, which is where it lives. It used
  // to be a per-row "Play <name>" on the list.
  await expect(async () => {
    if (await input.isVisible().catch(() => false)) return;
    const play = page.getByRole('button', { name: /^Enter as / }).first();
    if (await play.isVisible().catch(() => false)) {
      await play.click().catch(() => {});
    } else {
      // An account with several characters opens on the list: pick the first.
      await page.locator('[data-testid^="roster-card-"]').first().click({ timeout: 1_000 }).catch(() => {});
    }
    await expect(input).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 25_000 });
  return { context, page };
}

/**
 * Re-enter the world on an EXISTING page — after a `page.reload()`.
 *
 * A reload drops the client back to whatever the server says the
 * session is, which for a with-character account is the roster: the
 * WebSocket is new and nothing has sent `play <id>` yet. So a spec that
 * reloads to prove something is server-authoritative has to walk the
 * same resilient path `enterWorld` walks, and this is that path with
 * the context-building half removed.
 */
export async function reenterWorld(page: Page): Promise<void> {
  const roster = page.getByTestId('roster-screen');
  const input = commandInput(page);
  await expect(roster.or(input).first()).toBeVisible({ timeout: 25_000 });
  await expect(async () => {
    if (await input.isVisible().catch(() => false)) return;
    const play = page.getByRole('button', { name: /^Enter as / }).first();
    if (await play.isVisible().catch(() => false)) {
      await play.click().catch(() => {});
    }
    await expect(input).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 25_000 });
}

/**
 * Convenience: mint a fresh with-character avatar and enter the world in
 * one call. Returns the page plus a `close()` that tears the context
 * down (call it in a `finally`).
 *
 * `opts.startLocation` pins the spawn room (a template path) — e.g. a
 * stable singleton room — so a test that needs a known starting point
 * sidesteps the elastic lounge Warren.
 */
export async function openWorldAs(
  browser: Browser,
  prefix = 'world',
  opts: {
    startLocation?: string;
    wizard?: boolean;
    committees?: string[];
    offices?: string[];
    /** A broadcaster: a program named for the handle, created and run (stream arrival A2). */
    streamer?: boolean;
    /** Synthetic linked carrier accounts (stream arrival A-12). */
    linked?: { twitch?: string; kick?: string; youtube?: string; gitlab?: string };
    /** Reuse a handle already minted by `mintSession` (the seat-then-enter
     *  flow: a character must EXIST before the founder can seat it). */
    handle?: string;
    /** Browser-context options — a phone `viewport` for the mobile
     *  chrome specs. See `enterWorld`. */
    contextOptions?: Parameters<Browser['newContext']>[0];
    /** Runs against the context before its first page. See `enterWorld`. */
    onContext?: (context: BrowserContext) => Promise<void>;
  } = {}
): Promise<{
  page: Page;
  context: BrowserContext;
  handle: string;
  state: SessionState;
  close: () => Promise<void>;
}> {
  const { state, handle } = await mintSession({
    handle: opts.handle ?? uniqueHandle(prefix),
    withCharacter: true,
    startLocation: opts.startLocation,
    wizard: opts.wizard,
    committees: opts.committees,
    offices: opts.offices,
    streamer: opts.streamer,
    linked: opts.linked,
  });
  const { context, page } = await enterWorld(
    browser,
    state,
    opts.contextOptions ?? {},
    opts.onContext
  );
  return { page, context, handle, state, close: () => context.close() };
}

/** Type a command into the base input and submit it. */
export async function runCommand(page: Page, cmd: string): Promise<void> {
  const input = commandInput(page);
  await expect(input).toBeVisible();
  await input.fill(cmd);
  await input.press('Enter');
}

/**
 * Send a command and wait for `locator` to become visible, RE-SENDING if
 * it doesn't land. The first command sent right after world-entry can be
 * dropped while the WebSocket session is still settling, so a single
 * send is racy. Safe for idempotent commands (`look`, `inventory`) and
 * for commands whose effect or echo is stable under a duplicate send
 * (`say`, `;smile`, a one-way `north`): once the locator is visible the
 * retry stops, so a successful first send never sends twice.
 */
export async function sendUntil(
  page: Page,
  cmd: string,
  locator: import('@playwright/test').Locator,
  timeout = 20_000
): Promise<void> {
  await expect(async () => {
    await runCommand(page, cmd);
    await expect(locator).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout });
}

/**
 * Open a world session as **the founder** — the fixed handle
 * `playwright.config.ts` names in `FOUNDER_GOOGLE_EMAIL`.
 *
 * This is how the suite obtains in-world authority, and the shape is the
 * whole point: nothing here is test-only. `FOUNDER_GOOGLE_EMAIL` is the
 * shipped deploy contract, `OfficeRegistry` reads it at boot exactly as
 * it does in production, and the resulting session holds the Prime
 * Minister's seat because it genuinely is the deploy credential's account —
 * not because anything learned it was a test.
 *
 * ⚠ **Ask for the office, not this account.** The Prime Minister carries
 * every vacant executive seat's duties, so a session as this account is
 * an all-executive-offices session, and a spec that wanted the
 * Governorship quietly gets the Prime Ministership too.
 *
 * The right shape is: seat an ordinary character in the one office the
 * spec needs — `openWorldAs(browser, 'gov', { offices:
 * ['central-bank-governor'] })` — and that character acts (wizard-axis D13;
 * the `office assign` defect below is why the seat is staged, not typed).
 *
 * ⛔ The founder sits on NO committee (wizard-axis D18): a spec where the
 * founder acts inside a locality passes `committees` for it.
 */
export async function openWorldAsFounder(
  browser: Browser,
  opts: { startLocation?: string; committees?: string[] } = {}
) {
  const { state } = await mintSession({
    handle: 'founder',
    withCharacter: true,
    startLocation: opts.startLocation,
    committees: opts.committees,
  });
  const { context, page } = await enterWorld(browser, state);
  return { page, context, close: () => context.close() };
}

/*
 * ⚠ There is still no `seatAsGovernor` helper: the `offices` option on
 * `openWorldAs` / `mintSession` IS that helper now (a staged seat). What
 * follows is why the seat has to be staged rather than typed.
 *
 * The obvious shape — the founder seats an ordinary character with
 * `office assign <them> central-bank-governor`, and that character does
 * the minting — does not work, and the reason looks like a real defect
 * rather than a harness quirk: the subcommand's `target` arg is
 * `scope: "online"`, and it resolves NO second session. Two live
 * sessions, both entered, `office assign <handle> …` from the founder →
 * **"No such player."** Reproduced with a randomised handle and with a
 * plain one (`grover`), so it is not name tokenisation.
 *
 * If that is what it looks like, governance's only handoff verb cannot
 * seat anybody, and every office in the game is stuck on its founder
 * default. Worth its own look; routed around here rather than papered
 * over, because a helper that hid it would hide it from the next reader
 * too.
 */

/**
 * ⭐ What an element's tooltip says (tooltips W8). Native `title` hover
 * text is gone from the client; this reads the tooltip the player sees.
 *
 * It opens the tooltip by FOCUS, not hover: focus opens exactly that
 * element's tooltip, at once, wherever the pointer is — a hover lands on
 * whatever is under the pointer, and the card column moves (the feed pulls
 * toward its newest card), so a hover-based read races the layout. The
 * hover path itself is walked in `tooltips-walk.spec.ts`.
 */
export async function tipText(page: Page, target: import('@playwright/test').Locator): Promise<string> {
  await page.mouse.move(0, 0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tooltip')).toHaveCount(0, { timeout: 5_000 });
  await target.focus();
  const tip = page.getByTestId('tooltip').last();
  await expect(tip).toBeVisible({ timeout: 5_000 });
  // A live describe opens on "…" and fills when its answer lands.
  await expect(tip.getByTestId('tip-loading')).toHaveCount(0, { timeout: 10_000 });
  const text = await tip.innerText();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tooltip')).toHaveCount(0, { timeout: 5_000 });
  return text;
}

/**
 * ⭐ Answer the front page's age question (front-page D12) — the panel swaps
 * to it in place when any sign-in button is pressed. `over` picks a birth
 * thirty years ago (13 or older); `false` picks twelve years ago.
 */
export async function answerAge(page: Page, over = true): Promise<void> {
  const question = page.getByTestId('age-question');
  await expect(question).toBeVisible({ timeout: 15_000 });
  const year = new Date().getFullYear() - (over ? 30 : 12);
  await page.getByTestId('age-year').selectOption(String(year));
  await page.getByTestId('age-month').selectOption('0');
  await page.getByTestId('age-continue').click();
}

/**
 * ⭐ Route a provider's start route to the test seam `/auth/test-return`, for
 * every page of `context` — the sign-in popup included (front-page D16) — so
 * the provider round trip is a real navigation that comes back the way a
 * provider's callback does, its `popup=1` riding the return. ⭐ The age answer
 * rides too: a new handle signing in without one comes back to the page's
 * question with no account made, as a provider's callback answers (D85).
 */
export async function routeSignIn(
  context: BrowserContext,
  provider: 'google' | 'twitch' | 'kick',
  handle: string,
  serverUrl: string,
): Promise<void> {
  await context.route(new RegExp(`/auth/${provider}(\\?|$)`), (route) => {
    const asked = new URL(route.request().url()).searchParams;
    const flags = ['popup', 'over13'].filter((f) => asked.get(f) === '1').map((f) => `&${f}=1`).join('');
    route.fulfill({
      status: 302,
      headers: {
        location: `${serverUrl}/auth/test-return?handle=${handle}&provider=${provider}${flags}`,
      },
    });
  });
}

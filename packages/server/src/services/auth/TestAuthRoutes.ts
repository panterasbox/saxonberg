/**
 * TestAuthRoutes — the TEST-ONLY route surface.
 *
 * Mounts `POST /auth/test-login`, which establishes a real Passport
 * session for a deterministic synthetic user, skipping Google OAuth —
 * ⭐ `POST /auth/test-clock`, which moves world-time, and
 * `GET /auth/test-front?now=`, the front page's read at a staged instant.
 * This is the seam that lets browser E2E tests (Playwright) get past
 * the login screen without automating a real Google flow.
 *
 * SAFETY — this is an auth bypass, so it is defended in depth:
 *   1. It is mounted ONLY when `AUTH_MODE === 'test'` (see `Server`).
 *   2. `TestHooks.authenticate` independently refuses unless
 *      `AUTH_MODE === 'test'`.
 *   3. `Server` throws on boot if `AUTH_MODE === 'test'` while
 *      `NODE_ENV === 'production'` — with ONE exception, below.
 *   4. If `TEST_AUTH_TOKEN` is set, requests must present it in the
 *      `X-Test-Auth` header.
 *
 * ⚠⚠ **The one exception: the bench hour (data-capacity D9).** Production
 * boots in test mode only when `TEST_AUTH_TOKEN` is 32+ characters AND
 * `BENCH_LOGIN_UNTIL` is a time in the future, no more than three hours
 * ahead ({@link TestAuthRoutes.benchWindow}); otherwise it throws as
 * before. Then `Server` calls {@link TestAuthRoutes.setupSignInOnly}, not
 * `setup`: `/auth/test-login` ALONE is mounted (none of the other test
 * routes exists), the token is REQUIRED on every request (401 without),
 * it mints ordinary players only (a body asking for a grant, a spawn or
 * more than one character is 400), and after the closing time it answers
 * 404 with no restart. The two variables go into the box's `.env` by hand
 * for the hour and never into SSM, so the next deploy erases them. ⛔ This
 * exception is fenced by its unit tests; widening it (another route,
 * another grant) is a design change, not an edit.
 *
 * The login endpoint reaches the SAME session state as the real OAuth
 * path (`session.passport.user = { id }`, set via `req.login`), so
 * `/auth/status`, `req.isAuthenticated()`, and the WebSocket upgrade's
 * `session.passport.user.id` check all work with no other changes.
 *
 * ⭐⭐ **Why the clock is a ROUTE and not a verb.** A game day is about
 * five real hours and forty minutes, so a seasonal system is
 * unobservable to any test that finishes. The taps build first reached for the `eval` sandbox, which
 * was a category error twice over: it dressed scaffolding as an in-world
 * authoring act, and it could not work anyway — an `eval` always runs
 * inside a sandbox boundary (a quarantined circle, or a parcel-bound
 * jurisdiction) and a GLOBAL clock jump is the one thing a bounded
 * context must not be allowed to do. ⛔ Nothing in the game moves the
 * realm's clock. The harness does, from outside the fiction, here.
 */

import { timingSafeEqual } from 'crypto';
import type { Express, Request, Response } from 'express';
import type { Application } from '../../backend/Application';
import { TestHooks, type TestLinkedAccounts, type TestCast } from '../../backend/TestHooks';
import { AuthRoutes } from './AuthRoutes';
import { PassportConfig } from './PassportConfig';
import { Refusal } from '../../mud/lib/errors';
import type { VoteSecrecy } from '../../mud/lib/vote/Vote';
import { FrontRoutes } from '../../backend/FrontRoutes';

/** The bench hour's opening (data-capacity D9): the token, and when it closes. */
export interface BenchWindow {
  token: string;
  /** Epoch milliseconds; at and after it, the sign-in answers 404. */
  until: number;
}

/** The shortest token the bench hour accepts. */
const BENCH_TOKEN_MIN = 32;
/** The furthest ahead the bench hour may close. */
const BENCH_MAX_AHEAD_MS = 3 * 60 * 60 * 1000;
/** What a bench sign-in may not ask for: a grant, a spawn, a stream, a linked account, an age. */
const BENCH_REFUSED = [
  'wizard', 'offices', 'committees', 'parcels', 'vacate',
  'streamer', 'linked', 'accountAgeS', 'startLocation', 'over13',
] as const;

export class TestAuthRoutes {
  /**
   * Whether a configured `TEST_AUTH_TOKEN` refuses what the request
   * presented. Read at the REQUEST, not captured at module load, so the
   * token a process runs with is the one it checks (and a unit test sets it
   * with `vi.stubEnv` instead of re-importing the module graph — #351).
   */
  private static tokenRefuses(presented: unknown): boolean {
    const token = process.env.TEST_AUTH_TOKEN;
    return Boolean(token) && presented !== token;
  }

  /**
   * Mount the test-login route. Call only from the `AUTH_MODE === 'test'`
   * branch in `Server`.
   *
   * @param app - Express application
   * @param application - the Application the gated `TestHooks.authenticate` mints into
   */
  public static setup(app: Express, application: Application): void {
    app.post('/auth/test-login', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      TestAuthRoutes.signIn(application, req, res);
    });
    TestAuthRoutes.setupHarness(app, application);
  }

  /**
   * ⚠ Whether this boot may run test mode, and on what terms (D9). Outside
   * production: null — every test route mounts as ever. In production: the
   * bench window when `TEST_AUTH_TOKEN` is 32+ characters and
   * `BENCH_LOGIN_UNTIL` is a time no more than three hours ahead; otherwise it
   * THROWS, naming what is missing. ⚠ A closing time already PAST is not a
   * refusal: it is a window that has closed, and a restart after the hour
   * (a crash, a reboot, a forgotten close) must still boot the live world —
   * `setupSignInOnly` then mounts nothing (finalize audit, 2026-12-10).
   */
  public static benchWindow(env: NodeJS.ProcessEnv, now: number): BenchWindow | null {
    if (env.NODE_ENV !== 'production') return null;
    const missing: string[] = [];
    const token = env.TEST_AUTH_TOKEN ?? '';
    if (!token) missing.push('TEST_AUTH_TOKEN is not set');
    else if (token.length < BENCH_TOKEN_MIN) {
      missing.push(`TEST_AUTH_TOKEN is shorter than ${BENCH_TOKEN_MIN} characters`);
    }
    const raw = env.BENCH_LOGIN_UNTIL ?? '';
    const until = Date.parse(raw);
    if (!raw) missing.push('BENCH_LOGIN_UNTIL is not set');
    else if (Number.isNaN(until)) missing.push(`BENCH_LOGIN_UNTIL is not a time: ${raw}`);
    else if (until - now > BENCH_MAX_AHEAD_MS) {
      missing.push(`BENCH_LOGIN_UNTIL is more than three hours ahead: ${raw}`);
    }
    if (missing.length > 0) {
      throw new Error(
        `Server: refusing to boot — AUTH_MODE=test with NODE_ENV=production opens only the bench sign-in, ` +
          `which needs TEST_AUTH_TOKEN (${BENCH_TOKEN_MIN}+ characters) and BENCH_LOGIN_UNTIL ` +
          `(a time within the next three hours): ${missing.join('; ')}`
      );
    }
    return { token, until };
  }

  /**
   * ⚠⚠ The bench hour (D9): mount `/auth/test-login` ALONE, for production.
   * The token is required on every request (401 without it); a body that
   * asks for a grant, a spawn or more than one character is 400; at and
   * after `window.until` the route answers 404. One loud line at boot with
   * the closing time, and again when it closes.
   */
  public static setupSignInOnly(app: Express, application: Application, window: BenchWindow): void {
    const closes = new Date(window.until).toISOString();
    if (Date.now() >= window.until) {
      console.warn(
        `Server: ⚠⚠ BENCH SIGN-IN CLOSED — its time (${new Date(window.until).toISOString()}) passed before this boot; ` +
          'nothing is mounted. Remove AUTH_MODE, TEST_AUTH_TOKEN and BENCH_LOGIN_UNTIL from the env file.'
      );
      return;
    }
    console.warn(
      `Server: ⚠⚠ BENCH SIGN-IN OPEN — /auth/test-login alone, token required, ordinary players only, until ${closes}`
    );
    const timer = setTimeout(() => {
      console.warn(`Server: ⚠⚠ BENCH SIGN-IN CLOSED at ${closes} — /auth/test-login now answers 404`);
    }, Math.max(0, window.until - Date.now()));
    // The announcement never holds the process open.
    timer.unref();

    app.post('/auth/test-login', (req: Request, res: Response) => {
      if (Date.now() >= window.until) {
        res.status(404).json({ error: 'not found' });
        return;
      }
      const sent = Buffer.from(req.get('x-test-auth') ?? '');
      const want = Buffer.from(window.token);
      if (sent.length !== want.length || !timingSafeEqual(sent, want)) {
        res.status(401).json({ error: 'the bench sign-in needs its token' });
        return;
      }
      const body = (req.body ?? {}) as Record<string, unknown>;
      const asked = BENCH_REFUSED.filter((k) => body[k] !== undefined);
      if (asked.length > 0) {
        res.status(400).json({ error: `the bench sign-in mints ordinary players only; refused: ${asked.join(', ')}` });
        return;
      }
      if ((body.characters !== undefined && body.characters !== 1) || (body.character !== undefined && body.character !== 0)) {
        res.status(400).json({ error: 'the bench sign-in mints one character only' });
        return;
      }
      TestAuthRoutes.signIn(application, req, res);
    });
  }

  /** The sign-in itself, after the caller's token check: read the body, mint, log in. */
  private static signIn(application: Application, req: Request, res: Response): void {
    const body = req.body as
      | {
          handle?: unknown;
          withCharacter?: unknown;
          startLocation?: unknown;
          wizard?: unknown;
          parcels?: unknown;
          committees?: unknown;
          offices?: unknown;
          streamer?: unknown;
          linked?: unknown;
          characters?: unknown;
          character?: unknown;
          accountAgeS?: unknown;
          vacate?: unknown;
          over13?: unknown;
          surname?: unknown;
          name?: unknown;
        }
      | undefined;
    const handle = String(body?.handle ?? 'default');
    // Opt-in: provision a ready-to-play character so in-world E2E
    // tests skip char-gen. Char-gen specs omit it (0 chars → intake).
    const withCharacter = body?.withCharacter === true;
    // Optional spawn override (e.g. a stable singleton room) so
    // co-location E2E tests bypass the elastic lounge Warren. Ignored
    // unless `withCharacter` provisions a fresh avatar.
    const startLocation =
      typeof body?.startLocation === 'string'
        ? body.startLocation
        : undefined;
    // Opt-in wizard axis — authoring TypeScript (eval, a .ts write), and
    // nothing else: it confers NO title (wizard-axis D13).
    const wizard = body?.wizard === true;
    // ⭐ Title to stage in: `eval --parcel <it>` as its holder could
    // (TestHooks.#grantParcels — a transfer, not a bypass).
    const parcels = body?.parcels;
    if (
      parcels !== undefined &&
      !(
        Array.isArray(parcels) &&
        parcels.every((p) => typeof p === 'string' && p.startsWith('/'))
      )
    ) {
      res
        .status(400)
        .json({ error: 'parcels must be an array of /-rooted paths' });
      return;
    }

    // ⭐ Authority is a SEAT: the committees over these extents
    // (`<extent>[:owner]`) and these offices (wizard-axis D13).
    const committees = body?.committees;
    const offices = body?.offices;
    const isStrings = (v: unknown, rooted: boolean): boolean =>
      Array.isArray(v) &&
      v.every((x) => typeof x === 'string' && (!rooted || x.startsWith('/')));
    if (committees !== undefined && !isStrings(committees, true)) {
      res.status(400).json({
        error: 'committees must be an array of /-rooted extents (`:owner` to own)',
      });
      return;
    }
    if (offices !== undefined && !isStrings(offices, false)) {
      res.status(400).json({ error: 'offices must be an array of office keys' });
      return;
    }
    // Offices to empty first (archive D36) — a seat no verb vacates.
    const vacate = body?.vacate;
    if (vacate !== undefined && !isStrings(vacate, false)) {
      res.status(400).json({ error: 'vacate must be an array of office keys' });
      return;
    }

    // ⭐ Synthetic linked carrier accounts (stream arrival A-12).
    const linkedRaw = (body?.linked ?? {}) as Record<string, unknown>;
    const linked: TestLinkedAccounts = {};
    for (const k of ['twitch', 'kick', 'youtube'] as const) {
      const v = linkedRaw[k];
      if (typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v)) linked[k] = v;
    }
    // A GitLab link by its verified email (standing plan drive step 14).
    const gitlab = linkedRaw.gitlab;
    if (typeof gitlab === 'string' && /^[A-Za-z0-9._+-]{1,64}@[A-Za-z0-9.-]{1,128}$/.test(gitlab)) linked.gitlab = gitlab;

    // ⭐ A second character (front-page-sources W7): how many the account
    // has, and which one this login's options apply to and plays.
    // Up to four characters, so an index is 0–3 and a count 1–4.
    const MAX_CHARACTERS = 4;
    const inRange = (v: unknown, lo: number, hi: number): v is number =>
      typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
    const count = (v: unknown): v is number => inRange(v, 1, MAX_CHARACTERS);
    const index = (v: unknown): v is number => inRange(v, 0, MAX_CHARACTERS - 1);
    if (body?.characters !== undefined && !count(body.characters)) {
      res.status(400).json({ error: `characters must be 1–${MAX_CHARACTERS}` });
      return;
    }
    if (body?.character !== undefined && !index(body.character)) {
      res.status(400).json({ error: `character must be an index 0–${MAX_CHARACTERS - 1}` });
      return;
    }
    // How old the account is, in seconds (moderation W6: automod's first hour).
    const ageOk = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10 * 365 * 86_400;
    if (body?.accountAgeS !== undefined && !ageOk(body.accountAgeS)) {
      res.status(400).json({ error: 'accountAgeS must be a number of seconds, 0 to ten years' });
      return;
    }
    // A given name and a surname for the first character (forums W12): a
    // demo person has a full name. Each a name of letters, at most 32.
    const nameOk = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z][A-Za-z' -]{0,31}$/.test(v);
    const given = body?.name;
    const surname = body?.surname;
    if ((given !== undefined && !nameOk(given)) || (surname !== undefined && !nameOk(surname))) {
      res.status(400).json({ error: 'name and surname must each be a name of letters, at most 32' });
      return;
    }
    const cast: TestCast = {
      ...(nameOk(given) ? { name: given } : {}),
      ...(nameOk(surname) ? { surname } : {}),
      ...(count(body?.characters) ? { characters: body.characters } : {}),
      ...(index(body?.character) ? { character: body.character } : {}),
      ...(ageOk(body?.accountAgeS) ? { accountAgeS: body.accountAgeS } : {}),
      ...(Array.isArray(vacate) ? { vacate: vacate as string[] } : {}),
      // ⭐ `over13: false` stages an account made before the age question
      // (front-page D13); anything else answers 13 or older.
      ...(body?.over13 === false ? { over13: false } : {}),
    };

    void TestHooks.authenticate(
      application,
      handle,
      (err, user) => {
        // ⭐ A refused sign-up (a network ban, moderation D7) is a 403
        // naming its reason — the drive asserts it.
        if (err instanceof Refusal) {
          res.status(403).json({ error: `test-login refused: ${err.reason}`, refused: err.reason });
          return;
        }
        if (err || !user) {
          console.error('TestAuthRoutes: test-login failed:', err);
          // The message, not a bare 500 — a wrong parcel names the right one.
          res.status(500).json({
            error:
              err instanceof Error
                ? `test-login failed: ${err.message}`
                : 'test-login failed',
          });
          return;
        }
        // Establish the real Passport session (sets
        // session.passport.user = { id }), then return status.
        req.login(user, (loginErr) => {
          if (loginErr) {
            console.error('TestAuthRoutes: req.login failed:', loginErr);
            res.status(500).json({ error: 'session establishment failed' });
            return;
          }
          res.json({
            isAuthenticated: true,
            user: { id: user.id },
            ...(user.playerId ? { playerId: user.playerId } : {}),
          });
        });
      },
      withCharacter,
      startLocation,
      wizard,
      (parcels as string[] | undefined) ?? [],
      (committees as string[] | undefined) ?? [],
      (offices as string[] | undefined) ?? [],
      // ⭐ A broadcaster (stream arrival A2): a program named for the
      // handle, created and run by the character — typed, not granted.
      body?.streamer === true,
      linked,
      cast,
      // The forged `X-Forwarded-For` a drive sends (test world only) is
      // the sign-up address, as behind the real proxy.
      PassportConfig.clientIpOf(req)
    );
  }

  /** Every test route but the sign-in: mounted outside production only. */
  private static setupHarness(app: Express, application: Application): void {
    // ⭐ The sign-in RETURN (stream arrival D8): a real navigation back to the
    // client, the way a provider's callback lands — signed in as
    // `test-login` signs in, then the SAME `AuthRoutes.finishSignIn`. The
    // browser walk routes `/auth/<provider>` here with a 302, so the page
    // really leaves and really comes back. No seam that `fetch`es can test
    // that the client resumes from its own tab storage. A navigation sends
    // no header, so a configured token rides the query.
    app.get('/auth/test-return', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.query.token)) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const handle = typeof req.query.handle === 'string' ? req.query.handle : 'default';
      const provider = req.query.provider;
      if (provider !== 'google' && provider !== 'twitch' && provider !== 'kick') {
        res.status(400).json({ error: 'provider must be google, twitch or kick' });
        return;
      }
      const withCharacter = req.query.character === '1';
      void TestHooks.authenticate(
        application,
        handle,
        (err, user) => {
          // A new person who has not answered (front-page D85): back to the
          // page's question, no account made — as a provider's callback does.
          if (!err && !user) {
            AuthRoutes.finishUnanswered(res, req.query.popup === '1');
            return;
          }
          if (err || !user) {
            console.error('TestAuthRoutes: test-return failed:', err);
            res.status(500).json({ error: 'test-return failed' });
            return;
          }
          req.login(user, (loginErr) => {
            if (loginErr) {
              console.error('TestAuthRoutes: req.login failed:', loginErr);
              res.status(500).json({ error: 'session establishment failed' });
              return;
            }
            // ⭐ `popup=1` (front-page D16): the walk's popup comes back the
            // way a provider's popup does, its flag riding the return.
            AuthRoutes.finishSignIn(res, provider, req.query.popup === '1');
          });
        },
        withCharacter,
        undefined,
        false,
        [],
        [],
        [],
        false,
        {},
        { unanswered: req.query.over13 !== '1' }
      );
    });

    // ⭐ The trackers, recounted (sweep-2 PG4) — a read; nothing is mended.
    app.post('/auth/test-recount', async (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const names = (req.body as { trackers?: unknown } | undefined)?.trackers;
      if (!Array.isArray(names) || !names.every((n): n is string => typeof n === 'string')) {
        res.status(400).json({ error: 'trackers must be a list of names' });
        return;
      }
      try {
        res.json(await TestHooks.recount(names));
      } catch (err) {
        console.error('TestAuthRoutes: test-recount failed:', err);
        res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
      }
    });

    // ⭐ The clock. Same mount gate, same token check, and
    // `TestHooks.advanceClock` refuses independently on `AUTH_MODE`
    // while `WorldClockApi.advance` refuses independently on
    // `@TestOnly` — three questions, three gates.
    app.post('/auth/test-clock', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = req.body as
        | { advance?: unknown; soak?: unknown; wall?: unknown }
        | undefined;
      const advance = body?.advance;
      // ⭐ `wall` moves the WALL clock (front-page D7) — seconds, no cap:
      // nothing fires, the game clock stays. Never with `advance`.
      if (body?.wall !== undefined) {
        const wall = body.wall;
        if (typeof wall !== 'number' || !Number.isFinite(wall) || wall <= 0 || advance !== undefined) {
          res.status(400).json({ error: 'wall must be a positive number of seconds, alone' });
          return;
        }
        try {
          res.json(TestHooks.advanceWallClock(wall));
        } catch (err) {
          console.error('TestAuthRoutes: test-clock wall failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
      // No `advance` is a pure READ, which is what a drive uses to
      // assert the jump landed — and, with `scale`, to turn a game span
      // into the real wait it takes; `wallNow` is the wall clock's read.
      if (advance === undefined) {
        try {
          res.json({ now: TestHooks.clockNow(), scale: TestHooks.clockScale(), wallNow: TestHooks.wallNow() });
        } catch (err) {
          console.error('TestAuthRoutes: test-clock read failed:', err);
          res.status(500).json({ error: String(err) });
        }
        return;
      }
      if (typeof advance !== 'string') {
        res.status(400).json({ error: 'advance must be a duration string' });
        return;
      }
      // ⛔ `soak: true` is sent only by the wire harness under `pnpm
      // wire:soak`; without it a jump past one game day is refused as a
      // span step (TestHarnessApi.advanceClock, the one place).
      void TestHooks.advanceClock(advance, { soak: body?.soak === true })
        .then((moved) => res.json(moved))
        .catch((err: unknown) => {
          // ⚠ The MESSAGE goes back, not a bare 500. A refusal here is
          // `@TestOnly`'s, the span rule's, or the clock's own (a paused
          // clock, a duration it cannot parse), and each says exactly what is
          // wrong — losing that is how the eval route stayed
          // undiagnosed for three review rounds.
          console.error('TestAuthRoutes: test-clock failed:', err);
          res
            .status(500)
            .json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ The front page at a staged instant (front-page-sources D30).
    // The calendar and the next show are WALL time, which no clock route
    // moves, so a drive asks for the same anonymous body computed at
    // `now` (epoch ms) — the real route's own fan-out, with no memo. Same
    // mount gate and token check as its siblings; every other key is the
    // real route's to judge.
    app.get('/auth/test-front', async (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const { now, ...rest } = req.query as Record<string, unknown>;
      const nowMs = typeof now === 'string' ? Number(now) : NaN;
      if (!Number.isFinite(nowMs)) {
        res.status(400).json({ error: 'now must be epoch milliseconds' });
        return;
      }
      const query = FrontRoutes.parseQuery(rest, res);
      if (!query) return;
      res.json(await FrontRoutes.answer(query, { nowMs, memo: false }));
    });

    // ⭐ The staged Twitch (moderation-go-live N19): `{op, ...spec}` — see
    // `TestHooks.stageTwitch`. The running relay talks to a fake Twitch
    // over `TwitchClient`'s injected transport; this drives Twitch's side.
    app.post('/auth/test-twitch', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (typeof body.op !== 'string') {
        res.status(400).json({ error: "test-twitch wants {op: 'install' | 'say' | 'delete' | 'clear' | 'support' | 'followers' | 'mods' | 'calls' | 'state', ...}" });
        return;
      }
      void TestHooks.stageTwitch(body.op, body)
        .then((report) => res.json(report))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-twitch failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ The staged Kick and YouTube (broadcast W5): `{service, op, ...spec}`
    // — see `TestHooks.stageSupport`. The running readers talk to fakes over
    // their clients' injected transports; this drives the platforms' side.
    app.post('/auth/test-platform', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (typeof body.service !== 'string' || typeof body.op !== 'string') {
        res.status(400).json({ error: "test-platform wants {service: 'kick' | 'youtube', op: 'install' | 'event' | 'state', ...}" });
        return;
      }
      void TestHooks.stageSupport(body.service, body.op, body)
        .then((report) => res.json(report))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-platform failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ The weather pin. `type` present → pin; absent or null → unpin.
    // `scope` is a place's or a Locality's template path; the pin lands
    // on the covering Locality (TestHarnessApi.pinWeather).
    app.post('/auth/test-weather', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = req.body as
        | { scope?: unknown; type?: unknown; mode?: unknown }
        | undefined;
      const scope = body?.scope;
      const type = body?.type ?? null;
      const mode = body?.mode ?? 'frozen';
      if (
        typeof scope !== 'string' ||
        (type !== null && typeof type !== 'string') ||
        (mode !== 'frozen' && mode !== 'alive')
      ) {
        res.status(400).json({
          error:
            "test-weather wants {scope: '/path', type?: kind | null, mode?: 'frozen' | 'alive'}",
        });
        return;
      }
      void TestHooks.pinWeather(scope, type, mode)
        .then((report) => res.json(report))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-weather failed:', err);
          res
            .status(500)
            .json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ A ship staged: `{ship: '/row/path' | '<kind>/<serial>',
    // at?: {node} | {frame, cite}, hull?: band, bilgeL?: L, sleptDays?: n,
    // settling?: true}` —
    // put lying where and as the drive needs her, never sailed there.
    app.post('/auth/test-ship', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = req.body as
        | { ship?: unknown; at?: unknown; hull?: unknown; bilgeL?: unknown; sleptDays?: unknown; settling?: unknown }
        | undefined;
      const ship = body?.ship;
      const at = body?.at as { node?: unknown; frame?: unknown; cite?: unknown } | undefined;
      const place =
        at && typeof at.node === 'string'
          ? { node: at.node }
          : at && typeof at.frame === 'string' && typeof at.cite === 'string'
            ? { frame: at.frame, cite: at.cite }
            : null;
      const spec: Parameters<typeof TestHooks.stageShip>[1] = {};
      if (place !== null) spec.at = place;
      if (typeof body?.hull === 'string') spec.hull = body.hull;
      if (typeof body?.bilgeL === 'number') spec.bilgeL = body.bilgeL;
      if (typeof body?.sleptDays === 'number') spec.sleptDays = body.sleptDays;
      if (body?.settling === true) spec.settling = true;
      const badAt = at !== undefined && place === null;
      // An empty spec stands her up where she lies, with her rooms.
      if (typeof ship !== 'string' || ship === '' || badAt) {
        res.status(400).json({
          error:
            "test-ship wants {ship: '/row/path', at?: {node: '/path'} | {frame: '/path', cite: '…'}, " +
            'hull?: band, bilgeL?: liters, sleptDays?: days, settling?: true} — none of them stands her up where she lies',
        });
        return;
      }
      void TestHooks.stageShip(ship, spec)
        .then((report) => res.json(report))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-ship failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ A test character fed and watered (the meals between a drive's
    // checkpoints) — a route for the clock's reason: a parcel-bound `eval`
    // may not read the biome the body's reconcile reads.
    app.post('/auth/test-nourish', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const asked = req.body as { handle?: unknown; floor?: unknown } | undefined;
      const handle = asked?.handle;
      if (typeof handle !== 'string' || handle === '') {
        res.status(400).json({ error: 'handle must be a string' });
        return;
      }
      // ⭐ `floor` (a percent): the soak harness's keep-alive (#296) — only a
      // reserve under it is topped up, and the answer says if the body lives.
      // A floor is one percent for every reserve, or one per reserve
      // (`{ hydration: 81 }`) — what would not last the jump ahead.
      const floor = asked?.floor;
      const pct = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 100;
      const perReserve =
        floor !== null &&
        typeof floor === 'object' &&
        Object.entries(floor).every(([k, v]) => ['satiation', 'hydration', 'vitamin-c'].includes(k) && pct(v));
      if (floor !== undefined && !pct(floor) && !perReserve) {
        res.status(400).json({ error: 'floor must be a percent, 0–100, or {satiation|hydration|vitamin-c: percent}' });
        return;
      }
      try {
        res.json(
          TestHooks.nourishCharacter(
            handle,
            floor === undefined ? {} : { floorPct: floor as number | Partial<Record<'satiation' | 'hydration' | 'vitamin-c', number>> },
          ),
        );
      } catch (err) {
        console.error('TestAuthRoutes: test-nourish failed:', err);
        res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
      }
    });

    // ⭐ A body tired to a level (organism-sleep D19): the sleep stock set,
    // brought current, a beat asked — every staged sleep step is `short`.
    app.post('/auth/test-tire', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = req.body as { body?: unknown; pct?: unknown } | undefined;
      if (typeof body?.body !== 'string' || body.body === '' || typeof body.pct !== 'number') {
        res.status(400).json({ error: 'test-tire wants {body: handle, pct: 0–100}' });
        return;
      }
      void TestHooks.tireBody(body.body, body.pct)
        .then((report) => res.json(report))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-tire failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ Staging (water-supply): one authored mutator on one Stuff, by
    // path — the state a drive cannot reach by playing (an aquifer drawn
    // low, an outfall loaded). A parcel-bound `eval` may not reach a
    // realm-level Idea, which is right; this is the harness's door.
    app.post('/auth/test-stage', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = req.body as { path?: unknown; method?: unknown; args?: unknown } | undefined;
      const method = body?.method ?? null;
      if (typeof body?.path !== 'string' || (method !== null && typeof method !== 'string')) {
        res.status(400).json({ error: 'test-stage wants {path, method?, args?: []}' });
        return;
      }
      const args = body.args === undefined ? [] : body.args;
      if (!Array.isArray(args)) {
        res.status(400).json({ error: 'args, when given, must be an array' });
        return;
      }
      TestHooks.stage(body.path, method, args)
        .then((report) => res.json(report))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-stage failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ A place let go on demand (lazy places): what a drive cannot wait half
    // an hour for. The vetoes are the sweep's own, and the answer says which held.
    app.post('/auth/test-evict', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const path = ((req.body ?? {}) as { path?: unknown }).path;
      if (typeof path !== 'string') {
        res.status(400).json({ error: 'test-evict wants {path}' });
        return;
      }
      TestHooks.evict(path)
        .then((report) => res.json(report))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-evict failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ Purge what wire runs left (test-world-lifecycle D4): the wire
    // runner calls it when a run starts (a crashed run's leftovers) and
    // before it stops the world. Inside the world, because a kept world's
    // caches (bodies, the group cache, balances, the roster) would re-write
    // a delete made underneath them.
    app.post('/auth/test-purge', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      TestHooks.purgeLitter()
        .then((report) => res.json(report))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-purge failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ The Capital House count's staged twin (capital-faucet W5).
    app.post('/auth/test-capital-count', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const handles = ((req.body ?? {}) as { handles?: unknown }).handles;
      if (!Array.isArray(handles) || !handles.every((h) => typeof h === 'string')) {
        res.status(400).json({ error: 'test-capital-count wants {handles: string[]}' });
        return;
      }
      TestHooks.capitalCount(handles as string[])
        .then((report) => res.json(report))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-capital-count failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ Force the nightly reset now (capital-faucet W5): the staged twin of
    // the night — what the kept collections survive.
    app.post('/auth/test-force-reset', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      TestHooks.forceReset()
        .then((report) => res.json(report))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-force-reset failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ Stage an outage (failure-model D8): the next N record reads or
    // writes fail as a lost connection would.
    app.post('/auth/test-datastore-fail', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const calls = (req.body as { calls?: unknown } | undefined)?.calls ?? 1;
      if (typeof calls !== 'number' || !Number.isInteger(calls) || calls < 0) {
        res.status(400).json({ error: 'calls must be a whole number' });
        return;
      }
      try {
        res.json(TestHooks.failDatastore(calls));
      } catch (err) {
        console.error('TestAuthRoutes: test-datastore-fail failed:', err);
        res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
      }
    });

    // ⭐ Refuse a character's saves, and save a batch (persistence-model D10).
    app.post('/auth/test-save-fail', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = (req.body ?? {}) as { name?: unknown; on?: unknown };
      if (typeof body.name !== 'string' || typeof body.on !== 'boolean') {
        res.status(400).json({ error: 'name (a string) and on (a boolean) are required' });
        return;
      }
      TestHooks.failSavesOf(body.name, body.on)
        .then((r) => res.json(r))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-save-fail failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });
    app.post('/auth/test-save', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const names = (req.body as { names?: unknown } | undefined)?.names;
      if (!Array.isArray(names) || !names.every((n) => typeof n === 'string')) {
        res.status(400).json({ error: 'names must be a list of names' });
        return;
      }
      TestHooks.saveBatch(names as string[])
        .then((r) => res.json(r))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-save failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ Force a bad row past its validator (failure-model D6) — what the
    // drive needs to see a content error reach the player and its keeper.
    app.post('/auth/test-force-document', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = req.body as { path?: unknown; kind?: unknown; data?: unknown } | undefined;
      if (typeof body?.path !== 'string' || typeof body.kind !== 'string' || typeof body.data !== 'object' || body.data === null) {
        res.status(400).json({ error: 'test-force-document wants {path, kind, data: {}}' });
        return;
      }
      TestHooks.forceDocument(body.path, body.kind, body.data as Record<string, unknown>)
        .then((report) => res.json(report))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-force-document failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ A holder-snapshot record written as given (money-sweep D9): a
    // doubled record or an unreadable one, for the boot audit to meet.
    app.post('/auth/test-force-snapshot', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = req.body as { scope?: unknown; owner?: unknown; state?: unknown } | undefined;
      if (typeof body?.scope !== 'string' || body.scope === '' || typeof body.owner !== 'string' || body.owner === '' || !('state' in body)) {
        res.status(400).json({ error: 'test-force-snapshot wants {scope, owner, state}' });
        return;
      }
      TestHooks.forceSnapshot(body.scope, body.owner, body.state)
        .then((report) => res.json(report))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-force-snapshot failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ A test character arrives as a newcomer does — the Arrival Note's
    // coin in hand (a walk's real cash, where `reserve override` is only
    // ledger money the till rightly refuses to pay out).
    app.post('/auth/test-arrive', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const handle = (req.body as { handle?: unknown } | undefined)?.handle;
      if (typeof handle !== 'string' || handle === '') {
        res.status(400).json({ error: 'handle must be a string' });
        return;
      }
      TestHooks.arriveCharacter(handle)
        .then((result) => res.json(result))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-arrive failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ Whether a body has left the world — what a drive's sign-out waits on
    // (#190), instead of a guess at how long a save takes.
    app.post('/auth/test-left', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const identity = (req.body as { identity?: unknown } | undefined)?.identity;
      if (typeof identity !== 'string' || !identity.startsWith('/')) {
        res.status(400).json({ error: 'identity must be a body\'s identity path' });
        return;
      }
      TestHooks.hasLeftWorld(identity)
        .then((left) => res.json({ left }))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-left failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ A poll opened in a named secrecy mode, asked by a test character
    // (privacy-holes: the modes no command offers yet), and a vote's stored
    // ballot rows read back exactly as stored — the drive's staging of
    // `VoteApi.askForTest` / `storedBallotsForTest`, which eval never binds.
    app.post('/auth/test-vote', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = req.body as { handle?: unknown; question?: unknown; answers?: unknown; secrecy?: unknown } | undefined;
      const answers = body?.answers;
      if (
        typeof body?.handle !== 'string' || typeof body.question !== 'string' || typeof body.secrecy !== 'string' ||
        !Array.isArray(answers) || !answers.every((x) => typeof x === 'string')
      ) {
        res.status(400).json({ error: 'test-vote wants {handle, question, answers: [string], secrecy}' });
        return;
      }
      TestHooks.askVoteForTest(body.handle, body.question, answers as string[], body.secrecy as VoteSecrecy)
        .then((result) => res.json(result))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-vote failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ Staged standing (floor D31): `{handle, stock, scalar}` — a scalar,
    // or `null` to clear. Same mount gate and token check as its siblings;
    // `TestHooks.stageStanding` refuses independently on `AUTH_MODE`, and
    // `StandingApi.stageStandingForTest` on `@TestOnly`.
    app.post('/auth/test-standing', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = req.body as { handle?: unknown; stock?: unknown; scalar?: unknown } | undefined;
      const stock = body?.stock;
      const scalar = body?.scalar;
      if (
        typeof body?.handle !== 'string' || body.handle === '' ||
        (stock !== 'consumer' && stock !== 'capital' && stock !== 'labor') ||
        (scalar !== null && (typeof scalar !== 'number' || !Number.isFinite(scalar)))
      ) {
        res.status(400).json({ error: "test-standing wants {handle, stock: 'consumer' | 'capital' | 'labor', scalar: number | null}" });
        return;
      }
      try {
        res.json(TestHooks.stageStanding(body.handle, stock, scalar));
      } catch (err) {
        console.error('TestAuthRoutes: test-standing failed:', err);
        res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
      }
    });

    // ⭐ Staged authorship (standing plan D30, drive step 13): `{path,
    // shares: [{handle | holder, weight}]}` — who a content path credits,
    // in place of git's. `shares: []` clears. Same mount gate and token
    // check as its siblings; `TestHooks.stageShares` refuses independently
    // on `AUTH_MODE`, and `ProvenanceApi.stageSharesForTest` on `@TestOnly`.
    app.post('/auth/test-shares', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = req.body as { path?: unknown; shares?: unknown } | undefined;
      const shares = Array.isArray(body?.shares) ? (body.shares as unknown[]) : null;
      const valid = shares?.every((s) => {
        const o = s as { handle?: unknown; holder?: unknown; weight?: unknown } | null;
        return (
          !!o && typeof o.weight === 'number' && Number.isFinite(o.weight) && o.weight > 0 &&
          ((typeof o.handle === 'string' && o.handle !== '') !== (typeof o.holder === 'string' && o.holder !== ''))
        );
      });
      if (typeof body?.path !== 'string' || !body.path.startsWith('/') || !shares || !valid) {
        res.status(400).json({ error: 'test-shares wants {path, shares: [{handle | holder, weight > 0}]}' });
        return;
      }
      try {
        res.json(TestHooks.stageShares(body.path, shares as Array<{ handle?: string; holder?: string; weight: number }>));
      } catch (err) {
        console.error('TestAuthRoutes: test-shares failed:', err);
        res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
      }
    });

    app.post('/auth/test-ballots', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const vote = (req.body as { vote?: unknown } | undefined)?.vote;
      if (typeof vote !== 'string' || !vote.startsWith('/')) {
        res.status(400).json({ error: "test-ballots wants {vote: <the vote's path>}" });
        return;
      }
      TestHooks.storedBallotsForTest(vote)
        .then((result) => res.json(result))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-ballots failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    // ⭐ A test character handed a thing (a drive's setup: a winter coat to
    // wear, an ore to smelt) — by name, not dropped from the founder's hands.
    app.post('/auth/test-hand', (req: Request, res: Response) => {
      if (TestAuthRoutes.tokenRefuses(req.get('x-test-auth'))) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      const body = req.body as { handle?: unknown; template?: unknown; data?: unknown } | undefined;
      if (typeof body?.handle !== 'string' || body.handle === '' || typeof body.template !== 'string') {
        res.status(400).json({ error: 'handle and template must be strings' });
        return;
      }
      const data = body.data;
      if (data !== undefined && (typeof data !== 'object' || data === null || Array.isArray(data))) {
        res.status(400).json({ error: 'data, when given, must be an object' });
        return;
      }
      TestHooks.handCharacter(body.handle, body.template, data as Record<string, unknown> | undefined)
        .then((id) => res.json({ id }))
        .catch((err: unknown) => {
          console.error('TestAuthRoutes: test-hand failed:', err);
          res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
        });
    });

    console.warn(
      'TestAuthRoutes: ⚠  /auth/test-login, /auth/test-clock, /auth/test-weather, ' +
        '/auth/test-ship, /auth/test-stage, /auth/test-evict, /auth/test-nourish, /auth/test-tire, /auth/test-arrive, /auth/test-standing and /auth/test-hand are MOUNTED (test seams). Outside production only.'
    );
  }
}

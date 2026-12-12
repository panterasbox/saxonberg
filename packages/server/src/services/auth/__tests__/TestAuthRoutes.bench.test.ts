/**
 * The bench sign-in (data-capacity D9): the ONE way test mode boots under
 * `NODE_ENV=production`. These tests are the fence the plan's risks name —
 * the boot check that refuses everything but a long token and a near
 * closing time, and the sign-in that is alone, token-gated, ordinary-only
 * and closes by itself. `TestHooks.authenticate` is stubbed, so this stays
 * a fast, DB-free unit test, like `TestAuthRoutes.test.ts` beside it.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import express, { type Express } from 'express';
import session from 'express-session';
import passport from 'passport';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { Application } from '../../../backend/Application';
import { AuthRoutes } from '../AuthRoutes';
import { TestAuthRoutes, type BenchWindow } from '../TestAuthRoutes';

vi.mock('../../../backend/TestHooks', () => ({
  TestHooks: {
    authenticate: async (
      _app: unknown,
      handle: string,
      done: (err: unknown, user?: { id: string }) => void
    ) => {
      done(null, { id: `uid-${handle}` });
    },
  },
}));

const TOKEN = 'x'.repeat(32);
const HOUR = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 10, 12, 0);

/** Minimal app mirroring Server's auth middleware, with the bench sign-in alone. */
function benchApp(window: BenchWindow): Express {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(session({ secret: 'test-secret', resave: false, saveUninitialized: false }));
  app.use(passport.initialize());
  app.use(passport.session());
  passport.serializeUser((user, done) => done(null, { id: (user as { id: string }).id }));
  passport.deserializeUser((obj, done) => done(null, obj as Express.User));
  AuthRoutes.setup(app);
  TestAuthRoutes.setupSignInOnly(app, {} as Application, window);
  return app;
}

const prod = (over: Record<string, string | undefined>): NodeJS.ProcessEnv => ({
  NODE_ENV: 'production',
  TEST_AUTH_TOKEN: TOKEN,
  BENCH_LOGIN_UNTIL: new Date(NOW + HOUR).toISOString(),
  ...over,
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the boot check (benchWindow)', () => {
  it('outside production there is no bench: every test route mounts as before', () => {
    expect(TestAuthRoutes.benchWindow({ NODE_ENV: 'development' }, NOW)).toBeNull();
    expect(TestAuthRoutes.benchWindow({}, NOW)).toBeNull();
  });

  it('production with test mode and nothing else throws, naming both', () => {
    expect(() => TestAuthRoutes.benchWindow({ NODE_ENV: 'production' }, NOW)).toThrow(
      /refusing to boot.*TEST_AUTH_TOKEN is not set; BENCH_LOGIN_UNTIL is not set/
    );
  });

  it('a short token throws', () => {
    expect(() => TestAuthRoutes.benchWindow(prod({ TEST_AUTH_TOKEN: 'x'.repeat(31) }), NOW)).toThrow(
      /TEST_AUTH_TOKEN is shorter than 32 characters/
    );
  });

  it('a closing time more than three hours ahead, or not a time, throws', () => {
    const ahead = new Date(NOW + 3 * HOUR + 60_000).toISOString();
    expect(() => TestAuthRoutes.benchWindow(prod({ BENCH_LOGIN_UNTIL: ahead }), NOW)).toThrow(
      /BENCH_LOGIN_UNTIL is more than three hours ahead/
    );
    expect(() => TestAuthRoutes.benchWindow(prod({ BENCH_LOGIN_UNTIL: 'soon' }), NOW)).toThrow(
      /BENCH_LOGIN_UNTIL is not a time/
    );
  });

  it('⚠ a closing time already past still boots (a restart after the hour must not take the live world down)', () => {
    const past = NOW - 60_000;
    expect(TestAuthRoutes.benchWindow(prod({ BENCH_LOGIN_UNTIL: new Date(past).toISOString() }), NOW)).toEqual({
      token: TOKEN,
      until: past,
    });
  });

  it('a long token and a time within three hours open the bench', () => {
    const until = NOW + 3 * HOUR;
    expect(
      TestAuthRoutes.benchWindow(prod({ BENCH_LOGIN_UNTIL: new Date(until).toISOString() }), NOW)
    ).toEqual({ token: TOKEN, until });
  });
});

describe('the bench sign-in (setupSignInOnly)', () => {
  const open = (): BenchWindow => ({ token: TOKEN, until: Date.now() + HOUR });

  it('announces itself loudly with the closing time', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const window = open();
    benchApp(window);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(`BENCH SIGN-IN OPEN — /auth/test-login alone, token required, ordinary players only, until ${new Date(window.until).toISOString()}`)
    );
  });

  it('test-login answers with the token; the other test routes do not exist', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const agent = request.agent(benchApp(open()));
    const login = await agent.post('/auth/test-login').set('x-test-auth', TOKEN).send({ handle: 'bot-1', withCharacter: true });
    expect(login.status).toBe(200);
    expect(login.body.user.id).toBe('uid-bot-1');
    expect((await agent.get('/auth/status')).body.isAuthenticated).toBe(true);
    const clock = await agent.post('/auth/test-clock').set('x-test-auth', TOKEN).send({ advance: '1 hour' });
    expect(clock.status).toBe(404);
    const stage = await agent.post('/auth/test-stage').set('x-test-auth', TOKEN).send({});
    expect(stage.status).toBe(404);
  });

  it('a window already closed at boot mounts nothing and says so', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const app = benchApp({ token: TOKEN, until: Date.now() - 60_000 });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('BENCH SIGN-IN CLOSED — its time'));
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('BENCH SIGN-IN OPEN'));
    const login = await request(app).post('/auth/test-login').set('x-test-auth', TOKEN).send({ handle: 'bot-1' });
    expect(login.status).toBe(404);
  });

  it('no token, or a wrong one, is 401', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const app = benchApp(open());
    expect((await request(app).post('/auth/test-login').send({ handle: 'bot-1' })).status).toBe(401);
    expect((await request(app).post('/auth/test-login').set('x-test-auth', 'y'.repeat(32)).send({ handle: 'bot-1' })).status).toBe(401);
  });

  it('a body asking for a grant, a spawn or more than one character is 400', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const app = benchApp(open());
    const post = (body: Record<string, unknown>) =>
      request(app).post('/auth/test-login').set('x-test-auth', TOKEN).send({ handle: 'bot-1', ...body });
    const wizard = await post({ wizard: true });
    expect(wizard.status).toBe(400);
    expect(wizard.body.error).toMatch(/refused: wizard/);
    for (const body of [
      { offices: ['archivist'] },
      { committees: ['/world'] },
      { parcels: ['/world'] },
      { vacate: ['archivist'] },
      { streamer: true },
      { linked: { twitch: 'bot' } },
      { accountAgeS: 86_400 },
      { startLocation: '/test/somewhere' },
      { characters: 2 },
      { character: 1 },
    ]) {
      expect((await post(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await post({ characters: 1, character: 0 })).status).toBe(200);
  });

  it('after the closing time the route answers 404 with no restart, and says it closed', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const app = benchApp({ token: TOKEN, until: Date.now() + 30 });
    await new Promise((r) => setTimeout(r, 60));
    const late = await request(app).post('/auth/test-login').set('x-test-auth', TOKEN).send({ handle: 'bot-1' });
    expect(late.status).toBe(404);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('BENCH SIGN-IN CLOSED'));
  });
});

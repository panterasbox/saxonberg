/**
 * TestAuthRoutes — verifies the test-auth seam establishes a real
 * session (so `/auth/status` flips to authenticated) without touching
 * Google OAuth or the database. `TestHooks.authenticate` is stubbed, so
 * this stays a fast, DB-free unit test.
 */

import { describe, it, expect, vi } from 'vitest';
import express, { type Express } from 'express';
import session from 'express-session';
import passport from 'passport';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { Application } from '../../../backend/Application';
import { AuthRoutes } from '../AuthRoutes';
import { TestAuthRoutes } from '../TestAuthRoutes';
import { FrontRoutes } from '../../../backend/FrontRoutes';

/** Minimal app mirroring Server's auth middleware; the Application is never touched. */
function makeApp(
  Routes: { setup(app: Express, application: Application): void } = TestAuthRoutes
): Express {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(
    session({
      secret: 'test-secret',
      resave: false,
      saveUninitialized: false,
    })
  );
  app.use(passport.initialize());
  app.use(passport.session());
  // Same serialization PassportConfig uses: store { id }.
  passport.serializeUser((user, done) =>
    done(null, { id: (user as { id: string }).id })
  );
  passport.deserializeUser((obj, done) => done(null, obj as Express.User));

  AuthRoutes.setup(app);
  Routes.setup(app, {} as Application);
  return app;
}

/**
 * Stub that mints a deterministic user id without DB or runRoot. A
 * module mock (not a spy) so the re-import under `vi.resetModules`
 * below sees the same stub.
 */
vi.mock('../../../backend/TestHooks', () => ({
  TestHooks: {
    authenticate: async (
      _app: unknown,
      handle: string,
      done: (err: unknown, user?: { id: string }) => void,
      _withCharacter?: boolean,
      _startLocation?: string,
      _wizard?: boolean,
      parcels: readonly string[] = []
    ) => {
      // The grant itself is TestHooks' (drive step 8); here the route's
      // job: the list reaches the hook, and its refusal comes back.
      if (parcels.includes('/test/realm/dock')) {
        done(new Error("TestHooks: '/test/realm/dock' is not a parcel"));
        return;
      }
      done(null, { id: `uid-${handle}${parcels.length ? `+${parcels.length}` : ''}` });
    },
    // The real cap lives in TestHarnessApi (TestHooks.clock.test.ts and
    // test-harness.test.ts); here only the ROUTE's job is pinned —
    // `soak` passed through, the refusal's words relayed.
    advanceClock: async (duration: string, opts?: { soak?: boolean }) => {
      if (duration === '2 days' && !opts?.soak) {
        throw new Error(
          "test clock: a jump of '2 days' (2.0 game days) is a SPAN step"
        );
      }
      return { before: 0, after: 1, settledMs: 0, quiet: true };
    },
    stageShip: async (ship: string, spec: { at: unknown }) => {
      if (ship === '/test/not-a-ship') throw new Error("testharness ship: '/test/not-a-ship' is not a ship");
      return { ship, frame: '/test/sea', at: spec.at };
    },
    pinWeather: async (scope: string, type: string | null, mode: string) => {
      if (type === 'sideways') throw new Error("testharness weather: 'sideways' is not a weather kind");
      return { locality: scope, pin: type === null ? null : { type, mode } };
    },
  },
}));

describe('TestAuthRoutes', () => {
  it('establishes a session so /auth/status reports authenticated', async () => {
    const agent = request.agent(makeApp());

    // Before login: not authenticated.
    const before = await agent.get('/auth/status');
    expect(before.body.isAuthenticated).toBe(false);

    // test-login mints a session for the requested handle.
    const login = await agent
      .post('/auth/test-login')
      .send({ handle: 'alice' });
    expect(login.status).toBe(200);
    expect(login.body.isAuthenticated).toBe(true);
    expect(login.body.user.id).toBe('uid-alice');

    // The session cookie now flips /auth/status to authenticated, with
    // the same { id } shape the real OAuth path produces.
    const after = await agent.get('/auth/status');
    expect(after.body.isAuthenticated).toBe(true);
    expect(after.body.user.id).toBe('uid-alice');
  });

  it('rejects with 403 when TEST_AUTH_TOKEN is set and the header is missing', async () => {
    vi.resetModules();
    vi.stubEnv('TEST_AUTH_TOKEN', 'sekret');
    // Re-import so the module captures the stubbed token.
    const { TestAuthRoutes: Gated } = await import('../TestAuthRoutes');
    const app = makeApp(Gated);

    const denied = await request(app)
      .post('/auth/test-login')
      .send({ handle: 'alice' });
    expect(denied.status).toBe(403);

    const allowed = await request(app)
      .post('/auth/test-login')
      .set('x-test-auth', 'sekret')
      .send({ handle: 'alice' });
    expect(allowed.status).toBe(200);

    vi.unstubAllEnvs();
  });

  describe('/auth/test-clock — the span rule', () => {
    it('relays the refusal of a jump past a day, in its own words', async () => {
      const res = await request(makeApp())
        .post('/auth/test-clock')
        .send({ advance: '2 days' });
      expect(res.status).toBe(500);
      expect(res.body.error).toMatch(/SPAN step/);
    });

    it('passes soak: true through to the hook', async () => {
      const res = await request(makeApp())
        .post('/auth/test-clock')
        .send({ advance: '2 days', soak: true });
      expect(res.status).toBe(200);
    });

    it('a day is no span', async () => {
      const res = await request(makeApp())
        .post('/auth/test-clock')
        .send({ advance: '1 day' });
      expect(res.status).toBe(200);
    });
  });

  describe('/auth/test-login — characters', () => {
    it('admits what its refusal says: a count 1–4 and an index 0–3', async () => {
      for (const body of [{ characters: 4 }, { characters: 1 }, { character: 3 }, { characters: 4, character: 3 }]) {
        const res = await request(makeApp()).post('/auth/test-login').send({ handle: 'p', ...body });
        expect(res.status, JSON.stringify(body)).toBe(200);
      }
      for (const [body, error] of [
        [{ characters: 0 }, 'characters must be 1–4'],
        [{ characters: 5 }, 'characters must be 1–4'],
        [{ character: 4 }, 'character must be an index 0–3'],
        [{ character: -1 }, 'character must be an index 0–3'],
      ] as const) {
        const res = await request(makeApp()).post('/auth/test-login').send({ handle: 'p', ...body });
        expect(res.status, JSON.stringify(body)).toBe(400);
        expect(res.body.error).toBe(error);
      }
    });
  });

  describe('/auth/test-login — parcels', () => {
    it('refuses a parcels value that is not a list of /-rooted paths', async () => {
      for (const parcels of ['x', [1], ['world/terminus']]) {
        const res = await request(makeApp())
          .post('/auth/test-login')
          .send({ handle: 'p', parcels });
        expect(res.status, JSON.stringify(parcels)).toBe(400);
      }
    });

    it('passes the list to the hook', async () => {
      const res = await request(makeApp())
        .post('/auth/test-login')
        .send({ handle: 'p', parcels: ['/home/other', '/test/realm'] });
      expect(res.status).toBe(200);
      expect(res.body.user.id).toBe('uid-p+2');
    });

    it('relays the hook\'s refusal in its own words', async () => {
      const res = await request(makeApp())
        .post('/auth/test-login')
        .send({ handle: 'p', parcels: ['/test/realm/dock'] });
      expect(res.status).toBe(500);
      expect(res.body.error).toMatch(/is not a parcel/);
    });
  });

  describe('/auth/test-weather', () => {
    it('pins, and unpins with type null', async () => {
      const pin = await request(makeApp())
        .post('/auth/test-weather')
        .send({ scope: '/test/realm', type: 'rain' });
      expect(pin.status).toBe(200);
      expect(pin.body.pin).toEqual({ type: 'rain', mode: 'frozen' });
      const unpin = await request(makeApp())
        .post('/auth/test-weather')
        .send({ scope: '/test/realm', type: null });
      expect(unpin.body.pin).toBeNull();
    });

    it('400 on a malformed body; the refusal in its own words', async () => {
      const bad = await request(makeApp()).post('/auth/test-weather').send({ type: 'rain' });
      expect(bad.status).toBe(400);
      const refused = await request(makeApp())
        .post('/auth/test-weather')
        .send({ scope: '/test/realm', type: 'sideways' });
      expect(refused.status).toBe(500);
      expect(refused.body.error).toMatch(/not a weather kind/);
    });
  });

  describe('/auth/test-ship (harbors P25)', () => {
    it('stages a ship at a node, or at a citation on a frame', async () => {
      const node = await request(makeApp())
        .post('/auth/test-ship')
        .send({ ship: '/test/hesper/structure', at: { node: '/test/sea/bar' } });
      expect(node.status).toBe(200);
      expect(node.body).toMatchObject({ ship: '/test/hesper/structure', at: { node: '/test/sea/bar' } });
      const cite = await request(makeApp())
        .post('/auth/test-ship')
        .send({ ship: '/s', at: { frame: '/test/river', cite: 'estuary-1.2' } });
      expect(cite.body.at).toEqual({ frame: '/test/river', cite: 'estuary-1.2' });
    });

    it('400 on a malformed body; a refusal relayed in its own words', async () => {
      const bad = await request(makeApp()).post('/auth/test-ship').send({ ship: '' });
      expect(bad.status).toBe(400);
      const badAt = await request(makeApp()).post('/auth/test-ship').send({ ship: '/s', at: { nowhere: true } });
      expect(badAt.status).toBe(400);
      const refused = await request(makeApp())
        .post('/auth/test-ship')
        .send({ ship: '/test/not-a-ship', at: { node: '/n' } });
      expect(refused.status).toBe(500);
      expect(refused.body.error).toMatch(/is not a ship/);
    });
  });
});

describe('GET /auth/test-front (front-page-sources D30)', () => {
  it('answers the front page\'s own body at the staged instant, unmemoized', async () => {
    const answer = vi
      .spyOn(FrontRoutes, 'answer')
      .mockResolvedValue({ events: [{ headline: 'Town meeting', date: '2026-12-04' }] });
    const res = await request(makeApp()).get('/auth/test-front?now=1764900000000&watch=cafe-hour&carrier=twitch');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ events: [{ headline: 'Town meeting', date: '2026-12-04' }] });
    expect(answer).toHaveBeenCalledWith(
      { watch: 'cafe-hour', carrier: 'twitch' },
      { nowMs: 1764900000000, memo: false }
    );
    answer.mockRestore();
  });

  it('refuses a missing or bad instant, and the real route\'s unknown keys', async () => {
    const app = makeApp();
    expect((await request(app).get('/auth/test-front')).status).toBe(400);
    expect((await request(app).get('/auth/test-front?now=soon')).status).toBe(400);
    expect((await request(app).get('/auth/test-front?now=1&channel=x')).status).toBe(400);
  });
});

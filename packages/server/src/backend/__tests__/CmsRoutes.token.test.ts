/**
 * The second way in (the MCP build, D2, D3): a personal access token
 * on the five CMS routes, through the same middleware as the session.
 *
 * Proves the transport contract:
 *   - a token call with its character loaded answers as that character's
 *     session does, and the root it runs on carries the token's mark;
 *   - with the character NOT loaded, the op is refused and never runs (you
 *     must be logged in), and a token for character B never acts
 *     as the same account's loaded character A;
 *   - a bearer is a token request and nothing else — a revoked token with
 *     a valid session cookie is a 401, never a fall-through;
 *   - no other route takes a token (git, studio, the CSRF mint, auth status);
 *   - a token write needs no CSRF header; a cookie write still does;
 *   - a `Refusal` comes back 403 `denied` with its reason and its words.
 *
 * Admission (`Backend.admitAccessToken`) and a refusal's wording are
 * stubbed — their logic is `AccessTokenLogic.test.ts`'s; no Mongo.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express, { type Express } from 'express';
import session from 'express-session';
import passport from 'passport';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { CmsRoutes } from '../CmsRoutes';
import { GitRoutes } from '../GitRoutes';
import { StudioRoutes } from '../StudioRoutes';
import { AuthRoutes } from '../../services/auth/AuthRoutes';
import { Backend } from '../Backend';
import { CmsApi, CmsError } from '../../mud/api/cms';
import { GitApi } from '../../mud/api/git';
import { StudioApi } from '../../mud/api/studio';
import { ExecutionContextApi } from '../../mud/api/execution-context';
import { PlayerApi } from '../../mud/api/player';
import { User } from '../../mud/lib/identity/User';
import { Refusal } from '../../mud/lib/errors';
import { AccessToken, type TokenScope } from '../../mud/lib/identity/AccessToken';
import type Avatar from '../../mud/lib/character/Avatar';

const SECRET = 'sbg_' + 'x'.repeat(43);

function makeApp(): Express {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(session({ secret: 'test-secret', resave: false, saveUninitialized: false }));
  app.use(passport.initialize());
  app.use(passport.session());
  passport.serializeUser((user, done) => done(null, { id: (user as { id: string }).id }));
  passport.deserializeUser((obj, done) => done(null, obj as Express.User));
  app.post('/test-login', (req, res) => {
    req.login({ id: 'u-1' } as Express.User, (err) => {
      if (err) {
        res.status(500).json({ error: 'login failed' });
        return;
      }
      res.json({ ok: true });
    });
  });
  CmsRoutes.setup(app);
  GitRoutes.setup(app);
  StudioRoutes.setup(app);
  return app;
}

function fakeAvatar(playerId: string): Avatar {
  return { getPlayerId: () => playerId, getCircleScope: () => null } as unknown as Avatar;
}

/** A token for `playerId` of account `u-1`. */
function tokenFor(playerId: string, scopes: TokenScope[] = ['read', 'write:content']): AccessToken {
  return new AccessToken('f'.repeat(64), {
    playerId,
    userId: 'u-1',
    name: 'laptop',
    scopes,
    extent: null,
    issuedAt: 0,
    expiresAt: Number.MAX_SAFE_INTEGER,
    lastUsedAt: null,
    revokedAt: null,
  });
}

/** Account u-1 holds characters A and B; only `loaded` are in the world. */
function account(loaded: Record<string, Avatar>): void {
  const user = new User();
  user.playerIds = ['A', 'B'];
  vi.spyOn(User, 'findById').mockResolvedValue(user);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((id: string) => loaded[id]);
}

/** What the op saw as acting: the author and the agent mark. */
interface Seen {
  author: unknown;
  agent: unknown;
}

function spyListTree(): Seen[] {
  const seen: Seen[] = [];
  vi.spyOn(CmsApi, 'listTree').mockImplementation(async (backend, path) => {
    seen.push({ author: ExecutionContextApi.getActingAuthor(), agent: ExecutionContextApi.getActingAgent() });
    return { backend, path, entries: [] };
  });
  return seen;
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(Backend, 'wordRefusal').mockImplementation(async (r: Refusal) => `words for ${r.reason}`);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('a token on the CMS routes', () => {
  it('with its character loaded, answers as that character — the root carries the mark', async () => {
    const a = fakeAvatar('A');
    account({ A: a });
    const admit = vi.spyOn(Backend, 'admitAccessToken').mockResolvedValue(tokenFor('A'));
    const seen = spyListTree();
    const res = await request(makeApp())
      .get('/api/cms/tree?backend=content&path=/world')
      .set('Authorization', `Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    // A reading route asks the `read` scope at the door.
    expect(admit).toHaveBeenCalledWith(SECRET, 'read');
    expect(seen).toHaveLength(1);
    expect(seen[0]!.author).toBe(a);
    expect(seen[0]!.agent).toMatchObject({ token: 'laptop' });
  });

  it('with its character NOT loaded, every op is refused and none runs — nothing is stood up', async () => {
    account({});
    vi.spyOn(Backend, 'admitAccessToken').mockResolvedValue(tokenFor('A', ['read', 'write:source']));
    const seen = spyListTree();
    const write = vi.spyOn(CmsApi, 'write');
    const app = makeApp();
    for (const url of ['/api/cms/tree?backend=source&path=/', '/api/cms/read?backend=source&path=/api/cms.ts', '/api/cms/stat?backend=source&path=/']) {
      const res = await request(app).get(url).set('Authorization', `Bearer ${SECRET}`);
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: 'denied', reason: 'token-not-in-game', message: 'words for token-not-in-game' });
    }
    const written = await request(app)
      .post('/api/cms/write')
      .set('Authorization', `Bearer ${SECRET}`)
      .send({ backend: 'source', path: '/x.ts', body: 'x', version: 'new' });
    expect(written.status).toBe(403);
    expect(written.body.reason).toBe('token-not-in-game');
    expect(seen).toHaveLength(0);
    expect(write).not.toHaveBeenCalled();
  });

  it('a token for character B never acts as the account\'s loaded character A', async () => {
    const a = fakeAvatar('A');
    account({ A: a });
    vi.spyOn(Backend, 'admitAccessToken').mockResolvedValue(tokenFor('B'));
    const seen = spyListTree();
    const app = makeApp();
    const agent = request.agent(app);
    await agent.post('/test-login').expect(200);
    // The same account's session acts as A …
    expect((await agent.get('/api/cms/tree?backend=content&path=/')).status).toBe(200);
    expect(seen[0]!.author).toBe(a);
    expect(seen[0]!.agent).toBeNull();
    // … and B's token, with that session's cookie on it, runs nothing.
    const asB = await agent.get('/api/cms/tree?backend=content&path=/').set('Authorization', `Bearer ${SECRET}`);
    expect(asB.status).toBe(403);
    expect(seen).toHaveLength(1);
  });

  it('a revoked token with a valid session cookie is a 401 — never a fall-through', async () => {
    account({ A: fakeAvatar('A') });
    vi.spyOn(Backend, 'admitAccessToken').mockRejectedValue(new Refusal('token-revoked', { name: 'laptop' }));
    const seen = spyListTree();
    const agent = request.agent(makeApp());
    await agent.post('/test-login').expect(200);
    const res = await agent.get('/api/cms/tree?backend=content&path=/').set('Authorization', `Bearer ${SECRET}`);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'token', reason: 'token-revoked', message: 'words for token-revoked' });
    expect(seen).toHaveLength(0);
  });

  it('a token without `read` is refused at a reading route, 403', async () => {
    vi.spyOn(Backend, 'admitAccessToken').mockRejectedValue(new Refusal('token-scope-read', {}));
    const res = await request(makeApp())
      .get('/api/cms/diagnostics')
      .set('Authorization', `Bearer ${SECRET}`);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'denied', reason: 'token-scope-read', message: 'words for token-scope-read' });
  });

  it('a token write needs no CSRF header; a cookie write still does', async () => {
    account({ A: fakeAvatar('A') });
    const admit = vi.spyOn(Backend, 'admitAccessToken').mockResolvedValue(tokenFor('A'));
    const write = vi.spyOn(CmsApi, 'write').mockImplementation(async (backend, path) => ({
      backend,
      path,
      reloaded: true,
      version: 'abc',
    }) as never);
    const app = makeApp();
    const body = { backend: 'content', path: '/test/x', body: '{}', version: 'new' };
    const res = await request(app).post('/api/cms/write').set('Authorization', `Bearer ${SECRET}`).send(body);
    expect(res.status).toBe(200);
    // A write admits any valid token; its tree's funnel asks the write scope.
    expect(admit).toHaveBeenCalledWith(SECRET, null);
    expect(write).toHaveBeenCalledTimes(1);
    // A cookie with no bearer and no CSRF header → 403 as today.
    const agent = request.agent(app);
    await agent.post('/test-login').expect(200);
    const cookie = await agent.post('/api/cms/write').send(body);
    expect(cookie.status).toBe(403);
    expect(cookie.body.message).toBe('csrf');
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('⭐ the kinds a person may make, signed in or by token, and to nobody else', async () => {
    account({ A: fakeAvatar('A') });
    const admit = vi.spyOn(Backend, 'admitAccessToken').mockResolvedValue(tokenFor('A', ['read']));
    vi.spyOn(CmsApi, 'documentKinds').mockReturnValue([{ name: 'msh', title: 'Msh script' }]);
    const app = makeApp();
    expect((await request(app).get('/api/cms/kinds')).status).toBe(401);
    const res = await request(app).get('/api/cms/kinds').set('Authorization', `Bearer ${SECRET}`);
    expect([res.status, res.body]).toEqual([200, { kinds: [{ name: 'msh', title: 'Msh script' }] }]);
    expect(admit).toHaveBeenCalledWith(SECRET, 'read');
  });

  it('⭐ a write hands on the kind it says; the refusal of one it does not say comes back 400 in its own words', async () => {
    account({ A: fakeAvatar('A') });
    vi.spyOn(Backend, 'admitAccessToken').mockResolvedValue(tokenFor('A'));
    const line = 'Nothing was saved: say what kind of document it is. You can make: msh, text.';
    const write = vi.spyOn(CmsApi, 'write').mockRejectedValue(new CmsError('invalid', line));
    const app = makeApp();
    const send = (extra: object) =>
      request(app)
        .post('/api/cms/write')
        .set('Authorization', `Bearer ${SECRET}`)
        .send({ backend: 'document', path: '/home/A/x', body: '{}', version: 'new', ...extra });
    const refused = await send({});
    expect([refused.status, refused.body]).toEqual([400, { error: 'invalid', message: line }]);
    await send({ kind: 'text' });
    expect(write.mock.calls.map((c) => c[5])).toEqual([undefined, 'text']);
    expect((await send({ kind: 7 })).status).toBe(400);
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('a refusal comes back 403 denied with its reason and its row\'s words', async () => {
    account({ A: fakeAvatar('A') });
    vi.spyOn(Backend, 'admitAccessToken').mockResolvedValue(tokenFor('A', ['read']));
    vi.spyOn(CmsApi, 'write').mockRejectedValue(new Refusal('token-scope-content', {}));
    const res = await request(makeApp())
      .post('/api/cms/write')
      .set('Authorization', `Bearer ${SECRET}`)
      .send({ backend: 'content', path: '/test/x', body: '{}', version: 'new' });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'denied', reason: 'token-scope-content', message: 'words for token-scope-content' });
  });
});

describe('no other route takes a token', () => {
  it('git, studio and the CSRF mint answer a bearer as unauthenticated', async () => {
    const admit = vi.spyOn(Backend, 'admitAccessToken').mockResolvedValue(tokenFor('A'));
    const status = vi.spyOn(GitApi, 'status');
    const mixins = vi.spyOn(StudioApi, 'listMixins');
    const app = makeApp();
    for (const url of ['/api/git/status', '/api/studio/mixins', '/api/cms/csrf']) {
      const res = await request(app).get(url).set('Authorization', `Bearer ${SECRET}`);
      expect(res.status, url).toBe(401);
    }
    expect(admit).not.toHaveBeenCalled();
    expect(status).not.toHaveBeenCalled();
    expect(mixins).not.toHaveBeenCalled();
  });

  it('the account routes never take a token: auth status reads a bearer as signed out', async () => {
    const admit = vi.spyOn(Backend, 'admitAccessToken').mockResolvedValue(tokenFor('A'));
    const app = makeApp();
    AuthRoutes.setup(app);
    const res = await request(app).get('/auth/status').set('Authorization', `Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    expect(res.body.isAuthenticated).toBe(false);
    expect(admit).not.toHaveBeenCalled();
  });
});

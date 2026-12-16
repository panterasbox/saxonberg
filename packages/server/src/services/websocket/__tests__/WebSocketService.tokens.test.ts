/**
 * WebSocketService — the token doors (broadcast-ready D4, D11): a stream
 * token names one player and one scope; a bad, revoked or wrong-scope
 * token is a 401, never a fallback. The env `BROADCAST_TOKEN` is RETIRED
 * (stream arrival D15): set, it opens nothing and boot says so.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WebSocketService } from '../WebSocketService';
import { Backend } from '../../../backend/Backend';
import { Refusal } from '../../../mud/lib/errors';
import { AccessToken } from '../../../mud/lib/identity/AccessToken';

type Resolved = { playerId: string; scope: 'overlay' | 'control' } | null;

describe('WebSocketService token doors', () => {
  let connects: Array<{ principal: string; opts: unknown }>;
  let tokens: Record<string, Resolved>;
  let svc: WebSocketService;
  let socket: { write: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> };
  const prev = { b: process.env.BROADCAST_TOKEN, s: process.env.STREAMER_PLAYER_IDS };

  beforeEach(() => {
    connects = [];
    tokens = {
      'overlay-token-aaaaaaaaaaaa': { playerId: 'pa', scope: 'overlay' },
      'control-token-aaaaaaaaaaaa': { playerId: 'pa', scope: 'control' },
    };
    process.env.BROADCAST_TOKEN = 'legacy-env-token-0123456789';
    process.env.STREAMER_PLAYER_IDS = 'p-founder,p-other';
    const backend = {
      resolveStreamToken: async (raw: string) => tokens[raw] ?? null,
      handleWebSocketConnect: (_ws: unknown, principal: string, _sid: string, opts: unknown) =>
        connects.push({ principal, opts }),
    };
    svc = new WebSocketService(backend as never);
    (svc as unknown as { wss: unknown }).wss = {
      handleUpgrade: (_r: unknown, _s: unknown, _h: unknown, cb: (ws: unknown) => void) => cb({}),
    };
    socket = { write: vi.fn(), destroy: vi.fn() };
  });

  afterEach(() => {
    process.env.BROADCAST_TOKEN = prev.b;
    process.env.STREAMER_PLAYER_IDS = prev.s;
    vi.restoreAllMocks();
  });

  const upgrade = async (url: string) => {
    (svc as unknown as {
      handleUpgrade(r: unknown, s: unknown, h: unknown): void;
    }).handleUpgrade({ url, headers: {}, socket: {} }, socket, Buffer.alloc(0));
    for (let i = 0; i < 6; i++) await Promise.resolve();
  };

  it('opens an overlay for the player its token names', async () => {
    await upgrade('/ws?broadcast=overlay-token-aaaaaaaaaaaa');
    expect(connects).toEqual([
      { principal: 'broadcast:pa', opts: { kind: 'broadcast', playerId: 'pa' } },
    ]);
  });

  it('opens a control socket only with a control-scope token', async () => {
    await upgrade('/ws?control=control-token-aaaaaaaaaaaa');
    expect(connects[0]?.opts).toEqual({ kind: 'control', playerId: 'pa' });
    await upgrade('/ws?control=overlay-token-aaaaaaaaaaaa');
    expect(connects).toHaveLength(1);
    expect(socket.write).toHaveBeenCalledWith(expect.stringContaining('401'));
  });

  it('refuses a control token on the overlay door', async () => {
    await upgrade('/ws?broadcast=control-token-aaaaaaaaaaaa');
    expect(connects).toHaveLength(0);
    expect(socket.destroy).toHaveBeenCalled();
  });

  it('refuses an unknown or revoked token — never a shared feed', async () => {
    await upgrade('/ws?broadcast=revoked-token-aaaaaaaaaaaa');
    expect(connects).toHaveLength(0);
    expect(socket.write).toHaveBeenCalledWith(expect.stringContaining('401'));
  });

  it('the retired env BROADCAST_TOKEN opens nothing — it names nobody', async () => {
    await upgrade('/ws?broadcast=legacy-env-token-0123456789');
    expect(connects).toHaveLength(0);
    expect(socket.write).toHaveBeenCalledWith(expect.stringContaining('401'));
  });

  it('a retired stream env name still set is told, loudly, what replaced it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    (svc as unknown as { warnRetiredStreamEnv(): void }).warnRetiredStreamEnv();
    const said = warn.mock.calls.map((c) => String(c[0]));
    expect(said.some((l) => l.includes('BROADCAST_TOKEN') && l.includes('rodney token'))).toBe(true);
    expect(said.some((l) => l.includes('STREAMER_PLAYER_IDS') && l.includes('program run'))).toBe(true);
  });
});

/**
 * ⭐ The access-token door (the MCP build, D6): `Authorization: Bearer` on
 * the upgrade, taken BEFORE the session — any valid token signs in as its
 * character's connection, with the token as its grant; a token the game
 * will not admit is a 401, never a fall-through to a cookie.
 */
describe('WebSocketService access-token door', () => {
  let connects: Array<{ userId: string; sessionId: string; opts: Record<string, unknown> }>;
  let svc: WebSocketService;
  let socket: { write: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn>; end: ReturnType<typeof vi.fn> };
  const now = Date.now();
  const token = new AccessToken('b'.repeat(64), {
    playerId: 'p-ana',
    userId: 'u-ana',
    name: 'laptop',
    scopes: ['read'],
    extent: null,
    issuedAt: now,
    expiresAt: now + 86_400_000,
    lastUsedAt: null,
    revokedAt: null,
  });

  beforeEach(() => {
    connects = [];
    const backend = {
      resolveStreamToken: async () => null,
      handleWebSocketConnect: (_ws: unknown, userId: string, sessionId: string, opts: Record<string, unknown>) =>
        connects.push({ userId, sessionId, opts }),
    };
    svc = new WebSocketService(backend as never);
    (svc as unknown as { wss: unknown }).wss = {
      handleUpgrade: (_r: unknown, _s: unknown, _h: unknown, cb: (ws: unknown) => void) => cb({}),
    };
    socket = { write: vi.fn(), destroy: vi.fn(), end: vi.fn() };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  const upgrade = async (headers: Record<string, string>, session?: unknown) => {
    (svc as unknown as {
      handleUpgrade(r: unknown, s: unknown, h: unknown): void;
    }).handleUpgrade({ url: '/ws', headers, socket: {}, session }, socket, Buffer.alloc(0));
    for (let i = 0; i < 6; i++) await Promise.resolve();
  };

  it("signs a valid token in as its character's connection, the token its grant (a read-only one too)", async () => {
    const admit = vi.spyOn(Backend, 'admitAccessToken').mockResolvedValue(token);
    await upgrade({ authorization: 'Bearer sbg_secret' });
    expect(admit).toHaveBeenCalledWith('sbg_secret', null);
    expect(connects).toHaveLength(1);
    expect(connects[0]!.userId).toBe('u-ana');
    // The session id names no part of the token — not the secret, not its id.
    expect(connects[0]!.sessionId).toMatch(/^token:/);
    expect(connects[0]!.sessionId).not.toContain('sbg_secret');
    expect(connects[0]!.sessionId).not.toContain('b'.repeat(64));
    expect(connects[0]!.opts).toMatchObject({ kind: 'player', grant: token });
  });

  it('refuses a token the game will not admit with a 401 — never the cookie beside it', async () => {
    vi.spyOn(Backend, 'admitAccessToken').mockRejectedValue(new Refusal('token-revoked', { name: 'laptop' }));
    vi.spyOn(Backend, 'wordRefusal').mockResolvedValue('the token "laptop" is revoked.');
    await upgrade(
      { authorization: 'Bearer sbg_revoked' },
      { id: 's1', passport: { user: { id: 'u-ana' } } },
    );
    expect(connects).toHaveLength(0);
    // ⭐ The 401 carries the refusal's words, shaped as the CMS door's
    // body, so a program can say WHY.
    const sent = String(socket.end.mock.calls.at(-1)?.[0] ?? '');
    expect(sent).toMatch(/^HTTP\/1\.1 401 Unauthorized\r\n/);
    expect(JSON.parse(sent.split('\r\n\r\n')[1]!)).toEqual({
      error: 'token',
      reason: 'token-revoked',
      message: 'the token "laptop" is revoked.',
    });
  });

  it('refuses a token that may neither read nor run: the socket hears what its body perceives', async () => {
    const writeOnly = new AccessToken('c'.repeat(64), {
      playerId: 'p-ana',
      userId: 'u-ana',
      name: 'writer',
      scopes: ['write:content'],
      extent: null,
      issuedAt: now,
      expiresAt: now + 86_400_000,
      lastUsedAt: null,
      revokedAt: null,
    });
    vi.spyOn(Backend, 'admitAccessToken').mockResolvedValue(writeOnly);
    vi.spyOn(Backend, 'wordRefusal').mockResolvedValue('this token cannot read.');
    await upgrade({ authorization: 'Bearer sbg_writer' });
    expect(connects).toHaveLength(0);
    const sent = String(socket.end.mock.calls.at(-1)?.[0] ?? '');
    expect(sent).toMatch(/^HTTP\/1\.1 401 Unauthorized\r\n/);
    expect(JSON.parse(sent.split('\r\n\r\n')[1]!)).toMatchObject({ reason: 'token-scope-read' });
  });

  it('another scheme is not a token: the session door, as before', async () => {
    const admit = vi.spyOn(Backend, 'admitAccessToken');
    await upgrade({ authorization: 'Basic Zm9vOmJhcg==' }, { id: 's1', passport: { user: { id: 'u-ana' } } });
    expect(admit).not.toHaveBeenCalled();
    expect(connects).toEqual([expect.objectContaining({ userId: 'u-ana', sessionId: 's1' })]);
    expect(connects[0]!.opts.grant).toBeUndefined();
  });
});

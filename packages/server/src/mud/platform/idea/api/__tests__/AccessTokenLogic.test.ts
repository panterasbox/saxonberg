/**
 * Access tokens (the MCP build, W2): `issue` shows a secret once and stores
 * only its hash, `mine` never returns one, `revoke` makes the door refuse
 * the token by name, expiry and the defaults hold, a banned account's token
 * is refused, and the `access-token` kind is never listed (P23's proofs).
 * The `token` controllers tell the transcript's lines, the secret on its
 * own frame tagged private and never-kept.
 *
 * Over a real `PrimaryAvatar` acting through `TestHarnessApi.actAs`, and an
 * in-memory store answering the document store's real queries.
 */

import '../../../../../test-bootstrap';
import { withSaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { MessageFrame } from '@saxonberg/types';
import { AccessTokenApi } from '../../../../api/access-token';
import { DocumentApi } from '../../../../api/document';
import { AccessApi } from '../../../../api/access';
import { ModerationApi } from '../../../../api/moderation';
import { RecordApi } from '../../../../api/record';
import { StuffApi } from '../../../../api/stuff';
import { TestHarnessApi } from '../../../../api/test-harness';
import { CommandApi, type CommandContext, type CommandModel } from '../../../../api/command';
import { CommandDefinition } from '../../../../lib/command/CommandDefinition';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { User } from '../../../../lib/identity/User';
import { Refusal } from '../../../../lib/errors';
import { findDocuments } from '../../../../lib/document/__tests__/document-query';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import Avatar from '../../../agent/PrimaryAvatar';
import Place from '../../../../lib/stuff/Place';
import TokenIssueController from '../../cmd/shell/token/TokenIssueController';
import TokenListController from '../../cmd/shell/token/TokenListController';
import TokenRevokeController from '../../cmd/shell/token/TokenRevokeController';
import type { CommandController } from '../../../../lib/command/CommandController';
import { Mml } from '../../../../api/mml';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { ConnectionApi } from '../../../../api/connection';
import type { AccessToken } from '../../../../lib/identity/AccessToken';
import { readFileSync, readdirSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';

type Row = Record<string, unknown> & { _id?: string };
let rows: Row[];
let nextId = 0;
let users: Map<string, User>;

const DAY_MS = 86_400_000;

function installStore(): void {
  rows = [];
  nextId = 0;
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({
      isConnected: () => true,
      find: vi.fn(async (c: string, q: Row, o?: { sort?: Record<string, 1 | -1>; limit?: number }) =>
        c === 'documents' ? findDocuments(rows, q, o) : [],
      ),
      save: vi.fn(async (c: string, d: Row) => {
        if (c !== 'documents') return 'x';
        const at = d._id ? rows.findIndex((r) => r._id === d._id) : -1;
        if (at >= 0) {
          rows[at] = { ...d };
          return d._id;
        }
        const id = `d${++nextId}`;
        rows.push({ ...d, _id: id });
        return id;
      }),
      findById: vi.fn(async () => null),
      delete: vi.fn(),
    }) as unknown as PersistenceManager,
  );
}

function makePlayer(playerId: string, userId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  const user = new User();
  user._id = userId;
  user.playerIds = [playerId];
  av.setUser(user);
  users.set(userId, user);
  return av;
}

function as<T>(who: Avatar, fn: () => Promise<T>): Promise<T> {
  return TestHarnessApi.actAs(who, fn);
}

/** A class the mud loader never stamped — what the backend's door is. */
class EdgeDoor {}

/** The door, at the network's edge: a root on a backend class, as `Backend` plants it. */
function admit(secret: string, need: 'read' | 'run' = 'read') {
  return ExecutionContextApi.runRoot(EdgeDoor, 'admit', () => AccessTokenApi.admit(secret, need), {
    acting: { system: 'auth' },
  }) as ReturnType<typeof AccessTokenApi.admit>;
}

/** The same door again, for a connection already signed in on `token`. */
function readmit(token: AccessToken, need: 'read' | 'run') {
  return ExecutionContextApi.runRoot(EdgeDoor, 'readmit', () => AccessTokenApi.readmit(token.getId(), need), {
    acting: { system: 'auth' },
  }) as ReturnType<typeof AccessTokenApi.readmit>;
}

async function refusalOf(p: Promise<unknown>): Promise<Refusal> {
  const err = await p.then(() => null, (e: unknown) => e);
  if (!(err instanceof Refusal)) throw new Error(`expected a refusal, got ${String(err)}`);
  return err;
}

let ana: Avatar;
let ben: Avatar;

beforeEach(() => {
  AccessApi._resetRegistryRefForReload();
  users = new Map();
  installStore();
  vi.spyOn(User, 'findById').mockImplementation((async (id: string) => users.get(id) ?? null) as never);
  vi.spyOn(ModerationApi, 'entryRefusal').mockResolvedValue(null);
  ana = makePlayer('ana', 'u-ana');
  ben = makePlayer('ben', 'u-ben');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('issue', () => {
  it('shows the secret once and stores only its hash', async () => {
    const { secret, token } = await as(ana, () =>
      AccessTokenApi.issue({ name: 'laptop', scopes: ['read', 'write:content', 'run'], extent: '/world/hinkley/lot-7', expiresInS: null }),
    );
    expect(secret).toMatch(/^sbg_[A-Za-z0-9_-]{43}$/);
    expect(token.getScopes()).toEqual(['read', 'write:content', 'run']);
    expect(token.getExtent()).toBe('/world/hinkley/lot-7');
    expect(rows).toHaveLength(1);
    const stored = JSON.stringify(rows);
    expect(stored).not.toContain(secret);
    expect(stored).not.toContain(secret.slice(4));
    expect(rows[0]!.path).toBe(`/platform/access-tokens/${token.getId()}`);
    expect(rows[0]!.kind).toBe('access-token');
    expect((rows[0]!.data as Row).wipedWithAccounts).toBe(true);
    expect((rows[0]!.data as Row).playerId).toBe('ana');
  });

  it('defaults to read, everywhere, for 30 days; a year is the cap, refused beyond it', async () => {
    const before = Date.now();
    const { token } = await as(ana, () => AccessTokenApi.issue({ name: 'books', scopes: null, extent: null, expiresInS: null }));
    expect(token.getScopes()).toEqual(['read']);
    expect(token.getExtent()).toBeNull();
    expect(token.extentWords()).toBe('everywhere');
    expect(token.getExpiresAt() - before).toBeGreaterThanOrEqual(30 * DAY_MS);
    expect(token.getExpiresAt() - before).toBeLessThan(30 * DAY_MS + 5_000);
    await as(ana, () => AccessTokenApi.issue({ name: 'year', scopes: null, extent: null, expiresInS: 365 * 86_400 }));
    const r = await refusalOf(
      as(ana, () => AccessTokenApi.issue({ name: 'long', scopes: null, extent: null, expiresInS: 365 * 86_400 + 1 })),
    );
    expect(r.reason).toBe('token-expires-max');
  });

  it('refuses a word that is not a scope, naming it; orders and dedupes the rest', async () => {
    const r = await refusalOf(as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: ['read', 'wrte'], extent: null, expiresInS: null })));
    expect(r.reason).toBe('token-scope-unknown');
    expect(r.facts).toEqual({ scope: 'wrte' });
    const { token } = await as(ana, () =>
      AccessTokenApi.issue({ name: 'laptop', scopes: ['run', 'read', 'run'], extent: null, expiresInS: null }),
    );
    expect(token.getScopes()).toEqual(['read', 'run']);
  });

  it('refuses a name already held — expired too — and frees it once revoked', async () => {
    await as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: null, extent: null, expiresInS: 60 }));
    const taken = await refusalOf(as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: null, extent: null, expiresInS: null })));
    expect(taken.reason).toBe('token-name-taken');
    expect(taken.facts).toEqual({ name: 'laptop' });
    vi.useFakeTimers({ now: Date.now() + 120_000, toFake: ['Date'] });
    const stillTaken = await refusalOf(as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: null, extent: null, expiresInS: null })));
    expect(stillTaken.reason).toBe('token-name-taken');
    await as(ana, () => AccessTokenApi.revoke('laptop'));
    await as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: null, extent: null, expiresInS: null }));
    // Another person's name is theirs.
    await as(ben, () => AccessTokenApi.issue({ name: 'laptop', scopes: null, extent: null, expiresInS: null }));
  });

  it('a token cannot issue a token: through an agent mark, issue is refused (D2\'s backstop)', async () => {
    const { token } = await as(ana, () =>
      AccessTokenApi.issue({ name: 'laptop', scopes: ['read', 'run'], extent: null, expiresInS: null }),
    );
    const refused = await refusalOf(
      ExecutionContextApi.runRoot(
        null,
        'test.token',
        () => AccessTokenApi.issue({ name: 'phone', scopes: null, extent: null, expiresInS: null }),
        { acting: { actor: ana, agent: token.toMark() } },
      ),
    );
    expect(refused.reason).toBe('agent-refused');
    expect(refused.facts).toEqual({ verb: 'token' });
    expect((await as(ana, () => AccessTokenApi.mine())).map((t) => t.getName())).toEqual(['laptop']);
  });

  it('refuses a guest: only a character with an account holds tokens', async () => {
    const guest = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/guest-1');
    const r = await refusalOf(as(guest, () => AccessTokenApi.issue({ name: 'x', scopes: null, extent: null, expiresInS: null })));
    expect(r.reason).toBe('token-no-account');
    expect((await refusalOf(as(guest, () => AccessTokenApi.mine()))).reason).toBe('token-no-account');
  });
});

describe('mine and revoke', () => {
  it('lists my unrevoked tokens, expired ones marked, never another person\'s, never a secret', async () => {
    const one = await as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: null, extent: null, expiresInS: null }));
    await as(ana, () => AccessTokenApi.issue({ name: 'old', scopes: null, extent: null, expiresInS: 60 }));
    await as(ben, () => AccessTokenApi.issue({ name: 'ben', scopes: null, extent: null, expiresInS: null }));
    vi.useFakeTimers({ now: Date.now() + 120_000, toFake: ['Date'] });
    const mine = await as(ana, () => AccessTokenApi.mine());
    expect(mine.map((t) => t.getName())).toEqual(['laptop', 'old']);
    expect(mine[1]!.expiryWords(Date.now())).toMatch(/^expired \d{1,2} [A-Z][a-z]+$/);
    expect(mine[0]!.expiryWords(Date.now())).toMatch(/^until \d{1,2} [A-Z][a-z]+$/);
    expect(JSON.stringify(mine)).not.toContain(one.secret);
  });

  it('revoke stamps the token; the door then refuses it by name; it is gone from the list', async () => {
    const { secret } = await as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: null, extent: null, expiresInS: null }));
    expect((await admit(secret)).getName()).toBe('laptop');
    const revoked = await as(ana, () => AccessTokenApi.revoke('laptop'));
    expect(revoked.getName()).toBe('laptop');
    const r = await refusalOf(admit(secret));
    expect(r.reason).toBe('token-revoked');
    expect(r.facts).toEqual({ name: 'laptop' });
    expect(await as(ana, () => AccessTokenApi.mine())).toEqual([]);
    expect(rows).toHaveLength(1); // the document is kept, stamped
  });

  it('⭐ revoke closes the token\'s open connections, and a connection signed in on it is refused at its next command', async () => {
    const closed = vi.spyOn(ConnectionApi, 'endTokenSessions').mockReturnValue(1);
    const { secret, token } = await as(ana, () =>
      AccessTokenApi.issue({ name: 'laptop', scopes: ['read', 'run'], extent: null, expiresInS: null }),
    );
    const signedIn = await admit(secret);
    expect((await readmit(signedIn, 'run')).getName()).toBe('laptop');
    await as(ana, () => AccessTokenApi.revoke('laptop'));
    expect(closed).toHaveBeenCalledWith(token.getId());
    expect((await refusalOf(readmit(signedIn, 'run'))).reason).toBe('token-revoked');
  });

  it('a connection whose token lacks `run` is refused `token-scope-run` at a command', async () => {
    const { secret } = await as(ana, () => AccessTokenApi.issue({ name: 'reader', scopes: null, extent: null, expiresInS: null }));
    const signedIn = await admit(secret);
    expect((await refusalOf(readmit(signedIn, 'run'))).reason).toBe('token-scope-run');
  });

  it('refuses revoking a name not held — another person\'s included', async () => {
    await as(ben, () => AccessTokenApi.issue({ name: 'phone', scopes: null, extent: null, expiresInS: null }));
    const r = await refusalOf(as(ana, () => AccessTokenApi.revoke('phone')));
    expect(r.reason).toBe('token-not-held');
    expect(r.facts).toEqual({ name: 'phone' });
  });
});

describe('admit — the door', () => {
  it('a secret the game does not know is refused; so is a malformed one', async () => {
    expect((await refusalOf(admit('sbg_' + 'A'.repeat(43)))).reason).toBe('token-unknown');
    expect((await refusalOf(admit('nope'))).reason).toBe('token-unknown');
  });

  it('an expired token is refused with its name and date', async () => {
    const { secret, token } = await as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: null, extent: null, expiresInS: 60 }));
    vi.useFakeTimers({ now: Date.now() + 61_000, toFake: ['Date'] });
    const r = await refusalOf(admit(secret));
    expect(r.reason).toBe('token-expired');
    expect(r.facts).toEqual({ name: 'laptop', date: token.expiryDate() });
  });

  it('a token without the scope a door needs is refused', async () => {
    const { secret } = await as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: ['read'], extent: null, expiresInS: null }));
    expect((await refusalOf(admit(secret, 'run'))).reason).toBe('token-scope-run');
    const { secret: runOnly } = await as(ana, () => AccessTokenApi.issue({ name: 'agent', scopes: ['run'], extent: null, expiresInS: null }));
    expect((await refusalOf(admit(runOnly, 'read'))).reason).toBe('token-scope-read');
    expect((await admit(runOnly, 'run')).getName()).toBe('agent');
  });

  it('a banned account\'s token is refused with the ban\'s own refusal', async () => {
    const { secret } = await as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: null, extent: null, expiresInS: null }));
    const ban = new Refusal('moderation-banned', {});
    vi.mocked(ModerationApi.entryRefusal).mockResolvedValueOnce(ban);
    expect(await refusalOf(admit(secret))).toBe(ban);
    expect(ModerationApi.entryRefusal).toHaveBeenCalledWith('account:u-ana', 'ana');
  });

  it('fails closed when the account is gone or no longer holds the character', async () => {
    const { secret } = await as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: null, extent: null, expiresInS: null }));
    users.get('u-ana')!.playerIds = [];
    expect((await refusalOf(admit(secret))).reason).toBe('token-unknown');
    users.delete('u-ana');
    expect((await refusalOf(admit(secret))).reason).toBe('token-unknown');
  });

  it('stamps last used at most once a minute', async () => {
    const { secret } = await as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: null, extent: null, expiresInS: null }));
    const stamp = vi.spyOn(DocumentApi, 'stampAccessToken');
    await admit(secret);
    await admit(secret);
    expect(stamp).toHaveBeenCalledTimes(1);
    vi.useFakeTimers({ now: Date.now() + 61_000, toFake: ['Date'] });
    await admit(secret);
    expect(stamp).toHaveBeenCalledTimes(2);
    const [mine] = await as(ana, () => AccessTokenApi.mine());
    expect(mine!.lastUsedWords(Date.now())).toBe('last used less than a minute ago');
  });

  it('is asked only at the network\'s edge', async () => {
    const { secret } = await as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: null, extent: null, expiresInS: null }));
    await expect((async () => as(ana, () => AccessTokenApi.admit(secret, 'read')))()).rejects.toThrow(/NetworkBoundary/);
  });
});

describe('the store keeps a token to itself (P23)', () => {
  it('a plain save of the kind is refused to the titleholder: it is filed', async () => {
    // Ana holds the pen on the path (the executive's seat holds /platform).
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    const r = await refusalOf(
      TestHarnessApi.actAs(ana, () =>
        DocumentApi.save('/platform/access-tokens/' + 'a'.repeat(64), 'access-token', {
          playerId: 'ana', userId: 'u-ana', name: 'forged', scopes: ['run'], issuedAt: 1, expiresAt: 9e15,
        }),
      ),
    );
    expect(r.reason).toBe('document-filed');
    expect(rows).toHaveLength(0);
  });

  it('findByKey and listOfKind never serve a secret kind; list never shows one', async () => {
    await as(ana, () => AccessTokenApi.issue({ name: 'laptop', scopes: null, extent: null, expiresInS: null }));
    expect(await as(ben, () => DocumentApi.findByKey('access-token', 'playerId', { eq: 'ana' }))).toEqual([]);
    expect(await as(ana, () => DocumentApi.findByKey('access-token', 'playerId', { eq: 'ana' }))).toEqual([]);
    expect(await as(ben, () => DocumentApi.listOfKind('access-token'))).toEqual([]);
    expect(await as(ben, () => DocumentApi.list('/platform/access-tokens'))).toEqual([]);
    expect(await as(ben, () => DocumentApi.foldersUnder('/platform'))).not.toContain('/platform/access-tokens');
  });

  it('the transport is the access-token logic\'s alone', async () => {
    await expect((async () => as(ana, () => DocumentApi.accessTokensOf('ana')))()).rejects.toThrow(/denied/);
    await expect(
      (async () => as(ana, () => DocumentApi.stampAccessToken('a'.repeat(64), { revokedAt: 1 })))(),
    ).rejects.toThrow(/denied/);
    await expect(
      (async () => as(ana, () => DocumentApi.fileAccessToken('a'.repeat(64), {
        playerId: 'ana', userId: 'u-ana', name: 'x', scopes: ['run'], extent: null, issuedAt: 1, expiresAt: 2,
      })))(),
    ).rejects.toThrow(/denied/);
  });
});

/* ───────────────────────────── the verb ───────────────────────────── */

function context(giver: Avatar, verb = 'token'): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: makeStuff(() => new Place()) as never,
    commandText: verb,
    executionId: 'test',
    commandId: 'test',
    verb,
    command: CommandDefinition.fromYaml(`verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`, '<test>'),
  });
}

/** A frame's words, as a reader sees them. */
function text(f: MessageFrame): string {
  return Mml.stripTags(f.body);
}

/** Run a controller as the giver; the frames it delivered to them. */
async function run(
  giver: Avatar,
  Ctrl: new () => CommandController,
  model: CommandModel,
): Promise<{ frames: MessageFrame[]; ctx: CommandContext }> {
  const frames: MessageFrame[] = [];
  const spy = vi.spyOn(RecordApi, 'record').mockImplementation((_owner, f) => {
    frames.push(f);
  });
  const ctx = context(giver);
  await TestHarnessApi.actAs(giver, () => makeStuff(() => new Ctrl()).execute(model as never, ctx));
  spy.mockRestore();
  return { frames, ctx };
}

describe('the token verb', () => {
  it('issue tells the transcript\'s line, and the secret on its own frame, private and never kept', async () => {
    const { frames } = await run(ana, TokenIssueController, {
      name: 'laptop',
      scope: 'read,write:content,run',
      extent: '/world/hinkley/lot-7',
      expires: '30d',
    } as CommandModel);
    expect(frames).toHaveLength(2);
    expect(text(frames[0]!)).toMatch(
      /^Token "laptop" issued: read, write:content, run, within \/world\/hinkley\/lot-7, until \d{1,2} [A-Z][a-z]+\.$/,
    );
    expect(frames[0]!.tags ?? []).not.toContain('record:never');
    expect(text(frames[1]!)).toMatch(/^ {2}sbg_[A-Za-z0-9_-]{43} {3}← shown once; for your own tools — never give it to anyone\.$/);
    expect(frames[1]!.tags).toEqual(expect.arrayContaining(['privacy:private', 'record:never']));
    const secret = text(frames[1]!).trim().split(/\s+/)[0]!;
    expect(JSON.stringify(rows)).not.toContain(secret);
  });

  it('issue with no extent says nothing of one', async () => {
    const { frames } = await run(ana, TokenIssueController, { name: 'books', scope: 'read,run' } as CommandModel);
    expect(text(frames[0]!)).toMatch(/^Token "books" issued: read, run, until \d{1,2} [A-Z][a-z]+\.$/);
  });

  it('an unreadable --expires is refused in the transcript\'s words; 3y reaches the cap', async () => {
    const soon = await run(ana, TokenIssueController, { name: 'laptop', expires: 'soon' } as CommandModel);
    expect(soon.ctx.getRefusal()?.reason).toBe('token-expires-unreadable');
    await expect(run(ana, TokenIssueController, { name: 'laptop', expires: '3y' } as CommandModel)).rejects.toMatchObject({
      reason: 'token-expires-max',
    });
  });

  it('list lays out the columns; no tokens says so', async () => {
    expect(text((await run(ana, TokenListController, {} as CommandModel)).frames[0]!)).toBe('You have no tokens.');
    await run(ana, TokenIssueController, { name: 'laptop', scope: 'read,write:content,run', extent: '/world/hinkley/lot-7' } as CommandModel);
    await run(ana, TokenIssueController, { name: 'books', scope: 'read,run', expires: '60d' } as CommandModel);
    const body = text((await run(ana, TokenListController, {} as CommandModel)).frames[0]!);
    const lines = body.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^ {2}laptop {3}read, write:content, run {3}\/world\/hinkley\/lot-7 {3}until \d{1,2} [A-Z][a-z]+ +never used$/);
    expect(lines[1]).toMatch(/^ {2}books {4}read, run {18}everywhere {13}until \d{1,2} [A-Z][a-z]+ +never used$/);
  });

  it('revoke tells its line', async () => {
    await run(ana, TokenIssueController, { name: 'laptop' } as CommandModel);
    const { frames } = await run(ana, TokenRevokeController, { name: 'laptop' } as CommandModel);
    expect(text(frames[0]!)).toBe('Token "laptop" revoked. It stops working now.');
  });

  it('the refusals word as the transcript does', async () => {
    // The rows as the platform pack ships them, read by path.
    const dir = new URL('../../../../../../../content/platform/content/reasons/token/', import.meta.url);
    for (const file of readdirSync(dir)) {
      const code = file.replace(/\.yaml$/, '');
      rows.push({ _id: `r-${code}`, path: `/platform/reasons/token/${code}`, kind: 'reason', owner: '/platform', data: parseYaml(readFileSync(new URL(file, dir), 'utf8')) });
    }
    const words = async (code: string, facts: Record<string, unknown>) =>
      Mml.stripTags(String((await CommandApi.wordReason(`/platform/reasons/token/${code}`, facts as never))?.line ?? ''));
    expect(await words('token-name-taken', { name: 'laptop' })).toBe('You already have a token called laptop. Revoke it first.');
    expect(await words('token-not-held', { name: 'phone' })).toBe('You have no token called phone.');
    expect(await words('token-scope-unknown', { scope: 'wrte' })).toBe(
      '"wrte" is not a scope. The scopes are read, write:content, write:document, write:source and run.',
    );
    expect(await words('token-expires-unreadable', { text: 'soon' })).toBe('"soon" is not a length of time. Try 30d.');
    expect(await words('token-expires-max', {})).toBe('A token lasts a year at most.');
    expect(await words('token-no-account', {})).toBe('Only a character with an account can hold tokens.');
    expect(await words('token-revoked', { name: 'laptop' })).toBe('the token "laptop" is revoked.');
    expect(await words('token-expired', { name: 'laptop', date: '12 January' })).toBe('the token "laptop" expired on 12 January.');
    expect(await words('token-unknown', {})).toBe('the game does not know this token.');
    // The write funnels' words (W3, D5).
    expect(await words('token-scope-content', {})).toBe('this token cannot write content.');
    expect(await words('token-scope-code', {})).toBe('this token cannot write code.');
    expect(await words('token-extent-path', { extent: '/world/hinkley/lot-7' })).toBe(
      'this token reaches only /world/hinkley/lot-7.',
    );
  });
});

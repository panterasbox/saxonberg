/**
 * Application provider-spine tests — login resolved through account links
 * (standing plan D31): `(provider, externalId)` → its `AccountLink` → the
 * account, the same way for Google, Twitch, Kick and a generic provider;
 * linking (collision-refuse + idempotent re-link that never narrows a
 * grant), unlinking (the at-least-one-sign-in invariant + the link's
 * deletion + no-op), the YouTube step-up as its own link, and the
 * provider-agnostic default avatar name.
 *
 * `User` and `AccountLink` are stubbed at their Document statics and
 * `save`/`delete` (no Mongo); the provider rows are stubbed at
 * `ConnectionApi.provider`. The encrypted-token round trip is covered in
 * `AccountLink.test.ts`.
 */

import "../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Application } from '../Application';
import { ExecutionContextApi } from '../../mud/api/execution-context';
import { User } from '../../mud/lib/identity/User';
import { AccountLink, type LinkPurpose } from '../../mud/lib/identity/AccountLink';
import { LinkProvider } from '../../mud/lib/identity/LinkProvider';
import { ConnectionApi } from '../../mud/api/connection';
import { StandingApi } from '../../mud/api/standing';
import { YoutubeClient } from '../YoutubeClient';
import type {
  PassportGoogleProfile,
  PassportLinkIdentity,
  PassportTwitchProfileWithTokens,
  PassportKickProfileWithTokens,
} from '@saxonberg/types';

function googleProfile(id = 'g-1'): PassportGoogleProfile {
  return {
    id,
    displayName: 'Alice Smith',
    name: { givenName: 'Alice', familyName: 'Smith' },
    emails: [{ value: 'Alice@example.com', verified: true }],
    photos: [{ value: 'http://example.com/photo.jpg' }],
    _json: { id },
    provider: 'google',
  } as unknown as PassportGoogleProfile;
}

function kickProfile(id = 'k-1'): PassportKickProfileWithTokens {
  return {
    id,
    slug: 'Streamer',
    displayName: 'Streamer',
    email: 'streamer@example.com',
    broadcasterUserId: '123',
    _json: { id },
    accessToken: 'at',
    refreshToken: 'rt',
    expiresAt: 1000,
    scopes: ['user:read'],
  };
}

function twitchProfile(id = 't-1', scopes = ['user:read:email'], accessToken = 'at'): PassportTwitchProfileWithTokens {
  return {
    id,
    login: 'streamer',
    displayName: 'Streamer',
    email: 'streamer@example.com',
    _json: { id },
    accessToken,
    refreshToken: `${accessToken}-refresh`,
    expiresAt: 1000,
    scopes,
  };
}

function gitlabIdentity(id = '42'): PassportLinkIdentity {
  return {
    id,
    handle: 'OBobalu',
    displayName: 'O',
    emails: ['O@example.com'],
    accessToken: 'gl-a',
    refreshToken: 'gl-r',
    expiresAt: 0,
    scopes: ['read_user'],
  };
}

const ROWS: Record<string, LinkPurpose[]> = {
  google: ['login'],
  twitch: ['login', 'broadcast'],
  kick: ['login', 'broadcast'],
  youtube: ['broadcast'],
  gitlab: ['contribution'],
};

/**
 * In-memory accounts and links: `User.findById` / `save`, and every
 * `AccountLink` read (`of`, `forUser`, `byHandle` all go through `find`),
 * `save` and `delete`.
 */
function fakeStore() {
  const users = new Map<string, User>();
  const links: AccountLink[] = [];
  let userN = 0;
  let linkN = 0;
  vi.spyOn(User, 'findById').mockImplementation(async (id) => (users.get(id) as never) ?? null);
  vi.spyOn(User.prototype, 'save').mockImplementation(async function (this: User) {
    if (!this._id) this._id = `u-${++userN}`;
    users.set(this._id, this);
  });
  vi.spyOn(AccountLink, 'find').mockImplementation((async (query: Record<string, unknown>) =>
    links.filter((l) =>
      Object.entries(query).every(([k, v]) => {
        const field = (l as unknown as Record<string, unknown>)[k];
        return Array.isArray(field) ? field.includes(v) : field === v;
      }),
    )) as never);
  const saves = vi.spyOn(AccountLink.prototype, 'save').mockImplementation(async function (this: AccountLink) {
    if (!this._id) {
      this._id = `l-${++linkN}`;
      links.push(this);
    }
  });
  const deletes = vi.spyOn(AccountLink.prototype, 'delete').mockImplementation(async function (this: AccountLink) {
    links.splice(links.indexOf(this), 1);
  });
  vi.spyOn(ConnectionApi, 'provider').mockImplementation(async (key) =>
    ROWS[key] ? new LinkProvider(key, key, ROWS[key]!, null) : null,
  );
  return {
    users,
    links,
    saves,
    deletes,
    addUser(id: string): User {
      const u = new User();
      u._id = id;
      users.set(id, u);
      return u;
    },
    addLink(userId: string, provider: string, externalId: string, extra: Partial<AccountLink> = {}): AccountLink {
      const l = Object.assign(new AccountLink(), {
        _id: `l-${++linkN}`,
        userId,
        provider,
        externalId,
        purposes: [...(ROWS[provider] ?? [])],
        ...extra,
      });
      links.push(l);
      return l;
    },
  };
}

/**
 * Application is only ever called under the root frame `Backend` plants at
 * the network edge (`runRoot(Backend, …)`) — the frame the sign-up door
 * (`ModerationApi.signupRefusal` / `noteAddress`) admits (moderation D25).
 */
function fromBackend(app: Application) {
  class Backend {}
  const edge = <T>(fn: () => Promise<T>): Promise<T> =>
    ExecutionContextApi.runRoot(Backend, 'test', fn, { acting: { system: 'auth' } });
  return {
    findOrCreateUserFromProvider: (...a: Parameters<Application['findOrCreateUserFromProvider']>) =>
      edge(() => app.findOrCreateUserFromProvider(...a)),
  };
}

describe('Application provider spine', () => {
  let app: Application;

  beforeEach(() => {
    vi.restoreAllMocks();
    app = Application.get();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('defaultAvatarNameFor', () => {
    it('Google: givenName ?? displayName', () => {
      expect(Application.defaultAvatarNameFor('google', googleProfile())).toBe('Alice');
    });
    it('Twitch: displayName ?? login (never Unnamed)', () => {
      expect(Application.defaultAvatarNameFor('twitch', twitchProfile())).toBe('Streamer');
      const noDisplay = { ...twitchProfile(), displayName: '' };
      expect(Application.defaultAvatarNameFor('twitch', noDisplay)).toBe('streamer');
    });
    it('Kick: displayName ?? slug (never Unnamed)', () => {
      expect(Application.defaultAvatarNameFor('kick', kickProfile())).toBe('Streamer');
      const noDisplay = { ...kickProfile(), displayName: '' };
      expect(Application.defaultAvatarNameFor('kick', noDisplay)).toBe('Streamer');
    });
  });

  describe('findOrCreateUserFromProvider — every sign-in resolves through its link', () => {
    for (const [provider, profile] of [
      ['google', googleProfile()],
      ['twitch', twitchProfile()],
      ['kick', kickProfile()],
    ] as const) {
      it(`${provider}: the first sign-in makes an account and its link; the next resolves the same account`, async () => {
        const store = fakeStore();
        const first = (await fromBackend(app).findOrCreateUserFromProvider(provider, profile, undefined, true))!;
        const second = await fromBackend(app).findOrCreateUserFromProvider(provider, profile, undefined, true);
        expect(second).toBe(first);
        expect(store.users.size).toBe(1);
        expect(store.links).toHaveLength(1);
        const link = store.links[0]!;
        expect(link.userId).toBe(first);
        expect(link.provider).toBe(provider);
        expect(link.externalId).toBe(profile.id);
        expect(link.purposes).toEqual(ROWS[provider]);
        // The account holds nothing about it.
        expect(Object.keys(store.users.get(first)!)).not.toContain(`${provider}ProfileId`);
      });
    }

    it('a link reads its site into the one shape: Google email + given name, Kick slug + channel', async () => {
      const store = fakeStore();
      await fromBackend(app).findOrCreateUserFromProvider('google', googleProfile(), undefined, true);
      await fromBackend(app).findOrCreateUserFromProvider('kick', kickProfile(), undefined, true);
      const [google, kick] = store.links;
      expect(google!.handle).toBe('alice@example.com');
      expect(google!.emails).toEqual(['alice@example.com']);
      expect(google!.givenName).toBe('Alice');
      expect(google!.avatarUrl).toBe('http://example.com/photo.jpg');
      expect(kick!.handle).toBe('streamer');
      expect(kick!.channelId).toBe('123');
      // Kick's email is not one the site vouches for: never stored as verified.
      expect(kick!.emails).toEqual([]);
    });

    it('⭐ a plain Twitch sign-in keeps a streamer\'s scopes (a re-login never narrows a grant)', async () => {
      const store = fakeStore();
      const id = (await fromBackend(app).findOrCreateUserFromProvider('twitch', twitchProfile(), undefined, true))!;
      // The streamer re-consents for chat and the follower read …
      await app.linkProvider(
        id,
        'twitch',
        twitchProfile('t-1', ['user:read:email', 'user:write:chat', 'moderator:read:followers'], 'wide'),
      );
      // … then signs in again the plain way (the identity scope only).
      await fromBackend(app).findOrCreateUserFromProvider('twitch', twitchProfile('t-1', ['user:read:email'], 'narrow'), undefined, true);
      const link = store.links[0]!;
      expect(link.scopes).toEqual(['user:read:email', 'user:write:chat', 'moderator:read:followers']);
      expect(link.accessToken).toBe('wide');
    });

    it('a link whose account is gone signs in as a new account, keeping the link', async () => {
      const store = fakeStore();
      store.addLink('u-gone', 'twitch', 't-1');
      const id = await fromBackend(app).findOrCreateUserFromProvider('twitch', twitchProfile(), undefined, true);
      expect(id).not.toBe('u-gone');
      expect(store.links).toHaveLength(1);
      expect(store.links[0]!.userId).toBe(id);
    });

    it('a provider no document names refuses the sign-in (no account is made)', async () => {
      const store = fakeStore();
      vi.spyOn(ConnectionApi, 'provider').mockResolvedValue(null);
      await expect(fromBackend(app).findOrCreateUserFromProvider('twitch', twitchProfile(), undefined, true)).rejects.toThrow(/no provider document/);
      expect(store.links).toHaveLength(0);
    });
  });

  describe('⭐ the age mark — no door mints an unmarked account (front-page D13)', () => {
    for (const [provider, profile] of [
      ['google', googleProfile()],
      ['twitch', twitchProfile()],
      ['kick', kickProfile()],
    ] as const) {
      it(`${provider}: with no answer nothing is minted; with one, the account is marked before its first save`, async () => {
        const store = fakeStore();
        expect(await fromBackend(app).findOrCreateUserFromProvider(provider, profile)).toBeNull();
        expect(store.users.size).toBe(0);
        expect(store.links).toHaveLength(0);
        const marks: boolean[] = [];
        vi.mocked(User.prototype.save).mockImplementation(async function (this: User) {
          marks.push(this.isOver13());
          if (!this._id) this._id = 'u-1';
          store.users.set(this._id, this);
        });
        const id = (await fromBackend(app).findOrCreateUserFromProvider(provider, profile, undefined, true))!;
        expect(store.users.get(id)!.isOver13()).toBe(true);
        // Every save of the new account carried the mark — the first included.
        expect(marks.length).toBeGreaterThan(0);
        expect(marks.every((m) => m)).toBe(true);
      });
    }

    it('an older account with no mark signs in either way, and is marked when the answer comes with it', async () => {
      const store = fakeStore();
      const older = store.addUser('u-old');
      store.addLink('u-old', 'twitch', 't-1');
      expect(await fromBackend(app).findOrCreateUserFromProvider('twitch', twitchProfile())).toBe('u-old');
      expect(older.isOver13()).toBe(false);
      expect(await fromBackend(app).findOrCreateUserFromProvider('twitch', twitchProfile(), undefined, true)).toBe('u-old');
      expect(older.isOver13()).toBe(true);
      expect(store.users.size).toBe(1);
    });
  });

  describe('linkProvider', () => {
    it('attaches an unowned identity → linked; the capital ledger re-answers', async () => {
      const store = fakeStore();
      store.addUser('u-1');
      store.addLink('u-1', 'google', 'g-1');
      const changed = vi.spyOn(StandingApi, 'accountChanged').mockResolvedValue();
      const result = await app.linkProvider('u-1', 'twitch', twitchProfile());
      expect(result.status).toBe('linked');
      const twitch = store.links.find((l) => l.provider === 'twitch')!;
      expect(twitch.userId).toBe('u-1');
      // ⭐ A held gift attaches the moment its account is linked (capital-faucet D4).
      expect(changed).toHaveBeenCalledWith('u-1');
    });

    it('⭐ GitLab — a generic provider — links with its verified emails, purpose contribution', async () => {
      const store = fakeStore();
      store.addUser('u-1');
      const result = await app.linkProvider('u-1', 'gitlab', gitlabIdentity());
      expect(result.status).toBe('linked');
      const gitlab = store.links.find((l) => l.provider === 'gitlab')!;
      expect(gitlab.externalId).toBe('42');
      expect(gitlab.handle).toBe('obobalu');
      expect(gitlab.emails).toEqual(['o@example.com']);
      expect(gitlab.isFor('contribution')).toBe(true);
      expect(gitlab.isFor('login')).toBe(false);
      expect((await AccountLink.byEmail('O@example.com'))[0]).toBe(gitlab);
    });

    it('re-linking the already-linked identity is a success that writes no new link', async () => {
      const store = fakeStore();
      store.addUser('u-1');
      store.addLink('u-1', 'twitch', 't-1');
      const result = await app.linkProvider('u-1', 'twitch', twitchProfile());
      expect(result.status).toBe('already-linked');
      expect(store.links).toHaveLength(1);
    });

    it('refuses an identity another account holds → collision, no write', async () => {
      const store = fakeStore();
      store.addUser('u-other');
      store.addUser('u-1');
      const theirs = store.addLink('u-other', 'kick', 'k-1', { handle: 'theirs' });
      const result = await app.linkProvider('u-1', 'kick', kickProfile());
      expect(result.status).toBe('collision');
      if (result.status === 'collision') expect(result.message).toMatch(/already linked to another login/i);
      expect(store.saves).not.toHaveBeenCalled();
      expect(theirs.userId).toBe('u-other');
      expect(theirs.handle).toBe('theirs');
    });
  });

  describe('unlinkProvider', () => {
    it('deletes the link (and its tokens) → unlinked; the capital ledger re-answers', async () => {
      const store = fakeStore();
      store.addUser('u-1');
      store.addLink('u-1', 'google', 'g-1');
      store.addLink('u-1', 'twitch', 't-1');
      const changed = vi.spyOn(StandingApi, 'accountChanged').mockResolvedValue();
      const result = await app.unlinkProvider('u-1', 'twitch');
      expect(result.status).toBe('unlinked');
      expect(store.deletes).toHaveBeenCalledTimes(1);
      expect(store.links.map((l) => l.provider)).toEqual(['google']);
      expect(changed).toHaveBeenCalledWith('u-1');
    });

    it('refuses unlinking the only way to sign in → only-provider', async () => {
      const store = fakeStore();
      store.addUser('u-1');
      store.addLink('u-1', 'kick', 'k-1');
      // A contribution link is no way to sign in.
      store.addLink('u-1', 'gitlab', '42');
      const result = await app.unlinkProvider('u-1', 'kick');
      expect(result.status).toBe('only-provider');
      expect(store.deletes).not.toHaveBeenCalled();
    });

    it('a link that is no way to sign in unlinks freely', async () => {
      const store = fakeStore();
      store.addUser('u-1');
      store.addLink('u-1', 'google', 'g-1');
      store.addLink('u-1', 'gitlab', '42');
      expect((await app.unlinkProvider('u-1', 'gitlab')).status).toBe('unlinked');
    });

    it('a google user with a kick link may unlink google (kick signs in)', async () => {
      const store = fakeStore();
      store.addUser('u-1');
      store.addLink('u-1', 'google', 'g-1');
      store.addLink('u-1', 'kick', 'k-1');
      expect((await app.unlinkProvider('u-1', 'google')).status).toBe('unlinked');
    });

    it('unlinking a not-linked provider is a no-op success', async () => {
      const store = fakeStore();
      store.addUser('u-1');
      store.addLink('u-1', 'google', 'g-1');
      expect((await app.unlinkProvider('u-1', 'twitch')).status).toBe('not-linked');
    });
  });

  describe('the YouTube step-up — its own link (D31)', () => {
    it('stores a youtube link keyed by the channel, for broadcast; the capital ledger re-answers', async () => {
      const store = fakeStore();
      store.addUser('u-1');
      store.addLink('u-1', 'google', 'g-1', { displayName: 'Alice' });
      vi.spyOn(YoutubeClient.get(), 'userToken').mockResolvedValue('access');
      vi.spyOn(YoutubeClient.get(), 'myChannelId').mockResolvedValue('UC-1');
      const changed = vi.spyOn(StandingApi, 'accountChanged').mockResolvedValue();
      expect(await app.storeYoutubeStepUp('u-1', 'g-1', 'refresh')).toBe('success');
      const youtube = store.links.find((l) => l.provider === 'youtube')!;
      expect(youtube.externalId).toBe('UC-1');
      expect(youtube.handle).toBe('UC-1');
      expect(youtube.refreshToken).toBe('refresh');
      expect(youtube.isFor('broadcast')).toBe(true);
      expect(changed).toHaveBeenCalledWith('u-1');
    });

    it('refuses a Google identity that is not this account\'s, a grant with no token, and no channel', async () => {
      const store = fakeStore();
      store.addUser('u-1');
      store.addUser('u-2');
      store.addLink('u-2', 'google', 'g-2');
      store.addLink('u-1', 'google', 'g-1');
      vi.spyOn(YoutubeClient.get(), 'userToken').mockResolvedValue('access');
      const channel = vi.spyOn(YoutubeClient.get(), 'myChannelId').mockResolvedValue(null);
      expect(await app.storeYoutubeStepUp('u-1', 'g-2', 'refresh')).toBe('not-linked');
      expect(await app.storeYoutubeStepUp('u-1', 'g-1', '')).toBe('no-token');
      expect(await app.storeYoutubeStepUp('u-1', 'g-1', 'refresh')).toBe('no-channel');
      channel.mockResolvedValue('UC-taken');
      store.addLink('u-2', 'youtube', 'UC-taken');
      expect(await app.storeYoutubeStepUp('u-1', 'g-1', 'refresh')).toBe('not-linked');
      expect(store.links.filter((l) => l.provider === 'youtube')).toHaveLength(1);
    });
  });
});

/**
 * Application provider-spine tests — provider-parameterized resolution,
 * linking (collision-refuse + idempotent re-link), unlinking
 * (at-least-one invariant + orphan-profile deletion + no-op), and the
 * provider-agnostic default avatar name.
 *
 * `User` / `TwitchProfile` / `GoogleProfile` route through PM; the
 * Document statics are stubbed directly (no Mongo). The encrypted-token
 * round-trip is covered separately in `TwitchProfile.test.ts`.
 */

import "../../test-bootstrap";
import { spySaveMany } from '../../mud/lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Application } from '../Application';
import { ExecutionContextApi } from '../../mud/api/execution-context';
import { PersistenceManager } from '../PersistenceManager';
import { User } from '../../mud/lib/identity/User';
import { TwitchProfile } from '../../mud/lib/identity/TwitchProfile';
import { KickProfile } from '../../mud/lib/identity/KickProfile';
import { GoogleProfile } from '../../mud/lib/identity/GoogleProfile';
import { StandingApi } from '../../mud/api/standing';
import { YoutubeClient } from '../YoutubeClient';
import type {
  PassportGoogleProfile,
  PassportTwitchProfileWithTokens,
  PassportKickProfileWithTokens,
} from '@saxonberg/types';

function googleProfile(id = 'g-1'): PassportGoogleProfile {
  return {
    id,
    displayName: 'Alice Smith',
    name: { givenName: 'Alice', familyName: 'Smith' },
    emails: [{ value: 'alice@example.com', verified: true }],
    photos: [{ value: 'http://example.com/photo.jpg' }],
    _json: { id },
    provider: 'google',
  } as unknown as PassportGoogleProfile;
}

function kickProfile(id = 'k-1'): PassportKickProfileWithTokens {
  return {
    id,
    slug: 'streamer',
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

function twitchProfile(id = 't-1'): PassportTwitchProfileWithTokens {
  return {
    id,
    login: 'streamer',
    displayName: 'Streamer',
    email: 'streamer@example.com',
    _json: { id },
    accessToken: 'at',
    refreshToken: 'rt',
    expiresAt: 1000,
    scopes: ['user:read:email'],
  };
}

/**
 * A mutable in-memory User stand-in: `find` / `findById` return the
 * registered records; `save` mutates them. Captures what the spine reads
 * and writes without a database.
 */
function fakeUserStore() {
  const users = new Map<string, Partial<User> & { _id: string }>();
  let counter = 0;

  vi.spyOn(User, 'find').mockImplementation(async (query) => {
    const entry = Object.entries(query)[0];
    if (!entry) return [];
    const [field, value] = entry;
    return [...users.values()].filter(
      (u) => (u as Record<string, unknown>)[field] === value
    ) as unknown as User[];
  });
  vi.spyOn(User, 'findById').mockImplementation(async (id) => {
    return (users.get(id) as unknown as User) ?? null;
  });

  return {
    users,
    addUser(rec: Partial<User> & { _id: string }) {
      const full = {
        ...rec,
        hasAnyProvider(this: {
          googleProfileId?: string;
          twitchProfileId?: string;
        }) {
          return !!(this.googleProfileId || this.twitchProfileId);
        },
        save: vi.fn(async function (this: { _id: string }) {
          users.set(this._id, this as never);
        }),
      } as unknown as Partial<User> & { _id: string };
      users.set(rec._id, full);
      return full;
    },
    nextId() {
      return `u-${++counter}`;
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
    findOrCreateUserFromGoogle: (...a: Parameters<Application['findOrCreateUserFromGoogle']>) =>
      edge(() => app.findOrCreateUserFromGoogle(...a)),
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
      expect(Application.defaultAvatarNameFor('google', googleProfile())).toBe(
        'Alice'
      );
    });
    it('Twitch: displayName ?? login (never Unnamed)', () => {
      expect(Application.defaultAvatarNameFor('twitch', twitchProfile())).toBe(
        'Streamer'
      );
      const noDisplay = { ...twitchProfile(), displayName: '' };
      expect(Application.defaultAvatarNameFor('twitch', noDisplay)).toBe(
        'streamer'
      );
    });
    it('Kick: displayName ?? slug (never Unnamed)', () => {
      expect(Application.defaultAvatarNameFor('kick', kickProfile())).toBe(
        'Streamer'
      );
      const noDisplay = { ...kickProfile(), displayName: '' };
      expect(Application.defaultAvatarNameFor('kick', noDisplay)).toBe(
        'streamer'
      );
    });
  });

  describe('findOrCreateUserFromProvider — resolution', () => {
    it('Twitch login creates User + TwitchProfile; returning login → same User', async () => {
      const store = fakeUserStore();
      const saved: TwitchProfile[] = [];
      let existing: TwitchProfile | null = null;
      vi.spyOn(TwitchProfile, 'findByTwitchUserId').mockImplementation(
        async () => existing
      );
      // Stub the Document save so the TwitchProfile gets an _id and is
      // visible to the next findByTwitchUserId.
      vi.spyOn(TwitchProfile.prototype, 'save').mockImplementation(
        async function (this: TwitchProfile) {
          if (!this._id) this._id = 'tp-1';
          saved.push(this);
          existing = saved[saved.length - 1] ?? null;
        }
      );
      // The User created on first login carries twitchProfileId.
      const createdIds: string[] = [];
      vi.spyOn(User.prototype, 'save').mockImplementation(async function (
        this: User
      ) {
        if (!this._id) this._id = store.nextId();
        createdIds.push(this._id);
        store.users.set(this._id, this as never);
      });

      const first = await fromBackend(app).findOrCreateUserFromProvider(
        'twitch',
        twitchProfile()
      );
      const second = await fromBackend(app).findOrCreateUserFromProvider(
        'twitch',
        twitchProfile()
      );

      expect(first).toBe(second);
      // Exactly one User created (second login resolved the existing one).
      expect(createdIds).toHaveLength(1);
      const user = store.users.get(first)!;
      expect((user as Record<string, unknown>).twitchProfileId).toBe('tp-1');
    });

    it('Google path still routes through provider param (regression)', async () => {
      const store = fakeUserStore();
      const pm = PersistenceManager.get();
      vi.spyOn(pm, 'find').mockResolvedValue([]);
      vi.spyOn(pm, 'save').mockResolvedValue('gp-1');
      spySaveMany(pm);
      vi.spyOn(User.prototype, 'save').mockImplementation(async function (
        this: User
      ) {
        if (!this._id) this._id = store.nextId();
        store.users.set(this._id, this as never);
      });

      const id = await fromBackend(app).findOrCreateUserFromGoogle(googleProfile());
      const user = store.users.get(id)!;
      expect((user as Record<string, unknown>).googleProfileId).toBe('gp-1');
    });
  });

  describe('linkProvider', () => {
    it('attaches an unowned profile → linked; symmetric across providers', async () => {
      const store = fakeUserStore();
      const user = store.addUser({ _id: 'u-1', googleProfileId: 'gp-1' });
      vi.spyOn(TwitchProfile, 'findByTwitchUserId').mockResolvedValue(null);
      vi.spyOn(TwitchProfile.prototype, 'save').mockImplementation(
        async function (this: TwitchProfile) {
          this._id = 'tp-1';
        }
      );

      const changed = vi.spyOn(StandingApi, 'accountChanged').mockResolvedValue();
      const result = await app.linkProvider('u-1', 'twitch', twitchProfile());
      expect(result.status).toBe('linked');
      expect((user as Record<string, unknown>).twitchProfileId).toBe('tp-1');
      // ⭐ A held gift attaches the moment its account is linked (capital-faucet D4).
      expect(changed).toHaveBeenCalledWith('u-1');
    });

    it('re-linking the already-linked provider is a no-op success', async () => {
      const store = fakeUserStore();
      store.addUser({
        _id: 'u-1',
        googleProfileId: 'gp-1',
        twitchProfileId: 'tp-1',
      });
      vi.spyOn(TwitchProfile, 'findByTwitchUserId').mockResolvedValue({
        _id: 'tp-1',
        save: vi.fn().mockResolvedValue(undefined),
      } as unknown as TwitchProfile);

      const result = await app.linkProvider('u-1', 'twitch', twitchProfile());
      expect(result.status).toBe('already-linked');
    });

    it('refuses a profile owned by a different User → collision, no mutation', async () => {
      const store = fakeUserStore();
      // tp-1 already EXISTS and is owned by another user — the real
      // collision scenario (an existing profile, not a fresh grant).
      store.addUser({ _id: 'u-other', twitchProfileId: 'tp-1' });
      const me = store.addUser({ _id: 'u-1', googleProfileId: 'gp-1' });
      vi.spyOn(TwitchProfile, 'findByTwitchUserId').mockResolvedValue({
        _id: 'tp-1',
      } as unknown as TwitchProfile);
      // The collided profile must NOT be written — ownership is checked
      // before any upsert, so save() is never reached.
      const save = vi
        .spyOn(TwitchProfile.prototype, 'save')
        .mockResolvedValue(undefined as never);

      const result = await app.linkProvider('u-1', 'twitch', twitchProfile());
      expect(result.status).toBe('collision');
      if (result.status === 'collision') {
        expect(result.message).toMatch(/already linked to another login/i);
      }
      // No write to the collided profile, no mutation on my user.
      expect(save).not.toHaveBeenCalled();
      expect((me as Record<string, unknown>).twitchProfileId).toBeUndefined();
    });
  });

  describe('unlinkProvider', () => {
    it('clears the FK and deletes the orphaned profile → unlinked', async () => {
      const store = fakeUserStore();
      const user = store.addUser({
        _id: 'u-1',
        googleProfileId: 'gp-1',
        twitchProfileId: 'tp-1',
      });
      const del = vi.fn().mockResolvedValue(undefined);
      vi.spyOn(TwitchProfile, 'findById').mockResolvedValue({
        _id: 'tp-1',
        delete: del,
      } as unknown as TwitchProfile);

      const changed = vi.spyOn(StandingApi, 'accountChanged').mockResolvedValue();
      const result = await app.unlinkProvider('u-1', 'twitch');
      expect(result.status).toBe('unlinked');
      expect((user as Record<string, unknown>).twitchProfileId).toBeUndefined();
      expect(del).toHaveBeenCalledTimes(1);
      // The capital ledger re-answers what this account no longer links (capital-faucet D4).
      expect(changed).toHaveBeenCalledWith('u-1');
    });

    it('the YouTube step-up re-answers the account’s capital (capital-faucet D4)', async () => {
      const store = fakeUserStore();
      store.addUser({ _id: 'u-1', googleProfileId: 'gp-1' });
      const profile = Object.assign(new GoogleProfile(), { _id: 'gp-1', googleId: 'g-1' });
      vi.spyOn(GoogleProfile, 'findById').mockResolvedValue(profile);
      vi.spyOn(GoogleProfile.prototype, 'save').mockResolvedValue();
      vi.spyOn(YoutubeClient.get(), 'userToken').mockResolvedValue('access');
      vi.spyOn(YoutubeClient.get(), 'myChannelId').mockResolvedValue('UC-1');
      const changed = vi.spyOn(StandingApi, 'accountChanged').mockResolvedValue();
      expect(await app.storeYoutubeStepUp('u-1', 'g-1', 'refresh')).toBe('success');
      expect(profile.youtubeChannelId).toBe('UC-1');
      expect(changed).toHaveBeenCalledWith('u-1');
    });

    it('refuses unlinking the only provider → only-provider (invariant holds)', async () => {
      const store = fakeUserStore();
      const user = store.addUser({ _id: 'u-1', twitchProfileId: 'tp-1' });
      const del = vi.fn();
      vi.spyOn(TwitchProfile, 'findById').mockResolvedValue({
        _id: 'tp-1',
        delete: del,
      } as unknown as TwitchProfile);

      const result = await app.unlinkProvider('u-1', 'twitch');
      expect(result.status).toBe('only-provider');
      // Invariant defended: nothing cleared, nothing deleted.
      expect((user as Record<string, unknown>).twitchProfileId).toBe('tp-1');
      expect(del).not.toHaveBeenCalled();
    });

    it('unlinking a not-linked provider is a no-op success', async () => {
      const store = fakeUserStore();
      store.addUser({ _id: 'u-1', googleProfileId: 'gp-1' });
      const result = await app.unlinkProvider('u-1', 'twitch');
      expect(result.status).toBe('not-linked');
    });

    it('deletes a Google orphan via GoogleProfile on unlink', async () => {
      const store = fakeUserStore();
      store.addUser({
        _id: 'u-1',
        googleProfileId: 'gp-1',
        twitchProfileId: 'tp-1',
      });
      const del = vi.fn().mockResolvedValue(undefined);
      vi.spyOn(GoogleProfile, 'findById').mockResolvedValue({
        _id: 'gp-1',
        delete: del,
      } as unknown as GoogleProfile);

      const result = await app.unlinkProvider('u-1', 'google');
      expect(result.status).toBe('unlinked');
      expect(del).toHaveBeenCalledTimes(1);
    });
  });


  describe('kick — the third co-equal provider', () => {
    it('Kick login creates User + KickProfile; returning login → same User', async () => {
      const store = fakeUserStore();
      const saved: KickProfile[] = [];
      let existing: KickProfile | null = null;
      vi.spyOn(KickProfile, 'findByKickUserId').mockImplementation(
        async () => existing
      );
      vi.spyOn(KickProfile.prototype, 'save').mockImplementation(
        async function (this: KickProfile) {
          if (!this._id) this._id = 'kp-1';
          saved.push(this);
          existing = saved[saved.length - 1] ?? null;
        }
      );
      const createdIds: string[] = [];
      vi.spyOn(User.prototype, 'save').mockImplementation(async function (
        this: User
      ) {
        if (!this._id) this._id = store.nextId();
        createdIds.push(this._id);
        store.users.set(this._id, this as never);
      });

      const first = await fromBackend(app).findOrCreateUserFromProvider(
        'kick',
        kickProfile()
      );
      const second = await fromBackend(app).findOrCreateUserFromProvider(
        'kick',
        kickProfile()
      );

      expect(first).toBe(second);
      expect(createdIds).toHaveLength(1);
      const user = store.users.get(first)!;
      expect((user as Record<string, unknown>).kickProfileId).toBe('kp-1');
      // The profile captured slug + broadcaster id (lowercased slug).
      expect(saved[0]!.slug).toBe('streamer');
      expect(saved[0]!.broadcasterUserId).toBe('123');
    });

    it('linkProvider attaches a kick profile; collision refused', async () => {
      const store = fakeUserStore();
      store.addUser({ _id: 'u-1', googleProfileId: 'gp-1' });
      store.addUser({ _id: 'u-2', kickProfileId: 'kp-1' });
      vi.spyOn(KickProfile, 'findByKickUserId').mockResolvedValue({
        _id: 'kp-1',
      } as unknown as KickProfile);

      // kp-1 belongs to u-2 → linking it to u-1 collides, no write.
      const collision = await app.linkProvider('u-1', 'kick', kickProfile());
      expect(collision.status).toBe('collision');
      expect(
        (store.users.get('u-1') as Record<string, unknown>).kickProfileId
      ).toBeUndefined();
    });

    it('unlinking kick on a multi-provider user clears FK + deletes doc', async () => {
      const store = fakeUserStore();
      const user = store.addUser({
        _id: 'u-1',
        googleProfileId: 'gp-1',
        kickProfileId: 'kp-1',
      });
      const del = vi.fn().mockResolvedValue(undefined);
      vi.spyOn(KickProfile, 'findById').mockResolvedValue({
        _id: 'kp-1',
        delete: del,
      } as unknown as KickProfile);

      const result = await app.unlinkProvider('u-1', 'kick');
      expect(result.status).toBe('unlinked');
      expect((user as Record<string, unknown>).kickProfileId).toBeUndefined();
      expect(del).toHaveBeenCalledTimes(1);
    });

    it('a kick-only user unlinking kick → only-provider (all FKs counted)', async () => {
      const store = fakeUserStore();
      const user = store.addUser({ _id: 'u-1', kickProfileId: 'kp-1' });
      const del = vi.fn();
      vi.spyOn(KickProfile, 'findById').mockResolvedValue({
        _id: 'kp-1',
        delete: del,
      } as unknown as KickProfile);

      const result = await app.unlinkProvider('u-1', 'kick');
      expect(result.status).toBe('only-provider');
      expect((user as Record<string, unknown>).kickProfileId).toBe('kp-1');
      expect(del).not.toHaveBeenCalled();
    });

    it('a google-only user with a kick link may unlink google (kick counts)', async () => {
      const store = fakeUserStore();
      const user = store.addUser({
        _id: 'u-1',
        googleProfileId: 'gp-1',
        kickProfileId: 'kp-1',
      });
      const del = vi.fn().mockResolvedValue(undefined);
      vi.spyOn(GoogleProfile, 'findById').mockResolvedValue({
        _id: 'gp-1',
        delete: del,
      } as unknown as GoogleProfile);

      const result = await app.unlinkProvider('u-1', 'google');
      expect(result.status).toBe('unlinked');
      expect(
        (user as Record<string, unknown>).googleProfileId
      ).toBeUndefined();
      expect(del).toHaveBeenCalledTimes(1);
    });
  });

  describe('at-least-one invariant on create', () => {
    it('a freshly-created provider User carries exactly one FK', async () => {
      const store = fakeUserStore();
      vi.spyOn(TwitchProfile, 'findByTwitchUserId').mockResolvedValue(null);
      vi.spyOn(TwitchProfile.prototype, 'save').mockImplementation(
        async function (this: TwitchProfile) {
          this._id = 'tp-1';
        }
      );
      vi.spyOn(User.prototype, 'save').mockImplementation(async function (
        this: User
      ) {
        if (!this._id) this._id = store.nextId();
        store.users.set(this._id, this as never);
      });

      const id = await fromBackend(app).findOrCreateUserFromProvider(
        'twitch',
        twitchProfile()
      );
      const user = store.users.get(id) as unknown as User;
      expect(user.hasAnyProvider()).toBe(true);
      expect(user.googleProfileId).toBeUndefined();
      expect(user.twitchProfileId).toBe('tp-1');
    });
  });
});

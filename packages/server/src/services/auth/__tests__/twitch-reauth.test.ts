/**
 * Twitch incremental-scope re-consent — the logic the `/auth/twitch/reauth`
 * flow drives. The route itself is thin Express+passport glue (scope
 * assembly + force_verify, verified by typecheck); the load-bearing
 * behavior is `AccountLink.hasScope` and the write-back-to-the-existing-
 * link that `Application.linkProvider` performs when a same-user
 * re-consent arrives with a broadened scope set. DB stubbed (no Mongo),
 * mirroring `Application.providers.test.ts`.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Application } from '../../../backend/Application';
import { User } from '../../../mud/lib/identity/User';
import { AccountLink } from '../../../mud/lib/identity/AccountLink';
import {
  TWITCH_SCOPE_WRITE_CHAT,
  type PassportTwitchProfileWithTokens,
} from '@saxonberg/types';

function broadenedGrant(): PassportTwitchProfileWithTokens {
  return {
    id: 't-1',
    login: 'streamer',
    displayName: 'Streamer',
    email: 'streamer@example.com',
    _json: { id: 't-1' },
    accessToken: 'at-2',
    refreshToken: 'rt-2',
    expiresAt: 2000,
    // The re-consent returns identity + the newly-granted chat scope.
    scopes: ['user:read:email', TWITCH_SCOPE_WRITE_CHAT],
  };
}

describe('AccountLink.hasScope', () => {
  it('reports presence/absence of a scope', () => {
    const p = new AccountLink();
    p.scopes = ['user:read:email'];
    expect(p.hasScope('user:read:email')).toBe(true);
    expect(p.hasScope(TWITCH_SCOPE_WRITE_CHAT)).toBe(false);
    p.scopes = ['user:read:email', TWITCH_SCOPE_WRITE_CHAT];
    expect(p.hasScope(TWITCH_SCOPE_WRITE_CHAT)).toBe(true);
  });
});

describe('reauth write-back (incremental scope acquisition)', () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it('broadens scopes on the EXISTING link, no new row, already-linked', async () => {
    const app = Application.get();

    // The user already linked this Twitch identity with identity-only scope.
    const existingProfile = Object.assign(new AccountLink(), {
      _id: 'tp-1',
      userId: 'u-1',
      provider: 'twitch',
      externalId: 't-1',
      purposes: ['login', 'broadcast'],
      scopes: ['user:read:email'],
      accessToken: 'at-1',
      refreshToken: 'rt-1',
      expiresAt: 1000,
    });
    const save = vi.spyOn(existingProfile, 'save').mockResolvedValue(undefined);

    const user = { _id: 'u-1' } as unknown as User;

    // The link already names this account (no collision): the re-consent
    // writes through the SAME row and answers already-linked.
    vi.spyOn(AccountLink, 'of').mockResolvedValue(existingProfile);
    vi.spyOn(User, 'findById').mockResolvedValue(user);

    const result = await app.linkProvider('u-1', 'twitch', broadenedGrant());

    expect(result.status).toBe('already-linked');
    // Same link id, no second row.
    expect(existingProfile._id).toBe('tp-1');
    // Broadened scopes + rotated token written through to the existing row.
    expect(existingProfile.scopes).toContain(TWITCH_SCOPE_WRITE_CHAT);
    expect(existingProfile.accessToken).toBe('at-2');
    expect(save).toHaveBeenCalled();
  });
});

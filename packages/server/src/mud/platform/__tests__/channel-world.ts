/**
 * The chat suites' presence and follow seam (the forums audit fix wave): a
 * channel's live members are a record the catalogue keeps from the
 * presence events, and a join or a leave is the subject logic's one write
 * (the person's stored bit + the follower record). This kit stands those
 * up without a store:
 *
 *  - the kept transport over its in-memory fake (the follower records);
 *  - a home per avatar identity (`/home/<player id>`);
 *  - the subject catalogue at its path (the subscription policy);
 *  - `PlayerApi.findAvatarByPlayerId` over the suite's people;
 *  - `signIn` / `signOut` — the presence events, as a session raises them.
 *
 * Test-only. Lives under `__tests__/`.
 */

import { vi } from 'vitest';
import { EventApi } from '../../api/event';
import EventRegistry from '../idea/registry/EventRegistry';
// The module-load side effect registers EventSubscriptions (listener delivery needs it).
import '../idea/EventSubscriptions';
import { Events } from '../../lib/events';
import { DocumentApi } from '../../api/document';
import { ParcelApi } from '../../api/parcel';
import { PlayerApi } from '../../api/player';
import { ProxyApi } from '../../api/proxy';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { installKeptFake, type KeptFake } from '../../lib/document/__tests__/kept-fake';
import SubjectCatalogue from '../idea/catalogue/SubjectCatalogue';
import ChannelCatalogue from '../idea/catalogue/ChannelCatalogue';
import type { Stuff } from '../../lib/stuff/Stuff';
import type Avatar from '../../lib/character/Avatar';

export interface ChannelWorld {
  kept: KeptFake;
  /** A chat catalogue with its presence taps armed, as at boot. */
  catalogue(): Promise<ChannelCatalogue>;
  /** These people sign in (the session's `PlayerLoggedIn`). */
  signIn(...people: Avatar[]): Promise<void>;
  /** These people sign out (`PlayerLoggedOut`). */
  signOut(...people: Avatar[]): Promise<void>;
  /** Let go of every catalogue's taps. */
  close(): void;
}

/** Wait out the async presence handlers. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
}

export async function installChannelWorld(everyone: () => readonly Avatar[]): Promise<ChannelWorld> {
  // The event bus the presence events ride.
  const reg = makeStuffAtPath(() => new EventRegistry(), '/platform/idea/registry/EventRegistry');
  await reg.onCreate();
  EventApi._setRegistryForTesting(reg);
  const kept = installKeptFake();
  vi.spyOn(ParcelApi, 'homePathFor').mockImplementation((p) =>
    typeof p === 'string' && p.startsWith('/platform/agent/Avatar/') ? `/home/${p.slice(p.lastIndexOf('/') + 1)}` : null,
  );
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(
    (id: string) => everyone().find((a) => a.getPlayerId() === id) as Avatar | undefined,
  );
  const subjects = makeStuffAtPath(() => new SubjectCatalogue(), '/platform/idea/catalogue/SubjectCatalogue');
  subjects.forget();
  // No subject is written down here: one a suite wants found, it puts in `peek`.
  vi.spyOn(DocumentApi, 'read').mockResolvedValue(null);
  const made: ChannelCatalogue[] = [];
  return {
    kept,
    async catalogue() {
      const c = makeStuff(() => new ChannelCatalogue());
      made.push(c);
      await c.onCreate();
      return c;
    },
    async signIn(...people) {
      for (const p of people) EventApi.emit(Events.PlayerLoggedIn, { playerId: p.getPlayerId(), userId: '' });
      await settle();
    },
    async signOut(...people) {
      for (const p of people) EventApi.emit(Events.PlayerLoggedOut, { playerId: p.getPlayerId() });
      await settle();
    },
    close() {
      for (const c of made) (ProxyApi.unwrap(c as unknown as Stuff) as unknown as ChannelCatalogue).onDestruct();
    },
  };
}

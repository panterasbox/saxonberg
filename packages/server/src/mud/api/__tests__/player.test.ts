/**
 * Tests for PlayerApi
 *
 * Covers:
 * - Avatar registration and lookup by playerId
 * - Avatar unregistration
 * - Avatar count and listing
 * - Edge cases (missing playerId, duplicate registration)
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PlayerApi } from '../player';
import { PlayerLogic } from '../../platform/idea/api/PlayerLogic';
import { SecurityError } from '../../lib/security/errors';
import { StuffApi } from '../stuff';
import Avatar from '../../platform/agent/PrimaryAvatar';
import ShadeAvatar from '../../platform/agent/ShadeAvatar';
import SandboxAvatar from '../../platform/agent/sandbox/SandboxAvatar';
import { Idea } from '../../lib/stuff/Idea';
import type { Stuff } from '../../lib/stuff/Stuff';
import { User } from '../../lib/identity/User';
import Login from '../../platform/idea/Login';
import type Interactive from '../../platform/idea/Interactive';
import { ExecutionContextApi } from '../execution-context';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../lib/security/__tests__/test-setup';

// Mock Avatar objects for testing.
// The migration's methods-only contract means PlayerApi reads
// `avatar.getPlayerId()`; the mock has to implement those methods.
//
// ⚠ `getUser` is on the list because the registry now keeps a SECOND
// index — user id → avatar — so that "which avatar belongs to this
// account" stops being a `.find` over the whole roster. A stub missing
// it fails structurally, which is the fixture doing its job.
const createMockAvatar = (playerId: string, userId?: string): Avatar => {
  let _playerId = playerId;
  return {
    getPlayerId: () => _playerId,
    setPlayerId: (v: string) => { _playerId = v; },
    getName: () => 'Test',
    getSurname: () => 'User',
    getFullName: () => 'Test User',
    getUser: () => (userId ? ({ _id: userId } as User) : null),
    getPresentation: () => 'Test User',
    isDestroyed: () => false,
    isConnected: () => false,
    stuffId: `avatar-${playerId}`,
  } as unknown as Avatar;
};

describe('PlayerApi', () => {
  beforeEach(() => {
    // Clear all avatars before each test
    PlayerApi.clearAll();
  });

  describe('registerAvatar', () => {
    it('should register avatar by playerId', () => {
      const avatar = createMockAvatar('test123');

      PlayerApi.registerAvatar(avatar);

      const found = PlayerApi.findAvatarByPlayerId('test123');
      expect(found).toBe(avatar);
    });

    it('should handle avatar without playerId gracefully', () => {
      const avatar = createMockAvatar('');

      // Should not throw
      expect(() => PlayerApi.registerAvatar(avatar)).not.toThrow();

      // Should not be findable
      expect(PlayerApi.findAvatarByPlayerId('')).toBeUndefined();
    });

    it('should warn on duplicate registration', () => {
      const avatar1 = createMockAvatar('test123');
      const avatar2 = createMockAvatar('test123');

      // Register first avatar
      PlayerApi.registerAvatar(avatar1);

      // Register second avatar with same playerId (should warn but not throw)
      expect(() => PlayerApi.registerAvatar(avatar2)).not.toThrow();

      // Most recent registration should be kept (or first, depending on implementation)
      const found = PlayerApi.findAvatarByPlayerId('test123');
      expect(found).toBeDefined();
    });

    it('should register multiple avatars with different playerIds', () => {
      const avatar1 = createMockAvatar('player1');
      const avatar2 = createMockAvatar('player2');
      const avatar3 = createMockAvatar('player3');

      PlayerApi.registerAvatar(avatar1);
      PlayerApi.registerAvatar(avatar2);
      PlayerApi.registerAvatar(avatar3);

      expect(PlayerApi.findAvatarByPlayerId('player1')).toBe(avatar1);
      expect(PlayerApi.findAvatarByPlayerId('player2')).toBe(avatar2);
      expect(PlayerApi.findAvatarByPlayerId('player3')).toBe(avatar3);
    });
  });

  describe('unregisterAvatar', () => {
    it('should unregister avatar by playerId', () => {
      const avatar = createMockAvatar('test123');

      PlayerApi.registerAvatar(avatar);
      expect(PlayerApi.findAvatarByPlayerId('test123')).toBe(avatar);

      PlayerApi.unregisterAvatar(avatar);
      expect(PlayerApi.findAvatarByPlayerId('test123')).toBeUndefined();
    });

    it('should handle unregistering avatar without playerId gracefully', () => {
      const avatar = createMockAvatar('');

      // Should not throw
      expect(() => PlayerApi.unregisterAvatar(avatar)).not.toThrow();
    });

    it('should handle unregistering non-existent avatar gracefully', () => {
      const avatar = createMockAvatar('nonexistent');

      // Should not throw
      expect(() => PlayerApi.unregisterAvatar(avatar)).not.toThrow();
    });

    it('should not affect other avatars when unregistering', () => {
      const avatar1 = createMockAvatar('player1');
      const avatar2 = createMockAvatar('player2');

      PlayerApi.registerAvatar(avatar1);
      PlayerApi.registerAvatar(avatar2);

      PlayerApi.unregisterAvatar(avatar1);

      expect(PlayerApi.findAvatarByPlayerId('player1')).toBeUndefined();
      expect(PlayerApi.findAvatarByPlayerId('player2')).toBe(avatar2);
    });
  });

  describe('findAvatarByPlayerId', () => {
    it('should return avatar for valid playerId', () => {
      const avatar = createMockAvatar('test123');

      PlayerApi.registerAvatar(avatar);

      const found = PlayerApi.findAvatarByPlayerId('test123');
      expect(found).toBe(avatar);
    });

    it('should return undefined for non-existent playerId', () => {
      const found = PlayerApi.findAvatarByPlayerId('nonexistent');
      expect(found).toBeUndefined();
    });

    it('should return undefined after unregistration', () => {
      const avatar = createMockAvatar('test123');

      PlayerApi.registerAvatar(avatar);
      PlayerApi.unregisterAvatar(avatar);

      const found = PlayerApi.findAvatarByPlayerId('test123');
      expect(found).toBeUndefined();
    });
  });

  describe('getAllAvatars', () => {
    it('should return empty array when no avatars registered', () => {
      const avatars = PlayerApi.getAllAvatars();

      expect(avatars).toEqual([]);
      expect(avatars).toHaveLength(0);
    });

    it('should return all registered avatars', () => {
      const avatar1 = createMockAvatar('player1');
      const avatar2 = createMockAvatar('player2');
      const avatar3 = createMockAvatar('player3');

      PlayerApi.registerAvatar(avatar1);
      PlayerApi.registerAvatar(avatar2);
      PlayerApi.registerAvatar(avatar3);

      const avatars = PlayerApi.getAllAvatars();

      expect(avatars).toHaveLength(3);
      expect(avatars).toContain(avatar1);
      expect(avatars).toContain(avatar2);
      expect(avatars).toContain(avatar3);
    });

    it('should return updated list after unregistration', () => {
      const avatar1 = createMockAvatar('player1');
      const avatar2 = createMockAvatar('player2');

      PlayerApi.registerAvatar(avatar1);
      PlayerApi.registerAvatar(avatar2);

      PlayerApi.unregisterAvatar(avatar1);

      const avatars = PlayerApi.getAllAvatars();

      expect(avatars).toHaveLength(1);
      expect(avatars).toContain(avatar2);
      expect(avatars).not.toContain(avatar1);
    });
  });

  /**
   * ⭐ The three keyed reads that replaced `.find`/`.filter` over the
   * whole roster. `getAllAvatars` STAYS — it is the broadcast set, and
   * its size is bounded by concurrency — but finding ONE person in it
   * was a scan wearing a nice name.
   */
  describe('the keyed reads', () => {
    it('findAvatarByName matches the name or the presentation', () => {
      const a = createMockAvatar('p1');
      PlayerApi.registerAvatar(a);
      expect(PlayerApi.findAvatarByName('test')).toBe(a);
      expect(PlayerApi.findAvatarByName('TEST USER')).toBe(a);
      expect(PlayerApi.findAvatarByName('nobody')).toBeUndefined();
      expect(PlayerApi.findAvatarByName('  ')).toBeUndefined();
    });

    it('findAvatarByUserId is an index, maintained by register/unregister', () => {
      const a = createMockAvatar('p1', 'u1');
      PlayerApi.registerAvatar(a);
      expect(PlayerApi.findAvatarByUserId('u1')).toBe(a);
      PlayerApi.unregisterAvatar(a);
      expect(PlayerApi.findAvatarByUserId('u1')).toBeUndefined();
    });

    it('connectedAvatars is the roster source — disconnected are out', () => {
      const offline = createMockAvatar('p1');
      const online = {
        ...createMockAvatar('p2'),
        isConnected: () => true,
      } as unknown as Avatar;
      PlayerApi.registerAvatar(offline);
      PlayerApi.registerAvatar(online);
      expect(PlayerApi.getAllAvatars()).toHaveLength(2);
      expect(PlayerApi.connectedAvatars()).toEqual([online]);
    });
  });

  describe('getAvatarCount', () => {
    it('should return 0 when no avatars registered', () => {
      expect(PlayerApi.getAvatarCount()).toBe(0);
    });

    it('should return correct count for registered avatars', () => {
      const avatar1 = createMockAvatar('player1');
      const avatar2 = createMockAvatar('player2');
      const avatar3 = createMockAvatar('player3');

      PlayerApi.registerAvatar(avatar1);
      expect(PlayerApi.getAvatarCount()).toBe(1);

      PlayerApi.registerAvatar(avatar2);
      expect(PlayerApi.getAvatarCount()).toBe(2);

      PlayerApi.registerAvatar(avatar3);
      expect(PlayerApi.getAvatarCount()).toBe(3);
    });

    it('should return updated count after unregistration', () => {
      const avatar1 = createMockAvatar('player1');
      const avatar2 = createMockAvatar('player2');

      PlayerApi.registerAvatar(avatar1);
      PlayerApi.registerAvatar(avatar2);
      expect(PlayerApi.getAvatarCount()).toBe(2);

      PlayerApi.unregisterAvatar(avatar1);
      expect(PlayerApi.getAvatarCount()).toBe(1);

      PlayerApi.unregisterAvatar(avatar2);
      expect(PlayerApi.getAvatarCount()).toBe(0);
    });
  });

  describe('loadAvatarsForUser', () => {
    let mockAvatar1: Avatar;
    let mockAvatar2: Avatar;

    function makeUser(id: string, playerIds: string[] = []): User {
      const user = new User();
      // MIGRATION: User has not yet been migrated to the methods-only
      // contract; bracket assignment until `setUserId` / `setPlayerIds`
      // land on the User class.
      user._id = id;
      user.playerIds = [...playerIds];
      return user;
    }

    beforeEach(async () => {
      mockAvatar1 = makeStuff(() => new Avatar());
      mockAvatar1.setPlayerId('player1');
      mockAvatar1.setName('Alice');
      mockAvatar2 = makeStuff(() => new Avatar());
      mockAvatar2.setPlayerId('player2');
      mockAvatar2.setName('Bob');
      // The retirement's materialize path consults the persistence
      // spine before cloning (snapshot present → seed-overlay clone).
      const { PersistableApi } = await import('../persistable');
      vi.spyOn(PersistableApi, 'hasRecord').mockResolvedValue(true);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('clones one avatar per playerId on the user', async () => {
      const user = makeUser('user1', ['player1', 'player2']);
      const cloneSpy = vi
        .spyOn(StuffApi, 'clone')
        .mockResolvedValueOnce(mockAvatar1)
        .mockResolvedValueOnce(mockAvatar2);

      const avatars = await PlayerApi.loadAvatarsForUser(user);

      expect(cloneSpy).toHaveBeenCalledTimes(2);
      expect(avatars).toHaveLength(2);
      expect(avatars[0]).toBe(mockAvatar1);
      expect(avatars[1]).toBe(mockAvatar2);
    });

    it('threads { user, playerId } context into clone', async () => {
      const user = makeUser('user1', ['player1']);
      const cloneSpy = vi.spyOn(StuffApi, 'clone').mockResolvedValue(mockAvatar1);

      await PlayerApi.loadAvatarsForUser(user);

      // Snapshot-backed identity: the clone SOURCE is the shared seed;
      // the minted identity path rides `asIdentityPath` (D17 — the
      // clone's templatePath stays the seed ROW).
      expect(cloneSpy).toHaveBeenCalledWith(
        Avatar.ROW_TEMPLATE_PATH,
        { user, playerId: 'player1' },
        { asIdentityPath: Avatar.getTemplatePath('player1') },
      );
    });

    it('reuses Avatars already registered (multiplexing)', async () => {
      const user = makeUser('user1', ['player1']);
      PlayerApi.registerAvatar(mockAvatar1);

      const cloneSpy = vi.spyOn(StuffApi, 'clone');

      const avatars = await PlayerApi.loadAvatarsForUser(user);

      expect(cloneSpy).not.toHaveBeenCalled();
      expect(avatars).toHaveLength(1);
      expect(avatars[0]).toBe(mockAvatar1);
    });

    it('handles a user with no playerIds', async () => {
      const user = makeUser('user1');
      const cloneSpy = vi.spyOn(StuffApi, 'clone');

      const avatars = await PlayerApi.loadAvatarsForUser(user);

      expect(cloneSpy).not.toHaveBeenCalled();
      expect(avatars).toEqual([]);
    });

    it('clones once for two concurrent connects and shares the avatar', async () => {
      // Regression: two simultaneous connections for the same user
      // (multiplexing, or a dev StrictMode double-mount) must coordinate
      // on one clone. A bare check-then-clone races — the second connect
      // checks before the first clone registers and starts a duplicate,
      // which hits StuffApi's clone-in-flight guard and drops both
      // connections.
      PlayerApi.clearAll();
      const user = makeUser('user1', ['player1']);
      const cloneSpy = vi
        .spyOn(StuffApi, 'clone')
        .mockImplementation(async () => {
          // Slow enough that the second connect overlaps the first.
          await new Promise((resolve) => setTimeout(resolve, 25));
          return mockAvatar1;
        });

      const [a, b] = await Promise.all([
        PlayerApi.loadAvatarsForUser(user),
        PlayerApi.loadAvatarsForUser(user),
      ]);

      expect(cloneSpy).toHaveBeenCalledTimes(1);
      expect(a[0]).toBe(mockAvatar1);
      expect(b[0]).toBe(mockAvatar1);
      expect(a[0]).toBe(b[0]);
    });
  });

  // #303 — the pick stands up ONE body, and the roster stands up none.
  describe('loadAvatarForUser + storedRosterBodyOf (#303)', () => {
    function makeUser(id: string, playerIds: string[] = []): User {
      return Object.assign(new User(), { _id: id, playerIds: [...playerIds] });
    }

    afterEach(() => {
      vi.restoreAllMocks();
    });

    /** Read the roster as the sign-in screen does — its one admitted caller. */
    function rosterBodyOf(playerId: string) {
      const interactive = { getUser: () => ({ _id: 'u' }) } as unknown as Interactive;
      const login = makeStuff(() => new Login(interactive));
      return ExecutionContextApi.runRoot(login, 'test', () => PlayerApi.storedRosterBodyOf(playerId), {
        acting: { system: 'test' },
      });
    }

    it('refuses any caller but the sign-in screen, for the roster read and the record view', async () => {
      await expect((async () => PlayerApi.storedRosterBodyOf('p1'))()).rejects.toThrow(/denied/);
      const { PersistableApi } = await import('../persistable');
      await expect((async () => PersistableApi.storedViewOf('/platform/agent/Avatar/p1', []))()).rejects.toThrow(/denied/);
    });

    it('materializes only the chosen body, exactly as loadAvatarsForUser would', async () => {
      const chosen = makeStuff(() => new Avatar());
      chosen.setPlayerId('player2');
      const user = makeUser('user1', ['player1', 'player2']);
      const cloneSpy = vi.spyOn(StuffApi, 'clone').mockResolvedValue(chosen);

      const body = await PlayerApi.loadAvatarForUser(user, 'player2');

      expect(body).toBe(chosen);
      expect(cloneSpy).toHaveBeenCalledTimes(1);
      expect(cloneSpy).toHaveBeenCalledWith(
        Avatar.ROW_TEMPLATE_PATH,
        { user, playerId: 'player2' },
        { asIdentityPath: Avatar.getTemplatePath('player2') },
      );
    });

    it('refuses a body the user does not own, standing nothing up', async () => {
      const cloneSpy = vi.spyOn(StuffApi, 'clone');
      expect(await PlayerApi.loadAvatarForUser(makeUser('u', ['p1']), 'p2')).toBeNull();
      expect(cloneSpy).not.toHaveBeenCalled();
    });

    it('reads the roster body off the record, in Named.fullName\'s layout', async () => {
      const { PersistableApi } = await import('../persistable');
      const view = vi.spyOn(PersistableApi, 'storedViewOf').mockResolvedValue({
        fields: ['Dr', 'Ada', 'Lovelace', 'PhD', '/stuff/idea/species/x', 'a mathematician', 1234],
        place: { container: '/world/lounge/place/hall' },
      });
      const cloneSpy = vi.spyOn(StuffApi, 'clone');

      const body = await rosterBodyOf('p1');

      expect(view).toHaveBeenCalledWith(Avatar.getTemplatePath('p1'), expect.any(Array));
      expect(body).toEqual({
        playerId: 'p1',
        fullName: 'Dr Ada Lovelace, PhD',
        speciesPath: '/stuff/idea/species/x',
        shortDescription: 'a mathematician',
        lastSeen: 1234,
        place: { container: '/world/lounge/place/hall' },
      });
      expect(cloneSpy).not.toHaveBeenCalled();
    });

    it('a stored name matches the live getFullName for the same parts', async () => {
      const live = makeStuff(() => new Avatar());
      live.setName('Ada');
      live.setSurname('Lovelace');
      const { PersistableApi } = await import('../persistable');
      vi.spyOn(PersistableApi, 'storedViewOf').mockResolvedValue({
        fields: [null, 'Ada', 'Lovelace', null, null, '', 0],
        place: null,
      });
      const body = await rosterBodyOf('p1');
      expect(body?.fullName).toBe(live.getFullName());
      expect(body?.lastSeen).toBeUndefined();
      expect(body?.speciesPath).toBeNull();
    });

    it('no record → null', async () => {
      const { PersistableApi } = await import('../persistable');
      vi.spyOn(PersistableApi, 'storedViewOf').mockResolvedValue(null);
      expect(await rosterBodyOf('p1')).toBeNull();
    });
  });

  describe('clearAll', () => {
    it('should clear all avatars', () => {
      const avatar1 = createMockAvatar('player1');
      const avatar2 = createMockAvatar('player2');

      PlayerApi.registerAvatar(avatar1);
      PlayerApi.registerAvatar(avatar2);
      expect(PlayerApi.getAvatarCount()).toBe(2);

      PlayerApi.clearAll();

      expect(PlayerApi.getAvatarCount()).toBe(0);
      expect(PlayerApi.getAllAvatars()).toEqual([]);
      expect(PlayerApi.findAvatarByPlayerId('player1')).toBeUndefined();
      expect(PlayerApi.findAvatarByPlayerId('player2')).toBeUndefined();
    });

    it('should handle clearing empty registry', () => {
      expect(() => PlayerApi.clearAll()).not.toThrow();
      expect(PlayerApi.getAvatarCount()).toBe(0);
    });
  });

  describe('isAvatarStuff', () => {
    /*
     * ⭐⭐ The predicate reads `instanceof` the abstract `Avatar`, NOT
     * the template path.
     *
     * ⚠⚠ This block specified the opposite until 2026-10-01 — it used
     * duck-typed `{ getTemplatePath }` fakes and carried the note "the
     * template path is the durable identity of a Stuff (per the MR
     * review comment that motivated the move)". Measurement falsified
     * that argument:
     *
     *   - a `ShadeAvatar`'s row is `/platform/agent/ShadeAvatar`, which
     *     does NOT start with `/platform/agent/Avatar/` — so a dead
     *     player was not a person to the ~90 callers of this predicate,
     *     including `wallet`, `chat`, `forum`, `office`, `contacts` and
     *     `AccessApi.isWizard`, none of which carry a
     *     `requiresEmbodied` gate;
     *   - a `SandboxAvatar` only passed because `SandboxApi` restamped
     *     its lineage to `/platform/agent/Avatar/<pid>/wire`, a path
     *     backed by no row, purely to satisfy the string.
     *
     * It is the mistake `Stuff.getPlayerId`'s docstring warns about:
     * keying a PERSON question on LINEAGE. The fakes are gone because a
     * duck can no longer stand in — which is the point, since the real
     * bodies were what the string test got wrong.
     */
    it('is true for every body in the family', () => {
      for (const Body of [Avatar, ShadeAvatar, SandboxAvatar]) {
        const b = makeStuff(() => new (Body as unknown as new () => Stuff)());
        expect(PlayerApi.isAvatarStuff(b)).toBe(true);
      }
    });

    it('is false for something that is not a body at all', () => {
      const notAPerson = makeStuff(
        () => new (Idea as unknown as new () => Stuff)(),
      );
      expect(PlayerApi.isAvatarStuff(notAPerson)).toBe(false);
    });

    it('⚠ a template path alone no longer buys personhood', () => {
      // The old spec's central claim, now explicitly refused: a Stuff
      // parked at an avatar-shaped path is not a person unless it IS
      // one. This is what let the sandbox fake its way in.
      const impostor = makeStuff(() => new (Idea as unknown as new () => Stuff)());
      stampTemplatePathForTest(impostor, '/platform/agent/Avatar/abc123');
      expect(PlayerApi.isAvatarStuff(impostor)).toBe(false);
    });
  });
});
/**
 * Login tests — the pre-world charter: branch on character count
 * (0 → char-gen, ≥1 → roster), host the `embody`/`play` verbs as a real
 * CommandGiver, receive frames as a Sensor, and hand off to a chosen
 * Avatar. The embody flow itself is tested in EmbodyController.test.ts;
 * Avatar session-start lives in Avatar.test.ts.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Login from '../idea/Login';
import Interactive from '../idea/Interactive';
import { StuffApi } from '../../api/stuff';
import { PlayerApi } from '../../api/player';
import { MixinApi } from '../../api/mixin';
import { Mixins } from '../../lib/mixin';
import { User } from '../../lib/identity/User';
import type Avatar from '../../lib/character/Avatar';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { CultureApi } from '../../api/culture';
import EmbodyController from '../idea/cmd/charactergen/EmbodyController';

function fakeUser(id: string, playerIds: string[] = []): User {
  // A real User: the roster reads the account's Compact character off it.
  // It has answered the age question (front-page D14): without the mark a
  // connection is given no roster (services/auth/__tests__/age.test.ts).
  return Object.assign(new User(), { _id: id, playerIds, over13: true });
}

function fakeAvatar(playerId: string): Avatar {
  return {
    getPlayerId: () => playerId,
    getFullName: () => `Avatar ${playerId}`,
    getSpecies: () => null,
    getShortDescription: () => 'a newcomer',
    getLastSeen: () => undefined,
    getIdentityPath: () => `/platform/agent/Avatar/${playerId}`,
    getContainer: () => null,
    competenceDigestCached: () => undefined,
    isDestroyed: () => false,
    claimForLogin: vi.fn(),
    retireIfSessionless: vi.fn(),
    enter: vi.fn().mockResolvedValue(undefined),
  } as unknown as Avatar;
}

describe('Login', () => {
  let user: User;
  let interactive: Interactive;
  let login: Login;

  beforeEach(() => {
    vi.restoreAllMocks();
    user = fakeUser('user-1');
    interactive = makeStuff(() => new Interactive('sock-1', 'sess-1', user));
    login = makeStuff(() => new Login(interactive));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  describe('construction', () => {
    it('composes HasInteractive, Sensor, and CommandGiver', () => {
      expect(MixinApi.isHasInteractive(login)).toBe(true);
      expect(MixinApi.isSensor(login)).toBe(true);
      expect(MixinApi.isCommandGiver(login)).toBe(true);
      expect(MixinApi.hasMixin(Login, Mixins.HasInteractive)).toBe(true);
    });

    it('seeds the HasInteractive set with the supplied Interactive', () => {
      expect(login.hasInteractive(interactive)).toBe(true);
      expect([...login.getInteractives()]).toEqual([interactive]);
    });

    it('exposes the embody/play verbs but no world verbs (recency-stack sandbox)', () => {
      const verbs = login
        .getAvailableCommands()
        .flatMap((d) => (d.verbs as string[]) ?? []);
      expect(verbs).toContain('embody');
      expect(verbs).toContain('play');
      expect(verbs).not.toContain('go');
      expect(verbs).not.toContain('say');
      expect(verbs).not.toContain('get');
    });
  });

  describe('enter() — branch on character count', () => {
    it('takes ownership of the connection (transfers to itself) first', async () => {
      const transfers: unknown[] = [];
      vi.spyOn(interactive, 'transferTo').mockImplementation((h) => {
        transfers.push({ h });
      });
      vi.spyOn(
        Login.prototype as unknown as { enterCharGen: () => Promise<void> },
        'enterCharGen',
      ).mockResolvedValue(undefined);

      await login.enter();
      expect((transfers[0] as { h: unknown }).h).toBe(login);
    });

    it('routes a user with zero characters into char-gen', async () => {
      vi.spyOn(interactive, 'transferTo').mockImplementation(() => {});
      const cg = vi
        .spyOn(
          Login.prototype as unknown as { enterCharGen: () => Promise<void> },
          'enterCharGen',
        )
        .mockResolvedValue(undefined);

      await login.enter();
      expect(cg).toHaveBeenCalledTimes(1);
    });

    it('routes a user with ≥1 character to the roster (no auto-enter, no destruct)', async () => {
      user.playerIds = ['a', 'b'];
      vi.spyOn(interactive, 'transferTo').mockImplementation(() => {});
      vi.spyOn(PlayerApi, 'storedRosterBodyOf').mockResolvedValue(null);
      const roster = vi
        .spyOn(
          Login.prototype as unknown as {
            presentRoster: (a: unknown[]) => void;
          },
          'presentRoster',
        )
        .mockImplementation(() => {});
      const destruct = vi.spyOn(StuffApi, 'destruct').mockImplementation(() => {});

      await login.enter();
      expect(roster).toHaveBeenCalledTimes(1);
      expect(destruct).not.toHaveBeenCalled();
    });
  });

  // ⭐ #303 — the roster is sent with NO body stood up. Before the fix
  // `enter` materialized every body first (a minute at character select).
  describe('the roster before the body (#303)', () => {
    function rosterFrom(send: ReturnType<typeof vi.spyOn>): Array<Record<string, unknown>> {
      for (const [frame] of send.mock.calls as Array<[{ payload?: { characters?: unknown } }]>) {
        const chars = frame?.payload?.characters;
        if (Array.isArray(chars)) return chars as Array<Record<string, unknown>>;
      }
      throw new Error('no roster frame was sent');
    }

    it('sends the roster off the records, in playerIds order, materializing nothing', async () => {
      user.playerIds = ['p1', 'p2'];
      vi.spyOn(interactive, 'transferTo').mockImplementation(() => {});
      const send = vi.spyOn(interactive, 'sendMessage').mockImplementation(() => {});
      const loadAll = vi.spyOn(PlayerApi, 'loadAvatarsForUser');
      const loadOne = vi.spyOn(PlayerApi, 'loadAvatarForUser');
      const clone = vi.spyOn(StuffApi, 'clone');
      vi.spyOn(PlayerApi, 'storedRosterBodyOf').mockImplementation(async (pid: string) => ({
        playerId: pid,
        fullName: pid === 'p1' ? 'Ada Lovelace' : 'Bram Stoker',
        speciesPath: null,
        shortDescription: `the ${pid} body`,
        lastSeen: pid === 'p1' ? 1000 : undefined,
        place: null,
      }));

      await login.enter();

      expect(loadAll).not.toHaveBeenCalled();
      expect(loadOne).not.toHaveBeenCalled();
      expect(clone).not.toHaveBeenCalled();
      const chars = rosterFrom(send);
      expect(chars.map((c) => c.playerId)).toEqual(['p1', 'p2']);
      expect(chars[0]).toMatchObject({
        playerId: 'p1',
        name: 'Ada Lovelace',
        species: 'unknown',
        description: 'the p1 body',
        lastSeen: 1000,
      });
      expect(chars[1]).toMatchObject({ playerId: 'p2', name: 'Bram Stoker' });
      expect(chars[1]).not.toHaveProperty('lastSeen');
    });

    it('reads a resident body live and claims it, keeping the order', async () => {
      user.playerIds = ['p1', 'p2'];
      vi.spyOn(interactive, 'transferTo').mockImplementation(() => {});
      const send = vi.spyOn(interactive, 'sendMessage').mockImplementation(() => {});
      const resident = fakeAvatar('p2');
      vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((pid: string) =>
        pid === 'p2' ? resident : undefined,
      );
      const stored = vi.spyOn(PlayerApi, 'storedRosterBodyOf').mockResolvedValue(null);

      await login.enter();

      expect(resident.claimForLogin).toHaveBeenCalledTimes(1);
      expect(stored).toHaveBeenCalledTimes(1);
      expect(stored).toHaveBeenCalledWith('p1');
      const chars = rosterFrom(send);
      expect(chars.map((c) => c.playerId)).toEqual(['p1', 'p2']);
      expect(chars[1]).toMatchObject({ name: 'Avatar p2', description: 'a newcomer' });
    });
  });

  describe('playCharacter() — roster handoff', () => {
    it('materializes only the chosen body, hands off to it and destructs', async () => {
      user.playerIds = ['pid-0', 'pid-1'];
      const avatar = fakeAvatar('pid-1');
      const loadAll = vi.spyOn(PlayerApi, 'loadAvatarsForUser');
      const loadOne = vi.spyOn(PlayerApi, 'loadAvatarForUser').mockResolvedValue(avatar);
      const transfer = vi
        .spyOn(interactive, 'transferTo')
        .mockImplementation(() => {});
      const destruct = vi
        .spyOn(StuffApi, 'destruct')
        .mockImplementation(() => {});

      const ok = await login.playCharacter('pid-1');
      expect(ok).toBe(true);
      expect(loadOne).toHaveBeenCalledWith(user, 'pid-1');
      expect(loadAll).not.toHaveBeenCalled();
      // An explicit, plain entry: `watching: null` clears any visit mode
      // (stream arrival D4) — never the reconnect shape (no key at all).
      expect(avatar.enter).toHaveBeenCalledWith(interactive, { watching: null });
      expect(transfer).toHaveBeenCalled();
      expect(destruct).toHaveBeenCalledWith(login);
    });

    it('rejects a playerId the user does not own', async () => {
      user.playerIds = ['pid-1'];
      const enter = vi.spyOn(PlayerApi, 'loadAvatarForUser');
      const ok = await login.playCharacter('not-mine');
      expect(ok).toBe(false);
      // Ownership check short-circuits before loading avatars.
      expect(enter).not.toHaveBeenCalled();
    });
  });

  describe('guest identity', () => {
    it('reserves the guest word "Guest"', () => {
      expect(Login.GUEST_RESERVED_WORD).toBe('Guest');
    });

    it('names a guest with the reserved word + an optional surname', async () => {
      const { name, surname } = await Login.generateGuestName(EmbodyController.loadConfig().upbringing?.culture);
      expect(name).toBe(Login.GUEST_RESERVED_WORD);
      // No parallel hardcoded name list: the surname comes from the
      // upbringing culture's bank, or is absent when the bank is unseeded
      // (here, no DB) — never a fabricated fallback.
      if (surname !== undefined) {
        expect(surname.length).toBeGreaterThan(0);
        expect(surname.toLowerCase()).not.toBe('guest');
      }
    });

    it("⭐ draws the guest's surname from the common tier of the char-gen culture's bank (G2)", async () => {
      const culturePath = EmbodyController.loadConfig().upbringing!.culture;
      const bankPath = '/culture/test/name-banks/test';
      const cultures = CultureApi.cultures();
      const banks = CultureApi.nameBanks();
      cultures.remember(culturePath, cultures.parse({ name: 'Testville', naming: { bank: bankPath } }, culturePath));
      banks.remember(
        bankPath,
        banks.parse(
          { culture: culturePath, given: { common: ['Ada'] }, surname: { common: ['Mallow', 'Reed'], rare: ['Zzrare'] } },
          bankPath,
        ),
      );
      try {
        for (let i = 0; i < 20; i++) {
          const { surname } = await Login.generateGuestName(culturePath);
          expect(['Mallow', 'Reed']).toContain(surname);
        }
      } finally {
        cultures.forget([culturePath]);
        banks.forget([bankPath]);
      }
    });
  });
});

describe("a guest's identity is derived from its session principal", () => {
  function anonymous(id: string): User {
    return Object.assign(new User(), { _id: id, anonymous: true });
  }

  it('⭐ anon:<id> is /platform/agent/Avatar/guest-<id> — the same principal, the same guest', () => {
    expect(anonymous('anon:4f2a-9c').guestIdentityPath()).toBe('/platform/agent/Avatar/guest-4f2a-9c');
    expect(anonymous('anon:4f2a-9c').guestIdentityPath()).toBe(
      anonymous('anon:4f2a-9c').guestIdentityPath(),
    );
    expect(anonymous('anon:other').guestIdentityPath()).not.toBe(
      anonymous('anon:4f2a-9c').guestIdentityPath(),
    );
  });

  it('a signed-in account has no guest identity', () => {
    expect(() => fakeUser('u-1').guestIdentityPath()).toThrow();
    expect(() => anonymous('anon:').guestIdentityPath()).toThrow();
  });
});

describe("⭐ one session, one guest — a second connection joins the guest it has", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('a live guest at the session identity is joined, never a second one minted', async () => {
    const user = Object.assign(new User(), { _id: 'anon:tab-2', anonymous: true });
    const interactive = makeStuff(() => new Interactive('sock-2', 'sess-2', user));
    const login = makeStuff(() => new Login(interactive));
    const guest = fakeAvatar('');
    const asked: string[] = [];
    vi.spyOn(StuffApi, 'findByIdentityPath').mockImplementation(((path: string) => {
      asked.push(path);
      return [guest];
    }) as never);
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(true);
    const handed: unknown[] = [];
    vi.spyOn(interactive, 'transferTo').mockImplementation((h) => {
      handed.push(h);
    });
    const mint = vi.spyOn(Login as unknown as { mintRandomGuestAvatar: () => Promise<Avatar> }, 'mintRandomGuestAvatar');

    await login.enterAsGuest();

    expect(asked).toEqual(['/platform/agent/Avatar/guest-tab-2']);
    expect(mint).not.toHaveBeenCalled();
    expect(handed).toEqual([guest]);
    expect(guest.claimForLogin).toHaveBeenCalled();
    expect(guest.enter).toHaveBeenCalledWith(interactive, { watching: null });
  });
});

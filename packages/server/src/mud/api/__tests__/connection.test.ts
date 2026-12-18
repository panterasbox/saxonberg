/**
 * Tests for ConnectionApi.transfer / detach.
 *
 * Routing semantics: transfer moves an Interactive between holders;
 * detach removes it from any holder. Connection lifecycle (the
 * Interactive itself going up or down) is tested in Interactive.test.ts.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ConnectionApi } from '../connection';
import { ConnectionLogic } from '../../platform/idea/api/ConnectionLogic';
import { SecurityError } from '../../lib/security/errors';
import Interactive from '../../platform/idea/Interactive';
import Avatar from '../../platform/agent/PrimaryAvatar';
import { User } from '../../lib/identity/User';
import { StuffApi } from '../stuff';
import { PlayerApi } from '../player';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { ConnectionManager } from '../../../backend/ConnectionManager';

function makeUser(): User {
  return new User();
}

function makeAvatar(playerId: string): Avatar {
  const a = makeStuff(() => new Avatar());
  a.setPlayerId(playerId);
  return a;
}

function makeInteractive(socketId: string): Interactive {
  return makeStuff(() => new Interactive(socketId, `${socketId}-session`, makeUser()));
}

describe('ConnectionApi', () => {
  let interactive: Interactive;
  let avatarA: Avatar;
  let avatarB: Avatar;

  beforeEach(() => {
    PlayerApi.clearAll();
    interactive = makeInteractive('s1');
    avatarA = makeAvatar('player-a');
    avatarB = makeAvatar('player-b');
  });

  afterEach(() => {
    if (!interactive.isDestroyed()) StuffApi.destruct(interactive);
  });

  describe('transfer', () => {
    it('attaches an unowned Interactive to a holder', () => {
      expect(interactive.getHolder()).toBeNull();

      interactive.transferTo(avatarA);

      expect(interactive.getHolder()).toBe(avatarA);
      expect(avatarA.getInteractives().has(interactive)).toBe(true);
    });

    it('moves an Interactive from one holder to another', () => {
      interactive.transferTo(avatarA);
      interactive.transferTo(avatarB);

      expect(interactive.getHolder()).toBe(avatarB);
      expect(avatarA.getInteractives().has(interactive)).toBe(false);
      expect(avatarB.getInteractives().has(interactive)).toBe(true);
    });

    it('is idempotent on the same target', () => {
      interactive.transferTo(avatarA);
      interactive.transferTo(avatarA);

      expect(interactive.getHolder()).toBe(avatarA);
      expect(avatarA.getInteractives().size).toBe(1);
      expect(avatarA.getInteractives().has(interactive)).toBe(true);
    });
  });

  describe('detach', () => {
    it('removes an Interactive from its current holder', () => {
      interactive.transferTo(avatarA);

      interactive.detach();

      expect(interactive.getHolder()).toBeNull();
      expect(avatarA.getInteractives().has(interactive)).toBe(false);
    });

    it('is a no-op when there is no current holder', () => {
      expect(interactive.getHolder()).toBeNull();

      expect(() => interactive.detach()).not.toThrow();

      expect(interactive.getHolder()).toBeNull();
    });
  });
});

describe('ConnectionLogic singleton encapsulation', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });
  afterEach(() => {
    StuffApi.clearAll();
  });

  it('denies a direct logic-method call from a non-ConnectionApi caller', () => {
    // A facade call lazily creates the logic singleton.
    ConnectionApi.getConnectionCount();
    const logic = StuffApi.findByTemplatePath<ConnectionLogic>(
      '/platform/idea/api/connection'
    );
    expect(logic).toBeDefined();
    // The test module is not `mud/api/connection#ConnectionApi`, so the
    // FromModule gate on the logic's own methods denies the call.
    expect(() => logic!.getConnectionCount()).toThrow(SecurityError);
  });
});

describe('ConnectionApi.sequenceInbound — one lane per socket, never per account (#352)', () => {
  /** An Interactive for `socketId` whose user is `userId` (anonymous when asked). */
  function interactiveFor(socketId: string, userId: string, anonymous = false): Interactive {
    const user = new User();
    user._id = userId;
    user.anonymous = anonymous;
    return makeStuff(() => new Interactive(socketId, `${socketId}-session`, user));
  }

  function deferred(): { promise: Promise<void>; resolve: () => void } {
    let resolve!: () => void;
    const promise = new Promise<void>((r) => {
      resolve = r;
    });
    return { promise, resolve };
  }

  /** Two frames from `a` then `b`; the first parks until released. Returns the run order. */
  async function race(a: string, b: string): Promise<string[]> {
    const gate = deferred();
    const order: string[] = [];
    const aDone = deferred();
    const bDone = deferred();
    ConnectionApi.sequenceInbound(a, 'command', async () => {
      order.push(`${a}:start`);
      await gate.promise;
      order.push(`${a}:end`);
      aDone.resolve();
    });
    ConnectionApi.sequenceInbound(b, 'command', async () => {
      order.push(b);
      bDone.resolve();
    });
    // Give the second lane every chance to run early.
    for (let i = 0; i < 5; i++) await Promise.resolve();
    gate.resolve();
    await Promise.all([aDone.promise, bDone.promise]);
    return order;
  }

  beforeEach(() => StuffApi.clearAll());
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐ a second socket of ONE user never waits behind the first (#352)', async () => {
    const one = interactiveFor('tab-1', 'user-1');
    const two = interactiveFor('tab-2', 'user-1');
    const bySocket = new Map([['tab-1', one], ['tab-2', two]]);
    vi.spyOn(ConnectionManager.get(), 'getInteractive').mockImplementation((s: string) => bySocket.get(s));
    // tab-1's command is parked (a prompt nobody answers, a socket that
    // died): tab-2 still runs.
    expect(await race('tab-1', 'tab-2')).toEqual(['tab-1:start', 'tab-2', 'tab-1:end']);
  });

  it('two frames from ONE socket run in arrival order', async () => {
    expect(await race('tab-1', 'tab-1')).toEqual(['tab-1:start', 'tab-1:end', 'tab-1']);
  });

  it('two users never wait on each other', async () => {
    const one = interactiveFor('s-a', 'user-a');
    const two = interactiveFor('s-b', 'user-b');
    const bySocket = new Map([['s-a', one], ['s-b', two]]);
    vi.spyOn(ConnectionManager.get(), 'getInteractive').mockImplementation((s: string) => bySocket.get(s));
    expect(await race('s-a', 's-b')).toEqual(['s-a:start', 's-b', 's-a:end']);
  });

  it('an anonymous guest, and a socket with no Interactive yet, is its own lane', async () => {
    const guest = interactiveFor('g-1', 'anon:x', true);
    const bySocket = new Map([['g-1', guest]]);
    vi.spyOn(ConnectionManager.get(), 'getInteractive').mockImplementation((s: string) => bySocket.get(s));
    expect(await race('g-1', 'pre-login')).toEqual(['g-1:start', 'pre-login', 'g-1:end']);
  });
});

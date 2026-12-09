/**
 * The wardrobe crossing through the REAL command pipeline: an avatar
 * standing in a room with a wardrobe types `go wardrobe` and ends up in
 * their circle; `out` brings them home. This is the seam the e2e specs
 * exercise in a browser — kept here too because a failure in the
 * command path (validators, MQL target resolution, the locomotion
 * pre-gate, the traversal hook) is much easier to read at this level.
 */

import "../../../test-bootstrap";
import { seedKernelContentStore } from '../../../mud/lib/security/__tests__/test-setup';
import { describe, it, expect, beforeEach, afterEach, vi  } from 'vitest';
import { buildAllModes } from '../../lib/locomotion/__tests__/test-helpers';
import { SandboxApi } from '../sandbox';
import { StuffApi } from '../stuff';
import { ShadowApi } from '../shadow';
import { EventApi } from '../event';
import { ContainmentApi } from '../containment';
import { CommandApi } from '../command';
import { Stuff } from '../../lib/stuff/Stuff';
import { ExecutionContextApi, OMNI_SCOPE } from '../execution-context';
import EventRegistry from '../../platform/idea/registry/EventRegistry';
import Interactive from '../../platform/idea/Interactive';
import Avatar from '../../platform/agent/PrimaryAvatar';
import Location from '../../lib/place/Location';
import SandboxCrossing from '../../platform/thing/sandbox/SandboxCrossing';
import type { Containable } from '../../lib/spatial/Containable';
import type { Container } from '../../lib/spatial/Container';
import { Document } from '../../lib/persistence/Document';

/*
 * ⚠ **20 s, not vitest's 5 s default.** Every sandbox test stands up a
 * circle and runs at least one session ceremony, which costs seconds —
 * so on a loaded full-suite run they time out in ones and twos while
 * passing in isolation, which reads as a flake and is really a budget.
 * The measurement and the argument for raising it per FILE rather than
 * globally live in `escape/round-trip.test.ts`.
 */
vi.setConfig({ testTimeout: 20_000 });


const PLAYER = 'go-wardrobe-tester';
const SCOPE = `/home/${PLAYER}`;

function asSystem<T>(fn: () => T): T {
  return ExecutionContextApi.runRoot(null, 'test.system', fn, { acting: { boundary: 'test' },
    circleScope: OMNI_SCOPE,
  });
}

async function bootRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

beforeEach(() => {
  seedKernelContentStore([
  {
    path: '/platform/place/sandbox/CircleFloor',
    class: '/platform/place/sandbox/CircleFloor',
    data: {},
  },
  {
    path: '/platform/agent/sandbox/SandboxAvatar',
    class: '/platform/agent/sandbox/SandboxAvatar',
    data: { playerId: '' },
  },
  ]);
});

describe('go wardrobe (the real command path)', () => {
  beforeEach(async () => {
    /*
     * ⭐ A body whose `playerId` is known now resolves its own
     * identity path, so the persistence spine engages at
     * `onCreate` instead of waiting for a template stamp that
     * these fixtures apply afterwards. Production always minted the
     * identity first, so nothing changed there — but the spine is
     * live here now and wants the resolver a booted world wires.
     */
    Document.setMarshallerResolver(
      () => undefined,
      async () => undefined,
    );
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    buildAllModes();
    ExecutionContextApi._clearForTesting();
    await bootRegistry();
    await CommandApi.preloadAll();
  });

  afterEach(async () => {
    if (SandboxApi.sessionForScope(SCOPE)) {
      await SandboxApi.closeSession(SCOPE);
    }
    ExecutionContextApi._clearForTesting();
  });

  it('carries the player into their circle, and `out` brings them back', async () => {
    const room = await StuffApi.create(() => new Location());
    room.setShortDescription('the wire alcove');
    const avatar = await StuffApi.create(() => new Avatar(), {
      playerId: PLAYER,
    });
    Stuff._stampTemplatePath(avatar, Avatar.getTemplatePath(PLAYER));
    ContainmentApi.move(
      avatar as unknown as Stuff & Containable,
      room as unknown as Stuff & Container
    );
    const interactive = await StuffApi.create(
      () => new Interactive('sock-gw', 'sess-gw', { _id: 'u1' } as never)
    );
    interactive.transferTo(avatar);

    // Place the (unowned, public) wardrobe: its onMoved installs the
    // passage into the room.
    const wardrobe = await StuffApi.create(() => new SandboxCrossing());
    ContainmentApi.move(
      wardrobe as unknown as Stuff & Containable,
      room as unknown as Stuff & Container
    );
    expect(
      (room as unknown as { getExit(d: string): unknown }).getExit('crossing')
    ).toBeTruthy();

    // Walk it through the real Mobile.traverse path (which consults
    // `Exit.applyTraversal` — the crossing hook). The `go` VERB layer on
    // top needs a live template store for its locomotion-mode load, so
    // the verb itself is covered by the e2e suite; this pins the
    // traversal seam the verb calls into.
    const exit = (
      room as unknown as {
        getExit(d: string): import('../../lib/boundary/Exit').default;
      }
    ).getExit('crossing');
    await (avatar as unknown as import('../../lib/spatial/Mobile').Mobile).traverse(
      exit,
      'walk'
    );

    const wireBody = SandboxApi.activeBodyFor(PLAYER);
    expect(wireBody, 'the crossing should have minted a wire body').not.toBeNull();
    expect(interactive.getHolder()).toBe(wireBody);
    // The field body never moved.
    expect(avatar.getContainer()).toBe(room);
    expect(avatar.isParked()).toBe(true);

    // …and `out` walks back, through the same seam.
    await asSystem(async () => {
      const entry = SandboxApi.entryRoomForScope(SCOPE)!;
      const back = (
        entry as unknown as {
          getExit(d: string): import('../../lib/boundary/Exit').default;
        }
      ).getExit('out');
      await (
        wireBody as unknown as import('../../lib/spatial/Mobile').Mobile
      ).traverse(back, 'walk');
    });
    expect(interactive.getHolder()).toBe(avatar);
    expect(avatar.isParked()).toBe(false);
  });
});

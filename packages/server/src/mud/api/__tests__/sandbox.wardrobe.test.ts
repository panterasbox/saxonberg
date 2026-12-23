/**
 * Wave 4 — the wardrobe door, the traversal hook, and the seeding
 * aperture: place→link→enter→exit through the REAL movement path
 * (`Mobile.traverse` consulting `Exit.applyTraversal`), two doors to
 * one circle, destroy-with-occupants, and `seedCopy` (ownership +
 * in-circle gates + the instance-state copy).
 */

import "../../../test-bootstrap";
import { withHands } from '../../lib/slot/__tests__/carrying-fixture';
import { seedKernelContentStore } from '../../lib/security/__tests__/test-setup';
import { describe, it, expect, beforeEach, afterEach, vi  } from 'vitest';
import { ParcelApi } from '../parcel';
import { buildAllModes } from '../../lib/locomotion/__tests__/test-helpers';
import { SandboxApi } from '../sandbox';
import { StuffApi } from '../stuff';
import { ShadowApi } from '../shadow';
import { EventApi } from '../event';
import { ContainmentApi } from '../containment';
import { Stuff } from '../../lib/stuff/Stuff';
import {
  ExecutionContextApi,
  OMNI_SCOPE,
} from '../execution-context';
import {
  PersistenceManager,
} from '../../../backend/PersistenceManager';
import EventRegistry from '../../platform/idea/registry/EventRegistry';
import Interactive from '../../platform/idea/Interactive';
import Avatar from '../../platform/agent/PrimaryAvatar';
import Location from '../../lib/place/Location';
import SandboxCrossing from '../../platform/thing/sandbox/SandboxCrossing';
import SandboxCrossingExit from '../../lib/sandbox/SandboxCrossingExit';
import type { Containable } from '../../lib/spatial/Containable';
import type { Container } from '../../lib/spatial/Container';
import type { Mobile } from '../../lib/spatial/Mobile';
import { Document } from '../../lib/persistence/Document';
import { LocomotionApi } from '../locomotion';

/*
 * ⚠⚠ **A 20 s timeout, and the number is a MEASUREMENT rather than a
 * guess.** Every test in this file drives a whole session ceremony —
 * mint a vessel, move the sockets, run `Avatar.enter`, auto-sense the
 * circle — which costs 2–3.2 s each on an idle box against vitest's
 * 5 s default. That is under one contention spike of failing, and on a
 * loaded full-suite run it duly did: three to five `Test timed out in
 * 5000ms` in the sandbox files, every one of them green in isolation.
 *
 * ⚠ The card-surface build made it worse and the cost was measured, not
 * assumed: arrival auto-senses, `sense` now opens a card, and a card
 * open resolves + subscribes. Removing `opens_card` from `sense.yaml`
 * and re-running took this file from 19.3 s to 17.5 s — **~10%**, or
 * ~100 ms per arrival. That is the feature costing what the feature
 * costs, not a regression to chase; it is recorded here so the next
 * person to see these files time out knows what is in them.
 *
 * ⚠ Raised per FILE, deliberately. A global `testTimeout` bump would
 * buy this file's honesty at the price of every genuine hang in the
 * suite taking four times as long to report.
 */
vi.setConfig({ testTimeout: 20_000 });


const PLAYER = 'wardrobe-tester';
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

let sockSeq = 100;
async function makeRig(): Promise<{
  avatar: Avatar;
  interactive: Interactive;
  room: Location;
}> {
  const room = await StuffApi.create(() => new Location());
  const avatar = await StuffApi.create(() => new Avatar(), {
    playerId: PLAYER,
  });
  Stuff._stampTemplatePath(avatar, Avatar.getTemplatePath(PLAYER));
  withHands(avatar);
  ContainmentApi.move(
    avatar as unknown as Stuff & Containable,
    room as unknown as Stuff & Container
  );
  const interactive = await StuffApi.create(
    () =>
      new Interactive(`sock-w${++sockSeq}`, `sess-w${sockSeq}`, {
        _id: 'u1',
      } as never)
  );
  interactive.transferTo(avatar);
  return { avatar, interactive, room };
}

async function placeWardrobe(room: Location): Promise<SandboxCrossing> {
  const wardrobe = await StuffApi.create(() => new SandboxCrossing());
  ContainmentApi.move(
    wardrobe as unknown as Stuff & Containable,
    room as unknown as Stuff & Container
  );
  return wardrobe;
}

function wardrobeExitOf(room: Location): SandboxCrossingExit {
  const exit = (room as unknown as { getExit(d: string): unknown }).getExit(
    // The bare mechanism, not the wardrobe skin — so the generic label.
    'crossing'
  );
  expect(exit).toBeInstanceOf(SandboxCrossingExit);
  return exit as SandboxCrossingExit;
}

beforeEach(() => {
  seedKernelContentStore([
    // The seeding aperture copies this one.
    {
      path: '/obj/sandbox-test/trinket',
      class: '/platform/thing/Thing',
      data: {},
    },
    // The sandbox stands up a circle floor and a wire body — both
    // clones of rows now.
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

describe('the wardrobe door (Wave 4)', () => {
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
  });

  afterEach(async () => {
    if (SandboxApi.sessionForScope(SCOPE)) {
      await SandboxApi.closeSession(SCOPE);
    }
    ExecutionContextApi._clearForTesting();
    vi.restoreAllMocks();
  });

  it('placing a wardrobe installs the passage; moving relocates it', async () => {
    const { room } = await makeRig();
    const other = await StuffApi.create(() => new Location());
    const wardrobe = await placeWardrobe(room);
    expect(wardrobeExitOf(room)).toBeTruthy();

    ContainmentApi.move(
      wardrobe as unknown as Stuff & Containable,
      other as unknown as Stuff & Container
    );
    expect(
      (room as unknown as { getExit(d: string): unknown }).getExit('crossing')
    ).toBeFalsy();
    expect(wardrobeExitOf(other)).toBeTruthy();
  });

  it('walking the wardrobe crosses; walking out returns — the full loop', async () => {
    const { avatar, interactive, room } = await makeRig();
    const wardrobe = await placeWardrobe(room);
    const passage = wardrobeExitOf(room);

    // ENTER through the real movement path: nothing material traverses.
    await LocomotionApi.go(avatar as never, passage, 'walk');

    // This fixture is UNOWNED (nothing stamped it), so it is a public
    // booth: it takes no link at all and opens onto whoever walked in.
    // A commons wardrobe that linked itself to its first user would
    // silently become that user's private door — and the wire alcove's
    // whole point is that the next person gets their own circle.
    expect(wardrobe.getLinkedSandboxPath()).toBe('');
    expect(SandboxApi.liveSessionForPlayer(PLAYER)?.scope).toBe(SCOPE);
    // the field body never moved — parked in place, link crossed
    expect(avatar.getContainer()).toBe(room);
    expect(avatar.isParked()).toBe(true);
    const wireBody = SandboxApi.activeBodyFor(PLAYER)!;
    expect(interactive.getHolder()).toBe(wireBody);

    // EXIT through the in-circle 'out' passage, same movement path.
    await asSystem(async () => {
      const entry = SandboxApi.entryRoomForScope(SCOPE)!;
      const out = (entry as unknown as { getExit(d: string): unknown }).getExit(
        'out'
      ) as SandboxCrossingExit;
      expect(out).toBeInstanceOf(SandboxCrossingExit);
      await LocomotionApi.go(wireBody as never, out, 'walk');
    });

    expect(interactive.getHolder()).toBe(avatar);
    expect(avatar.isParked()).toBe(false);
    expect(SandboxApi.sessionForScope(SCOPE)).toBeNull();
  });

  it('two doors, one circle: sessions key on scope', async () => {
    const { avatar, room } = await makeRig();
    const w1 = await placeWardrobe(room);
    const other = await StuffApi.create(() => new Location());
    const w2 = await placeWardrobe(other);
    w1.setLinkedSandboxPath(SCOPE);
    w2.setLinkedSandboxPath(SCOPE);

    await LocomotionApi.go(avatar as never, wardrobeExitOf(room), 'walk');
    const session = SandboxApi.sessionForScope(SCOPE);
    expect(session).not.toBeNull();
    // the second door names the same live session
    expect(w2.getLinkedSandboxPath()).toBe(session!.scope);
  });

  it("⭐ someone else's circle refuses at the door, in the door's words — and nothing crosses", async () => {
    const { avatar, room } = await makeRig();
    const wardrobe = await placeWardrobe(room);
    // An OWNED door linked to another player's circle.
    vi.spyOn(wardrobe, 'ownerHomePath').mockResolvedValue('/home/someone-else');
    wardrobe.setLinkedSandboxPath('/home/someone-else');
    vi.spyOn(ParcelApi, 'selfHomeOwnerOf').mockReturnValue({
      kind: 'player',
      templatePath: '/platform/agent/Avatar/someone-else',
    } as never);
    const grant = vi.spyOn(ParcelApi, 'hasUseGrant').mockResolvedValue(false);

    const refused = await LocomotionApi.go(avatar as never, wardrobeExitOf(room), 'walk');
    expect(refused).toMatchObject({
      ok: false,
      gate: 'blocked',
      reason: 'This door opens onto a circle that is not yours.',
    });
    expect(avatar.isParked()).toBe(false);

    // A use-grant opens it: the verdict is re-read on every crossing.
    grant.mockResolvedValue(true);
    const crossed = await LocomotionApi.go(avatar as never, wardrobeExitOf(room), 'walk');
    expect(crossed.ok).toBe(true);
    expect(avatar.isParked()).toBe(true);

    // Walk back out, so the next test starts on the field.
    const wireBody = SandboxApi.activeBodyFor(PLAYER)!;
    const scope = SandboxApi.liveSessionForPlayer(PLAYER)!.scope;
    await asSystem(async () => {
      const entry = SandboxApi.entryRoomForScope(scope)!;
      const out = (entry as unknown as { getExit(d: string): unknown }).getExit(
        'out'
      ) as SandboxCrossingExit;
      await LocomotionApi.go(wireBody as never, out, 'walk');
    });
    expect(avatar.isParked()).toBe(false);
    vi.restoreAllMocks();
  });

  it('destroying an occupied LINKED wardrobe reaps safely (the non-event eviction)', async () => {
    const { avatar, interactive, room } = await makeRig();
    const wardrobe = await placeWardrobe(room);
    // A linked door — the case where the fixture really is the mouth of
    // one named circle, so tearing it out has to evict cleanly.
    wardrobe.setLinkedSandboxPath(SCOPE);
    await LocomotionApi.go(avatar as never, 
      wardrobeExitOf(room),
      'walk'
    );
    expect(SandboxApi.activeBodyFor(PLAYER)).not.toBeNull();

    StuffApi.destruct(wardrobe as unknown as Stuff);
    // closeSession is fire-and-forget from onDestruct — let it settle
    await new Promise((r) => setTimeout(r, 50));

    expect(SandboxApi.sessionForScope(SCOPE)).toBeNull();
    expect(interactive.getHolder()).toBe(avatar);
    expect(avatar.isParked()).toBe(false);
  });

  it('destroying an occupied PUBLIC booth strands nobody', async () => {
    const { avatar, interactive, room } = await makeRig();
    // Unowned + unlinked: the booth is a doorway, not the circle. It
    // names no scope, so it has no session to close — and the way out
    // is the circle's OWN `out` passage, which the booth never owned.
    // Destroying it must therefore be a true non-event, not an eviction.
    const wardrobe = await placeWardrobe(room);
    await LocomotionApi.go(avatar as never, wardrobeExitOf(room), 'walk');
    const wireBody = SandboxApi.activeBodyFor(PLAYER)!;

    StuffApi.destruct(wardrobe as unknown as Stuff);
    await new Promise((r) => setTimeout(r, 50));

    // Still inside, still holding the link.
    expect(SandboxApi.sessionForScope(SCOPE)).not.toBeNull();
    expect(interactive.getHolder()).toBe(wireBody);

    // And the way out still works.
    await asSystem(async () => {
      const entry = SandboxApi.entryRoomForScope(SCOPE)!;
      const out = (entry as unknown as { getExit(d: string): unknown }).getExit(
        'out'
      ) as SandboxCrossingExit;
      await LocomotionApi.go(wireBody as never, out, 'walk');
    });
    expect(interactive.getHolder()).toBe(avatar);
    expect(avatar.isParked()).toBe(false);
  });

  it('a guest cannot cross (door gate)', async () => {
    const { room } = await makeRig();
    await placeWardrobe(room);
    const guest = await StuffApi.create(() => new Avatar(), {
      isGuest: true,
    });
    ContainmentApi.move(
      guest as unknown as Stuff & Containable,
      room as unknown as Stuff & Container
    );
    const guard = (await wardrobeExitOf(room).canTraverse(
      guest as unknown as Stuff & Containable,
      'walk'
    ));
    expect(guard.ok).toBe(false);
  });
});

describe('the seeding aperture (Wave 4)', () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    buildAllModes();
    ExecutionContextApi._clearForTesting();
    await bootRegistry();
  });

  afterEach(async () => {
    if (SandboxApi.sessionForScope(SCOPE)) {
      await SandboxApi.closeSession(SCOPE);
    }
    ExecutionContextApi._clearForTesting();
    vi.restoreAllMocks();
  });

  it('refuses outside a circle, refuses the unowned, copies the owned', async () => {
    const { avatar } = await makeRig();

    // ⭐ The trinket row is seeded with the kernel rows below, not
    // behind a bespoke `getCollection` mock — there is one store per
    // test now, and the kernel's exit rows live in it too.

    // A trinket the avatar CARRIES (own-body ownership), with instance
    // state worth copying.
    const { default: Thing } = await import('../../lib/stuff/Thing');
    const trinket = await StuffApi.create(() => new Thing());
    Stuff._stampTemplatePath(trinket, '/obj/sandbox-test/trinket');
    // A bare `Thing` is no good a hand closes on: the fixture admits it
    // as something the avatar already carries (size and carrying W8).
    const admit = vi.spyOn(avatar, 'isAdmitting').mockReturnValue(true);
    ContainmentApi.move(
      trinket as unknown as Stuff & Containable,
      avatar as unknown as Stuff & Container
    );
    admit.mockRestore();

    // Outside a circle: refused.
    await expect(
      SandboxApi.seedCopy(avatar, trinket as unknown as Stuff)
    ).rejects.toThrow(/inside a circle/);

    // Cross in; seed the carried trinket.
    await SandboxApi.enter(avatar);
    const wireBody = SandboxApi.activeBodyFor(PLAYER)!;

    const copy = (await ExecutionContextApi.runRootGuarded(
      null,
      'in-circle',
      () => SandboxApi.seedCopy(wireBody, trinket as unknown as Stuff),
      'rethrow',
      { acting: { boundary: 'test' }, circleScope: SCOPE }
    ))!;

    // the copy is circle-born with the same template identity…
    expect(copy.getCircleScope()).toBe(SCOPE);
    expect(copy.getTemplatePath()).toBe('/obj/sandbox-test/trinket');
    expect(copy.stuffId).not.toBe(trinket.stuffId);
    // …and the original never moved or changed hands
    expect(
      asSystem(() =>
        (trinket as unknown as Stuff & Containable).getContainer()
      )!.stuffId
    ).toBe(avatar.stuffId);

    // Unowned: someone else's item refuses.
    const strangersItem = await StuffApi.create(() => new Thing());
    Stuff._stampTemplatePath(strangersItem, '/obj/sandbox-test/trinket');
    await expect(
      ExecutionContextApi.runRootGuarded(
        null,
        'in-circle',
        () =>
          SandboxApi.seedCopy(wireBody, strangersItem as unknown as Stuff),
        'rethrow',
        { acting: { boundary: 'test' }, circleScope: SCOPE }
      )
    ).rejects.toThrow(/you own/);
  });
});

/**
 * ⭐ An armed trap is where it was set (thing-rows D10, census 2): `Hazard`
 * is fixed in place by its class, so `get` refuses it — even to whoever set
 * it. The carried form is the `TrapKit`, which is not a `Hazard`: it is
 * taken like any good, and `arm` turns it into a trap that stays put.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Hazard from '../Hazard';
import TrapKit from '../TrapKit';
import GetController from '../../idea/cmd/inventory/GetController';
import { AdvancementMixin } from '../../../lib/advancement/Advancement';
import type { CompetenceBandName } from '../../../lib/advancement/CompetenceBand';
import { Idea } from '../../../lib/stuff/Idea';
import { ContainerMixin } from '../../../lib/spatial/Container';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import { AddressableMixin } from '../../../lib/address/Addressable';
import { StuffApi } from '../../../api/stuff';
import { MessageApi } from '../../../api/message';
import { AccessApi } from '../../../api/access';
import { PerceptionApi } from '../../../api/perception';
import { ContainmentApi } from '../../../api/containment';
import { TestHarnessApi } from '../../../api/test-harness';
import type { CommandContext } from '../../../api/command';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';
import { standAddressIndex } from '../../../lib/address/__tests__/address-index';

class Room extends AddressableMixin(ContainerMixin(Idea)) {}
class Placer extends AdvancementMixin(ContainerMixin(ContainableMixin(Idea))) {
  override async competenceBandFor(): Promise<CompetenceBandName> {
    return 'competent';
  }
}

function ctx(giver: Stuff, location: Stuff): CommandContext & { note: ReturnType<typeof vi.fn> } {
  return { commandGiver: giver, location, note: vi.fn() } as unknown as CommandContext & {
    note: ReturnType<typeof vi.fn>;
  };
}

async function get(giver: Stuff, room: Stuff, target: Stuff): Promise<ReturnType<typeof ctx>> {
  const context = ctx(giver, room);
  await TestHarnessApi.actAs(giver, () =>
    makeStuff(() => new GetController()).execute({ targets: { stuff: [target], raw: 'it' } } as never, context),
  );
  return context;
}

let n = 0;
function scene(): { room: Room; placer: Placer } {
  const room = makeStuffAtPath(() => new Room(), `/world/test/trap-room-${n++}`);
  room.setAddress(`testville/trap-room-${n}`);
  const placer = makeStuffAtPath(() => new Placer(), `/platform/agent/Avatar/setter-${n}`);
  ContainmentApi.move(placer, room);
  return { room, placer };
}

beforeEach(() => {
  StuffApi.clearAll();
  standAddressIndex();
  vi.spyOn(StuffApi, 'ready').mockResolvedValue(undefined);
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = () => b;
    b.toPeers = () => b;
    b.send = () => {};
    return b as never;
  });
  vi.spyOn(PerceptionApi, 'preloadForSenseGate').mockResolvedValue(undefined);
  vi.spyOn(PerceptionApi, 'hideLevelFor').mockReturnValue('hidden');
});

afterEach(() => vi.restoreAllMocks());

describe('Hazard — an armed trap is fixed where it was set', () => {
  it('an armed trap is not taken — not even by whoever set it', async () => {
    const { room, placer } = scene();
    const trap = makeStuff(() => new Hazard());
    trap.setPlacedBy(placer.getIdentityPath() ?? '');
    ContainmentApi.move(trap, room);
    expect(trap.isFixedInPlace()).toBe(true);
    const context = await get(placer, room, trap);
    expect(trap.getContainer()).toBe(room);
    expect(context.note).toHaveBeenCalledWith(expect.objectContaining({ reason: 'fixed-in-place' }));
  });

  it('a trap kit is taken, and arming it sets a trap that stays put', async () => {
    const { room, placer } = scene();
    const kit = makeStuff(() => new TrapKit());
    ContainmentApi.move(kit, room);
    expect(kit.isFixedInPlace()).toBe(false);
    await get(placer, room, kit);
    expect(kit.getContainer()).toBe(placer);

    vi.spyOn(AccessApi, 'can').mockResolvedValue(true); // the placer's own ground
    const deployed = makeStuff(() => new Hazard());
    vi.spyOn(StuffApi, 'clone').mockResolvedValue(deployed as never);
    vi.spyOn(StuffApi, 'destruct').mockImplementation(() => undefined as never);
    const armed = await TestHarnessApi.actAs(placer, () => kit.armBy(placer));
    expect(armed.ok).toBe(true);
    expect(deployed.getContainer()).toBe(room);
    expect(deployed.isFixedInPlace()).toBe(true);
    const context = await get(placer, room, deployed);
    expect(deployed.getContainer()).toBe(room);
    expect(context.note).toHaveBeenCalledWith(expect.objectContaining({ reason: 'fixed-in-place' }));
  });
});

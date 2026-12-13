/**
 * ⭐ A bare `look` inside a cabin shows the cabin (alpha-places drive run
 * 3). `~here` — the bare look's default — is the PLACE, past a boat or a
 * cart; inside a vessel that states an interior of its own (the TPA booth,
 * a coach, the diving bell) its walls stand between you and that place, so
 * the room `look` renders is the vessel. An open vessel (no interior — a
 * boat) still shows the place you are on.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, vi } from 'vitest';
import LookController from '../LookController';
import { MqlApi, type MqlOneResult } from '../../../../../api/mql';
import { CommandApi, type CommandContext, type CommandModel, type ModelData } from '../../../../../api/command';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { makeStuff, seedKernelContentStore } from '../../../../../lib/security/__tests__/test-setup';
import { StuffApi } from '../../../../../api/stuff';
import { ContainmentApi } from '../../../../../api/containment';
import { TestHarnessApi } from '../../../../../api/test-harness';
import CartesianZone from '../../../zone/CartesianZone';
import Location from '../../../../../lib/place/Location';
import ExitableVessel from '../../../../../lib/boundary/ExitableVessel';
import { Quantity } from '../../../../../lib/quantity';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { FocusedMixin } from '../../../../../lib/command/Focused';
import { NamedMixin } from '../../../../../lib/description/Named';
import { MobileMixin } from '../../../../../lib/spatial/Mobile';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { Idea } from '../../../../../lib/stuff/Idea';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import type { Container } from '../../../../../lib/spatial/Container';

class Rider extends FocusedMixin(CommandGiverMixin(NamedMixin(MobileMixin(SensorMixin(ContainableMixin(Idea)))))) {}

type Shown = 'the room you are in' | 'a thing';

/** Run a bare `look` (its default, `$focus` = `~here`) and say which view it rendered. */
async function bareLook(rider: Rider, location: Stuff & Container): Promise<{ shown: Shown; target: Stuff | null }> {
  const controller = makeStuff(() => new LookController());
  const proto = LookController.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
  const room = vi.spyOn(proto, 'lookAtLocation').mockImplementation(async () => undefined);
  const thing = vi.spyOn(proto, 'lookAtTarget').mockImplementation(async () => undefined);
  try {
    const r = MqlApi.resolveOne('~here', {
      commandGiver: rider as unknown as Parameters<typeof MqlApi.resolveOne>[1]['commandGiver'],
      scope: '~here',
    });
    const target: MqlOneResult = { stuff: r.stuff, raw: '' };
    const context: CommandContext = CommandApi.createCommandContext({
      commandGiver: rider as unknown as CommandContext['commandGiver'],
      location,
      commandText: 'look',
      executionId: 'test',
      commandId: 'test',
      verb: 'look',
      command: CommandDefinition.fromYaml('verbs: [look]\ncontroller: NoopController\ndescription: stub\n', '<test>'),
    });
    await TestHarnessApi.actAs(context.commandGiver, () =>
      controller.execute({ target } as ModelData as CommandModel, context),
    );
    expect(room.mock.calls.length + thing.mock.calls.length, 'one view rendered').toBe(1);
    return { shown: room.mock.calls.length === 1 ? 'the room you are in' : 'a thing', target: r.stuff ?? null };
  } finally {
    room.mockRestore();
    thing.mockRestore();
  }
}

describe('a bare look inside a vessel', () => {
  let street: Location;
  let rider: Rider;

  beforeEach(() => {
    seedKernelContentStore();
    const zone = makeStuff(() => new CartesianZone());
    street = makeStuff(() => new Location());
    street.setShortDescription('the corner');
    zone.addLocation(street, 0, 0, 0);
    rider = makeStuff(() => new Rider());
    rider.setName('Ana');
  });

  it('in the street, shows the street', async () => {
    ContainmentApi.move(rider, street);
    const seen = await bareLook(rider, street);
    expect(seen.shown).toBe('the room you are in');
  });

  it('⭐ inside a cabin (a vessel that states an interior — the booth, a coach), shows the cabin', async () => {
    const booth = await StuffApi.create(() => new ExitableVessel());
    booth.setShortDescription('TPA booth');
    booth.setInteriorVolume(Quantity.of(2, 'm³'));
    ContainmentApi.move(booth, street);
    ContainmentApi.move(rider, booth);
    const seen = await bareLook(rider, booth);
    // `~here` is still the street — the place past the vessel — and the cabin is what is shown.
    expect(seen.target).toBe(street);
    expect(seen.shown).toBe('the room you are in');
  });

  it('in an open vessel (no interior — a boat), the place is a thing you look at, not a cabin', async () => {
    const boat = await StuffApi.create(() => new ExitableVessel());
    boat.setShortDescription('rowboat');
    ContainmentApi.move(boat, street);
    ContainmentApi.move(rider, boat);
    const seen = await bareLook(rider, boat);
    expect(seen.target).toBe(street);
    expect(seen.shown).toBe('a thing');
  });
});

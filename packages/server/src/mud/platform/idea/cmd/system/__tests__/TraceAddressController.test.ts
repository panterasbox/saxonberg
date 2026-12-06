/**
 * TraceAddressController — `trace address [<location>]` renders the
 * resolved address, its provenance, the covering Locality, and the
 * longest-prefix chain. No instrument required. Mirrors the
 * AnalyzeSkyController test harness; additionally installs the
 * AddressRegistry + a Locality roster (the harness skips onCreate,
 * so Localities are registered explicitly).
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import TraceAddressController from '../TraceAddressController';
import Place from '../../../../../lib/stuff/Place';
import Locality from '../../../Locality';
import AddressRegistry from '../../../registry/AddressRegistry';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { NamedMixin } from '../../../../../lib/description/Named';
import { MobileMixin } from '../../../../../lib/spatial/Mobile';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { Idea } from '../../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../../api/stuff';
import { AddressApi } from '../../../../../api/address';
import { ContainmentApi } from '../../../../../api/containment';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../../../../lib/security/__tests__/test-setup';
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
  type ModelData,
} from '../../../../../api/command';
import type { MqlOneResult } from '../../../../../api/mql';
import type Interactive from '../../../Interactive';
import { TestHarnessApi } from '../../../../../api/test-harness';

class TestLocation extends Place {}

const FakeAvatarBase = CommandGiverMixin(
  NamedMixin(MobileMixin(ContainerMixin(SensorMixin(ContainableMixin(Idea))))),
);
class FakeAvatar extends FakeAvatarBase {
  received: unknown[] = [];
  protected override handleMessage(msg: unknown): void {
    this.received.push(msg);
  }
}

function stubCommand(): CommandDefinition {
  return CommandDefinition.fromYaml(
    `verbs: [analyze]\ncontroller: NoopController\ndescription: stub\n`,
    '<test>',
  );
}

function makeContext(
  avatar: FakeAvatar,
  location: TestLocation,
): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: avatar as unknown as CommandContext['commandGiver'],
    interactive: {} as Interactive,
    location,
    commandText: 'trace address',
    executionId: 't',
    commandId: 'c',
    verb: 'analyze',
    command: stubCommand(),
  });
}

function makeModel(fields: ModelData): CommandModel {
  return { ...fields, subcommand: 'address' };
}

const here = (room: TestLocation): MqlOneResult =>
  ({ stuff: room, raw: 'here' }) as unknown as MqlOneResult;

function installRoster(): void {
  makeStuffAtPath(() => new AddressRegistry(), '/platform/idea/registry/AddressRegistry');
  const mint = (path: string, name: string, address: string): void => {
    const loc = makeStuffAtPath(() => {
      const l = new Locality();
      l.setName(name);
      l.setAddress(address);
      return l;
    }, path);
    AddressApi.registerLocality(loc);
  };
  mint('/stuff/idea/Locality/narnia', 'Narnia', 'narnia');
  mint('/stuff/idea/Locality/cair-paravel', 'Cair Paravel', 'narnia/castle');
}

describe('TraceAddressController', () => {
  beforeEach(() => {
    AddressApi._resetRegistryRefForReload();
    installRoster();
  });

  afterEach(() => {
    StuffApi.clearAll();
    AddressApi._resetRegistryRefForReload();
  });

  it('renders the covering Locality, provenance, and the prefix chain', async () => {
    const room = makeStuff(() => new TestLocation());
    room.setAddress('narnia/castle');
    const avatar = makeStuff(() => new FakeAvatar());
    avatar.setName('Alice');
    ContainmentApi.move(avatar, room);

    const ctrl = await StuffApi.create(() => new TraceAddressController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(makeModel({ location: here(room) }), ctx$)))(makeContext(avatar, room));

    expect(avatar.received).toHaveLength(1);
    const body = (avatar.received[0] as { body: string }).body;
    expect(body).toContain('narnia/castle');
    expect(body).toContain('declared here');
    expect(body).toContain('Cair Paravel');
    expect(body).toContain('winner');
  });

  it('reports the global / off-grid case when no address resolves', async () => {
    const room = makeStuff(() => new TestLocation());
    const avatar = makeStuff(() => new FakeAvatar());
    avatar.setName('Alice');
    ContainmentApi.move(avatar, room);

    const ctrl = await StuffApi.create(() => new TraceAddressController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(makeModel({ location: here(room) }), ctx$)))(makeContext(avatar, room));

    const body = (avatar.received[0] as { body: string }).body;
    expect(body).toContain('(none)');
    expect(body).toContain('global');
  });

  it('rejects a non-place target', async () => {
    const room = makeStuff(() => new TestLocation());
    const thing = makeStuff(() => new Idea());
    const avatar = makeStuff(() => new FakeAvatar());
    avatar.setName('Alice');
    ContainmentApi.move(avatar, room);

    const ctrl = await StuffApi.create(() => new TraceAddressController());
    const ctx = makeContext(avatar, room);
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(
      makeModel({
        location: { stuff: thing, raw: 'thing' } as unknown as MqlOneResult,
      }),
      ctx,
    ));
    expect(ctx.getNotes().some((n) => n.kind === 'controller-rejected')).toBe(
      true,
    );
  });
});

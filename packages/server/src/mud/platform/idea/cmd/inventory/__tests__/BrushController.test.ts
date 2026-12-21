/**
 * `brush` — the dirt out of a thing and the rust off it (cleanliness B46;
 * decomposition W4, D9). The controller calls each facet the target HAS
 * and hands the model what the bound tools offer; the model decides what
 * comes off. And the VIEW: a tool or a weapon is a target now, and the
 * wire brush is never bound unless it is named (P15).
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import BrushController from '../BrushController';
import { ManualBuildController } from '../../crafting/ManualBuildController';
import Place from '../../../../../lib/stuff/Place';
import Tool from '../../../../thing/Tool';
import Furniture from '../../../../thing/Furniture';
import Assembly from '../../../../thing/Assembly';
import Metal from '../../../../../lib/material/Metal';
import TemplateApplier from '../../../TemplateApplier';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { NamedMixin } from '../../../../../lib/description/Named';
import { MobileMixin } from '../../../../../lib/spatial/Mobile';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { Idea } from '../../../../../lib/stuff/Idea';
import Good from '../../../../../lib/stuff/Good';
import { StuffApi } from '../../../../../api/stuff';
import { MessageApi } from '../../../../../api/message';
import { PersistableApi } from '../../../../../api/persistable';
import { ContainmentApi } from '../../../../../api/containment';
import { CommandLineApi } from '../../../../../api/command-line';
import { Quantity } from '../../../../../lib/quantity';
import { makeStuff, makeStuffAtPath } from '../../../../../lib/security/__tests__/test-setup';
import { CommandApi, type CommandContext, type CommandModel } from '../../../../../api/command';
import type { MqlManyResult, MqlOneResult } from '../../../../../api/mql';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import type Interactive from '../../../Interactive';
import type { CommandGiver } from '../../../../../lib/command/CommandGiver';
import { TestHarnessApi } from '../../../../../api/test-harness';

const HERE = dirname(fileURLToPath(import.meta.url));
const VIEW = join(
  HERE, '..', '..', '..', '..', '..', '..', '..', '..', 'content', 'platform',
  'content', 'platform', 'cmd', 'inventory', 'brush.yaml',
);
const IRON = '/stuff/idea/material/_test/br-iron';

const FakeAvatarBase = CommandGiverMixin(
  NamedMixin(MobileMixin(ContainerMixin(SensorMixin(ContainableMixin(Idea))))),
);
class FakeAvatar extends FakeAvatarBase {}

let avatar: FakeAvatar;
let room: Place;
let said: string[];
let engaged: { onComplete(): void }[];

function ctx(): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: avatar as unknown as CommandContext['commandGiver'],
    interactive: {} as Interactive,
    location: room as never,
    commandText: 'brush',
    executionId: 't',
    commandId: 'c',
    verb: 'brush',
    command: CommandDefinition.fromYaml('verbs: [brush]\ncontroller: NoopController\ndescription: stub\n', '<test>'),
  });
}

const one = (stuff: unknown, raw: string): MqlOneResult => ({ stuff, raw }) as MqlOneResult;
const many = (stuff: unknown[]): MqlManyResult => ({ stuff, raw: '' }) as unknown as MqlManyResult;

async function tool(capability: string): Promise<Tool> {
  const t = await StuffApi.create(() => new Tool());
  t.setCapabilities([capability]);
  return t;
}

async function brush(target: Stuff, tools: Stuff[] = []): Promise<CommandContext> {
  const c = ctx();
  await TestHarnessApi.actAs(c.commandGiver, () =>
    makeStuff(() => new BrushController()).execute(
      { target: one(target, 'it'), tool: many(tools) } as unknown as CommandModel,
      c,
    ),
  );
  for (const e of engaged) e.onComplete();
  engaged = [];
  return c;
}

/** The refusal reasons: a step's decline notes, and the model's refusal. */
const reasons = (c: CommandContext): string[] => [
  ...c.getNotes().filter((n) => n.kind === 'controller-rejected').map((n) => (n as { reason: string }).reason),
  ...(c.getRefusal() ? [(c.getRefusal() as unknown as { reason: string }).reason] : []),
];

async function rusty(band: string, path: string): Promise<Assembly> {
  const b = makeStuffAtPath(() => new Assembly(), path);
  b.setMass(Quantity.of(10, 'kg'));
  b.setMaterial(StuffApi.findByTemplatePath(IRON) as never);
  await makeStuff(() => new TemplateApplier()).apply(b, { decay: { whole: { corrosion: band } } }, { mode: 'mint' });
  ContainmentApi.move(b, room);
  return b;
}

beforeEach(() => {
  StuffApi.clearAll();
  room = makeStuff(() => new Place());
  avatar = makeStuff(() => new FakeAvatar());
  ContainmentApi.move(avatar as never, room as never);
  makeStuffAtPath(() => {
    const m = new Metal();
    m.setName('iron');
    m.setDegradation({ corrosion: { perYear: 0.04, product: 'rust' } });
    return m;
  }, IRON);
  said = [];
  engaged = [];
  vi.spyOn(StuffApi, 'ensureConstituent').mockResolvedValue(true);
  vi.spyOn(PersistableApi, 'captureHostOf').mockResolvedValue();
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b = { topic: () => b, toSelf: (m: unknown) => (said.push(String(m)), b), toPeers: () => b, send: () => undefined };
    return b as never;
  });
  vi.spyOn(ManualBuildController.prototype as never, 'engageStep').mockImplementation(((_c: unknown, opts: never) => {
    engaged.push(opts);
  }) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('brush — the controller asks each facet the target has', () => {
  it('⭐ a wire brush takes the rust off a bar, which is not Soilable', async () => {
    const b = await rusty('flaking', '/x/thing/br-bar');
    await brush(b, [await tool('scouring')]);
    expect(b.getDecayMarks()).toEqual([]);
    expect(said.join(' ')).toMatch(/You brush the rust\./);
  });

  it('⭐ with no wire brush, a rusty bar refuses at once, naming one', async () => {
    const b = await rusty('flaking', '/x/thing/br-bar2');
    const c = await brush(b, []);
    expect(reasons(c)).toEqual(['needs-wire-brush']);
    expect(engaged).toEqual([]);
    expect(b.getDecayMarks()).toEqual([{ mechanism: 'corrosion', band: 'flaking' }]);
  });

  it('pitting: the scale comes out, the pits stay', async () => {
    const b = await rusty('pitted', '/x/thing/br-bar3');
    await brush(b, [await tool('scouring')]);
    expect(said.join(' ')).toMatch(/comes out of the pits in it, and the pits stay/);
  });

  it('⭐ a chair gets both acts; under a soft brush the dust comes off and it is told about the rust', async () => {
    const chair = makeStuff(() => new Furniture());
    chair.setMaterial(StuffApi.findByTemplatePath(IRON) as never);
    await makeStuff(() => new TemplateApplier()).apply(chair, { decay: { whole: { corrosion: 'bloom' } } }, { mode: 'mint' });
    ContainmentApi.move(chair, room);
    const dusted = vi.spyOn(chair, 'brushOff').mockReturnValue({ dust: 0.5 } as never);
    const c = await brush(chair, [await tool('brushing')]);
    expect(reasons(c)).toEqual([]);
    expect(dusted).toHaveBeenCalled();
    expect(said.join(' ')).toMatch(/The dust comes out/);
    expect(said.join(' ')).toMatch(/wants a wire brush/);
    expect(chair.getDecayMarks()).toEqual([{ mechanism: 'corrosion', band: 'bloom' }]);
  });

  it('a thing that is neither soilable nor durable is not brushed', async () => {
    const c = await brush(makeStuff(() => new Good()), []);
    expect(reasons(c)).toEqual(['no-target']);
  });
});

describe('brush — the view (the binder, not the controller)', () => {
  const def = (): CommandDefinition => CommandDefinition.fromYaml(readFileSync(VIEW, 'utf8'), 'brush.yaml');
  const bind = (text: string): Record<string, unknown> => {
    const parsed = CommandLineApi.parsePipeline(text).commands[0]!;
    const r = CommandApi.assemble(parsed, def(), { commandGiver: {} as Stuff & CommandGiver, location: {} as Place });
    if (!('model' in r)) throw new Error(`"${text}" did not bind: ${JSON.stringify(r)}`);
    return r.model as Record<string, unknown>;
  };

  it('⭐ the default tool is the soft brushes only — a wire brush in the hand is never bound unasked', () => {
    const d = String(bind('brush bar').tool);
    expect(d).toMatch(/capability\.brushing/);
    expect(d).not.toMatch(/scouring/);
  });

  it('named with `with`, the wire brush is bound', () => {
    expect(bind('brush bar with "wire brush"').tool).toBe('wire brush');
  });

  it('⭐ a tool (Durable, not Soilable) passes the target gate; a plain good does not', async () => {
    const target = def().args.find((a) => a.name === 'target')!;
    const check = await CommandApi.resolveRequirement(target.requires!, 'brush arg `target`');
    const t = await tool('digging');
    t.setShortDescription('pick');
    expect(check!(one(t, 'pick'), 'target', undefined as never, undefined as never)).toBeUndefined();
    const plain = makeStuff(() => new Good());
    expect(check!(one(plain, 'stone'), 'target', undefined as never, undefined as never)).toBeTypeOf('string');
  });
});

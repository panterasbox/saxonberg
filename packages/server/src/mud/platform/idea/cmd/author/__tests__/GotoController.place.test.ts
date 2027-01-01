/**
 * `goto <path>` to a place nobody has stood (lazy places): going there stands
 * it. Whether a place is in memory never shows: not in whether you arrive, and
 * not in the words when you may not.
 */

import '../../../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GotoController from '../GotoController';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { NamedMixin } from '../../../../../lib/description/Named';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { AppSettings } from '../../../../../lib/config/AppSettings';
import { Idea } from '../../../../../lib/stuff/Idea';
import { AccessApi } from '../../../../../api/access';
import { StuffApi } from '../../../../../api/stuff';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { CommandApi } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { attachGraph } from '../../../../../lib/place/__tests__/attachments-fixture';
import { installV1QuantityMarshallers } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, seedKernelContentStore, withRootContext } from '../../../../../lib/security/__tests__/test-setup';

class Author extends SensorMixin(CommandGiverMixin(ContainableMixin(NamedMixin(Idea)))) {
  static _mixinName = 'GotoAuthor';
}

const TOWN = '/test/_goto';
const HALL = `${TOWN}/hall`;
const KEEPER = `${TOWN}/keeper`;
type GotoModel = Parameters<GotoController['execute']>[0];
const made = (path: string): number => StuffApi.findAllByTemplatePath(path).length;

let author: Author;
async function goto(raw: string): Promise<readonly unknown[]> {
  const ctx = CommandApi.createCommandContext({
    commandGiver: author as never,
    location: null as never,
    commandText: `goto ${raw}`,
    executionId: 't',
    commandId: 't',
    verb: 'goto',
    command: CommandDefinition.fromYaml('verbs: [goto]\ncontroller: NoopController\ndescription: stub\n', '<test>'),
  });
  await withRootContext(null, 'goto.test', () =>
    TestHarnessApi.actAs(author, () =>
      makeStuff(() => new GotoController()).execute({ target: { stuff: null, raw } } as unknown as GotoModel, ctx),
    ),
  );
  return ctx.getNotes();
}

beforeEach(async () => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  attachGraph();
  seedKernelContentStore([
    { path: TOWN, class: '/platform/idea/zone/CartesianZone', data: {} },
    { path: HALL, class: '/platform/place/Hall', data: { shortDescription: 'hall', coords: { x: 0, y: 0, z: 0 } } },
    { path: KEEPER, class: '/platform/agent/Cast', data: { shortDescription: 'keeper' } },
  ]);
  await AppSettings.warm();
  author = makeStuff(() => new Author());
  vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
});
afterEach(() => {
  AppSettings._resetForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('goto a place by its path', () => {
  it('⭐⭐ stands it and lands in it', async () => {
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    expect(await goto(HALL)).toEqual([]);
    expect(author.getContainer()?.getTemplatePath()).toBe(HALL);
    expect(made(HALL)).toBe(1);
  });

  it('⭐ where you may not go, you are refused as for a standing place, and nothing is made', async () => {
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(false);
    expect(await goto(HALL)).toEqual([expect.objectContaining({ reason: 'access-denied' })]);
    expect(made(HALL)).toBe(0);
  });

  it('a person is not made by his own path, and a path with no row is no match', async () => {
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    for (const raw of [KEEPER, `${TOWN}/nowhere`, 'hall']) {
      expect(await goto(raw)).toEqual([expect.objectContaining({ reason: 'unknown-target', detail: `no match for ${raw}` })]);
    }
    expect(made(KEEPER)).toBe(0);
  });
});

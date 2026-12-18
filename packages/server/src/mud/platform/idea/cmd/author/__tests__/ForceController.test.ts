/**
 * `force <who> <command>` with nobody by that word in reach is SAID — an
 * empty-result note on `target` — never a silent ok (the species drive:
 * `force hedda …` from a keeper who did not know her name answered ok and
 * did nothing, with no diagnostic).
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach } from 'vitest';
import ForceController from '../ForceController';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { NamedMixin } from '../../../../../lib/description/Named';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { Idea } from '../../../../../lib/stuff/Idea';
import Place from '../../../../../lib/stuff/Place';
import { StuffApi } from '../../../../../api/stuff';
import { ShadowApi } from '../../../../../api/shadow';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { CommandApi, type ModelData } from '../../../../../api/command';
import { makeStuff } from '../../../../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../../../../api/test-harness';

class Keeper extends SensorMixin(CommandGiverMixin(ContainableMixin(NamedMixin(Idea)))) {
  static _mixinName = 'TestKeeper';
}

type ForceModel = Parameters<ForceController['execute']>[0];

describe('ForceController', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });

  it('nobody by that word: an empty-result note on the target, nothing run', async () => {
    const keeper = makeStuff(() => new Keeper());
    const ctx = CommandApi.createCommandContext({
      commandGiver: keeper as never,
      location: makeStuff(() => new Place()) as never,
      commandText: 'force hedda say hello',
      executionId: 'test',
      commandId: 'test',
      verb: 'force',
      command: CommandDefinition.fromYaml('verbs: [force]\ncontroller: NoopController\ndescription: stub\n', '<test>'),
    });
    const controller = makeStuff(() => new ForceController());
    const model = { target: { stuff: null, raw: 'hedda' }, line: 'say hello' } as ModelData as unknown as ForceModel;
    await TestHarnessApi.actAs(keeper, () => controller.execute(model, ctx));
    expect(ctx.getNotes()).toContainEqual(expect.objectContaining({ kind: 'empty-result', field: 'target', query: 'hedda' }));
  });
});

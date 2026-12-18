/**
 * TestHarnessAirUnpinController — `testharness air-unpin [--at <place>]` — release the air pin (a kind pin stays) (cast-in-winter W0, over {@link
 * TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from '../TestHarnessControllerBase';

export default class TestHarnessAirUnpinController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const where = TestHarnessControllerBase.scopeOf(model, context.commandGiver);
      if (where === null) return this.noLocality(context);
      const r = await TestHarnessApi.pinAir(where, null);
      TestHarnessControllerBase.say(context, `The air over ${r.locality} follows its climate again.`);
    });
  }
}

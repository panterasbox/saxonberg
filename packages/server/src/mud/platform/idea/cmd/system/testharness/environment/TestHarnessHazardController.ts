/**
 * TestHarnessHazardController — `testharness hazard <row> here [by <who>]` — a
 * hazard on the floor you stand on, left there by whoever you name (over
 * {@link TestHarnessControllerBase}). IO only.
 */

import type { CommandContext } from '../../../../../../api/command';
import type { MqlOneResult } from '../../../../../../api/mql';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from '../TestHarnessControllerBase';

interface HazardModel extends TestHarnessModel {
  row: string;
  who?: MqlOneResult;
}

export default class TestHarnessHazardController extends TestHarnessControllerBase {
  async execute(model: HazardModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const by = model.who?.stuff ? `#${model.who.stuff.stuffId}` : null;
      const r = await TestHarnessApi.layHazard(`#${context.commandGiver.stuffId}`, model.row, by);
      TestHarnessControllerBase.say(context, `Laid ${r.hazard}: ${JSON.stringify(r)}`);
    });
  }
}

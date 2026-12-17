/**
 * TestHarnessReloadSetController — `testharness reload-set <path>` —
 * reload one source file together with every file that imports it, as the
 * box's follower will (live-ops W5; over {@link TestHarnessControllerBase}).
 * New objects get the new code; standing ones keep the old.
 */

import type { CommandContext } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessReloadSetController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const report = await TestHarnessApi.stageReloadSet(model.op ?? '');
      const names = report.reloaded.map((f) => f.split('/').pop()).join(', ');
      TestHarnessControllerBase.say(
        context,
        `Reloaded ${report.reloaded.length} file(s) as generation ${report.generation} in ${report.tookMs} ms: ${names}.`,
      );
    });
  }
}

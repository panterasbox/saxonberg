/**
 * TestHarnessTitleDriftController — `testharness title-drift <extent>
 * <holder>` — move a title the way a long-lived world drifts (live-ops
 * drive 14, #46; over {@link TestHarnessControllerBase}): to a group as an
 * older install's grant left it, or to a player or organization by a sale.
 * The next boot decides: re-granted, or the
 * rows under it left out and named.
 */

import type { CommandContext } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessTitleDriftController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const holder = model.value ?? '';
      const r = await TestHarnessApi.stageTitleDrift(model.op ?? '', holder);
      TestHarnessControllerBase.say(
        context,
        `The title to ${r.extent} is ${holder}'s now, by a ${r.event}. Restart the world to read it.`,
      );
    });
  }
}

/**
 * TestHarnessBucketRollController — `testharness bucket-roll` — roll every
 * open play bucket now: each is kept as its row of raw facts and ends where
 * it stands, so the next act opens a fresh bucket (standing plan D8; over
 * {@link TestHarnessControllerBase}). A drive's stand-in for the ten
 * minutes a bucket lasts; `testharness close-week` then draws on them.
 */

import type { CommandContext } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessBucketRollController extends TestHarnessControllerBase {
  async execute(_model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const kept = await TestHarnessApi.stageBucketRoll();
      TestHarnessControllerBase.say(context, `Rolled: ${kept} open bucket${kept === 1 ? '' : 's'} kept; the next act opens a fresh one.`);
    });
  }
}

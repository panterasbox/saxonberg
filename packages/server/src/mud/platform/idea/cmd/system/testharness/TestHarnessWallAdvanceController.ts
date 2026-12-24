/**
 * TestHarnessWallAdvanceController — `testharness wall-advance <dur>` —
 * move the WALL clock, one token (30m, 2h, 7d), with no cap: a wall jump
 * fires nothing and replays nothing, and the game clock stays where it is
 * (front-page D7). What reads it is a real deadline — the floor's windows —
 * which acts at the first read after the jump. Over
 * {@link TestHarnessControllerBase}; a test world only.
 */

import type { CommandContext } from '../../../../../api/command';
import { GrammarApi } from '../../../../../api/grammar';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { Refusal } from '../../../../../lib/errors';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessWallAdvanceController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const typed = (model.value ?? '').trim();
      const seconds = typed === '' ? null : GrammarApi.parseDuration(typed);
      if (seconds === null) {
        return this.refuse(context, new Refusal('bad-duration', { what: typed, why: 'one token, a number and a unit: 30m, 2h, 7d' }));
      }
      // A zero or negative jump is the Api's to refuse (it throws, named).
      const jump = TestHarnessApi.advanceWallClock(seconds);
      TestHarnessControllerBase.say(
        context,
        `The wall clock moved ${model.value}: ${new Date(jump.before).toISOString()} → ` +
          `${new Date(jump.after).toISOString()}. The game clock did not move.`,
      );
    });
  }
}

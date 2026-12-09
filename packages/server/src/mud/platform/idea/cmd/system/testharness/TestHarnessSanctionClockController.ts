/**
 * TestHarnessSanctionClockController — `testharness sanction-clock <dur>` —
 * run the moderation clock `<dur>` ahead of the wall clock, so a
 * ten-minute mute can be seen to end with nothing lifting it
 * (moderation-go-live N19, drive step 11). `clear` sets it back. Over
 * {@link TestHarnessControllerBase}; a test world only.
 */

import type { CommandContext } from '../../../../../api/command';
import { ModerationApi } from '../../../../../api/moderation';
import { Refusal } from '../../../../../lib/errors';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessSanctionClockController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const typed = (model.value ?? '').trim();
      const ms = typed === 'clear' ? 0 : ModerationApi.parseDuration(typed);
      if (typeof ms !== 'number') {
        return this.refuse(context, new Refusal('moderation-bad-duration', { duration: typed }));
      }
      const { persisted } = await ModerationApi.setClockOffsetForTest(ms);
      TestHarnessControllerBase.say(
        context,
        `The moderation clock runs ${typed === 'clear' ? 'with the wall clock again' : `${typed} ahead`}` +
          (persisted ? ' (kept across a restart).' : ' (for this process only — the setting was not written).'),
      );
    });
  }
}

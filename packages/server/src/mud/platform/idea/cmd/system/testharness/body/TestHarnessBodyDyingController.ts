/**
 * TestHarnessBodyDyingController — `testharness body-dying <target>
 * <cause>` — put a body at a crisis's own lethal threshold (bled to the
 * floor, the heart stopped by a shock, the core under its floor, the
 * thirst dwell spent) so its driver opens the dying window, and report
 * whether it did (one-clock W7). IO only; the logic stages and judges
 * (over {@link TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from '../TestHarnessControllerBase';

export default class TestHarnessBodyDyingController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const r = await TestHarnessApi.stageDying(TestHarnessControllerBase.bodyOf(model), model.cause ?? '');
      TestHarnessControllerBase.say(
        context,
        r.dying
          ? `${r.body} is dying of ${r.cause ?? r.asked} — ${r.remainingS ?? 0}s left.`
          : `${r.body} is not dying — no ${r.asked} window opened.`,
      );
    });
  }
}

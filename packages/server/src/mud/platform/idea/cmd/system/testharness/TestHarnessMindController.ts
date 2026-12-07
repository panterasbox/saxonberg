/**
 * TestHarnessMindController — `testharness mind <body> [<word>|<0–100>]` — stage a
 * mind's equanimity (mind W1), or read it with no level. IO only; the logic judges the body and
 * the level (over {@link TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessMindController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const r = await TestHarnessApi.setMind(TestHarnessControllerBase.bodyOf(model), model.amount ?? null);
      TestHarnessControllerBase.say(
        context,
        r.pct === null ? `${r.body} has no mind.` : `${r.body}'s mind — ${r.band} (${r.pct}%).`,
      );
    });
  }
}

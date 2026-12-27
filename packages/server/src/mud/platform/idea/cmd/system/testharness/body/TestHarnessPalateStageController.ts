/**
 * TestHarnessPalateStageController — `testharness palate-stage <body> <food>
 * <times> [over <duration>]` — a body that has eaten a dish that often over that
 * long (food-and-drink D68): the month a drive cannot wait for. IO only; the
 * logic judges the body, the food and the count (over
 * {@link TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { TestHarnessControllerBase, type TestHarnessModel } from '../TestHarnessControllerBase';

export default class TestHarnessPalateStageController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const r = await TestHarnessApi.stagePalate(
        TestHarnessControllerBase.bodyOf(model),
        model.food?.stuff?.stuffId ?? '',
        Number(model.amount ?? ''),
        model.value ?? '',
      );
      TestHarnessControllerBase.say(context, `${r.body} has eaten ${r.food} ${r.times} times over ${r.over}.`);
    });
  }
}

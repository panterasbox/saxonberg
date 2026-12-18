/**
 * TestHarnessSoilMoistureController — `testharness soil-moisture <pot>
 * <fraction>` — set a pot's soil moisture to a fraction of what it holds
 * (one-clock W7): the staged twin of a pot nobody watered. IO only; the
 * logic judges the pot and the fraction (over {@link
 * TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from '../TestHarnessControllerBase';

export default class TestHarnessSoilMoistureController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const r = await TestHarnessApi.setSoilMoisture(TestHarnessControllerBase.bodyOf(model), Number(model.amount ?? ''));
      TestHarnessControllerBase.say(context, `${r.pot}'s soil moisture — ${r.pct}%.`);
    });
  }
}

/**
 * TestHarnessSoilController — `testharness soil <thing> <kind> <amount>` —
 * deposit dirt on a thing that keeps it (sleep D17): the staged twin of
 * nights slept unwashed in a bed (a soiled bed rests worse). IO only; the
 * logic judges the amount and the thing (over {@link
 * TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from '../TestHarnessControllerBase';

export default class TestHarnessSoilController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const r = await TestHarnessApi.soil(
        TestHarnessControllerBase.bodyOf(model),
        model.kind ?? '',
        Number(model.amount ?? ''),
      );
      TestHarnessControllerBase.say(context, `${r.thing} soiled with ${r.kind} — ${r.band}.`);
    });
  }
}

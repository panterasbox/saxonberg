/**
 * TestHarnessSoundController — `testharness sound <dB> <words>` — make a
 * sound of a chosen level in the room you stand in (species W3: the staged
 * sound an elf hears and a human does not). You are its source and are not
 * told; every other hearer it reaches hears it at or above its own
 * threshold. IO only; the logic judges the level and the words (over
 * {@link TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { GrammarApi } from '../../../../../../api/grammar';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from '../TestHarnessControllerBase';

export default class TestHarnessSoundController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const r = await TestHarnessApi.emitSound(
        `#${context.commandGiver.stuffId}`,
        Number(model.amount),
        model.value ?? '',
      );
      TestHarnessControllerBase.say(context, `${GrammarApi.cap(r.heard)} sounds in ${r.place} at ${r.db} dB.`);
    });
  }
}

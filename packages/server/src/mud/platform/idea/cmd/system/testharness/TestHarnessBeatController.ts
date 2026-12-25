/**
 * TestHarnessBeatController — `testharness beat <npc> <behavior>` — fire one
 * beat of an NPC's named behavior now (culture-language W9a): the staged
 * twin of waiting for a cadence beat, when a pool of lines cannot be waited
 * on. IO only; the logic names the entry and runs the beat (over
 * {@link TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessBeatController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const r = await TestHarnessApi.fireBehavior(
        TestHarnessControllerBase.bodyOf(model),
        model.value ?? '',
      );
      TestHarnessControllerBase.say(context, `${r.npc}: one beat of ${r.behavior}.`);
    });
  }
}

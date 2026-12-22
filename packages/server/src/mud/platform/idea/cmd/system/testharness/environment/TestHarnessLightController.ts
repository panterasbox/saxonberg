/**
 * TestHarnessLightController — `testharness light <band>` — pin the light
 * band of the place you stand in (species W5: lights out without finding
 * every lamp); `clear` releases it. IO only; the logic judges the band
 * (over {@link TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from '../TestHarnessControllerBase';

export default class TestHarnessLightController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const word = (model.value ?? '').trim();
      const r = await TestHarnessApi.pinLight(
        `#${context.commandGiver.stuffId}`,
        word === 'clear' ? null : word,
      );
      TestHarnessControllerBase.say(
        context,
        r.band === null ? `The light in ${r.place} is its own again.` : `The light in ${r.place} is held ${r.band}.`,
      );
    });
  }
}

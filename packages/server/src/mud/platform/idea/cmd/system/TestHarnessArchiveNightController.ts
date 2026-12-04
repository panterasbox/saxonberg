/**
 * TestHarnessArchiveNightController — `testharness archive-night` — run the
 * Record's night now (durable-record): the copy, then the reset in its
 * mode (over {@link TestHarnessControllerBase}). The staged twin of a real
 * 04:00; `archive` then reads what the night did.
 */

import type { CommandContext } from '../../../../api/command';
import { TestHarnessApi } from '../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessArchiveNightController extends TestHarnessControllerBase {
  async execute(_model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      await TestHarnessApi.stageArchiveNight();
      TestHarnessControllerBase.say(context, 'The night has run: the copy, then the reset in its mode. `archive` reads it.');
    });
  }
}

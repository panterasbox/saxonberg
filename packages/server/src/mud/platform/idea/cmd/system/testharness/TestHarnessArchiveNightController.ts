/**
 * TestHarnessArchiveNightController — `testharness archive-night
 * [days-ahead]` — run the archive's night now: one copy, as 04:00 makes it,
 * optionally dated days ahead (the soak drive's thirty nights, staged; over
 * {@link TestHarnessControllerBase}). `archive` then reads what it did.
 */

import type { CommandContext } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessArchiveNightController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const act = await TestHarnessApi.stageArchiveNight(model.op === undefined ? 0 : Number(model.op));
      TestHarnessControllerBase.say(
        context,
        act === null
          ? 'No copy: copies are not configured on this server.'
          : `The night has run: ${act.outcome === 'ok' ? 'a copy' : 'a FAILED copy'} (${act.detail}). \`archive\` reads it.`,
      );
    });
  }
}

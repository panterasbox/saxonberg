/**
 * TestHarnessSettingController — `testharness setting <key> <value>` — set a
 * setting directly, a dial the Compact's law sets included (`config` refuses
 * those: standing plan D3). A drive's way to stage a short window — an
 * absence, an estate's clock, a moderation hold — in a test world only;
 * over {@link TestHarnessControllerBase}. `config <key>` then reads it.
 * ⚠ A law projection (a pack install, an enactment) writes the law's value
 * back over it.
 */

import type { CommandContext } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessSettingController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const key = model.op ?? '';
      const value = model.value ?? '';
      const { before } = await TestHarnessApi.stageSetting(key, value);
      TestHarnessControllerBase.say(context, `Staged: ${key} = ${value} (was ${before === '' ? 'unset' : before}).`);
    });
  }
}

/**
 * TestHarnessCloseWeekController — `testharness close-week` — close the
 * standing week now, as Saturday 10:00 Pacific will: settle the pledges that
 * have become final and mint the merit awards pledged before now (standing
 * plan W3; over {@link TestHarnessControllerBase}). `standing pledges` then
 * reads the book.
 */

import type { CommandContext } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessCloseWeekController extends TestHarnessControllerBase {
  async execute(_model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const minted = await TestHarnessApi.stageCloseWeek();
      TestHarnessControllerBase.say(context, `The week is closed: ${minted} pledged award${minted === 1 ? '' : 's'} minted. \`standing pledges\` reads the book.`);
    });
  }
}

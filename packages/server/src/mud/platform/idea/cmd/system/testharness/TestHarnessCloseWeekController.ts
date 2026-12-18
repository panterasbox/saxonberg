/**
 * TestHarnessCloseWeekController — `testharness close-week` — close the
 * current standing week now, as Saturday 10:00 Pacific will: the open play
 * buckets are kept, final pledges settle, merit awards pledged before now
 * mint, each author's draw line and the week's `close` line are written
 * (standing plan D10, D11; over {@link TestHarnessControllerBase}). A week
 * closes once — a second close says so. `standing --ledger` and `standing
 * pledges` then read what it did.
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
      const done = await TestHarnessApi.stageCloseWeek();
      const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
      TestHarnessControllerBase.say(
        context,
        done.closed.length === 0
          ? 'The week is closed already: nothing was written.'
          : `The week of ${done.closed.join(', ')} is closed: ${plural(done.minted, 'pledged award', 'pledged awards')} minted, ${plural(done.drawn, 'draw line', 'draw lines')} written. \`standing --ledger\` reads it.`,
      );
    });
  }
}

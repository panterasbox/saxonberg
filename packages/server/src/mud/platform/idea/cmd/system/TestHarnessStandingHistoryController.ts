/**
 * TestHarnessStandingHistoryController — `testharness standing-history
 * <count>` — stage `count` past players with a week of participation,
 * renown and producer history (the db-performance drive's long-lived,
 * quiet world, step 2; over {@link TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../api/command';
import { TestHarnessApi } from '../../../../api/test-harness';
import { PlayerApi } from '../../../../api/player';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessStandingHistoryController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      // No count, or not a number: the logic refuses it in its own words
      // ("a count is a whole number from 1 to 5000"), which `staged`
      // carries back — the verb decides nothing (lint:reason-rows).
      // ⭐ `standing-history 1 <player>` stages one present person's history
      // (durable-record drive step 2) — resolved by name, as `vanish` is.
      const who = (model.value ?? '').trim();
      const person = who ? PlayerApi.findAvatarByName(who) : null;
      if (who && !person) throw new Error(`testharness standing-history: no player named '${who}' is here`);
      const r = await TestHarnessApi.stageStandingHistory(Number(model.op), person?.getIdentityPath() ?? undefined);
      TestHarnessControllerBase.say(
        context,
        person
          ? `${person.getFullName()} has standing history (${r.rows} rows appended).`
          : `${r.subjects} past players have standing history (${r.rows} rows appended).`,
      );
    });
  }
}

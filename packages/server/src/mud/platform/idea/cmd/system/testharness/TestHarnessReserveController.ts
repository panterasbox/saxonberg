/**
 * TestHarnessReserveController — `testharness pool <body> <key> <0–100>` — set one
 * of a body's reserves (mind W1: a hungry twin, a tolerant drinker, a caster
 * low on mana). IO only; the logic judges the body and
 * the level (over {@link TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessReserveController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const r = await TestHarnessApi.setReserve(
        TestHarnessControllerBase.bodyOf(model),
        model.condition ?? '',
        Number(model.amount ?? ''),
      );
      TestHarnessControllerBase.say(context, `${r.body}'s ${r.key} — ${r.pct}%.`);
    });
  }
}

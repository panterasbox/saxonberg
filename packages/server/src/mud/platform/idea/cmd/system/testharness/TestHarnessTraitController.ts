/**
 * TestHarnessTraitController — `testharness trait <body> <axis> <valence>` — seed a
 * trait lean as authored `claim` evidence (mind W6: a bold or shy twin, a lean
 * a story can then cross). IO only; the logic judges the body and
 * the level (over {@link TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessTraitController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const r = await TestHarnessApi.seedTrait(
        TestHarnessControllerBase.bodyOf(model),
        model.condition ?? '',
        Number(model.amount ?? ''),
      );
      TestHarnessControllerBase.say(context, `${r.body} leans ${r.axis} ${r.valence} (${r.band}).`);
    });
  }
}

/**
 * TestHarnessCompetenceController — `testharness competence <body>
 * <discipline> <band>` — stage a body's band in one Discipline as deeds:
 * the run of exercises that band asks, recorded through the exercise door
 * and appended to what the body has (species W5: the staged natural
 * historian who names a lambret untold; only a dossier writes `claim`
 * rows). IO only; the logic judges the body, the Discipline and the band
 * (over {@link TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from './TestHarnessControllerBase';

export default class TestHarnessCompetenceController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const r = await TestHarnessApi.stageCompetence(
        TestHarnessControllerBase.bodyOf(model),
        model.condition ?? '',
        model.value ?? '',
      );
      TestHarnessControllerBase.say(context, `${r.body}: ${r.discipline} staged to ${r.band}.`);
    });
  }
}

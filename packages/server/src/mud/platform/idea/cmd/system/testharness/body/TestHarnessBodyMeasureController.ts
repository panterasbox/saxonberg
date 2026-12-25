/**
 * TestHarnessBodyMeasureController — `testharness body-measure <body>
 * [<stature> <foot>]` — read a body's own height, foot and mass, or state
 * its size (metres). IO only; the logic writes and re-seeds the mass (over
 * {@link TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from '../TestHarnessControllerBase';

interface MeasureModel extends TestHarnessModel {
  stature?: string;
  foot?: string;
}

export default class TestHarnessBodyMeasureController extends TestHarnessControllerBase {
  async execute(model: MeasureModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const r = await TestHarnessApi.measureBody(
        TestHarnessControllerBase.bodyOf(model),
        model.stature ? Number(model.stature) : null,
        model.foot ? Number(model.foot) : null,
      );
      TestHarnessControllerBase.say(context, `Size of ${r.body}: ${JSON.stringify(r)}`);
    });
  }
}

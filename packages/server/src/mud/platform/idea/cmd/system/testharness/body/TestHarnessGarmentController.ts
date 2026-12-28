/**
 * TestHarnessGarmentController — `testharness garment <row> <size>` — a
 * garment cut to a size of your own people, in your hands (over
 * {@link TestHarnessControllerBase}). IO only.
 */

import type { CommandContext } from '../../../../../../api/command';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from '../TestHarnessControllerBase';

interface GarmentModel extends TestHarnessModel {
  row: string;
  size: string;
}

export default class TestHarnessGarmentController extends TestHarnessControllerBase {
  async execute(model: GarmentModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const r = await TestHarnessApi.garmentInSize(`#${context.commandGiver.stuffId}`, model.row, String(model.size));
      TestHarnessControllerBase.say(context, `Made ${r.garment}: ${JSON.stringify(r)}`);
    });
  }
}

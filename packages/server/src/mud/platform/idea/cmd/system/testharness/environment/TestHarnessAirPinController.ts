/**
 * TestHarnessAirPinController — `testharness air-pin <K> [--at <place>]` — hold the Locality's outdoor air at a temperature (cast-in-winter W0, over {@link
 * TestHarnessControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import {
  TestHarnessControllerBase,
  type TestHarnessModel,
} from '../TestHarnessControllerBase';

export default class TestHarnessAirPinController extends TestHarnessControllerBase {
  async execute(model: TestHarnessModel, context: CommandContext): Promise<void> {
    return this.staged(context, async () => {
      const where = TestHarnessControllerBase.scopeOf(model, context.commandGiver);
      if (where === null) return this.noLocality(context);
      // ⭐ A bare subcommand READS (the harness's convention): the pin now.
      if (!model.value) {
        const r = await TestHarnessApi.weatherPinAt(where);
        TestHarnessControllerBase.say(
          context,
          r.pin?.airK !== undefined ? `The air over ${r.locality} is held at ${r.pin.airK} K.` : `The air over ${r.locality} follows its climate.`,
        );
        return;
      }
      const k = Number(model.value);
      const r = await TestHarnessApi.pinAir(where, k);
      TestHarnessControllerBase.say(
        context,
        `The air over ${r.locality} is held at ${k} K (${r.pin?.type ?? 'clear'}) until \`testharness air-unpin\`.`,
      );
    });
  }
}

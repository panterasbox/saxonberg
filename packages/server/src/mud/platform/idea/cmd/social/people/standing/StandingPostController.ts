/**
 * StandingPostController — `standing post fund`: the chamber's office posts its drafted terms as a new version, in effect from now — the switch. Prints {@link StandingApi.post}'s answer.
 */

import type { CommandContext } from '../../../../../../api/command';
import { StandingApi } from '../../../../../../api/standing';
import { StandingActControllerBase, type StandingActModel } from './StandingActControllerBase';

export default class StandingPostController extends StandingActControllerBase {
  async execute(model: StandingActModel, context: CommandContext): Promise<void> {
    this.answer(context, await StandingApi.post(model.chamber ?? ''));
  }
}

/**
 * CapitalPostController — `capital post`: the Receiver-General posts the
 * drafted terms as a new version, in effect from now — the switch. Prints
 * {@link StandingApi.post}'s answer.
 */

import type { CommandContext } from '../../../../../api/command';
import { StandingApi } from '../../../../../api/standing';
import { CapitalControllerBase, type CapitalModel } from './CapitalControllerBase';

export default class CapitalPostController extends CapitalControllerBase {
  async execute(_model: CapitalModel, context: CommandContext): Promise<void> {
    this.answer(context, await StandingApi.post());
  }
}

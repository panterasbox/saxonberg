/**
 * CapitalPostController — `capital post`: the Receiver-General posts the
 * drafted terms as a new version, in effect from now — the switch. Prints
 * {@link CapitalApi.post}'s answer.
 */

import type { CommandContext } from '../../../../../api/command';
import { CapitalApi } from '../../../../../api/capital';
import { CapitalControllerBase, type CapitalModel } from './CapitalControllerBase';

export default class CapitalPostController extends CapitalControllerBase {
  async execute(_model: CapitalModel, context: CommandContext): Promise<void> {
    this.answer(context, await CapitalApi.post(context.commandGiver));
  }
}

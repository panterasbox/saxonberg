/**
 * CapitalLinesController — `capital lines <who>`: the Receiver-General
 * lists one holder's capital lines with their ids and the total, so a
 * reversal can name its line. Prints {@link CapitalApi.lines}'s answer.
 */

import type { CommandContext } from '../../../../../api/command';
import { CapitalApi } from '../../../../../api/capital';
import { CapitalControllerBase, type CapitalModel } from './CapitalControllerBase';

export default class CapitalLinesController extends CapitalControllerBase {
  async execute(model: CapitalModel, context: CommandContext): Promise<void> {
    this.answer(context, await CapitalApi.lines(model.who ?? ''));
  }
}

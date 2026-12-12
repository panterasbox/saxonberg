/**
 * ElectionAttestController — `election attest <house>`: the Clerk of the
 * Courts attests the house's election, after its winner is seated (E3).
 *
 * Input and output only (P5): one `FloorApi` call, its answer worded by its
 * row either way. Who may — the seated Clerk alone — is the legislature's.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { FloorApi } from '../../../../../api/floor';
import { CommandController } from '../../../../../lib/command/CommandController';

interface Model extends CommandModel {
  house?: string;
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class ElectionAttestController extends CommandController<Model> {
  async execute(model: Model, context: CommandContext): Promise<void> {
    const answer = await FloorApi.attest([model.house ?? ''], model.in);
    if (!answer.ok) return this.refuse(context, answer);
    return this.sayRows(context, [answer]);
  }
}

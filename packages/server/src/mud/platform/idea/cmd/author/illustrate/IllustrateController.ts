/**
 * IllustrateController — `illustrate <thing>` and `illustrate --set <path>`
 * (images plan § The command layer): a subject's label, or every subject
 * under a path captioned. Anyone may read either. The thing is named the
 * way every verb names one, or by its path; the label and the set are
 * `IllustrationApi`'s, laid out there — nothing here decides. The terminal
 * prints the lines; the card (`illustration`, `illustration-set` — D14)
 * carries the same answer as its payload.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import type { MqlOneResult } from '../../../../../api/mql';
import { IllustrationApi } from '../../../../../api/illustration';
import { CardApi } from '../../../../../api/card';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';

interface IllustrateModel extends CommandModel {
  thing?: MqlOneResult;
  set?: string;
}

export default class IllustrateController extends CommandController<IllustrateModel> {
  async execute(model: IllustrateModel, context: CommandContext): Promise<void> {
    if (model.set) {
      const set = await IllustrationApi.setUnder(model.set);
      const prose = this.say(context, set.lines);
      CardApi.open(context, 'illustration-set', {
        key: `illustrate --set ${set.path}`,
        title: `the set: ${set.path}`,
        prose,
        payload: { kind: 'illustrationSet', set },
      });
      return;
    }
    const label = await IllustrationApi.labelOf(model.thing?.stuff?.getIdentityPath() ?? model.thing?.raw ?? '');
    const prose = this.say(context, label.lines);
    CardApi.open(context, 'illustration', {
      key: `illustrate ${label.subject}`,
      title: label.title,
      prose,
      payload: { kind: 'illustration', label },
    });
  }

  /** The lines to the terminal, as one message; the same words are the card's prose. */
  private say(context: CommandContext, lines: readonly string[]): Mml {
    const body = lines.slice(1).reduce((all, line) => Mml.compose`${all}\n${Mml.text(line)}`, Mml.text(lines[0] ?? ''));
    MessageApi.scene(context.commandGiver).topic('shell.result').toSelf(body).send();
    return body;
  }
}

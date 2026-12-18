/**
 * StandingController — `standing`: the account's three chambers, each its
 * band and its units (Play · Make · Fund), Play's parts, and the character
 * they are shown on; `standing --ledger [--chamber]` and `--held`, the
 * account's own lines. The entry to the ledger's acts (its subcommands,
 * `standing/`).
 *
 * ⭐ One ledger for three chambers (standing plan W1): every chamber is the
 * account's, shown on its Compact character. On any other body `standing`
 * says only which character that is. The figures and the parts are the
 * standing logic's (`StandingApi.readout`, through the same host seam as
 * `score` and the shelf); this lays them out in columns and words each line
 * by its row. Self-only — it reads whoever is acting.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { StandingApi } from '../../../../../api/standing';
import { CommandApi } from '../../../../../api/command';
import { Refusal } from '../../../../../lib/errors';

/** Identity-family self readout — reuse, don't invent a topic. */
const TOPIC = 'act.deed';

/** The rows that word `standing`'s lines. */
const PLAY_LINE = 'standing-play';
const CHAMBER_LINE = 'standing-chamber';
const SHOWN_ON = 'standing-shown-on';
const UNRESOLVED = 'standing-unresolved';

/** `standing --ledger [--chamber <c>]` / `--held` (capital-faucet W3; one ledger, W1). */
type StandingModel = CommandModel & { ledger?: boolean; held?: boolean; chamber?: string };

export default class StandingController extends CommandController<StandingModel> {
  async execute(model: StandingModel, context: CommandContext): Promise<void> {
    const actor = context.commandGiver;
    if (model.ledger || model.held) {
      const answer = await StandingApi.ledger(model.held ? 'held' : 'ledger', model.chamber);
      if (!answer.ok) return this.refuse(context, new Refusal(answer.reason, answer.facts));
      MessageApi.scene(actor).topic(TOPIC).toSelf(Mml.fromMarkup(answer.lines.map((l) => Mml.escape(l)).join('\n'))).send();
      return;
    }
    const readout = await StandingApi.readout();
    const lines: Mml[] = [];
    if (readout.at === 'unresolved') {
      lines.push(await this.lineOf(UNRESOLVED, {}));
    } else if (readout.at === 'compact-character') {
      lines.push(await this.lineOf(SHOWN_ON, { name: readout.shownOn }));
    } else {
      for (const c of readout.chambers) {
        lines.push(
          c.chamber === 'play'
            ? await this.lineOf(PLAY_LINE, { figures: c.figures, ...readout.play })
            : await this.lineOf(CHAMBER_LINE, { figures: c.figures }),
        );
      }
      lines.push(await this.lineOf(SHOWN_ON, { name: readout.shownOn }));
    }
    const body = lines.slice(1).reduce((all, line) => Mml.compose`${all}\n${line}`, lines[0] ?? Mml.text(''));
    MessageApi.scene(actor).topic(TOPIC).toSelf(body).send();
  }

  /** A row's line — a row that will not word is a defect (P3). */
  private async lineOf(reason: string, facts: Record<string, string | number>): Promise<Mml> {
    const worded = await CommandApi.wordReason(reason, facts);
    if (worded === null) throw new Error(`StandingController: the row '${reason}' did not word`);
    return worded.line;
  }
}

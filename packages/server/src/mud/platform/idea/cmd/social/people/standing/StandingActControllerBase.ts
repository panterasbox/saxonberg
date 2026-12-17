/**
 * StandingActControllerBase — what `standing`'s ledger subcommands share
 * (one standing, the owner 2026-12-11): one controller per subcommand, each
 * calling one `StandingApi` static and laying out the lines it answers, or
 * passing its refusal to the reason row.
 *
 *   - `standing terms [make|fund|play]` — a chamber's terms (`StandingTermsController`);
 *   - `standing post|withdraw fund` — the switch, by the chamber's office;
 *   - `standing award make <who> <units> <reason…>` — an office's merit award;
 *   - `standing lines <who>` / `standing reverse …` — the keeping office's
 *     reading and filing;
 *   - `standing pledges [<body>]` — the pledge book, anyone's to read.
 *
 * Who may is the standing logic's decision (it asks the office that keeps the
 * chamber); these only print. See docs/subsystems/standing-ledger.md.
 */

import { CommandController } from '../../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import type { StandingAnswer } from '../../../../../../api/standing';
import { MessageApi } from '../../../../../../api/message';
import { Mml } from '../../../../../../api/mml';
import { Refusal } from '../../../../../../lib/errors';

const TOPIC = 'shell.result';

export type StandingActModel = CommandModel & {
  /** The chamber a subcommand names (`terms make`, `award make …`). */
  which?: string;
  /** `--chamber` (`standing lines <who> --chamber make`). */
  chamber?: string;
  line?: string;
  reference?: string;
  reason?: string;
  who?: string;
  units?: string;
  /** `standing pledges <body>` — one body's row of the pledge book. */
  body?: string;
};

export abstract class StandingActControllerBase extends CommandController<StandingActModel> {
  /** Lines as one reply to the giver. */
  protected sendLines(context: CommandContext, lines: readonly string[]): void {
    const body = lines.slice(1).reduce((all, line) => Mml.compose`${all}\n${Mml.text(line)}`, Mml.text(lines[0] ?? ''));
    MessageApi.scene(context.commandGiver).topic(TOPIC).toSelf(body).send();
  }

  /** An act's answer: its lines, or its refusal worded by its row. */
  protected answer(context: CommandContext, answer: StandingAnswer): void {
    if (!answer.ok) return this.refuse(context, new Refusal(answer.reason, answer.facts));
    this.sendLines(context, answer.lines);
  }
}

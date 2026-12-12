/**
 * StandingController — the self-view over a character's influence standing
 * across all three chambers, and the entry to the standing ledger's acts
 * (its subcommands, `standing/`).
 *
 * A single-token, zero-arg, self-only, read-only verb over the three
 * influence stocks — **play** (consumer), **make** (labor) and **fund**
 * (capital — the real-dollar support the capital ledger records, shown as
 * its band and its alpha units). ⭐ With the play and labor faucets off at
 * go-live (floor G15, D28) Play says *the grant only* in its row's words;
 * Make says *none yet* (its row) while the account's labor is zero, and its
 * band once an office's merit award has given it some (floor D109). The presence/regard
 * line is gone (owner, 2026-12-11, floor D55): with no played buckets
 * written it only ever said "You have not yet shown up." Never a raw
 * scalar but Fund's units (register D6: the precise number is reserved
 * for the ballot).
 *
 * Keyed on the giver's identity path — the person, the same id every
 * ledger banks under.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { CompactApi } from '../../../../../api/compact';
import { StandingApi } from '../../../../../api/standing';
import { CommandApi } from '../../../../../api/command';

/** Identity-family self readout — reuse, don't invent a topic. */
const TOPIC = 'act.deed';

/** The rows that word the Play and Make lines (floor G15). */
const PLAY_LINE = 'standing-play-grant';
const MAKE_LINE = 'standing-make-none';

/** `standing --ledger` / `--held` (capital-faucet W3). */
type StandingModel = CommandModel & { ledger?: boolean; held?: boolean };

export default class StandingController extends CommandController<StandingModel> {
  async execute(model: StandingModel, context: CommandContext): Promise<void> {
    const actor = context.commandGiver;
    // ⭐ The capital ledger's two views (capital-faucet W3): the logic words
    // them; this prints. Self-only — it reads whoever is acting.
    if (model.ledger || model.held) {
      const lines = await StandingApi.ledger(model.held ? 'held' : 'ledger');
      MessageApi.scene(actor).topic(TOPIC).toSelf(Mml.fromMarkup(lines.map((l) => Mml.escape(l)).join('\n'))).send();
      return;
    }
    // ⭐ Play is worded by its row (floor G15): with the faucets off, the
    // grant is play's only source.
    const playLine = await this.lineOf(PLAY_LINE);
    // ⚠ Where Make and Fund are shown is the shared host seam's answer, so
    // this verb, the `score` digest and the live dashboard field cannot
    // report different standings — they run the same roll-up.
    //
    // ⭐ `unresolved` = the account could not be resolved. The verb says
    // so in the machine voice rather than printing the per-character
    // band under an account-level label.
    const makeStanding = StandingApi.standingForHost(actor, 'labor');
    // Capital (fund): the same host seam — the Capital House count reads
    // the same figure (capital-faucet D18).
    const fundStanding = StandingApi.standingForHost(actor, 'capital');

    // ⭐ Make and Fund are the ACCOUNT's, shown on its Compact character
    // only (front-page-sources D13); on any other body, say where.
    const accountLines: string[] =
      makeStanding.at === 'here'
        ? [
            // ⭐ Make's row while the account has no labor; its band once a
            // merit award (a ledger line, the only labor source) gives it
            // some (floor D109).
            makeStanding.standing.isNone()
              ? (await this.lineOf(MAKE_LINE)).toString()
              : Mml.escape(`Make (creation): ${makeStanding.standing.band.name}.`),
            ...(fundStanding.at === 'here'
              ? [Mml.escape(StandingApi.fundLine(fundStanding.standing.scalar, fundStanding.standing.band.name))]
              : []),
          ]
        : makeStanding.at === 'compact-character'
          ? [
              Mml.escape(`Make and Fund are your account's — they are shown on ${
                (await CompactApi.compactCharacterOf(actor))?.name ??
                'your Compact character'
              }, your Compact character.`),
            ]
          : [
              Mml.escape('Make (creation): not measurable — Make is account-level and this body is not attached to an account.'),
              Mml.escape('Fund (capital): not measurable — Fund is account-level and this body is not attached to an account.'),
            ];

    const blocks: string[] = [
      Mml.strong('Your standing').toString(),
      playLine.toString(),
      ...accountLines,
    ];

    const body = Mml.fromMarkup(blocks.join('\n\n'));
    MessageApi.scene(actor).topic(TOPIC).toSelf(body).send();
  }

  /** A row's line — a row that will not word is a defect (P3). */
  private async lineOf(reason: string): Promise<Mml> {
    const worded = await CommandApi.wordReason(reason, {});
    if (worded === null) throw new Error(`StandingController: the row '${reason}' did not word`);
    return worded.line;
  }
}

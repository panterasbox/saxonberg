/**
 * StandingController — the self-view over a character's influence standing
 * across all three stocks.
 *
 * A single-token, zero-arg, self-only, read-only verb over the three
 * influence stocks — **play** (consumer), **make** (producer) and **fund**
 * (capital). ⭐ With the faucets off at go-live (floor G15, D28) the Play and
 * Make lines say where each stands — *the grant only*, *none yet* — in
 * their rows' words, and the two inputs to play (participation + regard)
 * are still described qualitatively. Never a raw scalar (register D6: the
 * precise number is reserved for the ballot).
 *
 * Keyed on the giver's identity path — the person, the same id every faucet
 * banks under, so reads and the projection combine on one key. Falls back
 * to the `stuffId` for an actor with no identity.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { ConsumerApi } from '../../../../../api/consumer';
import { RenownApi } from '../../../../../api/renown';
import { CompactApi } from '../../../../../api/compact';
import { InfluenceApi } from '../../../../../api/influence';
import { CommandApi } from '../../../../../api/command';

/** Identity-family self readout — reuse, don't invent a topic. */
const TOPIC = 'act.deed';

/** The rows that word the Play and Make lines (floor G15). */
const PLAY_LINE = 'standing-play-grant';
const MAKE_LINE = 'standing-make-none';

export default class StandingController extends CommandController<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const actor = context.commandGiver;
    // Read under the durable templatePath the faucets re-key storage to
    // (Phase 0) — the live stuffId is re-minted on re-clone. Falls back to
    // the stuffId for an un-templated actor (e.g. a guest), matching the
    // faucet's own fallback so the key always agrees.
    const subjectId = actor.getIdentityPath() ?? actor.stuffId;

    // ⭐ Play and Make are worded by their rows (floor G15): with the
    // faucets off, the grant is play's only source and labor has none.
    const playLine = await this.lineOf(PLAY_LINE);
    const makeLine = await this.lineOf(MAKE_LINE);
    // ⚠ Where Make is shown is still the shared host seam's answer, so this verb, the
    // `profile` digest and the live dashboard field cannot report
    // different make standings — they run the same roll-up.
    //
    // ⭐ `unresolved` = the account could not be resolved. The verb says
    // so in the machine voice rather than printing the per-character
    // band under an account-level label. "Commands refuse honestly" is
    // the same convention the hatched surfaces follow.
    const makeStanding = InfluenceApi.standingForHost(actor, 'producer');
    // Capital (fund) is intake-gated — a defined zero until Twitch capital
    // lands; shown as not-yet-earnable rather than a misleading 'dormant'.

    // The two inputs to the play (consumer) band, described in words so
    // there is no precise number to grind.
    const participation = ConsumerApi.participationOf(subjectId);
    const renown = RenownApi.renownOf(subjectId);
    const presence =
      participation <= 0
        ? 'You have not yet shown up.'
        : 'You show up and take part.';
    const regard =
      renown > 0
        ? 'The Compact regards you well.'
        : renown < 0
          ? 'The Compact regards you poorly.'
          : 'The Compact has yet to form a view of you.';

    // ⭐ Make and Fund are the ACCOUNT's, shown on its Compact character
    // only (front-page-sources D13); on any other body, say where.
    const accountLines: string[] =
      makeStanding.at === 'here'
        ? [makeLine.toString(), Mml.escape('Fund (capital): not yet earnable.')]
        : makeStanding.at === 'compact-character'
          ? [
              Mml.escape(`Make and Fund are your account's — they are shown on ${
                (await CompactApi.compactCharacterOf(actor))?.name ??
                'your Compact character'
              }, your Compact character.`),
            ]
          : [
              Mml.escape('Make (creation): not measurable — Make is account-level and this body is not attached to an account.'),
              Mml.escape('Fund (capital): not yet earnable.'),
            ];

    const blocks: string[] = [
      Mml.strong('Your standing').toString(),
      playLine.toString(),
      Mml.escape(`${presence} ${regard}`),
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

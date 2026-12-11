/**
 * StandingController — the self-view over a character's influence standing
 * across all three chambers, and the entry to the standing ledger's acts
 * (its subcommands, `standing/`).
 *
 * A single-token, zero-arg, self-only, read-only verb. It reads the three
 * influence stocks — **play** (consumer = `engagement × renown`), **make**
 * (labor = attributed engagement on released content, plus merit awards), and **fund**
 * (capital — the real-dollar support the capital ledger records, shown as
 * its band and its alpha units) — and renders each as a band,
 * with the two inputs to the play band (participation + regard) described
 * qualitatively. It emits **bands** — Fund adds its alpha units, as the
 * capital terms print them — never other raw scalars (register D6:
 * standing is shown qualitatively; the precise number is reserved for the
 * eventual ballot). The three stocks are three dimensions of every member,
 * each earned independently.
 *
 * Keyed on the giver's identity path — the person, the same id every faucet
 * banks under, so reads and the projection combine on one key. Falls back
 * to the `stuffId` for an actor with no identity.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { StandingApi } from '../../../../../api/standing';
import { RenownApi } from '../../../../../api/renown';
import { CompactApi } from '../../../../../api/compact';

/** Identity-family self readout — reuse, don't invent a topic. */
const TOPIC = 'act.deed';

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
    // Read under the durable templatePath the faucets re-key storage to
    // (Phase 0) — the live stuffId is re-minted on re-clone. Falls back to
    // the stuffId for an un-templated actor (e.g. a guest), matching the
    // faucet's own fallback so the key always agrees.
    const subjectId = actor.getIdentityPath() ?? actor.stuffId;

    // The three influence stocks — make / fund / play — are three
    // dimensions of every member, each earned and shown independently.
    // Bands throughout, never raw scalars (register D6: standing is shown
    // qualitatively; the precise number is reserved for the eventual ballot).
    const playBand = StandingApi.bandOf(subjectId, 'consumer');
    // ⚠ Through the shared host seam, not `bandOf`, so this verb, the
    // `profile` digest and the live dashboard field cannot report
    // different make standings — they run the same roll-up.
    //
    // ⭐ `unresolved` = the account could not be resolved. The verb says
    // so in the machine voice rather than printing the per-character
    // band under an account-level label. "Commands refuse honestly" is
    // the same convention the hatched surfaces follow.
    const makeStanding = StandingApi.standingForHost(actor, 'labor');
    // Capital (fund): the same host seam — the Capital House count reads
    // the same figure (capital-faucet D18).
    const fundStanding = StandingApi.standingForHost(actor, 'capital');

    // The two inputs to the play (consumer) band, described in words so
    // there is no precise number to grind.
    const participation = StandingApi.participationOf(subjectId);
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
        ? [
            `Make (creation): ${makeStanding.standing.band.name}.`,
            ...(fundStanding.at === 'here' ? [StandingApi.fundLine(fundStanding.standing.scalar, fundStanding.standing.band.name)] : []),
          ]
        : makeStanding.at === 'compact-character'
          ? [
              `Make and Fund are your account's — they are shown on ${
                (await CompactApi.compactCharacterOf(actor))?.name ??
                'your Compact character'
              }, your Compact character.`,
            ]
          : [
              'Make (creation): not measurable — Make is account-level and this body is not attached to an account.',
              'Fund (capital): not measurable — Fund is account-level and this body is not attached to an account.',
            ];

    const blocks: string[] = [
      Mml.strong('Your standing').toString(),
      Mml.escape(`Play (engagement): ${playBand.name}.`),
      Mml.escape(`${presence} ${regard}`),
      ...accountLines.map((line) => Mml.escape(line)),
    ];

    const body = Mml.fromMarkup(blocks.join('\n\n'));
    MessageApi.scene(actor).topic(TOPIC).toSelf(body).send();
  }
}

/**
 * ChronicleController — the read over a chronicle, and over an
 * institution's record.
 *
 * Three readings behind one verb, because they answer one question —
 * *what does the world remember about you* — and the answer's shape
 * follows the subject rather than the command:
 *
 *   1. **no subject** — your own chronicle: bio, then prologue, then
 *      deeds, in a fixed order and never interleaved;
 *   2. **a person in reach** — theirs, if they show it (below);
 *   3. ⭐ **a body of people** — its accountability record: what it has
 *      lost, and what it is blamed for.
 *
 * ## ⚠⚠ Why the target had to be added at all
 *
 * The verb was zero-arg and self-only, and so is `competence`. Meanwhile
 * the permission model already says an NPC's history is a fact about the
 * world that any viewer may learn. **The gate was open and there was no
 * door**: nobody could ask what Dave is good at or what the collier has
 * been through, so a build that seeds authored history would have
 * shipped unreachable — the `feel`/`taste` shape exactly, a capability
 * that ships and has never run.
 *
 * ## Who may read it is the subject's
 *
 * Another **player's** history answers by their `privacy.history`
 * (private by default), inside the read — so `eval` and a pack get the
 * same answer as this verb (privacy-holes D8). An authored character's is
 * a fact about the world. `getPlayerId()` is the discriminator.
 *
 * ## ⭐ Why an institution's record lives here
 *
 * Blame is derived and **nothing player-facing showed it**, so *"the
 * watch counts its losses"* was a claim nobody in the game could check.
 * Rather than minting a verb for it, the reading rides the one that
 * already means *read the record of X* — the subject decides which
 * record, exactly as it decides which shape.
 *
 * ## ⭐ Where a book tells it
 *
 * A deed the reader's own books tell the story of points to the place, one
 * they can click. The books asked are the READER's, whoever's chronicle it is:
 * the subject's are never asked, and nothing is written on the line.
 *
 * Trust boundary: claim `text` is author-trusted (from `char-gen.yaml`),
 * deed `text` was rendered by `ProseApi` at mint (raw strings escaped) —
 * both are MML-safe, so each entry's `text` re-wraps via
 * `Mml.fromMarkup`. The Persona `bio` is player-editable free text, so it
 * is escaped (`Mml.escape`) before composition.
 */

import { CallSecurity } from '../../../../lib/security/decorators';
import { SecurityPolicies } from '../../../../lib/security/SecurityPolicies';
import { RecordControllerBase } from './RecordControllerBase';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { MixinApi } from '../../../../api/mixin';
import { Mml } from '../../../../api/mml';
import { AccountabilityApi } from '../../../../api/accountability';
import { StuffApi } from '../../../../api/stuff';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { AetherHosted } from '../../../../lib/augmentation/AetherHosted';
import type ChronicleEntry from '../../../../lib/chronicle/ChronicleEntry';
import BooksApp from '../../BooksApp';

/** Identity-family self readout — reuse, don't invent a topic. */
const TOPIC = 'act.deed';

/** What the matcher tags a deed it told with, before the key of the ending that closed. */
const TROPE_TAG = 'trope:';

interface ChronicleModel extends CommandModel {
  subject?: string;
}

export default class ChronicleController extends RecordControllerBase<ChronicleModel> {
  async execute(model: ChronicleModel, context: CommandContext): Promise<void> {
    const actor = context.commandGiver;
    const asked = (model.subject ?? '').trim();

    if (!asked) {
      await this.renderChronicle(actor, actor, context);
      return;
    }

    // ⭐ One resolution, shared with `competence` — see
    // `RecordControllerBase`. It is not "whatever MQL returns first":
    // the live drive found `chronicle the watch` answering with *a
    // watchful sentry* because MQL matches a prefix.
    const subject = this.resolveSubject(asked, context);
    if (!subject) {
      this.say(
        context,
        `Nobody here goes by "${asked}", and no body of people either.`,
        'chronicle-no-subject',
      );
      return;
    }
    if (subject.kind === 'body') {
      await this.renderInstitution(subject.stuff, actor, context);
      return;
    }
    await this.renderChronicle(subject.stuff, actor, context);
  }

  private say(context: CommandContext, message: string, reason: string): void {
    this.fail(context, message, reason, TOPIC);
  }

  @CallSecurity(SecurityPolicies.SelfOnly)
  private async renderChronicle(
    subject: Stuff,
    actor: Stuff,
    context: CommandContext,
  ): Promise<void> {
    if (!MixinApi.isPersona(subject)) {
      this.say(
        context,
        `${subject.getPresentation()} keeps no chronicle.`,
        'chronicle-no-persona',
      );
      return;
    }
    // ⭐ Who may read it is the chronicle's: a player's by their
    // `privacy.history`, asked inside the read (privacy-holes D8). A refusal
    // escapes as the read's own `history-kept-private` and is told by its
    // row. Partitioned and ordered there.
    const record = await subject.chronicleRecord();
    const { bio, claims, deeds, self: isSelf } = record.facts;

    const blocks: string[] = [];
    if (!isSelf) {
      blocks.push(Mml.strong(subject.getPresentation()).toString());
    }
    if (bio) blocks.push(Mml.escape(bio));

    if (claims.length) {
      blocks.push(Mml.strong('Prologue').toString());
      blocks.push(
        // ⚠ `Mml.li` per entry. `unorderedList` wraps a sequence of `<li>`
        // items — handed bare bodies it emits one run-together blob, which
        // nobody noticed while a prologue was a single line and which the
        // live drive made obvious the moment a character had three.
        Mml.unorderedList(
          claims.map((c) => Mml.li(Mml.fromMarkup(c.text))),
        ).toString()
      );
    }

    if (deeds.length) {
      blocks.push(Mml.strong('Deeds').toString());
      blocks.push(
        Mml.unorderedList(
          await this.deedLines(deeds, actor),
        ).toString()
      );
    }

    // Empty state: bio still renders (above); add a beginning line. ⭐ An
    // Extra lands here and should read as a role rather than as an empty
    // person — asking for a history it cannot have says so plainly.
    if (!claims.length && !deeds.length) {
      blocks.push(
        Mml.escape(
          isSelf
            ? 'Your chronicle is just beginning.'
            : `Nothing is written down about ${subject.getPresentation()}.`,
        ),
      );
    }

    const rendered = Mml.fromMarkup(blocks.join('\n\n'));
    MessageApi.scene(actor).topic(TOPIC).toSelf(rendered).send();
  }

  /** Each deed, and after it where the reader's own books tell it. ⛔ For this verb alone: it says what they keep. */
  @CallSecurity(SecurityPolicies.SelfOnly)
  private async deedLines(deeds: readonly ChronicleEntry[], reader: Stuff): Promise<Mml[]> {
    const endingsOf = (deed: ChronicleEntry): string[] => deed.tags.filter((t) => t.startsWith(TROPE_TAG)).map((t) => t.slice(TROPE_TAG.length));
    const books = MixinApi.isHasLine(reader)
      ? reader.getHostedApp((app): app is Stuff & AetherHosted & BooksApp => app instanceof BooksApp)
      : null;
    const told = await books?.referencesTo(new Set(deeds.flatMap(endingsOf)));
    return deeds.map((deed) => {
      const places = endingsOf(deed).flatMap((key) => told?.get(key) ?? []);
      const links = places.map(({ label, open }) => Mml.link(`mudcmd:${encodeURIComponent(open)}`, Mml.strong(label)).toString());
      return Mml.li(Mml.fromMarkup([deed.text, ...links].join(' · ')));
    });
  }

  /**
   * ⭐⭐ **Losses are not crime-gated; blame is.** A lawful duel that kills
   * a guard is no crime against the watch, and it is still a guard the
   * watch lost. That asymmetry is what gives a casualty list its teeth —
   * gate it on crime and a body could only ever count its murdered.
   */
  private async renderInstitution(
    body: Stuff,
    actor: Stuff,
    context: CommandContext,
  ): Promise<void> {
    const path = body.getTemplatePath() ?? '';
    const name = this.labelOf(body);
    void context;
    const record = await AccountabilityApi.institutionRecordFor(path);

    /**
     * ⚠ **A durable id is a PATH, and a player must never read one.** The
     * live drive printed "/world/newbie-wilds/agent/sentry — to
     * /platform/agent/Avatar/7tbTQQ…", which is a filesystem, not a
     * casualty list. Resolve it to whoever is standing (the registry
     * indexes on identity, so this is the same key), and fall back to the
     * path's leaf when they are gone — a body that died IS gone, and its
     * post is still the honest name for it.
     */
    const nameOf = (id: string): string => {
      if (!id) return 'nobody';
      const live = StuffApi.findByIdentityPath(id)[0];
      if (live) return live.getPresentation();
      const leaf = id.split('/').filter(Boolean).pop() ?? id;
      return leaf.replace(/[-_]/g, ' ');
    };

    const blocks: string[] = [Mml.strong(name).toString()];
    if (record.losses.length) {
      blocks.push(
        Mml.escape(
          `Lost: ${record.losses.length} ` +
            `${record.losses.length === 1 ? 'person' : 'people'}.`,
        ),
      );
      blocks.push(
        Mml.unorderedList(
          record.losses.map((r) =>
            Mml.li(
              Mml.compose`${
                r.killer
                  ? `${nameOf(r.victim)} — to ${nameOf(r.killer)}.`
                  : `${nameOf(r.victim)} — to nobody in particular.`
              }`,
            ),
          ),
        ).toString(),
      );
    }
    if (record.blamed.length) {
      blocks.push(
        Mml.escape(`Answers for ${record.blamed.length} wrong(s):`),
      );
      blocks.push(
        Mml.unorderedList(
          record.blamed.map((r) =>
            Mml.li(
              Mml.compose`${`${nameOf(r.victim)} — by ${r.killer ? nameOf(r.killer) : 'one of theirs'}.`}`,
            ),
          ),
        ).toString(),
      );
    }
    if (!record.losses.length && !record.blamed.length) {
      blocks.push(
        Mml.escape(`${name} has lost nobody and answers for nothing.`),
      );
    }
    MessageApi.scene(actor)
      .topic(TOPIC)
      .toSelf(Mml.fromMarkup(blocks.join('\n\n')))
      .send();
  }
}

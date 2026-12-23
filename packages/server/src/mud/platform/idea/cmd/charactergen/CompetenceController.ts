/**
 * CompetenceController — the bands-only view over a character's
 * competence, their own or somebody else's.
 *
 * Reads the derived per-Discipline bands and renders them as **bands,
 * never a number** — the honesty firewall. Disciplines with no evidence
 * are absent (the floor is implicit).
 *
 * ## ⚠⚠ Why the target had to exist
 *
 * The verb was zero-arg and self-only. Meanwhile `advancement.md` states
 * the read gate is deliberately **asymmetric**: a player's competence is
 * self-only, an NPC's is a fact about the world that any viewer may
 * learn — and the shipped subscription gate already implements exactly
 * that.
 *
 * ⭐ **The permission was open and there was no door.** Nobody could ask
 * what Dave is good at, so the headline goal of the identity build
 * ("a character who does a job reads as being good at it, to anyone who
 * asks") was unreachable no matter how well the seeding worked — the
 * `feel`/`taste` shape exactly: a capability that ships and has never
 * run.
 *
 * ## Who may see it is the subject's
 *
 * Another **player's** bands answer by their `privacy.competence` (public
 * by default), inside the read — so `eval` and a pack get the same answer
 * as this verb. An authored character's are public.
 */

import { RecordControllerBase } from "./RecordControllerBase";
import { MixinApi } from "../../../../api/mixin";
import type { CommandContext, CommandModel } from "../../../../api/command";
import { MessageApi } from "../../../../api/message";
import { Mml } from "../../../../api/mml";
import type { Stuff } from "../../../../lib/stuff/Stuff";
import { StuffApi } from "../../../../api/stuff";
import { TemplatePaths } from "../../../../lib/paths";
import type DisciplineCatalogue from "../../catalogue/DisciplineCatalogue";

/** Identity-family self readout — reuse, don't invent a topic. */
const TOPIC = "act.deed";

interface CompetenceModel extends CommandModel {
  subject?: string;
}

export default class CompetenceController extends RecordControllerBase<CompetenceModel> {
  async execute(
    model: CompetenceModel,
    context: CommandContext,
  ): Promise<void> {
    const actor = context.commandGiver;
    const asked = (model.subject ?? "").trim();

    let subject: Stuff = actor;
    if (asked) {
      // ⭐ Shared with `chronicle` — see `RecordControllerBase`. The live
      // drive found `competence dave` answering with **Dave's Bar**, the
      // Business Idea whose name also contains "dave", and reporting
      // that a bar knows nothing about bartending.
      const found = this.resolveSubject(asked, context);
      if (!found) {
        this.say(context, `Nobody here goes by "${asked}".`, "no-subject");
        return;
      }
      if (found.kind === "body") {
        // ⭐ A body of people has a record (`chronicle`), not a
        // competence: an institution does not practise, its people do.
        this.say(
          context,
          `${this.labelOf(found.stuff)} is a body of people, not somebody ` +
            `who practises. Try \`chronicle\` for its record.`,
          "competence-not-a-person",
        );
        return;
      }
      subject = found.stuff;
    }

    const isSelf = subject === actor;
    // ⭐ Whether another player's bands show is theirs to decide
    // (`privacy.competence`), asked inside the read (privacy-holes D8): a
    // refusal escapes as `competence-kept-private` and is told by its row.
    const bands = MixinApi.isAdvancing(subject)
      ? await subject.competenceBands()
      : [];
    // ⭐⭐ **Both facts have to be visible at once**: that you are reading
    // lower than usual, and that nothing about your record changed. A
    // player who saw only the lowered bands would reasonably believe
    // dying had eaten their history.
    const diminished = MixinApi.isVitals(subject)
      ? subject.expressionSuppression()
      : 0;

    // A Discipline reads by its label, not its key (#348): the catalogue is
    // resident — the bands were read off it.
    const catalogue = StuffApi.findByTemplatePath<DisciplineCatalogue>(TemplatePaths.disciplineCatalogue);
    const labelOf = (key: string): string => catalogue?.getDiscipline(key)?.label ?? key;

    const heading = isSelf
      ? "Competence"
      : `${subject.getPresentation()} — competence`;
    const blocks: string[] = [Mml.strong(heading).toString()];

    if (bands.length === 0) {
      blocks.push(
        Mml.escape(
          isSelf
            ? "You have not yet practiced anything."
            : // ⭐ An Extra lands here and should read as a ROLE rather
              // than as a person who happens to be bad at everything.
              `Nothing is on the record about what ${subject.getPresentation()} can do.`,
        ),
      );
    } else {
      blocks.push(
        // ⚠ `Mml.li` per band — see the note in `ChronicleController`.
        Mml.unorderedList(
          bands.map((b) => ({ ...b, discipline: labelOf(b.discipline) })).map((b) =>
            Mml.li(
              Mml.fromMarkup(
                `${Mml.escape(b.discipline)} — ${Mml.strong(b.band).toString()}`
              )
            )
          )
        ).toString()
      );
    }

    if (diminished > 0) {
      blocks.push(
        Mml.escape(
          isSelf
            ? `You are still recovering. What you can bring to bear is ` +
              `${diminished === 1 ? "a band" : `${diminished} bands`} short ` +
              `of what you know — and nothing you have done has been ` +
              `forgotten. It will come back.`
            : `${subject.getPresentation()} is still recovering, and not ` +
              `showing everything they have.`,
        ),
      );
    }

    const body = Mml.fromMarkup(blocks.join("\n\n"));
    MessageApi.scene(actor).topic(TOPIC).toSelf(body).send();
  }

  private say(context: CommandContext, message: string, reason: string): void {
    this.fail(context, message, reason, TOPIC);
  }
}

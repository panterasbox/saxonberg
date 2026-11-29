/**
 * PrescribeController — `prescribe <patient> <active> [<doses>]` (D9). A
 * doctor's power (`competent` in medicine). Resolves the active to a
 * warmed drug Condition, clones a prescription slip stamped for the
 * patient, and hands it over. Credits `medicine easy`.
 */

import { Exercise } from '@saxonberg/server/mud/lib/advancement/Exercise';
import { GrammarApi } from '@saxonberg/server/mud/api/grammar';
import { CommandController } from '@saxonberg/server/mud/lib/command/CommandController';
import { CompetenceBand } from '@saxonberg/server/mud/lib/advancement/CompetenceBand';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { Mml } from '@saxonberg/server/mud/api/mml';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { TemplatePathPrefixes } from '@saxonberg/server/mud/lib/paths';
import type Condition from '@saxonberg/server/mud/platform/idea/Condition';
import type { CommandContext, CommandModel } from '@saxonberg/server/mud/api/command';
import type { MqlOneResult } from '@saxonberg/server/mud/api/mql';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Prescription } from '@saxonberg/server/mud/lib/vitals/Prescription';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';
import { ConditionApi } from '@saxonberg/server/mud/api/condition';

const TOPIC = 'act.deed';
const PRESCRIPTION = '/trade/medicine/thing/prescription';

interface PrescribeModel extends CommandModel {
  patient?: MqlOneResult;
  active?: string;
  doses?: number;
  /**
   * The prescription pad — the instrument the binder always resolves (the
   * view defaults it to `person:[capability.prescribing]`). The controller
   * gates on medical COMPETENCE, not on the pad, so it does not read this;
   * it is declared because the binder always populates it, and the tests
   * that hand-build this model must mirror that (`lint:binder-models`).
   */
  pad?: MqlOneResult;
}

export default class PrescribeController extends CommandController<PrescribeModel> {
  async execute(model: PrescribeModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const patient = model.patient?.stuff as Stuff | undefined;
    if (!patient || !MixinApi.isVitals(patient)) {
      return this.fail(context, 'There is no patient there to prescribe for.', 'no-body');
    }
    const active = (model.active ?? '').trim();
    if (!active) {
      return this.fail(context, 'Prescribe what?', 'no-active');
    }
    const band = MixinApi.isAdvancing(giver)
      ? await giver.competenceBandFor('medicine')
      : CompetenceBand.FLOOR;
    if (!CompetenceBand.atOrAbove(band, 'competent')) {
      return this.fail(
        context,
        'Prescribing is a doctor’s power — you are not licensed.',
        'unlicensed',
      );
    }
    // ⭐ The active, NAMED among the warmed drug Conditions by the one rule
    // (naming overhaul D-C5 rule 4); a shared word is asked between.
    const row = await this.named(
      context,
      GrammarApi.nameAmong(
        active,
        ConditionApi.conditions()
          .roster()
          .filter((c) => c.getToxinBehavior() !== null)
          .map((c) => {
            const leaf = (c.getTemplatePath() ?? '').split('/').pop() ?? '';
            return { value: leaf, keywords: [c.getName().toLowerCase(), leaf.replace(/-/g, ' ')], title: c.getName() };
          }),
      ),
      'remedy',
      active,
    );
    if (row === null) return;
    const doses = Math.max(1, Math.floor(model.doses ?? 1));
    const slip = await StuffApi.clone<Stuff & Prescription>(PRESCRIPTION);
    slip.stampPrescription({
      patientIdentityPath: patient.getIdentityPath() ?? patient.getTemplatePath() ?? '',
      active: row,
      doses,
      prescriberIdentityPath:
        (giver as Stuff).getIdentityPath?.() ?? (giver as Stuff).getTemplatePath?.() ?? '',
      writtenAtS: WorldClockApi.getNow().rawValue(),
    });
    // The slip is the act's product — into the prescriber's keeping (made,
    // D-W7a; size and carrying W8: `move` routes it on a carrier — hands,
    // pocket, bag, else set down where they stand).
    const written = slip as unknown as Stuff & Containable;
    if (MixinApi.isContainer(giver)) ContainmentApi.move(written, giver);

    if (MixinApi.isAdvancing(giver)) {
      // ⭐ The act's own row names what it exercises (tropes D9).
      const exercise = Exercise.from('/trade/medicine/operations/prescribe', (await ConditionApi.operations().ensure('/trade/medicine/operations/prescribe')).exercises);
      if (exercise) await giver.recordExercise(exercise, { outcome: 'success', counterparty: patient ?? null });
    }

    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(
        Mml.fromMarkup(
          `You write ${Mml.escape(patient.getPresentation())} a prescription for ${Mml.escape(row)} (${doses}).`,
        ),
      )
      .send();
  }

  private fail(context: CommandContext, line: string, reason: string): void {
    MessageApi.scene(context.commandGiver)
      .topic(TOPIC)
      .toSelf(Mml.fromMarkup(Mml.escape(line)))
      .send();
    context.note({ kind: 'controller-rejected', reason, detail: line });
  }
}

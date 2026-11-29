/**
 * BleedController — `bleed [donor] into <vessel> [with <syringe>]` (blood
 * build D5; made durative in the clinical-medicine review). Draws a unit
 * of blood: spends the donor's volume + marrow reserve (via
 * `Vitals.drawBlood`) and fills the vessel with a labelled (or
 * unlabelled) blood unit. ⭐ The body refuses (`Vitals.bloodDrawRefusal`,
 * controller-liquidity D9): no phlebotomy tool, unconscious, low on volume,
 * or low on the donation reserve; a draw from another body is written to
 * the accountability ledger by `drawBlood` itself. Credits `nursing
 * standard`. ⚠ Consent is a deferred seam (no predicate decides it).
 *
 * ⭐ The draw is a LONG engaged `hands` step (`DRAW_DURATION_S`): the real
 * barrier to giving blood is not your volume, it is the TIME — you carve
 * out the act and sit there. All the gates run SYNCHRONOUSLY at dispatch;
 * the effect (drawBlood + fill + credit) lands at COMPLETION, so a
 * barge-in aborts the draw and no unit is taken. The not-engaged path
 * runs the effect immediately.
 */

import { Exercise } from '@saxonberg/server/mud/lib/advancement/Exercise';
import { ConditionApi } from '@saxonberg/server/mud/api/condition';
import { CommandController } from '@saxonberg/server/mud/lib/command/CommandController';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { Mml } from '@saxonberg/server/mud/api/mml';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { BulkableApi } from '@saxonberg/server/mud/api/bulk';
import { SchedulerApi } from '@saxonberg/server/mud/api/scheduler';
import { ManualBuildStep } from '@saxonberg/server/mud/lib/craft/ManualBuildStep';
import { BLOOD_DEFAULTS } from '@saxonberg/server/mud/lib/vitals/Blood';
import type { CommandContext, CommandModel } from '@saxonberg/server/mud/api/command';
import type { MqlOneResult } from '@saxonberg/server/mud/api/mql';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type Material from '@saxonberg/server/mud/lib/material/Material';
import type { BloodDrawRefusal } from '@saxonberg/server/mud/lib/vitals/Vitals';
import { MaterialApi } from '@saxonberg/server/mud/api/material';

const TOPIC = 'act.deed';
const BLOOD_MATERIAL = '/stuff/idea/material/tissue/blood';

interface BleedModel extends CommandModel {
  donor?: MqlOneResult;
  vessel?: MqlOneResult;
  /** The phlebotomy tool — the view's `with`, defaulted to one you carry. */
  with?: MqlOneResult;
}

/** The body's refusals, worded. */
const DRAW_WORDS: Record<BloodDrawRefusal['reason'], (self: boolean, donor: Stuff) => string> = {
  'no-tool': () => 'You need a syringe to draw blood.',
  'no-blood': () => 'That body has no blood to give.',
  'not-conscious': (self, donor) =>
    `${self ? 'You are' : `${donor.getPresentation()} is`} not conscious to give blood.`,
  'too-low': (self) => `${self ? 'You have' : 'They have'} too little blood to spare a unit.`,
  wan: (self) => `${self ? 'You are' : 'They are'} too wan to give — not long since the last time.`,
};

export default class BleedController extends CommandController<BleedModel> {
  async execute(model: BleedModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const named = model.donor?.stuff as Stuff | undefined;
    const donor: Stuff = named ?? (giver as unknown as Stuff);
    const self = named === undefined;

    if (!MixinApi.isVitals(donor)) {
      return this.fail(context, 'There is no blood there to draw.', 'no-body');
    }
    const vessel = model.vessel?.stuff as Stuff | undefined;
    if (!vessel || !MixinApi.isBulkable(vessel)) {
      return this.fail(context, 'You need a vessel to draw into.', 'no-vessel');
    }
    // ⭐ The BODY decides whether it gives (controller-liquidity D9, C10):
    // the tool, its blood, conscious, above the floor, not wan — asked here
    // at dispatch for the words, and again by `drawBlood` at completion.
    const tool = (model.with?.stuff ?? null) as Stuff | null;
    const refused = donor.bloodDrawRefusal(giver, tool);
    if (refused) {
      return this.fail(context, DRAW_WORDS[refused.reason](self, donor), refused.reason);
    }

    const slot = BulkableApi.slotFor(vessel, undefined);
    if (!slot) {
      return this.fail(context, 'That will not hold blood.', 'no-slot');
    }
    // ⚠ Room for the unit on top of what it already holds (C10): a bag
    // half full of the same type does not take a whole unit more.
    const cap = slot.getCapacity();
    if (cap !== null && cap.rawValue() - slot.getAmount().rawValue() < BLOOD_DEFAULTS.UNIT_LITRES) {
      return this.fail(
        context,
        slot.isEmpty() ? 'That vessel is too small for a unit.' : 'That vessel has no room for another unit.',
        'too-small',
      );
    }
    // Empty, or already the SAME labelled type (else you would mix).
    if (!slot.isEmpty()) {
      const held = slot.getPayload()?.blood;
      const donorType = donor.isBloodTyped() ? donor.bloodType() : null;
      if (!held || held.type !== donorType || !held.labelled || donorType === null) {
        return this.fail(
          context,
          'That vessel already holds blood of another kind.',
          'would-mix',
        );
      }
    }

    // The effect lands at COMPLETION — the draw is a durative act, and an
    // abort must take no blood. All the gates above ran at dispatch.
    // The draw's material, loaded by the act before the durative step runs
    // (load-on-use D2 c) — the completion is sync.
    await MaterialApi.materials().ensure(BLOOD_MATERIAL);
    const onComplete = (): void => {
      const drawn = donor.drawBlood(BLOOD_DEFAULTS.UNIT_LITRES, giver, tool);
      if (!drawn.ok) {
        // The body changed under the draw (fainted, the syringe gone).
        MessageApi.scene(giver)
          .topic(TOPIC)
          .toSelf(Mml.fromMarkup(Mml.escape(DRAW_WORDS[drawn.reason](self, donor))))
          .send();
        return;
      }
      const unit = drawn.facts;
      const material = MaterialApi.materials().need(BLOOD_MATERIAL);
      if (slot.isEmpty()) {
        slot.setMaterial(material);
        slot.setAmount(Quantity.of(BLOOD_DEFAULTS.UNIT_LITRES, 'L'));
        slot.setPayload({ blood: unit });
      } else {
        slot.setAmount(
          Quantity.of(slot.getAmount().rawValue() + BLOOD_DEFAULTS.UNIT_LITRES, 'L'),
        );
      }
      if (MixinApi.isAdvancing(giver)) {
        void (async () => {
          // ⭐ The act's own row names what it exercises (tropes D9).
          const exercise = Exercise.from('/trade/medicine/operations/bleed', (await ConditionApi.operations().ensure('/trade/medicine/operations/bleed')).exercises);
          if (exercise) await giver.recordExercise(exercise, { outcome: 'success', counterparty: donor });
        })().catch(() => {});
      }
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(
          self
            ? Mml.compose`You draw a unit of your own blood into ${Mml.thing(vessel)}.`
            : Mml.compose`You draw a unit of blood from ${Mml.thing(donor)} into ${Mml.thing(vessel)}.`,
        )
        .toPeers(
          Mml.compose`${Mml.actor(giver)} draws blood into ${Mml.thing(vessel)}.`,
        )
        .send();
    };

    if (!MixinApi.isEngaged(giver)) {
      onComplete();
      return;
    }
    // ⭐ The draw is work: walked away from, it is on the record (tropes D10).
    const row = '/trade/medicine/operations/bleed';
    const step = new ManualBuildStep({
      actor: giver,
      slots: ['hands'],
      durationMs: BLOOD_DEFAULTS.DRAW_DURATION_S * 1000,
      onComplete,
      onAbort: () => {},
      exercise: Exercise.from(row, (await ConditionApi.operations().ensure(row)).exercises),
      exercisedOn: donor,
    });
    const result = SchedulerApi.start(step);
    if (result.ok && (result.status === 'started' || result.status === 'replaced')) {
      context.note(result.note);
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(
          self
            ? Mml.compose`You settle in and begin drawing your own blood into ${Mml.thing(vessel)}. It will take a while.`
            : Mml.compose`You begin drawing blood from ${Mml.thing(donor)} into ${Mml.thing(vessel)}. It will take a while.`,
        )
        .toPeers(Mml.compose`${Mml.actor(giver)} begins drawing blood.`)
        .send();
      return;
    }
    if (result.ok && result.status === 'completed-sync') return;
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(Mml.compose`Your hands are busy just now.`)
      .send();
    context.note({ kind: 'controller-rejected', reason: 'engagement-conflict', detail: 'busy' });
  }

  private fail(context: CommandContext, line: string, reason: string): void {
    MessageApi.scene(context.commandGiver)
      .topic(TOPIC)
      .toSelf(Mml.fromMarkup(Mml.escape(line)))
      .send();
    context.note({ kind: 'controller-rejected', reason, detail: line });
  }
}

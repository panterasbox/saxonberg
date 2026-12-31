/**
 * SipController — `sip X`.
 *
 * Consumes a fixed small amount ({@link SIP_LITERS}) from holder X's
 * bulk slot (X by name or material keyword). Like `drink` but bounded,
 * so the holder isn't emptied. A thin direction over
 * `BulkableApi.transfer` with a `null` discard sink; the consumed
 * `{ material, amount }` rides the actor's `ingest` seam.
 */

import MouthfulController from './MouthfulController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import type { MqlOneResult } from '../../../../api/mql';
import { MixinApi } from '../../../../api/mixin';
import { BulkableApi } from '../../../../api/bulk';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { Freshness } from "../../../../lib/material/Freshness";
import { CraftingApi } from '../../../../api/crafting';

const TOPIC = 'act.deed';

/** A single sip, in liters (~two tablespoons). */
const SIP_LITERS = 0.03;

interface SipModel extends CommandModel {
  target: MqlOneResult;
}

export default class SipController extends MouthfulController<SipModel> {
  async execute(model: SipModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const target = model.target.stuff;

    if (!target) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`You don't see any '${model.target.raw}' to sip.`)
        .send();
      context.note({ kind: 'empty-result', field: 'target', query: model.target.raw });
      return;
    }

    // ⭐ Under the water nothing goes in by mouth but the water (D29).
    if (MixinApi.isMetabolic(giver)) {
      const airway = giver.canIngest();
      if (!airway.ok) return this.refuse(context, TOPIC, airway.line, airway.reason);
    }
    const fromSlot = BulkableApi.slotFor(target, model.target.via);
    // ⭐ Bring what it holds current before reading it (C36) — `drink` and
    // `fill` settle; a tap or a butt read unsettled said "nothing to sip"
    // from a source that had water in it.
    await fromSlot?.settle();
    const palate = MixinApi.isPalate(giver) ? giver : null;
    if (fromSlot && !fromSlot.isEmpty()) await palate?.settleMouthful(target);
    if (fromSlot === null || fromSlot.isEmpty()) {
      const why = fromSlot?.whyEmpty() ?? null;
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(why !== null ? Mml.compose`${why}` : Mml.compose`There's nothing to sip in ${Mml.thing(target)}.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'nothing-to-sip',
        detail: 'source slot empty or absent',
      });
      return;
    }

    const material = fromSlot.getMaterial();
    // ⭐ The INGEST payload, not the stored one: whatever the matter
    // has spoiled into rides along with it (see `MaterialApi.withSpoilageDose`).
    const payload = new Freshness(fromSlot).ingestPayload();
    // The whole host BEFORE the sip — what a blend's makeup is read against.
    const hostKg = fromSlot.getMassKg();
    // ⭐ A sip is a mouthful: the palate learns it as `drink`'s does, and the
    // glass has been drunk from.
    palate?.takeMouthful(target, { helping: false });
    const result = BulkableApi.transfer(fromSlot, null, {
      kind: 'measure',
      liters: SIP_LITERS,
      mode: 'lenient',
    });
    for (const note of result.notes) context.note(note);

    if (result.applied <= 0) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`There's nothing to sip in ${Mml.thing(target)}.`)
        .send();
      return;
    }

    BulkableApi.ingest(giver, material, result.applied, payload, hostKg);

    const drink = SipController.theDrink(CraftingApi.blendAppearance(payload, material));
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(Mml.compose`You take a sip of ${drink}.`)
      .toPeers(Mml.compose`${Mml.actor(giver)} sips from ${Mml.thing(target)}.`)
      .send();
  }
}

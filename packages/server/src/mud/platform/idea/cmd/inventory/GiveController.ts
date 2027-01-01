/**
 * GiveController — hand an item from the actor's inventory to a
 * recipient Agent. The item lands in the recipient's general
 * inventory (their Container) — NOT a hand slot, per the "hand
 * slots are for activities, not storage" rule in
 * `docs/subsystems/embodiment.md`.
 *
 * The field-level `requires: class:Agent` already gated the
 * recipient as an `Agent`. Agents in v1 (Character / Avatar)
 * compose Container, so the move target is well-formed without an
 * extra mixin probe. A future Agent that for some reason didn't
 * compose Container would surface as a programmatic-contract
 * failure in ContainmentApi.move.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type {
  CommandContext,
  CommandModel,
} from '../../../../api/command';
import type { MqlOneResult } from '../../../../api/mql';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { Container } from '../../../../lib/spatial/Container';
import type { Containable } from '../../../../lib/spatial/Containable';
import { Money } from '../../../../api/banking';
import { ContainmentApi } from '../../../../api/containment';
import { MessageApi } from '../../../../api/message';
import { MixinApi } from '../../../../api/mixin';
import { Mml } from '../../../../api/mml';
import { StackableApi } from '../../../../api/stackable';

interface GiveModel extends CommandModel {
  item: MqlOneResult;
  recipient: MqlOneResult;
  /** `--lend`: hand it over and keep the title (tropes D7). */
  lend?: boolean;
}

export default class GiveController extends CommandController<GiveModel> {
  async execute(model: GiveModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const item = model.item.stuff;
    const recipient = model.recipient.stuff;

    if (!item) {
      MessageApi.scene(giver)
        .topic('sense.survey')
        .toSelf(Mml.compose`You don't have any '${model.item.raw}'.`)
        .send();
      context.note({
        kind: 'empty-result',
        field: 'item',
        query: model.item.raw,
      });
      return;
    }
    if (!recipient) {
      MessageApi.scene(giver)
        .topic('sense.survey')
        .toSelf(Mml.compose`You don't see any '${model.recipient.raw}' here.`)
        .send();
      context.note({
        kind: 'empty-result',
        field: 'recipient',
        query: model.recipient.raw,
      });
      return;
    }

    if (!MixinApi.isContainer(recipient)) {
      // Defensive: the `class:Agent` check passed, so the
      // recipient is an Agent. Agents compose Container in v1; this
      // throw protects against future Agent subclasses that drop
      // the mixin without realizing they break `give`.
      throw new Error(
        `GiveController: recipient ${recipient.stuffId} is an Agent but not a Container`,
      );
    }

    // ⭐ An amount of a stack (`give 50 zorkmids to iffy`): the stack logic
    // splits off what was named — coin by VALUE (money-sweep PG2) — and the
    // split-off is what is given. Without a quantity the whole thing goes.
    const quantity = model.item.quantity;
    if (quantity && MixinApi.isStackable(item)) {
      const result = await StackableApi.applyQuantity(
        [item],
        quantity,
        async (operand) => {
          const refused = await this.giveOne(giver, recipient, operand, model.lend === true, context);
          return refused === null ? { ok: true, payload: operand } : { ok: false, reason: refused };
        },
        { field: 'item', query: model.item.raw },
      );
      for (const note of result.notes) context.note(note);
      if (result.notes.some((n) => n.kind === 'empty-result')) {
        MessageApi.scene(giver)
          .topic('sense.survey')
          .toSelf(Mml.compose`You don't have any '${model.item.raw}'.`)
          .send();
      }
      return;
    }
    await this.giveOne(giver, recipient, item, model.lend === true, context);
  }

  /**
   * Hand `item` to `recipient`, with every gate. Null when given; else the
   * refusal's reason — it stayed where it was, and the refusal has been told.
   */
  private async giveOne(
    giver: Stuff,
    recipient: Stuff & Container,
    item: Stuff,
    lend: boolean,
    context: CommandContext,
  ): Promise<string | null> {

    // ⭐ A HANDED thing is taken (owner, 2026-11-15): a body that carries
    // takes anything — onto them, into a bag they carry, or, with nowhere
    // for it, down at their feet with the routing's line (honest; nothing
    // lost). A body that does not carry (a fish) takes nothing handed to
    // it: the recipient's own answer, read dry by `move`'s own read BEFORE
    // anything leaves the giver's hand, so a refused give keeps the thing
    // exactly where it was.
    if (ContainmentApi.arrivalRefusal(item as Stuff & Containable, recipient) !== null) {
      this.keptWords(giver, recipient, item, context);
      return 'recipient-cannot-carry';
    }
    // **Leaving your inventory means leaving your body first** — the
    // same release gate `remove`/`unwield`/`drop` run. Without it this
    // verb both bypasses a curse and leaves a phantom slot occupant
    // behind (see `Slotted.tryReleaseFromSlots`).
    if (MixinApi.isSlotted(giver) && MixinApi.isSlottable(item)) {
      const release = giver.tryReleaseFromSlots(item);
      if (!release.released) {
        MessageApi.scene(giver)
          .topic('sense.survey')
          .toSelf(
            release.dumpedTau > 0
              ? Mml.compose`You cannot let go of ${Mml.thing(item)} — and it is running hot against your skin.`
              : Mml.compose`You cannot let go of ${Mml.thing(item)}. It has no intention of leaving your hand.`,
          )
          .send();
        context.note({
          kind: 'controller-rejected',
          reason: 'cursed-will-not-release',
          detail: `${item.getPresentation()} refuses release`,
        });
        return 'cursed-will-not-release';
      }
    }

    // Told before it moves: a recipient with nowhere to carry it sets it
    // down, and that line follows the give.
    MessageApi.scene(giver)
      .topic('sense.survey')
      .toSelf(Mml.compose`You give ${Mml.thing(item)} to ${Mml.actor(recipient)}.`)
      .toPeers(
        Mml.compose`${Mml.actor(giver)} gives ${Mml.thing(item)} to ${Mml.actor(recipient)}.`,
      )
      .send();
    // Recipient's own scene-message for receipt. Separate Scene so
    // the recipient gets their own envelope frame.
    MessageApi.scene(recipient)
      .topic('sense.survey')
      .toSelf(Mml.compose`${Mml.actor(giver)} gives you ${Mml.thing(item)}.`)
      .send();
    // Read while it is still in the giver's hand: a stack folds away on arrival.
    const coin = !lend && MixinApi.isCash(item) ? Money.of(item.getValueMinor(), item.getCurrency()) : null;
    ContainmentApi.move(item as Stuff & Containable, recipient);
    if (coin !== null && MixinApi.isPatron(recipient)) await recipient.passOn(coin);
    // ⭐ A gift (tropes D7): the good decides whether its title follows it.
    if (MixinApi.isChattel(item)) {
      await item.handedOver(giver, recipient, { lend });
    }
    return null;
  }

  /** The recipient does not carry, and the giver keeps it. */
  private keptWords(giver: Stuff, recipient: Stuff, item: Stuff, context: CommandContext): void {
    MessageApi.scene(giver)
      .topic('sense.survey')
      .toSelf(Mml.compose`${Mml.actor(recipient)} has nowhere to take ${Mml.thing(item)}. You keep it.`)
      .send();
    context.note({ kind: 'controller-rejected', reason: 'recipient-cannot-carry', detail: item.getPresentation() });
  }
}

/**
 * HeldGoodsControllerBase — what the `shelf` and `rack` subcommands share
 * (controllers-are-io W7, D9: *a transaction with an institution's book is
 * a subcommand of its noun*). A store's consignment shelf and a house's
 * check rack keep the same kind of book — goods held in custody for their
 * owner, the `HeldGoodsMixin` surface — so `shelf reclaim` and `rack
 * reclaim` are one act ({@link HeldGoodsControllerBase.reclaimFrom}) over
 * two nouns, each binding its own book.
 *
 * ⚠ Fixed in passing: the flat `reclaim` bound its operand as
 * `requires: [ConsignmentShelfMixin]`, so a reclaim from a `CheckRack` was
 * refused at shape though the controller served any held-goods fixture.
 * `rack reclaim` binds a `HeldGoodsMixin` rack.
 *
 * Reclaim: take back a good held in custody — an unsold consignment OR a
 * checked weapon: custody returns to you. There is **no chattel op** — you
 * owned it the whole time (the stamp never left). Authority is the
 * fixture's `mayDisposeOf` — the rule `shelf consign` shares.
 */

import { CommandController } from "../../../../lib/command/CommandController";
import type { CommandContext, CommandModel } from "../../../../api/command";
import { ContainmentApi } from "../../../../api/containment";
import { MixinApi } from "../../../../api/mixin";
import { MessageApi } from "../../../../api/message";
import { Mml } from "../../../../api/mml";
import type { Stuff } from "../../../../lib/stuff/Stuff";
import type { RackStuff } from "../../../../lib/retail/HeldGoods";
import type { ShelfStuff } from "../../../../lib/retail/ConsignmentShelf";

export const TOPIC = "act.deed";

/** The words a reclaim speaks — the shelf's, or the rack's. */
export interface ReclaimWords {
  /** "on the shelf" — where the good is not, when it is not. */
  on: string;
  /** "off the shelf" — the self line. */
  off: string;
  /** "off the consignment shelf" — the peers line. */
  offPeers: string;
}

export abstract class HeldGoodsControllerBase<
  T extends CommandModel = CommandModel,
> extends CommandController<T> {
  /** Take `thing` back from `shelf` (a consignment shelf or a check rack). */
  protected async reclaimFrom(
    shelf: ShelfStuff | RackStuff | null,
    thing: string,
    context: CommandContext,
    words: ReclaimWords,
  ): Promise<void> {
    const giver = context.commandGiver;
    // Reclaim serves any held-goods fixture — a store's consignment
    // shelf or a house's check rack — over the shared custody surface.
    // ⭐ Bound by the view, not hunted for here.
    if (!shelf) {
      this.reject(giver, context, Mml.compose`There's nowhere to reclaim from here.`, {
        kind: "empty-result",
        field: "thing",
        query: thing,
      });
      return;
    }

    const item = await shelf.resolveHeldFor(giver, thing);
    if (!item) {
      this.reject(giver, context, Mml.compose`There's no "${thing}" of yours ${words.on}.`, {
        kind: "controller-rejected",
        reason: "not-listed",
        detail: thing,
      });
      return;
    }

    // ⭐ You reclaim what you own — or what the HOUSE you act for owns, or
    // what this fixture's book says that principal left here. ONE rule
    // with consigning (`HeldGoods.mayDisposeOf`, controller-liquidity D9,
    // C63): whatever a hand may put up, it may take down.
    const mine = await shelf.mayDisposeOf(giver, item);
    if (!mine) {
      this.reject(giver, context, Mml.compose`${Mml.thing(item)} isn't yours to take.`, {
        kind: "controller-rejected",
        reason: "not-owner",
        detail: thing,
      });
      return;
    }

    // ⭐ The fixture decides whether it gives the good back now — a sale in
    // flight has claimed it (money-sweep finalize). No await from here to
    // the move, so no sale can claim it in between.
    const held = shelf.releases(item);
    if (held) return this.refuse(context, held);

    // Clear the listing (no chattel op — ownership never left), say it,
    // then custody → you: ⭐ handed back (owner, 2026-11-15) — onto you, or,
    // with nowhere for it, set down at your feet, the routing's line after.
    if (MixinApi.isChattel(item)) shelf.removeHolding(item.getChattelId());
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(Mml.compose`You take ${Mml.thing(item)} back ${words.off}.`)
      .toPeers(Mml.compose`${Mml.actor(giver)} takes ${Mml.thing(item)} back ${words.offPeers}.`)
      .send();
    if (MixinApi.isContainer(giver)) ContainmentApi.move(item, giver);
    }

  protected reject(
    giver: Stuff,
    context: CommandContext,
    line: ReturnType<typeof Mml.compose>,
    note: Parameters<CommandContext["note"]>[0],
  ): void {
    MessageApi.scene(giver).topic(TOPIC).toSelf(line).send();
    context.note(note);
  }
}

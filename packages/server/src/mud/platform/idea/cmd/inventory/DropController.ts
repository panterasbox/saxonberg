/**
 * DropController — drop objects from inventory to location.
 *
 * Two paths:
 *
 *   - **No quantity**: existing whole-set behavior. Walk the resolved
 *     candidate list, move each into the room, emit one scene per
 *     drop.
 *   - **Quantity present** (`drop 5 coins`, `drop coins:{5}`): defer
 *     to `StackableApi.applyQuantity`. The helper owns the
 *     distribution algorithm, the strict pre-check, the
 *     split/restack ripple, and the note emission. The action
 *     callback always returns `ok: true` in v1 because
 *     `ContainmentApi.move` throws on programmatic-contract failure
 *     (no soft failure to signal). Capacity-driven `ok: false`
 *     arrives with the collision slate.
 *
 * Stack emits canonical `@saxonberg/types` note shapes pre-stamped
 * with `field: 'targets'`; `renderResult` forwards each into
 * `ctx.note(...)` and pairs the player-facing kinds with their
 * Scene.send prose. Status auto-escalates via the dispatch-response
 * envelope — no `success`/`summary` mediation.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type {
  CommandContext,
  CommandModel,
  } from '../../../../api/command';
import type { MqlManyResult } from '../../../../api/mql';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { ContainmentApi } from '../../../../api/containment';
import { StackableApi, type ApplyQuantityResult } from '../../../../api/stackable';
import { MessageApi } from '../../../../api/message';
import { MixinApi } from '../../../../api/mixin';
import { Mml } from '../../../../api/mml';
import { ChattelApi } from '../../../../api/chattel';

interface DropModel extends CommandModel {
  targets: MqlManyResult;
}

interface DropPayload {
  operand: Stuff;
  applied: number;
}

export default class DropController extends CommandController<DropModel> {
  async execute(
    model: DropModel,
    context: CommandContext
  ): Promise<void> {
    const { stuff, quantity, raw } = model.targets;
    const giver = context.commandGiver;
    if (!MixinApi.isContainer(giver)) {
      throw new Error(
        `DropController: commandGiver ${giver.stuffId} is not a Container`
      );
    }

    // `giver` is narrowed to `Stuff & Container` from here on — the
    // narrowing has to survive across the two paths because each
    // wants the inventory snapshot.
    // ⚠ Everything CARRIED, at any depth — the same set `mustBeInInventory`
    // binds against (size and carrying). Direct contents alone let a thing
    // in a pocket pass the validator and then be skipped here, so `drop`
    // answered "Nothing dropped." with no reason (#150). Dropping it from a
    // pocket is what the player meant.
    const inventory = giver.getCarriedContents();

    if (!quantity) {
      return this.executeWholeSet(stuff, inventory, raw, context);
    }

    // Quantity present — defer to the helper. Both paths drop each
    // operand through `dropOperand`, so the move + scene-emission
    // pair stays in one place.
    const inInventory = stuff.filter((s) =>
      inventory.some((it) => it.stuffId === s.stuffId)
    );

    const result = await StackableApi.applyQuantity<DropPayload>(
      inInventory,
      quantity,
      async (operand, applied) => {
        if (!this.dropOperand(operand, context)) {
          return { ok: false, reason: 'it will not leave your hand' };
        }
        return { ok: true, payload: { operand, applied } };
      },
      { field: 'targets', query: raw }
    );

    return this.renderResult(result, raw, context);
  }

  private executeWholeSet(
    targets: Stuff[],
    inventory: readonly Stuff[],
    raw: string,
    context: CommandContext
  ): void {
    if (targets.length === 0) {
      MessageApi.scene(context.commandGiver)
        .topic('sense.survey')
        .toSelf(Mml.compose`You don't have any '${raw}' to drop.`)
        .send();
      context.note({ kind: 'empty-result', field: 'targets', query: raw });
      return;
    }
    const droppedNames: string[] = [];
    for (const target of targets) {
      if (!inventory.some((item) => item.stuffId === target.stuffId)) {
        continue;
      }
      if (!this.dropOperand(target, context)) continue;
      droppedNames.push(target.getPresentation());
    }
    if (droppedNames.length === 0) {
      MessageApi.scene(context.commandGiver)
        .topic('sense.survey')
        .toSelf(Mml.compose`Nothing dropped.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'nothing-dropped',
        detail: 'nothing dropped',
      });
      return;
    }
    return;
  }

  private renderResult(
    result: ApplyQuantityResult<DropPayload>,
    raw: string,
    context: CommandContext,
  ): void {
    for (const note of result.notes) {
      // Stack already constructed canonical-shape notes — forward
      // straight through. Per-kind prose decides whether the player
      // sees a Scene frame.
      context.note(note);
      switch (note.kind) {
        case 'empty-result':
          MessageApi.scene(context.commandGiver)
            .topic('sense.survey')
            .toSelf(Mml.compose`You don't have any '${raw}' to drop.`)
            .send();
          return;
        case 'quantity-clamped-rejected':
          MessageApi.scene(context.commandGiver)
            .topic('sense.survey')
            .toSelf(
              Mml.compose`You only have ${String(note.available)} of those.`,
            )
            .send();
          return;
        case 'quantity-clamped':
        case 'target-declined':
          // Notes forwarded; nothing more to render here.
          break;
      }
    }

    if (!result.ok || result.payloads.length === 0) {
      MessageApi.scene(context.commandGiver)
        .topic('sense.survey')
        .toSelf(Mml.compose`Nothing dropped.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'nothing-dropped',
        detail: 'nothing dropped',
      });
    }
  }

  /**
   * Move one operand into the location and emit the per-operand scene.
   * Shared by both the bareword whole-set path and the quantity-bearing
   * `applyQuantity` action callback so the move + scene pair stays in
   * one place. `false` ⇒ it refused and stayed put
   * (the refusal has already been narrated).
   *
   * **Leaving your inventory means leaving your body first.** Dropping
   * was moving the Stuff without ever vacating the slot it occupied, so
   * a dropped sword lay on the floor while the hand it came from stayed
   * full — a phantom occupant, for all equipment, not just cursed
   * things. It was also the hole that made the cursed-release gate
   * decorative: you could not unwield a cursed wand, but you could drop
   * it.
   */
  private dropOperand(operand: Stuff, context: CommandContext): boolean {
    if (!MixinApi.isContainable(operand)) {
      throw new Error(
        `DropController: operand ${operand.stuffId} is not Containable`
      );
    }
    const giver = context.commandGiver;
    if (MixinApi.isSlotted(giver) && MixinApi.isSlottable(operand)) {
      const release = giver.tryReleaseFromSlots(operand);
      if (!release.released) {
        MessageApi.scene(giver)
          .topic('sense.survey')
          .toSelf(
            release.dumpedTau > 0
              ? Mml.compose`You cannot let go of ${Mml.thing(operand)} — and it is running hot against your skin.`
              : Mml.compose`You cannot let go of ${Mml.thing(operand)}. It has no intention of being put down.`,
          )
          .send();
        context.note({
          kind: 'controller-rejected',
          reason: 'cursed-will-not-release',
          detail: `${operand.getPresentation()} refuses release`,
        });
        return false;
      }
    }
    ContainmentApi.move(operand, context.location);
    // Custody moved; title did not. `move` re-derives where the owner keeps
    // it, so a dropped good persists on ITS OWNER'S record naming this room
    // — "I left my book at a friend's" — rather than becoming part of it.
    MessageApi.scene(context.commandGiver)
      .topic('sense.survey')
      .toSelf(Mml.compose`You drop ${Mml.thing(operand)}.`)
      .toPeers(
        Mml.compose`${Mml.actor(context.commandGiver)} drops ${Mml.thing(operand)}.`
      )
      .send();
    // ⭐ (ceramics M5) It FALLS — and a brittle thing may break, by its
    // strength against the fall and the floor it lands on. `put` and `get`
    // never call this: nothing breaks from being handled.
    // ⚠ Detached, so it must never throw out: an unhandled rejection here
    // took a whole world down (the ceramics drive, run 16).
    if (context.location !== null) {
      DropController.landDrop(operand, context.location, giver).catch((err: unknown) =>
        console.warn('DropController: the fall failed:', err),
      );
    }
    return true;
  }

  /**
   * ⭐ The fall's words: the thing falls onto the floor itself
   * (`Integrity.fallOnto`, controller-liquidity W8 — the height dial and
   * the floor's material are its own). A static, because the controller is
   * one ephemeral clone and the blow is async.
   */
  protected static async landDrop(item: Stuff, room: Stuff, by: Stuff): Promise<void> {
    if (item.isDestroyed() || !MixinApi.isIntegrity(item)) return;
    const out = await item.fallOnto(room, by);
    if (out === null || by.isDestroyed()) return;
    if (out.floats === true) {
      // Nothing pulls it down: it hangs where it was let go.
      MessageApi.scene(by)
        .topic('sense.survey')
        .toSelf(Mml.compose`It floats where you let it go.`)
        .toPeers(Mml.compose`${Mml.thing(item)} hangs in the air where it was let go.`)
        .send();
      return;
    }
    if (!out.broke && !out.flawed) return;
    MessageApi.scene(by)
      .topic('sense.survey')
      .toSelf(
        out.broke
          ? Mml.compose`It hits the floor and breaks.`
          : Mml.compose`It hits the floor hard.`,
      )
      .toPeers(out.broke ? Mml.compose`Something breaks on the floor.` : Mml.compose`Something hits the floor hard.`)
      .send();
  }
}

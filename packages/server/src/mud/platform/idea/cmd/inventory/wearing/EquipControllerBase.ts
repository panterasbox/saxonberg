/**
 * EquipControllerBase — the dressing act, behind three grammars.
 *
 * ⭐⭐ **`equip`, `wear` and `wield` each have a controller, and all three
 * inherit here (D16: a controller is one verb's).** An earlier draft collapsed them: `equip` took the other
 * two as aliases, one arg spanning `WearableMixin|WieldableMixin`. It
 * reads well and it costs a real distinction — a single arg that admits
 * both mixins cannot refuse either, so **`wear sword` becomes legal**.
 * The precise verbs keep their own narrow `requires:`, and what they
 * share is this file: the gates (fit, ladder, slot) and the timing are
 * ONE implementation, because what differs between the words is the
 * GRAMMAR and not the act. Duplicating a controller to express that
 * would be duplicating the covering ladder.
 *
 * ⭐ Which means the VERB is real input here, not decoration. A gauntlet
 * is wearable and wieldable both; `wear gauntlet` puts it on, `wield
 * gauntlet` takes it up, and bare `equip` prefers the worn reading. See
 * {@link EquipControllerBase.claimAs}. The `outfit` verb's three
 * controllers (`wear`/`save`/`list`) are their own, over this base.
 *
 * ⭐⭐ **The reason the verb exists is ORDERING, not keystrokes.**
 * `wear`'s own help used to say *"a light thing will not go on OVER a
 * heavy one"* — that is the covering ladder (`wouldLayerViolate`), which
 * the engine knows exactly and the PLAYER was rediscovering one refusal
 * at a time. Shirt, gambeson, hauberk, surcoat is a fact about the
 * model, not a preference, and making the person guess it was the
 * interface handing them a problem it had already solved.
 *
 * ⚠⚠ **It sorts by layer depth, and the appealing alternative was
 * wrong.** The first draft did not sort at all: it repeatedly put on
 * whatever was legal right now and looped — a topological sort by
 * refusal, needing no new surface and unable to drift from the ladder
 * because it *was* the ladder being asked. It fails on the first real
 * kit. Once plate is on, a shirt can never go under it, and no amount
 * of retrying recovers because nothing takes the plate back off; a
 * cuirass sitting before a shirt in the pack dressed the actor in the
 * cuirass alone. So the walk is ordered by the same `getLayerDepth()`
 * the ladder itself reads, and `wouldLayerViolate` stays as the
 * per-item gate for the thing a sort cannot know — what is ALREADY on.
 * Ties (a shirt and a coat, both band 0) keep the caller's order, which
 * is the player's own call exactly as it was before.
 *
 * ⭐⭐ **Dressing costs time** — a `DressingStep` per layer, occupying
 * `hands`. You cannot armour up in an ambush, and an interrupted
 * dressing leaves what went on ON, because the covering stack is a
 * stack and a shorter one is already a coherent state.
 *
 * ⚠ **The skip report is not optional.** Bare `equip` always passes
 * over something — a garment cut for another body, a full slot, a
 * second two-hander — and silently omitting it is worse than any
 * refusal. One line for what went on, one for what did not and why.
 *
 * Grammar (`cmd/inventory/{equip,wear,wield,outfit}.yaml`):
 *   equip                      everything you carry, inside-out
 *   equip <thing>              one thing, worn or wielded
 *   equip <thing> --from <box> reach into a container you can see
 *   outfit wear <name>         a saved outfit
 *   outfit save <name>         record what is on as an outfit
 *   outfit list                list them
 *   wear <wearable>            precise: this goes ON
 *   wield <wieldable>          precise: this goes IN HAND
 */

import { PerceptionApi } from '../../../../../api/perception';
import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import type { MqlOneResult } from '../../../../../api/mql';
import { MessageApi } from '../../../../../api/message';
import { MixinApi } from '../../../../../api/mixin';
import { Mml } from '../../../../../api/mml';
import { SpeciesApi } from '../../../../../api/species';
import { SchedulerApi } from '../../../../../api/scheduler';
import { ContainmentApi } from '../../../../../api/containment';
import { DressingStep } from '../../../../../lib/slot/DressingStep';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import type { Slotted } from '../../../../../lib/slot/Slotted';
import type { BodySide } from '../../../../../lib/slot/Wearable';
import type { Attired } from '../../../../../lib/slot/Attired';
import type { Container } from '../../../../../lib/spatial/Container';
import type { Containable } from '../../../../../lib/spatial/Containable';

const TOPIC = 'sense.survey';

export interface EquipModel extends CommandModel {
  /** Absent for bare `equip` — the whole-kit form. */
  target?: MqlOneResult;
  /** `--from <container>`: the wardrobe, the chest, the pack. */
  from?: MqlOneResult;
  /** `outfit wear <name>` / `outfit save <name>`. */
  name?: string;
  /** `wear <thing> --left` / `--right`. */
  left?: boolean;
  right?: boolean;
}

/**
 * ⭐ How the invoked verb reads a candidate.
 *
 * `wear` insists on the worn reading, `wield` on the held one, and
 * `equip` takes whichever the object offers. It matters for exactly the
 * things that are BOTH — a gauntlet, a bracer, a buckler strapped to the
 * arm — where the word the player typed is the only thing that says
 * which way they meant it.
 */
export type EquipMode = 'wear' | 'wield' | 'either';

/** Why a candidate was passed over — the skip report's vocabulary. */
type SkipReason =
  /** ⭐ Already on you (C43 — it was reported as an occupied slot). */
  | 'worn'
  | 'fit'
  | 'layer'
  | 'slot-full'
  | 'no-slots'
  | 'busy'
  /**
   * ⭐ The body cannot work the slot — a wounded, burned or missing part.
   * Distinct from `no-slots` (the body never had one there) because a
   * player needs to know the difference between *"you have no tail"* and
   * *"your hand is broken"*.
   */
  | 'cannot-grip'
  /** ⭐ It takes both hands and one holds something (size and carrying D10/D16). */
  | 'hands'
  /** Past what this body can lift at all (D10). */
  | 'heavy';

const SKIP_PHRASE: Record<SkipReason, string> = {
  worn: 'you already have it on',
  fit: 'not cut for you',
  layer: "won't go on over what you have on",
  'slot-full': 'nowhere left to put it',
  'no-slots': "doesn't fit your body",
  busy: 'your hands are full',
  'cannot-grip': 'your body cannot work it',
  hands: 'it takes both hands',
  heavy: 'more than you can lift',
};

/**
 * A covering's band on the `0..4` ladder — the same read `Slotted`'s own
 * comparator makes. Anything that is not a covering (a sword, a ring)
 * sorts at 0 and lands wherever its slot allows.
 */
function layerDepthOf(item: Stuff): number {
  if (!MixinApi.isConstructed(item)) return 0;
  const construction = item.getConstruction();
  if (!construction || !construction.isCovering()) return 0;
  return construction.getLayerDepth();
}

export abstract class EquipControllerBase extends CommandController<EquipModel> {
  protected static readonly TOPIC = TOPIC;

  /** The reading this verb takes; `wear` and `wield` narrow it. */
  protected mode(): EquipMode {
    return 'either';
  }

  async execute(model: EquipModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isAttired(giver)) {
      throw new Error(
        `EquipControllerBase: requiresSlotted should have caught ${giver.stuffId}`,
      );
    }

    const mode = this.mode();

    /*
     * ⚠ The hauling refusal comes FIRST — before the pool, and before
     * any `--from` moves a thing out of a wardrobe. Refusing after the
     * goods are already in your hands would leave the world changed by
     * a command that declined; and being synchronous, it also lands in
     * the envelope before the first `await`, which is where a caller
     * that does not await expects to find it.
     */
    if (
      model.target?.stuff &&
      this.handsHauling(model.target.stuff, mode, context, giver)
    ) {
      return;
    }

    // Reach: `--from <container>` widens the pool past the inventory,
    // which is the ONE genuinely new capability here. Without it a
    // wardrobe is six `get`s before you can dress, which is exactly what
    // made saved sets feel like machinery for nothing.
    const pool = await this.pool(model, context, giver);
    if (pool === null) return;

    if (!model.target?.stuff) {
      await this.equipAll(pool, context, giver);
      return;
    }
    const one = model.target.stuff;
    const side = model.left ? 'left' : model.right ? 'right' : undefined;
    if (side !== undefined && MixinApi.isWearable(one)) {
      const claim = one.claimsFor(SpeciesApi.tryGetBodyPlanPath(giver) ?? '', side);
      if (!claim.ok) return this.refuse(context, claim);
    }
    const skip = EquipControllerBase.canEquip(one, giver, mode, side);
    if (skip) {
      this.refuseOne(one, skip, mode, context, giver, side);
      return;
    }
    /*
     * ⚠ The success line follows the READING, not the verb — the shipped
     * wording of each, kept: `wield` said *"You wield X"* and `wear` said
     * *"You put on X"*, and a player who typed `equip gauntlet` should be
     * told which of the two just happened rather than a word that covers
     * both and says neither.
     */
    const held = EquipControllerBase.claimAs(one, mode) === 'wield';
    // ⭐ In a fight, taking a thing up is a guarded beat by where it is
    // (D-W10-5); `wear`'s dressing step is unchanged.
    const seconds = held && MixinApi.isCombatant(giver) ? giver.handActSeconds(one) : 0;
    await this.guarded(giver, seconds, () => this.engage(one, context, giver, () => {
      EquipControllerBase.put(one, giver, mode, side);
      const on = !held && MixinApi.isWearable(one) ? one.sideWorn() : null;
      const where = on === null ? '' : `, on your ${on.side} ${on.part}`;
      // ⭐ How it sits is said as it goes on: a bad fit costs, and a cost
      // nobody is told about is the feed, not the mirror.
      const fit = !held && MixinApi.isWearable(one) ? one.fitPhrase(giver, 'worn') : '';
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(
          held
            ? Mml.compose`You wield ${Mml.thing(one)}.`
            : Mml.compose`You put on ${Mml.thing(one)}${where}.${fit === '' ? '' : ` ${fit}`}`,
        )
        .toPeers(
          held
            ? Mml.compose`${Mml.actor(giver)} wields ${Mml.thing(one)}.`
            : Mml.compose`${Mml.actor(giver)} puts on ${Mml.thing(one)}.`,
        )
        .send();
    }));
  }

  /**
   * ⚠ Hands-occupied while hauling: you cannot take up a weapon with a
   * cart handle in your fists. Keyed on the giver being THE HAULER — a
   * mounted rider whose horse hauls is not, so their hands stay free.
   *
   * ⭐ Gates the WIELD half only, and the verb is what says which half
   * this is. A cart in your hands does not stop you pulling a hood up —
   * and it does not stop you `wear`ing a gauntlet either, though it
   * absolutely stops you `wield`ing the same object.
   */
  private handsHauling(
    item: Stuff,
    mode: EquipMode,
    context: CommandContext,
    giver: Stuff,
  ): boolean {
    if (EquipControllerBase.claimAs(item, mode) !== 'wield') return false;
    if (!EquipControllerBase.handsOnCart(item, giver)) return false;
    if (!MixinApi.isHauling(giver)) return false;
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(
        Mml.compose`Your hands are full — you're pulling ${Mml.thing(giver.getHauledCart()!)}.`,
      )
      .send();
    context.note({
      kind: 'controller-rejected',
      reason: 'hands-hauling',
      detail: 'hauling',
    });
    return true;
  }

  // ── the whole kit ────────────────────────────────────────────────

  /**
   * ⭐ The list arrives already sorted innermost-outward, and each pass
   * still asks `canEquip` afresh: a piece the sort could not place —
   * because of something ALREADY on when the command started — becomes
   * legal the moment its blocker is dealt with. The walk ends when a
   * pass achieves nothing, which is either "all on" or "the rest
   * genuinely cannot go on".
   */
  protected async equipAll(
    pool: readonly Stuff[],
    context: CommandContext,
    giver: Stuff & Slotted & Attired,
  ): Promise<void> {
    // ⭐ What is already on your body is not "to put on" (C44): pooled, a
    // worn coat or a wielded sword came back as *"You leave X — nowhere
    // left to put it"*, its own slot reading as full.
    const remaining = pool.filter(
      (c) =>
        this.equippable(c) &&
        !(
          MixinApi.isSlottable(c) &&
          c.getOccupiedHost()?.stuffId === giver.stuffId &&
          // A thing merely HELD is still to put on (the flip, W7).
          !(MixinApi.isCarrying(giver) && giver.tierOf(c) === 'hand')
        ),
    );
    if (remaining.length === 0) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`You have nothing to put on.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'nothing-to-equip',
        detail: 'no wearable or wieldable in reach',
      });
      return;
    }
    /*
     * ⚠⚠ SORT BY LAYER DEPTH FIRST, innermost outward.
     *
     * "The ladder sorts itself" was an appealing idea and it is WRONG:
     * asking `wouldLayerViolate` repeatedly only works if the low bands
     * happen to be tried first. Put plate on before a shirt and the
     * shirt can never go under it — there is no retry that recovers,
     * because nothing takes the plate back off. A drive of exactly that
     * (a cuirass sitting before a shirt in the pack) dressed the actor
     * in the cuirass alone and left the shirt behind, "won't go on over
     * what you have on", which is true and useless.
     *
     * So the walk is ordered by the same `getLayerDepth()` the ladder
     * itself reads, and `wouldLayerViolate` stays as the per-item gate
     * for what the sort cannot know (what is ALREADY on).
     */
    // ⭐ And what goes on before what is taken up (size and carrying
    // D10/D16): a weapon is gripped once the gloves are on and the hands
    // are free, so a two-hander is claimed last.
    remaining.sort((a, b) => layerDepthOf(a) - layerDepthOf(b));
    const taken = remaining.filter((x) => EquipControllerBase.claimAs(x, 'either') === 'wield');
    remaining.splice(0, remaining.length, ...remaining.filter((x) => !taken.includes(x)), ...taken);
    EquipControllerBase.dressNext(remaining, [], [], context, giver);
    return Promise.resolve();
  }

  /**
   * ⚠⚠ Layers CHAIN; they do not loop.
   *
   * Each layer is an engagement occupying `hands`, so starting the next
   * one before the last has landed is an `engagement-conflict` — a loop
   * that fires them back to back dresses you in exactly one garment and
   * reports the rest as "your hands are full". (Measured: it did.) The
   * next layer therefore starts from the previous one's COMPLETION, and
   * `execute` returns as soon as the first is under way, because a
   * command must not block for the minutes a hauberk takes.
   *
   * ⭐ The ladder still sorts itself: each pass asks `canEquip` afresh,
   * so a piece that was blocked becomes legal the moment the thing it
   * was waiting on is on.
   */
  private static dressNext(
    remaining: Stuff[],
    worn: Stuff[],
    skipped: Array<[Stuff, SkipReason]>,
    context: CommandContext,
    giver: Stuff & Slotted & Attired,
  ): void {
    for (;;) {
      let next: Stuff | null = null;
      for (let i = 0; i < remaining.length; i++) {
        const item = remaining[i]!;
        const hauling =
          EquipControllerBase.claimAs(item, 'either') === 'wield' &&
          EquipControllerBase.handsOnCart(item, giver);
        const skip = hauling ? 'busy' : EquipControllerBase.canEquip(item, giver, 'either');
        if (skip === null) {
          next = item;
          remaining.splice(i, 1);
          break;
        }
        // ⚠ `layer` is not a refusal yet — it may come good once
        // something else is on. Anything else never will.
        if (skip !== 'layer') {
          skipped.push([item, skip]);
          remaining.splice(i, 1);
          i--;
        }
      }
      if (next === null) {
        // Nothing legal remains: whatever is left is ladder-blocked.
        for (const item of remaining) skipped.push([item, 'layer']);
        remaining.length = 0;
        EquipControllerBase.report(worn, skipped, context, giver);
        return;
      }
      const item = next;
      if (!MixinApi.isEngaged(giver)) {
        EquipControllerBase.put(item, giver, 'either');
        worn.push(item);
        continue; // no clock in play — keep going inline
      }
      const step = new DressingStep({
        actor: giver,
        durationMs: giver.donDurationMs(item),
        onComplete: () => {
          EquipControllerBase.put(item, giver, 'either');
          worn.push(item);
          EquipControllerBase.dressNext(remaining, worn, skipped, context, giver);
        },
        onAbort: () => {
          // ⭐ What went on stays on. The stack is just shorter, and the
          // report says what never got its turn.
          for (const left of remaining) skipped.push([left, 'busy']);
          remaining.length = 0;
          EquipControllerBase.report(worn, skipped, context, giver);
        },
      });
      const result = SchedulerApi.start(step);
      if (result.ok && result.status === 'completed-sync') continue;
      if (result.ok) return; // the chain resumes at completion
      skipped.push([item, 'busy']);
      for (const left of remaining) skipped.push([left, 'busy']);
      remaining.length = 0;
      EquipControllerBase.report(worn, skipped, context, giver);
      return;
    }
  }

  /**
   * ⚠ ONE scene for the whole act, and a second line for what was
   * passed over. Six pieces must not spam the room with six lines, and
   * a silent omission is worse than any refusal.
   */
  private static report(
    worn: readonly Stuff[],
    skipped: ReadonlyArray<readonly [Stuff, SkipReason]>,
    context: CommandContext,
    giver: Stuff & Slotted & Attired,
  ): void {
    const names = worn.map((w) => w.getPresentation()).join(', ');
    const scene = MessageApi.scene(giver).topic(TOPIC);
    if (worn.length > 0) {
      scene
        .toSelf(Mml.compose`You dress: ${names}.`)
        .toPeers(Mml.compose`${Mml.actor(giver)} gets dressed.`);
    } else {
      scene.toSelf(Mml.compose`You put nothing on.`);
    }
    scene.send();

    /*
     * ⚠⚠ A skip is a CAVEAT, not a rejection. `equip` that got five of
     * six pieces on SUCCEEDED — and emitting `controller-rejected` for
     * the sixth would tell every consumer of the envelope that the act
     * failed. The line says what was left and why; the notes stay clean.
     * (This is the shipped `wear set` contract, which had it right: "a
     * partial dress is a success with a caveat".)
     */
    void context;
    for (const [item, reason] of skipped) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(
          Mml.compose`You leave ${Mml.thing(item)} — ${SKIP_PHRASE[reason]}.`,
        )
        .send();
    }
  }

  // ── one item ─────────────────────────────────────────────────────

  /** Is this something the dressing verbs have any business touching? */
  private equippable(item: Stuff): boolean {
    return MixinApi.isWearable(item) || MixinApi.isWieldable(item);
  }

  /**
   * ⭐ Which way this object goes on under the invoked verb — the one
   * place the three grammars actually diverge.
   *
   * `wear` and `wield` each insist on their own mixin and answer `null`
   * for anything else (the view's `requires:` refuses those long before
   * they reach here; this is the belt to that braces). Bare `equip`
   * prefers WORN when a thing is both, which is the shipped precedence
   * — `getSlotClaim` was already read off `Wearable` first — and reads
   * right: a gauntlet you `equip` alongside a sword should end up on
   * your hand, not instead of the sword.
   */
  private static claimAs(item: Stuff, mode: EquipMode): 'wear' | 'wield' | null {
    const wearable = MixinApi.isWearable(item);
    const wieldable = MixinApi.isWieldable(item);
    if (mode === 'wear') return wearable ? 'wear' : null;
    if (mode === 'wield') return wieldable ? 'wield' : null;
    return wearable ? 'wear' : wieldable ? 'wield' : null;
  }

  /**
   * The gates, in the order the old `wear` applied them. Returns the
   * reason it cannot go on, or `null` when it can.
   */
  private static canEquip(
    item: Stuff,
    giver: Stuff & Slotted & Attired,
    mode: EquipMode,
    side?: BodySide,
  ): SkipReason | null {
    // ⭐ Already on: the FIRST gate (C43). Asked after the slot gate it was
    // unreachable — a worn thing's own slot reads as occupied — and the
    // player was told *"Your torso is occupied"* about the apron on it.
    if (giver.wornStack().some((w) => w.stuffId === item.stuffId)) return 'worn';
    const as = EquipControllerBase.claimAs(item, mode);
    if (as === null) return 'no-slots';
    const plan = SpeciesApi.tryGetBodyPlanPath(giver);
    if (!plan) return 'no-slots';
    const slots = EquipControllerBase.slotsFor(item, plan, as, giver, side);
    if (slots.length === 0) return 'no-slots';
    if (as === 'wield' && MixinApi.isCarrying(giver)) {
      // ⭐ Two hands by weight or length: the other hand must be free too,
      // and what holds it is named (a shield, a lantern) — the body's call.
      const no = giver.wieldPlanFor(item, EquipControllerBase.slotsFor(item, plan, as));
      if (!no.ok && no.reason === 'too-heavy') return 'heavy';
      if (!no.ok && no.reason === 'hands-needed') return 'hands';
    }
    // ⚠ The impossible fit is a HARD refusal, independent of the ladder:
    // a coat cut for a halfling fails on a NUMBER, so a heavy human and
    // a light dragonborn shade into each other correctly.
    //
    // ⭐ Both gates are the WORN reading's. A gauntlet taken up in the
    // hand is not covering anything, so neither fit nor the ladder has
    // anything to say about it.
    if (as === 'wear' && MixinApi.isWearable(item)) {
      // The garment obeys the fit dial (`FitReading.refused`).
      if (item.fitOn(giver).refused) return 'fit';
      if (giver.wouldLayerViolate(item)) return 'layer';
    }
    for (const slot of slots) if (giver.isSlotFull(slot)) return 'slot-full';
    // ⭐⭐ **The body's own refusal, and it is the LAST gate** — after fit,
    // after the ladder, after occupancy, because those are facts about the
    // garment and this is a fact about you. `occupyAll` already refused a
    // broken hand by throwing, inside a `try` whose `catch` discarded the
    // reason; the player got a bare failure with no cause. Asking first is
    // what lets the refusal name the wound.
    if (MixinApi.isVitals(giver)) {
      for (const slot of slots) {
        if (!giver.canGrip(slot)) return 'cannot-grip';
      }
    }
    return null;
  }

  /**
   * The slots this object claims on that body, asked of the face the
   * verb selected.
   *
   * ⚠ On something composing BOTH mixins the two faces read the same
   * `slotClaims` field, so today they answer the same — the split is
   * not what decides where a gauntlet lands. What the verb actually
   * decides is in {@link EquipControllerBase.canEquip}: the fit gate and the
   * covering ladder are the WORN reading's alone, and the hauling
   * refusal is the HELD reading's. Asking the selected face here keeps
   * the two readings from quietly becoming one call site if the mixins
   * ever diverge.
   */
  private static slotsFor(
    item: Stuff,
    plan: string,
    as: 'wear' | 'wield',
    holder?: Stuff,
    side?: BodySide,
  ): readonly string[] {
    if (as === 'wear') {
      const claim = MixinApi.isWearable(item) ? item.claimsFor(plan, side) : null;
      return claim?.ok ? claim.slots : [];
    }
    const claim = MixinApi.isWieldable(item) ? item.getSlotClaim(plan) : [];
    // ⭐ With a holder, a load that takes two hands in ITS grip (size and
    // carrying D10 — heavy or long against this body) claims a second
    // hand beside the authored one: the ogre's greatsword is one hand,
    // the gnome's longsword two.
    const planned = holder !== undefined && MixinApi.isCarrying(holder) ? holder.wieldPlanFor(item, claim) : null;
    return planned !== null && planned.ok ? planned.slots : claim;
  }

  /**
   * ⭐ Would taking `item` up need hands a cart's handles hold (size and
   * carrying D18)? Keyed on the giver being THE HAULER — a rider whose
   * horse hauls keeps their hands — and on the hands the cart takes
   * (`Carrying.freeHands` already subtracts them).
   */
  private static handsOnCart(item: Stuff, giver: Stuff): boolean {
    if (!MixinApi.isHauling(giver) || !giver.isHitched()) return false;
    if (!MixinApi.isCarrying(giver)) return true;
    const plan = SpeciesApi.tryGetBodyPlanPath(giver) ?? '';
    const planned = giver.wieldPlanFor(item, EquipControllerBase.slotsFor(item, plan, 'wield'));
    return !planned.ok && planned.reason === 'hands-on-cart';
  }

  /**
   * Claim the slots. Atomic via `occupyAll`.
   *
   * ⚠⚠ STATIC, and so are the reads it makes: it runs in a dressing
   * step's COMPLETION, and a controller is one ephemeral clone per
   * execution, destructed the moment `execute` returns — a completion
   * calling back into the instance runs on a destroyed Stuff and the proxy
   * answers with a silent no-op (FireController's lesson). Found by the
   * rubber drive: *"You put on a pair of stout leather boots."* — and the
   * feet slot stayed empty.
   */
  private static put(item: Stuff, giver: Stuff & Slotted & Attired, mode: EquipMode, side?: BodySide): void {
    const plan = SpeciesApi.tryGetBodyPlanPath(giver) ?? '';
    const as = EquipControllerBase.claimAs(item, mode);
    const slots = as === null ? [] : EquipControllerBase.slotsFor(item, plan, as, giver, side);
    // ⭐ Out of the hand it was held in, then on (size and carrying W7): a
    // held coat is put on, a held sword moved to the hand it is wielded in.
    // One call (finalize R6, P11): the body's explicit "occupy these slots"
    // act moves it onto the body and out of any slot it held there first.
    if (!MixinApi.isContainable(item) || !MixinApi.isSlottable(item)) {
      throw new Error(`EquipControllerBase.put: ${item.stuffId} cannot be seated (equippable said it could)`);
    }
    giver.seatInSlots(item, [...slots]);
  }

  /**
   * ⚠ The single-item refusals keep the SHIPPED reason strings —
   * `fit-impossible`, `layer-order`, `wrong-fit`, and the `slot-occupied`
   * note kind. Those are envelope contract that consumers and tests read;
   * collapsing four verbs into one is no reason to rename the answers
   * they gave.
   */
  private refuseOne(
    item: Stuff,
    reason: SkipReason,
    mode: EquipMode,
    context: CommandContext,
    giver: Stuff & Slotted & Attired,
    side?: BodySide,
  ): void {
    if (reason === 'worn') {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`You already have ${Mml.thing(item)} on.`)
        .send();
      context.note({ kind: 'controller-rejected', reason: 'already-worn', detail: item.getPresentation() });
      return;
    }
    if (reason === 'slot-full') {
      const plan = SpeciesApi.tryGetBodyPlanPath(giver) ?? '';
      const as = EquipControllerBase.claimAs(item, mode);
      const slots = as === null ? [] : EquipControllerBase.slotsFor(item, plan, as, undefined, side);
      const full = slots.find((sl) => giver.isSlotFull(sl)) ?? 'slot';
      // ⭐ A full HAND names what holds it (size and carrying D16): a
      // shield beside a two-hander is refused naming the two-hander.
      const holding = giver.handSlots().includes(full) ? [...giver.getOccupants(full)][0] ?? null : null;
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(
          holding !== null
            ? Mml.compose`Your hand is full — you're holding ${Mml.thing(holding)}.`
            : Mml.compose`Your ${full} is occupied.`,
        )
        .send();
      context.note({
        kind: 'slot-occupied',
        host: MessageApi.refOf(giver),
        slot: full,
      });
      return;
    }
    if ((reason === 'hands' || reason === 'heavy') && MixinApi.isCarrying(giver)) {
      // ⭐ The body's own refusal, worded — never one made up to be worded.
      const plan = SpeciesApi.tryGetBodyPlanPath(giver) ?? '';
      const as = EquipControllerBase.claimAs(item, mode) ?? 'wield';
      const planned = giver.wieldPlanFor(item, EquipControllerBase.slotsFor(item, plan, as));
      const words = planned.ok
        ? (reason === 'heavy' ? "That's more than you can lift." : 'That takes both hands.')
        : this.carryRefusalWords(giver, planned);
      MessageApi.scene(giver).topic(TOPIC).toSelf(Mml.text(words)).send();
      context.note({
        kind: 'controller-rejected',
        reason: reason === 'heavy' ? 'too-heavy' : 'hands-needed',
        detail: item.getPresentation(),
      });
      return;
    }
    if (reason === 'cannot-grip') {
      // ⭐ Name the part AND the wound. *"You can't do that"* is the answer
      // that makes a player stop trusting the model; *"your left hand
      // cannot grip — a fracture of body.arm.left.hand"* is one they can
      // act on, and it tells them the refusal will lift when it heals.
      const plan = SpeciesApi.tryGetBodyPlanPath(giver) ?? '';
      const as = EquipControllerBase.claimAs(item, mode);
      const slots = as === null ? [] : EquipControllerBase.slotsFor(item, plan, as, undefined, side);
      const why = MixinApi.isVitals(giver)
        ? slots
            .map((sl) => giver.slotRefusalReason(sl))
            .find((r): r is string => r !== null)
        : undefined;
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(
          why !== undefined
            ? Mml.compose`You cannot take up ${Mml.thing(item)} — ${why}.`
            : Mml.compose`You cannot take up ${Mml.thing(item)}.`,
        )
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'cannot-grip',
        detail: why ?? item.getPresentation(),
      });
      return;
    }
    // ⚠ `wield`'s shipped no-slots line was about HANDS, not the body,
    // and it stays that way: "doesn't fit your body" about a sword is
    // the kind of answer that makes a player doubt the model.
    const held = EquipControllerBase.claimAs(item, mode) === 'wield';
    const line =
      reason === 'fit'
        ? Mml.compose`${Mml.thing(item)} was not cut for a body like yours — it will not go on.`
        : reason === 'layer'
          ? Mml.compose`${Mml.thing(item)} won't go on over ${this.outermostInWay(item, giver)}.`
          : held
            ? Mml.compose`${Mml.thing(item)} doesn't fit your hands.`
            : Mml.compose`${Mml.thing(item)} doesn't fit your body.`;
    MessageApi.scene(giver).topic(TOPIC).toSelf(line).send();
    context.note({
      kind: 'controller-rejected',
      reason:
        reason === 'fit'
          ? 'fit-impossible'
          : reason === 'layer'
            ? 'layer-order'
            : 'wrong-fit',
      detail: item.getPresentation(),
    });
  }

  /**
   * What the ladder refusal NAMES — so the line says what is in the way
   * rather than just "no". Falls back to a bare phrase if the stack has
   * gone empty between the check and the read.
   */
  private outermostInWay(item: Stuff, giver: Stuff & Slotted & Attired): string {
    const outer = [...giver.wornStack()][0] as unknown as Stuff | undefined;
    void item;
    return outer && MixinApi.isPerceptible(outer)
      ? outer.getPresentation()
      : 'what you already have on';
  }

  // ── the engagement ───────────────────────────────────────────────

  /** Start a dressing step; the effect lands at ITS completion. */
  private engage(
    item: Stuff,
    context: CommandContext,
    giver: Stuff & Slotted & Attired,
    onComplete: () => void,
  ): Promise<void> {
    if (!MixinApi.isEngaged(giver)) {
      onComplete();
      return Promise.resolve();
    }
    const step = new DressingStep({
      actor: giver,
      durationMs: giver.donDurationMs(item),
      onComplete,
    });
    const result = SchedulerApi.start(step);
    if (result.ok) {
      if (result.status !== 'completed-sync') context.note(result.note);
      return Promise.resolve();
    }
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(Mml.compose`Your hands are busy with something else.`)
      .send();
    context.note({
      kind: 'controller-rejected',
      reason: 'busy',
      detail: item.getPresentation(),
    });
    return Promise.resolve();
  }

  // ── the pool ─────────────────────────────────────────────────────

  /**
   * What `equip` may reach. Inventory by default; `--from <container>`
   * pulls the goods out first, because a slot claim wants the thing in
   * your hands (`occupyAll` claims off the wearer's own contents).
   */
  protected async pool(
    model: EquipModel,
    context: CommandContext,
    giver: Stuff & Slotted & Attired,
  ): Promise<readonly Stuff[] | null> {
    if (!MixinApi.isContainer(giver)) return [];
    const source = model.from?.stuff ?? null;
    if (source === null) return PerceptionApi.perceived(giver, giver.getContents());
    if (!MixinApi.isContainer(source)) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`You can't take anything out of ${Mml.thing(source)}.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'not-a-container',
        detail: source.getPresentation(),
      });
      return null;
    }
    // ⭐ Draw only what is being asked for: the named thing, or every
    // equippable in there for the bare form.
    //
    // ⭐⭐ And only what could go on (controller-liquidity D10, C42): every
    // refusal before every write. A piece the body refuses outright — no
    // slot for it, the wrong fit, a hand that cannot grip — stays in the
    // wardrobe; it used to come out into your hands and THEN be refused.
    // A piece blocked only by ORDER (the layer under it, a slot a lower
    // layer frees) still comes out, because the ladder dresses it next.
    const mode = this.mode();
    const wanted = PerceptionApi.perceived(giver, source.getContents()).filter((c) => {
      if (!this.equippable(c)) return false;
      if (model.target?.stuff && c !== model.target.stuff) return false;
      const skip = EquipControllerBase.canEquip(c, giver, mode);
      return skip === null || (!model.target?.stuff && (skip === 'layer' || skip === 'slot-full'));
    });
    for (const item of wanted) {
      if (!MixinApi.isContainable(item)) continue;
      // ⭐ Handed out of the wardrobe (the flip, W7): what can go on now
      // goes straight on by its claim; the rest comes to you — `move`
      // routes it (a hand, a pocket, a bag, else set down at your feet,
      // said so — owner, 2026-11-15).
      const now = EquipControllerBase.canEquip(item, giver, mode) === null;
      const plan = SpeciesApi.tryGetBodyPlanPath(giver);
      const claim = now && plan !== null && MixinApi.isWearable(item) ? [...item.getSlotClaim(plan)] : [];
      if (claim.length > 0 && MixinApi.isSlottable(item)) giver.seatInSlots(item, claim);
      else ContainmentApi.move(item as Stuff & Containable, giver);
    }
    return PerceptionApi.perceived(giver, giver.getContents());
  }
}

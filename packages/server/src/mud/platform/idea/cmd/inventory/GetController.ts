/**
 * GetController — pick up objects from the location.
 *
 * Mirror of `DropController` shape — see that file for the two-path
 * pattern (whole-set vs quantity-bearing). Source for `get` is the
 * location's contents, destination is the giver's inventory.
 *
 * v1 envelope stub: notes from `StackableApi.applyQuantity` are
 * folded into the `summary` inline. Future response-envelope work
 * threads them through `ctx.note(...)` instead.
 */

import { GrammarApi } from '../../../../api/grammar';
import { CommandController } from '../../../../lib/command/CommandController';
import type {
  CommandContext,
  CommandModel,
  } from '../../../../api/command';
import type { MqlManyResult, MqlOneResult } from '../../../../api/mql';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { Carrying, ReadiedOutcome } from '../../../../lib/slot/Carrying';
import type { ArrivalRefusal, Container } from '../../../../lib/spatial/Container';
import type { Portioned } from '../../../../lib/craft/Portioned';
import { ContainmentApi, ContainmentError } from '../../../../api/containment';
import { Refusal } from '../../../../lib/errors';
import { StackableApi, type ApplyQuantityResult } from '../../../../api/stackable';
import { MessageApi } from '../../../../api/message';
import { MixinApi } from '../../../../api/mixin';
import { Mml } from '../../../../api/mml';
import { ConditionApi } from '../../../../api/condition';
import { Touch } from '../../../../lib/perception/Touch';
import type { Adornment } from '../../../../lib/boundary/Adornment';
import { PerceptionApi } from '../../../../api/perception';
import { ProxyApi } from '../../../../api/proxy';

interface GetModel extends CommandModel {
  targets: MqlManyResult;
  /** `from <holder>` / `off <surface>` — narrows the targets to what it holds. */
  source?: MqlOneResult;
}

interface GetPayload {
  operand: Stuff;
  applied: number;
}

export default class GetController extends CommandController<GetModel> {
  /** The body refused one candidate this dispatch; the rest are not asked. */
  private bodyRefused = false;
  /**
   * What the goods lie in refused one of them this dispatch, and said why
   * (sanitation W9): it is said once — a second refused match is tried
   * silently, and no *Nothing picked up.* follows (two scarves in the
   * lost-and-found box are one *That isn't yours.*).
   */
  private containerRefused = false;

  async execute(
    model: GetModel,
    context: CommandContext
  ): Promise<void> {
    const { quantity, raw } = model.targets;
    const giver = context.commandGiver;
    // ⭐ `get X from Y`: the targets already bound everything here that
    // answers to X (one level into open containers); the source keeps
    // only what Y holds — in it, or on it.
    const source = model.source?.stuff ?? null;
    if (model.source && !source) {
      MessageApi.scene(giver)
        .topic('sense.survey')
        .toSelf(Mml.compose`You don't see any '${model.source.raw}' here.`)
        .send();
      context.note({ kind: 'empty-result', field: 'source', query: model.source.raw });
      return;
    }
    // ⭐ *A slice* is not a thing until it is taken: the pizza answers for its
    // own portions before anything loose is looked for (food-and-drink D69).
    const portions = source && MixinApi.isPortioned(source) ? source.portionsAsked(raw, quantity) : null;
    if (source && MixinApi.isPortioned(source) && portions !== null) {
      return this.takePortions(source, portions, context);
    }
    let stuff = source
      ? model.targets.stuff.filter((s) => GetController.heldBy(s, source))
      : model.targets.stuff;
    // ⭐ From ANOTHER body (size and carrying D24a, the drive's step 15):
    // the room's pool never reaches into a person, so what you name on
    // them is looked for among what you perceive on them — what they hold
    // and show, and what you FOUND there by searching. A body that can
    // resist (conscious) will not be robbed; one that cannot is.
    if (source && source.isAgent() && source.stuffId !== giver.stuffId && stuff.length === 0) {
      // ⚠ ANYWHERE on them, not one level down (finalize drive run 15,
      // step 15): since W9 a pocket's contents are its garment's, so the
      // letter a search found in a coat's inner pocket is the coat's, and a
      // top-level read answered "You don't find any 'letter'". What you
      // perceive is the gate — a find is belief's, held only by its finder.
      const onThem = (MixinApi.isContainer(source) ? source.getDeepContents() : []).filter((t) => PerceptionApi.perceives(giver, t));
      // ⭐ By what the GIVER perceives, through the one rule (naming
      // overhaul D-C5); alike things all answer.
      const named = GrammarApi.nameAmong(
        raw,
        onThem.map((t) => ({ value: t, keywords: t.perceivedKeywordsFor(giver).map((k) => k.toLowerCase()), title: t.describeFor(giver) })),
      );
      stuff = named.kind === 'one' ? [named.one] : named.kind === 'tie' ? named.tie : [];
      const resists = MixinApi.isVitals(source) ? source.searchRefusal(giver) : null;
      if (resists !== null && stuff.length > 0) {
        MessageApi.scene(giver).topic('sense.survey').toSelf(Mml.compose`${Mml.actor(source)} won't let you.`).send();
        context.note({ kind: 'controller-rejected', reason: resists.reason, detail: source.getPresentation() });
        return;
      }
      if (stuff.length > 0 && MixinApi.isCarrying(giver)) return this.takeFromBody(giver, source, stuff, context);
    }
    // ⭐ Shut means shut (D-W10-12): nothing in a shut thing is perceived,
    // so nothing is named — the refusal names the next command, as `put`'s
    // and the reach gate's do (finalize drive, step 14b: it read *"You
    // don't find any 'pistol' in a canvas backpack"*, as if looked in).
    if (source && stuff.length === 0 && !source.isAgent() && MixinApi.isSealable(source) && !source.isOpen()) {
      const kw = (MixinApi.isPerceptible(source) ? source.getPrimaryKeyword() : undefined) ?? source.presentationPhrase().bare();
      MessageApi.scene(giver)
        .topic('sense.survey')
        .toSelf(Mml.compose`${Mml.thing(source)} is shut — \`open ${kw.includes(' ') ? `"${kw}"` : kw}\` first.`)
        .send();
      context.note({ kind: 'controller-rejected', reason: 'shut', detail: `${source.getPresentation()} is closed` });
      return;
    }
    if (source && stuff.length === 0) {
      MessageApi.scene(giver)
        .topic('sense.survey')
        .toSelf(Mml.compose`You don't find any '${raw}' in ${Mml.thing(source)}.`)
        .send();
      context.note({ kind: 'empty-result', field: 'targets', query: raw });
      return;
    }
    if (!MixinApi.isContainer(giver)) {
      throw new Error(
        `GetController: commandGiver ${giver.stuffId} is not a Container`
      );
    }
    // ⭐ From something on you — your belt, a pocket, the pouch on your
    // belt — it comes to hand (size and carrying W7-d; the drive's `get
    // lantern from belt`, the way's own `get <it> from <host>` advice).
    if (source && MixinApi.isCarrying(giver) && giver.tierOf(source) !== 'elsewhere') {
      return this.bringOut(giver, stuff, context);
    }

    // `giver` is narrowed to `Stuff & Container`; carry the inventory
    // / location snapshots into both paths so neither has to re-cast.
    const inventory = PerceptionApi.perceived(giver, giver.getContents());
    // Defensive: placeless avatars are blocked at the inbound gate, so a
    // real `get` always has a location by the time the controller runs.
    if (!context.location) return;
    if (!quantity) {
      return this.executeWholeSet(stuff, inventory, raw, context);
    }

    // ⭐ The controller checks STATE; it does not rebuild the binder's
    // pool. The scope already resolved which objects `raw` names — all
    // that is left is whether each one is takeable from here, which is
    // one question with one owner: `PerceptionApi.canReach`. It knows
    // about open containers, so the rack's coupe and the stock's keg
    // answer true without this file knowing what a container is.
    // ⚠ ONE reach walk for the whole list — never `canReach` per
    // candidate. Each `canReach` re-walks the room and one level into
    // every open container AND pays a call-security stack capture, so
    // the per-candidate form is quadratic: a live drive found 96.5% of
    // the server's CPU in this controller, with `get produce` binding
    // every item in an open floor stock.
    const reachable = PerceptionApi.reachableAmong(giver, stuff);
    // ⭐ A bolted-down thing is not a CANDIDATE for picking up, so it
    // must not consume the quantity slot. `get 1 crowsfoot` matches both
    // the crowsfoot stock and the crowsfoot bottles standing in it — and
    // spending the one slot on the immovable counter, then reporting
    // `fixed-in-place`, is not what was asked. Filter them out and take
    // the bottle. (If EVERY match is fixed there is nothing to take, and
    // the whole-set branch below says so by name.)
    const candidates = reachable.filter(
      (s) =>
        !this.isFixed(s) &&
        !inventory.some((it) => it.stuffId === s.stuffId)
    );
    if (candidates.length === 0 && reachable.some((s) => this.isFixed(s))) {
      return this.declineAllFixed(reachable, raw, context);
    }

    const result = await StackableApi.applyQuantity<GetPayload>(
      candidates,
      quantity,
      async (operand, applied) => {
        if (!(await this.pickUpOperand(operand, context))) {
          // Lift gate declined this operand — the decline scene + note
          // already fired in `pickUpOperand`; report it as a non-applied
          // result so stack skips it.
          return { ok: false, reason: 'too-heavy-to-lift' };
        }
        return { ok: true, payload: { operand, applied } };
      },
      { field: 'targets', query: raw }
    );

    return this.renderResult(result, raw, context);
  }

  private async executeWholeSet(
    targets: Stuff[],
    inventory: readonly Stuff[],
    raw: string,
    context: CommandContext
  ): Promise<void> {
    if (targets.length === 0) {
      MessageApi.scene(context.commandGiver)
        .topic('sense.survey')
        .toSelf(Mml.compose`You don't see any '${raw}' here.`)
        .send();
      context.note({ kind: 'empty-result', field: 'targets', query: raw });
      return;
    }
    const pickedNames: string[] = [];
    // ⚠ Same rule, one walk — see the note in `execute`.
    const reachable = PerceptionApi.reachableAmong(
      context.commandGiver,
      targets,
    );
    const takeable = reachable.filter((s) => !this.isFixed(s));
    if (takeable.length === 0 && reachable.length > 0) {
      return this.declineAllFixed(reachable, raw, context);
    }
    // ⭐ `get all` must not shout at the wall. A fixture the actor may
    // not take down is dropped from the sweep SILENTLY — the same
    // courtesy `isFixed` gets — because the bar's four neon signs are
    // not four refusals owed to somebody who typed `get all`. It is
    // still refused *by name* below when it was the thing they asked
    // for: an empty allowed-set with blocked fixtures in it says so.
    const allowed: Stuff[] = [];
    const blocked: Stuff[] = [];
    for (const t of takeable) {
      if (
        MixinApi.isAdornment(t) &&
        t.getAdornedTo() &&
        !(await t.mayTakeDown(context.commandGiver))
      ) {
        blocked.push(t);
      } else {
        allowed.push(t);
      }
    }
    if (allowed.length === 0 && blocked.length > 0) {
      return this.declineFixture(blocked[0]!, raw, context);
    }
    for (const target of allowed) {
      if (inventory.some((item) => item.stuffId === target.stuffId)) {
        continue;
      }
      if (await this.pickUpOperand(target, context)) {
        pickedNames.push(target.getPresentation());
      }
    }
    if (pickedNames.length === 0 && !this.containerRefused) {
      MessageApi.scene(context.commandGiver)
        .topic('sense.survey')
        .toSelf(Mml.compose`Nothing picked up.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'nothing-picked-up',
        detail: 'nothing picked up',
      });
      return;
    }
    return;
  }

  /** `get slice from pizza`: the whole hands over a portion, or says why not. */
  private async takePortions(whole: Stuff & Portioned, count: number, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const seconds = MixinApi.isCombatant(giver) ? giver.handActSeconds(whole) : 0;
    const what = whole.wholeWord();
    await this.guarded(giver, seconds, async () => {
      for (let i = 0; i < count; i++) {
        // The last of it went, to this hand or to another.
        if (whole.isDestroyed()) return this.refuse(context, { ok: false, reason: 'none-left', facts: { what } });
        if (!(await this.takeOnePortion(whole, context))) return;
      }
    });
  }

  private async takeOnePortion(whole: Stuff & Portioned, context: CommandContext): Promise<boolean> {
    const giver = context.commandGiver;
    const taken = await whole.takeAway(giver);
    if (taken.ok) {
      const what = taken.portion.presentationPhrase();
      MessageApi.scene(giver)
        .topic('sense.survey')
        .toSelf(
          taken.torn
            ? Mml.compose`You pull off ${GrammarApi.phrase(`ragged ${what.bare()}`).indefinite()}.`
            : Mml.compose`You take ${what.indefinite()}.`,
        )
        .toPeers(Mml.compose`${Mml.actor(giver)} takes ${what.indefinite()}.`)
        .send();
      this.burnOnGrab(taken.portion, giver);
      return true;
    }
    switch (taken.reason) {
      case 'fixed-in-place':
        this.declineAllFixed([whole], whole.getPresentation(), context);
        return false;
      case 'refused-by-container':
        this.declineVeto(taken.facts.said, context);
        return false;
      case 'too-heavy-to-lift':
        this.declineWeight(whole, context);
        return false;
      case 'cannot-carry':
        this.declineCarry(whole, taken.facts.why, context);
        return false;
      default:
        this.refuse(context, taken);
        return false;
    }
  }

  /** `get X from <a body that cannot stop you>`: each is received, or the carrier says why not. */
  private takeFromBody(giver: Stuff & Container & Carrying, body: Stuff, things: readonly Stuff[], context: CommandContext): void {
    for (const thing of things) {
      if (!MixinApi.isContainable(thing)) continue;
      // ⭐ `get` carries (owner, 2026-11-15): the routing would only set it
      // down, so it is refused and stays where it is.
      const refused = giver.wouldSetDown(thing);
      if (refused !== null) {
        MessageApi.scene(giver).topic('act.deed').toSelf(Mml.text(this.carryRefusalWords(giver, refused))).send();
        context.note({ kind: 'controller-rejected', reason: refused.reason, detail: thing.getPresentation() });
        return;
      }
      ContainmentApi.move(thing, giver);
      MessageApi.scene(giver)
        .topic('act.deed')
        .toSelf(Mml.compose`You take ${Mml.thing(thing)} from ${Mml.actor(body)}.`)
        .toPeers(Mml.compose`${Mml.actor(giver)} takes something from ${Mml.actor(body)}.`)
        .send();
    }
  }

  /** `get X from <a thing on you>`: each comes to hand, or the body says why not. */
  private bringOut(giver: Stuff & Carrying, things: readonly Stuff[], context: CommandContext): void {
    for (const thing of things) {
      // ⭐ `ready` — into a free hand now, or (in a fight) the guarded beat
      // priced by the holder, refused BEFORE the beat when hands are in the
      // way (D-W10-3/-5).
      const out = giver.ready(thing);
      if (out === null) {
        MessageApi.scene(giver)
          .topic('act.deed')
          .toSelf(Mml.compose`You reach for ${Mml.thing(thing)} — your guard drops.`)
          .toPeers(Mml.compose`${Mml.actor(giver)} reaches for something.`)
          .send();
        return;
      }
      if (out.ok) {
        const words = this.drawWords(out);
        if (words !== null && MixinApi.isSensor(giver)) {
          MessageApi.scene(giver)
            .topic('act.deed')
            .toSelf(Mml.text(words.self))
            .toPeers(Mml.compose`${Mml.actor(giver)} ${Mml.text(words.peer)}.`)
            .send();
        }
        continue;
      }
      MessageApi.scene(giver).topic('act.deed').toSelf(Mml.text(this.carryRefusalWords(giver, out))).send();
      context.note({ kind: 'controller-rejected', reason: out.reason, detail: thing.getPresentation() });
      return;
    }
  }

  /**
   * ⭐ A thing drawn into a free hand, in words (D-W10-3): *"You pull out
   * your compass from your belt pouch."* / *"You draw your sword."* `null`
   * when nothing moved. Nothing else moved — nothing is put away for you.
   */
  private drawWords(out: ReadiedOutcome): { self: string; peer: string } | null {
    if (!out.moved) return null;
    const bare = (x: Stuff): string => x.presentationPhrase().bare();
    const at = out.from;
    if (at.container !== null && MixinApi.isContainer(at.container) && !at.container.isAgent() && at.container.getShapedTo() !== null) {
      return { self: `You draw your ${bare(out.item)}.`, peer: `draws ${out.item.presentationPhrase().indefinite()}` };
    }
    let where: string | null = null;
    if (at.host !== null) {
      const host = bare(at.host);
      const named = at.region !== null && MixinApi.isPlacing(at.host) && at.host.namedRegions().includes(at.region);
      where = named ? `your ${host}${host.endsWith('s') ? "'" : "'s"} ${at.region}` : `your ${host}`;
    } else if (at.container !== null) where = `your ${bare(at.container)}`;
    else if (at.slot !== null) where = `your ${at.slot.split(':')[0]}`;
    return {
      self: where !== null ? `You pull out your ${bare(out.item)} from ${where}.` : `You pull out your ${bare(out.item)}.`,
      peer: `pulls out ${out.item.presentationPhrase().indefinite()}`,
    };
  }

  /** Is `s` in `holder`, or placed on it? */
  private static heldBy(s: Stuff, holder: Stuff): boolean {
    if (!MixinApi.isContainable(s)) return false;
    return (
      s.getContainer()?.stuffId === holder.stuffId ||
      s.getPlacement()?.host.stuffId === holder.stuffId
    );
  }

  /**
   * Bolted down: not a candidate for picking up.
   *
   * ⚠ Read off the RAW target. This runs once per candidate, and
   * `get produce` on a floor stock binds hundreds — every proxied call
   * pays the call-security gate, and the gate captures a JS stack. The
   * eager form (`MixinApi.isContainable(s) && s.isFixedInPlace()`) was
   * two gated calls per candidate and put `GetController` back at 36%
   * of the server within one boot of my adding it.
   *
   * Safe to read raw here on both counts: `fixedInPlace` is plain state
   * with no shadow that could legitimately disagree (a polymorph does
   * not un-bolt a basin), and `get.yaml` requires `ContainableMixin` on
   * its targets, so the mixin check the gate was paying for is already
   * guaranteed by the arg spec.
   */
  private isFixed(s: Stuff): boolean {
    const raw = ProxyApi.unwrap(s) as unknown as {
      isFixedInPlace?: () => boolean;
    };
    return raw.isFixedInPlace?.() === true;
  }

  /**
   * Everything the words named is bolted down. Say THAT — "you don't see
   * any 'basin' here" would be a lie about a basin standing right there.
   */
  private declineAllFixed(
    matches: readonly Stuff[],
    raw: string,
    context: CommandContext,
  ): void {
    const first = matches.find((s) => this.isFixed(s)) ?? matches[0]!;
    MessageApi.scene(context.commandGiver)
      .topic('sense.survey')
      .toSelf(Mml.compose`${Mml.thing(first)} is fixed in place.`)
      .send();
    context.note({
      kind: 'controller-rejected',
      reason: 'fixed-in-place',
      detail: raw,
    });
  }

  /**
   * Refuse one fixture by name: it is up there on purpose and it is not
   * the actor's to take down.
   */
  private declineFixture(
    fixture: Stuff,
    raw: string,
    context: CommandContext,
  ): void {
    context.note({
      kind: 'controller-rejected',
      reason: 'not-yours-to-take-down',
      detail: raw,
    });
    MessageApi.scene(context.commandGiver)
      .topic('sense.survey')
      .toSelf(
        Mml.compose`${Mml.thing(fixture)} is fixed to the wall, and it isn't yours to take down.`,
      )
      .send();
  }

  private renderResult(
    result: ApplyQuantityResult<GetPayload>,
    raw: string,
    context: CommandContext,
  ): void {
    for (const note of result.notes) {
      // Stack already constructed canonical-shape notes — forward
      // straight through. Prose for the kinds that the controller
      // surfaces to the player rides alongside.
      context.note(note);
      switch (note.kind) {
        case 'empty-result':
          MessageApi.scene(context.commandGiver)
            .topic('sense.survey')
            .toSelf(Mml.compose`You don't see any '${raw}' here.`)
            .send();
          return;
        case 'quantity-clamped-rejected':
          MessageApi.scene(context.commandGiver)
            .topic('sense.survey')
            .toSelf(Mml.compose`Only ${String(note.available)} of those here.`)
            .send();
          return;
        case 'quantity-clamped':
        case 'target-declined':
          // Notes already forwarded above; clamp suffix or per-
          // target prose decisions live on the controller's
          // success-path rendering.
          break;
      }
    }

    if ((!result.ok || result.payloads.length === 0) && !this.containerRefused) {
      MessageApi.scene(context.commandGiver)
        .topic('sense.survey')
        .toSelf(Mml.compose`Nothing picked up.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'nothing-picked-up',
        detail: 'nothing picked up',
      });
    }
  }

  /**
   * Move one operand into the giver's inventory and emit the
   * per-operand scene. Shared by both the bareword whole-set path
   * and the quantity-bearing `applyQuantity` action callback so the
   * move + scene pair stays in one place.
   *
   * Returns `true` when the operand was picked up, `false` when the
   * encumbrance lift gate declined it — so callers skip a declined item
   * (it is simply left behind; lighter items in the same `get all`
   * still succeed).
   */
  private async pickUpOperand(
    operand: Stuff,
    context: CommandContext,
  ): Promise<boolean> {
    // ⭐ In a fight, picking a thing up is a guarded beat — a reach (D-W10-5);
    // outside one it lands now (D-W10-13).
    const giver = context.commandGiver;
    const seconds = MixinApi.isCombatant(giver) ? giver.handActSeconds(operand) : 0;
    let took = false;
    const deferred = await this.guarded(giver, seconds, async () => {
      took = await this.pickUpNow(operand, context);
    });
    return deferred ? true : took;
  }

  /** The take itself — see {@link pickUpOperand}. */
  private async pickUpNow(
    operand: Stuff,
    context: CommandContext,
  ): Promise<boolean> {
    if (!MixinApi.isContainable(operand)) {
      throw new Error(
        `GetController: operand ${operand.stuffId} is not Containable`
      );
    }
    const giver = context.commandGiver;
    if (!MixinApi.isContainer(giver)) {
      throw new Error(
        `GetController: commandGiver ${giver.stuffId} is not a Container`
      );
    }

    // ⭐ Bolted down. The narrow test that replaces a `canMove` veto:
    // the wall TV, the terminal's brass pillar. It refuses *an agent
    // taking it*, and nothing else — a remodel, a `place`, an author
    // rearranging scenery all still move it through
    // `ContainmentApi.move`, because none of those is a person pocketing
    // a television. A class default where every row agrees (a bare
    // `Thing`, `Furniture`, a `Hazard`), and a row line where one differs,
    // so the same class covers a screen standing on a counter.
    if (operand.isFixedInPlace()) {
      context.note({
        kind: 'controller-rejected',
        reason: 'fixed-in-place',
        detail: `${operand.getPresentation()} is fixed in place`,
      });
      MessageApi.scene(giver)
        .topic('sense.survey')
        .toSelf(Mml.compose`${Mml.thing(operand)} is fixed in place.`)
        .send();
      return false;
    }

    // Pick-up-your-own-trap: a placed, still-armed trap can only be lifted
    // by the one who set it — you can't pocket someone else's rigged snare
    // (and a concealed one a stranger can't perceive never resolves here
    // anyway). An authored/environmental hazard (no `placedBy`) isn't
    // player-pocketable through this path.
    if (
      MixinApi.isHazard(operand) &&
      !operand.isStanding() && // broken glass is anybody's to pick up
      operand.isArmed() &&
      operand.getPlacedBy() &&
      operand.getPlacedBy() !== giver.getIdentityPath()
    ) {
      context.note({
        kind: 'controller-rejected',
        reason: 'not-your-trap',
        detail: `${operand.getPresentation()} isn't yours to take`,
      });
      MessageApi.scene(giver)
        .topic('sense.survey')
        .toSelf(
          Mml.compose`You'd rather not lay a hand on ${Mml.thing(operand)} — it isn't yours, and it's live.`,
        )
        .send();
      return false;
    }

    // Encumbrance lift gate — only a load-bearing giver (a creature with
    // the gauge) is gated; non-creature containers (a chest looting into
    // a bag) skip it. Diegetic decline: an envelope note + a scene line,
    // no throw, no boolean-result move. An item that pushes burden over
    // *capacity* but stays under the *strain ceiling* still lifts (now
    // overloaded — locomotion-gated + drains on traverse).
    if (MixinApi.isLoadBearing(giver) && giver.wouldExceedCeiling(operand)) {
      this.declineWeight(operand, context);
      return false;
    }

    // ⭐ Where it would go on you, asked BEFORE anything moves (size and
    // carrying W7 — `get` is the receiving act): a free hand, a pocket it
    // fits, a pack; else the refusal is the tutorial — your hands' contents,
    // where it would not fit, and the next command in your own pockets'
    // names. A cart's handles in your hands say so too.
    if (MixinApi.isCarrying(giver)) {
      // ⭐ Once the body has said it has nowhere for one, it is not asked
      // for the next of the same name (the drive's runs 3 and 4: a
      // keeper's `get 1 cola` against a full stock refused EVERY can in
      // turn, each with a note and a scene, on every brain beat of a long
      // clock jump — and the server ran out of heap).
      if (this.bodyRefused) return false;
      // ⭐⭐ `get` CARRIES (owner, 2026-11-15): `move` routes it — a hand, a
      // pocket, a bag you carry — and when the routing would only set it
      // down again, `get` refuses instead, before anything moves (off a
      // wall, out of a slot): picking a thing up to set it back down is no
      // change, and a set-down is `drop`'s or `put`'s act. The refusal is
      // the tutorial: what your hands hold and the next command.
      const down = giver.wouldSetDown(operand);
      if (down !== null) {
        this.bodyRefused = true;
        this.declineCarry(operand, down, context);
        return false;
      }
    } else if (MixinApi.isHauling(giver) && giver.isHitched()) {
      context.note({
        kind: 'controller-rejected',
        reason: 'hands-hauling',
        detail: 'cannot pick up while hauling a cart',
      });
      MessageApi.scene(giver)
        .topic('sense.survey')
        .toSelf(Mml.compose`Your hands are full — you're pulling ${Mml.thing(giver.getHauledCart()!)}.`)
        .send();
      return false;
    }

    // ⭐ TAKING IT DOWN. A hung fixture is reachable and nameable (it is
    // in the room's `here` scope, beside its doors), so `get` is how it
    // comes off the wall — no second verb. But a fixture is not loose
    // clutter: the bar's neon sign and the wall TV are up there on
    // purpose, and a tenant's sconce is the tenant's. So the mount is a
    // gate: your own good comes down freely, anything else needs write
    // authority over the room.
    if (MixinApi.isAdornment(operand) && operand.getAdornedTo()) {
      const host = operand.getAdornedTo()!;
      if (!(await operand.mayTakeDown(giver))) {
        this.declineFixture(operand, operand.getPresentation(), context);
        return false;
      }
      // Detach BEFORE the move: the not-portable invariant refuses to
      // move an Adornment that is still attached.
      host.removeFixture(operand as Stuff & Adornment);
    }

    // ⭐ TAKING IT OUT OF A SLOT. The reverse of `put`'s slot branch: an
    // item seated in a fixture's slot (a cell in a battery bay) is
    // ordinary contents too, so `get` already resolved it — it needed
    // only to VACATE the slot first, or the bay would stay full of a
    // cell that is now in someone's pocket. The occupant's own refusal
    // (a cursed thing; `Blessable.tryRelease`) is honoured, and it is
    // all-or-nothing across the host's slots.
    if (MixinApi.isSlottable(operand)) {
      for (const host of operand.occupiedSlots().keys()) {
        if ((host as unknown as Stuff) === (giver as unknown as Stuff)) continue;
        const release = host.tryReleaseFromSlots(operand);
        if (!release.released) {
          context.note({
            kind: 'controller-rejected',
            reason: 'slot-will-not-release',
            detail: `${operand.getPresentation()} refuses release`,
          });
          MessageApi.scene(giver)
            .topic('sense.survey')
            .toSelf(
              Mml.compose`${Mml.thing(operand)} will not come out of ${Mml.thing(host as unknown as Stuff)}.`,
            )
            .send();
          return false;
        }
      }
    }

    // ⚠ Named BEFORE the move: a stack that arrives where its like
    // already is MERGES into it and is destroyed, and a reference to a
    // destroyed thing threw in the scene (the assembly drive's pegs).
    const named = operand.getPresentation();
    // ⭐ The one call: a carrier routes it (a hand, a pocket, a bag it
    // carries — asked above that the routing keeps it).
    try {
      ContainmentApi.move(operand, giver);
    } catch (err) {
      // ⭐ What it lies in may keep it (a bank's till: its coin leaves only
      // through the teller) — refused in the container's own words, never
      // "Something went wrong" (money-sweep review).
      const said = err instanceof ContainmentError && err.reason === 'refused-by-container'
        ? ((err.facts as { said?: string } | undefined)?.said ?? '')
        : '';
      if (said === '') throw err;
      // Said once: a second refused match tries on, silently.
      if (this.containerRefused) return false;
      this.containerRefused = true;
      this.declineVeto(said, context);
      return false;
    }
    const merged = operand.isDestroyed();
    // Custody returns to a pair of hands; `move` records it (`inventory`).
    // Picking up a good you do not hold title to is theft — permitted and
    // recoverable — so the record follows, it does not refuse. (D8)
    const what = merged ? Mml.text(named) : Mml.thing(operand);
    MessageApi.scene(giver)
      .topic('sense.survey')
      .toSelf(Mml.compose`You pick up ${what}.`)
      .toPeers(Mml.compose`${Mml.actor(giver)} picks up ${what}.`)
      .send();
    if (merged) return true;
    this.burnOnGrab(operand, giver);
    return true;
  }

  /**
   * What it lies in keeps it. ⭐ A veto that names a reason CODE (a kebab-case
   * word — the lost-and-found box's `not-yours`, sanitation W8) is worded by its
   * row; a sentence (the till's) is said as it stands.
   */
  private declineVeto(said: string, context: CommandContext): void {
    const code = /^[a-z][a-z0-9-]*$/.test(said);
    this.refuse(context, code ? new Refusal(said) : new Refusal('refused-by-container', { said }));
  }

  /** The body has nowhere for it: what your hands hold, and the next command. */
  private declineCarry(thing: Stuff, why: ArrivalRefusal, context: CommandContext): void {
    const giver = context.commandGiver;
    context.note({
      kind: 'controller-rejected',
      reason: why.reason === 'hands-on-cart' ? 'hands-hauling' : why.reason,
      detail: `${thing.getPresentation()}: ${why.reason}`,
    });
    MessageApi.scene(giver).topic('sense.survey').toSelf(Mml.text(this.carryRefusalWords(giver, why))).send();
  }

  private declineWeight(thing: Stuff, context: CommandContext): void {
    context.note({
      kind: 'controller-rejected',
      reason: 'too-heavy-to-lift',
      detail: `${thing.getPresentation()} won't budge`,
    });
    MessageApi.scene(context.commandGiver)
      .topic('sense.survey')
      .toSelf(Mml.compose`You strain, but ${Mml.thing(thing)} doesn't budge.`)
      .send();
  }

  /**
   * The scalding-band burn hook applied to a bare-handed grab. Any
   * Thermal object whose surface scalds afflicts a `burn` trauma on the
   * grabber via the `heat` channel — the scalding-band rule itself lives in
   * `Touch.contactBurnEnergy` (shared with `feel`), so this is just the
   * `get`-side application + prose. No-op
   * below the band or on a giver with no vitals.
   */
  private burnOnGrab(operand: Stuff, giver: Stuff): void {
    if (!MixinApi.isThermal(operand)) return;
    const energy = Touch.contactBurnEnergy(
      operand.getSurfaceTemperature().rawValue(),
    );
    if (energy === null || !MixinApi.isVitals(giver)) return;
    // Route through the `heat` materials-response channel so a glove / gauntlet
    // insulates the hand before the residual burns tissue.
    ConditionApi.inflict(giver, {
      mechanism: 'heat',
      site: 'body.hand',
      energy,
    });
    MessageApi.scene(giver)
      .topic('sense.survey')
      .toSelf(Mml.compose`It scalds your hand!`)
      .send();
  }
}

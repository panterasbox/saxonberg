/**
 * OfferController — `offer <food> to <someone>`, ⭐ **the give that can be
 * refused.**
 *
 * `give` ships and it force-moves: the recipient has no say. That is
 * right for handing a ledger to a clerk and wrong for everything an
 * animal does, so offering is its own verb — *you hold it out, and it
 * decides.*
 *
 * ⭐⭐ **Food from the hand is the strongest ordinary act in the build.**
 * It is worth more regard than petting, and it is the one thing filling
 * a bowl can never substitute for, because the animal knows the
 * difference between food and *you*.
 *
 * ⭐⭐ **The animal answers on one of three rungs** (`Bonded.offerRung`),
 * deterministic from how it is with people and how it is with YOU:
 *
 * - `hand` — it takes it, now.
 * - `approach` — you hold still for `APPROACH_MS` (an engagement on your
 *   hands, `OfferEngagement`) and it comes to you. Move, and it doesn't.
 *   ⭐ This is the taming scene; before it existed the offer resolved in
 *   zero time and there was no moment in which the animal decided.
 * - `after-you-go` — the food is set down and it eats once nobody it
 *   distrusts is standing over it (`feeds`' step-back rule, which is a
 *   mechanism now and not a sentence).
 *
 * ⚠⚠ **Every refusal is the same shape on purpose.** Not hungry, turned,
 * or something only its nose can find — the animal sniffs and declines,
 * and never tells you which. A player who could read "it senses
 * contamination" would have a free contamination detector; what they
 * have instead is an animal that sometimes won't eat, which is what a
 * real one gives you.
 *
 * ⭐ **A person answers for themself** (food-and-drink G8, `DiningMixin`): one at
 * a keyboard is asked, an NPC says at once, and a yes is a mouthful of it from
 * your hand. This says what was held out and what came of it.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import type { MqlOneResult } from '../../../../api/mql';
import { MessageApi } from '../../../../api/message';
import { MixinApi } from '../../../../api/mixin';
import { Mml } from '../../../../api/mml';
import { ContainmentApi } from '../../../../api/containment';
import { SchedulerApi } from '../../../../api/scheduler';
import { OfferEngagement } from '../../../../lib/husbandry/OfferEngagement';
import { SpeciesApi } from '../../../../api/species';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { Dining } from '../../../../lib/metabolism/Dining';
import type { Scene } from '../../../../lib/message/Scene';

const TOPIC = 'act.deed';

interface OfferModel extends CommandModel {
  food?: MqlOneResult;
  recipient?: MqlOneResult;
}

export default class OfferController extends CommandController<OfferModel> {
  async execute(model: OfferModel, context: CommandContext): Promise<void> {
    const actor = context.commandGiver;
    const food = model.food?.stuff;
    const animal = model.recipient?.stuff;

    if (animal && food && MixinApi.isDining(animal) && animal.stuffId !== actor.stuffId) {
      return this.offerTo(animal, food, context);
    }
    if (!animal || !MixinApi.isBonded(animal)) {
      this.say(context, actor, `That isn't an animal you can offer food to.`, 'not-bondable');
      return;
    }
    if (!food) {
      this.say(context, actor, `Offer what?`, 'no-food');
      return;
    }

    // ⭐ Warm the animal's own species before reading any dial off it.
    // Every bond dial (`feedsBy`, `handlingRange`, `biddability`,
    // olfactory acuity) is on a lazy-loaded `Species` row and
    // `getSpecies()` is a live-only lookup, so an unwarmed read answers
    // ABSENT — and absent means *not in this conversation*, which is a
    // refusal shape that passes every refusal-shaped assertion. Found
    // live: `offer` to a cat answered `no-hand-rung`. ⚠ Each caller
    // warms what it is about to read (the nine-caller precedent); it is
    // idempotent and cheap after the first.
    await SpeciesApi.preloadAnatomy(animal);
    if (!animal.canEat(food)) {
      this.say(context, actor, `It won't eat that.`, 'not-edible');
      return;
    }

    const rung = animal.offerRung(actor);

    if (rung === 'after-you-go') {
      // Set down rather than refused — an animal that will not take from
      // a hand can still be fed, and for a wild one this is the bottom
      // rung of the whole ladder. ⚠ Two reasons land here and only one
      // lifts: THIS animal not trusting you (feed it, and it climbs), or
      // its SPECIES having no `hand` rung (a canary never will).
      const room = MixinApi.isContainable(animal) ? animal.getContainer() : null;
      if (room && MixinApi.isContainable(food) && MixinApi.isContainer(room)) {
        await ContainmentApi.move(food, room);
      }
      MessageApi.scene(actor)
        .topic(TOPIC)
        .toSelf(Mml.compose`You set ${Mml.thing(food)} down. It waits until you step back.`)
        .toPeers(Mml.compose`${Mml.actor(actor)} sets ${Mml.thing(food)} down near ${Mml.actor(animal)}.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: animal.takesFromHand() ? 'too-wild-for-a-hand' : 'no-hand-rung',
        detail: animal.stuffId,
      });
      return;
    }

    // ⭐ ONE sentence for every refusal of the FOOD, and only from an
    // animal close enough to sniff it — a wild one is not, so its food
    // went on the floor above and the brain decides later. See the class
    // doc.
    // ⚠ The note says `refused` and nothing more (C49): every note reaches
    // the wire, and the animal never tells you WHY.
    if (!animal.wouldEat(food)) {
      MessageApi.scene(actor)
        .topic(TOPIC)
        .toSelf(Mml.compose`${Mml.actor(animal)} sniffs at it and turns away.`)
        .toPeers(Mml.compose`${Mml.actor(animal)} sniffs at what ${Mml.actor(actor)} offers and turns away.`)
        .send();
      context.note({ kind: 'controller-rejected', reason: 'refused', detail: '' });
      return;
    }

    if (rung === 'approach') {
      // ⭐⭐ The taming scene. Your hands are busy for `APPROACH_MS`; keep
      // still and it comes. What happens at the end is the engagement's.
      if (!MixinApi.isEngaged(actor)) {
        this.say(context, actor, `You cannot hold anything out.`, 'not-engaged');
        return;
      }
      const result = SchedulerApi.start(
        new OfferEngagement({ actor, animal, food }),
      );
      if (result.ok && (result.status === 'started' || result.status === 'replaced')) {
        context.note(result.note);
        MessageApi.scene(actor)
          .topic(TOPIC)
          .toSelf(Mml.compose`You hold ${Mml.thing(food)} out and keep still. ${Mml.actor(animal)} watches your hand.`)
          .toPeers(Mml.compose`${Mml.actor(actor)} holds ${Mml.thing(food)} out toward ${Mml.actor(animal)} and keeps still.`)
          .send();
        return;
      }
      if (result.ok && result.status === 'completed-sync') return;
      if (!result.ok && result.reason === 'engagement-conflict') {
        this.say(context, actor, `Your hands are busy with something else.`, 'engagement-conflict');
        return;
      }
      this.say(
        context,
        actor,
        `You can't hold it out just now.`,
        'start-rejected',
      );
      return;
    }

    const ate = await animal.eatFood(food, actor);
    if (!ate) {
      MessageApi.scene(actor)
        .topic(TOPIC)
        .toSelf(Mml.compose`${Mml.actor(animal)} sniffs at it and turns away.`)
        .send();
      context.note({ kind: 'controller-rejected', reason: 'refused', detail: '' });
      return;
    }

    MessageApi.scene(actor)
      .topic(TOPIC)
      .toSelf(Mml.compose`${Mml.actor(animal)} takes it from your hand.`)
      .toPeers(Mml.compose`${Mml.actor(animal)} takes food from ${Mml.actor(actor)}'s hand.`)
      .send();
  }

  /** ⭐ Held out to a person: the hand, the answer, and what each of them sees. */
  private async offerTo(person: Stuff & Dining, food: Stuff, context: CommandContext): Promise<void> {
    const actor = context.commandGiver;
    const terms = person.offerTerms(food, actor);
    if (!terms.ok) return this.refuse(context, terms);
    // Your hands are out to them: a meal of your own is over.
    if (MixinApi.isDining(actor)) actor.leaveMeal();
    const { noun, named } = terms;
    const scene = (): Scene => MessageApi.scene(actor).topic(TOPIC);
    scene()
      .toSelf(Mml.compose`You hold out the ${noun} to ${Mml.actor(person)}.`)
      .toTarget(person, Mml.compose`${Mml.actor(actor)} holds out ${named} to you.`)
      .toPeers(Mml.compose`${Mml.actor(actor)} holds out the ${noun} to ${Mml.actor(person)}.`)
      .send();
    const answer = await person.answerOffer(food, actor);
    if (answer === 'taken') {
      const takes = Mml.compose`${Mml.actor(person)} takes a mouthful.`;
      scene().toSelf(takes).toTarget(person, Mml.compose`You take a mouthful of the ${noun}.`).toPeers(takes).send();
      return;
    }
    if (answer === 'refused') {
      const shakes = Mml.compose`${Mml.actor(person)} shakes their head.`;
      scene().toSelf(shakes).toTarget(person, Mml.compose`You shake your head.`).toPeers(shakes).send();
      return;
    }
    scene().toSelf(Mml.compose`${Mml.actor(person)} doesn't take it.`).send();
  }

  private say(
    context: CommandContext,
    actor: Parameters<typeof MessageApi.scene>[0],
    line: string,
    reason: string,
  ): void {
    MessageApi.scene(actor).topic(TOPIC).toSelf(Mml.compose`${line}`).send();
    context.note({ kind: 'controller-rejected', reason, detail: '' });
  }
}

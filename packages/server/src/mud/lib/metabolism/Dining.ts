/**
 * DiningMixin — ⭐ **a person at a meal**: they sit down to food and take it a
 * bite at a time, they may be offered it by somebody, and whoever they eat with
 * is company (food-and-drink D46–D51, D64, D71, G8).
 *
 * `EatingMixin`, beneath it, is the mouth's: what goes down and what it leaves,
 * for every creature. This is what a person makes of it, so it composes on
 * `Character`: an animal eats where it stands and answers food its own way
 * (`BondedMixin`).
 *
 * ⭐ Sitting anywhere makes it a meal, and that is all it changes. It feeds
 * nobody better; it takes longer, and that is time to talk in.
 *
 * ## The beats
 *
 * The eater is the one body that holds the dish's maker, whoever ate beside
 * them, and whoever fed them, at the moment a meal is done; so the beats are
 * raised here: `share-meal` for each person who ate with them, `finish-plate`
 * to a cook who is there to see it, `provide` from whoever fed them, and
 * `leave-place` for whoever laid the table for one more than sat at it. ⛔ No
 * reading here. Eating alone, leaving food and eating what you said you don't
 * play nothing.
 */

import type { Stuff } from '../stuff/Stuff';
import type { AugmentOpts, MarkupAugmenter } from '../../api/mml';
import type { CommandContributions } from '../../api/command';
import type { EngagementStartedNote } from '@saxonberg/types';
import type { CombatHookContext } from '../combat/CombatHookContext';
import type { ActRefusal } from '../craft/ActPlan';
import type { BeatOccurrence, DetectedBeat } from '../narrative/Beat';
import type { Eating, EatOptions, EatOutcome } from './Eating';
import type { Metabolic } from './Metabolic';
import type { Engaged } from '../activity/Engaged';
import type { Combatant } from '../combat/Combatant';
import type { Posed } from '../character/Posed';
import type { Helping } from './Helping';
import { MealEngagement, MEAL_TYPE, type MealEnd } from './MealEngagement';
import { Postures } from '../slot/Postured';
import { AppSettingKeys } from '../config/AppSettings';
import { AccessApi } from '../../api/access';
import { AppApi } from '../../api/app';
import { BankingApi } from '../../api/banking';
import { ExecutionContextApi } from '../../api/execution-context';
import { GrammarApi } from '../../api/grammar';
import { MixinApi } from '../../api/mixin';
import { NarrativeApi } from '../../api/narrative';
import { PromptCancelledError } from '../../api/prompt';
import { PerceptionApi } from '../../api/perception';
import { SchedulerApi } from '../../api/scheduler';
import { WorldClockApi } from '../../api/worldclock';

/** The helping the longest meal is for, kg; under the least one, a scrap takes less. */
const FULL_KG = 0.4;
const SCRAP_KG = 0.1;
/** Under this much of a full stomach a body is hungry enough to be fed, points. */
const HUNGRY_PCT = 50;
/** How long food is held out for an answer, real ms. */
const OFFER_STANDS_MS = 30_000;

/** Why food held out to somebody is not even asked about. */
export type OfferRefusal =
  | ActRefusal<'offer-cannot-eat', { who: string }>
  | ActRefusal<'offer-full', { who: string }>
  | ActRefusal<'offer-no-use', { who: string }>
  | ActRefusal<'not-edible'>;

/** What they are held out, in words. */
export type OfferTerms = { ok: true; named: string; noun: string } | OfferRefusal;

/** What came of it. */
export type OfferAnswer = 'taken' | 'refused' | 'unanswered';

/** What somebody is in the middle of eating. */
export interface MealView {
  food: Stuff;
  /** *a slice of red pizza*. */
  named: string;
  /** …and after *the*. */
  noun: string;
}

/** One meal, as company reads it: where, at what, and when. */
interface Sitting {
  place: string;
  /** What the food stands on, or `''` for food in the hand. */
  board: string;
  food: string;
  from: number;
  /** When it ended; `null` while it lasts. */
  until: number | null;
}

export interface Dining extends Eating {
  /** Whether `food` may be held out to them now, and what to call it if so: in the words of `asker`, who may not know them. */
  offerTerms(food: Stuff, asker: Stuff): OfferTerms;
  /** ⭐ `from` holds `food` out: they answer, and a yes is one mouthful of it. */
  answerOffer(food: Stuff, from: Stuff): Promise<OfferAnswer>;
  /**
   * Whether they will have it, from whoever offers.
   * @hook A person at a keyboard is asked; an `NPC` decides for itself.
   */
  wouldTake(food: Stuff, from: Stuff, named: string): Promise<OfferAnswer>;
  /** What they are in the middle of eating, a bite at a time; `null` for nobody's meal. */
  currentMeal(): MealView | null;
  /** They sit to `helping`, and have begun to; `null` for somebody who takes it at once. */
  sitDownTo(helping: Helping, opts: EatOptions): EngagementStartedNote | null;
  /** They stop eating, whatever the reason, and leave what is left. */
  leaveMeal(): void;
  /** They laid `board` for so many, and keep it in mind until a meal is had there. */
  hasLaid(board: Stuff, places: number): void;
  /** ⭐ Did they lay the table that meal was at for ONE more than sat down to it, and eat there themself? Asked once a laying. */
  leftAPlace(their: Sitting, sat: number): boolean;
  /** Did they eat with somebody whose meal was this one? */
  ateAlongside(their: Sitting): boolean;
  /**
   * A meal of theirs is over.
   * @hook An `NPC` sets down the plate; chain `super`.
   */
  onMealOver(food: Stuff, how: MealEnd): Promise<void>;
}

/** `look` at somebody eating says so. */
function eatingAugmenter(text: string, host: Stuff, viewer: Stuff, opts?: AugmentOpts): string {
  if (opts?.filter && !opts.filter.includes('vision')) return text;
  const meal = MixinApi.isDining(host) ? host.currentMeal() : null;
  if (meal === null) return text;
  const line = `${GrammarApi.cap(host.describeFor(viewer))} is eating ${meal.named}.`;
  return text ? `${text}\n\n${line}` : line;
}

function dial(key: string, fallback: number): number {
  try {
    const n = Number.parseFloat(AppApi.setting(key));
    return n > 0 ? n : fallback;
  } catch {
    // @quiet no settings store (a unit fixture): the seeded literal stands
    return fallback;
  }
}

/**
 * One construct signature, so that `override` works, and abstract-capable,
 * because `Character` composes it over the abstract `Actor` (the `MindBase`
 * shape, `lib/mind/Equanimity`).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DinerBase<T> = abstract new (...args: any[]) => T;

// mixin-order: outside EatingMixin -- eat: this layer decides whether it is a meal, around the inner one's act
// mixin-order: outside CombatantMixin -- onSessionEntered: this layer wraps the inner one's
export function DiningMixin<
  TBase extends DinerBase<Stuff & Eating & Metabolic & Engaged & Posed & Combatant>,
>(Base: TBase) {
  abstract class DiningMixin extends Base implements Dining {
    static _mixinName: string = 'DiningMixin';

    /**
     * Holding food out is a person's own act, to anybody: no animal need be here
     * to teach it; nor a table, to lay one.
     */
    static commandContributions: CommandContributions = {
      self: ['platform/cmd/inventory/offer.yaml', 'platform/cmd/inventory/arrange.yaml'],
    };

    static markupAugmenters: MarkupAugmenter[] = [eatingAugmenter];

    /** The meal they are at, or the last they had (runtime: nobody is found mid-meal after a restart). */
    private _sitting: Sitting | null = null;

    /** The table they laid last, and for how many (runtime: after a restart the table stands and nobody recalls whose doing it was). */
    private _laid: { board: string; places: number } | null = null;

    public hasLaid(board: Stuff, places: number): void {
      AccessApi.requireActor(this);
      this._laid = { board: board.stuffId, places };
    }

    public leftAPlace(their: Sitting, sat: number): boolean {
      if (this._laid === null || this._laid.board !== their.board || !this.ateAlongside(their)) return false;
      const { places } = this._laid;
      this._laid = null;
      return places === sat + 1;
    }

    public currentMeal(): MealView | null {
      const at = this.getEngagementByType(MEAL_TYPE);
      if (!(at instanceof MealEngagement)) return null;
      const { food, named, noun } = at.helping.facts;
      return { food, named, noun };
    }

    public leaveMeal(): void {
      SchedulerApi.cancelByType(this, MEAL_TYPE);
    }

    /**
     * One thing at a time. ⭐ Somebody who sits down to it needs room for the
     * first bite only, and may fill up partway; for anybody else it is the plain
     * act beneath, all of it at once.
     */
    public override async eat(food: Stuff, utensils: readonly Stuff[] = [], opts: EatOptions = {}): Promise<EatOutcome> {
      const at = this.currentMeal();
      if (at !== null) return { ok: false, reason: 'already-eating', facts: { what: at.noun } };
      const asked = await this.askFor(food, opts.much);
      if (!asked.ok) return asked;
      const { helping, much } = asked;
      // ⭐ …unless they said how much: all of that goes in, or none of it.
      const firstBite = much ? helping.facts.litres : helping.facts.litres / helping.bites();
      const meal = this.roomFor('solid') >= firstBite - 1e-9 ? this.sitDownTo(helping, { ...opts, much }) : null;
      if (meal === null) return super.eat(food, utensils, opts);
      const eaten = await this.partake(helping, utensils, opts, false);
      return eaten.ok ? { ...eaten, meal } : eaten;
    }

    /**
     * ⭐ Sitting is all it takes, on anything: a chair, a floor, the ground. In
     * the saddle, on their feet or in a hurry it goes down at once (`null`); and
     * so it does for somebody whose hands are full, which is no reason to go hungry.
     */
    public sitDownTo(helping: Helping, opts: EatOptions): EngagementStartedNote | null {
      if (opts.quick === true || this.getPosture() !== Postures.Sit) return null;
      const food = helping.facts.food;
      const hungry = this.isHungry();
      const averse = this.averseTo(food);
      const sitting: Sitting = {
        place: MixinApi.isContainable(this) ? (this.getContainer()?.stuffId ?? '') : '',
        board: MixinApi.isContainable(food) ? (food.getPlacement()?.host.stuffId ?? '') : '',
        food: food.stuffId,
        from: nowS(),
        until: null,
      };
      const started = SchedulerApi.start(
        new MealEngagement({
          actor: this,
          helping,
          durationMs: this.mealSeconds(helping.facts.kg, opts.much !== undefined) * 1000,
          onOver: async (how) => {
            sitting.until = nowS();
            if (how === 'finished') await this.finished(helping, sitting, hungry, averse);
            else await helping.leave();
            await this.onMealOver(food, how);
          },
        }),
      );
      if (!started.ok || started.status === 'completed-sync') return null;
      this._sitting = sitting;
      return started.note;
    }

    /** Thirteen to twenty game minutes by weight, in proportion for a scrap, and for more than a sitting's share they `asked` for. */
    private mealSeconds(kg: number, asked: boolean): number {
      const least = dial(AppSettingKeys.eatingMealMinS, 780);
      const most = dial(AppSettingKeys.eatingMealMaxS, 1200);
      return (least + (most - least) * (asked ? kg / FULL_KG : Math.min(1, kg / FULL_KG))) * Math.min(1, kg / SCRAP_KG);
    }

    /** ⭐ A fight takes the hands a meal had (the fight holds only the body). @hook */
    public override onSessionEntered(ctx: CombatHookContext): void {
      super.onSessionEntered(ctx);
      SchedulerApi.cancelByPredicate(this, (e) => e.type === MEAL_TYPE, 'replaced');
    }

    public async onMealOver(_food: Stuff, _how: MealEnd): Promise<void> {
      // Nothing of a person's own; an NPC clears its place.
    }

    // ───────────────────────── who they ate with ─────────────────────────

    public ateAlongside(their: Sitting): boolean {
      const mine = this._sitting;
      if (mine === null || mine.place !== their.place || mine.place === '') return false;
      if (mine.until !== null && mine.until <= their.from) return false;
      // One dish between them, or no two tables: the ground is everybody's.
      return mine.food === their.food || mine.board === their.board || mine.board === '' || their.board === '';
    }

    private companions(sitting: Sitting): Stuff[] {
      const here = MixinApi.isContainable(this) ? this.getContainer() : null;
      if (here === null || !MixinApi.isContainer(here)) return [];
      return here.getContents().filter((x) => x.stuffId !== this.stuffId && MixinApi.isDining(x) && x.ateAlongside(sitting));
    }

    /** ⭐ They ate it all: whose company it was in, who made it, and who fed them. */
    private async finished(helping: Helping, sitting: Sitting, hungry: boolean, averse: number | undefined): Promise<void> {
      const company = this.companions(sitting);
      const beats = company.map((other) =>
        this.beat('share-meal', { eater: idOf(this), companion: idOf(other) }, {}),
      );
      const { maker, food, dish } = helping.facts;
      // ⭐ Eaten in company it is remembered fondly (D71), and nothing says so.
      if (company.length > 0 && dish !== '' && MixinApi.isPalate(this)) this.rememberFondly(dish);
      if (helping.isCleared() && maker !== '' && maker !== idOf(this) && this.isHere(maker)) {
        beats.push(this.beat('finish-plate', { eater: idOf(this), cook: maker }, {}));
      }
      const chair = this.emptyChair(sitting, company);
      if (chair !== null) beats.push(chair);
      const from = this.fedBy(food, maker);
      if (from !== '') beats.push(await this.providedBy(from, hungry, dish, averse));
      this.tellOf(beats);
    }

    /**
     * ⭐ *The Empty Chair*: whoever laid this table laid it for ONE more than sat
     * down to it, and ate at it themself. Read as the last of them finishes. A
     * table laid for a party and used by two of them is only a table not used
     * yet, and somebody sitting by with nothing to eat is not gone (whoever is
     * eating at another table is not at this one).
     */
    private emptyChair(sitting: Sitting, company: readonly Stuff[]): BeatOccurrence | null {
      const here = MixinApi.isContainable(this) ? this.getContainer() : null;
      if (sitting.board === '' || here === null || !MixinApi.isContainer(here)) return null;
      const eating = (x: Stuff): boolean => MixinApi.isDining(x) && x.currentMeal() !== null;
      if (company.some(eating)) return null;
      const ate = [this.stuffId, ...company.map((x) => x.stuffId)];
      const people = here.getContents();
      const idle = people.filter(
        (x) => !ate.includes(x.stuffId) && MixinApi.isPosed(x) && x.getPosture() === Postures.Sit && !eating(x),
      );
      const host = people.find((x) => MixinApi.isDining(x) && x.leftAPlace(sitting, ate.length + idle.length));
      if (host === undefined) return null;
      return this.beat('leave-place', { host: idOf(host) }, {});
    }

    /** Whoever owned it, or made it, when it was neither theirs nor nobody's. */
    private fedBy(food: Stuff, maker: string): string {
      const owner = !food.isDestroyed() && MixinApi.isChattel(food) ? food.stampedOwner() : null;
      const giver = owner?.kind === 'player' ? owner.templatePath : maker;
      return giver === idOf(this) ? '' : giver;
    }

    private isHere(identity: string): boolean {
      const here = MixinApi.isContainable(this) ? this.getContainer() : null;
      return here !== null && MixinApi.isContainer(here) && here.getContents().some((x) => idOf(x) === identity);
    }

    /**
     * `provide`, for a person: who was fed, whether they could have fed
     * themselves, and whether it did them harm. ⚠ Harm is read off what it
     * taught them (`Palate.recordAversion`), the moment the dose is known.
     */
    private async providedBy(from: string, hungry: boolean, dish: string, averse: number | undefined): Promise<BeatOccurrence> {
      return this.beat('provide', { provider: from, provided: idOf(this) }, {
        kind: 'food',
        sickened: this.averseToDish(dish) !== averse,
        needy: hungry && !(await this.hasMeans()),
      });
    }

    private isHungry(): boolean {
      const level = MixinApi.isReserved(this) ? this.getReserve('satiation') : undefined;
      return level !== undefined && level.current.rawValue() < HUNGRY_PCT;
    }

    /** Anything at all to buy supper with: coin on them, or money in the bank. */
    private async hasMeans(): Promise<boolean> {
      return ExecutionContextApi.runAsSelf(async () => {
        try {
          if (BankingApi.cashOnHand(this).minor > 0) return true;
          const account = await BankingApi.primaryAccountIdOf(idOf(this));
          return account !== null && BankingApi.balanceOf(account).minor > 0;
        } catch {
          // @quiet books that cannot be read are no proof of want
          return true;
        }
      });
    }

    private averseTo(food: Stuff): number | undefined {
      return MixinApi.isPalate(this) ? this.averseToDish(this.dishOf(food)) : undefined;
    }

    private averseToDish(dish: string): number | undefined {
      return MixinApi.isPalate(this) ? this.getAversions()[dish] : undefined;
    }

    private beat(beat: DetectedBeat, roles: Record<string, string>, params: Record<string, string | boolean>): BeatOccurrence {
      const act = ExecutionContextApi.getCurrentAct();
      return Object.freeze({
        beat,
        roles: Object.freeze(roles),
        params: Object.freeze(params),
        witnesses: [],
        actId: act?.actId ?? '',
        causeId: act?.causeId ?? null,
        at: nowS(),
        where: null,
        durable: false,
      });
    }

    private tellOf(beats: readonly BeatOccurrence[]): void {
      const named = beats.filter((b) => Object.values(b.roles).every((id) => id !== ''));
      if (named.length === 0) return;
      NarrativeApi.occurred(...named).catch((err: unknown) => console.error('narrative: a meal was not read', err));
    }

    // ───────────────────────── food held out to them ─────────────────────────

    public offerTerms(food: Stuff, asker: Stuff): OfferTerms {
      const who = this.describeFor(asker);
      const helping = this.helpingOf(food);
      if (helping === null) return { ok: false, reason: 'not-edible' };
      const { noun, named, litres } = helping.facts;
      if (MixinApi.isOrganism(this) && this.isMadeBody()) {
        return { ok: false, reason: 'offer-no-use', facts: { who } };
      }
      const awake = !MixinApi.isVitals(this) || this.getConsciousness() === 'conscious';
      if (!awake || !this.canIngest().ok) return { ok: false, reason: 'offer-cannot-eat', facts: { who } };
      if (this.roomFor('solid') < litres / helping.bites() - 1e-9) return { ok: false, reason: 'offer-full', facts: { who } };
      return { ok: true, named, noun };
    }

    public async answerOffer(food: Stuff, from: Stuff): Promise<OfferAnswer> {
      const terms = this.offerTerms(food, from);
      if (!terms.ok) return 'unanswered';
      const answer = await this.wouldTake(food, from, terms.named);
      if (answer !== 'taken') return answer;
      // ⚠ Somebody took their time: both still here, the food still there to
      // take, and room for it, as things stand NOW.
      const near = !from.isDestroyed() && !food.isDestroyed() && placeOf(from) === placeOf(this);
      const helping = near && PerceptionApi.canReach(from, food) && this.offerTerms(food, from).ok ? this.helpingOf(food) : null;
      if (helping === null) return 'unanswered';
      const palate = MixinApi.isPalate(this) ? this : null;
      await palate?.settleMouthful(food);
      const hungry = this.isHungry();
      const averse = this.averseTo(food);
      palate?.takeMouthful(food, { helping: false });
      // ⭐ It is the hand that held it out that touched it.
      if (MixinApi.isHygienic(from)) from.touchFood(food);
      await helping.swallow(this, 1 / helping.bites(), false);
      await helping.leave();
      this.tellOf([await this.providedBy(idOf(from), hungry, helping.facts.dish, averse)]);
      return 'taken';
    }

    public async wouldTake(_food: Stuff, from: Stuff, named: string): Promise<OfferAnswer> {
      const asked = MixinApi.isHasInteractive(this) ? [...this.getInteractives()][0] : undefined;
      if (!asked) return 'unanswered';
      try {
        const yes = await asked.promptConfirm(`${from.describeFor(this)} holds out ${named} to you. Eat it?`, 'no', {
          lapsesInMs: OFFER_STANDS_MS,
        });
        return yes ? 'taken' : 'refused';
      } catch (err) {
        // Put aside, or left standing until it lapsed: no answer either way.
        if (err instanceof PromptCancelledError) return 'unanswered';
        throw err;
      }
    }
  }
  return DiningMixin;
}

function nowS(): number {
  return WorldClockApi.getNow().rawValue();
}

function idOf(body: Stuff): string {
  return body.getIdentityPath() ?? '';
}

function placeOf(body: Stuff): Stuff | null {
  return MixinApi.isContainable(body) ? body.getContainer() : null;
}

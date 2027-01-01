/**
 * PatronMixin — ⭐ **somebody who orders their own food and drink**:
 * what they would have of what is sold, having it, and putting the glass
 * down after. What they would like best is the palate's answer (`Palate.likesBest`);
 * this brings the offers, and does it all by the verbs a player uses.
 *
 * `frequents` asks it for a round, and a hungry `NPC` for a meal (`fends`). ⭐ They have
 * no money of their own (alpha-money D6): what they order is paid out of the coffers of
 * the ground they work on and comes straight back, so they eat and drink where those are
 * the till, whatever is in them, and nowhere else.
 * Nobody is told why it was that one they had.
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import type { Posed } from '../character/Posed';
import type { Fare, PricedOffer } from '../commerce/PricedOffer';
import type { Flavor } from '../perception/Flavor';
import type Material from '../material/Material';
import type { Dining } from '../metabolism/Dining';
import type { Employed } from '../employment/Employed';
import type { Palate } from '../metabolism/Palate';
import type { Container } from '../spatial/Container';
import type { Stuff } from '../stuff/Stuff';
import type { TasteModality } from '../../platform/idea/modalities/TasteModality';
import { Postures } from '../slot/Postured';
import { BankingApi, Money } from '../../api/banking';
import { CommandLineApi } from '../../api/command-line';
import { ExecutionContextApi } from '../../api/execution-context';
import { MixinApi } from '../../api/mixin';
import { PerceptionApi } from '../../api/perception';
import { StuffApi } from '../../api/stuff';
import { WorldClockApi } from '../../api/worldclock';

/** How long a board that served nothing is left alone, game seconds. */
const UNSERVED_S = 3600;

/** What somebody has settled on, and who sells it. */
interface Choice {
  board: Stuff & PricedOffer;
  fare: Fare;
}

/** …and what it is to a palate: the dish, how it tastes where that can be told, and whether it is a meal at all. */
interface Offer extends Choice {
  dish: string;
  flavor?: Flavor;
  meal: boolean;
}

/** What came of an order, and whether it is eaten or drunk. */
export interface Serving {
  thing: Stuff;
  eaten: boolean;
}

/** A person with a tongue and a seat to hold: what the ordering is done by. */
type PatronHost = Stuff & Container & Dining & Employed & Palate & Posed;

export interface Patron {
  /**
   * ⭐ One round: what they would like best of what the boards here sell,
   * ordered as anybody orders it. Answers what came, for {@link haveServing}.
   */
  orderRound(): Promise<Serving | null>;
  /** Eat or drink what was served, and set down the glass or the plate for the house to find. */
  haveServing(serving: Serving): Promise<void>;
  /**
   * ⭐ They were just handed `amount` of coin. They have no purse (alpha-money
   * D6), so it goes into the coffers of the ground they work on.
   */
  passOn(amount: Money): Promise<void>;
  /** The kinds of food they have only when there is nothing else, by the tags a material's row states. */
  getLastResort(): readonly string[];
  setLastResort(tags: string[]): void;
}

/** A dish is eaten unless it is poured; a good off a shelf is food. */
function isEaten(fare: Fare): boolean {
  return fare.kind === 'good' || fare.eaten;
}

function tasteOf(): TasteModality {
  return PerceptionApi.modalityByName('taste') as TasteModality;
}

/** What stands at `path`, when one thing does. */
function theOne(path: string): Stuff | null {
  const [one, another] = StuffApi.findByIdentityPath(path);
  return one && !another ? one : null;
}

export function PatronMixin<TBase extends MixinConstructor<PatronHost>>(Base: TBase) {
  return class PatronMixin extends Base implements Patron {
    static _mixinName = 'PatronMixin';

    static fieldMeta: FieldMeta = {
      lastResort: { persistent: true, authorable: true },
    };

    /**
     * ⭐ What this person would not call a meal, and has only when there is nothing
     * else. A material's row says what the food is (*raw*, *feed*); whose supper that
     * is not is a person's own to say, so it is on the kind every person extends, and
     * somebody who likes their fish raw says otherwise. Empty: anything will do.
     */
    protected lastResort: string[] = [];

    public getLastResort(): readonly string[] {
      return this.lastResort;
    }
    public setLastResort(tags: string[]): void {
      if (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string' || t === '')) {
        throw new TypeError(`Patron.lastResort is a list of a material's tags; got ${JSON.stringify(tags)}`);
      }
      this.lastResort = [...tags];
    }

    /** The person it is, for the generic base hides them (`MixinConstructor`'s union). */
    private get patron(): PatronHost {
      return this as unknown as PatronHost;
    }

    /**
     * ⭐ Is this a whole food somebody made and set out, with some of it left: nobody's
     * and fresh? What a hand's own
     * house has standing about unmade (a wheel, a ham) is its stock.
     */
    private wouldHelpItselfTo(thing: Stuff): boolean {
      const self = this as unknown as Stuff;
      if (MixinApi.isOrganism(self) && self.isMadeBody()) return false;
      if (!MixinApi.isPortioned(thing) || thing.getPortions() < 2 || thing.getPortionsLeft() === 0) return false;
      if (!MixinApi.isCrafted(thing) || thing.getMaker() === '') return false;
      if (MixinApi.isChattel(thing) && thing.stampedOwner() !== null) return false;
      return !MixinApi.isFresh(thing) || thing.getFreshnessBand() === 'fresh';
    }

    /** ⭐ A whole food standing about where its house works, the kitchen as much as the bar: it costs nothing. */
    protected async setOutAtWork(): Promise<Stuff | null> {
      for (const e of this.patron.getActiveEmployments()) {
        const house = theOne(e.organizationPath);
        if (!house || !MixinApi.isBusiness(house)) continue;
        const stations = house.getRosterAssignments().flatMap((a) => a.station ?? []);
        for (const path of new Set([...house.getOperatingLocations(), ...stations])) {
          const place = theOne(path);
          if (!place || !MixinApi.isContainer(place) || place.isThing()) continue;
          for (const thing of place.getContents()) if (this.wouldHelpItselfTo(thing)) return thing;
        }
      }
      return null;
    }

    /**
     * Food of its own that it is carrying and that has not turned, or null: no
     * seasoning, and what it has only as a {@link lastResort} after any other.
     */
    private keptMeal(): Stuff | null {
      const self = this as unknown as Stuff;
      if (!MixinApi.isContainer(self)) return null;
      let last: Stuff | null = null;
      for (const item of self.getCarriedContents()) {
        if (!MixinApi.isTangible(item) || !item.isEdible() || !MixinApi.isChattel(item)) continue;
        const owner = item.stampedOwner();
        if (owner?.kind !== 'player' || owner.templatePath !== self.getIdentityPath()) continue;
        if (MixinApi.isFresh(item) && item.getFreshnessBand() !== 'fresh') continue;
        const material = item.getMaterial();
        if (!material || (MixinApi.hasEdibility(material) && material.getPinch() !== null)) continue;
        if (this.isMeal(material)) return item;
        last ??= item;
      }
      return last;
    }

    /** Is it anything this person would call a meal, and not only a last resort? */
    private isMeal(material: Material): boolean {
      return !this.lastResort.some((tag) => material.hasTag(tag));
    }

    /**
     * ⭐⭐ **What this person would have**: of everything the
     * boards that {@link feeds feed} them sell,
     * what their palate would like best, and the cheaper of two it likes alike.
     * `eaten` leaves out what is only drunk. Nothing for a made body, which runs on
     * no food. ⚠ A thing of a kind in their {@link lastResort} is had only when there is nothing
     * else, and a seasoning is not a meal at all.
     */
    private async chooseFare(boards: readonly Stuff[], want: { eaten: boolean }): Promise<Choice | null> {
      const self = this as unknown as Stuff;
      if (!MixinApi.isPalate(self) || (MixinApi.isOrganism(self) && self.isMadeBody())) return null;
      const now = WorldClockApi.getNow().rawValue();
      const offers: Offer[] = [];
      for (const board of boards) {
        if (!MixinApi.isPricedOffer(board) || now - (this._unserved.get(board.stuffId) ?? -Infinity) < UNSERVED_S) continue;
        const fares = board.fare().filter((fare) => !want.eaten || isEaten(fare));
        if (fares.length === 0 || !(await this.feeds(board))) continue;
        for (const fare of fares) {
          const offer = await this.offerOf(board, fare);
          if (offer !== null) offers.push(offer);
        }
      }
      const meals = offers.filter((o) => o.meal);
      const liked = self.likesBest(meals.length > 0 ? meals : offers);
      return liked.reduce<Offer | null>((best, o) => (best === null || o.fare.price < best.fare.price ? o : best), null);
    }

    /** What `fare` is to a palate, or `null` for what this person would not have. */
    private async offerOf(board: Choice['board'], fare: Fare): Promise<Offer | null> {
      const self = this as unknown as Stuff & Palate;
      if (fare.kind === 'dish') return { board, fare, dish: fare.recipeId, meal: true };
      const { good } = fare;
      const material = MixinApi.isTangible(good) ? good.getMaterial() : null;
      if (!material || (MixinApi.hasEdibility(material) && material.getPinch() !== null)) return null;
      await self.settleMouthful(good);
      return { board, fare, dish: self.dishOf(good), flavor: tasteOf().flavorOf(good), meal: this.isMeal(material) };
    }

    /** Boards that served nothing when asked, and when (transient). */
    private _unserved = new Map<string, number>();

    /**
     * ⭐ Would what this board charges come straight back (alpha-money D6, D7)? It
     * does where its till is the coffers they are paid into themselves.
     */
    private async feeds(board: Stuff & PricedOffer): Promise<boolean> {
      const who = (this as unknown as Stuff).getIdentityPath();
      const till = who === null ? null : await board.till();
      return till !== null && (await BankingApi.receivingAccountOf(who!)) === till;
    }

    /**
     * ⭐ See {@link Patron.passOn}. They pay it in themselves, in coin, and it is no
     * more than they have on them: what they had no hand for lies where it fell. On
     * ground nobody holds there is nowhere to pay it, and they keep it.
     */
    public async passOn(amount: Money): Promise<void> {
      const self = this as unknown as Stuff;
      const who = self.getIdentityPath();
      const ground = who === null ? null : await BankingApi.receivingAccountOf(who);
      if (ground === null) return;
      await ExecutionContextApi.runAsSelf(async () => {
        const had = Money.of(Math.min(amount.minor, BankingApi.cashOnHand(self).minor), amount.currency);
        if (had.minor <= 0) return;
        await BankingApi.settle(
          { amount: had, reason: 'coin in hand', presented: false, payeeAccountId: ground, payeeKey: who!, category: 'transfer' },
          { kind: 'cash' },
        );
      });
    }

    /**
     * Have it, by the verb a player uses: `buy` a good, `order` a dish. Answers
     * what came, or null when nothing did; that board is then left alone for a
     * while, so a hungry hand does not stand asking an empty bar every beat.
     */
    private async obtain({ board, fare }: Choice): Promise<Stuff | null> {
      const self = this as unknown as Stuff;
      if (!MixinApi.isCommandGiver(self)) return null;
      const had = new Set(this.nearToHand().map((x) => x.stuffId));
      if (fare.kind === 'good') {
        // By its line's own word: `loaf` would buy whichever loaf came first.
        const line = (fare.good.getTemplatePath() ?? '').split('/').pop() ?? '';
        await self.forceCommand(`buy ${CommandLineApi.word(line)} from #${board.stuffId}`);
      } else {
        // Not forced: an order finds who it is for and who makes it through the
        // acting author, which a forced frame never has (`cellars`' finding).
        await self.executeCommand(`order ${CommandLineApi.word(fare.recipeId)} off #${board.stuffId}`);
      }
      const came = this.nearToHand().find((x) => !had.has(x.stuffId) && this.isServing(x, fare));
      if (!came) this._unserved.set(board.stuffId, WorldClockApi.getNow().rawValue());
      return came ?? null;
    }

    /** What they carry, and what lies about where they are: a hand with both full is served on the floor. */
    private nearToHand(): Stuff[] {
      const self = this as unknown as Stuff;
      const place = MixinApi.isContainable(self) ? self.getContainer() : null;
      return [
        ...(MixinApi.isContainer(self) ? self.getCarriedContents() : []),
        ...(place && MixinApi.isContainer(place) ? place.getLooseContents() : []),
      ];
    }

    /** Whether `x` is what `fare` bought: a dish by that name, or a good of that line that is theirs now, or the house's if they buy for it. */
    private isServing(x: Stuff, fare: Fare): boolean {
      const self = this as unknown as Stuff;
      if (fare.kind === 'dish') return MixinApi.isPalate(self) && self.dishOf(x) === fare.recipeId;
      const owner = MixinApi.isChattel(x) ? x.stampedOwner() : null;
      if (x.getTemplatePath() !== fare.good.getTemplatePath()) return false;
      if (owner?.kind === 'player') return owner.templatePath === self.getIdentityPath();
      return (
        owner?.kind === 'organization' &&
        this.patron.getActiveEmployments().some((e) => e.organizationPath === owner.templatePath)
      );
    }

    /**
     * ⭐ One round: what they would like best of what the boards here sell,
     * ordered as anybody orders it. Answers what came, for {@link haveServing}.
     */
    public async orderRound(): Promise<Serving | null> {
      const self = this as unknown as Stuff;
      const place = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (!place || !MixinApi.isContainer(place)) return null;
      const choice = await this.chooseFare(place.getContents(), { eaten: false });
      const came = choice ? await this.obtain(choice) : null;
      return choice && came ? { thing: came, eaten: isEaten(choice.fare) } : null;
    }

    /**
     * Eat or drink what was served, and set down the glass or the plate for the
     * house to find. ⭐ Sitting, a plate is a meal, had like anybody's, and it is
     * cleared when the meal is over (`NPC.onMealOver`). A hand at its work eats on
     * its feet, and waits for what would burn its tongue.
     */
    public async haveServing({ thing, eaten }: Serving): Promise<void> {
      const self = this as unknown as Stuff;
      if (thing.isDestroyed() || !MixinApi.isCommandGiver(self) || !this.nearToHand().includes(thing)) return;
      const working = this.patron.shiftState() === 'on-shift';
      const hurried = working || this.patron.getPosture() !== Postures.Sit;
      if (eaten && hurried && this.wouldScald(thing)) {
        this._tooHot = thing;
        return;
      }
      this._tooHot = null;
      await self.forceCommand(`${eaten ? 'eat' : 'drink'} #${thing.stuffId}${eaten && working ? ' --quick' : ''}`);
      if (this.patron.currentMeal() === null) await this.clearAway(thing);
    }

    /** A dish they were served and are letting stand (transient). */
    private _tooHot: Stuff | null = null;

    private wouldScald(food: Stuff): boolean {
      return tasteOf().scalds(food);
    }

    /** What it was served too hot to eat on its feet, and has stood since; else its own food that it is carrying. */
    protected async eatWhatItHas(): Promise<boolean> {
      const self = this as unknown as Stuff;
      const waiting = this._tooHot;
      if (waiting !== null && !waiting.isDestroyed() && this.nearToHand().includes(waiting)) {
        await this.haveServing({ thing: waiting, eaten: true });
        return true;
      }
      this._tooHot = null;
      // A loaf is several meals: the rest of the one it
      // bought comes before buying another.
      const kept = this.keptMeal();
      if (kept === null || !MixinApi.isCommandGiver(self)) return false;
      await self.forceCommand(`eat #${kept.stuffId}`);
      return true;
    }

    /** Which of these boards sells the food it would have, or null. */
    protected async boardToEatAt(boards: readonly Stuff[]): Promise<Stuff | null> {
      return (await this.chooseFare(boards, { eaten: true }))?.board ?? null;
    }

    /** Eat at `target`, where it stands now: a portion off what the house set out, else what it buys off a board. */
    protected async eatFrom(target: Stuff): Promise<boolean> {
      const self = this as unknown as Stuff;
      if (!MixinApi.isCommandGiver(self)) return false;
      if (await this.wouldHelpItselfTo(target)) {
        if (this.wouldScald(target)) return false;
        await self.forceCommand(`eat #${target.stuffId}${this.patron.shiftState() === 'on-shift' ? ' --quick' : ''}`);
        return true;
      }
      const choice = await this.chooseFare([target], { eaten: true });
      const meal = choice ? await this.obtain(choice) : null;
      if (!meal) return false;
      await this.haveServing({ thing: meal, eaten: true });
      return true;
    }

    /** ⭐ Put down what it was served in, if it is holding it, by the verbs anybody uses: on the counter it is served at, else where it stands. */
    protected async clearAway(thing: Stuff): Promise<void> {
      const self = this as unknown as Stuff;
      if (!MixinApi.isCommandGiver(self)) return;
      // Done with it, whatever is left in it: a melting cube, or more than they had room for.
      if (thing.isDestroyed() || !MixinApi.isBulkable(thing) || !MixinApi.isContainable(thing)) return;
      const holding = (): boolean => thing.getContainer()?.stuffId === self.stuffId;
      if (!holding()) return;
      const place = MixinApi.isContainable(self) ? self.getContainer() : null;
      const counter = place?.getContents().find((x) => MixinApi.isAttendant(x) && MixinApi.isPlacing(x));
      if (counter) await self.forceCommand(`put #${thing.stuffId} on #${counter.stuffId}`);
      if (holding()) await self.forceCommand(`drop #${thing.stuffId}`);
    }
  };
}

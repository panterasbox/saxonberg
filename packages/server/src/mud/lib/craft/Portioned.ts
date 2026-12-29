/**
 * PortionedMixin — ⭐ **a whole food made to be divided** (food-and-drink
 * D28, D29, D69): a pizza, a loaf, a pie, a roast, a wheel of cheese.
 *
 * Portions are counted in place. `cut` divides the whole where it lies and it
 * stays one thing until somebody takes from it: an eater eats a portion off
 * it, a recipe that wants *one cheese* draws a wedge, and `get slice from
 * pizza` takes one away as a thing of its own ({@link takeAway}).
 *
 * ⭐⭐ **One number, so bites and portions cannot double-count.** What is left
 * is kept in portions (`5.9` of eight), and one portion weighs the mass there
 * is over the portions there are. Everything that comes off, a slice or a
 * tasted crumb, goes through {@link Tangible.lighten}, which moves the two
 * together. Eight slices weigh the whole however they were taken, and a wheel
 * that dries out has drier wedges, not fewer.
 *
 * ⭐ Food needs no tool. A knife leaves the portions neat; without one the
 * food is pulled apart: ragged, a band poorer, and crumbs fall. Pulling a
 * portion off an uncut whole does the same to it. A knife helps and never
 * gates (R8).
 *
 * IS: a whole somebody would divide. IS NOT: `Provision` (an egg or a lime
 * would answer *cannot be cut* forever), nor a stack you count off.
 *
 * It answers the shipped `Cuttable` protocol, which its host composes beneath
 * it; there is no `slice` verb.
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type { CommandContributions } from '../../api/command';
import type { AugmentOpts, MarkupAugmenter } from '../../api/mml';
import type { ActRefusal } from './ActPlan';
import type { NounPhrase } from '../description/NounPhrase';
import type { Tangible } from '../material/Tangible';
import type { ArrivalRefusal } from '../spatial/Container';
import type { Containable } from '../spatial/Containable';
import type { Stuff } from '../stuff/Stuff';
import type { MqlQuantity } from '../../api/mql';
import type { Cuttable, CutAnswer, CutRequest } from './Cuttable';
import { Grade } from './Grade';
import { DirtKinds } from '../cleanliness/DirtKind';
import { Quantity } from '../quantity';
import { ContainmentApi } from '../../api/containment';
import { GrammarApi } from '../../api/grammar';
import { MixinApi } from '../../api/mixin';
import { ScheduleApi } from '../../api/schedule';
import { StuffApi } from '../../api/stuff';

/** The row a portion taken away is cloned from; its record is the whole's. */
const PORTION_ROW = '/stuff/thing/items/portion';
/** What a word must look like to be a portion's name. */
const NOUN_SHAPE = /^[a-z][a-z-]*$/;
/** A remainder under this share of a portion goes with the one before it. */
const SCRAP = 0.1;
/** The fewest and the most a whole may be cut into, by whoever says how many. */
const FEWEST_CUT = 2;
const MOST_CUT = 24;
/** Crumbs, for {@link Soilable.soil}. */
const CRUMBS = 0.05;

/** How a whole was divided; `''` is not at all. */
export type Division = '' | 'neat' | 'ragged';

/** What came of taking a portion away. */
export type PortionTaken =
  /** `torn`: the whole was not cut, and this pulled it apart. */
  | { ok: true; portion: Stuff; torn: boolean }
  | ActRefusal<'none-left', { what: string }>
  | ActRefusal<'fixed-in-place'>
  /** What the whole lies in keeps it, and so keeps a slice of it. */
  | ActRefusal<'refused-by-container', { said: string }>
  | ActRefusal<'too-heavy-to-lift'>
  | ActRefusal<'cannot-carry', { why: ArrivalRefusal }>;

export interface Portioned extends Cuttable {
  /** How many portions the whole is; `1` is a portion, or nothing to divide. */
  getPortions(): number;
  setPortions(count: number): void;
  /** What one is called: *slice*, *wedge*, *piece*. */
  getPortionNoun(): string;
  setPortionNoun(noun: string): void;
  /** How many are left, whole; the last may be short. */
  getPortionsLeft(): number;
  getDivision(): Division;
  /** Divide it: its portions are `neat` or `ragged` from here on. */
  setDivision(value: Division): void;
  isCut(): boolean;
  /** What `count` portions weigh, never more than there is. */
  portionKg(count?: number): number;
  /** A portion of this, as a sentence names it: *a slice of red pizza*. */
  portionPhrase(): NounPhrase;
  /** The whole is nothing but its portions, and is called by them: a batch of cookies. */
  isItsPortions(): boolean;
  /** The one word the whole goes by: *pizza*, *loaf*, *wheel*. */
  wholeWord(): string;
  /** …and so many of them: *two slices of red pizza*, *a slice of red pizza*. */
  portionsPhrase(count: number): string;
  /**
   * ⭐ How many of its portions somebody means who asks for `word` of it: `2
   * slices` is two, `slice` one, `all slices` what is left. `null` when the word
   * is no portion of this. The one reading, for a hand and for a mouth.
   */
  portionsAsked(word: string, quantity?: MqlQuantity): number | null;
  /**
   * Somebody starts on one of its portions, to eat a bite at a time: an uncut
   * whole is pulled ragged for it, and it has been begun. The bites are
   * {@link Tangible.lighten}'s, for they come out of the portion.
   */
  beginPortion(): void;
  /** `count` portions go into something else (a recipe's slot). Emptied, it is gone. */
  takePortion(count?: number): Promise<void>;
  /** ⭐ One portion becomes a thing `taker` carries, with the whole's whole record. */
  takeAway(taker: Stuff): Promise<PortionTaken>;
  /** Divided as `whole` is, for a working that hands the same food back. */
  divideLike(whole: Portioned): void;
}

/** `look` says how it is divided and how much is left. */
function portionsAugmenter(text: string, host: Stuff, _viewer: Stuff, opts?: AugmentOpts): string {
  if (opts?.filter && !opts.filter.includes('vision')) return text;
  if (!MixinApi.isPortioned(host) || !host.isCut() || host.getPortions() < 2) return text;
  const left = host.getPortionsLeft();
  const noun = left === 1 ? host.getPortionNoun() : GrammarApi.pluralize(host, host.getPortionNoun());
  const count = `${GrammarApi.inWords(left)} ${host.getDivision() === 'ragged' ? 'ragged ' : ''}${noun}`;
  const line =
    left === host.getPortions()
      ? host.isItsPortions()
        ? `${GrammarApi.cap(count)}.`
        : `It is in ${count}.`
      : `${GrammarApi.cap(count)} ${left === 1 ? 'is' : 'are'} left.`;
  return text ? `${text}\n\n${line}` : line;
}

export function PortionedMixin<TBase extends NestingConstructor<Stuff & Tangible & Cuttable>>(Base: TBase) {
  return class PortionedMixin extends Base implements Portioned {
    static _mixinName: string = 'PortionedMixin';

    /**
     * ⭐ The whole affords `cut` itself: nothing in a lounge confers it, and
     * somebody with empty hands beside a pizza may pull it apart.
     */
    static commandContributions: CommandContributions = {
      environment: ['platform/cmd/crafting/cut.yaml'],
      peers: ['platform/cmd/crafting/cut.yaml'],
    };

    static markupAugmenters: MarkupAugmenter[] = [portionsAugmenter];

    static fieldMeta: FieldMeta = {
      portions: { persistent: true, authorable: true },
      portionNoun: { persistent: true, authorable: true },
      // Authorable: a tray of cookies comes out of the oven divided.
      division: { persistent: true, authorable: true },
      portionsLeft: { persistent: true, runtimeState: true },
    };

    public portions = 1;
    public portionNoun = 'piece';
    public division: Division = '';
    /** Portions still in it, bites and all; `-1` = nothing has come off it. */
    public portionsLeft = -1;

    public getPortions(): number {
      return this.portions;
    }

    public setPortions(count: number): void {
      if (!Number.isInteger(count) || count < 1) {
        throw new RangeError(`portions: a whole number of portions, one or more — got ${String(count)}`);
      }
      this.portions = count;
    }

    public getPortionNoun(): string {
      return this.portionNoun;
    }

    public setPortionNoun(noun: string): void {
      if (typeof noun !== 'string' || !NOUN_SHAPE.test(noun)) {
        throw new RangeError(`portionNoun: one lowercase word (slice) — got '${String(noun)}'`);
      }
      this.portionNoun = noun;
    }

    public getDivision(): Division {
      return this.division;
    }

    public setDivision(value: Division): void {
      if (value !== '' && value !== 'neat' && value !== 'ragged') {
        throw new RangeError(`division: '', 'neat' or 'ragged' — got '${String(value)}'`);
      }
      this.division = value;
    }

    public isCut(): boolean {
      return this.division !== '';
    }

    /** Portions left with what bites took out of them. */
    private shareLeft(): number {
      return this.portionsLeft < 0 ? this.portions : this.portionsLeft;
    }

    public getPortionsLeft(): number {
      const share = this.shareLeft();
      return share > 0 ? Math.max(1, Math.ceil(share - SCRAP)) : 0;
    }

    public portionKg(count = 1): number {
      const kg = this.getMass().rawValue();
      return count >= this.getPortionsLeft() ? kg : (kg / this.shareLeft()) * count;
    }

    public divideLike(whole: Portioned): void {
      this.setPortions(whole.getPortions());
      this.setPortionNoun(whole.getPortionNoun());
      this.setDivision(whole.getDivision());
      this.portionsLeft = whole.getPortionsLeft();
    }

    // ───────────────────────── what it is called ─────────────────────────

    /**
     * *slice of red pizza*. A measure gives way to the portion's own (*loaf of
     * bread*, *slice of bread*), and a portion that is the thing itself is
     * only that (*an oat cookie*, never *a cookie of oat cookies*).
     */
    private portionStem(): string {
      const stem = this.presentationPhrase().bare();
      if (this.portions < 2) return stem;
      const of = this.unmeasured();
      return this.isItsPortions()
        ? of.slice(0, of.length - this.portionPlural().length) + this.portionNoun
        : `${this.portionNoun} of ${of}`;
    }

    /** What it is, with the measure it comes in taken off: *oat cookies*, of a batch of them. */
    private unmeasured(): string {
      return this.presentationPhrase().bare().replace(/^\S+ of /, '');
    }

    private portionPlural(): string {
      return GrammarApi.pluralize(this, this.portionNoun);
    }

    public isItsPortions(): boolean {
      return ` ${this.unmeasured()}`.endsWith(` ${this.portionPlural()}`);
    }

    public portionPhrase(): NounPhrase {
      return GrammarApi.phrase(this.portionStem());
    }

    public portionsPhrase(count: number): string {
      if (count === 1) return this.portionPhrase().indefinite();
      const many = this.isItsPortions() ? this.unmeasured() : `${this.portionPlural()} of ${this.unmeasured()}`;
      return `${GrammarApi.inWords(count)} ${many}`;
    }

    public portionsAsked(word: string, quantity?: MqlQuantity): number | null {
      // Its noun alone: *pizza* is a word of *slice of red pizza*, and names the whole.
      const one = { value: this, keywords: [this.portionNoun], title: this.portionStem() };
      // The count is not part of the name.
      const name = quantity ? word.trim().split(/\s+/).at(-1)! : word;
      if (this.portions < 2 || GrammarApi.nameAmong(name, [one]).kind !== 'one') return null;
      const asked = quantity?.value;
      return asked?.kind === 'count' ? asked.n : asked?.kind === 'all' ? this.getPortionsLeft() : 1;
    }

    public wholeWord(): string {
      return (MixinApi.isPerceptible(this) ? this.getPrimaryKeyword() : undefined) ?? this.presentationPhrase().bare();
    }

    // ───────────────────────── dividing it ─────────────────────────

    public override async cutPlan(req: CutRequest): Promise<CutAnswer> {
      const portions = GrammarApi.pluralize(this, this.portionNoun);
      if (this.isCut()) return { ok: false, reason: 'already-cut', facts: { portions } };
      if (this.portions < 2) return { ok: false, reason: 'not-cuttable' };
      const { into } = req;
      if (into !== null && !(Number.isInteger(into) && into >= FEWEST_CUT && into <= MOST_CUT)) {
        return { ok: false, reason: 'not-cuttable' };
      }
      // A length is a rope's, and a measure cloth's.
      const { for: whose, tight, generous } = req.options;
      if (req.length !== null || whose || tight || generous) return { ok: false, reason: 'not-cuttable' };
      const knife = req.tools.some((t) => MixinApi.isTool(t) && t.hasCapability('cutting'));
      return {
        ok: true,
        // Said and done at once: one line, and nothing to be walked away from.
        durationMs: 0,
        effortW: 0,
        facts: { kind: 'portions' },
        onComplete: () => {
          if (into !== null) {
            // ⭐ What there is of it, shared so many ways, and so from here on.
            this.setPortions(into);
            this.portionsLeft = -1;
          }
          if (knife) this.setDivision('neat');
          else this.pullApart(req.actor);
          return {
            ok: true,
            facts: {
              kind: 'portions',
              what: this.wholeWord(),
              count: this.getPortionsLeft(),
              noun: this.portionNoun,
              portions,
              ragged: !knife,
            },
          };
        },
      };
    }

    /** ⭐ No knife: ragged, a band poorer, and crumbs on whatever it lies on. */
    private pullApart(by: Stuff | null): void {
      const self = this as unknown as Stuff;
      this.setDivision('ragged');
      if (MixinApi.isGraded(self)) self.setGrade(Grade.fromOrdinal(self.getGrade().getOrdinal() - 1));
      const under = MixinApi.isContainable(self) ? (self.getPlacement()?.host ?? null) : null;
      if (under !== null && MixinApi.isSoilable(under)) under.soil(DirtKinds.CRUMBS, CRUMBS, by);
      else if (by !== null && MixinApi.isHygienic(by)) {
        by.soilFrom([{ kind: DirtKinds.CRUMBS, amount: CRUMBS, where: 'floor' }]);
      }
    }

    // ───────────────────────── what comes off it ─────────────────────────

    /** Every gram that leaves takes its share of the count with it. */
    public override async lighten(kg: number): Promise<void> {
      const whole = this.getMass().rawValue();
      this.portionsLeft = whole > kg ? this.shareLeft() * (1 - kg / whole) : 0;
      await super.lighten(kg);
    }

    /**
     * ⭐ A mouth took a portion: that is a slice gone, not a bite out of the
     * whole, though somebody has begun it all the same. Anything smaller is
     * the bite it always was. A portion pulled off an uncut whole leaves the
     * rest ragged.
     */
    public override async takeBite(kg: number): Promise<void> {
      if (this.portions < 2 || kg < this.portionKg() * (1 - SCRAP)) return super.takeBite(kg);
      this.beginPortion();
      await this.lighten(kg);
    }

    public beginPortion(): void {
      const self = this as unknown as Stuff;
      if (!this.isCut()) this.pullApart(null);
      if (MixinApi.isFresh(self)) self.setImparted({ ...self.getImparted(), startedOn: true });
    }

    public async takePortion(count = 1): Promise<void> {
      await this.lighten(this.portionKg(count));
    }

    /**
     * ⭐ A slice is the pie: made of the same things, by the same hand, as
     * hot, as stale and as bad for you. What it carries is per kilogram, or
     * the poison in a sitting's worth, so copied whole it is the slice's
     * share, and all the slices together poison as the pie would have.
     *
     * ⭐ And it is the same person's. What would keep the whole from being
     * taken keeps a slice; what would not leaves the slice titled as the
     * whole is, to its owner or to nobody, never to whoever took it.
     */
    public async takeAway(taker: Stuff): Promise<PortionTaken> {
      const self = this as unknown as Stuff;
      const none = { ok: false, reason: 'none-left', facts: { what: this.wholeWord() } } as const;
      if (this.getPortionsLeft() === 0) return none;
      if (MixinApi.isContainable(self)) {
        if (self.isFixedInPlace()) return { ok: false, reason: 'fixed-in-place' };
        const kept = self.getContainer()?.canRemoveContainable(self, taker);
        if (kept && !kept.ok) {
          return { ok: false, reason: 'refused-by-container', facts: { said: kept.reason } };
        }
      }
      const portion = await StuffApi.clone<Stuff & Containable & Tangible>(PORTION_ROW);
      // Somebody may have had the last of it while this was being plated.
      if (self.isDestroyed() || this.getPortionsLeft() === 0) {
        await StuffApi.destruct(portion);
        return none;
      }
      const kg = this.portionKg();
      const material = this.getMaterial();
      if (material !== null) portion.setMaterial(material);
      portion.setMass(Quantity.of(kg, 'kg'));
      const torn = !this.isCut();
      this.nameAPortion(portion, torn || this.division === 'ragged');
      const refused = this.cannotCarry(taker, portion);
      if (refused !== null) {
        // It goes back when the caller has said why: the refusal names it.
        ScheduleApi.schedule(0, () => void StuffApi.destruct(portion));
        return refused;
      }
      if (torn) this.pullApart(taker);
      const cited = this.recordOnto(portion);
      if (MixinApi.isMadeFrom(portion)) {
        portion.recordMadeBy(MixinApi.isChattel(self) ? self.stampedOwner() : null);
      }
      if (MixinApi.isContainer(taker)) ContainmentApi.move(portion, taker);
      // ⚠ Nothing has waited since the last look at what is left, so two hands
      // at the last slice cannot both have it.
      await this.lighten(kg);
      await cited;
      return { ok: true, portion, torn };
    }

    private cannotCarry(
      taker: Stuff,
      portion: Stuff & Containable,
    ): Extract<PortionTaken, { reason: 'too-heavy-to-lift' | 'cannot-carry' }> | null {
      if (MixinApi.isLoadBearing(taker) && taker.wouldExceedCeiling(portion)) {
        return { ok: false, reason: 'too-heavy-to-lift' };
      }
      const why = MixinApi.isCarrying(taker) ? taker.wouldSetDown(portion) : null;
      return why === null ? null : { ok: false, reason: 'cannot-carry', facts: { why } };
    }

    private nameAPortion(portion: Stuff, ragged: boolean): void {
      const stem = this.portionStem();
      const said = GrammarApi.cap(GrammarApi.phrase(ragged ? `ragged ${stem}` : stem).indefinite());
      if (MixinApi.isVisible(portion)) {
        portion.setShortDescription(stem);
        const off = this.isItsPortions() ? 'one of a batch' : `${ragged ? 'pulled' : 'cut'} from the whole`;
        portion.setLongDescription(`${said}, ${off}.`);
      }
      // ⚠ Never the whole's own word: `get slice from pizza` with a slice in
      // hand would find the slice.
      if (MixinApi.isPerceptible(portion)) portion.setKeywords([...new Set([this.portionNoun, stem])]);
    }

    /**
     * Everything known of the whole, onto a portion of it, at once. Answers the
     * load of the material it was made from, when that is not resident.
     */
    private recordOnto(portion: Stuff): Promise<void> | undefined {
      const self = this as unknown as Stuff;
      if (MixinApi.isPortioned(portion)) {
        portion.setPortionNoun(this.portionNoun);
        portion.setDivision(this.division);
      }
      // Its heat first: the reads below carry on from it.
      if (MixinApi.isThermal(self) && MixinApi.isThermal(portion)) {
        portion.setStampedTemperatureK(self.getTemperature().rawValue());
        portion.setLastAmbientK(self.lastAmbientK);
        const kinetics = self.getKineticRecord();
        if (kinetics !== null) portion.adoptKineticRecord(kinetics);
      }
      if (MixinApi.isComposition(self) && MixinApi.isComposition(portion)) portion.setMakeup(self.getMakeup());
      if (MixinApi.isMoist(self) && MixinApi.isMoist(portion)) portion.setWaterState(self.getWaterState());
      if (MixinApi.isFresh(self) && MixinApi.isFresh(portion)) {
        portion.setImparted(self.getImparted());
        portion.setMicrobialLoad(self.getMicrobialLoad());
      }
      if (MixinApi.isContaminable(self) && MixinApi.isContaminable(portion)) {
        portion.setPathogenLoads(self.getPathogenLoads());
      }
      if (MixinApi.isCrafted(self) && MixinApi.isCrafted(portion)) {
        portion.stamp({
          maker: self.getMaker(),
          grade: self.getGrade(),
          recipe: self.getRecipe(),
          craftedAt: self.getCraftedAt(),
        });
      }
      if (MixinApi.isDosed(self) && MixinApi.isDosed(portion)) {
        portion.stampThermalDose(self.getDoseSeconds(), self.getScorchSeconds());
      }
      return MixinApi.isCrafted(self) && MixinApi.isCrafted(portion) ? portion.setMadeFrom(self.getMadeFrom()) : undefined;
    }
  };
}

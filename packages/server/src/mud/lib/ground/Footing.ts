/**
 * FootingMixin — *a body that stands on the ground.*
 *
 * What a foot is when it comes down (its sole: a shoe's, else its own), how
 * carefully the body is stepping, what a fall does to it, and what the ground
 * does to its feet as they go over it ({@link Footing.tread}), and what rest
 * undoes. The hazards a
 * step meets are the PLACE's, each listed there (`HazardMixin`, `standing`);
 * the floor says only what it is made of and whether it is wet.
 *
 * ⭐⭐ **A step is decided, never rolled** (docs/uncertainty.md): care is a
 * sum of what the body is like and how it is going, and a hazard's difficulty
 * is a number on its row. The same body crossing the same ground the same way
 * always does the same thing, and every term is something it could have read
 * first: loose boots, the dark, the drink, the load, the pace.
 *
 * ⭐ **The ground works on a foot by distance**, never by a chance: rough
 * ground wears a shoe's sole, or rubs a bare soft one raw; a tight shoe rubs a
 * heel into a blister; ice chills a bare foot. An animal's sole and a scaled
 * one are made for it. Each thing is said once, when it comes.
 *
 * ⭐ **A body's own sole changes with walking bare** ({@link NaturalSole}), by
 * one rule for both kinds of it: skin grows a callus and takes the ground the
 * better; horn wears, faster than it grows, and a hoof worn short lames. Time
 * brings either back to where it rests. A shoe spares it: how the shoe wears,
 * works loose or comes off is the shoe's own (`Wearable.treadOn`).
 *
 * Composed on `Creature`: every creature has footing. One with nothing to
 * stand on (a fish, a shade) has no soles and never falls.
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type Material from '../material/Material';
import type { Hazard } from '../hazard/Hazard';
import type { LightBand } from '../perception/Light';
import type { BurdenBand } from '../encumbrance/LoadBearing';
import type { Floor } from './Floor';
import type { LocomotionMode } from '../../platform/idea/LocomotionMode';
import type { InsultKind } from '../../platform/idea/Condition';
import type { Body } from '../species/Body';
import type { MarkupAugmenter } from '../../api/mml';
import type { PartLine } from '../craft/Assembled';
import type { Attired } from '../slot/Attired';
import type { Wearable } from '../slot/Wearable';
import { Quantity } from '../quantity';
import { Reserve } from '../reserve/Reserved';
import { FIT_SAYS_NOTHING_BELOW } from '../slot/SizeChart';
import { MixinApi } from '../../api/mixin';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';
import { GrammarApi } from '../../api/grammar';
import { ConditionApi } from '../../api/condition';
import { LocomotionApi } from '../../api/locomotion';
import { PerceptionApi } from '../../api/perception';
import { MaterialApi } from '../../api/material';
import { AppApi } from '../../api/app';
import { WorldClockApi } from '../../api/worldclock';
import { AppSettingKeys } from '../config/AppSettings';
import { Postures } from '../slot/Postured';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { ExecutionContextApi } from '../../api/execution-context';

/** A body's own step, as it crosses. */
const TheCrossing = SecurityPolicies.AnyOf(
  SecurityPolicies.NobodyActing,
  SecurityPolicies.FromModule('/platform/idea/api/LocomotionLogic#LocomotionLogic'),
);

/** The hazard it is that trips them. */
const TheHazardItself = SecurityPolicies.AnyOf(
  SecurityPolicies.NobodyActing,
  SecurityPolicies.AllOf(SecurityPolicies.FromMixin('HazardMixin'), SecurityPolicies.SelfSubject(0)),
);

/** A shoe, of the slot it goes in or a foot it goes on; and the feet themselves. */
const AShoeForIt = SecurityPolicies.AnyOf(
  SecurityPolicies.NobodyActing,
  SecurityPolicies.SelfOnly,
  SecurityPolicies.FromMixin('WearableMixin', {
    where: (shoe, target, _method, [at]) => {
      const body = target as Stuff;
      if (typeof at !== 'string' || !MixinApi.isSlotted(body)) return false;
      const covering = MixinApi.isOrganism(body) ? (body.getBody()?.getSlotsCovering(at) ?? []).map((s) => s.name) : [];
      return [at, ...covering].some((slot) => (shoe as Stuff & Wearable).fitsSlot(body, slot));
    },
  }),
);

/** A farrier's shop, for whoever is acting, on a body they may have it done to. */
const TheShopTheyPay = SecurityPolicies.AnyOf(
  SecurityPolicies.NobodyActing,
  SecurityPolicies.SelfOnly,
  SecurityPolicies.AllOf(
    SecurityPolicies.FromModule('/platform/thing/Tariff', { includeSubclasses: true }),
    SecurityPolicies.Custom((_caller, target) => {
      const actor = ExecutionContextApi.getActor() as Stuff | null;
      return actor !== null && MixinApi.isAttired(target as Stuff) && (target as Stuff & Attired).mayBeFittedBy(actor).ok;
    }, 'MayFitIt'),
  ),
);

/** What a foot comes down on the ground with. */
export interface Sole {
  /** What it is made of, or `null` when that is not known. */
  readonly material: Material | null;
  /** The shoe, or `null` for the body's own sole. */
  readonly shoe: Stuff | null;
  /** What hobnails or studs do to its grip; `1` for a plain sole. */
  readonly tread: number;
  /** How whole it is, `0..1`; a body's own sole is whole. */
  readonly condition: number;
}

export interface Footing {
  /** ⭐ The sole at `foot`: the outermost shoe there, else the foot's own. */
  soleAt(foot: string): Sole;
  /**
   * ⭐ Does this step clear `hazard`, crossing by `mode`? Care against the
   * hazard's difficulty; for a slick one, against how badly the sole holds
   * what it stands on.
   */
  stepClears(hazard: Stuff & Hazard, mode: string): boolean;
  /**
   * ⭐ The foot something sharp underneath would cut, or `null` when a sole
   * turns it: one as hard as shoe leather or stout cloth, and whole enough,
   * comes between.
   */
  footOpenToEdge(): string | null;
  /**
   * ⭐ Go down over `hazard`: what the hands held flies, the body lies where
   * it fell, and the foot is bruised or, at a run, turned. A body on more than
   * two feet scrambles up again.
   */
  takeFall(hazard: Stuff & Hazard, mode: string): void;
  /**
   * ⭐ What `distanceM` of `floor` does to these feet, crossed by `mode` under
   * the body's own power: wear on a shoe's sole, a rub toward a blister, the
   * cold, the dirt, and what it makes of a bare sole.
   */
  tread(floor: Stuff & Floor, distanceM: number, mode: LocomotionMode): void;
  /** ⭐ How far this body has gone on its own feet since midnight, metres. */
  walkedTodayM(): number;
  /**
   * ⭐ Is this a person on their own bare feet? Never an animal, a hoof, or a
   * made body with no feeling in its feet.
   */
  isBarefoot(): boolean;
  /**
   * ⭐ Are these feet in shoes? A sock is not one, bare or soled by nature is
   * not either; `null` for a body that stands on nothing a shoe goes on.
   */
  isShod(): boolean | null;
  /** Time off them: a rub eases, the chill goes, a callus in a shoe fades and horn grows back. */
  restFeet(minutes: number): void;
  /** ⭐ A farrier's hand on them: their own soles as they grow, no bruise left, and what they are shod in set fast. */
  tendFeet(): void;
  /**
   * ⭐ `foot` bruises, and the body goes lame on it. `told` is what whoever's it
   * is feels; the room sees it go lame, after what else it saw (`after`:
   * *throws a shoe*).
   */
  goLame(foot: string, told: string, after?: string): void;
  /**
   * What `slot` was shod in is off it: `thrown` when the ground took it, which
   * `look` tells for as long as the hoof goes bare. Taken off by a hand, there
   * is nothing to tell.
   */
  shoeOff(slot: string, thrown: boolean): void;
  /**
   * ⭐ Has this body, still shod on some feet, thrown the shoe of one that is
   * bare? One never shod has thrown nothing.
   */
  hasThrownShoe(): boolean;
  /**
   * A person who comes into the world barefoot has always gone so: their
   * soles are as hard as soles get. Nothing for anybody else, or a second time.
   */
  hardenSoles(): void;
}

/** The callus reserve's key: `0` a soft sole, `100` as hard as it gets. */
export const CALLUS_RESERVE_KEY = 'callus';

/** The hoof reserve's key: `100` a whole hoof, `0` none left. */
export const HORN_RESERVE_KEY = 'horn';

/**
 * ⭐ A body's own sole: a stock that walking bare moves off where it rests, and
 * time brings back by half of what is between, every so many days. A body with
 * no reserve of it is where it rests.
 */
interface NaturalSole {
  readonly reserve: string;
  /** Where it stands left alone, `0..100`. */
  readonly atRest: number;
  readonly halfLifeDays: { readonly key: string; readonly fallback: number };
  /** Does it come back bare too? Skin softens only in a shoe; horn grows whatever is under it. */
  readonly backBare: boolean;
}

/** Skin: it grows a callus, and the callus fades. */
const SKIN: NaturalSole = {
  reserve: CALLUS_RESERVE_KEY,
  atRest: 0,
  halfLifeDays: { key: AppSettingKeys.footingCallusHalfLifeDays, fallback: 20 },
  backBare: false,
};

/** Horn: it wears, and grows back. */
const HORN: NaturalSole = {
  reserve: HORN_RESERVE_KEY,
  atRest: 100,
  halfLifeDays: { key: AppSettingKeys.footingHornHalfLifeDays, fallback: 10 },
  backBare: true,
};

/** How much of `sole` this body has, `0..100`. */
function stockOf(self: Stuff, sole: NaturalSole): number {
  return MixinApi.isReserved(self) ? (self.reserves[sole.reserve]?.currentValue ?? sole.atRest) : sole.atRest;
}

function setStock(self: Stuff, sole: NaturalSole, pct: number): void {
  if (!MixinApi.isReserved(self)) return;
  self.setReserve(new Reserve(sole.reserve, Quantity.of(100, '%'), Quantity.of(Math.max(0, pct), '%'), 'biological', null));
}

/** How far the ground has got with a pair of feet; each comes to something at `1`. */
interface Rub {
  /** The heels, in a shoe too small. */
  heel: number;
  /** The soles, on rough ground. */
  sole: number;
  /** The cold, over ice and snow. */
  chill: number;
}

/** What the softest ground builds of a callus, beside the roughest. */
const CALLUS_ON_SOFT_GROUND = 0.25;

/** The tightness the blister distance is stated at. */
const STATED_TIGHTNESS = 0.1;

/** The chill's own half-life off the ice, hours: feet warm sooner than they heal. */
const CHILL_HALF_LIFE_H = 0.5;

/** The body of whatever stands on hooves, else `null`. */
function hoofedBodyOf(self: Stuff): Body | null {
  const body = MixinApi.isOrganism(self) ? self.getBody() : null;
  return body !== null && body.hoofKind() !== null ? body : null;
}

/** An animal has no stated pronouns; it goes by its sex. */
function pronounOf(self: Stuff, kind: 'subj' | 'obj' | 'poss'): string {
  const sex = !MixinApi.isGendered(self) && MixinApi.isOrganism(self) ? self.getSex() : null;
  if (sex === 'female') return kind === 'subj' ? 'she' : 'her';
  if (sex === 'male') return kind === 'subj' ? 'he' : kind === 'obj' ? 'him' : 'his';
  return GrammarApi.pronoun(self, kind);
}

/** What a look at a body says of what it stands on. */
function feetAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  const hoofed = hoofedBodyOf(host);
  const lines = hoofed !== null ? hoofLines(host, hoofed, viewer) : host === viewer ? ownFootLines(host) : [];
  if (lines.length === 0) return text;
  const line = lines.join(' ');
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/** ⭐ How a hoofed body is shod, to anybody who looks. */
function hoofLines(host: Stuff, body: Body, viewer: Stuff): string[] {
  if (!MixinApi.isAttired(host)) return [];
  const own = host === viewer;
  const plural = !own && MixinApi.isGendered(host) && pronounOf(host, 'subj') === 'they';
  const whose = own ? 'Your' : GrammarApi.cap(pronounOf(host, 'poss'));
  const hooves = host.footSites();
  const lines: string[] = [];
  const loose = hooves.filter((h) => {
    const shoe = host.outermostAt(h) as Stuff | null;
    return shoe !== null && MixinApi.isWearable(shoe) && shoe.fitOn(host).looseness > FIT_SAYS_NOTHING_BELOW;
  });
  if (host.bareFootSites().length === 0) {
    const is = own || plural ? 'are' : 'is';
    lines.push(`${own ? 'You' : GrammarApi.cap(pronounOf(host, 'subj'))} ${is} shod${loose.length === 0 && hooves.length > 2 ? ' all round' : ''}.`);
  } else {
    if (MixinApi.isFooting(host) && host.hasThrownShoe()) {
      lines.push(`${own ? 'You' : GrammarApi.cap(pronounOf(host, 'subj'))} ${own || plural ? 'have' : 'has'} thrown a shoe.`);
    }
    if (stockOf(host, HORN) <= dial(AppSettingKeys.footingHornShortAt, 20)) lines.push(`${whose} hooves are worn short.`);
  }
  for (const h of loose) lines.push(`${whose} ${body.whichFoot(h)} shoe is loose.`);
  return lines;
}

/**
 * ⭐ Your own feet, to yourself: what a shoe and the ground have done to them.
 * Somebody else's are `assess`'s; that they are bare at all is `look`'s, beside
 * their dirt (`Creature.soilLookLine`).
 */
function ownFootLines(host: Stuff): string[] {
  if (!MixinApi.isVitals(host)) return [];
  const rubbed = new Set(host.getConditions().flatMap((c) => (c.kind === 'trauma' && c.type === 'blister' ? [c.mechanism] : [])));
  const lines: string[] = [];
  if (rubbed.has('chafing')) lines.push('Your heels are blistered.');
  if (rubbed.has('scraping')) lines.push(RAW_SOLES);
  if (stockOf(host, SKIN) >= dial(AppSettingKeys.footingCallusHardAt, 60)) lines.push('The soles of your feet are hard as leather.');
  return lines;
}

const RAW_SOLES = 'The soles of your feet are rubbed raw.';

/** The soles a pair counts as parts of itself, when it counts them. */
function countedSoles(shoe: Stuff): PartLine | null {
  if (!MixinApi.isAssembled(shoe)) return null;
  return shoe.getParts().find((l) => l.role === 'wear' && l.count > 1) ?? null;
}

/** Has the ground come through `shoe`: through one of the soles it counts, else through the whole of it? */
function isSoleGone(shoe: Stuff): boolean {
  const soles = countedSoles(shoe);
  return soles !== null ? soles.failed > 0 : MixinApi.isDurable(shoe) && shoe.isBroken();
}

/** ⭐ That it has, to whoever stands in it. A pair knows how many of its soles are gone and never which. */
function soleGoneLine(shoe: Stuff): string {
  const called = shoe.presentationPhrase().bare();
  // `pair of canvas shoes`: the pair is two of them.
  const pair = /^pair of (.+)$/.exec(called);
  const yours = `your ${pair?.[1] ?? called}`;
  const soles = countedSoles(shoe);
  if (soles !== null) return `One of the ${soles.plural || `${soles.part}s`} of ${yours} has worn through.`;
  return `${GrammarApi.cap(yours)} ${pair !== null ? 'have' : 'has'} worn through.`;
}

/** What the light costs a step. */
const DARK_SHARE: Readonly<Record<LightBand, number>> = {
  'pitch-black': 1,
  'very-dim': 0.6,
  dim: 0.2,
  lit: 0,
  bright: 0,
  blinding: 0.6,
};

/** What the load costs a step. */
const BURDEN_SHARE: Readonly<Record<BurdenBand, number>> = {
  none: 0,
  light: 0,
  fair: 0,
  laden: 0.4,
  heavy: 0.8,
  over: 1,
};

function dial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    // @quiet a world with no AppSettings singleton (a bare test) reads the seed.
    return fallback;
  }
}

/** The game day it is, counted from the world's first. */
function today(): number {
  return Math.floor(WorldClockApi.getNow().rawValue() / 86_400);
}

function hardnessOf(material: Stuff | null | undefined): number {
  return material && MixinApi.hasSolidity(material) ? material.getHardness().rawValue() : 0;
}

/** A person, with a body that runs on feeling: a made one has no sore feet. */
function hasFeelingFeet(self: Stuff): boolean {
  return MixinApi.isOrganism(self) && self.isPerson() && MixinApi.hasPhysiology(self.getSpecies());
}

/**
 * Is `foot`, with nothing on it, a person's bare foot? It is one a shoe could
 * go on, and no hoof.
 */
function isBareFoot(self: Stuff, foot: string): boolean {
  const body = MixinApi.isOrganism(self) ? self.getBody() : null;
  if (body === null || body.getSlotsCovering(foot).length === 0) return false;
  return body.hoofKind() === null && hasFeelingFeet(self);
}

/** Is the foot's own outside a sole already (a scale, a hide, a hoof)? */
function isNaturalSole(self: Stuff, foot: string): boolean {
  const skin = MixinApi.isOrganism(self) ? self.getBody()?.integumentAt(foot)?.skin : undefined;
  if (!skin) return false;
  return hardnessOf(MaterialApi.materials().peek(skin.material)) >= dial(AppSettingKeys.footingNaturalSoleHardness, 4);
}

export function FootingMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  class FootingMixin extends Base implements Footing {
    static _mixinName = 'FootingMixin';
    static markupAugmenters: MarkupAugmenter[] = [feetAugmenter];
    static fieldMeta: FieldMeta = {
      rub: { persistent: true, runtimeState: true },
      walkedM: { persistent: true, runtimeState: true },
      walkedDay: { persistent: true, runtimeState: true },
      thrownFrom: { persistent: true, runtimeState: true },
    };

    /** How far a shoe, the ground and the cold have got with these feet. */
    public rub: Rub = { heel: 0, sole: 0, chill: 0 };

    /** How far they have gone on {@link walkedDay}, metres. */
    public walkedM = 0;
    /** The day {@link walkedM} is of: whole game days since the world began. */
    public walkedDay = -1;

    /** The slots whose last shoe was thrown: how a hoof that lost one is told from one never shod. */
    public thrownFrom: string[] = [];

    /** Are these feet on ice now? Said when it begins, not at every step. */
    private _onIce = false;
    /** How the shoe on them pinches, and what was on when it was measured. */
    private _pinch: { on: string; tightness: number } | null = null;

    /** What this body stands on, by part. */
    private feet(): readonly string[] {
      const self = this as unknown as Stuff;
      return MixinApi.isAttired(self) ? self.footSites() : [];
    }

    public soleAt(foot: string): Sole {
      const self = this as unknown as Stuff;
      const shoe = MixinApi.isAttired(self) ? (self.outermostAt(foot) as Stuff | null) : null;
      if (shoe !== null) {
        return {
          material: MixinApi.isTangible(shoe) ? shoe.getMaterial() : null,
          shoe,
          tread: MixinApi.isWearable(shoe) ? shoe.getTread() : 1,
          condition: MixinApi.isDurable(shoe) ? shoe.getCondition() : 1,
        };
      }
      const species = MixinApi.isOrganism(self) ? self.getSpecies() : null;
      const skin = MixinApi.isOrganism(self) ? self.getBody()?.integumentAt(foot)?.skin : undefined;
      // A made body has no skin: its foot is what its kind is made of.
      const made = species !== null && !MixinApi.hasPhysiology(species);
      const material = made ? species.getDefaultMaterial() : skin ? MaterialApi.materials().peek(skin.material) : null;
      return {
        material,
        shoe: null,
        tread: 1,
        condition: 1,
      };
    }

    public stepClears(hazard: Stuff & Hazard, mode: string): boolean {
      const [foot] = this.feet();
      if (foot === undefined) return true;
      const sole = this.soleAt(foot);
      const difficulty =
        hazard.getUnderfoot() === 'slick'
          ? hazard.getDifficulty() * (1 - this.holdOf(sole, hazard))
          : hazard.getDifficulty();
      const spare = this.careOf(sole, hazard, mode) - difficulty;
      if (spare < 0) return false;
      // ⭐ The load last, and only when it could decide it: weighing everything
      // a body carries costs more than the rest of the step together.
      const worst = dial(AppSettingKeys.footingLoadCost, 0.3);
      const self = this as unknown as Stuff;
      if (spare >= worst || !MixinApi.isLoadBearing(self)) return true;
      return spare >= BURDEN_SHARE[self.burdenBand()] * worst;
    }

    /** How well the sole holds what the slick hazard puts under it, `0..1`. */
    private holdOf(sole: Sole, hazard: Stuff & Hazard): number {
      if (sole.material === null || !MixinApi.hasSolidity(sole.material)) return 0;
      const held = sole.material.gripAgainst(hazard.getFootingSurface(), true) * sole.tread;
      return Math.min(1, Math.max(0, held));
    }

    /** How carefully this step is taken, the load aside: `1` for a sober walk in shoes that fit, by day. */
    private careOf(sole: Sole, hazard: Stuff & Hazard, mode: string): number {
      const self = this as unknown as Stuff;
      let care = 1;
      if (sole.shoe !== null && MixinApi.isWearable(sole.shoe)) {
        care -= sole.shoe.fitOn(self).looseness * dial(AppSettingKeys.footingLooseCost, 4);
      }
      const pace = LocomotionApi.modeOf(mode)?.getSpeed() ?? 1;
      care -=
        pace > 1
          ? (pace - 1) * dial(AppSettingKeys.footingPaceCost, 0.25)
          : (pace - 1) * dial(AppSettingKeys.footingSlowGain, 0.3);
      const place = MixinApi.isContainable(self) ? self.getContainer() : null;
      const light = place === null ? null : PerceptionApi.lightBandFor(self, place);
      if (light !== null) care -= DARK_SHARE[light.band] * dial(AppSettingKeys.footingDarkCost, 0.4);
      if (MixinApi.isMetabolic(self)) {
        care -= Math.min(1, self.getBAC().rawValue() * dial(AppSettingKeys.footingDrinkCostPerBac, 3));
      }
      // Seen coming: found before, or made out now, in light enough to see by.
      if (light?.dark !== true && PerceptionApi.perceives(self, hazard, PerceptionApi.modeAttention(mode))) {
        care += dial(AppSettingKeys.footingSeenGain, 0.15);
      }
      return care;
    }

    public footOpenToEdge(): string | null {
      const [foot] = this.feet();
      if (foot === undefined) return null;
      const sole = this.soleAt(foot);
      const hardness =
        sole.material !== null && MixinApi.hasSolidity(sole.material) ? sole.material.getHardness().rawValue() : 0;
      return hardness * sole.condition >= dial(AppSettingKeys.footingSoleTurnsHardness, 3.5) ? null : foot;
    }

    @CallSecurity(TheHazardItself)
    public takeFall(hazard: Stuff & Hazard, mode: string): void {
      const self = this as unknown as Stuff;
      const feet = this.feet();
      if (!MixinApi.isPosed(self)) return;
      const how = hazard.getUnderfoot();
      if (how !== '' && feet.length > 2) {
        this.tellScramble(hazard);
      } else {
        // A trap has already said what happened; the hands say the rest.
        const flown = MixinApi.isCarrying(self) ? self.releaseHeld(undefined, how !== '') : [];
        self.setPosture(Postures.Lie);
        if (how !== '') this.tellFall(hazard, flown);
      }
      const [foot] = feet;
      if (how === '' || foot === undefined) return;
      const energy = (LocomotionApi.modeOf(mode)?.getSpeed() ?? 1) * dial(AppSettingKeys.footingFallEnergy, 1);
      const turned = energy >= dial(AppSettingKeys.footingSprainAtEnergy, 1.5);
      ConditionApi.inflict(self, { mechanism: turned ? 'wrenching' : 'blunt', site: foot, energy });
    }

    // ⭐ Every step of every body runs this, so it reads what is on the foot
    // once and asks the rest only of what is there: a shoe that fits, on
    // boards, costs that one read.
    @CallSecurity(TheCrossing)
    public tread(floor: Stuff & Floor, distanceM: number, mode: LocomotionMode): void {
      const self = this as unknown as Stuff;
      if (!(distanceM > 0) || mode.getGroundContact() === 'none') return;
      this.walkedM = this.walkedTodayM() + distanceM;
      this.walkedDay = today();
      if (!MixinApi.isAttired(self) || !MixinApi.isOrganism(self)) return;
      const body = self.getBody();
      const foot = body?.standingParts()[0];
      if (body === null || foot === undefined) return;
      const roughM = floor.roughness() * distanceM;
      if (body.hoofKind() !== null) {
        if (roughM > 0) this.treadHooves(roughM);
        return;
      }
      const layers = self.coveringAt(foot) as readonly Stuff[];
      const shoe = layers[0];
      if (shoe === undefined) {
        if (isBareFoot(self, foot)) this.treadBare(floor, foot, distanceM);
        return;
      }
      this._onIce = false;
      if (roughM > 0 && MixinApi.isWearable(shoe)) {
        const gone = isSoleGone(shoe);
        shoe.treadOn(self, foot, roughM);
        if (!gone && isSoleGone(shoe)) this.tellFeet(soleGoneLine(shoe));
        if (MixinApi.isDurable(shoe) && shoe.isBroken() && hasFeelingFeet(self)) this.scrape(foot, roughM);
      }
      const tightness = this.pinchOf(shoe, layers, body);
      if (tightness > 0) this.chafe(shoe, tightness, distanceM);
    }

    public walkedTodayM(): number {
      return this.walkedDay === today() ? this.walkedM : 0;
    }

    /** A bare foot over it: the sole, the dirt, the cold, and the callus it grows. */
    private treadBare(floor: Stuff & Floor, foot: string, distanceM: number): void {
      const self = this as unknown as Stuff;
      const rough = floor.roughness();
      const raw = rough > 0 && this.scrape(foot, rough * distanceM);
      if (!raw && !isNaturalSole(self, foot)) {
        const buildM = distanceM * (CALLUS_ON_SOFT_GROUND + (1 - CALLUS_ON_SOFT_GROUND) * rough);
        setStock(self, SKIN, stockOf(self, SKIN) + (100 * buildM) / dial(AppSettingKeys.footingCallusM, 12000));
      }
      floor.foulBareFeetOf(self);
      const icy = floor.isIcyUnderfoot();
      if (icy && !this._onIce) this.tellFeet('Your bare feet ache with the cold.');
      this._onIce = icy;
      if (!icy) return;
      const chill = this.rub.chill + distanceM / dial(AppSettingKeys.footingChillM, 120);
      this.rub = { ...this.rub, chill: chill < 1 ? chill : 0 };
      if (chill >= 1) this.freeze();
    }

    /** Hard ground under hooves: each shoe takes it for its own hoof, and what is bare wears. */
    private treadHooves(roughM: number): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isAttired(self)) return;
      const hooves = this.feet();
      for (const hoof of hooves) {
        const shoe = self.outermostAt(hoof) as Stuff | null;
        if (shoe !== null && MixinApi.isWearable(shoe)) shoe.treadOn(self, hoof, roughM);
      }
      const bare = self.bareFootSites();
      const [sore] = bare;
      if (sore === undefined) return;
      const worn = (100 * roughM * bare.length) / hooves.length / dial(AppSettingKeys.footingHornM, 40000);
      setStock(self, HORN, stockOf(self, HORN) - worn);
      if (stockOf(self, HORN) > dial(AppSettingKeys.footingHornShortAt, 20)) return;
      const bruised =
        MixinApi.isVitals(self) && self.getConditions().some((c) => c.kind === 'trauma' && c.type === 'contusion' && c.site === sore);
      if (!bruised) this.goLame(sore, 'Your hooves are worn short.');
    }

    @CallSecurity(AShoeForIt)
    public goLame(foot: string, told: string, after = ''): void {
      const self = this as unknown as Stuff;
      const body = MixinApi.isOrganism(self) ? self.getBody() : null;
      if (body === null) return;
      this.tellFeet(told);
      const which = body.whichFoot(foot, body.hoofKind() === null ? 'foot' : 'hoof');
      const they = pronounOf(self, 'subj');
      const goes = MixinApi.isGendered(self) && they === 'they' ? 'go' : 'goes';
      MessageApi.scene(self)
        .topic('act.deed')
        .toPeers(
          after === ''
            ? Mml.compose`${Mml.actor(self).capitalized()} goes lame on the ${Mml.text(which)}.`
            : Mml.compose`${Mml.actor(self).capitalized()} ${Mml.text(after)}. ${Mml.text(GrammarApi.cap(they))} ${Mml.text(goes)} lame on the ${Mml.text(which)}.`,
        )
        .send();
      ConditionApi.inflict(self, { mechanism: 'blunt', site: foot, energy: dial(AppSettingKeys.footingHoofBruiseEnergy, 3) });
    }

    @CallSecurity(AShoeForIt)
    public shoeOff(slot: string, thrown: boolean): void {
      const others = this.thrownFrom.filter((s) => s !== slot);
      this.thrownFrom = thrown ? [...others, slot] : others;
    }

    public hasThrownShoe(): boolean {
      const self = this as unknown as Stuff;
      if (this.thrownFrom.length === 0 || !MixinApi.isAttired(self) || !MixinApi.isOrganism(self)) return false;
      const body = self.getBody();
      if (body === null || !this.feet().some((foot) => self.outermostAt(foot) !== null)) return false;
      return self.bareFootSites().some((foot) => body.getSlotsCovering(foot).some((s) => this.thrownFrom.includes(s.name)));
    }

    @CallSecurity(TheShopTheyPay)
    public tendFeet(): void {
      const self = this as unknown as Stuff;
      for (const sole of [SKIN, HORN]) if (stockOf(self, sole) !== sole.atRest) setStock(self, sole, sole.atRest);
      const feet = this.feet();
      if (MixinApi.isVitals(self)) {
        for (const c of [...self.getConditions()]) {
          if (c.kind === 'trauma' && c.type === 'contusion' && feet.includes(c.site)) self.relieve(c);
        }
      }
      if (!MixinApi.isAttired(self) || !MixinApi.isSlotted(self)) return;
      // Off and on again: a shoe is set fast by being put on.
      for (const shoe of new Set(feet.map((foot) => self.outermostAt(foot)))) {
        if (shoe !== null && MixinApi.isContainable(shoe)) self.seatInSlots(shoe, [...shoe.occupiedSlots().values()].flat());
      }
    }

    public isBarefoot(): boolean {
      const self = this as unknown as Stuff;
      const [foot] = this.feet();
      return foot !== undefined && MixinApi.isAttired(self) && self.outermostAt(foot) === null && isBareFoot(self, foot);
    }

    public isShod(): boolean | null {
      const self = this as unknown as Stuff;
      const [foot] = this.feet();
      if (foot === undefined || !MixinApi.isAttired(self) || hoofedBodyOf(self) !== null) return null;
      const layers = self.coveringAt(foot) as readonly Stuff[];
      return layers.some((l) => !MixinApi.isConstructed(l) || (l.getConstruction()?.getFabric()?.stretch ?? 1) <= 1);
    }

    public restFeet(minutes: number): void {
      if (!(minutes > 0)) return;
      const { heel, sole, chill } = this.rub;
      if (heel > 0 || sole > 0 || chill > 0) {
        const kept = 0.5 ** (minutes / 60 / dial(AppSettingKeys.footingRubHalfLifeHours, 12));
        this.rub = { heel: heel * kept, sole: sole * kept, chill: chill * 0.5 ** (minutes / 60 / CHILL_HALF_LIFE_H) };
      }
      const self = this as unknown as Stuff;
      for (const sole of [SKIN, HORN]) {
        const off = stockOf(self, sole) - sole.atRest;
        if (off === 0 || (!sole.backBare && !this.isCovered())) continue;
        const days = dial(sole.halfLifeDays.key, sole.halfLifeDays.fallback);
        if (days > 0) setStock(self, sole, sole.atRest + off * 0.5 ** (minutes / 1440 / days));
      }
    }

    /** Is there anything on these feet? */
    private isCovered(): boolean {
      const [foot] = this.feet();
      return foot !== undefined && this.soleAt(foot).shoe !== null;
    }

    public hardenSoles(): void {
      const self = this as unknown as Stuff;
      const [foot] = this.feet();
      if (foot === undefined || !MixinApi.isReserved(self) || self.hasReserve(CALLUS_RESERVE_KEY)) return;
      if (this.isBarefoot() && !isNaturalSole(self, foot)) setStock(self, SKIN, 100);
    }

    /**
     * How much a shoe pinches, or `0` where it says nothing of its fit or
     * nobody feels it. Measured when what is on the foot, its cut or the foot
     * itself changes, not at every step.
     */
    private pinchOf(shoe: Stuff, layers: readonly Stuff[], body: Body): number {
      const self = this as unknown as Stuff;
      if (!MixinApi.isWearable(shoe) || !MixinApi.isOrganism(self)) return 0;
      const on = `${layers.map((l) => l.stuffId).join()}:${shoe.getCutToFoot()}:${self.bornMeasure('foot', body)}`;
      if (this._pinch?.on !== on) {
        const tightness = hasFeelingFeet(self) ? shoe.fitOn(self).tightness : 0;
        this._pinch = { on, tightness: tightness > FIT_SAYS_NOTHING_BELOW ? tightness : 0 };
      }
      return this._pinch.tightness;
    }

    /** A shoe too small for the heel in it. */
    private chafe(shoe: Stuff, tightness: number, distanceM: number): void {
      if (this.isRubbed('chafing')) return;
      const heel = this.rub.heel + (tightness / STATED_TIGHTNESS) * (distanceM / dial(AppSettingKeys.footingBlisterM, 200));
      this.rub = { ...this.rub, heel: heel < 1 ? heel : 0 };
      if (heel >= 1) this.wound('chafing', `Your heels are rubbing raw in ${shoe.presentationPhrase().indefinite()}.`);
    }

    /** Rough ground on a soft sole, less what a callus takes of it. Is the sole raw? */
    private scrape(foot: string, roughM: number): boolean {
      const self = this as unknown as Stuff;
      if (isNaturalSole(self, foot)) return false;
      if (this.isRubbed('scraping')) return true;
      const takes = 1 - stockOf(self, SKIN) / dial(AppSettingKeys.footingCallusHardAt, 60);
      if (takes <= 0) return false;
      const sole = this.rub.sole + (takes * roughM) / dial(AppSettingKeys.footingRawSoleM, 150);
      this.rub = { ...this.rub, sole: sole < 1 ? sole : 0 };
      if (sole >= 1) this.wound('scraping', RAW_SOLES);
      return sole >= 1;
    }

    /** Has this already come up a blister, and not closed yet? */
    private isRubbed(how: InsultKind): boolean {
      const self = this as unknown as Stuff;
      return MixinApi.isVitals(self) && self.getConditions().some((c) => c.kind === 'trauma' && c.type === 'blister' && c.mechanism === how);
    }

    /** The cold gets into them. Said as the frostbite lands, and not again while it lasts. */
    private freeze(): void {
      const had = this.isFrostbitten();
      this.wound('cold', null);
      if (!had && this.isFrostbitten()) this.tellFeet('Your feet have gone numb and white.');
    }

    private isFrostbitten(): boolean {
      const self = this as unknown as Stuff;
      const feet = this.feet();
      return MixinApi.isVitals(self) && self.getConditions().some((c) => c.kind === 'trauma' && c.type === 'frostbite' && feet.includes(c.site));
    }

    private wound(mechanism: 'chafing' | 'scraping' | 'cold', line: string | null): void {
      const self = this as unknown as Stuff;
      if (line !== null) this.tellFeet(line);
      const energy = dial(AppSettingKeys.footingFootWoundEnergy, 0.5);
      for (const site of this.feet()) ConditionApi.inflict(self, { mechanism, site, energy });
    }

    /** What the feet feel, to the one whose they are. */
    private tellFeet(line: string): void {
      const self = this as unknown as Stuff;
      if (MixinApi.isSensor(self)) MessageApi.scene(self).topic('self.body').toSelf(Mml.compose`${Mml.text(line)}`).send();
    }

    /** The fall, to the one who fell and to the room. */
    private tellFall(hazard: Stuff & Hazard, flown: readonly Stuff[]): void {
      const self = this as unknown as Stuff;
      const over = hazard.presentationPhrase();
      const things = GrammarApi.joinList(flown.map((f) => f.presentationPhrase().bare()));
      const go = flown.length > 1 || flown[0]?.presentationPhrase().count !== 1 ? 'go' : 'goes';
      const slick = hazard.getUnderfoot() === 'slick';
      const flies = things === '' ? '' : ` Your ${things} ${go} flying.`;
      const scene = MessageApi.scene(self).topic('act.deed');
      if (MixinApi.isSensor(self)) {
        scene.toSelf(
          slick
            ? Mml.compose`Your feet go out from under you on ${Mml.text(over.definite())}.${Mml.text(flies)}\nYou are lying down.`
            : Mml.compose`You catch your foot on ${Mml.text(over.render())} and go sprawling.${Mml.text(flies)}\nYou are lying down.`,
        );
      }
      if (!slick) {
        const theirs = GrammarApi.cap(GrammarApi.possessive(self));
        scene.toPeers(
          Mml.compose`${Mml.actor(self).capitalized()} catches a foot on ${Mml.text(over.render())} and goes sprawling.${Mml.text(things === '' ? '' : ` ${theirs} ${things} ${go} flying.`)}`,
        );
      } else {
        const slip = Mml.compose`${Mml.actor(self).capitalized()}'s feet go out from under ${Mml.text(pronounOf(self, 'obj'))} on ${Mml.text(over.definite())}.`;
        const held = GrammarApi.joinList(flown.map((f) => f.presentationPhrase().indefinite()));
        scene.toPeers(held === '' ? slip : Mml.compose`${slip} ${Mml.actor(self).capitalized()} lets go of ${Mml.text(held)}.`);
      }
      scene.send();
    }

    /** *The mare slips on the wet stone and scrambles up.* */
    private tellScramble(hazard: Stuff & Hazard): void {
      const self = this as unknown as Stuff;
      if (hazard.getUnderfoot() !== 'slick') return;
      MessageApi.scene(self)
        .topic('act.deed')
        .toPeers(
          Mml.compose`${Mml.actor(self).capitalized()} slips on ${Mml.text(hazard.presentationPhrase().definite())} and scrambles up.`,
        )
        .send();
    }
  }
  return FootingMixin;
}

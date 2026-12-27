/**
 * HoovedMixin — *what hard ground and a farrier do to hooves.*
 *
 * ⭐ A hoof is made for the ground and wears on it: unshod, rough ground takes
 * horn faster than it grows, and a hoof worn short bruises and lames; shod, it
 * is the shoe that works loose, and at last is thrown. A farrier nails one on
 * ({@link Hooved.fitShoe}) or sees to them all ({@link Hooved.shoeAll}). How a
 * shoe holds is the shoe's own (`Wearable.treadOn`, `fitOn`): nothing here
 * knows a horseshoe from any other piece a hoof takes.
 *
 * Whether a body has hooves is its body's: a module at the foot that brings a
 * slot of its own. A person becomes a centaur, so every creature is asked and
 * nearly every one answers `null` ({@link Hooved.hoofKind}); each other member
 * does nothing for a body with none. The horn is a reserve, installed by the
 * first wear.
 */

import type { NestingConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Footing } from './Footing';
import type { Floor } from './Floor';
import type { LocomotionMode } from '../../platform/idea/LocomotionMode';
import type { Slottable } from '../slot/Slottable';
import type { Containable } from '../spatial/Containable';
import type { MarkupAugmenter } from '../../api/mml';
import { Quantity } from '../quantity';
import { Reserve } from '../reserve/Reserved';
import { FIT_SAYS_NOTHING_BELOW } from '../slot/SizeChart';
import { ContainmentApi } from '../../api/containment';
import { MixinApi } from '../../api/mixin';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';
import { GrammarApi } from '../../api/grammar';
import { ConditionApi } from '../../api/condition';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';

export interface Hooved {
  /** ⭐ What this body stands on when it is hooves: their kind (`hoof`, `cloven-hoof`), else `null`. */
  hoofKind(): string | null;
  /** The hooves with no shoe on them, near fore first. */
  bareHooves(): string[];
  /**
   * ⭐ `fit <shoe> to <body>`: nail one shoe to a hoof that wants it — a bare
   * one, else one whose shoe is loose, which comes off. Its own words for it;
   * `null` when no hoof here wants this shoe.
   */
  fitShoe(shoe: Stuff, by: Stuff): ShoeFitted | null;
  /**
   * ⭐ The farrier's round: every hoof trimmed and no longer sore, every shoe
   * on it set fast again, and `shoes` nailed to the bare ones in order.
   */
  shoeAll(shoes: readonly (Stuff & Slottable & Containable)[]): void;
  /** ⭐ The shoe at `hoof` comes off underfoot: it lies on the floor, and the hoof bruises. */
  castShoe(shoe: Stuff & Containable, hoof: string): void;
}

/** One shoe nailed on by hand: what the body says of it, and the shoe it replaced. */
export interface ShoeFitted {
  readonly self: Mml;
  readonly peers: Mml;
  readonly came: (Stuff & Containable) | null;
}

/** The hoof reserve's key: `100` a whole hoof, `0` none left. */
export const HORN_RESERVE_KEY = 'horn';

/** Which hoof a part is, as a farrier says it: *near fore*; *near*, on two feet. */
function whichHoof(hoof: string): string {
  const side = /left/i.test(hoof) ? 'near' : 'off';
  const end = /front/i.test(hoof) ? ' fore' : /rear/i.test(hoof) ? ' hind' : '';
  return `${side}${end}`;
}

/** The same, standing alone in a sentence: *near fore*, *near hoof*. */
function theHoof(hoof: string): string {
  const which = whichHoof(hoof);
  return which.includes(' ') ? which : `${which} hoof`;
}

/** An animal has no stated pronouns; it goes by its sex. */
function pronounOf(self: Stuff, kind: 'subj' | 'poss'): string {
  const sex = !MixinApi.isGendered(self) && MixinApi.isOrganism(self) ? self.getSex() : null;
  if (sex === 'female') return kind === 'subj' ? 'she' : 'her';
  if (sex === 'male') return kind === 'subj' ? 'he' : 'his';
  return GrammarApi.pronoun(self, kind);
}

/** ⭐ How a hoofed body is shod, to anybody who looks. */
function hoovesAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (!MixinApi.isHooved(host) || !MixinApi.isAttired(host) || host.hoofKind() === null) return text;
  const own = host === viewer;
  const plural = !own && MixinApi.isGendered(host) && pronounOf(host, 'subj') === 'they';
  const whose = own ? 'Your' : GrammarApi.cap(pronounOf(host, 'poss'));
  const hooves = host.footSites();
  const lines: string[] = [];
  const loose = hooves.filter((h) => {
    const shoe = host.outermostAt(h) as Stuff | null;
    return shoe !== null && MixinApi.isWearable(shoe) && shoe.fitOn(host).looseness > FIT_SAYS_NOTHING_BELOW;
  });
  if (host.bareHooves().length === 0) {
    const is = own || plural ? 'are' : 'is';
    lines.push(`${own ? 'You' : GrammarApi.cap(pronounOf(host, 'subj'))} ${is} shod${loose.length === 0 && hooves.length > 2 ? ' all round' : ''}.`);
  } else if (hornOf(host) <= dial(AppSettingKeys.footingHornShortAt, 20)) {
    lines.push(`${whose} hooves are worn short.`);
  }
  for (const h of loose) lines.push(`${whose} ${whichHoof(h)} shoe is loose.`);
  if (lines.length === 0) return text;
  const line = lines.join(' ');
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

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

/** What the hooves feel, to the one whose they are. */
function tellOwn(self: Stuff, line: string): void {
  if (MixinApi.isSensor(self)) MessageApi.scene(self).topic('self.body').toSelf(Mml.compose`${Mml.text(line)}`).send();
}

/** How much hoof this body has left, `0..100`; whole until hard ground has had some. */
function hornOf(self: Stuff): number {
  return MixinApi.isReserved(self) ? (self.reserves[HORN_RESERVE_KEY]?.currentValue ?? 100) : 100;
}

function setHorn(self: Stuff, pct: number): void {
  if (!MixinApi.isReserved(self)) return;
  self.setReserve(new Reserve(HORN_RESERVE_KEY, Quantity.of(100, '%'), Quantity.of(Math.max(0, pct), '%'), 'biological', null));
}

export function HoovedMixin<TBase extends NestingConstructor<Stuff & Footing>>(Base: TBase) {
  return class HoovedMixin extends Base implements Hooved {
    static _mixinName = 'HoovedMixin';
    static markupAugmenters: MarkupAugmenter[] = [hoovesAugmenter];

    /** What this body stands on, by part. */
    private hooves(): readonly string[] {
      const self = this as unknown as Stuff;
      return MixinApi.isAttired(self) ? self.footSites() : [];
    }

    public override tread(floor: Stuff & Floor, distanceM: number, mode: LocomotionMode): void {
      super.tread(floor, distanceM, mode);
      if (!(distanceM > 0) || mode.getGroundContact() === 'none' || this.hoofKind() === null) return;
      const roughM = floor.roughness() * distanceM;
      if (roughM > 0) this.treadHooves(roughM);
    }

    /** Nothing a shoe made for a foot goes on: neither shod nor barefoot. */
    public override isShod(): boolean | null {
      return this.hoofKind() === null ? super.isShod() : null;
    }

    /** A hoof grows whatever is under it: half of what it lacks in so many days. */
    public override restFeet(minutes: number): void {
      super.restFeet(minutes);
      const self = this as unknown as Stuff;
      const lost = 100 - hornOf(self);
      const days = dial(AppSettingKeys.footingHornHalfLifeDays, 10);
      if (minutes > 0 && lost > 0 && days > 0) setHorn(self, 100 - lost * 0.5 ** (minutes / 1440 / days));
    }

    /** Hard ground under hooves: each shoe takes it, and what is bare wears. */
    private treadHooves(roughM: number): void {
      const self = this as unknown as Stuff;
      const hooves = this.hooves();
      for (const hoof of hooves) {
        const { shoe } = this.soleAt(hoof);
        if (shoe !== null && MixinApi.isWearable(shoe)) shoe.treadOn(self, hoof, roughM);
      }
      const bare = this.bareHooves();
      const [sore] = bare;
      if (sore === undefined) return;
      const worn = (100 * roughM * bare.length) / hooves.length / dial(AppSettingKeys.footingHornM, 40000);
      setHorn(self, hornOf(self) - worn);
      if (hornOf(self) > dial(AppSettingKeys.footingHornShortAt, 20) || this.isBruised(sore)) return;
      tellOwn(self, 'Your hooves are worn short.');
      this.goLame(sore, Mml.compose`${Mml.actor(self).capitalized()} goes lame on the ${Mml.text(theHoof(sore))}.`);
    }

    /** Has this hoof a bruise on it already? */
    private isBruised(hoof: string): boolean {
      const self = this as unknown as Stuff;
      return MixinApi.isVitals(self) && self.getConditions().some((c) => c.kind === 'trauma' && c.type === 'contusion' && c.site === hoof);
    }

    /** ⭐ The hoof bruises, and whatever walks on it goes lame: what the room reads of it. */
    private goLame(hoof: string, line: Mml): void {
      const self = this as unknown as Stuff;
      MessageApi.scene(self).topic('act.deed').toPeers(line).send();
      ConditionApi.inflict(self, { mechanism: 'blunt', site: hoof, energy: dial(AppSettingKeys.footingHoofBruiseEnergy, 3) });
    }

    public hoofKind(): string | null {
      const self = this as unknown as Stuff;
      const body = MixinApi.isOrganism(self) ? self.getBody() : null;
      const slot = body?.moduleSlotAt(body.standingParts()[0] ?? '');
      return slot?.name.split(':')[0] ?? null;
    }

    public bareHooves(): string[] {
      if (this.hoofKind() === null) return [];
      const self = this as unknown as Stuff;
      const has = (h: string): boolean => !MixinApi.isVitals(self) || self.getPart(h)?.missing !== true;
      return this.hooves().filter((h) => has(h) && this.soleAt(h).shoe === null);
    }

    public fitShoe(shoe: Stuff, by: Stuff): ShoeFitted | null {
      const self = this as unknown as Stuff;
      if (this.hoofKind() === null || !MixinApi.isSlotted(self) || !MixinApi.isSlottable(shoe) || !MixinApi.isContainable(shoe)) return null;
      const takes = this.hooves().filter((h) => self.canOccupy(shoe, this.hoofSlot(h)));
      if (takes.length === 0) return null;
      const loose = (h: string): number => {
        const on = this.soleAt(h).shoe;
        return on === null ? 1 : MixinApi.isWearable(on) ? on.fitOn(self).looseness : 0;
      };
      const hoof = [...takes].sort((a, b) => loose(b) - loose(a))[0]!;
      if (loose(hoof) <= FIT_SAYS_NOTHING_BELOW) return null;
      const old = this.soleAt(hoof).shoe;
      if (old !== null && MixinApi.isSlottable(old)) self.vacate(this.hoofSlot(hoof), old);
      self.seatInSlots(shoe, [this.hoofSlot(hoof)]);
      const what = shoe.presentationPhrase().definite();
      const own = self.stuffId === by.stuffId;
      const phrase = self.presentationPhrase();
      const whose = (phrase.register === 'proper' ? phrase : phrase.withRegister('definite')).possessive();
      const where = `${own ? '' : `${whose} `}${theHoof(hoof)}`;
      const poss = GrammarApi.possessive(by);
      return {
        self: Mml.compose`You fit ${Mml.text(what)} to ${Mml.text(own ? `your ${where}` : where)} and nail it home.`,
        peers: Mml.compose`${Mml.actor(by).capitalized()} fits ${Mml.text(what)} to ${Mml.text(own ? `${poss} ${where}` : where)} and nails it home.`,
        came: old !== null && MixinApi.isContainable(old) ? old : null,
      };
    }

    /** The slot a hoof has of its own. */
    private hoofSlot(hoof: string): string {
      const self = this as unknown as Stuff;
      return (MixinApi.isOrganism(self) ? self.getBody()?.moduleSlotAt(hoof)?.name : undefined) ?? '';
    }

    public shoeAll(shoes: readonly (Stuff & Slottable & Containable)[]): void {
      const self = this as unknown as Stuff;
      if (this.hoofKind() === null || !MixinApi.isSlotted(self)) return;
      setHorn(self, 100);
      const fresh = [...shoes];
      for (const hoof of this.hooves()) {
        if (MixinApi.isVitals(self)) {
          for (const c of [...self.getConditions()]) {
            if (c.kind === 'trauma' && c.type === 'contusion' && c.site === hoof) self.relieve(c);
          }
        }
        const on = this.soleAt(hoof).shoe;
        const slot = this.hoofSlot(hoof);
        // Off and on again: a shoe is set fast by being nailed.
        if (on !== null && MixinApi.isSlottable(on)) self.vacate(slot, on);
        const next = on ?? (this.bareHooves().includes(hoof) ? fresh.shift() : null) ?? null;
        if (next !== null && MixinApi.isSlottable(next) && MixinApi.isContainable(next)) self.seatInSlots(next, [slot]);
      }
    }

    public castShoe(shoe: Stuff & Containable, hoof: string): void {
      const self = this as unknown as Stuff;
      const place = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (MixinApi.isSlotted(self) && MixinApi.isSlottable(shoe)) self.vacate(this.hoofSlot(hoof), shoe);
      if (place !== null) ContainmentApi.move(shoe, place);
      tellOwn(self, 'You throw a shoe, and the hoof bruises.');
      const she = GrammarApi.cap(pronounOf(self, 'subj'));
      const goes = MixinApi.isGendered(self) && pronounOf(self, 'subj') === 'they' ? 'go' : 'goes';
      this.goLame(hoof, Mml.compose`${Mml.actor(self).capitalized()} throws a shoe. ${Mml.text(she)} ${Mml.text(goes)} lame on the ${Mml.text(theHoof(hoof))}.`);
    }
  };
}

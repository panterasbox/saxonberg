/**
 * HygieneMixin — **how a body is kept clean**: where an act's dirt lands on
 * it, how clean its hands are, washing them, a bath, what taking a dirty
 * thing off does to your hands (cleanliness D4, D5, D7, D28), and how it
 * keeps a place's house rules coming in and going out: shoes at the door,
 * hands at the basin.
 *
 * ⭐ Split out of `AttiredMixin` in review: *a module about clothes had a
 * buncha stuff about washing hands*. The dependency runs ONE way —
 * cleanliness reads the covering stack (`outermostAt`, `coveringAt`: the
 * apron takes the blood, not the shirt under it), and clothing knows
 * nothing about dirt. So this composes OUTSIDE both `AttiredMixin` (the
 * layers) and `SoilableMixin` (the body's own soil by part), and
 * `Creature` is its one composer.
 *
 * ⚠ Not the retired `HygieneMixin`, which was a six-hour clock that let
 * clean hands go dirty by themselves. Nothing here has a clock: a clean
 * hand stays clean until it touches something.
 *
 * Operational reference: `docs/subsystems/cleanliness.md`.
 */

import type { NestingConstructor, FieldMeta } from '../mixin';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies, type SecurityPolicy } from '../security/SecurityPolicies';
import type { Stuff } from '../stuff/Stuff';
import type { Slotted } from '../slot/Slotted';
import type { Attired } from '../slot/Attired';
import { SOIL_BANDS } from './Soilable';
import type { Soilable, SoilBand, WashSpec } from './Soilable';
import type { SoilSpec } from './SoilSpec';
import { CleanserUse } from './CleanserUse';
import { CarriedLoads } from './CarriedLoads';
import type { PathogenLoads } from '../material/Contaminable';
import { Commons } from './Commons';
import { NormSubject } from '../governance/NormSubject';
import { type Washable, type WashPlan, type WashRefusal, type WashRequest } from './Washable';
import { MixinApi } from '../../api/mixin';
import { AppApi } from '../../api/app';
import { NarrativeApi } from '../../api/narrative';
import { PerceptionApi } from '../../api/perception';
import { StuffApi } from '../../api/stuff';
import { WorldClockApi } from '../../api/worldclock';
import { ExecutionContextApi } from '../../api/execution-context';
import type Location from '../place/Location';
import type LawCatalogue from '../../platform/idea/catalogue/LawCatalogue';
import { AppSettingKeys } from '../config/AppSettings';

/** What a house rule may say of shoes: they come off at the door, or stay on. */
export const FOOTWEAR_RULES = ['off', 'required'] as const;
export type FootwearRule = (typeof FOOTWEAR_RULES)[number];

/** What a house rule says of shoes at the door — judged as somebody comes in ({@link Hygiene.noteEntered}). */
export const FOOTWEAR = new NormSubject<FootwearRule | null>('footwear', {
  unstated: null,
  legal: `is one of ${FOOTWEAR_RULES.join(' · ')}`,
  read: (stated) => FOOTWEAR_RULES.find((r) => r === stated),
});

/** What a house rule says of the staff's hands — judged of a body on shift ({@link Hygiene.washesForWork}). */
export const STAFF_WASH = new NormSubject<boolean>('staffWash', {
  unstated: false,
  legal: 'is true or false',
  read: (stated) => (typeof stated === 'boolean' ? stated : undefined),
});

/** What a body that is kept clean can be asked. */
export interface Hygiene {
  /**
   * ⭐ How clean this body's hands are, `[0, 1]` — DERIVED, never stored:
   * `1 − min(1, worst load)` over each hand, read off the outermost layer
   * there when it is Soilable (a glove) and off the bare hand otherwise.
   * Replaces the retired six-hour hands clock: a clean hand stays clean
   * until it touches something.
   */
  handCleanliness(): number;
  /** Filthy all over — the skin's soil weighted by body share, at the `soiled` line (mind D7). */
  isFilthy(): boolean;
  /**
   * Wash the layer at each hand — a glove when one is worn (the gloves
   * come clean, the hands under them untouched, D5), else the bare hand —
   * by the wash's chemistry (`spec`), or plainly clean with none.
   */
  washHands(spec?: WashSpec): void;
  /**
   * ⭐ Land a row's `soils:` (a recipe's, a tap's) on this body and the
   * floor it stands on — `hands`, `apron` (whatever covers the trunk),
   * `feet`, `floor`. The act names the dirt; this says where it goes.
   */
  soilFrom(specs: readonly SoilSpec[], by?: Stuff | null): void;
  /**
   * ⭐ A bath (cleanliness D28): every part of the BODY is washed by the
   * bath's chemistry (soap, the water's heat and hardness — the head site
   * is the hair), then the body goes in (`immerse`) — so a bather who
   * kept their clothes on soaks them, which is the bather's problem — and
   * the water's heat is exchanged with the body by the one law
   * (`exchangeWithWater`): a copper-fed tub warms, a winter river chills.
   */
  bathe(spec: WashSpec, durationS: number): void;
  /**
   * ⭐ The doffing problem (cleanliness D5): a garment came off. Taken off
   * in a hurry, a dirty one leaves `cleanliness.doff.transfer` of what is
   * on it on the hands that pulled it — the bare hands once the gloves
   * are off. Taken off `careful`ly, nothing.
   */
  doff(garment: Stuff, opts?: { careful?: boolean }): void;
  /** Soil both hands on the layer the act reaches (a glove, else skin);
   * `carrying` — a live load the dirt carries, with its source (D19). */
  soilHands(kind: string, amount: number, by?: Stuff | null, carrying?: CarriedLoads | null): void;
  /**
   * ⭐ Do these hands carry dirt this body left on them itself, not by
   * accident and not yet told (sanitation D17)? Sync and cheap — a place
   * asks it of everybody who leaves.
   */
  carriesOwnDirtOnHands(): boolean;
  /**
   * Does this body's work say it washes — on shift for a house that operates
   * a place whose norm says staff wash (the bar)? (sanitation W10: the one
   * rule the hands beat and an NPC's wash-up both read.)
   */
  washesForWork(): Promise<boolean>;
  /**
   * ⭐⭐ This body left `place` carrying its own dirt on its hands, unwashed
   * (sanitation D17, D147): the `soil` beat (what: hands), when a basin
   * stands there, the place expects something (its house rules, or the
   * restroom default) and somebody there saw them go — `staff` when the
   * body is on shift for a house whose rules say staff wash. Told once per
   * dirt. Asked by the crossing of a body {@link carriesOwnDirtOnHands}.
   */
  noteLeftUnwashed(place: Stuff): Promise<void>;
  /**
   * ⭐ This body came into `place`: where the house rules say shoes off, or
   * shoes on, the `entered-shod` or `entered-unshod` beat, between the guest
   * and whoever holds the place. The place refuses nobody. Nothing where no
   * house rule speaks of shoes, for the holder at home, and for a body with
   * no foot a shoe goes on.
   */
  noteEntered(place: Stuff): Promise<void>;
  /**
   * ⭐ What these hands would pass on, with whose it was (sanitation D19):
   * the carried loads on the layer at each hand — a glove when worn, else
   * the skin — together. Empty on clean hands and on hands only ordinary
   * dirt has touched.
   */
  handInoculum(): CarriedLoads;
  /**
   * ⭐ These hands were in `food` (food-and-drink R8): what they carry goes in,
   * for whoever eats from it next, and a dish remembers whose hands they were.
   * Clean hands leave nothing.
   */
  touchFood(food: Stuff): void;
  /**
   * Soil one body part on the layer an act reaches: the outermost
   * covering (`outer`, the default — the apron over the shirt), the
   * innermost (`inner` — sweat lands on the shirt, not the coat), or the
   * skin when the part is bare or nothing there is Soilable.
   */
  soilBodyPart(
    partKey: string,
    kind: string,
    amount: number,
    by?: Stuff | null,
    layer?: 'outer' | 'inner',
    carrying?: CarriedLoads | null,
    accident?: boolean,
  ): void;
}

function dial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

// mixin-order: outside AttiredMixin -- immerse: this layer wraps the inner one's
// mixin-order: outside WashableMixin -- washPlanFor: this layer wraps the inner one's
export function HygieneMixin<
  TBase extends NestingConstructor<Stuff & Slotted & Attired & Washable>,
>(Base: TBase) {
  class HygieneMixin extends Base {
    /**
     * @hook ⭐ `wash` asked of a body BY ITS OWNER washes its hands
     * (`WashableMixin`, controller-liquidity W7c): the layer at each hand —
     * the gloves when worn, the bare hands otherwise. Washed by somebody
     * else, a body is washed as any soilable thing is.
     */
    public override washPlanFor(req: WashRequest): WashPlan | WashRefusal {
      const self = this as unknown as Stuff & Hygiene;
      if (req.actor !== self) return super.washPlanFor(req);
      if (this.handSites().length === 0) return { ok: false, reason: 'no-hands' };
      const gloved = this.handSites().some((h) => this.outermostAt(h) !== null);
      const spec = req.spec;
      return {
        ok: true,
        ...this.washPaceFor(spec),
        facts: { kind: 'hands', gloved },
        onComplete: () => {
          self.washHands(spec);
          return { ok: true, facts: { kind: 'hands', gloved, clean: self.handCleanliness() >= 0.9 } };
        },
      };
    }

    // ⚠ Widened to `string` — a pinned literal collapses the chain (see
    // `AttiredMixin`).
    static _mixinName = 'HygieneMixin';
    static fieldMeta: FieldMeta = {};

    // ⭐ What an act soils is the layer it REACHES: the outermost covering
    // at a part (`outermostAt` — the soiling seam), the bare part only when
    // nothing covers it. So a gloved butcher's gloves are bloodied and their
    // hands are not, and taking the gloves off carelessly is what moves
    // the blood (D5). The bare part is the host's own Soilable site.

    /**
     * ⭐ Filthy all over (mind D7) — the skin's soil weighted by how much of
     * the body each part is (`surfaceShareOf`), at or past the `soiled` line.
     * A dirty hand is not this; a body mud to the waist is. The mind reads
     * it as a throttle on its recovery; nothing else asks it yet.
     */
    public isFilthy(this: Stuff & Slotted & Attired & Hygiene): boolean {
      const self = this as unknown as Stuff;
      if (!MixinApi.isSoilable(self)) return false;
      let load = 0;
      for (const site of self.soilSites()) {
        const share = site === '' ? 1 : this.surfaceShareOf((k) => k === site);
        load += self.soilAt(site) * share;
      }
      let line = 0.4;
      try {
        const raw = Number.parseFloat(AppApi.setting(AppSettingKeys.cleanlinessBandSoiledAt) ?? '');
        if (Number.isFinite(raw)) line = raw;
      } catch {
        // @quiet a world with no AppSettings singleton (a bare test) reads the seed.
      }
      return load >= line;
    }

    public handCleanliness(this: Stuff & Slotted & Attired & Hygiene): number {
      const self = this as unknown as Stuff;
      const skin = MixinApi.isSoilable(self) ? self : null;
      const hands = this.handSites();
      if (hands.length === 0) return 1 - Math.min(1, skin?.soilAt() ?? 0);
      let worst = 0;
      for (const hand of hands) {
        const layer = this.outermostAt(hand);
        const load =
          layer && MixinApi.isSoilable(layer)
            ? layer.soilAt('')
            : (skin?.soilAt(hand) ?? 0);
        worst = Math.max(worst, load);
      }
      return 1 - Math.min(1, worst);
    }

    public handInoculum(this: Stuff & Slotted & Attired & Hygiene): CarriedLoads {
      const self = this as unknown as Stuff;
      const hands = this.handSites();
      if (hands.length === 0) return MixinApi.isSoilable(self) ? self.carriedLoadsAt('') : new CarriedLoads();
      let out = new CarriedLoads();
      const seen = new Set<Stuff>();
      for (const hand of hands) {
        const layer = this.outermostAt(hand);
        if (layer && MixinApi.isSoilable(layer)) {
          if (seen.has(layer)) continue;
          seen.add(layer);
          out = out.merge(layer.carriedLoadsAt(''));
        } else if (MixinApi.isSoilable(self)) {
          out = out.merge(self.carriedLoadsAt(hand));
        }
      }
      return out;
    }

    public touchFood(this: Stuff & Slotted & Attired & Hygiene, food: Stuff): void {
      const carried = this.handInoculum();
      if (carried.isEmpty()) return;
      const together = (has: PathogenLoads): PathogenLoads => {
        const out: PathogenLoads = { ...has };
        for (const [k, load] of Object.entries(carried.loads())) out[k] = Math.min(1, (out[k] ?? 0) + (load ?? 0));
        return out;
      };
      if (MixinApi.isBulkable(food) && food.holdsFood()) {
        const payload = food.getBulkPayload('interior') ?? {};
        // Re-sourced at the food: whose hands, not whose gut it first left.
        const from = this.getIdentityPath() ?? '';
        const actId = ExecutionContextApi.getCurrentAct()?.actId ?? null;
        const mine = Object.fromEntries(
          Object.entries(carried.record()).map(([k, c]) => [k, { load: c.load, from, actId }]),
        );
        food.setBulkPayload('interior', {
          ...payload,
          pathogens: together(payload.pathogens ?? {}),
          handCarried: new CarriedLoads(payload.handCarried).merge(new CarriedLoads(mine)).record(),
        });
        return;
      }
      if (MixinApi.isContaminable(food)) food.setPathogenLoads(together(food.getPathogenLoads()));
    }

    public washHands(this: Stuff & Slotted & Attired & Hygiene, spec?: WashSpec): void {
      const self = this as unknown as Stuff;
      // ⭐ Washed BY this body (D17): what its own hands carried goes with
      // the dirt, name and all — so a washed hand is not "unwashed" for the
      // last trace a wash leaves.
      const wash = (target: Stuff, site: string): void => {
        if (!MixinApi.isSoilable(target)) return;
        if (spec) {
          target.washSite({ ...spec, by: self }, site);
          return;
        }
        for (const kind of target.soilKinds(site)) target.removeSoil(kind, 1, site, self);
      };
      if (this.handSites().length === 0) {
        wash(self, '');
        if (spec) new CleanserUse(spec.cleansers).spend(1);
        return;
      }
      const done = new Set<Stuff>();
      for (const hand of this.handSites()) {
        const layer = this.outermostAt(hand);
        if (layer) {
          if (done.has(layer)) continue;
          done.add(layer);
          wash(layer, '');
        } else {
          wash(self, hand);
        }
      }
      // ⭐ The hands' wash spends its soap once — the act's (B48).
      if (spec) new CleanserUse(spec.cleansers).spend(1);
    }

    /**
     * ⭐ `by` names whose dirt it is (finalize audit — forged attribution):
     * nobody, this body's own code, the caller itself (a bleeder, a carcass,
     * a patient), the person acting, or the fight (a struck body bleeds).
     */
    @CallSecurity(namesItsSource(1))
    public soilFrom(
      this: Stuff & Slotted & Attired & Hygiene,
      specs: readonly SoilSpec[],
      by: Stuff | null = null,
    ): void {
      const self = this as unknown as Stuff;
      for (const spec of specs) {
        switch (spec.where) {
          case 'hands':
            this.soilHands(spec.kind, spec.amount, by);
            break;
          case 'apron': {
            const trunk = this.trunkSite();
            if (trunk) this.soilBodyPart(trunk, spec.kind, spec.amount, by);
            else if (MixinApi.isSoilable(self)) self.soil(spec.kind, spec.amount, by, '');
            break;
          }
          case 'feet':
            for (const foot of this.footSites()) {
              this.soilBodyPart(foot, spec.kind, spec.amount, by);
            }
            break;
          case 'floor': {
            const room = MixinApi.isContainable(self) ? self.getContainer() : null;
            const floor =
              room && MixinApi.isAdornable(room) ? room.getFloor() : null;
            if (floor && MixinApi.isSoilable(floor as unknown as Stuff)) {
              (floor as unknown as Stuff & Soilable).soil(spec.kind, spec.amount, by, '');
            }
            break;
          }
        }
      }
    }

    public bathe(
      this: Stuff & Slotted & Attired & Hygiene,
      spec: WashSpec,
      durationS: number,
    ): void {
      const self = this as unknown as Stuff;
      if (MixinApi.isSoilable(self)) {
        const keys = this.leafParts();
        // The bath washes the body, not what it has on: a covered part's
        // soap goes on the cloth over it (immerse below soaks it).
        for (const key of ['', ...keys]) self.washSite(spec, key);
      }
      this.immerse(undefined, spec.waterK);
      if (MixinApi.isThermalRegulation(self)) {
        self.exchangeWithWater(spec.waterK, durationS);
      }
      // ⭐ A bath spends its soap (B12) — the act's, so any controller for
      // it (or the attendant's paid bath) spends alike.
      new CleanserUse(spec.cleansers).spend(1);
    }

    public doff(
      this: Stuff & Slotted & Attired & Hygiene,
      garment: Stuff,
      opts: { careful?: boolean } = {},
    ): void {
      if (opts.careful || !MixinApi.isSoilable(garment)) return;
      if (SOIL_BANDS.indexOf(garment.soilBand('')) < SOIL_BANDS.indexOf('marked')) return;
      const share = dial(AppSettingKeys.cleanlinessDoffTransfer, 0.5);
      for (const kind of garment.soilKinds('')) {
        const load = garment.soilLoad(kind, '');
        if (load > 0) this.soilHands(kind, load * share, null);
      }
    }

    /** ⭐ `by` names whose dirt it is — see {@link namesItsSource} (finalize audit). */
    @CallSecurity(namesItsSource(2))
    public soilHands(
      this: Stuff & Slotted & Attired & Hygiene,
      kind: string,
      amount: number,
      by: Stuff | null = null,
      carrying: CarriedLoads | null = null,
    ): void {
      const hands = this.handSites();
      if (hands.length === 0) {
        // A body with no hands (or none resolved) takes it on the whole.
        const self = this as unknown as Stuff;
        if (MixinApi.isSoilable(self)) self.soil(kind, amount, by, '', carrying);
        return;
      }
      // ⭐ One deposit per LAYER reached: a pair of gloves covers both
      // hands and is one garment, so it takes the act once, not twice.
      const reached = new Set<Stuff>();
      for (const hand of hands) {
        const layer = this.outermostAt(hand);
        if (layer && MixinApi.isSoilable(layer)) {
          if (reached.has(layer)) continue;
          reached.add(layer);
        }
        this.soilBodyPart(hand, kind, amount, by, 'outer', carrying);
      }
    }

    /** ⭐ `by` names whose dirt it is — see {@link namesItsSource} (finalize audit). */
    @CallSecurity(namesItsSource(3))
    public soilBodyPart(
      this: Stuff & Slotted & Attired & Hygiene,
      partKey: string,
      kind: string,
      amount: number,
      by: Stuff | null = null,
      layer: 'outer' | 'inner' = 'outer',
      carrying: CarriedLoads | null = null,
      accident: boolean = false,
    ): void {
      const stack = this.coveringAt(partKey);
      const reached = layer === 'outer' ? stack[0] : stack[stack.length - 1];
      if (reached && MixinApi.isSoilable(reached)) {
        reached.soil(kind, amount, by, '', carrying, accident);
        return;
      }
      const self = this as unknown as Stuff;
      if (MixinApi.isSoilable(self)) self.soil(kind, amount, by, partKey, carrying, accident);
    }

    /** The layer at each hand and its site — a glove (whole) or the bare hand — once each. */
    private handLayers(): { thing: Stuff & Soilable; site: string }[] {
      const self = this as unknown as Stuff;
      const out: { thing: Stuff & Soilable; site: string }[] = [];
      const seen = new Set<Stuff>();
      for (const hand of this.handSites()) {
        const layer = this.outermostAt(hand);
        if (layer && MixinApi.isSoilable(layer)) {
          if (seen.has(layer)) continue;
          seen.add(layer);
          out.push({ thing: layer, site: '' });
        } else if (MixinApi.isSoilable(self)) {
          out.push({ thing: self, site: hand });
        }
      }
      return out;
    }

    /** This body's own untold, unaccidental dirt on its hands, layer by layer. */
    private ownHandDirt(): { thing: Stuff & Soilable; site: string; kind: string }[] {
      const me = (this as unknown as Stuff).getIdentityPath();
      if (!me) return [];
      const out: { thing: Stuff & Soilable; site: string; kind: string }[] = [];
      for (const { thing, site } of this.handLayers()) {
        for (const e of thing.leftByAt(site)) {
          if (e.by === me && !e.accident && !e.told) out.push({ thing, site, kind: e.kind });
        }
      }
      return out;
    }

    public carriesOwnDirtOnHands(): boolean {
      return this.ownHandDirt().length > 0;
    }

    public async noteLeftUnwashed(left: Stuff): Promise<void> {
      const self = this as unknown as Stuff;
      const me = self.getIdentityPath();
      const dirt = this.ownHandDirt();
      if (!me || dirt.length === 0) return;
      // ⚠ Imported on use: the place sits above the body in the import graph.
      const { default: Place } = await import('../place/Location');
      if (!(left instanceof Place)) return;
      const place: Location = left;
      const commons = new Commons(place);
      if (!(await commons.holdsBasin())) return;
      const norm = await commons.upkeep();
      if (norm === null) return;
      // Seen by the room it left, as it went.
      const witnesses = PerceptionApi.witnessesOf(self, { place });
      const first = witnesses[0];
      if (first === undefined) return;
      for (const d of dirt) d.thing.markLeftByTold(d.site, d.kind);
      const staff = await this.onShiftWhereStaffWash();
      const band = dirt
        .map((d) => d.thing.soilBand(d.site))
        .reduce<SoilBand>((a, b) => (SOIL_BANDS.indexOf(b) > SOIL_BANDS.indexOf(a) ? b : a), 'clean');
      const act = ExecutionContextApi.getCurrentAct();
      await NarrativeApi.occurred(
        Object.freeze({
          beat: 'soil',
          roles: Object.freeze({ soiler: me, affected: first }),
          params: Object.freeze({ what: 'hands', staff, norm, band, place: place.getPresentation() }),
          witnesses: Object.freeze([...witnesses]),
          perceived: this.sightOfMe(witnesses),
          actId: act?.actId ?? '',
          causeId: act?.causeId ?? null,
          at: WorldClockApi.getNow().rawValue(),
          where: place.premisesPath(),
          durable: false,
        }),
      );
    }

    public async noteEntered(entered: Stuff): Promise<void> {
      const self = this as unknown as Stuff;
      const me = self.getIdentityPath();
      if (!me || !MixinApi.isOrganism(self) || !self.isPerson() || !MixinApi.isFooting(self)) return;
      // ⚠ Imported on use: the place sits above the body in the import graph.
      const { default: Place } = await import('../place/Location');
      if (!(entered instanceof Place)) return;
      const place: Location = entered;
      const commons = new Commons(place);
      const rule = await commons.rule(FOOTWEAR);
      const shod = rule === null ? null : self.isShod();
      if (rule === null || shod === null) return;
      const holder = await commons.holder();
      if (holder === null || holder === me) return;
      const witnesses = PerceptionApi.witnessesOf(self, { place });
      const act = ExecutionContextApi.getCurrentAct();
      await NarrativeApi.occurred(
        Object.freeze({
          beat: shod ? 'entered-shod' : 'entered-unshod',
          roles: Object.freeze({ guest: me, holder }),
          params: Object.freeze({ rule, seen: witnesses.includes(holder), place: place.getPresentation() }),
          witnesses: Object.freeze([...witnesses]),
          perceived: this.sightOfMe(witnesses),
          actId: act?.actId ?? '',
          causeId: act?.causeId ?? null,
          at: WorldClockApi.getNow().rawValue(),
          where: place.premisesPath(),
          durable: false,
        }),
      );
    }

    /**
     * Who saw whom, when these watched this body: each of them saw it, and it
     * saw only those it perceives — a concealed watcher stays unnamed.
     */
    private sightOfMe(witnesses: readonly string[]): Readonly<Record<string, readonly string[]>> {
      const self = this as unknown as Stuff;
      const me = self.getIdentityPath() ?? '';
      return Object.freeze({
        ...Object.fromEntries(witnesses.map((w) => [w, Object.freeze([me])])),
        [me]: Object.freeze(
          witnesses.filter((w) => {
            const body = StuffApi.findByIdentityPath(w)[0];
            return body !== undefined && PerceptionApi.perceives(self, body);
          }),
        ),
      });
    }

    /**
     * Is this body on shift for a house that operates a place whose house
     * rules say staff wash (the bar)? Read by the place's path, standing or
     * not.
     */
    public washesForWork(): Promise<boolean> {
      return this.onShiftWhereStaffWash();
    }

    private async onShiftWhereStaffWash(): Promise<boolean> {
      const self = this as unknown as Stuff;
      if (!MixinApi.isEmployed(self)) return false;
      const paths = self.onShiftLocations();
      if (paths.length === 0) return false;
      // ⭐ The house rules by PATH (sanitation D144, D146): a post nobody has
      // stood up is still read. ⚠ Imported on use: the reader of law sits
      // above the body in the import graph.
      const { default: Catalogue } = await import('../../platform/idea/catalogue/LawCatalogue');
      const laws = StuffApi.singletonSync<LawCatalogue>('/platform/idea/catalogue/LawCatalogue', () => new Catalogue());
      for (const path of paths) {
        if (await laws.normAt(STAFF_WASH, [path])) return true;
      }
      return false;
    }

    /**
     * ⭐ Into water, and RINSED (cleanliness D7): Attired soaks the body and
     * what it has on; each soaked Soilable site then takes a water-only wash
     * at the water's temperature — climbing out of a river you are wet, not
     * still caked in mud; grease and a set stain stay.
     */
    public immerse(
      this: Stuff & Slotted & Attired & Hygiene,
      parts?: (partKey: string) => boolean,
      waterK = 283,
    ): void {
      super.immerse(parts, waterK);
      const self = this as unknown as Stuff;
      const rinse: WashSpec = { waterK, hardnessDgh: 8, cleansers: [], effort: 0 };
      for (const layer of this.immersedLayers(parts)) {
        if (MixinApi.isSoilable(layer)) layer.washSite(rinse, '');
      }
      if (!MixinApi.isSoilable(self)) return;
      for (const key of this.leafParts()) {
        if (!parts || parts(key)) self.washSite(rinse, key);
      }
    }
  }
  return HygieneMixin;
}

/** Who may name the source at `args[i]` (see `soilFrom`). */
function namesItsSource(i: number): SecurityPolicy {
  return SecurityPolicies.AnyOf(
    SecurityPolicies.Custom((_c, _t, _m, args) => (args ?? [])[i] == null, `NamesNobody(${i})`),
    SecurityPolicies.SelfOnly,
    SecurityPolicies.SelfSubject(i),
    SecurityPolicies.ActorSubject(i),
    SecurityPolicies.FromModule('/platform/idea/api/CombatLogic#CombatLogic'),
  );
}

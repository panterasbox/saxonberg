/**
 * PublicLightingMixin — ⭐⭐ **the TOWN runs this place's lights.**
 *
 * Every place states its fixed lights the same way (`lighting:`, the
 * {@link LightingMixin} spec on `Location` — a light is a PROPERTY of the
 * place, not an object; read that header for the doctrine). What this
 * mixin adds is WHO runs them: on a street, the lamps are the town's
 * service, not a premises' own. Whether they burn *right now* is derived
 * from three conditions, none authored: the street declares lights, it is
 * dark enough to need them, and **the extent paid for this street
 * tonight** (its locality's settle, its supply still serving it). The lamps
 * are prose — the place's lighting detail, which says whether they are
 * burning, standing cold, or out because it is daylight.
 *
 * ⭐ It also gives the civic half its honest shape: **the town's fuel
 * bill is one figure in one place.** A town does not track lamps. It
 * funds a service, and finds out it is short when the streets go dark.
 * Its draw on a grid posts at dusk on the town's own book (the `streets`
 * class), never on a premises' meter — so the ledger leaves a street's
 * lights out of the place's own lines.
 *
 * Composed on `platform/place/Street` — the public way, which is the only
 * kind of place a town lights. The spec's `seniority` (the street's place
 * in the town's order) is read here and nowhere else.
 */

import type { NestingConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Lighting } from './Lighting';
import { CelestialApi } from '../../api/celestial';
import { AddressApi } from '../../api/address';
import { WorldClockApi } from '../../api/worldclock';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import type Locality from '../../platform/idea/Locality';

/** Public shape added by PublicLightingMixin. */
export interface PublicLighting {
  /** The covering locality's path, resolved once at onCreate. */
  getLightingLocalityPath(): string | null;
  /** The street's place in its town's order, lowest first — its spec's `seniority`. */
  getLightingSeniority(): number;
}

export function PublicLightingMixin<
  TBase extends NestingConstructor<Stuff & Lighting>,
>(Base: TBase) {
  return class PublicLightingMixin extends Base implements PublicLighting {
    static _mixinName: string = 'PublicLightingMixin';

    /**
     * The covering locality's template path, resolved ONCE at
     * `onCreate` because `AddressApi.resolveLocalityFor` is async
     * and the light walk is not. Transient: re-resolved every boot.
     */
    private _lightingLocalityPath: string | null = null;

    public getLightingLocalityPath(): string | null {
      return this._lightingLocalityPath;
    }

    /**
     * The street's place in the order the town lights them. ⚠ A street's
     * spec must state it — the order is recorded in ADVANCE, so a street
     * with none would be ordered by accident at the first short night.
     */
    public getLightingSeniority(): number {
      const seniority = this.getLighting()?.seniority;
      if (typeof seniority !== 'number' || !Number.isFinite(seniority)) {
        throw new Error(
          `${(this as unknown as Stuff).getTemplatePath() ?? 'a street'}: a street's lighting states its seniority (its place in the town's order)`,
        );
      }
      return seniority;
    }

    /** @hook A street's lights are read off its town's service, not a meter. */
    public override async resolveLightingSupply(): Promise<void> {
      this.getLightingSeniority(); // ⚠ an unordered street is refused at stand-up
      try {
        const locality = await AddressApi.resolveLocalityFor(
          this as unknown as never,
        );
        this._lightingLocalityPath = locality?.getTemplatePath() ?? null;
      } catch {
        // A street no locality covers is lit by nobody: it reads cold,
        // which is what `look lamps` then says.
        this._lightingLocalityPath = null;
      }
      // ⭐ Dusk lights the streets that stand. One that stands after it is lit
      // as it stands up, before anybody sees it.
      if (this._lightingLocalityPath !== null && !this.isDaylight()) {
        await AddressApi.settleStreetLighting(WorldClockApi.getNow().rawValue());
      }
    }

    /**
     * The latitude this street's dusk is read at — its memoized climate
     * site when it has air of its own (every street does), else the
     * realm default. A polar street's lamps burn through its polar night.
     */
    private lightingLatitude(): number | undefined {
      const self = this as unknown as Stuff;
      return MixinApi.isAtmospheric(self)
        ? self.climateSite().latitudeDeg
        : undefined;
    }

    private isDaylight(): boolean {
      return (
        CelestialApi.skyFactorNow(this.lightingLatitude()) >=
        CelestialApi.lampDuskFactor()
      );
    }

    /**
     * ⭐ Lit iff **the street declares lights**, **it is dark enough to
     * need them**, and **the extent paid for this street tonight**. Three
     * conditions, all derived, none authored.
     */
    public override isLitNow(): boolean {
      if (this.getLighting() === null) return false;
      if (this.isDaylight()) return false; // it is daylight; the lamps are out
      const path = (this as unknown as Stuff).getTemplatePath();
      if (path === null) return false;
      return AddressApi.isStreetLitTonight(this._lightingLocalityPath, path);
    }

    /**
     * ⭐ Three states and every one of them is a true sentence about the
     * world: burning, standing cold because nobody lit them tonight, or out
     * because it is daylight.
     *
     * ⚠ *"standing cold"*, never *"broken"* and never *"there are none"*.
     * An unlit lamp on a funded street is a service that has lapsed, and a
     * player who looks at it should be able to tell that apart from a
     * street the town never lit — which is why a street with no lights has
     * no detail here at all.
     */
    public override lightingStateLine(): string {
      if (this.isDaylight()) return 'The lamps are out; it is daylight.';
      if (this.isLitNow()) {
        // ⭐ The epoch, derived off a lamp: "burning the town's oil" /
        // "drawn from the grid", set on the covering locality by the last
        // settle. No flag anywhere.
        const source = this.lightingSourceLabel();
        return source
          ? `The lamps are burning, ${source}.`
          : 'The lamps are burning.';
      }
      return 'The lamps stand cold — nobody has lit them tonight.';
    }

    /**
     * The covering locality's derived source label, or `null`. Read on the
     * `look at lamps` path only (not the vision walk), so a registry lookup
     * per render is fine.
     */
    private lightingSourceLabel(): string | null {
      const lp = this._lightingLocalityPath;
      if (!lp) return null;
      const loc = StuffApi.findByTemplatePath<Locality>(lp);
      return loc?.getLightingSourceLabel() ?? null;
    }
  };
}

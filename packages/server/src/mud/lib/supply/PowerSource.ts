/**
 * PowerSourceMixin — ⭐⭐ *a thing that makes watts for somebody else to
 * draw, at a posted rate* (power-utility D1).
 *
 * The grid's side of a source. A feeder names its sources by template path;
 * the energy pack's `GridCatalogue` stands each one up and asks it what it is
 * delivering now (`outputW`), what it could make at best (`capacityW`), what a
 * kWh of it costs (`getRate`) and who is paid for it (`powerPayee`). The
 * `power` reading words any source through `supplyReport`, without knowing
 * what kind of source it is.
 *
 * ⭐ **A kernel protocol a pack implements** — the `Powered` reason: the
 * composers (the water pack's `HydroStation`, the energy pack's `Intertie`,
 * arcana's converter) and the readers (the grid, the reading) share no pack
 * ancestor. It replaces the grid's private `isGenerating()` duck; *generating*
 * is `outputW > 0`.
 *
 * IS: a source a grid can carry — a turbine fitted to feed a line, an import
 * point. IS NOT: the hydraulic take a mill reads off a weir beside it
 * (`WaterPoweredMixin` — *what would this flow make*; this asks *what is it
 * delivering*), nor the driven side (`PoweredMixin`), nor a device spending
 * τ for itself (`ManaPowered`).
 *
 * ⚠ The defaults REFUSE: no output, no stated capacity, and a source that
 * has not worded its own report throws rather than printing nothing.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { SupplyReport } from './SupplyState';

/**
 * Who is paid for what a source supplies.
 *
 * - `pen` — whoever holds title to the source row's path (`ParcelApi.ownerOf`);
 * - `beyond` — the money leaves the realm (the central bank's sink): an
 *   import, whose seller is outside the world.
 */
export type PowerPayee = { kind: 'pen' } | { kind: 'beyond' };

export interface PowerSource {
  /** Watts it is delivering at `nowS` (game-seconds); `0` when it makes nothing. */
  outputW(nowS: number): Promise<number>;
  /** The most it can make, W, or `null` when it cannot say. */
  capacityW(nowS: number): Promise<number | null>;
  /** What a kWh of it costs, in zorkmids — a plain number, never Money. */
  getRate(): number;
  /** Who is paid for what it supplies. */
  powerPayee(): PowerPayee;
  /** Everything worth saying about it now — what `analyze power` prints. */
  supplyReport(nowS: number): Promise<SupplyReport>;
}

export function PowerSourceMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  return class PowerSourceMixin extends Base implements PowerSource {
    static _mixinName: string = 'PowerSourceMixin';

    static fieldMeta: FieldMeta = {
      rate: { persistent: true, authorable: true },
    };

    /** Authored: zorkmids a kWh. */
    public rate = 0;

    public getRate(): number {
      return this.rate;
    }
    public setRate(value: number): void {
      const n = Number(value);
      this.rate = Number.isFinite(n) && n > 0 ? n : 0;
    }

    /** @hook The default makes nothing. */
    public async outputW(_nowS: number): Promise<number> {
      return 0;
    }

    /** @hook The default cannot say. */
    public async capacityW(_nowS: number): Promise<number | null> {
      return null;
    }

    /** @hook The default pays whoever holds the row's title. */
    public powerPayee(): PowerPayee {
      return { kind: 'pen' };
    }

    /**
     * @hook Every source words its own report — its physics is its own. The
     * default throws: a source that printed nothing would read as working.
     */
    public async supplyReport(_nowS: number): Promise<SupplyReport> {
      throw new Error(
        `PowerSource '${(this as unknown as Stuff).getTemplatePath() ?? '?'}' does not word its own supply report`,
      );
    }
  };
}

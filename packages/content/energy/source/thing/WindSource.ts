/**
 * WindSource — ⭐ **a windmill that makes power from the air moving past
 * it** (power-utility S3, D16).
 *
 * The power in the wind through a swept disc is `½·ρ·A·v³`, and a rotor
 * takes a share of it (`efficiency`). Below its **cut-in** speed the rotor
 * will not turn over; above its **cut-out** it is furled to save itself; in
 * between it never makes more than its **rated** capacity — the *"of the
 * 10 kW it can"* of `analyze power`. The wind is the one at its own place,
 * as the weather moves it (`BiomeApi.resolveWindFor` folds the weather into
 * the place's base wind), and the air's density is its place's air.
 *
 * It composes the kernel's `PowerSourceMixin`, so a feeder names it among
 * its `sources` (or a premises as its own source) exactly as it names a
 * turbine. Its output moves with no event to hang a recompute on; the
 * grid's game-hour tick re-reads it.
 *
 * See [docs/subsystems/energy.md].
 */

import { Watts } from '../lib/Watts';
import { GrammarApi } from '@saxonberg/server/mud/api/grammar';
import Thing from '@saxonberg/server/mud/lib/stuff/Thing';
import { BiomeApi } from '@saxonberg/server/mud/api/biome';
import { SingletonMixin } from '@saxonberg/server/mud/lib/stuff/Singleton';
import { PowerSourceMixin } from '@saxonberg/server/mud/lib/supply/PowerSource';
import type { SupplyReport } from '@saxonberg/server/mud/lib/supply/SupplyState';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';

// ⭐ One of its row, as an intertie is (`Intertie`): a feeder or a premises
// names it by path and reads it before anybody has stood its place.
const WindSourceBase = SingletonMixin(PowerSourceMixin(Thing));

export default class WindSource extends WindSourceBase {
  // A works on the line: the rotor stands on its mast in the wind.
  public override fixedInPlace = true;

  static fieldMeta: FieldMeta = {
    sweptAreaM2: { persistent: true, authorable: true },
    efficiency: { persistent: true, authorable: true },
    ratedW: { persistent: true, authorable: true },
    cutInMs: { persistent: true, authorable: true },
    cutOutMs: { persistent: true, authorable: true },
  };

  /** Authored: the area its blades sweep, m². */
  public sweptAreaM2 = 0;
  /** Authored: the share of the wind's power the rotor takes, 0…1. */
  public efficiency = 0;
  /** Authored: the most it makes, W — what it is rated for. */
  public ratedW = 0;
  /** Authored: the wind below which the rotor will not turn, m/s. */
  public cutInMs = 0;
  /** Authored: the wind above which it is furled, m/s. */
  public cutOutMs = 0;

  public getSweptAreaM2(): number {
    return this.sweptAreaM2;
  }
  public setSweptAreaM2(value: number): void {
    this.sweptAreaM2 = WindSource.nonNegative('sweptAreaM2', value);
  }
  public getEfficiency(): number {
    return this.efficiency;
  }
  public setEfficiency(value: number): void {
    this.efficiency = WindSource.share('efficiency', value);
  }
  public getRatedW(): number {
    return this.ratedW;
  }
  public setRatedW(value: number): void {
    this.ratedW = WindSource.nonNegative('ratedW', value);
  }
  public getCutInMs(): number {
    return this.cutInMs;
  }
  public setCutInMs(value: number): void {
    this.cutInMs = WindSource.nonNegative('cutInMs', value);
  }
  public getCutOutMs(): number {
    return this.cutOutMs;
  }
  public setCutOutMs(value: number): void {
    this.cutOutMs = WindSource.nonNegative('cutOutMs', value);
  }

  /**
   * ⭐ What it makes in a wind of `windMs` through air of density
   * `airKgM3`: `½·ρ·A·v³·η` between cut-in and cut-out, never above its
   * rating; nothing outside them.
   */
  public powerInW(windMs: number, airKgM3: number): number {
    if (!(windMs >= this.cutInMs) || windMs > this.cutOutMs || !(windMs > 0)) return 0;
    const w = 0.5 * airKgM3 * this.sweptAreaM2 * windMs ** 3 * this.efficiency;
    return Math.max(0, Math.min(w, this.ratedW));
  }

  /** The wind at its place now, m/s, and the air's density there — or nothing where it stands nowhere. */
  private async air(): Promise<{ windMs: number; airKgM3: number } | null> {
    const place = this.getEnclosingPlace() as Stuff | null;
    if (place === null) return null;
    const windMs = Math.max(0, (await BiomeApi.resolveWindFor(place)).rawValue());
    const airKgM3 = BiomeApi.densityOf(await BiomeApi.resolveAtmosphereFor(place)).rawValue();
    return { windMs, airKgM3 };
  }

  public override async outputW(_nowS: number): Promise<number> {
    const air = await this.air();
    return air === null ? 0 : this.powerInW(air.windMs, air.airKgM3);
  }

  public override async capacityW(_nowS: number): Promise<number | null> {
    return this.ratedW;
  }

  /**
   * ⭐ `analyze power` on the windmill — the wind here and what it makes of
   * what it can; *the air is still here* below its cut-in.
   */
  public override async supplyReport(_nowS: number): Promise<SupplyReport> {
    const label = this.getPresentation();
    const air = await this.air();
    const windMs = air?.windMs ?? 0;
    const w = air === null ? 0 : this.powerInW(air.windMs, air.airKgM3);
    const making = w > 0 ? `making ${new Watts(w).said()} of the ${new Watts(this.ratedW).said()} it can` : 'making nothing';
    const line =
      windMs < this.cutInMs
        ? `${GrammarApi.cap(label)}: the air is still here, making nothing.`
        : `${GrammarApi.cap(label)}: wind at ${Math.round(windMs)} m/s here, ${making}.`;
    return { label, state: null, lines: [line] };
  }

  // ---------- private helpers (folded in from module scope) ----------

  /** A field that is a number, 0 or more — or a throw naming it. */
  private static nonNegative(field: string, value: unknown): number {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`WindSource.${field}: a number, 0 or more (got ${String(value)})`);
    }
    return n;
  }

  /** A share, 0…1 — or a throw naming it. */
  private static share(field: string, value: unknown): number {
    const n = WindSource.nonNegative(field, value);
    if (n > 1) throw new Error(`WindSource.${field}: a share, 0 to 1 (got ${String(value)})`);
    return n;
  }
}

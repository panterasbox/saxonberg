/**
 * ManaConverter — ⭐ **a fixture that turns the mana it is fed into
 * electricity** (power-utility S4, D16).
 *
 * Mana converts to energy at the coupling `k = 1 kJ/τ` (the arcane
 * science's one exchange rate), and a converter keeps a share of it —
 * `efficiency`, 0.40 by default; the rest is the heat any conversion pays.
 * So `fedTauPerHour` τ an hour makes `fed · 1 kJ ÷ 3600 s · η` watts, never
 * more than its **rated** capacity (the *"of the 400 W it can"* of
 * `analyze power`). Nothing here makes mana: what it is fed is a figure on
 * its row — the spring that feeds the lounge's converter is the lounge's
 * business, and a drive stages a shortfall through the setter.
 *
 * It composes the kernel's `PowerSourceMixin` — the only thing arcana
 * imports for it — so a feeder names it among its `sources`, or a premises
 * as its own source, exactly as it names a turbine. ⚠ Not `ManaPowered`:
 * that is a device spending τ for itself; this one sells what it makes to
 * whatever draws on it.
 *
 * ⚠ A changed feed reaches the grid at its next game-hour re-read: arcana
 * does not import the grid (a drive that stages a feed stages the grid's
 * `invalidateCache` beside it, the flow pin's precedent).
 *
 * See [docs/subsystems/energy.md] and [docs/arcane-science.md].
 */

import { GrammarApi } from '@saxonberg/server/mud/api/grammar';
import Thing from '@saxonberg/server/mud/lib/stuff/Thing';
import { SingletonMixin } from '@saxonberg/server/mud/lib/stuff/Singleton';
import { PowerSourceMixin } from '@saxonberg/server/mud/lib/supply/PowerSource';
import type { SupplyReport } from '@saxonberg/server/mud/lib/supply/SupplyState';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';

/** The coupling: joules a τ converts to (`k = 1 kJ/τ`). */
const JOULES_PER_TAU = 1000;

/** Seconds in an hour — a feed is stated per hour. */
const SECONDS_PER_HOUR = 3600;

// ⭐ One of its row, as an intertie is (`Intertie`): a feeder or a premises
// names it by path and reads it before anybody has stood its place.
const ManaConverterBase = SingletonMixin(PowerSourceMixin(Thing));

export default class ManaConverter extends ManaConverterBase {
  // A works on the line: it is wired to its feed and its meter where it stands.
  public override fixedInPlace = true;

  static fieldMeta: FieldMeta = {
    fedTauPerHour: { persistent: true, authorable: true },
    ratedW: { persistent: true, authorable: true },
    efficiency: { persistent: true, authorable: true },
  };

  /** Authored: the mana it is fed, τ an hour. */
  public fedTauPerHour = 0;
  /** Authored: the most it makes, W — what it is rated for. */
  public ratedW = 0;
  /** Authored: the share of the mana's energy it makes into power, 0…1. */
  public efficiency = 0.4;

  public getFedTauPerHour(): number {
    return this.fedTauPerHour;
  }
  /** Set the feed, τ an hour — an author's edit, and the drive's staging of a shortfall. */
  public setFedTauPerHour(value: number): void {
    this.fedTauPerHour = ManaConverter.nonNegative('fedTauPerHour', value);
  }
  public getRatedW(): number {
    return this.ratedW;
  }
  public setRatedW(value: number): void {
    this.ratedW = ManaConverter.nonNegative('ratedW', value);
  }
  public getEfficiency(): number {
    return this.efficiency;
  }
  public setEfficiency(value: number): void {
    const n = ManaConverter.nonNegative('efficiency', value);
    if (n > 1) throw new Error(`ManaConverter.efficiency: a share, 0 to 1 (got ${String(value)})`);
    this.efficiency = n;
  }

  /** ⭐ What its feed makes: `fed · k ÷ 3600 · η`, never above its rating. */
  public override async outputW(_nowS: number): Promise<number> {
    const w = ((this.fedTauPerHour * JOULES_PER_TAU) / SECONDS_PER_HOUR) * this.efficiency;
    return Math.max(0, Math.min(w, this.ratedW));
  }

  public override async capacityW(_nowS: number): Promise<number | null> {
    return this.ratedW;
  }

  /** ⭐ `analyze power` on the converter — its feed, and what it makes of what it can. */
  public override async supplyReport(nowS: number): Promise<SupplyReport> {
    const label = this.getPresentation();
    const w = await this.outputW(nowS);
    const making = w > 0 ? `making ${ManaConverter.watts(w)} of the ${ManaConverter.watts(this.ratedW)} it can` : 'making nothing';
    return {
      label,
      state: null,
      lines: [`${GrammarApi.cap(label)}: fed ${ManaConverter.tau(this.fedTauPerHour)} an hour, ${making}.`],
    };
  }

  // ---------- private helpers (folded in from module scope) ----------

  /** Watts in the unit a person would say — *380 W*, *2 kW*. */
  private static watts(w: number): string {
    return w >= 1000 ? `${Number((w / 1000).toFixed(1))} kW` : `${Math.round(w)} W`;
  }

  /** A feed in the unit a person would say — *900 τ*, *3.4 kτ*. */
  private static tau(t: number): string {
    return t >= 1000 ? `${Number((t / 1000).toFixed(1))} kτ` : `${Math.round(t)} τ`;
  }

  /** A field that is a number, 0 or more — or a throw naming it. */
  private static nonNegative(field: string, value: unknown): number {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`ManaConverter.${field}: a number, 0 or more (got ${String(value)})`);
    }
    return n;
  }
}

/**
 * HydroStation — ⭐ **a control structure whose turbine feeds a grid**
 * (power-utility D3).
 *
 * Three of the shipped control structures generate and one feeds a line:
 * the mill races turn the wheel beside a mill, which reads the hydraulic
 * take straight off them (`generationW(flow)`); the aqueduct house's
 * turbine is a source a feeder carries. That claim — *feeds a grid* — is
 * the whole of this class: it is a `ControlStructure`, plus the kernel
 * `PowerSource` protocol, so the grid can ask it what it is delivering now
 * and what a kWh of it costs.
 *
 * `outputW` is `ρ·g·h·Q·η` on the flow passing its reach right now, read
 * from this pack's own drainage catalogue — so a dry month lowers it and a
 * freshet raises it, with nothing authored to keep in step.
 *
 * See [docs/subsystems/energy.md] and [docs/subsystems/watershed.md].
 */

import { GrammarApi } from '@saxonberg/server/mud/api/grammar';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { SingletonMixin } from '@saxonberg/server/mud/lib/stuff/Singleton';
import { PowerSourceMixin } from '@saxonberg/server/mud/lib/supply/PowerSource';
import type { SupplyReport } from '@saxonberg/server/mud/lib/supply/SupplyState';
import ControlStructure from './ControlStructure';
import type WatercourseCatalogue from '../idea/WatercourseCatalogue';
import { WATERCOURSE_CATALOGUE_PATH } from '../idea/WatercourseCatalogue';

/**
 * ⭐ One station, one row, as an intertie is: a feeder names it by path and may
 * read it before anybody has stood the place it is in, and the place, when it
 * stands, must find that one and not make a second on the same reach.
 */
const HydroStationBase = SingletonMixin(PowerSourceMixin(ControlStructure));

export default class HydroStation extends HydroStationBase {
  // A works on the line: the turbine house stands where the water drops.
  public override fixedInPlace = true;

  /** The flow passing its reach at `nowS`, m³/s, or `null` when no reach reads. */
  private async flowNow(nowS: number): Promise<number | null> {
    const reach = this.getReachRef();
    if (reach === '') return null;
    const catalogue = await StuffApi.singleton<WatercourseCatalogue>(
      WATERCOURSE_CATALOGUE_PATH,
    );
    const reading = await catalogue.flowAt(reach, nowS);
    return reading === null ? null : reading.m3s;
  }

  /** What its turbine is making from the water passing now. */
  public override async outputW(nowS: number): Promise<number> {
    const flow = await this.flowNow(nowS);
    return flow === null ? 0 : this.generationW(flow);
  }

  /**
   * ⭐ The dam's reading — the reach, the flow, the head and the watts,
   * worded exactly as `analyze power` has always worded a generator.
   */
  public override async supplyReport(nowS: number): Promise<SupplyReport> {
    const label = this.getPresentation();
    const flow = await this.flowNow(nowS);
    if (flow === null) {
      return {
        label,
        state: null,
        lines: [`${GrammarApi.cap(label)} sits on no reach anybody can read.`],
      };
    }
    const w = this.generationW(flow);
    return {
      label,
      state: w > 0 ? null : this.generates ? 'dry' : 'off',
      lines: [
        `reach: ${this.getReachRef()}`,
        `${flow.toFixed(2)} m³/s passing`,
        `${this.getHeadM().toFixed(0)} m of head`,
        w > 0
          ? `making ${HydroStation.watts(w)}`
          : `making nothing — it is not set to generate`,
      ],
    };
  }

  // ---------- private helpers (folded in from module scope) ----------

  /** Watts, in the unit a person would actually say (the reading's own rule). */
  private static watts(w: number): string {
    if (w >= 1000) return `${(w / 1000).toFixed(1)} kW`;
    return `${Math.round(w)} W`;
  }
}

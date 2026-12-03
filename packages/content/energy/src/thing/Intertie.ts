/**
 * Intertie — ⭐ **where a place imports power** (power-utility S3, D16).
 *
 * A fixture where a line from beyond the realm meets the city's grid: a
 * contracted capacity (`contractedW`) and an **import price** (zorkmids a
 * kWh). It composes the kernel's `PowerSourceMixin`, so a feeder names it
 * among its `sources` exactly as it names a turbine, and the grid never asks
 * what kind of source it is.
 *
 * - `outputW` is the whole contract: an intertie can always deliver what it
 *   is contracted for, and dispatch (not the intertie) decides how much of
 *   it the grid actually takes.
 * - `powerPayee` is `beyond`: the seller is outside the world, so the money
 *   leaves the realm (the central bank's sink) — pen or no pen.
 * - The import price IS the source's rate; the row authors it under the
 *   requirements' name.
 *
 * An author makes a place import power by writing one row of this class
 * under their own extent, and a feeder line naming it. See
 * [docs/subsystems/energy.md].
 */

import Thing from '@saxonberg/server/mud/lib/stuff/Thing';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { CommandApi } from '@saxonberg/server/mud/api/command';
import {
  PowerSourceMixin,
  type PowerPayee,
} from '@saxonberg/server/mud/lib/supply/PowerSource';
import type { SupplyReport } from '@saxonberg/server/mud/lib/supply/SupplyState';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';
import GridCatalogue, { GRID_CATALOGUE_PATH } from '../idea/GridCatalogue';

const IntertieBase = PowerSourceMixin(Thing);

export default class Intertie extends IntertieBase {
  static fieldMeta: FieldMeta = {
    contractedW: { persistent: true, authorable: true },
    importPrice: { persistent: true, authorable: true },
  };

  /** Authored: the capacity contracted across the tie, W. */
  public contractedW = 0;

  /** The import price — the source's rate, under the requirements' name. */
  public get importPrice(): number {
    return this.getRate();
  }
  public set importPrice(value: number) {
    this.setRate(value);
  }

  public getImportPrice(): number {
    return this.getRate();
  }
  public setImportPrice(value: number): void {
    this.setRate(value);
  }

  public getContractedW(): number {
    return this.contractedW;
  }

  /**
   * Set the contracted capacity, W — an author's edit, and the drive's
   * staging of a limited tie. The grid is told at once: what the tie can
   * supply changed with no tick to wait for (D7's source event).
   */
  public setContractedW(value: number): void {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(
        `Intertie: a contracted capacity is a number of watts, 0 or more (got ${String(value)})`,
      );
    }
    this.contractedW = n;
    const grid = StuffApi.findByTemplatePath(GRID_CATALOGUE_PATH);
    if (grid instanceof GridCatalogue) {
      void grid.refreshSources().catch((err: unknown) => CommandApi.reportFailure(err, null, GRID_CATALOGUE_PATH));
    }
  }

  /** It can always deliver the whole contract; dispatch decides what it carries. */
  public override async outputW(_nowS: number): Promise<number> {
    return this.contractedW;
  }

  public override async capacityW(_nowS: number): Promise<number | null> {
    return this.contractedW;
  }

  /** The seller is outside the world: the money leaves the realm. */
  public override powerPayee(): PowerPayee {
    return { kind: 'beyond' };
  }

  /**
   * ⭐ `analyze power` on the tie — the contract, what it carries now, and
   * the import price. *Carrying* is what dispatch has it supply: the cheaper
   * sources take the load first, and the tie carries only what they cannot
   * make. With no grid standing, nothing is carried across it.
   */
  public override async supplyReport(_nowS: number): Promise<SupplyReport> {
    const label = this.getPresentation();
    const grid = StuffApi.findByTemplatePath(GRID_CATALOGUE_PATH);
    const path = this.getTemplatePath() ?? '';
    const carryingW =
      grid instanceof GridCatalogue && path !== '' ? await grid.carryingW(path) : 0;
    return {
      label,
      state: null,
      lines: [
        `${sentenceCase(label)}: contracted for ${kilowatts(this.contractedW)}, ` +
          `carrying ${kilowatts(carryingW)} now.`,
        `Power through it is bought at ${this.getRate().toFixed(2)} zorkmids ` +
          `a kWh, and the money leaves the realm.`,
      ],
    };
  }
}

/** Watts as whole-ish kilowatts — *250 kW*, *0 kW*, *10.5 kW*. */
function kilowatts(w: number): string {
  return `${Number((w / 1000).toFixed(1))} kW`;
}

/** The label with its first letter raised, to open a sentence. */
function sentenceCase(s: string): string {
  return s.length > 0 ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/**
 * WasteSinkMixin — ⭐⭐ *a place a premises' waste goes* (sanitation N3, D9,
 * D10): the `WaterSupply` citation read backwards.
 *
 * A premises cites its drain on its title claim (`wasteSink:` →
 * `ParcelRecord.wasteSink`); a toilet asks the registry at the flush
 * (`ParcelApi.wasteOf`), loads the sink on use and hands it the load. It
 * never enumerates sinks and never asks what KIND of sink it has: a sewer's
 * disposal conduit puts the load in its river, a midden heaps it, a
 * reclaimer returns the water and unmakes the solids — each decides in its
 * own {@link WasteSink.takeWaste}.
 *
 * ⭐ **A kernel protocol packs implement** (the `PowerSource` reason): the
 * implementers (the water pack's `Conduit`, arcana's reclaimer, the
 * kernel's `Midden`) and the reader (the kernel's `Toilet`) share no pack
 * ancestor. The defaults REFUSE: a thing composing it serves nobody and
 * reads `unplumbed` until it says otherwise, and a load handed to a sink
 * that has not said what it does with one throws.
 *
 * IS: where a drain goes. IS NOT: the bowl (the toilet's), the vessel a
 * body goes in (`relieve in <vessel>`, bulk), or a floor (dirt).
 *
 * See [docs/subsystems/water-supply.md].
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { SupplyState } from './SupplyState';
import { CarriedLoads, type CarriedRecord } from '../cleanliness/CarriedLoads';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';

/** The plain shape of a {@link WasteLoad} — what a holder's payload keeps. */
export interface WasteLoadRecord {
  urineL: number;
  solidsKg: number;
  waterL: number;
  carrying?: CarriedRecord;
}

declare module '../bulk/Bulkable' {
  interface BulkPayload {
    /**
     * ⭐ What a holder of waste holds, by part — urine, the bowel's solids,
     * water, and the pathogens it carries with whose they were (sanitation
     * N3, D19): an unflushed bowl, so the load leaves whole when it is
     * flushed. A holder that says nothing reads by its material.
     */
    waste?: WasteLoadRecord;
  }
}

/** Kilograms per litre of waste (its row's 1050 kg/m³). */
const WASTE_KG_PER_L = 1.05;

function nonNeg(value: number, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`WasteLoad.${what}: expected a finite number >= 0, got ${String(value)}`);
  }
  return value;
}

/**
 * ⭐ One flush's worth of waste (sanitation N3): urine and the bowel's
 * solids, the water that carries them (the flush, a gut's), and the live
 * pathogens it carries with their source. An immutable value.
 */
export class WasteLoad {
  readonly urineL: number;
  readonly solidsKg: number;
  readonly waterL: number;
  readonly carrying: CarriedLoads;

  /**
   * From its parts (a missing part is none). `carrying` takes the value or
   * its stored record, so a holder's payload reads back the same way.
   */
  constructor(parts: {
    urineL?: number;
    solidsKg?: number;
    waterL?: number;
    carrying?: CarriedLoads | CarriedRecord | null;
  } = {}) {
    this.urineL = nonNeg(parts.urineL ?? 0, 'urineL');
    this.solidsKg = nonNeg(parts.solidsKg ?? 0, 'solidsKg');
    this.waterL = nonNeg(parts.waterL ?? 0, 'waterL');
    const c = parts.carrying ?? null;
    this.carrying = c instanceof CarriedLoads ? c : new CarriedLoads(c);
  }

  /** Nothing to carry. */
  isEmpty(): boolean {
    return this.urineL <= 1e-9 && this.solidsKg <= 1e-9 && this.waterL <= 1e-9;
  }

  /** Is any of it the bowel's (it reads as waste, not urine)? */
  hasSolids(): boolean {
    return this.solidsKg > 1e-9;
  }

  /** What it fills, litres. */
  volumeL(): number {
    return this.urineL + this.solidsKg / WASTE_KG_PER_L + this.waterL;
  }

  /** Both together. */
  plus(other: WasteLoad): WasteLoad {
    return new WasteLoad({
      urineL: this.urineL + other.urineL,
      solidsKg: this.solidsKg + other.solidsKg,
      waterL: this.waterL + other.waterL,
      carrying: this.carrying.merge(other.carrying),
    });
  }

  /** The same, carried on `litres` more water (a flush). */
  withWater(litres: number): WasteLoad {
    return new WasteLoad({
      urineL: this.urineL,
      solidsKg: this.solidsKg,
      waterL: this.waterL + nonNeg(litres, 'withWater'),
      carrying: this.carrying,
    });
  }

  /** The plain record, for a field or a payload. */
  record(): WasteLoadRecord {
    const carrying = this.carrying.record();
    return {
      urineL: this.urineL,
      solidsKg: this.solidsKg,
      waterL: this.waterL,
      ...(Object.keys(carrying).length > 0 ? { carrying } : {}),
    };
  }
}

/** The public surface of a sink (sanitation N3). */
export interface WasteSink {
  /**
   * Does it take the waste of the premises at `path`? A sewer serves its
   * extents; a reclaimer the premises it was built for. Re-checked at the
   * flush, never trusted from the citation alone (P29).
   */
  serves(path: string): boolean;
  /** Why it cannot take a load right now, in the supply's words; `null` when it can. */
  sinkState(): SupplyState | null;
  /** ⭐ Take `load`. What happens to it is the sink's own. */
  takeWaste(load: WasteLoad): Promise<void>;
}

export function WasteSinkMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  class WasteSinkMixin extends Base implements WasteSink {
    static _mixinName: string = 'WasteSinkMixin';

    /** @hook The default serves nobody. */
    public serves(_path: string): boolean {
      return false;
    }

    /** @hook The default takes nothing: nothing is connected to it. */
    public sinkState(): SupplyState | null {
      return 'unplumbed';
    }

    /**
     * @hook Every sink says what it does with a load. The default throws: a
     * sink that silently swallowed waste would read as working.
     *
     * ⭐ Only a toilet's flush hands a sink its load (finalize audit) — the one
     * shipped caller; a pour or a relief reaches a sink through the toilet it
     * was emptied into. Every override answers to the same gate.
     */
    @CallSecurity(SecurityPolicies.FromModule('/platform/thing/Toilet', { includeSubclasses: true }))
    public async takeWaste(_load: WasteLoad): Promise<void> {
      throw new Error(
        `WasteSink '${(this as unknown as Stuff).getTemplatePath() ?? '?'}' does not say what it does with waste`,
      );
    }
  }
  return WasteSinkMixin;
}

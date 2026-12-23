/**
 * Reclaimer — ⭐⭐ **a drain that closes its own water loop** (sanitation
 * N13, D24; requirements § the reclaimer, ruling 14): a premises cites it as
 * its `wasteSink:` and its toilets flush into it. What comes in, it takes
 * apart: the WATER — the flush, the urine, the bowel's own — goes back to
 * the house's store (`returnsTo`, the lounge's cistern), and only the dry
 * solids, a few grams a visit, are unmade, on mana.
 *
 * ⭐ The price is derived, never authored as a price (arcane science, the
 * laws' `E = η·k·M`): the dry solids' mass × the `waste` material's specific
 * heat × the rise to the reclaimer's ashing temperature, ÷ its efficiency,
 * at k = 1 kJ/τ. Unmaking EVERYTHING — boiling the water off too — would
 * cost about forty times as much a visit, which is why it gives the water
 * back.
 *
 * It runs on the house's line (`ManaPowered`, `mainsRef`), and with no mana
 * it takes nothing: its {@link Reclaimer.sinkState} reports the line's
 * trouble, so a toilet's flush is refused and the bowl keeps it (*The toilet
 * won't flush.*). What it has taken and could not yet pay to unmake waits in
 * its own bulk slot — the backlog — and goes at the next load it can pay for.
 *
 * A `Singleton`: the claim cites it by its row's path and a toilet loads it
 * on use (`StuffApi.singleton`). It serves the parcel its row stands under.
 */

import Thing from '@saxonberg/server/mud/lib/stuff/Thing';
import { SingletonMixin } from '@saxonberg/server/mud/lib/stuff/Singleton';
import { ReservedMixin } from '@saxonberg/server/mud/lib/reserve/Reserved';
import { ChargedMixin } from '@saxonberg/server/mud/lib/magic/Charged';
import { SlottedMixin } from '@saxonberg/server/mud/lib/slot/Slotted';
import { BulkableMixin } from '@saxonberg/server/mud/lib/bulk/Bulkable';
import { WasteSinkMixin, WasteLoad } from '@saxonberg/server/mud/lib/supply/WasteSink';
import type { SupplyState } from '@saxonberg/server/mud/lib/supply/SupplyState';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MaterialApi } from '@saxonberg/server/mud/api/material';
import { BulkableApi } from '@saxonberg/server/mud/api/bulk';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { ManaPoweredMixin } from '../lib/ManaPowered';

/** What the water it gives back is. */
const WATER_PATH = '/stuff/idea/material/bulk/water';
/** What waits unmade in the backlog. */
const WASTE_PATH = '/stuff/idea/material/organic/waste';
/** Waste's density, kg/L (its row's 1050 kg/m³). */
const WASTE_KG_PER_L = 1.05;
/** Where the solids start: a room's warmth, K. */
const ROOM_K = 293;
/** k — kilojoules a thaum delivers (arcane science). */
const KJ_PER_TAU = 1;

const ReclaimerBase = ManaPoweredMixin(
  WasteSinkMixin(
    SlottedMixin(
      SingletonMixin(
        ReservedMixin(
          ChargedMixin(
            BulkableMixin(Thing),
          ),
        ),
      ),
    ),
  ),
);

export default class Reclaimer extends ReclaimerBase {
  static fieldMeta: FieldMeta = {
    returnsTo: { persistent: true, authorable: true },
    ashingK: { persistent: true, authorable: true },
    dryFraction: { persistent: true, authorable: true },
    efficiency: { persistent: true, authorable: true },
  };

  /** The store the water goes back to (a template path — the house's cistern). */
  public returnsTo = '';

  /** The temperature the dry solids are taken to, to be unmade, K. */
  public ashingK = 773;

  /** The share of the bowel's mass that is NOT water (a stool is about three-quarters water). */
  public dryFraction = 0.25;

  /** η — the working's efficiency. */
  public efficiency = 0.85;

  public override interiorBulk = true;

  // Built in: no agent carries it off.
  public override fixedInPlace = true;

  public getReturnsTo(): string {
    return this.returnsTo;
  }
  public setReturnsTo(v: string): void {
    if (typeof v !== 'string' || !v.startsWith('/')) {
      throw new TypeError(`Reclaimer.returnsTo: expected a template path, got ${String(v)}`);
    }
    this.returnsTo = v;
  }
  public setAshingK(v: number): void {
    this.ashingK = Reclaimer.positive(v, 'ashingK');
  }
  public setDryFraction(v: number): void {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0 || n > 1) throw new RangeError(`Reclaimer.dryFraction: expected (0, 1], got ${String(v)}`);
    this.dryFraction = n;
  }
  public setEfficiency(v: number): void {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0 || n > 1) throw new RangeError(`Reclaimer.efficiency: expected (0, 1], got ${String(v)}`);
    this.efficiency = n;
  }

  private static positive(v: unknown, field: string): number {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) throw new RangeError(`Reclaimer.${field}: expected > 0, got ${String(v)}`);
    return n;
  }

  public override async onCreate(context?: unknown): Promise<void> {
    await super.onCreate(context);
    this.installChargeReserve();
    await this.armSupply();
  }

  // ---------- the sink ----------

  /** ⭐ It serves the premises under the parcel its own row stands under — the house it was built for. */
  public override serves(path: string): boolean {
    const own = this.getTemplatePath();
    if (own === null || path === '') return false;
    const mine = ParcelApi.coveringParcelOfSync(own)?.getExtent() ?? null;
    return mine !== null && ParcelApi.coveringParcelOfSync(path)?.getExtent() === mine;
  }

  /** ⭐ With no mana it takes nothing — the line's trouble, in the supply's words. */
  public override sinkState(): SupplyState | null {
    return this.supplyState();
  }

  /**
   * ⭐ Take `load` apart: its water back to the store, its dry solids unmade
   * at the derived price — with what waited unpaid in the backlog.
   */
  public override async takeWaste(load: WasteLoad): Promise<void> {
    const waterL = load.waterL + load.urineL + load.solidsKg * (1 - this.dryFraction);
    await this.returnWater(waterL);
    const dryKg = this.backlogKg() + load.solidsKg * this.dryFraction;
    await this.holdSolids(dryKg);
    await this.unmake();
  }

  /** The dry solids waiting in the backlog, kg. */
  public backlogKg(): number {
    const litres = this.getBulkAmount('interior').rawValue();
    return litres > 1e-12 ? litres * WASTE_KG_PER_L : 0;
  }

  /** ⭐ What unmaking `dryKg` of solids costs, τ — derived from the `waste` row. */
  public async priceTau(dryKg: number): Promise<number> {
    if (!(dryKg > 0)) return 0;
    const waste = await MaterialApi.materials().ensure(WASTE_PATH);
    const c = waste.getSpecificHeat().rawValue();
    const joules = dryKg * c * Math.max(0, this.ashingK - ROOM_K);
    return joules / 1000 / this.efficiency / KJ_PER_TAU;
  }

  /** The backlog unmade, when the line pays for it; else it waits. */
  private async unmake(): Promise<void> {
    const price = await this.priceTau(this.backlogKg());
    if (price <= 0) return;
    if (await this.draw(price)) await this.holdSolids(0);
  }

  /** Stand the backlog at `dryKg` of solids. */
  private async holdSolids(dryKg: number): Promise<void> {
    if (!(dryKg > 1e-12)) {
      this.setBulkAmount('interior', Quantity.of(0, 'L'));
      this.setBulkPayload('interior', null);
      return;
    }
    this.setBulkMaterial('interior', await MaterialApi.materials().ensure(WASTE_PATH));
    this.setBulkAmount('interior', Quantity.of(dryKg / WASTE_KG_PER_L, 'L'));
    this.setBulkPayload('interior', { waste: new WasteLoad({ solidsKg: dryKg }).record() });
  }

  /**
   * The water back to the store, by the one transfer: separated into this
   * reclaimer's slot as water, then poured into the store's. What a full
   * store cannot take is gone — the water a sewer would have carried off.
   */
  private async returnWater(litres: number): Promise<void> {
    if (!(litres > 1e-9) || this.returnsTo === '') return;
    // A store that will not load is an authoring defect: it propagates.
    const store = await StuffApi.singleton<Stuff>(this.returnsTo);
    if (!MixinApi.isBulkable(store)) return;
    const held = this.backlogKg();
    this.setBulkMaterial('interior', await MaterialApi.materials().ensure(WATER_PATH));
    this.setBulkPayload('interior', null);
    this.setBulkAmount('interior', Quantity.of(litres, 'L'));
    BulkableApi.transfer(this.getBulk('interior'), store.getBulk('interior'), { kind: 'all' });
    await this.holdSolids(held);
  }
}

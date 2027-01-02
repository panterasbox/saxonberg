/**
 * Toilet — ⭐⭐ **a bowl on a drain** (sanitation N4, D9, D11, D26).
 *
 * A body that goes here hands the toilet one {@link WasteLoad}; the toilet
 * flushes it as part of the act when it can and keeps it in the bowl when
 * it cannot. Whether it can is three questions, each asked of the one
 * thing that knows:
 *
 * 1. **is it sound?** — it wears a little every flush (`Durable`), in the
 *    part its row's bill says wears (`Assembled` — a water closet's leather
 *    valve, D26); a worn-out toilet won't flush until a plumber repairs it;
 * 2. **is there water?** — the cistern fills from its premises' supply, the
 *    same resolution a tap reads (`SuppliedMixin`);
 * 3. **is there a drain?** — its premises cites a sink on its title claim
 *    (`wasteSink:` → `ParcelApi.wasteOf`), loaded on use and asked whether
 *    it serves this premises and can take a load now (the `WasteSink`
 *    protocol: a sewer, a reclaimer, a midden). The toilet never asks what
 *    kind of sink it has.
 *
 * Any no, and the bowl keeps it — an unflushed bowl is matter in an open
 * holder, so it smells by its material (*stale urine*, *a sewer*), and a
 * full one takes nothing more. The next good flush takes what the bowl held
 * with it. A chamber pot poured in flushes the same way.
 *
 * Ordinary use leaves a little on the toilet and, over many uses, on the
 * floor, with nobody's name on it: wear is nobody's fault (N1). ⭐ What the
 * bowl KEEPS is somebody's (sanitation D17): an unflushed use soils the
 * bowl with the user's name on it, so the next one in finds it (`soil`),
 * and the flush that takes it, by anybody else, is a `tidy`.
 *
 * ⭐ Not a `Good`: like a tap it is plumbed in, so nobody's chattel, and
 * `fixedInPlace` says what stops you carrying it off.
 *
 * See [docs/subsystems/water-supply.md] and the sanitation requirements.
 */

import Thing from '../../lib/stuff/Thing';
import { BulkableMixin } from '../../lib/bulk/Bulkable';
import { DurableMixin } from '../../lib/material/Durable';
import { AssembledMixin } from '../../lib/craft/Assembled';
import { SoilableMixin } from '../../lib/cleanliness/Soilable';
import { SuppliedMixin } from '../../lib/supply/Supplied';
import { WasteLoad } from '../../lib/supply/WasteSink';
import { DirtKinds } from '../../lib/cleanliness/DirtKind';
import type { Stuff } from '../../lib/stuff/Stuff';
import { CallSecurity } from '../../lib/security/decorators';
import { SecurityPolicies } from '../../lib/security/SecurityPolicies';
import type { FieldMeta } from '../../lib/mixin';
import type { PourAnswer, PourRequest } from '../../lib/bulk/PourTarget';
import { MixinApi } from '../../api/mixin';
import { NavigationApi } from '../../api/navigation';
import { ParcelApi } from '../../api/parcel';
import { MaterialApi } from '../../api/material';
import { BulkableApi } from '../../api/bulk';
import { MessageApi } from '../../api/message';
import { CommandApi } from '../../api/command';
import Booth from './Booth';
import { Quantity } from '../../lib/quantity';

/** What the bowl holds, by its material (the rows W1 shipped, D37). */
const URINE_PATH = '/nature/idea/material/bulk/urine';
const WASTE_PATH = '/nature/idea/material/organic/waste';

/** Waste's density, kg/L (its row's 1050 kg/m³). */
const WASTE_KG_PER_L = 1.05;

/** The bowl's own site — what it keeps unflushed, apart from the film on the toilet (D17). */
const BOWL_SITE = 'bowl';

/** Dirt per unit kept in the bowl (the floor's rates, D40): urine per liter, waste per kilogram. */
const BOWL_URINE_PER_L = 0.6;
const BOWL_WASTE_PER_KG = 1.5;

/**
 * Ordinary use (D11): a film on the toilet each use, and a little on the
 * floor — a hundred uses mark it. Nobody's: wear is not a choice.
 */
const USE_FILM = 0.005;
const FLOOR_FILM = 0.001;

/**
 * ⭐ A valve worn this thin no longer seals or lifts (sanitation W10): the
 * toilet won't flush while the leather is still there to mend. Without it
 * the toilet broke only when the valve wore THROUGH — a failed member,
 * which `repair` refuses (*Fit a new valve.*) — so no worn toilet was ever
 * repairable, and the flushes that kept coming wore the bowl after it.
 */
const VALVE_WORN_AT = 0.3;

/** What became of a use: it went down, the bowl kept it, or the bowl was full. */
export type ToiletUse = 'flushed' | 'kept' | 'full';

/** Why a flush did not happen — the bowl keeps it. */
export type FlushFailure = 'broken' | 'no-drain' | 'no-water';

const ToiletBase = SuppliedMixin(
  SoilableMixin(
    AssembledMixin(
      DurableMixin(
        BulkableMixin(Thing),
      ),
    ),
  ),
);

export default class Toilet extends ToiletBase {
  static fieldMeta: FieldMeta = {
    flushL: { persistent: true, authorable: true },
  };

  /** Liters one flush draws from the supply — its cistern. */
  public flushL = 9;

  public override interiorBulk = true;

  // Plumbed in, as a tap is: no agent carries it off.
  public override fixedInPlace = true;

  public getFlushL(): number {
    return this.flushL;
  }
  public setFlushL(value: number): void {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) {
      throw new RangeError(`Toilet.flushL: expected liters > 0, got ${String(value)}`);
    }
    this.flushL = n;
  }

  // ---------- the bowl ----------

  /** What the bowl holds unflushed, as a load. */
  public bowlLoad(): WasteLoad {
    const liters = this.getBulkAmount('interior').rawValue();
    if (!(liters > 1e-9)) return new WasteLoad();
    const kept = this.getBulkPayload('interior')?.waste;
    if (kept) return new WasteLoad(kept);
    // A bowl that says nothing of its parts reads by its material.
    return this.getBulkMaterialPath('interior') === WASTE_PATH
      ? new WasteLoad({ solidsKg: liters * WASTE_KG_PER_L })
      : new WasteLoad({ urineL: liters });
  }

  /** Could the bowl take `load` if it did not flush? */
  public canTake(load: WasteLoad): boolean {
    const cap = this.getBulkCapacity('interior')?.rawValue() ?? 0;
    const held = this.getBulkAmount('interior').rawValue();
    return held + load.volumeL() <= cap + 1e-9;
  }

  /** Set the bowl to hold `load` (empty clears it). */
  private async holdInBowl(load: WasteLoad): Promise<void> {
    if (load.isEmpty()) {
      this.setBulkAmount('interior', Quantity.of(0, 'L'));
      this.setBulkPayload('interior', null);
      return;
    }
    const path = load.hasSolids() ? WASTE_PATH : URINE_PATH;
    this.setBulkMaterial('interior', await MaterialApi.materials().ensure(path));
    this.setBulkAmount('interior', Quantity.of(load.volumeL(), 'L'));
    this.setBulkPayload('interior', { waste: load.record() });
  }

  // ---------- the act ----------

  /**
   * ⭐ A body goes here (D9): the load goes down with what the bowl held
   * when the toilet can flush, else the bowl keeps it — unless the bowl
   * has no room for it, when nothing is taken (`full`). Ordinary use
   * leaves its little film. ⭐ What the bowl keeps soils it with `by`'s name
   * on it (D17): the dirt remembers who left it. ⭐ And somebody else's,
   * left unflushed, is FOUND by the one who comes to use it (sanitation
   * Q3) — before their own use takes it down. A toilet in a stall was found
   * already, stepping in, and is told once.
   */
  // ⭐ `by` is who used it — nobody named, the user themself, or the person
  // acting (finalize audit — forged attribution).
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.Custom((_c, _t, _m, args) => (args ?? [])[1] == null, 'NamesNobody(1)'),
      SecurityPolicies.SelfSubject(1),
      SecurityPolicies.ActorSubject(1),
    ),
  )
  public async take(load: WasteLoad, by: Stuff | null = null): Promise<ToiletUse> {
    if (by !== null && this.hasLeftBy()) await this.noteFoundBy(by);
    if ((await this.flushWith(load, by)) === null) {
      this.leaveUseFilm();
      // The use's own line tells those beside it; the stall hides the rest.
      await this.heardFlushing(false);
      return 'flushed';
    }
    if (!this.canTake(load)) return 'full';
    await this.holdInBowl(this.bowlLoad().plus(load));
    this.soilBowl(load, by);
    this.leaveUseFilm();
    return 'kept';
  }

  /** What the bowl keeps, as dirt on its own site, named for who left it. */
  private soilBowl(load: WasteLoad, by: Stuff | null): void {
    if (load.solidsKg > 0 || load.waterL > 0) {
      this.soil(DirtKinds.FECES, (load.solidsKg + load.waterL) * BOWL_WASTE_PER_KG, by, BOWL_SITE, load.carrying);
    }
    if (load.urineL > 0) this.soil(DirtKinds.URINE, load.urineL * BOWL_URINE_PER_L, by, BOWL_SITE);
  }

  /** The bowl went down: its dirt goes with it, taken by `by` (a `tidy` when it was somebody else's). */
  private clearBowl(by: Stuff | null): void {
    for (const kind of this.soilKinds(BOWL_SITE)) this.removeSoil(kind, 1, BOWL_SITE, by);
  }

  /** Broken as an assembly is, or its valve worn too thin to seal (`VALVE_WORN_AT`). */
  public override isBroken(): boolean {
    if (super.isBroken()) return true;
    return this.getParts().some((l) => l.role === 'wear' && l.failed < l.count && l.condition <= VALVE_WORN_AT);
  }

  /**
   * ⭐ Flush what the bowl holds, plus `extra` — or say why not (D9).
   * `null` = it went. Any failure leaves everything where it was.
   */
  // ⭐ Its own use (`take`) or the act of the person named (a pot emptied in,
  // finalize audit): never somebody's flush in somebody else's name.
  @CallSecurity(SecurityPolicies.AnyOf(SecurityPolicies.SelfOnly, SecurityPolicies.ActorSubject(1)))
  public async flushWith(extra: WasteLoad = new WasteLoad(), by: Stuff | null = null): Promise<FlushFailure | null> {
    if (this.isBroken()) return 'broken';
    const premises = this.resolvePremisesPath();
    if (premises === null) return 'no-drain';
    const cited = ParcelApi.wasteOf(premises).sink;
    if (cited === '' || cited === 'none') return 'no-drain';
    let sink: Stuff | null;
    try {
      sink = await NavigationApi.standInPlace(cited);
    } catch {
      // @quiet a drain that will not load is no drain: the bowl keeps it
      sink = null;
    }
    // ⭐ The citation is re-checked at the act (P29): the sink must take
    // this premises' waste, and be able to now.
    if (sink === null || !MixinApi.isWasteSink(sink)) return 'no-drain';
    if (!sink.serves(premises) || sink.sinkState() !== null) return 'no-drain';
    await this.ensureSupply();
    if (this.supplyStateNow() !== null || this.supplyAvailableL() < this.flushL) return 'no-water';
    const water = this.drawSupplyL(this.flushL);
    if (water < this.flushL - 1e-9) return 'no-water';
    await sink.takeWaste(this.bowlLoad().plus(extra).withWater(water));
    await this.holdInBowl(new WasteLoad());
    this.clearBowl(by);
    this.wear();
    return null;
  }

  /**
   * ⭐ Who hears a flush — ONE place for every way a toilet goes down (P5,
   * P17, finalize audit): the place outside a shut stall hears it and never
   * who; those beside it hear it too unless the act's own line already told
   * them (`beside`). The row's words (`relief-peer-flush`).
   */
  private async heardFlushing(beside: boolean): Promise<void> {
    const self = this as unknown as Stuff;
    const at = MixinApi.isContainable(self) ? self.getContainer() : null;
    if (!(at instanceof Booth) && !beside) return;
    const worded = await CommandApi.wordReason('relief-peer-flush', {});
    if (worded === null) return;
    if (at instanceof Booth) at.overheard(worded.line);
    if (beside) MessageApi.scene(self).topic('act.deed').toPeers(worded.line).send();
  }

  /** The film one use leaves on the toilet and its floor — nobody's (D11). */
  private leaveUseFilm(): void {
    this.soil(DirtKinds.URINE, USE_FILM, null);
    const self = this as unknown as Stuff;
    const room = MixinApi.isContainable(self) ? self.getContainer() : null;
    const floor = room && MixinApi.isAdornable(room) ? (room.getFloor() as unknown as Stuff | null) : null;
    if (floor && MixinApi.isSoilable(floor)) floor.soil(DirtKinds.URINE, FLOOR_FILM, null);
  }

  /**
   * ⭐ A chamber pot emptied in here (the sheet's `pour <pot> into <toilet>`):
   * its urine or waste joins the bowl and it flushes. Anything else pours as
   * into any holder.
   */
  public override receivePour(req: PourRequest): PourAnswer {
    const { source } = req;
    const target = this as unknown as Stuff;
    const fromSlot = BulkableApi.slotFor(source, req.sourceVia);
    const path = fromSlot?.getMaterial()?.getTemplatePath() ?? null;
    if (fromSlot === null || (path !== URINE_PATH && path !== WASTE_PATH)) return super.receivePour(req);
    return {
      ok: true,
      durationMs: 0,
      effortW: 0,
      facts: { kind: 'now' },
      onComplete: async () => {
        const liters = fromSlot.getAmount().rawValue();
        if (!(liters > 0)) return { ok: true, facts: { kind: 'nothing', source, target, notes: [] } };
        const kept = MixinApi.isBulkable(source) ? source.getBulkPayload('interior')?.waste : undefined;
        const load = kept
          ? new WasteLoad(kept)
          : path === WASTE_PATH
            ? new WasteLoad({ solidsKg: liters * WASTE_KG_PER_L })
            : new WasteLoad({ urineL: liters });
        const flushed = (await this.flushWith(load, req.by)) === null;
        if (!flushed) {
          if (!this.canTake(load)) return { ok: true, facts: { kind: 'full', source, target, notes: [] } };
          await this.holdInBowl(this.bowlLoad().plus(load));
          this.soilBowl(load, req.by);
        }
        fromSlot.debit(liters);
        // A pour's own line says nothing of the flush: beside it too.
        if (flushed) await this.heardFlushing(true);
        return { ok: true, facts: { kind: 'poured', source, target, notes: [] } };
      },
    };
  }
}

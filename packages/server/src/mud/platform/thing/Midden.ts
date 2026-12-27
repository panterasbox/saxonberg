/**
 * Midden — **where a house's sweepings and a byre's muck go** (cleanliness
 * D15, D20): refuse thrown on it — and rotten food — rots down to compost
 * for the field.
 *
 * ⭐ The act is the midden's (`takeRefuse`) — what it will take (refuse or
 * compost by its MATERIAL, so a bark strip goes on as readily as a heap of
 * sweepings), how much more it holds, and that what is thrown on is gone
 * into its heap. `dispose` is offered to anyone standing at one (`peers`);
 * a carried `Heap` offers it anywhere, so the refusal can say there is no
 * midden here.
 */

import Receptacle from './Receptacle';
import type { Stuff } from '../../lib/stuff/Stuff';
import type Material from '../../lib/material/Material';
import type { CommandContributions } from '../../api/command';
import type { FieldMeta } from '../../lib/mixin';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { Quantity } from '../../lib/quantity';
import { MaterialApi } from '../../api/material';
import { BulkableApi } from '../../api/bulk';
import type { PourAnswer, PourRequest } from '../../lib/bulk/PourTarget';
import { WasteSinkMixin, type WasteLoad } from '../../lib/supply/WasteSink';
import type { SupplyState } from '../../lib/supply/SupplyState';
import { ParcelApi } from '../../api/parcel';
import Location from '../../lib/place/Location';

/** A heap's kilograms as litres of compost on the midden. */
const LITRES_PER_KG = 1.5;
const COMPOST = '/stuff/idea/material/bulk/compost';

/** What throwing something on the midden did — or why not. */
export type RefuseOutcome =
  | { ok: false; reason: 'not-refuse' | 'midden-full' }
  | { ok: true; name: string };

export default class Midden extends WasteSinkMixin(Receptacle) {
  static fieldMeta: FieldMeta = {
    takesScraps: { persistent: true, authorable: true },
  };

  // A heap, or a bin on the floor of a kitchen: nobody picks it up.
  public override fixedInPlace = true;

  /**
   * ⭐ A kitchen's bin (food-and-drink W18): it takes what a kitchen throws out,
   * food in any state and the paper it came in, and rots it down as a heap
   * does. A yard's midden takes only what is refuse already.
   */
  public takesScraps = false;

  public getTakesScraps(): boolean {
    return this.takesScraps;
  }

  public setTakesScraps(value: boolean): void {
    this.takesScraps = value === true;
  }

  /**
   * ⭐ **A drain's end, the oldest one** (sanitation D10, the `WasteSink`
   * protocol): a premises may cite its midden as its `wasteSink`, and a
   * toilet's load goes on the heap as compost — what the waste is, to what
   * the heap still holds; the flush water soaks away. It serves the parcel
   * it stands on and no other.
   */
  public override serves(path: string): boolean {
    const here = this.standingPremises();
    if (here === null || path === '') return false;
    const own = ParcelApi.coveringParcelOfSync(here)?.getExtent() ?? null;
    return own !== null && ParcelApi.coveringParcelOfSync(path)?.getExtent() === own;
  }

  /** A full heap takes nothing: more is asked of it than it holds. */
  public override sinkState(): SupplyState | null {
    const cap = this.getBulkCapacity('interior')?.rawValue() ?? Infinity;
    return this.getBulkAmount('interior').rawValue() >= cap - 1e-9 ? 'overdrawn' : null;
  }

  public override async takeWaste(load: WasteLoad): Promise<void> {
    const held = this.getBulkAmount('interior').rawValue();
    const cap = this.getBulkCapacity('interior')?.rawValue() ?? Infinity;
    const litres = Math.min(load.volumeL() - load.waterL, Math.max(0, cap - held));
    if (!(litres > 0)) return;
    this.setBulkMaterial('interior', await MaterialApi.materials().ensure(COMPOST));
    this.setBulkAmount('interior', Quantity.of(held + litres, 'L'));
  }

  /** The premises this heap stands on: the place at the end of its containment walk. */
  private standingPremises(): string | null {
    let cursor: Stuff = this as unknown as Stuff;
    const seen = new Set<string>();
    while (MixinApi.isContainable(cursor)) {
      const next = cursor.getContainer() as Stuff | null;
      if (next === null || seen.has(next.stuffId)) break;
      seen.add(next.stuffId);
      cursor = next;
    }
    if (cursor === (this as unknown as Stuff)) return null;
    return cursor instanceof Location ? cursor.premisesPath() : cursor.getTemplatePath();
  }

  /**
   * ⭐ **A sink for a body's waste** (sanitation D10): a chamber pot emptied
   * here (`pour pot into midden`) goes on the heap and rots down with the
   * rest — refuse, compost or urine, by its MATERIAL, to what the heap
   * still holds. Anything else is poured as into any holder (and refused
   * there by its material).
   */
  public override receivePour(req: PourRequest): PourAnswer {
    const { source } = req;
    const target = this as unknown as Stuff;
    const fromSlot = BulkableApi.slotFor(source, req.sourceVia);
    const m = fromSlot?.getMaterial() ?? null;
    const heaped =
      m !== null &&
      (m.hasTag('refuse') || m.hasTag('compost') || m.hasTag('urine') || (this.takesScraps && m.hasTag('food')));
    if (fromSlot === null || !heaped) return super.receivePour(req);
    return {
      ok: true,
      durationMs: 0,
      effortW: 0,
      facts: { kind: 'now' },
      onComplete: async () => {
        const amount = fromSlot.getAmount().rawValue();
        const held = this.getBulkAmount('interior').rawValue();
        const cap = this.getBulkCapacity('interior')?.rawValue() ?? Infinity;
        const litres = Math.min(amount, Math.max(0, cap - held));
        if (!(litres > 0)) return { ok: true, facts: { kind: 'full', source, target, notes: [] } };
        this.setBulkMaterial('interior', await MaterialApi.materials().ensure(COMPOST));
        this.setBulkAmount('interior', Quantity.of(held + litres, 'L'));
        fromSlot.debit(litres);
        return { ok: true, facts: { kind: 'poured', source, target, notes: [] } };
      },
    };
  }

  static commandContributions: CommandContributions = {
    // `peers` — to everyone in the room the midden stands in.
    peers: ['platform/cmd/inventory/dispose.yaml'],
  };

  /** Throw `item` on: refuse only, while there is room; the item is gone. */
  public async takeRefuse(item: Stuff): Promise<RefuseOutcome> {
    const m = MixinApi.isTangible(item) ? item.getMaterial() : null;
    // ⭐ Rotten food is refuse whatever it was (review): the most obvious
    // compost there is.
    const rotten = MixinApi.isFresh(item) && item.getFreshnessBand() === 'rotten';
    const scrap = this.takesScraps && m !== null && (m.hasTag('food') || m.hasTag('paper'));
    if (!rotten && !scrap && (!m || !(m.hasTag('refuse') || m.hasTag('compost')))) {
      return { ok: false, reason: 'not-refuse' };
    }
    const kg = MixinApi.isTangible(item) ? item.getMass().rawValue() : 1;
    const held = this.getBulkAmount('interior').rawValue();
    const cap = this.getBulkCapacity('interior')?.rawValue() ?? Infinity;
    const litres = Math.min(kg * LITRES_PER_KG, Math.max(0, cap - held));
    if (!(litres > 0)) return { ok: false, reason: 'midden-full' };
    // The act names its material, and loads it (load-on-use D2 c).
    this.setBulkMaterial('interior', await MaterialApi.materials().ensure(COMPOST));
    this.setBulkAmount('interior', Quantity.of(held + litres, 'L'));
    const name = item.getPresentation();
    await StuffApi.destruct(item);
    return { ok: true, name };
  }
}

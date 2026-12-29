/**
 * FixtureMixin — a self-seating fixture: content that, on registration,
 * seats ITSELF into a declared target. The object-owns inverse of the
 * container-owns spawn framework (`Spawner` / `Spawned` / `Staged`):
 * there a host creates and places its contents; here the object names where
 * it belongs (`seatIn`) and asks to be placed there.
 *
 * The `seatIn` target is resolved by `ContainmentApi.resolveLanding`, which
 * accepts EITHER a Warren or a plain singleton location:
 *
 *   - a **Warren** → the warren's live host holds the fixture, and the
 *     fixture registers with the warren so it RE-SEATS when the host
 *     migrates (a fixture is furniture that follows the host, not a
 *     transient occupant that gets drained).
 *   - a **plain location** → the fixture moves directly into it (this
 *     subsumes a static `container` self-placement).
 *
 * The fixture knows nothing about "hosts" or warrens — it names a target and
 * delegates the warren-vs-location decision to the Api. ⭐ It seats itself as it is
 * created, once it is a registered singleton; a class whose own `onCreate` has
 * something to do first, or after, does not chain here and calls `seatSelf()`
 * where it belongs. One that names no seat stays where it is put.
 *
 * ⭐ A fixture may also say it is there (`placeLine`). The room an elastic warren
 * mints is one row, whose description every copy shares, so what stands in only
 * the host cannot be written in it: a room of a warren says the line of each
 * fixture standing in it (`WarrenMemberMixin`). A room with a row of its own says
 * what is in it in its own description, and needs none.
 *
 * Precedent for an object self-registering with its Warren: `Lounge`
 * declares a `warren` field and self-registers via `LoungeMixin.applyWarren`.
 *
 * What this mixin is NOT: a containment tier, a host marker, or a spawner
 * (it places only itself, never other objects).
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from './Stuff';
import type { Containable } from '../spatial/Containable';
import { ContainmentApi } from '../../api/containment';

/** Public shape provided by FixtureMixin. */
export interface Fixture {
  /** The declared seat target — a Warren or a singleton location path. */
  getSeatIn(): string | null;
  setSeatIn(ref: string): void;
  /** What a warren's room says of it, a sentence; null when the room's list is enough. */
  getPlaceLine(): string | null;
  setPlaceLine(line: string | null): void;
  /** Resolve `seatIn` and place self into it (Warren host or location). */
  seatSelf(): Promise<void>;
}

export function FixtureMixin<
  TBase extends MixinConstructor<Stuff & Containable>,
>(Base: TBase) {
  return class FixtureMixin extends Base implements Fixture {
    static _mixinName = 'FixtureMixin';

    /** The seat target path (a Warren or a singleton location). */
    static fieldMeta: FieldMeta = {
      seatIn: { persistent: true, authorable: true, authorPicker: 'Template' },
      placeLine: { persistent: true, authorable: true },
    };

    private _seatIn: string | null = null;
    /** See {@link Fixture.getPlaceLine}. */
    public placeLine: string | null = null;

    getPlaceLine(): string | null {
      return this.placeLine;
    }
    setPlaceLine(line: string | null): void {
      if (line !== null && (typeof line !== 'string' || line.trim() === '')) {
        throw new TypeError(`Fixture.placeLine is a sentence, or nothing; got ${JSON.stringify(line)}`);
      }
      this.placeLine = line;
    }

    getSeatIn(): string | null {
      return this._seatIn;
    }
    setSeatIn(ref: string): void {
      this._seatIn = ref;
    }

    /** Into its seat. */
    async onCreate(context?: unknown): Promise<void> {
      await super.onCreate(context);
      await this.seatSelf();
    }

    async seatSelf(): Promise<void> {
      const ref = this._seatIn;
      if (!ref) return;
      const self = this as unknown as Stuff & Containable;
      const { container, warren } = await ContainmentApi.resolveLanding(ref);
      // A Warren target: register so the fixture re-seats on host migration.
      if (warren) warren.registerFixture(self);
      ContainmentApi.move(self, container);
    }
  };
}

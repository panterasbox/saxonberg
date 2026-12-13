/**
 * GridPoweredMixin — ⭐⭐ **this thing works only while its premises' meter is
 * live.**
 *
 * A consuming device that draws grid power and does not care how the grid is
 * laid out: a residential lamp now, the cold-chain fridge later. It resolves
 * its premises' meter LAZILY on the first read — the covering parcel's power
 * band and feeder node (`ParcelApi.powerOf`) — and thereafter answers
 * `isPowered()` synchronously: the band is connected, the feeder node is
 * energized right now (`GridCatalogue.energizedAtSync`), and the utility has
 * not shed it — its line or its whole premises (`isShedSync`, D10). A cut upstream, a dead
 * source, or an off-grid premises all read as unpowered the same second.
 * ⭐ A premises on its own source (S11) — alone, or a backup carrying it
 * through a cut or a whole-premises shed — is powered while that source
 * makes anything and has not shed the line (`isOnOwnSupplySync`).
 *
 * ⚠⚠ **The meter is resolved on first READ, never at `onCreate`.** At boot,
 * a light's containment and the parcel registry's feeder citation are not both
 * settled when its `onCreate` runs, so resolving there cached `off-grid` /
 * `null` and the lamp stayed dark forever while `analyze grid` (which reads the
 * parcel FRESH) reported the same premises live. Found by the live browser
 * drive. Reads happen post-boot, when both are settled, so lazy is correct; the
 * authored feeder citation never changes at runtime, so caching it after the
 * first read is safe — only energization (the cut) is read live each call.
 *
 * ## ⚠ Composed only by things that DRAW
 *
 * On `ElectricLight` (and the later fridge), never on `Thing` / `LightSource` /
 * `Switchable` / `BurnerMixin` — any of those would claim the hearth, the
 * lantern and the glowcap draw from a wire. Composing this IS the claim "I run
 * off the grid", so nothing needs a guard to re-narrow the host set (the
 * base-class-narrowing house style).
 *
 * ## Where it lives
 *
 * `/system/energy/lib/` — a pack's own substrate, inherited and never instanced.
 * A third pack wanting grid-powered devices without depending on energy is the
 * signal to promote it (a review question, not a lint).
 *
 * See [docs/subsystems/energy.md].
 */

import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import type { MixinConstructor, FieldMeta } from '@saxonberg/server/mud/lib/mixin';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import type { PowerBand } from '@saxonberg/server/mud/lib/parcel/PowerBand';
import { PoweredMixin, type Powered } from '@saxonberg/server/mud/lib/supply/Powered';
import { Piecewise } from '@saxonberg/server/mud/lib/Trajectory';
import type GridCatalogue from '../idea/GridCatalogue';
import { GRID_CATALOGUE_PATH } from '../idea/GridCatalogue';

/** The mixin marker — a pack cannot add to the kernel `Mixins` registry. */
export const GRID_POWERED_MIXIN = 'GridPoweredMixin';

/** Watts a band draws, from the dial the pack seeds — a consumer's ceiling. */
function bandWatts(band: PowerBand): number {
  const key =
    band === 'industrial'
      ? AppSettingKeys.energyBandIndustrialW
      : band === 'commercial'
        ? AppSettingKeys.energyBandCommercialW
        : AppSettingKeys.energyBandDomesticW;
  try {
    const raw = Number(AppApi.setting(key));
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  } catch {
    return 0;
  }
}

/** Public shape provided by GridPoweredMixin (the kernel `Powered` shape + extras). */
export interface GridPowered extends Powered {
  /** Is this thing's premises' meter live right now, and is it not shed? */
  isPowered(): boolean;
  /** The band's ceiling in watts while powered, else 0 — the `analyze power` duck. */
  availablePowerW(): number;
  /** The feeder node metering this thing, or `null` (off-grid / no line). */
  powerNodeRef(): string | null;
  /** The declared band of the covering premises. */
  powerBandOf(): PowerBand;
  /** Authored: the rated draw, W. */
  getDrawW(): number;
  setDrawW(value: number): void;
  /**
   * @hook Does it want power now — would it be doing the work it draws for,
   * were the line live? A light and a pump answer their switch, a charger a
   * battery on it that is not full, a cold store `true` (its duty says how
   * hard). ⚠ Not `isRunning`: the kernel pump's `isRunning` answers whether
   * it IS running, supply included, and a posted draw must not fall when
   * the supply does (what is asked of a feeder is what it is short of).
   */
  wantsPower(): boolean;
  /**
   * @hook Is it plugged into the place it stands in — a load on that
   * premises' meter at all? A fixture always is; a charger only while it
   * rests in a place (not carried, bagged or on a shop's shelf).
   */
  isPluggedIn(): boolean;
  /** @hook How hard it is working while it runs, 0…1 (a thermostat's duty). */
  drawDuty(): number;
  /** The premises' posture ceiling, W (0 off the grid). */
  powerCeilingW(): number;
  /**
   * What it posts to its meter: what it would draw now were the line live —
   * `wantsPower() ? min(rated × duty, ceiling) : 0`. The load dispatch plans
   * over (*asked of it*).
   */
  postedDrawW(): number;
  /** What it draws right now: its posted draw while powered, else 0 (D4). */
  drawNowW(): number;
  /** The line it is on its meter — its template path (three lamps of one row are one line). */
  meterLineKey(): string;
  /** Tell the meter its draw may have changed (a switch, a move, a load). */
  postDraw(): void;
}

export function GridPoweredMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  return class GridPoweredMixin extends PoweredMixin(Base) implements GridPowered {
    static _mixinName: string = GRID_POWERED_MIXIN;
    static _mixinRefusal =
      'This is not something that draws grid power.';

    static fieldMeta: FieldMeta = {
      // The rated draw (power-utility D4) — authored on the row.
      drawW: { persistent: true, authorable: true },
    };

    /** Authored: the rated draw, W; `0` until a row states one. */
    public drawW = 0;

    /** Resolved lazily on first read; transient — re-resolved every boot. */
    private _resolved = false;
    private _powerBand: PowerBand = 'off-grid';
    private _powerNodeRef: string | null = null;
    /** The premises extent its meter is (`null` off the grid). */
    private _premises: string | null = null;
    /** Its premises' own power source (S11) — alone or a backup — or `null`. */
    private _ownSource: string | null = null;
    private _gridCatalogue: GridCatalogue | null = null;

    /**
     * Resolve the meter the first time it is asked for — NOT at onCreate
     * (too early; see the header). Sync: `resolveRoomPath` walks containment,
     * `ParcelApi.powerOf` reads the registry, both synchronous. Kicks the grid
     * compile fire-and-forget (post-boot, so no boot-time deadlock) so the
     * first `energizedAtSync` has a grid to read; the authored band/feeder are
     * cached, energization is not.
     */
    private ensureResolved(): void {
      if (this._resolved) return;
      this._resolved = true;
      let postSoon = false;
      try {
        const roomPath = this.resolveRoomPath();
        if (roomPath !== null) {
          const power = ParcelApi.powerOf(roomPath);
          this._powerBand = power.band;
          this._powerNodeRef = power.feeder !== '' ? power.feeder : null;
          this._premises = power.premises;
          this._ownSource = power.source;
          // ⭐ Resolved: its place has stood up around it — the meter is
          // told (D9's "its place standing up").
          postSoon = true;
        } else {
          // No premises under it NOW (between places — a room's reset
          // re-seating it): read off-grid, but do not latch it — the next
          // read, once it has landed, resolves the meter it stands under
          // (aether-devices drive: a dorm charger stuck dark after a reset).
          this._powerBand = 'off-grid';
          this._powerNodeRef = null;
          this._premises = null;
          this._ownSource = null;
          this._resolved = false;
        }
        // ⚠ `findByTemplatePath` answers undefined, not null, when nothing
        // stands: a world whose grid nobody had stood up (a live world with
        // no Terminus) read `undefined.isOnOwnSupplySync` and every look in a
        // metered room threw (eternal-city W6).
        // ⚠ Read by path, not `instanceof`: the catalogue's live instance is
        // the pack class as the pack loader stood it, which `instanceof` here
        // need not see (a world whose lights all read dark said so).
        const cat = this.findCatalogue();
        this._gridCatalogue = cat;
        if (cat !== null) void cat.ensureCompiled();
        else this.standUpCatalogue();
      } catch {
        // A premises we cannot resolve reads as off-grid — fail closed. Allow a
        // retry next read (the registry may simply not be ready yet).
        this._powerBand = 'off-grid';
        this._powerNodeRef = null;
        this._premises = null;
        this._ownSource = null;
        this._resolved = false;
        postSoon = false;
      }
      if (postSoon) this.postDraw();
    }

    public isPowered(): boolean {
      this.ensureResolved();
      if (this._powerBand === 'off-grid') return false;
      const cat = this.catalogue();
      if (cat === null) return false;
      // ⭐ S11: carried by its premises' own source — alone, or a backup.
      if (this._premises !== null && cat.isOnOwnSupplySync(this._premises)) {
        return (
          cat.ownSupplyLiveSync(this._premises) &&
          !cat.isShedSync(this._premises, this.meterLineKey())
        );
      }
      if (this._powerNodeRef === null) return false;
      if (!cat.energizedAtSync(this._powerNodeRef)) return false;
      // ⭐ The shed gate (D10): the utility switched this line — or the
      // whole premises — off for want of supply. Its own switch is
      // untouched; restored, it is whatever it was.
      return this._premises === null || !cat.isShedSync(this._premises, this.meterLineKey());
    }

    public availablePowerW(): number {
      return this.isPowered() ? bandWatts(this._powerBand) : 0;
    }

    public getDrawW(): number {
      return this.drawW;
    }

    public setDrawW(value: number): void {
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0) {
        throw new Error(
          `GridPowered.drawW: a rated draw is a number of watts, 0 or more (got ${String(value)})`,
        );
      }
      this.drawW = n;
      this.postDraw();
    }

    /** @hook A thing with no switch wants power whenever it is plugged in. */
    public wantsPower(): boolean {
      return true;
    }

    /** @hook Wired in where it stands: every grid appliance but the portable ones. */
    public isPluggedIn(): boolean {
      return true;
    }

    /** @hook Flat out while it runs. */
    public drawDuty(): number {
      return 1;
    }

    /**
     * The rated figure the duty scales — the row's `drawW`. A composer
     * whose draw is its posture (the intake pump, D6) answers the ceiling.
     */
    protected ratedDrawW(): number {
      return this.drawW;
    }

    public powerCeilingW(): number {
      this.ensureResolved();
      return this._powerBand === 'off-grid' ? 0 : bandWatts(this._powerBand);
    }

    public postedDrawW(): number {
      if (!this.wantsPower()) return 0;
      const duty = this.drawDuty();
      const d = Number.isFinite(duty) ? Math.min(1, Math.max(0, duty)) : 0;
      return Math.min(this.ratedDrawW() * d, this.powerCeilingW());
    }

    public drawNowW(): number {
      return this.isPowered() ? this.postedDrawW() : 0;
    }

    public meterLineKey(): string {
      const self = this as unknown as Stuff;
      return self.getTemplatePath() ?? self.stuffId;
    }

    /**
     * ⭐ Tell the meter this appliance's place should be re-read (D9). Only a
     * standing grid hears it — a fixture with no catalogue has no meter.
     */
    public postDraw(): void {
      const place = this.resolveRoomPath();
      if (place === null) return;
      const cat = this.catalogue();
      if (cat !== null) cat.postPlace(place);
    }

    /**
     * ⭐ The supply over `[fromS, toS]` as a 0/1 trajectory — the parcel
     * meter's `Powered` contract, so `ClimateControlMixin`'s envelope can
     * integrate a cut that happened mid-gap. Off-grid / no feeder → a
     * constant 0 (never powered); otherwise the catalogue's cut-complement
     * for this node.
     */
    public poweredTrajectory(fromS: number, toS: number): Piecewise {
      this.ensureResolved();
      const end = toS > fromS ? toS : fromS;
      const node = this._powerNodeRef;
      const cat = this.catalogue();
      const backed = this._ownSource !== null;
      if (this._powerBand === 'off-grid' || (node === null && !backed) || cat === null) {
        return new Piecewise([
          { fromS, toS: end, startValue: 0, target: 0, tau: 0 },
        ]);
      }
      // A premises with its own source is carried through a cut (S11): only its sheds darken it.
      return this._premises === null
        ? cat.poweredTrajectory(node ?? '', fromS, end)
        : cat.poweredTrajectory(node ?? '', fromS, end, this._premises, this.meterLineKey(), backed);
    }

    /**
     * ⭐ A composer that moves re-resolves its premises (aether-devices D6):
     * a charger is the first one sold and carried home, and a meter cached
     * at the shop would power it in the dorm for ever. Dropped here, read
     * again on the next `isPowered`.
     */
    public onMoved(from: (Stuff & Container) | null, to: (Stuff & Container) | null): void {
      const sup = (Base.prototype as {
        onMoved?: (f: (Stuff & Container) | null, t: (Stuff & Container) | null) => void;
      }).onMoved;
      if (typeof sup === 'function') sup.call(this, from, to);
      this._resolved = false;
      this._powerBand = 'off-grid';
      this._powerNodeRef = null;
      this._premises = null;
      this._ownSource = null;
      // ⭐ The place it left re-reads without it; the place it entered is
      // told as it resolves there (D9's "a move").
      const left = from !== null ? this.outermostPlacePath(from) : null;
      const cat = this.catalogue();
      if (left !== null && cat !== null) cat.postPlace(left);
      this.postDraw();
    }

    public powerNodeRef(): string | null {
      this.ensureResolved();
      return this._powerNodeRef;
    }

    public powerBandOf(): PowerBand {
      this.ensureResolved();
      return this._powerBand;
    }

    /**
     * The template path of the room the meter is resolved against — the
     * outermost container in the chain. A `Location` is a `Container` that is
     * not itself `Containable`, so walking out while the cursor is Containable
     * lands on the room (a light propped in a room, a light in a fixture in a
     * room, both).
     */
    private resolveRoomPath(): string | null {
      const self = this as unknown as Stuff;
      // ⭐ A host that is not Containable IS its own premises — a `ColdRoom`
      // Location is metered against itself, not an enclosing container. (A
      // light propped in a room walks out to the room below.)
      if (!MixinApi.isContainable(self)) {
        return self.getTemplatePath();
      }
      let cursor: Stuff = self;
      const seen = new Set<string>();
      while (MixinApi.isContainable(cursor)) {
        const next = cursor.getContainer() as Stuff | null;
        if (next === null || seen.has(next.stuffId)) break;
        seen.add(next.stuffId);
        cursor = next;
      }
      return cursor !== self ? cursor.getTemplatePath() : null;
    }

    // ---------- private helpers (folded in from module scope) ----------

    /**
     * ⭐ Load on use: the grid this appliance's meter cites is stood up by
     * the appliance that needs it, not only by a street's nightly settle
     * (eternal-city W6 — a live world's shop lights read dark for want of
     * a catalogue nobody had loaded). Once standing, the meter is told.
     */
    private standUpCatalogue(): void {
      // ⚠ Never inside the read that found it missing (#305): the first read
      // is usually the LIGHT WALK, which holds the world still, and standing
      // the catalogue up is a clone — a write. In a test world the walk
      // threw `WalkWriteError` and this lamp kept no catalogue: dark for
      // good. The hold is synchronous, so the next microtask is outside it.
      void Promise.resolve()
        .then(() => StuffApi.singleton(GRID_CATALOGUE_PATH))
        .then(async (stood) => {
          const cat = this.asCatalogue(stood as Stuff);
          if (cat === null) throw new Error(`'${GRID_CATALOGUE_PATH}' stood up as something other than the grid catalogue`);
          this._gridCatalogue = cat;
          await cat.ensureCompiled();
          this.postDraw();
        })
        .catch((err: unknown) => {
          console.error(`GridPowered: the grid catalogue would not stand up for ${this.resolveRoomPath() ?? '?'}:`, err);
        });
    }

    /**
     * The catalogue this meter reads: the one it resolved, else whatever
     * stands now — never latched dark (#305): a lamp whose own stand-up
     * failed, or lost the race to another lamp's, reads the grid once it
     * stands rather than staying dark until it is moved.
     */
    private catalogue(): GridCatalogue | null {
      if (this._gridCatalogue === null) this._gridCatalogue = this.findCatalogue();
      return this._gridCatalogue;
    }

    /**
     * The grid catalogue if it stands — a read never stands it up
     * ({@link standUpCatalogue} does). `null` when nothing stands there.
     */
    private findCatalogue(): GridCatalogue | null {
      return this.asCatalogue(StuffApi.findByTemplatePath(GRID_CATALOGUE_PATH));
    }

    /**
     * ⭐ The catalogue, narrowed by its PATH (its identity) — not
     * `instanceof`: the live instance is the pack class as the pack loader
     * stood it, which this module's import of the class need not be (a
     * world whose lights all read dark said so).
     */
    private asCatalogue(x: Stuff | null | undefined): GridCatalogue | null {
      return x != null && x.getTemplatePath() === GRID_CATALOGUE_PATH ? (x as GridCatalogue) : null;
    }

    /** The template path of the outermost place holding `s` (or `s` itself). */
    private outermostPlacePath(s: Stuff): string | null {
      let cursor: Stuff = s;
      const seen = new Set<string>();
      while (MixinApi.isContainable(cursor)) {
        const next = cursor.getContainer() as Stuff | null;
        if (next === null || seen.has(next.stuffId)) break;
        seen.add(next.stuffId);
        cursor = next;
      }
      return cursor.getTemplatePath() ?? null;
    }
  };
}

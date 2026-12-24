/**
 * SuppliedMixin — ⭐⭐ **it gives what its SUPPLY gives, and nothing from
 * nowhere** (water-supply D2; moved here out of `WaterFixture` by
 * sanitation N5 so a toilet's cistern draws the same way a tap does).
 *
 * A supplied thing resolves its premises (the place at the end of its
 * containment walk — `Location.premisesPath()`, a keyed holding room by its
 * persistence key), asks the parcel registry where that premises takes its
 * water (`ParcelApi.waterOf`), loads that supply on use, and reads it. A
 * premises that cites nothing reads `unplumbed`. An author marks a thing
 * that IS a source (a leat, a pond, a spring trough) `natural: true`; one
 * plumbed to a NAMED source keeps `suppliedBy`.
 *
 * ⚠ **Fail closed.** Before its supply resolves it reports nothing and
 * gives nothing; it never runs endlessly because a main was not loaded.
 * Every act that draws awaits {@link Supplied.ensureSupply} first.
 *
 * ⭐ **Pressure is head** (D4): the supply's water surface against this
 * outlet's own height — its room's zone elevation plus its storey. No head
 * and nothing comes; little head and a draw gives a trickle.
 *
 * ⭐⭐ **A room has water because a pipe brings it** (D10): a plumbed room
 * with no run in it yet stands its own up on the first read (`Plumbed`); a
 * natural source needs none, a thing on a NAMED source is its own pipe, a
 * public outlet on a street has its pipe under the street, and a store
 * standing in the same room feeds the outlet beside it.
 *
 * See [docs/subsystems/water-supply.md].
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import { ParcelApi } from '../../api/parcel';
import { ZoneApi } from '../../api/zone';
import { NavigationApi } from '../../api/navigation';
import { AppApi } from '../../api/app';
import { WorldClockApi } from '../../api/worldclock';
import { AppSettingKeys } from '../config/AppSettings';
import Location from '../place/Location';
import PipeRun from '../../platform/thing/PipeRun';
import Street from '../../platform/place/Street';
import WaterStore from '../../platform/thing/WaterStore';
import {
  SUPPLY_STATE_GLOSS,
  type SupplyReport,
  type SupplyState,
  type WaterSupply,
} from './SupplyState';

/** Numeric dial with a call-site fallback (the water pack's `dial` shape). */
function dial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    // @quiet no settings bag stands (a unit world): the seeded literal is the dial
    return fallback;
  }
}

/** A supply as a supplied thing holds it. */
export type ResolvedSupply = Stuff & WaterSupply;

/**
 * How the supply was last resolved. `pending` = never asked (sync reads
 * are silent and empty); `natural` = it is its own source; `unplumbed` =
 * its premises cites nothing (or `none`); `missing` = it cites a supply
 * that would not load; `supply` = resolved.
 */
type Resolution = 'pending' | 'natural' | 'unplumbed' | 'missing' | 'supply';

/** The public surface (water-supply D2–D10; sanitation N5). */
export interface Supplied {
  getSuppliedBy(): string;
  setSuppliedBy(value: string): void;
  isNatural(): boolean;
  setNatural(value: boolean): void;
  isContinuous(): boolean;
  setContinuous(value: boolean): void;
  /** The premises this stands on — the path the parcel registry is asked about. */
  resolvePremisesPath(): string | null;
  /** Resolve the supply and this outlet's head. Async; re-run each act that draws. */
  ensureSupply(): Promise<void>;
  /** The supply as last resolved — a SYNC read for hot paths; `null` = none. */
  currentSupply(): ResolvedSupply | null;
  /** The supply resolved last, whether or not a pipe reaches it here. */
  resolvedSupply(): ResolvedSupply | null;
  /** Head of water over this outlet, m, as last settled; `null` when unknown. */
  supplyHeadOverM(): number | null;
  /** The share of a full draw this outlet gets in a shortage, as last settled. */
  supplyShare(): number;
  /** The run in this thing's room, whatever its state, or `null`. */
  runOf(): PipeRun | null;
  /** The room's run when the resolved supply reaches this outlet through it; `null` otherwise. */
  pipeRunFor(): PipeRun | null;
  /** This outlet's elevation, m ASL. */
  outletElevationM(): Promise<number | null>;
  /** What a hose coupled here is fed with, or `null` when nothing flows under pressure. */
  pressureNow(): { headM: number; share: number; availableL: number } | null;
  /** Is the head so low a draw gives only a trickle? */
  runsWeak(): boolean;
  /** Why it gives nothing, or `null`. */
  supplyStateNow(): SupplyState | null;
  /** How much it can give right now, litres (after {@link ensureSupply}). */
  supplyAvailableL(): number;
  /** ⭐ Draw `litres` from the supply; returns what was given. */
  drawSupplyL(litres: number): number;
  /** `analyze water`: the supply's report, then what this outlet's height makes of it. */
  supplyReport(nowS: number): Promise<SupplyReport>;
}

export function SuppliedMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  return class SuppliedMixin extends Base implements Supplied {
    static _mixinName = 'SuppliedMixin';

    static fieldMeta: FieldMeta = {
      suppliedBy: { persistent: true, authorable: true, ref: 'identity:relation' },
      natural: { persistent: true, authorable: true },
      continuous: { persistent: true, authorable: true },
    };

    /**
     * ⭐⭐ A NAMED supply this is plumbed to — an identity path, or `''` to
     * read its premises' citation (the ordinary case). A named source wins
     * over the premises: a yard hydrant on a district main is the
     * district's, whatever the lot behind it declares.
     */
    public suppliedBy = '';

    /**
     * ⭐ This IS a source — a leat, a pond, a spring-fed trough — and runs
     * on its own water, endlessly. An author's declaration.
     */
    public natural = false;

    /**
     * ⭐ It draws its share whether anybody uses it or not — the fountain's
     * *calix* bore (D24). Counted in its supply's demand.
     */
    public continuous = false;

    /** Transient: how the water was last resolved, and against what. */
    private _supResolution: Resolution = 'pending';
    private _supSourcePath = '';
    private _supSupply: ResolvedSupply | null = null;
    /** Head of water over this outlet, m — `null` when either end is unknown. */
    private _supHeadM: number | null = null;
    /** The premises' declared land use — its rank in a shortage (D6). */
    private _supLandUse = '';
    /** The share of a full draw this outlet gets from its supply (D6). */
    private _supShare = 1;

    public getSuppliedBy(): string {
      return this.suppliedBy;
    }
    public setSuppliedBy(value: string): void {
      this.suppliedBy = typeof value === 'string' ? value.trim() : '';
      this._supResolution = 'pending';
    }

    public isNatural(): boolean {
      return this.natural;
    }
    public setNatural(value: boolean): void {
      this.natural = value === true;
      this._supResolution = 'pending';
    }

    public isContinuous(): boolean {
      return this.continuous;
    }
    public setContinuous(value: boolean): void {
      this.continuous = value === true;
    }

    // ---------- the premises, and the supply it cites ----------

    public resolvePremisesPath(): string | null {
      const room = this.roomOf();
      if (room === null) return null;
      return room instanceof Location ? room.premisesPath() : room.getTemplatePath();
    }

    /** The named source, else the premises' citation — sync, a trie read. `''` = nothing. */
    private citedSourcePath(): string {
      if (this.suppliedBy !== '') return this.suppliedBy;
      const premises = this.resolvePremisesPath();
      if (premises === null) return '';
      const water = ParcelApi.waterOf(premises);
      return water.source === 'none' ? '' : water.source;
    }

    public async ensureSupply(): Promise<void> {
      if (this.natural) {
        this._supResolution = 'natural';
        this._supSupply = null;
        this._supHeadM = null;
        return;
      }
      const path = this.citedSourcePath();
      if (path === '') {
        this._supResolution = 'unplumbed';
        this._supSourcePath = '';
        this._supSupply = null;
        this._supHeadM = null;
        return;
      }
      if (path !== this._supSourcePath || this._supSupply === null || this._supSupply.isDestroyed()) {
        this._supSourcePath = path;
        try {
          this._supSupply = await StuffApi.singleton<ResolvedSupply>(path);
        } catch {
          // @quiet a citation that will not load reads `missing`, said by the report
          this._supSupply = null;
        }
      }
      if (this._supSupply === null) {
        this._supResolution = 'missing';
        this._supHeadM = null;
        return;
      }
      if (this.needsRun(this._supSupply)) {
        if (this.runOf() === null) await this.standUpRun();
        if (this.soundRun() === null) {
          this._supResolution = 'unplumbed';
          this._supHeadM = null;
          return;
        }
      }
      this._supResolution = 'supply';
      this._supHeadM = await this.resolveHead(this._supSupply);
      // ⭐ Its rank in a shortage is its premises' land use (D6): the market
      // fountain before the brewery before the house.
      const premises = this.resolvePremisesPath();
      this._supLandUse = premises === null ? '' : ParcelApi.landUseOf(premises);
      this._supShare = await this._supSupply.shareFor(this.shortageRank()).catch(() => 1);
      await this.onSupplySettled();
    }

    /** @hook After the supply is settled — a tap brings its hoses current. Default: nothing. */
    protected async onSupplySettled(): Promise<void> {
      // nothing by default
    }

    /**
     * Its rank in a shortage (D6). A PUBLIC outlet is civic whatever the
     * ground under it is zoned: a continuous bore, or an outlet standing in a
     * street. Otherwise its premises' land use.
     */
    private shortageRank(): string {
      if (this.continuous || this.roomOf() instanceof Street) return 'civic';
      return this._supLandUse;
    }

    /** The room this stands in — the end of its containment walk. */
    private roomOf(): Stuff | null {
      const self = this as unknown as Stuff;
      let cursor: Stuff = self;
      const seen = new Set<string>();
      while (MixinApi.isContainable(cursor)) {
        const next = cursor.getContainer() as Stuff | null;
        if (next === null || seen.has(next.stuffId)) break;
        seen.add(next.stuffId);
        cursor = next;
      }
      return cursor === self ? null : cursor;
    }

    public runOf(): PipeRun | null {
      const room = this.roomOf();
      if (room === null) return null;
      // A run rides the room's `props:` (its contents) or hangs as a fixture;
      // either way it is the room's own, read locally — never a search.
      const here: Stuff[] = [
        ...(MixinApi.isContainer(room) ? (room.getContents() as Stuff[]) : []),
        ...(MixinApi.isAdornable(room) ? (room.getFixtures() as readonly Stuff[]) : []),
      ];
      for (const f of here) {
        if (f instanceof PipeRun && f.getRunKind() === 'room') return f;
      }
      return null;
    }

    public pipeRunFor(): PipeRun | null {
      const supply = this._supSupply;
      return supply !== null && this.needsRun(supply) ? this.runOf() : null;
    }

    /** Have this thing's room stand up the run its plumbing names (`Plumbed`). */
    private async standUpRun(): Promise<void> {
      const room = this.roomOf();
      if (room !== null && MixinApi.isPlumbed(room)) await room.plumbingRun();
    }

    /** The room's run when it carries water, after its frost is read. */
    private soundRun(): PipeRun | null {
      const run = this.runOf();
      if (run === null) return null;
      run.reconcileFrost(WorldClockApi.getNow().rawValue());
      return run.isSound() ? run : null;
    }

    /** Does this outlet need a pipe in its room to reach `supply`? */
    private needsRun(supply: ResolvedSupply): boolean {
      if (this.suppliedBy !== '') return false;
      const room = this.roomOf();
      if (room instanceof Street) return false;
      if (supply instanceof WaterStore && MixinApi.isContainable(supply) && supply.getContainer() === room) {
        return false;
      }
      return true;
    }

    public currentSupply(): ResolvedSupply | null {
      if (this._supResolution === 'pending') void this.ensureSupply().catch(() => {});
      return this._supResolution === 'supply' ? this._supSupply : null;
    }

    public resolvedSupply(): ResolvedSupply | null {
      return this._supSupply;
    }

    public supplyHeadOverM(): number | null {
      return this._supHeadM;
    }

    public supplyShare(): number {
      return this._supShare;
    }

    /**
     * ⭐ Head of water over this outlet, m: the supply's water surface minus
     * the outlet's own elevation. `null` when either end is unknown — which
     * reads as full head, never as none.
     */
    private async resolveHead(supply: ResolvedSupply): Promise<number | null> {
      const surface = await supply.supplyHeadM().catch(() => null);
      if (surface === null) return null;
      const outlet = await this.outletElevationM();
      if (outlet === null) return null;
      return surface - outlet;
    }

    /**
     * This outlet's elevation, m ASL: its room's zone elevation plus the
     * room's storey × the storey height (D4). A room in no structure, or on
     * the implicit storey, stands at its zone's elevation.
     */
    public async outletElevationM(): Promise<number | null> {
      const room = this.roomOf() ?? (this as unknown as Stuff);
      const ground = await ZoneApi.elevationFor(room).catch(() => null);
      if (ground === null) return null;
      return ground + this.storeyIndexOf(room) * dial(AppSettingKeys.constructionStoreyHeightM, 3);
    }

    /** How many storeys up the room stands: the depth of its storey in its structure's `on:` chain. */
    private storeyIndexOf(room: Stuff): number {
      const path = room.getTemplatePath();
      if (!path) return 0;
      const structure = NavigationApi.structureAtNow(path);
      if (structure === null) return 0;
      let storey = structure.storeyOf(path);
      let depth = 0;
      const seen = new Set<string>();
      while (storey?.on !== undefined && !seen.has(storey.key)) {
        seen.add(storey.key);
        depth++;
        storey = structure.storeyByKey(storey.on);
      }
      return depth;
    }

    public pressureNow(): { headM: number; share: number; availableL: number } | null {
      if (this.natural) return null;
      const supply = this.currentSupply();
      if (supply === null || this.supplyStateNow() !== null) return null;
      const head = this._supHeadM;
      if (head === null || !(head > 0)) return null;
      const share = this._supShare > 0 && this._supShare < 1 ? this._supShare : 1;
      return { headM: head, share, availableL: supply.availableL() };
    }

    public runsWeak(): boolean {
      if (this.currentSupply() === null) return false;
      // A rank given part of its demand in a shortage trickles (D6).
      if (this._supShare > 0 && this._supShare < 1) return true;
      const head = this._supHeadM;
      return head !== null && head > 0 && head < dial(AppSettingKeys.waterWeakHeadM, 3);
    }

    /**
     * @hook Why this gives nothing, or `null`. A natural source, and one not
     * yet resolved, say nothing. A tap's valve speaks first (its override).
     */
    public supplyStateNow(): SupplyState | null {
      if (this.natural) return null;
      const supply = this.currentSupply();
      if (this._supResolution === 'pending') return null;
      if (supply === null) return 'unplumbed';
      const state = supply.supplyStateNow();
      if (state !== null) return state;
      // ⭐ Its rank has gone dry in a shortage.
      if (this._supShare <= 0) return 'overdrawn';
      // ⭐ The water stands below this outlet.
      if (this._supHeadM !== null && this._supHeadM <= 0) return 'dry';
      return null;
    }

    public supplyAvailableL(): number {
      if (this.natural) return Infinity;
      const supply = this.currentSupply();
      if (supply === null || this.supplyStateNow() !== null) return 0;
      const available = supply.availableL();
      return this.runsWeak() ? Math.min(available, dial(AppSettingKeys.waterWeakDrawL, 2)) : available;
    }

    public drawSupplyL(litres: number): number {
      if (!(litres > 0)) return 0;
      if (this.natural) return litres;
      if (this.supplyStateNow() !== null) return 0;
      const given = this.currentSupply()?.drawL(Math.min(litres, this.supplyAvailableL())) ?? 0;
      // The draw flushed the pipe: fresh water stands in it now.
      if (given > 0) this.runOf()?.flush();
      return given;
    }

    /**
     * ⭐ `analyze water` reads the SUPPLY — the outlet has no working of its
     * own to show, and the whole lesson is that what you see here is
     * decided somewhere else — then what this outlet's height makes of it.
     */
    public async supplyReport(nowS: number): Promise<SupplyReport> {
      await this.ensureSupply();
      const label = (this as unknown as Stuff).getPresentation();
      if (this.natural) {
        return {
          label,
          state: null,
          lines: ['It draws on its own source, and nothing upstream decides whether it runs.'],
        };
      }
      const supply = this._supResolution === 'supply' ? this._supSupply : null;
      if (supply === null) {
        return {
          label,
          state: 'unplumbed',
          lines: [
            this._supResolution === 'missing'
              ? `It is plumbed to ${this._supSourcePath}, which cannot be found.`
              : `unplumbed — ${SUPPLY_STATE_GLOSS.unplumbed}.`,
          ],
        };
      }
      const report = await supply.supplyReport(nowS);
      const lines = [...report.lines];
      // ⭐ What a shortage leaves THIS outlet (D6).
      const rank = this.shortageRank();
      const rankWord =
        rank === 'civic' ? 'public outlets' : rank === 'commercial' || rank === 'industrial' ? 'the trades' : 'houses';
      if (this._supShare <= 0) {
        lines.push(`more is asked of it than it carries, and ${rankWord} go without — nothing reaches this outlet`);
      } else if (this._supShare < 1) {
        lines.push(
          `more is asked of it than it carries: ${rankWord} get ${Math.round(this._supShare * 100)}% of their share — it runs weak`,
        );
      }
      const head = this._supHeadM;
      if (head !== null) {
        lines.push(
          head <= 0
            ? `the water stands ${(-head).toFixed(1)} m below this outlet — nothing reaches it`
            : head < dial(AppSettingKeys.waterWeakHeadM, 3)
              ? `${head.toFixed(1)} m of head over this outlet — it runs weak`
              : `${head.toFixed(1)} m of head over this outlet`,
        );
      }
      return { label: report.label, state: this.supplyStateNow(), lines };
    }
  };
}

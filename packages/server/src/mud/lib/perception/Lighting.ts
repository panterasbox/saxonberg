/**
 * LightingMixin — ⭐⭐ **a place's fixed lights are a PROPERTY of the
 * place, not objects.**
 *
 * A place declares the lights it has (`lighting:` — how much light, what
 * color, what they draw, and the detail they answer to). Whether they burn
 * *right now* is derived, never stated: a room's lights burn while its
 * premises' supply reaches them and they are not shed; a street's while the
 * town runs its service after dusk (`PublicLightingMixin`, on `Street`). The
 * lamps themselves are **prose** — a dynamic detail you can `look at`, which
 * says whether they are burning. **Nothing is minted.**
 *
 * ## ⭐ The test that decides object-or-property: *is it the target of
 * a verb?*
 *
 * The realm has ruled on this twice, in opposite directions, and both
 * are right. The University Avenue **clock tower** is not an object —
 * *"fixed scenery whose only job is to show true time needs no
 * mechanism and no instanceable class; the detail seam is enough"*
 * (`time.md`). The **floor** IS an object, one per room, and the ground
 * build paid 0.76 ms a room for it with the measurement written down —
 * because `dig` has to bind it.
 *
 * Nobody binds a street lamp, and nobody binds a room's ceiling light
 * either (alpha-places W10, the owner: *"a light setting on the room
 * itself is just as good"*). Every act that matters — the supply, the
 * meter, the shed, the room being lit or dark — happens at PLACE
 * granularity. So a light is an **object** only where a verb binds it: a
 * lantern, a candle, a torch you carry, a hearth you feed. A room light
 * switch (darkness as a player's act) is deferred — nobody switches a room
 * light today, and when somebody does, the switch is the object, not the
 * bulbs.
 *
 * ⭐ It also gives the civic half its honest shape: **the town's fuel
 * bill is one figure in one place**, and a premises' lights are one line
 * on its meter — *the lights* — however many fittings the prose describes.
 *
 * ## ⚠ The escape hatch, and it is the shipped pattern
 *
 * Forestry ships **four representations of a tree** — a place, a
 * slot-plant, a record, a prop — chosen by what the fiction needs at
 * that spot. If a later build wants an individual lamp smashed, doused
 * or climbed, **that** lamp becomes a prop at **that** spot and every
 * other place keeps the property.
 *
 * ## Where it lives, and what an absent spec means
 *
 * Composed on `Location`, which every place a light is fitted to composes
 * — the street, the shop, the hall, the alley behind the grille. **No spec
 * (`null`, the ordinary case) means no fixed lights**, which is the honest
 * answer for a cave, a field or a mine heading: the mixin's reads all
 * answer "dark" and nothing is resolved. ⚠ It was once on `Location` as
 * *public* lighting and narrowed to `Street` (*"FIVE rows declare the
 * service"*); it came back as a place's OWN light, which the shops, halls
 * and offices of two packs declare.
 *
 * ## Where the supply comes from
 *
 * A place's own lights are electric and on its premises' meter: the kernel
 * cannot read the grid, so it asks the **power meter keeper** — the kernel
 * `MeterKeeper` protocol a pack implements (the energy pack's ledger),
 * found by the `ReadingCatalogue` and stood up when the lit place stands up
 * (load on use) — `lightsLiveAt(path)`, synchronously, because the light
 * walk is. No keeper installed → no supply → dark, which is true. The
 * keeper posts the lights' `drawW` on the premises' meter as one line.
 * ⚠ A place lit by something that is not a wire (a lounge's sconces, a
 * tavern's oil lamps) keeps those as objects: this spec is the WIRED light.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { MeterKeeper } from '../supply/MeterKeeper';
import { POWER_METER_KIND } from '../supply/MeterKeeper';
import type ReadingCatalogue from '../../platform/idea/catalogue/ReadingCatalogue';
import { StuffApi } from '../../api/stuff';
import { DiagnosticApi } from '../../api/diagnostics';
import { TemplatePaths } from '../paths';

/**
 * What a place says about its fixed lights — ONE shape for a street's
 * lamps and a room's.
 *
 * ⚠ Note what is NOT here: whether they are lit. That is derived — from the
 * supply (a room) or from the hour and the town's service (a street) — and a
 * place that could declare itself lit would be the authored-effect problem
 * again.
 */
export interface LightingSpec {
  /** Lumens the lights put into the place while they burn. */
  flux: number;
  /** Color temperature of that light, K. Optional. */
  colorTemperature?: number;
  /** The detail id the lights answer to — what `look at lamps` binds. */
  detail: string;
  /**
   * ⭐ A STREET's place in the order the town lights them, lowest first —
   * read only where the town runs the service (`PublicLightingMixin`). **The
   * preference is recorded in ADVANCE**, which is what makes going short a
   * matter of arithmetic rather than a judgement about anybody at the moment
   * of refusal — the watershed's rule for a quota, applied to a service. A
   * premises' lights have no place in the town's order and state none.
   */
  seniority?: number;
  /**
   * ⭐ Watts the lights draw while they burn — a LOAD on a grid
   * (power-utility S14): a room's on its premises' meter as the line *the
   * lights*; a street's posted at dusk in the `streets` class. Absent on an
   * oil-lit street (the grid ignores it).
   */
  drawW?: number;
}

/** Public shape added by LightingMixin. */
export interface Lighting {
  /** The place's fixed lights, or `null` — none. */
  getLighting(): LightingSpec | null;
  /** Set the place's fixed lights; a spec that cannot light anything throws. */
  setLighting(spec: LightingSpec | null): void;
  /** @hook Are the lights burning right now? */
  isLitNow(): boolean;
  /** The flux the lights contribute right now (0 when dark). */
  lightingFlux(): number;
  /** @hook The live sentence the lights' detail appends. */
  lightingStateLine(): string;
  /** @hook Resolve, once at `onCreate`, what the lights' liveness is read off. */
  resolveLightingSupply(): Promise<void>;
}

export function LightingMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  return class LightingMixin extends Base implements Lighting {
    static _mixinName: string = 'LightingMixin';

    static fieldMeta: FieldMeta = {
      // ⭐ Merged key by key down `extends:` — a kind states one fitting's
      // worth (flux, draw, the detail), and a room with more states only its
      // own flux and draw.
      lighting: { persistent: true, authorable: true, inherit: 'by-key' },
    };

    /** The place's fixed lights, or `null` — the ordinary case. */
    public lighting: LightingSpec | null = null;

    /**
     * The power meter keeper, resolved ONCE at `onCreate` for a place that
     * declares lights (the lookup is async; the light walk is not).
     * Transient: re-resolved every boot. `null` = no keeper installed.
     */
    private _lightingKeeper: (Stuff & MeterKeeper) | null = null;

    public getLighting(): LightingSpec | null {
      return this.lighting;
    }

    /**
     * Set the place's fixed lights (the row's `lighting:` lands here). ⚠ A
     * spec that cannot light anything honestly is refused loudly: a flux or
     * a draw that is not a number of 0 or more, or no detail to answer to.
     */
    public setLighting(spec: LightingSpec | null): void {
      if (spec === null) {
        this.lighting = null;
        return;
      }
      const where = (this as unknown as Stuff).getTemplatePath() ?? 'a place';
      const counts = (n: unknown): boolean =>
        typeof n === 'number' && Number.isFinite(n) && n >= 0;
      if (!counts(spec.flux)) {
        throw new Error(`${where}: lighting.flux is lumens, a number of 0 or more (got ${String(spec.flux)})`);
      }
      if (spec.drawW !== undefined && !counts(spec.drawW)) {
        throw new Error(`${where}: lighting.drawW is watts, a number of 0 or more (got ${String(spec.drawW)})`);
      }
      if (typeof spec.detail !== 'string' || spec.detail === '') {
        throw new Error(`${where}: lighting.detail names the detail the lights answer to`);
      }
      this.lighting = { ...spec };
    }

    public async onCreate(): Promise<void> {
      await super.onCreate();
      if (this.lighting === null) return;
      await this.resolveLightingSupply();
      // ⭐ One read as the place stands up, so the keeper books the lights'
      // draw and stands its grid before anybody looks (an appliance's "its
      // place standing up"); the answer itself is read live on every look.
      this.isLitNow();
    }

    /**
     * @hook Resolve, once, what the lights' liveness is read off. A place's
     * own lights: the power meter keeper. A street overrides it with its
     * town's service.
     */
    public async resolveLightingSupply(): Promise<void> {
      try {
        const catalogue = await StuffApi.singleton<ReadingCatalogue>(
          TemplatePaths.readingCatalogue,
        );
        this._lightingKeeper = await catalogue.meterKeeper(POWER_METER_KIND);
      } catch (err) {
        // A roster that cannot be read keeps no meter: the lights read dark,
        // which `look` then says — and the place's author is told why.
        this._lightingKeeper = null;
        const where = (this as unknown as Stuff).getTemplatePath() ?? '/';
        void DiagnosticApi.record({
          path: where,
          channel: 'content-error',
          severity: 'error',
          message: `the lights read dark: the reading roster could not be read: ${err instanceof Error ? err.message : String(err)}`,
        }).catch((failed: unknown) => console.warn('Lighting: the dark lights were not recorded:', failed));
      }
    }

    /**
     * @hook ⭐ A place's own lights burn while its premises' supply reaches
     * them and they are not shed — by day and by night, as a lit room does.
     * No keeper (no pack keeps power meters) → no supply → dark.
     */
    public isLitNow(): boolean {
      if (this.lighting === null) return false;
      const keeper = this._lightingKeeper;
      const path = (this as unknown as Stuff).getTemplatePath();
      if (keeper === null || path === null) return false;
      return keeper.lightsLiveAt(path);
    }

    public lightingFlux(): number {
      return this.isLitNow() ? (this.lighting?.flux ?? 0) : 0;
    }

    /**
     * @hook Two true sentences about a place's own lights: on, or dark
     * because no power reaches them (a lapsed or shed supply, not a broken
     * lamp).
     */
    public lightingStateLine(): string {
      return this.isLitNow()
        ? 'The lights are on.'
        : 'The lights are dark — no power reaches them.';
    }

    /**
     * ⭐ The lights, in prose: the row's own words for its fittings (the
     * detail the spec names) with the live sentence after them.
     *
     * ⚠⚠ `'vision'`, not `undefined`. `getDetailFor(viewer, id)` — which is
     * what `look <detail>` actually calls — passes `sense = 'vision'` by
     * default, so a guard written as `senseOrParent !== undefined` returns
     * the static text every single time and the live line NEVER RENDERS
     * (found by the street lamps' drive; `Crossing.getDetail` carried the
     * same guard).
     */
    public getDetail(
      id: string,
      senseOrParent?: unknown,
      parent?: unknown,
    ): string | null {
      const base = (
        Base.prototype as {
          getDetail?: (
            i: string,
            s?: unknown,
            p?: unknown,
          ) => string | null;
        }
      ).getDetail?.call(this, id, senseOrParent, parent) ?? null;
      const spec = this.lighting;
      const visual =
        senseOrParent === undefined || senseOrParent === 'vision';
      if (!spec || id !== spec.detail || !visual) return base;
      const live = this.lightingStateLine();
      return base ? `${base} ${live}` : live;
    }
  };
}

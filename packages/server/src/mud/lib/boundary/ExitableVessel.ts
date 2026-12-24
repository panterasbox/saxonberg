/**
 * ExitableVessel — an enterable, portable-by-shape container.
 *
 * Composition:
 *   `ExitableMixin(AdornableMixin(AtmosphericMixin(Vessel)))`.
 * `Vessel` already carries the describable-physical baseline
 * (`Visible`/`Perceptible`/`Tangible`) + Container + Containable, so nothing
 * is re-added here beyond the enterable-container machinery.
 *
 * ⭐⭐ **`Atmospheric` is HERE, and this is the class that earns it: a
 * thing you can go inside is a place with air.** It composed on `Vessel`
 * until the base-class narrowing build, where it gave a backpack, a till,
 * a jar, a rack, a footlocker, a handcart, a bank counter and a barge
 * each their own weather — thirty-seven rows over fifteen composers,
 * **none of which authored a single atmospheric field.** Nobody's
 * `context.location` is ever a plain `Vessel` (a rider occupies a slot
 * and stands in the room), so the four sense reads that key off
 * `isAtmospheric(context.location)` — `feel`, `smell`, `listen`,
 * `trace atmosphere` — were only ever reached inside something enterable
 * anyway. Moving it changes what the world CLAIMS, not what it does.
 *
 * The result is a container-object that is both Containable (so it can live
 * inside a Location or another ExitableVessel) and Container + Exitable
 * (so players can enter it and look/act inside it). ⭐ Its door is its own
 * `Sealable` — a coach authors `open: false` and no `door:` — read by
 * `openExteriorOpenings`; the synthesized `out`/`in` carry no boundary
 * (boundary build D11: `DoorBearingMixin` retired, no row ever authored a
 * vessel door).
 *
 * Containment constraint (enforced by `ContainmentApi.move`): an
 * ExitableVessel may only live inside another Exitable. This is the
 * "carry a chest with someone in it" exploit-closer — vessels cannot land
 * in an Avatar's inventory, even empty.
 *
 * Exit semantics: the explicit exit map is always consultable. In
 * addition the vessel holds its own `out` and `in` pair — ⭐ CLONES of
 * `/platform/idea/exits/vessel-out` and `…/vessel-in`, minted once at
 * `onCreate` and REBOUND whenever the vessel's environment changes. `getExit('out')` and `getEntryExit()` (used by `go
 * <vessel-keyword>`) return them, rebinding first if they are stale.
 *
 * ⭐ They used to be `new Exit(...)` built on demand, which is why they
 * could not say anything an author had written: there was no row. Now
 * the prose is content, with the vessel's name interpolated per site.
 *
 * **`Adornable` is declared here, not on the `Vessel` base** — a vessel
 * can carry fixtures. (It was added for the retired door anchors; whether
 * a vessel still needs it is a cleanup finding, boundary-slate § 6.)
 */

import { Vessel } from '../stuff/Vessel';
import { AtmosphericMixin } from '../biome/Atmospheric';
import { ExitableMixin, type ObviousNeighbour, type ObviousNeighbourOptions } from './Exitable';
import { AdornableMixin } from './Adornable';
import Exit from './Exit';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from '../spatial/Container';
import { StuffApi } from '../../api/stuff';
import { PerceptionApi } from '../../api/perception';
import { MixinApi } from '../../api/mixin';
import { TemplatePaths } from '../paths';
import { Quantity } from '../quantity';
import { QuantityMarshaller } from '../../platform/idea/persistence/QuantityMarshaller';
import type { EnclosureDefaults, RoofSpec } from '../spatial/Enclosed';
import type { FieldMeta } from '../mixin';

/**
 * ⭐ It overrides `onCreate` for ONE reason: a vessel's `in`
 * and `out` exits are CLONES OF ROWS now, and a clone is async. They are
 * minted once, here, and then REBOUND as the vessel moves — because a
 * vessel is a room that goes places, so the same two exits join a
 * different pair of rooms at every stop. That is the whole reason
 * `Exit.rebind` exists.
 *
 * ⚠ Consequence: `StuffApi.createSync(() => new SomeVessel())` now
 * throws. No production site does it (`lint:create-sites` names one if
 * it ever appears).
 */
/**
 * How thick a vessel's wall is, in metres. A box, a barrel, a carriage:
 * all of them are millimetres of stuff, not the third of a metre a
 * BUILDING defaults to — and the envelope's conduction is linear in
 * this, so handing a coach a wall like a wall would make it a thermos.
 */
const VESSEL_WALL_M = 0.01;

/**
 * The four sentences a vessel's two ways say (see
 * {@link ExitableVessel.exitWords}): for each way, what the room being LEFT
 * reads (`messageOut`) and what the room being ENTERED reads (`messageIn`).
 * `{{ mover }}` is the one who moves.
 */
export interface VesselExitWords {
  /** The way `out`, into the vessel's environment. */
  out: { messageOut: string; messageIn: string };
  /** The way `in`, from the environment into the vessel. */
  in: { messageOut: string; messageIn: string };
}

/**
 * A vessel ROW's own words for its two ways (`doorWords:`), any of the four
 * sentences — what it states wins over the derived ones (alpha-places W9).
 */
export interface VesselDoorWords {
  out?: { messageOut?: string; messageIn?: string };
  in?: { messageOut?: string; messageIn?: string };
}

// `Atmospheric` innermost of the additions: `Adornable` and `Exitable`
// read nothing off it, and `openExteriorOpenings` needs `isExitable` to
// be true of the COMPOSED class, which it is at any order.
// mixin-order: diverges -- a subclass cannot reorder its base: Vessel already
// composes Container, so this stack's Slotted outside Container
// (captureSlice, cleanupOnDestruct) stands until the base takes the mixin
// itself.
const ExitableVesselBase = ExitableMixin(AdornableMixin(AtmosphericMixin(Vessel)));

export default class ExitableVessel extends ExitableVesselBase {
  /**
   * ⭐⭐ **How much air is in here, or `null` for a vessel that states
   * no interior.** Authored, in m³, because a vessel has no geometry to
   * derive one from: a `Location` gets its volume from its zone's cell
   * size and a coach gets it from whoever built the coach.
   *
   * ⚠ Not `interiorCapacity` — that name is already `Bulkable`'s liquid
   * capacity, and a barge authors `interiorCapacity: 12000`. A **tank**
   * is how much fluid you can pour in; a **cabin** is how much air is in
   * it. Two different questions about the same object, and conflating
   * them would give a tanker barge a five-thousand-cubic-metre cabin.
   *
   * ⭐ **Unset is how a row DECLINES an interior**, and declining is
   * honest rather than silent: the mixin stays, so `feel`, `smell`,
   * `listen` and `trace atmosphere` all still answer inside — with the
   * outside's air, walked up the chain, weather included. What is absent
   * is an envelope of its own: no `derived: volume` line, no cause
   * sentence. An open boat is not a cabin, and it says so by saying
   * nothing.
   */
  private _interiorVolume: Quantity<'m³'> | null = null;

  static fieldMeta: FieldMeta = {
    interiorVolume: {
      persistent: true,
      marshaller: QuantityMarshaller.pathFor('m³'),
      authorable: true,
    },
    doorWords: { persistent: true, authorable: true },
  };

  /**
   * ⭐ The row's own words for its two ways (alpha-places W9) — the WAY tier
   * of a movement line, stated on the vessel because its doorway is minted
   * and rebound, never authored: *Sasha steps into the TPA booth.* `null`
   * for a vessel that says what every vessel says (*Sasha enters the coach.*).
   */
  protected doorWords: VesselDoorWords | null = null;

  public getDoorWords(): VesselDoorWords | null { return this.doorWords; }
  public setDoorWords(value: VesselDoorWords | null): void {
    if (value != null) {
      const bad = (why: string): never => {
        throw new TypeError(`ExitableVessel.doorWords: ${why}, got ${JSON.stringify(value)}`);
      };
      if (typeof value !== 'object' || Array.isArray(value)) bad('must be { out?, in? }');
      for (const [side, words] of Object.entries(value)) {
        if (side !== 'out' && side !== 'in') bad(`'${side}' is not a side (out · in)`);
        if (words === null || typeof words !== 'object' || Array.isArray(words)) bad(`'${side}' must be { messageOut?, messageIn? }`);
        for (const [key, line] of Object.entries(words as Record<string, unknown>)) {
          if (key !== 'messageOut' && key !== 'messageIn') bad(`'${side}.${key}' is not messageOut or messageIn`);
          if (typeof line !== 'string') bad(`'${side}.${key}' must be a string`);
        }
      }
    }
    this.doorWords = value != null ? { ...value } : null;
    this.restateExits();
  }

  /**
   * The accessor pair owns the invariant (the project rule); the
   * setter method delegates here so the applier's Phase-1
   * `set<Field>` dispatch and in-process callers share one check.
   */
  protected get interiorVolume(): Quantity<'m³'> | null {
    return this._interiorVolume;
  }
  protected set interiorVolume(value: Quantity<'m³'> | null) {
    if (value === null) {
      this._interiorVolume = null;
      return;
    }
    const m3 = value.rawValue();
    if (!Number.isFinite(m3) || m3 <= 0) {
      throw new RangeError(
        `ExitableVessel.interiorVolume must be a finite volume greater ` +
          `than zero, got ${m3}`,
      );
    }
    this._interiorVolume = value;
  }

  public getInteriorVolume(): Quantity<'m³'> | null {
    return this._interiorVolume;
  }

  /**
   * ⭐ Is this vessel what its occupant SEES, in place of the place past it?
   * A vessel that states an interior of its own is a cabin — the TPA booth, a
   * coach, the diving bell — whose walls stand between you and the street
   * (alpha-places drive run 3). An open boat states none, and in it you see
   * the water you are on.
   */
  public enclosesView(): boolean {
    return this._interiorVolume !== null;
  }

  public setInteriorVolume(value: Quantity<'m³'> | null): void {
    this.interiorVolume = value;
  }

  /**
   * The authored interior IS this scope's volume. `Atmospheric` returns
   * `null` by default and only the two coordinate `Location`s override
   * it with derived geometry; a vessel has none, so the row is the
   * answer.
   */
  public override getVolume(): Quantity<'m³'> | null {
    return this._interiorVolume;
  }

  /**
   * ⭐⭐ **A vessel IS matter, so it needs no `fabric:` at all** — its
   * envelope is made of whatever it is made of, and the thickness is
   * the wall of a box rather than the wall of a building.
   *
   * ⚠ This lived on `Vessel`, where it was orphaned the moment
   * `AtmosphericMixin` left (there was no `super` to call and no
   * interface to implement), so it moved with the mixin.
   */
  public override enclosureDefaults(): EnclosureDefaults | 'none' {
    // An open boat has no walls of its own to speak of.
    if (this._interiorVolume === null) return 'none';
    const material = this.getMaterial();
    const path = material?.getTemplatePath() ?? null;
    if (path === null) return super.enclosureDefaults();
    return { materialPath: path, thicknessM: VESSEL_WALL_M };
  }

  /**
   * ⭐ A vessel is never UNDECLARED: one that states an interior is roofed
   * by its own material, all round, and one that states none is open.
   */
  public override roofDefaults(): RoofSpec | null {
    if (this._interiorVolume === null) return 'none';
    const path = this.getMaterial()?.getTemplatePath() ?? null;
    if (path === null) return {};
    return { material: path, thicknessM: VESSEL_WALL_M };
  }

  /**
   * ⭐⭐ **A vessel's roof is its DECLARATION, not the sky above it.**
   *
   * The base asks three questions and the third — *am I open to the
   * sky?* — walks outward to the nearest atmospheric ancestor with a
   * biome. For a room that is exactly right. For a coach parked in a
   * street it is exactly wrong: the coach inherits the street's
   * sky-exposed biome, so the shipped predicate answers `false` and the
   * envelope **never runs, even with a volume authored**. A carriage
   * under the open sky still has a roof.
   *
   * So the sky walk is dropped here: a vessel that states an interior is
   * roofed by declaration, and one that states none declines an
   * envelope. The `_temperature` exception is kept — a row that authors
   * its own air still wins outright, as it does everywhere.
   */
  public override envelopeApplies(): boolean {
    // ⚠⚠ `this._temperature`, the FIELD — never `getOwnTemperatureK()`,
    // which falls through to `envelopeTemperatureLast()`, which asks
    // `envelopeApplies()`. That ring blows the stack on the first read;
    // it is the same ring `envelopeTemperatureLast`'s own docstring
    // warns about, arriving from a new direction. The base reads the
    // field for this reason and so does this override.
    return this.getVolume() !== null && this._temperature === null;
  }

  /**
   * ⭐⭐ **For a vessel the SEAL is the door.**
   *
   * The base counts obvious exits onto the sky whose door (if any)
   * stands open. A vessel synthesizes one `out` exit and carries its
   * door on the mixin — but a coach authors `open: false` on
   * `SealableMixin` and **no `door:` at all**, so the base finds a
   * doorless exit onto a street and reads a shut carriage as standing
   * wide open. Whatever else is true of a shut box, it is not ventilated.
   *
   * Shut ⇒ zero. Open ⇒ the base's count, which is the honest one: an
   * open coach in a street really does have a hole onto the weather, and
   * its envelope should collapse toward the street exactly as a shop's
   * does when the door is propped.
   */
  public override openExteriorOpenings(): number {
    const self = this as unknown as Stuff;
    if (MixinApi.isSealable(self) && !self.isOpen()) return 0;
    return super.openExteriorOpenings();
  }

  /**
   * The vessel's own two exits — clones of
   * `/platform/idea/exits/vessel-out` and `…/vessel-in`, minted once at
   * `onCreate` and rebound whenever the vessel moves or its door
   * changes. `null` only before `onCreate` has run.
   */
  private outCache: Exit | null = null;
  private outCacheEnvId: string | null = null;
  private entryCache: Exit | null = null;
  private entryCacheEnvId: string | null = null;

  /**
   * Mint the pair from their rows, and bind them if the vessel is
   * already somewhere.
   */
  public override async onCreate(context?: unknown): Promise<void> {
    await super.onCreate(context);
    this.outCache = await StuffApi.clone<Exit>(TemplatePaths.vesselOutExit);
    this.entryCache = await StuffApi.clone<Exit>(TemplatePaths.vesselInExit);
    this.rebindVesselExits(this.getContainer());
  }

  /**
   * Point the held pair at `env`, or leave them unbound when the vessel
   * is nowhere. Sync — `onMoved` is, and that is the whole reason the
   * exits are pre-minted rather than cloned on demand.
   *
   * The per-site prose keeps the vessel's NAME in it (the row carries a
   * generic fallback for a vessel with no presentation), and `bind` is
   * delta-aware so everything else the row authored survives.
   */
  private rebindVesselExits(env: (Stuff & Container) | null): void {
    const out = this.outCache;
    const entry = this.entryCache;
    if (!out || !entry) return;
    if (!env) {
      this.outCacheEnvId = null;
      this.entryCacheEnvId = null;
      return;
    }
    const words = this.exitWords();
    const outOpts = {
      direction: 'out',
      source: this as unknown as Stuff & Container,
      destination: env,
      // ⭐ Held, never looked up by row: a vessel is one of however many its
      // row has made (the river drive's three canoes on a shingle, and
      // `go canoe` crashed "expected singleton, found 3").
      keepLiveDestination: true,
      messageOut: words.out.messageOut,
      messageIn: words.out.messageIn,
    };
    const entryOpts = {
      direction: 'in',
      source: env,
      destination: this as unknown as Stuff & Container,
      keepLiveDestination: true,
      media: this.entryMediaIn(env),
      messageOut: words.in.messageOut,
      messageIn: words.in.messageIn,
    };
    if (out.isBound()) out.rebind(outOpts);
    else out.bind(outOpts);
    if (entry.isBound()) entry.rebind(entryOpts);
    else entry.bind(entryOpts);
    this.outCacheEnvId = env.stuffId;
    this.entryCacheEnvId = env.stuffId;
  }

  /**
   * @hook The four sentences the vessel's two ways say, read at every
   * rebind: the row's own {@link doorWords} where it states them, else the
   * derived sentence, which keeps the vessel's NAME (a coach, a boat, a
   * bell). A vessel whose words turn on its state (a booth's console that
   * chimes for an arrival) overrides it, and calls {@link restateExits}
   * when its answer has changed.
   */
  protected exitWords(): VesselExitWords {
    const vesselName = (this as unknown as Stuff).getPresentation();
    const row = this.doorWords ?? {};
    return {
      out: {
        messageOut: row.out?.messageOut ?? `{{ mover }} leaves the <thing>${vesselName}</thing>.`,
        messageIn: row.out?.messageIn ?? `{{ mover }} emerges from the <thing>${vesselName}</thing>.`,
      },
      in: {
        messageOut: row.in?.messageOut ?? `{{ mover }} enters the <thing>${vesselName}</thing>.`,
        messageIn: row.in?.messageIn ?? `{{ mover }} enters from outside.`,
      },
    };
  }

  /**
   * Re-say the two ways now — {@link exitWords} has changed its answer.
   * A no-op while the vessel is nowhere (they are said again when it
   * lands).
   */
  protected restateExits(): void {
    this.rebindVesselExits(this.getContainer());
  }

  /**
   * The media the way in admits from `env` — who can get aboard from where
   * she lies. Re-asked at every rebind, because it follows where she is.
   * @hook A boat lying in water is climbed into from the water (river C21).
   *   Default: `[]`, walk-only — a cart is climbed into from the ground.
   */
  public entryMediaIn(env: Stuff & Container): string[] {
    void env;
    return [];
  }

  public override getExit(direction: string): Exit | undefined {
    const explicit = this.getExits().get(direction);
    if (explicit) return explicit;

    if (direction === 'out') return this.getOrSynthesizeOutExit();

    return super.getExit(direction);
  }

  /**
   * ⭐ **For a vessel the SEAL is the door** — for the walks too (boundary
   * build). Its synthesized `out` carries no boundary (no row ever authored
   * a vessel door), so a SHUT vessel drops that way from its neighbours:
   * light, sound and smell do not come in through a shut coach or a shut
   * wardrobe, exactly as `openExteriorOpenings` already keeps its air in.
   * The way is still there to `go` (the traverse reads the exit itself).
   */
  public override getObviousNeighbours(
    opts?: ObviousNeighbourOptions,
  ): ObviousNeighbour[] {
    const all = super.getObviousNeighbours(opts);
    const self = this as unknown as Stuff;
    if (!MixinApi.isSealable(self) || self.isOpen()) return all;
    if (opts?.channel && this.passesShut(opts.channel)) return all;
    const out = this.outCache;
    return all.filter((n) => n.exit !== out);
  }

  /**
   * @hook Does `channel` pass this vessel while it is shut? No, here: a shut
   * coach or wardrobe keeps its light, sound and air in. A stall answers
   * light and smell (its partitions stop short of the ceiling), and keeps
   * its sound to itself (sanitation W10).
   */
  public passesShut(_channel: 'light' | 'sound' | 'smell'): boolean {
    return false;
  }

  public override getObviousExits(): Exit[] {
    const base = super.getObviousExits();
    const out = this.getOrSynthesizeOutExit();
    if (out && !out.isHidden()) base.push(out);
    return base;
  }

  public override obviousExitsFor(viewer: Stuff): Exit[] {
    const base = super.obviousExitsFor(viewer);
    const out = this.getOrSynthesizeOutExit();
    // The synthesized `out` rides the same viewer-aware gate as the
    // explicit exits (an un-concealed `out` always perceives-true).
    if (out && PerceptionApi.perceives(viewer, out)) base.push(out);
    return base;
  }

  /**
   * Invalidate the synthesized exit caches. Fires once per
   * `ContainmentApi.move` transition.
   */
  public onMoved(
    _from: (Stuff & Container) | null,
    to: (Stuff & Container) | null
  ): void {
    // ⚠ A place that GOES PLACES has a new address. The weather-locality
    // memo resolves once, which is right for a room and wrong for a
    // coach: without this, a carriage that leaves one locality keeps
    // reporting the weather of the one it correctly resolved at a stop
    // it is no longer at, and nothing ever looks again.
    this.resetWeatherLocality();
    this.resetClimateSite();
    this.invalidateSynthesizedExits();
  }

  /**
   * Synthesize the entry exit from the vessel's current environment into
   * this vessel. Returns `undefined` when the vessel has no environment
   * (i.e. it isn't placed anywhere). Used by `go <vessel-keyword>` so the
   * command controller doesn't need to hand-build an `Exit`.
   */
  public getEntryExit(): Exit | undefined {
    const env = this.getContainer();
    if (!env) return undefined;
    if (this.entryCacheEnvId !== env.stuffId) this.rebindVesselExits(env);
    return this.entryCache ?? undefined;
  }

  /**
   * ⭐ The way in for `mover`, when they name this vessel (`go stall`): the
   * VESSEL decides which door they are shown to (sanitation W8, D92), so
   * the controller never chooses among vessels. A plain vessel answers its
   * own entry; a one-person enclosure answers a free one of its kind
   * standing beside it when it is taken (`Booth`).
   *
   * @hook Override to send a mover to another door; the default is this
   * vessel's own entry exit ({@link getEntryExit}).
   */
  public entryFor(_mover: Stuff): Exit | undefined {
    return this.getEntryExit();
  }

  private getOrSynthesizeOutExit(): Exit | undefined {
    const env = this.getContainer();
    if (!env) return undefined;
    if (this.outCacheEnvId !== env.stuffId) this.rebindVesselExits(env);
    return this.outCache ?? undefined;
  }

  /**
   * Mark the pair stale. ⚠ The EXITS are kept — they are this vessel's,
   * minted once; only the binding is dropped, and the next access rebinds
   * them against the current environment.
   */
  private invalidateSynthesizedExits(): void {
    this.outCacheEnvId = null;
    this.entryCacheEnvId = null;
  }
}

/**
 * LocationZoneMixin — the half of a spatial zone that HOLDS ROOMS.
 *
 * Until the maritime build this surface lived on `SpatialZone` itself,
 * which made "a region in space" and "a set of member Locations" one
 * claim. They are two. A grid of rooms (`CartesianZone`) and a cluster of
 * spheres (`SphericalZone`) hold Locations; an `Expanse` — a sea, a
 * desert, a void — is a region in space whose points of interest are
 * Ideas, and nothing is ever inside its frame. Composing this mixin is
 * what says *Locations live here*; a frame that does not compose it
 * inherits nothing to guard against.
 *
 * ⭐⭐ **A zone is staged like anything else** (the owner, 2026-12-31): its
 * row may say `props:` and `cast:`, by the `StagedMixin` this one is composed
 * over. `props:` is its set, the places of its own that stand whenever it
 * does; `cast:` is its people. A zone that says nothing brings nothing. ⛔ Never a default, and
 * never a way around loading on use: an author states it where the story
 * needs a place nobody has walked into (a house whose orders are read from
 * afar). It differs from a room in three ways, and this class says each:
 *
 * - **it holds nothing** ({@link stagedHome}): a staged place joined it, or a
 *   zone under it, as it was made, and a person goes where a roster puts her;
 * - **the lines wait** ({@link applyProps}): a place waits for its zone, so a
 *   zone that waited for its places would wait on itself. The zone keeps the
 *   lines, and `StuffApi.singleton` starts {@link standSet} once it stands;
 * - **standing it again is free**: each line is the one of its row, so a set
 *   is not laid once and done; what is missing is stood, and the rest found.
 *
 * The zone back-reference is still written only by a `SpatialZone`:
 * `Stuff.setZone` is gated `FromSpatialZone` with `includeSubclasses`,
 * and the caller that policy reads is this zone instance, so the move of
 * the method body into a mixin changes nothing about who may write it.
 */

import type Place from '../stuff/Place';
import type { VetoResult } from '../errors';
import { Mixins, type MixinConstructor } from '../mixin';
import type { SpatialZone } from './SpatialZone';
import type { EvictionContext, Stuff } from '../stuff/Stuff';
import type { PropSpec, StagedEntry, StagedHome } from '../stuff/Props';
import type { CastSpec, Staged } from '../stuff/Staged';
import type { Container } from '../spatial/Container';
import { Template } from '../stuff/Template';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';

/** What belongs with a place that joined: the houses among it, once all of it stands. */
interface Attached {
  houses: Promise<Stuff[]>;
  current: Promise<void> | null;
}

export interface LocationZone {
  getLocations(): ReadonlySet<Place>;
  addLocation(location: Place): void;
  removeLocation(location: Place): boolean;
  contains(location: Place): boolean;
  /**
   * ⭐ Resolves once what belongs with `location` stands with it (the house
   * that runs it, its structure), started when it joined the zone, and its
   * houses have been brought current, so whoever is due on shift has been
   * sent for. Asked once the place itself stands: by `StuffApi.singleton` as
   * it does, and by whoever must have the house (a look, a kept door). At
   * once when that is done. Never rejects.
   */
  attachedStood(location: Place): Promise<void>;
  /**
   * ⭐ Stand what this zone's row stages and does not stand. Each line that
   * will not stand is told once to whoever keeps the zone. Never rejects.
   */
  standSet(): Promise<void>;
  /** Is `location` one of the places this zone's row says stand with it? */
  stages(location: Place): boolean;
  canDestruct(): VetoResult;
}

export function LocationZoneMixin<TBase extends MixinConstructor<SpatialZone & Staged>>(
  Base: TBase
) {
  return class LocationZoneMixin extends Base implements LocationZone {
    static _mixinName: string = 'LocationZoneMixin';

    /**
     * Locations that live in this zone. Populated by `addLocation()`.
     * Host-internal storage; external callers go through
     * `getLocations()` / `contains()`.
     *
     * `Place.zone` (on the Stuff base) is the back-reference stamped
     * when the location is added.
     */
    protected locations: Set<Place> = new Set();

    /** What belongs with a location that joined, by its id, until it has been seen to. */
    private attachedTo: Map<string, Attached> = new Map();

    /** The row's own lines, kept until the zone stands ({@link standSet}). */
    private setLines: { props: PropSpec[]; cast: CastSpec[] } = { props: [], cast: [] };
    /** The set being stood, so two arrivals stand it once. */
    private standing: Promise<void> | null = null;
    /** The lines whose trouble the keeper has been told of. */
    private told: Set<string> = new Set();

    public getLocations(): ReadonlySet<Place> { return this.locations; }

    /**
     * Mark a location as belonging to this zone. Subclasses extend to
     * capture coordinates (CartesianZone stamps grid position,
     * SphericalZone stamps the focus tuple).
     */
    public addLocation(location: Place): void {
      this.locations.add(location);
      location.setZone(this as unknown as SpatialZone);
      this.standUpAttached(location);
      this.lookOutFrom(location);
      this.standSet().catch((err) => console.warn('LocationZone: the set was not stood:', err));
    }

    /**
     * ⭐⭐ **What belongs with a room loads with the room** (the scan sweep,
     * 2026-10-14): the house that operates it, the structure it is part
     * of, the institution over its extent, the travel stops that stand in it —
     * read off the location graph's record, where each is DERIVED from a
     * reference the content already authors pointing at the place. Nothing
     * is booted, nothing is searched, and nothing is written twice.
     *
     * Kicked, never awaited here: `addLocation` is a registration, and a
     * ship standing up reaches back for the sea it sails on. Whoever must
     * have the house — a look, a kept door — awaits {@link attachedStood}.
     */
    private standUpAttached(location: Place): void {
      const path = location.getIdentityPath() ?? location.getTemplatePath();
      if (!path) return;
      const houses: Promise<Stuff[]> = import('../../api/navigation')
        .then(async ({ NavigationApi }) => {
          const stand = (paths: string[]): Promise<Array<Stuff | null>> =>
            Promise.all(
              paths.map((p) =>
                StuffApi.singleton<Stuff>(p).catch((err) => {
                  console.warn(`LocationZone: '${p}', attached to '${path}', did not stand up:`, err);
                  return null;
                }),
              ),
            );
          const run = await NavigationApi.attachedTo(path, 'house');
          const all = await NavigationApi.attachedTo(path);
          const [stood] = await Promise.all([stand(run), stand(all.filter((p) => !run.includes(p)))]);
          return stood.filter((house) => house !== null);
        })
        .catch((err) => {
          console.warn(`LocationZone: what is attached to '${path}' could not be read:`, err);
          return [];
        });
      this.attachedTo.set(location.stuffId, { houses, current: null });
    }

    /** See {@link LocationZone.attachedStood}. */
    public async attachedStood(location: Place): Promise<void> {
      const attached = this.attachedTo.get(location.stuffId);
      if (attached === undefined) return;
      attached.current ??= attached.houses.then((houses) => this.bringCurrent(houses)).finally(() => {
        if (this.attachedTo.get(location.stuffId) === attached) this.attachedTo.delete(location.stuffId);
      });
      await attached.current;
    }

    /** Put whoever is due on shift at each of `houses` where the hour has them. */
    private async bringCurrent(houses: readonly Stuff[]): Promise<void> {
      if (houses.length === 0) return;
      const { EmploymentApi } = await import('../../api/employment');
      for (const house of houses) {
        if (!MixinApi.isBusiness(house) || house.isDestroyed()) continue;
        await EmploymentApi.bringCurrent(house).catch((err) =>
          console.warn(`LocationZone: '${house.getTemplatePath()}' was not brought current:`, err),
        );
      }
    }

    /** Keep the lines ({@link standSet} stands them); a fresh list is told of afresh. */
    public async applyProps(specs: PropSpec[]): Promise<void> {
      this.setLines.props = Array.isArray(specs) ? [...specs] : [];
      this.told.clear();
    }

    /** See {@link applyProps}. */
    public async applyCast(specs: CastSpec[]): Promise<void> {
      this.setLines.cast = Array.isArray(specs) ? [...specs] : [];
      this.told.clear();
    }

    /**
     * ⭐ In a place of its own: a zone puts nothing into itself. It will have
     * only what is its own to hold in memory: a place or a person whose row
     * lies under its own path, and the one of it. A thing belongs on a place's row, and a
     * room its warren makes is the warren's.
     */
    public stagedHome({ path, cls, kind }: StagedEntry): StagedHome {
      const self = this as unknown as Stuff;
      const own = self.getTemplatePath() ?? '';
      let refused: string | null = null;
      if (self.getIdentityPath() !== own) {
        refused = 'this zone is a copy, and its warren makes what stands in it';
      } else if (own === '' || !path.startsWith(`${own}/`)) {
        refused = `a zone stages only what lies under its own path, '${own}'`;
      } else if (kind === 'cast') {
        if (!MixinApi.hasMixin(cls, Mixins.Singleton)) {
          refused = 'it is one of many, and a zone has no room to put a copy in; cast it on a place';
        }
      } else if (!(cls.prototype as Stuff).isPlace()) {
        refused = 'a zone stages places and people; put a thing on the row of its place';
      } else if (MixinApi.hasMixin(cls, Mixins.WarrenMember)) {
        refused = 'its warren makes that room, and keeps it';
      }
      return { where: 'its-own', refused };
    }

    /** See {@link LocationZone.stages}. */
    public stages(location: Place): boolean {
      const path = location.getTemplatePath();
      return path !== null && this.setLines.props.some((line) => Template._entryTemplate(line) === path);
    }

    /** The lines of one list with nothing standing for them. */
    private missing(kind: 'props' | 'cast'): Array<{ line: PropSpec | CastSpec; path: string }> {
      const out: Array<{ line: PropSpec | CastSpec; path: string }> = [];
      for (const line of this.setLines[kind]) {
        const path = Template._entryTemplate(line);
        if (path !== null && StuffApi.findByIdentityPath(path).length === 0) out.push({ line, path });
      }
      return out;
    }

    /** See {@link LocationZone.standSet}. */
    public async standSet(): Promise<void> {
      if (this.setLines.props.length === 0 && this.setLines.cast.length === 0) return;
      const self = this as unknown as Stuff & Staged;
      if (this.standing === null) {
        if (self.isStaged() && this.missing('props').length === 0 && this.missing('cast').length === 0) return;
        this.standing = this.standMissing().finally(() => {
          this.standing = null;
        });
      }
      await this.standing;
    }

    /** People first, so a house that stands with its place finds its hands there to be sent. */
    private async standMissing(): Promise<void> {
      // The walk reads its host as a container only for what goes *here*, and
      // a zone never says so ({@link stagedHome}).
      const self = this as unknown as Stuff & Container & Staged;
      for (const kind of ['cast', 'props'] as const) {
        for (const { line, path } of this.missing(kind)) {
          await Template._stageEntries(self, [line as PropSpec], kind).catch((err: unknown) =>
            this.tell(path, err instanceof Error ? err.message : String(err)),
          );
        }
      }
      self._propsStaged = true;
      self._castStaged = true;
      await this.placePeople();
    }

    /**
     * A person of the set has no room to wake in: the house that rosters her
     * puts her where the hour has her. Each house of a place that stands here
     * is asked once more, for it may have stood before she did. One that no
     * house has on its books by then is nowhere, and her keeper is told; the
     * house that does roster her will find her when it stands.
     */
    private async placePeople(): Promise<void> {
      const nowhere = (): Stuff[] =>
        this.setLines.cast
          .flatMap((line) => StuffApi.findByIdentityPath<Stuff>(Template._entryTemplate(line) ?? ''))
          .filter((who) => MixinApi.isContainable(who) && who.getContainer() === null);
      if (nowhere().length === 0) return;
      const { EmploymentApi } = await import('../../api/employment');
      const here = [...this.locations].map((place) => place.getIdentityPath());
      for (const at of new Set([...here, ...this.setLines.props.map((line) => Template._entryTemplate(line))])) {
        if (at === null || StuffApi.findByIdentityPath(at).length === 0) continue;
        await EmploymentApi.ensureOperatorAt(at).catch((err) =>
          console.warn(`LocationZone: the house at '${at}' was not brought current:`, err),
        );
      }
      for (const who of nowhere()) {
        if (MixinApi.isEmployed(who) && who.getEmployments().length > 0) continue;
        const path = who.getIdentityPath() ?? '';
        await this.tell(path, `'${path}' is cast by a zone, and no house that stands has them on its roster, so they are nowhere. Cast them on the row of their place.`);
      }
    }

    /** Tell whoever keeps this zone, once, that a line of its row did not stand. */
    private async tell(path: string, message: string): Promise<void> {
      if (this.told.has(path)) return;
      this.told.add(path);
      const self = this as unknown as Stuff;
      const { DiagnosticApi } = await import('../../api/diagnostics');
      await DiagnosticApi.record({
        path: self.getTemplatePath() ?? self.stuffId,
        severity: 'error',
        message,
        channel: 'location-graph',
      }).catch((err: unknown) => console.warn(`LocationZone: the keeper was not told: ${message}`, err));
    }

    /**
     * ⭐ **What can be seen from a room loads with the room** (maritime
     * review, 2026-10-14; geography D9): the handful on its kept skyline
     * and what its horizon `reach`es are stood up when the room is
     * (`Place.standUpHorizon`) — a structure `Idea`, never its rooms, so
     * it cannot cascade. Nothing is loaded at boot and nothing is searched.
     *
     * ⚠ Kicked, not awaited — `addLocation` is a registration, and a ship
     * standing up reaches back for her sea (the `standUpAttached` deadlock).
     * The arrival `look` awaits the same stand-up, so it reads complete.
     */
    private lookOutFrom(location: Place): void {
      void location.standUpHorizon().catch((err) =>
        console.warn(`LocationZone: the horizon from '${location.getTemplatePath()}' did not stand up:`, err),
      );
    }

    /** Remove a location from this zone. Clears the back-reference. */
    public removeLocation(location: Place): boolean {
      const removed = this.locations.delete(location);
      this.attachedTo.delete(location.stuffId);
      if (removed && location.getZone() === (this as unknown as SpatialZone)) {
        location.setZone(null);
      }
      return removed;
    }

    /** Does this zone contain the given location? */
    public contains(location: Place): boolean {
      return this.locations.has(location);
    }

    /**
     * Refuse to destruct a zone that still holds rooms. The caller must
     * drain the member locations (destruct or relocate) first. Refusal is
     * bypassable via `StuffApi.forceDestruct` (admin-gated).
     *
     * @hook Invoked by `StuffApi.destruct` first, before `onDestruct`.
     *   **Veto** — return `{ ok: false, reason }` to refuse destruction
     *   (raises `DestructError`) or `{ ok: true }` to allow.
     *   `forceDestruct` still fires it (so observers run) but ignores the
     *   veto. There is no base declaration on `Stuff`; implement on any
     *   subclass that guards its own destruction — this declaration is
     *   the canonical contract for the optional hook.
     */
    public canDestruct(): VetoResult {
      if (this.locations.size > 0) {
        return {
          ok: false,
          reason:
            `cannot destruct zone '${(this as unknown as SpatialZone).getName()}' with ` +
            `${this.locations.size} live location(s); ` +
            `destruct locations first`,
        };
      }
      return { ok: true };
    }

    /**
     * A zone with a set stays: its set stands whenever it does, and the
     * places in it may be a zone's under this one, which hold this one up by
     * nothing else.
     */
    public canEvict(context: EvictionContext): VetoResult {
      if (this.setLines.props.length > 0) return { ok: false, reason: 'keeps places of its own standing' };
      return super.canEvict(context);
    }
  };
}

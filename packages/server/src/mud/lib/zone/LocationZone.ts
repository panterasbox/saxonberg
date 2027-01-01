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
 * The zone back-reference is still written only by a `SpatialZone`:
 * `Stuff.setZone` is gated `FromSpatialZone` with `includeSubclasses`,
 * and the caller that policy reads is this zone instance, so the move of
 * the method body into a mixin changes nothing about who may write it.
 */

import type Place from '../stuff/Place';
import type { VetoResult } from '../errors';
import type { MixinConstructor } from '../mixin';
import type { SpatialZone } from './SpatialZone';
import type { Stuff } from '../stuff/Stuff';
import { StuffApi } from '../../api/stuff';

export interface LocationZone {
  getLocations(): ReadonlySet<Place>;
  addLocation(location: Place): void;
  removeLocation(location: Place): boolean;
  contains(location: Place): boolean;
  /**
   * ⭐ Resolves once what belongs with `location` stands with it (the house
   * that runs it and its staff, its structure), started when it joined the
   * zone. At once when nothing is still standing up. Never rejects.
   */
  attachedStood(location: Place): Promise<void>;
  canDestruct(): VetoResult;
}

export function LocationZoneMixin<TBase extends MixinConstructor<SpatialZone>>(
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

    /** What is being stood up with a location, by its id, until it stands. */
    private attachedStanding: Map<string, Promise<void>> = new Map();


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
      const standing: Promise<void> = import('../../api/navigation')
        .then(({ NavigationApi }) => NavigationApi.attachedTo(path))
        .then(async (paths) => {
          await Promise.all(
            paths.map((p) =>
              StuffApi.singleton<Stuff>(p).catch((err) =>
                console.warn(`LocationZone: '${p}', attached to '${path}', did not stand up:`, err),
              ),
            ),
          );
        })
        .catch(() => undefined)
        .finally(() => {
          if (this.attachedStanding.get(location.stuffId) === standing) this.attachedStanding.delete(location.stuffId);
        });
      this.attachedStanding.set(location.stuffId, standing);
    }

    /** See {@link LocationZone.attachedStood}. */
    public async attachedStood(location: Place): Promise<void> {
      await this.attachedStanding.get(location.stuffId);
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
  };
}

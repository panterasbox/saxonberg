/**
 * Place — the root of every place: a person, a PLACE, a thing or an idea
 * (the place taxonomy, `docs/subsystems/location.md`). Under it a
 * **Locale** is one particular place (you VISIT a locale) and a
 * **Location** one of many laid out to a plan (you FILL a location).
 * ⚠ A Place is the NOUN; a *placement* (`on`·`in`·`from`, the `Placing`
 * mixin, the `place` verb) is the RELATION of a thing to where it sits.
 *
 * ⭐⭐ **Every place has coordinates, cartesian or spherical — except the
 * void** (`platform/place/Void`, the one class that extends this bare).
 * Everything else extends `Location` or `SphericalLocation`: an authored
 * row says its `coords:`; a place a warren mints takes the cell its
 * wiring says it is in (`Location.plotBesideNeighbor`); a holding lays
 * its rooms out on the cells their rows author, a zone of its own.
 *
 * Root for spatial containers in the world.
 *
 * Pure structural role: a Place is any Stuff that can hold other
 * Stuff but doesn't itself live inside something. Concrete kinds of
 * Place (`Location`, `SphericalLocation`, …) extend this
 * class and layer on Visible (for descriptions), Exitable (for
 * navigation), coordinate mixins, NamedMixin (for places with proper
 * names like "Town Square"), and whatever else they need.
 *
 * Composition: `AmbientLitMixin(AdornableMixin(ContainerMixin(Stuff)))`
 *
 * Provides:
 * - contents: Set<Stuff & Containable> (host-internal storage)
 * - fixtures: Set<Stuff & Adornment> (host-internal, non-portable
 *   attached Stuff: wall sconces, ceiling lamps, floors)
 * - addContainable(), removeContainable(), hasContainable()
 * - getContents()
 * - addFixture(), removeFixture(), hasFixture(), getFixtures(),
 *   getFixtureLightSources() (from AdornableMixin)
 */

import { GrammarApi } from '../../api/grammar';
import { Stuff, type EvictionContext } from './Stuff';
import { Template } from './Template';
import type { VetoResult } from '../errors';
import { ContainerMixin, type Container } from '../spatial/Container';
import { AdornableMixin } from '../boundary/Adornable';
import { AtmosphericMixin } from '../biome/Atmospheric';
import { AddressableMixin } from '../address/Addressable';
import { VisibleMixin } from '../description/Visible';
import { PerceptibleMixin } from '../description/Perceptible';
import { DetailedMixin } from '../description/Detailed';
import { AmbientLitMixin } from '../perception/AmbientLit';
import { Suppressions, type MagicSuppression } from '../magic/Suppression';
import { AppSettingKeys } from '../config/AppSettings';
import { TemplatePaths } from '../paths';
import { AppApi } from '../../api/app';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { NavigationApi } from '../../api/navigation';
import { PerceptionApi } from '../../api/perception';
import { SubscriptionApi, type SubscribableFieldDescriptor } from '../../api/subscription';
import type { SegmentItem } from '@saxonberg/types';
import type { GeoPosition } from '../expanse/GeoPosition';
import { HorizonOverride, type HorizonOverrideRecord } from '../perception/HorizonOverride';
import { Vantage } from '../perception/Vantage';
import type Structure from '../structure/Structure';
import type { Positioned } from '../expanse/Positioned';
import type { MapClaimPosition } from '../place/MapClaim';
import type { Floor } from '../ground/Floor';
import type { FieldMeta } from '../mixin';
import { Placements } from '../spatial/Placement';

/**
 * ⭐ The Place's own say in what its floor is, without authoring a floor
 * row. `{ material, worked, onGrade }` decorate the default floor at mint;
 * `template` names a different row to clone instead.
 *
 * Two rungs, and the split matters: a room that just wants *cobbles, laid*
 * writes three words here (rung 2), and a room that wants **details** on
 * its floor — a worn diagonal track, a gutter you can look into — authors a
 * `Floor` row and attaches it through `adornments:` (rung 1). Neither
 * requires the other.
 */
export interface FloorSpec {
  /** A `Floor` row to clone instead of the default one. */
  template?: string;
  /** A Material template path — rung 2 of the floor's ladder. */
  material?: string;
  /** Override the derived on-grade answer. */
  onGrade?: boolean;
  /** Dressed, laid or rammed. */
  worked?: boolean;
}

/**
 * Read a dial, falling back to a literal. Module-private on purpose: a
 * `private static` here would be counted by `lint:lib-statics`, whose
 * ceiling is a ratchet, and the `WeatherLogic` shape this copies is a
 * module function too.
 */
function dialStr(key: string, fallback: string): string {
  try {
    const raw = AppApi.setting(key);
    return raw == null || raw === '' ? fallback : raw;
  } catch {
    return fallback;
  }
}

/** The numeric twin of {@link dialStr}. Same reason for being module-private. */
function dialNum(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw == null || raw === '') return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Causes `ensureFloor` has already warned about. Runtime-only, process-wide,
 * and deliberately unbounded-but-tiny: the set of distinct failure MESSAGES
 * is a handful even in the worst case, because they name a missing template
 * rather than a room.
 */
const warnedFloorFailures = new Set<string>();

/** The words that name the ground itself, for {@link Place.groundRefusal}. */
const GROUND_WORDS: readonly string[] = ['ground', 'floor'];

/** What {@link Place.floorDefaults} answers. */
export interface FloorDefaults {
  worked: boolean;
  materialPath: string;
}

// A Place represents *space*, not *matter* — so it is NOT `Tangible`
// (rooms have no material or mass; nothing ever read them). "Made of matter"
// is the Tangible seam (Thing / Vessel / Agent), which is also exactly the
// "can get wet" set — see lib/wetness/Wet.ts.
//
// `AmbientLitMixin` composes here because an ambient light level is a
// property of SPACE generally — "underground rooms keep 0 lumen (the
// default); outdoor rooms author a stored value", as its own docstring puts
// it. Until the husbandry build it was composed by test fixtures only, so
// `ambientIntensity` was authorable on no shipped room at all and every
// room read pitch-black. Composing it at the base is inert by default: the
// perception walk skips a zero-flux ambient, so an unauthored room reads
// exactly as it did before.
//
// ⭐⭐ The floor is minted by `Place.onCreate` HERE, at the base, since
// the ground build. Until 2026-10-01 the hook arrived from
// `PostRegistrationMixin`, whose default was a **non-chaining no-op**, so a
// second composition anywhere above the base SWALLOWED the base's hook and
// the ten Place classes that composed it individually each had to drop
// it. The hook is a terminal on `Stuff` now, so there is no marker to
// compose twice and no layer to swallow; what still matters is that every
// `onCreate` override in the family chains `super`. Inert by default, exactly as
// `AmbientLitMixin` above it is: a Place with nothing to do at
// post-register does `ensureFloor()` and returns.
//
// ⚠ Consequence worth knowing before touching the hook: after this, the
// ENTIRE Place tree depends on base-level `onCreate`. A hydration
// build that changes how the hook is composed or invoked has one more
// consumer, at the root of the biggest class family in the game.
// ⭐⭐ **`Visible`, `Perceptible` and `Detailed` joined the root in the
// base-class narrowing (2026-09-30), and the finding was already
// written down three times.** `Offstage.ts` (axed since), `Bar.ts:40-44`
// and `Lounge.ts:33-37` each carried the same sentence — *"`PerceptibleMixin`
// … is composed per class because `Place` does NOT carry it, so
// every room class built directly on `Place` has to remember"* —
// with the note that those rows *"were authoring `primaryKeyword` into
// a void until 2026-09-11"*.
//
// ⚠⚠ Two classes did not remember. `Corridor` and `DormRoom` compose
// `Visible` and `Detailed` and **not** `Perceptible`, and their rows
// author `keywords:` that nothing reads; the Hush gallery
// (`SphericalLocale`) authors `primaryKeyword`, `keywords`
// AND `details` into the same void. A mixin every composer has to
// remember is a mixin on the wrong host — that is the project's rule,
// and here the rule and the recurrence agree.
//
// ⭐ The owner's criterion settles it from the other side: `Visible` is
// authored by 141 of 144 rows and `Perceptible` by 140 of 140 that can.
// Mandatory by the branch's own vote. `Detailed` follows `Perceptible`
// wherever it goes (D8) — a place addressable by keyword has parts
// addressable the same way.
//
// A location is *a place you can see, name and point at*; being a place
// you can walk BETWEEN is the next rung out.
//
// mixin-order: diverges -- AdornableMixin composes SlottedMixin inside itself,
// so a place's adornment slots cannot sit inside its contents (Container
// outside Slotted) while Adornable stays outside Container (captureSlice);
// every room keeps the order it was captured in.
const PlaceBase = AddressableMixin(
  AmbientLitMixin(
    AtmosphericMixin(
      AdornableMixin(
        ContainerMixin(
          VisibleMixin(
            DetailedMixin(PerceptibleMixin(Stuff)),
          ),
        ),
      ),
    ),
  ),
);

/**
 * ⭐ Where a place stands on the chart (geography D4), and who answers for
 * it: the craft or structure whose point it is (a point of its own, no
 * radius), or the Locality it stands in (with the radius inside which a
 * thing is *close by*).
 */
export interface ChartPoint {
  at: GeoPosition;
  owner: Stuff;
  /** The Locality's radius in meters when the owner is one; `null` for a point of its own. */
  radiusM: number | null;
}

/** An observer's eye above the ground they stand on, meters. */
const STANDING_EYE_M = 2;

/**
 * ⭐ Where a place looks out FROM (geography D2/D4): the eye, the key its
 * kept skyline is filed under, the near radius (its Locality's, when it
 * stands at one — inside it a thing is *close by*), and its own structure
 * (never on its own skyline).
 */
export interface HorizonVantage {
  vantage: Vantage;
  /** Point owner `|` eye meters; `null` for a moving point (a craft) — computed per read. */
  keepAs: string | null;
  /** The Locality's radius when the place stands at one; else `0`. */
  nearM: number;
  own: string | null;
}

/**
 * ⭐ WHO IS HERE for `viewer` — the one rule `look`'s "Here" and the live
 * `present` field share: the place's loose contents, organisms only, never
 * the viewer, through `perceived` (the live projection passes its memoized
 * filter). Module-private and NOT a method on purpose: a live projection's
 * helpers (`perceivedAmong`, `noteRead`) admit only the projection's own
 * frame, and a proxied method call pushes the place's.
 */
function peopleHere(
  place: Stuff & Container,
  viewer: Stuff,
  perceived: (candidates: Stuff[]) => Stuff[],
): Stuff[] {
  const others = place.getContents().filter((c) => c.stuffId !== viewer.stuffId && MixinApi.isOrganism(c));
  return place.getLooseContents(perceived(others));
}

export default class Place extends PlaceBase {
// ⭐ `suppressesMagic` gained `authorable` (base-class narrowing):
// `world/practicum/warded-cell.yaml:18` authors it and the field's own
// docstring tells authors to ("Authored in room seeds"), so the Studio
// was hiding a key the documentation advertises. The same inversion as
// `Location.coords`, in the same family, found in one pass.
// ⚠ Kept OUTSIDE the object literal — see that file for why.
  static fieldMeta: FieldMeta = {
    suppressesMagic: { persistent: true, authorable: true },
    floor: { persistent: true, authorable: true },
    noDefaultFloor: { persistent: true, authorable: true },
    horizon: { persistent: true, authorable: true },
    featured: { persistent: true, authorable: true },
  };

  /**
   * ⭐⭐ `present` — WHO IS HERE, live (navigation-server review). A room
   * card's "Here" line used to be the look's prose, frozen at the look: a
   * live card got the arrival as a delta and never showed it. This is the
   * same rule `look` uses ({@link peopleHereFor}), projected as a field so
   * an arrival, a departure, a seat taken or a name learned re-projects it.
   */
  static subscribableFields: SubscribableFieldDescriptor[] = [
    {
      name: 'present',
      // Membership is the place's contents and where in it each child sits;
      // each person listed is read for its posture (the seat) and its name.
      dependsOnFields: ['contents', 'placement'],
      read: (stuff, viewer) => {
        if (!MixinApi.isContainer(stuff)) return [];
        const people = peopleHere(stuff, viewer, (xs) =>
          SubscriptionApi.collecting
            ? SubscriptionApi.perceivedAmong(xs, (c) => PerceptionApi.perceives(viewer, c))
            : PerceptionApi.perceived(viewer, xs),
        );
        // Each person listed is read for its seat and its name.
        if (SubscriptionApi.collecting && people.length > 0) {
          SubscriptionApi.noteRead(people, ['posture', 'name']);
        }
        return people.map((o) => o.presenceChipFor(viewer));
      },
    },
  ];

  /**
   * ⭐ The people here that `viewer` perceives, as the chips "Here" shows —
   * ONE rule for `look` and the live card. Loose contents only (a body on a
   * host is that host's), organisms only, never the viewer. Inside a live
   * projection every child it enumerated is a dependency, and each person
   * it lists is one on its posture and name (crowded-rooms D1).
   */
  public peopleHereFor(viewer: Stuff): SegmentItem[] {
    const self = this as unknown as Stuff;
    if (!MixinApi.isContainer(self)) return [];
    return peopleHere(self, viewer, (xs) => PerceptionApi.perceived(viewer, xs)).map((o) => o.presenceChipFor(viewer));
  }

  /**
   * ⭐⭐ The structures whose LANDING this place is — the buildings whose
   * outside is at hand from here (paint D2): the structure beyond each
   * exit (or the ship lying alongside it), kept when this place passes its
   * `isLandedAt`. Over what is standing.
   */
  public landedStructuresNow(): Structure[] {
    const self = this as unknown as Stuff;
    if (!MixinApi.isExitable(self)) return [];
    const out = new Map<string, Structure>();
    for (const exit of self.getExits().values()) {
      const s = Place.structureBeyond(exit.alongsideNow(), exit.peekDestination(), exit.getDestinationTemplatePath());
      if (s !== null && !out.has(s.stuffId) && s.isLandedAt(self)) out.set(s.stuffId, s);
    }
    return [...out.values()];
  }

  private static structureBeyond(alongside: Structure | null | undefined, far: Stuff | null, authored: string | null): Structure | null {
    // An exit whose far side is whatever lies alongside answers for itself —
    // never by its authored berth.
    if (alongside !== undefined) return alongside;
    if (far !== null && far.isPlace()) return far.structureNow();
    // ⚠ A way to a KEYED room not standing (a column's water band, a ship
    // of a kind's deck) names no structure by its path — a keyed room's
    // structure is its warren's, and only the room can say which (harbors
    // drive 2026-11-04: every arrival on the sea bed beside a wreck threw
    // out of the MQL scope walk). Unloaded, it lands nothing here.
    if (!authored || authored.includes('#')) return null;
    return NavigationApi.structureAtNow(authored);
  }

  /**
   * This room's word on its horizon, over its zone's (geography D5; the
   * `suppressesMagic` shape: the room's own value wins, then the zone
   * walk). `null` defers. See {@link HorizonOverride}.
   */
  protected horizon: HorizonOverrideRecord | null = null;
  /**
   * Structures this room FEATURES on its horizon beyond the landmarks —
   * the room's author saying *from here, this is worth naming first*.
   * Emphasis only: it makes nothing visible that is not.
   */
  protected featured: string[] = [];

  public getHorizon(): HorizonOverride | null {
    return this.horizon === null ? null : new HorizonOverride(this.horizon);
  }
  /** Throws on the retired list form and on an unknown key. */
  public setHorizon(value: HorizonOverrideRecord | null): void {
    this.horizon = value === null || value === undefined ? null : new HorizonOverride(value).toJSON();
  }

  /**
   * ⭐ The horizon override that governs this place — its own, else the
   * nearest its zone walk declares (resident zones; synchronous), else
   * `null`: the rule alone.
   */
  public horizonOverride(): HorizonOverride | null {
    if (this.horizon !== null) return new HorizonOverride(this.horizon);
    // ⚠ The zone walk reflects through `getHorizon()`, so it hands back the
    // value object already; a raw record is accepted too.
    const zoned = this.getZone()?.peekField<HorizonOverride | HorizonOverrideRecord>('horizon') ?? null;
    if (zoned === null) return null;
    return zoned instanceof HorizonOverride ? zoned : new HorizonOverride(zoned);
  }

  public getFeatured(): string[] { return [...this.featured]; }
  public setFeatured(value: string[] | null): void {
    this.featured = Array.isArray(value) ? value.map((p) => String(p)) : [];
  }

  /**
   * The anti-magic field this place carries, or `null` (the overwhelming
   * default). Authored in room seeds (`suppressesMagic: { all: true }` /
   * a `verbs`/`nouns` grid filter); resolved at a position by the sync
   * outward containment walk (`Suppressions.fieldAt` — the biome-chain
   * precedent), so a field on a building covers its rooms. Read at
   * cast time (veto) and by the sustained-effect reconcile (a modifier
   * goes dormant inside it). See docs/subsystems/magic.md.
   */
  protected suppressesMagic: MagicSuppression | null = null;

  public getSuppressesMagic(): MagicSuppression | null {
    return this.suppressesMagic;
  }
  public setSuppressesMagic(value: MagicSuppression | null): void {
    // Per-field invariant: Suppressions.validate throws on bad filters.
    this.suppressesMagic = Suppressions.validate(value);
  }

  /**
   * Yes. See {@link Stuff.isAgent} for why the four branch predicates
   * are methods on `Stuff` rather than `instanceof` checks.
   */
  public override isPlace(): this is Place {
    return true;
  }

  /**
   * ⭐ A place a zone stages is in memory whenever that zone is
   * (`LocationZoneMixin`, its `props:`): its own zone, or one further up.
   */
  public override canEvict(context: EvictionContext): VetoResult {
    for (const above of Template.ancestorPaths(this.getTemplatePath() ?? '')) {
      const zone = StuffApi.findByIdentityPath<Stuff>(above)[0];
      if (zone !== undefined && MixinApi.isLocationZone(zone) && zone.stages(this)) {
        return { ok: false, reason: 'its zone keeps it standing' };
      }
    }
    return super.canEvict(context);
  }

  /**
   * ⭐ The structure this place is part of, standing — never loads
   *.
   *
   * A member of a warren is answered by its warren
   * (`Warren.structureOf` — a holding knows which of its buildings a room
   * is part of, paint review): a ship's keyed room is keyed
   * `(room row, <serial>/<leaf>)` and its row is every ship of that
   * kind's, so no path can say which ship it is — the room is asked, and
   * the room knows its warren. Otherwise the structure attached to its
   * name in the location graph's record (`NavigationApi.structureAtNow`).
   * A keyed room no warren claims for a structure (a dorm room) is in
   * none: its row is not its name.
   */
  public structureNow(): Structure | null {
    const own = this.warrenStructure();
    if (own !== undefined) return own;
    const name = this.getDurableHandle() ?? this.getTemplatePath();
    return name ? NavigationApi.structureAtNow(name) : null;
  }

  /** {@link structureNow}, standing the attached candidates up first. */
  public async structure(): Promise<Structure | null> {
    const own = this.warrenStructure();
    if (own !== undefined) return own;
    const name = this.getDurableHandle() ?? this.getTemplatePath();
    return name ? NavigationApi.structureAt(name) : null;
  }

  /**
   * ⭐⭐ What a claim about this place names, and where it is
   * (navigation-server D2) — the place's own answer, so the cartographer
   * calls one method and never branches on what kind of place it is in.
   *
   * - `place`: its durable handle; else, a room its warren minted under a
   *   key, `<row>#<key>` (the same string a persistable room answers —
   *   house A and house B are two places on a map, not one, and not
   *   none); else `null` and nothing is written (a lounge satellite).
   * - `at.zone`: its zone's IDENTITY — in a copy (a house of a lot, a ship
   *   of a kind) the copy's own minted zone, so two copies of one plan are
   *   two places on a map (zone instancing). `at.x/y/z`: its cell, written
   *   at perception and never afterwards; `level` is its level (`z`).
   *
   * @hook A moving place answers its river or sea instead. Default: as above.
   */
  public mapSubject(): { place: string; at: MapClaimPosition } | null {
    const self = this as unknown as Stuff;
    const warren = MixinApi.isWarrenMember(self) ? self.getWarren() : null;
    const minted = warren?.mintedKeyOf(self) ?? null;
    const row = self.getTemplatePath();
    // ⭐ A warren member with no minted key is an interchangeable BUD — the
    // lounge's load-balancing rooms, cloned from one row with no identity of
    // their own. Every bud is the same place to a player, so it files under
    // its row (owner, review: *"it'd still be mappable"*); a keyed member (a
    // holding's room) under its key, as before.
    const place =
      self.getDurableHandle() ??
      (minted !== null && row ? `${row}#${minted}` : warren !== null && row ? row : null);
    if (place === null) return null;
    const home = self.getZone();
    const zone = home ? (home.getIdentityPath() ?? home.getTemplatePath()) : null;
    const at: MapClaimPosition = {};
    if (zone) at.zone = zone;
    if (MixinApi.isCartesianCoordinates(self)) {
      const [x, y, z] = self.getCoordinates();
      at.x = x;
      at.y = y;
      at.z = z;
      at.level = z;
    }
    return { place, at };
  }

  /**
   * ⭐ **Where this place stands on the chart** (geography D4), synchronous:
   *
   * 1. a place with a position at sea (a patch of water), or whose
   *    structure is a craft with one (a ship's deck) — that fix;
   * 2. its structure's own point (a building's authored `position`, or the
   *    sea node its rock stands at);
   * 3. the nearest positioned Locality over its address, with that
   *    Locality's radius;
   * 4. `null` — not on any chart (a test world), by construction.
   */
  public chartPoint(): ChartPoint | null {
    const self = this as unknown as Stuff;
    if (MixinApi.isPositioned(self)) {
      const at = self.getExpansePosition();
      if (at !== null) return { at, owner: self, radiusM: null };
    }
    const s = this.structureNow();
    if (s !== null) {
      const ss = s as unknown as Stuff;
      const at = MixinApi.isPositioned(ss) ? ss.getExpansePosition() : s.chartPoint();
      if (at !== null) return { at, owner: ss, radiusM: null };
    }
    const locality = this.weatherLocality()?.positionedLocality() ?? null;
    const at = locality?.getPosition() ?? null;
    if (locality === null || at === null) return null;
    return { at, owner: locality as unknown as Stuff, radiusM: locality.getRadiusM() };
  }

  /**
   * ⭐ Where this place looks out from (geography D2/D4) — its chart point
   * and an eye standing on its floor, `null` when it is on no chart. The
   * kept skyline's key is the point's owner and the eye's height: the
   * headland and the strand share a Locality and must not share a skyline.
   */
  public horizonVantage(): HorizonVantage | null {
    const cp = this.chartPoint();
    if (cp === null) return null;
    const eye = this.heightAboveSeaM() + STANDING_EYE_M;
    const moving = MixinApi.isPositioned(cp.owner);
    const owner = cp.owner.getIdentityPath() ?? cp.owner.stuffId;
    return {
      vantage: new Vantage(cp.at, eye),
      keepAs: moving ? null : `${owner}|${Math.round(eye)}`,
      nearM: cp.radiusM ?? 0,
      own: this.structureNow()?.getTemplatePath() ?? null,
    };
  }

  /**
   * ⭐ **Stand up what this place's horizon will name** (geography D9) —
   * the handful on its kept skyline and the seas and structures its
   * override reaches, by following their paths (load on use; never a
   * search). Awaited before a deliberate look at the place; KICKED (never
   * awaited) when the room joins its zone — a ship standing up reaches
   * back for its sea, so nothing in a load path may wait on this.
   */
  public async standUpHorizon(): Promise<void> {
    await NavigationApi.skylineReady();
    await this.resolveWeatherLocality();
    const paths = new Set<string>(this.horizonOverride()?.reach ?? []);
    const v = this.horizonVantage();
    if (v !== null) {
      for (const e of NavigationApi.skylineNow(v.vantage, { own: v.own, keepAs: v.keepAs, nearM: v.nearM })) {
        if (e.live === null) paths.add(e.path);
      }
    }
    await Promise.all(
      [...paths].map((p) =>
        StuffApi.singleton<Stuff>(p).catch((err) =>
          console.warn(`Place: '${p}', on the horizon from '${this.getTemplatePath()}', did not stand up:`, err),
        ),
      ),
    );
  }

  /**
   * How high this place stands above the ground its zone stands on,
   * meters. `0` on a place with no level of its own; a {@link Location}
   * answers `z × cellSize` (the rule `SpatialZone` documents).
   */
  public heightAboveGroundM(): number {
    return 0;
  }

  /**
   * ⭐ **This place's total height above the sea**, meters: its zone's
   * `elevation` (the ground's) plus {@link heightAboveGroundM} — *z tells
   * you the height within a zone, you need the zone for the total* (the
   * owner, 2026-11-17). What an eye looks from, what the air pressure and
   * magic's climb read (geography D13). The ground and its water read
   * `ZoneApi.elevationFor` instead — a stairwell is not a waterfall.
   */
  public heightAboveSeaM(): number {
    const ground = this.getZone()?.peekField<number>('elevation') ?? null;
    const g = typeof ground === 'number' && Number.isFinite(ground) ? ground : 0;
    return g + this.heightAboveGroundM();
  }

  /**
   * ⭐ The craft this place is part of, on a chart: the place itself when
   * it has a position at sea (a patch of water), else its structure when
   * that has one (a ship's deck). `null` ashore.
   */
  public async craftHere(): Promise<(Stuff & Positioned) | null> {
    const self = this as unknown as Stuff;
    if (MixinApi.isPositioned(self) && self.getExpansePosition() !== null) return self;
    const s = (await this.structure()) as unknown as Stuff | null;
    return s !== null && MixinApi.isPositioned(s) && s.getExpansePosition() !== null ? s : null;
  }

  /**
   * The warren's answer: its structure, `null` for a keyed member it
   * claims for none, `undefined` when the path is to be asked instead.
   */
  private warrenStructure(): Structure | null | undefined {
    const self = this as unknown as Stuff;
    if (MixinApi.isWarrenMember(self)) {
      const s = self.getWarren()?.structureOf(self) ?? null;
      if (s !== null && !s.isDestroyed()) return s as unknown as Structure;
    }
    return (this.getDurableHandle() ?? '').includes('#') ? null : undefined;
  }

  /**
   * @hook Whether this place can be read from the places whose exits
   * lead into it — `look upper bench` from the farmyard (tracts build
   * D30). Default `false`: a room, a street or a water place is entered
   * to be seen. Open ground answers `true` (a farm's tract is read from
   * its gate). Only the place itself is offered to the viewer next door:
   * never its exits, contents or occupants.
   */
  public isSeenAcrossExit(): boolean {
    return false;
  }

  // `getVolume` / `getCeilingHeight` live on AtmosphericMixin (composed
  // above) so Vessels — which also have meaningful interior volume —
  // pick them up too. Concrete Place subclasses (`Location`,
  // `SphericalLocation`) override per their topology.

  /**
   * Effective light-receiving floor area in m², used by
   * `VisionModality.lightAt` to convert accumulated lumens to lux.
   * The base is topology-agnostic and returns 1.0 (m²); concrete
   * Place subclasses (`Location`, `SphericalLocation`)
   * override per their cell geometry. Larger rooms read dimmer for
   * the same total flux.
   */
  public getSizeScale(): number {
    return 1.0;
  }

  /**
   * The room's **linear extent in meters** — the one honest number the
   * physical systems derive from. Light already divides by an area
   * derived from it and the atmosphere already fills a volume derived
   * from it; combat's engagement bands read it too, so a 3 m cell
   * affords only the melee tiers while an authored 20 m outdoor cell
   * affords `far` (see {@link RangeBand.maxForExtent}).
   *
   * Topology-agnostic base: `null` — "this room does not report a
   * size." Concrete subclasses override per their geometry
   * (`Location` from its cell, `SphericalLocation` from its
   * diameter). Consumers must treat `null` conservatively rather than
   * assuming a default, because an unmeasured room cannot promise the
   * distance a ranged weapon needs.
   */
  public getLinearExtent(): number | null {
    return null;
  }

  // ───────────────────────────── the floor ──────────────────────────────

  /**
   * What this room says about its floor without authoring one. See
   * {@link FloorSpec}.
   */
  protected floor: FloorSpec | null = null;

  /**
   * ⚠ *There is no floor here* — this place is not standable.
   *
   * ⭐ **A different question from `onGrade`, and conflating the two is the
   * bug this field prevents.** `onGrade` asks *does the ground continue
   * beneath this floor*, and is derived from sky-exposure and depth. A
   * flying-only room **is sky-exposed**, so that derivation would hand it an
   * *earth* floor and let you sit down on the sky; a mid-column water band
   * **sits below datum**, so it would floor the open water when only the bed
   * has ground under it. So existence is its own field, it defaults to
   * **yes**, and the three cases that opt out are the void (shipped here),
   * mid-water (the water pack's lit and dark bands, underwater build) and
   * mid-air (not in the game yet). A place with none says why through
   * {@link Place.noGroundLine}, which the posture verbs ask.
   *
   * ⚠ It was documented in `default-floor.yaml`, `posture.md` and
   * `spatial.md` for two builds while **no code read it**. It does now.
   */
  protected noDefaultFloor: boolean = false;

  public getFloorSpec(): FloorSpec | null {
    return this.floor;
  }
  public setFloorSpec(value: FloorSpec | null): void {
    this.floor = value;
  }

  // ⭐ **What bounds this place is the ENCLOSURE** — `enclosure:`,
  // `getEnclosure()` and the `enclosureDefaults()` hook all arrive from
  // there, and a subclass that knows its own construction overrides the
  // hook. It was `fabric:` on this class until review (2026-09-25); it
  // moved because a mixin that can only reach its host's members through
  // a cast is on the wrong host. Its vocabulary lives at
  // `lib/spatial/Enclosed.ts` — a fence is not a thermal fact, and the
  // ranching build imports the words from there — but `AtmosphericMixin`
  // implements it, because a fourth mixin layer on this class collapses
  // TypeScript's inference. That module says why.

  public isNoDefaultFloor(): boolean {
    return this.noDefaultFloor;
  }
  public setNoDefaultFloor(value: boolean): void {
    this.noDefaultFloor = value;
  }

  /**
   * ⭐ Why you cannot sit, lie, kneel or stand on the ground here, when
   * `named` asks for the ground and this place has none — or `null`, and
   * the verb goes on (underwater review: the PLACE says why, rather than a
   * floor object standing in for an absence). The posture verbs ask it.
   */
  public groundRefusal(named?: string): string | null {
    if (this.getFloor() !== null) return null;
    // The ground's closed few words, through the one rule (D-C4).
    if ((named ?? '').trim() !== '' && GrammarApi.nameAmong(named ?? '', [{ value: 'ground', keywords: [...GROUND_WORDS], title: 'the ground' }]).kind === 'none') return null;
    return this.noGroundLine();
  }

  /**
   * @hook What a place with no floor says about the ground: a place that
   * knows what is under you (mid-water, mid-air) says it in its own words.
   */
  public noGroundLine(): string {
    return 'There is no ground here.';
  }

  /**
   * ⭐⭐ **Every Place gets a floor here**, at the one lifecycle point
   * every clone AND every `create` passes through — which is why the hook
   * moved to the base rather than being added to a seventh subclass. A
   * warren-minted Lounge room gets its floor from the same line an authored
   * room does, because `LoungeWarren.createMember` goes through
   * `StuffApi.clone` like everything else.
   *
   * @hook Chained from `Stuff.onCreate`. A Place subclass that
   *   overrides this **must** call `await super.onCreate(context)` —
   *   forgetting it means the room silently has no floor. The roster test
   *   is the guard.
   */
  public async onCreate(context?: unknown): Promise<void> {
    await super.onCreate(context);
    await this.ensureFloor();
  }

  /**
   * Mint the room's floor if it has none. Idempotent, and
   * **authored-wins**: a floor already attached through `adornments:` is
   * left exactly as authored and only has its material ladder resolved.
   *
   * ⚠⚠ **This loads nothing, deliberately.** The hydration framework slate
   * is running a census-and-ratchet over `onCreate` bodies that load
   * state — its census greps for `.find(` / `findByScope` / `hydrate` /
   * `rebuildIndex` / `warm(` / `restore` / `load` — and this body must match
   * none of them. It does not: it constructs a companion object the world
   * requires, which is *structural completion*, the same act as
   * `Lounge.onCreate`'s `verifyOutboundExits()`. The material ladder,
   * which does resolve citations, is the FLOOR's method and runs lazily
   * behind `resolveUnderfoot`. If a later edit pulls a lookup into this
   * body, that ratchet's number moves and this decision is void.
   *
   * ⚠ A failure to mint is **warned, not thrown**. `onCreate` throwing
   * unregisters the half-built object, so a missing `default-floor` row —
   * a realm that does not ship the generic-objects pack — would take every
   * room in the world down with it. A room with no floor is a degradation;
   * a world that will not boot is not.
   */
  public async ensureFloor(): Promise<void> {
    if (this.noDefaultFloor) return;

    const existing = this.getFloor();
    if (existing) {
      // Authored wins. Resolve its ladder and leave everything else alone.
      if (MixinApi.isFloor(existing as unknown as Stuff)) {
        await (existing as unknown as Floor).resolveUnderfoot();
      }
      return;
    }

    const spec = this.floor;
    const path = spec?.template ?? TemplatePaths.defaultFloor;
    try {
      const minted = await StuffApi.clone<Stuff>(path);
      if (!MixinApi.isFloor(minted) || !MixinApi.isAdornment(minted)) {
        await StuffApi.destruct(minted);
        throw new Error(
          `'${path}' is not a Floor (it must compose FloorMixin and ` +
            `AdornmentMixin to be a room's ground)`,
        );
      }
      this.addFixture(minted, 'floor');
      const floor = minted as unknown as Floor;
      if (spec?.onGrade !== undefined) floor.setOnGrade(spec.onGrade);
      if (spec?.worked !== undefined) {
        floor.setWorked(spec.worked);
      } else {
        floor.setWorked(this.floorDefaults(floor.isOnGrade()).worked);
      }
      await floor.resolveUnderfoot();
    } catch (err) {
      // One warning per distinct cause, not per room: a world whose store
      // lacks the default-floor row produces the same failure for every
      // Place in it, and twenty identical lines hide the next real
      // warning rather than adding information. The first line names a
      // room so the cause is diagnosable.
      const cause = err instanceof Error ? err.message : String(err);
      if (warnedFloorFailures.has(cause)) return;
      warnedFloorFailures.add(cause);
      // ⚠⚠ `console.warn`, NOT `MudlogApi.warn` — measured, not chosen.
      // Mudlog resolves a recipient from the ambient command frame and
      // THROWS *"no recipient"* when there is none, and `onCreate`
      // runs inside the clone pipeline where there is no giver. So the
      // warning path would itself have thrown, unregistered the room, and
      // turned a floorless room into a failed clone — the exact failure
      // this catch exists to prevent. The `Avatar.reconcileMortalState`
      // and `MaturationProfile` precedent: an engine-level condition with
      // no audience goes to stderr.
      console.warn(
        `Place.ensureFloor: no floor for ` +
          `${this.getTemplatePath() ?? this.stuffId} — ${cause} ` +
          `(further rooms failing the same way are silent)`,
      );
    }
  }

  /**
   * Rung 4 of the floor's ladder — *what is a room of this kind floored
   * with, when nobody said?*
   *
   * Two dials and one rule: on grade it is the outdoor material and nobody
   * dressed it; indoors it is the indoor material and somebody laid it.
   * ⭐ Seeded literals at the call site (`wood/oak` — *boards* is the
   * census's most-claimed material by a wide margin — and `earth/loam`) so
   * the kernel works with no settings row present, the
   * `stormPuddleFreshWaterMaterialPath` precedent.
   *
   * ⚠ Takes `onGrade` rather than deriving it: the FLOOR owns that answer
   * (`FloorMixin.isOnGrade`, authored-or-derived), and a second derivation
   * here would be a second thing to keep in step. The plan's signature was
   * `floorDefaults()` returning `onGrade` too; this is the same decision
   * with the duplication removed.
   *
   * @hook Override on a Place subclass that knows its own kind — a
   *   ship's deck, a glasshouse, a cellar. None in this build needs to:
   *   the mine, the field, the wood and the cellar all reach rung 3 through
   *   their on-grade derivation, and the holodeck, the dorm and the Lounge
   *   take the indoor default.
   */
  public floorDefaults(onGrade: boolean): FloorDefaults {
    return {
      worked: !onGrade,
      materialPath: onGrade
        ? dialStr(
            AppSettingKeys.groundFloorOutdoorMaterialPath,
            '/stuff/idea/material/earth/loam',
          )
        : dialStr(
            AppSettingKeys.groundFloorIndoorMaterialPath,
            '/stuff/idea/material/wood/oak',
          ),
    };
  }

  /**
   * Detach from the owning Zone on destruct. Clears `locations`
   * membership and any coordinate-keyed indexes the zone maintains
   * (CartesianZone grid, SphericalZone focus index).
   *
   * `ExitableMixin.onDestruct` super-chains here after handling the
   * exit-side teardown. We chain to super in turn so
   * `AdornableMixin.onDestruct` (fixture teardown — wall sconces,
   * floors) runs before the chain bottoms out at `Stuff`
   * (which has no `onDestruct` of its own).
   */
  public override onDestruct(): void {
    const zone = this.getZone();
    if (zone && MixinApi.isLocationZone(zone)) {
      zone.removeLocation(this);
    }
    super.onDestruct();
  }
}


// Self-register as a top-level branch (the one sanctioned module-scope
// self-registration — see `Stuff._registerTopLevelBranch` for why the
// hierarchy's root invariant must populate at branch-module load, and
// `scripts/check-module-scope.ts`'s allowlist).
Stuff._registerTopLevelBranch(Place);

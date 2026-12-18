/**
 * check-location-classes — **`PersistentLocation` is the furnishing
 * archetypes' base, not the default room class.**
 *
 * The vocabulary is LOCATION, and it has two axes:
 *
 *   - the coordinate system — `Location` / `SphericalLocation`;
 *   - the instancing — plain (a row describing a KIND of place, minted
 *     many times) versus `Singleton…` (one row IS one place, and a
 *     second `clone()` is refused).
 *
 * `PersistentLocation` is neither axis: it is the INTERIOR SOMEBODY
 * FURNISHES — a `Location` that also carries `Persistable`,
 * `WarrenMember` and `Reserved`, because a tenant's goods land in it and
 * must survive.
 *
 * ⚠ It drifted into being the generic room class, and not through
 * carelessness: for a while it was the ONLY multi-instance location in
 * the game, so anything minted many-times-from-one-row had nowhere else
 * to go. It collected thirteen trade floors and three pieces of minted
 * scaffolding that way — and each of those got a persistence record for
 * free. `PersistableMixin.cleanupOnDestruct` fires with
 * `scope = getTemplatePath()`, so every reap wrote a `holder_snapshots`
 * row, and every landing in a building shared ONE scope: write-only
 * records nothing read back, on a path that reaps constantly.
 *
 * So the roster is ENUMERATED rather than inferred — the
 * `check-boundary-exemptions` discipline. Adding a row is a design
 * decision ("does a player furnish this?"), and it should be a diff a
 * reviewer sees, not a default anybody can fall into.
 *
 * CI-gating. The class-behaviour half (a minted location keeps no
 * record; the singleton opt-in) is unit-tested beside the classes.
 */

import { readFileSync, readdirSync, statSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { composesMixin, extendsAny, packSources, MUD } from "./pack-roots";
import { reaches } from "./check-mass";

const HERE = dirname(fileURLToPath(import.meta.url));
const CONTENT = join(HERE, "..", "..", "content");

const FURNISHABLE = "/platform/place/PersistentLocation";
const MINTED = "/platform/place/Location";
/**
 * ⭐ The room rung's permissive class (water-supply review, 2026-11-07):
 * an interior minted many times. Same discipline as `Location` — a row on
 * it is a KIND, and an authored interior belongs on `Hall`. ⚠ The NAME
 * `/platform/place/Room` once meant the singleton (see below); it came
 * back meaning one-of-many, and this roster is what keeps that honest.
 */
const MINTED_ROOM = "/platform/place/Room";
/** The kernel's own spatial-zone classes — the roots of the walk below. */
const ZONE_ROOTS = [
  "/platform/idea/zone/CartesianZone",
  "/platform/idea/zone/SphericalZone",
];

/**
 * ⚠⚠ **Which classes are ZONES is DERIVED, never listed.**
 *
 * A pack ships classes of its own — `trade-mining`'s `AuthoredWorking`
 * and `MineRoom` are rooms, and a pack may ship a ZONE just as easily.
 * An enumerated list here would quietly stop seeing them: the orphan
 * check, the unzoned-coords check and the named-door check would all
 * skip them, and each of those exists because a missing zone is a boot
 * error.
 *
 * ⚠ It was a pack zone that first proved this — `MineZone`, which
 * existed only because a pack cannot add a field to a kernel class.
 * `deposit` has since moved onto `SpatialZone` and that class is gone;
 * the derivation stays, because the next pack class is not going to
 * announce itself here either.
 *
 * "A pack must never require a kernel list edit" is the rule, and this is
 * what honouring it looks like in a gate: resolve the class file (the
 * pack's `src/` when the path is under a pack root, else the kernel
 * tree), read what it extends, and walk. Bounded, and the answer is a
 * fact about the code rather than a fact about this file.
 */
/**
 * The kernel's cartesian-room classes. A pack's own room class —
 * `trade-mining`'s `AuthoredWorking` and `MineRoom` — extends one of
 * these, and the same derivation finds them: a check that matched on the
 * NAME `Location` skipped every pack room silently, which is
 * how a gate becomes a gate-shaped comment.
 */
const CARTESIAN_ROOTS = [
  "/platform/place/Location",
  "/platform/place/Locale",
  "/platform/place/PersistentLocation",
  "/lib/place/Location",
];

/*
 * ⭐ `extendsAny` and `normalizePath` LIFTED to `pack-roots.ts`
 * (2026-10-05), at their second consumer (`check-location-graph`). The
 * walk is substrate — resolve the class file, read what it extends,
 * recurse through mixin calls — and two copies of it would drift in
 * exactly the way its own comment warns about.
 */

/** A spatial zone — kernel or a pack's own. */
function isZoneClass(classPath: string): boolean {
  return extendsAny(classPath, ZONE_ROOTS);
}

/** A cartesian room — kernel or a pack's own. */
function isCartesianClass(classPath: string): boolean {
  return extendsAny(classPath, CARTESIAN_ROOTS);
}

/**
 * Every row on the PERMISSIVE `Location` — a row that describes
 * a KIND of place, minted many times.
 *
 * ⚠⚠ This roster exists because the name is a **semantic trap across
 * branches**. `/platform/place/Location` used to be
 * `/platform/place/Room`, and it carried `SingletonMixin` — one row
 * WAS one place, and a second `clone()` was refused. This build flipped
 * the axis: the mixin SUBTRACTS (a class without it still backs a
 * singleton template through `StuffApi.singleton()`; a class with it can
 * back only singleton templates), so the unmarked name went to the
 * permissive class and authored places moved to
 * `Locale`.
 *
 * That means the SAME STRING names opposite things depending on which
 * branch you came from, and a merge that resolves cleanly by text will
 * silently strip the singleton guard off every authored place that
 * arrives on the old meaning. Nothing else would notice: a permissive
 * class serves a singleton row perfectly well right up until something
 * clones it twice.
 *
 * So the minted set is enumerated too. Three rows, and each is a KIND:
 * a venue archetype minted per venue, a corridor minted per floor, a
 * road segment minted as frontage fills. An authored place — a hub, a
 * hollow, a cookhouse — belongs on `Locale`.
 */
const MINTED_ROWS = [
  "test-fixtures/content/world/terminus/hills/hinkley-hills/lots/road-segment.yaml",
  "platform/content/platform/place/venue.yaml",
  "test-fixtures/content/world/terminus/city/mayfield-row/seznick-house/corridor.yaml",
  // A valley farmstead's yard (tracts build): a plain kind, one copy per
  // holding, keeping nothing.
  "test-fixtures/content/world/terminus/country/hearts-delight/farmstead/place/yard.yaml",
];

/**
 * Every row on `PersistentLocation`, and each is a room a PLAYER puts
 * their own goods in: the three shipped archetypes, a bought house's
 * rooms, a let unit's rooms.
 */
const FURNISHED = [
  // ⭐ The dorm room joined the roster in the base-class narrowing
  // (2026-09-30), and it joined by becoming what it always was: it now
  // `extends PersistentLocation`, whose own docstring had said for two
  // builds that *"`DormRoom` IS a room archetype … and it has been
  // carrying the correct composition all along"*. The warren assigns
  // its position at runtime, which is exactly what this list is for.
  "test-fixtures/content/world/terminus/eternal/duncan-hall/unit/room.yaml",
  "generic-objects/content/stuff/place/room/bathroom.yaml",
  "generic-objects/content/stuff/place/room/bedroom.yaml",
  "generic-objects/content/stuff/place/room/living.yaml",
  "test-fixtures/content/world/terminus/hills/hinkley-hills/house/indoors/bathroom.yaml",
  "test-fixtures/content/world/terminus/hills/hinkley-hills/house/indoors/hall.yaml",
  "test-fixtures/content/world/terminus/hills/hinkley-hills/house/indoors/kitchen.yaml",
  // ⭐ The scullery (water-supply W4): a bought house's room like its
  // kitchen — the washing, the sink, and the pipe that freezes.
  "test-fixtures/content/world/terminus/hills/hinkley-hills/house/indoors/scullery.yaml",
  "test-fixtures/content/world/terminus/hills/hinkley-hills/house/yard.yaml",
  // ⭐ The valley farmstead's barn (tracts build): the farm's store, where a
  // holder's goods are laid back down; its holding places every copy.
  "test-fixtures/content/world/terminus/country/hearts-delight/farmstead/place/barn.yaml",
  "test-fixtures/content/world/terminus/city/mayfield-row/seznick-house/place/bedroom.yaml",
  "test-fixtures/content/world/terminus/city/mayfield-row/seznick-house/place/hall.yaml",
  "test-fixtures/content/world/terminus/city/mayfield-row/seznick-house/place/main.yaml",
  // ⚠ The KITCHEN archetype, and its pack is misleading: it ships in
  // trade-cooking but it is one of the four D6 furnishing
  // archetypes — a HOME kitchen, whose whole point is the errand
  // collapse in the home you already live in. Its built-ins are the
  // landlord's and the cook pot is the tenant's. It is not a trade
  // floor, and a sweep by pack name took it for one until
  // `room-archetypes.test.ts` said otherwise.
  "trade-cooking/content/trade/cooking/place/kitchen.yaml",
];

export interface Row {
  file: string;
  cls: string;
  /** Does the row author a `coords:` block? */
  coords: boolean;
  /** `[direction, destination, door?, kind?]` for every authored exit. */
  exits: Array<[string, string, string?, string?]>;
  /** The row's authored cell, when it plots one (inline or block form). */
  xyz?: [number, number, number];
  /** The row's scalar `data:` fields (two-space keys), as written. */
  fields?: Record<string, string>;
}

/** Every shipped row's `class:`, keyed by its pack-relative path. */
export function shippedRows(contentDir: string = CONTENT): Row[] {
  const out: Row[] = [];
  if (!existsSync(contentDir)) return out;
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules") continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".yaml")) {
        const text = readFileSync(full, "utf8");
        const m = /^class:\s*(\S+)\s*$/m.exec(text);
        if (!m) continue;
        // ⭐ An ABSTRACT row is a kind, never a place (agent-taxonomy D4): it
        // plots nowhere and carries no persistence record of its own — its
        // instances do, and they are checked (cast-in-winter W8's warming hut).
        if (/^abstract:\s*true\s*$/m.test(text)) continue;
        // ⚠ Matched over the WHOLE file rather than a sliced `exits:`
        // block. A block regex has to say where the block ENDS, and JS
        // has no `\Z` — so a lookahead for the next top-level key
        // silently dropped every exit set that was the LAST field in its
        // row. `hush-mouth` parsed as having no exits at all, which is
        // exactly the row whose cross-zone pair this gate exists to
        // check. The shape below (four-space key, `destination:` on the
        // next line) is unambiguous on its own.
        const exits: Array<[string, string, string?, string?]> = [];
        const re = /^ {4}([A-Za-z0-9_-]+):[^\S\n]*\n[^\S\n]+destination:[^\S\n]*(\S+)/gm;
        let hit: RegExpExecArray | null;
        while ((hit = re.exec(text)) !== null) {
          // The exit's own block runs to the next 4-space key (or a
          // top-level/2-space key); its `door:` is in there if anywhere.
          const rest = text.slice(re.lastIndex);
          const end = rest.search(/^ {0,4}[A-Za-z0-9_-]+:/m);
          const block = end < 0 ? rest : rest.slice(0, end);
          const door = /^ {6}door:[^\S\n]*(\S+)/m.exec(block)?.[1];
          const kind = /^ {6}kind:[^\S\n]*(\S+)/m.exec(block)?.[1];
          exits.push([hit[1]!, hit[2]!, door, kind]);
        }
        const inline = /^ {2}coords:\s*\{([^}]*)\}/m.exec(text)?.[1];
        const block = /^ {2}coords:\s*\n((?: {4}[xyz]:.*\n?)+)/m.exec(text)?.[1];
        const src = inline ?? block ?? '';
        const num = (k: string): number | null => {
          const m = new RegExp(`\\b${k}:\\s*(-?\\d+(?:\\.\\d+)?)`).exec(src);
          return m ? Number(m[1]) : null;
        };
        const [cx, cy, cz] = [num('x'), num('y'), num('z')];
        out.push({
          file: full.slice(contentDir.length + 1),
          cls: m[1]!,
          /*
           * ⚠⚠ NO `$` anchor. `coords:` is authored BOTH ways — block
           * (`coords:\n    x: 0`) and inline (`coords: { x: 0, y: 0, z: 0 }`)
           * — and an end-of-line anchor sees only the first. Every
           * Rejection room is inline, so this check reported the whole
           * venue as unplotted while `unzonedCoords` had been silently
           * skipping every inline row since it was written. A detector
           * that matches one of two authored spellings is a detector
           * that is wrong half the time and never says so.
           */
          coords: /^ {2}coords:/m.test(text),
          exits,
          fields: scalarFields(text),
          ...(cx !== null && cy !== null ? { xyz: [cx, cy, cz ?? 0] as [number, number, number] } : {}),
        });
      }
    }
  };
  walk(contentDir);
  return out;
}

/** A row's two-space scalar keys (`  mintedBy: /x/y`), quotes stripped. */
function scalarFields(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of text.matchAll(/^ {2}([A-Za-z_][\w]*):[^\S\n]*([^\s#|>][^\n#]*?)[^\S\n]*(?:#.*)?$/gm)) {
    out[m[1]!] = m[2]!.replace(/^['"]|['"]$/g, '');
  }
  return out;
}

/** Rows on `cls` that the `roster` does not list, and vice versa. */
function against(
  rows: readonly Row[],
  cls: string,
  roster: readonly string[],
  subclassesCount = false,
): { unexpected: string[]; missing: string[] } {
  /*
   * ⚠⚠ **A SUBCLASS counts, and this read `r.cls === cls` until the
   * base-class narrowing (2026-09-30).** An exact string match on the
   * row's `class:` cannot see a class that EXTENDS the one named — so
   * when `DormRoom` became `extends PersistentLocation` (which
   * `PersistentLocation`'s own docstring had been asking for), the gate
   * said the row "no longer uses PersistentLocation" while it had just
   * started to.
   *
   * ⭐ Same blindness as the composition census, which reads rows and
   * not chains, and the same fix `check-mass` needed: follow the
   * `extends` clause, expanding module-local `const` bases.
   *
   * ⚠⚠ **Opt-in, and the other caller must NOT have it.** For
   * `PersistentLocation` a subclass is the same kind of thing. For
   * `Location` the subclass is the whole DISTINCTION:
   * `Locale`'s docstring says *"the mixin
   * SUBTRACTS, which is why this is the marked name"* — a singleton
   * row is exactly what the permissive-base check is not complaining
   * about. Following the chain there reported all 116 singleton rows
   * as offenders, which is how this flag came to exist.
   */
  const sources = packSources(CONTENT);
  const isA = (rowClass: string): boolean =>
    rowClass === cls ||
    (subclassesCount &&
      reaches(rowClass, `class ${cls.split("/").pop()!}`, sources));
  const on = rows.filter((r) => isA(r.cls)).map((r) => r.file);
  const listed = new Set(roster);
  return {
    unexpected: on.filter((f) => !listed.has(f)).sort(),
    missing: roster.filter((f) => !on.includes(f)).sort(),
  };
}

/** Every shipped `.yaml`, pack-relative — the directory census the
 *  orphaned-zone check reads. */
export function allYamlFiles(contentDir: string = CONTENT): string[] {
  const out: string[] = [];
  if (!existsSync(contentDir)) return out;
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules") continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".yaml")) out.push(full.slice(contentDir.length + 1));
    }
  };
  walk(contentDir);
  return out;
}

/** The findings: rows on `PersistentLocation` that are not in the roster. */
export function classify(rows: readonly Row[]): {
  unexpected: string[];
  missing: string[];
} {
  return against(rows, FURNISHABLE, FURNISHED, true);
}

/**
 * Zone rows that zone NOTHING.
 *
 * ⚠ `ZoneApi.resolveZoneForPath` walks TEMPLATE ancestry, so a zone row
 * zones the sibling directory that shares its name: `lots.yaml` zones
 * `lots/`. Rename or move that directory and the zone is still a
 * perfectly valid row — it just governs an empty path, and every room
 * that used to be inside it silently falls back to the enclosing zone.
 *
 * That is not cosmetic. These boundaries are what make a non-cardinal
 * exit legal (`Location.addExit` allows one only ACROSS a zone),
 * so an orphaned zone re-arms a throw on a door that has worked for
 * months — and it re-arms it in the world, not in a suite, because a
 * fixture that omits zone rows skips the rule entirely. It has happened
 * twice: `seznick-house/rooms.yaml` was left behind by the branch-
 * directory sort while its rooms moved to `place/`.
 */
export function orphanedZones(rows: readonly Row[], files: readonly string[]): string[] {
  // Every ANCESTOR directory, not just immediate parents: a zone governs
  // its whole subtree, so `duncan-hall.yaml` is doing its job even when
  // every room underneath sits in `duncan-hall/place/`.
  const dirs = new Set<string>();
  for (const f of files) {
    let d = f.slice(0, f.lastIndexOf("/"));
    while (d.includes("/")) {
      dirs.add(d);
      d = d.slice(0, d.lastIndexOf("/"));
    }
    if (d) dirs.add(d);
  }
  return rows
    .filter((r) => isZoneClass(r.cls))
    .map((r) => r.file.replace(/\.yaml$/, ""))
    .filter((stem) => !dirs.has(stem))
    .sort();
}

/**
 * ⚠⚠ **A cartesian row with `coords:` and no `CartesianZone` over it.**
 *
 * `Location.setCoords` calls `zone.addLocation`, so a row that
 * authors coordinates in a directory no spatial zone covers throws at
 * HYDRATE — and if the row is in a pack's `boot:` list, that is a FATAL
 * boot error rather than a warning.
 *
 * It is a merge hazard, not a typo, which is why it is worth a gate:
 * a `coords:` block on a row whose class never read it is inert data
 * nobody notices. Move that row to `Locale` — as the residences build did
 * for three trade floors — and the dead block becomes LIVE, in a
 * directory that never needed a zone before. Nothing else notices until a
 * boot. (`PersistentLocation` was such a class until the place taxonomy,
 * cleanliness B53; it is on the grid now, but its HOLDING lays it out, so
 * its rows still author no coords.)
 *
 * Three rows shipped in exactly that state and the metal-chain build
 * found them by booting: `trade-distilling`'s cash-and-carry,
 * `trade-farming`'s packing floor, and (by the sibling rule below) the
 * Seznick House lobby.
 *
 * The fix is usually to DELETE the coords — a standalone floor reached
 * by a cross-zone exit is in no grid, and `{0,0,0}` meant nothing — not
 * to invent a zone for one room.
 */
export function unzonedCoords(rows: readonly Row[]): string[] {
  const zones = new Set(
    rows.filter((r) => isZoneClass(r.cls)).map((r) => stemOf(r.file)),
  );
  return rows
    .filter((r) => isCartesianClass(r.cls) && r.coords)
    .filter((r) => !ancestorsOf(stemOf(r.file)).some((a) => zones.has(a)))
    .map((r) => r.file)
    .sort();
}

/**
 * ⭐⭐⭐ **EVERY LOCATION PLOTS ON SOME COORDINATE SYSTEM.**
 *
 * A hard rule, stated by the user and enforced here rather than
 * remembered. A cartesian row must declare `coords:` under a covering
 * spatial zone — **and the only exception is a location whose position a
 * warren or floorplan assigns dynamically.**
 *
 * ⚠⚠ The reason it needs a gate is that the failure is INVISIBLE.
 * `Location.setCoords` is the only path by which an authored
 * row joins a zone, so a row with no coords is not sitting at the
 * origin — it is in no grid at all, and it silently inherits nothing a
 * zone carries: no `address` and therefore no Locality, no
 * `atmosphere.*` override, no celestial profile, no `suppressesMagic`,
 * no `stocks`/`favours`/`blessingOdds`, no `deposit`. Nothing throws.
 * Nothing logs. Sixteen rooms were in that state — every trade floor in
 * the repo, plus a showroom with a door onto a named avenue — and all of
 * them read as fine, because nothing they had lost had been asked for
 * yet.
 *
 * ⭐ The exception set is NOT a new list: it is `MINTED_ROWS` +
 * `FURNISHED`, both already enumerated above and both already meaning
 * *"a programme stamps this row's position, not an author"*. A row that
 * wants an exemption has to argue its way onto one of those, where the
 * question asked is the design question — *is this a KIND of place?* /
 * *does a player furnish this?* — and not *is the linter complaining?*
 */
/**
 * Rows a WARREN places at runtime — the plot rule's own exemption list.
 *
 * ⚠ It is separate from `MINTED_ROWS` on purpose: that roster answers a
 * different question (*which rows are on plain `Location`*) and
 * is asserted to be exactly those, so a row on any other class cannot
 * join it. This one answers *who stamps the cell* and is class-agnostic.
 *
 * The first four are the mine's working TYPES — a face, a fall, a
 * junction, a stope. `MineWarren.carve()` clones one per cell and
 * `placeInGrid` stamps the coordinates, which is precisely the
 * warren-manages-them-dynamically case.
 *
 * ⭐ The dorm CORRIDOR and the LOUNGE are minted the same way: a corridor
 * per live floor takes the cell its `down` stair says it is in
 * (`Location.plotBesideNeighbour`, from `CirculationWarren.ensureNode`), and a
 * lounge satellite the cell off its host its star direction names
 * (`LoungeWarren.wireHubExit`). Both joined `Location` from bare `Place`
 * in the place taxonomy (cleanliness B53).
 *
 * ⭐ The FIELD is the same case reached from the
 * other side. `HoldingWarren.admitPlot` clones one per `plot` and hangs
 * it off the holding's floorplan; a holding's rooms are not on the
 * street's grid (*a lot's room is NOT on the street's grid* — the
 * residences rule), so there is no cell for a row to author.
 *
 * ⚠ Worth being precise about, because the exemption is not "a field has
 * no position": a field's position on the SOIL field is `groundSpot`,
 * stamped at plot time from where the plotter was standing, which is
 * what makes surveying before you commit predict anything. It is
 * assigned at runtime by the act, which is exactly what this roster is
 * for.
 *
 * ⭐ The last three are the COLUMN's bands (underwater D5): the
 * `ColumnWarren` clones one per band under a deep water and stamps it a
 * cell below its surface, so a band row is a KIND of depth, never a
 * place an author positions. *
 * (A plan's rooms — a house's, a smack's — are no longer here: every copy
 * is a zone of its own, so they author their cells and `copyDeclarations`
 * rule 4 judges them; zone-instancing.)
 */
export const WARREN_PLACED = [
  "test-fixtures/content/world/terminus/hills/rejection/ferrow/face.yaml",
  "test-fixtures/content/world/terminus/hills/rejection/ferrow/fall.yaml",
  "test-fixtures/content/world/terminus/hills/rejection/ferrow/junction.yaml",
  "test-fixtures/content/world/terminus/hills/rejection/ferrow/stope.yaml",
  "trade-farming/content/trade/farming/place/tract.yaml",
  "water/content/system/water/place/band/bed.yaml",
  "water/content/system/water/place/band/dark.yaml",
  "water/content/system/water/place/band/lit.yaml",
  "test-fixtures/content/world/terminus/eternal/duncan-hall/place/corridor.yaml",
  "panterasbox-lounge/content/world/lounge/place/lounge.yaml",
];

/**
 * Rows minted as a FRAME OF THEIR OWN — the place is its frame's origin,
 * with no neighbour on any grid (the place taxonomy, cleanliness B53:
 * every place but the void has coordinates). A circle's floor is the
 * circle; a tombstone stands alone where an offlined extent stood, with
 * one exit out. Nothing assigns a cell because there is no other cell.
 */
export const OWN_FRAME = [
  "platform/content/platform/place/sandbox/CircleFloor.yaml",
  "platform/content/platform/place/tombstone.yaml",
  // ⭐ The river build (D5, D38): a reach patch and a stop are each the one
  // place in a zone of their own, minted with them at a position on the
  // line — the origin of their own frame, as a circle's floor is.
  "water/content/system/water/place/reach/patch/water.yaml",
  "water/content/system/water/place/reach/stop/water.yaml",
  "water/content/system/water/place/reach/bank/ground.yaml",
];

export function unplottedLocations(rows: readonly Row[]): string[] {
  const exempt = new Set<string>([...MINTED_ROWS, ...FURNISHED, ...WARREN_PLACED, ...OWN_FRAME]);
  const zones = new Set(
    rows.filter((r) => isZoneClass(r.cls)).map((r) => stemOf(r.file)),
  );
  // ⭐ A plan's rows are judged by `copyDeclarations` rule 4, with NO
  // roster: every copy is a zone of its own, so its rows author their cells.
  const underCopy = copiedRowFiles(rows);
  return rows
    .filter((r) => isCartesianClass(r.cls) && !exempt.has(r.file) && !underCopy.has(r.file))
    .filter(
      (r) =>
        !r.coords ||
        !ancestorsOf(stemOf(r.file)).some((a) => zones.has(a)),
    )
    .map((r) => r.file)
    .sort();
}

/* ── zone-instancing D10: what content says about copies ─────────── */

/** The kernel class every copied zone row's class is (or extends). */
const MINTED_ZONE = "/platform/idea/zone/MintedZone";
/** The capability a warren composes to mint copies. */
const ZONE_MINTING = "ZoneMintingMixin";

/** A zone row whose instances are copies. */
function isMintedZoneClass(classPath: string): boolean {
  return extendsAny(classPath, [MINTED_ZONE]);
}

const mintingCache = new Map<string, boolean>();
let mintingSources: ReturnType<typeof packSources> | null = null;
/** A warren class that mints copies (composes `ZoneMintingMixin`). */
function isZoneMintingClass(classPath: string): boolean {
  mintingSources ??= packSources();
  return composesMixin(classPath, ZONE_MINTING, mintingSources, mintingCache);
}

/**
 * The two closed vocabularies, read off the mixin's own source (a script
 * does not import the mudlib) — so a word added there is a word this gate
 * accepts, with no second list.
 */
function vocabulary(name: "ZONE_NAMINGS" | "COPY_JOINS"): string[] {
  const src = readFileSync(join(MUD, "lib", "place", "ZoneMinting.ts"), "utf8");
  const m = new RegExp(`export const ${name} = \\[([^\\]]*)\\]`).exec(src);
  if (!m) throw new Error(`check-location-classes: ${name} not found in ZoneMinting.ts`);
  return [...m[1]!.matchAll(/'([^']+)'/g)].map((x) => x[1]!);
}

/** Every row file that lies under a COPIED zone row (a MintedZone). */
function copiedRowFiles(rows: readonly Row[]): Set<string> {
  const minted = new Set(
    rows.filter((r) => isMintedZoneClass(r.cls)).map((r) => templatePathOf(r.file)),
  );
  const zones = new Set(rows.filter((r) => isZoneClass(r.cls)).map((r) => templatePathOf(r.file)));
  const out = new Set<string>();
  for (const r of rows) {
    if (!isCartesianClass(r.cls)) continue;
    const nearest = ancestorsOf(templatePathOf(r.file)).find((a) => zones.has(a));
    if (nearest !== undefined && minted.has(nearest)) out.add(r.file);
  }
  return out;
}

/**
 * ⭐⭐ **What content says about copies is checked** (zone-instancing D10).
 * Four rules, errors with no ceiling:
 *
 * 1. a zone row whose class is a `MintedZone` authors `mintedBy`, naming a
 *    row whose class composes `ZoneMintingMixin`;
 * 2. a warren row whose class composes it authors `zoneNaming` and `joins`
 *    from the closed vocabularies, and once it has a plan (its own
 *    `extent`, or a row whose `warren:` names it) some zone row names it;
 * 3. a plan owner — such a warren row with an `extent`, or a row whose
 *    `warren:` names one — has an `extent` that is a `MintedZone` row
 *    copied by that warren;
 * 4. every location row under a `MintedZone` row authors `coords:` (bar
 *    `OWN_FRAME`, a moving place seated by its zone) — a copy is a zone of
 *    its own, so its rows say where they stand on its grid;
 * 5. an authored ship (a row naming a minting warren and lying somewhere —
 *    `expanse`, `line` or `berth`) authors `serial`: one word, unique among
 *    the ships of that warren, naming no row under her extent.
 *
 * The runtime holds the same line (`ZoneMintingMixin.wakeCopyZone` throws
 * on an undeclared row; `MintedZone` refuses a room on the row itself);
 * this is the half that fails before anything boots.
 */
export function copyDeclarations(rows: readonly Row[]): string[] {
  const out: string[] = [];
  const byPath = new Map<string, Row>();
  for (const r of rows) byPath.set(templatePathOf(r.file), r);
  const namings = vocabulary("ZONE_NAMINGS");
  const joins = vocabulary("COPY_JOINS");
  const minters = rows.filter((r) => isZoneMintingClass(r.cls));
  const mintedZones = rows.filter((r) => isMintedZoneClass(r.cls));
  const namedBy = new Set(mintedZones.map((z) => z.fields?.mintedBy ?? ""));

  // 1.
  for (const z of mintedZones) {
    const by = z.fields?.mintedBy;
    if (!by) {
      out.push(`${z.file}: a copied zone (MintedZone) names the warren that copies it (mintedBy)`);
      continue;
    }
    const w = byPath.get(by);
    if (!w) out.push(`${z.file}: mintedBy '${by}' is no row`);
    else if (!isZoneMintingClass(w.cls)) {
      out.push(`${z.file}: mintedBy '${by}' is ${w.cls}, which mints no zones (no ${ZONE_MINTING})`);
    }
  }
  // 2. and 3. (the warren's own plan)
  for (const w of minters) {
    const path = templatePathOf(w.file);
    const f = w.fields ?? {};
    if (!namings.includes(f.zoneNaming ?? "")) {
      out.push(`${w.file}: zoneNaming '${f.zoneNaming ?? ""}' is not one of ${namings.join(", ")}`);
    }
    if (!joins.includes(f.joins ?? "")) {
      out.push(`${w.file}: joins '${f.joins ?? ""}' is not one of ${joins.join(", ")}`);
    }
    // A warren with a plan — its own `extent`, or a row whose `warren:`
    // names it — copies a zone, and that zone row says so.
    const hasPlan = Boolean(f.extent) || rows.some((r) => r.fields?.warren === path && r.fields?.extent);
    if (hasPlan && !namedBy.has(path)) {
      out.push(`${w.file}: copies a plan and no zone row names it (mintedBy)`);
    }
    if (f.extent) planExtentFinding(w.file, path, f.extent, byPath, out);
  }
  // 3. (a plan on a row that names its warren — a ship kind)
  for (const r of rows) {
    const f = r.fields ?? {};
    if (!f.warren || !f.extent) continue;
    const w = byPath.get(f.warren);
    if (!w || !isZoneMintingClass(w.cls)) continue;
    planExtentFinding(r.file, f.warren, f.extent, byPath, out);
  }
  // 5. An authored ship — a row that names a minting warren and lies
  //    somewhere (`expanse`, `line` or `berth`) — is keyed by her serial.
  const serials = new Map<string, Map<string, string>>();
  for (const r of rows) {
    const f = r.fields ?? {};
    if (!f.warren || !(f.expanse || f.line || f.berth)) continue;
    const w = byPath.get(f.warren);
    if (!w || !isZoneMintingClass(w.cls)) continue;
    const serial = f.serial ?? "";
    if (!/^[a-z0-9][a-z0-9-]*$/.test(serial)) {
      out.push(`${r.file}: an authored ship names her serial — one lower-case word her copy is named by (serial:), got '${serial}'`);
      continue;
    }
    const seen = serials.get(f.warren) ?? new Map<string, string>();
    serials.set(f.warren, seen);
    const other = seen.get(serial);
    if (other !== undefined) out.push(`${r.file}: serial '${serial}' is ${other}'s too — two ships of one warren cannot share a name`);
    else seen.set(serial, r.file);
    const extent = (f.extent ?? "").replace(/\/+$/, "");
    if (extent && byPath.has(`${extent}/${serial}`)) {
      out.push(`${r.file}: serial '${serial}' names a row under her extent ('${extent}/${serial}') — her copy would shadow it`);
    }
  }

  // 4.
  const ownFrame = new Set(OWN_FRAME);
  for (const file of copiedRowFiles(rows)) {
    const r = rows.find((x) => x.file === file)!;
    if (!r.coords && !ownFrame.has(file)) {
      out.push(`${file}: a room of a copied plan authors its cell on the copy's grid (coords:)`);
    }
  }
  return out.sort();
}

function planExtentFinding(
  file: string,
  minter: string,
  extent: string,
  byPath: Map<string, Row>,
  out: string[],
): void {
  const z = byPath.get(extent.replace(/\/+$/, ""));
  if (!z) out.push(`${file}: its plan's extent '${extent}' is no row — a plan's extent is its zone row`);
  else if (!isMintedZoneClass(z.cls)) {
    out.push(`${file}: its plan's extent '${extent}' is ${z.cls}, not a copied zone (MintedZone)`);
  } else if (z.fields?.mintedBy !== minter) {
    out.push(`${file}: its plan's zone '${extent}' is copied by '${z.fields?.mintedBy ?? ""}', not '${minter}'`);
  }
}

/**
 * The census (D10): plan rows still exempt from the plot rule — rows on a
 * roster under a plan's extent that author no cell. Gated at its ceiling;
 * it reaches zero when the last plan (the smack's, B1) is declared.
 */
export const PLAN_ROWS_UNPLOTTED_CEILING = 0;

export function unplottedPlanRows(rows: readonly Row[]): string[] {
  const extents = new Set<string>();
  for (const r of rows) {
    const f = r.fields ?? {};
    if (f.extent && (f.warren || isZoneMintingClass(r.cls))) extents.add(f.extent.replace(/\/+$/, ""));
  }
  const exempt = new Set<string>([...MINTED_ROWS, ...FURNISHED, ...WARREN_PLACED]);
  return rows
    .filter((r) => exempt.has(r.file) && !r.coords)
    .filter((r) => {
      const p = templatePathOf(r.file);
      return [...extents].some((e) => p === e || p.startsWith(`${e}/`));
    })
    .map((r) => r.file)
    .sort();
}

/**
 * ⚠⚠ **A NON-CARDINAL exit between two rows in the same zone.**
 *
 * `Location.addExit` admits a non-cardinal direction only
 * ACROSS a zone boundary — the rule that guarantees a grid exit has a
 * known inverse. A named door (`out`, `house`, `unit-3`) between two
 * rooms the same zone covers therefore THROWS at hydrate, and again a
 * `boot:` entry turns that into a fatal boot error.
 *
 * The same merge shape produces it: a row moves onto a cartesian class,
 * or a zone row is renamed away from the directory it governed, and a
 * named door that was legal yesterday is not today. The fix is a zone
 * boundary where the authorship of the space genuinely changes (a
 * building's ground floor is not the street), never re-spelling the door
 * as a compass point it does not mean.
 */
export function sameZoneNamedExits(rows: readonly Row[]): string[] {
  // ⚠ Zones keyed by TEMPLATE path, not by the pack-relative file stem —
  // the two differ by the `<pack>/content` prefix, and comparing one
  // against the other made this check answer "no zone anywhere" for
  // every row in the repo. A gate that never fires reads exactly like a
  // gate that passes.
  const zones = new Set(
    rows.filter((r) => isZoneClass(r.cls)).map((r) => templatePathOf(r.file)),
  );
  const byPath = new Map<string, Row>();
  for (const r of rows) byPath.set(templatePathOf(r.file), r);
  const zoneOf = (templatePath: string): string | null =>
    ancestorsOf(templatePath).find((a) => zones.has(a)) ?? null;
  const out: string[] = [];
  for (const r of rows) {
    if (!isCartesianClass(r.cls)) continue;
    const here = zoneOf(templatePathOf(r.file));
    if (here === null) continue;
    for (const [dir, dest] of r.exits) {
      if (CARDINALS.has(dir)) continue;
      const target = byPath.get(dest);
      if (!target || !isCartesianClass(target.cls)) continue;
      if (zoneOf(dest) === here) {
        out.push(`${r.file}  '${dir}' → ${dest}  (both in ${here})`);
      }
    }
  }
  return out.sort();
}

/** The ten canonical cardinals, mirrored from `NavigationApi` (a script does not import the mudlib). */
const CARDINALS = new Set([
  "north", "south", "east", "west",
  "northeast", "northwest", "southeast", "southwest",
  "up", "down",
]);

/** `pack/content/world/x/y.yaml` → `pack/content/world/x/y`. */
function stemOf(file: string): string {
  return file.replace(/\.yaml$/, "");
}

/** `pack/content/world/x/y.yaml` → `/world/x/y` (the template path). */
function templatePathOf(file: string): string {
  const i = file.indexOf("/content/");
  return i < 0 ? "/" + stemOf(file) : stemOf(file.slice(i + "/content".length));
}

/** Every ancestor stem of a path, nearest first. */
function ancestorsOf(path: string): string[] {
  const out: string[] = [];
  let p = path;
  while (p.includes("/")) {
    p = p.slice(0, p.lastIndexOf("/"));
    if (p) out.push(p);
  }
  return out;
}

/** The findings: rows on the permissive `Location` or `Room`. */
export function classifyMinted(rows: readonly Row[]): {
  unexpected: string[];
  missing: string[];
} {
  const minted = rows.filter((r) => r.cls === MINTED || r.cls === MINTED_ROOM);
  return against(
    minted.map((r) => ({ ...r, cls: MINTED })),
    MINTED,
    MINTED_ROWS,
  );
}

/** A cardinal's grid offset — the static twin of `NavigationApi.directionOffset`. */
const OFFSETS: Readonly<Record<string, [number, number, number]>> = {
  north: [0, 1, 0], south: [0, -1, 0], east: [1, 0, 0], west: [-1, 0, 0],
  northeast: [1, 1, 0], northwest: [-1, 1, 0], southeast: [1, -1, 0], southwest: [-1, -1, 0],
  up: [0, 0, 1], down: [0, 0, -1],
};
const OPPOSITE: Readonly<Record<string, string>> = {
  north: 'south', south: 'north', east: 'west', west: 'east',
  northeast: 'southwest', southwest: 'northeast', northwest: 'southeast', southeast: 'northwest',
  up: 'down', down: 'up',
};

/**
 * ⭐⭐ **A way inside one zone that is not true to the grid** (boundary build,
 * D8 — every way, owner's call 2026-11-10). Every room of a zone is one cell,
 * so every shared face is the same size and a way between two rooms of one
 * zone is a place where two cells MEET: the far row's coords are this row's
 * plus the direction's offset (ADJACENT), and a way back, if the far row
 * authors one, is the OPPOSITE direction. A door, a window or a curtain in
 * the way changes nothing about where the cells meet. Across zones a way is
 * a threshold and nothing is checked. The third rule (the opening fits the
 * face) is the runtime's — `Location.edgeRefusal` — because it needs the
 * kind rows' resolved `extends:` chain and the zone's cell size.
 */
export function wayEdges(rows: readonly Row[]): string[] {
  const zones = new Set(
    rows.filter((r) => isZoneClass(r.cls)).map((r) => templatePathOf(r.file)),
  );
  const byPath = new Map<string, Row>();
  for (const r of rows) byPath.set(templatePathOf(r.file), r);
  const zoneOf = (templatePath: string): string | null =>
    ancestorsOf(templatePath).find((a) => zones.has(a)) ?? null;
  // Every plotted room's cell, by zone — what a track may not cross.
  const cells = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!isCartesianClass(r.cls) || !r.xyz) continue;
    const z = zoneOf(templatePathOf(r.file));
    if (z === null) continue;
    if (!cells.has(z)) cells.set(z, new Set());
    cells.get(z)!.add(r.xyz.join(','));
  }
  const out: string[] = [];
  for (const r of rows) {
    if (!isCartesianClass(r.cls) || !r.xyz) continue;
    const herePath = templatePathOf(r.file);
    const here = zoneOf(herePath);
    if (here === null) continue;
    for (const [dir, dest, door, kind] of r.exits) {
      const target = byPath.get(dest);
      if (!target || !isCartesianClass(target.cls) || !target.xyz) continue;
      if (zoneOf(dest) !== here) continue;
      const off = OFFSETS[dir];
      if (!off) continue; // a named way inside a zone is sameZoneNamedExits'
      const [x, y, z] = r.xyz;
      const [tx, ty, tz] = target.xyz;
      const [dx, dy, dz] = [tx - x, ty - y, tz - z];
      const where = `${r.file}  '${dir}' → ${dest}`;
      if (kind === TRACK_KIND) {
        if (door) {
          out.push(`${where}: a track crosses open ground, and nothing can hang in it (${door})`);
          continue;
        }
        if (off[2] !== 0) {
          if (Math.sign(dz) !== Math.sign(off[2])) {
            out.push(`${where}: a track ${dir} must go ${dir} (the far height is ${dz >= 0 ? '+' : ''}${dz})`);
            continue;
          }
        } else {
          // A compass word over open country is a BEARING: the ground
          // bearing to the far cell rounds to it (within 22.5°).
          const want = Math.atan2(off[1], off[0]);
          const got = Math.atan2(dy, dx);
          const diff = Math.abs(((got - want + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
          if ((dx === 0 && dy === 0) || diff > Math.PI / 8 + 1e-9) {
            out.push(`${where}: the far cell (${tx},${ty},${tz}) lies ${Math.round((got * 180) / Math.PI)}° from east of (${x},${y},${z}), not ${dir}`);
            continue;
          }
          const steps = Math.max(Math.abs(dx), Math.abs(dy));
          for (let i = 1; i < steps; i++) {
            const cx = x + Math.round((i * dx) / steps);
            const cy = y + Math.round((i * dy) / steps);
            const cz = z + Math.round((i * dz) / steps);
            if ((cx !== tx || cy !== ty) && cells.get(here)?.has(`${cx},${cy},${cz}`)) {
              out.push(`${where}: a room stands in the way at (${cx},${cy},${cz}) — a track runs over open ground`);
              break;
            }
          }
        }
      } else if (dx !== off[0] || dy !== off[1] || dz !== off[2]) {
        out.push(
          `${where}: the far cell is (${tx},${ty},${tz}), not the cell ${dir} of (${x},${y},${z}) ` +
            `(a long walk over open ground is a \`kind: ${TRACK_KIND}\` on both ends)`,
        );
        continue;
      }
      const backs = target.exits.filter(([, bdest]) => bdest === herePath);
      if (backs.length > 0 && !backs.some(([bdir]) => bdir === OPPOSITE[dir])) {
        out.push(
          `${where}: the far side's way back is '${backs.map(([d]) => d).join("', '")}', ` +
            `and it must be '${OPPOSITE[dir]}'`,
        );
      }
    }
  }
  return out.sort();
}

/** The exit kind that crosses open ground (`Exit.spansOpenGround`). */
const TRACK_KIND = '/platform/idea/exits/track';

function main(): void {
  const rows = shippedRows();
  const orphans = orphanedZones(rows, allYamlFiles());
  const unzoned = unzonedCoords(rows);
  const unplotted = unplottedLocations(rows);
  const namedSameZone = sameZoneNamedExits(rows);
  const badEdges = wayEdges(rows);
  const copies = copyDeclarations(rows);
  const planUnplotted = unplottedPlanRows(rows);
  const mint = classifyMinted(rows);
  const { unexpected, missing } = classify(rows);
  if (
    unexpected.length === 0 &&
    missing.length === 0 &&
    mint.unexpected.length === 0 &&
    mint.missing.length === 0 &&
    orphans.length === 0 &&
    unzoned.length === 0 &&
    unplotted.length === 0 &&
    namedSameZone.length === 0 &&
    badEdges.length === 0 &&
    copies.length === 0 &&
    planUnplotted.length <= PLAN_ROWS_UNPLOTTED_CEILING
  ) {
    console.log(
      `check-location-classes: ok — ${FURNISHED.length} rows on ` +
        `PersistentLocation, every one a room somebody furnishes; ` +
        `${MINTED_ROWS.length} on Location, every one a KIND; ` +
        `every zone row zones something; every cartesian row PLOTS on a ` +
        `coordinate system; every row's coords and named doors are legal; every way inside a ` +
        `zone joins adjacent cells through opposite sides; every copied zone ` +
        `is declared; ${planUnplotted.length} plan row(s) still unplotted ` +
        `(ceiling ${PLAN_ROWS_UNPLOTTED_CEILING}).`,
    );
    return;
  }
  if (copies.length > 0) {
    console.error(
      `\ncheck-location-classes: ${copies.length} finding(s) about COPIES ` +
        `(zone-instancing D10). A zone a warren copies says so (class ` +
        `MintedZone, mintedBy), the warren says how it names and joins its ` +
        `copies (zoneNaming, joins), a plan's extent is its zone row, and ` +
        `every room of a copied plan authors its cell:`,
    );
    for (const f of copies) console.error(`  ✗ ${f}`);
  }
  if (planUnplotted.length > PLAN_ROWS_UNPLOTTED_CEILING) {
    console.error(
      `\ncheck-location-classes: ${planUnplotted.length} plan row(s) author no ` +
        `cell, above the ceiling of ${PLAN_ROWS_UNPLOTTED_CEILING}. The count may ` +
        `fall, never rise — declare the plan's zone a MintedZone and give its ` +
        `rows their cells:`,
    );
    for (const f of planUnplotted) console.error(`  ✗ ${f}`);
  }
  if (badEdges.length > 0) {
    console.error(
      `\ncheck-location-classes: ${badEdges.length} way(s) inside a zone are ` +
        `not true to the grid. Two rooms of one zone meet where their cells ` +
        `are ADJACENT, through OPPOSITE sides — the runtime installs such a ` +
        `way UNBUILT and tells the author ` +
        `(\`Location.edgeRefusal\`). Fix: move a room to the adjacent cell, ` +
        `name the way back the opposite direction, or make it a threshold ` +
        `into another zone:`,
    );
    for (const f of badEdges) console.error(`  ✗ ${f}`);
  }
  if (unzoned.length > 0) {
    console.error(
      `\ncheck-location-classes: ${unzoned.length} cartesian row(s) author ` +
        `\`coords:\` with NO CartesianZone over them. \`setCoords\` calls ` +
        `\`zone.addLocation\`, so these throw at hydrate — and a row in a ` +
        `pack's \`boot:\` list turns that into a FATAL boot error.\n\n` +
        `  ⚠ Usually the block is dead data that came alive: a row ` +
        `moved onto a class that reads \`coords:\` (\`Locale\`).\n\n` +
        `  ⚠⚠ GIVE IT A ZONE. An earlier revision of this message said to ` +
        `delete the coords instead, and that advice was taken and was ` +
        `WRONG: coords are the MEMBERSHIP operation, so deleting them ` +
        `does not unbreak the room, it un-houses it — out of the grid and ` +
        `out of every zone-carried field. Every location plots on some ` +
        `coordinate system:`,
    );
    for (const f of unzoned) console.error(`  ✗ ${f}`);
  }
  if (unplotted.length > 0) {
    console.error(
      `\ncheck-location-classes: ${unplotted.length} location row(s) do NOT ` +
        `PLOT — no \`coords:\`, or no CartesianZone covering them.\n\n` +
        `  ⭐ Every location plots on some coordinate system. ` +
        `\`setCoords\` is the only way an authored row joins a zone, so a ` +
        `row without coords is not at the origin — it is in NO GRID, and ` +
        `it silently inherits nothing a zone carries: no address and so ` +
        `no Locality, no atmosphere override, no celestial profile, no ` +
        `stocks, no deposit. Nothing throws and nothing logs.\n\n` +
        `  ⚠ The ONLY exemption is a position a warren or floorplan ` +
        `assigns at runtime, and that is not a flag on the row — add it ` +
        `to MINTED_ROWS or FURNISHED in this file, where the question ` +
        `asked is "is this a KIND of place?" / "does a player furnish ` +
        `this?" and a reviewer sees the diff:`,
    );
    for (const f of unplotted) console.error(`  ✗ ${f}`);
  }
  if (namedSameZone.length > 0) {
    console.error(
      `\ncheck-location-classes: ${namedSameZone.length} NON-CARDINAL ` +
        `exit(s) between rows the SAME zone covers. ` +
        `\`Location.addExit\` admits a named direction only ` +
        `ACROSS a zone boundary — the rule that guarantees a grid exit ` +
        `has a known inverse — so these throw at hydrate.\n\n` +
        `  ⚠ Add a zone where the authorship of the space genuinely ` +
        `changes (a building's ground floor is not the street). Do NOT ` +
        `re-spell the door as a compass point it does not mean:`,
    );
    for (const f of namedSameZone) console.error(`  ✗ ${f}`);
  }
  if (orphans.length > 0) {
    console.error(
      `\ncheck-location-classes: ${orphans.length} zone row(s) zone NOTHING ` +
        `— no shipped row lives in the sibling directory they name. A zone ` +
        `governs the directory that shares its name, so this one governs an ` +
        `empty path and every room that used to be inside it has fallen ` +
        `back to the enclosing zone. Rename the zone row to match the ` +
        `directory, or delete it:`,
    );
    for (const f of orphans) console.error(`  ✗ ${f}.yaml`);
  }
  if (mint.unexpected.length > 0) {
    console.error(
      `\ncheck-location-classes: ${mint.unexpected.length} row(s) use the ` +
        `PERMISSIVE ${MINTED} (or ${MINTED_ROOM}) without being a minted KIND.\n\n` +
        `  ⚠ If these arrived from a branch where this class was named ` +
        `Room and carried SingletonMixin, they are AUTHORED PLACES and ` +
        `the merge has silently stripped their singleton guard. They ` +
        `want /platform/place/Locale (an interior: Hall). Only a row ` +
        `that describes a KIND of place, minted many times, belongs ` +
        `here — and it goes in the roster in this file:`,
    );
    for (const f of mint.unexpected) console.error(`  ✗ ${f}`);
  }
  if (mint.missing.length > 0) {
    console.error(
      `\ncheck-location-classes: ${mint.missing.length} roster row(s) no ` +
        `longer use ${MINTED}. If that is deliberate, drop them from the ` +
        `roster in this file:`,
    );
    for (const f of mint.missing) console.error(`  ✗ ${f}`);
  }
  if (unexpected.length > 0) {
    console.error(
      `\ncheck-location-classes: ${unexpected.length} row(s) use ` +
        `PersistentLocation without being furnished by anybody. That class ` +
        `carries a persistence record; a room nobody furnishes wants a ` +
        `plain Location (minted) or Locale ` +
        `(one row = one place), with durability on its fixtures:`,
    );
    for (const f of unexpected) console.error(`  ✗ ${f}`);
  }
  if (missing.length > 0) {
    console.error(
      `\ncheck-location-classes: ${missing.length} roster row(s) no longer ` +
        `use PersistentLocation. If that is deliberate, drop them from the ` +
        `roster in this file:`,
    );
    for (const f of missing) console.error(`  ✗ ${f}`);
  }
  process.exit(1);
}

if (process.argv[1] && process.argv[1].endsWith("check-location-classes.ts")) {
  main();
}

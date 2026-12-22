/**
 * Floorplan — ⭐ **a kind of building's rooms, read off the plan its
 * OWNER authors** (the owner moved).
 *
 * A warren that mints copies of a set of rooms — a Hinkley house, a dorm
 * unit, a valley farmstead, a smack — copies a PLAN: an `extent` whose
 * rows are the kind's rooms, authored like any place (ordinary rows,
 * ordinary `exits:` between them), and an `entrance`, the way in. ⭐⭐ The
 * plan's fields live on whoever OWNS the plan, never on a row of its own:
 * a holding's programme row (`HoldingWarren`) authors `extent`,
 * `entrance`, `footprintM2` and `buildings:` itself; a ship KIND's own
 * `Ship` row names her `extent` and `entrance`, exactly as the authored
 * Hesper's does. ⛔ There is no blueprint row: a `Structure` is only ever
 * a thing standing in the world, and a plan is not one (the owner: two
 * layers of Structure rows where only one describes something real).
 * Per-room facts are the room's own fields (a compartment's `floorM`, a
 * tract's `share`); the ground the buildings cover is the owner's
 * `footprintM2`. ⭐ A plan's rows author their `coords:` — every copy is a
 * zone of its own (zone-instancing D9), so each copy's rooms take their
 * cells on its own grid, reflected when the copy is mirrored.
 *
 * This class READS the rows — it never stands the plan up. A copy is
 * minted from the rows, and the plan's rooms are served to nobody: the
 * location graph attaches nothing to them, nothing boots them, and no way
 * leads in. An author holding title to the extent may still stand a room
 * of it up by the shipped author path (`clone <row>` —
 * `AccessApi.canAtPath` — then `goto`), as any authored place.
 *
 * Membership is FOLLOWED, never searched: the entrance, and every room a
 * way inside the extent leads to from a room already found — the ways
 * the author wrote. A room's LEAF is the last segment of its row path
 * (unique within the plan) — a one-room plan's room too (the dorm's
 * `unit/room`), so a copy's rooms are always keyed under the copy.
 *
 * ⭐⭐ **Its buildings are authored too**.
 * The owner's `buildings:` names each building of the kind, the main one
 * first — a Building row with its own `extent` and `entrance`, like any
 * building. A building's rooms are the plan's rooms at or under ITS
 * extent: the Structure rule, read off the paths, never off how the rooms
 * connect. Ground no building's extent covers (a yard, a tract, a garden)
 * is no building's. A plan that names none (a flat) stands in the
 * building its holding's own extent lies in.
 */

import { Template } from '../stuff/Template';
import { StuffApi } from '../../api/stuff';
import type { ExitInstruction } from '../boundary/Exitable';

/** One room of a plan, as its row says. */
export interface FloorplanRoom {
  /** The room's row — what every copy clones from. */
  row: string;
  /** The key under copy N (`<N>/<leaf>`) — the last segment of its row path. */
  leaf: string;
  /** Is this the plan's entrance? */
  entry: boolean;
  /** The row's authored exits, by direction. */
  exits: Record<string, ExitInstruction>;
  /**
   * ⭐ The room's cell on its COPY's grid, as its row authors it
   * (`coords:` — required: `load` refuses a room with none). Every copy is
   * a zone of its own (zone-instancing D9), so one row's cell is claimed
   * once per copy.
   */
  coords: [number, number, number];
}

/** One building of a plan, as its row says. */
export interface FloorplanBuilding {
  /** The building's row — what every copy's building clones from. */
  row: string;
  /** Its row's last segment — what tells a copy's buildings apart. */
  leaf: string;
  /** Its rooms' row paths: the plan's rooms at or under its extent. */
  rooms: string[];
}

/** A plan, read off its rows. */
export interface LoadedFloorplan {
  /** Whose plan it is — the row that authors it (a programme, a ship kind). */
  path: string;
  /** Every room row lies under (or is) this path. */
  extent: string;
  /** The entrance row. */
  entrance: string;
  /** The ground the buildings stand on that no tract covers, m². */
  footprintM2: number;
  /** The rooms, the entrance first, then as the ways reach them. */
  rooms: FloorplanRoom[];
  /** Its buildings, the main one first — `[]` when it names none. */
  buildings: FloorplanBuilding[];
}

export class Floorplan {
  /**
   * @param path the row that owns the plan — named in every error.
   * @param data the plan's fields as its owner authors them: `extent`,
   *   `entrance`, and (a holding's) `footprintM2` and `buildings`.
   */
  public constructor(
    public readonly path: string,
    private readonly data: Readonly<Record<string, unknown>>,
  ) {}

  /**
   * Read the plan off its rows. Throws — loudly, naming the owner — on an
   * empty extent, an entrance that is not one of its rooms, or two rooms
   * with one leaf: each is a content error that would otherwise mint a
   * house with no door or two rooms on one key.
   */
  public async load(): Promise<LoadedFloorplan> {
    const data = this.data;
    const extent = typeof data.extent === 'string' ? data.extent.replace(/\/+$/, '') : '';
    const entrance = typeof data.entrance === 'string' ? data.entrance : '';
    if (!extent || !entrance) {
      throw new Error(`Floorplan '${this.path}': a plan names an extent and an entrance`);
    }
    // ⭐ Its rooms are FOLLOWED, never searched (load on use): the
    // entrance, then every room a way inside the extent leads to from a
    // room already found — the ways the author wrote. A room no way
    // reaches is in no copy (a house with a room you cannot walk into is
    // a content error the author sees as a missing room).
    const inside = (p: string): boolean => p === extent || p.startsWith(`${extent}/`);
    if (!inside(entrance)) {
      throw new Error(`Floorplan '${this.path}': its entrance '${entrance}' is outside '${extent}'`);
    }
    const places: Template[] = [];
    const seen = new Set<string>([entrance]);
    const queue = [entrance];
    while (queue.length > 0) {
      const path = queue.shift()!;
      const t = await Template.findByPath(path);
      const cls = t?.class
        ? ((await StuffApi.loadClassByPath(t.class)) as { prototype?: { isPlace?: () => boolean } } | undefined)
        : undefined;
      if (!t || cls?.prototype?.isPlace?.() !== true) {
        throw new Error(
          `Floorplan '${this.path}': '${path}' is inside '${extent}' and no room of it` +
            (path === entrance ? ' (the entrance)' : ''),
        );
      }
      places.push(t);
      for (const way of Object.values(exitsOf((t.data as Record<string, unknown> | undefined)?.exits))) {
        // A way with no destination (a drop-in door) leads out of the plan.
        const to = way.destination;
        if (to === undefined || !inside(to) || seen.has(to)) continue;
        seen.add(to);
        queue.push(to);
      }
    }
    const leaves = new Set<string>();
    // ⭐ Every plan room authors its cell (zone-instancing D9): each copy is
    // a zone of its own, and a room with no cell would join no grid.
    const cellOf = (path: string): [number, number, number] => {
      const raw = (places.find((p) => p.path === path)?.data as Record<string, unknown> | undefined)?.coords;
      const cell = coordsOf(raw);
      if (cell === null) {
        throw new Error(`Floorplan '${this.path}': '${path}' authors no cell on its copy's grid (coords:)`);
      }
      return cell;
    };
    const rooms = places.map((t): FloorplanRoom => {
      const d = (t.data ?? {}) as Record<string, unknown>;
      // ⭐ Every room has a leaf, a one-room plan's too (zone-instancing D5):
      // the copy's identity is the zone, its rooms are under it.
      const leaf = t.path.slice(t.path.lastIndexOf('/') + 1);
      if (leaves.has(leaf)) throw new Error(`Floorplan '${this.path}': two rooms are '${leaf}'`);
      leaves.add(leaf);
      return {
        row: t.path,
        leaf,
        entry: t.path === entrance,
        exits: exitsOf(d.exits),
        coords: cellOf(t.path),
      };
    });
    const footprint = Number(data.footprintM2);
    return {
      path: this.path,
      extent,
      entrance,
      footprintM2: Number.isFinite(footprint) && footprint > 0 ? footprint : 0,
      rooms,
      buildings: await this.loadBuildings(data.buildings, rooms, inside),
    };
  }

  /**
   * The plan's buildings off their rows. Throws — naming the owner —
   * on a building outside the plan, one with no rooms, an entrance
   * that is not one of its rooms, or a room two buildings claim: each
   * would stand up a building nobody could find or a room in two.
   */
  private async loadBuildings(
    raw: unknown,
    rooms: readonly FloorplanRoom[],
    inside: (p: string) => boolean,
  ): Promise<FloorplanBuilding[]> {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw) || raw.some((r) => typeof r !== 'string' || r === '')) {
      throw new Error(`Floorplan '${this.path}': buildings is a list of building rows`);
    }
    const claimed = new Map<string, string>();
    const leaves = new Set<string>();
    const out: FloorplanBuilding[] = [];
    for (const path of raw as string[]) {
      const row = await Template.findByPath(path);
      if (!row) throw new Error(`Floorplan '${this.path}': building '${path}' has no row`);
      const d = (row.data ?? {}) as Record<string, unknown>;
      const extent = typeof d.extent === 'string' ? d.extent.replace(/\/+$/, '') : '';
      const entrance = typeof d.entrance === 'string' ? d.entrance : '';
      if (!extent || !entrance) {
        throw new Error(`Floorplan '${this.path}': building '${path}' names an extent and an entrance`);
      }
      if (!inside(extent)) {
        throw new Error(`Floorplan '${this.path}': building '${path}' lies outside it ('${extent}')`);
      }
      const within = (p: string): boolean => p === extent || p.startsWith(`${extent}/`);
      const mine = rooms.filter((r) => within(r.row)).map((r) => r.row);
      if (mine.length === 0) throw new Error(`Floorplan '${this.path}': building '${path}' has no rooms`);
      if (!mine.includes(entrance)) {
        throw new Error(`Floorplan '${this.path}': building '${path}' is entered by '${entrance}', none of its rooms`);
      }
      for (const r of mine) {
        const other = claimed.get(r);
        if (other !== undefined) {
          throw new Error(`Floorplan '${this.path}': '${r}' is in two buildings ('${other}', '${path}')`);
        }
        claimed.set(r, path);
      }
      const leaf = path.slice(path.lastIndexOf('/') + 1);
      if (leaves.has(leaf)) throw new Error(`Floorplan '${this.path}': two buildings are '${leaf}'`);
      leaves.add(leaf);
      out.push({ row: path, leaf, rooms: mine });
    }
    return out;
  }
}

/** A row's authored `coords: { x, y, z }`, or `null` for none. */
function coordsOf(raw: unknown): [number, number, number] | null {
  if (!raw || typeof raw !== 'object') return null;
  const { x, y, z } = raw as { x?: unknown; y?: unknown; z?: unknown };
  if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') return null;
  return [x, y, z];
}

/** A row's `exits:` map, entries with a destination only. */
function exitsOf(raw: unknown): Record<string, ExitInstruction> {
  const out: Record<string, ExitInstruction> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [dir, spec] of Object.entries(raw as Record<string, unknown>)) {
    if (spec && typeof spec === 'object' && typeof (spec as { destination?: unknown }).destination === 'string') {
      out[dir] = spec as ExitInstruction;
    }
  }
  return out;
}

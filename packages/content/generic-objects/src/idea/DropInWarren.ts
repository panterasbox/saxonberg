/**
 * DropInWarren — ⭐⭐ **a door that mints its own room** (sanitation N9,
 * D13; requirements pattern 4; the owner's ruling, bathroom-slate § *The
 * drop-in room*).
 *
 * A drop-in room is a door with no room authored behind it. The door's
 * kind row names this warren, and the warren mints ONE generic room of its
 * archetype per door, the first time somebody goes through:
 *
 *  - **its own zone** — a copy of the archetype's zone row (`extent:`),
 *    named by the door's key (`zoneNaming: key`), so it stands where the
 *    door does: under the host place's path, inheriting its district's
 *    chain, and covered by its parcel (`joins: parcel`). There is no
 *    direction to derive — `out` is the only way back;
 *  - **one occupant** — the room refuses a second body at the door
 *    (`DropInRoom.canEnter`);
 *  - **it keeps nothing** — when the last body leaves, the room and its
 *    zone go, so the next person in finds a clean one. Nobody is staffed
 *    to it; a restroom that keeps its dirt is a staged one, authored and
 *    kept;
 *  - **its waste goes where the host drains** — the room answers its host's
 *    premises (`DropInRoom.premisesPath`).
 *
 * ⭐ Built general: the restroom is the first archetype. A changing room or
 * a supply closet is a zone row, a room row, a way-out kind and one row of
 * this class — each its own decision.
 *
 * The circulation tier (`CirculationWarren`): its members are the minted
 * rooms, keyed by door (`<host premises>/<direction>`); there is no plat
 * plan and no circulation of its own — the door's place is the circulation.
 * `admit(key)` stands a room up, wires its way out, and caches it; the
 * base's population reconcile puts an empty one to sleep.
 */

import { CirculationWarren } from "@saxonberg/server/mud/lib/place/CirculationWarren";
import { ZoneMintingMixin } from "@saxonberg/server/mud/lib/place/ZoneMinting";
import { SingletonMixin } from "@saxonberg/server/mud/lib/stuff/Singleton";
import Location from "@saxonberg/server/mud/lib/place/Location";
import type Exit from "@saxonberg/server/mud/lib/boundary/Exit";
import type { Attachment } from "@saxonberg/server/mud/lib/place/Warren";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Container } from "@saxonberg/server/mud/lib/spatial/Container";
import type { FieldMeta } from "@saxonberg/server/mud/lib/mixin";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import DropInRoom from "../place/DropInRoom";
import type DropInDoor from "./DropInDoor";
import type MintedZone from "@saxonberg/server/mud/platform/idea/zone/MintedZone";

type MemberStuff = Stuff & Container;

const DropInWarrenBase = SingletonMixin(ZoneMintingMixin(CirculationWarren));

export default class DropInWarren extends DropInWarrenBase {
  static fieldMeta: FieldMeta = {
    extent: { persistent: true, authorable: true },
    room: { persistent: true, authorable: true },
    wayOut: { persistent: true, authorable: true },
    // The doors that minted the rooms standing now, by key — whose place
    // each room's `out` leads back to. Runtime: a door is its place's.
    _doors: { ref: "instance", lifetime: "weak" },
  };

  /** The archetype's zone row — every room's copy is a copy of it. */
  public extent: string = "";

  /** The archetype's one room row, under {@link extent}. */
  public room: string = "";

  /** The way-out KIND a minted room's `out` is cloned from (its words). */
  public wayOut: string = "";

  private _doors: Map<string, DropInDoor> = new Map();

  /** The keys whose copy the location graph has recorded this run. */
  private _recorded: Set<string> = new Set();

  public getExtent(): string {
    return this.extent;
  }
  public setExtent(value: string): void {
    this.extent = value.replace(/\/+$/, "");
  }
  public getRoom(): string {
    return this.room;
  }
  public setRoom(value: string): void {
    this.room = value;
  }
  public getWayOut(): string {
    return this.wayOut;
  }
  public setWayOut(value: string): void {
    this.wayOut = value;
  }

  /**
   * ⭐ The room behind `door`, minted if none stands (the door's
   * `computeDestination`): keyed by the door's place and direction, so
   * every door has its own room and the same door finds the same one.
   */
  public async admitThrough(door: DropInDoor): Promise<MemberStuff> {
    const key = this.keyOf(door);
    this._doors.set(key, door);
    return this.admit(key);
  }

  /** `<host premises>/<direction>` — a path under the host, so its copy stands there. */
  public keyOf(door: DropInDoor): string {
    const source = door.getSource() as unknown as Stuff;
    const premises = source instanceof Location ? source.premisesPath() : null;
    const at = premises ?? source.getIdentityPath() ?? source.getTemplatePath();
    if (at === null || !at.startsWith("/")) {
      throw new Error(`DropInWarren '${this.getTemplatePath() ?? "?"}': door '${door.getDirection()}' stands nowhere a room can be named under`);
    }
    return `${at}/${door.getDirection()}`;
  }

  // ─────────────── CirculationWarren policy hooks ─────────────────────

  /**
   * Stand one room up: its zone first (a copy of the archetype's, named by
   * the key), then the room in it, then checked against it.
   */
  protected async standUpHolding(key: string): Promise<MemberStuff> {
    if (this.extent === "" || !this.room.startsWith(`${this.extent}/`)) {
      throw new Error(
        `DropInWarren '${this.getTemplatePath() ?? "?"}': its room '${this.room}' is no row under its extent '${this.extent}'`,
      );
    }
    const zone = await this.wakeCopyZone(this.extent, key);
    const leaf = this.room.slice(this.extent.length);
    const room = await StuffApi.clone<MemberStuff>(this.room, undefined, {
      // identity-keyed-by: referenced — the location graph's copy record
      // and players' map claims name the room; it is re-derived from the
      // door's place and direction at every mint.
      asIdentityPath: `${zone.getIdentityPath() ?? key}${leaf}`,
    });
    this.addMember(room);
    this.checkCopyRooms(zone, [room as unknown as Stuff]);
    return room;
  }

  /**
   * The room's way back — `out`, to the door's place, from the archetype's
   * way-out kind — and the room told which door it is behind. The copy is
   * recorded in the location graph once a run (its rows never change).
   */
  protected override async wireHubExit(holding: MemberStuff): Promise<void> {
    const key = this.keyOfRoom(holding);
    const door = key !== null ? this._doors.get(key) : undefined;
    if (key === null || door === undefined || door.isDestroyed()) {
      throw new Error(`DropInWarren '${this.getTemplatePath() ?? "?"}': a room stood up with no door to lead back to`);
    }
    const room = this.requireExitable(holding);
    const host = door.getSource();
    if (!MixinApi.isExitable(host)) {
      throw new Error(`DropInWarren: the door '${door.getDirection()}' stands in a place with no ways`);
    }
    if (holding instanceof DropInRoom) holding.standBehind(door, this);
    const out =
      (room.getExit("out") as unknown as Exit | undefined) ??
      (await room.installExit(this.wayOut, {
        direction: "out",
        source: holding,
        destination: host,
        keepLiveDestination: true,
        oneWay: true,
      }));
    if (this._recorded.has(key)) return;
    const zone = holding.getZone();
    const identity = holding.getIdentityPath();
    const back = host.getIdentityPath() ?? host.getTemplatePath();
    if (zone === null || identity === null || back === null) return;
    await this.recordCopy(zone as unknown as MintedZone, [
      {
        identity,
        template: this.room,
        coords: [0, 0, 0],
        address: "",
        exits: { [out.getDirection()]: { destination: back, kind: this.wayOut } },
      },
    ]);
    this._recorded.add(key);
  }

  /** The key a standing room was minted under, or null. */
  private keyOfRoom(room: MemberStuff): string | null {
    const identity = room.getIdentityPath();
    const leaf = this.room.slice(this.extent.length);
    return identity !== null && identity.endsWith(leaf) ? identity.slice(0, -leaf.length) : null;
  }

  /** A drop-in has no circulation: the door's own place is the way to it. */
  protected circulationTemplateFor(): string | null {
    return null;
  }

  protected async wireCirculationNode(): Promise<void> {
    /* no circulation */
  }

  /** The way in is the door's own (its place's row authors it). */
  protected async entryEdgeFor(): Promise<Exit | null> {
    return null;
  }

  /**
   * ⭐ Who is in a drop-in: any body, not only a player's — an NPC on a
   * restroom errand holds the room as surely as anybody.
   */
  protected override occupantsOf(m: MemberStuff): (Stuff & Container)[] {
    return m.getContents().filter((s) => s.isAgent()) as unknown as (Stuff & Container)[];
  }

  /**
   * ⭐ It keeps nothing: an empty room goes, its zone with it, and what was
   * left in it with them — the next person in finds a clean one.
   */
  protected override async sleepHolding(key: string, holding: MemberStuff): Promise<void> {
    this._doors.delete(key);
    this.teardownHolding(key, holding);
    const zone = holding.getZone();
    // A torn-down holding answers no zone at all (W10: `undefined`, not null).
    if (zone && !zone.isDestroyed()) this.sleepCopyZone(zone as unknown as MintedZone);
  }

  // ─────────────── Warren policy hooks ────────────────────────────

  /** A drop-in is entered by its door, never landed on: it has no host. */
  protected async createMember(): Promise<MemberStuff> {
    throw new Error(`DropInWarren '${this.getTemplatePath() ?? "?"}' has no host room: its rooms are entered by their doors`);
  }

  public async admitArrival(): Promise<void> {
    /* one room per door: arrivals never re-seat */
  }

  protected attachmentFor(): Attachment {
    return { direction: "out" };
  }

  protected async wireHostFixtures(): Promise<void> {
    /* no host */
  }

  protected async unwireHostFixtures(): Promise<void> {
    /* no host */
  }
}

/**
 * DropInRoom — ⭐ **the room a drop-in door mints** (sanitation N9, D13;
 * requirements pattern 4): one generic room of its archetype per door, in a
 * zone of its own, with `out` the only way back.
 *
 * What makes it a drop-in, beside being a {@link Room}:
 *   - **one at a time** — `canEnter` refuses a second body at the door, in
 *     the row's words (`occupiedReason`: *The restroom is occupied.*);
 *   - **it is its host's** — it answers its host's premises, so its basin
 *     draws on its host's supply and its toilet drains where its host
 *     drains (`premisesPath`);
 *   - **it sees its occupant out** (`Vacating`) — a dropped connection is
 *     walked out by `out`, never left holding the room;
 *   - **its warren hears who comes and goes** — the last body out puts it to
 *     sleep, and it keeps nothing;
 *   - **its words are the row's** — the one line the occupant reads going
 *     in (`enteredWords`, *You go into the restroom.*) and coming out
 *     (`leftWords`, *You come out of the restroom.*); the host place reads
 *     the door's and the way out's own words.
 *
 * ⚠ It is NOT a `WarrenMember`: a body captured in a warren member is
 * landed through that warren's host, and a drop-in has no host — it is
 * reached only through its door. It keeps its warren and its door as
 * runtime references the warren hands it ({@link standBehind}).
 */

import Room from "@saxonberg/server/mud/platform/place/Room";
import Location from "@saxonberg/server/mud/lib/place/Location";
import { VacatingMixin } from "@saxonberg/server/mud/lib/boundary/Vacating";
import { Refusal } from "@saxonberg/server/mud/lib/errors";
import type Exit from "@saxonberg/server/mud/lib/boundary/Exit";
import type { EntryVeto } from "@saxonberg/server/mud/lib/boundary/Exitable";
import type { Vacating } from "@saxonberg/server/mud/lib/boundary/Vacating";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Container } from "@saxonberg/server/mud/lib/spatial/Container";
import type { Containable } from "@saxonberg/server/mud/lib/spatial/Containable";
import type { Mobile } from "@saxonberg/server/mud/lib/spatial/Mobile";
import type { MixinConstructor, FieldMeta } from "@saxonberg/server/mud/lib/mixin";
import { LocomotionApi } from "@saxonberg/server/mud/api/locomotion";
import { MessageApi } from "@saxonberg/server/mud/api/message";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { Mml } from "@saxonberg/server/mud/api/mml";
import type DropInDoor from "../idea/DropInDoor";
import type DropInWarren from "../idea/DropInWarren";

/** The cast restores the instance type the mixin factory loses (the `Coach` precedent). */
const DropInRoomBase = VacatingMixin(Room as unknown as MixinConstructor<Stuff>) as unknown as new (
  ...args: unknown[]
) => Room & Vacating;

export default class DropInRoom extends DropInRoomBase {
  /** The reason row that words *somebody is in here* — the row's. */
  public occupiedReason: string | null = null;

  /** The one line the occupant reads going in, or `null` — the row's. */
  public enteredWords: string | null = null;

  /** The one line the occupant reads coming out, or `null` — the row's. */
  public leftWords: string | null = null;

  /** The door this room stands behind (runtime: handed by its warren). */
  private _door: DropInDoor | null = null;

  /** The warren that minted it (runtime). */
  private _warren: DropInWarren | null = null;

  static fieldMeta: FieldMeta = {
    occupiedReason: { persistent: true, authorable: true },
    enteredWords: { persistent: true, authorable: true },
    leftWords: { persistent: true, authorable: true },
    _door: { ref: "instance", lifetime: "weak" },
    _warren: { ref: "instance", lifetime: "weak" },
  };

  public setOccupiedReason(v: string | null): void {
    this.occupiedReason = this.rowWords(v, "occupiedReason");
  }
  public setEnteredWords(v: string | null): void {
    this.enteredWords = this.rowWords(v, "enteredWords");
  }
  public setLeftWords(v: string | null): void {
    this.leftWords = this.rowWords(v, "leftWords");
  }

  /** The warren says which door the room is behind, and that it is the warren's. */
  public standBehind(door: DropInDoor, warren: DropInWarren): void {
    this._door = door;
    this._warren = warren;
  }

  /** The place whose door this room is behind, or `null` once it is gone. */
  public hostPlace(): (Stuff & Container) | null {
    const door = this._door;
    if (door === null || door.isDestroyed()) return null;
    return door.getSource();
  }

  /**
   * ⭐ Its host's premises (D13): a drop-in is part of the place whose door
   * it is behind, so its water and its drain are that place's.
   */
  public override premisesPath(): string | null {
    const host = this.hostPlace();
    return host instanceof Location ? host.premisesPath() : super.premisesPath();
  }

  /** The bodies inside — a dropped bag is not an occupant. */
  public occupants(): Stuff[] {
    return this.getContents().filter((s) => s.isAgent());
  }

  /** ⭐ One at a time: a second body is refused at the door, in the row's words. */
  public canEnter(mover: Stuff & Mobile & Containable, _via: Exit): EntryVeto {
    if (!this.occupants().some((s) => s !== (mover as Stuff))) return { ok: true };
    if (this.occupiedReason === null) {
      throw new TypeError(`DropInRoom '${this.getTemplatePath() ?? "?"}' names no occupiedReason`);
    }
    return { ok: false, refusal: new Refusal(this.occupiedReason) };
  }

  /** The occupant's line going in, when the row states one. */
  public override onEntered(mover: Stuff & Mobile & Containable, via: Exit): void {
    this.tell(mover, this.enteredWords);
    super.onEntered(mover, via);
  }

  /** The line coming out, when the row states one. */
  public override onExited(mover: Stuff & Mobile & Containable, via: Exit): void {
    this.tell(mover, this.leftWords);
    super.onExited(mover, via);
  }

  public override onContainableAdded(thing: Stuff & Containable, from?: Stuff | null): void {
    super.onContainableAdded(thing, from);
    this.notePopulation(thing);
  }

  public override onContainableRemoved(thing: Stuff & Containable, to?: Stuff | null): void {
    super.onContainableRemoved(thing, to);
    this.notePopulation(thing);
  }

  /** A body came or went: the warren reconciles (the last one out puts the room to sleep). */
  private notePopulation(thing: Stuff): void {
    if (!thing.isAgent()) return;
    const warren = this._warren;
    if (warren !== null && !warren.isDestroyed()) warren.notifyPopulationChange(this as unknown as Stuff & Container);
  }

  /**
   * ⭐ See `occupant` out by their own feet (the `Vacating` protocol): the
   * way `out`, which says the host's words. A way that refuses them
   * (asleep, seated) cannot keep the room: the gate puts them back in the
   * host place.
   */
  public override async showOut(occupant: Stuff): Promise<void> {
    if (!MixinApi.isContainable(occupant) || occupant.getContainer() !== (this as unknown as Stuff)) return;
    const out = this.getExit("out");
    if (MixinApi.isMobile(occupant) && out) {
      const went = await LocomotionApi.traverseWithDefault(occupant, out);
      if (went.ok) return;
    }
    const host = this.hostPlace();
    if (host !== null && MixinApi.isMobile(occupant)) occupant.teleport(host);
  }

  private tell(mover: Stuff, words: string | null): void {
    if (words === null || !MixinApi.isSensor(mover)) return;
    MessageApi.scene(mover).topic("act.move").toSelf(Mml.text(words)).send();
  }

  /** A line of the row's words, or null for none; anything else is an authoring error. */
  private rowWords(v: unknown, field: string): string | null {
    if (v === null || typeof v === "string") return v;
    throw new TypeError(`DropInRoom.${field} must be a string, got ${typeof v}`);
  }
}

/**
 * DormWarren — the elastic, two-tier room-collection manager for Duncan
 * Hall's dorms wing. A singleton content subclass of the shared
 * {@link CirculationWarren} base (residences D12/D16 — the two-tier
 * holdings + circulation machinery was lifted there; this class keeps
 * the dorm *policy*): rooms are keyed holdings (unit parcel extents),
 * floors are linear-plan circulation nodes (`main:<floor>`), doors are
 * entry edges. The public surface (`admit`, `ensureFloor`,
 * `ensureUnitDoor`, `keywayOf`, `dropUnit`, `roomFor`,
 * `corridorForUnit`, `floorReachable`) is unchanged — the existing
 * suite pins it.
 *
 * The building starts as JUST the lobby and provisions nothing in
 * advance; it grows on provisioning and reconstitutes from the durable
 * slot set. `_hostMember` stays **null forever** — entry is driven by
 * `admit`, vertical travel by `FloorStairExit`s. See
 * `docs/subsystems/residence.md`.
 */

import { LettingWarren, type LetAnswer } from '@saxonberg/content-residence/source/lib/LettingWarren';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';
import type { Attachment } from '@saxonberg/server/mud/lib/place/Warren';
import { SingletonMixin } from '@saxonberg/server/mud/lib/stuff/Singleton';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { PersistableApi } from '@saxonberg/server/mud/api/persistable';
import { ParcelRecord } from '@saxonberg/server/mud/lib/parcel/ParcelRecord';
import type { LockType } from '@saxonberg/server/mud/lib/lock/Lock';
import Exit from '@saxonberg/server/mud/lib/boundary/Exit';
import CirculationExit from '@saxonberg/content-residence/source/idea/CirculationExit';
import FloorStairExit from './FloorStairExit';
import DormDoor from './DormDoor';
import DormRoom from '../place/DormRoom';
import DormThemes from './DormThemes';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import type { Exitable } from '@saxonberg/server/mud/lib/boundary/Exitable';
import type { Persistable } from '@saxonberg/server/mud/lib/persistence/Persistable';

/** The exit-kind ROWS Duncan Hall's edges are cloned from. */
const WAY_OUT_KIND = '/system/residence/idea/exits/way-out';
/** The door the warren hangs in each dorm room's way (boundary build, D6). */
const DORM_DOOR_ROW = '/world/terminus/eternal/duncan-hall/thing/dorm-door';
const STAIR_KIND = '/platform/idea/exits/stair';
const FLOOR_STAIR_KIND =
  '/world/terminus/eternal/duncan-hall/idea/exits/floor-stair';
const DORM_DOOR_KIND =
  '/world/terminus/eternal/duncan-hall/idea/exits/dorm-door';

type MemberStuff = Stuff & Container;

/**
 * What a dorm let answers: the residence pack's answer, and — on a let —
 * where the newcomer's daypack went (size and carrying D29): `handed` (it
 * came onto them), `in-room` (they could not take it, so it waits in the
 * new room), `granted` (the room would not stand up, so the body's own
 * overflow took it, with its line) or `none` (the row did not stand up;
 * the let stands).
 */
export type DormLetAnswer =
  | Extract<LetAnswer, { ok: false }>
  | { ok: true; unitExtent: string; daypack: 'handed' | 'in-room' | 'granted' | 'none' };
type ExitableContainer = Stuff & Container & Exitable;

const DormWarrenBase = SingletonMixin(LettingWarren);

export default class DormWarren extends DormWarrenBase {
  /** Seeded Warren-definition path (the singleton). */
  static readonly WARREN_PATH = '/world/terminus/eternal/duncan-hall/idea/dorm-warren';
  /** The one dorm-room template every unit clones from (the D1 scope). */
  static readonly DORMROOM_TEMPLATE = DormRoom.SCOPE;
  /** The one corridor template every floor clones from. */
  static readonly CORRIDOR_TEMPLATE = '/world/terminus/eternal/duncan-hall/place/corridor';
  /** The building's ground-floor landing (the fixed seed room). */
  static readonly LOBBY_PATH = '/world/terminus/eternal/duncan-hall/place/lobby';
  /** The degenerate one-room holding programme row (D16 step 2). */
  static readonly PROGRAMME_PATH = '/world/terminus/eternal/duncan-hall/idea/dorm-programme';
  /** The parent parcel the unit parcels subdivide under. */
  static readonly DORMS_EXTENT = '/world/terminus/eternal/duncan-hall/dorms';
  /** The hall's extent — the committee that owns it. */
  static readonly HALL_EXTENT = '/world/terminus/eternal/duncan-hall';
  /** The Eternal U daypack Katie hands a newcomer at intake (size and carrying D29). */
  static readonly DAYPACK_PATH = '/world/terminus/eternal/duncan-hall/thing/daypack';
  /** The college — the Organization whose `hall-manager` position is Katie's job. */
  static readonly COLLEGE_PATH = '/world/terminus/eternal/duncan-hall/idea/college';
  /** Units per floor — the AUTHORED default under the operator's
   *  `dorm.roomsPerFloor` dial (D10: the graduated knob). */
  static readonly ROOMS_PER_FLOOR = 12;
  /** The AppSettings key the per-floor dial lives under. */
  static readonly ROOMS_PER_FLOOR_KEY = 'dorm.roomsPerFloor';
  /** The lock technology dorm doors use — a brass pin-tumbler (a keycard/
   *  electronic tech is a downtown/corporate thing, deferred). */
  static readonly DORM_LOCK_TECH: LockType = 'pin-tumbler';

  /** The dorm carries a generous shipped cap (the institution has no
   *  roster; the operator's `dorm.roomCap` dial can lower or raise it). */
  public override defaultCapacity = 240;

  /*
   * ⚠ **`resolve()` and `peek()` were statics here and are gone.**
   *
   * They forwarded, verbatim, to `StuffApi.singleton(WARREN_PATH)` and
   * `StuffApi.findByTemplatePath(WARREN_PATH)` — the sanctioned way to
   * reach a singleton, on the Api that a generated-doc reader can
   * actually find. A static on a pack class cannot be found there
   * (`callable == visible == cared-about`), so the wrapper made the
   * discoverable call less discoverable. Callers say it directly; the
   * path is `WARREN_PATH`, still public beside them.
   */

  /** The per-floor room count: the operator's dial, else the authored
   *  default (`ROOMS_PER_FLOOR` — the graduated `static readonly`). */
  public roomsPerFloor(): number {
    try {
      const raw = AppApi.setting(DormWarren.ROOMS_PER_FLOOR_KEY);
      const n = Number.parseInt(raw, 10);
      if (Number.isFinite(n) && n > 0) return n;
    } catch {
      /* cache not warmed — authored default */
    }
    return DormWarren.ROOMS_PER_FLOOR;
  }

  /** The dorms wing's parent extent is a fact about the building. */
  public override getParentExtent(): string {
    return this.parentExtent || DormWarren.DORMS_EXTENT;
  }

  /** Feed the plan the runtime dial (a linear plan's frontage count). */
  protected override frontagesDial(): number {
    return this.roomsPerFloor();
  }

  /**
   * On warm: rebuild the sync reachability cache from the durable slot
   * set and, just after, install the lobby's `up` `FloorStairExit` (→
   * `ensureFloor(1)`), so the building reconstitutes from just the
   * parcel rows.
   */
  public override async onCreate(context?: unknown): Promise<void> {
    await super.onCreate?.(context);
    await this.refreshProvisioned();
    this.standFrontage(() => this.installLobbyUpExit());
  }

  // ─────────────── the dorm's floor-shaped surface ────────────────

  /** The live corridor for floor `n`, built if needed (null when the
   *  floor is unreachable). */
  public async ensureFloor(n: number): Promise<MemberStuff | null> {
    return this.ensureNode(`main:${n}`);
  }

  /** Sync floor reachability (any provisioned unit on `n` or above). */
  public floorReachable(n: number): boolean {
    return this.nodeReachable(`main:${n}`);
  }

  /** Ensure the `DormDoor` for `unitKey` hangs on its (live) floor. */
  public async ensureUnitDoor(unitKey: string): Promise<void> {
    return this.ensureEntry(unitKey);
  }

  /** The `DormDoor` for a unit (for the `unlock`/lease-gate seam), or null. */
  public doorFor(unitKey: string): DormDoor | null {
    return (this.entryFor(unitKey) as DormDoor | null) ?? null;
  }

  /** The live room for a unit (if materialized), or null. */
  public roomFor(unitKey: string): MemberStuff | null {
    return this.holdingFor(unitKey);
  }

  /** The live corridor for a unit's floor (if materialized), or null. */
  public corridorForUnit(unitKey: string): MemberStuff | null {
    const slot = ParcelRecord.slotOfExtent(unitKey);
    if (!slot) return null;
    return this.circulationForNode(`main:${slot.floor}`);
  }

  /** Tear a unit down (end-lease). See {@link CirculationWarren.dropHolding}. */
  public async dropUnit(
    unitKey: string,
    opts: { revert?: boolean } = {},
  ): Promise<void> {
    return this.dropHolding(unitKey, opts);
  }

  /**
   * ⭐ **Let a unit, and hand the newcomer a daypack** (size and carrying
   * D29). The let is the residence pack's sequence; a let happens once per
   * tenant (`already-housed` refuses the second), so the gift is once too.
   */
  public override async let(
    by: Stuff,
    tenant: Stuff | null,
    opts: { theme?: string } = {},
  ): Promise<DormLetAnswer> {
    const answer = await super.let(by, tenant, opts);
    if (!answer.ok) return answer;
    const daypack = tenant ? await this.handDaypack(tenant, answer.unitExtent) : 'none';
    return { ok: true, unitExtent: answer.unitExtent, daypack };
  }

  /**
   * The daypack is HANDED (owner, 2026-11-15): `move` routes it onto the
   * newcomer — a hand, a pocket, a bag — or, with nowhere for it, sets it
   * down at their feet with the line; never lost. A tenant that holds
   * nothing (no body) has it wait in their new room. Best-effort: a row
   * that will not stand up never voids the let.
   */
  protected async handDaypack(
    tenant: Stuff,
    unitExtent: string,
  ): Promise<'handed' | 'in-room' | 'granted' | 'none'> {
    let pack: Stuff & Containable;
    try {
      pack = await StuffApi.clone<Stuff & Containable>(DormWarren.DAYPACK_PATH);
    } catch (err) {
      console.warn(`DormWarren: the daypack did not stand up for ${unitExtent}: ${(err as Error).message}`);
      return 'none';
    }
    // ⭐ Handed (owner, 2026-11-15): `move` routes it — onto them, into a
    // bag they carry, or down at their feet with the line. Nothing lost.
    if (MixinApi.isContainer(tenant)) {
      ContainmentApi.move(pack, tenant);
      return 'handed';
    }
    // Best-effort: the daypack must never void a let that has already
    // happened, so a room that will not stand has it set down at the
    // tenant's feet (size and carrying W8: `move` has no overflow; this is
    // the explicit second call). (The `unit-N` door refusal the
    // size-and-carrying drive found is gone: each unit is a zone of its
    // own — zone-instancing — and the zone-instancing drive walks the door.)
    try {
      const room = await this.admit(unitExtent);
      ContainmentApi.move(pack, room);
      return 'in-room';
    } catch (err) {
      console.warn(`DormWarren: the daypack could not wait in ${unitExtent}: ${(err as Error).message}`);
      const feet = MixinApi.isContainable(tenant) ? tenant.getContainer() : null;
      if (feet !== null) ContainmentApi.move(pack, feet);
      return 'granted';
    }
  }

  // ─────────────── LettingWarren policy hooks ─────────────────────────

  /** Katie's college lets the rooms. */
  protected lettingOrganizationPath(): string {
    return DormWarren.COLLEGE_PATH;
  }

  /** The committee over the HALL owns the dorms (the wing is a child of it). */
  protected override committeeExtent(): string {
    return DormWarren.HALL_EXTENT;
  }

  protected domicileAddress(): string {
    return DormRoom.ADDRESS;
  }

  protected programmeRowPath(): string {
    return DormWarren.PROGRAMME_PATH;
  }

  /** A dorm is the ladder's bottom rung: no ascent gate. */
  protected override ascentGated(): boolean {
    return false;
  }

  /** One dorm per tenant, and none for somebody already housed anywhere. */
  protected override tenancyScope(): string | undefined {
    return undefined;
  }

  protected override lockTech(): LockType {
    return DormWarren.DORM_LOCK_TECH;
  }

  /**
   * Hang the door if its floor is materialized, refresh reach and the
   * keyway cache; then the move-in shell commit — the chosen style set as
   * the room's initial look, as the institution. Best-effort: a bad style
   * never voids the let.
   */
  protected override async afterLet(
    unitExtent: string,
    opts: { theme?: string },
  ): Promise<void> {
    await this.ensureUnitDoor(unitExtent);
    await this.refreshProvisioned();
    const themeId = (opts.theme ?? '').trim();
    if (!themeId) return;
    try {
      const room = await this.admit(unitExtent);
      const themes = await StuffApi.singleton<DormThemes>(DormThemes.CATALOGUE_PATH);
      await themes.applyTo(room, themeId);
    } catch (err) {
      console.warn(
        `DormWarren: move-in theme "${themeId}" failed for ${unitExtent}: ${(err as Error).message}`,
      );
    }
  }

  // ─────────────── CirculationWarren policy hooks ─────────────────────

  /**
   * Stand one unit up, whole — through the unit's keyed
   * {@link HoldingWarren} instance (D16 step 2, the degenerate
   * one-room floorplan): clone the programme row, restore-or-seed it
   * keyed on the unit extent, wake it (which stands the unit's zone up —
   * a copy of `duncan-hall/unit` named for the extent — and its
   * `DormRoom` in it, keyed `<extent>/room`; zone-instancing D5). The institution's
   * member is the programme; `admit` still answers the room (the
   * base's entry resolution).
   */
  protected async standUpHolding(key: string): Promise<MemberStuff> {
    const programme = await StuffApi.clone<MemberStuff>(
      DormWarren.PROGRAMME_PATH,
    );
    this.addMember(programme);
    await PersistableApi.restoreOrSeed(programme, key);
    await (
      programme as unknown as { wake(): Promise<void> }
    ).wake();
    return programme;
  }

  /** Every minted floor is a corridor clone. */
  protected circulationTemplateFor(): string | null {
    return DormWarren.CORRIDOR_TEMPLATE;
  }

  /**
   * Wire a fresh floor corridor into the stairwell: `down` to the floor
   * below (the lobby for n=1, else the lower corridor — built
   * recursively), and this floor's `up` `FloorStairExit`.
   */
  protected async wireCirculationNode(
    nodeId: string,
    corridor: MemberStuff,
  ): Promise<void> {
    const n = Number(nodeId.slice(nodeId.lastIndexOf(':') + 1));
    const corrEx = this.requireExitable(corridor);

    // Wire `down` to the floor below (one-way; the below-side `up` is
    // that floor's own FloorStairExit / the lobby's).
    const below = n === 1 ? await this.lobby() : await this.ensureFloor(n - 1);
    if (below && MixinApi.isExitable(below)) {
      // ⭐ The ROOM installs, from a kind ROW. Duncan Hall depends on
      // generic-objects, so the plain legs use its authored `stair`.
      await corrEx.installExit(STAIR_KIND, {
        direction: 'down',
        source: corridor,
        destination: below as ExitableContainer,
        keepLiveDestination: true,
        oneWay: true,
      });
    }

    // Install this floor's `up` FloorStairExit → ensureFloor(n+1).
    if (!corrEx.getExit('up')) {
      await corrEx.installExit<FloorStairExit>(
        FLOOR_STAIR_KIND,
        {
          direction: 'up',
          source: corridor,
          destinationPath: DormWarren.CORRIDOR_TEMPLATE,
        },
        (e) => e.configureFloor(n + 1),
      );
    }
  }

  /** The unit's `DormDoor`, hung on its floor corridor as `unit-<pos>`. */
  protected async entryEdgeFor(
    key: string,
    corridor: ExitableContainer,
  ): Promise<Exit | null> {
    const slot = ParcelRecord.slotOfExtent(key);
    if (!slot) return null;
    const dir = `unit-${slot.pos}`;
    const existing = corridor.getExit(dir);
    if (existing) {
      await this.hangEntryDoor(key, DORM_DOOR_ROW, existing as unknown as Exit);
      return existing as unknown as Exit;
    }
    const door = await corridor.installExit<DormDoor>(
      DORM_DOOR_KIND,
      {
        direction: dir,
        source: corridor,
        destinationPath: DormWarren.DORMROOM_TEMPLATE,
      },
      (e) => e.configureUnit(key),
    );
    // ⭐ ONE door (boundary build): this edge is its corridor side, the
    // room's `out` its inside.
    await this.hangEntryDoor(key, DORM_DOOR_ROW, door as unknown as Exit);
    return door as unknown as Exit;
  }

  // ─────────────── Warren policy hooks ────────────────────────────

  /** Clone one fresh `DormRoom` (it self-registers nothing; `admit` drives). */
  protected async createMember(): Promise<MemberStuff> {
    return StuffApi.clone<MemberStuff>(DormWarren.DORMROOM_TEMPLATE);
  }

  /** Dorms don't population-bud — arrivals never re-seat. */
  public async admitArrival(): Promise<void> {
    /* no-op */
  }

  /** Unused (entry is `admit`, not the placement kernel); a stable label. */
  protected attachmentFor(): Attachment {
    return { direction: 'out' };
  }

  /** No host-only fixtures (the lobby is a fixed seed, not a host). */
  protected async wireHostFixtures(): Promise<void> {
    /* no-op */
  }

  protected async unwireHostFixtures(): Promise<void> {
    /* no-op */
  }

  /**
   * Wire a room's one-way return leg to ITS floor corridor (not a
   * host). Reads the room's floor from its stashed key; installs `out`
   * (room → corridor) as a one-way exit, and the corridor stands just after. The corridor → room direction is the unit's `DormDoor`
   * (`ensureUnitDoor`), so the two never duplicate.
   */
  protected override async wireHubExit(holding: MemberStuff): Promise<void> {
    // The holding is the unit's programme (D16 step 2); the return leg
    // hangs on its ROOM. (A bare room — a test fixture — wires itself.)
    const room = this.entryRoomOf(holding);
    const key = (holding as unknown as Persistable).getPersistenceKey();
    const slot = key ? ParcelRecord.slotOfExtent(key) : null;
    if (!slot) return;
    const node = `main:${slot.floor}`;
    if (!this.nodeReachable(node) && this.circulationForNode(node) === null) return;
    const roomEx = this.requireExitable(room);
    const out =
      (roomEx.getExit('out') as unknown as Exit | undefined) ??
      (await roomEx.installExit<CirculationExit>(
        WAY_OUT_KIND,
        { direction: 'out', source: room, destinationPath: DormWarren.CORRIDOR_TEMPLATE, oneWay: true },
        (e) => e.configureNode(this, node),
      ));
    // The room's side of its door: free from inside.
    if (key) await this.hangEntryDoor(key, DORM_DOOR_ROW, out, room as unknown as Stuff);
    await this.standBeyond(out, node);
  }

  // ───────────────────── private helpers ──────────────────────────

  private async lobby(): Promise<ExitableContainer | null> {
    const lobby = await StuffApi.singleton<Stuff>(DormWarren.LOBBY_PATH);
    return MixinApi.isExitable(lobby) && MixinApi.isContainer(lobby)
      ? (lobby as ExitableContainer)
      : null;
  }

  private async installLobbyUpExit(): Promise<void> {
    const lobby = await this.lobby();
    if (!lobby || lobby.getExit('up')) return;
    await lobby.installExit<FloorStairExit>(
      FLOOR_STAIR_KIND,
      {
        direction: 'up',
        source: lobby,
        destinationPath: DormWarren.CORRIDOR_TEMPLATE,
      },
      (e) => e.configureFloor(1),
    );
  }
}

/**
 * LoungeWarren — the concrete, singleton Warren over the lounge's rooms.
 * Supplies the lounge *policy* on top of the base Warren mechanism:
 * least-full routing, a star hub topology, the tunable bud/merge band, the
 * population reconcile loop, and what the main room alone has.
 *
 * ⭐ Its row says what the lounge is made of: `roomKinds`, the kinds of room it
 * opens, and `props`, what it stands in whichever room is the main one now.
 *
 * Singleton (`SingletonMixin`): there is exactly one lounge Warren,
 * resolved/created lazily by `StuffApi.singleton(LoungeWarren.WARREN_PATH)`.
 * Multi-lounge is deferred; the abstract base stays multi-instance-capable
 * for future consumers (dungeon/desert).
 *
 * The strategy is intentionally the *simplest tunable* one — seat arrivals
 * least-full, reap rooms that fall below the merge watermark, bud when all
 * eligible rooms are at the bud threshold; never rebalance a live crowd.
 * The personality lives in a few knobs (`getBudThreshold` /
 * `getMergeWatermark` / `getReapGraceMs`), built to fail safe
 * (flatten-to-one-room is `N` high + `M` 0) and tune cheap (defaults are
 * code constants headed for app settings (`AppApi`)).
 */

import { type Attachment } from '../../../lib/place/Warren';
// The lounge's members are ROOMS (the host and its satellites), so it is
// an inner warren — the tier that says occupancy is who is standing in a
// member. `Warren` makes that choice explicit, not defaulted.
import { RoomWarren } from '../../../lib/place/RoomWarren';
import { SingletonMixin } from '../../../lib/stuff/Singleton';
import type { FieldMeta } from '../../../lib/mixin';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Container } from '../../../lib/spatial/Container';
import type { Containable } from '../../../lib/spatial/Containable';
import type { Exitable } from '../../../lib/boundary/Exitable';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { MixinApi } from '../../../api/mixin';
import { MessageApi } from '../../../api/message';
import { Mml } from '../../../api/mml';
import { ScheduleApi, type ScheduleHandle } from '../../../api/schedule';
import { NavigationApi } from '../../../api/navigation';

type MemberStuff = Stuff & Container;
type Cell = [number, number, number];
type ExitableContainer = Stuff & Container & Exitable;

export default class LoungeWarren extends SingletonMixin(RoomWarren) {
  /** Seeded Warren-definition path; the `startLocation` spawn reference. */
  static readonly WARREN_PATH = '/world/lounge/idea/warren';
  /** Dave's Bar — the singleton external-neighbor shell. */
  static readonly BAR_PATH = '/world/lounge/place/bar';
  /** The venue's grid. ⚠ A `CartesianZone` since the coords sweep — it
   *  was a `FolderZone`, which cannot hold a cell. */
  static readonly ZONE_PATH = '/world/lounge';

  /** The restroom — the singleton kept room one flight below the host (sanitation D23). */
  static readonly RESTROOM_PATH = '/world/lounge/place/restroom';
  /** Direction host→restroom, and back. */
  static readonly RESTROOM_DIRECTION = 'down';
  static readonly RESTROOM_OPPOSITE = 'up';

  /** Direction host→Dave's (cardinal; auto-inverse 'south'). */
  static readonly BAR_DIRECTION = 'north';
  static readonly BAR_OPPOSITE = 'south';

  // Generous v1 defaults (steady state keeps rooms in [M, N]). Tests
  // override small via `setThresholds`. Headed to app settings (AppApi).
  static readonly DEFAULT_BUD_THRESHOLD = 10;
  static readonly DEFAULT_MERGE_WATERMARK = 3;
  static readonly DEFAULT_REAP_GRACE_MS = 60_000;

  // Star-hub direction pool for satellites. The lounge expands
  // horizontally, never north (that's Dave's Bar) and never vertically
  // (down is the restroom's stairs). With small
  // live counts this is ample; a crowded star would exhaust it —
  // acceptable for v1 (the strategy is swappable). TS `private` per the
  // proxy-receiver rule.
  private static readonly STAR_DIRECTIONS = [
    'east',
    'south',
    'west',
    'southeast',
    'southwest',
  ];

  /**
   * ⭐ The kinds of room the lounge has, as rows, in the order they open: the
   * first into an empty lounge, where it is the main room, and the next for a
   * side room. Nothing deals them out yet, so a side room is always the last.
   */
  public roomKinds: string[] = [];

  /**
   * ⭐ What stands in the main room, whichever that is: rows, one of each. The
   * warren puts them there when a room becomes the main one. What belongs to a
   * KIND of room is that room's own `props:`.
   */
  public props: string[] = [];

  static fieldMeta: FieldMeta = {
    roomKinds: { persistent: true, authorable: true, authorPicker: 'Template' },
    props: { persistent: true, authorable: true, authorPicker: 'Template' },
  };

  public getRoomKinds(): readonly string[] {
    return this.roomKinds;
  }
  public setRoomKinds(rows: string[]): void {
    this.roomKinds = LoungeWarren.rowsOf(rows, 'roomKinds');
  }
  public getProps(): readonly string[] {
    return this.props;
  }
  public setProps(rows: string[]): void {
    this.props = LoungeWarren.rowsOf(rows, 'props');
  }

  private static rowsOf(rows: unknown, field: string): string[] {
    if (!Array.isArray(rows) || rows.some((r) => typeof r !== 'string')) {
      throw new TypeError(`LoungeWarren.${field} is a list of rows; got ${JSON.stringify(rows)}`);
    }
    return [...(rows as string[])];
  }

  private budThreshold = LoungeWarren.DEFAULT_BUD_THRESHOLD;
  private mergeWatermark = LoungeWarren.DEFAULT_MERGE_WATERMARK;
  private reapGraceMs = LoungeWarren.DEFAULT_REAP_GRACE_MS;

  /** Pending reap timers, keyed by satellite. */
  private _reapTimers: Map<MemberStuff, ScheduleHandle> = new Map();

  // Reserve a hub direction per member so satellites don't collide on
  // the host's exit map. Cleared lazily as members leave.
  private _starIndex = 0;
  /** Direction handed to each member by `attachmentFor` — its cell offset
   *  from the host. `Warren` keeps its own attachment map private. */
  private _dirOf: Map<MemberStuff, string> = new Map();

  public getBudThreshold(): number {
    return this.budThreshold;
  }
  public getMergeWatermark(): number {
    return this.mergeWatermark;
  }
  public getReapGraceMs(): number {
    return this.reapGraceMs;
  }

  /**
   * Runtime tuning seam (the band is the lounge's personality). v1 ships
   * code-constant defaults; this is the hook tests use to drive small
   * thresholds and the migration target when the knobs move to
   * app settings (`AppApi`).
   */
  public setThresholds(opts: {
    budThreshold?: number;
    mergeWatermark?: number;
    reapGraceMs?: number;
  }): void {
    if (opts.budThreshold !== undefined) this.budThreshold = opts.budThreshold;
    if (opts.mergeWatermark !== undefined)
      this.mergeWatermark = opts.mergeWatermark;
    if (opts.reapGraceMs !== undefined) this.reapGraceMs = opts.reapGraceMs;
  }

  // ───────────────────────── policy hooks ─────────────────────────

  /**
   * Bud = clone the next kind of room (it self-registers via its `warren`
   * instruction field). Rooms of a kind share the template path; their
   * hub exits use live refs (`keepLiveDestination`), so there is no need
   * to re-key per-instance paths.
   */
  protected async createMember(): Promise<MemberStuff> {
    const kind = this.roomKinds[Math.min(this.getMembers().length, this.roomKinds.length - 1)];
    if (kind === undefined) throw new Error(`LoungeWarren: '${this.getTemplatePath() ?? '?'}' lists no roomKinds`);
    return StuffApi.clone<MemberStuff>(kind);
  }

  /**
   * Seat an arrival the host can't hold. **Sync prefix** seats into the
   * least-full eligible satellite (so the re-seat completes within the
   * triggering move — single perception); only when none is eligible do
   * we `await` a fresh bud.
   */
  public async admitArrival(host: MemberStuff, actor: Stuff): Promise<void> {
    const eligible = this.getMembers()
      .filter((m) => m !== host && this.occupantsOf(m).length < this.budThreshold)
      .sort((a, b) => this.occupantsOf(a).length - this.occupantsOf(b).length);
    let target = eligible[0];
    if (!target) {
      target = await this.spawnMember();
      this.emitBudCue(host);
    }
    ContainmentApi.move(actor as unknown as Stuff & Containable, target);
  }

  /**
   * Star topology: reserve the next free direction off the host.
   *
   * ⭐ The direction is also the member's PLACE. It is remembered here
   * because `Warren` keeps its attachment map private, and `wireHubExit`
   * below turns it into a cell once the exit is wired.
   */
  protected attachmentFor(m: MemberStuff): Attachment {
    const pool = LoungeWarren.STAR_DIRECTIONS;
    const dir = pool[this._starIndex % pool.length]!;
    this._starIndex += 1;
    this._dirOf.set(m, dir);
    return { direction: dir };
  }

  /**
   * ⭐⭐ **Wire the exit, then plot the room.**
   *
   * *Every location plots on some coordinate system* — and for a
   * warren-minted room that means the WARREN assigns the cell, which is
   * the whole of the exception to "a row declares its own coords".
   * Nothing here is new geometry: the star topology already reserved a
   * compass direction off the host, so a satellite has always had a
   * position; it simply never stamped one, and the lounge sat in a
   * `FolderZone` that could not have held it anyway.
   */
  protected override async wireHubExit(m: MemberStuff): Promise<void> {
    await super.wireHubExit(m);
    const dir = this._dirOf.get(m);
    const host = this.getCurrentHost();
    if (!dir || !host || host === m) return;
    const cell = this.cellOf(host);
    const off = NavigationApi.directionOffset(dir);
    if (!cell || !off) return;
    this.placeInGrid(m, [cell[0] + off[0], cell[1] + off[1], cell[2] + off[2]]);
  }

  /** The grid cell a member currently occupies, or `null`. */
  private cellOf(m: MemberStuff): [number, number, number] | null {
    const c = (m as unknown as { getCoordinates?(): [number, number, number] | null })
      .getCoordinates?.();
    return c ?? null;
  }

  /**
   * Stamp a member into `/world/lounge`'s grid. The zone's `addLocation`
   * sets both the coordinates and the zone back-ref, which is what makes
   * the room resolvable by every zone-carried field afterwards.
   */
  private placeInGrid(m: MemberStuff, cell: [number, number, number]): void {
    const zone = StuffApi.findByTemplatePath<Stuff>(LoungeWarren.ZONE_PATH);
    const place = (zone as unknown as {
      addLocation?(l: unknown, x: number, y: number, z: number): void;
    } | null)?.addLocation;
    if (zone && typeof place === 'function') {
      place.call(zone, m, cell[0], cell[1], cell[2]);
      return;
    }
    (m as unknown as { setCoordinates?(v: [number, number, number]): void })
      .setCoordinates?.(cell);
  }

  /**
   * ⭐ A doorway eases shut on a room and on nothing else: whatever is loose in
   * it goes to the host first, as the people do, and so does Stew, who may be
   * standing in it with a pie. Only what every lounge room is born with (its
   * table, its floor) goes with the room.
   */
  protected override reapMember(m: MemberStuff): void {
    const host = this.getCurrentHost();
    if (host && host !== m && this.hasMember(m)) {
      for (const thing of [...m.getContents()]) {
        if (MixinApi.isHasInteractive(thing) || thing.isFixedInPlace()) continue;
        ContainmentApi.move(thing, host);
      }
    }
    super.reapMember(m);
  }

  /**
   * Population reconcile — merge-low only (budding is handled eagerly by
   * the arrival witness). A satellite below the merge watermark schedules
   * a drain-and-reap after the grace; the timer re-checks at fire time
   * (no thrash) and the host is never reaped. No live rebalancing of
   * healthy rooms.
   */
  protected async reconcile(): Promise<void> {
    const host = this.getCurrentHost();
    for (const s of this.getMembers()) {
      if (s === host) continue;
      const occ = this.occupantsOf(s).length;
      if (occ < this.mergeWatermark) {
        if (!this._reapTimers.has(s)) {
          const handle = ScheduleApi.schedule(this.reapGraceMs, () => {
            this._reapTimers.delete(s);
            if (
              this.hasMember(s) &&
              s !== this.getCurrentHost() &&
              this.occupantsOf(s).length < this.mergeWatermark
            ) {
              this.reapMember(s);
              this.emitMergeCue(s);
            }
          });
          this._reapTimers.set(s, handle);
        }
      } else {
        const pending = this._reapTimers.get(s);
        if (pending) {
          ScheduleApi.cancel(pending);
          this._reapTimers.delete(s);
        }
      }
    }
  }

  /**
   * Wire the host-only fixtures: a north exit to Dave's Bar, the stairs
   * down to the restroom, and what the row stands in the main room (`props`). The host is a non-singleton clone (a shared
   * template path), so each back-exit holds a live ref. Satellites reach
   * both by walking to the host.
   */
  protected async wireHostFixtures(host: MemberStuff): Promise<void> {
    const hostEx = this.requireExitable(host);
    const bar = await StuffApi.singleton<ExitableContainer>(LoungeWarren.BAR_PATH);
    await hostEx.addBidirectionalExit(bar, LoungeWarren.BAR_DIRECTION, {
      opposite: LoungeWarren.BAR_OPPOSITE,
      keepLiveDestination: true,
    });
    // ⭐ A way wheels cross: the bar's hand truck leaves by it (eternal-city
    // fix round). The bare passage it cloned admits only the ground PACES
    // (empty `media`), so a hitched cart was refused "You can't drag the
    // cart that way"; ground admits the cart's `wheeled` passage too. Set
    // on the pair here because the way is wired here — no row authors it.
    for (const way of [hostEx.getExit(LoungeWarren.BAR_DIRECTION), bar.getExit(LoungeWarren.BAR_OPPOSITE)]) {
      if (way === undefined) throw new Error('LoungeWarren: the lounge↔bar way did not wire both sides');
      way.setMedia(['ground']);
    }
    /*
     * ⭐ Plot the host, DERIVED from the bar rather than authored: the
     * host sits one cell along `BAR_OPPOSITE` from Dave's, which is the
     * same fact the exit pair above already states. Move the bar in its
     * row and the lounge follows it, because nothing here repeats the
     * bar's coordinates.
     */
    const barCell = this.cellOf(bar as unknown as MemberStuff);
    const back = NavigationApi.directionOffset(LoungeWarren.BAR_OPPOSITE);
    if (barCell && back) {
      this.placeInGrid(host, [
        barCell[0] + back[0],
        barCell[1] + back[1],
        barCell[2] + back[2],
      ]);
    }
    // ⭐ The stairs down to the restroom (sanitation D23): wired onto the
    // host the way the bar's doorway is, a live ref back up (the host is a
    // non-singleton clone), so the restroom always leads up to whichever
    // room is the host now.
    const restroom = await StuffApi.singleton<ExitableContainer>(LoungeWarren.RESTROOM_PATH);
    await hostEx.addBidirectionalExit(restroom, LoungeWarren.RESTROOM_DIRECTION, {
      opposite: LoungeWarren.RESTROOM_OPPOSITE,
      keepLiveDestination: true,
    });
    this.furnishHost();
  }

  /**
   * ⭐ Stand what the row lists in the main room. Each is the one of its row: live
   * already, it is moved; lost with the last main room, it is stood up again, on
   * its record when it keeps one (the rack).
   *
   * ⚠ Kicked, never awaited, as what is attached to a place is
   * (`LocationZone.standUpAttached`): the terminal, stood up by a route, waits for
   * the host this is part of making.
   */
  private furnishHost(): void {
    for (const row of this.props) {
      StuffApi.singleton<Stuff & Containable>(row)
        .then((thing) => {
          const host = this.getCurrentHost();
          if (host !== null) ContainmentApi.move(thing, host);
        })
        .catch((err: unknown) => console.warn(`LoungeWarren: '${row}' does not stand in the main room:`, err));
    }
  }

  /**
   * Remove the host-only fixtures' neighbor-side halves (Dave's `south`,
   * the restroom's `up`) left dangling when the old host was destroyed, so
   * `wireHostFixtures` can re-install them onto the new host cleanly.
   * Idempotent — a no-op for a neighbor not loaded or an exit gone.
   */
  protected async unwireHostFixtures(): Promise<void> {
    for (const [path, dir] of [
      [LoungeWarren.BAR_PATH, LoungeWarren.BAR_OPPOSITE],
      [LoungeWarren.RESTROOM_PATH, LoungeWarren.RESTROOM_OPPOSITE],
    ] as const) {
      const room = StuffApi.findByTemplatePath<ExitableContainer>(path);
      const exit = room?.getExit(dir);
      if (!room || !exit) continue;
      room.removeExit(dir);
      StuffApi.destruct(exit as unknown as Stuff);
    }
  }

  // ─────────────────────────── cues ───────────────────────────────

  /** Diegetic budding cue — a new doorway opens in the host room. */
  private emitBudCue(host: MemberStuff): void {
    try {
      MessageApi.scene(host)
        .topic('act.deed')
        .toContents(Mml.compose`A new doorway eases open along the wall.`)
        .send();
    } catch {
      /* cues are flavor; never let one break the topology change */
    }
  }

  /** Diegetic merging cue — a doorway eases shut as a room is reaped. */
  private emitMergeCue(satellite: MemberStuff): void {
    try {
      MessageApi.scene(satellite)
        .topic('act.deed')
        .toContents(Mml.compose`A doorway eases quietly shut.`)
        .send();
    } catch {
      /* flavor only */
    }
  }
}

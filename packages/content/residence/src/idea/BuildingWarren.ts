/**
 * BuildingWarren — **the generic elastic apartment building** (residences
 * D3/D12): the shared holdings + circulation base one cardinality up
 * from the dorm — a Warren whose member is a multi-room UNIT (a keyed
 * {@link HoldingWarren} instance), fully data-driven: the lobby, the
 * corridor row, the unit programme, the linear plan and the capacity
 * dial are all authored fields, so a second building anywhere — or the
 * future SHOP unit under a `commercial` land use — is a row, never a
 * class. Nothing here keys on `residential`.
 *
 * Circulation = corridors stacked off the lobby (the dorm shape); unit
 * doors = {@link FrontDoorExit} (`unit-<pos>` off the corridor, keyway
 * off the durable parcel row); the slot grammar is `f<floor>-u<pos>` (a
 * distinct `u` leaf so dorm tooling never misreads a unit extent).
 */

import { LettingWarren } from '../lib/LettingWarren';
import { SingletonMixin } from '@saxonberg/server/mud/lib/stuff/Singleton';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { PersistableApi } from '@saxonberg/server/mud/api/persistable';
import Exit from '@saxonberg/server/mud/lib/boundary/Exit';
import FrontDoorExit from './FrontDoorExit';
import CirculationExit from './CirculationExit';
import UpstairsExit from './UpstairsExit';
import HoldingWarren from './HoldingWarren';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import type { Exitable } from '@saxonberg/server/mud/lib/boundary/Exitable';
import type { VetoResult } from '@saxonberg/server/mud/lib/errors';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';

/**
 * The exit-kind ROWS this warren's edges are cloned from. ⚠ `residence`
 * does not depend on `generic-objects`, so the plain legs use the
 * PLATFORM's default passage rather than that pack's stair row — a
 * system pack stays dependency-light.
 */
const WAY_OUT_KIND = '/system/residence/idea/exits/way-out';
const STAIR_KIND = '/platform/idea/exits/passage';
const UPSTAIRS_KIND = '/system/residence/idea/exits/upstairs';
const FRONT_DOOR_KIND = '/system/residence/idea/exits/front-door';
/** The door a unit's front way carries (boundary build, D6) — bolted, keyed to the unit. */
const FRONT_DOOR_ROW = '/system/residence/thing/boundaries/keyed-door';

type MemberStuff = Stuff & Container;
type ExitableContainer = Stuff & Container & Exitable;

const BuildingWarrenBase = SingletonMixin(LettingWarren);

export default class BuildingWarren extends BuildingWarrenBase {
  static fieldMeta: FieldMeta = {
    ...LettingWarren.fieldMeta,
    programmePath: { persistent: true, authorable: true, authorPicker: 'Template' },
    agencyPath: { persistent: true, authorable: true, authorPicker: 'Template' },
    domicile: { persistent: true, authorable: true },
    unitsBranch: { persistent: true, authorable: true },
    corridorTemplate: { persistent: true, authorable: true, authorPicker: 'Template' },
    lobbyPath: { persistent: true, authorable: true, authorPicker: 'Template' },
  };

  /** The unit programme row every leased unit is a keyed instance of. */
  public programmePath: string = '';

  /** The corridor row every minted floor clones from. */
  public corridorTemplate: string = '';

  /** The letting agency — the Organization whose staff let the units (D9). */
  public agencyPath: string = '';

  /** The address a let stamps as the tenant's domicile. */
  public domicile: string = '';

  /** The branch unit leaves hang off under the building's extent (`units`). */
  public unitsBranch: string = '';

  /** The building's authored ground-floor landing. */
  public lobbyPath: string = '';

  /** A load-bearing process-lifetime singleton is never culled. */
  public canEvict(): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  public getProgrammePath(): string {
    return this.programmePath;
  }

  public setProgrammePath(value: string): void {
    this.programmePath = value;
  }

  public getAgencyPath(): string {
    return this.agencyPath;
  }

  public setAgencyPath(value: string): void {
    this.agencyPath = value;
  }

  public getDomicile(): string {
    return this.domicile;
  }

  public setDomicile(value: string): void {
    this.domicile = value;
  }

  public getUnitsBranch(): string {
    return this.unitsBranch;
  }

  public setUnitsBranch(value: string): void {
    this.unitsBranch = value.replace(/^\/+|\/+$/g, '');
  }

  // ─────────────── LettingWarren policy hooks ─────────────────────────

  protected lettingOrganizationPath(): string {
    return this.agencyPath;
  }

  protected domicileAddress(): string {
    return this.domicile;
  }

  protected unitBranch(): string {
    return this.unitsBranch;
  }

  protected programmeRowPath(): string {
    return this.programmePath;
  }

  public getCorridorTemplate(): string {
    return this.corridorTemplate;
  }

  public setCorridorTemplate(value: string): void {
    this.corridorTemplate = value;
  }

  public getLobbyPath(): string {
    return this.lobbyPath;
  }

  public setLobbyPath(value: string): void {
    this.lobbyPath = value;
  }

  /**
   * On warm: rebuild the caches from the durable slot set and, just
   * after, install the lobby's `up` stair, so the building reconstitutes
   * from just the parcel rows.
   *
   * @hook
   */
  public override async onCreate(context?: unknown): Promise<void> {
    await super.onCreate?.(context);
    try {
      await this.refreshProvisioned();
      this.standFrontage(() => this.installLobbyUpExit());
    } catch (err) {
      console.warn(
        `BuildingWarren(${this.getTemplatePath()}): warm failed:`,
        err,
      );
    }
  }

  // ─────────────── CirculationWarren policy hooks ─────────────────────

  /** Stand one unit up whole: the keyed programme, woken (D16). */
  protected async standUpHolding(key: string): Promise<MemberStuff> {
    if (!this.programmePath) {
      throw new Error(
        `BuildingWarren(${this.getTemplatePath()}): no programmePath authored`,
      );
    }
    const programme = await StuffApi.clone<MemberStuff>(this.programmePath);
    this.addMember(programme);
    await PersistableApi.restoreOrSeed(programme, key);
    await (programme as unknown as { wake(): Promise<void> }).wake();
    return programme;
  }

  /** Every minted floor is a corridor clone. */
  protected circulationTemplateFor(): string | null {
    return this.corridorTemplate || null;
  }

  /** Wire a fresh corridor into the stairwell: `down` to the floor
   *  below (the lobby for f1), and this floor's `up` stair. */
  protected async wireCirculationNode(
    nodeId: string,
    corridor: MemberStuff,
  ): Promise<void> {
    const n = Number(nodeId.slice(nodeId.lastIndexOf(':') + 1));
    if (!MixinApi.isExitable(corridor)) return;
    const corrEx = corridor as ExitableContainer;

    const below = n === 1 ? await this.lobby() : await this.ensureNode(`main:${n - 1}`);
    if (below && MixinApi.isExitable(below) && !corrEx.getExit('down')) {
      // ⭐ The ROOM installs, from a kind ROW — `installExit` is the one
      // path, and `bind` is gated on the room being party to the edge.
      await corrEx.installExit(STAIR_KIND, {
        direction: 'down',
        source: corridor,
        destination: below as ExitableContainer,
        keepLiveDestination: true,
        oneWay: true,
      });
    }
    if (!corrEx.getExit('up')) {
      await corrEx.installExit<UpstairsExit>(
        UPSTAIRS_KIND,
        {
          direction: 'up',
          source: corridor,
          destinationPath: this.corridorTemplate,
        },
        (e) => e.configureNode(this, `main:${n + 1}`),
      );
    }
  }

  /** The unit's locked front door — `unit-<pos>` off its corridor,
   *  eager on the programme's entry ROW (D17). */
  protected async entryEdgeFor(
    key: string,
    corridor: ExitableContainer,
  ): Promise<Exit | null> {
    const m = /f(\d+)-u(\d+)$/.exec(key);
    if (!m) return null;
    const dir = `unit-${m[2]}`;
    const existing = corridor.getExit(dir);
    if (existing) {
      await this.hangEntryDoor(key, FRONT_DOOR_ROW, existing as unknown as Exit);
      return existing as unknown as Exit;
    }
    const entryRow = await HoldingWarren.entryRowOf(this.programmePath);
    const edge = await corridor.installExit<FrontDoorExit>(
      FRONT_DOOR_KIND,
      { direction: dir, source: corridor, destinationPath: entryRow },
      (e) => e.configureFrontDoor(this, key),
    );
    // ⭐ The unit's front door is ONE door (boundary build): this edge is
    // its corridor side; the entry room's `out` is its inside.
    await this.hangEntryDoor(key, FRONT_DOOR_ROW, edge as unknown as Exit);
    return edge as unknown as Exit;
  }

  /** Wire the unit's way OUT: the entry room's `out` back to its
   *  floor's corridor. */
  protected override async wireHubExit(holding: MemberStuff): Promise<void> {
    const entry = this.entryRoomOf(holding);
    const key = (
      holding as unknown as { getPersistenceKey(): string | null }
    ).getPersistenceKey?.();
    if (!key || !MixinApi.isExitable(entry)) return;
    const node = this.getPlatPlan().nodeOfSlot(key.slice(key.lastIndexOf('/') + 1));
    if (!node) return;
    if (!this.nodeReachable(node) && this.circulationForNode(node) === null) return;
    const entryEx = entry as ExitableContainer;
    const out =
      (entryEx.getExit('out') as unknown as Exit | undefined) ??
      (await entryEx.installExit<CirculationExit>(
        WAY_OUT_KIND,
        { direction: 'out', source: entry, destinationPath: this.corridorTemplate, oneWay: true },
        (e) => e.configureNode(this, node),
      ));
    // The inside of the front door: free (no key to leave your own home).
    await this.hangEntryDoor(key, FRONT_DOOR_ROW, out, entry as unknown as Stuff);
    await this.standBeyond(out, node);
  }

  // ─────────────── Warren policy hooks ────────────────────────────

  protected async createMember(): Promise<MemberStuff> {
    throw new Error('BuildingWarren stands holdings up via admit');
  }

  public async admitArrival(): Promise<void> {
    /* buildings don't population-bud */
  }

  protected attachmentFor(): { direction: string } {
    return { direction: 'out' };
  }

  protected async wireHostFixtures(): Promise<void> {
    /* the lobby is authored, not a host */
  }

  protected async unwireHostFixtures(): Promise<void> {
    /* no-op */
  }

  // ─────────────────── private helpers ────────────────────────────

  private async lobby(): Promise<ExitableContainer | null> {
    if (!this.lobbyPath) return null;
    const lobby = await StuffApi.singleton<Stuff>(this.lobbyPath);
    return MixinApi.isExitable(lobby) && MixinApi.isContainer(lobby)
      ? (lobby as ExitableContainer)
      : null;
  }

  private async installLobbyUpExit(): Promise<void> {
    const lobby = await this.lobby();
    if (!lobby || lobby.getExit('up')) return;
    await lobby.installExit<UpstairsExit>(
      UPSTAIRS_KIND,
      {
        direction: 'up',
        source: lobby,
        destinationPath: this.corridorTemplate,
      },
      (e) => e.configureNode(this, 'main:1'),
    );
  }
}

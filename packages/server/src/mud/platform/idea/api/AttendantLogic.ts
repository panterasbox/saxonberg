// AttendantLogic — the storefront-attention **background service** behind
// AttendantApi. NOT the venue's behavior (that lives on AttendantMixin, where
// the queue + leases are); this is the one genuinely Api-shaped piece: a
// process-level scheduled service with a retained timer + a boot seam.
//
// It runs the exclusive-resource anti-grief guard — the LEASE eviction — as
// the ResidencyLogic shape: a lazy real-time sweep that *informs* each point,
// and the point *decides* (`evictIdleLeases`), plus an instant linkdead release
// (`dropCustomer`). The engine drives cadence; the object owns the decision.
//
// See docs/subsystems/attendant.md.

import { StuffApi } from '../../../api/stuff';
import { ApiLogic } from "../../../lib/stuff/ApiLogic";
import { ScheduleApi, type ScheduleHandle } from "../../../api/schedule";
import { AppApi } from "../../../api/app";
import { AppSettingKeys } from "../../../lib/config/AppSettings";
import { CallSecurity } from "../../../lib/security/decorators";
import { SecurityPolicies } from "../../../lib/security/SecurityPolicies";
import { MixinApi } from "../../../api/mixin";
import { EventApi, type Subscription } from "../../../api/event";
import { TrackedApi, type TrackedDeclaration } from "../../../api/tracked";
import { Events } from "../../../lib/events";
import { Mixins } from "../../../lib/mixin";
import type { Stuff } from "../../../lib/stuff/Stuff";

const AttendantApiCallers = SecurityPolicies.FromModule(
  "/api/attendant#AttendantApi",
);

/**
 * The guard install is also callable by the self-warming
 * `AttendantWarden` singleton (the boot()-retirement shape).
 */
const AttendantBootCallers = SecurityPolicies.AnyOf(
  AttendantApiCallers,
  SecurityPolicies.FromTemplate('/platform/idea/warden/AttendantWarden'),
);

const DEFAULT_SWEEP_MS = 15_000;
const DEFAULT_IDLE_MS = 120_000;

function readInt(key: string, fallback: number): number {
  try {
    const raw = Number(AppApi.setting(key));
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : fallback;
  } catch {
    return fallback;
  }
}

/** The lease sweep and the disconnect drop — this logic's own reads. */
const LeasedReaders = SecurityPolicies.FromModule(
  "/platform/idea/api/AttendantLogic#AttendantLogic",
);

/** @internal */
export class AttendantLogic extends ApiLogic {
  /**
   * ⭐ **The points somebody is waiting at or being served at** (sweep-2
   * K5) — key `''` holds every point with a live lease or a queue, and
   * `cust:<identity>` the points that customer holds a place at. Kept current by
   * the point itself: every write of its queue or its leases reports it
   * (`TrackedApi.touch`), so the 15 s sweep reads only the busy points and a
   * disconnect reads only that customer's — never every counter in the
   * world. A point with nobody at it sits under no key.
   */
  static readonly LEASED: TrackedDeclaration<Stuff> = {
    name: "attendant.leased",
    storage: "index",
    feed: {
      kind: "derived",
      from: Mixins.Attendant,
      reads: ["AttendantMixin._queue", "AttendantMixin._leases"],
      keysOf: (point) => {
        if (!MixinApi.isAttendant(point)) return [];
        const customers = new Set(point.getQueue());
        for (const lease of point.getLeases()) customers.add(lease.customerKey);
        if (customers.size === 0) return [];
        return ["", ...[...customers].map((c) => `cust:${c}`)];
      },
    },
    lifetime: "live",
    rebuild: () =>
      StuffApi.findByMixin(Mixins.Attendant).map((member) => ({ member })),
    readers: LeasedReaders,
  };

  private sweepHandle: ScheduleHandle | null = null;
  private disconnectSub: Subscription<{ playerId: string }> | null = null;

  /** Install the lease sweep + linkdead release (idempotent) — armed by `AttendantWarden.warm`. */
  @CallSecurity(AttendantBootCallers)
  public installGuards(): void {
    if (!this.sweepHandle) {
      this.sweepHandle = ScheduleApi.recurring(
        readInt(AppSettingKeys.attendantLeaseSweepIntervalMs, DEFAULT_SWEEP_MS),
        () => this.runLeaseSweep(),
      );
    }
    if (!this.disconnectSub) {
      this.disconnectSub = EventApi.on<{ playerId: string }>(
        Events.PlayerDisconnected,
        (p) => this.onPlayerDisconnected(p.playerId),
      );
    }
  }

  /** Test seam — run one lease sweep synchronously (the `evictNow` precedent). */
  @CallSecurity(AttendantApiCallers)
  public sweepNowForTesting(): void {
    this.runLeaseSweep();
  }

  /** Test seam — drive the linkdead-release path without the event/boot timer. */
  @CallSecurity(AttendantApiCallers)
  public disconnectForTesting(playerId: string): void {
    this.onPlayerDisconnected(playerId);
  }

  /** The lazy real-time sweep: inform each point of the idle threshold; it evicts. */
  private runLeaseSweep(): void {
    const threshold = readInt(
      AppSettingKeys.attendantLeaseIdleThresholdMs,
      DEFAULT_IDLE_MS,
    );
    const now = Date.now();
    // A copy: an eviction re-keys the point under the read.
    for (const point of [...TrackedApi.members(AttendantLogic.LEASED)]) {
      if (MixinApi.isAttendant(point)) point.evictIdleLeases(now, threshold);
    }
  }

  /** A player's leases + queue places drop the instant they go linkdead. */
  private onPlayerDisconnected(playerId: string): void {
    const key = `/platform/agent/Avatar/${playerId}`;
    for (const point of [...TrackedApi.members(AttendantLogic.LEASED, `cust:${key}`)]) {
      if (MixinApi.isAttendant(point)) point.dropCustomer(key);
    }
  }
}

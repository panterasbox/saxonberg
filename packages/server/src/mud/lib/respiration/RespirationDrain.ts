/**
 * RespirationDrain / RespirationRecovery — the bounded crisis-drain and
 * its sibling recovery engagement. Respiration is the **first concrete
 * engagement producer** in the codebase (the activity framework shipped
 * inert — see `docs/subsystems/activity.md`).
 *
 * Both are `SustainedEngagement`s (no `duration` / `onComplete`): they
 * run until an explicit `SchedulerApi.cancel` ends them, not until a
 * timer completes. Each carries one recurring `ScheduledEmission` that
 * delegates back to the host mixin — the drain math, the death seam, the
 * cancel-on-resume re-resolve all live on `RespirationMixin` where the
 * host state is, so the emission closure stays a thin delegate (the
 * `activity.md` decision-3 caveat: emission closures are pinned to
 * construction; keep them code-only-edit-friendly).
 *
 * Lifecycle dispatch (`onAbort`, `getHost`) routes through the
 * activity-class dispatch index (captured at start).
 */

import type { Stuff } from '../stuff/Stuff';
import type { Engaged, EngagementSlot } from '../activity/Engaged';
import type {
  ScheduledEmission,
  SustainedEngagement,
} from '../../api/scheduler';
import type { AbortReason } from '@saxonberg/types';
import { WorldClockApi } from '../../api/worldclock';
import { RESPIRATION_DEFAULTS } from './Respiration';
import type { Respiration } from './Respiration';

/**
 * ⭐ The breath's beat, in GAME milliseconds: the emission interval in
 * real time (the breath runs on real seconds — Respiration's clock), so
 * one beat spans the interval times the world's rate in game-seconds.
 * Each tick integrates the elapsed time between its stamps, so a coarser
 * beat loses nothing — and a clock jump replays that many fewer (the
 * underwater drive measured
 * 20 s of server work per game day from one frog treading water).
 */
function breathBeatMs(): number {
  const realMs = RESPIRATION_DEFAULTS.EMISSION_INTERVAL_MS;
  let gameMs = realMs;
  try {
    gameMs = WorldClockApi.toGameSeconds(realMs / 1000) * 1000;
  } catch {
    gameMs = realMs;
  }
  // Never finer than one beat per real interval (a clock slower than
  // real time keeps the real-time beat).
  return Math.max(realMs, gameMs);
}

/**
 * Why a body is failing to exchange air. The engine is built
 * medium-agnostic / three-trigger-ready, but only `'medium'` (W1) and
 * `'supply'` (W2 tank-exhausted) are produced in this build; `'channel'`
 * (strangulation / voice-theft) is accepted by the type and never fired
 * (no struggle/grapple substrate exists yet — a documented seam).
 */
export type RespirationCause = 'medium' | 'supply' | 'channel';

/** Stamp `startedAt` from game-time when a clock is running; else 0. */
function gameStartedAtMs(): number {
  try {
    return WorldClockApi.getNow().rawValue() * 1000;
  } catch {
    return 0;
  }
}

/**
 * The crisis drain: a body that has stopped exchanging air. Occupies the
 * `'body'` slot (the `'voice'` slot is reserved for the deferred
 * strangulation channel). Its emission lowers `spo2` past the
 * consciousness floor and on to the death seam — see
 * `RespirationMixin.respirationDrainTick`.
 */
export class RespirationDrain implements SustainedEngagement {
  engagementId = '';
  readonly type = 'respiration-drain';
  readonly actor: Stuff & Engaged;
  startedAt = 0;
  readonly slots: ReadonlySet<EngagementSlot> = new Set<EngagementSlot>([
    'body',
  ]);
  readonly interruptibleBy: ReadonlySet<AbortReason> = new Set<AbortReason>();
  readonly cancelable = true;
  readonly cause: RespirationCause;
  readonly emissions: readonly ScheduledEmission[];

  constructor(actor: Stuff & Engaged & Respiration, cause: RespirationCause) {
    this.actor = actor;
    this.cause = cause;
    // Close over the typed host + this engagement — the thin delegate the
    // emission fires (the drain math lives on the mixin). No casts: `actor`
    // is the Respiration host, `this` is the RespirationDrain it ticks.
    this.emissions = [
      {
        intervalMs: breathBeatMs(),
        event: (): void => actor.respirationDrainTick(this),
      },
    ];
  }

  onStart(): void {
    this.startedAt = gameStartedAtMs();
  }

  onAbort(_reason: AbortReason): void {
    // No rollback — aborts fire before any state change, by design.
    void _reason;
  }

  getHost(): Stuff | null {
    return this.actor;
  }
}

/**
 * The recovery: a body that has reached breathable air again. Same shape
 * as the drain, opposite-sign emission — re-raises `spo2` toward baseline
 * and self-cancels at baseline (no overshoot). Keeping recovery an
 * engagement (not an instant snap) makes the unconscious→conscious
 * transition observable on the same cadence the drain used, and the
 * benign steady state stays zero-cost once it self-cancels.
 */
export class RespirationRecovery implements SustainedEngagement {
  engagementId = '';
  readonly type = 'respiration-recovery';
  readonly actor: Stuff & Engaged;
  startedAt = 0;
  readonly slots: ReadonlySet<EngagementSlot> = new Set<EngagementSlot>([
    'body',
  ]);
  readonly interruptibleBy: ReadonlySet<AbortReason> = new Set<AbortReason>();
  readonly cancelable = true;
  readonly emissions: readonly ScheduledEmission[];

  constructor(actor: Stuff & Engaged & Respiration) {
    this.actor = actor;
    this.emissions = [
      {
        intervalMs: breathBeatMs(),
        event: (): void => actor.respirationRecoverTick(this),
      },
    ];
  }

  onStart(): void {
    this.startedAt = gameStartedAtMs();
  }

  onAbort(_reason: AbortReason): void {
    void _reason;
  }

  getHost(): Stuff | null {
    return this.actor;
  }
}


/**
 * ⭐ Treading water (underwater D12) — the cost of staying up. Runs while
 * a body is in water over its head at the surface and nothing holds it
 * up: every tick it pays the tread in effort, cheaper the better it
 * swims, and a body that has nothing left goes under. Same slot as the
 * drain and the recovery: a body is doing one of the three.
 */
export class RespirationTread implements SustainedEngagement {
  engagementId = '';
  readonly type = 'respiration-tread';
  readonly actor: Stuff & Engaged;
  startedAt = 0;
  readonly slots: ReadonlySet<EngagementSlot> = new Set<EngagementSlot>([
    'body',
  ]);
  readonly interruptibleBy: ReadonlySet<AbortReason> = new Set<AbortReason>();
  readonly cancelable = true;
  readonly emissions: readonly ScheduledEmission[];

  constructor(actor: Stuff & Engaged & Respiration) {
    this.actor = actor;
    this.emissions = [
      {
        intervalMs: breathBeatMs(),
        event: (): void => actor.respirationTreadTick(this),
      },
    ];
  }

  onStart(): void {
    this.startedAt = gameStartedAtMs();
  }

  onAbort(_reason: AbortReason): void {
    void _reason;
  }

  getHost(): Stuff | null {
    return this.actor;
  }
}

/**
 * ArchiveWarden — the self-warming home of **the Record's nightly run**
 * (durable-record D9): the copy, then the reset in its mode. Was
 * `ResetWarden`; the reset is now an act on the Record, and a second warden
 * would be a second boot entry for one schedule.
 *
 * ⭐ **One run, at an hour, on the server's wall clock.** At the
 * Archivist's hour (`world.reset.hour`, default `4`, the server process's
 * local real time) it makes the nightly copy and then runs the reset in its
 * mode — `off` does nothing more, `dry-run` logs what it would remove,
 * `enforce` removes it. Not the game clock: the copy protects real data on a
 * real night, and a game hour would come round on the game's pace.
 *
 * Scheduled when copies are configured on this server OR the reset is
 * armed; with neither, nothing is scheduled. `archive reset` re-arms it at
 * once ({@link rearm}) — no restart.
 *
 * ⚠⚠ **The reset is off unless the Archivist arms it**, and it never
 * touches the durable set in any mode (`RESET_DISPOSITIONS`, verb
 * `durable`). A destructive job that ships on by default is a data-loss bug
 * with a schedule.
 *
 * Ordered after WorldClockRegistry on the boot manifest; it must see every
 * registry it may have to re-seed afterwards, and the manifest runs before
 * the world opens.
 */

import { Idea } from '../../lib/stuff/Idea';
import { RecordApi } from '../../api/record';
import { ArchiveApi } from '../../api/archive';
import { ScheduleApi, type ScheduleHandle } from '../../api/schedule';
import { DiagnosticApi } from '../../api/diagnostics';
import { CallSecurity } from '../../lib/security/decorators';
import { SecurityPolicies } from '../../lib/security/SecurityPolicies';
import type { VetoResult } from '../../lib/errors';
import type { EvictionContext } from '../../lib/stuff/Stuff';

/**
 * Who may re-arm the run or fire it now: the Archivist's act
 * (`ArchiveLogic.setReset`) and the test world's `testharness archive-night` (through `TestHarnessLogic`).
 */
const RearmCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/ArchiveLogic#ArchiveLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/TestHarnessLogic#TestHarnessLogic'),
);

const ArchiveWardenBase = Idea;

export default class ArchiveWarden extends ArchiveWardenBase {
  /** The scheduled run — retained so a re-arm cancels it. */
  private runHandle: ScheduleHandle | null = null;

  /** When the scheduled run fires, epoch ms; null when nothing is scheduled. */
  private runAt: number | null = null;

  /** Residency veto — the armed schedule; a culled singleton re-arms nothing. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason: 'ArchiveWarden is a system singleton; never destructed',
    };
  }

  public override async onCreate(_context?: unknown): Promise<void> {
    this.arm();
    await this.copyMissedNight();
  }

  /**
   * ⭐ **A night the server was down is copied late** (durable-record D9):
   * at boot, when the newest copy is older than the most recent hour, the
   * copy is made now and its entry says `late`. The copy only — never a
   * missed reset, which would wipe a world mid-session.
   */
  private async copyMissedNight(): Promise<void> {
    if (!ArchiveApi.copiesConfigured()) return;
    const { hour } = ArchiveApi.resetSchedule();
    const now = Date.now();
    const last = new Date(now);
    last.setHours(hour, 0, 0, 0);
    if (last.getTime() > now) last.setDate(last.getDate() - 1);
    try {
      await ArchiveApi.copy({ late: true, ifMissedSince: last.getTime() });
    } catch (err) {
      // A copy that THREW (one that merely failed to land is its own
      // entry on the Record): loud in the log and the diagnostics.
      console.error('[archive] the late copy failed:', err);
      void DiagnosticApi.record({
        path: '/platform/idea/ArchiveWarden',
        severity: 'error',
        message: `the late copy failed: ${err instanceof Error ? err.message : String(err)}`,
      }).catch(() => undefined);
    }
  }

  /** The instant the next run fires, or null when none is scheduled. */
  public nextRunAt(): number | null {
    return this.runAt;
  }

  /** Cancel the scheduled run and schedule it again from the settings. */
  @CallSecurity(RearmCallers)
  public rearm(): void {
    this.reschedule();
  }

  /**
   * ⭐ The night, now: the copy, then the reset in its mode. Scheduled at
   * the hour; fired on demand by `testharness archive-night` — which is
   * what "jump past 04:00" means in every drive step. Re-schedules after.
   */
  @CallSecurity(RearmCallers)
  public async runNight(): Promise<void> {
    await this.night();
  }

  /** The run itself; the schedule's callback and {@link runNight} share it. */
  private async night(): Promise<void> {
    try {
      await this.copyThenReset();
    } finally {
      this.reschedule();
    }
  }

  /** Cancel whatever is scheduled and schedule again from the settings. */
  private reschedule(): void {
    if (this.runHandle) ScheduleApi.cancel(this.runHandle);
    this.runHandle = null;
    this.runAt = null;
    this.arm();
  }

  /** Schedule the next run, if copies are configured or the reset is armed. */
  private arm(): void {
    if (this.runHandle) return;
    const { mode, hour } = ArchiveApi.resetSchedule();
    const copies = ArchiveApi.copiesConfigured();
    if (!copies && mode === 'off') return;
    const now = Date.now();
    const next = new Date(now);
    next.setHours(hour, 0, 0, 0);
    if (next.getTime() <= now) next.setDate(next.getDate() + 1);
    this.runAt = next.getTime();
    console.warn(
      `[archive] nightly run at ${String(hour).padStart(2, '0')}:00 ` +
        `(${copies ? 'copy' : 'no copy — not configured'}; reset ${mode}), next ${next.toISOString()}`,
    );
    this.runHandle = ScheduleApi.schedule(this.runAt - now, () => {
      this.runHandle = null;
      void this.night().catch((err) => console.error('[archive] nightly run failed', err));
    });
  }

  /**
   * The copy, then the reset in its mode (D9). The copy runs every night,
   * armed or not; a copy that throws is logged and the reset still runs —
   * the reset never touches what the copy protects.
   */
  private async copyThenReset(): Promise<void> {
    try {
      await ArchiveApi.copy();
    } catch (err) {
      // A copy that THREW (one that merely failed to land is its own
      // entry on the Record): loud in the log and the diagnostics.
      console.error('[archive] the nightly copy failed:', err);
      void DiagnosticApi.record({
        path: '/platform/idea/ArchiveWarden',
        severity: 'error',
        message: `the nightly copy failed: ${err instanceof Error ? err.message : String(err)}`,
      }).catch(() => undefined);
    }
    const { mode } = ArchiveApi.resetSchedule();
    if (mode === 'off') return;
    await RecordApi.wipe({ dryRun: mode !== 'enforce' });
  }
}

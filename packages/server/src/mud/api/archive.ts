/**
 * ArchiveApi — **the archive**: the nightly, encrypted, write-once copy of
 * the whole database, kept on the box and off it, and its public log.
 *
 * Every night at `archive.copyHour` (04:00 by default) the server reads every
 * collection, seals it to the archive's public key and lands it on the box
 * (the newest fourteen) and in off-box storage (S3 with Object Lock). The
 * private key exists only as two shares — the Prime Minister's and the
 * Archivist's — held by their holders outside the game, so no one opens,
 * restores or erases the record alone (constitution VI.5). The box tool
 * (`scripts/archive.ts`) is where the shares are used; this Api is the
 * world's side: the copy, and what everyone can read about it.
 *
 * ⚠ Not `RecordApi`: that is the per-player frame store and the nightly wipe
 * (record-layer.md). The archive and the wipe never call each other.
 *
 * See docs/subsystems/archive.md.
 */

import { fileURLToPath } from 'url';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { SecurityApi } from './security';
import { ScheduleApi, type ScheduleHandle } from './schedule';
import { ArchiveLogic } from '../platform/idea/api/ArchiveLogic';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { ArchiveEventKind, ArchiveOutcome } from '../lib/archive/ArchiveEvent';

/** What `archive` shows, each line already worded by the model. */
export interface ArchiveDashboard {
  /** `The archive · kept by the Archivist (…)`. */
  keptBy: string;
  /** `Key: …`, or null when no key has ever been made. */
  key: string | null;
  /** `Last copy: …`, or `Copies are not configured on this server.` */
  copy: string;
  /** `Kept: the newest 14 on the box, 30 days off the box`. */
  kept: string;
  /** `Last drill: …`. */
  drill: string;
  /** `Last restore: …`. */
  restore: string;
}

/** One act of the archive, worded for `archive log`. */
export interface ArchiveAct {
  at: number;
  kind: ArchiveEventKind;
  outcome: ArchiveOutcome;
  /** `today`, `5 Dec`. */
  day: string;
  /** `04:00`, local. */
  time: string;
  /** The rest of the line. */
  detail: string;
}

const LOGIC_PATH = '/platform/idea/api/archive';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/ArchiveLogic', import.meta.url),
);

/** Resolve the HMR-able ArchiveLogic singleton (sync). */
function logic(): ArchiveLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, 'ArchiveLogic') as
        | typeof ArchiveLogic
        | null) ?? ArchiveLogic)(),
  );
}

export class ArchiveApi {
  private constructor() {}

  /** The archive at a glance — what `archive` shows, the same to everyone. */
  static dashboard(): Promise<ArchiveDashboard> {
    return logic().dashboard();
  }

  /** What the archive has done, newest first (`archive log`). */
  static log(limit?: number): Promise<ArchiveAct[]> {
    return logic().log(limit);
  }

  /**
   * Make one copy now, as the night does: every collection, sealed, landed
   * on the box and off it, and recorded — a failure too. `at` stands in for
   * the clock (the harness's night `days-ahead`); `late` marks a copy for a
   * night the server missed. Null when copies are not configured. The test
   * harness's alone: the night's own run is the logic's.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/TestHarnessLogic#TestHarnessLogic'))
  static copy(opts?: { late?: boolean; at?: number }): Promise<ArchiveAct | null> {
    return logic().copy(opts);
  }

  /**
   * Arm the nightly copy for the next `archive.copyHour` on the wall clock;
   * each night re-arms the next from the setting. Arming again replaces the
   * armed night. The world clock's system schedules' alone.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/registry/WorldClockRegistry'))
  static armNightly(): void {
    ArchiveApi.#arm();
  }

  /** The armed night — on the Api, which is never hot-reloaded, so a logic reload never leaves two. */
  static #nightly: ScheduleHandle | null = null;

  static #arm(): void {
    if (ArchiveApi.#nightly) ScheduleApi.cancel(ArchiveApi.#nightly);
    ArchiveApi.#nightly = ScheduleApi.schedule(logic().msToNextNight(), () => {
      ArchiveApi.#nightly = null;
      logic()
        .night()
        .catch((err: unknown) => console.error('[archive] the nightly copy threw', err))
        .finally(() => ArchiveApi.#arm());
    });
  }

  /**
   * At boot: copy late when the newest copy is older than the last copy
   * hour. A database with no copy yet has missed nothing. The world clock's
   * system schedules' alone.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/registry/WorldClockRegistry'))
  static copyIfMissed(): Promise<void> {
    return logic().copyIfMissed();
  }

  /** The hour of the nightly copy, 0–23, server local time. */
  static copyHour(): number {
    return logic().copyHour();
  }
}

SecurityApi.decorateApiClass(ArchiveApi);

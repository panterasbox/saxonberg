/**
 * DiagnosticApi — the author-diagnostics surface: one searchable store
 * fed by three producers (the runtime execution-context guard, the
 * per-file TypeScript check {@link DiagnosticApi.typecheck}, and — for the
 * raw ring only — the console tap), read by the `errors` verb and the CMS
 * diagnostics panel.
 *
 * A content author working through the CMS or the shell has no feedback
 * path for errors in the content they authored: runtime throws in a brain
 * / script / controller dead-end at `console.*` on the server terminal,
 * and ambient TS type errors only surface in CI. This surface closes that
 * gap — structured diagnostics are recorded with a **channel** (a pure
 * function of the path) and the content's **author** (via
 * `ProvenanceApi.authorOf`), delivered to the author on the live stream,
 * and searchable by anyone author-tier.
 *
 * **Store vs ring.** Structured, attributed diagnostics live in the
 * `diagnostics` collection (behind {@link DiagnosticLogic}); the raw,
 * unattributed console ring lives on the backend `ConsoleTap`
 * singleton and is wizard-read-only. `list`/`clear` read the store;
 * `rawTail` reads the ring; the pure taxonomy helpers
 * (`pathToChannel`/`expandSubscription`/`matches`) are re-exported from
 * `lib/diagnostics/DiagnosticChannel` so they're discoverable on the Api
 * face while staying unit-testable in isolation.
 *
 * This Api is a thin forwarding shell: the store logic lives in the
 * hot-reloadable {@link DiagnosticLogic} singleton at
 * `/platform/idea/api/diagnostics`, reached synchronously via
 * `StuffApi.singletonSync`. `dest /platform/idea/api/diagnostics` reloads it. The
 * facade statics are open (the security-meaningful read gates live in the
 * logic, on the context-derived actor — the `MudlogApi` precedent).
 */

import type {
  DiagnosticDoc,
  DiagnosticListFilter,
  RuntimeDiagnostic,
  RawDiagnostic,
  RawConsoleLine,
  RawConsoleFilter,
  TypecheckResult,
} from '@saxonberg/types';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { DiagnosticLogic } from '../platform/idea/api/DiagnosticLogic';
import {
  DiagnosticChannel,
  type SubscribeContext,
} from '../lib/diagnostics/DiagnosticChannel';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';

const LOGIC_PATH = '/platform/idea/api/diagnostics';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/DiagnosticLogic', import.meta.url)
);

/** Resolve the HMR-able DiagnosticLogic singleton (sync). */
function logic(): DiagnosticLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'DiagnosticLogic'
      ) as typeof DiagnosticLogic | null) ?? DiagnosticLogic)()
  );
}

export class DiagnosticApi {
  private constructor() {}

  // ---- Producer-side (write) -------------------------------------------

  /**
   * Record one captured runtime throw (the runRoot guard / command-path
   * capture). Derives the channel + author, writes the row, and tells the
   * content's author, or whoever holds it. No-op without a connection.
   */
  public static async record(d: RuntimeDiagnostic): Promise<void> {
    return logic().record(d);
  }

  /**
   * `err` as the diagnostic to {@link record} about `where`: `what` is what did
   * not happen for it, and heads the message. For a catch that goes on with the
   * rest of its work. It builds and keeps nothing, so it is anyone's.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static failure(what: string, where: string | null, err: unknown): RuntimeDiagnostic {
    return {
      path: where,
      message: `${what}: ${err instanceof Error ? err.message : String(err)}`,
      stack: err instanceof Error ? (err.stack ?? null) : null,
    };
  }

  /**
   * Type-check ONE source file out of process and record what it found
   * (superseding the file's prior compile rows). Rooted at the file, so it
   * answers "does this file type-check", not "did it break its
   * importers". Checks run one at a time; a check takes ~1–3 s and never
   * blocks the world. Throws when `file` is not a `.ts` source inside the
   * kernel's `src/` or a pack's `source/`, or when the check could not run.
   *
   * `opts.live` fires the author push for each row — for callers with no
   * reply of their own (a CMS or Studio save); a verb that reports the
   * result itself passes `false`.
   */
  public static async typecheck(
    file: string,
    opts: { live: boolean }
  ): Promise<TypecheckResult> {
    return logic().typecheck(file, opts);
  }

  /**
   * Record a compile batch for one file: fully replaces the
   * file's prior compile rows (a fixed file clears), and fires the live
   * stream only when `opts.live` (cold-start batches pass `false` so the
   * boot baseline lands silently).
   */
  public static async recordDiagnostics(
    path: string,
    versionId: string,
    diags: readonly RawDiagnostic[],
    opts: { live: boolean }
  ): Promise<void> {
    return logic().recordDiagnostics(path, versionId, diags, opts);
  }

  // ---- Reader-side ------------------------------------------------------

  /**
   * List structured diagnostics matching `filter`, newest-first. Gated to
   * author-tier on the context-derived actor; non-wizards never see
   * TS-source `compile` rows. Returns `[]` for an unauthorized /
   * unattributable context.
   */
  public static async list(
    filter: DiagnosticListFilter
  ): Promise<DiagnosticDoc[]> {
    return logic().list(filter);
  }

  /**
   * The diagnostics that carry one of `refs`, the references people whose
   * commands broke were given, of those {@link list} would show the actor: the
   * same rule, asked of these rows alone (an indexed read). For a player's log.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/RecordLogic#RecordLogic'))
  public static async withReference(
    refs: readonly string[]
  ): Promise<DiagnosticDoc[]> {
    return refs.length === 0 ? [] : logic().list({ ref: refs, limit: refs.length });
  }

  /**
   * Drop all diagnostics for `path`. Returns the delete count, or `-1`
   * when the actor is neither a wizard nor the author of `path`.
   */
  public static async clear(path: string): Promise<number> {
    return logic().clear(path);
  }

  /**
   * Newest-first tail of the raw console ring (the `ConsoleTap`).
   * Unattributed engine output, other players' lines included — the
   * Prime Minister's read. The reader is the acting principal, derived
   * from the dispatched context; the gate is the logic's
   * (controller-liquidity D9). `null` = refused (not the PM).
   */
  public static async rawTail(
    filter: RawConsoleFilter = {}
  ): Promise<RawConsoleLine[] | null> {
    return logic().rawTail(filter);
  }

  // ---- Pure taxonomy (re-exported from DiagnosticChannel) ---------------

  /** The channel (routing key) for an absolute path. See DiagnosticChannel. */
  public static pathToChannel(absPath: string | null | undefined): string {
    return DiagnosticChannel.pathToChannel(absPath);
  }

  /** Expand subscription patterns, resolving `$cwd` live. */
  public static expandSubscription(
    patterns: readonly string[],
    ctx: SubscribeContext
  ): readonly string[] {
    return DiagnosticChannel.expandSubscription(patterns, ctx);
  }

  /** Does `channel` satisfy any expanded subscription pattern? */
  public static matches(
    channel: string,
    expanded: readonly string[]
  ): boolean {
    return DiagnosticChannel.matches(channel, expanded);
  }
}

SecurityApi.decorateApiClass(DiagnosticApi);

/**
 * UpdateEvent — one row in the **`update_events`** collection: the box's
 * ledger (live-ops S3).
 *
 * Three kinds of row, appended and never edited:
 *
 *   - `boot` — the server came up: how long it took (`tookMs`), whether
 *     the stop before it was a crash (`crash` — the newest row before this
 *     boot was not a `stop`), and the boot report's facts (live-ops D9):
 *     the indexes it dropped (`indexesDropped`, `<collection>.<name>`), the
 *     titles it re-granted (`titlesRegranted`, `<pack>: <extent>`), the rows
 *     it left out and why (`rowsLeftOut`, `<pack>: <path> — held by …`) and
 *     the packs that failed to install (`installErrors`, `<pack>: <step> —
 *     <error>`) — each an empty list when there were none;
 *   - `stop` — the server went down on purpose: what the shutdown save
 *     captured (`saved`, `saveMs`), whether it was a planned reboot
 *     (`planned`), why (`reason`) and who asked (`by`);
 *   - `apply` — a merge went live in place, or waited, or failed (the
 *     follower's; live-ops D7).
 *
 * Every row carries `at`, the running build's `sha` and its `version`
 * stamp (*2026.51+4c758d6*). A field that belongs to another kind is
 * ABSENT, never empty. `.N` — the reboots in a week — is counted from the
 * `boot` rows (D18).
 *
 * It `extends Document` purely for persistence (the `ArchiveEvent`
 * precedent). Written by the backend's boot and stop (`AppBootstrap`) and
 * the follower (`MasterFollower`); read the same way. Out of the fiction:
 * nothing in the world reads it.
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';

/** The ledger's three acts. */
export type UpdateEventKind = 'boot' | 'stop' | 'apply';

/** A row's fields; the per-kind ones are absent on the other kinds. */
export interface UpdateEventFields {
  kind: UpdateEventKind;
  at: number;
  /** The running build's full sha, or empty on the null build. */
  sha: string;
  /** The running build's `BuildVersion.stamp()`, or empty. */
  version: string;
  // ── stop ──
  reason?: string;
  by?: string;
  saved?: number;
  saveMs?: number;
  planned?: boolean;
  // ── boot ──
  tookMs?: number;
  crash?: boolean;
  indexesDropped?: string[];
  titlesRegranted?: string[];
  rowsLeftOut?: string[];
  installErrors?: string[];
  // ── apply ──
  iid?: number;
  title?: string;
  need?: string;
  cause?: string;
  outcome?: string;
  reloaded?: number;
  reaches?: number;
  held?: string;
  kept?: number;
  error?: string;
}

/** The per-kind fields, in one list — each persisted only when present. */
const OPTIONAL_FIELDS = [
  'reason',
  'by',
  'saved',
  'saveMs',
  'planned',
  'tookMs',
  'crash',
  'indexesDropped',
  'titlesRegranted',
  'rowsLeftOut',
  'installErrors',
  'iid',
  'title',
  'need',
  'cause',
  'outcome',
  'reloaded',
  'reaches',
  'held',
  'kept',
  'error',
] as const;

/**
 * One row of the box's ledger (see the module header).
 *
 * @internal every writer and reader is the backend's boot, stop and
 * follower — not author surface.
 */
export default class UpdateEvent extends Document {
  static collectionName = Collections.UpdateEvents;
  static fieldMeta: FieldMeta = {
    kind: { persistent: true },
    at: { persistent: true },
    sha: { persistent: true },
    version: { persistent: true },
    ...Object.fromEntries(OPTIONAL_FIELDS.map((f) => [f, { persistent: true }])),
  };

  kind: UpdateEventKind = 'boot';
  at = 0;
  sha = '';
  version = '';
  declare reason?: string;
  declare by?: string;
  declare saved?: number;
  declare saveMs?: number;
  declare planned?: boolean;
  declare tookMs?: number;
  declare crash?: boolean;
  declare indexesDropped?: string[];
  declare titlesRegranted?: string[];
  declare rowsLeftOut?: string[];
  declare installErrors?: string[];
  declare iid?: number;
  declare title?: string;
  declare need?: string;
  declare cause?: string;
  declare outcome?: string;
  declare reloaded?: number;
  declare reaches?: number;
  declare held?: string;
  declare kept?: number;
  declare error?: string;

  /**
   * Fill this blank row with `fields` — `new UpdateEvent().fill({...})`, then
   * `save()`. A Document is built blank (the reads construct it with no
   * argument), so the fields arrive here rather than through a constructor.
   */
  fill(fields: UpdateEventFields): this {
    this.kind = fields.kind;
    this.at = fields.at;
    this.sha = fields.sha;
    this.version = fields.version;
    for (const f of OPTIONAL_FIELDS) {
      const v = fields[f];
      if (v !== undefined) (this as unknown as Record<string, unknown>)[f] = v;
    }
    return this;
  }

  /** The row's fields, plain — the per-kind ones only where present. */
  toFields(): UpdateEventFields {
    const out: UpdateEventFields = { kind: this.kind, at: this.at, sha: this.sha, version: this.version };
    for (const f of OPTIONAL_FIELDS) {
      const v = (this as unknown as Record<string, unknown>)[f];
      if (v !== undefined) (out as unknown as Record<string, unknown>)[f] = v;
    }
    return out;
  }
}

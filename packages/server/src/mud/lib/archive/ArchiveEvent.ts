/**
 * ArchiveEvent — one row in the **`archive_events`** collection: one act on
 * the Record (durable-record D7).
 *
 * The Record is the durable set — accounts, logins, characters' records,
 * standing, office holders, the clock — and its nightly encrypted copy. Its
 * acts are four, and each is one row here:
 *
 *   - `copy` — the nightly copy, made by the server at the reset's hour.
 *     No `by`: nobody made it.
 *   - `drill` — the copy restored into a scratch database and read back,
 *     made on the box by whoever holds the keys.
 *   - `restore` — records lost or damaged put back from a copy, on the box,
 *     with its cause.
 *   - `reset` — the Archivist arming or disarming the nightly reset, with
 *     its reason (`archive reset`).
 *
 * ⭐ Written by two hands: the world (`ArchiveLogic`) and the box tool
 * (`scripts/archive.ts`, with the driver, while the world is down). Both
 * write the same shape; a tool-written row reads back through this class.
 *
 * It `extends Document` purely for persistence (the `ModerationEvent`
 * precedent). Append-only. See docs/subsystems/archive.md.
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';

/** The four acts on the Record. */
export type ArchiveEventKind = 'copy' | 'drill' | 'restore' | 'reset';

/** How an act ended. */
export type ArchiveOutcome = 'ok' | 'failed';

/**
 * Why a copy did not land somewhere, as a closed code (worded by the reason
 * rows `archive-copy-<code>`).
 */
export type ArchiveCopyFailure = 'repo-refused' | 'repo-unreachable' | 'box-write' | 'not-configured';

/** Why a drill failed (worded by `archive-drill-<code>`). */
export type ArchiveDrillFailure = 'digest-mismatch' | 'unreadable' | 'too-many-collections';

/** A `copy` row's facts. */
export interface ArchiveCopyFacts {
  /** Rows counted as identities (`tally: identities`). */
  identities: number;
  /** Rows counted as standing (`tally: standing`). */
  standing: number;
  /** The encrypted file's size. */
  bytes: number;
  /** SHA-256 of the encrypted file — checkable by anyone holding it, without the key. */
  fingerprint: string;
  /** Landed on the box. */
  box: boolean;
  /** Landed in the archive repo. */
  repo: boolean;
  /** Why it did not land somewhere. */
  failure?: ArchiveCopyFailure;
  /** Present only on a copy made at boot for a night the server missed. */
  late?: true;
}

/** A `drill` row's facts. */
export interface ArchiveDrillFacts {
  fingerprint: string;
  passed: boolean;
  failure?: ArchiveDrillFailure;
}

/** A `restore` row's facts. */
export interface ArchiveRestoreFacts {
  fingerprint: string;
  /** Rows put back, per collection. */
  restored: Record<string, number>;
  /** Rows already present, left alone. */
  skipped: number;
}

/** A `reset` row's facts. */
export interface ArchiveResetFacts {
  mode: 'off' | 'dry-run' | 'enforce';
  hour: number;
}

/** The fields every row carries, and the three a `copy` row never does. */
export interface ArchiveEventFields {
  at: number;
  kind: ArchiveEventKind;
  outcome: ArchiveOutcome;
  facts: ArchiveCopyFacts | ArchiveDrillFacts | ArchiveRestoreFacts | ArchiveResetFacts;
  /** The identity path of the seat's holder. Absent on a `copy`. */
  by?: string;
  /** The seat was the founder's by default. Absent on a `copy`. */
  byDefault?: boolean;
  /** Why. Absent on a `copy`. */
  reason?: string;
}

/**
 * One act on the Record (see the module header).
 *
 * @internal every caller sits in the archive subsystem (`ArchiveLogic`, the
 * box tool) — its private collaborator, not author surface.
 */
export default class ArchiveEvent extends Document {
  static collectionName = Collections.ArchiveEvents;
  static fieldMeta: FieldMeta = {
    at: { persistent: true },
    kind: { persistent: true },
    outcome: { persistent: true },
    facts: { persistent: true },
    by: { persistent: true },
    byDefault: { persistent: true },
    reason: { persistent: true },
  };

  at = 0;
  kind: ArchiveEventKind = 'copy';
  outcome: ArchiveOutcome = 'ok';
  facts: ArchiveEventFields['facts'] = {} as ArchiveEventFields['facts'];
  declare by?: string;
  declare byDefault?: boolean;
  declare reason?: string;

  /** A new row, unsaved. */
  static of(fields: ArchiveEventFields): ArchiveEvent {
    const row = new ArchiveEvent();
    row.at = fields.at;
    row.kind = fields.kind;
    row.outcome = fields.outcome;
    row.facts = fields.facts;
    if (fields.by !== undefined) row.by = fields.by;
    if (fields.byDefault !== undefined) row.byDefault = fields.byDefault;
    if (fields.reason !== undefined) row.reason = fields.reason;
    return row;
  }

  /** The newest `limit` rows, newest first. */
  static async newest(limit: number): Promise<ArchiveEvent[]> {
    return ArchiveEvent.find<ArchiveEvent>({}, { sort: { at: -1 }, limit });
  }

  /** The newest row of one kind, or null. */
  static async newestOf(kind: ArchiveEventKind): Promise<ArchiveEvent | null> {
    const rows = await ArchiveEvent.find<ArchiveEvent>({ kind }, { sort: { at: -1 }, limit: 1 });
    return rows[0] ?? null;
  }

  /** The newest PASSED drill, or null. */
  static async newestPassedDrill(): Promise<ArchiveEvent | null> {
    const rows = await ArchiveEvent.find<ArchiveEvent>(
      { kind: 'drill', outcome: 'ok' },
      { sort: { at: -1 }, limit: 1 },
    );
    return rows[0] ?? null;
  }

  /** The row's fields, plain. */
  toFields(): ArchiveEventFields {
    return {
      at: this.at,
      kind: this.kind,
      outcome: this.outcome,
      facts: this.facts,
      ...(this.by !== undefined ? { by: this.by } : {}),
      ...(this.byDefault !== undefined ? { byDefault: this.byDefault } : {}),
      ...(this.reason !== undefined ? { reason: this.reason } : {}),
    };
  }
}

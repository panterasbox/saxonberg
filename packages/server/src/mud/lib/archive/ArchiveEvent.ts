/**
 * ArchiveEvent — one row in the **`archive_events`** collection: one act of
 * the archive (archive plan D13).
 *
 * The archive is the nightly, encrypted, write-once copy of the whole
 * database, and the box tool's ceremonies over the copy key's two shares
 * (the Prime Minister's and the Archivist's). Its acts are five:
 *
 *   - `copy` — the nightly copy, made by the server (or by `rekey`, at
 *     once, under the new key);
 *   - `drill` — the newest copy opened with both shares into a scratch
 *     database and checked against its sealed digest;
 *   - `restore` — what was lost put back from a copy, with its cause;
 *   - `re-key` — a new key made and split (`keygen`, `rekey`);
 *   - `re-split` — the same key split afresh, after an appointment.
 *
 * ⭐ Written by two hands: the world (`ArchiveLogic`, the copy) and the box
 * tool (`scripts/archive.ts`, with the driver). Both write the same shape.
 *
 * `archivist` is the Archivist seat's holder when the act ran (null while
 * the seat was vacant and the Prime Minister held both shares), and
 * `archivistName` the name as it was: accounts are wiped while the nightly
 * wipe runs, and the log must still read.
 *
 * It `extends Document` purely for persistence (the `ModerationEvent`
 * precedent). Append-only. See docs/subsystems/archive.md.
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';

/** The archive's five acts. */
export type ArchiveEventKind = 'copy' | 'drill' | 'restore' | 're-key' | 're-split';

/** How an act ended. */
export type ArchiveOutcome = 'ok' | 'failed';

/** Why a copy did not land somewhere (worded by `archive-copy-<code>`). */
export type ArchiveCopyFailure = 'box-write' | 'off-box-refused' | 'off-box-unreachable' | 'key-mismatch' | 'read-failed';

/** Why a drill failed (worded by `archive-drill-<code>`). */
export type ArchiveDrillFailure = 'digest-mismatch' | 'unreadable' | 'too-many-collections';

/** Who held the Archivist's seat when an act ran. */
export interface ArchiveHands {
  /** The seat's holder (player id), or null while it was vacant. */
  archivist: string | null;
  /** That holder's name as it was, or null. */
  archivistName: string | null;
}

/** A `copy` row's facts. */
export interface ArchiveCopyFacts {
  collections: number;
  /** The encrypted file's size. */
  bytes: number;
  /** SHA-256 of the encrypted file — checkable without the key. */
  fingerprint: string;
  /** The fingerprint of the key it was sealed to. */
  key: string;
  box: boolean;
  offBox: boolean;
  failure?: ArchiveCopyFailure;
  /** Present only on a copy made at boot for a night the server missed. */
  late?: true;
}

/** A `drill` row's facts. */
export interface ArchiveDrillFacts extends ArchiveHands {
  fingerprint: string;
  /** When the opened copy was taken. */
  copyAt: number;
  passed: boolean;
  failure?: ArchiveDrillFailure;
}

/** A `restore` row's facts. */
export interface ArchiveRestoreFacts extends ArchiveHands {
  fingerprint: string;
  copyAt: number;
  /** Rows put back. */
  added: number;
  perCollection: Record<string, number>;
  /** Rows already present, left alone. */
  skipped: number;
}

/** A `re-key` row's facts. */
export interface ArchiveReKeyFacts extends ArchiveHands {
  key: string;
  /** The whole PUBLIC key; it opens nothing. */
  recipient: string;
}

/** A `re-split` row's facts. */
export interface ArchiveReSplitFacts extends ArchiveHands {
  key: string;
}

export type ArchiveFacts =
  | ArchiveCopyFacts
  | ArchiveDrillFacts
  | ArchiveRestoreFacts
  | ArchiveReKeyFacts
  | ArchiveReSplitFacts;

/** The fields every row carries. */
export interface ArchiveEventFields {
  at: number;
  kind: ArchiveEventKind;
  outcome: ArchiveOutcome;
  facts: ArchiveFacts;
  /** A restore's cause, or a re-key's reason. Absent otherwise. */
  reason?: string;
}

/**
 * One act of the archive (see the module header).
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
    reason: { persistent: true },
  };

  at = 0;
  kind: ArchiveEventKind = 'copy';
  outcome: ArchiveOutcome = 'ok';
  facts: ArchiveFacts = {} as ArchiveFacts;
  declare reason?: string;

  /** A new row, unsaved. */
  static of(fields: ArchiveEventFields): ArchiveEvent {
    const row = new ArchiveEvent();
    row.at = fields.at;
    row.kind = fields.kind;
    row.outcome = fields.outcome;
    row.facts = fields.facts;
    if (fields.reason !== undefined) row.reason = fields.reason;
    return row;
  }

  /** The newest `limit` rows, newest first. */
  static async newest(limit: number): Promise<ArchiveEvent[]> {
    return ArchiveEvent.find<ArchiveEvent>({}, { sort: { at: -1 }, limit });
  }

  /** The newest row of any of `kinds`, or null. */
  static async newestOf(...kinds: ArchiveEventKind[]): Promise<ArchiveEvent | null> {
    const rows = await ArchiveEvent.find<ArchiveEvent>(
      { kind: { $in: kinds } },
      { sort: { at: -1 }, limit: 1 },
    );
    return rows[0] ?? null;
  }

  /**
   * The newest `re-split` of the key fingerprinted `key` taken after `after`
   * — an older key's re-split says nothing about the key in force.
   */
  static async newestReSplitOf(key: string, after: number): Promise<ArchiveEvent | null> {
    const rows = await ArchiveEvent.find<ArchiveEvent>({ kind: 're-split' }, { sort: { at: -1 }, limit: 50 });
    return rows.find((r) => r.at >= after && (r.facts as { key?: string }).key === key) ?? null;
  }

  /** The newest copy that landed somewhere (on the box or off it), or null. */
  static async newestLandedCopy(): Promise<ArchiveEvent | null> {
    const rows = await ArchiveEvent.find<ArchiveEvent>({ kind: 'copy' }, { sort: { at: -1 }, limit: 50 });
    return rows.find((r) => {
      const f = r.facts as { box?: boolean; offBox?: boolean };
      return f.box === true || f.offBox === true;
    }) ?? null;
  }

  /** The row's fields, plain. */
  toFields(): ArchiveEventFields {
    return {
      at: this.at,
      kind: this.kind,
      outcome: this.outcome,
      facts: this.facts,
      ...(this.reason !== undefined ? { reason: this.reason } : {}),
    };
  }
}

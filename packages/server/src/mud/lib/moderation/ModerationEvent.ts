/**
 * ModerationEvent — one row of the append-only moderation record
 * (`moderation_events`). The `ForumEvent` / `AccountabilityEvent`
 * precedent: a plain `Document`, the row IS the entry; dumb store, smart
 * consumer (`ModerationLogic`).
 *
 * ⭐ **Append-only.** A lift, an extension, a shortening and a citation
 * are new rows (`kind: 'amend'`) that `refers` to the act they change; a
 * report, an automod flag, an appeal and the handling of one are rows
 * too, and so is a seat tuning one of automod's dials (`tune`). Nothing here is ever edited. `n` is the entry number a person
 * types (`conduct appeal 14`, `mod mute --entry 14 --lift`).
 *
 * ⚠⚠ **Out of the fiction (A15).** Nothing in the world reads this
 * record: no belief, regard, renown or accountability row is derived from
 * it. And no row holds an address — those are `account_addresses`, which
 * no Api returns.
 *
 * What a reader may see of a row is decided by its reader:
 * the public log projects seat, rule, node, act and duration and never
 * `subjectKey`, `playerId`, `actorPlayerId`, `note` or `evidence`.
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';
import type { ModerationAct, BanLevel, SanctionClass } from './Sanction';

/** What kind of entry a row is. */
export type ModerationEventKind =
  | 'act'
  | 'amend'
  | 'report'
  | 'flag'
  | 'appeal'
  | 'resolve'
  | 'mode'
  | 'tune';

/**
 * The seat an entry was made from: a position at an organization (with
 * the words the log prints), or the automod check that made it.
 */
export type ModerationSeatRef =
  | { organization: string; position: string; label: string }
  | { automod: string };

/** A line copied into a report, from the reporter's own delivered frames. */
export interface ModerationEvidence {
  at: number;
  topic: string;
  tags: string[];
  body: string;
}

/** The plain-data shape of one row (what `ModerationLogic` writes). */
export interface ModerationEventFields {
  n: number;
  at: number;
  kind: ModerationEventKind;
  act?: ModerationAct | null;
  subjectKey?: string | null;
  playerId?: string | null;
  level?: BanLevel | null;
  node?: string | null;
  until?: number | null;
  class?: SanctionClass | null;
  seat?: ModerationSeatRef | null;
  actorPlayerId?: string | null;
  rule?: number | null;
  refers?: number | null;
  note?: string | null;
  evidence?: ModerationEvidence[];
  line?: { commandId?: string; relayId?: string } | null;
  held?: { commandText: string } | null;
  twitch?: { called: boolean; ok: boolean } | null;
  /** An amendment's change: lift the act, move its end, or cite a rule. */
  change?: { lift?: true; until?: number | null; rule?: number } | null;
  /** A `resolve` row's outcome. */
  resolution?: 'release' | 'dismiss' | 'false-positive' | null;
  /** A slow `mode` row: the seconds each person waits between lines at its node. */
  slowSeconds?: number | null;
  /**
   * A `tune` row: the automod dial a seat moved, from what to what (`to`
   * null: back to the setting).
   */
  setting?: { key: string; from: string; to: string | null } | null;
}

export default class ModerationEvent extends Document {
  static collectionName = Collections.ModerationEvents;
  static fieldMeta: FieldMeta = {
    n: { persistent: true },
    at: { persistent: true },
    kind: { persistent: true },
    act: { persistent: true },
    subjectKey: { persistent: true },
    playerId: { persistent: true },
    level: { persistent: true },
    node: { persistent: true },
    until: { persistent: true },
    class: { persistent: true },
    seat: { persistent: true },
    actorPlayerId: { persistent: true },
    rule: { persistent: true },
    refers: { persistent: true },
    note: { persistent: true },
    evidence: { persistent: true },
    line: { persistent: true },
    held: { persistent: true },
    twitch: { persistent: true },
    change: { persistent: true },
    resolution: { persistent: true },
    slowSeconds: { persistent: true },
    setting: { persistent: true },
  };

  n = 0;
  at = 0;
  kind: ModerationEventKind = 'act';
  act: ModerationAct | null = null;
  subjectKey: string | null = null;
  playerId: string | null = null;
  level: BanLevel | null = null;
  node: string | null = null;
  until: number | null = null;
  class: SanctionClass | null = null;
  seat: ModerationSeatRef | null = null;
  actorPlayerId: string | null = null;
  rule: number | null = null;
  refers: number | null = null;
  note: string | null = null;
  evidence: ModerationEvidence[] = [];
  line: { commandId?: string; relayId?: string } | null = null;
  held: { commandText: string } | null = null;
  twitch: { called: boolean; ok: boolean } | null = null;
  change: { lift?: true; until?: number | null; rule?: number } | null = null;
  resolution: 'release' | 'dismiss' | 'false-positive' | null = null;
  slowSeconds: number | null = null;
  setting: { key: string; from: string; to: string | null } | null = null;
}

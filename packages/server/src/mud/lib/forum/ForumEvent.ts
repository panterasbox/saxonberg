/**
 * ForumEvent — one row of the append-only forum event log
 * (`forum_events`). The `ChronicleEntry` precedent: a plain `Document`,
 * the row IS the event; dumb store, smart consumers.
 *
 * **Dual-write, persist-then-fire.** Every forum mutation in
 * `ForumsLogic` appends exactly one of these rows (`save()` — silent) AND
 * fires a transient {@link ForumEventFired} on `EventApi`, as independent
 * siblings (neither causes the other). The log is the durable
 * audit/archive twin; the live feed is the in-process `EventApi` bus; the
 * CRUD docs stay the queryable truth (not event-sourced).
 *
 * **Append-only** — never mutated or deleted in normal operation (the
 * tamper-evident substrate the deferred structure organizer will need).
 *
 * Every row populates all three dependency keys (`subject`/`thread`/
 * `entry`) so the forum subscription's dependency index routes correctly
 * even for events that nominally touch one level (a `vote-cast` carries its
 * entry's subject + thread so a board-list subscription re-resolves). The
 * subject is a PATH (the floor build, D21).
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';

export type ForumEventKind =
  | 'board-created' // a forum surface lit on a subject
  | 'post-created'
  | 'reply-created'
  | 'vote-cast'
  | 'thread-promoted'
  | 'thread-locked' // locked or unlocked (data.locked)
  | 'thread-pinned' // pinned or unpinned (data.pinned)
  | 'thread-moved' // fired on both boards (data.from, data.to)
  | 'entry-retracted' // by its author (data.priorBody/priorSource/priorTitle — the sealed text)
  | 'entry-removed' // by the board's holder or a moderator (data.reason + the sealed text)
  | 'entry-reacted' // a reaction saved or taken back (data.glyph, data.removed)
  // Argument organizer (cycle 2):
  | 'argument-attached' // a typed-edge claim attached (pro/con/question)
  | 'entry-edited' // a body edit (data.priorBody carries the lossless trail)
  | 'mature'; // the decoupled mature→vote handoff (no consumer in v1)

/** The dependency keys + provenance an event carries (shared with the DTO). */
export interface ForumEventPayload {
  /** The subject's path. */
  subject: string;
  /** Thread-root entry `_id`. */
  thread: string;
  /** The entry this event is about (`_id`). */
  entry: string;
  kind: ForumEventKind;
  /** Actor player/stuff reference. */
  actor: string;
  /** Wall-clock ms at mint time. */
  at: number;
  /** Open per-kind detail bag. */
  data: Record<string, unknown>;
}

export default class ForumEvent extends Document {
  static collectionName = Collections.ForumEvents;
  static fieldMeta: FieldMeta = {
    subject: { persistent: true },
    thread: { persistent: true },
    entry: { persistent: true },
    kind: { persistent: true },
    actor: { persistent: true },
    at: { persistent: true },
    data: { persistent: true },
  };

  subject = '';
  thread = '';
  entry = '';
  kind: ForumEventKind = 'post-created';
  actor = '';
  at = 0;
  data: Record<string, unknown> = {};
}

/**
 * ForumEventFired — the transient in-process twin of a `ForumEvent` row.
 * A `BusEvent`-shaped DTO (the `FieldChangedEvent` precedent): it carries
 * the same dependency keys the Wave 3 forum subscription indexes on. Fired
 * on `EventApi` immediately after the durable row lands (persist-then-fire);
 * persists nothing itself.
 */
export class ForumEventFired {
  static readonly KIND = 'forum.eventFired';
  readonly kind = ForumEventFired.KIND;
  constructor(public readonly payload: ForumEventPayload) {}
}

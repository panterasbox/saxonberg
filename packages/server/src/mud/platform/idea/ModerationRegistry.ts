/**
 * ModerationRegistry — the moderation subsystem's live state
 * (moderation-go-live N8, D3).
 *
 * The record (`moderation_events`) is the truth; this is the cache over it
 * and the few pieces of state that are not records at all:
 *
 *   - **active sanctions per subject** (`account:<userId>`, `guest:<id>`,
 *     `twitch:<id>` …), warmed on use — when one of the account's bodies
 *     enters, or an external chatter first speaks — and rewritten by every
 *     act and amendment. Nothing is scheduled to lift anything: a
 *     `Sanction` is evaluated against the clock at every read;
 *   - **node modes** — a place or channel put in emote-only or slowed (the
 *     record's `mode` rows), loaded once on first use and rewritten by
 *     every mode act or amendment; and, for a slow mode, **when each
 *     person last spoke there** (not a record: the wait is seconds long);
 *   - **the next entry number**, seeded from the record's highest `n`;
 *   - **the moderation clock's offset** — zero in play; the test world's
 *     sanction clock moves it so a ten-minute mute can be seen to end (and
 *     keeps it in the setting `moderation.testClockOffset`, read back here
 *     after a restart — a test world only).
 *
 * Created lazily by `ModerationLogic` (`StuffApi.singletonSync`) — no boot
 * entry. Every method is gated to the logic singleton; the facade is
 * `ModerationApi`. The `ReactionRegistry` shape.
 */

import { Idea } from '../../lib/stuff/Idea';
import type { VetoResult } from '../../lib/errors';
import type { EvictionContext } from '../../lib/stuff/Stuff';
import { CallSecurity } from '../../lib/security/decorators';
import { SecurityPolicies } from '../../lib/security/SecurityPolicies';
import type { BoundaryRole } from '../../lib/security/BoundaryRole';
import type { Sanction } from '../../lib/moderation/Sanction';

const ModerationLogicCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic'),
  SecurityPolicies.SelfOnly,
);

export default class ModerationRegistry extends Idea {
  /** Engine bookkeeping that happens to be Stuff-shaped. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** A process-lifetime singleton is never culled by the self-eviction sweep. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /* ─── state ─── */
  private sanctions: Map<string, Sanction[]> = new Map();
  /** null until loaded from the record. */
  private modes: Sanction[] | null = null;
  /** `<mode entry>|<subject key>` → when that person last spoke under it (moderation ms). */
  private lastLines: Map<string, number> = new Map();
  private nextEntry: number | null = null;
  /** null until first read: the test world seeds it from its setting. */
  private clockOffsetMs: number | null = null;

  /** A subject's folded acts, or null when it has not been warmed. */
  @CallSecurity(ModerationLogicCallers)
  public sanctionsOf(subjectKey: string): readonly Sanction[] | null {
    return this.sanctions.get(subjectKey) ?? null;
  }

  /** Replace a subject's cached acts (a warm, or the rewrite after an act). */
  @CallSecurity(ModerationLogicCallers)
  public setSanctions(subjectKey: string, list: readonly Sanction[]): void {
    this.sanctions.set(subjectKey, [...list]);
  }

  /** The node modes, or null when they have not been loaded. */
  @CallSecurity(ModerationLogicCallers)
  public nodeModes(): readonly Sanction[] | null {
    return this.modes;
  }

  /** Replace the node modes (the load, or the rewrite after a mode act). */
  @CallSecurity(ModerationLogicCallers)
  public setNodeModes(list: readonly Sanction[]): void {
    this.modes = [...list];
  }

  /** When `subjectKey` last spoke under slow mode `entry`, or null. */
  @CallSecurity(ModerationLogicCallers)
  public lastLineUnder(entry: number, subjectKey: string): number | null {
    return this.lastLines.get(`${entry}|${subjectKey}`) ?? null;
  }

  /** Note that `subjectKey` spoke under slow mode `entry` at `at`. */
  @CallSecurity(ModerationLogicCallers)
  public noteLineUnder(entry: number, subjectKey: string, at: number): void {
    this.lastLines.set(`${entry}|${subjectKey}`, at);
  }

  /** Has the entry counter been seeded from the record? */
  @CallSecurity(ModerationLogicCallers)
  public isEntrySeeded(): boolean {
    return this.nextEntry !== null;
  }

  /** Seed the counter: the next entry follows `highest`. */
  @CallSecurity(ModerationLogicCallers)
  public seedEntries(highest: number): void {
    const next = Math.max(0, Math.trunc(highest)) + 1;
    if (this.nextEntry === null || next > this.nextEntry) this.nextEntry = next;
  }

  /**
   * Take the next entry number. ⚠ Throws when unseeded — the logic seeds
   * from the record first, and a number handed out before that could
   * collide with one already written.
   */
  @CallSecurity(ModerationLogicCallers)
  public claimEntry(): number {
    if (this.nextEntry === null) {
      throw new Error('ModerationRegistry.claimEntry: the entry counter is not seeded from the record');
    }
    return this.nextEntry++;
  }

  /** The moderation clock's offset from the wall clock, in ms — null until it is first read. */
  @CallSecurity(ModerationLogicCallers)
  public getClockOffset(): number | null {
    return this.clockOffsetMs;
  }

  @CallSecurity(ModerationLogicCallers)
  public setClockOffset(ms: number): void {
    this.clockOffsetMs = Math.trunc(ms);
  }
}

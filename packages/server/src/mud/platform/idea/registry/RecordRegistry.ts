/**
 * RecordRegistry — what a session's log needs remembered while the server
 * runs (the inbox build; [record-layer.md]): where each signed-in person's
 * session began, and the frames on their way to the store, so a line said a
 * moment ago is in the log before the store has it.
 *
 * Held here and not on `RecordLogic`, which a hot reload builds again: a
 * reload would forget where everybody's session began (sweep-2 G8). In memory,
 * as a session is: a restart, or signing out, ends it. Every method is gated
 * to that logic; the facade is `RecordApi`. The `ModerationRegistry` shape.
 */

import { Idea } from '../../../lib/stuff/Idea';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import type { StoredFrameRow } from '../../../api/record';

const RecordLogicCallers = SecurityPolicies.FromModule('/platform/idea/api/RecordLogic#RecordLogic');

export default class RecordRegistry extends Idea {
  /** Engine bookkeeping that happens to be Stuff-shaped. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** A process-lifetime singleton is never culled by the self-eviction sweep. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /** Where each signed-in person's session began, as a sequence number. */
  private sessions: Map<string, number> = new Map();

  /** By person: their frames a drain has taken and the store may not hold yet. */
  private writing: Map<string, Set<StoredFrameRow>> = new Map();

  /** Where `owner`'s session began: at `from`, when none was under way. */
  @CallSecurity(RecordLogicCallers)
  public sessionOf(owner: string, from: number): number {
    const since = this.sessions.get(owner) ?? from;
    this.sessions.set(owner, since);
    return since;
  }

  /** `owner` signed out. */
  @CallSecurity(RecordLogicCallers)
  public endSession(owner: string): void {
    this.sessions.delete(owner);
  }

  /** `batch` is on its way to the store. */
  @CallSecurity(RecordLogicCallers)
  public writes(batch: readonly StoredFrameRow[]): void {
    for (const row of batch) {
      const rows = this.writing.get(row.owner);
      if (rows === undefined) this.writing.set(row.owner, new Set([row]));
      else rows.add(row);
    }
  }

  /** `batch` got there, or did not: it is waited for no longer. */
  @CallSecurity(RecordLogicCallers)
  public wrote(batch: readonly StoredFrameRow[]): void {
    for (const row of batch) {
      const rows = this.writing.get(row.owner);
      rows?.delete(row);
      if (rows?.size === 0) this.writing.delete(row.owner);
    }
  }

  /** `owner`'s rows on their way. */
  @CallSecurity(RecordLogicCallers)
  public beingWritten(owner: string): StoredFrameRow[] {
    return [...(this.writing.get(owner) ?? [])];
  }

  /** Forget everybody's session (a test's reset). */
  @CallSecurity(RecordLogicCallers)
  public clear(): void {
    this.sessions.clear();
    this.writing.clear();
  }
}

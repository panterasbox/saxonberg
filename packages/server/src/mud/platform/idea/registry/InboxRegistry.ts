/**
 * InboxRegistry — how much room each list of news has left (the inbox build;
 * [social-graph.md § The inbox]). A list is kept to its bound as each entry is
 * filed, whoever is or is not there to read it; knowing the room, one that is
 * not full is never read for it.
 *
 * The entries are documents under a home. Held here and not on `SocialLogic`,
 * which a hot reload builds again (sweep-2 G8). In memory only: forgotten, the
 * next read of a list counts it again. The `ModerationRegistry` shape.
 */

import { Idea } from '../../../lib/stuff/Idea';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

const SocialLogicCallers = SecurityPolicies.FromModule('/platform/idea/api/SocialLogic#SocialLogic');

export default class InboxRegistry extends Idea {
  /** Engine bookkeeping that happens to be Stuff-shaped. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** A process-lifetime singleton is never culled by the self-eviction sweep. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /** By list folder: at least how many more entries it takes before it could be over its bound. Only for a list read once. */
  private room: Map<string, number> = new Map();

  /** Undefined for a list nobody has read yet. */
  @CallSecurity(SocialLogicCallers)
  public getRoom(folder: string): number | undefined {
    return this.room.get(folder);
  }

  @CallSecurity(SocialLogicCallers)
  public setRoom(folder: string, room: number): void {
    this.room.set(folder, room);
  }
}

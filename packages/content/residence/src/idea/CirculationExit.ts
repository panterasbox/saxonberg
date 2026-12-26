/**
 * CirculationExit — a way onto a holdings institution's circulation (its
 * corridor, its lane), stood up when it is first wanted: a
 * `DeferredDestinationExit` whose far side is one node of the plan
 * (`ensureNode`), so the room it leads FROM is whole without it.
 *
 * ⭐ It is the way out of a holding (`/system/residence/idea/exits/way-out`):
 * somebody waking in their own room waits for their room, never for the
 * corridor outside it and the lobby below that (#303). The institution stands
 * the node up just after; whoever goes out before it has done waits then.
 * {@link UpstairsExit} is the stair, which adds the climb's own refusal.
 */

import DeferredDestinationExit from '@saxonberg/server/mud/lib/boundary/DeferredDestinationExit';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import type { CirculationWarren } from '@saxonberg/server/mud/lib/place/CirculationWarren';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';

export default class CirculationExit extends DeferredDestinationExit {
  private warrenPath = '';
  protected targetNode = '';

  /**
   * ⭐ What the constructor used to take, as a set-once step. The exit is a
   * clone of its kind row, so `direction`, `source` and the destination row
   * arrive through `Exitable.installExit`'s `bind`; only the two facts a ROW
   * cannot know — which warren, which node — arrive here.
   */
  public configureNode(warren: CirculationWarren, targetNode: string): void {
    this.warrenPath = warren.getTemplatePath() ?? '';
    this.targetNode = targetNode;
  }

  protected warren(): CirculationWarren | null {
    return StuffApi.findByTemplatePath<CirculationWarren>(this.warrenPath) ?? null;
  }

  protected override async computeDestination(): Promise<Stuff & Container> {
    const room = (await this.warren()?.ensureNode(this.targetNode)) ?? null;
    if (!room) {
      throw new Error(`${this.constructor.name}: node ${this.targetNode} has no provisioned holdings`);
    }
    return room;
  }

  /** The node this way leads to, if it stands: its row is every such node's, so never found by path. */
  public override peekDestination(): Stuff | null {
    return this.liveDestination() ?? this.warren()?.circulationForNode(this.targetNode) ?? null;
  }
}

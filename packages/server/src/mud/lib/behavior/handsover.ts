/**
 * `handsover` brain — ⭐ **what was made for you is put in your hands**: a
 * piece made to order waits in the shop, and whoever is at their post gives it
 * to its owner the next time they are both in the room and it is finished —
 * the maker or not, however long it has waited.
 *
 * A seat's duty, listed twice: on `arrival`, so a customer coming back is
 * served as they walk in (or told it is not ready), and as a `candidate`, for
 * one who waited in the shop while it was finished.
 *
 * config: `{ from: <the fixture's row path>, early?: <line> }` — what keeps
 * the finished pieces, standing in the host's room, and what is said to
 * somebody who has come before theirs is ready.
 */

import type { EngagementSlot } from '../activity/Engaged';
import type { BrainContext, BrainStatics } from './brain';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from '../spatial/Container';
import type { HeldGoodsShelf } from '../retail/HeldGoods';
import type { TaskKind } from './Urgency';
import { Urgency } from './Urgency';
import { MixinApi } from '../../api/mixin';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';

export const brain = class {
  static label = 'handsover';
  static kind: TaskKind = 'work';
  static summary =
    'Hands a finished piece, made to order and kept in the shop, to its owner when they are in.';
  static claims: readonly EngagementSlot[] = ['hands'];

  /** No `because`: the handing over is what the room sees. */
  static urgency(ctx: BrainContext): Urgency {
    const here = shopOf(ctx);
    return here !== null && here.people.some((p) => here.shelf.finishedFor(p).length > 0)
      ? new Urgency('pressing')
      : new Urgency('idle');
  }

  static act(ctx: BrainContext): void {
    const here = shopOf(ctx);
    if (here === null) return;
    const arrived = ctx.perceived?.subject;
    const { host, config } = ctx;
    for (const person of here.people) {
      if (arrived && arrived.stuffId !== person.stuffId) continue;
      const pieces = here.shelf.handToOwner(person);
      for (const piece of pieces) {
        const made = MixinApi.isWearable(piece) ? piece.madeToPhrase(person) : '';
        MessageApi.scene(host)
          .topic('act.deed')
          .toTarget(person, Mml.compose`${host.getPresentation()} hands you ${Mml.thing(piece)}${made ? ` ${made}` : ''}.`)
          .send();
      }
      if (arrived && pieces.length === 0 && typeof config.early === 'string' && here.shelf.unfinishedFor(person).length > 0) {
        ctx.say(config.early, person);
      }
    }
  }
} satisfies BrainStatics;

/** The fixture the config names and the people in the host's room, or `null` when it does not stand here. */
function shopOf(ctx: BrainContext): { shelf: Stuff & HeldGoodsShelf; people: (Stuff & Container)[] } | null {
  const { host, config } = ctx;
  const room = MixinApi.isContainable(host) ? host.getContainer() : null;
  if (!room || !MixinApi.isContainer(room)) return null;
  const contents = room.getContents() as Stuff[];
  const shelf = contents.find(
    (t): t is Stuff & HeldGoodsShelf => t.getTemplatePath() === config.from && MixinApi.isHeldGoodsShelf(t),
  );
  if (!shelf) return null;
  const people = contents.filter((p): p is Stuff & Container => p !== host && p.isAgent() && MixinApi.isContainer(p));
  return { shelf, people };
}

/**
 * TimekeeperControllerBase — what `timer`, `stopwatch` and `alarm` share: what
 * there is to keep time with. The Clock on your line, when something you carry
 * shows it, and whatever stands in reach that times: an hourglass, a stopwatch,
 * a clock with a bell. The most exact is first; `with` names one.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import type { MqlOneResult } from '../../../../../api/mql';
import { MixinApi } from '../../../../../api/mixin';
import { Mixins } from '../../../../../lib/mixin';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import type { Reminding, ReminderKind } from '../../../../../lib/time/Reminding';
import type { MechanicalMovement } from '../../../../../lib/time/MechanicalMovement';

export interface TimekeeperModel extends CommandModel {
  /** `with <timekeeper>`. */
  timekeeper?: MqlOneResult;
}

export abstract class TimekeeperControllerBase<M extends TimekeeperModel> extends CommandController<M> {
  /** Everything of one kind to keep time with, the most exact first; only the one named, when one is. */
  protected timekeepers<T>(model: M, context: CommandContext, is: (it: Stuff) => it is Stuff & T): (Stuff & T)[] {
    const giver = context.commandGiver;
    const onLine: Stuff[] = MixinApi.isHasLine(giver) ? giver.getHostedApps().filter((app) => giver.appRefusal(app) === null) : [];
    const named = model.timekeeper;
    if (named === undefined) return [...onLine, ...this.byExactness(this.reachableMarks(giver))].filter(is);
    const it = named.stuff;
    if (it === null) return [];
    // A phone or a watch that shows your line is your Clock.
    const shows = MixinApi.isLineCarrier(it) && it.lineRefusalFor(giver, null) === null;
    return (shows ? onLine : [it]).filter(is);
  }

  /** What there is that can be asked for a span, or for an hour. */
  protected keepersOf(kind: ReminderKind, model: M, context: CommandContext): (Stuff & Reminding)[] {
    return this.timekeepers(model, context, (it): it is Stuff & Reminding => MixinApi.isReminding(it) && it.canKeep(kind));
  }

  /** The truest movement first; what has none keeps time as it is, and comes before them. */
  private byExactness(things: readonly Stuff[]): Stuff[] {
    const goes = (it: Stuff): it is Stuff & MechanicalMovement => MixinApi.hasMixin(it, Mixins.MechanicalMovement);
    const worse = (a: Stuff, b: Stuff): boolean => goes(a) && (!goes(b) || a.isFurtherOutThan(b));
    return [...things].sort((a, b) => (worse(a, b) ? 1 : worse(b, a) ? -1 : 0));
  }

  protected nothingToKeepTimeWith(context: CommandContext): void {
    context.refuse({ ok: false, reason: 'no-timekeeper' });
  }
}

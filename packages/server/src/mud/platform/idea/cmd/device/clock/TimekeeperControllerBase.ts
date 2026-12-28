/**
 * TimekeeperControllerBase — what `timer`, `stopwatch` and `alarm` share: what
 * there is to keep time with. The Clock on your line, when something you carry
 * shows it, and whatever stands in reach that times: an hourglass, a stopwatch,
 * a clock with a bell. The most exact is first; `with` names one.
 *
 * ⭐ A person's Clock is theirs: the one on your own line answers you, and
 * nobody else's does, whatever `with` names it by.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import type { MqlOneResult } from '../../../../../api/mql';
import { MixinApi } from '../../../../../api/mixin';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import type { Reminding, ReminderKind } from '../../../../../lib/time/Reminding';
import type { ClockDrifting } from '../../../../../lib/time/ClockDrifting';

export interface TimekeeperModel extends CommandModel {
  /** `with <timekeeper>`. */
  timekeeper?: MqlOneResult;
}

export abstract class TimekeeperControllerBase<M extends TimekeeperModel> extends CommandController<M> {
  /** Everything of one kind to keep time with, the most exact first; only the one named, when one is. */
  protected timekeepers<T>(model: M, context: CommandContext, is: (it: Stuff) => it is Stuff & T): (Stuff & T)[] {
    const giver = context.commandGiver;
    const line = MixinApi.isHasLine(giver) ? giver : null;
    const onLine: Stuff[] = line?.getHostedApps().filter((app) => line.appRefusal(app) === null) ?? [];
    const named = model.timekeeper;
    if (named === undefined) return [...onLine, ...this.byExactness(this.reachableMarks(giver))].filter(is);
    const it = named.stuff;
    if (it === null) return [];
    // A phone or a watch that you carry, and that shows your line, is your Clock.
    if (MixinApi.isLineCarrier(it)) {
      const yours = line?.getCarriers().some((c) => c.stuffId === it.stuffId) === true;
      if (yours && it.lineRefusalFor(giver, null) === null) return onLine.filter(is);
    }
    const app = MixinApi.isAetherHosted(it);
    return [it].filter((one) => !app || onLine.some((mine) => mine.stuffId === one.stuffId)).filter(is);
  }

  /** What there is that can be asked for a span, or for an hour. */
  protected keepersOf(kind: ReminderKind, model: M, context: CommandContext): (Stuff & Reminding)[] {
    return this.timekeepers(model, context, (it): it is Stuff & Reminding => MixinApi.isReminding(it) && it.canKeep(kind));
  }

  /** The truest first; what keeps no time of its own cannot go wrong, and comes before them. */
  private byExactness(things: readonly Stuff[]): Stuff[] {
    const goes = (it: Stuff): it is Stuff & ClockDrifting => MixinApi.isClockDrifting(it);
    const worse = (a: Stuff, b: Stuff): boolean => goes(a) && (!goes(b) || a.isFurtherOutThan(b));
    return [...things].sort((a, b) => (worse(a, b) ? 1 : worse(b, a) ? -1 : 0));
  }

  protected nothingToKeepTimeWith(context: CommandContext): void {
    context.refuse({ ok: false, reason: 'no-timekeeper' });
  }
}

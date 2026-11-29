/**
 * CalendarAppMixin — the personal calendar as an app on the person
 * (clinical-medicine D12).
 *
 * The `ForumsMixin` sibling: a capability composed onto an app
 * (`CalendarApp = CalendarAppMixin(App)`), installed on the person by
 * `Avatar.installDefaultLoadout`. It carries no state of its own — the
 * entries live on the person (`CalendarMixin`); the app is only the
 * SURFACE, reached through the hosted-app self-seeding that flows
 * `commandContributions.self` onto the host's verb stack. Its interface is
 * `CalendarAppSurface` so it never shares an export name with the class.
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { CommandContributions } from '../../api/command';
import { MixinApi } from '../../api/mixin';
import { InactiveCapabilityError } from '../security/RequiresActive';
import type { AetherHosted } from '../augmentation/AetherHosted';
import type { CalendarKeeping } from './Calendar';

export interface CalendarAppSurface {
  /** The host (operator) whose calendar this app surfaces, or null. */
  getOperator(): Stuff | null;
  /** The operator as a calendar keeper, or throw if inactive/unable. */
  requireCalendarKeeper(verb: string): Stuff & CalendarKeeping;
}

export function CalendarAppMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  class CalendarAppMixin extends Base implements CalendarAppSurface {
    static _mixinName = 'CalendarAppMixin';

    static commandContributions: CommandContributions = {
      self: ['platform/cmd/social/calendar.yaml'],
      peers: [],
      environment: [],
    };

    getOperator(): Stuff | null {
      // The person whose line runs this app (the Exchange build): the app's
      // host is the line, and the line serves one person. The cast names
      // the pairing contract — this mixin co-composes with
      // AetherHostedMixin on the app class.
      return (this as unknown as AetherHosted).getHost()?.getAppUser() ?? null;
    }

    requireCalendarKeeper(verb: string): Stuff & CalendarKeeping {
      const operator = this.getOperator();
      if (!operator) {
        throw new InactiveCapabilityError('AetherMixin', verb);
      }
      if (!MixinApi.isCalendarKeeping(operator)) {
        // A host with no calendar — the app has nothing to show.
        throw new InactiveCapabilityError('CalendarMixin', verb);
      }
      return operator as unknown as Stuff & CalendarKeeping;
    }
  }
  return CalendarAppMixin;
}

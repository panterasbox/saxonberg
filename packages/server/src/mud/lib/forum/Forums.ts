/**
 * ForumsMixin — the forum capability, as a hosted *update*.
 *
 * The sibling of `CommsMixin`: a capability that rides the aether implant
 * as an app (`ForumsApp = ForumsMixin(AetherHostedMixin(Idea))`),
 * conferring the forum verb surface (read + post). Like comms, it acts on
 * behalf of its host (the operator), resolved via `getHost()` — the forum
 * update has no presence of its own.
 *
 * Unlike comms (whose `tell` carries the whole send), the forum
 * operations are Board/Entry CRUD that live on `ForumsApi` /
 * `ForumsLogic`; this mixin is the capability *gate* + verb contributor +
 * operator resolver. The `forum` controller reaches a holder's update via
 * the MQL `reachable` pool filtered on `MixinApi.isForums` (the
 * `DmController` pattern) and confirms the capability is active.
 *
 * **Soft pairing with `AetherHostedMixin`** — same as `CommsMixin`:
 * `getOperator()` reads `getHost().getAppUser()` — the line's person — via the co-composed
 * `AetherHostedMixin`, through a single documented cast naming that
 * pairing.
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { CommandContributions } from '../../api/command';
import { MixinApi } from '../../api/mixin';
import { InactiveCapabilityError } from '../security/RequiresActive';
import type { AetherHosted } from '../augmentation/AetherHosted';

export interface Forums {
  /**
   * The operator (host) this forum update acts on behalf of, or null when
   * unhosted. Throws `InactiveCapabilityError` via `requireOperator` when
   * a verb needs a live operator.
   */
  getOperator(): Stuff | null;

  /** Resolve the operator or throw if the capability is inactive. */
  requireOperator(verb: string): Stuff;
}

export function ForumsMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  class ForumsMixin extends Base implements Forums {
    static _mixinName = 'ForumsMixin';

    /**
     * Verbs the forum capability grants. Flows into the host's recency
     * stack via the hosted-app self-seeding
     * (`CommandApi.collectHostedAppDefs` + `applyHostedAppDelta`),
     * with the forum update as `commandSource`.
     */
    static commandContributions: CommandContributions = {
      self: ['platform/cmd/social/forum.yaml'],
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

    requireOperator(verb: string): Stuff {
      const operator = this.getOperator();
      if (!operator) {
        throw new InactiveCapabilityError('AetherMixin', verb);
      }
      return operator;
    }
  }
  return ForumsMixin;
}

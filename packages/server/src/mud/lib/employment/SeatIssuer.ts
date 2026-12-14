/**
 * SeatIssuer — **something a seat may ask to hand its holder something on
 * hiring**, declared in the kernel so employment never imports a pack.
 *
 * A seat names its issuers by path (`issuedBy` on the seat, beside
 * `hiredBy`); when somebody is hired into it, employment stands each one
 * up and asks it to issue. What it hands over — a ticket, a badge, a
 * standing order — and whether the holder qualifies are the issuer's own
 * business: employment names no issuer's class and reads none of its data.
 * The first issuer is the Teleport Authority, which hands a guild member
 * the ticket the guild's agency grants.
 *
 * ⚠ The kernel's own seat issues — the keys a seat carries, the house card
 * a purchasing hand is dealt — stay where their data lives and are NOT
 * issuers; folding them in is an open question, not this protocol's job.
 *
 * Asked once per hire, never on the roster tick (`ensureRostered`): an
 * issue on joining is a hand-over at a moment, not a standing state the
 * tick re-asserts.
 */

import type { Stuff } from '../stuff/Stuff';
import type { MixinConstructor } from '../mixin';
import type { Organization } from './Organization';
import type { Mml } from '../../api/mml';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';

/** Only employment asks an issuer to issue — at a hire, never anyone else. */
const FromEmployment = SecurityPolicies.FromModule('/platform/idea/api/EmploymentLogic#EmploymentLogic');

/** Something a seat may ask to hand its holder something on hiring. */
export interface SeatIssuer {
  /**
   * Hand `holder`, just hired into `organization`'s `positionKey`, what
   * this issuer issues to that seat, and answer the one line the holder is
   * told of it (employment tells it AFTER the admission notice), or null
   * when there is nothing to say. Throws when it cannot — the hire stands
   * regardless, and employment records the throw as a diagnostic.
   */
  issueOnJoining(holder: Stuff, organization: Stuff & Organization, positionKey: string): Promise<Mml | null>;
}

/**
 * ⭐ **`SeatIssuerMixin` — the issue-on-joining protocol, as a mixin.**
 *
 * IS: a thing a seat's `issuedBy` names — it hands a newly hired holder
 * something on the seat's behalf. IS NOT: the seat's own keys or the house
 * card, which employment issues from the seat's data itself.
 *
 * ⚠ The default REFUSES, loudly: a seat that names an issuer which answers
 * nothing is a content error, never a quiet no-op.
 */
export function SeatIssuerMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  class SeatIssuerMixin extends Base implements SeatIssuer {
    static _mixinName: string = 'SeatIssuerMixin';
    static _mixinKind = 'protocol' as const;

    /** @hook Hand a new holder what this issuer issues; the default issues nothing and throws. Called by employment only (an override keeps the gate). */
    @CallSecurity(FromEmployment)
    public async issueOnJoining(
      _holder: Stuff,
      organization: Stuff & Organization,
      positionKey: string,
    ): Promise<Mml | null> {
      throw new Error(
        `${(this as unknown as Stuff).getTemplatePath()}: issues nothing on joining ` +
          `(${organization.getTemplatePath()} seat '${positionKey}' names it in \`issuedBy\`)`,
      );
    }
  }
  return SeatIssuerMixin;
}

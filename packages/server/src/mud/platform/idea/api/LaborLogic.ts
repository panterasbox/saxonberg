// LaborLogic — the hot-reloadable logic singleton behind StandingApi's play log.
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { EventApi } from '../../../api/event';
import { CommandDispatchedEvent } from '../../../lib/events/CommandDispatchedEvent';

/** The boot home that claims the lock: the `LaborStandings` singleton. */
const LaborBootCallers = SecurityPolicies.FromTemplate('/platform/idea/standings/LaborStandings');

/**
 * LaborLogic — the logic singleton behind the play log (`labor_events`), at
 * `/platform/idea/api/labor`.
 *
 * ⭐ One ledger for three chambers (standing plan W1): Make's and Play's
 * figures are lines of the standing ledger, folded by `StandingLogic`; the
 * aggregate this class scored (`labor`) is retired. What stays here is the
 * play log's side of the engine — today only the dispatch event's lock; the
 * open bucket and the week's draw land in W5.
 *
 * @internal
 */
@Unshadowable
export class LaborLogic extends ApiLogic {
  /**
   * ⭐ Keep `CommandDispatchedEvent`'s receive side locked (floor D35; moved
   * here from the retired `ConsumerLogic`, standing plan § Retired). The
   * event fires on every player command — private ones too — and one
   * subscriber needs it: a settling ship counts the acts of the people
   * aboard her. So this class holds the claim (it does not listen) so no
   * other class can take the event, and the ship is admitted once her class
   * is loaded — a DYNAMIC import, because a static one pulls her module
   * graph (her warren) in mid-evaluation of the warren base. Called at
   * `LaborStandings.warm`; idempotent, and a hot reload re-asserts with the
   * reloaded class.
   */
  @CallSecurity(LaborBootCallers)
  public lockDispatchEvent(): void {
    EventApi.restrictSubscribe(CommandDispatchedEvent.KIND, LaborLogic);
    void import('../Ship')
      .then(({ default: Ship }) => EventApi.restrictSubscribe(CommandDispatchedEvent.KIND, LaborLogic, Ship))
      .catch((err) => console.warn('the settling-ship subscriber was not allowed:', err));
  }
}

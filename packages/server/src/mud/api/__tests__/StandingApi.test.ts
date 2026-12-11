/**
 * StandingApi — standing, for every chamber (one standing, the owner
 * 2026-12-11). Covers that each stock's read goes to its earning source —
 * Play to `ConsumerLogic`, Make to `ProducerLogic` plus the ledger's merit
 * awards, Fund to the standing ledger — and that `bandOf` reads the band.
 */

import '../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { StandingApi } from '../standing';
import { InfluenceStanding } from '../../lib/standing/InfluenceStanding';
import { Band } from '../../lib/standing/Band';
import { ConsumerLogic } from '../../platform/idea/api/ConsumerLogic';
import { ProducerLogic } from '../../platform/idea/api/ProducerLogic';
import { StandingLogic } from '../../platform/idea/api/StandingLogic';
import LedgerStandings from '../../platform/idea/standings/LedgerStandings';

afterEach(() => vi.restoreAllMocks());

const S = '/platform/agent/Avatar/subject';

/** The ledger's fold is warm (no database in a unit test). */
function warmLedger(): void {
  vi.spyOn(LedgerStandings.prototype, 'isWarm').mockReturnValue(true);
}

describe('StandingApi', () => {
  it('reads Play from its earning source', () => {
    warmLedger();
    const stub = new InfluenceStanding(S, 'consumer', 7, Band.fromScalar(7));
    vi.spyOn(ConsumerLogic.prototype, 'standingOf').mockReturnValue(stub);
    const st = StandingApi.standingOf(S, 'consumer');
    expect(st).toBe(stub);
    expect(StandingApi.bandOf(S, 'consumer').name).toBe('familiar'); // 7 ≥ familiar(5)
  });

  it('reads Make from its earning source, with the ledger’s merit awards added', () => {
    warmLedger();
    const earned = new InfluenceStanding(S, 'producer', 20, Band.fromScalar(20));
    vi.spyOn(ProducerLogic.prototype, 'standingOf').mockReturnValue(earned);
    const awarded = vi.spyOn(StandingLogic.prototype, 'withAwards').mockImplementation((base) => base);
    expect(StandingApi.standingOf(S, 'producer')).toBe(earned);
    expect(awarded).toHaveBeenCalledWith(earned, 'producer');
    expect(StandingApi.bandOf(S, 'producer').name).toBe('established'); // 20 ≥ established(20)
  });

  it('reads Fund from the standing ledger, the subject and the account roll-up both', () => {
    warmLedger();
    const stub = new InfluenceStanding(S, 'capital', 3, Band.fromScalar(3));
    vi.spyOn(StandingLogic.prototype, 'standingOf').mockReturnValue(stub);
    const forAccount = vi.spyOn(StandingLogic.prototype, 'standingForAccount').mockReturnValue(stub);
    expect(StandingApi.standingOf(S, 'capital')).toBe(stub);
    expect(StandingApi.standingForAccount('account:u', [S], 'capital')).toBe(stub);
    expect(forAccount).toHaveBeenCalledWith('account:u', [S]);
  });
});

/**
 * ⭐ Unclaimed Capital standing (front-page D20) — the fold keeps, beside who
 * every holder answers to, the holders nobody answers for that a person can
 * still claim by linking them; `StandingApi.unclaimedFund` sums their Fund.
 * Prime (no account can link Twitch itself), the founder's match and a git
 * author are never in it; a link moves a holder out, an unlink back in.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { LedgerFold } from '../../standings/LedgerStandings';
import { CHARTER_MATCH_HOLDER, PRIME_HOLDER } from '../../../../lib/standing/StandingLine';

const unclaimedUnits = (fold: LedgerFold): number =>
  [...fold.unclaimed].reduce((n, h) => n + fold.weighted('capital', h, Date.now(), Infinity), 0) / 100;

describe('LedgerFold.setAnswer — the unclaimed set (front-page D20)', () => {
  it('⭐ a platform identity nobody answers for is unclaimed; a link takes it out, an unlink puts it back', () => {
    const fold = new LedgerFold();
    fold.add('capital', 'twitch:123', '', 500);
    fold.setAnswer('twitch:123', null);
    expect([...fold.unclaimed]).toEqual(['twitch:123']);
    expect(unclaimedUnits(fold)).toBe(5);
    fold.setAnswer('twitch:123', '/platform/agent/Avatar/p1');
    expect(fold.unclaimed.size).toBe(0);
    expect(fold.answers.get('twitch:123')).toBe('/platform/agent/Avatar/p1');
    fold.setAnswer('twitch:123', null);
    expect(unclaimedUnits(fold)).toBe(5);
  });

  it('never Prime, the founder\'s match, a git author or a character', () => {
    const fold = new LedgerFold();
    for (const h of [PRIME_HOLDER, CHARTER_MATCH_HOLDER, 'git:a@example.org', '/platform/agent/Avatar/p1', 'kick:']) {
      fold.setAnswer(h, null);
    }
    expect(fold.unclaimed.size).toBe(0);
    fold.setAnswer('kick:77', null);
    fold.setAnswer('youtube:UCx', null);
    expect([...fold.unclaimed].sort()).toEqual(['kick:77', 'youtube:UCx']);
  });

  it('a recompute forgets it with everything else', () => {
    const fold = new LedgerFold();
    fold.setAnswer('twitch:1', null);
    fold.clear();
    expect(fold.unclaimed.size).toBe(0);
  });
});

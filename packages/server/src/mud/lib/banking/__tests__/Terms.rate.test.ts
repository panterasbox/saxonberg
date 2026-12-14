/**
 * A posted loan rate in words, with a game-year's real span beside it
 * (one-clock W3). The span is COMPUTED from the calendar's year and the
 * world's rate — never written out, so it stays true when the scale moves.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, afterEach } from 'vitest';
import { Terms } from '../Terms';
import { GrammarApi } from '../../../api/grammar';
import { WorldClockApi } from '../../../api/worldclock';
import { EARTH_LIKE } from '../../time/CelestialProfile';

describe('Terms.describeLoanRate', () => {
  afterEach(() => WorldClockApi._resetForTesting());

  it("quotes the rate per game-year with the year's real span, computed", () => {
    WorldClockApi._resetForTesting();
    const year = GrammarApi.aboutSpan(
      WorldClockApi.toRealSeconds(EARTH_LIKE.yearLengthDays * EARTH_LIKE.dayLengthSeconds),
    );
    expect(Terms.fromData({ loanRatePerGameYear: 0.05 }).describeLoanRate()).toBe(
      `five per cent a game-year (${year} in real time)`,
    );
    // Never the retired wording, and always a span in days.
    expect(year).toMatch(/^about \d+ days$/);
  });

  it('a counter that does not lend says nothing', () => {
    expect(Terms.free().describeLoanRate()).toBe('');
  });
});

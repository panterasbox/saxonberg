/**
 * InfluenceApi — the common cross-stock dispatcher. Covers that
 * `'consumer'` delegates to `ConsumerApi` and `'producer'` to `ProducerApi`,
 * that the still-reserved `'capital'` stock returns a defined zero standing
 * tagged with that stock (never a throw), that `bandOf` reads the
 * delegated band — and the staged override (floor D31): read first, for
 * any stock, cleared with `null`, and `@TestOnly` so no world but a test
 * world can set it.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import { InfluenceApi } from '../influence';
import { ConsumerApi } from '../consumer';
import { ProducerApi } from '../producer';
import { InfluenceStanding } from '../../lib/standing/InfluenceStanding';
import { Band } from '../../lib/standing/Band';
import { SecurityApi } from '../security';

afterEach(() => {
  vi.restoreAllMocks();
  for (const stock of ['consumer', 'capital', 'producer'] as const) InfluenceApi.stageStandingForTest(S, stock, null);
});

const S = '/platform/agent/Avatar/subject';

describe('InfluenceApi', () => {
  it('delegates the consumer stock to ConsumerApi', () => {
    const stub = new InfluenceStanding(S, 'consumer', 7, Band.fromScalar(7));
    vi.spyOn(ConsumerApi, 'standingOf').mockReturnValue(stub);

    const st = InfluenceApi.standingOf(S, 'consumer');
    expect(st).toBe(stub);
    expect(st.stock).toBe('consumer');
    expect(InfluenceApi.bandOf(S, 'consumer').name).toBe('familiar'); // 7 ≥ familiar(5)
  });

  it('delegates the producer stock to ProducerApi', () => {
    const stub = new InfluenceStanding(S, 'producer', 20, Band.fromScalar(20));
    vi.spyOn(ProducerApi, 'standingOf').mockReturnValue(stub);

    const st = InfluenceApi.standingOf(S, 'producer');
    expect(st).toBe(stub);
    expect(st.stock).toBe('producer');
    expect(InfluenceApi.bandOf(S, 'producer').name).toBe('established'); // 20 ≥ established(20)
  });

  it('returns a defined zero standing for the reserved capital stock (no throw)', () => {
    const st = InfluenceApi.standingOf(S, 'capital');
    expect(st.stock).toBe('capital');
    expect(st.scalar).toBe(0);
    expect(st.band.name).toBe('dormant');
  });

  it('⭐ a staged figure answers first, for any stock, and clears with null (floor D31)', () => {
    const real = new InfluenceStanding(S, 'consumer', 1, Band.fromScalar(1));
    vi.spyOn(ConsumerApi, 'standingOf').mockReturnValue(real);

    InfluenceApi.stageStandingForTest(S, 'capital', 40);
    InfluenceApi.stageStandingForTest(S, 'consumer', 12);
    InfluenceApi.stageStandingForTest(S, 'producer', 3);
    expect(InfluenceApi.standingOf(S, 'capital').scalar).toBe(40);
    expect(InfluenceApi.standingOf(S, 'capital').stock).toBe('capital');
    expect(InfluenceApi.standingOf(S, 'consumer').scalar).toBe(12);
    expect(InfluenceApi.standingOf(S, 'producer').scalar).toBe(3);
    expect(InfluenceApi.bandOf(S, 'capital').name).toBe(Band.fromScalar(40).name);
    // Another subject is untouched.
    expect(InfluenceApi.standingOf('/platform/agent/Avatar/other', 'capital').scalar).toBe(0);

    InfluenceApi.stageStandingForTest(S, 'consumer', null);
    expect(InfluenceApi.standingOf(S, 'consumer')).toBe(real);
    InfluenceApi.stageStandingForTest(S, 'capital', null);
    expect(InfluenceApi.standingOf(S, 'capital').scalar).toBe(0);
  });

  it('staging is @TestOnly — withheld from any world that is not a test world', () => {
    expect(SecurityApi.getTestOnlyMembers(InfluenceApi)?.has('stageStandingForTest')).toBe(true);
  });
});

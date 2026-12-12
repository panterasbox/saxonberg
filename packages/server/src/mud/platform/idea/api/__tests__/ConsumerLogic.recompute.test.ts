/**
 * ConsumerLogic.recompute — the batch aggregator. Covers:
 *   - recompute materializes a scalar `participationOf` returns;
 *   - the REBUILDABLE invariant: drop the aggregate, replay the log →
 *     identical standings;
 *   - real-time decay reduces an old bucket's contribution.
 *
 * Mongo is faked with a COLLECTION-AWARE store (participation_events /
 * participation / app_settings must not bleed). Decay half-life is seeded
 * huge so fresh-event scores are pure bucket counts; the decay test seeds a
 * short half-life and an old `realAt`.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StandingApi } from '../../../../api/standing';
import { AppSettings } from '../../../../lib/config/AppSettings';
import ParticipationStanding from '../../../../lib/standing/ParticipationStanding';
import { WorldClockApi } from '../../../../api/worldclock';
import { Collections, PersistenceManager } from '../../../../../backend/PersistenceManager';

let stores: Map<string, Map<string, Record<string, unknown>>>;
let idCounter = 0;

function col(name: string): Map<string, Record<string, unknown>> {
  let m = stores.get(name);
  if (!m) {
    m = new Map();
    stores.set(name, m);
  }
  return m;
}

function matches(d: Record<string, unknown>, q: Record<string, unknown>): boolean {
  return Object.entries(q).every(([k, v]) => d[k] === v);
}

async function seedAppSettings(values: Record<string, string>): Promise<void> {
  const s = new AppSettings();
  for (const [k, v] of Object.entries(values)) s.setValue(k, v);
  await s.save();
  await AppSettings.warm();
}

const HUGE_HALF_LIFE = '1000000000000';

beforeEach(async () => {
  stores = new Map();
  idCounter = 0;
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (c: string, q: Record<string, unknown>) =>
      [...col(c).values()].filter((d) => matches(d, q)) as never
  );
  vi.spyOn(pm, 'save').mockImplementation(
    async (c: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
      col(c).set(id, { ...doc, _id: id });
      return id;
    }
  );
  // The pass writes its standings as one keyed batch (db-performance W3).
  vi.spyOn(pm, 'saveMany').mockImplementation(async (c: string, writes) => {
    for (const w of writes) {
      const key = w.key ?? [];
      const hit = [...col(c).values()].find((d) => key.length > 0 && key.every((k) => d[k] === w.doc[k]));
      const id = (hit?._id as string | undefined) ?? `id-${idCounter++}`;
      col(c).set(id, { ...(hit ?? {}), ...w.doc, _id: id });
    }
    return writes.length;
  });
  WorldClockApi._setNowProviderForTesting(() => 4242);
  ParticipationStanding._resetForTesting();
  await seedAppSettings({
    'participation.bucketSeconds': '600',
    'participation.decayHalfLife': HUGE_HALF_LIFE,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  ParticipationStanding._resetForTesting();
  AppSettings._resetForTesting();
});

const S = '/platform/agent/Avatar/subject';

/** Append `n` rows in distinct buckets, anchored near "now" (low decay). */
async function appendRecentBuckets(subject: string, n: number): Promise<void> {
  const base = Date.now();
  for (let i = 0; i < n; i++) {
    await StandingApi.append('consumer', { subject, realAt: base + i * 700_000 });
  }
}

describe('ConsumerLogic.recompute', () => {
  it('materializes a scalar participationOf returns', async () => {
    await appendRecentBuckets(S, 3);
    expect(StandingApi.participationOf(S)).toBe(0); // not yet recomputed
    await StandingApi.recompute('consumer', { full: true });
    expect(StandingApi.participationOf(S)).toBeCloseTo(3, 5);
  });

  it('is rebuildable: drop the aggregate + replay → identical standing', async () => {
    await appendRecentBuckets(S, 4);
    await StandingApi.recompute('consumer', { full: true });
    const before = StandingApi.participationOf(S);

    // Drop the materialized aggregate + its cache; the log survives.
    col(Collections.Participation).clear();
    ParticipationStanding._resetForTesting();
    expect(StandingApi.participationOf(S)).toBe(0);

    await StandingApi.recompute('consumer', { full: true }); // replay the log
    expect(StandingApi.participationOf(S)).toBeCloseTo(before, 9);
  });

  it('decays an old bucket toward zero (real-time half-life)', async () => {
    // One bucket, ~14 days old, half-life 7 days → ~0.25 contribution.
    const sevenDaysS = 604_800;
    // Replace (not append) the seeded settings — warm() picks rows[0], so a
    // stale first row would otherwise win.
    col('app_settings').clear();
    AppSettings._resetForTesting();
    await seedAppSettings({
      'participation.bucketSeconds': '600',
      'participation.decayHalfLife': String(sevenDaysS),
    });
    const old = Date.now() - 14 * 86_400_000; // 14 days ago
    await StandingApi.append('consumer', { subject: S, realAt: old });
    await StandingApi.recompute('consumer', { full: true });
    const v = StandingApi.participationOf(S);
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(0.5); // decayed well below a fresh 1.0
  });
});

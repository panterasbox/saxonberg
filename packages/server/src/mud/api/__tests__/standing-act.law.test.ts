/**
 * The Standing Act B.1 — moderation pay is pledged until the hold, or its
 * case, is final (standing W8, a clause test). What the world does: a
 * resolution with nothing held stands at once; a hold still in force is
 * pending; a hold that has run out with no case stands; a hold a seat lifted
 * is lifted. Bound on `ModerationLogic.finalityOf`, the read the pledge book
 * settles by.
 *
 * ⚠ The probe's plan named a `moderation/<id>` provision; no provision of
 * the Moderation Act says when a hold is final — the Standing Act's B.1 is
 * the clause this read enforces (plan § Drive record).
 */

import '../../../test-bootstrap';
import { describe, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../lib/stuff/Idea';
import { StuffApi } from '../stuff';
import { ModerationApi } from '../moderation';
import { Document } from '../../lib/persistence/Document';
import { Collections } from '../../lib/persistence/Collections';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { installRecordTestDb, type RecordTestDb } from '../../lib/persistence/__tests__/record-test-db';
import { StandingLogic } from '../../platform/idea/api/StandingLogic';
import { lawTest } from '../../lib/governance/__tests__/law-test';
import { LawClause } from '../../lib/governance/LawBinding';

const HOUR = 3_600_000;
let db: RecordTestDb;

describe('the Standing Act B.1 — pledged until final', () => {
  beforeEach(() => {
    db = installRecordTestDb();
    db.reset();
    Document.setMarshallerResolver(() => undefined, async () => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  lawTest(LawClause.PledgedUntilFinal, 'a hold is final when it ends or a seat lifts it; a dismissal at once', async (play) => {
    const now = Date.now();
    const hold = { kind: 'act', act: 'mute', subjectKey: 'account:bea', playerId: 'bea-1', node: 'realm', class: 'hold' };
    db.seed(Collections.ModerationEvents, [
      { n: 1, at: now - 2 * HOUR, kind: 'resolve', resolution: 'dismiss', refers: 90 },
      { n: 2, at: now - 2 * HOUR, ...hold, until: now - HOUR }, // ran out, unchallenged
      { n: 3, at: now - HOUR, ...hold, until: now + HOUR }, // still in force
      { n: 4, at: now - HOUR, ...hold, until: now + HOUR }, // lifted by a seat…
      { n: 5, at: now - HOUR / 2, kind: 'amend', refers: 4, change: { lift: true } },
    ]);
    const constable = makeStuff(() => new Idea());
    const ledger = makeStuff(() => new StandingLogic());
    const finality = await play.as(constable, () => ModerationApi.finalityOf([1, 2, 3, 4]), ledger);
    expect(finality).toEqual({ 1: 'stands', 2: 'stands', 3: 'pending', 4: 'lifted' });
  });
});

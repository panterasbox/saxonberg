/**
 * ⭐ C-a4's document half — the nightly wipe and the documents (floor W2,
 * D32, G18).
 *
 * `documents` went from `keep` to `wipe-except { 'data.wipedWithAccounts':
 * null }`: every document lacking the marker is kept — a law, a press
 * release, a command view, Help, a player's subject — and a document
 * marked `data.wipedWithAccounts` (a bill, an election, a bill's subject)
 * goes with the accounts. A dry run reads the same predicate and removes
 * nothing.
 *
 * ⚠ Seeded straight into the store as rows (the reset job reads the
 * collection, never a kind), so no kind declaration is needed.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RecordApi } from '../record';
import { PackApi } from '../pack';
import { BankingApi } from '../banking';
import { AccessApi } from '../access';
import { Document } from '../../lib/persistence/Document';
import { Collections } from '../../lib/persistence/Collections';
import { installRecordTestDb, type RecordTestDb } from '../../lib/persistence/__tests__/record-test-db';

let db: RecordTestDb;

const KEPT = [
  { _id: 'law', path: '/compact/law/standing-act', kind: 'law', data: { title: 'The Standing Act', status: 'in-force' } },
  { _id: 'release', path: '/compact/executive/organization/press/1', kind: 'release', data: { headline: 'Opened' } },
  { _id: 'view', path: '/platform/cmd/social/gathering/subject', kind: 'command-view', data: { verbs: ['subject'] } },
  { _id: 'help', path: '/test/help', kind: 'subject', data: { title: 'Help', surfaces: { 'open-chat': {} } } },
  { _id: 'mine', path: '/home/p1/stargazers', kind: 'subject', data: { title: 'stargazers', surfaces: {} } },
];
const WIPED = [
  { _id: 'bill', path: '/compact/legislature/bills/12', kind: 'bill', data: { n: 12, wipedWithAccounts: true } },
  {
    _id: 'billSubject',
    path: '/compact/legislature/floor/standing-act/bill-12',
    kind: 'subject',
    data: { title: 'bill-12', surfaces: { 'ordered-forum': {} }, wipedWithAccounts: true },
  },
];

const paths = (): string[] => db.all(Collections.Documents).map((r) => String(r.path)).sort();

beforeEach(() => {
  vi.restoreAllMocks();
  db = installRecordTestDb();
  db.reset();
  Document.setMarshallerResolver(() => undefined, async () => undefined);
  vi.spyOn(AccessApi, 'reseedSystemGroups').mockResolvedValue(undefined);
  vi.spyOn(PackApi, 'reprovision').mockResolvedValue([]);
  vi.spyOn(BankingApi, 'rewarm').mockResolvedValue(undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  RecordApi._clearAllForTesting();
  db.seed(Collections.Documents, [...KEPT, ...WIPED].map((r) => ({ ...r })));
});

describe("⭐ C-a4's document half — the nightly wipe (D32)", () => {
  it('a law, a press release, a command view, Help and a player’s subject survive; a marked document does not', async () => {
    await RecordApi.wipe({ dryRun: false });
    expect(paths()).toEqual(KEPT.map((r) => r.path).sort());
  });

  it('a dry run counts the same rows the enforced run removes, and removes none', async () => {
    const before = paths();
    const dry = await RecordApi.wipe({ dryRun: true });
    expect(paths()).toEqual(before);
    const count = (r: typeof dry): number => r.lines.find((l) => l.collection === Collections.Documents)?.count ?? -2;
    expect(count(dry)).toBe(WIPED.length);
    const enforced = await RecordApi.wipe({ dryRun: false });
    expect(count(enforced)).toBe(WIPED.length);
  });
});

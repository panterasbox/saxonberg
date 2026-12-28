/**
 * ⭐⭐ Who holds a body's own seat is KEPT by its elections (sweep-2 K16).
 *
 * An authority check asks this, so a wrong answer hands somebody power they
 * do not have. Every way a seat fills or empties is an election record filed,
 * filed again or gone, through the real document store; after each, the kept
 * holder is the one a plain replay of every record names. A read while the
 * record is moving never answers what was true before.
 */

import '../../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StuffApi } from '../../../../api/stuff';
import { KeptApi } from '../../../../api/kept';
import { DocumentApi } from '../../../../api/document';
import { RecordApi } from '../../../../api/record';
import { PackApi } from '../../../../api/pack';
import { BankingApi } from '../../../../api/banking';
import { AccessApi } from '../../../../api/access';
import { StandingApi } from '../../../../api/standing';
import { FloorApi } from '../../../../api/floor';
import { TestHarnessApi } from '../../../../api/test-harness';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { Document } from '../../../../lib/persistence/Document';
import { Collections } from '../../../../lib/persistence/Collections';
import { installRecordTestDb, type RecordTestDb } from '../../../../lib/persistence/__tests__/record-test-db';
import type { ElectionEvent } from '../../../../lib/governance/ElectionLedger';
import { asModule } from '../../../../lib/security/__tests__/test-setup';
import { FloorLogic } from '../FloorLogic';

const BODY = '/compact/legislature';
const FLOOR = '/platform/idea/api/FloorLogic#FloorLogic';
const WREN = '/platform/agent/Avatar/wren-1';
const ASH = '/platform/agent/Avatar/ash-1';

let db: RecordTestDb;

const body = {
  getPath: () => BODY,
  houseOf: (key: string) => ({ key }),
  electionsPath: (key: string) => `${BODY}/elections/${key}`,
  electionPath: (key: string, n: number) => `${BODY}/elections/${key}/${n}`,
  billsPath: () => `${BODY}/bills`,
};

const holder = (house = 'capital'): Promise<string | null> =>
  ExecutionContextApi.runRoot(FloorApi, 'test', () => StuffApi.singletonSync('/platform/idea/api/floor', () => new FloorLogic()).seatHolder(BODY, house), {
    acting: { system: 'test' },
  }) as Promise<string | null>;

/** File an election of the house, first or again, as the floor files one. */
const file = (house: string, n: number, events: ElectionEvent[]): Promise<unknown> =>
  asModule(FLOOR, () => DocumentApi.fileKept('election', BODY, { house, n, events, wipedWithAccounts: true }, { n, house })) as Promise<unknown>;

const seated = (subject: string, atS: number): ElectionEvent => ({ kind: 'seated', subject, atS, vote: '/v/1' });

/** The shipped answer: every election of the house replayed. */
function replay(house: string): string | null {
  const records = (db.all(Collections.Documents) as Array<{ kind: string; path: string; data: { n: number; events: ElectionEvent[] } }>)
    .filter((d) => d.kind === 'election' && d.path.startsWith(`${BODY}/elections/${house}/`))
    .sort((a, b) => a.data.n - b.data.n);
  let latest: { subject: string | null; atS: number } | null = null;
  for (const r of records) {
    for (const e of r.data.events) {
      if (e.kind === 'seated' && (latest === null || e.atS >= latest.atS)) latest = { subject: e.subject, atS: e.atS };
      if (e.kind === 'vacated' && latest?.subject === e.subject) latest = { subject: null, atS: latest.atS };
    }
  }
  return latest?.subject ?? null;
}

async function agrees(): Promise<void> {
  for (const house of ['capital', 'labor']) expect(await holder(house), house).toBe(replay(house));
  const audit = await ExecutionContextApi.runRoot(TestHarnessApi, 'audit', () => KeptApi.audit(FloorLogic.SEATS as never), { acting: { system: 'test' } });
  expect({ missing: audit.missing, extra: audit.extra }).toEqual({ missing: [], extra: 0 });
}

beforeEach(() => {
  StuffApi.clearAll();
  db = installRecordTestDb();
  db.reset();
  Document.setMarshallerResolver(() => undefined, async () => undefined);
  const real = StuffApi.singleton.bind(StuffApi);
  vi.spyOn(StuffApi, 'singleton').mockImplementation(((path: string, ...rest: unknown[]) =>
    path === '/platform/idea/catalogue/BodyCatalogue' ? Promise.resolve({ ensure: async () => body }) : (real as (...a: unknown[]) => unknown)(path, ...rest)) as never);
});

afterEach(() => {
  RecordApi._clearAllForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('floor.seatHolder — every way a seat fills or empties', () => {
  it('⭐⭐ vacant, seated by a certified election, seated again by a later one, struck', async () => {
    expect(await holder()).toBeNull();
    await agrees();

    // An election under way changes nobody.
    await file('capital', 1, [{ kind: 'reopened', atS: 5, why: 'nobody-standing' }]);
    expect(await holder()).toBeNull();
    await agrees();

    await file('capital', 1, [{ kind: 'reopened', atS: 5, why: 'nobody-standing' }, seated(WREN, 10)]);
    expect(await holder()).toBe(WREN);
    expect(await holder('labor')).toBeNull();
    await agrees();

    // The Clerk's attestation is on the same record, and changes nobody.
    await file('capital', 1, [{ kind: 'reopened', atS: 5, why: 'nobody-standing' }, seated(WREN, 10), { kind: 'attested', by: ASH, atS: 12 }]);
    expect(await holder()).toBe(WREN);

    // A later election seats somebody else, at the same second or after.
    await file('capital', 2, [seated(ASH, 10)]);
    expect(await holder()).toBe(ASH);
    await agrees();

    // A record gone takes its seating with it.
    await asModule(FLOOR, () => DocumentApi.deleteKept('election', `${BODY}/elections/capital/2`));
    expect(await holder()).toBe(WREN);
    await agrees();
  });

  it('⭐⭐ vacated on the record: a cold replay says vacant too, and a later election seats again', async () => {
    const left: ElectionEvent[] = [seated(WREN, 10), { kind: 'vacated', subject: WREN, atS: 20, why: 'account-closed' }];
    await file('capital', 1, left);
    expect(await holder()).toBeNull();
    await agrees();
    await file('capital', 2, [seated(ASH, 30)]);
    expect(await holder()).toBe(ASH);
    // Filed again, the old record empties nobody else's seat.
    await file('capital', 1, left);
    expect(await holder()).toBe(ASH);
    await agrees();
  });

  it('⭐ the nightly wipe empties every seat, though it takes the records past their store', async () => {
    await file('capital', 1, [seated(WREN, 10)]);
    await file('labor', 1, [seated(ASH, 10)]);
    expect([await holder(), await holder('labor')]).toEqual([WREN, ASH]);
    vi.spyOn(BankingApi, 'rewarm').mockResolvedValue(undefined);
    vi.spyOn(AccessApi, 'reseedSystemGroups').mockResolvedValue(undefined);
    vi.spyOn(PackApi, 'reprovision').mockResolvedValue([]);
    vi.spyOn(StandingApi, 'refoldLedger').mockResolvedValue(undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await RecordApi.wipe({ dryRun: false });
    expect([await holder(), await holder('labor')]).toEqual([null, null]);
    await agrees();
  });

  it('⭐⭐ a seating filed while the elections are being read is in the answer', async () => {
    await file('capital', 1, [seated(WREN, 10)]);
    const real = DocumentApi.listOfKind.bind(DocumentApi);
    let during: (() => Promise<unknown>) | null = () => file('capital', 2, [seated(ASH, 20)]);
    vi.spyOn(DocumentApi, 'listOfKind').mockImplementation(async (kind) => {
      const read = await real(kind);
      const act = during;
      during = null;
      await act?.();
      return read;
    });
    expect(await holder()).toBe(ASH);
    await agrees();
  });

  it('a read that fails says so: nobody is named, and the next read asks again', async () => {
    await file('capital', 1, [seated(WREN, 10)]);
    vi.spyOn(DocumentApi, 'listOfKind').mockRejectedValueOnce(new Error('the database is away'));
    await expect(holder()).rejects.toThrow(/away/);
    expect(await holder()).toBe(WREN);
  });

  it('asked again, it reads no election', async () => {
    await file('capital', 1, [seated(WREN, 10)]);
    await holder();
    const read = vi.spyOn(DocumentApi, 'listOfKind');
    for (let i = 0; i < 5; i++) expect(await holder()).toBe(WREN);
    expect(read).not.toHaveBeenCalled();
  });
});

describe('the floor’s books — read by what is open, never whole', () => {
  interface Books {
    openElection(b: unknown, house: unknown): Promise<{ n: number } | null>;
    decidedElection(b: unknown, house: unknown): Promise<{ n: number } | null>;
    openBills(b: unknown): Promise<Array<{ n: number }>>;
    refile(b: unknown, bill: unknown): Promise<void>;
  }
  const books = <T>(fn: (b: Books) => Promise<T>): Promise<T> => {
    const logic = StuffApi.singletonSync('/platform/idea/api/floor', () => new FloorLogic());
    return ExecutionContextApi.runRoot(logic, 'test', () => fn(logic as unknown as Books), { acting: { system: 'test' } }) as Promise<T>;
  };
  const house = { key: 'capital' };

  it('⭐ the election under way is the latest with no seating; the decided one the latest with one', async () => {
    const both = async (): Promise<[number | null, number | null]> => [
      (await books((b) => b.openElection(body, house)))?.n ?? null,
      (await books((b) => b.decidedElection(body, house)))?.n ?? null,
    ];
    expect(await both()).toEqual([null, null]);
    await file('capital', 1, []);
    expect(await both()).toEqual([1, null]);
    await file('capital', 1, [seated(WREN, 10)]);
    expect(await both()).toEqual([null, 1]);
    await file('capital', 2, []);
    expect(await both()).toEqual([2, 1]);
    expect(await holder()).toBe(WREN);
  });

  it('⭐ a bill is on the open list until it is enacted or lapses, and stays on the record after', async () => {
    const bill = (n: number, events: unknown[]): Record<string, unknown> => ({
      n, title: `Bill ${n}`, target: '/x', author: WREN, filedAtS: 0,
      versions: [{ version: 1, body: {}, author: WREN, filedAtS: 0 }], events, wipedWithAccounts: true,
    });
    const refile = (b: Record<string, unknown>): Promise<void> => books((l) => l.refile(body, b));
    const open = async (): Promise<number[]> => (await books((b) => b.openBills(body))).map((b) => b.n);
    for (const n of [1, 2, 3]) await refile(bill(n, []));
    expect(await open()).toEqual([1, 2, 3]);
    const veto = { kind: 'vetoed', version: 1, atS: 5, reason: 'x', by: ASH };
    await refile(bill(1, [veto]));
    expect(await open()).toEqual([1, 2, 3]);
    await refile(bill(1, [veto, { kind: 'enacted', how: 'overridden', atS: 9 }]));
    await refile(bill(2, [{ kind: 'lapsed', how: 'unseconded', atS: 9 }]));
    expect(await open()).toEqual([3]);
    expect(db.all(Collections.Documents)).toHaveLength(3);
  });
});

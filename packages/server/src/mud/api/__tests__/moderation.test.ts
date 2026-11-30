/**
 * ModerationApi W0 — the seat and the record, with nothing wired.
 *
 *   - `moderationGrants()`: an appointed constable, the office holder (ex
 *     officio), a handed-off office, nobody;
 *   - the hold-and-sentence table for the judge and a non-judge, the
 *     two-week clamp, and the refusals;
 *   - act now, cite after (the cite window, on the moderation clock);
 *   - the public read's projection carries no person.
 *
 * ⚠ Paths are synthetic (`/test/**`): a kernel test must not name shipped
 * content (`lint:test-content`). The realm organization is named to the
 * test's by the setting, exactly as the shipped setting names the
 * Constabulary.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../lib/stuff/Idea';
import { EmployedMixin } from '../../lib/employment/Employed';
import Organization from '../../platform/idea/Organization';
import { StuffApi } from '../stuff';
import { AppApi } from '../app';
import { CompactApi } from '../compact';
import { DocumentApi } from '../document';
import { ExecutionContextApi } from '../execution-context';
import { ModerationApi, type ActDone, type LogRow } from '../moderation';
import { Refusal } from '../../lib/errors';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { Document } from '../../lib/persistence/Document';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import type { StoredDocument } from '../../lib/document/StoredDocument';
import type { Stuff } from '../../lib/stuff/Stuff';

const REALM_ORG = '/test/idea/constabulary';
const VENUE_ORG = '/test/idea/venue';
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

class Person extends EmployedMixin(Idea) {
  static _mixinName = 'Person';
}

/* ─── an in-memory record with the query shapes the logic uses ─── */

type Doc = Record<string, unknown> & { _id?: string };
let store: Map<string, Doc[]>;
let ids = 0;

function col(name: string): Doc[] {
  let arr = store.get(name);
  if (!arr) {
    arr = [];
    store.set(name, arr);
  }
  return arr;
}

function matches(doc: Doc, query: Record<string, unknown>): boolean {
  return Object.entries(query).every(([k, v]) => {
    if (v && typeof v === 'object' && '$in' in (v as object)) {
      return ((v as { $in: unknown[] }).$in).includes(doc[k]);
    }
    return doc[k] === v;
  });
}

function installStore(): void {
  store = new Map();
  ids = 0;
  const save = vi.fn(async (collection: string, doc: Doc) => {
    const arr = col(collection);
    const id = doc._id ?? String(++ids);
    const idx = arr.findIndex((d) => d._id === id);
    if (idx >= 0) arr[idx] = { ...doc, _id: id };
    else arr.push({ ...doc, _id: id });
    return id;
  });
  const find = vi.fn(
    async (
      collection: string,
      query: Record<string, unknown>,
      options?: { sort?: Record<string, 1 | -1>; limit?: number; skip?: number },
    ) => {
      let rows = col(collection).filter((d) => matches(d, query));
      const sort = options?.sort;
      if (sort) {
        const [[key, dir]] = Object.entries(sort) as [[string, 1 | -1]];
        rows = rows.slice().sort((a, b) => (Number(a[key]) - Number(b[key])) * dir);
      }
      const skip = options?.skip ?? 0;
      rows = rows.slice(skip, options?.limit !== undefined ? skip + options.limit : undefined);
      return rows.map((r) => ({ ...r }));
    },
  );
  const findById = vi.fn(async (collection: string, id: string) => col(collection).find((d) => d._id === id) ?? null);
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ save, find, findById, delete: vi.fn(), isConnected: () => true }) as unknown as PersistenceManager,
  );
  Document.setMarshallerResolver(() => undefined, async () => undefined);
}

/* ─── the world ─── */

let founder: Person;
let constable: Person;
let nobody: Person;
let officeHolder: Person | null;

const GRANT = { acts: ['delete', 'mute', 'eject', 'ban'], levels: ['character', 'account', 'network'] };

function standUp(): void {
  const org = makeStuffAtPath(() => new Organization(), REALM_ORG);
  org.appointingAuthority = { kind: 'office', office: 'high-constable' };
  org.positions = [
    { key: 'high-constable', label: 'holding the realm', noun: 'High Constable', wageRate: 0, exOfficio: true, moderates: GRANT as never },
    { key: 'constable', label: 'keeping the peace', noun: 'constable', wageRate: 0, reportsTo: 'high-constable', moderates: GRANT as never },
  ];
  const venue = makeStuffAtPath(() => new Organization(), VENUE_ORG);
  venue.appointingAuthority = { kind: 'entity', path: '/test/agent/owner' };
  venue.positions = [
    { key: 'bouncer', label: 'on the door', noun: 'bouncer', wageRate: 0, moderates: { acts: ['eject'], levels: [] } as never },
  ];
  founder = makeStuffAtPath(() => new Person(), '/test/agent/founder');
  constable = makeStuffAtPath(() => new Person(), '/test/agent/constable');
  nobody = makeStuffAtPath(() => new Person(), '/test/agent/nobody');
  (constable as unknown as { employments: unknown[] }).employments = [
    { organizationPath: REALM_ORG, positionKey: 'constable', status: 'off-shift', hiredAt: 0 },
  ];
  officeHolder = founder;
}

function as<T>(actor: Stuff, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(actor, 'test', fn, { acting: { actor } });
}

const conduct = {
  getData: () => ({
    title: 'Test code',
    version: 'v0',
    status: 'test',
    applies: '',
    preamble: '',
    rules: [1, 2, 3, 4, 5, 6, 7, 8].map((number) => ({ number, title: `Rule ${number}.`, text: '' })),
    notCovered: '',
    enforcement: '',
  }),
} as unknown as StoredDocument;

const subject = { key: 'account:iffy', playerId: 'iffy-1', name: 'Iffy' };

beforeEach(async () => {
  installStore();
  standUp();
  vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) =>
    key === 'moderation.realmOrganization' ? REALM_ORG : undefined) as never);
  vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (s, key) => s === officeHolder && key === 'high-constable');
  vi.spyOn(CompactApi, 'isFounder').mockImplementation(async (s) => s === founder);
  vi.spyOn(DocumentApi, 'read').mockImplementation(async () => conduct);
  await ModerationApi.setClockOffsetForTest(0);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('moderationGrants()', () => {
  it('⭐ the office holder holds the head chair ex officio — the log reads *the High Constable*', async () => {
    const grants = await founder.moderationGrants();
    expect(grants).toHaveLength(1);
    expect(grants[0]).toMatchObject({
      organization: REALM_ORG,
      position: 'high-constable',
      label: 'the High Constable',
      exOfficio: true,
    });
    expect(grants[0]!.acts).toEqual(['delete', 'mute', 'eject', 'ban']);
  });

  it('an appointed constable holds the constable seat', async () => {
    const grants = await constable.moderationGrants();
    expect(grants.map((g) => [g.position, g.label, g.exOfficio])).toEqual([['constable', 'a constable', false]]);
  });

  it('a handed-off office moves the chair with it', async () => {
    officeHolder = nobody;
    expect(await founder.moderationGrants()).toEqual([]);
    expect((await nobody.moderationGrants()).map((g) => g.position)).toEqual(['high-constable']);
  });

  it('nobody holds nothing; an exited seat grants nothing', async () => {
    expect(await nobody.moderationGrants()).toEqual([]);
    (constable as unknown as { employments: Array<{ status: string }> }).employments[0]!.status = 'quit';
    expect(await constable.moderationGrants()).toEqual([]);
  });
});

describe('act — holds and sentences', () => {
  it("⭐ a non-judge's long act is a hold, clamped to the two-week backstop, and says so", async () => {
    const at = ModerationApi.now();
    const done = (await as(constable, () =>
      ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '3w', rule: 2 }),
    )) as ActDone;
    expect(done.ok).toBe(true);
    expect(done.class).toBe('hold');
    expect(done.clamped).toBe(true);
    expect(done.until! - at).toBeGreaterThanOrEqual(14 * DAY);
    expect(done.until! - at).toBeLessThan(14 * DAY + MIN);
    expect(done.seat).toBe('a constable');
  });

  it('a non-judge may not enter a sentence: permanent, account or network', async () => {
    for (const req of [
      { act: 'mute' as const, subject, node: 'realm', duration: 'permanent' },
      { act: 'ban' as const, subject, node: 'realm', level: 'account' as const, duration: '7d' },
      { act: 'ban' as const, subject, node: 'realm', level: 'network' as const },
    ]) {
      const answer = await as(constable, () => ModerationApi.act(req));
      expect(answer).toBeInstanceOf(Refusal);
      expect((answer as Refusal).reason).toBe('moderation-needs-judge');
    }
  });

  it("⭐ the judge's act over a day is a sentence; a short one is a hold", async () => {
    const long = (await as(founder, () =>
      ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '3w' }),
    )) as ActDone;
    expect(long.class).toBe('sentence');
    expect(long.clamped).toBe(false);
    const short = (await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm' }))) as ActDone;
    expect(short.class).toBe('hold');
    expect(short.until! - ModerationApi.now()).toBeLessThanOrEqual(10 * MIN);
    const account = (await as(founder, () =>
      ModerationApi.act({ act: 'ban', subject, node: 'channel:x', level: 'account', duration: '1d' }),
    )) as ActDone;
    expect(account.class).toBe('sentence');
    expect(account.node).toBe('realm');
    const forever = (await as(founder, () =>
      ModerationApi.act({ act: 'ban', subject, node: 'realm', duration: 'permanent' }),
    )) as ActDone;
    expect(forever.until).toBeNull();
  });

  it('an account ban has no default length', async () => {
    const answer = await as(founder, () => ModerationApi.act({ act: 'ban', subject, node: 'realm', level: 'account' }));
    expect((answer as Refusal).reason).toBe('moderation-needs-duration');
  });

  it('refuses the unseated, the out-of-reach, a missing rule and a bad length', async () => {
    const r = async (actor: Stuff, req: Parameters<typeof ModerationApi.act>[0]): Promise<string> =>
      ((await as(actor, () => ModerationApi.act(req))) as Refusal).reason;
    expect(await r(nobody, { act: 'mute', subject, node: 'realm' })).toBe('moderation-not-seated');
    expect(await r(founder, { act: 'mute', subject, node: 'realm', rule: 99 })).toBe('moderation-no-such-rule');
    expect(await r(founder, { act: 'mute', subject, node: 'realm', duration: 'soon' })).toBe('moderation-bad-duration');
    // A bouncer's seat grants eject only, and its organization holds no extent here.
    const bouncer = makeStuffAtPath(() => new Person(), '/test/agent/bouncer');
    (bouncer as unknown as { employments: unknown[] }).employments = [
      { organizationPath: VENUE_ORG, positionKey: 'bouncer', status: 'off-shift', hiredAt: 0 },
    ];
    expect(await r(bouncer, { act: 'mute', subject, node: 'realm' })).toBe('moderation-out-of-reach');
  });

  it('⚠ an act with nobody acting is a defect, not a refusal', async () => {
    await expect(ModerationApi.act({ act: 'mute', subject, node: 'realm' })).rejects.toThrow(/nobody is acting/);
  });

  it('entries number on from the record', async () => {
    const a = (await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm' }))) as ActDone;
    const b = (await as(founder, () => ModerationApi.act({ act: 'delete', node: 'channel:x' }))) as ActDone;
    expect(b.entry).toBe(a.entry + 1);
  });
});

describe('the record — amendments and the clock', () => {
  it('⭐ a mute lapses on the moderation clock; nothing lifts it', async () => {
    await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'channel:help', rule: 2 }));
    expect(ModerationApi.activeSanctions(subject.key)).toHaveLength(1);
    await ModerationApi.setClockOffsetForTest(11 * MIN);
    expect(ModerationApi.activeSanctions(subject.key)).toHaveLength(0);
  });

  it('act now, cite after — inside the window only', async () => {
    const act = (await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm' }))) as ActDone;
    const cited = (await as(founder, () => ModerationApi.amend(act.entry, { rule: 6 }))) as ActDone;
    expect(cited.ok).toBe(true);
    expect(cited.publicLine).toContain('under rule 6');
    const late = (await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm' }))) as ActDone;
    await ModerationApi.setClockOffsetForTest(11 * MIN);
    const refused = await as(founder, () => ModerationApi.amend(late.entry, { rule: 6 }));
    expect((refused as Refusal).reason).toBe('moderation-cite-window-closed');
  });

  it('a lift is an appended entry that ends the act', async () => {
    const act = (await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm' }))) as ActDone;
    await as(founder, () => ModerationApi.amend(act.entry, { lift: true }));
    expect(ModerationApi.activeSanctions(subject.key)).toHaveLength(0);
    expect(col('moderation_events').map((r) => r.kind)).toEqual(['act', 'amend']);
  });

  it('an unknown entry is a refusal', async () => {
    const answer = await as(founder, () => ModerationApi.amend(404, { lift: true }));
    expect((answer as Refusal).reason).toBe('moderation-no-such-entry');
  });
});

describe('history — the public read', () => {
  it('⭐ carries seat, rule, node, act and length — and no person, ever', async () => {
    await as(founder, () =>
      ModerationApi.act({ act: 'mute', subject, node: 'realm', rule: 2, note: 'a private note' }),
    );
    const rows: LogRow[] = await ModerationApi.history('public');
    expect(rows).toHaveLength(1);
    const forbidden = ['subjectKey', 'playerId', 'actorPlayerId', 'note', 'evidence', 'address'];
    for (const key of forbidden) expect(Object.keys(rows[0]!)).not.toContain(key);
    const text = JSON.stringify(rows);
    for (const leak of ['iffy', 'Iffy', '/test/agent/founder', 'a private note']) expect(text).not.toContain(leak);
    expect(rows[0]!.line).toBe('the High Constable muted someone in the realm under rule 2 for 10 minutes');
  });
});

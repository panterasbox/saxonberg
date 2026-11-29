/**
 * PressApi / PressLogic — the gated write/read surface over the **document
 * tree** + the warm {@link PressBoard} window. Covers: `publish` derives
 * the author from the execution context (never caller-supplied) and fails
 * closed when there is no acting author; `archive` filters by realm/kind,
 * pages by `before`/`limit`, and excludes retracted rows in recency-desc
 * order.
 *
 * ⚠ The store moved out of a `bulletins` collection and into
 * `kind: 'release'` documents under the publisher's feed branch; the
 * assertions below are unchanged, because the semantics are. What changed
 * is the fixture, and that `publish` now names a publisher (the document
 * has to have an owner and a place, and the engine does not guess which).
 *
 * Mongo is faked with an in-memory collection (the chronicle/renown harness).
 */

import "../../../../../test-bootstrap";
import { spySaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PressApi } from '../../../../api/press';
import {
  Release,
  RELEASE_DOCUMENT_KIND,
  type ReleaseData,
} from '../../../../lib/press/Release';
import { DocumentApi } from '../../../../api/document';
import PressBoard from '../../PressBoard';
import OrganizationEntity from '../../Organization';
import { Idea } from '../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../api/stuff';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import {
  makeStuffAtPath,
} from '../../../../lib/security/__tests__/test-setup';
import { findDocuments } from '../../../../lib/document/__tests__/document-query';
import { AppApi } from '../../../../api/app';
import { AppSettingKeys } from '../../../../lib/config/AppSettings';
import { Refusal } from '../../../../lib/errors';

class TestAuthor extends Idea {
  static _mixinName = 'TestAuthor';
}

let store: Map<string, Record<string, unknown>>;
let idCounter = 0;

const PUBLISHER = '/compact/press';
const FEED = '/compact/press/feed';
// ⚠ A release's realm now DERIVES from its publisher, so a realm filter
// is a question about which masthead something went out under. The
// archive fixtures therefore need two publishers rather than a per-row
// realm field — which is the point: nobody can claim to speak in-fiction
// on an operator's feed.
const WORLD_PUBLISHER = '/compact/executive';
const WORLD_FEED = '/compact/executive/feed';

/** Plain equality matching — the archive filters in JS over the tree now. */
function matches(
  doc: Record<string, unknown>,
  query: Record<string, unknown>
): boolean {
  return Object.entries(query).every(([k, v]) => doc[k] === v);
}

/**
 * Seed a release DOCUMENT straight into the fake `documents` collection,
 * under the `ooc` publisher by default or the `world` one when asked.
 */
function seed(
  fields: Partial<ReleaseData>,
  realm: 'ooc' | 'world' = 'ooc',
): void {
  const data: ReleaseData = {
    releaseId: '',
    kind: 'notice',
    headline: '',
    body: '',
    author: '',
    publishedAtS: 0,
    publishedAtMs: 0,
    expiresAtS: 0,
    pinned: false,
    retracted: false,
    visibility: null,
    source: '',
    eventOn: '',
    eventAt: '',
    eventZone: '',
    ...fields,
  };
  const [owner, feed] =
    realm === 'world' ? [WORLD_PUBLISHER, WORLD_FEED] : [PUBLISHER, FEED];
  const id = `id-${idCounter++}`;
  store.set(id, {
    path: `${feed}/${data.releaseId}`,
    owner,
    kind: RELEASE_DOCUMENT_KIND,
    data,
    _id: id,
  });
}

/** The two publishers the fixture releases go out under. */
function installPublisher(): void {
  const org = makeStuffAtPath(() => new OrganizationEntity(), PUBLISHER);
  org.realm = 'ooc';
  org.visibility = 'public';
  org.feedPath = FEED;
  org.publishingPositions = [];
  org.positions = [
    { key: 'communications-director', label: 'speaking', wageRate: 0 },
  ];
  // ⚠ The publish path now checks `mayPublishAs` BEFORE minting anything,
  // so the acting author has to actually hold a publishing position. The
  // authored roster is the cheapest way to say so.
  org.rosterSlots = [
    { positionKey: 'communications-director', assignee: '/platform/agent/Avatar/p1', schedule: [] },
    { positionKey: 'communications-director', assignee: '/platform/agent/Avatar/p2', schedule: [] },
  ];

  const world = makeStuffAtPath(
    () => new OrganizationEntity(),
    WORLD_PUBLISHER,
  );
  world.realm = 'world';
  world.visibility = 'members';
  world.feedPath = WORLD_FEED;
  world.publishingPositions = [];
}

/** Run `fn` with `principal` stamped as the acting author (the giver). */
async function publishAs<T>(
  principal: unknown | null,
  fn: () => Promise<T>
): Promise<T> {
  return ExecutionContextApi.runRoot(null, 'test', () => {
    if (principal) ExecutionContextApi.tagActingAuthor(principal);
    return fn();
  }) as Promise<T>;
}

beforeEach(() => {
  store = new Map();
  idCounter = 0;
  StuffApi.clearAll();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>, options?: { sort?: Record<string, 1 | -1>; limit?: number }) => {
      if (col === 'app_settings') return [] as never;
      return findDocuments(store.values(), query, options) as never;
    }
  );
  vi.spyOn(pm, 'save').mockImplementation(
    async (_col: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
      store.set(id, { ...doc, _id: id });
      return id;
    }
  );
  spySaveMany(pm);
  // A warm (empty) board so publish's upsert + recent resolve.
  void makeStuffAtPath(() => new PressBoard(), '/platform/idea/PressBoard');
  installPublisher();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('DocumentApi.callUp — a release by the words of its headline (naming overhaul)', () => {
  it('⭐ finds a published release by a word of its headline, ordered on the card\'s `date` key', async () => {
    const author = makeStuffAtPath(() => new TestAuthor(), '/platform/agent/Avatar/p1');
    await publishAs(author, () => PressApi.publish({ publisher: PUBLISHER, headline: 'Harbor dues rise', body: 'x', kind: 'changelog' }));
    // ⚠ The release card files its date under `date` (A3); an ordered read on
    // the retired `publishedAt` key found nothing and `show <words>` failed.
    const found = await publishAs(author, () => DocumentApi.callUp(author, 'harbor dues'));
    expect(found?.title).toBe('"Harbor dues rise"');
    expect(await publishAs(author, () => DocumentApi.callUp(author, 'nothing like it'))).toBeNull();
  });
});

describe('PressApi.publish (actor from context)', () => {
  it('derives the author from the execution context, not the request', async () => {
    const author = makeStuffAtPath(
      () => new TestAuthor(),
      '/platform/agent/Avatar/p1'
    );
    const b = await publishAs(author, () =>
      PressApi.publish({
        publisher: PUBLISHER,
        headline: 'Server up',
        body: 'patch notes',
        kind: 'changelog',
      })
    );
    // Author is the context principal's durable templatePath.
    expect(b.getAuthor()).toBe('/platform/agent/Avatar/p1');
    expect(b.getRealm()).toBe('ooc');
    expect(b.getKind()).toBe('changelog');
    expect(b.getHeadline()).toBe('Server up');
    expect(b.getReleaseId().length).toBeGreaterThan(0);
    expect(typeof b.getPublishedAt()).toBe('number');

    // Persisted as a release document under the publisher's feed, OWNED
    // BY THE PUBLISHER rather than by the person who wrote it; and the
    // warm window now carries it.
    const docs = await DocumentApi.listOfKind(RELEASE_DOCUMENT_KIND);
    const found = docs
      .map((d) => Release.fromDocument(d))
      .filter((r) => r.getReleaseId() === b.getReleaseId());
    expect(found).toHaveLength(1);
    expect(found[0]!.getAuthor()).toBe('/platform/agent/Avatar/p1');
    expect(found[0]!.getOwner()).toBe(PUBLISHER);
    expect(found[0]!.getPath()).toBe(`${FEED}/${b.getReleaseId()}`);
    expect(PressApi.recent().map((x) => x.getReleaseId())).toContain(
      b.getReleaseId()
    );
  });

  it('defaults realm/kind when omitted', async () => {
    const author = makeStuffAtPath(() => new TestAuthor(), '/platform/agent/Avatar/p2');
    const b = await publishAs(author, () =>
      PressApi.publish({ publisher: PUBLISHER, headline: 'hi' })
    );
    expect(b.getRealm()).toBe('ooc');
    expect(b.getKind()).toBe('notice');
  });

  it('fails closed when there is no acting author', async () => {
    await expect(
      PressApi.publish({ publisher: PUBLISHER, headline: 'orphan' })
    ).rejects.toThrow(/no acting author/i);
    // Nothing persisted.
    expect(store.size).toBe(0);
  });
});

describe('PressApi.archive (filter + page)', () => {
  beforeEach(() => {
    seed({ releaseId: 'a', kind: 'notice', publishedAtS: 10 }, 'ooc');
    seed({ releaseId: 'b', kind: 'event', publishedAtS: 20 }, 'world');
    seed({ releaseId: 'c', kind: 'changelog', publishedAtS: 30 }, 'ooc');
    seed({ releaseId: 'd', kind: 'event', publishedAtS: 40 }, 'world');
    // A retracted row must never surface.
    seed(
      { releaseId: 'gone', kind: 'event', publishedAtS: 50, retracted: true },
      'world',
    );
  });

  it('⭐ reads newest first BY KEY — bounded above by the cursor, capped — never the whole kind', async () => {
    const spy = vi.spyOn(DocumentApi, 'findByKey');
    const listed = vi.spyOn(DocumentApi, 'listOfKind');
    await PressApi.archive({ before: 25, limit: 2 });
    expect(spy).toHaveBeenCalledWith('release', 'date', {
      max: 24,
      order: 'desc',
      limit: 8,
    });
    expect(listed).not.toHaveBeenCalled();
  });

  it('orders recency-desc and excludes retracted rows', async () => {
    const rows = await PressApi.archive({});
    expect(rows.map((r) => r.getReleaseId())).toEqual(['d', 'c', 'b', 'a']);
  });

  it('filters by realm', async () => {
    const rows = await PressApi.archive({ realm: 'world' });
    expect(rows.map((r) => r.getReleaseId())).toEqual(['d', 'b']);
  });

  it('filters by kind', async () => {
    const rows = await PressApi.archive({ kind: 'event' });
    expect(rows.map((r) => r.getReleaseId())).toEqual(['d', 'b']);
  });

  it('pages by the before cursor', async () => {
    const rows = await PressApi.archive({ before: 30 });
    expect(rows.map((r) => r.getReleaseId())).toEqual(['b', 'a']);
  });

  it('pages by limit', async () => {
    const rows = await PressApi.archive({ limit: 2 });
    expect(rows.map((r) => r.getReleaseId())).toEqual(['d', 'c']);
  });
});

/** The stored document of the release `id`. */
function docOf(id: string): Record<string, unknown> | undefined {
  return [...store.values()].find(
    (d) => (d.data as Record<string, unknown> | undefined)?.releaseId === id,
  );
}

/** The release card the store derives for `doc` (its `keys`). */
function cardOf(doc: Record<string, unknown> | undefined): Record<string, unknown> {
  return (
    DocumentApi.kinds()
      .byName(RELEASE_DOCUMENT_KIND)
      ?.cardOf(doc?.path as string, (doc?.data ?? {}) as Record<string, unknown>) ?? {}
  );
}

describe('a release\'s event date — wall time (front-page-sources D17)', () => {
  const author = () => makeStuffAtPath(() => new TestAuthor(), '/platform/agent/Avatar/p1');

  it('round-trips its three fields, and the transport derives the `eventAt` key', async () => {
    const who = author();
    const timed = await publishAs(who, () =>
      PressApi.publish({
        publisher: PUBLISHER,
        headline: 'Town hall',
        kind: 'event',
        eventOn: '2026-12-08',
        eventAt: '18:00',
        eventZone: 'America/Los_Angeles',
      }),
    );
    const doc = docOf(timed.getReleaseId());
    expect(doc?.data).toMatchObject({
      eventOn: '2026-12-08',
      eventAt: '18:00',
      eventZone: 'America/Los_Angeles',
      eventAtMs: Date.UTC(2026, 11, 9, 2, 0),
    });
    expect(cardOf(doc).eventAt).toBe(Date.UTC(2026, 11, 9, 2, 0));
    const back = Release.fromDocument(
      (await DocumentApi.findByKey(RELEASE_DOCUMENT_KIND, 'releaseId', { eq: timed.getReleaseId() }))[0]!,
    );
    expect(back.getEventTime()?.startMs()).toBe(Date.UTC(2026, 11, 9, 2, 0));

    const dateOnly = await publishAs(who, () =>
      PressApi.publish({ publisher: PUBLISHER, headline: 'Founding day', kind: 'event', eventOn: '2026-12-12' }),
    );
    expect(cardOf(docOf(dateOnly.getReleaseId())).eventAt).toBe(Date.UTC(2026, 11, 12));

    const undated = await publishAs(who, () => PressApi.publish({ publisher: PUBLISHER, headline: 'Plain' }));
    expect(cardOf(docOf(undated.getReleaseId())).eventAt).toBeUndefined();
    expect(undated.getEventTime()).toBeNull();
  });

  it('each bad part is refused by its row, and nothing is written', async () => {
    const who = author();
    const cases: Array<[Record<string, string>, string]> = [
      [{ eventOn: '2026-13-01' }, 'bad-date'],
      [{ eventOn: '2026-12-08', eventAt: '6pm', eventZone: 'UTC' }, 'bad-time'],
      [{ eventOn: '2026-12-08', eventAt: '18:00', eventZone: 'Pacific' }, 'bad-time-zone'],
      [{ eventAt: '18:00', eventZone: 'UTC' }, 'event-time-needs-date'],
      [{ eventOn: '2026-12-08', eventAt: '18:00' }, 'event-time-needs-zone'],
    ];
    for (const [parts, reason] of cases) {
      const err = await publishAs(who, () =>
        PressApi.publish({ publisher: PUBLISHER, headline: 'x', kind: 'event', ...parts }),
      ).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(Refusal);
      expect((err as Refusal).reason).toBe(reason);
    }
    expect(store.size).toBe(0);
  });

  it('edit judges the parts merged with the ones already stored', async () => {
    const who = author();
    const r = await publishAs(who, () =>
      PressApi.publish({ publisher: PUBLISHER, headline: 'Vote', kind: 'event', eventOn: '2026-12-08' }),
    );
    const err = await publishAs(who, () => PressApi.edit(r.getReleaseId(), { eventAt: '18:00' })).catch(
      (e: unknown) => e,
    );
    expect((err as Refusal).reason).toBe('event-time-needs-zone');
    const edited = await publishAs(who, () =>
      PressApi.edit(r.getReleaseId(), { eventAt: '18:00', eventZone: 'UTC' }),
    );
    expect(edited?.getEventTime()?.startMs()).toBe(Date.UTC(2026, 11, 8, 18, 0));
    expect(cardOf(docOf(r.getReleaseId())).eventAt).toBe(Date.UTC(2026, 11, 8, 18, 0));
  });
});

describe('PressApi.upcomingEvents — Coming up\'s dated events (D17–D18)', () => {
  let frontPage: string;
  const now = Date.UTC(2026, 11, 3, 12, 0);

  beforeEach(async () => {
    frontPage = PUBLISHER;
    vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) =>
      key === AppSettingKeys.pressFrontPage ? frontPage : '') as never);
    const who = makeStuffAtPath(() => new TestAuthor(), '/platform/agent/Avatar/p1');
    const post = (headline: string, extra: Record<string, unknown>) =>
      publishAs(who, () => PressApi.publish({ publisher: PUBLISHER, headline, kind: 'event', ...extra }));
    await post('Later timed', { eventOn: '2026-12-10', eventAt: '10:00', eventZone: 'UTC' });
    await post('Sooner date-only', { eventOn: '2026-12-05' });
    await post('Today, date-only', { eventOn: '2026-12-03' });
    await post('Already over', { eventOn: '2026-12-03', eventAt: '11:00', eventZone: 'UTC' });
    await post('Members only', { eventOn: '2026-12-06', visibility: 'members' });
    await post('A repost', { eventOn: '2026-12-07', source: 'the Terminus Gazette' });
    await post('Not an event', { kind: 'notice', eventOn: '2026-12-04' });
    await post('Undated event', {});
  });

  it('⭐ future public `event` releases of the stocked publisher only, soonest first', async () => {
    const rows = await PressApi.upcomingEvents(now);
    expect(rows.map((r) => r.headline)).toEqual([
      'Today, date-only',
      'Sooner date-only',
      'A repost',
      'Later timed',
    ]);
    expect(rows[1]).toEqual({ headline: 'Sooner date-only', date: '2026-12-05' });
    expect(rows[2]).toEqual({ headline: 'A repost', date: '2026-12-07', source: 'the Terminus Gazette' });
    expect(rows[3]).toEqual({ headline: 'Later timed', date: '2026-12-10', atMs: Date.UTC(2026, 11, 10, 10, 0) });
  });

  it('caps at four by default; a date-only event lasts until its date has ended everywhere', async () => {
    expect(await PressApi.upcomingEvents(now, 2)).toHaveLength(2);
    const lastHour = Date.UTC(2026, 11, 4, 11, 59);
    expect((await PressApi.upcomingEvents(lastHour)).map((r) => r.headline)).toContain('Today, date-only');
    const over = Date.UTC(2026, 11, 4, 12, 0);
    expect((await PressApi.upcomingEvents(over)).map((r) => r.headline)).not.toContain('Today, date-only');
  });

  it('placement: a publisher off the front page shows nothing', async () => {
    frontPage = WORLD_PUBLISHER;
    expect(await PressApi.upcomingEvents(now)).toEqual([]);
  });
});

describe('PressApi.publicArchive — the anonymous archive (D15)', () => {
  let frontPage: string;
  beforeEach(() => {
    frontPage = `${PUBLISHER},${WORLD_PUBLISHER}`;
    vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) =>
      key === AppSettingKeys.pressFrontPage ? frontPage : '') as never);
    seed({ releaseId: 'a', publishedAtS: 10 }, 'ooc');
    seed({ releaseId: 'b', publishedAtS: 20 }, 'ooc');
    seed({ releaseId: 'narrowed', publishedAtS: 25, visibility: 'members' }, 'ooc');
    seed({ releaseId: 'c', publishedAtS: 30 }, 'ooc');
    seed({ releaseId: 'members-publisher', publishedAtS: 35 }, 'world');
    seed({ releaseId: 'gone', publishedAtS: 40, retracted: true }, 'ooc');
  });

  it('⭐ newest first, never a members-only or retracted release, frozen rows', async () => {
    const rows = await PressApi.publicArchive({});
    expect(rows.map((r) => r.releaseId)).toEqual(['c', 'b', 'a']);
    expect(Object.keys(rows[0]!).sort()).toEqual(
      ['body', 'headline', 'kind', 'pinned', 'publishedAt', 'publisher', 'publisherLabel', 'realm', 'releaseId'].sort(),
    );
  });

  it('⭐ D14b: a stamped release carries its wall-clock instant; an unstamped one carries no date at all', async () => {
    seed({ releaseId: 'stamped', publishedAtS: 50, publishedAtMs: Date.UTC(2026, 10, 28, 18, 0) }, 'ooc');
    const rows = await PressApi.publicArchive({});
    expect(rows[0]).toMatchObject({ releaseId: 'stamped', publishedAtMs: Date.UTC(2026, 10, 28, 18, 0) });
    // The game calendar never reaches the anonymous row.
    expect(rows[0]).not.toHaveProperty('publishedOn');
    expect(rows.find((r) => r.releaseId === 'c')).not.toHaveProperty('publishedAtMs');
  });

  it('pages by before and limit', async () => {
    expect((await PressApi.publicArchive({ limit: 2 })).map((r) => r.releaseId)).toEqual(['c', 'b']);
    expect((await PressApi.publicArchive({ before: 20 })).map((r) => r.releaseId)).toEqual(['a']);
  });

  it('placement: nothing when no front-page publisher stands', async () => {
    frontPage = '';
    expect(await PressApi.publicArchive({})).toEqual([]);
  });
});

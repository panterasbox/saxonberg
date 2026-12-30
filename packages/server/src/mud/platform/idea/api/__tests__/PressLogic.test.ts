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
import { AccessApi } from '../../../../api/access';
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
import { SocialApi } from '../../../../api/social';
import { ModuleApi } from '../../../../api/module';

class TestAuthor extends Idea {
  static _mixinName = 'TestAuthor';
}

let store: Map<string, Record<string, unknown>>;
let idCounter = 0;

const PUBLISHER = '/compact/executive/organization/press';
const FEED = '/compact/executive/organization/press/feed';
// ⚠ A release's realm now DERIVES from its publisher, so a realm filter
// is a question about which masthead something went out under. The
// archive fixtures therefore need two publishers rather than a per-row
// realm field — which is the point: nobody can claim to speak in-fiction
// on an operator's feed.
const WORLD_PUBLISHER = '/compact/executive/organization/prime-minister';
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
    signInSinceMs: 0,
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
  org.signInScreen = true;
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
  }, { acting: { boundary: 'test' } }) as Promise<T>;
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

  it('⭐ calls up only what the one acting may read — every candidate asks the read rule (D94)', async () => {
    const author = makeStuffAtPath(() => new TestAuthor(), '/platform/agent/Avatar/p1');
    await publishAs(author, () => PressApi.publish({ publisher: PUBLISHER, headline: 'Harbor dues rise', body: 'x', kind: 'changelog' }));
    const mayRead = vi.spyOn(AccessApi, 'mayRead').mockResolvedValue(false);
    expect(await publishAs(author, () => DocumentApi.callUp(author, 'harbor dues'))).toBeNull();
    expect(mayRead).toHaveBeenCalled();
  });

  it('names whoever is acting — another reader is refused (call-security D5)', async () => {
    const author = makeStuffAtPath(() => new TestAuthor(), '/platform/agent/Avatar/p1');
    const other = makeStuffAtPath(() => new TestAuthor(), '/platform/agent/Avatar/p2');
    await expect(publishAs(author, () => DocumentApi.callUp(other, 'harbor dues'))).rejects.toThrow();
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

  it('⭐ stamps the body `rich` (forums W9): a heading and a web link render, a typed mention or command tag is text', async () => {
    const author = makeStuffAtPath(() => new TestAuthor(), '/platform/agent/Avatar/p2');
    const b = await publishAs(author, () =>
      PressApi.publish({
        publisher: PUBLISHER,
        headline: 'Sittings',
        body: '## Weekly sittings\n\nSee https://example.com — <mention who="/x">@x</mention> <link href="mudcmd:quit">go</link>',
      }),
    );
    const body = b.getBody();
    expect(body).toContain('<h2>Weekly sittings</h2>');
    expect(body).toMatch(/<ref kind="web"[^>]*>/);
    expect(body).not.toContain('<mention who="/x">');
    expect(body).not.toContain('<link href=');
    // An edit is stamped the same way.
    const edited = await publishAs(author, () => PressApi.edit(b.getReleaseId(), { body: '# Changed' }));
    expect(edited!.getBody()).toContain('<h1>Changed</h1>');
  });

  it('⭐ edit and retract ask for a position at THAT publisher, as publish does', async () => {
    seed({ releaseId: 'theirs', headline: 'As it was' }, 'world');
    const author = makeStuffAtPath(() => new TestAuthor(), '/platform/agent/Avatar/p1');
    await expect(publishAs(author, () => PressApi.edit('theirs', { headline: 'Changed' }))).rejects.toThrow(/no publishing position/);
    await expect(publishAs(author, () => PressApi.retract('theirs'))).rejects.toThrow(/no publishing position/);
    const row = [...store.values()].find((r) => String(r.path).endsWith('/theirs'))!;
    expect(row.data).toMatchObject({ headline: 'As it was', retracted: false });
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

describe('⭐ the sign-in screen is two offices’ (the inbox build, D4, D15)', () => {
  const OUTSIDE = '/world/testbed/idea/gazette';
  const P1 = '/platform/agent/Avatar/p1';
  class Reader {}
  const onScreen = (): Promise<Release[]> =>
    ExecutionContextApi.run(null, new Reader() as never, 'read', undefined, async () => PressApi.onSignIn()) as Promise<Release[]>;
  const code = async (act: Promise<unknown>): Promise<string> => {
    const err = await act.then(() => null, (e: unknown) => e);
    if (!(err instanceof Refusal)) throw new Error(`not refused: ${String(err)}`);
    return err.reason;
  };

  beforeEach(() => {
    ModuleApi._stampForTest(Reader, '/platform/idea/api/SocialLogic#SocialLogic');
    vi.spyOn(SocialApi, 'onSignInChanged').mockResolvedValue(undefined);
    const outside = makeStuffAtPath(() => new OrganizationEntity(), OUTSIDE);
    outside.feedPath = `${OUTSIDE}/feed`;
    outside.publishingPositions = [];
    outside.positions = [{ key: 'editor', label: 'editing', wageRate: 0 }];
    outside.rosterSlots = [{ positionKey: 'editor', assignee: P1, schedule: [] }];
  });

  it('a headline or an alert goes up, and comes down when retracted', async () => {
    const author = makeStuffAtPath(() => new TestAuthor(), P1);
    await publishAs(author, () => PressApi.publish({ publisher: PUBLISHER, headline: 'Plain' }));
    expect(await onScreen()).toEqual([]);
    expect(SocialApi.onSignInChanged).not.toHaveBeenCalled();
    const head = await publishAs(author, () => PressApi.publish({ publisher: PUBLISHER, headline: 'Week 52', atSignIn: true }));
    const alert = await publishAs(author, () => PressApi.publish({ publisher: PUBLISHER, headline: 'Change it', kind: 'security' }));
    expect((await onScreen()).map((r) => r.getHeadline()).sort()).toEqual(['Change it', 'Week 52']);
    expect(SocialApi.onSignInChanged).toHaveBeenLastCalledWith({ path: alert.getPath(), headline: 'Change it', alert: true }, true);
    await publishAs(author, () => PressApi.retract(head.getReleaseId()));
    expect((await onScreen()).map((r) => r.getHeadline())).toEqual(['Change it']);
    // Made into something else, an alert leaves the screen.
    await publishAs(author, () => PressApi.edit(alert.getReleaseId(), { kind: 'notice' }));
    expect(await onScreen()).toEqual([]);
  });

  it('⭐ an edit puts it up as of the edit, so whoever came in since it was published is still told', async () => {
    const author = makeStuffAtPath(() => new TestAuthor(), P1);
    const at = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    const b = await publishAs(author, () => PressApi.publish({ publisher: PUBLISHER, headline: 'Old news' }));
    at.mockReturnValue(9_000);
    const up = await publishAs(author, () => PressApi.edit(b.getReleaseId(), { atSignIn: true }));
    expect(up!.getSignInSinceMs()).toBe(9_000);
    at.mockReturnValue(20_000);
    expect((await publishAs(author, () => PressApi.edit(b.getReleaseId(), { headline: 'Old news, mended' })))!.getSignInSinceMs()).toBe(9_000);
  });

  it('⭐ neither half is enough: a ministry whose row does not say so, nor a row elsewhere that does', async () => {
    const author = makeStuffAtPath(() => new TestAuthor(), P1);
    const TREASURY = '/compact/executive/organization/treasury';
    const treasury = makeStuffAtPath(() => new OrganizationEntity(), TREASURY);
    treasury.feedPath = `${TREASURY}/feed`;
    treasury.positions = [{ key: 'clerk', label: 'keeping the books', wageRate: 0 }];
    treasury.rosterSlots = [{ positionKey: 'clerk', assignee: P1, schedule: [] }];
    StuffApi.findByTemplatePath<OrganizationEntity>(OUTSIDE)!.signInScreen = true;
    for (const publisher of [TREASURY, OUTSIDE]) {
      expect(await code(publishAs(author, () => PressApi.publish({ publisher, headline: 'Look', atSignIn: true })))).toBe('press-sign-in-executive');
      expect(await code(publishAs(author, () => PressApi.publish({ publisher, headline: 'Look', kind: 'security' })))).toBe('press-alert-executive');
    }
    expect(store.size).toBe(0);
  });

  it('⭐ any other publisher is refused both, at the post and at the edit, and nothing is written', async () => {
    const author = makeStuffAtPath(() => new TestAuthor(), P1);
    const as = { publisher: OUTSIDE, headline: 'Look here' };
    expect(await code(publishAs(author, () => PressApi.publish({ ...as, atSignIn: true })))).toBe('press-sign-in-executive');
    expect(await code(publishAs(author, () => PressApi.publish({ ...as, kind: 'security' })))).toBe('press-alert-executive');
    expect(store.size).toBe(0);
    const plain = await publishAs(author, () => PressApi.publish(as));
    expect(await code(publishAs(author, () => PressApi.edit(plain.getReleaseId(), { atSignIn: true })))).toBe('press-sign-in-executive');
    expect(await code(publishAs(author, () => PressApi.edit(plain.getReleaseId(), { kind: 'security' })))).toBe('press-alert-executive');
    // One that carries the stamp all the same is not shown.
    StuffApi.findByTemplatePath<PressBoard>('/platform/idea/PressBoard')!.upsert(plain.withPatch({ signInSinceMs: 5 }));
    expect(await onScreen()).toEqual([]);
  });

  it('nobody else reads what is on it', () => {
    expect(() => PressApi.onSignIn()).toThrow();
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

/** The stored calendar document at `path`, or undefined. */
function calendarDoc(path: string): Record<string, unknown> | undefined {
  return [...store.values()].find((d) => d.path === path);
}

describe('a publisher\'s calendar (front-page-sources W8 C1a, C3)', () => {
  const author = () => makeStuffAtPath(() => new TestAuthor(), '/platform/agent/Avatar/p1');
  const stranger = () => makeStuffAtPath(() => new TestAuthor(), '/platform/agent/Avatar/p9');
  const words = (date: string, rest: string, extra: Record<string, unknown> = {}) => ({
    date,
    words: rest,
    source: 'calendar',
    ...extra,
  });

  it('⭐ a publishing position adds an entry: the `calendar` document beside it, owned by the publisher', async () => {
    const agenda = await publishAs(author(), () =>
      PressApi.amendCalendar(PUBLISHER, { kind: 'add', words: words('2026-12-08', '18:00 Town hall', { zone: 'UTC' }) }),
    );
    expect(agenda.getEntries()).toHaveLength(1);
    const doc = calendarDoc(`${PUBLISHER}/calendar`);
    expect(doc?.kind).toBe('calendar');
    expect(doc?.owner).toBe(PUBLISHER);
    const entries = (doc?.data as { entries: Array<Record<string, unknown>> }).entries;
    expect(entries[0]).toMatchObject({ label: 'Town hall', clock: 'wall', on: '2026-12-08', at: '18:00', zone: 'UTC' });
    // ⭐ It restores: a fresh read is the document's, not a memory.
    const { agenda: back } = await PressApi.calendarOf(PUBLISHER);
    expect(back.getEntries().map((e) => e.getLabel())).toEqual(['Town hall']);
  });

  it('remove takes it off by id; an unknown id is refused by its row', async () => {
    const agenda = await publishAs(author(), () =>
      PressApi.amendCalendar(PUBLISHER, { kind: 'add', words: words('2026-12-08', 'Vote') }),
    );
    const id = agenda.getEntries()[0]!.getId();
    const err = await publishAs(author(), () => PressApi.amendCalendar(PUBLISHER, { kind: 'remove', id: 'nope' })).catch(
      (e: unknown) => e,
    );
    expect((err as Refusal).reason).toBe('calendar-no-such-entry');
    await publishAs(author(), () => PressApi.amendCalendar(PUBLISHER, { kind: 'remove', id }));
    expect((await PressApi.calendarOf(PUBLISHER)).agenda.getEntries()).toEqual([]);
  });

  it('⭐ the press rule: no publishing position, no write; nothing is stored', async () => {
    const err = await publishAs(stranger(), () =>
      PressApi.amendCalendar(PUBLISHER, { kind: 'add', words: words('2026-12-08', 'Vote') }),
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Refusal);
    expect((err as Refusal).reason).toBe('calendar-not-yours');
    expect(calendarDoc(`${PUBLISHER}/calendar`)).toBeUndefined();
  });

  it('each bad part is refused by its row before anything is written', async () => {
    const cases: Array<[ReturnType<typeof words>, string]> = [
      [words('', 'Vote'), 'calendar-needs-date'],
      [words('2026-13-01', 'Vote'), 'bad-date'],
      [words('2026-12-08', '25:00 Vote', { zone: 'UTC' }), 'bad-time'],
      [words('2026-12-08', '18:00 Vote', { zone: 'Pacific' }), 'bad-time-zone'],
      [words('2026-12-08', '18:00 Vote'), 'time-needs-zone'],
      [words('2026-12-08', '18:00', { zone: 'UTC' }), 'calendar-needs-label'],
    ];
    for (const [w, reason] of cases) {
      const err = await publishAs(author(), () => PressApi.amendCalendar(PUBLISHER, { kind: 'add', words: w })).catch(
        (e: unknown) => e,
      );
      expect((err as Refusal).reason, `${w.date} ${w.words}`).toBe(reason);
    }
    expect(calendarDoc(`${PUBLISHER}/calendar`)).toBeUndefined();
  });

  it('a stored entry that is not a calendar entry is skipped, loudly, not cast', async () => {
    const agenda = await publishAs(author(), () =>
      PressApi.amendCalendar(PUBLISHER, { kind: 'add', words: words('2026-12-08', 'Vote') }),
    );
    const doc = calendarDoc(`${PUBLISHER}/calendar`)!;
    const good = (doc.data as { entries: unknown[] }).entries[0];
    doc.data = { entries: [good, 'junk', { id: 7, label: 'x' }, { ...(good as object), every: 'fortnight' }] };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { agenda: back } = await PressApi.calendarOf(PUBLISHER);
    expect(back.getEntries().map((e) => e.getId())).toEqual([agenda.getEntries()[0]!.getId()]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('skipped 3 malformed'));
  });

  it('a path that keeps no calendar is refused', async () => {
    const err = await PressApi.calendarOf('/compact/nobody').catch((e: unknown) => e);
    expect((err as Refusal).reason).toBe('calendar-no-holder');
  });
});

describe('PressApi.comingUp — Coming up from the publishers\' calendars (W8 C5)', () => {
  let frontPage: string;
  const now = Date.UTC(2026, 11, 3, 12, 0);

  beforeEach(async () => {
    frontPage = PUBLISHER;
    vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) =>
      key === AppSettingKeys.pressFrontPage ? frontPage : '') as never);
    const who = makeStuffAtPath(() => new TestAuthor(), '/platform/agent/Avatar/p1');
    const add = (date: string, rest: string, extra: Record<string, unknown> = {}) =>
      publishAs(who, () =>
        PressApi.amendCalendar(PUBLISHER, { kind: 'add', words: { date, words: rest, source: 'calendar', ...extra } }),
      );
    await add('2026-12-10', '10:00 Later timed', { zone: 'UTC' });
    await add('2026-12-05', 'Sooner date-only');
    await add('2026-12-03', 'Today, date-only');
    await add('2026-12-03', '11:00 Already over', { zone: 'UTC' });
    await add('2026-11-05', '20:00 Weekly', { zone: 'UTC', every: 'week' });
  });

  it('⭐ every coming occurrence, soonest first; a weekly entry\'s next one', async () => {
    const rows = await PressApi.comingUp(now);
    expect(rows.map((r) => r.headline)).toEqual(['Today, date-only', 'Weekly', 'Sooner date-only', 'Later timed']);
    expect(rows[1]).toEqual({ headline: 'Weekly', date: '2026-12-03', atMs: Date.UTC(2026, 11, 3, 20, 0) });
    expect(rows[2]).toEqual({ headline: 'Sooner date-only', date: '2026-12-05' });
  });

  it('caps at four by default; a date-only entry lasts until its date has ended everywhere', async () => {
    expect(await PressApi.comingUp(now, 2)).toHaveLength(2);
    const lastHour = Date.UTC(2026, 11, 4, 11, 59);
    expect((await PressApi.comingUp(lastHour)).map((r) => r.headline)).toContain('Today, date-only');
    const over = Date.UTC(2026, 11, 4, 12, 0);
    expect((await PressApi.comingUp(over)).map((r) => r.headline)).not.toContain('Today, date-only');
  });

  it('placement: a publisher off the front page shows nothing', async () => {
    frontPage = WORLD_PUBLISHER;
    expect(await PressApi.comingUp(now)).toEqual([]);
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

  it('⭐ a page is full unless the archive is exhausted, however many rows the filters drop', async () => {
    // 250 members-only releases newer than every public one: a fixed
    // over-fetch would come back short (or empty) and stop the paging.
    for (let i = 0; i < 250; i++) {
      seed({ releaseId: `hidden-${String(i).padStart(3, '0')}`, publishedAtS: 100 + i, visibility: 'members' }, 'ooc');
    }
    expect((await PressApi.publicArchive({ limit: 2 })).map((r) => r.releaseId)).toEqual(['c', 'b']);
    expect((await PressApi.publicArchive({ limit: 5 })).map((r) => r.releaseId)).toEqual(['c', 'b', 'a']);
  });

  it('⭐ rows sharing a second are neither skipped nor repeated across pages', async () => {
    for (const id of ['s1', 's2', 's3', 's4']) seed({ releaseId: id, publishedAtS: 60 }, 'ooc');
    const seen: string[] = [];
    let cursor: { before?: number; beforeId?: string } = {};
    for (let page = 0; page < 10; page++) {
      const rows = await PressApi.publicArchive({ ...cursor, limit: 2 });
      seen.push(...rows.map((r) => r.releaseId));
      const last = rows[rows.length - 1];
      if (rows.length < 2 || !last) break;
      cursor = { before: last.publishedAt, beforeId: last.releaseId };
    }
    expect(seen).toEqual(['s4', 's3', 's2', 's1', 'c', 'b', 'a']);
  });

  it('⭐ a read batch that cuts a second reads that second whole', async () => {
    // 99 hidden newer rows, then four public rows in one second: the first
    // batch of 100 holds only one of the four.
    for (let i = 0; i < 99; i++) {
      seed({ releaseId: `hidden-${String(i).padStart(3, '0')}`, publishedAtS: 100 + i, visibility: 'members' }, 'ooc');
    }
    for (const id of ['t1', 't2', 't3', 't4']) seed({ releaseId: id, publishedAtS: 60 }, 'ooc');
    expect((await PressApi.publicArchive({ limit: 6 })).map((r) => r.releaseId)).toEqual(['t4', 't3', 't2', 't1', 'c', 'b']);
  });

  it('placement: nothing when no front-page publisher stands', async () => {
    frontPage = '';
    expect(await PressApi.publicArchive({})).toEqual([]);
  });
});

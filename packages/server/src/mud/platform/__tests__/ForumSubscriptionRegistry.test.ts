/**
 * ForumSubscriptionRegistry — the forum document-change observer (Wave 3).
 *
 * Covers: a subscription receives an initial snapshot; a forum mutation
 * fires `ForumEventFired` on `EventApi` (NOT a Mongo tail) which drives a
 * live delta after re-resolving the current-state docs; persist-then-fire
 * (the durable row lands before the fire); unsubscribe stops deltas.
 *
 * The bus is simulated by capturing the registry's `EventApi.on` handler
 * and routing `EventApi.fire` straight to it — so the real
 * `ForumsLogic.record` dual-write drives the observer end-to-end without a
 * live WebSocket / Avatar. `MqlSubscriptionRegistry` is never imported
 * (its no-regression constraint is trivially met).
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ForumsApi } from '../../api/forums';
import Interactive from '../idea/Interactive';
import ForumSubscriptionRegistry from '../idea/registry/ForumSubscriptionRegistry';
import { Idea } from '../../lib/stuff/Idea';
import { SensorMixin } from '../../lib/message/Sensor';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../lib/security/__tests__/test-setup';
import { Collections } from '../../../backend/PersistenceManager';
import { StuffApi } from '../../api/stuff';
import { EventApi } from '../../api/event';
import { installForumKit, type ForumKit } from '../../lib/forum/__tests__/forum-kit';

import { MixinApi } from '../../api/mixin';
import { ForumEventFired } from '../../lib/forum/ForumEvent';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { ForumSubjectRecord } from '@saxonberg/types';
import {
  SubjectSubscriberMixin,
  type SubjectSubscriber,
} from '../../lib/forum/SubjectSubscriber';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import { TestHarnessApi } from '../../api/test-harness';
import { AppApi } from '../../api/app';
import { AccessApi } from '../../api/access';
import { ChatApi } from '../../api/chat';
import { PlayerApi } from '../../api/player';
import { SubscriptionApi } from '../../api/subscription';
import { Events } from '../../lib/events';
import type { ForumChannelMemberRecord } from '@saxonberg/types';

let kit: ForumKit;
let busHandler: ((payload: unknown) => void) | null;
/** Every bus handler the registry installed, by event kind (the presence taps too — forums W8). */
let handlers: Map<string, (payload: unknown) => void>;
let envelopes: Array<{ type: string; [k: string]: unknown }>;
let rowsAtFire: number[];

const col = (name: string): Map<string, Record<string, unknown>> => kit.col(name);

class Actor extends SubjectSubscriberMixin(SensorMixin(Idea)) {
  // Envelope capture: delivery is `viewer.onEnvelope(tpl)` since the
  // OO sweep, so the viewer is the capture seam.
  override handleEnvelope(tpl: unknown): void {
    envelopes.push(tpl as { type: string });
  }
}
function makeActor(): Stuff & SubjectSubscriber {
  return makeStuff(() => new Actor()) as unknown as Stuff & SubjectSubscriber;
}

/**
 * A real session whose holder is a Sensor viewer, its envelopes captured
 * (the protocol delivers per SESSION — navigation-server D1).
 */
function fakeInteractive(holder: Stuff = makeStuff(() => new Actor())): Interactive {
  const session = makeStuff(
    () => new Interactive(`sock-${++sessionCounter}`, 'sess', { _id: 'u' } as never),
  ) as unknown as Interactive;
  vi.spyOn(session, 'getHolder').mockReturnValue(holder as never);
  vi.spyOn(session, 'sendEnvelope').mockImplementation((tpl: unknown) => {
    envelopes.push(tpl as { type: string });
  });
  return session;
}
let sessionCounter = 0;

/**
 * A fake Interactive whose holder exposes a contacts circle (the avatar
 * playerIds), for the per-viewer `inCircle` highlight. `MixinApi.isContacts`
 * must be mocked true alongside this.
 */
function interactiveWithCircle(playerIds: string[]): Interactive {
  const holder = {
    allContacts: () =>
      playerIds.map((id) => ({ kind: 'avatar', playerId: id, label: 'friends' })),
  };
  return fakeInteractive(holder as unknown as Stuff);
}

beforeEach(() => {
  StuffApi.clearAll();
  kit = installForumKit();
  busHandler = null;
  handlers = new Map();
  envelopes = [];
  rowsAtFire = [];

  vi.spyOn(MixinApi, 'isSensor').mockReturnValue(true as never);
  // Bodies render per reader (forums D4); the render budget reads its
  // operator limits, which fall back to the defaults.
  vi.spyOn(AppApi, 'setting').mockReturnValue('');
  // Capture the registry's single EventApi.on handler...
  vi.spyOn(EventApi, 'on').mockImplementation(((kind: string, handler: unknown) => {
    handlers.set(kind, handler as (payload: unknown) => void);
    if (kind === ForumEventFired.KIND) busHandler = handler as (payload: unknown) => void;
    return { unsubscribe: vi.fn() } as never;
  }) as never);
  // ...and route ForumEventFired straight to it (the simulated bus).
  vi.spyOn(EventApi, 'fire').mockImplementation((event: unknown) => {
    const e = event as { kind?: string; payload?: unknown };
    if (e.kind === ForumEventFired.KIND) {
      rowsAtFire.push(col(Collections.ForumEvents).size);
      busHandler?.(e.payload);
    }
  });

  makeStuffAtPath(
    () => new ForumSubscriptionRegistry(),
    '/platform/idea/registry/ForumSubscriptionRegistry'
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** Flush the setImmediate-batched dirty drain + its async reresolve. */
async function flush(): Promise<void> {
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
}

describe('ForumSubscriptionRegistry', () => {
  it('delivers an initial snapshot then a live delta on a vote', async () => {
    const creator = makeActor();
    const board = await kit.board('/test/gossip');
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'Best soup?', 'body'));

    const interactive = fakeInteractive();
    await interactive.subscribe('b1', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'board', id: board.subject.getPath() },
      });

    const snapshot = envelopes.find((e) => e.type === 'subscription-result');
    expect(snapshot).toBeDefined();
    const records = (snapshot as unknown as { snapshot: { records: Array<{ id: string; score: number }> } })
      .snapshot.records;
    expect(records).toHaveLength(1);
    expect(records[0]!.id).toBe(thread._id);
    expect(records[0]!.score).toBe(1); // author auto-upvote.

    envelopes.length = 0;
    // A vote fires ForumEventFired (persist-then-fire) → drives a delta.
    const voter = makeActor();
    await TestHarnessApi.actAs(voter, () => voter.castVote(thread, 'up'));
    await flush();

    const delta = envelopes.find((e) => e.type === 'subscription-delta');
    expect(delta).toBeDefined();
    const changes = (delta as unknown as {
      changes: Array<{ op: string; key: string; fields?: { score: number } }>;
    }).changes;
    expect(changes).toHaveLength(1);
    expect(changes[0]!.op).toBe('replace');
    expect(changes[0]!.key).toBe(thread._id);
    expect(changes[0]!.fields!.score).toBe(2); // author + voter.

    // Persist-then-fire: every fire saw its durable row already in the log.
    expect(rowsAtFire.every((n) => n >= 1)).toBe(true);
  });

  it('a new thread surfaces as an add delta on a board subscription', async () => {
    const creator = makeActor();
    const board = await kit.board('/test/gossip');
    const interactive = fakeInteractive();
    await interactive.subscribe('b1', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'board', id: board.subject.getPath() },
      });
    envelopes.length = 0;

    const t = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'New', 'body'));
    await flush();

    const delta = envelopes.find((e) => e.type === 'subscription-delta');
    const changes = (delta as unknown as { changes: Array<{ op: string; key: string }> }).changes;
    expect(changes.some((c) => c.op === 'add' && c.key === t._id)).toBe(true);
  });

  it('stops delivering deltas after unsubscribe', async () => {
    const creator = makeActor();
    const board = await kit.board('/test/gossip');
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'T', 'body'));
    const interactive = fakeInteractive();
    await interactive.subscribe('b1', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'board', id: board.subject.getPath() },
      });
    interactive.cancelSubscription('b1');
    envelopes.length = 0;

    const voter = makeActor();
    await TestHarnessApi.actAs(voter, () => voter.castVote(thread, 'up'));
    await flush();
    expect(envelopes.find((e) => e.type === 'subscription-delta')).toBeUndefined();
  });
});

describe('ForumSubscriptionRegistry — argument organizer', () => {
  interface ArgRecord {
    id: string;
    organizer?: string;
    displayScore: number | null;
    openObjection?: boolean;
    inCircle?: boolean;
  }

  async function makeArgumentBoard(creator: Stuff & SubjectSubscriber) {
    const board = await kit.board('/test/rcv', 'ordered');
    const spine = await TestHarnessApi.actAs(creator, () => creator.postThread(
      board,
      'RCV',
      'Adopt ranked-choice voting.'
    ));
    return { board, spine };
  }

  it('projects the lens and clears an open-objection badge live when answered', async () => {
    const creator = makeActor();
    const { board, spine } = await makeArgumentBoard(creator);
    const con = await TestHarnessApi.actAs(creator, () => creator.attachClaim(
      spine,
      'objects-to',
      'Harder to count.'
    ));

    const interactive = fakeInteractive();
    await interactive.subscribe('a1', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'board', id: board.subject.getPath() },
      });

    const snapshot = envelopes.find((e) => e.type === 'subscription-result');
    const records = (snapshot as unknown as { snapshot: { records: ArgRecord[] } }).snapshot.records;
    const conRec = records.find((r) => r.id === con._id)!;
    // Argument projection: organizer stamped, reputation-blind (no score),
    // and the childless objection is flagged open.
    expect(conRec.organizer).toBe('ordered');
    expect(conRec.displayScore).toBeNull();
    expect(conRec.openObjection).toBe(true);

    envelopes.length = 0;
    // Answer the objection — attach any child. The badge must clear live.
    const answer = await TestHarnessApi.actAs(creator, () => creator.attachClaim(
      con,
      'objects-to',
      'Software counts fine.'
    ));
    await flush();

    const delta = envelopes.find((e) => e.type === 'subscription-delta');
    const changes = (delta as unknown as {
      changes: Array<{ op: string; key: string; fields?: ArgRecord }>;
    }).changes;
    // The con flips to answered (replace, openObjection false); the new
    // claim arrives (add).
    const conChange = changes.find((c) => c.key === con._id);
    expect(conChange?.op).toBe('replace');
    expect(conChange?.fields?.openObjection).toBe(false);
    expect(changes.some((c) => c.op === 'add' && c.key === answer._id)).toBe(true);
  });

  it('two viewers with different circles see different highlights over one structure', async () => {
    const creator = makeActor();
    const { board, spine } = await makeArgumentBoard(creator);
    const claim = await TestHarnessApi.actAs(creator, () => creator.attachClaim(
      spine,
      'supports',
      'Reduces spoilers.'
    ));
    const claimAuthor = claim.getAuthor(); // = creator.stuffId in this harness.

    // The circle highlight reads the holder's contacts.
    vi.spyOn(MixinApi, 'isContacts').mockReturnValue(true as never);

    // Viewer A has the claim's author in their circle; viewer B does not.
    const viewerA = interactiveWithCircle([claimAuthor]);
    const viewerB = interactiveWithCircle([]);

    await viewerA.subscribe('va', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'board', id: board.subject.getPath() },
      });
    await viewerB.subscribe('vb', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'board', id: board.subject.getPath() },
      });

    const snapshots = envelopes.filter(
      (e) => e.type === 'subscription-result'
    ) as unknown as Array<{ subscriptionId: string; snapshot: { records: ArgRecord[] } }>;
    const recA = snapshots.find((s) => s.subscriptionId === 'va')!.snapshot.records;
    const recB = snapshots.find((s) => s.subscriptionId === 'vb')!.snapshot.records;

    const claimA = recA.find((r) => r.id === claim._id)!;
    const claimB = recB.find((r) => r.id === claim._id)!;

    // Identical structure (same ids/order), different per-viewer highlight.
    expect(recA.map((r) => r.id)).toEqual(recB.map((r) => r.id));
    expect(claimA.inCircle).toBe(true);
    expect(claimB.inCircle).toBe(false);
  });
  /* ─── bodies render per reader (forums W1, D4/D5) ─── */

  it('⭐ a post renders as written, and a reader below a spoiler’s ceiling never receives it', async () => {
    const creator = makeActor();
    const board = await kit.board('/test/gossip');
    const source = [
      '# The plan',
      '',
      '- first',
      '  - nested',
      '- second',
      '',
      '| a | b |',
      '| --- | --- |',
      '| 1 | 2 |',
      '',
      '<spoiler level="2">the boss is a mimic</spoiler>',
    ].join('\n');
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'Plan', source));
    // Stored stamped, with the source beside it.
    expect(thread.getSource()).toBe(source);
    expect(thread.getThread()).toBe(thread._id);
    expect(thread.getBody()).toContain('<spoiler level="2">the boss is a mimic</spoiler>');

    // A reader at ceiling 0 (no pen, not the author).
    const reader = fakeInteractive();
    await reader.subscribe('r', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'board', id: '/test/gossip' } });
    // The board's holder: the pen at the subject's path reads at 2.
    const holder = makeActor();
    // The renderer's ceiling asks the title check; the source asks it AS the viewer.
    vi.spyOn(AccessApi, 'canAtPath').mockImplementation((async (who: unknown) => who === holder) as never);
    vi.spyOn(AccessApi, 'mayWriteAllAs').mockImplementation(
      (async (who: unknown, paths: readonly string[]) => new Set(who === holder ? paths : [])) as never,
    );
    const held = fakeInteractive(holder);
    await held.subscribe('h', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'board', id: '/test/gossip' } });

    type BodyRecord = { id: string; body: string; source?: string };
    const recordsOf = (id: string): BodyRecord[] =>
      (envelopes.find((e) => e.type === 'subscription-result' && e.subscriptionId === id) as unknown as {
        snapshot: { records: BodyRecord[] };
      }).snapshot.records;
    const forReader = recordsOf('r').find((r) => r.id === thread._id)!;
    const forHolder = recordsOf('h').find((r) => r.id === thread._id)!;

    // Renders as before: heading, the nested list, the table.
    for (const body of [forReader.body, forHolder.body]) {
      expect(body).toContain('<h1');
      expect(body).toContain('The plan');
      expect(body.match(/<list/g)?.length).toBe(2);
      expect(body).toContain('<table>');
    }
    // ⚠ Deleted for the reader below the ceiling — absent from the payload.
    expect(forReader.body).not.toContain('mimic');
    expect(JSON.stringify(envelopes.filter((e) => e.subscriptionId === 'r'))).not.toContain('mimic');
    // Kept and folded for the holder.
    expect(forHolder.body).toContain('<spoiler level="2">the boss is a mimic</spoiler>');

    // ⚠ `source` reaches only the author and the holder.
    expect(forReader.source).toBeUndefined();
    expect(forHolder.source).toBe(source);
    const authored = fakeInteractive(creator);
    await authored.subscribe('a', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'board', id: '/test/gossip' } });
    expect(recordsOf('a').find((r) => r.id === thread._id)!.source).toBe(source);
  });

  /* ─── the subject rail (`kind: 'subjects'`) ─── */

  it('projects a subject by its path with its lit surfaces, not a flat board list', async () => {
    kit.subject('/test/gossip', ['open-forum']);

    const interactive = fakeInteractive();
    await interactive.subscribe('s1', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'subjects', id: '' },
      });

    const snapshot = envelopes.find(
      (e) => e.type === 'subscription-result',
    );
    const records = (
      snapshot as unknown as { snapshot: { records: ForumSubjectRecord[] } }
    ).snapshot.records;
    expect(records).toHaveLength(1);
    const gossip = records[0]!;
    // ⭐ The rail's unit is the SUBJECT, named by its path: one record
    // carrying the surfaces it lights and who reads it.
    expect(gossip.id).toBe('/test/gossip');
    expect(gossip.path).toBe('/test/gossip');
    expect(gossip.title).toBe('gossip');
    expect(gossip.surfaces).toEqual(['open-forum']);
    expect(gossip.audience.kind).toBe('public');
    expect(gossip.parent).toBeNull();
    expect(gossip.closed).toBeNull();
    expect(gossip.openObjections).toBe(0);
  });

  it('a promoted child names its parent subject; a closed one carries its pointer', async () => {
    kit.subject('/test/gossip', ['open-forum']);
    kit.subject('/test/gossip/soup', [], { closed: { continuesAt: '/test/kitchen' } });

    const interactive = fakeInteractive();
    await interactive.subscribe('s1b', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'subjects', id: '' },
      });
    const records = (
      envelopes.find((e) => e.type === 'subscription-result') as unknown as {
        snapshot: { records: ForumSubjectRecord[] };
      }
    ).snapshot.records;
    const soup = records.find((r) => r.path === '/test/gossip/soup')!;
    expect(soup.parent).toBe('/test/gossip');
    expect(soup.closed).toEqual({ continuesAt: '/test/kitchen' });
  });

  it('counts open objections from the same read the rows use', async () => {
    const creator = makeActor();
    const board = await kit.board('/test/measure', 'ordered');
    const thesis = await TestHarnessApi.actAs(creator, () => creator.postThread(
      board,
      'Shorten it',
      'four days is enough',
    ));
    const objector = makeActor();
    await TestHarnessApi.actAs(objector, () => objector.attachClaim(thesis, 'objects-to', 'the six quiet days are not idle'));
    // ⭐ A second objection, then answered: open again closed by the write that answers it.
    const second = await TestHarnessApi.actAs(objector, () => objector.attachClaim(thesis, 'objects-to', 'nobody asked the weavers'));
    await TestHarnessApi.actAs(creator, () => creator.attachClaim(second, 'responds-to', 'they were asked at the guild'));
    // The root keeps the count; the rail reads no argument (P36).
    expect(kit.col('forum_entries').get(thesis._id!)?.openObjections).toBe(1);
    const rows = await ForumsApi.readArgumentLens(board);
    expect(rows.filter((n) => n.openObjection)).toHaveLength(1);

    const interactive = fakeInteractive();
    await interactive.subscribe('s2', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'subjects', id: '' },
      });

    const snapshot = envelopes.find(
      (e) => e.type === 'subscription-result',
    );
    const records = (
      snapshot as unknown as { snapshot: { records: ForumSubjectRecord[] } }
    ).snapshot.records;
    const measure = records.find((r) => r.path === '/test/measure')!;
    expect(measure.surfaces).toContain('ordered-forum');
    // An `objects-to` with nothing answering it. The badge is the roots'
    // kept counts, counted by the rule the rows flag, so they cannot disagree.
    expect(measure.openObjections).toBe(1);
  });

  it('wakes on a forum event, like the board index does', async () => {
    const creator = makeActor();
    kit.subject('/test/gossip', ['open-forum']);

    const interactive = fakeInteractive();
    await interactive.subscribe('s3', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'subjects', id: '' },
      });
    envelopes.length = 0;

    // A second subject lights its board; the rail is a whole-set watcher,
    // so the board-created event re-resolves it.
    kit.subject('/test/trade', []);
    await TestHarnessApi.actAs(creator, () => ForumsApi.lightBoard(creator, '/test/trade', 'open'));
    await flush();

    const delta = envelopes.find((e) => e.type === 'subscription-delta');
    expect(delta).toBeDefined();
    const changes = (
      delta as unknown as { changes: Array<{ op: string; key: string }> }
    ).changes;
    expect(changes.some((c) => c.op === 'add' && c.key === '/test/trade')).toBe(true);
  });

  it('shows a viewer only the subjects their readers admit (D22)', async () => {
    const owner = makeActor();
    kit.subject('/test/public', ['open-forum']);
    kit.subject('/test/private', ['open-forum']);
    kit.makePrivate('/test/private', owner);

    const stranger = fakeInteractive();
    await stranger.subscribe('s4', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'subjects', id: '' },
      });
    const titles = (
      envelopes.find((e) => e.type === 'subscription-result') as unknown as {
        snapshot: { records: ForumSubjectRecord[] };
      }
    ).snapshot.records.map((r) => r.path);
    expect(titles).toContain('/test/public');
    expect(titles).not.toContain('/test/private');

    // The holder reads it; and a stranger's board scope on it is refused.
    envelopes.length = 0;
    const mine = fakeInteractive(owner);
    await mine.subscribe('s5', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'subjects', id: '' },
      });
    const minePaths = (
      envelopes.find((e) => e.type === 'subscription-result') as unknown as {
        snapshot: { records: ForumSubjectRecord[] };
      }
    ).snapshot.records.map((r) => r.path);
    expect(minePaths).toContain('/test/private');

    envelopes.length = 0;
    await stranger.subscribe('s6', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'board', id: '/test/private' },
      });
    expect(envelopes.find((e) => e.type === 'subscription-result')).toBeUndefined();
  });

  it('a board scope named by its leaf canonicalizes to the path', async () => {
    kit.subject('/test/gossip', ['open-forum']);
    const interactive = fakeInteractive();
    await interactive.subscribe('b9', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'board', id: 'gossip' },
      });
    const result = envelopes.find((e) => e.type === 'subscription-result') as unknown as {
      snapshot: { scope: { id: string; organizer?: string } };
    };
    expect(result.snapshot.scope).toEqual({ kind: 'board', id: '/test/gossip', organizer: 'open' });
  });
});

describe('ForumSubscriptionRegistry — Post mode (forums W7)', () => {
  /** The records of the last result or delta-applied view of one subscription. */
  function snapshotOf<T>(id: string): T[] {
    const env = envelopes.filter((e) => e.type === 'subscription-result' && e.subscriptionId === id).pop();
    return (env as unknown as { snapshot: { records: T[] } }).snapshot.records;
  }
  function lastFields(id: string, key: string): Record<string, unknown> | undefined {
    for (const env of [...envelopes].reverse()) {
      if (env.type !== 'subscription-delta' || env.subscriptionId !== id) continue;
      const hit = (env as unknown as { changes: Array<{ key: string; fields?: Record<string, unknown> }> }).changes.find(
        (c) => c.key === key,
      );
      if (hit?.fields) return hit.fields;
    }
    return undefined;
  }

  it('a subject carries whether the reader CHOSE to follow it, whether they hold it, and its flairs', async () => {
    kit.subject('/test/gossip', ['open-forum'], { flairs: ['proposal', 'news'] });
    kit.subject('/test/other', ['open-forum']);
    kit.subject('/test/left', ['open-forum']);
    // The list asks the pen for every subject in one pass (W12c).
    vi.spyOn(AccessApi, 'mayWriteAllAs').mockImplementation(
      async (_who, paths) => new Set(paths.filter((p) => p === '/test/gossip')),
    );
    const reader = makeActor();
    reader.setSubjectSubscription('/test/gossip', { followed: true, mutedSurfaces: [] });
    reader.setSubjectSubscription('/test/left', { followed: false, mutedSurfaces: [] });
    const interactive = fakeInteractive(reader);
    await interactive.subscribe('s1', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'subjects', id: '' } });
    const records = snapshotOf<ForumSubjectRecord>('s1');
    const gossip = records.find((r) => r.path === '/test/gossip')!;
    const other = records.find((r) => r.path === '/test/other')!;
    expect(gossip).toMatchObject({ followed: true, held: true, flairs: ['proposal', 'news'] });
    // Never chosen: absent (heard by default — Chat's — but not on Home; owner, after W7).
    expect(other.followed).toBeUndefined();
    expect(records.find((r) => r.path === '/test/left')!.followed).toBe(false);
    expect(other.held).toBeUndefined();
    expect(other.flairs).toBeUndefined();
  });

  it('⭐ a follow re-reads the follower’s own subject list — the Follow button and Home move at once', async () => {
    kit.subject('/test/gossip', ['open-forum']);
    const reader = makeActor();
    const interactive = fakeInteractive(reader);
    await interactive.subscribe('s1', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'subjects', id: '' } });
    expect(snapshotOf<ForumSubjectRecord>('s1').find((r) => r.path === '/test/gossip')!.followed).toBeUndefined();
    await TestHarnessApi.actAs(reader, () => reader.followSubject('/test/gossip', true));
    await flush();
    expect(lastFields('s1', '/test/gossip')).toMatchObject({ followed: true });
  });

  it('⭐ a thread on screen is read (D11): its row counts only the replies after, and reading clears it', async () => {
    const author = makeActor();
    const board = await kit.board('/test/gossip');
    const thread = await TestHarnessApi.actAs(author, () => author.postThread(board, 'Weekly?', 'body'));
    await TestHarnessApi.actAs(author, () => author.replyToEntry(thread, 'first'));
    const reader = makeStuff(() => new Actor()) as unknown as Stuff & SubjectSubscriber;
    const interactive = fakeInteractive(reader);
    await interactive.subscribe('b1', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'board', id: '/test/gossip' } });
    // Never opened: the row says how many comments, and nothing about new.
    const before = snapshotOf<{ id: string; commentCount?: number; newCount?: number }>('b1')[0]!;
    expect(before).toMatchObject({ commentCount: 1 });
    expect(before.newCount).toBeUndefined();

    await interactive.subscribe('t1', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'thread', id: thread._id! } });
    await flush();
    expect(lastFields('b1', thread._id!)).toMatchObject({ commentCount: 1, newCount: 0 });
    interactive.cancelSubscription('t1');

    // Off screen, a reply lands: one new.
    await new Promise((r) => setTimeout(r, 2));
    await TestHarnessApi.actAs(author, () => author.replyToEntry(thread, 'second'));
    await flush();
    expect(lastFields('b1', thread._id!)).toMatchObject({ commentCount: 2, newCount: 1 });

    // Opened again: read.
    await interactive.subscribe('t2', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'thread', id: thread._id! } });
    await flush();
    expect(lastFields('b1', thread._id!)).toMatchObject({ commentCount: 2, newCount: 0 });
  });

  it('a row’s snippet is the first line as read — a heading’s words, never its markdown', async () => {
    const author = makeActor();
    const board = await kit.board('/test/gossip');
    await TestHarnessApi.actAs(author, () => author.postThread(board, 'Weekly?', '## Weekly **sittings**\n\nUnder the act'));
    const interactive = fakeInteractive(makeStuff(() => new Actor()));
    await interactive.subscribe('b1', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'board', id: '/test/gossip' } });
    expect(snapshotOf<{ snippet?: string }>('b1')[0]!.snippet).toBe('Weekly sittings');
  });

  it('a thread scope named by one of its posts is that post’s thread, from the root', async () => {
    const author = makeActor();
    const board = await kit.board('/test/gossip');
    const thread = await TestHarnessApi.actAs(author, () => author.postThread(board, 'Weekly?', 'body'));
    const reply = await TestHarnessApi.actAs(author, () => author.replyToEntry(thread, 'first'));
    const interactive = fakeInteractive(makeStuff(() => new Actor()));
    await interactive.subscribe('t1', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'thread', id: reply._id! } });
    const ids = snapshotOf<{ id: string; parent: string | null }>('t1');
    expect(ids.find((r) => r.parent === null)?.id).toBe(thread._id);
    expect(ids.map((r) => r.id)).toContain(reply._id);
  });

  it('a paused thread is not read by what arrives while it is off screen', async () => {
    const author = makeActor();
    const board = await kit.board('/test/gossip');
    const thread = await TestHarnessApi.actAs(author, () => author.postThread(board, 'Weekly?', 'body'));
    const reader = makeStuff(() => new Actor()) as unknown as Stuff & SubjectSubscriber;
    const interactive = fakeInteractive(reader);
    await interactive.subscribe('t1', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'thread', id: thread._id! } });
    interactive.pauseSubscription('t1');
    await new Promise((r) => setTimeout(r, 2));
    await TestHarnessApi.actAs(author, () => author.replyToEntry(thread, 'while away'));
    await flush();
    await interactive.subscribe('b1', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'board', id: '/test/gossip' } });
    expect(snapshotOf<{ newCount?: number }>('b1')[0]).toMatchObject({ commentCount: 1, newCount: 1 });
  });
});

describe('ForumSubscriptionRegistry — Chat mode (forums W8)', () => {
  function snapshotOf<T>(id: string): T[] | undefined {
    const env = envelopes.filter((e) => e.type === 'subscription-result' && e.subscriptionId === id).pop();
    return (env as unknown as { snapshot?: { records: T[] } } | undefined)?.snapshot?.records;
  }
  function deltasFor(id: string): Array<{ op: string; key: string; fields?: Record<string, unknown> }> {
    return envelopes
      .filter((e) => e.type === 'subscription-delta' && e.subscriptionId === id)
      .flatMap((e) => (e as unknown as { changes: Array<{ op: string; key: string; fields?: Record<string, unknown> }> }).changes);
  }
  /** A loaded member as the catalogue answers one: an identity, a name, connected or not. */
  function member(playerId: string, name: string, connected: { now: boolean }): Stuff {
    return {
      getIdentityPath: () => `/platform/agent/Avatar/${playerId}`,
      getPresentation: () => name,
      getNameInFull: () => name,
      isConnected: () => connected.now,
    } as unknown as Stuff;
  }
  let members: Map<string, Stuff[]>;
  beforeEach(() => {
    members = new Map();
    vi.spyOn(ChatApi, 'catalogue').mockResolvedValue({
      membersFor: async (channel: { getPath(): string }) => members.get(channel.getPath()) ?? [],
    } as never);
  });

  it('a channel scope lists its members, present first, by the `chat who` name', async () => {
    kit.subject('/test/floor', ['open-chat']);
    members.set('/test/floor', [member('p-dev', 'dev', { now: false }), member('p-remy', 'Remy', { now: true })]);
    const interactive = fakeInteractive();
    await interactive.subscribe('c1', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'channel', id: '/test/floor' } });
    expect(snapshotOf<ForumChannelMemberRecord>('c1')).toEqual([
      { id: '/platform/agent/Avatar/p-remy', name: 'Remy', present: true },
      { id: '/platform/agent/Avatar/p-dev', name: 'dev', present: false },
    ]);
  });

  it('⭐ a private channel reaches no one who may not read it; a subject with no chat is no channel', async () => {
    const reader = makeActor();
    kit.subject('/test/back-room', ['open-chat']);
    kit.makePrivate('/test/back-room', reader);
    kit.subject('/test/board', ['open-forum']);
    members.set('/test/back-room', [member('p-remy', 'Remy', { now: true })]);
    const outsider = fakeInteractive();
    await outsider.subscribe('c1', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'channel', id: '/test/back-room' } });
    await outsider.subscribe('c2', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'channel', id: '/test/board' } });
    expect(snapshotOf('c1')).toBeUndefined();
    expect(snapshotOf('c2')).toBeUndefined();
    expect(envelopes.filter((e) => e.type === 'subscription-error')).toHaveLength(2);
    const inside = fakeInteractive(reader);
    await inside.subscribe('c3', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'channel', id: '/test/back-room' } });
    expect(snapshotOf<ForumChannelMemberRecord>('c3')).toHaveLength(1);
  });

  it('⭐ a channel on screen is read (D11): the subject list carries chatReadAt, moved when it closes', async () => {
    kit.subject('/test/floor', ['open-chat']);
    const reader = makeActor();
    const interactive = fakeInteractive(reader);
    await interactive.subscribe('s1', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'subjects', id: '' } });
    expect(snapshotOf<ForumSubjectRecord>('s1')![0]!.chatReadAt).toBeUndefined();
    const before = Date.now();
    await interactive.subscribe('c1', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'channel', id: '/test/floor' } });
    await flush();
    const opened = deltasFor('s1').find((c) => c.key === '/test/floor')?.fields?.chatReadAt as number;
    expect(opened).toBeGreaterThanOrEqual(before);
    await new Promise((r) => setTimeout(r, 2));
    interactive.cancelSubscription('c1');
    await flush();
    const closed = deltasFor('s1').filter((c) => c.key === '/test/floor').pop()?.fields?.chatReadAt as number;
    expect(closed).toBeGreaterThan(opened);
  });

  it('⭐ presence moves only the channels a person is in (P17); a join or leave pokes only its channel', async () => {
    kit.subject('/test/floor', ['open-chat']);
    kit.subject('/test/capital', ['open-chat']);
    const remy = { now: true };
    members.set('/test/floor', [member('p-remy', 'Remy', remy)]);
    members.set('/test/capital', [member('p-wren', 'Wren', { now: true })]);
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(undefined);
    const interactive = fakeInteractive();
    await interactive.subscribe('floor', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'channel', id: '/test/floor' } });
    await interactive.subscribe('capital', SUBSCRIPTION_SOURCES.forum, { scope: { kind: 'channel', id: '/test/capital' } });
    const reread = vi.spyOn(ChatApi, 'catalogue');
    reread.mockClear();

    remy.now = false;
    handlers.get(Events.PlayerDisconnected)!({ playerId: 'p-remy' });
    await flush();
    expect(deltasFor('floor')).toEqual([
      { op: 'replace', key: '/platform/agent/Avatar/p-remy', fields: { id: '/platform/agent/Avatar/p-remy', name: 'Remy', present: false } },
    ]);
    // Only the floor was re-read: Remy is in no other channel's list.
    expect(reread).toHaveBeenCalledTimes(1);
    expect(deltasFor('capital')).toEqual([]);

    members.set('/test/capital', [...members.get('/test/capital')!, member('p-ava', 'Ava', { now: true })]);
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.forum, null, { channel: '/test/capital' });
    await flush();
    expect(deltasFor('capital').map((c) => `${c.op} ${c.key}`)).toEqual(['add /platform/agent/Avatar/p-ava']);
    expect(deltasFor('floor')).toHaveLength(1);
  });
});

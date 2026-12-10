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
import { spySaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ForumsApi } from '../../api/forums';
import Interactive from '../idea/Interactive';
import ForumSubscriptionRegistry from '../idea/registry/ForumSubscriptionRegistry';
import SubjectCatalogue from '../idea/catalogue/SubjectCatalogue';
import { Idea } from '../../lib/stuff/Idea';
import { SensorMixin } from '../../lib/message/Sensor';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../lib/security/__tests__/test-setup';
import { PersistenceManager, Collections } from '../../../backend/PersistenceManager';
import { StuffApi } from '../../api/stuff';
import { PlayerApi } from '../../api/player';
import { EventApi } from '../../api/event';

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

let store: Map<string, Map<string, Record<string, unknown>>>;
let idCounter = 0;
let busHandler: ((payload: unknown) => void) | null;
let envelopes: Array<{ type: string; [k: string]: unknown }>;
let rowsAtFire: number[];

function col(name: string): Map<string, Record<string, unknown>> {
  let c = store.get(name);
  if (!c) {
    c = new Map();
    store.set(name, c);
  }
  return c;
}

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
  store = new Map();
  idCounter = 0;
  busHandler = null;
  envelopes = [];
  rowsAtFire = [];

  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'save').mockImplementation(
    async (c: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
      col(c).set(id, { ...doc, _id: id });
      return id;
    }
  );
  spySaveMany(pm);
  vi.spyOn(pm, 'find').mockImplementation(
    async (c: string, query: Record<string, unknown>) =>
      [...col(c).values()].filter((d) =>
        Object.entries(query).every(([k, v]) => d[k] === v)
      ) as never
  );
  vi.spyOn(pm, 'findById').mockImplementation(
    async (c: string, id: string) => (col(c).get(id) ?? null) as never
  );
  vi.spyOn(pm, 'delete').mockImplementation(async (c: string, id: string) => {
    col(c).delete(id);
  });

  vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(false as never);
  vi.spyOn(MixinApi, 'isSensor').mockReturnValue(true as never);
  // Capture the registry's single EventApi.on handler...
  vi.spyOn(EventApi, 'on').mockImplementation(((_kind: string, handler: unknown) => {
    busHandler = handler as (payload: unknown) => void;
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

  makeStuffAtPath(() => new SubjectCatalogue(), '/platform/idea/catalogue/SubjectCatalogue');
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
    const { board } = await ForumsApi.makeForum(creator, 'Gossip', { open: true });
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'Best soup?', 'body'));

    const interactive = fakeInteractive();
    await interactive.subscribe('b1', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'board', id: board._id! },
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
    const { board } = await ForumsApi.makeForum(creator, 'Gossip', { open: true });
    const interactive = fakeInteractive();
    await interactive.subscribe('b1', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'board', id: board._id! },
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
    const { board } = await ForumsApi.makeForum(creator, 'Gossip', { open: true });
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'T', 'body'));
    const interactive = fakeInteractive();
    await interactive.subscribe('b1', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'board', id: board._id! },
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
    const { board } = await ForumsApi.makeForum(creator, 'RCV', {
      open: true,
      organizer: 'ordered',
    });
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
        scope: { kind: 'board', id: board._id! },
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
        scope: { kind: 'board', id: board._id! },
      });
    await viewerB.subscribe('vb', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'board', id: board._id! },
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
  /* ─── the subject rail (`kind: 'subjects'`) ─── */

  it('projects a subject with its lit surfaces, not a flat board list', async () => {
    const creator = makeActor();
    await ForumsApi.makeForum(creator, 'Gossip', { open: true });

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
    expect(gossip.title).toBe('Gossip');
    // ⭐ The rail's unit is the SUBJECT: one record carrying the surfaces
    // it lights. A board-index projection could only ever say "one
    // board", which cannot express a subject that lights two.
    expect(gossip.surfaces).toEqual(['open-forum']);
    expect(gossip.grain).toBe('venue');
    expect(gossip.handle).toBe('Gossip');
    expect(gossip.audience.kind).toBe('open');
    expect(gossip.openObjections).toBe(0);
  });

  it('counts open objections from the same read the rows use', async () => {
    const creator = makeActor();
    const { board } = await ForumsApi.makeForum(creator, 'Measure', {
      open: true,
      organizer: 'ordered',
    });
    const thesis = await TestHarnessApi.actAs(creator, () => creator.postThread(
      board,
      'Shorten it',
      'four days is enough',
    ));
    const objector = makeActor();
    await TestHarnessApi.actAs(objector, () => objector.attachClaim(thesis, 'objects-to', 'the six quiet days are not idle'));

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
    const measure = records.find((r) => r.title === 'Measure')!;
    expect(measure.surfaces).toContain('ordered-forum');
    // An `objects-to` with nothing answering it. The badge and the rows
    // read ONE `readArgumentLens`, so they cannot disagree.
    expect(measure.openObjections).toBe(1);
  });

  it('wakes on a forum event, like the board index does', async () => {
    const creator = makeActor();
    await ForumsApi.makeForum(creator, 'Gossip', { open: true });

    const interactive = fakeInteractive();
    await interactive.subscribe('s3', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'subjects', id: '' },
      });
    envelopes.length = 0;

    // A second subject appears; the rail is a whole-set watcher, so any
    // forum event re-resolves it.
    await ForumsApi.makeForum(creator, 'Trade', { open: true });
    await flush();

    const delta = envelopes.find((e) => e.type === 'subscription-delta');
    expect(delta).toBeDefined();
    const changes = (
      delta as unknown as { changes: Array<{ op: string }> }
    ).changes;
    expect(changes.some((c) => c.op === 'add')).toBe(true);
  });

  it('shows a viewer only the subjects their audience membership reaches', async () => {
    const creator = makeActor();
    await ForumsApi.makeForum(creator, 'Public', { open: true });
    await ForumsApi.makeForum(creator, 'Private', {
      groupRef: 'guild:smiths',
    });

    const interactive = fakeInteractive();
    await interactive.subscribe('s4', SUBSCRIPTION_SOURCES.forum, {
        scope: { kind: 'subjects', id: '' },
      });

    const snapshot = envelopes.find(
      (e) => e.type === 'subscription-result',
    );
    const titles = (
      snapshot as unknown as { snapshot: { records: ForumSubjectRecord[] } }
    ).snapshot.records.map((r) => r.title);
    expect(titles).toContain('Public');
    // The viewer is in no guild, so the bound subject is not theirs to see.
    expect(titles).not.toContain('Private');
  });
});

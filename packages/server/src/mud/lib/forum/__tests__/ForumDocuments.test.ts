/**
 * Entry persistence — a plain `Document` in `forum_entries`, keyed by its
 * subject's PATH and its board's organizer (the floor build, D21; the
 * `Board` record retired into the subject document). Covers field
 * round-trip + the Thread(root)/Post(child) reply-tree shape (`parent:
 * null` = thread; `parent: <id>` = post), and a promoted thread's
 * `promotedTo`.
 *
 * Mongo is faked in-memory.
 */

import "../../../../test-bootstrap";
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Entry from '../Entry';
import { PersistenceManager } from '../../../../backend/PersistenceManager';

let store: Map<string, Map<string, Record<string, unknown>>>;
let idCounter = 0;

function col(name: string): Map<string, Record<string, unknown>> {
  let c = store.get(name);
  if (!c) {
    c = new Map();
    store.set(name, c);
  }
  return c;
}

beforeEach(() => {
  store = new Map();
  idCounter = 0;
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
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Entry', () => {
  it('a Thread holds a Post reply-tree', async () => {
    const thread = new Entry();
    thread.subject = '/test/gossip';
    thread.parent = null;
    thread.author = 'p1';
    thread.title = 'Best soup?';
    thread.body = 'What is the best soup?';
    await thread.save();
    expect(thread.isRoot()).toBe(true);

    const post = new Entry();
    post.subject = '/test/gossip';
    post.parent = thread._id!;
    post.author = 'p2';
    post.body = 'Tomato, obviously.';
    await post.save();
    expect(post.isRoot()).toBe(false);

    const roots = await Entry.find({ subject: '/test/gossip', organizer: 'open', parent: null });
    expect(roots).toHaveLength(1);
    expect(roots[0]!.getTitle()).toBe('Best soup?');
    expect(roots[0]!.getSubject()).toBe('/test/gossip');
    expect(roots[0]!.getOrganizer()).toBe('open');
    expect(roots[0]!.getPromotedTo()).toBeNull();

    const children = await Entry.find({ parent: thread._id });
    expect(children).toHaveLength(1);
    expect(children[0]!.getBody()).toBe('Tomato, obviously.');
  });

  it('net score is up − down', () => {
    const e = new Entry();
    e.up = 5;
    e.down = 2;
    expect(e.getScore()).toBe(3);
  });

  it('round-trips a typed argument edge', async () => {
    const claim = new Entry();
    claim.subject = '/test/rcv';
    claim.organizer = 'ordered';
    claim.parent = 'spine-1';
    claim.author = 'p3';
    claim.relation = 'objects-to';
    claim.body = 'Ballots are harder to count.';
    await claim.save();

    const [f] = await Entry.find({ subject: '/test/rcv', organizer: 'ordered' });
    expect(f!.getRelation()).toBe('objects-to');
    expect(f!.isRoot()).toBe(false);
  });

  it('round-trips a promoted thread\'s child path', async () => {
    const thread = new Entry();
    thread.subject = '/test/gossip';
    thread.title = 'Soup';
    thread.promotedTo = '/test/gossip/soup';
    await thread.save();
    const [f] = await Entry.find({ subject: '/test/gossip' });
    expect(f!.getPromotedTo()).toBe('/test/gossip/soup');
  });

  it('a sealed entry reads its sealed line; a removal wins (forums W4)', async () => {
    const e = new Entry();
    e.subject = '/test/gossip';
    e.body = 'x';
    expect(e.sealedLine()).toBeNull();
    e.retractedAt = new Date();
    expect(e.sealedLine()).toBe('retracted by its author');
    e.removed = { reason: 'off-topic', at: 1 };
    expect(e.sealedLine()).toBe('removed by a moderator — off-topic');
    e.reactions = [{ who: '/platform/agent/Avatar/p1', emote: 'smile', glyph: 'smile' }];
    e.flair = 'proposal';
    e.pinnedAt = new Date(5);
    await e.save();
    const [f] = await Entry.find({ subject: '/test/gossip' });
    expect(f!.isSealed()).toBe(true);
    expect(f!.getFlair()).toBe('proposal');
    expect(f!.isPinned()).toBe(true);
    expect(f!.getReactions()).toHaveLength(1);
  });
});

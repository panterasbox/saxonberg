/**
 * ForumsApi end-to-end: the board substrate through the gated facade, over
 * subjects at paths (the floor build, W2; D21, D23).
 *
 *   - `lightBoard` lights a subject's open forum where the actor holds the
 *     pen, refuses `subject-no-pen` elsewhere, and a board is then named by
 *     its subject's path or last word;
 *   - a thread + replies form a reply tree keyed by the subject's path;
 *     `readBoard` / `readThread` return them;
 *   - `promoteThread` forks the thread into the child subject
 *     `<subject>/<name>` and stamps the root with `promotedTo`, under the
 *     parent's `children` rule.
 *
 * The store, the readers and the pen are the forum kit's (`forum-kit.ts`).
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ForumsApi } from '../forums';
import { Idea } from '../../lib/stuff/Idea';
import { makeStuff, asModule } from '../../lib/security/__tests__/test-setup';
import { StuffApi } from '../stuff';
import type { Stuff } from '../../lib/stuff/Stuff';
import {
  SubjectSubscriberMixin,
  type SubjectSubscriber,
} from '../../lib/forum/SubjectSubscriber';
import { TestHarnessApi } from '../test-harness';
import { installForumKit, type ForumKit } from '../../lib/forum/__tests__/forum-kit';
import { SubjectApi } from '../subject';
import { ExecutionContextApi } from '../execution-context';
import { ForumsLogic } from '../../platform/idea/api/ForumsLogic';
import type Subject from '../../lib/forum/Subject';

/** `SubjectApi.subjectAt`, asked as the forum logic asks it — the read is gated to its callers (D219). */
function subjectAt(path: string): Promise<Subject | null> {
  return ExecutionContextApi.runRoot(makeStuff(() => new ForumsLogic()), 'test', () => SubjectApi.subjectAt(path), {
    acting: { system: 'test' },
  }) as Promise<Subject | null>;
}


class Actor extends SubjectSubscriberMixin(Idea) {}
function makeActor(): Stuff & SubjectSubscriber {
  return makeStuff(() => new Actor()) as unknown as Stuff & SubjectSubscriber;
}

let kit: ForumKit;

beforeEach(() => {
  StuffApi.clearAll();
  kit = installForumKit();
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('ForumsApi.lightBoard', () => {
  it('lights the open forum where the actor holds the pen, and the board is named by path or leaf', async () => {
    const holder = makeActor();
    kit.hold('/home/wren', holder);
    kit.subject('/home/wren/gossip', []);
    const answer = await TestHarnessApi.actAs(holder, () => ForumsApi.lightBoard(holder, '/home/wren/gossip', 'open'));
    expect(answer).toMatchObject({ ok: true, path: '/home/wren/gossip' });
    expect((await subjectAt('/home/wren/gossip'))!.hasSurface('open-forum')).toBe(true);
    // A board-created event wakes the landing list.
    expect([...kit.col('forum_events').values()].map((r) => r.kind)).toContain('board-created');

    const byLeaf = await TestHarnessApi.actAs(holder, () => ForumsApi.resolveBoard(holder, 'gossip'));
    expect(byLeaf.ok && byLeaf.board.subject.getPath()).toBe('/home/wren/gossip');
    expect(byLeaf.ok && byLeaf.board.organizer).toBe('open');
  });

  it('refuses a stranger: no pen at the path', async () => {
    const holder = makeActor();
    const stranger = makeActor();
    kit.hold('/home/wren', holder);
    kit.subject('/home/wren/gossip', []);
    const answer = await TestHarnessApi.actAs(stranger, () => ForumsApi.lightBoard(stranger, '/home/wren/gossip', 'open'));
    expect(answer).toEqual({ ok: false, reason: 'subject-no-pen', facts: { path: '/home/wren/gossip' } });
  });

  it('a subject with no forum lit is no board', async () => {
    const reader = makeActor();
    kit.subject('/test/help', ['open-chat']);
    const named = await TestHarnessApi.actAs(reader, () => ForumsApi.resolveBoard(reader, 'help'));
    expect(named).toEqual({ ok: false, reason: 'forum-no-board', facts: { word: 'help' } });
  });
});

describe('ForumsApi threads + replies', () => {
  it('builds a reply tree readable via readBoard / readThread, keyed by the path', async () => {
    const creator = makeActor();
    const board = await kit.board('/test/gossip');
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'Best soup?', 'What is the best soup?'));
    const reply = await TestHarnessApi.actAs(creator, () => creator.replyToEntry(thread, 'Tomato, obviously.'));
    expect(thread.getSubject()).toBe('/test/gossip');
    expect(reply.getSubject()).toBe('/test/gossip');
    expect(reply.getOrganizer()).toBe('open');

    const threads = await ForumsApi.readBoard(board);
    expect(threads).toHaveLength(1);
    expect(threads[0]!.getTitle()).toBe('Best soup?');

    const { root, posts } = await ForumsApi.readThread(thread);
    expect(root._id).toBe(thread._id);
    expect(posts).toHaveLength(1);
    expect(posts[0]!._id).toBe(reply._id);
  });

  it('readThread returns the nested subtree only, scoped to this thread', async () => {
    const creator = makeActor();
    const board = await kit.board('/test/gossip');
    const a = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'A', 'a'));
    const c1 = await TestHarnessApi.actAs(creator, () => creator.replyToEntry(a, 'comment on A'));
    const c2 = await TestHarnessApi.actAs(creator, () => creator.replyToEntry(c1, 'nested reply to the comment'));
    const b = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'B', 'b'));
    const bReply = await TestHarnessApi.actAs(creator, () => creator.replyToEntry(b, 'comment on B'));

    const { posts } = await ForumsApi.readThread(a);
    const ids = posts.map((p) => p._id);
    expect(ids).toEqual(expect.arrayContaining([c1._id, c2._id]));
    expect(ids).not.toContain(bReply._id);
    expect(ids).not.toContain(b._id);
    expect(posts).toHaveLength(2);
    expect(c2.getParent()).toBe(c1._id);
    expect(c1.getParent()).toBe(a._id);
  });

  it('⭐ a root keeps its own reply count — every depth; a retraction and a move leave it (the audit fix wave)', async () => {
    const creator = makeActor();
    kit.hold('/test', creator);
    const board = await kit.board('/test/gossip');
    await kit.board('/test/other');
    const a = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'A', 'a'));
    const c1 = await TestHarnessApi.actAs(creator, () => creator.replyToEntry(a, 'comment on A'));
    await TestHarnessApi.actAs(creator, () => creator.replyToEntry(c1, 'nested reply'));
    const stored = (): unknown => kit.col('forum_entries').get(a._id!)?.replies;
    expect(stored()).toBe(2);
    // A post counts nothing of its own.
    expect(c1.getReplies()).toBe(0);
    // A retracted reply still stands in the thread, as *retracted*.
    await TestHarnessApi.actAs(creator, () => creator.retractEntry(c1));
    expect(stored()).toBe(2);
    // A move changes the board, not the thread.
    await TestHarnessApi.actAs(creator, () => creator.moveThread(a, '/test/other'));
    expect(stored()).toBe(2);
  });

  it('⭐ an edit racing a removal never un-removes the post; a reply count survives a stale seal (the /finalize audit)', async () => {
    const creator = makeActor();
    kit.hold('/test', creator);
    const board = await kit.board('/test/gossip');
    const a = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'A', 'a'));
    const stale = await TestHarnessApi.actAs(creator, () => creator.replyToEntry(a, 'first words'));
    const row = (): Record<string, unknown> | undefined => kit.col('forum_entries').get(stale._id!);
    // At once: both land in the entry's turn, so the removal holds whichever goes first.
    const [, removed] = await Promise.allSettled([
      TestHarnessApi.actAs(creator, () => creator.editEntryBody(stale, 'second words')),
      TestHarnessApi.actAs(creator, () => creator.removeEntry(stale, 'off topic')),
    ]);
    expect(removed.status).toBe('fulfilled');
    expect(row()?.removed).toMatchObject({ reason: 'off topic' });
    expect(row()?.body).toBe('');
    // An edit from the copy read before the removal is refused, and writes nothing.
    await expect(
      TestHarnessApi.actAs(creator, () => creator.editEntryBody(stale, 'third words')),
    ).rejects.toMatchObject({ reason: 'entry-removed' });
    expect(row()?.removed).toMatchObject({ reason: 'off topic' });
    expect(row()?.body).toBe('');
    // A seal from a root copy read before a reply keeps the reply count.
    const staleRoot = a;
    await TestHarnessApi.actAs(creator, () => creator.replyToEntry(a, 'second reply'));
    await TestHarnessApi.actAs(creator, () => creator.retractEntry(staleRoot));
    expect(kit.col('forum_entries').get(a._id!)?.replies).toBe(2);
  });

  it('⭐ fresh counts read only the replies after each read mark', async () => {
    const creator = makeActor();
    const board = await kit.board('/test/gossip');
    const a = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'A', 'a'));
    const b = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'B', 'b'));
    const old = await TestHarnessApi.actAs(creator, () => creator.replyToEntry(a, 'before'));
    // The mark is a millisecond: a reply inside the same one is not after it.
    while (Date.now() <= old.createdAt.getTime()) await new Promise((tick) => setTimeout(tick, 1));
    await TestHarnessApi.actAs(creator, () => creator.replyToEntry(a, 'after'));
    await TestHarnessApi.actAs(creator, () => creator.replyToEntry(b, 'on b'));
    const fresh = await asModule('/platform/idea/registry/ForumSubscriptionRegistry', () =>
      ForumsApi.freshCounts(new Map([[a._id!, old.createdAt.getTime()]])),
    );
    // Only thread A was read; only its reply after the mark is fresh (b is not asked).
    expect([...fresh]).toEqual([[a._id, 1]]);
  });

  it("a subject's two boards keep their threads apart", async () => {
    const creator = makeActor();
    kit.subject('/test/charter', ['open-forum', 'ordered-forum']);
    const open = await kit.board('/test/charter', 'open');
    const ordered = await kit.board('/test/charter', 'ordered');
    await TestHarnessApi.actAs(creator, () => creator.postThread(open, 'Chatter', 'x'));
    await TestHarnessApi.actAs(creator, () => creator.postThread(ordered, 'Spine', 'y'));
    expect((await ForumsApi.readBoard(open)).map((e) => e.getTitle())).toEqual(['Chatter']);
    expect((await ForumsApi.readBoard(ordered)).map((e) => e.getTitle())).toEqual(['Spine']);
  });
});

describe('ForumsApi.promoteThread — a fork is a child path (D23)', () => {
  it('forks the thread into <subject>/<name> and stamps the root', async () => {
    const creator = makeActor();
    const board = await kit.board('/test/gossip');
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'Best soup?', 'body'));

    const answer = await TestHarnessApi.actAs(creator, () => creator.promoteThread(thread, 'best-soup'));
    expect(answer).toEqual({ ok: true, reason: 'subject-promoted', facts: { path: '/test/gossip/best-soup' }, path: '/test/gossip/best-soup' });
    const child = await subjectAt('/test/gossip/best-soup');
    expect(child?.getTitle()).toBe('best-soup');
    expect((await ForumsApi.getEntry(thread._id!))!.getPromotedTo()).toBe('/test/gossip/best-soup');
  });

  it("a reader without the pen forks when the parent's children are anyone's", async () => {
    const holder = makeActor();
    const reader = makeActor();
    kit.hold('/test/gossip', holder);
    const board = await kit.board('/test/gossip');
    const thread = await TestHarnessApi.actAs(reader, () => reader.postThread(board, 'Soup', 'body'));
    const answer = await TestHarnessApi.actAs(reader, () => reader.promoteThread(thread, 'soup'));
    expect(answer.ok).toBe(true);
    expect(kit.docs.has('/test/gossip/soup')).toBe(true);
  });

  it("is refused when the parent's children are its holder's only, and when the child exists", async () => {
    const holder = makeActor();
    const reader = makeActor();
    kit.hold('/test/gossip', holder);
    kit.subject('/test/gossip', ['open-forum'], { children: 'holder' });
    const board = await kit.board('/test/gossip');
    const thread = await TestHarnessApi.actAs(reader, () => reader.postThread(board, 'Soup', 'body'));
    expect(await TestHarnessApi.actAs(reader, () => reader.promoteThread(thread, 'soup'))).toEqual({
      ok: false,
      reason: 'subject-children-holder-only',
      facts: { path: '/test/gossip' },
    });
    kit.subject('/test/gossip/soup', []);
    expect(await TestHarnessApi.actAs(holder, () => holder.promoteThread(thread, 'soup'))).toEqual({
      ok: false,
      reason: 'subject-exists',
      facts: { path: '/test/gossip/soup' },
    });
    expect((await ForumsApi.getEntry(thread._id!))!.getPromotedTo()).toBeNull();
  });
});

describe('ForumsApi short ids — from the random end (forums, after W5)', () => {
  /** A row standing in the store with a given short id, on `subject`. */
  function standing(id: string, short: string, subject: string): void {
    kit.col('forum_entries').set(id, { _id: id, short, subject, organizer: 'open', parent: null, thread: id, title: short });
  }

  it('an entry is written with the last 4 characters of its id, longer only when those are taken', async () => {
    const creator = makeActor();
    const board = await kit.board('/test/gossip');
    const first = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'One', 'one'));
    expect(first.getShort()).toBe(first._id!.slice(-4));
    // Every 4-character end the next few ids could have is already some entry's short id.
    for (let n = 0; n < 0x200; n++) standing(`taken-${n}`, n.toString(16).padStart(4, '0'), '/test/gossip');
    const reply = await TestHarnessApi.actAs(creator, () => creator.replyToEntry(first, 'two'));
    expect(reply.getShort()).toBe(reply._id!.slice(-5));
  });

  it('a short id, a full id and the start of one short id each name the entry; a start two share asks which', async () => {
    const creator = makeActor();
    const board = await kit.board('/test/gossip');
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'One', 'one'));
    const find = (word: string) => asModule('/platform/idea/registry/WikiRegistry', () => ForumsApi.findEntry(word));
    expect(await find(`#${thread.getShort()}…`)).toMatchObject({ ok: true, entry: { _id: thread._id } });
    expect(await find(thread._id!)).toMatchObject({ ok: true, entry: { _id: thread._id } });

    standing('e-a1', '6b29a1', '/test/tavern-talk');
    standing('e-c4', '6b29c4', '/test/general');
    expect(await find('6b29a')).toMatchObject({ ok: true, entry: { _id: 'e-a1' } });
    expect(await find('6b29')).toEqual({
      ok: false,
      reason: 'entry-ambiguous',
      facts: { prefix: '6b29', choices: '#6b29a1 (tavern-talk), #6b29c4 (general)', writes: '#6b29a1 or #6b29c4' },
    });
  });

  it('only entries the reader may read are named — a private board\'s entry is no entry to anyone else', async () => {
    kit.makePrivate('/test/secret', makeActor());
    standing('e-s', '7c31f0', '/test/secret');
    standing('e-o', '7c31aa', '/test/open');
    // Asked with nobody acting: a reader of nothing private.
    const find = (word: string) => asModule('/platform/idea/registry/WikiRegistry', () => ForumsApi.findEntry(word));
    expect(await find('7c31')).toMatchObject({ ok: true, entry: { _id: 'e-o' } });
    expect(await find('7c31f0')).toMatchObject({ ok: false, reason: 'forum-no-such-entry' });
  });
});

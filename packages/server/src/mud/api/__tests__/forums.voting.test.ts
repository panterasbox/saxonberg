/**
 * Forums Wave 2: the append-only event log (dual-write, persist-then-fire)
 * + voting (toggle store, denormalized aggregate, auto-upvote-own),
 * popularity sorts, and the anti-snowball display gate.
 *
 * The store, the readers and the pen are the forum kit's; `EventApi.fire` is spied to assert the
 * transient `ForumEventFired` lands AFTER the durable row (persist-then-
 * fire); `AppApi.setting` is stubbed for the anti-snowball thresholds.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ForumsApi } from '../forums';
import { Idea } from '../../lib/stuff/Idea';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { Collections } from '../../../backend/PersistenceManager';
import { StuffApi } from '../stuff';
import { EventApi } from '../event';
import { AppApi } from '../app';
import { ForumEventFired } from '../../lib/forum/ForumEvent';
import type { Stuff } from '../../lib/stuff/Stuff';
import {
  SubjectSubscriberMixin,
  type SubjectSubscriber,
} from '../../lib/forum/SubjectSubscriber';
import { TestHarnessApi } from '../test-harness';
import { installForumKit, type ForumKit } from '../../lib/forum/__tests__/forum-kit';

let kit: ForumKit;
let firedEvents: ForumEventFired[];
/** At each fire, the count of forum_events rows already persisted. */
let rowsPersistedAtFire: number[];

const col = (name: string): Map<string, Record<string, unknown>> => kit.col(name);

class Actor extends SubjectSubscriberMixin(Idea) {}
function makeActor(): Stuff & SubjectSubscriber {
  return makeStuff(() => new Actor()) as unknown as Stuff & SubjectSubscriber;
}

beforeEach(() => {
  StuffApi.clearAll();
  kit = installForumKit();
  firedEvents = [];
  rowsPersistedAtFire = [];
  vi.spyOn(EventApi, 'fire').mockImplementation((event) => {
    if (event instanceof ForumEventFired) {
      firedEvents.push(event);
      rowsPersistedAtFire.push(col(Collections.ForumEvents).size);
    }
  });
  vi.spyOn(AppApi, 'setting').mockImplementation((key: string) => {
    if (key === 'forums.antiSnowball.minVotes') return '5';
    if (key === 'forums.antiSnowball.minMinutes') return '30';
    return '';
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

async function freshBoard() {
  const creator = makeActor();
  const board = await kit.board('/world/gossip');
  return { creator, board };
}

describe('forum event log (dual-write, persist-then-fire)', () => {
  it('appends exactly one row per mutation and fires after it persists', async () => {
    const { creator, board } = await freshBoard();
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'T', 'body'));
    const voter = makeActor();
    await TestHarnessApi.actAs(voter, () => voter.castVote(thread, 'up'));

    const mutationRows = [...col(Collections.ForumEvents).values()];
    expect(mutationRows).toHaveLength(2);
    const kinds = mutationRows.map((r) => r.kind);
    expect(kinds).toContain('post-created');
    expect(kinds).toContain('vote-cast');

    // Persist-then-fire: each fire saw its own durable row already in the
    // store (post=1, vote=2 → the row count at fire N is N).
    expect(firedEvents).toHaveLength(2);
    rowsPersistedAtFire.forEach((n, i) => expect(n).toBe(i + 1));

    // Every entry-level event carries its dependency keys — the subject by path.
    for (const ev of firedEvents) {
      expect(ev.payload.subject).toBe(board.subject.getPath());
      expect(ev.payload.thread).toBe(thread._id);
      expect(ev.payload.entry).toBeTruthy();
    }
  });

  it('the log is append-only — a vote toggle adds rows, never mutates', async () => {
    const { creator, board } = await freshBoard();
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'T', 'body'));
    const voter = makeActor();
    await TestHarnessApi.actAs(voter, () => voter.castVote(thread, 'up')); // up
    await TestHarnessApi.actAs(voter, () => voter.castVote(thread, 'up')); // toggle off
    await TestHarnessApi.actAs(voter, () => voter.castVote(thread, 'down')); // down
    // post + 3 votes = 4 rows, none rewritten.
    expect(col(Collections.ForumEvents).size).toBe(4);
  });
});

describe('forum voting', () => {
  it('auto-upvotes the author (+1, locked)', async () => {
    const { creator, board } = await freshBoard();
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'T', 'body'));
    expect(thread.up).toBe(1);
    expect(thread.getScore()).toBe(1);
    // The author's own vote row is locked.
    await expect(TestHarnessApi.actAs(creator, () => creator.castVote(thread, 'down'))).rejects.toThrow(
      /your own entry/
    );
  });

  it('toggles up → none → down for a non-author voter', async () => {
    const { creator, board } = await freshBoard();
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'T', 'body'));
    const voter = makeActor();

    let e = await TestHarnessApi.actAs(voter, () => voter.castVote(thread, 'up'));
    expect(e.up).toBe(2); // author + voter
    expect(await ForumsApi.getVoteState(e, voterId(voter))).toBe('up');

    e = await TestHarnessApi.actAs(voter, () => voter.castVote(thread, 'up')); // toggle off
    expect(e.up).toBe(1);
    expect(await ForumsApi.getVoteState(e, voterId(voter))).toBeNull();

    e = await TestHarnessApi.actAs(voter, () => voter.castVote(thread, 'down'));
    expect(e.up).toBe(1);
    expect(e.down).toBe(1);
    expect(e.getScore()).toBe(0);
  });

  it('one row per (entry, voter) — re-voting does not stack', async () => {
    const { creator, board } = await freshBoard();
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'T', 'body'));
    const voter = makeActor();
    await TestHarnessApi.actAs(voter, () => voter.castVote(thread, 'up'));
    await TestHarnessApi.actAs(voter, () => voter.castVote(thread, 'down'));
    const rows = [...col(Collections.ForumVotes).values()].filter(
      (r) => r.entry === thread._id && r.voter === voterId(voter)
    );
    expect(rows).toHaveLength(1);
  });
});

describe('forum sorts + anti-snowball', () => {
  it('orders threads by top / new / controversial; ranking ignores the display gate', async () => {
    const { creator, board } = await freshBoard();
    const a = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'A', 'a'));
    const b = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'B', 'b'));
    const c = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'C', 'c'));

    // Stamp controlled aggregates + ages directly in the store.
    setEntry(a._id!, { up: 10, down: 0, createdAt: new Date(1000) });
    setEntry(b._id!, { up: 5, down: 5, createdAt: new Date(3000) });
    setEntry(c._id!, { up: 3, down: 1, createdAt: new Date(2000) });

    const top = (await ForumsApi.readBoard(board, 'top')).map((e) => e.getTitle());
    expect(top).toEqual(['A', 'C', 'B']); // 10, 2, 0

    const fresh = (await ForumsApi.readBoard(board, 'new')).map((e) => e.getTitle());
    expect(fresh).toEqual(['B', 'C', 'A']); // 3000, 2000, 1000

    const controversial = (
      await ForumsApi.readBoard(board, 'controversial')
    ).map((e) => e.getTitle());
    expect(controversial[0]).toBe('B'); // balanced 5/5 wins
  });

  it('anti-snowball hides the displayed score until K votes / T minutes', async () => {
    const { creator, board } = await freshBoard();
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'T', 'body'));
    // Fresh entry, < 5 votes, < 30 min → display hidden.
    setEntry(thread._id!, { up: 2, down: 0, createdAt: new Date() });
    const fresh = await ForumsApi.getEntry(thread._id!);
    expect(await ForumsApi.displayScoreFor(fresh!)).toBeNull();

    // ≥ 5 votes → revealed (true score), even though still young.
    setEntry(thread._id!, { up: 5, down: 0, createdAt: new Date() });
    const voted = await ForumsApi.getEntry(thread._id!);
    expect(await ForumsApi.displayScoreFor(voted!)).toBe(5);

    // Aged past T minutes → revealed regardless of vote count.
    setEntry(thread._id!, { up: 1, down: 0, createdAt: new Date(Date.now() - 60 * 60000) });
    const old = await ForumsApi.getEntry(thread._id!);
    expect(await ForumsApi.displayScoreFor(old!)).toBe(1);
  });
});

function voterId(actor: Stuff): string {
  return actor.stuffId;
}

function setEntry(id: string, patch: Record<string, unknown>): void {
  const doc = col(Collections.ForumEntries).get(id);
  if (!doc) throw new Error(`no entry ${id}`);
  col(Collections.ForumEntries).set(id, { ...doc, ...patch });
}

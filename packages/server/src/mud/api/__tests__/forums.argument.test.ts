/**
 * ForumsApi — the argument organizer (forums cycle 2, Wave 1): the typed
 * claim-graph contribution surface over the shared Board/Entry store.
 *
 *   - a subject's ordered forum is an argument board; a root Entry is the
 *     prose **spine** (no vote seeding — argument entries are
 *     reputation-blind).
 *   - `attachClaim` builds a typed edge (`supports` / `objects-to` /
 *     `responds-to`), at arbitrary depth (the depth-2 rebuttal).
 *   - the relation vocabulary is **organizer-scoped**: a popularity `reply`
 *     is refused on an argument board and a typed edge on a popularity one.
 *   - voting is refused on an argument board (nothing is ranked here).
 *   - `editBody` edits in place AND appends a lossless `'entry-edited'`
 *     event carrying the prior body.
 *
 * The store, the readers and the pen are the forum kit's (`forum-kit.ts`);
 * actors are non-avatars (author = stuffId).
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ForumsApi } from '../forums';
import { Idea } from '../../lib/stuff/Idea';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { StuffApi } from '../stuff';
import type { Stuff } from '../../lib/stuff/Stuff';
import {
  SubjectSubscriberMixin,
  type SubjectSubscriber,
} from '../../lib/forum/SubjectSubscriber';
import { TestHarnessApi } from '../test-harness';
import { installForumKit, type ForumKit } from '../../lib/forum/__tests__/forum-kit';

let kit: ForumKit;

/** Event-log rows of a given kind (the append-only `forum_events`). */
function eventsOfKind(kind: string): Record<string, unknown>[] {
  return [...kit.col('forum_events').values()].filter((e) => e.kind === kind);
}

class Actor extends SubjectSubscriberMixin(Idea) {}
function makeActor(): Stuff & SubjectSubscriber {
  return makeStuff(() => new Actor()) as unknown as Stuff & SubjectSubscriber;
}

async function makeArgumentBoard(creator: Stuff & SubjectSubscriber) {
  const board = await kit.board('/test/rcv', 'ordered');
  const spine = await TestHarnessApi.actAs(creator, () => creator.postThread(
    board,
    'Ranked-choice voting',
    'Adopt ranked-choice voting.',
  ));
  return { board, subject: board.subject, spine };
}

beforeEach(() => {
  StuffApi.clearAll();
  kit = installForumKit();
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('argument board creation + the spine', () => {
  it('an ordered forum is an argument board with a reputation-blind spine', async () => {
    const creator = makeActor();
    const { board, subject, spine } = await makeArgumentBoard(creator);

    expect(board.organizer).toBe('ordered');
    expect(subject.hasSurface('ordered-forum')).toBe(true);
    expect(spine.getOrganizer()).toBe('ordered');
    // The spine is a root (parent: null) and is NOT vote-seeded.
    expect(spine.isRoot()).toBe(true);
    expect(spine.up).toBe(0);
    expect(eventsOfKind('vote-cast')).toHaveLength(0);

    // Named by its leaf: the ordered board (its only forum).
    const named = await TestHarnessApi.actAs(creator, () => ForumsApi.resolveBoard(creator, 'rcv'));
    expect(named.ok && named.board.subject.getPath()).toBe('/test/rcv');
    expect(named.ok && named.board.organizer).toBe('ordered');
  });
});

describe('typed-edge contribution (attachClaim)', () => {
  it('attaches pro / con / question edges, including a depth-2 rebuttal', async () => {
    const creator = makeActor();
    const { spine } = await makeArgumentBoard(creator);

    const pro = await TestHarnessApi.actAs(creator, () => creator.attachClaim(
      spine,
      'supports',
      'Reduces the spoiler effect.',
    ));
    const con = await TestHarnessApi.actAs(creator, () => creator.attachClaim(
      spine,
      'objects-to',
      'Ballots are harder to count.',
    ));
    const question = await TestHarnessApi.actAs(creator, () => creator.attachClaim(
      spine,
      'responds-to',
      'What does ranked-choice mean exactly?',
    ));
    // Depth-2 rebuttal: an objection attached to the PRO (an argument
    // about an argument) — depth in the tree, not a fourth edge.
    const rebuttal = await TestHarnessApi.actAs(creator, () => creator.attachClaim(
      pro,
      'objects-to',
      'The Maine 2018 data is thin.',
    ));

    expect(pro.getRelation()).toBe('supports');
    expect(con.getRelation()).toBe('objects-to');
    expect(question.getRelation()).toBe('responds-to');
    expect(pro.getParent()).toBe(spine._id);
    expect(rebuttal.getParent()).toBe(pro._id);
    // Reputation-blind: claims are never vote-seeded.
    expect(pro.up).toBe(0);
    // Four contributions → four append-only rows, one per claim.
    expect(eventsOfKind('argument-attached')).toHaveLength(4);
  });
});

describe('organizer-scoped vocabulary', () => {
  it('an argument board refuses a popularity reply', async () => {
    const creator = makeActor();
    const { spine } = await makeArgumentBoard(creator);
    await expect(TestHarnessApi.actAs(creator, () => creator.replyToEntry(spine, 'just a reply'))).rejects.toThrow(
      /--pro|--con|argument/i,
    );
  });

  it('an open board refuses a typed edge', async () => {
    const creator = makeActor();
    const board = await kit.board('/test/gossip');
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'Hi', 'body'));
    await expect(
      TestHarnessApi.actAs(creator, () => creator.attachClaim(thread, 'supports', 'nope')),
    ).rejects.toThrow(/not valid on an open/i);
  });
});

describe('voting is unavailable on an argument board', () => {
  it('refuses castVote', async () => {
    const creator = makeActor();
    const { spine } = await makeArgumentBoard(creator);
    const con = await TestHarnessApi.actAs(creator, () => creator.attachClaim(
      spine,
      'objects-to',
      'A concern.',
    ));
    const voter = makeActor();
    await expect(TestHarnessApi.actAs(voter, () => voter.castVote(con, 'up'))).rejects.toThrow(
      /argument board/i,
    );
  });
});

describe('edit-in-place with a lossless trail', () => {
  it('mutates the body and appends one entry-edited event carrying the prior body', async () => {
    const creator = makeActor();
    const { spine } = await makeArgumentBoard(creator);
    const con = await TestHarnessApi.actAs(creator, () => creator.attachClaim(
      spine,
      'objects-to',
      'Ballots are harder to count.',
    ));
    const priorBody = con.getBody();

    const edited = await TestHarnessApi.actAs(creator, () => creator.editEntryBody(
      con,
      'Counting is fine with modern software.',
    ));

    // Edit-in-place: the body changed and an edit stamp landed.
    expect(edited.getBody()).not.toBe(priorBody);
    expect(edited.getBody()).toContain('modern software');
    expect(edited.getEditedAt()).not.toBeNull();

    // The lossless trail: exactly one append-only row carrying the prior body.
    const editEvents = eventsOfKind('entry-edited');
    expect(editEvents).toHaveLength(1);
    const data = editEvents[0]!.data as { priorBody?: string; priorSource?: string };
    expect(data.priorBody).toBe(priorBody);
    // ⭐ D5: the source as typed travels beside the stamped body.
    expect(data.priorSource).toBe('Ballots are harder to count.');
    expect(edited.getSource()).toBe('Counting is fine with modern software.');
    // A claim is in its spine's thread.
    expect(con.getThread()).toBe(spine._id);
  });
});

describe('the mature → vote seam', () => {
  it('emits a decoupled mature event with the subject key and no consumer', async () => {
    const creator = makeActor();
    const { board, subject, spine } = await makeArgumentBoard(creator);
    const entriesBefore = kit.col('forum_entries').size;

    await TestHarnessApi.actAs(creator, () => creator.matureArgument(board));

    const mature = eventsOfKind('mature');
    expect(mature).toHaveLength(1);
    expect(mature[0]!.subject).toBe(subject.getPath());
    // Keys carry the spine so a thread subscription re-resolves too.
    expect(mature[0]!.thread).toBe(spine._id);
    expect(mature[0]!.entry).toBe(spine._id);

    // No consumer: nothing was bound — no entry created, no measure/vote
    // collection materialized; the board is otherwise unchanged.
    expect(kit.col('forum_entries').size).toBe(entriesBefore);
    expect(kit.col('measures').size).toBe(0);
    expect(kit.col('ballots').size).toBe(0);
  });

  it('is its holder’s act: refused without the pen at the subject', async () => {
    const creator = makeActor();
    const holder = makeActor();
    const { board } = await makeArgumentBoard(creator);
    kit.hold('/test/rcv', holder);
    await expect(TestHarnessApi.actAs(creator, () => creator.matureArgument(board))).rejects.toMatchObject({
      reason: 'subject-no-pen',
    });
    expect(eventsOfKind('mature')).toHaveLength(0);
  });
});

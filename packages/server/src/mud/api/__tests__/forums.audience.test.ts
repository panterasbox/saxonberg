/**
 * ⭐ The board's gates live on the forum logic, asked of the actor
 * (controller-liquidity D9): a caller that skips the controller — a bare
 * call through the actor face — is refused for somebody the subject's
 * readers do not admit (post, reply, claim, vote; the floor build, D22),
 * for an edit by neither the author nor the subject's holder, for a post
 * on a closed subject (D23), and fails CLOSED when the board's subject no
 * longer exists.
 *
 * The readers and the pen are the forum kit's (`forum-kit.ts`).
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../lib/stuff/Idea';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { StuffApi } from '../stuff';
import { Refusal } from '../../lib/errors';
import type { Stuff } from '../../lib/stuff/Stuff';
import {
  SubjectSubscriberMixin,
  type SubjectSubscriber,
} from '../../lib/forum/SubjectSubscriber';
import { TestHarnessApi } from '../test-harness';
import { installForumKit, type ForumKit } from '../../lib/forum/__tests__/forum-kit';

let kit: ForumKit;

class Actor extends SubjectSubscriberMixin(Idea) {}
function makeActor(): Stuff & SubjectSubscriber {
  return makeStuff(() => new Actor()) as unknown as Stuff & SubjectSubscriber;
}

beforeEach(() => {
  StuffApi.clearAll();
  kit = installForumKit();
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** A private subject only its holder reads, with an open board. */
async function gatedBoard() {
  const creator = makeActor();
  const outsider = makeActor();
  kit.hold('/home/wren', creator);
  kit.makePrivate('/home/wren', creator);
  const board = await kit.board('/home/wren/gossip');
  return { creator, outsider, board };
}

async function refusal(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (err) {
    return err instanceof Refusal ? err.reason : `other: ${(err as Error).message}`;
  }
  return 'admitted';
}

describe('the board gates are the forum logic\'s (D9)', () => {
  it('refuses a post, reply, claim and vote by somebody the readers do not admit; admits a reader', async () => {
    const { creator, outsider, board } = await gatedBoard();
    expect(await refusal(TestHarnessApi.actAs(outsider, () => outsider.postThread(board, 'T', 'body')))).toBe('not-board-member');
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'T', 'body'));
    expect(await refusal(TestHarnessApi.actAs(outsider, () => outsider.replyToEntry(thread, 'me too')))).toBe('not-board-member');
    expect(await refusal(TestHarnessApi.actAs(outsider, () => outsider.attachClaim(thread, 'supports', 'yes')))).toBe(
      'not-board-member',
    );
    expect(await refusal(TestHarnessApi.actAs(outsider, () => outsider.castVote(thread, 'up')))).toBe('not-board-member');
    expect(thread.getScore()).toBe(1); // the author's own seed, nothing else
    expect(await refusal(TestHarnessApi.actAs(creator, () => creator.replyToEntry(thread, 'bump')))).toBe('admitted');
  });

  it("a public subject's board admits anyone", async () => {
    const poster = makeActor();
    const board = await kit.board('/test/gossip');
    expect(await refusal(TestHarnessApi.actAs(poster, () => poster.postThread(board, 'T', 'body')))).toBe('admitted');
  });

  it("refuses an edit by neither the author nor the subject's holder", async () => {
    const { creator, outsider, board } = await gatedBoard();
    const reader = makeActor();
    kit.makePrivate('/home/wren', creator, outsider, reader);
    const thread = await TestHarnessApi.actAs(reader, () => reader.postThread(board, 'T', 'body'));
    expect(await refusal(TestHarnessApi.actAs(outsider, () => outsider.editEntryBody(thread, 'defaced')))).toBe('not-entry-author');
    expect(thread.getBody()).not.toContain('defaced');
    expect(await refusal(TestHarnessApi.actAs(reader, () => reader.editEntryBody(thread, 'fixed')))).toBe('admitted');
    // The holder edits any entry on their subject.
    expect(await refusal(TestHarnessApi.actAs(creator, () => creator.editEntryBody(thread, 'tidied')))).toBe('admitted');
  });

  it('⭐ the edit box opens on the source for the author and the holder, and refuses anyone else (D5)', async () => {
    const { creator, outsider, board } = await gatedBoard();
    const reader = makeActor();
    kit.makePrivate('/home/wren', creator, outsider, reader);
    const thread = await TestHarnessApi.actAs(reader, () => reader.postThread(board, 'T', '**as typed**'));
    expect(await TestHarnessApi.actAs(reader, () => reader.entrySourceToEdit(thread))).toBe('**as typed**');
    expect(await TestHarnessApi.actAs(creator, () => creator.entrySourceToEdit(thread))).toBe('**as typed**');
    expect(await refusal(TestHarnessApi.actAs(outsider, () => outsider.entrySourceToEdit(thread)))).toBe('not-entry-author');
  });

  it('a closed subject takes no post, and says where it continues', async () => {
    const poster = makeActor();
    const board = await kit.board('/test/gossip');
    const thread = await TestHarnessApi.actAs(poster, () => poster.postThread(board, 'T', 'body'));
    kit.subject('/test/gossip', ['open-forum'], { closed: { continuesAt: '/test/chatter' } });
    const closed = await kit.board('/test/gossip');
    const err = await TestHarnessApi.actAs(poster, () => poster.postThread(closed, 'T2', 'body')).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Refusal);
    expect((err as Refusal).reason).toBe('subject-is-closed');
    expect((err as Refusal).facts).toEqual({ path: '/test/gossip', pointer: '/test/chatter' });
    expect(await refusal(TestHarnessApi.actAs(poster, () => poster.replyToEntry(thread, 'late')))).toBe('subject-is-closed');
  });

  it("fails closed when the board's subject no longer exists", async () => {
    const { creator, board } = await gatedBoard();
    const thread = await TestHarnessApi.actAs(creator, () => creator.postThread(board, 'T', 'body'));
    kit.docs.delete('/home/wren/gossip');
    kit.catalogue.forget(['/home/wren/gossip']);
    expect(await refusal(TestHarnessApi.actAs(creator, () => creator.replyToEntry(thread, 'hello?')))).toBe('board-unowned');
  });
});

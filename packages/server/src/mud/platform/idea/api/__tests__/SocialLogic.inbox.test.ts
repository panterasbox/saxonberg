/**
 * The inbox (forums W3, D8, G8, G10) — what `SocialLogic` files, skips,
 * coalesces, marks and prunes, over the kept transport's in-memory fake.
 *
 *   - an NPC, the sender themself, and a recipient who blocks the sender
 *     are told nothing (a blocked sender's mention files nothing);
 *   - an `--anon` line's notice carries no `from` — the record cannot name
 *     the sender;
 *   - a followed thread is one unread notice however many posts it gains;
 *   - `@here` (`keep: false`) files nothing;
 *   - ⭐ a mention in a private place tells only a reader of it;
 *   - `inbox read <#>` names the listing's number, newest first; `all`
 *     marks every unread one;
 *   - the inbox keeps its newest 500 and drops a read notice past 30 days;
 *   - the login digest counts the unread by kind, silent when none.
 *
 * The logic is driven unwrapped: its gates are the Api's (asserted by
 * `lint:gates` and the wire), and a holder here is only an identity path.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SocialLogic, type NoticeSpec } from '../SocialLogic';
import { ProxyApi } from '../../../../api/proxy';
import { ParcelApi } from '../../../../api/parcel';
import { PlayerApi } from '../../../../api/player';
import { StuffApi } from '../../../../api/stuff';
import { PersistableApi } from '../../../../api/persistable';
import { SubscriptionApi } from '../../../../api/subscription';
import { Mml } from '../../../../api/mml';
import { DocumentApi } from '../../../../api/document';
import { AccessApi } from '../../../../api/access';
import { makeStuff } from '../../../../lib/security/__tests__/test-setup';
import { installKeptFake, type KeptFake } from '../../../../lib/document/__tests__/kept-fake';
import type { Stuff } from '../../../../lib/stuff/Stuff';

const AVA = '/platform/agent/Avatar/ava';
const BO = '/platform/agent/Avatar/bo';
const NPC = '/test/agent/barkeep';

let logic: SocialLogic;
let kept: KeptFake;
let stored: Record<string, unknown>;

/** A holder as the inbox reads one: an identity path. */
function holder(path: string): Stuff {
  return { getIdentityPath: () => path } as unknown as Stuff;
}

function mention(over: Partial<NoticeSpec> = {}): NoticeSpec {
  return {
    kind: 'mention',
    sender: BO,
    anonymous: false,
    fromWords: 'Bo',
    place: '/test/subjects/floor',
    placeWords: '#floor',
    text: 'agreed @Ava — see the Votes Act, which is long enough to be cut somewhere',
    ...over,
  };
}

/** Ava's notices as stored. */
function filed(): Record<string, unknown>[] {
  return [...kept.docs]
    .filter(([path, d]) => d.kind === 'notice' && path.startsWith('/home/ava/inbox/'))
    .map(([, d]) => d.data);
}

beforeEach(() => {
  vi.restoreAllMocks();
  kept = installKeptFake();
  stored = {};
  vi.spyOn(PlayerApi, 'isAvatarIdentityPath').mockImplementation((p) => typeof p === 'string' && p.startsWith('/platform/agent/Avatar/'));
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(undefined);
  vi.spyOn(ParcelApi, 'homePathFor').mockImplementation((p) =>
    typeof p === 'string' && p.startsWith('/platform/agent/Avatar/') ? `/home/${p.slice(p.lastIndexOf('/') + 1)}` : null,
  );
  vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
  vi.spyOn(PersistableApi, 'storedField').mockImplementation(async (scope) => stored[scope]);
  vi.spyOn(SubscriptionApi, 'poke').mockImplementation(() => undefined);
  vi.spyOn(AccessApi, 'readersOf').mockResolvedValue({ mode: 'public' } as Awaited<ReturnType<typeof AccessApi.readersOf>>);
  logic = ProxyApi.unwrap(makeStuff(() => new SocialLogic()) as unknown as Stuff) as unknown as SocialLogic;
});

describe('⭐ who is told (D8)', () => {
  it('a mention files one unread notice under the recipient’s home, an excerpt cut at a word', async () => {
    await logic.notice(AVA, mention());
    const [n] = filed();
    expect(filed()).toHaveLength(1);
    expect(n).toMatchObject({ kind: 'mention', from: BO, fromWords: 'Bo', placeWords: '#floor', n: 1, wipedWithAccounts: true });
    expect(n!.readAt).toBeUndefined();
    expect(String(n!.excerpt)).toMatch(/…$/);
    expect(String(n!.excerpt).length).toBeLessThanOrEqual(41);
  });

  it('an NPC, the sender themself and a recipient who blocks the sender are told nothing', async () => {
    await logic.notice(NPC, mention());
    await logic.notice(BO, mention());
    stored[AVA] = [{ kind: 'avatar', playerId: 'bo', label: 'blocked', source: 'self', addedAt: 1 }];
    await logic.notice(AVA, mention());
    expect([...kept.docs.keys()]).toEqual([]);
  });

  it('an --anon line’s notice carries no `from`', async () => {
    await logic.notice(AVA, mention({ anonymous: true, fromWords: 'A weaver' }));
    const [n] = filed();
    expect(n).not.toHaveProperty('from');
    expect(n!.fromWords).toBe('A weaver');
    expect(JSON.stringify(n)).not.toContain(BO);
  });

  it('a followed thread is ONE unread notice however many posts it gains', async () => {
    const followed = mention({ kind: 'followed', thread: 't1', threadTitle: 'Weekly sittings?' });
    await logic.notice(AVA, followed);
    await logic.notice(AVA, followed);
    await logic.notice(AVA, mention({ kind: 'followed', thread: 't2', threadTitle: 'Other' }));
    expect(filed().filter((n) => n.thread === 't1')).toHaveLength(1);
    expect(filed()).toHaveLength(2);
  });

  it('⭐ a followed thread’s notice is read by its own key — never the whole inbox — and opens again once read', async () => {
    const followed = mention({ kind: 'followed', thread: 't1', threadTitle: 'Weekly sittings?' });
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(1_000);
    await logic.notice(AVA, followed);
    expect(kept.docs.has('/home/ava/inbox/thread-t1')).toBe(true);
    await logic.markInboxRead(holder(AVA), 'all');
    const listed = vi.mocked(DocumentApi.listKept);
    listed.mockClear();
    now.mockReturnValue(2_000);
    await logic.notice(AVA, followed);
    // An absent recipient's inbox is not listed at all by a notice.
    expect(listed).not.toHaveBeenCalled();
    const again = kept.docs.get('/home/ava/inbox/thread-t1')!.data;
    expect(again).toMatchObject({ thread: 't1', at: 2_000 });
    expect(again.readAt).toBeUndefined();
    expect(filed()).toHaveLength(1);
  });

  it('⭐ two posts to one followed thread at once are one notice, and a read of everything as another lands leaves that one unread', async () => {
    const followed = mention({ kind: 'followed', thread: 't1', threadTitle: 'Weekly sittings?' });
    await Promise.all([logic.notice(AVA, followed), logic.notice(AVA, followed)]);
    expect(filed()).toHaveLength(1);
    await Promise.all([logic.markInboxRead(holder(AVA), 'all'), logic.notice(AVA, mention())]);
    expect(filed().find((n) => n.kind === 'followed')!.readAt).toEqual(expect.any(Number));
    expect(filed().find((n) => n.kind === 'mention')!.readAt).toBeUndefined();
  });

  it('@here (keep: false) files nothing', async () => {
    await logic.notice(AVA, mention({ kind: 'mass', keep: false }));
    expect(filed()).toHaveLength(0);
  });
});

describe('⭐ a private place tells only its readers (forums /finalize audit)', () => {
  beforeEach(() => {
    vi.mocked(AccessApi.readersOf).mockResolvedValue({ mode: 'private' } as Awaited<ReturnType<typeof AccessApi.readersOf>>);
  });

  it('a mention of somebody who may not read the board files nothing — no excerpt, no place', async () => {
    vi.mocked(PlayerApi.findAvatarByPlayerId).mockReturnValue(holder(AVA) as never);
    const reads = vi.spyOn(AccessApi, 'mayReadAs').mockResolvedValue(false);
    await logic.notice(AVA, mention({ place: '/guild/weavers/board' }));
    expect(reads).toHaveBeenCalledWith(expect.anything(), '/guild/weavers/board');
    expect([...kept.docs.keys()]).toEqual([]);
  });

  it('an absent person fails closed: nobody to ask, nothing filed', async () => {
    const reads = vi.spyOn(AccessApi, 'mayReadAs').mockResolvedValue(true);
    await logic.notice(AVA, mention({ place: '/guild/weavers/board' }));
    expect(reads).not.toHaveBeenCalled();
    expect(filed()).toHaveLength(0);
  });

  it('a direct message is no path: its recipient is told, never asked of readersOf (the drive, W5)', async () => {
    const readers = vi.mocked(AccessApi.readersOf);
    readers.mockClear();
    await logic.notice(AVA, mention({ place: `dm:${BO}`, placeWords: 'a direct message' }));
    expect(readers).not.toHaveBeenCalled();
    expect(filed()).toHaveLength(1);
    expect(filed()[0]).toMatchObject({ kind: 'mention', place: `dm:${BO}` });
  });

  it('a reader of the board is still told', async () => {
    vi.mocked(PlayerApi.findAvatarByPlayerId).mockReturnValue(holder(AVA) as never);
    vi.spyOn(AccessApi, 'mayReadAs').mockResolvedValue(true);
    await logic.notice(AVA, mention({ place: '/guild/weavers/board' }));
    expect(filed()).toHaveLength(1);
    expect(filed()[0]).toMatchObject({ kind: 'mention', place: '/guild/weavers/board' });
  });
});

describe('⭐ the listing, the marks, the bounds (G8, G10)', () => {
  it('inbox read <#> names the listing’s number, newest first; all marks every unread one', async () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(1_000);
    await logic.notice(AVA, mention({ fromWords: 'Old' }));
    now.mockReturnValue(2_000);
    await logic.notice(AVA, mention({ kind: 'reply', fromWords: 'Wren', placeWords: 'tavern-talk' }));
    const listed = await logic.inboxOf(holder(AVA));
    expect(listed.map((n) => n.line())).toEqual([
      'Wren replied to your post in tavern-talk',
      'Old mentioned you in #floor',
    ]);
    expect(await logic.markInboxRead(holder(AVA), 2)).toBe(1);
    const after = await logic.inboxOf(holder(AVA));
    expect(after.map((n) => n.isUnread())).toEqual([true, false]);
    expect(await logic.markInboxRead(holder(AVA), 9)).toBe(0);
    expect(await logic.markInboxRead(holder(AVA), 'all')).toBe(1);
    expect((await logic.inboxOf(holder(AVA))).every((n) => !n.isUnread())).toBe(true);
  });

  it('keeps the newest 500, and drops a read notice older than 30 days', async () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(0);
    await logic.notice(AVA, mention({ fromWords: 'Ancient' }));
    await logic.markInboxRead(holder(AVA), 'all');
    now.mockReturnValue(31 * 24 * 3600 * 1000);
    await logic.notice(AVA, mention({ fromWords: 'Fresh' }));
    // An absent person's inbox is kept to its bounds when it is read.
    await logic.inboxOf(holder(AVA));
    expect(filed().map((n) => n.fromWords)).toEqual(['Fresh']);
    vi.mocked(DocumentApi.listKept).mockClear();
    for (let i = 0; i < 505; i++) await logic.notice(AVA, mention({ fromWords: `P${i}` }));
    // ⭐ Kept to its bound as it files, by number — never listed while she is away.
    expect(filed()).toHaveLength(500);
    expect(vi.mocked(DocumentApi.listKept)).not.toHaveBeenCalled();
    await logic.inboxOf(holder(AVA));
    expect(filed()).toHaveLength(500);
    expect(filed().map((n) => n.fromWords)).not.toContain('Fresh');
  });

  it('the digest counts the unread by kind, and is silent when none', async () => {
    expect(await logic.inboxDigest(holder(AVA))).toBeNull();
    await logic.notice(AVA, mention());
    await logic.notice(AVA, mention({ kind: 'mass' }));
    await logic.notice(AVA, mention({ kind: 'reply' }));
    await logic.notice(AVA, mention({ kind: 'followed', thread: 'a', threadTitle: 'A' }));
    await logic.notice(AVA, mention({ kind: 'followed', thread: 'b', threadTitle: 'B' }));
    const line = await logic.inboxDigest(holder(AVA));
    expect(Mml.flatten(line!.toString())).toBe(
      'While you were away: 2 mentions, 1 reply, 2 followed threads with new posts — inbox.',
    );
    expect(await logic.inboxState(holder(AVA))).toEqual({ unread: 5, mentions: 3 });
  });
});

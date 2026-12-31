/**
 * ⭐ The notifications card (the inbox build): one card for `inbox` and
 * `notifications`, kept current by `NotificationsSource` while it is open, and
 * private, so a streamer's screen shows its title alone.
 */
import '../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotificationsAnswer } from '@saxonberg/types';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import { CardApi } from '../card';
import { StuffApi } from '../stuff';
import { EventApi } from '../event';
import { SubscriptionApi } from '../subscription';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import NotificationsSource from '../../platform/idea/source/NotificationsSource';
import { makeContext, makeHarness } from './card-harness';

const answerOf = (shows: 'inbox' | 'phone', texts: string[]): NotificationsAnswer => ({
  shows,
  inbox: {
    waiting: [],
    entries: texts.map((text, i) => ({ n: i + 1, text, at: 1, unread: true, reads: `inbox read ${i + 1}` })),
    readsAll: 'inbox read all',
  },
  phone: { entries: [], readsAll: 'notifications read all', apps: [], more: 'apps' },
});

describe('the notifications card', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    EventApi._clearAllForTesting();
    SubscriptionApi._clearAllForTesting();
    CardApi._clearAllForTesting();
  });
  afterEach(() => vi.restoreAllMocks());

  it('⭐ is live and private as it opens, one card for both verbs, and is sent what moved and nothing else', async () => {
    const h = await makeHarness();
    makeStuffAtPath(() => new NotificationsSource(), SUBSCRIPTION_SOURCES.notifications);
    let texts = ['Your bill 7 is law.'];
    const read = vi.spyOn(h.avatar, 'notificationsCard').mockImplementation(async (shows) => answerOf(shows, texts));
    const open = (verb: string, shows: 'inbox' | 'phone'): string | null =>
      CardApi.open(makeContext(h, { commandText: verb, verbs: [verb], opensCard: 'notifications' }), 'notifications', {
        key: 'notifications',
        payload: { kind: 'notifications', answer: answerOf(shows, texts) },
        params: { shows },
      });
    const sentTo = (id: string) => h.ofType('subscription-delta').filter((e) => e.subscriptionId === id);

    const id = open('inbox', 'inbox')!;
    expect(h.ofType('card-opened')[0]).toMatchObject({ live: true, pinned: true, private: true });
    await vi.waitFor(() => expect(read).toHaveBeenCalledWith('inbox'));

    texts = ['Your bill 7 is law.', 'Your bill 8 is law.'];
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.notifications, h.avatar as never);
    await vi.waitFor(() => expect(sentTo(id)).toHaveLength(1));
    const [change] = sentTo(id)[0]!.changes as { key: string; fields: NotificationsAnswer }[];
    expect(change!.key).toBe('answer');
    expect(change!.fields.inbox.entries).toHaveLength(2);

    // Something waits on somebody: every open card reads its own again, and only one that moved is sent.
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.notifications, null);
    await new Promise((r) => setTimeout(r, 20));
    expect(sentTo(id)).toHaveLength(1);

    expect(open('notifications', 'phone')).toBe(id);
    const touched = h.ofType('card-touched').at(-1)!;
    expect((touched.payload as { answer: NotificationsAnswer }).answer.shows).toBe('phone');
    await vi.waitFor(() => expect(read).toHaveBeenLastCalledWith('phone'));

    // Closed, it asks for nothing.
    h.interactive.closeCard(id, 'dismissed');
    read.mockClear();
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.notifications, h.avatar as never);
    await new Promise((r) => setTimeout(r, 20));
    expect(read).not.toHaveBeenCalled();
  });
});

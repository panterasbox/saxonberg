/**
 * KickRelayReader — the presence-gated webhook-subscription worker, over
 * an injected mock `KickClient`. Covers the subscribe/unsubscribe edges
 * (idempotency + the broadcasterId→subscriptionId map), the verified-
 * inbound normalization down-call (`StreamApi.dispatchInbound('kick', …)`),
 * malformed-payload drops, and the resolve/isConfigured forwards.
 */

import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
  type MockInstance,
} from 'vitest';
import { KickRelayReader } from '../KickRelayReader';
import type { KickClient } from '../KickClient';
import { StreamApi } from '../../mud/api/stream';

function makeMockClient(over?: Partial<{
  isConfigured: boolean;
  resolveSlug: (s: string) => Promise<unknown>;
  createFails: boolean;
}>): {
  client: KickClient;
  created: string[];
  deleted: string[][];
} {
  const created: string[] = [];
  const deleted: string[][] = [];
  let counter = 0;
  const client = {
    isConfigured: () => over?.isConfigured ?? true,
    resolveSlug:
      over?.resolveSlug ??
      (async () => ({ broadcasterId: '123', slug: 'xqc' })),
    createSubscriptions: async (broadcasterId: string) => {
      if (over?.createFails) throw new Error('create failed');
      created.push(broadcasterId);
      return { ids: [`sub-${++counter}`] };
    },
    deleteSubscriptions: async (ids: string[]) => {
      deleted.push(ids);
    },
  } as unknown as KickClient;
  return { client, created, deleted };
}

function chatEvent(over?: Record<string, unknown>): Record<string, unknown> {
  return {
    broadcaster: { user_id: 123 },
    sender: { user_id: 456, username: 'fan' },
    content: 'nice',
    ...over,
  };
}

describe('KickRelayReader', () => {
  let dispatch: MockInstance<typeof StreamApi.dispatchInbound>;

  beforeEach(() => {
    dispatch = vi
      .spyOn(StreamApi, 'dispatchInbound')
      .mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('isConfigured + resolveSlug forward to the client', async () => {
    const { client } = makeMockClient();
    const reader = KickRelayReader.forTest(client);
    expect(reader.isConfigured()).toBe(true);
    expect(await reader.resolveSlug('xqc')).toEqual({
      broadcasterId: '123',
      slug: 'xqc',
    });
  });

  it('subscribe creates once (idempotent) and stashes the id', async () => {
    const { client, created } = makeMockClient();
    const reader = KickRelayReader.forTest(client);
    await reader.subscribe('123');
    await reader.subscribe('123');
    expect(created).toEqual(['123']);
  });

  it('unsubscribe deletes by the stashed id; repeat is a no-op', async () => {
    const { client, deleted } = makeMockClient();
    const reader = KickRelayReader.forTest(client);
    await reader.subscribe('123');
    reader.unsubscribe('123');
    reader.unsubscribe('123');
    expect(deleted).toEqual([['sub-1']]);
    // The map entry is gone — a re-subscribe creates a fresh one.
    await reader.subscribe('123');
    reader.unsubscribe('123');
    expect(deleted).toEqual([['sub-1'], ['sub-2']]);
  });

  it('a create failure is logged, not thrown; no id stashed', async () => {
    const { client, deleted } = makeMockClient({ createFails: true });
    const reader = KickRelayReader.forTest(client);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await reader.subscribe('123');
    expect(err).toHaveBeenCalled();
    reader.unsubscribe('123');
    expect(deleted).toEqual([]);
  });

  it('handleInbound normalizes a chat event → dispatchInbound', () => {
    const { client } = makeMockClient();
    const reader = KickRelayReader.forTest(client);
    reader.handleInbound(chatEvent());
    expect(dispatch).toHaveBeenCalledWith('kick', {
      channelKey: '123',
      senderUserId: '456',
      senderLogin: 'fan',
      senderDisplay: 'fan',
      text: 'nice',
    });
  });

  it('handleInbound falls back to channel_slug for the sender name', () => {
    const { client } = makeMockClient();
    const reader = KickRelayReader.forTest(client);
    reader.handleInbound(
      chatEvent({ sender: { user_id: 456, channel_slug: 'fan-slug' } })
    );
    expect(dispatch).toHaveBeenCalledWith(
      'kick',
      expect.objectContaining({ senderLogin: 'fan-slug' })
    );
  });

  it('malformed payloads drop without dispatch', () => {
    const { client } = makeMockClient();
    const reader = KickRelayReader.forTest(client);
    reader.handleInbound(null);
    reader.handleInbound('nope');
    reader.handleInbound(chatEvent({ content: '' }));
    reader.handleInbound(chatEvent({ broadcaster: {} }));
    expect(dispatch).not.toHaveBeenCalled();
  });
  describe('⭐ support events (broadcast D10)', () => {
    const settle = () => new Promise((r) => setTimeout(r, 0));
    const broadcaster = { user_id: 123, channel_slug: 'bobalu' };

    it('a follow, a new sub, a renewal and gifted subs normalize to the support intake', async () => {
      const support = vi.spyOn(StreamApi, 'dispatchSupport').mockResolvedValue(undefined);
      const reader = KickRelayReader.forTest(makeMockClient().client);
      reader.handleWebhook('channel.followed', { broadcaster, follower: { user_id: 7, username: 'heron', is_anonymous: false } });
      reader.handleWebhook('channel.subscription.new', { broadcaster, subscriber: { user_id: 8, username: 'plover' }, duration: 1 });
      reader.handleWebhook('channel.subscription.renewal', { broadcaster, subscriber: { user_id: 8, username: 'plover' }, duration: 6 });
      reader.handleWebhook('channel.subscription.gifts', {
        broadcaster,
        gifter: { user_id: 9, username: 'egret', is_anonymous: false },
        giftees: [{ user_id: 1 }, { user_id: 2 }, { user_id: 3 }],
      });
      await settle();
      expect(support.mock.calls.map((c) => c[1])).toEqual([
        { channelKey: '123', kind: 'follow', supporterId: '7', supporterDisplay: 'heron' },
        // A money event carries `money` (capital-faucet W2): Kick sends no amount; the split row prices it.
        { channelKey: '123', kind: 'sub', supporterId: '8', supporterDisplay: 'plover', money: {} },
        { channelKey: '123', kind: 'sub', supporterId: '8', supporterDisplay: 'plover', money: {}, months: 6 },
        { channelKey: '123', kind: 'gift', supporterId: '9', supporterDisplay: 'egret', money: {}, count: 3 },
      ]);
      expect(support.mock.calls.every((c) => c[0] === 'kick')).toBe(true);
      expect(dispatch).not.toHaveBeenCalled();
    });

    it('a chat line still goes to the chat intake; an unknown type or a payload with no channel drops', async () => {
      const support = vi.spyOn(StreamApi, 'dispatchSupport').mockResolvedValue(undefined);
      const reader = KickRelayReader.forTest(makeMockClient().client);
      reader.handleWebhook('chat.message.sent', chatEvent());
      reader.handleWebhook('kicks.gifted', { broadcaster, sender: { user_id: 1 } });
      reader.handleWebhook('channel.followed', { follower: { user_id: 7, username: 'heron' } });
      await settle();
      expect(dispatch).toHaveBeenCalledTimes(1);
      expect(support).not.toHaveBeenCalled();
    });

    it('an anonymous gifter reaches the intake with no one to name (the logic drops it)', async () => {
      const support = vi.spyOn(StreamApi, 'dispatchSupport').mockResolvedValue(undefined);
      const reader = KickRelayReader.forTest(makeMockClient().client);
      reader.handleWebhook('channel.subscription.gifts', { broadcaster, gifter: null, giftees: [{ user_id: 1 }] });
      await settle();
      expect(support.mock.calls[0]?.[1]).toEqual({ channelKey: '123', kind: 'gift', supporterId: '', supporterDisplay: '', money: {}, count: 1 });
    });
  });
});

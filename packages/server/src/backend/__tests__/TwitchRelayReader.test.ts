/**
 * TwitchRelayReader — the moderation half of the reader (moderation-go-live
 * D10): one notification of each of the three chat types goes where it
 * belongs (a line to the relay's intake with its `message_id` kept; a
 * delete and a cleared chatter to the retraction), anything else is
 * dropped; and a tuned channel subscribes all three types.
 */

import '../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { TwitchRelayReader } from '../TwitchRelayReader';
import { TwitchClient } from '../TwitchClient';
import { TwitchProfile } from '../../mud/lib/identity/TwitchProfile';
import { StreamApi } from '../../mud/api/stream';
import { ExecutionContextApi } from '../../mud/api/execution-context';

/** The runRoot the reader plants is async; let it settle. */
const settle = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('TwitchRelayReader — the three chat notifications', () => {
  it('⭐ a line reaches the intake with its message id kept', async () => {
    const inbound = vi.spyOn(StreamApi, 'dispatchInbound').mockResolvedValue();
    TwitchRelayReader.get().onNotification({
      subscriptionType: 'channel.chat.message',
      event: {
        broadcaster_user_id: 'b-1',
        chatter_user_id: 'c-1',
        chatter_user_login: 'chatty',
        chatter_user_name: 'Chatty',
        message_id: 'm-1',
        message: { text: 'hello' },
      },
    });
    await settle();
    expect(inbound).toHaveBeenCalledWith('twitch', {
      channelKey: 'b-1',
      senderUserId: 'c-1',
      senderLogin: 'chatty',
      senderDisplay: 'Chatty',
      text: 'hello',
      messageId: 'm-1',
    });
  });

  it('⭐ a delete retracts one line by its id; a cleared chatter retracts by who', async () => {
    const retract = vi.spyOn(StreamApi, 'retractInbound').mockResolvedValue(1);
    const reader = TwitchRelayReader.get();
    reader.onNotification({
      subscriptionType: 'channel.chat.message_delete',
      event: { broadcaster_user_id: 'b-1', target_user_id: 'c-1', message_id: 'm-1' },
    });
    reader.onNotification({
      subscriptionType: 'channel.chat.clear_user_messages',
      event: { broadcaster_user_id: 'b-1', target_user_id: 'c-1' },
    });
    await settle();
    expect(retract).toHaveBeenNthCalledWith(1, 'twitch', { kind: 'message', channelKey: 'b-1', messageId: 'm-1' });
    expect(retract).toHaveBeenNthCalledWith(2, 'twitch', { kind: 'chatter', channelKey: 'b-1', chatterId: 'c-1' });
  });

  it('anything else — or a notification missing its keys — is dropped', async () => {
    const inbound = vi.spyOn(StreamApi, 'dispatchInbound').mockResolvedValue();
    const retract = vi.spyOn(StreamApi, 'retractInbound').mockResolvedValue(0);
    const reader = TwitchRelayReader.get();
    reader.onNotification({ subscriptionType: 'channel.follow', event: { broadcaster_user_id: 'b-1' } });
    reader.onNotification({ subscriptionType: 'channel.chat.message_delete', event: { broadcaster_user_id: 'b-1' } });
    reader.onNotification({ subscriptionType: 'channel.chat.clear_user_messages', event: { target_user_id: 'c-1' } });
    await settle();
    expect(inbound).not.toHaveBeenCalled();
    expect(retract).not.toHaveBeenCalled();
  });

  it('⭐ the chat notices normalize to support; a community gift counts once (broadcast D10)', async () => {
    const support = vi.spyOn(StreamApi, 'dispatchSupport').mockResolvedValue();
    const reader = TwitchRelayReader.get();
    const chatter = { broadcaster_user_id: 'b-1', chatter_user_id: 'c-1', chatter_user_login: 'heron', chatter_user_name: 'Heron', chatter_is_anonymous: false };
    const notice = (notice_type: string, body: Record<string, unknown>) =>
      reader.onNotification({ subscriptionType: 'channel.chat.notification', event: { ...chatter, notice_type, [notice_type]: body } });
    notice('sub', { sub_tier: '1000', is_prime: false, duration_months: 1 });
    notice('sub', { sub_tier: '1000', is_prime: true, duration_months: 1 });
    notice('resub', { cumulative_months: 6, duration_months: 1, sub_tier: '1000' });
    notice('sub_gift', { duration_months: 1, recipient_user_id: 'r-1', community_gift_id: null });
    notice('community_sub_gift', { id: 'cg-1', total: 8, sub_tier: '1000' });
    notice('sub_gift', { duration_months: 1, recipient_user_id: 'r-2', community_gift_id: 'cg-1' });
    notice('raid', { user_id: 'r-9', user_name: 'OtherShow', user_login: 'othershow', viewer_count: 42 });
    notice('announcement', { color: 'BLUE' });
    await settle();
    expect(support.mock.calls.map((c) => c[1])).toEqual([
      // The money rides along raw (capital-faucet W2): the tier, and Prime.
      { channelKey: 'b-1', kind: 'sub', supporterId: 'c-1', supporterDisplay: 'Heron', money: { tier: '1000' } },
      { channelKey: 'b-1', kind: 'sub', supporterId: 'c-1', supporterDisplay: 'Heron', money: { tier: '1000', prime: true } },
      { channelKey: 'b-1', kind: 'sub', supporterId: 'c-1', supporterDisplay: 'Heron', money: { tier: '1000' }, months: 6 },
      { channelKey: 'b-1', kind: 'gift', supporterId: 'c-1', supporterDisplay: 'Heron', money: {}, count: 1 },
      { channelKey: 'b-1', kind: 'gift', supporterId: 'c-1', supporterDisplay: 'Heron', money: { tier: '1000' }, count: 8 },
      { channelKey: 'b-1', kind: 'raid', supporterId: 'r-9', supporterDisplay: 'OtherShow', count: 42 },
    ]);
  });

  it('⭐ a cheer is bits support AND still a relayed line; a line with no cheer is only a line', async () => {
    const inbound = vi.spyOn(StreamApi, 'dispatchInbound').mockResolvedValue();
    const support = vi.spyOn(StreamApi, 'dispatchSupport').mockResolvedValue();
    const line = { broadcaster_user_id: 'b-1', chatter_user_id: 'c-1', chatter_user_login: 'heron', chatter_user_name: 'Heron', message_id: 'm-1', message: { text: 'Cheer100 great show' } };
    TwitchRelayReader.get().onNotification({ subscriptionType: 'channel.chat.message', event: { ...line, cheer: { bits: 100 } } });
    TwitchRelayReader.get().onNotification({ subscriptionType: 'channel.chat.message', event: { ...line, message_id: 'm-2', cheer: null } });
    await settle();
    expect(inbound).toHaveBeenCalledTimes(2);
    expect(support).toHaveBeenCalledTimes(1);
    expect(support).toHaveBeenCalledWith('twitch', { channelKey: 'b-1', kind: 'bits', supporterId: 'c-1', supporterDisplay: 'Heron', count: 100, money: {}, eventId: 'm-1' });
  });

  it('⭐ a tuned channel subscribes a line, a delete, a cleared chatter and the chat\'s notices', async () => {
    vi.useFakeTimers();
    const was = process.env.TWITCH_READER_USER_ID;
    process.env.TWITCH_READER_USER_ID = 'reader-1';
    vi.spyOn(TwitchProfile, 'findByTwitchUserId').mockResolvedValue({} as TwitchProfile);
    const client = TwitchClient.get();
    vi.spyOn(client, 'tokenFor').mockResolvedValue('reader-tok');
    const types: string[] = [];
    vi.spyOn(client, 'createSubscription').mockImplementation(async (opts) => {
      types.push(opts.type);
      expect(opts.condition).toEqual({ broadcaster_user_id: 'b-77', user_id: 'reader-1' });
      return { id: `sub-${types.length}` };
    });
    try {
      TwitchRelayReader.get().subscribe('b-77');
      await vi.advanceTimersByTimeAsync(2000);
      expect(types).toEqual([
        'channel.chat.message',
        'channel.chat.message_delete',
        'channel.chat.clear_user_messages',
        'channel.chat.notification',
      ]);
    } finally {
      if (was === undefined) delete process.env.TWITCH_READER_USER_ID;
      else process.env.TWITCH_READER_USER_ID = was;
    }
  });

  it('⭐ follows are told by the reader, oldest first, under its own root — the intake admits only the readers (D61)', async () => {
    const told: Array<{ id: string; system: string | null }> = [];
    vi.spyOn(StreamApi, 'dispatchSupport').mockImplementation(async (_s, n) => {
      told.push({ id: n.supporterId, system: ExecutionContextApi.actingSystem() });
    });
    await TwitchRelayReader.get().tellFollows('b-1', [{ id: 'f1', name: 'one' }, { id: 'f2', name: 'two' }]);
    expect(told).toEqual([
      { id: 'f1', system: 'twitch-relay' },
      { id: 'f2', system: 'twitch-relay' },
    ]);
  });
});

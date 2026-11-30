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

  it('⭐ a tuned channel subscribes a line, a delete and a cleared chatter', async () => {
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
      ]);
    } finally {
      if (was === undefined) delete process.env.TWITCH_READER_USER_ID;
      else process.env.TWITCH_READER_USER_ID = was;
    }
  });
});

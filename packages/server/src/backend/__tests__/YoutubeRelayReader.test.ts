/**
 * YoutubeRelayReader — the presence-gated per-liveChatId reader, over an
 * injected mock `YoutubeClient`. Covers subscribe→openStream, the inbound
 * down-call (`StreamApi.dispatchInbound('youtube', …)`), the stream-end
 * teardown (close + `StreamApi.dropChannel` auto-untune), unsubscribe, and
 * the resolve forwards.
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
import { YoutubeRelayReader } from '../YoutubeRelayReader';
import { YoutubeClient, type YoutubeInboundMessage } from '../YoutubeClient';
import { StreamApi } from '../../mud/api/stream';

interface OpenCapture {
  liveChatId: string;
  onMessage: (m: YoutubeInboundMessage) => void;
  onEnd: () => void;
}

function makeMockClient(over?: Partial<{
  isConfigured: boolean;
  resolveChannelId: (r: string) => Promise<string | 'unknown'>;
  resolveLiveChatId: (r: string) => Promise<unknown>;
}>): { client: YoutubeClient; opened: OpenCapture[]; closed: string[] } {
  const opened: OpenCapture[] = [];
  const closed: string[] = [];
  const client = {
    isConfigured: () => over?.isConfigured ?? true,
    resolveChannelId:
      over?.resolveChannelId ?? (async () => 'UC-x' as const),
    resolveLiveChatId:
      over?.resolveLiveChatId ?? (async () => ({ liveChatId: 'lc-1' })),
    openStream: async (
      liveChatId: string,
      handlers: {
        onMessage: (m: YoutubeInboundMessage) => void;
        onEnd: () => void;
      },
    ) => {
      opened.push({ liveChatId, ...handlers });
      return true;
    },
    closeStream: (liveChatId: string) => {
      closed.push(liveChatId);
    },
  } as unknown as YoutubeClient;
  return { client, opened, closed };
}

describe('YoutubeRelayReader', () => {
  let dispatch: MockInstance<typeof StreamApi.dispatchInbound>;
  let dropChannel: MockInstance<typeof StreamApi.dropChannel>;

  beforeEach(() => {
    dispatch = vi
      .spyOn(StreamApi, 'dispatchInbound')
      .mockResolvedValue(undefined);
    dropChannel = vi
      .spyOn(StreamApi, 'dropChannel')
      .mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('isConfigured + resolves forward to the client', async () => {
    const { client } = makeMockClient();
    const reader = YoutubeRelayReader.forTest(client);
    expect(reader.isConfigured()).toBe(true);
    expect(await reader.resolveChannelId('@mkbhd')).toBe('UC-x');
    expect(await reader.resolveChannel('@mkbhd')).toEqual({
      liveChatId: 'lc-1',
    });
  });

  it('subscribe opens a stream; inbound lines down-call dispatchInbound', async () => {
    const { client, opened } = makeMockClient();
    const reader = YoutubeRelayReader.forTest(client);
    await reader.subscribe('lc-1');
    expect(opened).toHaveLength(1);
    opened[0]!.onMessage({
      authorChannelId: 'a1',
      authorName: 'fan',
      text: 'nice',
    });
    expect(dispatch).toHaveBeenCalledWith('youtube', {
      channelKey: 'lc-1',
      senderUserId: 'a1',
      senderLogin: 'fan',
      senderDisplay: 'fan',
      text: 'nice',
    });
  });

  it('stream-end closes the read and auto-untunes (dropChannel)', async () => {
    const { client, opened, closed } = makeMockClient();
    const reader = YoutubeRelayReader.forTest(client);
    await reader.subscribe('lc-1');
    opened[0]!.onEnd();
    expect(closed).toContain('lc-1');
    expect(dropChannel).toHaveBeenCalledWith('youtube', 'lc-1');
  });

  it('unsubscribe closes the read', async () => {
    const { client, closed } = makeMockClient();
    const reader = YoutubeRelayReader.forTest(client);
    reader.unsubscribe('lc-1');
    expect(closed).toContain('lc-1');
  });
  describe('⭐ support items (broadcast D10)', () => {
    const settle = () => new Promise((r) => setTimeout(r, 0));
    const author = { channelId: 'UC-fan', displayName: 'Fan' };

    it('snippet.type names the support: membership, milestone, gifting, Super Chat and Super Sticker', () => {
      const items = [
        { snippet: { type: 'newSponsorEvent', displayMessage: 'Welcome!', newSponsorDetails: { memberLevelName: 'Patron' } }, authorDetails: author },
        { snippet: { type: 'memberMilestoneChatEvent', memberMilestoneChatDetails: { memberMonth: 6 } }, authorDetails: author },
        { snippet: { type: 'membershipGiftingEvent', membershipGiftingDetails: { giftMembershipsCount: 5 } }, authorDetails: author },
        { id: 'yt-1', snippet: { type: 'superChatEvent', displayMessage: '$5.00 from Fan: hi', superChatDetails: { amountMicros: '5000000', currency: 'USD' } }, authorDetails: author },
        { snippet: { type: 'superStickerEvent', superStickerDetails: { amountMicros: '1000000000', currency: 'JPY' } }, authorDetails: author },
      ];
      // The money rides along raw (capital-faucet W2); the item id names the event.
      expect(items.map((i) => YoutubeClient.normalizeItem(i)?.support)).toEqual([
        { kind: 'member', money: { level: 'Patron' } },
        { kind: 'member', months: 6, money: {} },
        { kind: 'gift', count: 5, money: {} },
        { kind: 'superchat', money: { amountMicros: 5_000_000, currency: 'USD' }, eventId: 'yt-1' },
        { kind: 'superchat', money: { amountMicros: 1_000_000_000, currency: 'JPY', sticker: true } },
      ]);
    });

    it('an ordinary line carries no support; an item with neither text nor support is nothing', () => {
      expect(YoutubeClient.normalizeItem({ snippet: { type: 'textMessageEvent', displayMessage: 'hi' }, authorDetails: author }))
        .toEqual({ authorChannelId: 'UC-fan', authorName: 'Fan', text: 'hi' });
      expect(YoutubeClient.normalizeItem({ snippet: { type: 'giftMembershipReceivedEvent' }, authorDetails: author })).toBeNull();
      expect(YoutubeClient.normalizeItem(null)).toBeNull();
    });

    it('a support item down-calls dispatchSupport; its text, when it has one, still relays', async () => {
      const support = vi.spyOn(StreamApi, 'dispatchSupport').mockResolvedValue(undefined);
      const { client, opened } = makeMockClient();
      const reader = YoutubeRelayReader.forTest(client);
      await reader.subscribe('lc-1');
      opened[0]!.onMessage({ authorChannelId: 'UC-fan', authorName: 'Fan', text: '', support: { kind: 'gift', count: 5 } });
      opened[0]!.onMessage({ authorChannelId: 'UC-fan', authorName: 'Fan', text: '$5 hi', support: { kind: 'superchat' } });
      await settle();
      expect(support.mock.calls).toEqual([
        ['youtube', { channelKey: 'lc-1', kind: 'gift', supporterId: 'UC-fan', supporterDisplay: 'Fan', count: 5 }],
        ['youtube', { channelKey: 'lc-1', kind: 'superchat', supporterId: 'UC-fan', supporterDisplay: 'Fan' }],
      ]);
      expect(dispatch).toHaveBeenCalledTimes(1);
    });
  });
});

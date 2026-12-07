/**
 * StreamLogic — platform support events (broadcast D10). A support event on
 * a channel an overlay reads reaches each on-air host whose own channel it
 * is: a LINKED supporter is named by their Compact character (the full
 * alert); an unlinked one by their platform name, asked of the relay
 * filter first, with the platform for the door — and a refused name drops
 * the alert. Gifts from one gifter carry one burst key, so the queue plays
 * them as one; a follow is a crawl line and a count, never an alert; a
 * channel nobody broadcasts on, or a host off air, hears nothing.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { StreamApi } from '../../../../api/stream';
import { PlayerApi } from '../../../../api/player';
import { MixinApi } from '../../../../api/mixin';
import { SocialApi } from '../../../../api/social';
import { ModerationApi } from '../../../../api/moderation';
import { CompactApi } from '../../../../api/compact';
import { User } from '../../../../lib/identity/User';
import { TwitchProfile } from '../../../../lib/identity/TwitchProfile';
import { KickProfile } from '../../../../lib/identity/KickProfile';
import { GoogleProfile } from '../../../../lib/identity/GoogleProfile';
import { Refusal } from '../../../../lib/errors';
import { AlertQueue } from '../../../../lib/livestream/AlertQueue';
import type { AlertDraft } from '../../../../lib/livestream/AlertPreset';
import StreamRelay from '../../StreamRelay';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { SecurityError } from '../../../../lib/security/errors';
import type { NormalizedSupport } from '../../../../api/stream';

/** A platform event arrives as its reader tells it: under the reader's own root (D61). */
function asRelay(service: 'twitch' | 'youtube' | 'kick', n: NormalizedSupport): Promise<void> {
  return ExecutionContextApi.runRoot(null, `${service}.support`, () => StreamApi.dispatchSupport(service, n), {
    acting: { system: `${service}-relay` },
  });
}

const PROGRAM = '/platform/programs/support-show';

let raised: Array<{ draft: AlertDraft; burstKey: string | null }>;
let follows: Array<{ key: string; name: string }>;
let counts: Record<string, number>;
let asked: string[];
let phase: string;

beforeAll(() => {
  // One relay for the file (requireRelay caches the first it finds); the
  // overlay's reads have tuned the host's three channels.
  const relay = makeStuffAtPath(() => new StreamRelay(), '/platform/idea/StreamRelay');
  relay.addTuned('overlay:host', 'twitch', 'b-1', 'bobalu');
  relay.addTuned('overlay:host', 'kick', 'k-1', 'bobalu');
  relay.addTuned('overlay:host', 'youtube', 'lc-1', 'UC-bob');
  relay.addTuned('overlay:host', 'twitch', 'b-2', 'someoneelse');
  const programs = StreamApi.programs();
  programs.remember(
    PROGRAM,
    programs.parse(
      {
        owner: '/platform/agent/Avatar/host',
        feeds: {
          twitch: { channel: 'bobalu', provenBy: '', provenAt: 0 },
          kick: { channel: 'bobalu', provenBy: '', provenAt: 0 },
          youtube: { channel: 'UC-bob', provenBy: '', provenAt: 0 },
        },
      },
      PROGRAM,
    ),
  );
});

beforeEach(() => {
  raised = [];
  follows = [];
  counts = { players: 0, follows: 0, subs: 0 };
  asked = [];
  phase = 'live';
  const host = {
    getStreamerId: () => 'host',
    getStreamPhase: () => phase,
    getStreamProgram: () => PROGRAM,
    raiseAlert: (draft: AlertDraft, burstKey: string | null = null) => raised.push({ draft, burstKey }),
    offerCrawlFollow: (f: { key: string; name: string }) => follows.push(f),
    countForBroadcast: (what: string, n: number) => {
      counts[what] = (counts[what] ?? 0) + n;
    },
    // The stream is the person's Rodney's (broadcast W7): this fake is both.
    getHostedApps: () => [host],
    getHostedApp: (is: (a: unknown) => boolean) => (is(host) ? host : null),
  };
  vi.spyOn(SocialApi, 'online').mockReturnValue([host] as never);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((pid: string) => (pid === 'host' ? host : undefined) as never);
  vi.spyOn(MixinApi, 'isAetherHost').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isBroadcastHost').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isBroadcastRecorder').mockReturnValue(true);
  // One linked supporter on each platform; everyone else is unlinked.
  vi.spyOn(TwitchProfile, 'findByTwitchUserId').mockImplementation(async (id: string) =>
    (id === 'c-linked' ? { _id: 'tp-1' } : null) as never,
  );
  vi.spyOn(KickProfile, 'findByKickUserId').mockImplementation(async (id: string) =>
    (id === 'k-linked' ? { _id: 'kp-1' } : null) as never,
  );
  vi.spyOn(GoogleProfile, 'find').mockImplementation(async (q: Record<string, unknown>) =>
    (q.youtubeChannelId === 'UC-linked' ? [{ _id: 'gp-1' }] : []) as never,
  );
  vi.spyOn(User, 'find').mockImplementation(async (q: Record<string, unknown>) =>
    (q.twitchProfileId === 'tp-1' || q.kickProfileId === 'kp-1' || q.googleProfileId === 'gp-1' ? [{ _id: 'u-1' }] : []) as never,
  );
  vi.spyOn(User, 'findById').mockImplementation(async (id: string) =>
    (id === 'u-1' ? { compactCharacterId: () => 'p-heron' } : null) as never,
  );
  vi.spyOn(CompactApi, 'publicFaceOf').mockImplementation(async (pid: string) => (pid === 'p-heron' ? { name: 'BlueHeron' } : null));
  // The host's relay filter refuses one name.
  vi.spyOn(ModerationApi, 'admitExternal').mockImplementation(async (ask) => {
    asked.push(ask.text);
    return ask.text === 'rude_name' ? new Refusal('moderation-filtered', {}) : null;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('StreamApi.dispatchSupport', () => {
  it('⛔ nothing but a relay reader\'s own root tells the stream of support (D61)', () => {
    expect(() => StreamApi.dispatchSupport('twitch', { channelKey: 'b-1', kind: 'sub', supporterId: 'c-2', supporterDisplay: 'x' })).toThrow(SecurityError);
    expect(() =>
      ExecutionContextApi.runRoot(null, 'forged', () => StreamApi.dispatchSupport('twitch', { channelKey: 'b-1', kind: 'sub', supporterId: 'c-2', supporterDisplay: 'x' }), { acting: { system: 'boot' } }),
    ).toThrow(SecurityError);
    expect(raised).toEqual([]);
  });

  it('⭐ a linked Twitch sub names the character (the full alert), asks no filter, and counts a sub', async () => {
    await asRelay('twitch', { channelKey: 'b-1', kind: 'sub', supporterId: 'c-linked', supporterDisplay: 'blueheron_tv' });
    expect(raised).toEqual([{ draft: { kind: 'sub', linked: true, rehearsal: false, vars: { name: 'BlueHeron' } }, burstKey: null }]);
    expect(asked).toEqual([]);
    expect(counts.subs).toBe(1);
  });

  it('⭐ an unlinked sub names the platform name, after the filter, with the platform for the door; a resub its months', async () => {
    await asRelay('twitch', { channelKey: 'b-1', kind: 'sub', supporterId: 'c-2', supporterDisplay: 'blueheron_tv', months: 6 });
    expect(raised).toEqual([
      { draft: { kind: 'sub', linked: false, rehearsal: false, vars: { name: 'blueheron_tv', platform: 'Twitch', months: 6 } }, burstKey: null },
    ]);
    expect(asked).toEqual(['blueheron_tv']);
  });

  it('⚠ a name the host\'s filter refuses drops the alert, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await asRelay('twitch', { channelKey: 'b-1', kind: 'bits', supporterId: 'c-3', supporterDisplay: 'rude_name', count: 500 });
    expect(raised).toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('filter refused'));
  });

  it('⭐ gifts from one gifter share one burst key, so the queue plays them as ONE alert with their count', async () => {
    for (let i = 0; i < 8; i++) {
      await asRelay('twitch', { channelKey: 'b-1', kind: 'gift', supporterId: 'c-9', supporterDisplay: 'giver', count: 1 });
    }
    expect(raised).toHaveLength(8);
    // ⚠ The name is asked ONCE for the burst (D41): the filter counts every
    // ask against the gifter's chat allowance, so eight asks tripped its
    // repeat rule and dropped five gifts in the first drive.
    expect(asked).toEqual(['giver']);
    expect(new Set(raised.map((r) => r.burstKey))).toEqual(new Set(['gift:twitch:c-9']));
    expect(counts.subs).toBe(8);
    // The body's queue (AlertQueue) collapses them inside the window.
    const queue = new AlertQueue<AlertDraft>(10_000);
    const out = raised.flatMap((r, i) => queue.admit({ payload: r.draft, burstKey: r.burstKey, count: r.draft.count ?? 1 }, 1_000 + i));
    expect(out).toEqual([]);
    expect(queue.due(12_000)).toEqual([{ payload: raised[0]!.draft, count: 8 }]);
  });

  it('⚠ a burst arriving together shares ONE ask — the in-flight answer is kept, not only the settled one (D41)', async () => {
    await Promise.all(
      Array.from({ length: 8 }, () =>
        asRelay('twitch', { channelKey: 'b-1', kind: 'gift', supporterId: 'c-10', supporterDisplay: 'together', count: 1 }),
      ),
    );
    expect(raised).toHaveLength(8);
    expect(asked).toEqual(['together']);
  });

  it('a raid names its channel with its viewers — the same words either way, so never a character', async () => {
    await asRelay('twitch', { channelKey: 'b-1', kind: 'raid', supporterId: 'c-linked', supporterDisplay: 'OtherShow', count: 42 });
    expect(raised).toEqual([
      { draft: { kind: 'raid', linked: false, rehearsal: false, vars: { name: 'OtherShow', platform: 'Twitch' }, count: 42 }, burstKey: null },
    ]);
    expect(counts.subs).toBe(0);
  });

  it('⭐ Kick and YouTube resolve their links too (YouTube by the stepped-up channel)', async () => {
    await asRelay('kick', { channelKey: 'k-1', kind: 'sub', supporterId: 'k-linked', supporterDisplay: 'heron' });
    await asRelay('youtube', { channelKey: 'lc-1', kind: 'member', supporterId: 'UC-linked', supporterDisplay: 'Heron' });
    await asRelay('youtube', { channelKey: 'lc-1', kind: 'superchat', supporterId: 'UC-other', supporterDisplay: 'Fan' });
    expect(raised.map((r) => r.draft)).toEqual([
      { kind: 'sub', linked: true, rehearsal: false, vars: { name: 'BlueHeron' } },
      { kind: 'member', linked: true, rehearsal: false, vars: { name: 'BlueHeron' } },
      { kind: 'superchat', linked: false, rehearsal: false, vars: { name: 'Fan', platform: 'YouTube' } },
    ]);
  });

  it('⭐ a follow is a crawl line and a count — never an alert; an unlinked follower\'s name passes the filter', async () => {
    await asRelay('kick', { channelKey: 'k-1', kind: 'follow', supporterId: 'k-linked', supporterDisplay: 'heron' });
    await asRelay('kick', { channelKey: 'k-1', kind: 'follow', supporterId: 'k-5', supporterDisplay: 'plover' });
    await asRelay('kick', { channelKey: 'k-1', kind: 'follow', supporterId: 'k-6', supporterDisplay: 'rude_name' });
    expect(raised).toEqual([]);
    expect(follows).toEqual([
      { key: 'kick:k-linked', name: 'BlueHeron' },
      { key: 'kick:k-5', name: 'plover' },
    ]);
    expect(asked).toEqual(['plover', 'rude_name']);
    expect(counts.follows).toBe(3);
  });

  it('nobody hears a channel no overlay reads, another streamer\'s channel, or anything while off air', async () => {
    await asRelay('twitch', { channelKey: 'b-unknown', kind: 'sub', supporterId: 'c-2', supporterDisplay: 'x' });
    await asRelay('twitch', { channelKey: 'b-2', kind: 'sub', supporterId: 'c-2', supporterDisplay: 'x' });
    phase = 'offline';
    await asRelay('twitch', { channelKey: 'b-1', kind: 'sub', supporterId: 'c-2', supporterDisplay: 'x' });
    expect(raised).toEqual([]);
    expect(counts.subs).toBe(0);
  });

  it('⭐ an anonymous sub or gift is COUNTED, and only its alert dropped, with a warning (D61)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await asRelay('kick', { channelKey: 'k-1', kind: 'gift', supporterId: '', supporterDisplay: '', count: 3 });
    await asRelay('twitch', { channelKey: 'b-1', kind: 'sub', supporterId: '', supporterDisplay: '' });
    expect(raised).toEqual([]);
    expect(counts.subs).toBe(4);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no supporter to name'));
  });
});

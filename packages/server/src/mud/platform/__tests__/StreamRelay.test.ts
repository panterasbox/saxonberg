/**
 * StreamRelay — the pure-mutator, in-memory relay singleton (both
 * transports): addTuned / removeTuned / dropPlayer return the presence
 * edges (the Api bridge drives the reader's subscribe/unsubscribe off
 * them); plus the composite `(service, key)` table, the handle cache, echo
 * tag-and-suppress, send throttle, the deliver fanout to tuned-in ONLINE
 * players only, the `Events.RelayMessage` emit per delivered line, and the
 * overlay-sentinel guard on `whoTuned` / `tunedChannelsFor`. PlayerApi /
 * MessageApi / EventApi mocked.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '../../api/stuff';
import { PlayerApi } from '../../api/player';
import { MessageApi } from '../../api/message';
import { EventApi } from '../../api/event';
import { Events } from '../../lib/events';
import { Idea } from '../../lib/stuff/Idea';
import StreamRelay from '../idea/StreamRelay';
import { StreamLogic } from '../idea/api/StreamLogic';
import { ExecutionContextApi } from '../../api/execution-context';
import { makeStuff } from '../../lib/security/__tests__/test-setup';

/** As the relay's intake — the only caller of the retraction pair (D25). */
function asIntake<T>(fn: () => T): T {
  const intake = makeStuff(() => new StreamLogic());
  return ExecutionContextApi.runRoot(intake, 'test', fn, { acting: { system: 'test' } });
}
import type Avatar from '../../lib/character/Avatar';
import type { MessageFrame, RelaySpeaker } from '@saxonberg/types';

function avatar(
  sink?: (frame: MessageFrame) => void,
): Avatar {
  // Delivery is `avatar.onMessage(frame)` since the OO sweep, so the
  // avatar fake is the capture seam.
  return {
    getPresentation: () => 'someone',
    onMessage: (frame: MessageFrame) => sink?.(frame),
  } as unknown as Avatar;
}

describe('StreamRelay (pure-mutator, in-memory)', () => {
  let relay: StreamRelay;

  beforeEach(async () => {
    relay = await StuffApi.create(() => new StreamRelay());
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('addTuned returns the 0->1 edge once and caches the handle', () => {
    expect(relay.cachedKey('twitch', 'twitchdev')).toBeUndefined();
    // First tuner → 0->1 edge.
    expect(relay.addTuned('p1', 'twitch', 'b1', 'twitchdev')).toBe(true);
    expect(relay.cachedKey('twitch', 'twitchdev')).toBe('twitch:b1');
    expect(relay.resolveByHandle('twitch', 'twitchdev')).toEqual({
      service: 'twitch',
      key: 'b1',
      handle: 'twitchdev',
    });
    // Second tuner on the same channel → no edge.
    expect(relay.addTuned('p2', 'twitch', 'b1', 'twitchdev')).toBe(false);
    expect(relay.tunedChannelsFor('p1')).toEqual([
      { service: 'twitch', key: 'b1', handle: 'twitchdev' },
    ]);
    expect(relay.whoTuned('twitch', 'b1').sort()).toEqual(['p1', 'p2']);
  });

  it('the composite key keeps twitch + youtube channels distinct', () => {
    relay.addTuned('p1', 'twitch', 'b1', 'shared');
    relay.addTuned('p1', 'youtube', 'lc1', 'shared');
    expect(relay.whoTuned('twitch', 'b1')).toEqual(['p1']);
    expect(relay.whoTuned('youtube', 'lc1')).toEqual(['p1']);
    expect(relay.tunedChannelsFor('p1')).toHaveLength(2);
  });

  it('removeTuned reports the 1->0 edge + service/key', () => {
    relay.addTuned('p1', 'twitch', 'b1', 'twitchdev');
    relay.addTuned('p2', 'twitch', 'b1', 'twitchdev');
    // One of two leaves → not emptied.
    expect(relay.removeTuned('p1', 'twitch', 'twitchdev')).toEqual({
      ok: true,
      service: 'twitch',
      key: 'b1',
      emptied: false,
    });
    // Last one leaves → emptied (the 1->0 edge).
    expect(relay.removeTuned('p2', 'twitch', 'twitchdev')).toEqual({
      ok: true,
      service: 'twitch',
      key: 'b1',
      emptied: true,
    });
    // Unknown handle.
    expect(relay.removeTuned('p1', 'twitch', 'nope')).toEqual({
      ok: false,
      emptied: false,
    });
  });

  it('removeTuned folds the handle as addTuned does — a mixed-case YouTube channel id closes its read', () => {
    relay.addTuned(relay.overlaySentinelFor('p1'), 'youtube', 'chat-1', 'UCbwFounder');
    expect(relay.removeTuned(relay.overlaySentinelFor('p1'), 'youtube', 'UCbwFounder')).toEqual({
      ok: true,
      service: 'youtube',
      key: 'chat-1',
      emptied: true,
    });
  });

  it('dropPlayer returns the channels that emptied', () => {
    relay.addTuned('p1', 'twitch', 'b1', 'one');
    relay.addTuned('p2', 'twitch', 'b1', 'one'); // shared channel
    relay.addTuned('p1', 'twitch', 'b2', 'two'); // solo channel
    // p1 logs out: b2 empties (was solo), b1 stays (p2 still tuned).
    expect(relay.dropPlayer('p1')).toEqual([
      { service: 'twitch', key: 'b2', handle: 'two' },
    ]);
    expect(relay.whoTuned('twitch', 'b1')).toEqual(['p2']);
    expect(relay.whoTuned('twitch', 'b2')).toEqual([]);
  });

  it('the overlay sentinel counts for the edge but hides from queries', () => {
    // Sentinel opens the channel (0->1 edge) with no real player.
    expect(
      relay.addTuned(relay.overlaySentinelFor('p-owner'), 'twitch', 'b9', 'owner'),
    ).toBe(true);
    // ...but is invisible to who / list.
    expect(relay.whoTuned('twitch', 'b9')).toEqual([]);
    expect(relay.tunedChannelsFor(relay.overlaySentinelFor('p-owner'))).toEqual([]);
    // A real player joining does NOT re-fire the edge (already open).
    expect(relay.addTuned('p1', 'twitch', 'b9', 'owner')).toBe(false);
    expect(relay.whoTuned('twitch', 'b9')).toEqual(['p1']);
  });

  it('echo tag-and-suppress: consumed once, within TTL', () => {
    expect(relay.isEcho('u1', 'hi')).toBe(false);
    relay.noteEcho('u1', 'hi');
    expect(relay.isEcho('u1', 'hi')).toBe(true);
    expect(relay.isEcho('u1', 'hi')).toBe(false);
  });

  it('throttle shapes a burst rather than throwing', () => {
    const results = Array.from({ length: 7 }, () => relay.tryAcquireSend('p1'));
    expect(results.slice(0, 5).every((r) => r === true)).toBe(true);
    expect(results[5]).toBe(false);
  });

  it('deliver fans out to tuned-in ONLINE players + emits RelayMessage', () => {
    relay.addTuned('online', 'twitch', 'b1', 'twitchdev');
    relay.addTuned('offline', 'twitch', 'b1', 'twitchdev');

    const sent: Array<{ recipient: unknown; frame: MessageFrame }> = [];
    const onlineAvatar = avatar((frame) =>
      sent.push({ recipient: onlineAvatar, frame }),
    );
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((pid) =>
      pid === 'online' ? onlineAvatar : undefined,
    );
    const emitted: Array<{ name: string; payload: unknown }> = [];
    vi.spyOn(EventApi, 'emit').mockImplementation(
      (name: string, payload: unknown) => {
        emitted.push({ name, payload });
        return undefined as never;
      },
    );

    const speaker: RelaySpeaker = {
      kind: 'external',
      service: 'twitch',
      externalName: 'viewer',
    };
    relay.deliver('twitch', 'b1', 'twitchdev', speaker, 'hello world', false);

    expect(sent).toHaveLength(1); // offline player skipped
    expect(sent[0]!.recipient).toBe(onlineAvatar);
    expect(sent[0]!.frame.topic).toBe('speech.relay');
    expect(
      (sent[0]!.frame.payload as { speaker: RelaySpeaker }).speaker,
    ).toEqual(speaker);
    expect(relay.historyFor('twitch', 'b1')).toHaveLength(1);
    // One RelayMessage emit for the delivered line (the overlay seam).
    const relayEmits = emitted.filter((e) => e.name === Events.RelayMessage);
    expect(relayEmits).toHaveLength(1);
    expect(relayEmits[0]!.payload).toMatchObject({
      service: 'twitch',
      channelKey: 'b1',
      channelHandle: 'twitchdev',
      text: 'hello world',
    });
  });

  it('⭐ a chatter linked to a character here is that character to who knows them, and a chatter to everyone else, the overlay and the ring (sweep-2 D211)', () => {
    const played = makeStuff(() => new Idea());
    const told = new Map<string, MessageFrame>();
    const tuned = (id: string, recognized: boolean): Avatar => {
      relay.addTuned(id, 'twitch', 'b1', 'twitchdev');
      const a = avatar((frame) => void told.set(id, frame));
      return Object.assign(a, { stuffId: `body-${id}`, composeRosterRow: () => ({ recognized }) });
    };
    const bodies = new Map([['friend', tuned('friend', true)], ['stranger', tuned('stranger', false)]]);
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((pid) => bodies.get(pid));
    vi.spyOn(MessageApi, 'refOf').mockReturnValue({ stuffId: played.stuffId, displayName: 'Alys' });
    const emitted: unknown[] = [];
    vi.spyOn(EventApi, 'emit').mockImplementation((_name: string, payload: unknown) => void emitted.push(payload) as never);

    const chatter = { service: 'twitch', externalName: 'viewer42', externalId: '42' } as const;
    relay.deliver('twitch', 'b1', 'twitchdev', { kind: 'external-linked', ...chatter, ref: { stuffId: played.stuffId, displayName: 'Alys' } }, 'hi', false);

    const speakerOf = (f: MessageFrame | undefined): unknown => (f?.payload as { speaker: RelaySpeaker }).speaker;
    expect(speakerOf(told.get('friend'))).toMatchObject({ kind: 'external-linked', ref: { displayName: 'Alys' } });
    expect(speakerOf(told.get('stranger'))).toEqual({ kind: 'external', ...chatter });
    expect(speakerOf(relay.historyFor('twitch', 'b1')[0])).toEqual({ kind: 'external', ...chatter });
    expect(emitted).toEqual([expect.objectContaining({ speaker: { kind: 'external', ...chatter } })]);
  });

  it('⭐ a line posted from here prints its author\'s name and carries no body id, to a reader, the ring or the overlay (sweep-2 D234)', () => {
    relay.addTuned('p1', 'twitch', 'b1', 'twitchdev');
    const heard: MessageFrame[] = [];
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(avatar((f) => heard.push(f)));
    const emitted = vi.spyOn(EventApi, 'emit').mockImplementation(() => undefined as never);
    relay.deliver('twitch', 'b1', 'twitchdev', { kind: 'in-game', ref: { displayName: 'Alice' } }, 'hello', true);
    for (const said of [heard[0]!.payload, relay.historyFor('twitch', 'b1')[0]!.payload, emitted.mock.calls[0]![1]]) {
      expect(said).toMatchObject({ speaker: { kind: 'in-game', ref: { displayName: 'Alice' } } });
      expect(JSON.stringify(said)).not.toContain('stuffId');
    }
    expect(heard[0]!.body).toContain('Alice: hello');
  });

  it('a youtube deliver rides the speech.relay topic', () => {
    relay.addTuned('p1', 'youtube', 'lc1', 'mkbhd');
    const frames: MessageFrame[] = [];
    const av = avatar((f) => frames.push(f));
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(av);
    vi.spyOn(EventApi, 'emit').mockReturnValue(undefined as never);

    relay.deliver(
      'youtube',
      'lc1',
      'mkbhd',
      { kind: 'external', service: 'youtube', externalName: 'fan' },
      'nice',
      false,
    );
    expect(frames[0]!.topic).toBe('speech.relay');
  });

  it('⭐ a relayed line carries its platform id on the frame, the payload and the overlay event (D10)', () => {
    relay.addTuned('p1', 'twitch', 'b1', 'twitchdev');
    const frames: MessageFrame[] = [];
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(avatar((f) => frames.push(f)));
    const emitted: unknown[] = [];
    vi.spyOn(EventApi, 'emit').mockImplementation((_n: string, p: unknown) => {
      emitted.push(p);
      return undefined as never;
    });
    const speaker: RelaySpeaker = { kind: 'external', service: 'twitch', externalName: 'Viewer', externalId: 'c-1' };
    relay.deliver('twitch', 'b1', 'twitchdev', speaker, 'hi', false, 'twitch:m-1');
    expect(frames[0]!.meta?.relayId).toBe('twitch:m-1');
    expect((frames[0]!.payload as { relayId?: string }).relayId).toBe('twitch:m-1');
    expect(emitted[0]).toMatchObject({ relayId: 'twitch:m-1' });
    expect(relay.historyFor('twitch', 'b1')[0]!.meta?.relayId).toBe('twitch:m-1');
  });

  it('⭐ a chatter\'s lines are found by their platform id, and retracting replaces them — never removes', () => {
    relay.addTuned('p1', 'twitch', 'b1', 'twitchdev');
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(undefined);
    vi.spyOn(EventApi, 'emit').mockReturnValue(undefined as never);
    const a: RelaySpeaker = { kind: 'external', service: 'twitch', externalName: 'A', externalId: 'c-a' };
    const b: RelaySpeaker = { kind: 'external', service: 'twitch', externalName: 'B', externalId: 'c-b' };
    relay.deliver('twitch', 'b1', 'twitchdev', a, 'one', false, 'twitch:1');
    relay.deliver('twitch', 'b1', 'twitchdev', b, 'two', false, 'twitch:2');
    relay.deliver('twitch', 'b1', 'twitchdev', a, 'three', false, 'twitch:3');
    expect(asIntake(() => relay.relayIdsBy('twitch', 'b1', 'c-a'))).toEqual(['twitch:1', 'twitch:3']);
    expect(asIntake(() => relay.retractRelayed('twitch', 'b1', ['twitch:1', 'twitch:3'], '<em>removed by a moderator</em>'))).toBe(2);
    const ring = relay.historyFor('twitch', 'b1');
    expect(ring).toHaveLength(3);
    expect(ring.map((f) => f.body)).toEqual([
      '<em>removed by a moderator</em>',
      expect.stringContaining('two'),
      '<em>removed by a moderator</em>',
    ]);
    expect(ring[0]!.payload).toBeUndefined();
  });

  it('⭐ a retraction tells the tuned players\' screens and emits RelayRetracted with its channel — the mirror of deliver (D24)', () => {
    relay.addTuned('p1', 'twitch', 'b1', 'TwitchDev');
    relay.addTuned(relay.overlaySentinelFor('p9'), 'twitch', 'b1', 'TwitchDev');
    const tuned: unknown[] = [];
    const screen = { sendEnvelope: (e: unknown) => tuned.push(e) };
    const asked: string[] = [];
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(((id: string) => {
      asked.push(id);
      return id === 'p1' ? { getInteractives: () => new Set([screen]) } : undefined;
    }) as never);
    const emitted: Array<[string, unknown]> = [];
    vi.spyOn(EventApi, 'emit').mockImplementation((n: string, p: unknown) => {
      emitted.push([n, p]);
      return undefined as never;
    });
    asIntake(() => relay.retractRelayed('twitch', 'b1', ['twitch:1', 'twitch:2'], '<em>removed by a moderator</em>'));
    // The overlay sentinel is never a player; only the tuned player's screens hear it.
    expect(asked).toEqual(['p1']);
    expect(tuned).toEqual([
      { type: 'line-retracted', relayId: 'twitch:1', body: '<em>removed by a moderator</em>' },
      { type: 'line-retracted', relayId: 'twitch:2', body: '<em>removed by a moderator</em>' },
    ]);
    expect(emitted).toEqual([
      [
        Events.RelayRetracted,
        {
          service: 'twitch',
          channelKey: 'b1',
          channelHandle: 'twitchdev',
          relayIds: ['twitch:1', 'twitch:2'],
          body: '<em>removed by a moderator</em>',
        },
      ],
    ]);
  });

  it('a retraction on a channel nobody holds open tells nobody', () => {
    const emit = vi.spyOn(EventApi, 'emit').mockReturnValue(undefined as never);
    expect(asIntake(() => relay.retractRelayed('twitch', 'nowhere', ['twitch:1'], 'x'))).toBe(0);
    expect(emit).not.toHaveBeenCalled();
  });

  it('⛔ only the relay\'s intake may find or retract a chatter\'s lines (D25)', () => {
    expect(() => relay.relayIdsBy('twitch', 'b1', 'c-a')).toThrow(/denied/);
    expect(() => relay.retractRelayed('twitch', 'b1', ['twitch:1'], 'x')).toThrow(/denied/);
  });
});

/**
 * StreamLogic — the broadcast's reaction signal (broadcast D5): while a
 * streamer is on air (their numbers poll runs), each reaction delta's RISE
 * per act — summed by emote, never the absolute counts again — is noted
 * against their reaction watch, and a spike is written into their log as a
 * signal naming the emote that rose most. (Off air the body refuses the
 * mark itself — `BroadcastRecord.test.ts`.)
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import type { ReactionActState } from '@saxonberg/types';
import { StreamApi } from '../../../../api/stream';
import { PlayerApi } from '../../../../api/player';
import { MixinApi } from '../../../../api/mixin';
import { SocialApi } from '../../../../api/social';
import { StuffApi } from '../../../../api/stuff';
import { EventApi } from '../../../../api/event';
import { Stuff } from '../../../../lib/stuff/Stuff';
import EventRegistry from '../../registry/EventRegistry';
import { ReactionScopeDeltaEvent } from '../../../../lib/events/ReactionScopeDeltaEvent';

const T0 = Date.UTC(2026, 11, 5, 3, 0);

async function makeRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

function act(commandId: string, laughs: number, cheers = 0): ReactionActState {
  const buckets = [{ tag: 'laugh', emote: 'laugh', count: laughs }];
  if (cheers > 0) buckets.push({ tag: 'cheer', emote: 'cheer', count: cheers });
  return { commandId, subjectId: 's', scope: 'location:lounge', buckets, sample: [], total: laughs + cheers, aggregated: false };
}

/** Emit one delta and let its listeners run (delivery is queued). */
async function delta(acts: ReactionActState[]): Promise<void> {
  EventApi.emit(ReactionScopeDeltaEvent.KIND, { scope: 'location:lounge', acts });
  for (let i = 0; i < 10; i++) await Promise.resolve();
  await new Promise((r) => setImmediate(r));
}

describe('StreamLogic — the reaction signal', () => {
  let marks: Array<{ kind: string; signal: unknown }>;
  let onAir: boolean;
  let player: string;
  let seq = 0;

  // ⚠ One registry for the file: the logic installs its reaction listener
  // once per process, as it does in a running world.
  beforeAll(async () => {
    StuffApi.clearAll();
    EventApi._clearAllForTesting();
    await makeRegistry();
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T0);
    marks = [];
    onAir = true;
    seq += 1;
    player = `p-signal-${seq}`;
    const body = {
      isOnAir: () => onAir,
      getStreamProgram: () => null,
      getUser: () => null,
      loadControls: () => {},
      markMoment: async (kind: string, _label: unknown, signal: unknown) => {
        marks.push({ kind, signal });
        return { ok: true, facts: null };
      },
      // The stream is the person's Rodney's (broadcast W7): this fake is both.
      getHostedApps: () => [body],
      getHostedApp: (is: (a: unknown) => boolean) => (is(body) ? body : null),
    };
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((pid: string) =>
      (pid === player ? body : undefined) as never,
    );
    vi.spyOn(MixinApi, 'isAetherHost').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isBroadcastHost').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isBroadcastRecorder').mockReturnValue(true);
    vi.spyOn(SocialApi, 'online').mockReturnValue([]);
  });

  afterEach(() => {
    onAir = false;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const settle = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };

  it('notes each act\'s rise by emote and marks the spike, naming the emote that rose most', async () => {
    StreamApi.watchNumbers(player);
    vi.setSystemTime(T0 + 30_000);
    await delta([act('a1', 1)]);
    vi.setSystemTime(T0 + 150_000);
    // a1 rises by 1 (2 − 1, not 2 again); a2 is new: 9 laughs, 3 cheers.
    await delta([act('a1', 2), act('a2', 9, 3)]);
    await settle();
    expect(marks).toHaveLength(1);
    expect(marks[0]).toEqual({
      kind: 'signal',
      signal: expect.objectContaining({ source: 'reactions', count: 13, top: { label: 'laugh', count: 10 } }),
    });
  });

  it('marks nothing below the floor', async () => {
    StreamApi.watchNumbers(player);
    await delta([act('b0', 1)]);
    vi.setSystemTime(T0 + 150_000);
    await delta([act('b1', 2)]);
    expect(marks).toEqual([]);
  });
});

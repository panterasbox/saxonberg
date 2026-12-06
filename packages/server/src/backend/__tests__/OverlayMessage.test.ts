/**
 * The overlay principal's messages (broadcast D4): Rodney's `obs-status`
 * reaches the streamer's own body as anchors; a malformed report and any
 * other message from an overlay socket are dropped, and none of them runs
 * anything.
 */

import "../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { handleOverlayMessage } from '../inbound/overlay';
import { PlayerApi } from '../../mud/api/player';
import { MixinApi } from '../../mud/api/mixin';
import type { InboundClientMessage } from '../inbound';

const msg = (m: Record<string, unknown>): InboundClientMessage => m as unknown as InboundClientMessage;

describe('handleOverlayMessage', () => {
  let noted: Array<{ who: string; status: unknown }>;
  let ran: string[];

  beforeEach(() => {
    noted = [];
    ran = [];
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(MixinApi, 'isBroadcastRecorder').mockReturnValue(true);
    // The OBS report goes to the person's Rodney (broadcast W7), on their line.
    vi.spyOn(MixinApi, 'isAetherHost').mockReturnValue(true);
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((pid: string) =>
      pid === 'pa' || pid === 'pb'
        ? ({
            getHostedApps: () => [{ noteObs: (status: unknown) => noted.push({ who: pid, status }) }],
            executeCommand: async (text: string) => {
              ran.push(text);
            },
          } as never)
        : undefined,
    );
  });

  afterEach(() => vi.restoreAllMocks());

  it("hands an obs-status to the token's own streamer", () => {
    handleOverlayMessage('o1', 'pa', msg({
      type: 'obs-status', recording: true, recordMs: 205_000, streaming: true, streamMs: 270_000,
    }));
    expect(noted).toEqual([
      { who: 'pa', status: { recording: true, recordMs: 205_000, streaming: true, streamMs: 270_000 } },
    ]);
  });

  it('takes a report that is not recording, with null times', () => {
    handleOverlayMessage('o1', 'pa', msg({ type: 'obs-status', recording: false, recordMs: null, streaming: false, streamMs: null }));
    expect(noted).toHaveLength(1);
  });

  it('drops a malformed report', () => {
    for (const bad of [
      { type: 'obs-status' },
      { type: 'obs-status', recording: 'yes', recordMs: 1, streaming: true, streamMs: 1 },
      { type: 'obs-status', recording: true, recordMs: -5, streaming: true, streamMs: 1 },
      { type: 'obs-status', recording: true, recordMs: 1, streaming: true, streamMs: 'x' },
    ]) {
      handleOverlayMessage('o1', 'pa', msg(bad));
    }
    expect(noted).toEqual([]);
  });

  it('⚠ drops anything else — an overlay runs no command', () => {
    handleOverlayMessage('o1', 'pa', msg({ type: 'command', payload: { command: 'rodney mark' } }));
    handleOverlayMessage('o1', 'pa', msg({ type: 'subscribe', source: '/x' }));
    expect(noted).toEqual([]);
    expect(ran).toEqual([]);
  });

  it('does nothing for a streamer who is not resident', () => {
    handleOverlayMessage('o1', 'gone', msg({ type: 'obs-status', recording: true, recordMs: 1, streaming: true, streamMs: 1 }));
    expect(noted).toEqual([]);
  });
});

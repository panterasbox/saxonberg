/**
 * ⚠⚠ **The overlay principal's messages** (broadcast D4).
 *
 * A `?broadcast=<token>` socket (Rodney's overlay) has no Interactive: it is
 * a push target for ONE streamer's feed and, until this build, every
 * message it sent was dropped. It may now send what the overlay alone
 * knows, keyed on the player its token names — nothing that runs a
 * command, and nothing that reads another streamer's state:
 *
 * - `obs-status` — Rodney's report of OBS on the streamer's machine (D3):
 *   whether it is recording and streaming, and how far into each. The
 *   streamer's body keeps it as the broadcast log's anchors
 *   (`BroadcastRecordMixin.noteObs`). A malformed report is dropped.
 *
 * - `crawl-next` — Rodney asks for the crawl's next pass (D6): the server
 *   chooses and ages it from the streamer's own crawl
 *   (`StreamApi.nextCrawlPass`) and sends it to THIS socket only.
 *
 * Anything else from an overlay socket is dropped, as before.
 */

import type { InboundClientMessage } from './index';
import { PlayerApi } from '../../mud/api/player';
import { MixinApi } from '../../mud/api/mixin';
import { StreamApi } from '../../mud/api/stream';
import { BroadcastFeed } from '../BroadcastFeed';

/** Is `v` a time in ms, or null? */
function isMsOrNull(v: unknown): v is number | null {
  return v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0);
}

/** Handle one message from `playerId`'s overlay socket. */
export function handleOverlayMessage(
  socketId: string,
  playerId: string,
  message: InboundClientMessage,
): void {
  if (message.type === 'crawl-next') {
    StreamApi.nextCrawlPass(playerId).then(
      (lines) => BroadcastFeed.get().sendCrawlPass(socketId, lines),
      (err: unknown) => console.warn(`overlay: the crawl pass for ${playerId} could not be gathered`, err),
    );
    return;
  }
  if (message.type !== 'obs-status') {
    console.warn(`overlay: dropped a '${String(message.type)}' from overlay socket ${socketId}`);
    return;
  }
  const m = message as unknown as Record<string, unknown>;
  if (
    typeof m.recording !== 'boolean' ||
    typeof m.streaming !== 'boolean' ||
    !isMsOrNull(m.recordMs) ||
    !isMsOrNull(m.streamMs)
  ) {
    console.warn(`overlay: dropped a malformed obs-status from overlay socket ${socketId}`);
    return;
  }
  // The streamer's Rodney, their body resident; an offline streamer's
  // report is moot. The stream is the app's (broadcast W7).
  const avatar = PlayerApi.findAvatarByPlayerId(playerId);
  if (!avatar || !MixinApi.isAetherHost(avatar)) return;
  for (const app of avatar.getHostedApps()) {
    if (!MixinApi.isBroadcastRecorder(app)) continue;
    app.noteObs({
      recording: m.recording,
      recordMs: m.recordMs,
      streaming: m.streaming,
      streamMs: m.streamMs,
    });
  }
}

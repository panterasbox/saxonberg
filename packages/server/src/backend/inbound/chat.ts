/**
 * Chat history — the inbound surface behind Chat mode opening a channel
 * (forums W12b).
 *
 * One inbound op: `chat-history { requestId, channel }` → one
 * `chat-history-result { requestId, channel, lines }`. Answered for THIS
 * socket's body only, as that body acting, through `ChatApi.historyFor` —
 * the read `chat history` makes: a subject's readers, an ad-hoc handle's
 * members, anyone else `null`. The ring is bounded (`chat.historyCap`), so
 * this is a keyed read of one ring, never a scan; a line taken back reads
 * as taken back (the ring is amended in place).
 *
 * ⚠ A read, not a dispatch: nothing runs, nothing is learned or written —
 * beyond the gutter numbers this socket now shows (below).
 */

import { ExecutionContextApi } from '../../mud/api/execution-context';
import { MixinApi } from '../../mud/api/mixin';
import { ChatApi } from '../../mud/api/chat';
import { ReactionApi } from '../../mud/api/reaction';
import type { Stuff } from '../../mud/lib/stuff/Stuff';
import type { Sensor } from '../../mud/lib/message/Sensor';
import type { ChatHistoryLine, ChatHistoryMessage, ChatHistoryResultEnvelope } from '@saxonberg/types';
import type { InboundHandler } from './index';

/** The longest channel word asked about — a subject's path or a handle. */
const CHANNEL_MAX = 300;

export const handleChatHistory: InboundHandler = async (ctx, message) => {
  const payload = message.payload as Partial<ChatHistoryMessage> | undefined;
  if (!payload || typeof payload.requestId !== 'string' || typeof payload.channel !== 'string') return;
  const holder = ctx.interactive.getHolder();
  if (!holder || !MixinApi.isSensor(holder)) return;
  const reader = holder as Stuff & Sensor;
  const channel = payload.channel.trim().slice(0, CHANNEL_MAX);
  const lines = channel
    ? await ExecutionContextApi.runRoot(null, 'chat.history', async () => {
        ExecutionContextApi.tagActingAuthor(reader);
        const res = await ChatApi.historyFor(reader, channel);
        if (!res.ok) return null;
        return res.frames.map((f): ChatHistoryLine => {
          const commandId = f.meta?.commandId;
          // ⭐ A line this screen now holds gets a gutter number on THIS
          // socket (forums W12b), exactly as a delivered line does — so
          // Edit, Delete, React and Pin work on it through the commands that
          // already exist (`chat edit <#>`, …), and the server still decides
          // who may (the line's author, the channel's holder).
          // A line this screen already shows keeps the number it has; the
          // act need not be live in the reaction table — edit, delete and
          // pin find a line by its act id, which the ring holds.
          let frameId: number | undefined;
          if (commandId !== undefined && ReactionApi.isReactableTopic(f.topic)) {
            frameId = ctx.interactive.gutterNumberOf(commandId) ?? undefined;
            if (frameId === undefined) {
              frameId = ctx.interactive.nextFrameId();
              ctx.interactive.registerReactions();
              ctx.interactive.noteDeliveredFrame(frameId, commandId);
            }
          }
          return {
            id: f.id,
            topic: f.topic,
            body: f.body,
            ...(f.tags !== undefined ? { tags: [...f.tags] } : {}),
            at: f.meta?.timestamp ?? 0,
            ...(commandId !== undefined ? { commandId } : {}),
            ...(frameId !== undefined ? { frameId } : {}),
          };
        });
      }, { acting: { actor: reader } })
    : null;
  const template: Omit<ChatHistoryResultEnvelope, 'frameId'> = {
    type: 'chat-history-result',
    requestId: payload.requestId,
    channel: payload.channel,
    lines,
  };
  reader.onEnvelope(template);
};

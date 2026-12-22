/**
 * ChatPinsController — `chat pins <channel>` — a channel's pinned lines,
 * newest pin first (forums D19): each by its number on THIS screen (`-`
 * when this screen does not show it), who wrote it as the line signed
 * them, what it says, who pinned it and how long ago.
 */

import type { CommandContext } from '../../../../../../api/command';
import { Mml } from '../../../../../../api/mml';
import { ChatControllerBase, type ChatModel } from './ChatControllerBase';

export default class ChatPinsController extends ChatControllerBase {
  async execute(model: ChatModel, context: CommandContext): Promise<void> {
    const person = this.subscriber(context);
    if (person === null) return this.fail(context, 'Only a person reads a channel.', 'avatar-required');
    const res = await person.chatPins((model.name ?? '').trim());
    if (!res.ok) return this.refuse(context, res);
    if (res.pins.length === 0) {
      return this.sayRows(context, [{ reason: 'chat-pins-none', facts: { channel: res.channel } }]);
    }
    const lines = [`Pinned in ${res.channel}:`];
    for (const p of res.pins) {
      const n = context.interactive?.gutterNumberOf(p.commandId) ?? null;
      lines.push(`  ${n ?? '-'}  ${p.speaker}: ${p.text} · pinned by ${p.pinnedBy}, ${p.age}`);
    }
    this.send(context, Mml.compose`\n${lines.join('\n')}\n`);
  }
}

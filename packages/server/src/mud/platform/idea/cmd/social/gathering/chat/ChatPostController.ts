/**
 * ChatPostController — `chat <channel> <message> [--anon]` — the fallthrough bare post (also an ad-hoc DM-group handle) (over {@link ChatControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { Mml } from '../../../../../../api/mml';
import { ChatApi } from '../../../../../../api/chat';
import { MixinApi } from '../../../../../../api/mixin';
import type { SubjectSubscriber } from '../../../../../../lib/forum/SubjectSubscriber';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import type { CommandGiver } from '../../../../../../lib/command/CommandGiver';
import { ChatControllerBase, type ChatModel } from './ChatControllerBase';

export default class ChatPostController extends ChatControllerBase {
  async execute(model: ChatModel, context: CommandContext): Promise<void> {
    const speaker = context.commandGiver as Stuff & CommandGiver &
      SubjectSubscriber;
    const channelName = (model.channel ?? '').trim();
    const body = (model.message ?? '').trim();
    if (!channelName) {
      return this.fail(context, 'channel required', 'channel-required');
    }
    if (!body) {
      return this.fail(context, 'message required', 'message-required');
    }
    const anon = model.anon === true;
    // An ad-hoc (DM-group) handle first: a generated handle names nothing
    // in the tree.
    const ad = await speaker.resolveChatHandle(channelName);
    if (ad) {
      // ⭐ An ad-hoc (DM-group) thread has no anonymity to grant — a
      // cohort you were added to BY NAME already knows who is in it —
      // but that is a reason to IGNORE the flag, not to refuse the
      // message. You always get to speak. Told plainly, never silently.
      if (anon) {
        this.send(
          context,
          Mml.compose`\nA group message shows who is speaking — posted under your name.\n`,
        );
      }
      if (this.heldInstead(speaker, context)) return;
      // The fan-out and its admission question live on the catalogue
      // (moderation-go-live D2): a refused post reaches no member.
      const cat = await ChatApi.catalogue();
      cat.postAdHoc(speaker, ad, body);
      return;
    }
    const named = await ChatApi.resolveFor(speaker, channelName);
    if (!named.ok) return this.refuse(context, named);
    const channel = named.channel;
    // ⭐⭐ **`--anon` is a REQUEST the channel may decline, not a
    // precondition that fails.** You always get to speak; the channel's
    // setting decides whether your name shows, and on a channel that
    // forbids anonymity it shows — exactly as if you had not asked.
    //
    // ⚠ It is said out loud rather than quietly done. The poster typed
    // `--anon` for a reason, and a line telling them the post went out
    // named is the difference between a rule they can see and a
    // surprise they find out about afterwards.
    if (anon && !channel.permitsAnonymity()) {
      this.send(
        context,
        Mml.compose`\n'${channel.getPath()}' shows every poster's name — posted under yours.\n`,
      );
    }
    if (this.heldInstead(speaker, context)) return;
    await speaker.postToChannel(channel, body, { anonymous: anon, picks: this.picksOf(model) });
  }

  /**
   * ⭐ Held, never silent (aether-devices D8): a post that cannot leave
   * now is kept by the person and goes when it can. Asked once the
   * channel is known to exist, so a misspelled name is refused, not held.
   */
  private heldInstead(speaker: Stuff, context: CommandContext): boolean {
    if (!MixinApi.isComms(speaker)) return false;
    const refusal = speaker.sendOrHold(context.commandText);
    if (!refusal) return false;
    this.refuse(context, refusal);
    return true;
  }
}

/**
 * ChatControllerBase — what every `chat` subcommand shares
 * (controllers-are-io W7, D9: one controller per subcommand over a base
 * per noun). The verb opts into `fallthrough: true`, so an unknown first
 * token (`chat gossip hi`) falls through to bind against the top-level
 * args — `model.subcommand` is absent and the verb-level controller,
 * {@link ChatPostController}, posts.
 *
 * `join`/`leave` share {@link ChatControllerBase.tune}, `mute`/`unmute`
 * share {@link ChatControllerBase.mute}.
 */

import { CommandController } from '../../../../../../lib/command/CommandController';
import type {
  CommandContext,
  CommandModel,
} from '../../../../../../api/command';
import { MessageApi } from '../../../../../../api/message';
import { Mml } from '../../../../../../api/mml';
import { ChatApi } from '../../../../../../api/chat';
import { PlayerApi } from '../../../../../../api/player';
import type { SubjectSubscriber } from '../../../../../../lib/forum/SubjectSubscriber';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import type { CommandGiver } from '../../../../../../lib/command/CommandGiver';
import { MixinApi } from '../../../../../../api/mixin';
import type { ChatLineAnswer, ChatLineRef } from '../../../../catalogue/ChannelCatalogue';

export interface ChatModel extends CommandModel {
  channel?: string;
  name?: string;
  message?: string;
  new_name?: string;
  handle?: string;
  ordered?: boolean;
  /** `--anon` — post without being named, where the channel permits it. */
  anon?: boolean;
  /** `chat anonymity <name> permit|forbid`, `chat posting <name> open|holder`. */
  setting?: string;
  /** `chat edit|delete|pin|unpin <#>` — a gutter number on the giver's screen. */
  line?: string;
  /** ⭐ The composer's picked mentions (forums D7, W8): word → identity path; structured-form-only. */
  picks?: Record<string, unknown>;
}

export abstract class ChatControllerBase extends CommandController<ChatModel> {
  /** The composer's picks as the stamp takes them — a word and a person, both strings. */
  protected picksOf(model: ChatModel): { word: string; who: string }[] {
    const out: { word: string; who: string }[] = [];
    for (const [word, who] of Object.entries(model.picks ?? {})) {
      if (typeof who === 'string' && word !== '') out.push({ word, who });
    }
    return out;
  }

  protected async tune(
    model: ChatModel,
    context: CommandContext,
    tunedIn: boolean,
  ): Promise<void> {
    const actor = context.commandGiver as Stuff & CommandGiver &
      SubjectSubscriber;
    if (!PlayerApi.isAvatarStuff(actor)) {
      return this.fail(context, 'Only Avatars subscribe in v1.', 'avatar-required');
    }
    const named = await ChatApi.resolveFor(actor, (model.name ?? '').trim());
    if (!named.ok) return this.refuse(context, named);
    const channel = named.channel;
    await actor.updateChannelSubscription(channel, { tunedIn });
    this.send(
      context,
      tunedIn
        ? Mml.compose`\nTuned in to ${channel.getPath()}.\n`
        : Mml.compose`\nLeft ${channel.getPath()}.\n`,
    );
  }
  protected async mute(
    model: ChatModel,
    context: CommandContext,
    muted: boolean,
  ): Promise<void> {
    const actor = context.commandGiver as Stuff & CommandGiver &
      SubjectSubscriber;
    if (!PlayerApi.isAvatarStuff(actor)) {
      return this.fail(context, 'Only Avatars mute in v1.', 'avatar-required');
    }
    const named = await ChatApi.resolveFor(actor, (model.name ?? '').trim());
    if (!named.ok) return this.refuse(context, named);
    const channel = named.channel;
    await actor.updateChannelSubscription(channel, { muted });
    this.send(
      context,
      muted
        ? Mml.compose`\nMuted ${channel.getPath()}.\n`
        : Mml.compose`\nUnmuted ${channel.getPath()}.\n`,
    );
  }

  /**
   * ⭐ The line a `chat edit|delete|pin|unpin <#>` names (forums D17): the
   * gutter number on THIS screen and the command it resolves to here — the
   * gutter is per surface, so it is resolved by the controller.
   */
  protected lineRef(model: ChatModel, context: CommandContext): ChatLineRef {
    const number = Number((model.line ?? '').trim());
    return { number, commandId: context.interactive?.resolveGutter(number) ?? null };
  }

  /** The giver as a person who keeps chat subscriptions, or null. */
  protected subscriber(context: CommandContext): (Stuff & SubjectSubscriber) | null {
    const giver = context.commandGiver;
    return MixinApi.isSubjectSubscriber(giver) ? giver : null;
  }

  /** Word a line act's answer by its reason row, refused or done. */
  protected async answerLine(context: CommandContext, answer: ChatLineAnswer): Promise<void> {
    if (!answer.ok) return this.refuse(context, answer);
    return this.sayRows(context, [{ reason: answer.reason, facts: answer.facts }]);
  }

  protected fail(
    context: CommandContext,
    detail: string,
    reason: string,
  ): void {
    this.send(context, Mml.fromMarkup(`\n${detail}\n`));
    context.note({ kind: 'controller-rejected', reason, detail });
  }

  protected send(context: CommandContext, body: Mml): void {
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(body)
      .send();
  }
}

/**
 * RodneyControllerBase — what the `rodney` subcommands share
 * (broadcast-ready D10, split one controller per subcommand by
 * controller-liquidity D13 at the merge).
 *
 * ⭐ Controllers are IO: each subcommand's controller parses its line,
 * calls ONE method on the caller's own Rodney (`BroadcastMixin`), and renders the
 * answer — including a refusal BY NAME when the mixin says the move is
 * illegal. It decides nothing about a stream; the mixin does (P5).
 *
 * Gated declaratively — `rodney.yaml` carries `requiresRodney` (the app is
 * installed: a desk only reaches it, the owner's G1) then `requiresProgram`
 * (the stream runs a program whose pen the person holds), so the dispatcher
 * refuses before a controller runs.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { MixinApi } from '../../../../../api/mixin';
import { StreamApi } from '../../../../../api/stream';
import type { BroadcastHost, BroadcastResult } from '../../../../../lib/livestream/Broadcast';
import type { RecordingHost, ChapterFacts } from '../../../../../lib/livestream/BroadcastRecord';
import type { Stuff } from '../../../../../lib/stuff/Stuff';

export interface StreamModel extends CommandModel {
  rest?: string;
  duration?: string;
  reason?: string;
  title?: string;
  items?: string;
  panel?: string;
  service?: string;
  handle?: string;
  control?: boolean;
  /** `rodney mark|cut [label…]` — the rest of the line. */
  label?: string;
  /** `rodney log --last`. */
  last?: boolean;
  /** `rodney ticker [line…]` — the rest of the line. */
  line?: string;
  /** `rodney ticker --preset <name>`. */
  preset?: string;
  /** `rodney ticker --clear`. */
  clear?: boolean;
  /** `rodney alert <kind>`. */
  kind?: string;
  /** `rodney alert <kind> --unlinked`. */
  unlinked?: boolean;
  /** `rodney alert --off` — hold alerts. */
  hold?: boolean;
  /** `rodney alert --on` — play them again. */
  resume?: boolean;
}

/** What each refusal word says to the streamer. */
const REFUSALS: Readonly<Record<string, string>> = {
  'not-streaming': "you aren't streaming — `rodney start` first",
  ending: 'the stream is ending — `rodney off` to end it now',
  'already-on-air': 'the stream is already on air',
  'no-agenda': 'there is no agenda — `rodney agenda <item, item, …>`',
  'agenda-done': 'the agenda is finished',
  'unknown-panel': 'name a panel: `rodney pin <panel>`',
};

export abstract class RodneyControllerBase extends CommandController<StreamModel> {
  /**
   * The caller's own stream — their installed Rodney (broadcast W7, D53) —
   * or a refusal said and `null`. `requiresRodney` refuses first, so the
   * refusal here is a backstop for a dispatch that skipped the view.
   */
  protected host(context: CommandContext): (Stuff & BroadcastHost) | null {
    const giver = context.commandGiver as Stuff;
    if (MixinApi.isAetherHost(giver)) {
      const app = giver.getHostedApp((a) => MixinApi.isBroadcastHost(a));
      if (app) return app;
    }
    this.fail(context, 'you have no stream to run', 'no-broadcast-host');
    return null;
  }

  /** The caller's own broadcast record (their Rodney), or a refusal said and `null`. */
  protected recorder(context: CommandContext): (Stuff & RecordingHost) | null {
    const giver = context.commandGiver as Stuff;
    if (MixinApi.isAetherHost(giver)) {
      const app = giver.getHostedApp((a) => MixinApi.isBroadcastRecorder(a));
      if (app) return app;
    }
    this.fail(context, 'you have no stream to run', 'no-broadcast-host');
    return null;
  }

  /** A recorded chapter, as the streamer reads it: `Chapter 3 at 0:41:12 — "paper".` */
  protected chapterLine(chapter: ChapterFacts): string {
    return `Chapter ${chapter.n} at ${chapter.at} — "${chapter.label}".`;
  }

  /** Render a transition: the success line, or the refusal by name. */
  protected answer(context: CommandContext, result: BroadcastResult, success: string): void {
    if (result.ok) {
      // On air, the streamer's own numbers start coming to their card (D16).
      const playerId = (context.commandGiver as Stuff).getPlayerId();
      if (playerId) StreamApi.watchNumbers(playerId);
      return this.tell(context, success);
    }
    return this.fail(context, REFUSALS[result.refusal] ?? result.refusal, result.refusal);
  }

  protected tell(context: CommandContext, text: string): void {
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      // Every line here carries the streamer's own words (a topic, a
      // handle, a token) — escaped whole, never read as markup.
      .toSelf(Mml.fromMarkup(`\n${Mml.escape(text)}\n`))
      .send();
  }

  protected fail(context: CommandContext, detail: string, reason: string): void {
    this.tell(context, detail);
    context.note({ kind: 'controller-rejected', reason, detail });
  }
}

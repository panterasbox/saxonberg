/**
 * ModMuteController — `mod mute [who]` — silence someone at a node for a time,
 * or change a mute already recorded (moderation-go-live W1).
 *
 * Input and output only: it binds the way in (`--msg <#>` — a gutter
 * number this screen resolves to the line's command — or a name typed),
 * the node (`--in` / `--at` / `--realm`), the length and the rule, and
 * the lighter forms (`--emote-only`; `--everyone` with `--emote-only` or
 * `--slow <seconds>` for the node itself — never both: a conflict is
 * refused, `moderation-flags-conflict`), and hands them to
 * `ModerationApi.act`; with `--entry <#>` it hands the
 * change to `ModerationApi.amend`. Who may act, where, for how long, and
 * whether a length is cut to the backstop are the record's to decide; a
 * refusal is passed on unread and its row words it.
 */

import { ModControllerBase } from './ModControllerBase';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { ModerationApi, type ActAnswer, type ActRequest, type AmendChange } from '../../../../api/moderation';
import { Refusal } from '../../../../lib/errors';

interface MuteModel extends CommandModel {
  who?: string;
  msg?: string;
  report?: string;
  entry?: string;
  channel?: string;
  place?: string;
  realm?: boolean;
  duration?: string;
  rule?: string;
  extend?: string;
  lift?: boolean;
  emoteOnly?: boolean;
  everyone?: boolean;
  slow?: string;
  twitch?: boolean;
  propose?: string;
}

export default class ModMuteController extends ModControllerBase<MuteModel> {
  async execute(model: MuteModel, context: CommandContext): Promise<void> {
    if (model.entry !== undefined) {
      // `--propose` asks about a NEW act's hold; a change to one already recorded is not one.
      if (model.propose !== undefined) {
        return this.refuse(context, new Refusal('moderation-flags-conflict', { flags: '--propose and --entry' }));
      }
      const change: AmendChange = {
        ...(model.lift === true ? { lift: true as const } : {}),
        ...(model.rule !== undefined ? { rule: Number(model.rule) } : {}),
        ...(model.extend !== undefined ? { extend: model.extend } : {}),
        ...(model.duration !== undefined ? { span: model.duration } : {}),
      };
      const answer = await ModerationApi.amend(Number(model.entry), change);
      return this.report(context, answer, `Entry ${model.entry} is changed`);
    }

    // By line: the gutter number is THIS screen's, so it is read here.
    let commandId: string | null = null;
    if (model.msg !== undefined) {
      commandId = context.interactive?.resolveGutter(Number(model.msg)) ?? null;
      if (commandId === null) return this.refuse(context, new Refusal('moderation-no-such-line', {}));
    }
    // `--slow` and `--emote-only` ask for different modes: refused, never settled.
    const slow = model.slow !== undefined;
    if (slow && model.emoteOnly === true) {
      return this.refuse(context, new Refusal('moderation-flags-conflict', { flags: '--slow and --emote-only' }));
    }
    // `--slow` is a node's mode, so it is always `--everyone`.
    const request: ActRequest = {
      act: slow ? 'slow' : model.emoteOnly === true ? 'emote-only' : 'mute',
      ...(model.everyone === true || slow ? { everyone: true } : {}),
      ...(slow ? { slowSeconds: Number(model.slow) } : {}),
      ...(model.who !== undefined ? { who: model.who } : {}),
      ...(commandId !== null ? { line: { commandId } } : {}),
      ...(model.report !== undefined ? { report: Number(model.report) } : {}),
      ...(model.realm === true ? { node: 'realm' } : {}),
      ...(model.channel !== undefined ? { channel: model.channel } : {}),
      ...(model.place !== undefined ? { place: model.place } : {}),
      ...(model.duration !== undefined ? { duration: model.duration } : {}),
      ...(model.rule !== undefined ? { rule: Number(model.rule) } : {}),
      ...(model.twitch === true ? { twitch: true } : {}),
      ...(model.propose !== undefined ? { propose: model.propose } : {}),
    };
    // ⭐ *Also on Twitch* (D10): offered — and asked — only when the record
    // says it stands; `--twitch` answers yes up front.
    if (model.twitch !== true && (await this.alsoOnTwitch(request, context))) request.twitch = true;
    const answer = await ModerationApi.act(request);
    if (answer instanceof Refusal) return this.refuse(context, answer);
    const whom = answer.name ?? 'them';
    const head =
      answer.act === 'slow'
        ? 'You slow it down for everyone there'
        : answer.act === 'emote-only'
          ? answer.name === null
            ? 'You hold everyone there to emotes'
            : `You hold ${whom} to emotes`
          : `You mute ${whom}`;
    return this.report(context, answer, head);
  }

  /**
   * The record's answer, in the seat's own words — or its refusal, passed
   * on — and, when it asked the court, the case (its row's line).
   */
  private async report(context: CommandContext, answer: ActAnswer, head: string): Promise<void> {
    if (answer instanceof Refusal) return this.refuse(context, answer);
    const lines = [`${head}. Entry ${answer.entry}: ${answer.publicLine}.`];
    if (answer.clamped) {
      lines.push('Cut to the two-week backstop: a longer sentence needs a jury.');
    }
    if (answer.class === 'sentence') lines.push('Recorded as a sentence.');
    if (answer.twitch) lines.push(this.twitchLine(answer.twitch));
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.text(`\n${lines.join('\n')}\n`))
      .send();
    if (answer.case) await this.sayCase(context, answer.case);
  }
}

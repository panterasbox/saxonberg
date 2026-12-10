/**
 * ModBanController — `mod ban [who]` — bar someone at a node for a time, at one
 * of three levels (moderation-go-live W4, D6, D7, D8, D20).
 *
 * Input and output only: it binds the way in, the node, the level, the
 * length and the rule — two levels at once are refused
 * (`moderation-flags-conflict`), never settled. It first asks
 * `ModerationApi.evidence`, which refuses a seat that may not enter the ban
 * before anything is asked and says whether this ban wants a yes (an
 * account or network ban, D20): then it shows the evidence and asks
 * (`--yes` skips); otherwise the ban lands at once and prints the same
 * evidence with its result. `--entry <#>` changes a ban through
 * `ModerationApi.amend`. Every decision is the record's; a refusal is
 * passed on unread and its row words it.
 */

import { ModControllerBase } from './ModControllerBase';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import {
  ModerationApi,
  type ActRequest,
  type AmendChange,
  type BanEvidence,
  type BanLevel,
} from '../../../../../api/moderation';
import { Refusal } from '../../../../../lib/errors';

interface BanModel extends CommandModel {
  who?: string;
  msg?: string;
  report?: string;
  entry?: string;
  channel?: string;
  place?: string;
  realm?: boolean;
  character?: boolean;
  account?: boolean;
  network?: boolean;
  duration?: string;
  rule?: string;
  extend?: string;
  lift?: boolean;
  yes?: boolean;
  twitch?: boolean;
  propose?: string;
}

export default class ModBanController extends ModControllerBase<BanModel> {
  async execute(model: BanModel, context: CommandContext): Promise<void> {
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
      if (answer instanceof Refusal) return this.refuse(context, answer);
      return this.say(context, [`Entry ${answer.entry}: ${answer.publicLine}.`]);
    }

    let commandId: string | null = null;
    if (model.msg !== undefined) {
      commandId = context.interactive?.resolveGutter(Number(model.msg)) ?? null;
      if (commandId === null) return this.refuse(context, new Refusal('moderation-no-such-line', {}));
    }
    // One level, or none (a character ban); a second is refused, never settled.
    const levels = (['character', 'account', 'network'] as const).filter((l) => model[l] === true);
    const [given, also] = levels;
    if (also !== undefined) {
      return this.refuse(context, new Refusal('moderation-flags-conflict', { flags: levels.map((l) => `--${l}`).join(' and ') }));
    }
    const level: BanLevel = given ?? 'character';
    const request: ActRequest = {
      act: 'ban',
      level,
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

    // ⭐ A sentence is confirmed on the evidence first (D20) — when the record says this one asks.
    const evidence = model.yes === true ? null : await ModerationApi.evidence(request);
    if (evidence instanceof Refusal) return this.refuse(context, evidence);
    if (evidence?.confirm === true) {
      const asker = context.requireInteractive('a yes to the ban');
      if (!asker) return;
      const yes = await asker
        .promptConfirm(`${ModBanController.evidenceText(evidence).join(' ')} Enter an ${level} ban?`, 'no')
        .catch(() => false);
      if (!yes) return this.refuse(context, new Refusal('moderation-ban-cancelled', {}));
    }

    // ⭐ *Also on Twitch* (D10), offered only when it stands.
    if (model.twitch !== true && (await this.alsoOnTwitch(request, context))) request.twitch = true;
    const answer = await ModerationApi.act(request);
    if (answer instanceof Refusal) return this.refuse(context, answer);
    const lines = [`You ban ${answer.name ?? 'them'}. Entry ${answer.entry}: ${answer.publicLine}.`];
    if (answer.evidence) lines.push(...ModBanController.evidenceText(answer.evidence));
    if (answer.clamped) {
      lines.push('Cut to the two-week backstop: a longer sentence needs a jury.');
    }
    if (answer.class === 'sentence') lines.push('Recorded as a sentence.');
    if (answer.twitch) lines.push(this.twitchLine(answer.twitch));
    this.say(context, lines);
    if (answer.case) await this.sayCase(context, answer.case);
  }

  /** The evidence, in the seat's words. */
  private static evidenceText(e: BanEvidence): string[] {
    const prior =
      e.priorEntries === 0
        ? 'No earlier acts on the account in your reach.'
        : `Earlier acts on the account in your reach: ${e.priorEntries} (${e.priorActs.join(', ')}).`;
    return [
      `Evidence — ${e.name}:`,
      `character ${e.characterAge === null ? 'age not on record' : `made ${e.characterAge} ago`};`,
      `account ${e.accountAge === null ? 'age not on record' : `made ${e.accountAge} ago`}.`,
      prior,
    ];
  }

  private say(context: CommandContext, lines: string[]): void {
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.text(`\n${lines.join('\n')}\n`))
      .send();
  }
}

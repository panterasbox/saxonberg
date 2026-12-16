/**
 * TokenIssueController — `token issue <name> [--scope <list>] [--extent
 * <path>] [--expires <duration>]`: make a token and show its secret ONCE.
 *
 * ⚠ The secret's line is its own frame, sent to the ONE connection that
 * typed the command — never to the body's other connections (a second
 * tab, or a live token socket whose lines a program reads), and never to
 * a token's connection at all. It goes straight to that connection, past
 * the body: the record layer never sees it, so scrollback and `recall`
 * never hold it, and it is tagged `privacy:private` (an on-air streamer's
 * client hides it) and `record:never`. The secret is never in the first
 * line, in a note, or in a log.
 *
 * `--expires` goes as typed: whether it is a length of time, what it may
 * be, and everything else, `AccessTokenApi.issue` decides.
 */

import type { MessageFrame } from '@saxonberg/types';
import type { CommandContext } from '../../../../../api/command';
import { AccessTokenApi } from '../../../../../api/access-token';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { PlayerApi } from '../../../../../api/player';
import { SecurityApi } from '../../../../../api/security';
import { Refusal } from '../../../../../lib/errors';
import { TokenControllerBase, type TokenModel } from './TokenControllerBase';

const TOPIC = 'shell.result';

export default class TokenIssueController extends TokenControllerBase {
  async execute(model: TokenModel, context: CommandContext): Promise<void> {
    // The connection that typed the line is the one the secret is shown on:
    // a line that arrived on a token's connection, or on none, has nobody
    // to show it to, so nothing is issued.
    const own = context.interactive;
    if (own === undefined || own.getGrant() !== null) throw new Refusal('agent-refused', { verb: 'token' });
    const { secret, token } = await AccessTokenApi.issue({
      name: model.name ?? '',
      scopes: model.scope !== undefined ? model.scope.split(',') : null,
      extent: model.extent ?? null,
      expires: model.expires ?? null,
    });
    const extent = token.getExtent();
    const within = extent !== null ? `, within ${extent}` : '';
    this.sendLines(context, [
      `Token "${token.getName()}" issued: ${token.scopeWords()}${within}, ${token.expiryWords(Date.now())}.`,
    ]);
    const giver = context.commandGiver;
    const frame: MessageFrame = {
      id: SecurityApi.uuid(),
      topic: TOPIC,
      tags: ['audience:actor', MessageApi.Tags.Privacy.Private, MessageApi.Tags.Record.Never],
      body: Mml.text(`  ${secret}   ← shown once; for your own tools — never give it to anyone.`).toString(),
      meta: {
        timestamp: Date.now(),
        commandId: context.commandId,
        ...(PlayerApi.isAvatarStuff(giver) ? { feeds: MessageApi.feedsFor(TOPIC, giver.getRoutingRules()) } : {}),
      },
    };
    own.sendMessage(frame);
  }
}

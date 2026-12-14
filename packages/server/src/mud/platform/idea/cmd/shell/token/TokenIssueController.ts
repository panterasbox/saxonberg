/**
 * TokenIssueController — `token issue <name> [--scope <list>] [--extent
 * <path>] [--expires <duration>]`: make a token and show its secret ONCE.
 *
 * ⚠ The secret's line is its own frame, tagged `privacy:private` (an
 * on-air streamer's client hides it) and `record:never` (the frame store
 * skips it, so scrollback and `recall` never hold it). The secret is never
 * in the first line, in a note, or in a log.
 *
 * `--expires` is read here as a length of time (`30d`, `2 weeks`, `1y`);
 * what it may be, and everything else, `AccessTokenApi.issue` decides.
 */

import type { CommandContext } from '../../../../../api/command';
import { AccessTokenApi } from '../../../../../api/access-token';
import { GrammarApi } from '../../../../../api/grammar';
import { MessageApi } from '../../../../../api/message';
import { Refusal } from '../../../../../lib/errors';
import { TokenControllerBase, type TokenModel } from './TokenControllerBase';

export default class TokenIssueController extends TokenControllerBase {
  async execute(model: TokenModel, context: CommandContext): Promise<void> {
    let expiresInS: number | null = null;
    if (model.expires !== undefined) {
      const seconds = GrammarApi.parseDuration(model.expires);
      if (seconds === null || seconds <= 0) {
        return this.refuse(context, new Refusal('token-expires-unreadable', { text: model.expires }));
      }
      expiresInS = seconds;
    }
    const { secret, token } = await AccessTokenApi.issue({
      name: model.name ?? '',
      scopes: model.scope !== undefined ? model.scope.split(',') : null,
      extent: model.extent ?? null,
      expiresInS,
    });
    const extent = token.getExtent();
    const within = extent !== null ? `, within ${extent}` : '';
    this.sendLines(context, [
      `Token "${token.getName()}" issued: ${token.scopeWords()}${within}, ${token.expiryWords(Date.now())}.`,
    ]);
    this.sendLines(context, [`  ${secret}   ← shown once; for your own tools — never give it to anyone.`], [
      MessageApi.Tags.Privacy.Private,
      MessageApi.Tags.Record.Never,
    ]);
  }
}

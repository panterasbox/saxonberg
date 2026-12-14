/**
 * TokenIssueController — `token issue <name> [--scope <list>] [--extent
 * <path>] [--expires <duration>]`: make a token and show its secret ONCE.
 *
 * ⚠ The secret's line is its own frame, tagged `privacy:private` (an
 * on-air streamer's client hides it) and `record:never` (the frame store
 * skips it, so scrollback and `recall` never hold it). The secret is never
 * in the first line, in a note, or in a log.
 *
 * `--expires` goes as typed: whether it is a length of time, what it may
 * be, and everything else, `AccessTokenApi.issue` decides.
 */

import type { CommandContext } from '../../../../../api/command';
import { AccessTokenApi } from '../../../../../api/access-token';
import { MessageApi } from '../../../../../api/message';
import { TokenControllerBase, type TokenModel } from './TokenControllerBase';

export default class TokenIssueController extends TokenControllerBase {
  async execute(model: TokenModel, context: CommandContext): Promise<void> {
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
    this.sendLines(context, [`  ${secret}   ← shown once; for your own tools — never give it to anyone.`], [
      MessageApi.Tags.Privacy.Private,
      MessageApi.Tags.Record.Never,
    ]);
  }
}

/**
 * TokenListController — bare `token` and `token list`: your tokens, one
 * line each — name, scopes, extent, expiry, last used. Never a secret. An
 * expired token is listed as expired until it is revoked; a revoked one is
 * gone. Tells the lines {@link AccessTokenApi.listing} lays out.
 */

import type { CommandContext } from '../../../../../api/command';
import { AccessTokenApi } from '../../../../../api/access-token';
import { TokenControllerBase, type TokenModel } from './TokenControllerBase';

export default class TokenListController extends TokenControllerBase {
  async execute(_model: TokenModel, context: CommandContext): Promise<void> {
    this.sendLines(context, await AccessTokenApi.listing());
  }
}

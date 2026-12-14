/**
 * TokenListController — bare `token` and `token list`: your tokens, one
 * line each — name, scopes, extent, expiry, last used. Never a secret. An
 * expired token is listed as expired until it is revoked; a revoked one is
 * gone. Lays out {@link AccessTokenApi.mine}.
 */

import type { CommandContext } from '../../../../../api/command';
import { AccessTokenApi } from '../../../../../api/access-token';
import { TokenControllerBase, type TokenModel } from './TokenControllerBase';

/** The gap between columns. */
const GAP = '   ';

export default class TokenListController extends TokenControllerBase {
  async execute(_model: TokenModel, context: CommandContext): Promise<void> {
    const tokens = await AccessTokenApi.mine();
    if (tokens.length === 0) {
      this.sendLines(context, ['You have no tokens.']);
      return;
    }
    const now = Date.now();
    const rows = tokens.map((t) => [t.getName(), t.scopeWords(), t.extentWords(), t.expiryWords(now), t.lastUsedWords(now)]);
    const widths = [0, 1, 2, 3].map((col) => Math.max(...rows.map((r) => r[col]!.length)));
    this.sendLines(
      context,
      rows.map((r) => `  ${r.map((cell, col) => (col < 4 ? cell.padEnd(widths[col]!) : cell)).join(GAP)}`),
    );
  }
}

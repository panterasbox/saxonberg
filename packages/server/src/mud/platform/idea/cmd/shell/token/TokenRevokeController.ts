/**
 * TokenRevokeController — `token revoke <name>`: the token stops working at
 * once. Asks {@link AccessTokenApi.revoke}, which refuses a name you do not
 * hold.
 */

import type { CommandContext } from '../../../../../api/command';
import { AccessTokenApi } from '../../../../../api/access-token';
import { TokenControllerBase, type TokenModel } from './TokenControllerBase';

export default class TokenRevokeController extends TokenControllerBase {
  async execute(model: TokenModel, context: CommandContext): Promise<void> {
    const token = await AccessTokenApi.revoke(model.name ?? '');
    this.sendLines(context, [`Token "${token.getName()}" revoked. It stops working now.`]);
  }
}

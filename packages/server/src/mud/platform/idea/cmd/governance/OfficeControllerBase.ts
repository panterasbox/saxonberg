/**
 * OfficeControllerBase — what the `office` subcommands share: the
 * government-office surface (the `governance` command category), one
 * controller per subcommand:
 *
 *   - `assign <player> <office>` — seat a character in an executive office
 *     (`OfficeAssignController`).
 *   - `vacate <office>` — empty an executive office; its duties return to
 *     the office that seats it (`OfficeVacateController`).
 *   - `list` / bare `office` — the public roster (`OfficeListController`).
 *
 * Every subcommand takes `--in <body>` (paths D10): the offices of another
 * body (`/guild/moderators/offices/*`); absent, the Compact's.
 *
 * Authorization: the roster is public, so the verb is afforded
 * universally with no authority validator. Who may seat or empty a seat
 * is the Compact's decision (`CompactApi.assignOffice` / `vacateOffice`):
 * the holder of the office that seats it, never anyone for an elected
 * seat. The controllers pass a refusal on and decide nothing.
 *
 * Holds the words every subcommand speaks and the holder presentation
 * `assign` and `list` share.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import type { MqlOneResult } from '../../../../api/mql';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { GrammarApi } from '../../../../api/grammar';
import { CompactApi } from '../../../../api/compact';
import type { Office } from '../../../../lib/governance/Office';
import { PlayerApi } from '../../../../api/player';

const TOPIC = 'shell.result';

export interface OfficeModel extends CommandModel {
  /** `assign`: the resolved target Avatar (MQL `scope: online`). */
  target?: MqlOneResult | string;
  /** `assign`/`vacate`: the office key or display name. */
  office?: string;
  /** `--in <body>`: whose offices (paths D10) — absent, the Compact's. */
  in?: string;
}

export abstract class OfficeControllerBase extends CommandController<OfficeModel> {
  /**
   * ⭐ The office a player's words name among the offices of the body
   * `--in` names (the Compact's when none) — its display name (`prime
   * minister`) or its key, through the one rule (naming overhaul D-C5);
   * returns null after refusing (`no-such-name`, listing the offices).
   */
  protected async officeNamed(context: CommandContext, text: string, inBody?: string): Promise<Office | null> {
    return this.named(
      context,
      GrammarApi.nameAmong(
        text,
        (await CompactApi.offices(inBody)).map((o) => ({
          value: o,
          keywords: [o.getKey(), o.getKey().replace(/-/g, ' '), o.getDisplayName().toLowerCase()],
          title: o.getDisplayName(),
        })),
      ),
      'office',
      text,
    );
  }

  /** Present a holder by their body if they are here, else the name on their record. */
  protected async presentHolder(playerId: string): Promise<string> {
    if (!playerId) return '(vacant)';
    const avatar = PlayerApi.findAvatarByPlayerId(playerId);
    if (avatar) return avatar.getPresentation();
    return (await PlayerApi.storedNameOf(playerId)) ?? 'somebody no longer on the rolls';
  }

  protected send(context: CommandContext, body: Mml): void {
    MessageApi.scene(context.commandGiver).topic(TOPIC).toSelf(body).send();
  }

  protected fail(
    context: CommandContext,
    detail: string,
    reason: string,
  ): void {
    this.send(context, Mml.fromMarkup(`\n${detail}\n`));
    context.note({ kind: 'controller-rejected', reason, detail });
  }
}

/**
 * RebootControllerBase — what the `reboot` subcommands share:
 * one controller per subcommand, each laying out what `AppApi` answered.
 *
 *   - bare `reboot` — the scheduled reboot, or none (`RebootShowController`);
 *   - `reboot in <duration>` — schedule one (`RebootInController`);
 *   - `reboot at <time>` — at a clock time, Pacific, or `quiet` (`RebootAtController`);
 *   - `reboot cancel` — call it off (`RebootCancelController`).
 *
 * The verb comes with the authoring surface (`AuthorMixin`, beside `git`
 * and `config`), which every player character carries; reading needs
 * nothing more. Scheduling and cancelling are the Prime Minister's,
 * and the WRITE decides it (`reboot-not-pm`): no controller asks who you
 * are. Every line is a row's (`reasons/reboot/`).
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { CommandApi } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import type { Mml } from '../../../../../api/mml';
import type { ScheduledReboot } from '../../../../../api/app';

const TOPIC = 'shell.result';

export interface RebootModel extends CommandModel {
  /** `reboot in`: seconds (the `duration` type reads `10m`, `1h`). */
  duration?: number;
  /** `reboot at`: a clock time (`3:00`) or `quiet`. */
  time?: string;
  /** `--reason`. */
  reason?: string;
}

export abstract class RebootControllerBase extends CommandController<RebootModel> {
  /** A line as the reply to the giver. */
  protected say(context: CommandContext, line: Mml): void {
    MessageApi.scene(context.commandGiver).topic(TOPIC).toSelf(line).send();
  }

  /** *The world reboots in 9 minutes — the floor opens.*, or *No reboot is scheduled.* */
  protected async scheduleLine(reboot: ScheduledReboot | null): Promise<Mml | null> {
    const worded =
      reboot === null
        ? await CommandApi.wordReason('reboot-none', {})
        : await CommandApi.wordReason('reboot-in', { left: reboot.left, why: reboot.reason });
    return worded?.line ?? null;
  }
}

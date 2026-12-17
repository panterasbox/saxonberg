/**
 * UpdateController — `update`: the version the world is running, when it
 * went live, and any scheduled reboot (live-ops W3). Anyone's, and it only
 * reads. The Prime Minister's lists — live, new things only, waiting —
 * join `AppApi.updateStatus` with the follower (W6), decided there and
 * never here.
 */

import type { CommandContext } from '../../../../../api/command';
import { CommandApi } from '../../../../../api/command';
import { AppApi } from '../../../../../api/app';
import { RebootControllerBase, type RebootModel } from '../reboot/RebootControllerBase';

export default class UpdateController extends RebootControllerBase {
  async execute(_model: RebootModel, context: CommandContext): Promise<void> {
    const status = await AppApi.updateStatus();
    const v = status.version;
    // The null build has no line at all — never a made-up one.
    if (v.isKnown()) {
      const worded = await CommandApi.wordReason('update-version', {
        version: v.label(),
        build: v.shortSha(),
        since: status.liveSince,
      });
      if (worded !== null) this.say(context, worded.line);
    }
    const line = await this.scheduleLine(status.reboot);
    if (line !== null) this.say(context, line);
  }
}

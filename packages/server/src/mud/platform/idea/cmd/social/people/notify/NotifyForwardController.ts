/** NotifyForwardController — `notify forward <app or feed> on|off`: also to your inbox (over {@link NotifyReachControllerBase}). */

import type { CommandContext } from "../../../../../../api/command";
import type { NotifyModel } from "./NotifyControllerBase";
import { NotifyReachControllerBase } from "./NotifyReachControllerBase";

interface NotifyForwardModel extends NotifyModel {
  name?: string;
  to?: "on" | "off";
}

export default class NotifyForwardController extends NotifyReachControllerBase {
  async execute(model: NotifyForwardModel, context: CommandContext): Promise<void> {
    await this.answer(context, (host) => host.forwardToInbox(model.name ?? "", model.to ?? null));
  }
}

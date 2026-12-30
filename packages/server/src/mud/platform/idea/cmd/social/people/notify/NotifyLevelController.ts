/** NotifyLevelController — `notify level <name> <level>`: how one thing reaches you (over {@link NotifyReachControllerBase}). */

import type { CommandContext } from "../../../../../../api/command";
import type { NotifyModel } from "./NotifyControllerBase";
import { NotifyReachControllerBase } from "./NotifyReachControllerBase";

interface NotifyLevelModel extends NotifyModel {
  name?: string;
  level?: string;
}

export default class NotifyLevelController extends NotifyReachControllerBase {
  async execute(model: NotifyLevelModel, context: CommandContext): Promise<void> {
    await this.answer(context, (host) => host.chooseReach(model.name ?? "", model.level ?? ""));
  }
}

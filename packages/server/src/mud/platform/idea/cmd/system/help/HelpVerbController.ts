/**
 * HelpVerbController — `help verb [<name>]` — one command's topic by verb
 * or alias, strictly (no name → the landing) (over {@link
 * HelpControllerBase}).
 */

import type { CommandContext } from "../../../../../api/command";
import { HelpApi } from "../../../../../api/help";
import { StuffApi } from "../../../../../api/stuff";
import { HelpControllerBase, type HelpModel } from "./HelpControllerBase";

export default class HelpVerbController extends HelpControllerBase {
  async execute(model: HelpModel, context: CommandContext): Promise<void> {
    if (!model.name) return HelpControllerBase.showLanding(context);
    const verb = model.name;
    const topic = HelpApi.commandTopic(verb);
    if (!topic) {
      HelpControllerBase.tellText(context, `\nunknown command: ${verb}\n`);
      context.note({
        kind: "controller-rejected",
        reason: "unknown-command",
        detail: verb,
      });
      return;
    }
    return HelpControllerBase.renderTopic(topic, context);
  }
}

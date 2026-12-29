/**
 * NotifyListController — bare `notify`: everything that reaches you and how,
 * in five groups — people, the game, your apps, your feeds, your log (the
 * inbox build, D12). A group with nothing in it is left out. It is also how
 * the settings card asks for a fresh projection of the people rules on mount
 * (over {@link NotifyControllerBase}).
 */

import type { CommandContext } from "../../../../../../api/command";
import { Mml } from "../../../../../../api/mml";
import type { ReachSetting } from "../../../../../../api/social";
import { NotifyControllerBase, type NotifyModel } from "./NotifyControllerBase";

export default class NotifyListController extends NotifyControllerBase {
  async execute(_model: NotifyModel, context: CommandContext): Promise<void> {
    const me = this.hostOf(context);
    if (me === null) return;
    const host = me.host;
    const reach = await host.reachSettings();
    const people = host.effectiveNotifyRules().map((r) => `  ${NotifyListController.renderRuleLine(host, r)}`);
    const groups: [string, string[]][] = [
      ["People", ["Your notify rules (top = highest precedence):", ...people]],
      ["Game", NotifyListController.inLines(reach.game)],
      ["Apps", NotifyListController.inLines(reach.apps)],
      ["Feeds", NotifyListController.inLines(reach.feeds)],
      ["Log", reach.log === null ? [] : [`${reach.log} and above`]],
    ];
    const lines = groups.flatMap(([name, body]) =>
      body.map((line, i) => `${(i === 0 ? name : "").padEnd(10)}${line}`),
    );
    this.send(context, Mml.compose`\n${lines.join("\n")}\n`);
    await this.pushProjection(host);
  }

  /** `mentions toast · replies toast · …`, five on the first line and the rest under it. */
  private static inLines(settings: readonly ReachSetting[]): string[] {
    const said = settings.map(
      (s) => `${s.name} ${s.level}${s.always ? " (always)" : ""}${s.forwarded ? ", also to your inbox" : ""}`,
    );
    return [said.slice(0, 5), said.slice(5)].filter((line) => line.length > 0).map((line) => line.join(" · "));
  }
}

/**
 * AppsUninstallController — `apps uninstall <app>` (the Exchange build):
 * take an app off your line. The floor (Messages, the Wallet) can't go.
 */

import { AppsControllerBase, type AppsModel } from './AppsControllerBase';
import type { CommandContext } from '../../../../api/command';

export default class AppsUninstallController extends AppsControllerBase {
  async execute(model: AppsModel, context: CommandContext): Promise<void> {
    const line = this.lineFor(context);
    if (!line) return;
    // ⭐ Among the installed apps, by the one rule (naming overhaul D-C5):
    // `apps uninstall the calendar`.
    const typed = model.app ?? '';
    const path = await this.named(context, await line.appNamed(typed, 'installed'), 'installed app', typed);
    if (path === null) return;
    const done = await line.uninstall(path.slice(path.lastIndexOf('/') + 1));
    if (!done.ok) return this.refuse(context, done);
    this.say(context, `You uninstall ${done.name}.`);
  }
}

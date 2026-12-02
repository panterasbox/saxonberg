/**
 * AppsListController — bare `apps`: the apps on your line, under the
 * carrier it reaches you through, then the store with each price and how it
 * is sold (the Exchange build). No device is named as where an app lives. A
 * due subscription is tried for renewal first.
 */

import { AppsControllerBase, type AppsModel } from './AppsControllerBase';
import type { CommandContext } from '../../../../api/command';
import type { StoreOffered } from '../../../../lib/augmentation/HasLine';

export default class AppsListController extends AppsControllerBase {
  async execute(_model: AppsModel, context: CommandContext): Promise<void> {
    const line = this.lineFor(context);
    if (!line) return;
    await line.renewDue();
    const view = await line.storeView();
    const installed = view.installed.map((a) =>
      a.license === 'lapsed' ? `${a.name} (lapsed — \`apps install ${a.listing}\` renews it)` : a.name,
    );
    const lines = [
      `${this.heading(context)}:`,
      installed.length ? `  Installed: ${installed.join(', ')}.` : '  Nothing is installed.',
    ];
    if (view.offered.length) {
      lines.push(`  The store has: ${view.offered.map((o) => this.offer(o)).join(', ')} — \`apps install <app>\`.`);
    }
    this.say(context, lines.join('\n'));
  }

  /** *broadcast (free)*, *notes (10z, yours to keep)*, *plus (10z every 30 days)*. */
  private offer(o: StoreOffered): string {
    if (o.price === 0) return `${o.key} (free)`;
    if (o.held) return `${o.key} (licensed — free to reinstall)`;
    return o.license === 'subscription'
      ? `${o.key} (${o.price}z every ${o.termDays} days)`
      : `${o.key} (${o.price}z, yours to keep)`;
  }
}

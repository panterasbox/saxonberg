/**
 * OfficeListController — `office list` and bare `office` — the public
 * roster (over {@link OfficeControllerBase}). A seated office prints its
 * holder (a character); a vacant one *vacant*, and — an appointed seat —
 * the office carrying its duties (*vacant · duties with the Prime
 * Minister*).
 */

import type { CommandContext } from '../../../../api/command';
import { Mml } from '../../../../api/mml';
import { CompactApi } from '../../../../api/compact';
import { OfficeControllerBase, type OfficeModel } from './OfficeControllerBase';

export default class OfficeListController extends OfficeControllerBase {
  async execute(_model: OfficeModel, context: CommandContext): Promise<void> {
    const roster = await CompactApi.officeRoster();
    // A vacant seat's duties name the office carrying them, by its own name.
    const dutiesName = new Map(roster.map((r) => [r.key, r.displayName]));
    const lines = ['Government offices:'];
    for (const row of roster) {
      const holder = row.holderPlayerId
        ? await this.presentHolder(row.holderPlayerId)
        : row.dutiesWith
          ? `vacant · duties with the ${dutiesName.get(row.dutiesWith) ?? row.dutiesWith}`
          : 'vacant';
      lines.push(`  ${row.displayName} [${row.branch}/${row.origin}] — ${holder}`);
    }
    this.send(context, Mml.fromMarkup(`\n${lines.join('\n')}\n`));
  }
}

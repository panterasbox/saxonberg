/**
 * OfficeListController — `office list` and bare `office` — the public
 * roster (over {@link OfficeControllerBase}). A seated office prints its
 * holder (a character); a vacant one *vacant*, and — an appointed seat —
 * the office carrying its duties (*vacant · duties with the Prime
 * Minister*). With `--in <body>` (paths D10), that body's roll: the seats
 * its houses keep, then its offices and who appoints each.
 */

import type { CommandContext } from '../../../../api/command';
import { Mml } from '../../../../api/mml';
import { CompactApi } from '../../../../api/compact';
import { OfficeControllerBase, type OfficeModel } from './OfficeControllerBase';

/** The Compact's roll keeps its own shape: branch and origin, and whose duties a vacancy is. */
const COMPACT = '/compact';

export default class OfficeListController extends OfficeControllerBase {
  async execute(model: OfficeModel, context: CommandContext): Promise<void> {
    const roster = await CompactApi.officeRoster(model.in);
    const lines: string[] = [];
    if (roster.path === COMPACT) {
      lines.push('Government offices:');
      for (const row of roster.offices) {
        const holder = row.holderPlayerId
          ? await this.presentHolder(row.holderPlayerId)
          : row.dutiesWithName
            ? `vacant · duties with the ${row.dutiesWithName}`
            : 'vacant';
        lines.push(`  ${row.displayName} [${row.branch}/${row.origin}] — ${holder}`);
      }
    } else {
      // ⭐ Another body's roll (paths D10): the seats its houses keep, then
      // its offices, each with who fills it and who holds it.
      lines.push(`The ${roster.name}`);
      for (const seat of roster.seats) {
        lines.push(`  ${seat.title} (elected) — ${seat.holderPlayerId ? await this.presentHolder(seat.holderPlayerId) : 'vacant'}`);
      }
      for (const row of roster.offices) {
        const how = row.appointerNames.length > 0 ? `appointed by the ${row.appointerNames.join(' or the ')}` : 'elected';
        lines.push(`  ${row.displayName} (${how}) — ${row.holderPlayerId ? await this.presentHolder(row.holderPlayerId) : 'vacant'}`);
      }
    }
    this.send(context, Mml.fromMarkup(`\n${lines.join('\n')}\n`));
  }
}

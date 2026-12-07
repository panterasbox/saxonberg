/**
 * OfficeVacateController — `office vacate <office>` — empty an executive
 * office; its duties return to the office that seats it (over
 * {@link OfficeControllerBase}). Who may is the Compact's decision; a
 * refusal is passed on.
 */

import type { CommandContext } from '../../../../api/command';
import { Mml } from '../../../../api/mml';
import { CompactApi } from '../../../../api/compact';
import { Office } from '../../../../lib/governance/Office';
import { OfficeControllerBase, type OfficeModel } from './OfficeControllerBase';

export default class OfficeVacateController extends OfficeControllerBase {
  async execute(model: OfficeModel, context: CommandContext): Promise<void> {
    const office = await this.officeNamed(context, model.office ?? '');
    if (!office) return;
    const result = await CompactApi.vacateOffice(office.getKey());
    if (!result.ok) return this.refuse(context, result);
    // Only an appointed seat gets here: the Compact refuses an elected one.
    const duties = Office.byKey(office.getAppointedBy() ?? '')?.getDisplayName();
    this.send(
      context,
      Mml.compose`\nThe ${office.getDisplayName()}'s seat is vacant; its duties return to the ${duties ?? ''}.\n`,
    );
  }
}

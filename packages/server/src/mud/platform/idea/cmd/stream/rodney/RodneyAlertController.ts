/**
 * RodneyAlertController — `rodney alert <kind> [--unlinked]`, `rodney alert
 * --off`, `rodney alert --on` (broadcast D9; over {@link
 * RodneyControllerBase}). A kind plays a REHEARSAL of that alert, named
 * *Rehearsal* where the name goes; `--off` holds alerts (they queue) and
 * `--on` plays them again. The body's queue decides when anything leaves;
 * this parses, reads the preset, and words the answer.
 */

import type { CommandContext } from '../../../../../api/command';
import { StreamApi } from '../../../../../api/stream';
import type { StreamAlertBrand } from '@saxonberg/types';
import { RodneyControllerBase, type StreamModel } from './RodneyControllerBase';

/** How the streamer reads a brand. */
const BRAND_NAMES: Readonly<Record<StreamAlertBrand, string>> = {
  saxonberg: 'Saxonberg',
  'panteras-box': "Pantera's Box",
  bobalu: 'Bobalu',
};

export default class RodneyAlertController extends RodneyControllerBase {
  async execute(model: StreamModel, context: CommandContext): Promise<void> {
    const giver = this.host(context);
    if (!giver) return;
    if (model.hold === true) {
      const waiting = giver.holdAlerts(true);
      return this.tell(context, `Alerts held — they queue until \`rodney alert --on\`. ${waiting} waiting.`);
    }
    if (model.resume === true) {
      const released = giver.holdAlerts(false);
      return this.tell(context, `Alerts on — ${released} waiting will play now.`);
    }
    const kind = model.kind?.trim() ?? '';
    const preset = kind === '' ? null : await StreamApi.alertPreset(kind);
    if (!preset) {
      const presets = await StreamApi.alertPresets();
      return this.refuse(context, {
        ok: false,
        reason: 'no-such-alert',
        facts: { kind, alerts: presets.map((p) => p.getKind()).join(', ') },
      });
    }
    const draft = preset.rehearsal(model.unlinked === true);
    giver.raiseAlert(draft);
    const brand = BRAND_NAMES[preset.getBrand()];
    return this.tell(
      context,
      draft.linked
        ? `Rehearsal: the ${preset.getKind()} alert is queued (${brand}).`
        : `Rehearsal: the basic ${preset.getKind()} alert is queued (${brand}, outline).`,
    );
  }
}

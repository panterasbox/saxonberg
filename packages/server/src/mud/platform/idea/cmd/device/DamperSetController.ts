/**
 * DamperSetController — `damper <setting> [at <fire>]` and
 * `damper <fire> <setting>`: set how much air a fire draws (over {@link
 * DamperControllerBase}). Two shapes, one act.
 */

import type { CommandContext } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { DamperControllerBase, type DamperModel } from './DamperControllerBase';

export default class DamperSetController extends DamperControllerBase {
  execute(model: DamperModel, context: CommandContext): void {
    const burner = this.fireOf(model, context);
    if (!burner) return;

    // ⭐ The ladder's words are the burner's one vocabulary (W8).
    const value: number | null = burner.damperFor(model.setting ?? '');
    if (value === null) {
      // ⚠ Unreachable through the view, whose `values:` are exactly
      // these five words — kept because a controller that trusted its
      // binder and was wrong would set a fire's draft to `NaN`.
      const detail = 'Set it wide, half, low or banked.';
      MessageApi.scene(context.commandGiver)
        .topic('act.deed')
        .toSelf(Mml.compose`${detail}`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'bad-setting',
        detail,
      });
      return;
    }

    // ⭐⭐ Captured BEFORE the set, and as a STRING. `damper banked`
    // takes the light out of the room, and `Mml.thing` is LAZY — it
    // resolves when the scene is sent, so the peers' line named a forge
    // nobody could see any more. Same hazard as `cover`, and the live
    // drive is what showed it.
    const fireName = burner.getPresentation();
    burner.setDamper(value);
    MessageApi.scene(context.commandGiver)
      .topic('act.deed')
      .toSelf(Mml.compose`${DamperControllerBase.narrate(value)}`)
      .toPeers(
        Mml.compose`${Mml.actor(context.commandGiver)} works the vents on ${fireName}.`,
      )
      .send();
  }
}

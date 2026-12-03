/**
 * PowerControllerBase — what the `power` subcommands share (power-utility
 * S18, D15): one controller per subcommand over a base per noun, the
 * `title` shape.
 *
 * ⭐⭐ **A platform verb over a pack's meters.** `power` is person-innate —
 * it works anywhere inside a premises you hold, and in the street it says
 * *There's no meter here.* — so the view and these controllers are the
 * platform's (`Persona` affords it through `self`), and a kernel class may
 * never name a pack's. The pack answers through the kernel
 * {@link MeterKeeper} protocol: its keeper row sits at
 * `<root>/idea/meter/power`, found by its branch and stood up on use —
 * exactly as `analyze` finds a `Reading` by `/idea/reading/`. With no
 * keeper installed the answer is `no-meter`.
 *
 * **The controllers decide nothing.** Each resolves the giver's place,
 * loads the keeper, calls one method, and renders the answer or passes the
 * refusal on to its reason row. Whose meter it is, what a word names,
 * whether a premises has a utility — the keeper's.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { MixinApi } from '../../../../api/mixin';
import { StuffApi } from '../../../../api/stuff';
import { Template } from '../../../../lib/stuff/Template';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { MeterKeeper } from '../../../../lib/supply/MeterKeeper';

/** Where `power` answers: what you hold. */
const TOPIC = 'self.holding';

/** The branch a meter keeper's row sits under, in any root. */
const KEEPER_INFIX = '/idea/meter/';

/** The keeper `power` asks — the power meters'. */
const POWER_KEEPER = `${KEEPER_INFIX}power`;

export interface PowerModel extends CommandModel {
  /** `power order <appliance> …` — the appliance, as typed. */
  appliance?: string;
  /** `power order <appliance> <position>` — the place, as typed (`1`, `off`). */
  position?: string;
}

export abstract class PowerControllerBase extends CommandController<PowerModel> {
  /** The template path of the place the giver stands in, or `''`. */
  protected placePathOf(context: CommandContext): string {
    const giver = context.commandGiver;
    if (!MixinApi.isContainable(giver)) return '';
    return giver.getEnclosingPlace()?.getTemplatePath() ?? '';
  }

  /**
   * ⭐ The power meters' keeper — its row found by branch under any root
   * and stood up on use — or `null` where no pack keeps power meters. When
   * `null`, the refusal (`no-meter`) has been passed on already.
   */
  protected async keeper(context: CommandContext): Promise<(Stuff & MeterKeeper) | null> {
    const rows = await Template.findByPathInfix(POWER_KEEPER);
    for (const row of rows) {
      if (!row.path.endsWith(POWER_KEEPER)) continue;
      const keeper = await StuffApi.singleton<Stuff>(row.path);
      if (keeper !== null && MixinApi.isMeterKeeper(keeper)) return keeper;
    }
    this.refuse(context, { ok: false, reason: 'no-meter', facts: {} });
    return null;
  }

  /** Say `lines` to the giver. */
  protected say(context: CommandContext, lines: readonly string[]): void {
    MessageApi.scene(context.commandGiver)
      .topic(TOPIC)
      .toSelf(Mml.compose`${lines.join('\n')}\n`)
      .send();
  }

  /** `the general store` → `The general store`. */
  protected capitalized(text: string): string {
    return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
  }

  /** An order as a list — `1 the shop lights · 2 the charger`. */
  protected orderList(order: readonly string[]): string {
    return order.map((label, i) => `${i + 1} ${label}`).join(' · ');
  }
}

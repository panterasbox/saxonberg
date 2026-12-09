/**
 * PowerControllerBase — what the `power` subcommands share (power-utility
 * S18, D15): one controller per subcommand over a base per noun, the
 * `title` shape.
 *
 * ⭐⭐ **A platform verb over a pack's meters.** `power` is afforded by an
 * app on your line — `PowerApp`, Terminus Power's, free on the Exchange
 * (owner ruling 2026-12-03: *"app, works from anywhere, free from the
 * Exchange"*) — and reads your meter from anywhere, so the view and these
 * controllers are the platform's, and a kernel class may never name a
 * pack's. The pack answers through the kernel
 * {@link MeterKeeper} protocol: its keeper row sits at
 * `<root>/idea/meter/power`, kept by the `ReadingCatalogue` beside the
 * readings and stood up on use — exactly as `analyze` finds a `Reading`.
 * With no keeper installed the answer is `no-meter`.
 *
 * **The controllers decide nothing.** Each hands the keeper where the giver
 * stands and the `--at` words as typed ({@link MeterWhere}), calls one
 * method, and renders the answer or passes the refusal on to its reason
 * row. Which meter that means, whose it is, what a word names, whether a
 * premises has a utility — the keeper's.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { MixinApi } from '../../../../api/mixin';
import { StuffApi } from '../../../../api/stuff';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { MeterKeeper, MeterWhere } from '../../../../lib/supply/MeterKeeper';
import ReadingCatalogue, { READING_CATALOGUE_PATH } from '../../catalogue/ReadingCatalogue';

/** Where `power` answers: what you hold. */
const TOPIC = 'self.holding';

/** The kind of meter `power` asks after. */
const POWER_METER = 'power';

export interface PowerModel extends CommandModel {
  /** `power order <appliance> …` — the appliance, as typed. */
  appliance?: string;
  /** `power order <appliance> <position>` — the place, as typed (`1`, `off`). */
  position?: string;
  /** `--at <premises>` (every form) — which of your premises, by name, as typed. */
  at?: string;
}

export abstract class PowerControllerBase extends CommandController<PowerModel> {
  /**
   * Which meter the call means, as typed — where the giver stands and the
   * `--at` words. The keeper decides what that names.
   */
  protected whereOf(model: PowerModel, context: CommandContext): MeterWhere {
    const giver = context.commandGiver;
    const placePath = MixinApi.isContainable(giver)
      ? (giver.getEnclosingPlace()?.getTemplatePath() ?? '')
      : '';
    return { placePath, at: model.at ?? '' };
  }

  /**
   * ⭐ The power meters' keeper — asked of the kernel's dictionary of pack
   * rows, stood up on use — or `null` where no pack keeps power meters.
   * When `null`, the refusal (`no-meter`) has been passed on already.
   */
  protected async keeper(context: CommandContext): Promise<(Stuff & MeterKeeper) | null> {
    const catalogue = await StuffApi.singleton<ReadingCatalogue>(READING_CATALOGUE_PATH);
    const keeper = await catalogue.meterKeeper(POWER_METER);
    if (keeper !== null) return keeper;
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

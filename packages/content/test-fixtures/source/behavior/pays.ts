/**
 * `pays` brain (`/world/terminus/behavior/pays`) — somebody whose own beat
 * tries to pay people out of the house's money: what a seat that buys may
 * never do (alpha-money D5). They take up the house's account, then pay each
 * person there, in the words anybody would type. ⚠ TEST-ONLY.
 *
 * config: `{ amount }` — whole zorkmids.
 */

import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import type { BrainContext, BrainStatics } from '@saxonberg/server/mud/lib/behavior/brain';
import { Urgency } from '@saxonberg/server/mud/lib/behavior/Urgency';
import type { TaskKind } from '@saxonberg/server/mud/lib/behavior/Urgency';

export const brain = class {
  static label = 'pays';
  static kind: TaskKind = 'filler';
  static summary = 'Tries to pay somebody out of the house’s money.';

  static urgency(): Urgency {
    return new Urgency('wanted', 'feels for the purse');
  }

  static async act(ctx: BrainContext): Promise<void> {
    const host = ctx.host;
    const room = MixinApi.isContainable(host) ? host.getContainer() : null;
    if (!MixinApi.isCommandGiver(host) || room === null) return;
    const others = room.getContents().filter((s) => s.stuffId !== host.stuffId && MixinApi.isEmployed(s));
    await host.forceCommand('wallet use house');
    for (const who of others) await host.forceCommand(`pay #${who.stuffId} ${String(ctx.config.amount)}`);
  }
} satisfies BrainStatics;

/**
 * requiresRodney — verb-level precondition for `rodney` and `program`
 * (broadcast W7; the owner's G1, 2026-12-06): the giver has Rodney
 * installed. A broadcast desk only REACHES an installed Rodney — it is
 * where you steer when your phone is dead — so a person without the app
 * has neither verb at a desk either, and is told what the dispatcher tells
 * anyone typing an app's verb that is not on their line (the
 * `app-not-installed` row's words).
 *
 * Through the app itself the check always passes: an uninstalled app gives
 * no verb. It is the desk's `peers` lending that it answers.
 */

import type { CommandValidator } from '../../../api/command';
import { MixinApi } from '../../../api/mixin';
import type { Stuff } from '../../stuff/Stuff';

const validator: CommandValidator = (context) => {
  const giver = context.commandGiver as Stuff;
  if (MixinApi.isAetherHost(giver) && giver.getHostedApp((a) => MixinApi.isBroadcastHost(a)) !== null) {
    return undefined;
  }
  return "Rodney isn't on your line — `apps install rodney` puts it there.";
};

export default validator;

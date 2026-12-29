/**
 * NotifyReachControllerBase — `notify level` and `notify forward` (the inbox
 * build, D12; over {@link NotifyControllerBase}): the person's own policy says
 * what the name is and keeps the choice; this words its answer.
 */

import { CommandApi, type CommandContext } from "../../../../../../api/command";
import type { NotifyPolicy } from "../../../../../../lib/social/NotifyPolicy";
import { NotifyControllerBase } from "./NotifyControllerBase";

export abstract class NotifyReachControllerBase extends NotifyControllerBase {
  /** Say what was set, or refuse in its reason's words. */
  protected async answer(
    context: CommandContext,
    set: (host: NotifyPolicy) => ReturnType<NotifyPolicy["chooseReach"]>,
  ): Promise<void> {
    const me = this.hostOf(context);
    if (me === null) return;
    const done = await set(me.host);
    if (!done.ok) return this.refuse(context, done);
    const said = await CommandApi.wordReason(done.reason, done.facts);
    if (said === null) throw new Error(`notify: no reason row '${done.reason}'`);
    this.send(context, said.line);
    await this.pushProjection(me.host);
  }
}

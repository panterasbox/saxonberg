/**
 * Person tip — the inbound surface behind a name's tooltip (forums W11).
 *
 * One inbound op: `person-tip { requestId, who }` → one
 * `person-tip-result { requestId, who, tip }`. Answered for THIS socket's
 * body only, as that body acting: the relationship it carries is the
 * asker's own (their contacts' label, their acquaintance), and the card
 * facts are what `score` shows a stranger. Every read behind it is keyed
 * and already kept (`ProfileLogic.personTip`) — a tooltip never scans.
 *
 * ⚠ A read, not a dispatch: nothing runs, nothing is learned or written.
 */

import { ExecutionContextApi } from '../../mud/api/execution-context';
import { MixinApi } from '../../mud/api/mixin';
import type { Stuff } from '../../mud/lib/stuff/Stuff';
import type { Sensor } from '../../mud/lib/message/Sensor';
import type { PersonTipMessage, PersonTipResultEnvelope } from '@saxonberg/types';
import type { InboundHandler } from './index';

/** The longest `who` asked about — an identity path or `#<stuffId>`. */
const WHO_MAX = 200;

export const handlePersonTip: InboundHandler = async (ctx, message) => {
  const payload = message.payload as Partial<PersonTipMessage> | undefined;
  if (!payload || typeof payload.requestId !== 'string' || typeof payload.who !== 'string') return;
  const holder = ctx.interactive.getHolder();
  if (!holder || !MixinApi.isSensor(holder) || !MixinApi.isNotifyPolicy(holder)) return;
  const viewer = holder as Stuff & Sensor;
  const who = payload.who.trim().slice(0, WHO_MAX);
  const tip = who
    ? await ExecutionContextApi.runRoot(null, 'person.tip', async () => {
        ExecutionContextApi.tagActingAuthor(viewer);
        return holder.composePersonTip(who);
      }, { acting: { actor: viewer } })
    : null;
  const template: Omit<PersonTipResultEnvelope, 'frameId'> = {
    type: 'person-tip-result',
    requestId: payload.requestId,
    who: payload.who,
    tip,
  };
  viewer.onEnvelope(template);
};

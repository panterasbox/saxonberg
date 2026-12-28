/**
 * countsDown — what `timer … with` names keeps a span, where its kind keeps one or the other:
 * *it doesn't count down*. The words are the kind's own (`MixinRefusals`).
 */

import type { FieldValidator } from '../../../api/command';
import { MixinApi } from '../../../api/mixin';
import { MqlApi } from '../../../api/mql';
import { Mixins } from '../../mixin';

const validator: FieldValidator = (value) => {
  const not = (MqlApi.extractStuffs(value) ?? []).find((it) => MixinApi.isReminding(it) && !it.canKeep('span'));
  return not === undefined ? undefined : MixinApi.refusalFor(Mixins.Reminding, 'timer')?.replace('{}', not.getPresentation());
};

export default validator;

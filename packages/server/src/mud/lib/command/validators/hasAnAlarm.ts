/**
 * hasAnAlarm — what `alarm … with` names keeps an hour, where its kind keeps one or the other:
 * *it has no alarm to set*. The words are the kind's own (`MixinRefusals`).
 */

import type { FieldValidator } from '../../../api/command';
import { MixinApi } from '../../../api/mixin';
import { MqlApi } from '../../../api/mql';
import { Mixins } from '../../mixin';

const validator: FieldValidator = (value) => {
  const not = (MqlApi.extractStuffs(value) ?? []).find((it) => MixinApi.isReminding(it) && !it.canKeep('hour'));
  return not === undefined ? undefined : MixinApi.refusalFor(Mixins.Reminding, 'alarm')?.replace('{}', not.getPresentation());
};

export default validator;

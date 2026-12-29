/**
 * LogMixin — a person's log of this session: what the machinery told them
 * about their own commands.
 *
 * ⚠ The inbox build raises it in two waves. This one holds how much of it
 * prints, the person's own choice (`notify level log <level>`); the lines
 * themselves, the `log` verb and the printing that asks this level are its W9.
 *
 * Composed on `ShelledCharacter`: every played body, and no NPC.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { LogLevel } from '@saxonberg/types';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';

export interface Log {
  /** The lowest level of log line that prints. */
  logPrints(): LogLevel;
  /** Set it: the person's own choice, through `notify`. */
  setLogPrints(level: LogLevel): void;
}

export function LogMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  class LogMixin extends Base implements Log {
    static _mixinName = 'LogMixin';

    static fieldMeta: FieldMeta = {
      _logPrints: { persistent: true, runtimeState: true },
    };

    _logPrints: LogLevel = 'warn';

    logPrints(): LogLevel {
      return this._logPrints;
    }

    @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/SocialLogic#SocialLogic'))
    setLogPrints(level: LogLevel): void {
      this._logPrints = level;
    }

    /** Their other body prints as much. */
    forkSlice_Log(): unknown {
      return { prints: this._logPrints };
    }

    @CallSecurity(SecurityPolicies.SelfOnly)
    mergeSlice_Log(slice: unknown): void {
      this._logPrints = (slice as { prints: LogLevel }).prints;
    }
  }
  return LogMixin;
}

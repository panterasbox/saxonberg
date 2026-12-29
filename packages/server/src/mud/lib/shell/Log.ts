/**
 * LogMixin — a person's log of this session: what the machinery told them
 * about their own commands (the inbox build, D16).
 *
 * ⭐ Fed by `MudlogLogic` alone, a line at a time, whatever prints: the last
 * 500 are kept and the person's own level (`notify level log <level>`) says
 * which are shown as they happen. The command echo, `ping` and `errors` share
 * the diagnostic topic and never come here.
 *
 * In memory: the session ends with the body, so signing out empties it, and a
 * dropped connection that comes back finds it as it was. The person's other
 * bodies (a circle's, a shade) carry it in and hand it back.
 *
 * Composed on `ShelledCharacter`: every played body, and no NPC.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { LogLevel } from '@saxonberg/types';
import type { CommandContributions } from '../../api/command';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { MixinApi } from '../../api/mixin';
import { Mml } from '../../api/mml';
import { DocumentApi } from '../../api/document';

/** The levels of a log line, quietest first. */
export const LOG_LEVELS: readonly LogLevel[] = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'];

/** How wide a level's word is printed, so what follows lines up. */
export const LEVEL_COLUMN = Math.max(...LOG_LEVELS.map((l) => l.length));

/** How many lines a session keeps. */
const LINES_KEPT = 500;

/**
 * ⭐ Who carries a log between a person's bodies: the body itself, for a circle
 * it goes into or comes out of, and the way back from a death. A log is its
 * holder's alone, so its slice is no way to read or write somebody else's.
 */
const LogCarriers = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.FromModule('/platform/idea/api/ConditionLogic#ConditionLogic'),
);

/** The kind a saved log is stored as. */
const LOG_KIND = 'log';

/** One line of the log. */
export interface LogLine {
  /** The id of the frame that said it, or would have. */
  id: string;
  /** Real milliseconds. */
  at: number;
  level: LogLevel;
  /** What said it (`shell`, `command`), when it says. */
  category: string | null;
  /** The words, as markup; a second line is its detail. */
  said: string;
}

/** What `log save` answers: where the copy is, or why there is none. */
export type LogSaved =
  | { ok: true; path: string }
  | { ok: false; reason: 'log-no-home' | 'log-nothing-to-save' | 'log-already-saved'; facts: Record<string, string> };

export interface Log {
  /** The lowest level of log line that prints. */
  logPrints(): LogLevel;
  /** Set it: the person's own choice, through `notify`. */
  setLogPrints(level: LogLevel): void;
  /** Is a line at `level` shown as it happens? */
  logShows(level: LogLevel): boolean;
  /** Keep one line, whatever prints. */
  keepLogLine(line: LogLine): void;
  /** This session's lines, oldest first. */
  sessionLog(): readonly LogLine[];
  /** Keep a copy of the log in this person's home, under `name`. */
  saveLog(name: string): Promise<LogSaved>;
  /** The log their other body carries in. */
  forkSlice_Log(): unknown;
  /** The log their other body hands back. */
  mergeSlice_Log(slice: unknown): void;
}

export function LogMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  class LogMixin extends Base implements Log {
    static _mixinName = 'LogMixin';

    static fieldMeta: FieldMeta = {
      _logPrints: { persistent: true, runtimeState: true },
    };

    static commandContributions: CommandContributions = {
      self: ['platform/cmd/shell/log.yaml'],
      peers: [],
      environment: [],
    };

    _logPrints: LogLevel = 'warn';

    /** This session's lines. Never stored: a restart, or signing out, empties it. */
    private _sessionLog: LogLine[] = [];

    logPrints(): LogLevel {
      return this._logPrints;
    }

    @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/SocialLogic#SocialLogic'))
    setLogPrints(level: LogLevel): void {
      this._logPrints = level;
    }

    logShows(level: LogLevel): boolean {
      return LOG_LEVELS.indexOf(level) >= LOG_LEVELS.indexOf(this._logPrints);
    }

    @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/MudlogLogic#MudlogLogic'))
    keepLogLine(line: LogLine): void {
      this._sessionLog = [...this._sessionLog, line].slice(-LINES_KEPT);
    }

    @CallSecurity(SecurityPolicies.TheirOwnAct)
    sessionLog(): readonly LogLine[] {
      return this._sessionLog;
    }

    @CallSecurity(SecurityPolicies.TheirOwnAct)
    async saveLog(name: string): Promise<LogSaved> {
      const me = this as unknown as Stuff;
      const home = MixinApi.isWorkspace(me) ? me.getHomePath() : null;
      if (home === null) return { ok: false, reason: 'log-no-home', facts: {} };
      if (this._sessionLog.length === 0) return { ok: false, reason: 'log-nothing-to-save', facts: {} };
      // A file name, whatever was typed: the answer says what it became.
      const leaf = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || LOG_KIND;
      const path = `${home}/logs/${leaf}`;
      if ((await DocumentApi.read(path)) !== null) return { ok: false, reason: 'log-already-saved', facts: { name: leaf } };
      await DocumentApi.save(
        path,
        LOG_KIND,
        {
          savedAt: Date.now(),
          lines: this._sessionLog.map((l) => `${new Date(l.at).toISOString()} ${l.level} ${l.category ?? '-'}: ${Mml.flatten(l.said)}`),
        },
        'new',
      );
      return { ok: true, path: `~/logs/${leaf}` };
    }

    @CallSecurity(LogCarriers)
    forkSlice_Log(): unknown {
      return { prints: this._logPrints, lines: [...this._sessionLog] };
    }

    @CallSecurity(LogCarriers)
    mergeSlice_Log(slice: unknown): void {
      const { prints, lines } = slice as { prints: LogLevel; lines: LogLine[] };
      this._logPrints = prints;
      // Both bodies may have been told something meanwhile: each line once, in order.
      const all = new Map([...this._sessionLog, ...lines].map((l) => [l.id, l]));
      this._sessionLog = [...all.values()].sort((a, b) => a.at - b.at).slice(-LINES_KEPT);
    }
  }
  return LogMixin;
}

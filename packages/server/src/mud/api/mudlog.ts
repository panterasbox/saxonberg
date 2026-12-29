/**
 * MudlogApi — in-game messaging facility for log-style content.
 *
 * Every call delivers to a Sensor. Topic is `shell.diagnostic` for every level; the level and
 * category ride the frame's own tags. Recipient resolution:
 *
 *   1. `opts.to` (Sensor or Sensor[]) → deliver to those. ⭐ Honored from
 *      the diagnostics router and the shell alone; from anybody else it is
 *      passed over.
 *   2. Else `ExecutionContextApi.getCurrentCommandContext()?.commandGiver`
 *      → deliver to the command giver.
 *   3. Else whoever caused the work running now (a command's own late work).
 *   4. Else throw — no stdout fallback. MudlogApi is purely an in-game
 *      messaging facility; stdout/file logging is a separate concern.
 *
 * ⭐ A player's line is kept in their log whatever its level (`LogMixin`), and
 * printed when their own level lets it. An NPC is shown it and keeps nothing.
 *
 * Frame construction is internal — MudlogApi knows its recipients
 * explicitly and doesn't need Scene's per-audience plumbing. It does
 * stamp `meta.commandId` and `meta.causingCommandId` from
 * ExecutionContext, same as Scene.
 *
 * This Api is a thin forwarding shell: the logic lives in the
 * hot-reloadable {@link MudlogLogic} singleton at `/platform/idea/api/mudlog`,
 * reached synchronously via `StuffApi.singletonSync`. The author-facing
 * overload pairs live here; the logic methods take the resolved
 * implementation signature. `dest /platform/idea/api/mudlog` reloads it.
 */

import type { Stuff } from '../lib/stuff/Stuff';
import type { Sensor } from '../lib/message/Sensor';
import type { LogLevel } from '@saxonberg/types';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { MudlogLogic } from '../platform/idea/api/MudlogLogic';
import { Mml } from './mml';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { ExecutionContextApi } from './execution-context';

type SensorStuff = Stuff & Sensor;

export interface MudlogOptions {
  /** Who it is for, from the two modules that may say; see the header. */
  to?: SensorStuff | SensorStuff[];
  payload?: unknown;
  /** The person has been told this another way: kept in their log, and not printed there and then. */
  told?: boolean;
}

/**
 * Who may name a recipient (the inbox build, D17): the diagnostics router, whose
 * line is for whoever keeps what broke, and the shell, whose line is for the
 * giver whose words it is expanding. Anybody else's `to` is passed over: a
 * line goes to the person whose command is running, and a log is nobody's
 * way to write to somebody.
 */
const NamesItsReader = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/DiagnosticLogic#DiagnosticLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/ShellLogic#ShellLogic'),
);

const LOGIC_PATH = '/platform/idea/api/mudlog';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/MudlogLogic', import.meta.url)
);

/** Resolve the HMR-able MudlogLogic singleton (sync). */
function logic(): MudlogLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'MudlogLogic'
      ) as typeof MudlogLogic | null) ?? MudlogLogic)()
  );
}

export class MudlogApi {
  private constructor() {}

  /** Asked HERE, where the calling module is known: past this face every caller is this Api. */
  static #namesItsReader(): boolean {
    return NamesItsReader.allows(ExecutionContextApi.getCaller(), MudlogApi, 'to') === true;
  }

  static trace(body: Mml, opts?: MudlogOptions): void;
  static trace(category: string, body: Mml, opts?: MudlogOptions): void;
  static trace(
    a: string | Mml,
    b?: Mml | MudlogOptions,
    c?: MudlogOptions
  ): void {
    logic().trace(a, b, c, MudlogApi.#namesItsReader());
  }

  static debug(body: Mml, opts?: MudlogOptions): void;
  static debug(category: string, body: Mml, opts?: MudlogOptions): void;
  static debug(
    a: string | Mml,
    b?: Mml | MudlogOptions,
    c?: MudlogOptions
  ): void {
    logic().debug(a, b, c, MudlogApi.#namesItsReader());
  }

  static info(body: Mml, opts?: MudlogOptions): void;
  static info(category: string, body: Mml, opts?: MudlogOptions): void;
  static info(
    a: string | Mml,
    b?: Mml | MudlogOptions,
    c?: MudlogOptions
  ): void {
    logic().info(a, b, c, MudlogApi.#namesItsReader());
  }

  static warn(body: Mml, opts?: MudlogOptions): void;
  static warn(category: string, body: Mml, opts?: MudlogOptions): void;
  static warn(
    a: string | Mml,
    b?: Mml | MudlogOptions,
    c?: MudlogOptions
  ): void {
    logic().warn(a, b, c, MudlogApi.#namesItsReader());
  }

  static error(body: Mml, opts?: MudlogOptions): void;
  static error(category: string, body: Mml, opts?: MudlogOptions): void;
  static error(
    a: string | Mml,
    b?: Mml | MudlogOptions,
    c?: MudlogOptions
  ): void {
    logic().error(a, b, c, MudlogApi.#namesItsReader());
  }

  static fatal(body: Mml, opts?: MudlogOptions): void;
  static fatal(category: string, body: Mml, opts?: MudlogOptions): void;
  static fatal(
    a: string | Mml,
    b?: Mml | MudlogOptions,
    c?: MudlogOptions
  ): void {
    logic().fatal(a, b, c, MudlogApi.#namesItsReader());
  }

  /**
   * Hook for log4j-style "skip composition when disabled" guards. v1
   * always returns true; future enhancements (per-category levels,
   * dynamic config) plug in here.
   */
  static isEnabled(category: string | undefined, level: LogLevel): boolean {
    return logic().isEnabled(category, level);
  }
}

SecurityApi.decorateApiClass(MudlogApi);

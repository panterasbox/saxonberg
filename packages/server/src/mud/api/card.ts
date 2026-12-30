/**
 * CardApi — the card surface's one gated face.
 *
 * ⭐⭐ **One birth path.** A card exists because a **command** caused the
 * server to push it. The client no longer infers a card from a changed
 * query result, and it cannot open one at the wire level either —
 * `MqlSubscribeMessage` has no field that would name a card, only the
 * one `chrome: 'self'` shelf subscription.
 *
 * ⭐ **Two independent axes.** *Pinned* is the whole lifetime rule
 * (unpinned cards age out of a relevance window; pinned cards stay until
 * dismissed). *Live* is orthogonal and opt-in — a card is static by
 * default, resolved once and stamped with when. All four combinations
 * are meaningful, and neither implies the other.
 *
 * The state lives on the `CardRegistry` singleton at `/platform/idea/registry/CardRegistry`;
 * the orchestration lives in the hot-reloadable {@link CardLogic}
 * singleton at `/platform/idea/api/card`, reached synchronously via
 * `StuffApi.singletonSync`. `dest /platform/idea/api/card` reloads the logic
 * without closing anybody's cards.
 *
 * See [card-surface.md](../../../../docs/subsystems/card-surface.md).
 */

import type { CardCloseReason, CardId } from '@saxonberg/types';
import type Interactive from '../platform/idea/Interactive';
import type CardRegistry from '../platform/idea/registry/CardRegistry';
import type { CardOpenOptions } from '../platform/idea/registry/CardRegistry';
import type { CommandContext } from './command';
import { SecurityApi, type ApiNeed } from './security';
import { TemplatePaths } from '../lib/paths';
import { MixinApi } from './mixin';
import type { Stuff } from '../lib/stuff/Stuff';
import { ScheduleApi, type ScheduleHandle } from './schedule';
import { ExecutionContextApi } from './execution-context';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { CardLogic } from '../platform/idea/api/CardLogic';
import { CARDS, CARDS_BY_NAME } from '../lib/connection/Cards';
import type { CardDefinition, CardSource } from '../lib/connection/Cards';
import { fileURLToPath } from 'url';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';

export type { CardOpenOptions };
export type { CardDefinition, CardSource };
export { CARDS, CARDS_BY_NAME };

// DI seam: re-exported so `CardRegistry` registers its class through this
// facade rather than importing the logic singleton directly (the
// no-import-from-*Logic rule). Pure pass-through re-export.
export { registerCardRegistryClass } from '../platform/idea/api/CardLogic';

const LOGIC_PATH = '/platform/idea/api/card';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/CardLogic', import.meta.url),
);

/** The registry, when the manifest (or a lazy card op) has stood it up. */
function registryOrNull(): CardRegistry | null {
  return (
    StuffApi.findByTemplatePath<CardRegistry>('/platform/idea/registry/CardRegistry') ??
    null
  );
}

/** Resolve the HMR-able CardLogic singleton (sync). */
function logic(): CardLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'CardLogic',
      ) as typeof CardLogic | null) ?? CardLogic)(),
  );
}

export class CardApi {
  /**
   * ⭐ A live card's subscription is the MQL source's, opened
   * synchronously so its first answer rides `card-opened`
   * (navigation-server D1): the source must already stand.
   */
  static readonly needs: readonly ApiNeed[] = [TemplatePaths.mqlSubscriptionRegistry];

  private constructor() {}

  /**
   * ⭐⭐ **Open a card from a running command, or touch the one that
   * already carries its key.**
   *
   * Called **from the controller**, because only the controller knows
   * the resolved operand (`look`'s target, `wiki`'s slug, `help`'s
   * topic) and the prose it just emitted. The YAML `opens_card:`
   * declaration is the **gate**, not decoration: this throws when the
   * running command's view did not declare the card — so the vocabulary
   * stays declarative and greppable while the call site stays where the
   * subject is known.
   *
   * Returns the card's instance id, or `null` when there is no viewer.
   */
  public static open(
    context: CommandContext,
    cardId: CardId,
    opts: Omit<CardOpenOptions, 'key'> & { key?: string } = {},
  ): string | null {
    /*
     * ⚠⚠ **A forced command carries no `interactive`, and arrival is a
     * forced command.**
     *
     * `context.interactive` is *the connection that originated the
     * command*, and it is genuinely optional: `Focused.autoLookOnArrival`
     * forces a `look` from inside the traverse, so nothing originated it
     * from a socket. Read literally, that made every room card born of
     * WALKING return `null` — silently, because a null open is how a
     * card politely declines. Every room card came from the arrangement
     * or a typed `look`, and walking around simply mutated the one.
     *
     * A card belongs to the PLAYER, not to the keystroke, so fall back
     * to the giver's own connections. A giver with several (multiplexed
     * sessions) gets the card on each, which is the same thing every
     * other push does.
     */
    const interactive =
      context.interactive ??
      CardApi.#interactiveOfRunningCommand() ??
      CardApi.#interactiveFor(context.commandGiver);
    if (!interactive) return null;
    const declared = context.command?.opensCards ?? [];
    if (!declared.includes(cardId)) {
      throw new Error(
        `CardApi.open: '${context.verb}' did not declare opens_card: ` +
          `${cardId}` +
          (declared.length
            ? ` (it declares ${declared.join(', ')})`
            : ' (it declares none)'),
      );
    }
    const key = opts.key ?? CardApi.keyFor(context, cardId);
    return logic().open(interactive, cardId, { ...opts, key });
  }

  /**
   * ⭐ The connection behind the command that is RUNNING this one — the
   * walk whose arrival forces a `look`. Without it the forced look fell
   * to the player's first connection, so a player with two (two tabs,
   * or two people sharing a dev login) had the room card land on the
   * other one and their panel went empty.
   */
  static #interactiveOfRunningCommand(): Interactive | null {
    const stack = ExecutionContextApi.getCommandStack();
    for (let i = stack.length - 1; i >= 0; i--) {
      const ia = (stack[i]?.context as { interactive?: Interactive } | undefined)?.interactive;
      if (ia) return ia;
    }
    return null;
  }

  /**
   * The giver's own connection, for a command nobody typed.
   *
   * ⚠ First of the set: a multiplexed player has several, and the card
   * substrate is per-Interactive. Pushing to one is the shape every
   * other single-connection surface already has; fanning out is a
   * separate decision from making arrival work at all.
   */
  static #interactiveFor(giver: Stuff | null): Interactive | null {
    if (!giver || !MixinApi.isHasInteractive(giver)) return null;
    for (const i of giver.getInteractives()) return i;
    return null;
  }

  /**
   * The normalized command this context would key a card on — the dedup
   * identity. Exposed so a controller can compute the key once and reuse
   * it (`touch` takes a key, not a context).
   */
  public static keyFor(context: CommandContext, cardId: CardId): string {
    const normalized = logic().normalizeKey(context);
    return normalized || CARDS[cardId].command;
  }

  /**
   * ⭐ The command that opens the document of `kind` at `path` as its own
   * card (cms D4b), or `null` when no card row lists the kind. The CARD
   * says which kinds it opens (`opensKinds`), so no kind row carries it.
   * `<path>` fills with `path`, `<leaf>` with its last segment, and any
   * other `<name>` with the document's own `fields[name]` — a name with no
   * text there answers `null` (no button rather than a broken command).
   *
   * ⚠ Opens nothing, reads nothing and takes no reader (cms D23): a pure
   * lookup of public card rows over its arguments, so it cannot confirm
   * that anything is at `path`. Kept that way — no `await` in it.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static openerFor(
    kind: string,
    path: string,
    fields: Readonly<Record<string, unknown>> = {},
  ): string | null {
    for (const def of Object.values(CARDS)) {
      const command = def.opensKinds?.[kind];
      if (command === undefined) continue;
      const leaf = path.slice(path.lastIndexOf('/') + 1);
      let missing = false;
      const filled = command.replace(/<([a-z][a-zA-Z]*)>/g, (_whole, name: string) => {
        if (name === 'path') return path;
        if (name === 'leaf') return leaf;
        const value = fields[name];
        if (typeof value === 'string' && value !== '') return value;
        missing = true;
        return '';
      });
      return missing ? null : filled;
    }
    return null;
  }

  /** Whether the catalogue declares this card live. */
  public static isLive(cardId: CardId): boolean {
    return logic().isLive(cardId);
  }

  /* ─── test seams ─── */

  public static _sweepNowForTesting(windowMs: number, now?: number): number {
    SecurityApi.assertTestOnly('_sweepNowForTesting');
    return logic().sweepNow(windowMs, now);
  }

  public static _getSizeForTesting(): number {
    SecurityApi.assertTestOnly('_getSizeForTesting');
    return logic()._getSize();
  }

  public static _clearAllForTesting(): void {
    SecurityApi.assertTestOnly('_clearAllForTesting');
    logic()._clearAll();
  }

  /**
   * The AC-8 seam: how many recurring handles the sweep owns. One for
   * the whole set, or none — never one per card. (The handle lives on
   * the CardRegistry since the boot() retirement; a not-yet-seeded
   * registry owns none.)
   */
  public static _sweepHandleCountForTesting(): number {
    SecurityApi.assertTestOnly('_sweepHandleCountForTesting');
    return registryOrNull()?._sweepHandleCountForTesting() ?? 0;
  }

  /**
   * How many connections hold a feed of cards — the soak's growth read
   * (sweep-2 PG4): one left behind by a socket that closed is a leak.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/TestHarnessLogic#TestHarnessLogic'))
  public static feedCount(): number {
    return registryOrNull()?.feedCount() ?? 0;
  }

  /** Drop the sweep handle so a test can assert the install path again. */
  public static _resetSweepForTesting(): void {
    SecurityApi.assertTestOnly('_resetSweepForTesting');
    registryOrNull()?._resetSweepForTesting();
  }
}

SecurityApi.decorateApiClass(CardApi);

/**
 * UpdateEventsHook — hooks `Collections.UpdateEvents` save/delete so only
 * the box's own writers touch the box's ledger (#366).
 *
 * The ledger's rows decide the week's `.N`, the "Back in about…"
 * estimate, the crash read at boot and the release notes, so a forged
 * `boot`, `stop` or `apply` row is a lie the box tells about itself.
 * `UpdateEvent` is a `Document` — built with `new`, never proxied, so a
 * `@CallSecurity` on it is inert — and `PersistApi.save` refuses only
 * eval. This hook is the chokepoint every write passes, whichever door it
 * came through (`Document.save`, `PersistApi.save`); a batch write
 * (`saveMany`) and a bulk delete (`deleteMany`) are refused on a hooked
 * collection, so no write reaches the ledger around it.
 *
 * ⭐ The writers are backend code with no stamped module id, so the gate
 * reads WHERE the write was made rather than who made it: below the
 * write's own frames (the `PersistApi` door and this hook) there is
 * either nothing at all — the process edge, `AppBootstrap`'s boot row —
 * or exactly one root that names `boot`, `stop` or `update` as acting
 * (the stop's root and the follower's). Any other frame below is world
 * code: a controller, a brain, a script, a pack's `source/`. Only the
 * framework, the Api tier and `backend/` may plant a root at all, so world
 * code can neither be the process edge nor borrow one of those roots —
 * the `SystemRootOf` argument (SecurityPolicies), applied to a write
 * whose own door adds frames of its own.
 *
 * ⚠ Mistake-level, like every stack check.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { AroundSaveHookMixin } from '../../../lib/persistence/AroundSaveHook';
import { AroundDeleteHookMixin } from '../../../lib/persistence/AroundDeleteHook';
import { ExecutionContextApi, FrameKind } from '../../../api/execution-context';
import { PersistApi } from '../../../api/persist';
import { SecurityError } from '../../../lib/security/errors';

const UpdateEventsHookBase = AroundSaveHookMixin(AroundDeleteHookMixin(Idea));

/** The systems whose roots write the ledger: the boot, the stop, the follower. */
const WRITERS: ReadonlySet<string> = new Set(['boot', 'stop', 'update']);

export default class UpdateEventsHook extends UpdateEventsHookBase {
  override async aroundSave(
    collection: string,
    doc: Record<string, unknown>,
    next: (doc: Record<string, unknown>) => Promise<string>
  ): Promise<string> {
    this.assertWriter(collection, 'save');
    return next(doc);
  }

  override async aroundDelete(
    collection: string,
    id: string,
    next: (id: string) => Promise<void>
  ): Promise<void> {
    this.assertWriter(collection, 'delete');
    return next(id);
  }

  /**
   * Refuse unless the write was made at the process edge or directly
   * under a `boot` / `stop` / `update` root (see the module header).
   */
  private assertWriter(collection: string, op: 'save' | 'delete'): void {
    const stack = ExecutionContextApi.getCallStack();
    // The write's own frames: the innermost `PersistApi` door, else this
    // hook's own dispatch (a backend write straight to the manager).
    let at = -1;
    for (let i = stack.length - 1; i >= 0; i--) {
      if (stack[i]!.target === PersistApi) {
        at = i;
        break;
      }
    }
    if (at < 0) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i]!.target === this) {
          at = i;
          break;
        }
      }
    }
    const below = at < 0 ? stack : stack.slice(0, at);
    if (below.length === 0) return;
    const root = below[0]!;
    const system = root.metadata?.actingSystem;
    if (
      below.length === 1 &&
      root.kind === FrameKind.Root &&
      root.target === null &&
      typeof system === 'string' &&
      WRITERS.has(system)
    ) {
      return;
    }
    throw new SecurityError(
      `${collection}: only the boot, the stop and the follower write the box's ledger (${op} refused)`,
      { methodName: op, policyName: 'UpdateEventsWriters' }
    );
  }
}

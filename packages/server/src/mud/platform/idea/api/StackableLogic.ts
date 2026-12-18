// StackableLogic — the hot-reloadable logic singleton behind
// StackableApi. (Doc comment lives on the class declaration below so
// @internal lands on the reflection TypeDoc emits, not on the module.)

import type {
  EmptyResultNote,
  QuantityClampedNote,
  QuantityClampedRejectedNote,
  TargetDeclinedNote,
} from '@saxonberg/types';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Container } from '../../../lib/spatial/Container';
import type { Containable } from '../../../lib/spatial/Containable';
import type { Stackable } from '../../../lib/stuff/Stackable';
import type { AnyConstructor } from '../../../api/mixin';
import { ContainmentApi } from '../../../api/containment';
import { MessageApi } from '../../../api/message';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { Currency } from '../../../lib/banking/Currency';
import { Money } from '../../../lib/banking/Money';
import { Refusal } from '../../../lib/errors';
import { ExecutionContextApi } from '../../../api/execution-context';
import type {
  ApplyQuantityResult,
  StackActionResult,
  StackApplyQuantity,
  StackApplyStatus,
} from '../../../api/stackable';

/**
 * The four note kinds `applyQuantity` ever emits. Internal alias —
 * controllers consume the canonical types directly from
 * `@saxonberg/types` and forward `result.notes` into `ctx.note(...)`
 * without naming the kinds individually.
 */
type StackNote =
  | QuantityClampedNote
  | QuantityClampedRejectedNote
  | EmptyResultNote
  | TargetDeclinedNote;

type StackableStuff = Stuff & Stackable;

// `AnyOf(FromModule, SelfOnly)`: `FromModule` admits the `StackableApi`
// facade forwarders (and the merge-on-arrival hook callback, which calls
// through them); `SelfOnly` admits the intra-singleton `this.split()` /
// `this.merge()` self-calls inside `applyQuantity`.
const StackableApiCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/stackable#StackableApi'),
  SecurityPolicies.SelfOnly
);
/** The F1 object face: a Stackable host forwards its own split/absorb. */
const StackCallers = SecurityPolicies.AnyOf(
  StackableApiCallers,
  SecurityPolicies.AllOf(
    SecurityPolicies.FromMixin('StackableMixin'),
    SecurityPolicies.SelfSubject(0),
  ),
);

/**
 * StackableLogic — the hot-reloadable logic singleton behind
 * {@link StackableApi}.
 *
 * Lives at `/platform/idea/api/stackable` (a stateless `Stuff` singleton, no backing
 * `Template`); `StackableApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Any module that grabs this singleton and
 * calls a method other than through the Api gets `SecurityError`.
 *
 * Stateless by construction (no `onCreate` override). The
 * `applyQuantity` orchestrator makes intra-singleton `this.split()` /
 * `this.merge()` self-calls, so every method carries
 * `AnyOf(FromModule, SelfOnly)` (the guts-variant recipe): `FromModule`
 * admits the facade forwarders, `SelfOnly` admits the self-calls.
 * Stateless unit-count helpers are module-private free functions
 * (off-class, ungated, un-callable from outside).
 *
 * `split` / `merge` keep their `@CallSecurity(ApiOnly)` guard on the
 * *facade* (see {@link StackableApi}) — bypassing the merge-on-arrival
 * ripple / `placeDirect` semantics is too powerful for player- or
 * author-tier code, and that public-surface protection is preserved by
 * the forwarder's decorator.
 *
 * The gate is applied **per public method**, not at the class level —
 * see {@link MaterialLogic} for why.
 *
 * @internal
 */
@Unshadowable
export class StackableLogic extends ApiLogic {
  /** See {@link StackableApi.split}. */
  @CallSecurity(StackCallers)
  public async split(
    source: StackableStuff,
    n: number
  ): Promise<StackableStuff> {
    if (!Number.isInteger(n) || n < 1) {
      throw new Error(
        `StackableApi.split: n must be a positive integer (got ${n})`
      );
    }
    if (n > source.getQuantity()) {
      throw new Error(
        `StackableApi.split: n=${n} exceeds source quantity ${source.getQuantity()}`
      );
    }
    if (!source.canSplit(n)) {
      throw new Error(
        `StackableApi.split: canSplit(${n}) vetoed`
      );
    }
    if (n === source.getQuantity()) {
      // Whole-stack short circuit. Caller will move the entire stack;
      // no new Stuff is needed.
      return source;
    }

    const path = source.getTemplatePath();
    if (path === null) {
      throw new Error(
        `StackableApi.split: source has no templatePath; cannot clone a sibling`
      );
    }

    const splitoff = (await StuffApi.clone<StackableStuff>(path));
    if (!MixinApi.isStackable(splitoff)) {
      // Defensive: cloning at the source's templatePath should produce
      // an instance of the same class. If it doesn't compose
      // Stackable, the world is misconfigured — bail loudly.
      throw new Error(
        `StackableApi.split: clone at '${path}' did not produce a Stackable Stuff`
      );
    }
    // ⭐ The source may have changed while the clone was awaited (money-sweep
    // D4): a second split, a merge or a spend took from it. Re-check before
    // a field is copied — the split-off is still blank (no identity, worth
    // nothing), so destroying it posts nothing. Exactly `n` left is the
    // whole-stack case after all; less than `n` is refused as the first
    // check would have refused it.
    if (source.isDestroyed() || n >= source.getQuantity()) {
      StuffApi.destruct(splitoff);
      if (!source.isDestroyed() && n === source.getQuantity()) return source;
      const left = source.isDestroyed() ? 0 : source.getQuantity();
      throw new Error(
        `StackableApi.split: n=${n} exceeds source quantity ${left} — it ` +
          `changed while the split was cloned`
      );
    }

    // Copy stack-identity fields. The walk is the union of both
    // classes' lists (canonically, `splitoff` has the same shape as
    // source, but the union form keeps subclass cases honest).
    const fields = MixinApi.getAllStackIdentityFields(
      source.constructor as AnyConstructor
    );
    for (const f of fields) {
      StuffApi.copyField(source, splitoff, f);
    }
    // A split-off of a cracked pile is cracked: visible flaws are part of
    // what makes it this pile (Stackable.canMergeWith's flaw signature).
    if (MixinApi.isIntegrity(splitoff)) splitoff.takeFlawsFrom(source, true);

    splitoff.setQuantity(n);
    source.setQuantity(source.getQuantity() - n);

    // Note: the slate uses "environment" colloquially; the codebase's
    // Containable surface is `getContainer` / `setContainer`. Same
    // concept, the method names differ.
    const env = MixinApi.isContainable(source)
      ? source.getContainer()
      : null;
    if (env !== null) {
      ContainmentApi.placeDirect(
        splitoff as unknown as Stuff & Containable,
        env as Stuff & Container
      );
    }
    // If source has no container (sitting in limbo), the splitoff
    // also has none — both stacks exist in the same null-container state.

    source.onSplit(splitoff);
    return splitoff;
  }

  /** See {@link StackableApi.merge}. */
  @CallSecurity(StackCallers)
  public merge(survivor: StackableStuff, absorbed: StackableStuff): void {
    if (!MixinApi.isStackable(survivor) || !MixinApi.isStackable(absorbed)) {
      throw new Error(
        'StackableApi.merge: both arguments must compose StackableMixin'
      );
    }
    if (survivor === absorbed) {
      throw new Error('StackableApi.merge: cannot merge a stack into itself');
    }
    if (!survivor.canMergeWith(absorbed)) {
      throw new Error(
        'StackableApi.merge: survivor.canMergeWith(absorbed) returned false'
      );
    }
    survivor.setQuantity(survivor.getQuantity() + absorbed.getQuantity());
    // ⭐ The absorbed coin is ACCOUNTED — its value is in the survivor — so it
    // goes at zero, and its destruct writes nothing off (money-sweep D4).
    if (MixinApi.isCash(absorbed)) absorbed.setQuantity(0);
    survivor.takeFromAbsorbed(absorbed);
    StuffApi.destruct(absorbed);
    survivor.onMerged(absorbed);
  }

  /** See {@link StackableApi.applyQuantity}. */
  @CallSecurity(StackableApiCallers)
  public async applyQuantity<R>(
    candidates: Stuff[],
    quantity: StackApplyQuantity,
    action: (
      operand: Stuff,
      applied: number
    ) => Promise<StackActionResult<R>>,
    opts: { field: string; query?: string }
  ): Promise<ApplyQuantityResult<R>> {
    const field = opts.field;
    const notes: StackNote[] = [];
    const payloads: R[] = [];

    if (candidates.length === 0) {
      notes.push({
        kind: 'empty-result',
        field,
        query: opts.query ?? '',
      });
      return {
        ok: false,
        applied: 0,
        status: 'declined',
        notes,
        payloads,
      };
    }

    const isCount = quantity.value.kind === 'count';
    const isStrict = quantity.mode === 'strict';
    // ⭐ Coin is named by VALUE (money-sweep PG2): a count of cash is read
    // as the pieces that make that amount. A count that names no whole
    // number of pieces matches nothing, as a fraction always did.
    const pieces = isCount
      ? piecesFor(candidates, (quantity.value as { kind: 'count'; n: number }).n)
      : Infinity;
    if (pieces === null) {
      notes.push({ kind: 'empty-result', field, query: opts.query ?? '' });
      return { ok: false, applied: 0, status: 'declined', notes, payloads };
    }
    const requested = pieces;

    // ⭐ Coin is spent by value, never clamped (money-sweep PG4(e)): naming
    // more of your own coin than you carry refuses with the one short-of-cash
    // line — `give 50 zorkmids` with ⊙20 gives nothing, it does not give ⊙20.
    const cash = isCount ? cashCurrencyOf(candidates) : null;
    if (cash !== null && sumUnits(candidates) < requested) {
      const per = Currency.soleDenomination(cash).valueMinor;
      const total = sumUnits(candidates);
      if (carriedByActor(candidates)) {
        throw new Refusal('insufficient-coin', {
          amount: Money.of(requested * per, cash).renderSignFixed(),
          have: Money.of(total * per, cash).renderSignFixed(),
        });
      }
      // Not yours (`get 50 zorkmids` off a floor): a strict shortfall still
      // speaks VALUE — the currency's units, never a piece count.
      if (isStrict) {
        const units = Currency.of(cash).minorPerUnit;
        notes.push({
          kind: 'quantity-clamped-rejected',
          field,
          requested: (requested * per) / units,
          available: (total * per) / units,
        });
        return { ok: false, applied: 0, status: 'declined', notes, payloads };
      }
    }

    // Strict pre-check: under count + strict, sum total available units
    // and decline if short. The action never runs in that case.
    if (isCount && isStrict) {
      const total = sumUnits(candidates);
      if (total < requested) {
        notes.push({
          kind: 'quantity-clamped-rejected',
          field,
          requested,
          available: total,
        });
        return {
          ok: false,
          applied: 0,
          status: 'declined',
          notes,
          payloads,
        };
      }
    }

    let applied = 0;
    let remaining = isCount ? requested : Infinity;
    let anyOk = false;
    let anyDecline = false;

    for (const c of candidates) {
      if (remaining <= 0) break;
      const units = unitCount(c);
      const contribution = Math.min(units, remaining);
      if (contribution <= 0) continue;

      let operand: Stuff = c;
      let splitInto: StackableStuff | null = null;
      if (MixinApi.isStackable(c) && contribution < c.getQuantity()) {
        operand = await this.split(c, contribution);
        splitInto = operand as StackableStuff;
      }

      const result = await action(operand, contribution);

      if (result.ok) {
        anyOk = true;
        applied += contribution;
        remaining -= contribution;
        payloads.push(result.payload);
      } else {
        anyDecline = true;
        notes.push({
          kind: 'target-declined',
          target: MessageApi.refOf(c),
          reason: result.reason,
        });
        if (splitInto !== null && MixinApi.isStackable(c)) {
          // Restack the splitoff back into the candidate (un-subdivision,
          // symmetric to split). ⚠ Only when the stack will take it back:
          // a split lump need not stay mergeable with what it came off (a
          // clay lump's own state read diverges), and a refused `get 1
          // clay` threw "canMergeWith returned false" out of the command
          // (the ceramics drive C, run 27). Then it is simply a lump of its own.
          if (c.canMergeWith(splitInto)) this.merge(c, splitInto);
        }
        // remaining unchanged — the requested count still has its
        // budget; continue the walk to next candidate.
      }
    }

    // Lenient clamp: count + lenient + remaining > 0 means we ran out
    // of supply before reaching the requested count.
    if (
      isCount &&
      !isStrict &&
      remaining > 0 &&
      (anyOk || !anyDecline)
    ) {
      notes.push({
        kind: 'quantity-clamped',
        field,
        requested,
        applied,
      });
    }

    let status: StackApplyStatus | undefined;
    if (applied === 0) {
      status = 'declined';
    } else if (anyDecline || (isCount && !isStrict && remaining > 0)) {
      status = 'partial';
    }

    const ok = applied > 0;
    return { ok, applied, status, notes, payloads };
  }
}

// ---------------------------------------------------------------------------
// Helpers (module-private, off-class, not part of the public surface).
// ---------------------------------------------------------------------------


/**
 * ⭐ The pieces a typed count names (money-sweep PG2). Cash is named by
 * value: when every candidate is coin of one currency, `n` is an amount in
 * that currency's units (`50` zorkmids, `0.5` a half), and the answer is the
 * pieces of its one coin that make it. Anything else counts units as ever.
 * Null when the count names no whole number of pieces.
 */
function piecesFor(candidates: readonly Stuff[], n: number): number | null {
  const currency = candidates.every((c) => MixinApi.isCash(c))
    ? cashCurrencyOf(candidates)
    : null;
  if (currency === null) return Number.isInteger(n) ? n : null;
  const record = Currency.of(currency);
  const exact = (n * record.minorPerUnit) / Currency.soleDenomination(currency).valueMinor;
  const whole = Math.round(exact);
  return Math.abs(exact - whole) < 1e-6 && whole > 0 ? whole : null;
}

/** Does the acting body carry every candidate (somewhere in its containment)? */
function carriedByActor(candidates: readonly Stuff[]): boolean {
  const actor = ExecutionContextApi.getActor() as Stuff | null;
  if (!actor) return false;
  return candidates.every(
    (c) => MixinApi.isContainable(c) && c.getContainerChain().includes(actor),
  );
}

/** The one currency every cash candidate shares, else null. */
function cashCurrencyOf(candidates: readonly Stuff[]): string | null {
  let currency: string | null = null;
  for (const c of candidates) {
    if (!MixinApi.isCash(c)) return null;
    const own = c.getCurrency();
    if (!own || (currency !== null && own !== currency)) return null;
    currency = own;
  }
  return currency;
}

/**
 * Per-candidate unit contribution: a stackable's full quantity, else
 * 1 unit per non-stackable Stuff.
 */
function unitCount(s: Stuff): number {
  return MixinApi.isStackable(s) ? s.getQuantity() : 1;
}

function sumUnits(candidates: Stuff[]): number {
  let total = 0;
  for (const c of candidates) total += unitCount(c);
  return total;
}

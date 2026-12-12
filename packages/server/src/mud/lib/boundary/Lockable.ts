/**
 * LockableMixin — a thing that can be locked: **a keyway and a bolt.**
 *
 * ## ⭐⭐⭐ Why this is one mixin and not two systems
 *
 * For most of this project there were two lock models and neither was a
 * lock. This mixin was a **bolt with no key** — a boolean anybody could
 * throw on anything, so `lock front doors` would have locked a
 * university's doors for every player alive, with no key, no credential
 * and no title consulted. And `lib/lock/Lock.ts` was a **keyway with no
 * bolt** — `{keyway, technology}` carried by three Exit subclasses
 * (`KeyedDoorExit`, `FrontDoorExit`, `DormDoor`) that check
 * `opensFor(mover)` at traversal and are therefore *permanently* locked:
 * you could never leave your own door open for a friend.
 *
 * They were strictly disjoint — the bolt-bearing `Door` Things had no
 * keyway, and the keyway-bearing exits carry no `Door` at all — which is
 * why `lock.yaml` and `unlock.yaml` shipped and stayed afforded by
 * nothing. Conferring either one over either half would have afforded a
 * verb that lies.
 *
 * ⭐ A real door has both facts, and they are independent: **which key it
 * accepts** (the keyway, its identity — re-keying mints a fresh one and
 * old keys stop matching) and **whether the bolt is currently thrown**
 * (which is what a person changes when they leave the house). So:
 *
 * ```
 * canPass(mover)  =  !isLocked()  ||  opensFor(mover)
 * ```
 *
 * A key-holder never has to `unlock` to get through — that is the
 * keyed-exit behaviour this preserves exactly. **Unlocking is for
 * letting everyone ELSE through**, which is the capability the old model
 * had no way to express.
 *
 * ⚠ An empty keyway opens for nobody ({@link Lock.opensFor} returns
 * false), so a row that authors `locked: true` and no keyway is a door
 * no key in the world fits. That is deliberate and it is how the
 * university gate keeps working with its content row untouched: *shut,
 * chained, and locked — the gown's, not the town's.*
 *
 * ## The two surfaces, and which is which
 *
 * - `isLocked()` / `setLocked()` — **the bolt.** State, no authority:
 *   the authoring setter (the TemplateApplier's `set<Field>` dispatch),
 *   the Exit family and the provisioning acts move it directly.
 * - `lock(by)` / `unlock(by)` — **the act.** ⭐ The keyway is asked HERE
 *   (controller-liquidity D9), so every caller of the act meets it, not
 *   only the `lock` verb; the controller words the refusal.
 * - `opensFor(mover)` — **the authority.** Does this mover present a key
 *   that fits? `lock`/`unlock` ask it, and `Exit.canTraverse` asks it
 *   before refusing passage.
 *
 * ⭐ `getLock()` is a **policy seam**: it builds the value object from
 * this host's own fields, and a subclass whose keyway lives somewhere
 * else overrides it. `KeyedDoorExit` does exactly that — its keyway is a
 * sync read off the owning `HoldingWarren`, so the warren stays the one
 * record of a holding's identity and re-keying it re-keys every door.
 *
 * Convention (per `feedback_boolean_field_naming`): the field, setter
 * and YAML key use the noun form (`locked`); the predicate getter uses
 * the `is` prefix (`isLocked()`).
 */

import { Lock, type LockType } from '../lock/Lock';
import { AccessRecord } from '../lock/AccessRecord';
import type { SubscribableFieldDescriptor } from '../../api/subscription';
import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { ActOutcome, ActRefusal } from '../craft/ActPlan';
import { SubscriptionApi } from '../../api/subscription';
import { AccessApi } from '../../api/access';

/**
 * Why a `lock`/`unlock` act was refused. ⭐ The ORDER is the method's
 * (controller-liquidity D9): the visible state first — a character can SEE
 * a thrown bolt — and the secret (does your key fit?) only once the act
 * would otherwise go through.
 */
export type LockRefusalReason = 'already-locked' | 'already-unlocked' | 'no-key';

/** The answer to `lock(by)` / `unlock(by)`. */
export type LockAnswer = ActOutcome | ActRefusal<LockRefusalReason, { target: Stuff }>;

/**
 * Public shape added by LockableMixin. `isLocked()` / `setLocked()` is
 * the bolt's inter-Stuff contract surface; `lock(by)` / `unlock(by)` are
 * its acts, which ask the keyway; `opensFor()` and `getLock()` are the keyway's.
 */
export interface Lockable {
  isLocked(): boolean;
  setLocked(value: boolean): void;
  /** Throw the bolt as `by` — refuses `already-locked`, then `no-key`. */
  lock(by: Stuff): LockAnswer;
  /** Withdraw the bolt as `by` — refuses `already-unlocked`, then `no-key`. */
  unlock(by: Stuff): LockAnswer;
  /** The lock this thing carries — keyway + technology. */
  getLock(): Lock;
  /** Whether this lock opens for `mover` — named by its record, or a key that fits. */
  opensFor(mover: Stuff): boolean;
  getKeyway(): string;
  setKeyway(value: string): void;
  getLockTechnology(): LockType;
  setLockTechnology(value: LockType): void;
  /** Who this lock admits by name, or null (opens by key alone). */
  getAccessRecord(): AccessRecord | null;
  /** Set the record from a row's `accessRecord:` value (validated; throws). */
  setAccessRecord(raw: unknown): void;
}

export function LockableMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class LockableMixin extends Base {
    static _mixinName: string = 'LockableMixin';

    /** ⭐ A way's facts (navigation-server D9): the bolt, and whether YOUR key fits. */
    static subscribableFields: SubscribableFieldDescriptor[] = [
      { name: 'locked', aspect: 'way', read: (stuff) => (stuff as unknown as Lockable).isLocked() },
      {
        name: 'keyHeld',
        aspect: 'way',
        read: (stuff, viewer) => (stuff as unknown as Lockable).opensFor(viewer),
      },
    ];

    static fieldMeta: FieldMeta = {
      locked: { persistent: true, authorable: true },
      /**
       * ⭐⭐ `spoiler: 1` with `spoilerName: 0` — the `Material.density`
       * shape, and for the same reason: **the existence is schema and
       * only the value is content.** *A door has a keyway* is what
       * `help` and the generated docs publish; WHICH keyway is the
       * secret, because two doors sharing one is exactly what a reader
       * must hold a key to learn. ⚠ Surfacing the token on a wiki
       * composition panel would hand that over for free.
       */
      keyway: {
        persistent: true,
        authorable: true,
        spoiler: 1,
        spoilerName: 0,
      },
      /**
       * ⭐ NOT a spoiler: a brass pin-tumbler and a card reader look
       * different, so the technology is something you read off the door
       * by standing in front of it.
       */
      lockTechnology: { persistent: true, authorable: true },
      /**
       * ⭐ The record rung (alpha-places D11): `{ notice?, admits:
       * [{ organization, position? }] }` — the seats and bodies this lock
       * opens for, read live off the mover's employments. An authored
       * field, not runtime state: nothing writes it but the row.
       */
      accessRecord: { persistent: true, authorable: true },
    };

    /**
     * The bolt. Backing storage; access via `isLocked()`/`setLocked()`.
     *
     * ⭐ Unbolted unless the row says `locked: true` — a keyed door's row
     * does (`/system/residence/thing/boundaries/keyed-door`, the dorm
     * door). The `boltedByDefault` hook this used to read lost its last
     * overrider when the keyed-exit classes became rows (boundary build),
     * and was removed (`lint:unconsumed-seams`). A persisted `locked`
     * hydrates over this default, so the player's last act survives.
     */
    private _locked: boolean = false;

    /**
     * The lock's identity. ⚠ Empty by default, and an empty keyway opens
     * for NOBODY — so a `locked: true` row with no keyway is sealed
     * rather than accidentally open.
     */
    private _keyway: string = '';

    /** The lock technology a key must match. */
    private _lockTechnology: LockType = 'pin-tumbler';

    /**
     * Who this lock admits by name. ⚠ Null by default — a lock with no
     * record opens by key alone, exactly as before the record rung.
     */
    private _accessRecord: AccessRecord | null = null;

    /** Predicate getter — is the bolt thrown? */
    isLocked(): boolean {
      return this._locked;
    }

    /**
     * Noun setter. Rejects non-boolean assignments with `TypeError`
     * — a malformed template (`locked: 1`) crashes loudly at hydrate
     * time rather than being silently coerced.
     */
    setLocked(value: boolean): void {
      if (typeof value !== 'boolean') {
        throw new TypeError(
          `Lockable.locked must be a boolean, got ${typeof value}`,
        );
      }
      this._locked = SubscriptionApi.fireFieldChange(this, 'locked', this._locked, value);
    }

    /**
     * Throw the bolt, as `by`. ⭐⭐ **The authority lives here, not in the
     * verb** (controller-liquidity D9): a replaced `lock` controller, a
     * brain or a script meets the same keyway. Visible state first
     * (`already-locked` — anybody can see a thrown bolt), the secret second
     * (`no-key` — asked only once the act would otherwise go through).
     */
    lock(by: Stuff): LockAnswer {
      // who is acting must be who is named (call-security pass D5)
      AccessApi.requireActor(by);
      const target = this as unknown as Stuff;
      if (this.isLocked()) return { ok: false, reason: 'already-locked', facts: { target } };
      if (!this.opensFor(by)) return { ok: false, reason: 'no-key', facts: { target } };
      this.setLocked(true);
      return { ok: true, facts: undefined };
    }

    /** Withdraw the bolt, as `by`. The same order as {@link lock}. */
    unlock(by: Stuff): LockAnswer {
      AccessApi.requireActor(by);
      const target = this as unknown as Stuff;
      if (!this.isLocked()) return { ok: false, reason: 'already-unlocked', facts: { target } };
      if (!this.opensFor(by)) return { ok: false, reason: 'no-key', facts: { target } };
      this.setLocked(false);
      return { ok: true, facts: undefined };
    }

    getKeyway(): string {
      return this._keyway;
    }

    setKeyway(value: string): void {
      this._keyway = value;
    }

    getLockTechnology(): LockType {
      return this._lockTechnology;
    }

    setLockTechnology(value: LockType): void {
      this._lockTechnology = value;
    }

    getAccessRecord(): AccessRecord | null {
      return this._accessRecord;
    }

    /**
     * Validating setter (the TemplateApplier's `set<Field>` dispatch): the
     * row's `accessRecord:` map becomes an {@link AccessRecord}, whose
     * constructor throws on an unknown key or an entry with no
     * organization. `null` clears it.
     */
    setAccessRecord(raw: unknown): void {
      this._accessRecord =
        raw == null ? null : raw instanceof AccessRecord ? raw : new AccessRecord(raw);
    }

    /**
     * The lock this thing carries.
     *
     * ⭐ The policy seam. The default builds it from this host's own
     * fields — keyway, technology and record; a host whose keyway is owned
     * by something else overrides this and nothing downstream changes.
     */
    getLock(): Lock {
      return new Lock(this._keyway, this._lockTechnology, this._accessRecord);
    }

    /**
     * Whether the lock opens for `mover` — the record names them, or they
     * present a key that fits. Synchronous, safe to call from a traversal
     * gate. ⚠ Says nothing about the
     * bolt: ask `isLocked()` for that.
     */
    opensFor(mover: Stuff): boolean {
      return this.getLock().opensFor(mover);
    }
  };
}

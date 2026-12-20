/**
 * ManagedGroupProvider — the change listeners of the groups kept at paths
 * (paths D5).
 *
 * A managed group is a `group` document at a path, read and written by
 * `GroupLogic` alone (the kept transport admits only its keeper), so this
 * provider reads nothing: it is where a consumer listens for one group's
 * roster to change, and where `GroupLogic` announces that it did. The
 * registry routes every ref that starts `/` here.
 *
 * ⚠ The name is historical: it provides no group any more — it is a
 * listener hub, kept under its old name because a rename is a sweep, not a
 * finalize fix. It is a plain class (no call-security proxy), so its
 * `fireChange` is fenced by REACH: `GroupRegistry` holds the one instance
 * privately and never hands it out; `GroupRegistry.fireChange` is gated to
 * `GroupLogic`.
 *
 * ⚠ A listener is called and forgotten: what it returns is not awaited,
 * and one that throws is logged and never stops the others.
 */

import type {
  GroupChangeHandle,
  GroupChangeListener,
} from '../GroupProvider';

export class ManagedGroupProvider {
  /** Listeners keyed by group path. */
  #listeners: Map<string, Set<GroupChangeListener>> = new Map();

  onChange(path: string, cb: GroupChangeListener): GroupChangeHandle {
    let listeners = this.#listeners.get(path);
    if (!listeners) {
      listeners = new Set();
      this.#listeners.set(path, listeners);
    }
    listeners.add(cb);
    return {
      cancel: () => {
        const set = this.#listeners.get(path);
        if (!set) return;
        set.delete(cb);
        if (set.size === 0) this.#listeners.delete(path);
      },
    };
  }

  /**
   * Tell the listeners of the group at `path` that its roster changed.
   * Called by `GroupLogic` after every write it makes.
   */
  fireChange(path: string): void {
    const set = this.#listeners.get(path);
    if (!set) return;
    for (const cb of [...set]) {
      try {
        cb();
      } catch (err) {
        console.warn('ManagedGroupProvider: change listener threw:', err);
      }
    }
  }
}

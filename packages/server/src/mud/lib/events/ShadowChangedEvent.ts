/**
 * ShadowChangedEvent — ⭐ **what a host presents changed under it**: a
 * shadow attached to or detached from it (`ShadowApi.attach` / `detach` /
 * the destruct-time `_detachAllForHost`), or a disguise imposed on it or
 * dropped (`DisguisableMixin.setDisguise`, cause `mutate`).
 *
 * Keyed to the host (`target` is its stuffId): the presentation
 * descriptors (Name / Visible / Detail / Perceptible, and `Stuff`'s own)
 * declare it `by: 'target'` in their `changes`, so a card or a live
 * description reading that host re-resolves, and nobody else hears it.
 * Unfired until sweep-2 W3 — a disguise never updated a description
 * anyone was watching.
 *
 * Concrete event classes don't extend a common base — they satisfy
 * the `BusEvent<P>` structural contract (in `api/event.ts`) by
 * declaring `kind: string` + `payload: P` directly.
 */

export interface ShadowChangedPayload {
  target: string;                              // host StuffId
  shadow: string;                              // the shadow's class name, or 'disguise'
  cause: 'attach' | 'detach' | 'mutate';
}

export class ShadowChangedEvent {
  static readonly KIND = 'stuff.shadowChanged';
  readonly kind = ShadowChangedEvent.KIND;
  constructor(public readonly payload: ShadowChangedPayload) {}
}

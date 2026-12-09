/**
 * EventRegistry — singleton Idea that owns the well-known event
 * declarations.
 *
 * Each `Events.*` entry becomes a transient property on this Idea.
 * The property's `checkAccess` (built via `EventApi.emittableBy(...)` in
 * `event-policies.ts`) gates emit and subscribe through `EventApi`.
 *
 * Not a persisted record. Every event prop is `transient: true` and the
 * `checkAccess` closures don't survive serialization, so there's
 * nothing meaningful to round-trip. Composition stops at
 * `PropertiedMixin(Idea)`, with an `onCreate` override for the
 * one-shot setup.
 *
 * No emit/subscribe surface lives on this class — EventApi is the
 * only legitimate caller. Direct callers are rejected by the
 * per-property access check.
 */

import { Idea } from '../../../lib/stuff/Idea';
import {
  PropertiedMixin,
  Property,
  type PropValue,
  type PropOperation,
} from '../../../lib/stuff/Propertied';
import { Events } from '../../../lib/events';
import { EventApi } from '../../../api/event';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
const EventRegistryBase = PropertiedMixin(Idea);

export default class EventRegistry extends EventRegistryBase {
  /**
   * engine bookkeeping that happens to be Stuff-shaped: a registry holds the framework's own index, not world state anybody stands in.
   *
   * ⭐ Declared, not enumerated. This was one of twenty-seven
   * template-path strings in `api/security.ts`, listed there
   * *"because each is a singleton rather than a class of many"* —
   * which a static on the class makes irrelevant. See
   * `lib/security/BoundaryRole.ts`.
   */
  static boundaryRole: BoundaryRole = 'infrastructure';


  /**
   * Residency veto - a load-bearing process-lifetime singleton is
   * never culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }
  /**
   * Iterate the well-known events and call `initProp` for each with
   * the per-event policy. Runs once after registration; safe against
   * re-entry (initProp returns false on already-existing props).
   *
   * Custom events that no one frontloads here get auto-declared on
   * first `EventApi.emit` / `EventApi.on` with the default
   * `EventApi.emittableBy()` policy. Everything is treated the same — the
   * frontloading just lets the well-known set carry tighter
   * per-event allowlists from the start.
   */
  public override async onCreate(_context?: unknown): Promise<void> {
    for (const eventName of Object.values(Events)) {
      this.initProp(Property.of<PropValue>(eventName), {
        transient: true,
        checkAccess: EventApi.defaultPolicyFor(eventName),
      });
    }
  }

  /**
   * Deny everything by default. Closes the bypass path where a
   * caller obtains the registry instance and runs
   * `reg.setProp('forged.event', ...)` directly: PropertiedMixin's
   * `setProp` auto-initialises unknown props by calling
   * `initProp(prop)` with no options, which falls back here. With
   * deny-all defaults, the auto-init produces an inaccessible prop
   * and the setProp returns `false`.
   *
   * The legitimate path is `EventApi.emit/on`, which calls
   * `initProp` with a real `EventApi.emittableBy()` policy BEFORE setProp
   * fires — so the auto-init never runs for EventApi-mediated
   * traffic.
   */
  public override defaultPropAccess(
    _property: Property<PropValue>,
    _op: PropOperation,
    _special: unknown,
  ): boolean {
    return false;
  }

  /**
   * EventRegistry is a bootstrap-pinned system singleton — `EventApi`
   * resolves it lazily via `findByTemplatePath` and assumes it stays
   * live for the process lifetime. Refuse destruct unconditionally;
   * `forceDestruct` (AdminOnly) is the escape hatch.
   */
  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        'EventRegistry is a system singleton and cannot be destructed; ' +
        'use forceDestruct (admin-gated) if you really mean it',
    };
  }
}

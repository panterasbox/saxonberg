/**
 * MQL `reachable` seed — the generalized "everything reachable from the
 * giver" pool (api/mql/scope-walk.ts `candidatesForReachable`), which
 * absorbed the old `ContainmentApi.findReachable` walk. Asserts the reach
 * legs (self + own apps + slot occupants (+ their hosted) +
 * carried inventory (+ carried hosts' hosted) + location) and the
 * ON-PERSON-FIRST emission order — a `.find` over a multi-match pool
 * returns the on-person match, not the floor's.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach } from 'vitest';
import { MqlApi } from '../mql';
import { ContainmentApi } from '../containment';
import { ContainerMixin } from '../../lib/spatial/Container';
import { ContainableMixin } from '../../lib/spatial/Containable';
import { SlottedMixin } from '../../lib/slot/Slotted';
import { SlottableMixin } from '../../lib/slot/Slottable';
import Place from '../../lib/stuff/Place';
import { Idea } from '../../lib/stuff/Idea';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { CommandGiver } from '../../lib/command/CommandGiver';
import { makeStuff } from '../../lib/security/__tests__/test-setup';

// Actor: carries inventory (Container) and installed augs (Slotted).
class TestActor extends SlottedMixin(ContainerMixin(ContainableMixin(Idea))) {}
// A target that can sit in an aug slot AND in inventory.
class TargetThing extends SlottableMixin(ContainableMixin(Idea)) {}

/** The `reachable` pool anchored on `actor`. The fixture actor isn't a
 *  real CommandGiver — the cast satisfies the seed's giver anchor (the
 *  seed only reads the actor's containment/slot/attunement surfaces). */
function reachableFrom(actor: Stuff): Stuff[] {
  return MqlApi.resolveMany('~reachable', {
    commandGiver: actor as unknown as Stuff & CommandGiver,
    scope: '~reachable',
  }).stuff;
}

/** First pool member matching one of `ids` (the old first-match contract). */
function findIn(pool: Stuff[], ...ids: string[]): Stuff | null {
  const set = new Set(ids);
  return pool.find((s) => set.has(s.stuffId)) ?? null;
}

/** The on-person `person` pool anchored on `actor` (bearer semantics —
 *  no location leg; see credential `presentsKey`). Same cast rationale
 *  as {@link reachableFrom}. */
function personOf(actor: Stuff): Stuff[] {
  return MqlApi.resolveMany('~person', {
    commandGiver: actor as unknown as Stuff & CommandGiver,
    scope: '~person',
  }).stuff;
}

describe('MQL reachable seed — corporeal legs', () => {
  let actor: TestActor;
  let location: Place;

  beforeEach(() => {
    actor = makeStuff(() => new TestActor());
    actor.setStaticSlots([{ name: 'aug:1', accepts: 'SlottableMixin' }]);
    location = makeStuff(() => new Place());
    ContainmentApi.move(actor, location);
  });

  it('returns no match when nothing matches', () => {
    const item = makeStuff(() => new TargetThing());
    ContainmentApi.move(item, actor);
    expect(findIn(reachableFrom(actor))).toBeNull();
  });

  it('finds a match in carried inventory', () => {
    const item = makeStuff(() => new TargetThing());
    ContainmentApi.move(item, actor);
    expect(findIn(reachableFrom(actor), item.stuffId)).toBe(item);
  });

  it('finds a match among the location contents', () => {
    const item = makeStuff(() => new TargetThing());
    ContainmentApi.move(item, location);
    expect(findIn(reachableFrom(actor), item.stuffId)).toBe(item);
  });

  it('finds an installed aug (slot occupant)', () => {
    const aug = makeStuff(() => new TargetThing());
    actor.occupy(aug, 'aug:1');
    expect(findIn(reachableFrom(actor), aug.stuffId)).toBe(aug);
  });

  it('prefers an aug, then inventory, then the location (on-person first)', () => {
    const aug = makeStuff(() => new TargetThing());
    const carried = makeStuff(() => new TargetThing());
    const onFloor = makeStuff(() => new TargetThing());
    actor.occupy(aug, 'aug:1');
    ContainmentApi.move(carried, actor);
    ContainmentApi.move(onFloor, location);

    const pool = reachableFrom(actor);
    expect(
      findIn(pool, aug.stuffId, carried.stuffId, onFloor.stuffId),
    ).toBe(aug);
    expect(findIn(pool, carried.stuffId, onFloor.stuffId)).toBe(carried);
  });

  it('tolerates a detached actor (inventory/augs only, no location leg)', () => {
    const loner = makeStuff(() => new TestActor());
    const item = makeStuff(() => new TargetThing());
    ContainmentApi.move(item, loner);
    expect(findIn(reachableFrom(loner), item.stuffId)).toBe(item);
  });
});

// ─── The Exchange build: the person's line and its apps ──────────

import { vi, afterEach } from 'vitest';
import { HasLineMixin } from '../../lib/augmentation/HasLine';
import { LineCarrierMixin } from '../../lib/augmentation/LineCarrier';
import { AetherHostedMixin } from '../../lib/augmentation/AetherHosted';
import { StuffApi } from '../stuff';
import AetherLine from '../../platform/idea/AetherLine';
import { stampTemplatePathForTest } from '../../lib/security/__tests__/test-setup';

// A person with a line: carries inventory and wears a carrier in a slot.
class LinedActor extends HasLineMixin(SlottedMixin(
  ContainerMixin(ContainableMixin(Idea)),
)) {}
// A seated carrier with no conditions (an implant's shape).
class SeatedCarrier extends LineCarrierMixin(SlottableMixin(ContainableMixin(Idea))) {}
// An incorporeal app.
class HostedUpdate extends AetherHostedMixin(Idea) {}

describe('MQL person seed — bearer semantics (no location leg)', () => {
  let actor: TestActor;
  let location: Place;

  beforeEach(() => {
    actor = makeStuff(() => new TestActor());
    actor.setStaticSlots([{ name: 'aug:1', accepts: 'SlottableMixin' }]);
    location = makeStuff(() => new Place());
    ContainmentApi.move(actor, location);
  });

  it('includes carried and installed, never the floor', () => {
    const carried = makeStuff(() => new TargetThing());
    const aug = makeStuff(() => new TargetThing());
    const onFloor = makeStuff(() => new TargetThing());
    ContainmentApi.move(carried, actor);
    actor.occupy(aug, 'aug:1');
    ContainmentApi.move(onFloor, location);

    const pool = personOf(actor);
    expect(findIn(pool, carried.stuffId)).toBe(carried);
    expect(findIn(pool, aug.stuffId)).toBe(aug);
    // A matching item lying in the room is NOT on your person — the
    // bearer-semantics consumers (presentsKey, payment resolution)
    // anchor here precisely so the floor never "presents".
    expect(findIn(pool, onFloor.stuffId)).toBeNull();
  });
});

describe('MQL reachable seed — self + the line', () => {
  let actor: LinedActor;
  let location: Place;

  beforeEach(async () => {
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      const line = makeStuff(() => new AetherLine());
      stampTemplatePathForTest(line, path);
      return line;
    }) as never);
    actor = makeStuff(() => new LinedActor());
    actor.setStaticSlots([{ name: 'aug:1', accepts: 'SlottableMixin' }]);
    location = makeStuff(() => new Place());
    ContainmentApi.move(actor, location);
    await actor.openLine();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('self leg: a capability composed intrinsically on the actor is found', () => {
    expect(findIn(reachableFrom(actor), actor.stuffId)).toBe(actor);
  });

  it('the line and its apps are found while a carrier shows the line', () => {
    actor.occupy(makeStuff(() => new SeatedCarrier()), 'aug:1');
    const update = makeStuff(() => new HostedUpdate());
    actor.getLine()!.hostApp(update);
    const pool = reachableFrom(actor);
    expect(findIn(pool, update.stuffId)).toBe(update);
    expect(findIn(pool, actor.getLine()!.stuffId)).toBe(actor.getLine());
  });

  it('no carrier: the line is not presented (issuers write it directly)', () => {
    const update = makeStuff(() => new HostedUpdate());
    actor.getLine()!.hostApp(update);
    const pool = reachableFrom(actor);
    expect(findIn(pool, update.stuffId)).toBeNull();
    expect(findIn(pool, actor.getLine()!.stuffId)).toBeNull();
  });

  it('order: the line wins over a carried match', () => {
    actor.occupy(makeStuff(() => new SeatedCarrier()), 'aug:1');
    const carried = makeStuff(() => new TargetThing());
    ContainmentApi.move(carried, actor);
    expect(
      findIn(reachableFrom(actor), actor.getLine()!.stuffId, carried.stuffId),
    ).toBe(actor.getLine());
  });
});

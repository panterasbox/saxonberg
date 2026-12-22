/**
 * ⭐ The capture- and destruct-order pairs, pinned BEFORE any stack is
 * reordered (cms W8b, D18's table).
 *
 * `Container` · `Slotted` share `cleanupOnDestruct` and `captureSlice`;
 * `Durable` · `Container` share `captureSlice`. Both are statics the
 * framework finds by an own-property walk of the chain, not `super` chains,
 * and each slice is stored under its own mixin's name over an index built
 * before any contributor runs — so the order of the two layers should reach
 * the same end state. The one inference the plan could not check by reading
 * (`cleanupOnDestruct` in two orders: contents evacuated first vs slots
 * vacated first) is asserted here, and a holder of each pair is saved and
 * restored in both orders (drive step 19's substance): contents, slots and
 * condition come back unchanged, and the stored record is the same.
 */

import "../../../../test-bootstrap";
import { withSaveMany } from "../../persistence/__tests__/pm-fake";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { StuffApi } from "../../../api/stuff";
import { ShadowApi } from "../../../api/shadow";
import { ContainmentApi } from "../../../api/containment";
import { PersistableApi } from "../../../api/persistable";
import { ParcelApi } from "../../../api/parcel";
import { MixinApi } from "../../../api/mixin";
import TemplateApplier from "../../../platform/idea/TemplateApplier";
import { PersistenceManager } from "../../../../backend/PersistenceManager";
import { PersistableMixin } from "../../persistence/Persistable";
import { ContainerMixin } from "../Container";
import { ContainableMixin } from "../Containable";
import { SlottedMixin } from "../../slot/Slotted";
import { SlottableMixin } from "../../slot/Slottable";
import { DurableMixin } from "../../material/Durable";
import { Mixins } from "../../mixin";
import type { FieldMeta } from "../../mixin";
import { Idea } from "../../stuff/Idea";
import type { Stuff } from "../../stuff/Stuff";
import { makeStuff, makeStuffAtPath } from "../../security/__tests__/test-setup";

const HAND = [{ name: "hand:right", accepts: Mixins.Slottable, capacity: 1 }];

// ── the two orders of each pair ───────────────────────────────────────

class ContainerOutside extends PersistableMixin(ContainerMixin(SlottedMixin(ContainableMixin(Idea)))) {
  constructor() {
    super();
    this.staticSlots = HAND;
  }
}
class SlottedOutside extends PersistableMixin(SlottedMixin(ContainerMixin(ContainableMixin(Idea)))) {
  constructor() {
    super();
    this.staticSlots = HAND;
  }
}
class DurableOutside extends PersistableMixin(DurableMixin(ContainerMixin(ContainableMixin(Idea)))) {}
class DurableInside extends PersistableMixin(ContainerMixin(DurableMixin(ContainableMixin(Idea)))) {}

class Sword extends ContainableMixin(SlottableMixin(Idea)) {
  static fieldMeta: FieldMeta = { tag: { persistent: true } };
  tag = "";
  released: string[] = [];
  onSlotReleased?(_host: unknown, slotName: string): void {
    this.released.push(slotName);
  }
}
class Trinket extends ContainableMixin(Idea) {
  static fieldMeta: FieldMeta = { tag: { persistent: true } };
  tag = "";
}
class Room extends ContainerMixin(Idea) {}

type SlottedHolder = ContainerOutside | SlottedOutside;

// The same pair on a plain holder (a persistable one takes its contents with it).
class BodyContainerOutside extends ContainerMixin(SlottedMixin(ContainableMixin(Idea))) {
  constructor() {
    super();
    this.staticSlots = HAND;
  }
}
class BodySlottedOutside extends SlottedMixin(ContainerMixin(ContainableMixin(Idea))) {
  constructor() {
    super();
    this.staticSlots = HAND;
  }
}

// ── destruct, in both orders ──────────────────────────────────────────

describe("⭐ Container · Slotted — cleanupOnDestruct reaches one end state in either order", () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });

  function destructEndState(make: () => BodyContainerOutside | BodySlottedOutside) {
    const room = makeStuff(() => new Room());
    const holder = makeStuff(make);
    const sword = makeStuff(() => new Sword());
    const trinket = makeStuff(() => new Trinket());
    ContainmentApi.move(holder, room);
    holder.seatInSlot(sword, "hand:right");
    ContainmentApi.move(trinket, holder);

    StuffApi.destruct(holder);

    return {
      swordIn: sword.getContainer() === room,
      trinketIn: trinket.getContainer() === room,
      swordReleased: [...sword.released],
      roomHoldsHolder: room.hasContainable(holder),
      roomHolds: room.getContents().length,
    };
  }

  it("contents evacuated, the slot vacated through its witness, the holder gone — the same for both", () => {
    const outside = destructEndState(() => new BodyContainerOutside());
    const inside = destructEndState(() => new BodySlottedOutside());
    expect(outside).toEqual({
      swordIn: true,
      trinketIn: true,
      swordReleased: ["hand:right"],
      roomHoldsHolder: false,
      roomHolds: 2,
    });
    expect(inside).toEqual(outside);
  });
});

// ── save and restore, in both orders (drive step 19) ─────────────────

let snapshots: Record<string, unknown>[];
let cloneFactories: Record<string, () => Stuff>;

describe("⭐ saved and restored across a restart, a holder of each pair comes back the same in either order", () => {
  beforeEach(() => {
    StuffApi.clearAll();
    snapshots = [];
    cloneFactories = {
      "/obj/sword": () => new Sword(),
      "/obj/trinket": () => new Trinket(),
    };
    const find = vi.fn(async (col: string, query: Record<string, unknown>) =>
      col !== "holder_snapshots" ? [] : snapshots.filter((d) => Object.entries(query).every(([k, v]) => d[k] === v)),
    );
    const save = vi.fn(async (col: string, doc: Record<string, unknown>) => {
      if (col !== "holder_snapshots") return "id";
      const i = snapshots.findIndex((d) => d.scope === doc.scope && d.owner === doc.owner);
      if (i >= 0) {
        snapshots[i] = { ...doc, _id: snapshots[i]!._id };
        return snapshots[i]!._id as string;
      }
      const _id = String(snapshots.length + 1);
      snapshots.push({ ...doc, _id });
      return _id;
    });
    vi.spyOn(PersistenceManager, "get").mockReturnValue(
      withSaveMany({ isConnected: () => true, save, find, findById: vi.fn(), delete: vi.fn() }) as unknown as PersistenceManager,
    );
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) => {
      const factory = cloneFactories[path];
      if (!factory) throw new Error(`no clone factory for ${path}`);
      return makeStuffAtPath(factory, path);
    }) as unknown as typeof StuffApi.clone);
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({ kind: "group", path: "/world/lounge/groups/lounge" });
    makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function evict(host: Stuff): void {
    if (MixinApi.isContainer(host)) for (const item of host.getDeepContents()) StuffApi.unregister(item);
    StuffApi.unregister(host);
  }

  /** The record as stored, with the scope taken out (each order has its own path). */
  function storedState(scope: string): unknown {
    const doc = snapshots.find((d) => d.scope === scope);
    expect(doc, `snapshot ${scope}`).toBeDefined();
    return doc!.state;
  }

  async function roundTripSlotted(make: () => SlottedHolder, path: string) {
    const holder = makeStuffAtPath(make, path);
    const sword = makeStuffAtPath(() => new Sword(), "/obj/sword");
    const trinket = makeStuffAtPath(() => new Trinket(), "/obj/trinket");
    sword.tag = "edge";
    trinket.tag = "bead";
    holder.seatInSlot(sword, "hand:right");
    ContainmentApi.move(trinket, holder);
    await PersistableApi.capture(holder);
    const stored = storedState(path);

    evict(holder);
    const reborn = makeStuffAtPath(make, path);
    await PersistableApi.materialize(reborn);
    const contents = reborn.getContents() as Stuff[];
    const wielded = reborn.getOccupant("hand:right") as Sword | null;
    return {
      stored,
      contents: contents.map((c) => (c as unknown as { tag: string }).tag).sort(),
      wielded: wielded?.tag ?? null,
      wieldedIsContained: wielded !== null && contents.includes(wielded),
    };
  }

  it("Container · Slotted: contents and the wielded slot come back, and the record is the same", async () => {
    const a = await roundTripSlotted(() => new ContainerOutside(), "/world/a");
    const b = await roundTripSlotted(() => new SlottedOutside(), "/world/b");
    expect(a.contents).toEqual(["bead", "edge"]);
    expect(a.wielded).toBe("edge");
    expect(a.wieldedIsContained).toBe(true);
    expect({ ...b, stored: undefined }).toEqual({ ...a, stored: undefined });
    expect(b.stored).toEqual(a.stored);
  });

  async function roundTripDurable(make: () => DurableOutside | DurableInside, path: string) {
    const holder = makeStuffAtPath(make, path);
    const trinket = makeStuffAtPath(() => new Trinket(), "/obj/trinket");
    trinket.tag = "bead";
    ContainmentApi.move(trinket, holder);
    holder.wear(0.25);
    const worn = holder.getWearCondition();
    await PersistableApi.capture(holder);
    const stored = storedState(path);

    evict(holder);
    const reborn = makeStuffAtPath(make, path);
    await PersistableApi.materialize(reborn);
    return {
      stored,
      worn,
      condition: reborn.getWearCondition(),
      contents: (reborn.getContents() as Stuff[]).map((c) => (c as unknown as { tag: string }).tag),
    };
  }

  it("Durable · Container: contents and condition come back, and the record is the same", async () => {
    const a = await roundTripDurable(() => new DurableOutside(), "/world/c");
    const b = await roundTripDurable(() => new DurableInside(), "/world/d");
    expect(a.worn).toBeLessThan(1);
    expect(a.condition).toBe(a.worn);
    expect(a.contents).toEqual(["bead"]);
    expect({ ...b, stored: undefined }).toEqual({ ...a, stored: undefined });
    expect(b.stored).toEqual(a.stored);
  });
});

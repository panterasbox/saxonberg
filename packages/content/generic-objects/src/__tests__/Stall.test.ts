/**
 * The stall (sanitation N8, D12) — the kernel `Booth` with a latch: one at a
 * time, the restroom reads who steps in and out, the occupant reads the row's
 * two lines, the latch is thrown from inside and drawn by the last body out,
 * and a stall sees a dropped occupant out by its own way (`Vacating`).
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readFileSync } from "fs";
import YAML from "yaml";
import Stall from "../thing/Stall";
import Location from "@saxonberg/server/mud/lib/place/Location";
import CartesianZone from "@saxonberg/server/mud/platform/idea/zone/CartesianZone";
import { Agent } from "@saxonberg/server/mud/lib/stuff/Agent";
import { MobileMixin } from "@saxonberg/server/mud/lib/spatial/Mobile";
import { ContainerMixin } from "@saxonberg/server/mud/lib/spatial/Container";
import { ContainableMixin } from "@saxonberg/server/mud/lib/spatial/Containable";
import { CommandGiverMixin } from "@saxonberg/server/mud/lib/command/CommandGiver";
import { SensorMixin } from "@saxonberg/server/mud/lib/message/Sensor";
import { NamedMixin } from "@saxonberg/server/mud/lib/description/Named";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { LocomotionApi } from "@saxonberg/server/mud/api/locomotion";
import { WorldClockApi } from "@saxonberg/server/mud/api/worldclock";
import { ExecutionContextApi } from "@saxonberg/server/mud/api/execution-context";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Container } from "@saxonberg/server/mud/lib/spatial/Container";
import {
  makeStuff,
  makeStuffAtPath,
  makeStuffAtPathAsync,
  seedKernelContentStore,
  withRootContext,
} from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import { buildAllModes } from "@saxonberg/server/mud/lib/locomotion/__tests__/test-helpers";

/** The stall row as it ships — its words are the row's. */
const ROW = YAML.parse(
  readFileSync(new URL("../../content/stuff/thing/fixture/stall.yaml", import.meta.url), "utf-8"),
) as {
  class: string;
  data: {
    doorWords: { in: { messageOut: string }; out: { messageIn: string } };
    enteredWords: string;
    unlatchedWords: string;
    props: string[];
  };
};
const OCCUPIED = YAML.parse(
  readFileSync(new URL("../../content/reasons/occupied-stall.yaml", import.meta.url), "utf-8"),
) as { says: string };

class Body extends MobileMixin(SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Agent)))))) {
  static _mixinName = "StallBody";
  received: unknown[] = [];
  protected override handleMessage(msg: unknown): void {
    this.received.push(msg);
  }
}

const heard = (s: { received: unknown[] }): string => JSON.stringify(s.received);

interface World {
  restroom: Location;
  stall: Stall;
}

async function seed(): Promise<World> {
  const zone = makeStuff(() => new CartesianZone());
  const restroom = makeStuffAtPath(() => new Location(), "/world/test/stall/restroom");
  zone.addLocation(restroom, 0, 0, 0);
  const stall = await StuffApi.create(() => new Stall());
  stall.setShortDescription("stall");
  stall.setKeywords(["stall"]);
  stall.setDoorWords(ROW.data.doorWords);
  stall.setEnteredWords(ROW.data.enteredWords);
  stall.setUnlatchedWords(ROW.data.unlatchedWords);
  ContainmentApi.move(stall, restroom);
  return { restroom, stall };
}

function body(name: string, at: Stuff): Body {
  const b = makeStuff(() => {
    const a = new Body();
    a.setName(name);
    return a;
  });
  ContainmentApi.move(b, at as Stuff & Container);
  return b;
}

async function as<T>(who: Stuff, fn: () => T | Promise<T>): Promise<T> {
  let out!: T;
  await withRootContext(null, "stall.test", async () => {
    ExecutionContextApi.tagActingAuthor(who);
    out = await fn();
  });
  return out;
}

describe("the stall (sanitation W4)", () => {
  beforeEach(() => {
    seedKernelContentStore();
    WorldClockApi._resetForTesting();
    buildAllModes();
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  it("the row: a Stall, plumbed, in the transcript's words", () => {
    expect(ROW.class).toBe("/generic-objects/thing/Stall");
    expect(ROW.data.props).toContain("/stuff/thing/fixture/toilet");
    // ⭐ And its paper (W8): a holder, born with a roll.
    expect(ROW.data.props).toContain("/stuff/thing/fixture/paper-holder");
    expect(ROW.data.enteredWords).toBe("You step into the stall and close the door.");
    expect(ROW.data.unlatchedWords).toBe("You unlock the stall and step out.");
    expect(OCCUPIED.says).toBe("That stall is occupied.");
  });

  it("`go stall`: the occupant reads the row's line, the restroom reads who stepped in", async () => {
    const w = await seed();
    const mara = body("Mara", w.restroom);
    const dana = body("Dana", w.restroom);
    const went = await LocomotionApi.traverseWithDefault(mara as never, w.stall.getEntryExit()!);
    expect(went.ok).toBe(true);
    expect(mara.getContainer()).toBe(w.stall);
    expect(heard(mara)).toContain("You step into the stall and close the door.");
    expect(heard(dana)).toContain("steps into a");
    expect(heard(dana)).not.toContain("close the door");
  });

  it("one at a time: a second body is refused in the row the stall names", async () => {
    const w = await seed();
    const mara = body("Mara", w.restroom);
    const dana = body("Dana", w.restroom);
    await LocomotionApi.traverseWithDefault(mara as never, w.stall.getEntryExit()!);
    const second = await LocomotionApi.traverseWithDefault(dana as never, w.stall.getEntryExit()!);
    expect(second.ok).toBe(false);
    expect(second.refusal?.reason).toBe("/generic-objects/reasons/occupied-stall");
    expect(dana.getContainer()).toBe(w.restroom);
  });

  it("the latch is thrown from inside; nobody outside has a key that fits it; empty, it never holds", async () => {
    const w = await seed();
    const mara = body("Mara", w.restroom);
    const dana = body("Dana", w.restroom);
    expect(MixinApi.isLockable(w.stall)).toBe(true);
    // From outside: no key fits.
    expect(await as(dana, () => w.stall.lock(dana))).toMatchObject({ ok: false, reason: "no-key" });
    await LocomotionApi.traverseWithDefault(mara as never, w.stall.getEntryExit()!);
    expect(await as(mara, () => w.stall.lock(mara))).toMatchObject({ ok: true });
    expect(w.stall.isLocked()).toBe(true);
    expect(await as(mara, () => w.stall.lock(mara))).toMatchObject({ ok: false, reason: "already-locked" });
  });

  it("`out` from a latched stall draws the latch and says so; the restroom reads who stepped out", async () => {
    const w = await seed();
    const mara = body("Mara", w.restroom);
    const dana = body("Dana", w.restroom);
    await LocomotionApi.traverseWithDefault(mara as never, w.stall.getEntryExit()!);
    await as(mara, () => w.stall.lock(mara));
    mara.received = [];
    dana.received = [];
    const out = await LocomotionApi.traverseWithDefault(mara as never, w.stall.getExit("out")!);
    expect(out.ok).toBe(true);
    expect(mara.getContainer()).toBe(w.restroom);
    expect(w.stall.isLocked()).toBe(false);
    expect(heard(mara)).toContain("You unlock the stall and step out.");
    expect(heard(dana)).toContain("steps out of a");
    // Dana may go in now.
    expect((await LocomotionApi.traverseWithDefault(dana as never, w.stall.getEntryExit()!)).ok).toBe(true);
  });

  it("an unlatched stall's `out` says nothing to the occupant (the look says it)", async () => {
    const w = await seed();
    const mara = body("Mara", w.restroom);
    await LocomotionApi.traverseWithDefault(mara as never, w.stall.getEntryExit()!);
    mara.received = [];
    await LocomotionApi.traverseWithDefault(mara as never, w.stall.getExit("out")!);
    expect(heard(mara)).not.toContain("unlock");
  });

  it("⭐ a stall sees its occupant out (`Vacating`): a dropped body walks out, the latch drawn", async () => {
    const w = await seed();
    const mara = body("Mara", w.restroom);
    const dana = body("Dana", w.restroom);
    expect(MixinApi.isVacating(w.stall)).toBe(true);
    await LocomotionApi.traverseWithDefault(mara as never, w.stall.getEntryExit()!);
    await as(mara, () => w.stall.lock(mara));
    dana.received = [];
    await w.stall.showOut(mara);
    expect(mara.getContainer()).toBe(w.restroom);
    expect(w.stall.isLocked()).toBe(false);
    expect(heard(dana)).toContain("steps out of a");
    // Not inside: a no-op.
    await w.stall.showOut(mara);
    expect(mara.getContainer()).toBe(w.restroom);
  });

  it("⭐ `go stall` with several: a taken stall shows you to a free one of its kind; all taken, its own door (W8)", async () => {
    const zone = makeStuff(() => new CartesianZone());
    const restroom = makeStuffAtPath(() => new Location(), "/world/test/stall/three");
    zone.addLocation(restroom, 0, 0, 0);
    const stalls: Stall[] = [];
    for (let i = 0; i < 3; i++) {
      const s = await makeStuffAtPathAsync(() => new Stall(), "/stuff/thing/fixture/stall");
      s.setDoorWords(ROW.data.doorWords);
      ContainmentApi.move(s, restroom);
      stalls.push(s);
    }
    const [a, b, c] = stalls as [Stall, Stall, Stall];
    const mara = body("Mara", restroom);
    const dana = body("Dana", restroom);
    const lee = body("Lee", restroom);
    const kit = body("Kit", restroom);
    // Free: its own door.
    expect(a.entryFor(mara)).toBe(a.getEntryExit());
    await LocomotionApi.traverseWithDefault(mara as never, a.entryFor(mara)!);
    expect(mara.getContainer()).toBe(a);
    // Taken: the next free one.
    expect(a.entryFor(dana)).toBe(b.getEntryExit());
    await LocomotionApi.traverseWithDefault(dana as never, a.entryFor(dana)!);
    expect(dana.getContainer()).toBe(b);
    await LocomotionApi.traverseWithDefault(lee as never, a.entryFor(lee)!);
    expect(lee.getContainer()).toBe(c);
    // The one you are in is your own way in.
    expect(a.entryFor(mara)).toBe(a.getEntryExit());
    // All taken: its own door, which words *occupied*.
    expect(a.entryFor(kit)).toBe(a.getEntryExit());
    const refused = await LocomotionApi.traverseWithDefault(kit as never, a.entryFor(kit)!);
    expect(refused.ok).toBe(false);
    expect(refused.refusal?.reason).toBe("/generic-objects/reasons/occupied-stall");
  });

  it("the restroom hears what the stall lets out, and nobody inside hears it twice", async () => {
    const w = await seed();
    const mara = body("Mara", w.restroom);
    const dana = body("Dana", w.restroom);
    await LocomotionApi.traverseWithDefault(mara as never, w.stall.getEntryExit()!);
    mara.received = [];
    dana.received = [];
    const { Mml } = await import("@saxonberg/server/mud/api/mml");
    w.stall.overheard(Mml.text("The toilet flushes."));
    expect(heard(dana)).toContain("The toilet flushes.");
    expect(heard(mara)).not.toContain("The toilet flushes.");
  });

  it("⭐ shut, it is still the room's for light and air — never for sound (W10)", async () => {
    const w = await seed();
    const mara = body("Mara", w.restroom);
    await LocomotionApi.traverseWithDefault(mara as never, w.stall.getEntryExit()!);
    expect(w.stall.isOpen()).toBe(false);
    const toRoom = (channel?: "light" | "sound" | "smell"): boolean =>
      w.stall
        .getObviousNeighbours({ through: "all", ...(channel ? { channel } : {}) })
        .some((n) => n.dest === (w.restroom as unknown as typeof n.dest));
    expect(toRoom("light")).toBe(true);
    expect(toRoom("smell")).toBe(true);
    expect(toRoom("sound")).toBe(false);
    expect(toRoom()).toBe(false);
  });
});

/**
 * The drop-in restroom's room (sanitation N9, D13): one body at a time, in
 * the row's words; it answers its host's premises; the occupant reads the
 * row's two lines; and the door's key is its place and direction.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readFileSync } from "fs";
import YAML from "yaml";
import { rowFile } from "@saxonberg/server/pack-roots";
import DropInRoom from "../place/DropInRoom";
import DropInDoor from "../idea/DropInDoor";
import DropInWarren from "../idea/DropInWarren";
import Location from "@saxonberg/server/mud/lib/place/Location";
import { Agent } from "@saxonberg/server/mud/lib/stuff/Agent";
import { MobileMixin } from "@saxonberg/server/mud/lib/spatial/Mobile";
import { ContainerMixin } from "@saxonberg/server/mud/lib/spatial/Container";
import { ContainableMixin } from "@saxonberg/server/mud/lib/spatial/Containable";
import { CommandGiverMixin } from "@saxonberg/server/mud/lib/command/CommandGiver";
import { SensorMixin } from "@saxonberg/server/mud/lib/message/Sensor";
import { NamedMixin } from "@saxonberg/server/mud/lib/description/Named";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import type Exit from "@saxonberg/server/mud/lib/boundary/Exit";
import { makeStuff, makeStuffAtPath, withRootContext } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";

/** The room row as it ships — its words are the row's. */
const ROW = YAML.parse(
  readFileSync(rowFile("/goods/furniture/place/drop-in-restroom/room"), "utf-8"),
) as { class: string; data: { occupiedReason: string; enteredWords: string; leftWords: string } };

class Body extends MobileMixin(SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Agent)))))) {
  static _mixinName = "DropInBody";
}

function body(name: string): Body {
  const b = makeStuff(() => new Body());
  b.setName(name);
  return b;
}

describe("DropInRoom (sanitation D13)", () => {
  let cafe: Location;
  let room: DropInRoom;
  let door: DropInDoor;

  beforeEach(() => {
    StuffApi.clearAll();
    cafe = makeStuffAtPath(() => new Location(), "/world/town/cafe");
    room = makeStuff(() => new DropInRoom());
    room.setOccupiedReason(ROW.data.occupiedReason);
    room.setEnteredWords(ROW.data.enteredWords);
    room.setLeftWords(ROW.data.leftWords);
    door = makeStuff(
      () =>
        new DropInDoor({
          direction: "restroom",
          source: cafe,
          destinationTemplatePath: "/goods/furniture/place/drop-in-restroom/room",
        }),
    );
    room.standBehind(door, makeStuff(() => new DropInWarren()));
  });

  afterEach(() => StuffApi.clearAll());

  it("ships the transcript's lines", () => {
    expect(ROW.class).toBe("/goods/furniture/place/DropInRoom");
    expect(ROW.data.enteredWords).toBe("You go into the restroom.");
    expect(ROW.data.leftWords).toBe("You come out of the restroom.");
    expect(ROW.data.occupiedReason).toBe("/goods/furniture/reasons/occupied-restroom");
  });

  it("⭐ one at a time: a second body is refused, in the row's words", () => {
    const ana = body("Ana");
    const bo = body("Bo");
    const via = door as unknown as Exit;
    expect(room.canEnter(ana, via)).toEqual({ ok: true });
    withRootContext(null, "drop-in.test", () => ContainmentApi.move(ana, room));
    expect(room.canEnter(ana, via)).toEqual({ ok: true });
    const veto = room.canEnter(bo, via);
    expect(veto.ok).toBe(false);
    expect((veto as { refusal: { reason: string } }).refusal.reason).toBe(ROW.data.occupiedReason);
    // Once she is out, the next one goes in.
    withRootContext(null, "drop-in.test", () => ContainmentApi.move(ana, cafe));
    expect(room.canEnter(bo, via)).toEqual({ ok: true });
  });

  it("⭐ it answers its host's premises — its water and its drain are the café's", () => {
    expect(room.premisesPath()).toBe("/world/town/cafe");
    expect(room.hostPlace()).toBe(cafe);
  });

  it("the door's key is its place and its direction: every door its own room", () => {
    const warren = makeStuff(() => new DropInWarren());
    expect(warren.keyOf(door)).toBe("/world/town/cafe/restroom");
  });
});

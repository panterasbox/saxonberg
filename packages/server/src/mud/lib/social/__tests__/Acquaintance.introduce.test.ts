/**
 * AcquaintanceMixin.introduceSelf + the listener's own recognizes — the shared
 * auto-introduce core. Introducing teaches every in-range perceiver the
 * introducer's name (real recognition, the same write the `introduce`
 * verb uses), and `recognizes` reports it.
 */

import "../../../../test-bootstrap";
import { describe, it, expect } from "vitest";
import { AcquaintanceMixin } from "../Acquaintance";
import { BeliefStoreMixin } from "../../belief/BeliefStore";
import { PerceptionMixin } from "../../perception/Perception";
import { SensorMixin } from "../../message/Sensor";
import { VocalMixin } from "../../message/Vocal";
import { OrganismMixin } from "../../species/Organism";
import { PersonaMixin } from '../../character/Persona';
import { VisibleMixin } from "../../description/Visible";
import { NamedMixin } from "../../description/Named";
import { ContainableMixin } from "../../spatial/Containable";
import { ContainerMixin } from "../../spatial/Container";
import { Idea } from "../../stuff/Idea";
import { ContainmentApi } from "../../../api/containment";
import {
  makeStuff,
  makeStuffAtPath,
} from "../../security/__tests__/test-setup";

// ⚠ **PersonaMixin is what makes it a PERSON.** Recognition is a
// person-only gate now — an animal cannot be a stranger, disguised or
// impersonated, so a non-person organism publishes its name to everyone.
// A fixture standing in for somebody must compose the thing that makes
// one; faking the shape passes only until the rule gets stricter.
class Person extends PersonaMixin(
  AcquaintanceMixin(
    VocalMixin(
      BeliefStoreMixin(
        PerceptionMixin(
          SensorMixin(
            OrganismMixin(VisibleMixin(NamedMixin(ContainableMixin(Idea)))),
          ),
        ),
      ),
    ),
  ),
) {}
class Room extends ContainerMixin(Idea) {}

let counter = 0;
function person(name: string, appearance: string): Person {
  const p = makeStuffAtPath(
    () => new Person(),
    `/obj/npc/intro-${counter++}`,
  );
  p.setName(name);
  p.setShortDescription(appearance);
  return p;
}

describe("AcquaintanceMixin.introduceSelf + recognizes", () => {
  it("teaches in-range perceivers the introducer's name", () => {
    const room = makeStuff(() => new Room());
    const tolla = person("Tolla", "a steady, watchful dwarf");
    const pat = person("Pat", "tall stranger");
    ContainmentApi.move(tolla, room);
    ContainmentApi.move(pat, room);

    expect(pat.recognizes(tolla)).toBe(false);
    expect(tolla.describeFor(pat)).not.toBe("Tolla");

    expect(tolla.introduceSelf()).toBe(true);

    expect(pat.recognizes(tolla)).toBe(true);
    expect(tolla.describeFor(pat)).toBe("Tolla");
  });

  it("returns false when the introducer has no name to give", () => {
    const room = makeStuff(() => new Room());
    const nameless = makeStuffAtPath(
      () => new Person(),
      "/obj/npc/intro-nameless",
    );
    ContainmentApi.move(nameless, room);
    expect(nameless.introduceSelf()).toBe(false);
  });
});

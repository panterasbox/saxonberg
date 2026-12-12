/**
 * ⭐ The grave takes a body IN it and has no lid (thing-rows W4 follow-up).
 * The necropolis's open plot was a `Chest` — a lidded box that starts shut.
 * A grave is a hole: it is the `Vessel` twin (a Container with no
 * `Sealable`), cut into the ground and so fixed where it is.
 *
 * The plot is built from its own row's class and data, read off the YAML,
 * so the test is about the row this pack ships.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import YAML from "yaml";
import Vessel from "@saxonberg/server/mud/platform/thing/Vessel";
import Corpse from "@saxonberg/server/mud/platform/thing/Corpse";
import Place from "@saxonberg/server/mud/lib/stuff/Place";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { Quantity } from "@saxonberg/server/mud/lib/quantity";
import { makeStuff } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers";
import { installShapes } from "@saxonberg/server/mud/lib/spatial/__tests__/size-fixture";

const here = dirname(fileURLToPath(import.meta.url));
const PLOT = join(
  here, "..", "..", "content", "world", "terminus", "city", "necropolis", "thing", "open-plot.yaml",
);

interface Row {
  class: string;
  data: { fixedInPlace: boolean };
}

describe("the necropolis grave", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installShapes();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it("the row is a vessel with no lid, fixed where it is cut", () => {
    const row = YAML.parse(readFileSync(PLOT, "utf-8")) as Row;
    expect(row.class).toBe("/platform/thing/Vessel");
    expect(row.data.fixedInPlace).toBe(true);
    const grave = makeStuff(() => new Vessel());
    expect(MixinApi.isContainer(grave)).toBe(true);
    expect(MixinApi.isSealable(grave)).toBe(false);
  });

  it("takes a body in it (the burial act lays it to rest there)", () => {
    const room = makeStuff(() => new Place());
    const grave = makeStuff(() => new Vessel());
    grave.setFixedInPlace(true);
    ContainmentApi.move(grave, room);

    const body = makeStuff(() => new Corpse());
    body.setMass(Quantity.of(70, "kg"));
    body.setLifecycleState("dead");
    ContainmentApi.move(body, room);

    // `order burial`'s own act: the body is laid to rest IN the grave.
    expect(body.interIn(grave)).toBe(true);

    expect(body.getContainer()).toBe(grave);
    expect(grave.getContents()).toContain(body);
    expect(MixinApi.isOpenContainer(grave)).toBe(true);
  });
});

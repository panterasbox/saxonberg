/**
 * ⭐ A coat hangs FROM the pegs (thing-rows W4). The commons coat pegs were
 * a `Chest` — a lidded box you put coats IN. They are a `Fitting` that
 * offers the `from` placement, so what is on them hangs from them, stands
 * in the room beside them, and is what a cold hand takes down
 * (`NPC.dress`, which reads the pegs' placed things).
 *
 * The pegs are built from their own row's class and placements, read off
 * the YAML, so the test is about the row this pack ships.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import YAML from "yaml";
import Fitting from "@saxonberg/server/mud/platform/thing/Fitting";
import Good from "@saxonberg/server/mud/lib/stuff/Good";
import Place from "@saxonberg/server/mud/lib/stuff/Place";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { Placements } from "@saxonberg/server/mud/lib/spatial/Placement";
import type { PlacementEntry } from "@saxonberg/server/mud/lib/spatial/Placing";
import { Quantity } from "@saxonberg/server/mud/lib/quantity";
import { makeStuff } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers";
import { installShapes } from "@saxonberg/server/mud/lib/spatial/__tests__/size-fixture";

const here = dirname(fileURLToPath(import.meta.url));
const PEGS = join(here, "..", "..", "content", "stuff", "thing", "fixture", "fitting", "coat-pegs.yaml");

interface Row {
  class: string;
  data: { placements: PlacementEntry[]; fixedInPlace: boolean };
}

describe("a coat hangs from the pegs", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installShapes();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it("the row is a fitting that offers `from`, and is fixed where it is", () => {
    const row = YAML.parse(readFileSync(PEGS, "utf-8")) as Row;
    expect(row.class).toBe("/platform/thing/Fitting");
    expect(row.data.placements).toEqual([Placements.FROM]);
    // Fixed by its class (thing-rows W8): the row states no line.
    expect(row.data.fixedInPlace).toBeUndefined();
    expect(makeStuff(() => new Fitting()).isFixedInPlace()).toBe(true);
  });

  it("a coat hung from them stands beside them in the room, and they answer it", async () => {
    const row = YAML.parse(readFileSync(PEGS, "utf-8")) as Row;
    const room = makeStuff(() => new Place());
    const pegs = makeStuff(() => new Fitting());
    pegs.setMass(Quantity.of(8, "kg"));
    await pegs.setPlacements(row.data.placements);
    ContainmentApi.move(pegs, room);

    const coat = makeStuff(() => new Good());
    coat.setMass(Quantity.of(1.5, "kg"));
    ContainmentApi.move(coat, pegs, Placements.FROM);

    // ⭐ Hanging is not enclosing: the coat is in the room, hung from the pegs.
    expect(MixinApi.isContainer(pegs)).toBe(false);
    expect(coat.getContainer()).toBe(room);
    expect(coat.getPlacement()?.host).toBe(pegs);
    expect(pegs.getPlaced()).toEqual([coat]);
  });
});

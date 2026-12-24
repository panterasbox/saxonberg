/**
 * MetabolicMixin reconcileCascade — metabolism as the first
 * condition-driver: a floored biological reserve instantiates its
 * `floorEffect`-named vitals condition and clears it on recovery
 * (hysteresis); starvation/dehydration progress to the death seam
 * (dehydration faster); collapse is acute + reversible and gates
 * volitional verbs via `requiresConscious`; the grounded death-spiral
 * (collapsed → can't intake → keeps starving) emerges from the gate.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Creature } from "../../creature/Creature";
import { METABOLIC_DEFAULTS } from "../Metabolic";
import { Quantity } from "../../quantity";
import { WorldClockApi } from "../../../api/worldclock";
import "../../../platform/idea/registry/WorldClockRegistry";
import { makeStuff } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { installCorpseMintStub } from "../../mortality/__tests__/corpse-mint-test-helpers";
import { TemplatePaths } from "../../paths";
import requiresConscious from "../../command/validators/requiresConscious";
import type { CommandContext } from "../../../api/command";
import { shippedConditionPaths, standBlankConditions } from "../../vitals/__tests__/conditions";

const COLLAPSE_CONDITION_PATH = TemplatePaths.metabolismCollapse;
let clockS = 0;

function advance(c: Creature, gameSec: number, chunkSec = 3000): void {
  let remaining = gameSec;
  while (remaining > 0) {
    const s = Math.min(chunkSec, remaining);
    clockS += s;
    c.getReserve("endurance");
    remaining -= s;
  }
}

const Q = (n: number) => Quantity.of(n, "%");

function has(c: Creature, path: string): boolean {
  return c.getConditions().some(
    (x) => x.kind === "affliction" && x.templatePath === path,
  );
}
function consciousGate(c: Creature): string | undefined {
  return requiresConscious({ commandGiver: c } as unknown as CommandContext) as
    | string
    | undefined;
}

const STARVATION = "/platform/idea/Condition/metabolism/starvation";

/** ⭐ A body in cool air (#317): a read of its food brings its heat
 * budget current, and in the default 310 K air a body that cannot drink
 * cannot sweat and dies of the heat before the thirst — these cases are
 * about hunger and thirst. */
const COOL_AIR_K = 300;
function coolBody(): Creature {
  const c = makeStuff(() => new Creature());
  c.setEffectiveAmbientK(COOL_AIR_K);
  return c;
}

describe("MetabolicMixin cascade — reserves → conditions", () => {
  beforeEach(async () => {
    // load-on-use W6: the cascade LANDS its afflictions — blank rows, not the
  // shipped progression (what this suite proved before the roster stopped booting).
  standBlankConditions(...shippedConditionPaths());
    installV1QuantityMarshallers();
    // ⭐ Every death mints a corpse now, and the mint clones an authored
    // row that a unit world has no store for. See the helper.
    installCorpseMintStub();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  it("flooring satiation spawns starvation; recovery clears it", () => {
    const c = makeStuff(() => new Creature());
    c.adjustReserve("satiation", Q(-100)); // satiation 0
    c.getReserve("endurance"); // seed stamp
    advance(c, 120); // a tick — cascade runs
    expect(has(c, STARVATION)).toBe(true);

    c.adjustReserve("satiation", Q(50)); // recover above the clear band
    advance(c, 120);
    expect(has(c, STARVATION)).toBe(false);
  });

  it("flooring endurance spawns collapse and gates exertion verbs", () => {
    const c = makeStuff(() => new Creature());
    // No fuel ⇒ recovery can't lift endurance back, so collapse holds.
    c.adjustReserve("endurance", Q(-100));
    c.adjustReserve("satiation", Q(-100));
    c.adjustReserve("hydration", Q(-100));
    c.getReserve("endurance");
    advance(c, 120);

    expect(has(c, COLLAPSE_CONDITION_PATH)).toBe(true);
    expect(consciousGate(c)).toBeTypeOf("string"); // verb rejected

    // Recover endurance above the collapse clear band.
    c.adjustReserve("endurance", Q(50));
    advance(c, 120);
    expect(has(c, COLLAPSE_CONDITION_PATH)).toBe(false);
    expect(consciousGate(c)).toBeUndefined(); // verb allowed again
  });

  it("a fed, conscious body passes the consciousness gate", () => {
    const c = makeStuff(() => new Creature());
    expect(consciousGate(c)).toBeUndefined();
  });

  it("death-spiral: collapsed + starving progresses to death (of thirst first)", () => {
    const c = coolBody();
    c.adjustReserve("endurance", Q(-100)); // collapsed (can't exert)
    c.adjustReserve("satiation", Q(-100)); // starving
    c.getReserve("endurance"); // seed
    advance(c, 3000); // a slice — cascade spawns collapse + starvation
    // The body can't run intake (gated by requiresConscious), so
    // satiation keeps falling and starvation keeps accruing.
    expect(consciousGate(c)).toBeTypeOf("string");

    // ⭐ One-clock W3: a body that cannot drink dies of thirst long before
    // hunger (hydration empties in ~11 game hours, then 61 at the floor
    // and an hour's window; starvation takes 21 game days).
    advance(c, 270_000);
    expect(c.getCauseOfDeath()).toBe("dehydration");
    expect(c.getConditionBand()).toBe("dead");
  });

  it("⭐ no rule spares the world's cast (cast-in-winter W9): a body nobody answers for starves too", () => {
    const c = coolBody();
    c.adjustReserve("satiation", Q(-100));
    c.adjustReserve("hydration", Q(-100));
    c.getReserve("endurance"); // seed
    advance(c, 240_000); // past dehydration's lethal accrual and its window
    expect(c.getConditionBand()).toBe("dead");
  });

  it("dehydration progresses faster than starvation", () => {
    const c = coolBody();
    c.adjustReserve("satiation", Q(-100));
    c.adjustReserve("hydration", Q(-100));
    c.getReserve("endurance"); // seed
    // Past dehydration's lethal accrual (61 game-hours) but before
    // starvation's (21 game days) — so the body dies of thirst first. ⭐ The
    // dying window runs from `beginDying` (the 222,000 s read), not from the
    // first read after it, so read INSIDE the hour's window.
    advance(c, 222_300);
    // Crossing the threshold now opens the DYING window rather than
    // killing outright (the clock kills, not the threshold), and the
    // window names the cause it will stamp.
    expect(c.isDying()).toBe(true);
    expect(c.getConditionBand()).toBe("dying");

    // Run the window out — thirst is what finishes it.
    advance(c, METABOLIC_DEFAULTS.DYING_WINDOW_SEC + 60);
    expect(c.getCauseOfDeath()).toBe("dehydration");
    expect(c.getConditionBand()).toBe("dead");
  });
});

describe("MetabolicMixin cascade — the neglect dwell is time AT the floor (#364)", () => {
  beforeEach(async () => {
    standBlankConditions(...shippedConditionPaths());
    installV1QuantityMarshallers();
    installCorpseMintStub();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  it("a body refilled and then jumped, again and again, never dies of the refill's own gaps", () => {
    const c = makeStuff(() => new Creature());
    c.getReserve("endurance"); // seed the stamp
    // Six rounds of: fill both tanks to the brim with no read between the
    // fill and the jump, then jump fourteen game hours in ONE read. Each
    // round the tank runs dry a few hours before the read, so the body
    // spends a few hours at the floor per round — about a third of the
    // 61-hour lethal dwell across all six. The bug charged each round's
    // WHOLE gap (84 hours) and never saw the refill, so the dwell crossed
    // the lethal line and the body began dying of thirst.
    for (let round = 0; round < 6; round++) {
      c.adjustReserve("satiation", Q(100));
      c.adjustReserve("hydration", Q(100));
      advance(c, 14 * 3600, 14 * 3600);
      expect(c.isDying()).toBe(false);
    }
    expect(c.getConditionBand()).not.toBe("dead");
    // The last round did end at the floor, so the condition is honestly there.
    expect(has(c, TemplatePaths.metabolismDehydration)).toBe(true);
  });
});

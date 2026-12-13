/**
 * The `SustainedEffect` condition kind + the magic reconcile arms —
 * modifier realization by pull (bound-orb flux, imposed cloak), dormancy
 * un-realization (the suppression flag, inert until the field sets it),
 * timed expiry → release, tag-keyed dread decay. The SustainedShock
 * reconcile-arm precedent, driven through the WorldClockApi test seam.
 */

import "../../../../test-bootstrap";
import { standShippedConditions } from "../../vitals/__tests__/conditions";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Character } from "../../character/Character";
import Species from "../../../platform/idea/species/Species";
import Good from "../../stuff/Good";
import { LightSourceMixin } from "../../perception/LightSource";
import { StuffApi } from "../../../api/stuff";
import { ContainmentApi } from "../../../api/containment";
import { WorldClockApi } from "../../../api/worldclock";
import "../../../platform/idea/registry/WorldClockRegistry";
import Condition from "../../../platform/idea/Condition";
import {
  makeStuff,
  makeStuffAtPath,
  stampTemplatePathForTest,
} from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import type { SustainedEffect, AfflictionRecord } from "../../../platform/idea/Condition";
import type { MagicProvenance } from "../Grid";

const DREAD_PATH = "/platform/idea/Condition/magic/dread";

class TestCharacter extends Character {}
class TestOrb extends LightSourceMixin(Good) {
  static _mixinName = "TestOrbMagic";
}

let clockS = 0;
let seq = 0;

const ORIGIN: MagicProvenance = {
  verb: "create",
  noun: "light",
  spellId: "glowlight",
  specifiedBy: "/platform/agent/Avatar/test",
  firedBy: "/platform/agent/Avatar/test",
};

function makeActor(): TestCharacter {
  const n = seq++;
  const species = makeStuff(() => new Species());
  stampTemplatePathForTest(species, `/stuff/idea/species/test/sustained-${n}`);
  const actor = makeStuff(() => new TestCharacter());
  actor.setSpecies(species);
  return actor;
}

/** Advance game-time and force the lazy conditions reconcile. */
function advance(c: TestCharacter, gameSec: number): void {
  clockS += gameSec;
  c.getConditions().length; // any read would do…
  c.getVitalSign("heartRate"); // …this one runs reconcileConditions
}

const gameNow = (): number => WorldClockApi.getNow().rawValue();

describe("SustainedEffect — the modifier condition kind", () => {
  beforeEach(async () => {
    // The condition rows the boot stands (load-on-use W10).
    await standShippedConditions();
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it("realizes a bound light emitter by pull; a suppression field makes it dormant", async () => {
    const { default: Location } = await import("../../stuff/Place");
    class WardRoom extends Location {}
    const plain = makeStuff(() => new WardRoom());
    const warded = makeStuff(() => new WardRoom());
    warded.setSuppressesMagic({ all: true });

    const actor = makeActor();
    ContainmentApi.move(actor as never, plain as never);
    const orb = makeStuff(() => new TestOrb());
    const effect: SustainedEffect = {
      kind: "sustained",
      spellId: "glowlight",
      realizes: "emit-light",
      magicOrigin: ORIGIN,
      boundStuffId: orb.stuffId,
    };
    actor.afflict(effect);
    advance(actor, 1); // first touch stamps + realizes
    expect(orb.getEmittedFlux().rawValue()).toBe(500); // magic.glowlight.lumens fallback

    // walk into the ward — the next pull reads the field and un-realizes
    ContainmentApi.move(actor as never, warded as never);
    advance(actor, 5);
    expect(orb.getEmittedFlux().rawValue()).toBe(0);

    // walk out — re-realizes
    ContainmentApi.move(actor as never, plain as never);
    advance(actor, 5);
    expect(orb.getEmittedFlux().rawValue()).toBe(500);

    // a grid-filtered ward on another noun leaves it lit
    warded.setSuppressesMagic({ nouns: ["fire"] });
    ContainmentApi.move(actor as never, warded as never);
    advance(actor, 5);
    expect(orb.getEmittedFlux().rawValue()).toBe(500);
  });

  it("expires on schedule, destructing the bound emitter", () => {
    const actor = makeActor();
    const orb = makeStuff(() => new TestOrb());
    const orbId = orb.stuffId;
    advance(actor, 1); // establish a stamp epoch
    actor.afflict({
      kind: "sustained",
      spellId: "glowlight",
      realizes: "emit-light",
      magicOrigin: ORIGIN,
      boundStuffId: orbId,
      expiresAt: gameNow() + 600,
    } satisfies SustainedEffect);
    advance(actor, 10); // alive
    expect(actor.hasCondition((c) => c.kind === "sustained")).toBe(true);
    expect(StuffApi.findById(orbId)).toBeTruthy();

    advance(actor, 700); // past expiry
    expect(actor.hasCondition((c) => c.kind === "sustained")).toBe(false);
    expect(StuffApi.findById(orbId)).toBeUndefined();
  });

  it("releaseSustained (the dispel path) un-realizes and destructs immediately", () => {
    const actor = makeActor();
    const orb = makeStuff(() => new TestOrb());
    const effect: SustainedEffect = {
      kind: "sustained",
      spellId: "glowlight",
      realizes: "emit-light",
      magicOrigin: ORIGIN,
      boundStuffId: orb.stuffId,
    };
    actor.afflict(effect);
    advance(actor, 1);
    actor.releaseSustained(effect);
    expect(actor.hasCondition((c) => c.kind === "sustained")).toBe(false);
    expect(StuffApi.findById(orb.stuffId)).toBeUndefined();
  });

  it("a magic-tagged affliction decays on the authored timescale (dread)", () => {
    // ⚠ The row must be WARM. Since the consequence build the decay law
    // is declared on the row (`progression.law: decay`) rather than
    // inferred from the record carrying a `magicOrigin`, so an unwarmed
    // row means no decay. `ConditionCatalogue` warms every row at boot
    // and warns loudly on a stand-up failure; a unit test has to stand
    // its own.
    if (!StuffApi.findByTemplatePath(DREAD_PATH)) {
      makeStuffAtPath(() => {
        const c = new Condition();
        c.setName("dread");
        c.setProgression({ law: "decay" });
        return c;
      }, DREAD_PATH);
    }
    const actor = makeActor();
    const dread: AfflictionRecord = {
      kind: "affliction",
      templatePath: DREAD_PATH,
      stage: 2,
      elapsed: 0,
      magicOrigin: { ...ORIGIN, verb: "destroy", noun: "mind", spellId: "dread" },
    };
    actor.afflict(dread);
    advance(actor, 1); // stamp
    advance(actor, 200); // 200 game-sec × 0.005/sec = 1 stage
    expect(dread.stage).toBeLessThan(2);
    expect(dread.stage).toBeGreaterThan(0);
    advance(actor, 300);
    // decayed to zero → relieved
    expect(actor.hasCondition((c) => c.kind === "affliction")).toBe(false);
  });

  it("an untagged affliction never decays (mundane conditions untouched)", () => {
    const actor = makeActor();
    const mundane: AfflictionRecord = {
      kind: "affliction",
      templatePath: "/platform/idea/Condition/metabolism/collapse",
      stage: 1,
      elapsed: 0,
    };
    actor.afflict(mundane);
    advance(actor, 1);
    advance(actor, 3000);
    expect(mundane.stage).toBe(1);
    expect(actor.hasCondition((c) => c.kind === "affliction")).toBe(true);
  });
});

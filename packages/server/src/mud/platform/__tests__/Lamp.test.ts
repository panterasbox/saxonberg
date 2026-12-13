/**
 * Lamp — a light that burns fuel, and therefore a light that GOES OUT.
 *
 * ⭐ The whole class is a composition decision: `BurnerMixin` over
 * `LightSourceMixin` gives a lantern a real reserve, a drain against
 * game time, reconcile-on-read so it burns down unattended, the burnout
 * edge, and `light`/`douse` — none of it written in `Lamp.ts`. What is
 * tested here is that the composition actually delivers those, and the
 * two things a row can get wrong.
 *
 * ⚠ What shipped before: the lantern and the torch were `PortableLight`
 * — a `Switchable` — so they burned forever. The only reason that never
 * mattered is that nowhere in the realm was dark.
 */

import "../../../test-bootstrap";
import { chargeHot } from '../../lib/fire/__tests__/burner-fuel';
import type { Burner } from '../../lib/fire/Burner';
import type { Stuff } from '../../lib/stuff/Stuff';
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Lamp from "../thing/Lamp";
import Floor from "../thing/Floor";
import { MixinApi } from "../../api/mixin";
import { StuffApi } from "../../api/stuff";
import { WorldClockApi } from "../../api/worldclock";
import WorldClockRegistry from "../idea/registry/WorldClockRegistry";
import { TemplatePaths } from "../../lib/paths";
import { Reserve } from "../../lib/reserve/Reserved";
import { Quantity } from "../../lib/quantity";
import { THERMAL_DEFAULTS } from "../../lib/thermal/Thermal";
import {
  makeStuff,
  makeStuffAtPath,
} from "../../lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../lib/persistence/__tests__/quantity-marshaller-test-helpers";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import YAML from "yaml";
import Location from "../../lib/place/Location";
import Hydrocarbon from "../idea/material/Hydrocarbon";
import Good from "../../lib/stuff/Good";
import { HasInteractiveMixin } from "../../lib/connection/HasInteractive";
import type { HasInteractive } from "../../lib/connection/HasInteractive";
import type { User } from "../../lib/identity/User";
import { ContainmentApi } from "../../api/containment";
import { FireApi } from "../../api/fire";
import { ConnectionManager } from "../../../backend/ConnectionManager";
import { handsSpecies, Body } from "../../lib/slot/__tests__/carrying-fixture";
import { CommandGiverMixin } from "../../lib/command/CommandGiver";

let clockS = 0;

/** Advance the world clock by `gameSec`. */
function advance(gameSec: number): void {
  clockS += gameSec;
}

/**
 * A lamp with `fuelKg` in its bed. ⭐ Kilograms of a named material now,
 * not a percentage of nothing — half a kilo is a full lantern, and at
 * 300 W that is about a game night, which is what the class's prose has
 * always promised and could not previously deliver.
 */
function lamp(opts: { fuelKg?: number; flux?: number } = {}): Lamp {
  const l = makeStuff(() => {
    const x = new Lamp();
    x.setEmittedFlux(opts.flux ?? 220);
    return x;
  }) as Lamp;
  const kg = opts.fuelKg ?? 0.5;
  if (kg > 0) chargeHot(l as unknown as Stuff & Burner, kg);
  return l;
}

describe("Lamp — a small furnace with a light on it", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
    // ⚠ `burnerNowSeconds()` returns null unless the clock registry
    // singleton is REGISTERED at its template path — importing the
    // module is not enough. Without it the fuel reconcile is a silent
    // no-op and a burn test passes by measuring nothing.
    if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
      makeStuffAtPath(
        () => new WorldClockRegistry(),
        TemplatePaths.worldClockRegistry,
      );
    }
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  it("⚠ ships OUT, against the mixin default", () => {
    // `BurnerMixin.lit` defaults TRUE — right for a forge, wrong for a
    // lantern on a shop shelf, where it would burn its fuel away with
    // nobody there. The class overrides it; `lint:light-sources` clause
    // (g) makes every row say which it means anyway.
    const l = lamp();
    expect(MixinApi.isBurner(l)).toBe(true);
    expect(l.isLit()).toBe(false);
    expect(l.getEmittedFlux().rawValue()).toBe(0);
  });

  it("⭐⭐ lights, sheds a FRACTION of its authored ceiling, goes dark when doused", () => {
    const l = lamp({ flux: 220 });
    l.ignite();
    expect(l.isLit()).toBe(true);
    // The authored number is a CEILING. Luminosity is incandescent soot:
    // a solid or liquid fuel's flame is luminous (`sootyFloor`, 0.6) and
    // a clean-burning gas flame is not (`cleanFloor`, 0.15) — ⭐ which is
    // the mantle problem arriving by itself rather than being authored,
    // and the reason a gas lamp is a disappointment until somebody
    // invents one.
    expect(l.getEmittedFlux().rawValue()).toBeCloseTo(132);
    expect(l.getEmittedFlux().rawValue()).toBeLessThan(220);
    l.douse();
    expect(l.isLit()).toBe(false);
    expect(l.getEmittedFlux().rawValue()).toBe(0);
  });

  it("⭐ burns down over a game night, GUTTERS, and only then is dark", () => {
    const l = lamp();
    l.ignite();
    l.reconcileBurnerFuel(); // seed the clock stamp
    expect(l.getEmittedFlux().rawValue()).toBeGreaterThan(0);

    // ⚠⚠ In game-HOUR steps throughout, because `reconcileBurnerFuel`
    // drops any gap over `MAX_REASONABLE_GAP_SEC` (four hours) as a
    // logout rather than integrating it — a lamp does not burn down
    // while the server is off. The first draft of this test jumped six
    // hours to get to halfway and the reconcile threw the whole span
    // away; it read 100 % fuel after six hours of burning, which is the
    // guard working and the test measuring nothing.
    const burnAnHour = (): void => {
      advance(3600);
      l.reconcileBurnerFuel();
    };

    // Half a night: burning, and visibly down on fuel.
    for (let h = 0; h < 6; h++) burnAnHour();
    expect(l.isLit()).toBe(true);
    expect(l.fuelRemaining()).toBeLessThan(0.5);
    expect(l.fuelRemaining()).toBeGreaterThan(0);

    const halfNight = l.getEmittedFlux().rawValue();

    // ⭐⭐ A full night, and it is GUTTERING rather than out — which is
    // what the class's own prose has always said and could not deliver.
    // Once the bed's mass stops binding against `maxBurnPowerW` the power
    // is proportional to what is left, so the last of the oil burns ever
    // more slowly and ever more dimly. A lamp filled at dusk is a bad
    // lamp by dawn; it is not a dark one.
    for (let h = 0; h < 12; h++) burnAnHour();
    expect(l.isLit()).toBe(true);
    expect(l.fuelRemaining()).toBeLessThan(0.05);
    expect(l.getEmittedFlux().rawValue()).toBeLessThan(halfNight * 0.75);

    // ⚠ And it does eventually go out, which needs a FLOOR: the drain is
    // asymptotic, so without one the burnout edge would never fire and
    // a lamp would stay faintly lit forever on a milligram of oil. This
    // is what caught it.
    for (let h = 0; h < 30; h++) burnAnHour();
    expect(l.fuelRemaining()).toBe(0);
    expect(l.isLit()).toBe(false); // the burnout edge put it out
    expect(l.getEmittedFlux().rawValue()).toBe(0); // and the dark returns
  });

  it("⚠ an empty lamp refuses to light — there is nothing to burn", () => {
    const l = lamp({ fuelKg: 0 });
    l.ignite();
    expect(l.isLit()).toBe(false);
    expect(l.getEmittedFlux().rawValue()).toBe(0);
  });

  it("⭐ a lit lamp is warm, not SCALDING — you can carry it", () => {
    // The case, not the flame. Above the scalding hook a lit lantern
    // would burn the hand that picked it up, which is not what a
    // lantern is for; a forge's 1300 K is the other case entirely.
    const l = lamp();
    l.ignite();
    expect(l.getHeldTemperatureK()).toBe(330);
    expect(l.getHeldTemperatureK()).toBeLessThan(345);
    expect(l.getTemperature().rawValue()).toBe(330);
    // Out, it is just a thing in the room.
    l.douse();
    expect(l.getTemperature().rawValue()).toBeLessThan(330);
  });

  it("does not pretend to be a forge — no bellows boost authored", () => {
    const l = lamp();
    expect(l.getBellowsMultiplier()).toBe(1);
    expect(l.burnTemperatureK).toBeLessThan(
      THERMAL_DEFAULTS.SETPOINT_K + 100,
    );
  });
});

/**
 * ⭐⭐ The hung lantern (thing-rows W5, D14, G2). Ten places were lit by a
 * wall sconce with a switch that burned nothing; each is lit by a `Lamp`
 * now — hung (`Adornment`), full of lamp oil (half a litre, about a pint),
 * lit, at the class's 300 W. It burns down while it hangs, goes dark when
 * the oil is gone, and the place stays dark until somebody fills it.
 *
 * Built from the commons storm lantern's own row (`/stuff/thing/fixture/
 * storm-lantern` over the `/stuff/thing/kind/lantern` kind), read off the YAML.
 */
/** Somebody in the room — the fire tick runs only where a person is. */
/** A body that can hold a command — who a lantern's verbs reach. */
class Person extends CommandGiverMixin(Body) {}

class LampWatcher extends HasInteractiveMixin(Good) {
  static _mixinName = "LampWatcher";
}

describe("a hung lantern burns oil", () => {
  const CONTENT = fileURLToPath(new URL("../../../../../content/generic-objects/content/stuff/thing/", import.meta.url));
  const yaml = (rel: string): { data: Record<string, unknown> } =>
    YAML.parse(readFileSync(`${CONTENT}${rel}.yaml`, "utf8")) as { data: Record<string, unknown> };
  /** The storm lantern's effective data: the kind, then the row. */
  const row = (): Record<string, unknown> => ({ ...yaml("kind/lantern").data, ...yaml("fixture/storm-lantern").data });
  /** What the storm lantern lit its place by as a switched sconce (W0). */
  const SCONCE_LUMENS = 600;

  let room: Location;
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
    if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
      makeStuffAtPath(() => new WorldClockRegistry(), TemplatePaths.worldClockRegistry);
    }
    room = makeStuff(() => new Location());
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    ConnectionManager.get().clearAll();
    StuffApi.clearAll();
  });

  /** Put a person in `room`, so the presence-gated fire tick visits it. */
  async function watch(): Promise<void> {
    const occ = makeStuff(() => new LampWatcher());
    await ContainmentApi.move(occ, room);
    const interactive = await ConnectionManager.get().createInteractive("lamp-sock", "lamp-sess", { _id: "lamp-watcher" } as unknown as User);
    interactive.setHolder(occ as unknown as HasInteractive & Stuff);
  }

  /** The storm lantern as its row ships it: full of lamp oil, lit, hung in `room`. */
  function hungLantern(): Lamp {
    const d = row();
    const oilRow = YAML.parse(
      readFileSync(fileURLToPath(new URL("../../../../../content/trade-fuel/content/stuff/idea/material/bulk/lamp-oil.yaml", import.meta.url)), "utf8"),
    ) as { data: Record<string, number> };
    const oil = makeStuffAtPath(() => {
      const m = new Hydrocarbon();
      m.setName("lamp-oil");
      m.setDensity(Quantity.of(oilRow.data.density!, "kg/m³"));
      m.setSpecificHeat(Quantity.of(oilRow.data.specificHeat!, "J/(kg·K)"));
      m.setBoilingPoint(Quantity.of(oilRow.data.boilingPoint!, "K"));
      m.setHeatOfCombustion(Quantity.of(oilRow.data.heatOfCombustion!, "MJ/kg"));
      m.setAutoignitionTemperature(Quantity.of(oilRow.data.autoignitionTemperature!, "K"));
      return m;
    }, String(d.interiorMaterial)) as unknown as Hydrocarbon;
    const l = makeStuff(() => {
      const x = new Lamp();
      x.setEmittedFlux(Number(d.emittedIntensity));
      return x;
    }) as Lamp;
    (l as unknown as { interiorBulk: boolean }).interiorBulk = d.interiorBulk === true;
    (l as unknown as { interiorCapacity: Quantity<"L"> | null }).interiorCapacity = Quantity.of(Number(d.interiorCapacity), "L");
    l.getBulk("interior").setMaterial(oil);
    l.getBulk("interior").setAmount(Quantity.of(Number(d.interiorAmount), "L"));
    expect(room.addFixture(l, "lamp:test")).toBe(true);
    expect(d.lit).toBe(true);
    l.ignite();
    return l;
  }

  it("⭐ the row ships full and lit, and lights its place as brightly as the sconce did (within 5%)", () => {
    const l = hungLantern();
    expect(l.isLit()).toBe(true);
    expect(l.maxBurnPowerW).toBe(300);
    // ⭐ Brightness kept, not copied: the row's figure is the sconce's ÷ 0.6
    // (the soot model sheds 0.6 of a flame's ceiling at full wick).
    const lumens = l.getEmittedFlux().rawValue();
    expect(Math.abs(lumens - SCONCE_LUMENS) / SCONCE_LUMENS).toBeLessThan(0.05);
  });

  it("⭐⭐ a hung lamp lights its place and burns down while hung", () => {
    const l = hungLantern();
    l.reconcileBurnerFuel(); // seed the clock stamp
    expect(room.getFixtureLightSources()).toContain(l);
    const full = l.fuelRemaining();
    for (let h = 0; h < 6; h++) {
      advance(3600);
      l.reconcileBurnerFuel();
    }
    // Still hung, still lit, and down on oil.
    expect(room.getFixtureLightSources()).toContain(l);
    expect(l.isLit()).toBe(true);
    expect(l.fuelRemaining()).toBeLessThan(full);
    expect(l.getBulk("interior").getAmount().rawValue()).toBeLessThan(0.5);
  });

  it("⭐⭐ a lamp out of oil is dark — and stays dark until it is filled and lit", () => {
    const l = hungLantern();
    l.reconcileBurnerFuel();
    // About a night at 300 W and then some: the drain is asymptotic and
    // the floor puts it out (game-hour steps; see the burn-down test above).
    for (let h = 0; h < 48; h++) {
      advance(3600);
      l.reconcileBurnerFuel();
    }
    expect(l.isLit()).toBe(false);
    expect(l.getEmittedFlux().rawValue()).toBe(0);
    // Lighting it again with no oil is refused: nothing to burn.
    l.ignite();
    expect(l.isLit()).toBe(false);
    // Filled and lit, it lights its place again.
    const oil = StuffApi.findByTemplatePath(String(row().interiorMaterial)) as unknown as Hydrocarbon;
    l.getBulk("interior").setMaterial(oil);
    l.getBulk("interior").setAmount(Quantity.of(0.5, "L"));
    const relit = l.ignite();
    expect(relit.lit, String(relit.reason)).toBe(true);
    expect(l.isLit()).toBe(true);
    expect(l.getEmittedFlux().rawValue()).toBeGreaterThan(0);
  });

  it("⭐⭐ watched, it burns down on the fire tick — nobody has to feel it (thing-rows drive, step 6)", async () => {
    // Every read that lights a room holds the world still and spends no
    // fuel, and a hung lantern is not in the room's contents: until the tick
    // brought hung burners current, a lantern people worked by never drained.
    const l = hungLantern();
    await watch();
    FireApi.onFireTick(); // the clock stamp
    const full = l.fuelRemaining();
    advance(3600);
    FireApi.onFireTick();
    expect(l.isLit()).toBe(true);
    expect(l.fuelRemaining()).toBeLessThan(full);
  });

  it("⭐⭐ a hung lantern affords `light` and `douse` to whoever stands in its room (thing-rows walk)", async () => {
    // A fixture is not in the room's contents, so it afforded nothing: the
    // dive shop's lantern, once out, answered `light lantern` with *I don't
    // understand 'light'* — no other burner stood there to lend the verb.
    const l = hungLantern();
    const { species } = handsSpecies();
    const me = makeStuff(() => new Person());
    me.setSpecies(species);
    await ContainmentApi.move(me, room);
    const verbs = (): string[] =>
      me
        .getAffordances()
        .filter((a) => a.source === (l as unknown as Stuff))
        .flatMap((a) => a.command.verbs);
    expect(verbs()).toEqual(expect.arrayContaining(["light", "douse"]));
    // And not from the next room: walk out and the lantern's verbs go.
    const street = makeStuff(() => new Location());
    await ContainmentApi.move(me, street);
    expect(verbs()).not.toContain("light");
  });

  it("⭐ hanging and taking down run the delta: a bystander gains and loses the lamp's verbs (thing-rows audit)", async () => {
    // The person is ALREADY in the room when the lamp goes up: nothing
    // moved them, so only the fixture's own add/remove can tell them.
    const { species } = handsSpecies();
    const me = makeStuff(() => new Person());
    me.setSpecies(species);
    await ContainmentApi.move(me, room);
    const l = hungLantern();
    const verbs = (): string[] =>
      me
        .getAffordances()
        .filter((a) => a.source === (l as unknown as Stuff))
        .flatMap((a) => a.command.verbs);
    expect(verbs()).toEqual(expect.arrayContaining(["light", "douse"]));
    expect(room.removeFixture(l)).toBe(true);
    expect(verbs()).toEqual([]);
  });

  it("⚠ the room's own fabric offers nothing sideways — a fixed-in-place fixture (the floor) is not operated", async () => {
    const floor = makeStuff(() => new Floor());
    expect(room.addFixture(floor, "floor")).toBe(true);
    const { species } = handsSpecies();
    const me = makeStuff(() => new Person());
    me.setSpecies(species);
    await ContainmentApi.move(me, room);
    const fromFloor = me
      .getAffordances()
      .filter((a) => a.source === (floor as unknown as Stuff))
      .flatMap((a) => a.command.verbs);
    expect(fromFloor).toEqual([]);
  });
});

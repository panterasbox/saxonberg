/**
 * The conduction-graph walk. A live source imposes a potential;
 * the walk over the conductive-contact graph (co-immersion in a shared
 * conductive pool, with the room's Floor as ground) computes the current
 * through each bridged body. Grounding, insulation, and bird-on-a-wire are
 * emergent, not scripted. No combat / world clock needed — fixtures only.
 */

import "../../../../../test-bootstrap";
import { CarryingMixin } from '../../../../lib/slot/Carrying';
import { carry } from '../../../../lib/slot/__tests__/carrying-fixture';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ElectricityApi } from '../../../../api/electricity';
import { EnergizedMixin } from '../../../../lib/electricity/Energized';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { SlottableMixin } from '../../../../lib/slot/Slottable';
import { NamedMixin } from '../../../../lib/description/Named';
import { Idea } from '../../../../lib/stuff/Idea';
import Place from '../../../../lib/stuff/Place';
import Floor from '../../../thing/Floor';
import Garment from '../../../thing/equipment/Garment';
import { Construction } from '../../../../lib/material/Construction';
import { Creature } from '../../../../lib/creature/Creature';
import Species from '../../../../lib/species/Species';
import BodyPlan from '../../species/BodyPlan';
import Material from '../../../../lib/material/Material';
import { StuffApi } from '../../../../api/stuff';
import { ContainmentApi } from '../../../../api/containment';
import { Quantity } from '../../../../lib/quantity';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import type { Trauma } from '../../Condition';
import { standMaterials, TEST_TISSUES } from '../../../../lib/material/__tests__/materials';
import { setFlatParts } from '../../../../lib/species/__tests__/flat-body';

/** A body that carries (size and carrying W8: the capability is the carrier classes'). */
class CarrierBody extends CarryingMixin(Creature) {}

// Slottable: a hand holds it (size and carrying W7 — nothing loose on a body).
class TestWire extends EnergizedMixin(SlottableMixin(ContainableMixin(NamedMixin(Idea)))) {
  static _mixinName = 'TestWire';
}

let seq = 0;

function mkConductor(name: string, conductivity: number): Material {
  const m = makeStuff(() => new Material());
  m.setName(name);
  m.setElectricalConductivity(Quantity.of(conductivity, 'S/m'));
  stampTemplatePathForTest(m, `/nature/idea/material/test/${name}-${seq++}`);
  return m;
}

const saltWater = () => mkConductor('salt-water', 5);
const rubber = () => mkConductor('rubber', 1.0e-13);
const steel = () => mkConductor('steel', 6.0e6);

function makeRoom(): Place {
  return makeStuff(() => new Place());
}

/** Attach a Floor with a conductive (or dry) surface pool to the room. */
function floodFloor(room: Place, pool: Material | null, liters: number): Floor {
  const floor = makeStuff(() => {
    const f = new Floor();
    f.surfaceBulk = true;
    return f;
  });
  (room as unknown as { addFixture(f: unknown): boolean }).addFixture(floor);
  if (pool) {
    floor.setBulkMaterial('surface', pool);
    floor.setBulkAmount('surface', Quantity.of(liters, 'L'));
  }
  return floor;
}

/** A dry room whose Floor's own material conducts (a metal floor) — grounds
 * and bridges without wetting anyone. */
function metalFloor(room: Place, material: Material): Floor {
  const floor = makeStuff(() => {
    const f = new Floor();
    f.surfaceBulk = true;
    return f;
  });
  floor.setMaterial(material);
  (room as unknown as { addFixture(f: unknown): boolean }).addFixture(floor);
  return floor;
}

/** Wear a Constructed armor layer of `material` + `form` on the torso. */
function wearTorso(c: Creature, material: Material, form: string): Garment {
  const plan = makeBodyPlanTorso(c);
  const a = makeStuff(() => new Garment());
  a.setMaterial(material);
  a.setConstruction(Construction.of(form));
  a.setSlotClaim(plan, ['torso']);
  (c as unknown as { occupy(x: unknown, s: string): void }).occupy(a, 'torso');
  return a;
}

function makeBodyPlanTorso(c: Creature): string {
  return c.getSpecies()!.getBodyPlan()!.getTemplatePath()!;
}

function makeWire(room: Place, volts: number): TestWire {
  const w = makeStuff(() => {
    const wire = new TestWire();
    wire.setName('live wire');
    wire.setVoltage(Quantity.of(volts, 'V'));
    return wire;
  });
  ContainmentApi.move(w as never, room as never);
  return w;
}

function makeBody(room: Place | null): Creature {
  const id = seq++;
  const plan = makeStuff(() => new BodyPlan());
  plan.setName('test-biped');
  plan.setSlots([
    {
      name: 'feet',
      accepts: 'WearableMixin',
      covers: ['body.leg.left.foot', 'body.leg.right.foot'],
    },
    { name: 'torso', accepts: 'WearableMixin', covers: ['body.torso'] },
    // Two hands (size and carrying W7: a carried thing is held, not loose).
    { name: 'hand:left', accepts: 'WieldableMixin', bodyPart: 'body.hand.left' },
    { name: 'hand:right', accepts: 'WieldableMixin', bodyPart: 'body.hand.right' },
  ]);
  setFlatParts(plan, [
    { key: 'body.torso', parent: null, tissues: [] },
    { key: 'body.hand.left', parent: 'body.torso', tissues: [], serves: ['manipulation'] },
    { key: 'body.hand.right', parent: 'body.torso', tissues: [], serves: ['manipulation'] },

    { key: 'body.leg.left', parent: 'body.torso', tissues: [] },
    {
      key: 'body.leg.left.foot',
      parent: 'body.leg.left',
      tissues: [{ tissuePath: '/nature/idea/material/tissue/flesh', share: 0.5 }],
    },
    { key: 'body.leg.right', parent: 'body.torso', tissues: [] },
    {
      key: 'body.leg.right.foot',
      parent: 'body.leg.right',
      tissues: [{ tissuePath: '/nature/idea/material/tissue/flesh', share: 0.5 }],
    },
  ]);
  stampTemplatePathForTest(plan, `/nature/idea/species/BodyPlan/test-elec-${id}`);

  const species = makeStuff(() => new Species());
  species.setBodyPlan(plan);
  stampTemplatePathForTest(species, `/nature/idea/species/test/elec-${id}`);

  const c = makeStuff(() => new CarrierBody());
  c.setSpecies(species);
  if (room) ContainmentApi.move(c as never, room as never);
  return c;
}

function bootBody(room: Place, material: Material): Creature {
  const c = makeBody(room);
  const boots = makeStuff(() => new Garment());
  boots.setMaterial(material);
  boots.setSlotClaim(c.getSpecies()!.getBodyPlan()!.getTemplatePath()!, [
    'feet',
  ]);
  (c as unknown as { occupy(x: unknown, s: string): void }).occupy(boots, 'feet');
  return c;
}

function traumaOf(c: Creature): Trauma | undefined {
  return c.getConditions().find((x) => x.kind === 'trauma') as
    | Trauma
    | undefined;
}

describe('ElectricityLogic — the conduction walk', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    standMaterials(TEST_TISSUES); // body-plan tissues (load-on-use W8)
  });
  afterEach(() => StuffApi.clearAll());

  it('two bodies co-immersed in a live pool BOTH take current (faction-blind)', () => {
    const room = makeRoom();
    floodFloor(room, saltWater(), 20);
    const wire = makeWire(room, 120);
    const a = makeBody(room);
    const b = makeBody(room);

    expect(wire.currentThrough(a).rawValue()).toBeGreaterThan(0);
    expect(wire.currentThrough(b).rawValue()).toBeGreaterThan(0);

    const outcomes = wire.conduct();
    expect(outcomes.length).toBe(2); // everyone bridged, allies included
    expect(traumaOf(a)).toBeDefined();
    expect(traumaOf(b)).toBeDefined();
  });

  it('rubber boots break the ground path → zero current (insulation counterplay)', () => {
    const room = makeRoom();
    floodFloor(room, saltWater(), 20);
    const wire = makeWire(room, 120);
    const shod = bootBody(room, rubber());

    expect(wire.currentThrough(shod).rawValue()).toBe(0);
    expect(ElectricityApi.pathToGround(shod)).toBe(false);
    const outcomes = wire.conduct();
    expect(outcomes.length).toBe(0);
    expect(traumaOf(shod)).toBeUndefined();
  });

  it('a barefoot body in the pool IS grounded (the counterplay baseline)', () => {
    const room = makeRoom();
    floodFloor(room, saltWater(), 20);
    makeWire(room, 120);
    const bare = makeBody(room);
    expect(ElectricityApi.pathToGround(bare)).toBe(true);
  });

  it('bird-on-a-wire: touching only the live node with no ground path → zero', () => {
    // A dry room (no pool, non-conductive floor). The body holds the live
    // wire (direct contact) but has no path to ground → no current.
    const room = makeRoom();
    floodFloor(room, null, 0); // dry floor, no conductive pool
    const body = makeBody(room);
    const wire = makeWire(room, 120);
    carry(body, wire); // wire in hand

    expect(ElectricityApi.pathToGround(body)).toBe(false);
    expect(wire.currentThrough(body).rawValue()).toBe(0);
  });

  it('a dead / zero-volt source conducts nothing', () => {
    const room = makeRoom();
    floodFloor(room, saltWater(), 20);
    const wire = makeWire(room, 0);
    const body = makeBody(room);
    expect(wire.currentThrough(body).rawValue()).toBe(0);
    expect(wire.conduct().length).toBe(0);
  });

  it('groundNodeFor resolves the room Floor', () => {
    const room = makeRoom();
    const floor = floodFloor(room, saltWater(), 20);
    const wire = makeWire(room, 120);
    expect(ElectricityApi.groundNodeFor(wire)).toBe(floor);
  });
});

describe('ElectricityLogic — the armor inversion + wet-skin', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it('on CONTACT, plate armor takes MORE current than bare; rubber takes LESS (inversion)', () => {
    // ⭐ The armor is IN the path when the electrodes are on it — a baton
    // laid on a breastplate. (Rubber build: a pool's path runs through the
    // FEET, so this lesson lives on the contact path, where it is true.)
    const room = makeRoom();
    const baton = makeWire(room, 120);

    const bare = makeBody(room);
    const plated = makeBody(room);
    wearTorso(plated, steel(), 'plate');
    const rubberClad = makeBody(room);
    wearTorso(rubberClad, rubber(), 'plate');

    const through = (c: Creature): number =>
      baton.shockContact(c)[0]?.currentThrough.rawValue() ?? 0;
    const iBare = through(bare);
    const iPlate = through(plated);
    const iRubber = through(rubberClad);

    expect(iPlate).toBeGreaterThan(iBare); // metal conducts → betrays armor
    expect(iRubber).toBeLessThan(iBare); // rubber adds series R → protects
  });

  it('⭐ in a POOL the feet decide: a dry torso layer is not between the body and the water', () => {
    // Found by the rubber drive: every newcomer wears a dry student shirt,
    // and a whole-stack path insulated a wader in soaked leather boots
    // down to 0.4 µA. The current enters and leaves at the feet.
    const room = makeRoom();
    floodFloor(room, saltWater(), 20);
    const wire = makeWire(room, 120);
    const bare = makeBody(room);
    const shirted = makeBody(room);
    wearTorso(shirted, rubber(), 'plate'); // even an insulator, on the torso
    expect(wire.currentThrough(shirted).rawValue()).toBeCloseTo(
      wire.currentThrough(bare).rawValue(),
      9,
    );
  });

  it('rubber-soled boots still break the ground path even under plate', () => {
    const room = makeRoom();
    floodFloor(room, saltWater(), 20);
    const wire = makeWire(room, 120);
    const shod = bootBody(room, rubber());
    wearTorso(shod, steel(), 'plate');
    // Insulation at the feet dominates the conductive plate — no ground, no
    // current.
    expect(wire.currentThrough(shod).rawValue()).toBe(0);
  });

  it('a wet body takes markedly more current than a dry (grounded) one', () => {
    // Wet: co-immersed in a salt pool (skin ~1 kΩ). Dry: standing on a
    // conductive metal floor that grounds + bridges but does not wet.
    const wetRoom = makeRoom();
    floodFloor(wetRoom, saltWater(), 20);
    const wetWire = makeWire(wetRoom, 120);
    const wetBody = makeBody(wetRoom);

    const dryRoom = makeRoom();
    metalFloor(dryRoom, steel());
    const dryWire = makeWire(dryRoom, 120);
    const dryBody = makeBody(dryRoom);

    const iWet = wetWire.currentThrough(wetBody).rawValue();
    const iDry = dryWire.currentThrough(dryBody).rawValue();
    expect(iWet).toBeGreaterThan(0);
    expect(iDry).toBeGreaterThan(0);
    expect(iWet).toBeGreaterThan(iDry); // wet skin ~100× lower resistance
  });

  it('a body wet via the stored gauge (as rain leaves it) shocks harder', () => {
    // Both stand on a conductive metal floor (grounds + bridges, NO pool),
    // so the ONLY difference is the stored wetness gauge — proving the
    // Wave-2 gauge (not the retired procgen `isRainWet` read) drives the
    // shock. Rain would leave a body wet exactly this way.
    const mat = steel();

    const wetRoom = makeRoom();
    metalFloor(wetRoom, mat);
    const wetWire = makeWire(wetRoom, 120);
    const wetBody = makeBody(wetRoom);
    (wetBody as unknown as { wet(n: number): void }).wet(1); // soaked gauge

    const dryRoom = makeRoom();
    metalFloor(dryRoom, mat);
    const dryWire = makeWire(dryRoom, 120);
    const dryBody = makeBody(dryRoom); // gauge dry

    const iWet = wetWire.currentThrough(wetBody).rawValue();
    const iDry = dryWire.currentThrough(dryBody).rawValue();
    expect(iWet).toBeGreaterThan(iDry);
  });
});

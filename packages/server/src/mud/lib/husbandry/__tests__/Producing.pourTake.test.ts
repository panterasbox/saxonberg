/**
 * ⭐⭐ The milker's HAND is on what they drew (dairy D11): who drew it, by
 * the identity path the harm ledger keys on, and — when the hands have
 * gone unwashed — what came off them, into the milk and onto a pail that
 * can carry a surface load.
 */
import '../../../../test-bootstrap';
import { ContainmentApi } from '../../../api/containment';
import Location from '../../place/Location';
import Floor from '../../../platform/thing/Floor';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ProducingMixin } from '../Producing';
import { Creature } from '../../../lib/creature/Creature';
import Species from '../../../platform/idea/species/Species';
import type { TapSpec } from '../../../platform/idea/species/Species';
import Material from '../../material/Material';
import Good from '../../stuff/Good';
import { BulkableMixin } from '../../bulk/Bulkable';
import { ThermalMixin } from '../../thermal/Thermal';
import { ContaminableMixin, Contamination } from '../../material/Contaminable';
import UnboundedReceptacle from '../../../platform/thing/UnboundedReceptacle';
import CraftVessel from '../../../platform/thing/CraftVessel';
import { StuffApi } from '../../../api/stuff';
import { BulkableApi } from '../../../api/bulk';
import { MaterialApi } from '../../../api/material';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../../lib/quantity';
import { makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import { rememberShippedDirt } from '../../cleanliness/__tests__/soil-fixtures';
import { setFlatTaps } from '../../species/__tests__/flat-body';
import { standShippedConditions } from '../../vitals/__tests__/conditions';

const DAY = 86_400;
const SPECIES_PATH = '/stuff/idea/species/_test/pour-cow';
const MILK = '/stuff/idea/material/_test/pour-milk';

const TAPS: TapSpec[] = [
  {
    key: 'milk',
    yieldRow: MILK,
    perGameDay: 20,
    behaviour: 'expire',
    windowDays: 1,
    yieldShape: 'volume',
  },
];

class Cow extends ProducingMixin(Creature) {}
class PlainPail extends ThermalMixin(BulkableMixin(Good)) {
  static _mixinName = 'PourTakePlainPail';
}
class FoodPail extends ContaminableMixin(ThermalMixin(BulkableMixin(Good))) {
  static _mixinName = 'PourTakeFoodPail';
}

function pail<T extends PlainPail | FoodPail>(make: () => T): T {
  const v = makeStuff(make);
  (v as unknown as { interiorBulk: boolean }).interiorBulk = true;
  v.setInteriorCapacity(Quantity.of(20, 'L'));
  (v as unknown as { closure: string }).closure = 'liquidTight';
  return v;
}

describe('the hand on the milk', () => {
  let clock: ReturnType<typeof vi.spyOn>;
  let base: number;
  const advance = (s: number): void => {
    clock.mockReturnValue(Quantity.of(base + s, 's'));
  };

  const cow = (): Cow => {
    const c = makeStuff(() => {
      const x = new Cow();
      x.setLifecycleState('alive');
      x._speciesPath = SPECIES_PATH;
      return x;
    });
    const current = c.getReserve('flesh')!.current.rawValue();
    c.adjustReserve('flesh', Quantity.of(55 - current, '%'));
    c.reconcileProduction();
    return c;
  };
  let seq = 0;
  // ⚠ At a path, so the milker HAS an identity (`getIdentityPath` falls
  // back to the template path; a bare test Creature has neither).
  const milker = (): Creature =>
    makeStuffAtPath(() => new Creature(), `/platform/agent/Avatar/_milker-${++seq}`) as Creature;

  beforeEach(async () => {
  rememberShippedDirt();
    // ⭐ A cow in a byre is a body on the sleep clock (organism-sleep): its
    // first read places it on its rhythm, which reads the dormancy row the
    // boot stands with ConditionApi's needs.
    await standShippedConditions();
    installV1QuantityMarshallers();
    makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
    makeStuffAtPath(() => {
      const s = new Species();
      setFlatTaps(s, TAPS);
      return s;
    }, SPECIES_PATH);
    makeStuffAtPath(() => {
      const m = new Material();
      m.setName('milk');
      m.setDensity(Quantity.of(1030, 'kg/m³'));
      return m;
    }, MILK);
    base = WorldClockApi.getNow().rawValue();
    clock = vi.spyOn(WorldClockApi, 'getNow');
    clock.mockReturnValue(Quantity.of(base, 's'));
    vi.spyOn(StuffApi, 'clone').mockImplementation(
      async () =>
        makeStuff(() => {
          const r = new UnboundedReceptacle();
          (r as unknown as { interiorBulk: boolean }).interiorBulk = true;
          return r;
        }) as never,
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  // ⚠⚠ (soak repair 2026-11-16) The take LOADS its yield material: a cold
  // `peek` missed every milk row nothing else had loaded, and every cow
  // answered "There is nothing to draw." while `look` read her heavy.
  it('a cold milk row is loaded by the take, not missed by it', async () => {
    const c = cow();
    const who = milker();
    advance(0.5 * DAY);
    const p = pail(() => new PlainPail());
    const materials = MaterialApi.materials();
    const live = materials.peek(MILK)!;
    // Cold: nothing has loaded the row until the act's door does.
    let loaded = false;
    const peek = materials.peek.bind(materials);
    vi.spyOn(materials, 'peek').mockImplementation((path) => (path === MILK && !loaded ? null : peek(path)));
    const ensure = vi.spyOn(materials, 'ensure').mockImplementation(async () => {
      loaded = true;
      return live;
    });
    const plan = await c.planTap(who, 'milk', null, p, null);
    expect(plan.ok, JSON.stringify(plan)).toBe(true);
    await c.completeTap(who, 'milk', p);
    expect(ensure).toHaveBeenCalledWith(MILK);
    expect(p.getBulkAmount('interior').rawValue()).toBeGreaterThan(0);
  });

  it('the slot names the milker by identity path', async () => {
    const c = cow();
    const who = milker();
    advance(0.5 * DAY);
    const p = pail(() => new PlainPail());
    await c.completeTap(who, 'milk', p);
    expect(p.getBulkAmount('interior').rawValue()).toBeGreaterThan(0);
    expect(p.getBulkPayload('interior')?.maker).toBe(who.getIdentityPath());
  });

  it('clean hands put nothing in the milk', async () => {
    const c = cow();
    const who = milker();
    advance(0.5 * DAY);
    who.washHands();
    const p = pail(() => new FoodPail());
    await c.completeTap(who, 'milk', p);
    const slot = BulkableApi.slotFor(p, undefined)!;
    expect(new Contamination(slot).loads()['e-coli'] ?? 0).toBe(0);
    expect(p.getPathogenLoad('e-coli')).toBe(0);
  });

  it('dirty hands put e-coli in the milk and on a food pail, scaled by the dirt', async () => {
    const c = cow();
    const who = milker();
    // ⭐ Dirt is put there by an act, never by the clock (cleanliness D4).
    who.soilHands('/platform/dirt/manure', 0.8);
    advance(0.5 * DAY); // a let-down to draw
    const p = pail(() => new FoodPail());
    // ⚠ Spied rather than read back: with no pathogen roster standing in a
    // unit test, the pail's own reconcile has no organism to grow. That the
    // surface IS dirtied is the seam; what it does next is Contaminable's.
    const onPail = vi.spyOn(p, 'contaminate');
    await c.completeTap(who, 'milk', p);
    const slot = BulkableApi.slotFor(p, undefined)!;
    expect(new Contamination(slot).loads()['e-coli'] ?? 0).toBeGreaterThan(0);
    expect(onPail).toHaveBeenCalledWith('e-coli', expect.any(Number));
    const severity = onPail.mock.calls[0]![1] as number;
    expect(severity).toBeGreaterThan(0);
    expect(severity).toBeLessThanOrEqual(0.3);
  });

  it('a plain vessel carries no surface load — only the milk is dirtied', async () => {
    const c = cow();
    const who = milker();
    who.soilHands('/platform/dirt/manure', 0.8);
    advance(0.5 * DAY); // a let-down to draw
    const p = pail(() => new PlainPail());
    await c.completeTap(who, 'milk', p);
    const slot = BulkableApi.slotFor(p, undefined)!;
    expect(new Contamination(slot).loads()['e-coli'] ?? 0).toBeGreaterThan(0);
  });

  it('⭐ a CraftVessel pail (the shipped pail since the dairy build) takes the milk', async () => {
    const c = cow();
    const who = milker();
    advance(0.5 * DAY);
    const p = makeStuff(() => {
      const v = new CraftVessel();
      (v as unknown as { interiorBulk: boolean }).interiorBulk = true;
      v.setInteriorCapacity(Quantity.of(10, 'L'));
      return v;
    });
    const r = await c.completeTap(who, 'milk', p);
    expect(r.ok && r.facts.kind === 'drawn' ? r.facts.kept : 0).toBeGreaterThan(0);
    expect(p.getBulkAmount('interior').rawValue()).toBeGreaterThan(0);
  });

  it('⭐ (cleanliness D6) the take soils the taker by the byre — AFTER the milk is drawn', async () => {
    const c = cow();
    const byre = makeStuff(() => new Location());
    ContainmentApi.move(c as never, byre as never);
    const floor = makeStuff(() => new Floor());
    vi.spyOn(byre, 'getFloor').mockReturnValue(floor as never);
    floor.soil('/platform/dirt/manure', 1); // a fouled byre
    const who = milker();
    advance(0.5 * DAY);
    const p = pail(() => new FoodPail());
    await c.completeTap(who, 'milk', p);
    // The first milk with clean hands is clean…
    const slot = BulkableApi.slotFor(p, undefined)!;
    expect(new Contamination(slot).loads()['e-coli'] ?? 0).toBe(0);
    // …and the hands are dung-spattered now, from the floor she stood in.
    expect(who.soilKinds('body.arm.left.hand').concat(who.soilKinds())).toContain('/platform/dirt/manure');
  });

  it('⭐ a cow from a clean byre leaves the hands clean (only the pail splashes)', async () => {
    const c = cow();
    const who = milker();
    advance(0.5 * DAY);
    const p = pail(() => new FoodPail());
    await c.completeTap(who, 'milk', p);
    const hands = who.handSites().flatMap((h) => who.soilKinds(h));
    expect(hands).not.toContain('/platform/dirt/manure');
  });
});

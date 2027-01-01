/**
 * `TestHarnessApi.stageDying` / `setSoilMoisture` (one-clock W7) — the
 * staging tools the one-clock drive stands on.
 *
 * ⭐ What is pinned: each crisis is staged at its DRIVER's own lethal
 * threshold and the window is opened BY THAT DRIVER on the read — the cause
 * on the dying record is the driver's own word (`dehydration` for thirst),
 * and nothing calls `beginDying` by hand. A real `Creature` with a small
 * body plan, in a room (a body that is nowhere integrates nothing), on a
 * clock this file drives in game seconds.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Creature } from '../../../../lib/creature/Creature';
import Species from '../../../../lib/species/Species';
import BodyPlan from '../../species/BodyPlan';
import Good from '../../../../lib/stuff/Good';
import { ContainerMixin } from '../../../../lib/spatial/Container';
import { ContainmentApi } from '../../../../api/containment';
import { StuffApi } from '../../../../api/stuff';
import { MixinApi } from '../../../../api/mixin';
import { TestHarnessApi } from '../../../../api/test-harness';
import { WorldClockApi } from '../../../../api/worldclock';
import '../../registry/WorldClockRegistry';
import { HARM_DEFAULTS, type Trauma } from '../../Condition';
import { Quantity } from '../../../../lib/quantity';
import { makeStuff, stampTemplatePathForTest } from '../../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { installCorpseMintStub } from '../../../../lib/mortality/__tests__/corpse-mint-test-helpers';
import { standShippedConditions } from '../../../../lib/vitals/__tests__/conditions';
import { standMaterials, TEST_TISSUES } from '../../../../lib/material/__tests__/materials';
import { setFlatParts } from '../../../../lib/species/__tests__/flat-body';
import type { Stuff } from '../../../../lib/stuff/Stuff';

const RoomBase = ContainerMixin(Good);
class Room extends RoomBase {}

let clockS = 0;
/** Each body's kind has its own path: a kind is a singleton by path. */
let kinds = 0;

/** A body with a torso, a left arm and a heart, standing in a room. */
function body(): Creature {
  const plan = makeStuff(() => new BodyPlan());
  plan.setName('test-biped');
  setFlatParts(plan, [
    { key: 'body.torso', parent: null, tissues: [{ tissuePath: '/nature/idea/material/tissue/bone', share: 0.2 }] },
    {
      key: 'body.arm.left',
      parent: 'body.torso',
      severable: true,
      tissues: [{ tissuePath: '/nature/idea/material/tissue/muscle', share: 0.07 }],
    },
    {
      key: 'body.torso.heart',
      parent: 'body.torso',
      governs: ['heartRate'],
      tissues: [{ tissuePath: '/nature/idea/material/tissue/muscle', share: 0.007 }],
    },
  ]);
  kinds += 1;
  stampTemplatePathForTest(plan, `/nature/idea/species/BodyPlan/test-biped-${kinds}`);
  const species = makeStuff(() => new Species());
  species.setBodyPlan(plan);
  stampTemplatePathForTest(species, `/nature/idea/species/test/dying-${kinds}`);
  const c = makeStuff(() => new Creature());
  c.setSpecies(species);
  c.setLifecycleState('alive');
  ContainmentApi.move(c, makeStuff(() => new Room()));
  vi.spyOn(StuffApi, 'findById').mockImplementation((id: string) => (id === c.stuffId ? c : undefined) as never);
  return c;
}

describe('testharness body-dying — the driver opens the window', () => {
  beforeEach(async () => {
    await standShippedConditions();
    installV1QuantityMarshallers();
    installCorpseMintStub();
    standMaterials(TEST_TISSUES);
    WorldClockApi._resetForTesting();
    clockS = 10_000;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  it('exsanguination: a bleeding cut on an outside part, blood at the floor', async () => {
    const c = body();
    expect(c.isDying()).toBe(false);
    const r = await TestHarnessApi.stageDying(`#${c.stuffId}`, 'exsanguination');
    expect(r).toMatchObject({ dying: true, cause: 'exsanguination', asked: 'exsanguination' });
    expect(Number.isInteger(r.remainingS)).toBe(true);
    expect(r.remainingS).toBeGreaterThan(0);
    expect(r.remainingS).toBeLessThanOrEqual(HARM_DEFAULTS.EXSANGUINATION_DYING_WINDOW_SEC);
    const wounds = c.getConditions().filter((x): x is Trauma => x.kind === 'trauma');
    expect(wounds.some((t) => t.site === 'body.arm.left' && t.bleeding === true)).toBe(true);
  });

  it('electrocution: a shock on the body, the heart at its floor', async () => {
    const c = body();
    const r = await TestHarnessApi.stageDying(`#${c.stuffId}`, 'electrocution');
    expect(r).toMatchObject({ dying: true, cause: 'electrocution' });
  });

  it('hypothermia: the core under its floor, the cold dwell spent — one regulation step opens it', async () => {
    const c = body();
    c.getConsciousness(); // seed the body's clocks, as a body in play has
    clockS += 120;
    const r = await TestHarnessApi.stageDying(`#${c.stuffId}`, 'hypothermia');
    expect(r).toMatchObject({ dying: true, cause: 'hypothermia' });
  });

  it('thirst: no water, the dwell spent — the cause is the cascade\'s own word', async () => {
    const c = body();
    c.getConsciousness();
    clockS += 120;
    const r = await TestHarnessApi.stageDying(`#${c.stuffId}`, 'thirst');
    expect(r).toMatchObject({ dying: true, cause: 'dehydration', asked: 'thirst' });
    expect(c.getReserve('hydration')?.current.rawValue()).toBe(0);
  });

  it('asphyxiation: the blood at the anoxia floor, the dwell spent — the breath\'s own cascade opens it', async () => {
    const c = body();
    const r = await TestHarnessApi.stageDying(`#${c.stuffId}`, 'asphyxiation');
    expect(r).toMatchObject({ dying: true, cause: 'asphyxiation', asked: 'asphyxiation' });
  });

  it('⛔ a crisis that is not one is refused', async () => {
    const c = body();
    await expect(TestHarnessApi.stageDying(`#${c.stuffId}`, 'boredom')).rejects.toThrow(/is not a crisis/);
    expect(c.isDying()).toBe(false);
  });
});

describe('testharness soil-moisture', () => {
  afterEach(() => vi.restoreAllMocks());

  /** A pot's soil surface, faked: a moisture reserve of 0.35 L. */
  function pot(): { pot: Stuff; reconcile: ReturnType<typeof vi.fn> } {
    let current = 0.35;
    const reconcile = vi.fn();
    const p = {
      isDestroyed: () => false,
      getPresentation: () => 'a small clay pot',
      reconcileSoil: reconcile,
      getReserve: (key: string) =>
        key === 'moisture' ? { capacity: Quantity.of(0.35, 'L'), current: Quantity.of(current, 'L') } : null,
      adjustReserve: (_key: string, q: Quantity<'L'>) => {
        current += q.rawValue();
      },
      soilMoistureFraction: () => current / 0.35,
    } as unknown as Stuff;
    vi.spyOn(StuffApi, 'findById').mockReturnValue(p as never);
    vi.spyOn(MixinApi, 'isSoil').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isReserved').mockReturnValue(true);
    return { pot: p, reconcile };
  }

  it('brings the soil current, then sets the fraction', async () => {
    const { reconcile } = pot();
    const r = await TestHarnessApi.setSoilMoisture('#p1', 0.25);
    expect(reconcile).toHaveBeenCalledOnce();
    expect(r.pot).toBe('a small clay pot');
    expect(r.fraction).toBeCloseTo(0.25, 6);
    expect(r.pct).toBe(25);
    expect((await TestHarnessApi.setSoilMoisture('#p1', 0)).fraction).toBeCloseTo(0, 6);
  });

  it('refuses a fraction outside 0–1', async () => {
    pot();
    await expect(TestHarnessApi.setSoilMoisture('#p1', 1.5)).rejects.toThrow(/from 0 to 1/);
    await expect(TestHarnessApi.setSoilMoisture('#p1', Number.NaN)).rejects.toThrow(/from 0 to 1/);
  });
});

describe('testharness vanish — an animal a drive cloned may be taken out; a person may not (#348)', () => {
  beforeEach(async () => {
    await standShippedConditions();
    installV1QuantityMarshallers();
    standMaterials(TEST_TISSUES);
  });
  afterEach(() => vi.restoreAllMocks());

  it('a creature that is not a person is removed', async () => {
    const c = body();
    expect(c.isPerson()).toBe(false);
    const destruct = vi.spyOn(StuffApi, 'destruct').mockResolvedValue(undefined as never);
    await expect(TestHarnessApi.removeThing(`#${c.stuffId}`)).resolves.toMatchObject({ removed: expect.any(String) });
    expect(destruct).toHaveBeenCalledWith(c);
  });

  it('a person is refused, and told the verb that ends a body', async () => {
    const c = body();
    vi.spyOn(c, 'isPerson').mockReturnValue(true);
    await expect(TestHarnessApi.removeThing(`#${c.stuffId}`)).rejects.toThrow(/body-kill/);
  });
});

/**
 * ⭐ First aid (one-clock W4, D2) — one quick act stops a crisis.
 *
 * What is pinned, per cause: the body names the act its crisis wants
 * (`firstAidFor`), the act holds (`giveFirstAid` → out of the window), and
 * the NEXT reconcile does not re-open the window — the two re-entry rules
 * (the bleed floor needs a loss still going on — a bleed or a burn's weep, D13;
 * a hand's pressure holds 30 game minutes, D12; the electrocution floor reads the
 * shocks left after the pass). Then the ways it does NOT hold: an interior
 * bleed, a live circuit. Then `treat`'s plan: ungraded hand acts (an
 * untrained treater saves), pressure on a bleed that is not killing yet
 * (G1 a), the shipped refusal for a wound that is not bleeding, `warm` on a
 * body dying of cold, and drinking that stops a thirst clock with no verb.
 *
 * Every crisis is staged through its own driver (`TestHarnessApi.stageDying`),
 * never a bare `beginDying` — first aid answers the driver.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Creature } from '../../creature/Creature';
import { AdvancementMixin } from '../../advancement/Advancement';
import Species from '../../../platform/idea/species/Species';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import Good from '../../stuff/Good';
import { ContainerMixin } from '../../spatial/Container';
import { ContainmentApi } from '../../../api/containment';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { TestHarnessApi } from '../../../api/test-harness';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import type { Trauma, SustainedShock } from '../../../platform/idea/Condition';
import type { TreatmentAnswer, TreatmentDone } from '../Vitals';
import { Quantity } from '../../quantity';
import { asSystem, makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { installCorpseMintStub } from '../../mortality/__tests__/corpse-mint-test-helpers';
import { standShippedConditions } from './conditions';
import { standMaterials, TEST_TISSUES } from '../../material/__tests__/materials';
import { setFlatParts } from '../../species/__tests__/flat-body';
import { rememberDisciplines } from '../../advancement/__tests__/discipline-fixtures';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { BulkableApi } from '../../../api/bulk';
import { BulkableMixin } from '../../bulk/Bulkable';
import LiquidFood from '../../../platform/idea/material/LiquidFood';
import type Material from '../../material/Material';
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { BiomeApi } from '../../../api/biome';
import { HARM_DEFAULTS } from '../../../platform/idea/Condition';

const RoomBase = ContainerMixin(Good);
class Flask extends BulkableMixin(Good) {
  static _mixinName = 'TestFirstAidFlask';
}
const WATER = '/stuff/idea/material/_test/first-aid-water';

/** A flask holding half a litre of water. */
function flask(): Flask {
  const water =
    StuffApi.findByTemplatePath<Material>(WATER) ??
    (makeStuffAtPath(() => {
      const m = new LiquidFood();
      m.setName('water');
      m.setDensity(Quantity.of(1000, 'kg/m³'));
      return m;
    }, WATER) as unknown as Material);
  const f = makeStuff(() => new Flask());
  (f as unknown as { interiorBulk: boolean }).interiorBulk = true;
  f.setInteriorCapacity(Quantity.of(1, 'L'));
  const slot = BulkableApi.slotFor(f, undefined)!;
  slot.setMaterial(water);
  slot.setAmount(Quantity.of(0.5, 'L'));
  return f;
}
class Room extends RoomBase {}
/** A body that can earn a deed (the treater's transcript). */
class Person extends AdvancementMixin(Creature) {}

let clockS = 0;
let kinds = 0;
const seen = new Map<string, Creature>();

/** A body with a torso, a left arm and a heart, standing in a room. */
function body(room?: Room): Person {
  const plan = makeStuff(() => new BodyPlan());
  plan.setName('test-biped');
  setFlatParts(plan, [
    { key: 'body.torso', parent: null, tissues: [{ tissuePath: '/stuff/idea/material/tissue/bone', share: 0.2 }] },
    {
      key: 'body.arm.left',
      parent: 'body.torso',
      severable: true,
      tissues: [{ tissuePath: '/stuff/idea/material/tissue/muscle', share: 0.07 }],
    },
    {
      key: 'body.torso.heart',
      parent: 'body.torso',
      governs: ['heartRate'],
      tissues: [{ tissuePath: '/stuff/idea/material/tissue/muscle', share: 0.007 }],
    },
  ]);
  kinds += 1;
  stampTemplatePathForTest(plan, `/stuff/idea/species/BodyPlan/first-aid-${kinds}`);
  const species = makeStuff(() => new Species());
  species.setBodyPlan(plan);
  stampTemplatePathForTest(species, `/stuff/idea/species/test/first-aid-${kinds}`);
  const c = makeStuff(() => new Person());
  stampTemplatePathForTest(c, `/platform/agent/Avatar/first-aid-${kinds}`);
  c.setSpecies(species);
  c.setLifecycleState('alive');
  ContainmentApi.move(c, room ?? makeStuff(() => new Room()));
  seen.set(c.stuffId, c);
  return c;
}

/** Let `gameS` pass and read the body (a reconcile). */
function tick(c: Creature, gameS: number): void {
  clockS += gameS;
  c.getVitalSign('bloodVolume');
}

async function stage(c: Creature, cause: string): Promise<void> {
  c.getConsciousness(); // seed the body's clocks, as a body in play has
  clockS += 120;
  const r = await TestHarnessApi.stageDying(`#${c.stuffId}`, cause);
  expect(r.dying, `${cause} staged`).toBe(true);
}

/** `treat` with bare hands, run now. */
async function treat(patient: Person, by: Person, offered: Good | null = null): Promise<TreatmentDone | TreatmentAnswer> {
  const plan = patient.treatmentPlanFor({ by, offered });
  if (!plan.ok) return plan;
  const out = await plan.onComplete();
  return out.ok ? out.facts : out;
}

describe('first aid — one quick act stops a crisis (one-clock W4)', () => {
  beforeEach(async () => {
    await standShippedConditions();
    await rememberDisciplines();
    installV1QuantityMarshallers();
    installCorpseMintStub();
    standMaterials(TEST_TISSUES);
    // A store the transcript writes to and reads back (the TreatController harness).
    const store = new Map<string, Record<string, unknown>>();
    let ids = 0;
    const pm = PersistenceManager.get();
    vi.spyOn(pm, 'isConnected').mockReturnValue(true);
    vi.spyOn(pm, 'find').mockImplementation(
      async (_c: string, query: Record<string, unknown>) =>
        [...store.values()].filter((d) => Object.entries(query).every(([k, v]) => d[k] === v)) as never,
    );
    vi.spyOn(pm, 'save').mockImplementation(async (_c: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${ids++}`;
      store.set(id, { ...doc, _id: id });
      return id;
    });
    spySaveMany(pm);
    WorldClockApi._resetForTesting();
    clockS = 10_000;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
    seen.clear();
    vi.spyOn(StuffApi, 'findById').mockImplementation((id: string) => seen.get(id) as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  it('each driver names the act for its own causes', () => {
    const c = body();
    expect(c.firstAidFor('exsanguination')).toBe('pressure');
    expect(c.firstAidFor('electrocution')).toBe('chest-compressions');
    expect(c.firstAidFor('asphyxiation')).toBe('rescue-breathing');
    expect(c.firstAidFor('strangulation')).toBe('rescue-breathing');
    expect(c.firstAidFor('hypothermia')).toBe('warmth');
    expect(c.firstAidFor('hyperthermia')).toBe('cooling');
    expect(c.firstAidFor('dehydration')).toBe('water');
    expect(c.firstAidFor('starvation')).toBe('food');
    expect(c.firstAidFor('decerebration')).toBeNull();
    expect(c.firstAidFor(null)).toBeNull();
  });

  it('⭐ a bleed: an UNTRAINED treater\'s bare hands save — and the floor does not re-open it (R1, R2)', async () => {
    const patient = body();
    const medic = body();
    expect(await medic.competenceBandFor('nursing')).toBe('untrained');
    await stage(patient, 'exsanguination');
    expect(await treat(patient, medic)).toEqual({ kind: 'first-aid', act: 'pressure', stoppedDying: true });
    const wound = patient.getConditions().find((x): x is Trauma => x.kind === 'trauma')!;
    // Stopped, not dressed: it still wants stitches.
    expect(wound.bleeding).toBe(false);
    expect(wound.dressed).not.toBe(true);
    tick(patient, 1);
    tick(patient, 600);
    expect(patient.isDying()).toBe(false);
    expect(patient.getLifecycleState()).toBe('alive');
    // The deed is credited, floored at partial.
    const rows = await asSystem(() => medic.transcriptEntries('nursing'));
    expect(rows.some((r) => r.kind === 'deed' && r.outcome !== 'failure')).toBe(true);
  });

  it('⛔ an interior bleed keeps draining — the body is still dying, and `treat` answers lost', async () => {
    const patient = body();
    const medic = body();
    await stage(patient, 'exsanguination');
    patient.afflict({ kind: 'trauma', type: 'rupture', site: 'body.torso', severity: 6, bleeding: true });
    expect(await treat(patient, medic)).toEqual({ kind: 'lost' });
    expect(patient.isDying()).toBe(true);
  });

  it('a heart a current stopped: compressions hold, and a relieved shock cannot re-open it', async () => {
    const patient = body();
    const medic = body();
    await stage(patient, 'electrocution');
    expect(await treat(patient, medic)).toEqual({ kind: 'first-aid', act: 'chest-compressions', stoppedDying: true });
    expect(patient.getConditions().some((x) => x.kind === 'shock')).toBe(false);
    tick(patient, 1);
    tick(patient, 600);
    expect(patient.isDying()).toBe(false);
    expect(patient.getVitalSign('heartRate').rawValue()).toBe(patient.getVitalBand('heartRate').baseline);
  });

  it('⛔ a LIVE circuit drives the heart down again and re-opens the window', async () => {
    const patient = body();
    await stage(patient, 'electrocution');
    const shock = patient.getConditions().find((x): x is SustainedShock => x.kind === 'shock')!;
    shock.source = '/test/live-rail';
    shock.current = 1;
    const rail = { currentThrough: () => Quantity.of(1, 'A') };
    vi.spyOn(StuffApi, 'findAllByTemplatePath').mockReturnValue([rail] as never);
    vi.spyOn(MixinApi, 'isEnergized').mockReturnValue(true);
    expect(patient.giveFirstAid('chest-compressions', patient)).toBe(true);
    expect(patient.getConditions().some((x) => x.kind === 'shock')).toBe(true);
    tick(patient, 1);
    tick(patient, 30);
    expect(patient.isDying()).toBe(true);
    expect(patient.getDyingCause()).toBe('electrocution');
  });

  it('the breath: rescue breathing holds, and the anoxia dwell starts over', async () => {
    const patient = body();
    const medic = body();
    await stage(patient, 'asphyxiation');
    expect(patient.getDyingCause()).toBe('asphyxiation');
    expect(await treat(patient, medic)).toEqual({ kind: 'first-aid', act: 'rescue-breathing', stoppedDying: true });
    expect(patient.getVitalSign('spo2').rawValue()).toBeGreaterThan(patient.getVitalBand('spo2').survivableMin);
    tick(patient, 1);
    tick(patient, 600);
    expect(patient.isDying()).toBe(false);
  });

  it('⭐ `warm` on a body dying of cold stops the clock', async () => {
    const patient = body();
    const medic = body();
    await stage(patient, 'hypothermia');
    const plan = patient.treatmentPlanFor({ by: medic, element: 'warmth' });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    const out = await plan.onComplete();
    expect(out).toEqual({ ok: true, facts: { element: 'warmth', stoppedDying: true } });
    tick(patient, 1);
    expect(patient.isDying()).toBe(false);
  });

  it('cold is not a hand act: bare-handed `treat` keeps the shipped graded path (C5)', async () => {
    const patient = body();
    const medic = body();
    await stage(patient, 'hypothermia');
    const out = await treat(patient, medic);
    expect(out).not.toMatchObject({ kind: 'first-aid' });
  });

  it('⭐ drinking stops a thirst clock — no verb involved', async () => {
    const patient = body();
    await stage(patient, 'thirst');
    expect(patient.getDyingCause()).toBe('dehydration');
    // Water reaches the reserve (however it was drunk); the cascade's next
    // pass sees it above zero.
    patient.adjustReserve('hydration', Quantity.of(20, '%'));
    patient.setMetabolicClockStamp(Math.max(0, clockS - 120));
    patient.reconcileMetabolism();
    expect(patient.isDying()).toBe(false);
  });

  it('⭐ D9: water poured into a body dying of thirst by an UNTRAINED hand is the rescue, never "lost"', async () => {
    const patient = body();
    const medic = body();
    await stage(patient, 'thirst');
    const water = flask();
    const out = await treat(patient, medic, water);
    // The fluid path's own words for this body (a skilled pour's), whatever the grade.
    expect(out).toEqual({ kind: 'stabilized' });
    expect(water.getBulkAmount('interior').rawValue()).toBeLessThan(0.5);
  });

  it('⭐ a read of the conditions alone brings the metabolism current first (drive)', async () => {
    const patient = body();
    await stage(patient, 'thirst');
    patient.adjustReserve('hydration', Quantity.of(20, '%'));
    patient.setMetabolicClockStamp(Math.max(0, clockS - 120));
    // No reserve is read and nothing calls the metabolism: `isDying` alone
    // must see the rescue the reserve has paid for.
    expect(patient.isDying()).toBe(false);
  });

  it('⭐ G1 a: `treat me` on a bleed that is not killing yet — pressure, and the wound still wants a dressing', async () => {
    const me = body();
    ContainmentApi.move(me, makeStuff(() => new Room()));
    me.afflict({ kind: 'trauma', type: 'laceration', site: 'body.arm.left', severity: 2, bleeding: true });
    expect(me.isDying()).toBe(false);
    expect(await treat(me, me)).toEqual({ kind: 'first-aid', act: 'pressure', stoppedDying: false });
    const wound = me.getConditions().find((x): x is Trauma => x.kind === 'trauma')!;
    expect(wound.bleeding).toBe(false);
    expect(wound.dressed).not.toBe(true);
    // Bare hands again: nothing is bleeding now, and the wound wants a dressing.
    expect(await treat(me, me)).toMatchObject({ ok: false, reason: 'wrong-treatment', facts: { wanted: 'dressing' } });
  });

  it('bare hands on a NON-bleeding wound that wants a dressing still refuse, as shipped', async () => {
    const me = body();
    me.afflict({ kind: 'trauma', type: 'laceration', site: 'body.arm.left', severity: 2, bleeding: false });
    expect(await treat(me, me)).toMatchObject({ ok: false, reason: 'wrong-treatment', facts: { by: 'medicine', wanted: 'dressing' } });
  });

  it('⭐ D13: a weeping burn at the floor opens the window — a loss still going on kills', () => {
    const c = body();
    c.getConsciousness();
    c.afflict({ kind: 'trauma', type: 'burn', site: 'body.arm.left', severity: 4 });
    expect(c.getConditions().some((x) => x.kind === 'trauma' && x.bleeding === true)).toBe(false);
    c.setVitalSign('bloodVolume', Quantity.of(c.getVitalBand('bloodVolume').survivableMin, 'L'));
    tick(c, 60);
    expect(c.isDying()).toBe(true);
    expect(c.getDyingCause()).toBe('exsanguination');
  });

  it('⛔ D13: a loss that has STOPPED (an over-draw, no wound) is unconscious and not dying (R2)', () => {
    const c = body();
    c.getConsciousness();
    c.setVitalSign('bloodVolume', Quantity.of(c.getVitalBand('bloodVolume').survivableMin, 'L'));
    tick(c, 60);
    expect(c.isDying()).toBe(false);
    expect(c.getConsciousness()).toBe('unconscious');
  });

  it('⭐ D12: pressure holds a bleed only while held — still stopped inside 30 game minutes, bleeding after', async () => {
    const me = body();
    me.afflict({ kind: 'trauma', type: 'laceration', site: 'body.arm.left', severity: 9, bleeding: true });
    expect(await treat(me, me)).toEqual({ kind: 'first-aid', act: 'pressure', stoppedDying: false });
    const wound = me.getConditions().find((x): x is Trauma => x.kind === 'trauma')!;
    tick(me, HARM_DEFAULTS.PRESSURE_HOLD_SEC - 60);
    expect(wound.bleeding).toBe(false);
    tick(me, 120);
    expect(wound.bleeding).toBe(true);
    expect(wound.dressed).not.toBe(true);
    expect(wound.pressedUntil).toBeUndefined();
  });

  it('⭐ D12: a dressing put on while the hand still holds ends the question', async () => {
    const me = body();
    me.afflict({ kind: 'trauma', type: 'laceration', site: 'body.arm.left', severity: 9, bleeding: true });
    await treat(me, me);
    const wound = me.getConditions().find((x): x is Trauma => x.kind === 'trauma')!;
    tick(me, 600);
    me.applyTreatment(wound, { by: 'dressing', efficacy: 1 });
    tick(me, HARM_DEFAULTS.PRESSURE_HOLD_SEC);
    expect(wound.bleeding).toBe(false);
    expect(wound.dressed).toBe(true);
  });

  it('⭐ D12: a bled-out body pressed and left undressed bleeds again and re-enters the window', async () => {
    const patient = body();
    const medic = body();
    await stage(patient, 'exsanguination');
    expect(await treat(patient, medic)).toMatchObject({ kind: 'first-aid', stoppedDying: true });
    const wound = patient.getConditions().find((x): x is Trauma => x.kind === 'trauma')!;
    tick(patient, HARM_DEFAULTS.PRESSURE_HOLD_SEC - 60);
    expect(patient.isDying()).toBe(false);
    tick(patient, 120);
    // The staged cut is still above the clot line, so it opens again.
    expect(wound.severity).toBeGreaterThan(HARM_DEFAULTS.CLOT_SEVERITY);
    expect(wound.bleeding).toBe(true);
    tick(patient, 1);
    expect(patient.isDying()).toBe(true);
  });

  it('⛔ D14: a `lost` first aid credits no deed', async () => {
    const patient = body();
    const medic = body();
    await stage(patient, 'exsanguination');
    patient.afflict({ kind: 'trauma', type: 'rupture', site: 'body.torso', severity: 6, bleeding: true });
    expect(await treat(patient, medic)).toEqual({ kind: 'lost' });
    const rows = await asSystem(() => medic.transcriptEntries('nursing'));
    expect(rows.filter((r) => r.kind === 'deed')).toHaveLength(0);
  });

  it('⛔ D15: rescue breathing under water gives no breath — `lost`, still dying', async () => {
    const patient = body();
    const medic = body();
    await stage(patient, 'asphyxiation');
    vi.spyOn(BiomeApi, 'mediumFor').mockReturnValue({
      tag: 'water',
      substance: 'water',
      immersed: true,
      atSurface: false,
      temperatureK: 285,
      depthM: 3,
      waterRef: null,
    } as never);
    expect(await treat(patient, medic)).toEqual({ kind: 'lost' });
    expect(patient.isDying()).toBe(true);
  });

  it('nothing to stop: `no-wound`, with the facts its row words (G4)', async () => {
    const patient = body();
    const medic = body();
    expect(await treat(patient, medic)).toMatchObject({ ok: false, reason: 'no-wound', facts: { patient } });
    expect(await treat(medic, medic)).toMatchObject({ ok: false, reason: 'no-wound', facts: { self: 'yes' } });
  });
});

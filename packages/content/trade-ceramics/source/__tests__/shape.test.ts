/**
 * ⭐ The potter's hand (ceramics S4, D16): the instrument plans, the clay
 * yields, and competence decides the pot — a beginner's mug is heavy, a
 * pot beyond the hand is refused naming the band, and a day at the brick
 * table is the band's rate × the hours, one stack, as far as the clay goes.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Metal from '@saxonberg/server/mud/lib/material/Metal';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import { type FormClass } from '@saxonberg/server/mud/lib/craft/FormSpec';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { PersistableApi } from '@saxonberg/server/mud/api/persistable';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { TestActor } from '@saxonberg/server/mud/platform/idea/cmd/crafting/__tests__/branch-fixtures';
import { rememberDisciplines } from '@saxonberg/server/mud/lib/advancement/__tests__/discipline-fixtures';
import type { CompetenceBandName } from '@saxonberg/server/mud/lib/advancement/CompetenceBand';
import type { ShapePlan, ShapeRefusal } from '@saxonberg/server/mud/lib/craft/Shapeable';
import Clay from '@saxonberg/content-trade-quarrying/source/thing/Clay';
import Wheel from '../thing/Wheel';
import BrickTable from '../thing/BrickTable';
import ClayVessel from '../thing/ClayVessel';
import Brick from '@saxonberg/server/mud/platform/thing/Brick';
import { CraftingApi } from '@saxonberg/server/mud/api/crafting';

class Shed extends Place {}

let clayMat: Metal;
let seq = 0;
/** A form document, kept as the instrument citing it would have loaded it. */
function form(key: string, formClass: FormClass, capacityL: number, product: string, discipline = 'pottery'): string {
  const path = `/trade/ceramics/forms/${key}`;
  CraftingApi.forms().remember(
    path,
    CraftingApi.forms().parse(
      { key, formClass, capacityL, product, discipline, greenScale: formClass === 'block' ? 1.08 : 1 },
      path,
    ),
  );
  return path;
}

beforeEach(async () => {
  installV1QuantityMarshallers();
  // A credit refreshes conferrals: the discipline dictionary, resident as a
  // character's first band read leaves it (documents D11).
  await rememberDisciplines();
  seq += 1;
  clayMat = makeStuffAtPath(() => {
    const m = new Metal();
    m.setName('clay');
    m.setTags(['earth', 'plastic', 'clay']);
    m.setDensity(Quantity.of(1800, 'kg/m³'));
    return m;
  }, `/nature/idea/material/_shape/clay-${seq}`) as unknown as Metal;
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (row: string) => {
    if (row.endsWith('/brick')) {
      const b = makeStuff(() => new Brick());
      b.setMass(Quantity.of(3.6, 'kg'));
      return b;
    }
    const w = makeStuff(() => new ClayVessel());
    w.interiorBulk = true;
    return w;
  }) as never);
  vi.spyOn(PersistableApi, 'captureHostOf').mockImplementation((async () => {}) as never);
});
afterEach(() => vi.restoreAllMocks());

async function standUp(band: CompetenceBandName, clayKg: number) {
  const shed = makeStuff(() => new Shed());
  const actor = makeStuff(() => new TestActor());
  vi.spyOn(actor, 'competenceBandFor').mockResolvedValue(band);
  await ContainmentApi.move(actor, shed);
  const clay = makeStuff(() => new Clay());
  clay.setMaterial(clayMat);
  clay.setMass(Quantity.of(clayKg, 'kg'));
  await ContainmentApi.move(clay, actor);
  return { shed, actor, clay };
}

async function wheelIn(shed: Place): Promise<Wheel> {
  const w = makeStuff(() => new Wheel());
  w.forms = [form('mug', 'open', 0.3, '/trade/ceramics/thing/clay-vessel/mug'), form('jar', 'closed', 2, '/trade/ceramics/thing/clay-vessel/jar')];
  await ContainmentApi.move(w, shed);
  return w;
}

async function run(plan: ShapePlan | ShapeRefusal | null): Promise<void> {
  expect(plan?.ok).toBe(true);
  if (plan?.ok) {
    const done = await plan.onComplete();
    expect(done.ok).toBe(true);
  }
  for (let i = 0; i < 12; i++) await new Promise<void>((r) => setTimeout(r, 0));
}

describe('the wheel and the hand', () => {
  it('⭐ a novice’s mug is heavier than a proficient potter’s — never failed', async () => {
    const masses: number[] = [];
    for (const band of ['novice', 'proficient'] as const) {
      const { shed, actor, clay } = await standUp(band, 12);
      const wheel = await wheelIn(shed);
      await run(await wheel.shapePlanFor({ actor, material: clay, formText: 'mug', commandText: 'shape clay into mug' }));
      const mug = actor.getContents().find((c) => c instanceof ClayVessel) as ClayVessel | undefined;
      expect(mug, `${band} made no mug`).toBeDefined();
      expect(mug!.getMaterial()).toBe(clayMat);
      expect(mug!.getMaker()).toBe(actor.getIdentityPath() ?? '');
      masses.push(mug!.getMass().rawValue());
    }
    expect(masses[0]!).toBeGreaterThan(masses[1]! * 1.4);
  });

  it('⭐ a jar beyond the hand is refused, and the refusal names the band', async () => {
    const { shed, actor, clay } = await standUp('novice', 30);
    const wheel = await wheelIn(shed);
    const plan = await wheel.shapePlanFor({ actor, material: clay, formText: 'jar holding 2 gallons', commandText: '' });
    expect(plan?.ok).toBe(false);
    // ⭐ The refusal names the band — the words are `shape`'s (D4); the facts carry it.
    const refused = plan as ShapeRefusal;
    expect(refused.reason).toBe('beyond-your-hand');
    if (refused.reason === 'beyond-your-hand') expect(refused.facts.band).toBe('novice');
  });

  it('the wheel will not make a brick, and asks for a size it understands', async () => {
    const { shed, actor, clay } = await standUp('expert', 12);
    const wheel = await wheelIn(shed);
    const brick = await wheel.shapePlanFor({ actor, material: clay, formText: 'block', commandText: '' });
    expect(brick?.ok).toBe(false);
    const teapot = await wheel.shapePlanFor({ actor, material: clay, formText: 'teapot', commandText: '' });
    expect((teapot as ShapeRefusal).reason).toBe('unknown-form');
  });

  it('the clay is consumed by mass, and the piece is captured where it landed', async () => {
    const { shed, actor, clay } = await standUp('proficient', 12);
    const wheel = await wheelIn(shed);
    await run(await wheel.shapePlanFor({ actor, material: clay, formText: 'jar', commandText: '' }));
    expect(clay.clayKg()).toBeLessThan(12);
    expect(PersistableApi.captureHostOf).toHaveBeenCalled();
  });
});

describe('what is left of the heap', () => {
  it('⭐ stays in lumps of about their size — never one lump of everything', async () => {
    // Run 19: nine lumps shaped once left a potter holding ONE 75 kg "lump".
    const { shed, actor, clay } = await standUp('proficient', 8);
    clay.setQuantity(9); // nine 8 kg lumps, 72 kg
    const wheel = await wheelIn(shed);
    await run(await wheel.shapePlanFor({ actor, material: clay, formText: 'mug', commandText: '' }));
    expect(clay.clayKg()).toBeLessThan(72);
    expect(clay.clayKg()).toBeGreaterThan(70);
    expect(clay.getQuantity()).toBe(9);
    expect(clay.getMass().rawValue()).toBeLessThanOrEqual(8);
  });
});

describe('a day at the brick table', () => {
  async function table(shed: Place): Promise<BrickTable> {
    const t = makeStuff(() => new BrickTable());
    t.forms = [form('brick', 'block', 0, '/trade/ceramics/thing/brick/brick', 'brickmaking')];
    await ContainmentApi.move(t, shed);
    return t;
  }

  it('⭐ the band’s rate × the hours, as ONE stack, as far as the clay goes', async () => {
    const plenty = await standUp('competent', 20_000);
    const t1 = await table(plenty.shed);
    await run(await t1.shapePlanFor({ actor: plenty.actor, material: plenty.clay, formText: 'brick', commandText: '' }));
    const day = plenty.shed.getContents().find((c) => c instanceof Brick) as Brick | undefined;
    expect(day?.getQuantity()).toBe(150 * 8);

    const short = await standUp('expert', 40);
    const t2 = await table(short.shed);
    await run(await t2.shapePlanFor({ actor: short.actor, material: short.clay, formText: 'brick', commandText: '' }));
    const few = short.shed.getContents().find((c) => c instanceof Brick) as Brick | undefined;
    // 40 kg ÷ (3.6 kg × 1.08) = 10 bricks — the clay ran out first.
    expect(few?.getQuantity()).toBe(10);
  });

  it('a novice molds fewer than a master in the same day', async () => {
    const a = await standUp('novice', 20_000);
    await run(await (await table(a.shed)).shapePlanFor({ actor: a.actor, material: a.clay, formText: 'brick', commandText: '' }));
    const novice = (a.shed.getContents().find((c) => c instanceof Brick) as Brick).getQuantity();
    expect(novice).toBeLessThan(150 * 8);
  });
});

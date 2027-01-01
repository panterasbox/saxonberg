/**
 * CraftingLogic — the libations substrate over the resolve path:
 *
 *   - the glass POOL: a bulk output is claimed from reach (the first
 *     clean, empty instance of the recipe's template), never cloned; the
 *     pool bounds service (`no-glass`), and a washed glass serves again;
 *   - the recipe substrate: garnish (a thing IN the glass), ice (the
 *     latent plateau — colder, and diluting as game-time passes),
 *     technique (shaken colder + wetter than stirred; a muddler stamps
 *     `muddled`), the dash (a 1 mL slot), carbonation (an input tag rides
 *     the payload), and `press` (an item-fed bulk output at its portion).
 *
 * Synthetic fixtures throughout (no shipped content is named).
 */

import type { GradeBand } from '../../../../lib/craft/Grade';
import '../../../../../test-bootstrap';
import WorldClockRegistry from '../../registry/WorldClockRegistry';
import { TemplatePaths } from '../../../../lib/paths';
import { Template } from '../../../../lib/stuff/Template';
import Brand from '../../corpo/Brand';
import CorpoCatalogue from '../../catalogue/CorpoCatalogue';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CraftingApi, type CraftRequest } from '../../../../api/crafting';
import { StuffApi } from '../../../../api/stuff';
import { ContainmentApi } from '../../../../api/containment';
import { BulkableApi } from '../../../../api/bulk';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { WorldClockApi } from '../../../../api/worldclock';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { Quantity } from '../../../../lib/quantity';
import type { TechniqueSpec } from '../../../../lib/craft/Technique';
import Material from '../../../../lib/material/Material';
import Water from '../../material/Water';
import Good from '../../../../lib/stuff/Good';
import { Idea } from '../../../../lib/stuff/Idea';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { ContainerMixin } from '../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { EmployedMixin } from '../../../../lib/employment/Employed';
import GradedReceptacle from '../../../thing/GradedReceptacle';
import Receptacle from '../../../thing/Receptacle';
import CraftVessel from '../../../thing/CraftVessel';
import Tool from '../../../thing/Tool';
import RecipeCatalogue from '../../catalogue/RecipeCatalogue';
import { BlendLabel } from '../../../../lib/metabolism/BlendLabel';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../../../lib/security/__tests__/test-setup';

class TestRoom extends ContainerMixin(Idea) {}
class TestBartender extends EmployedMixin(
  ContainerMixin(ContainableMixin(Idea)),
) {
  // ⭐ Stands in for an on-shift holder of a `fulfills` seat; the real
  // three-condition read is a truth table in
  // `lib/employment/__tests__/conferral.test.ts`.
  isFulfilling(): boolean {
    return true;
  }
}

const M = '/nature/idea/material/_test/lib';
const GIN = `${M}/gin`;
const VERMOUTH = `${M}/vermouth`;
const RUM = `${M}/rum`;
const LIME_JUICE = `${M}/lime-juice`;
const TONIC = `${M}/tonic`;
const BITTERS = `${M}/bitters`;
const ICE = `${M}/ice`;
const OLIVE = `${M}/olive`;
const MINT = `${M}/mint`;
const LIME = `${M}/lime`;
const COUPE = '/stuff/thing/_test/lib/coupe';
const CAN = '/stuff/thing/_test/lib/can';
const CAN_OF_COLA = '/stuff/thing/_test/lib/can-of-cola';
const CROWSFOOT_GIN = '/nature/idea/material/_test/crowsfoot-gin';
const HIGHBALL = '/stuff/thing/_test/lib/highball';
const JUICE_BOTTLE = '/stuff/thing/_test/lib/juice-bottle';
const DAVE = '/stuff/agent/_test/lib/dave';
const BLEND = '/platform/idea/material/blend';

let store: Record<string, Record<string, unknown>[]>;
let clockS = 12;

function registerMaterial<K extends Material = Material>(
  path: string,
  name: string,
  tags: string[],
  extra: (m: K) => void = () => {},
  make: () => K = () => new Material() as K,
): void {
  makeStuffAtPath(() => {
    const m = make();
    m.setName(name);
    m.setTags(tags);
    m.setKeywords([name]);
    m.setDensity(Quantity.of(1000, 'kg/m³'));
    m.setSpecificHeat(Quantity.of(4186, 'J/(kg·K)'));
    extra(m);
    return m;
  }, path);
}

function makeBottle(materialPath: string, amountL: number, band = 'fair') {
  const b = makeStuff(() => new GradedReceptacle());
  (b as unknown as { interiorBulk: boolean }).interiorBulk = true;
  (b as unknown as { interiorMaterial: string }).interiorMaterial = materialPath;
  b.setInteriorCapacity(Quantity.of(5, 'L'));
  b.setInteriorAmount(Quantity.of(amountL, 'L'));
  // The batch's grade is its payload's (matter-model-overlaps D2).
  BulkableApi.slotFor(b, undefined)!.setPayload({ grade: band as GradeBand });
  return b;
}

/** An ungraded holder (the ice bin) — a plain Receptacle. */
function makeHolder(materialPath: string, amountL: number) {
  const b = makeStuff(() => new Receptacle());
  (b as unknown as { interiorBulk: boolean }).interiorBulk = true;
  (b as unknown as { interiorMaterial: string }).interiorMaterial = materialPath;
  b.setInteriorCapacity(Quantity.of(20, 'L'));
  b.setInteriorAmount(Quantity.of(amountL, 'L'));
  return b;
}

/**
 * A synthetic open container — the pool's home. The kernel knows nothing
 * about racks: the gather walk descends ANY open `Container`, so this
 * proves the mechanism without reaching for hospitality's shipped
 * `GlassRack` row (which lives in the pack, per `lint:test-content`).
 */
class TestRack extends ContainerMixin(Good) {}

function makeGlass(path: string, capacityL = 0.4): CraftVessel {
  const g = makeStuffAtPath(() => new CraftVessel(), path);
  (g as unknown as { interiorBulk: boolean }).interiorBulk = true;
  g.setInteriorCapacity(Quantity.of(capacityL, 'L'));
  return g;
}

function makeItem(materialPath: string): Good {
  const t = makeStuff(() => new Good());
  t.setShortDescription(`an ${materialPath.split('/').pop()}`);
  t.setMass(Quantity.of(0.02, 'kg'));
  t.setMaterial(StuffApi.findByTemplatePath<Material>(materialPath)!);
  return t;
}

/**
 * A tool authoring the working it performs. ⭐ The kernel keeps no
 * technique table: an instrument that names no working leaves the drink
 * `built`, which is why these fixtures author one — the same data a
 * shipped tool row carries.
 */
const WORKINGS: Record<string, TechniqueSpec | undefined> = {
  shaker: { name: 'shaken', chillK: 8, dilutionL: 0.02, aerated: true, priority: 2 },
  'mixing-glass': { name: 'stirred', chillK: 6, dilutionL: 0.01, priority: 2 },
  muddler: { name: 'muddled', priority: 1 },
};

function makeTool(cap: string) {
  const t = makeStuff(() => new Tool());
  const technique = WORKINGS[cap];
  t.setCapabilities([technique ? { kind: cap, technique } : cap]);
  return t;
}

async function craftAs(principal: Stuff, req: CraftRequest) {
  return ExecutionContextApi.runRoot(null, 'test', () => {
    ExecutionContextApi.tagActingAuthor(principal);
    return CraftingApi.craft(req);
  }, { acting: { boundary: 'test' } }) as ReturnType<typeof CraftingApi.craft>;
}

let room: TestRoom;
let dave: TestBartender;

const slot = (o: Stuff) => BulkableApi.slotFor(o, undefined)!;
const tempK = (o: Stuff) => (o as unknown as CraftVessel).getTemperature().rawValue();

beforeEach(async () => {
  store = { recipes: [] };
  StuffApi.clearAll();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>) => {
      if (col === 'documents' && query.kind === 'recipe') {
        return (store['recipes'] ?? []).map((d) => ({
          path: `/_test/recipes/${String(d.recipeId)}`,
          owner: '/_test',
          kind: 'recipe',
          data: d,
        })) as never;
      }
      return [] as never;
    },
  );
  clockS = 12;
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  // `clearAll` wiped the registry's template-path entry while the logic
  // holds its (test-mode) pointer; Thermal's reconcile looks the entry up
  // before reading the clock, so stand a registered one up again.
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
    makeStuffAtPath(() => new WorldClockRegistry(), TemplatePaths.worldClockRegistry);
  }

  registerMaterial(BLEND, 'mixed drink', ['cocktail']);
  registerMaterial(GIN, 'gin', ['gin', 'spirit']);
  registerMaterial(CROWSFOOT_GIN, 'crowsfoot gin', ['gin', 'spirit', 'crowsfoot']);
  registerMaterial(VERMOUTH, 'vermouth', ['vermouth']);
  registerMaterial(RUM, 'rum', ['rum', 'spirit']);
  registerMaterial(LIME_JUICE, 'lime juice', ['lime-juice', 'juice']);
  registerMaterial(TONIC, 'tonic', ['tonic', 'mixer', 'carbonated']);
  registerMaterial(BITTERS, 'bitters', ['bitters']);
  registerMaterial(OLIVE, 'olive', ['olive', 'garnish']);
  registerMaterial(MINT, 'mint', ['mint', 'herb']);
  registerMaterial(LIME, 'lime', ['lime', 'citrus']);
  registerMaterial<Water>(
    ICE,
    'ice',
    ['ice'],
    (m) => {
      m.setDensity(Quantity.of(917, 'kg/m³'));
      m.setMeltingPoint(Quantity.of(273, 'K'));
      m.setLatentHeatOfFusion(Quantity.of(334000, 'J/kg'));
    },
    () => new Water(),
  );

  store.recipes!.push(
    {
      recipeId: 'martini',
      name: 'Martini',
      keywords: ['martini'],
      inputSlots: [
        { slot: 'base', category: 'gin', minGrade: 'fair', measureL: 0.06 },
        { slot: 'mod', category: 'vermouth', minGrade: 'fair', measureL: 0.01 },
      ],
      toolCapabilities: ['mixing-glass'],
      outputTemplate: COUPE,
      garnish: { category: 'olive' },
    },
    {
      // A fill: the output is the EMPTY VESSEL row, and the pool must
      // accept a drained product of the same kind.
      recipeId: 'refill',
      name: 'Refill',
      keywords: ['refill'],
      inputSlots: [
        { slot: 'base', category: 'gin', minGrade: 'fair', measureL: 0.05 },
      ],
      toolCapabilities: ['mixing-glass'],
      outputTemplate: CAN,
    },
    {
      recipeId: 'gin-tonic',
      name: 'Gin & Tonic',
      keywords: ['gt'],
      inputSlots: [
        { slot: 'base', category: 'gin', minGrade: 'fair', measureL: 0.05 },
        { slot: 'mixer', category: 'tonic', minGrade: 'fair', measureL: 0.15 },
      ],
      toolCapabilities: [],
      outputTemplate: HIGHBALL,
      ice: 'cubes',
    },
    {
      recipeId: 'daiquiri-shaken',
      name: 'Daiquiri',
      keywords: ['daiquiri'],
      inputSlots: [
        { slot: 'base', category: 'rum', minGrade: 'fair', measureL: 0.06 },
        { slot: 'sour', category: 'lime-juice', minGrade: 'fair', measureL: 0.03 },
      ],
      toolCapabilities: ['shaker'],
      outputTemplate: COUPE,
    },
    {
      recipeId: 'daiquiri-stirred',
      name: 'Stirred Daiquiri',
      keywords: ['stirred-daiquiri'],
      inputSlots: [
        { slot: 'base', category: 'rum', minGrade: 'fair', measureL: 0.06 },
        { slot: 'sour', category: 'lime-juice', minGrade: 'fair', measureL: 0.03 },
      ],
      toolCapabilities: ['mixing-glass'],
      outputTemplate: COUPE,
    },
    {
      recipeId: 'mojito',
      name: 'Mojito',
      keywords: ['mojito'],
      inputSlots: [
        { slot: 'base', category: 'rum', minGrade: 'fair', measureL: 0.05 },
        { slot: 'herb', category: 'mint', minGrade: 'fair', kind: 'item', count: 1 },
      ],
      toolCapabilities: ['muddler'],
      outputTemplate: HIGHBALL,
    },
    {
      recipeId: 'pink-gin',
      name: 'Pink Gin',
      keywords: ['pink-gin'],
      inputSlots: [
        { slot: 'base', category: 'gin', minGrade: 'fair', measureL: 0.06 },
        { slot: 'dash', category: 'bitters', minGrade: 'fair', measureL: 0.001 },
      ],
      toolCapabilities: [],
      outputTemplate: COUPE,
    },
    {
      recipeId: 'press-lime',
      name: 'Lime Juice',
      keywords: ['press-lime'],
      inputSlots: [
        { slot: 'fruit', category: 'lime', minGrade: 'fair', kind: 'item', count: 1 },
      ],
      toolCapabilities: ['juicer'],
      outputTemplate: JUICE_BOTTLE,
      outputPortionL: 0.03,
    },
  );
  const catalogue = makeStuffAtPath(
    () => new RecipeCatalogue(),
    '/platform/idea/catalogue/RecipeCatalogue',
  );
  await catalogue.warm();

  room = makeStuff(() => new TestRoom());
  dave = makeStuffAtPath(() => new TestBartender(), DAVE);
  ContainmentApi.move(dave, room);
  for (const b of [
    makeBottle(GIN, 1),
    makeBottle(VERMOUTH, 1),
    makeBottle(RUM, 1),
    makeBottle(LIME_JUICE, 1),
    makeBottle(TONIC, 2),
    makeBottle(BITTERS, 0.1),
  ]) {
    ContainmentApi.move(b, room);
  }
  ContainmentApi.move(makeTool('mixing-glass'), room);
  ContainmentApi.move(makeTool('shaker'), room);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
});

describe('the glass pool (1c)', () => {
  it('claims a clean coupe from the rack, bounds service at the pool, serves again after a wash', async () => {
    const rack = makeStuff(() => new TestRack());
    ContainmentApi.move(rack, room);
    const a = makeGlass(COUPE);
    const b = makeGlass(COUPE);
    ContainmentApi.move(a, rack);
    ContainmentApi.move(b, rack);
    ContainmentApi.move(makeItem(OLIVE), room);
    ContainmentApi.move(makeItem(OLIVE), room);
    ContainmentApi.move(makeItem(OLIVE), room);

    const first = await craftAs(dave, { recipeRef: 'martini', makerMode: 'self' });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    // Claimed, not cloned: the output IS one of the rack's glasses.
    expect([a, b]).toContain(first.output);
    expect((first.output as CraftVessel).isSoiled()).toBe(true);
    // And it's a stamped, filled drink.
    expect(slot(first.output).getAmount().rawValue()).toBeGreaterThan(0.06);
    // The mark is the drink's (its payload's, matter-model-overlaps D2).
    expect(slot(first.output).getPayload()?.grade).toBeDefined();
    expect(slot(first.output).getPayload()?.maker).toBeTruthy();

    const second = await craftAs(dave, { recipeRef: 'martini', makerMode: 'self' });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.output).not.toBe(first.output);

    // The pool is dry: the third declines diegetically, and nothing was
    // consumed for it.
    const gin = room
      .getContents()
      .find((c) => BulkableApi.slotFor(c, undefined)?.getMaterialPath() === GIN)!;
    const third = await craftAs(dave, { recipeRef: 'martini', makerMode: 'self' });
    expect(third).toMatchObject({ ok: false, reason: 'no-glass', detail: COUPE });
    expect(slot(gin).getAmount().rawValue()).toBeCloseTo(1 - 0.12, 6);

    // A washed glass (emptied, clean) is claimable again.
    const used = first.output as CraftVessel;
    slot(used).setAmount(Quantity.of(0, 'L'));
    slot(used).setMaterial(null);
    for (const c of [...used.getContents()]) StuffApi.destruct(c);
    // `wash` is the sanctioned cleaner (its controller test covers it);
    // here the test models "washed" by the field, not the gated setter.
    (used as unknown as { soiled: boolean }).soiled = false;
    expect(used.isClaimable()).toBe(true);
    const fourth = await craftAs(dave, { recipeRef: 'martini', makerMode: 'self' });
    expect(fourth.ok).toBe(true);
    if (!fourth.ok) return;
    expect(fourth.output).toBe(used);
  });

  it('a soiled or non-empty glass is never claimed; a glass of another form is not the pool', async () => {
    const wrong = makeGlass(HIGHBALL);
    ContainmentApi.move(wrong, room);
    const dirty = makeGlass(COUPE);
    (dirty as unknown as { soiled: boolean }).soiled = true;
    ContainmentApi.move(dirty, room);
    ContainmentApi.move(makeItem(OLIVE), room);
    const out = await craftAs(dave, { recipeRef: 'martini', makerMode: 'self' });
    expect(out).toMatchObject({ ok: false, reason: 'no-glass' });
  });
});

describe('the recipe substrate (1d)', () => {
  it("a martini's olive is IN the glass and leaves with it", async () => {
    const coupe = makeGlass(COUPE);
    ContainmentApi.move(coupe, room);
    const olive = makeItem(OLIVE);
    ContainmentApi.move(olive, room);
    const out = await craftAs(dave, { recipeRef: 'martini', makerMode: 'self' });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(olive.getContainer()).toBe(coupe);
    expect(olive.isDestroyed()).toBe(false);
    expect(coupe.getLong()).toMatch(/with .*olive/);
    // Hand the glass to a patron: the olive rides along.
    const patron = makeStuff(() => new TestBartender());
    ContainmentApi.move(patron, room);
    ContainmentApi.move(coupe, patron);
    expect(olive.getContainer()).toBe(coupe);
    // Without a garnish in reach the recipe declines on its category.
    const again = await craftAs(dave, { recipeRef: 'martini', makerMode: 'self' });
    expect(again).toMatchObject({ ok: false, reason: 'insufficient-input', detail: 'olive' });
  });

  it('a G&T on the rocks is colder than its inputs, fizzing, and grows as the ice melts', async () => {
    const highball = makeGlass(HIGHBALL);
    ContainmentApi.move(highball, room);
    const bin = makeHolder(ICE, 5);
    ContainmentApi.move(bin, room);

    const out = await craftAs(dave, { recipeRef: 'gt', makerMode: 'self' });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.output).toBe(highball);
    // Ice came out of the bin (0.15 kg at 917 kg/m³).
    expect(slot(bin).getAmount().rawValue()).toBeCloseTo(5 - 0.15 / 0.917, 4);
    // The plateau, at once: a room-temperature pour over ice melts some of
    // it (0.2 L × 4186 J/K × 22 K ≈ 18 kJ ≈ 55 g) and lands at 273 K.
    expect(highball.getIceKg()).toBeLessThan(0.15);
    expect(highball.getIceKg()).toBeGreaterThan(0.05);
    expect(tempK(highball)).toBeCloseTo(273, 3);
    expect(slot(highball).getAmount().rawValue()).toBeCloseTo(
      0.2 + (0.15 - highball.getIceKg()),
      6,
    );
    // Carbonation rides the payload; the presentation reads it.
    expect(
      new BlendLabel(slot(highball).getPayload(), slot(highball).getMaterial()).tags(),
    ).toContain('carbonated');
    expect(highball.getLong()).toMatch(/fizzing/);
    expect(highball.getLong()).toMatch(/on the rocks/);

    // Game-time passes: the room's heat melts ice into the drink.
    const before = slot(highball).getAmount().rawValue();
    const iceBefore = highball.getIceKg();
    clockS += 43.2;
    const after = highball.getBulkAmount('interior').rawValue();
    expect(after).toBeGreaterThan(before);
    expect(highball.getIceKg()).toBeLessThan(iceBefore);
    expect(tempK(highball)).toBeCloseTo(273, 3);
    // Conservation: the liters gained are the kilograms melted.
    expect(after - before).toBeCloseTo(iceBefore - highball.getIceKg(), 6);
  });

  it('an iced recipe with no ice in reach declines on `ice`', async () => {
    ContainmentApi.move(makeGlass(HIGHBALL), room);
    const out = await craftAs(dave, { recipeRef: 'gt', makerMode: 'self' });
    expect(out).toMatchObject({ ok: false, reason: 'insufficient-input', detail: 'ice' });
  });

  it('a shaken daiquiri is colder and more dilute than a stirred one of the same inputs', async () => {
    const shakenGlass = makeGlass(COUPE);
    ContainmentApi.move(shakenGlass, room);
    const shaken = await craftAs(dave, { recipeRef: 'daiquiri', makerMode: 'self' });
    expect(shaken.ok).toBe(true);
    const stirredGlass = makeGlass(COUPE);
    ContainmentApi.move(stirredGlass, room);
    const stirred = await craftAs(dave, { recipeRef: 'stirred-daiquiri', makerMode: 'self' });
    expect(stirred.ok).toBe(true);
    expect(shakenGlass.getTechnique()).toBe('shaken');
    expect(stirredGlass.getTechnique()).toBe('stirred');
    expect(tempK(shakenGlass)).toBeLessThan(tempK(stirredGlass));
    expect(slot(shakenGlass).getAmount().rawValue()).toBeGreaterThan(
      slot(stirredGlass).getAmount().rawValue(),
    );
    expect(slot(shakenGlass).getAmount().rawValue()).toBeCloseTo(0.09 + 0.02, 6);
    expect(slot(stirredGlass).getAmount().rawValue()).toBeCloseTo(0.09 + 0.01, 6);
    expect(shakenGlass.getLong()).toMatch(/shaken, cloudy/);
  });

  it('a mojito needs a muddler and is stamped `muddled`', async () => {
    ContainmentApi.move(makeGlass(HIGHBALL), room);
    ContainmentApi.move(makeItem(MINT), room);
    const without = await craftAs(dave, { recipeRef: 'mojito', makerMode: 'self' });
    expect(without).toMatchObject({ ok: false, reason: 'missing-tool', detail: 'muddler' });
    ContainmentApi.move(makeTool('muddler'), room);
    const withIt = await craftAs(dave, { recipeRef: 'mojito', makerMode: 'self' });
    expect(withIt.ok).toBe(true);
    if (!withIt.ok) return;
    expect((withIt.output as CraftVessel).getTechnique()).toBe('muddled');
    expect((withIt.output as CraftVessel).getLong()).toMatch(/muddled/);
  });

  it('a dash slot at 0.001 L debits exactly one milliliter', async () => {
    ContainmentApi.move(makeGlass(COUPE), room);
    const bitters = room
      .getContents()
      .find((c) => BulkableApi.slotFor(c, undefined)?.getMaterialPath() === BITTERS)!;
    const out = await craftAs(dave, { recipeRef: 'pink-gin', makerMode: 'self' });
    expect(out.ok).toBe(true);
    expect(slot(bitters).getAmount().rawValue()).toBeCloseTo(0.1 - 0.001, 9);
  });

  it('press: an item-fed bulk recipe fills a claimed bottle at its portion', async () => {
    const bottle = makeGlass(JUICE_BOTTLE, 1);
    ContainmentApi.move(bottle, room);
    const lime = makeItem(LIME);
    ContainmentApi.move(lime, room);
    ContainmentApi.move(makeTool('juicer'), room);
    const out = await craftAs(dave, { recipeRef: 'press-lime', makerMode: 'self' });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.output).toBe(bottle);
    expect(lime.isDestroyed()).toBe(true);
    expect(slot(bottle).getAmount().rawValue()).toBeCloseTo(0.03, 6);
    expect(
      new BlendLabel(slot(bottle).getPayload(), slot(bottle).getMaterial()).tags(),
    ).toContain('lime');
    expect((bottle as CraftVessel).getTechnique()).toBe('built');
  });
});

describe('the pool matches the VESSEL KIND, not the template path', () => {
  // ⭐ A drained can of cola and a factory-fresh can are the same input
  // to a fill — which is what a real line does, and what the returns
  // loop depends on. Path-matching walked past the drained one, so an
  // emptied vessel was economically dead the moment it was emptied.
  it('a drained PRODUCT is claimable by a fill whose output is the EMPTY VESSEL row', async () => {
    // The pool holds NO factory can — only a drained can of cola, which
    // is a different template row of the same kind.
    const drained = makeGlass(CAN_OF_COLA, 0.33);
    drained.setCategory('can');
    ContainmentApi.move(drained as never, room as never);

    // The output row declares the kind (a template read in the logic).
    const spy = vi
      .spyOn(Template, 'findByPath')
      .mockResolvedValue({ data: { category: 'can' } } as never);
    try {
      const out = await craftAs(dave, { recipeRef: 'refill', makerMode: 'self' });
      expect(out.ok).toBe(true);
      if (!out.ok) return;
      expect(out.output).toBe(drained);
    } finally {
      spy.mockRestore();
    }
  });

  // ⭐⭐ The claimed vessel BECOMES the recipe's product (sugar, 2026-10-27):
  // a plain sack the pounded sugar went into is a sack of sugar to every
  // counter, hand and census after. Only when the output row is a PRODUCT
  // (it authors `interiorMaterial`) — an empty-vessel row leaves it be.
  it('⭐ filled, a vessel of the kind becomes the product row the recipe names', async () => {
    const drained = makeGlass(CAN_OF_COLA, 0.33);
    drained.setCategory('can');
    ContainmentApi.move(drained as never, room as never);
    const spy = vi.spyOn(Template, 'findByPath').mockResolvedValue({
      data: {
        category: 'can',
        interiorMaterial: GIN,
        shortDescription: 'can of gin',
        keywords: ['can', 'gin', 'can of gin'],
      },
    } as never);
    try {
      const out = await craftAs(dave, { recipeRef: 'refill', makerMode: 'self' });
      expect(out.ok).toBe(true);
      if (!out.ok) return;
      expect(out.output).toBe(drained);
      expect(drained.getTemplatePath()).toBe(CAN);
      expect(drained.getShortDescription()).toBe('can of gin');
      expect(drained.hasKeyword('gin')).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  it('an empty-vessel output row leaves the claimed vessel its own identity', async () => {
    const drained = makeGlass(CAN_OF_COLA, 0.33);
    drained.setCategory('can');
    ContainmentApi.move(drained as never, room as never);
    const spy = vi
      .spyOn(Template, 'findByPath')
      .mockResolvedValue({ data: { category: 'can' } } as never);
    try {
      const out = await craftAs(dave, { recipeRef: 'refill', makerMode: 'self' });
      expect(out.ok).toBe(true);
      expect(drained.getTemplatePath()).toBe(CAN_OF_COLA);
    } finally {
      spy.mockRestore();
    }
  });

  it('a row that declares no kind still matches by path (the shipped fallback)', async () => {
    const wrongPath = makeGlass(CAN_OF_COLA, 0.33);
    wrongPath.setCategory('can');
    ContainmentApi.move(wrongPath as never, room as never);
    // No template row → no kind → path matching → nothing to claim.
    const spy = vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
    try {
      const out = await craftAs(dave, { recipeRef: 'refill', makerMode: 'self' });
      expect(out).toMatchObject({ ok: false, reason: 'no-glass' });
    } finally {
      spy.mockRestore();
    }
  });
});

/**
 * One `Brand` row in a warmed `CorpoCatalogue`, so a player's `with
 * crowsfoot` token resolves to the key `crowsfoot-gin` the bottle
 * carries. The token is matched ONCE at the boundary; the pour
 * preference then compares brand keys.
 */
async function warmBrandCatalogue(): Promise<void> {
  vi.spyOn(Template, 'findDescendants').mockResolvedValue([]);
  // A mark is found by its class wherever it lies (paths W5).
  vi.spyOn(Template, 'findByClass').mockImplementation(
    async (classPath: string) =>
      (classPath === Brand.CLASS_PATH
        ? [
            {
              path: '/test/yard/idea/crowsfoot-gin',
              class: Brand.CLASS_PATH,
              data: { name: 'Crowsfoot Gin', category: 'gin' },
            },
          ]
        : []) as unknown as Template[],
  );
  const cat = makeStuffAtPath(
    () => new CorpoCatalogue(),
    '/platform/idea/catalogue/CorpoCatalogue',
  );
  await cat.onCreate();
}

describe('the well — an unnamed pour takes the rail, a named one takes the brand', () => {
  // ⭐ The bar-owner decision, made real: your well determines the margin
  // on every drink nobody specified (which is most of them), while the
  // good bottle is not squandered on a guest who did not ask for it.
  // Before this the resolve took the HIGHEST grade, which poured the
  // premium gin into every anonymous G&T — the opposite of what a bar does.
  it('an unspecified gin & tonic pours the cheapest gin that clears minGrade', async () => {
    ContainmentApi.move(makeGlass(HIGHBALL) as never, room as never);
    ContainmentApi.move(makeHolder(ICE, 5), room);
    const rail = makeBottle(GIN, 1, 'fair');
    const good = makeBottle(GIN, 1, 'fine');
    ContainmentApi.move(good, room);
    ContainmentApi.move(rail, room);

    const before = { rail: slot(rail).getAmount().rawValue(), good: slot(good).getAmount().rawValue() };
    const out = await craftAs(dave, { recipeRef: 'gin-tonic', makerMode: 'self' });
    expect(out.ok).toBe(true);

    // The claim under test: the FINE bottle is untouched. (Which of the
    // several `fair` gins in reach was drawn from is arbitrary — the
    // point is that the good one was not squandered on a guest who did
    // not ask for it.)
    expect(slot(good).getAmount().rawValue()).toBeCloseTo(before.good, 6);
    expect(before.rail).toBeGreaterThan(0);
  });

  // ⭐ The mark lives on the BOTTLE (`brand`), not on the liquid —
  // which is the whole point of private label: Old Hollis and Veshko's
  // unbranded rail hold the same material. This test used to pass because
  // the matcher read the MATERIAL's display name, so a material called
  // "crowsfoot gin" matched the token `crowsfoot`. Corrected to carry a
  // real mark against a real Brand row: see docs/antipatterns.md
  // § Keywords Where You Mean Identity.
  it('ordering it BY NAME overrides the rail and pours the brand', async () => {
    await warmBrandCatalogue();
    ContainmentApi.move(makeGlass(HIGHBALL) as never, room as never);
    ContainmentApi.move(makeHolder(ICE, 5), room);
    const rail = makeBottle(GIN, 1, 'fair');
    const good = makeBottle(GIN, 1, 'fine');
    good.setBrandKey('crowsfoot-gin');
    ContainmentApi.move(rail, room);
    ContainmentApi.move(good, room);

    const before = { rail: slot(rail).getAmount().rawValue(), good: slot(good).getAmount().rawValue() };
    const out = await craftAs(dave, {
      recipeRef: 'gin-tonic',
      makerMode: 'self',
      brand: 'crowsfoot',
    });
    expect(out.ok).toBe(true);

    expect(slot(good).getAmount().rawValue()).toBeLessThan(before.good);
    expect(slot(rail).getAmount().rawValue()).toBeCloseTo(before.rail, 6);
  });
});

describe('the technique vocabulary is OPEN — a pack adds a working with no kernel edit', () => {
  // ⭐ The kernel keeps no technique table and no list of words. A trade
  // that presses, churns or steeps authors the working on the instrument
  // that performs it, and the numbers are that row's data. Nothing below
  // exists anywhere in the kernel: `churned` is invented here, exactly as
  // a pack would invent it.
  it('an invented working names the drink and applies its own numbers', async () => {
    ContainmentApi.move(makeGlass(HIGHBALL) as never, room as never);
    ContainmentApi.move(makeHolder(ICE, 5), room);

    const churn = makeStuff(() => new Tool());
    churn.setCapabilities([
      {
        kind: 'churn',
        technique: { name: 'churned', chillK: 5, dilutionL: 0.03, aerated: true },
      },
    ]);
    ContainmentApi.move(churn, room);

    store.recipes!.push({
      recipeId: 'churned-gin',
      name: 'Churned Gin',
      keywords: ['churned-gin'],
      inputSlots: [{ slot: 'base', category: 'gin', minGrade: 'fair', measureL: 0.05 }],
      toolCapabilities: ['churn'],
      outputTemplate: HIGHBALL,
    });
    // Re-warm the catalogue the fixture already stood up — the recipe is
    // new content, not a second singleton.
    await StuffApi.findByTemplatePath<RecipeCatalogue>(
      '/platform/idea/catalogue/RecipeCatalogue',
    )!.warm();

    const out = await craftAs(dave, { recipeRef: 'churned-gin', makerMode: 'self' });
    expect(out.ok).toBe(true);
    if (!out.ok) return;

    const drink = out.output as CraftVessel;
    expect(drink.getTechnique()).toBe('churned');
    // The tool's own dilution landed: 0.05 L of gin + 0.03 L folded in.
    expect(slot(drink).getAmount().rawValue()).toBeCloseTo(0.08, 6);
  });
});

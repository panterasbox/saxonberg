/**
 * ⭐ The cooking MEDIUM — and the reason there is no method table anywhere.
 *
 * A recipe declares what carries its heat (`medium: water | fat`, absent =
 * dry) and how hot it needs to be. Two consequences, both physics:
 *
 *   1. it must actually HAVE an input carrying the medium's tag — you
 *      cannot boil without water;
 *   2. the effective heat is `min(fire, the medium's phase ceiling)` —
 *      water's boiling point, a fat's smoke point.
 *
 * So "boiling cannot brown" is not a rule anybody wrote: a wet recipe
 * demanding 450 K declines for want of heat at an 800 K hearth because the
 * water stops at 373, and the same demand in tallow (smoking at 478) is
 * simply cooked.
 */

import { aromaPath, installAromas } from '../../../../lib/perception/__tests__/aroma-fixtures';
import '../../../../../test-bootstrap';
import { MixinApi } from '../../../../api/mixin';
import { chargeHot, fuelMaterial } from '../../../../lib/fire/__tests__/burner-fuel';
import type { Burner } from '../../../../lib/fire/Burner';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CraftingApi } from '../../../../api/crafting';
import type { CraftRequest } from '../../../../api/crafting';
import { StuffApi } from '../../../../api/stuff';
import { ContainmentApi } from '../../../../api/containment';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { WorldClockApi } from '../../../../api/worldclock';
import { BulkableApi } from '../../../../api/bulk';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { Quantity } from '../../../../lib/quantity';
import Hydrocarbon from '../../material/Hydrocarbon';
import Spirit from '../../material/Spirit';
import { Freshness } from '../../../../lib/material/Freshness';
import Good from '../../../../lib/stuff/Good';
import Provision from '../../../thing/Provision';
import { Recipe } from '../../../../lib/craft/Recipe';
import Oven from '../../../thing/Oven';
import CraftVessel from '../../../thing/CraftVessel';
import GradedReceptacle from '../../../thing/GradedReceptacle';
import RecipeCatalogue from '../../catalogue/RecipeCatalogue';
import { Reserve } from '../../../../lib/reserve/Reserved';
import { Idea } from '../../../../lib/stuff/Idea';
import { ContainerMixin } from '../../../../lib/spatial/Container';
import { ThermalMixin } from '../../../../lib/thermal/Thermal';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { NamedMixin } from '../../../../lib/description/Named';
import { Stuff } from '../../../../lib/stuff/Stuff';
import { BlendLabel } from '../../../../lib/metabolism/BlendLabel';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../../../lib/security/__tests__/test-setup';

/** The commons aroma a smoky fuel or working carries, by path. */
// A fixture aroma stands at its word's synthetic commons path (aroma-fixtures).
const SMOKE = aromaPath('smoke');

class TestRoom extends ContainerMixin(Idea) {
  static _mixinName = 'TestRoomMedium';
}
class TestCook extends ThermalMixin(
  ContainerMixin(NamedMixin(ContainableMixin(Idea))),
) {
  static _mixinName = 'TestCookMedium';
}

const WATER = '/stuff/idea/material/_test/medium-water';
const TALLOW = '/stuff/idea/material/_test/medium-tallow';
const BRINE = '/stuff/idea/material/_test/medium-brine';
const SAND = '/stuff/idea/material/_test/medium-sand';
const BOTH = '/stuff/idea/material/_test/medium-both';
const MEAT = '/stuff/idea/material/_test/medium-meat';
const RAW_BEAN = '/stuff/idea/material/_test/medium-raw-bean';
const SPIRIT = '/stuff/idea/material/_test/medium-spirit';
const RANK_MEAT = '/stuff/idea/material/_test/medium-rank-meat';
const PLAIN_VEG = '/stuff/idea/material/_test/medium-plain-veg';
const DISH_T = '/obj/_test/medium-dish';

let store: Record<string, Record<string, unknown>[]>;
let room: TestRoom;
let cook: TestCook;

function registerMaterial(
  path: string,
  name: string,
  tags: string[],
  edible = false,
): Spirit | Hydrocarbon {
  return makeStuffAtPath(() => {
    // Edible IS composing Edibility; an inedible medium (brine's sibling,
    // sand) is the nearest kind that has the boiling and smoke ceilings
    // without it.
    const m = edible ? new Spirit() : new Hydrocarbon();
    m.setName(name);
    m.setTags(tags);
    return m;
  }, path) as unknown as Spirit | Hydrocarbon;
}

/** A hearth at `burnK` — the fire half of the effective-heat pair. */
function makeHearth(burnK: number): Oven {
  return makeStuff(() => {
    const o = new Oven();
    o.setBurnTemperatureK(burnK);
    // ⭐ A charge in the bed, not a percentage of nothing.
    chargeHot(o as unknown as Stuff & Burner, 40);
    o._setLit(true);
    return o;
  });
}

function makeBottle(materialPath: string, amountL: number): GradedReceptacle {
  const b = makeStuff(() => new GradedReceptacle());
  (b as unknown as { interiorBulk: boolean }).interiorBulk = true;
  (b as unknown as { interiorMaterial: string }).interiorMaterial = materialPath;
  b.setInteriorCapacity(Quantity.of(2, 'L'));
  b.setInteriorAmount(Quantity.of(amountL, 'L'));
  // The batch's grade is its payload's (matter-model-overlaps D2).
  BulkableApi.slotFor(b, undefined)!.setPayload({ grade: 'fair' });
  return b;
}

function makeMeat(): Good {
  const t = makeStuff(() => new Good());
  t.setMass(Quantity.of(0.4, 'kg'));
  t.setMaterial(
    StuffApi.findByTemplatePath<Spirit>(MEAT) as unknown as Spirit,
  );
  return t;
}

async function craftAs(
  principal: Stuff | null,
  req: CraftRequest,
): Promise<Awaited<ReturnType<typeof CraftingApi.craft>>> {
  return ExecutionContextApi.runRoot(null, 'test', () => {
    if (principal) ExecutionContextApi.tagActingAuthor(principal);
    return CraftingApi.craft(req);
  }, { acting: { boundary: 'test' } }) as unknown as Awaited<ReturnType<typeof CraftingApi.craft>>;
}

/** A wet/fat/dry recipe over one meat item, at the demanded heat. */
function recipeRow(
  id: string,
  medium: string,
  requiresHeatK: number,
): Record<string, unknown> {
  const slots: Record<string, unknown>[] = [
    { slot: 'meat', category: 'meat', minGrade: 'fair', kind: 'item', count: 1 },
  ];
  if (medium === 'water') {
    slots.unshift({
      slot: 'water',
      category: 'water',
      minGrade: 'fair',
      kind: 'bulk',
      measureL: 0.5,
    });
  } else if (medium === 'fat') {
    slots.unshift({
      slot: 'fat',
      category: 'fat',
      minGrade: 'fair',
      kind: 'bulk',
      measureL: 0.1,
    });
  } else if (medium) {
    slots.unshift({
      slot: medium,
      category: medium,
      minGrade: 'fair',
      kind: 'bulk',
      measureL: 0.5,
    });
  }
  return {
    recipeId: id,
    name: id,
    keywords: [id],
    inputSlots: slots,
    toolCapabilities: [],
    outputTemplate: DISH_T,
    outputMaterial: '',
    outputAppearance: `a portion of ${id}`,
    baseGradeBand: '',
    requiresHeatK,
    ...(medium ? { medium } : {}),
    outputApplication: 'edible',
    outputPortionL: 0.4,
  };
}

/** A dish over one bean-ish item and one spirit-ish item, at `requiresHeatK`. */
function beanRow(id: string, requiresHeatK: number): Record<string, unknown> {
  return {
    recipeId: id,
    name: id,
    keywords: [id],
    inputSlots: [
      { slot: 'beans', category: 'vegetable', minGrade: 'fair', kind: 'item', count: 1 },
    ],
    toolCapabilities: [],
    outputTemplate: DISH_T,
    outputMaterial: '',
    outputAppearance: `a portion of ${id}`,
    baseGradeBand: '',
    requiresHeatK,
    outputApplication: 'edible',
    outputPortionL: 0.4,
  };
}

beforeEach(async () => {
  store = { recipes: [] };
  StuffApi.clearAll();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>) => {
      if (col === 'documents' && query.kind === 'recipe') {
        return (store['recipes'] ?? []).map((d) => ({
          path: `/generic-objects/recipes/${String(d.recipeId)}`,
          owner: '/generic-objects',
          kind: 'recipe',
          data: d,
        })) as never;
      }
      return (store[col] ?? []) as never;
    },
  );
  WorldClockApi._setNowProviderForTesting(() => 1000);

  // ⚠ Nothing clones here any more: an edible output is CLAIMED from the
  // vessel pool. A clone attempt is now a bug, so the mock says so.
  vi.spyOn(StuffApi, 'clone').mockImplementation(async (path: string) => {
    throw new Error(`unexpected clone ${path}`);
  });

  // ⭐ The two media, with their REAL ceilings — water boils at 373,
  // beef tallow smokes at 478. Everything below follows from these.
  const water = registerMaterial(WATER, 'water', ['liquid', 'water'], true);
  water.setBoilingPoint(Quantity.of(373, 'K'));
  const tallow = registerMaterial(TALLOW, 'tallow', ['liquid', 'fat'], true);
  tallow.setSmokePoint(Quantity.of(478, 'K'));
  registerMaterial(BRINE, 'brine', ['liquid', 'brine']).setBoilingPoint(Quantity.of(374, 'K'));
  registerMaterial(SAND, 'sand', ['liquid', 'sand']);
  const both = registerMaterial(BOTH, 'both', ['liquid', 'both']);
  both.setBoilingPoint(Quantity.of(365, 'K'));
  both.setSmokePoint(Quantity.of(400, 'K'));
  registerMaterial(MEAT, 'stew meat', ['meat'], true);
  // ⭐ The AC9 fixtures — a synthetic raw bean whose lectin is destroyed
  // by boiling, and a synthetic ferment whose alcohol is not. A kernel
  // test never names shipped content, so both are made up; what is real
  // is that ONE of them authors `labileAtK` and the other does not.
  const bean = registerMaterial(RAW_BEAN, 'raw bean', ['vegetable'], true);
  bean.setToxicity([{ type: 'lectin', amount: 400, labileAtK: 360 }]);
  const spirit = registerMaterial(SPIRIT, 'spirit', ['vegetable'], true);
  spirit.setToxicity([{ type: 'alcohol', amount: 30 }]);
  // Its own tag, so the rank-stew recipe cannot accidentally reach for
  // the sound meat standing in the same room.
  const rank = registerMaterial(RANK_MEAT, 'rank meat', ['rank'], true);
  rank.setToxicity([{ type: 'ptomaine', amount: 700 }]);
  registerMaterial(PLAIN_VEG, 'root vegetable', ['vegetable'], true);
  // The generic cooked base every derived edible blend points at.
  registerMaterial('/platform/idea/material/cooked', 'cooked fare', ['food'], true);

  store.recipes!.push(
    recipeRow('wet-simmer', 'water', 373),
    recipeRow('brine-boil', 'brine', 374),
    recipeRow('brine-too-hot', 'brine', 380),
    recipeRow('sand-roast', 'sand', 700),
    // Sand as it is won: a load you carry, not a pour.
    { ...recipeRow('load-roast', 'sand', 700),
      inputSlots: [
        { slot: 'sand', category: 'sand', minGrade: 'fair', kind: 'item', count: 1 },
        { slot: 'meat', category: 'meat', minGrade: 'fair', kind: 'item', count: 1 },
      ] },
    // A crust put through the stones: what lands is what the crust weighed.
    { ...recipeRow('pound-crust', '', 0),
      inputSlots: [{ slot: 'crust', category: 'sand', minGrade: 'fair', kind: 'item', count: 1 }],
      outputApplication: 'bulk', outputMaterial: SAND, massYield: 0.5, outputPortionL: 0 },
    recipeRow('both-under', 'both', 360),
    recipeRow('both-over', 'both', 380),
    recipeRow('wet-browned', 'water', 450), // impossible: water stops at 373
    recipeRow('fried-cutlet', 'fat', 440), // fine in tallow
    recipeRow('scorched-cutlet', 'fat', 500), // past tallow's smoke point
    recipeRow('dry-roast', '', 450), // no medium, no cap
    // AC9: the same two-ingredient dish, cooked hot and cooked cold.
    beanRow('boiled-beans', 373),
    beanRow('warmed-beans', 300),
    { ...recipeRow('rank-stew', 'water', 373),
      inputSlots: [
        { slot: 'water', category: 'water', minGrade: 'fair', kind: 'bulk', measureL: 0.5 },
        { slot: 'meat', category: 'rank', minGrade: 'fair', kind: 'item', count: 1 },
      ] },
  );
  const catalogue = makeStuffAtPath(
    () => new RecipeCatalogue(),
    '/platform/idea/catalogue/RecipeCatalogue',
  );
  await catalogue.warm();

  room = makeStuff(() => new TestRoom());
  cook = makeStuffAtPath(() => new TestCook(), '/obj/_test/medium-cook');
  ContainmentApi.move(cook, room);
  ContainmentApi.move(makeHearth(800), room); // a roaring hearth
  ContainmentApi.move(makeMeat(), room);
  ContainmentApi.move(cleanDish(), room); // the pool the meal is claimed from
});

/** A clean claimable dish at the recipes' output path. */
function cleanDish(): CraftVessel {
  const d = makeStuffAtPath(
    () => new CraftVessel(),
    DISH_T,
  ) as unknown as CraftVessel;
  (d as unknown as { interiorBulk: boolean }).interiorBulk = true;
  d.setInteriorCapacity(Quantity.of(1, 'L'));
  return d;
}

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

describe('an item that is not the food', () => {
  function sandLoad(kg: number): Good {
    const t = makeStuff(() => new Good());
    t.setMass(Quantity.of(kg, 'kg'));
    t.setMaterial(StuffApi.findByTemplatePath<Hydrocarbon>(SAND)!);
    return t;
  }
  const dish = () => StuffApi.findByTemplatePath(DISH_T) as unknown as CraftVessel;

  it('sand carries the heat and is shaken off: the dish is made of the meat alone', async () => {
    ContainmentApi.move(sandLoad(4), room);
    const out = await craftAs(cook, { recipeRef: 'load-roast', makerMode: 'self' });
    expect(out.ok, JSON.stringify(out)).toBe(true);
    expect(dish().getBulkPayload('interior')?.makeup?.map((m) => m.materialPath)).toEqual([MEAT]);
  });

  it('a massYield fills the vessel by what the item weighed, not by a fixed portion', async () => {
    const density = StuffApi.findByTemplatePath<Hydrocarbon>(SAND)!.getDensity().rawValue() || 1000;
    ContainmentApi.move(sandLoad(0.8), room);
    const out = await craftAs(cook, { recipeRef: 'pound-crust', makerMode: 'self' });
    expect(out.ok, JSON.stringify(out)).toBe(true);
    expect(dish().getBulkAmount('interior').rawValue()).toBeCloseTo(0.4 / (density / 1000), 6);
  });

  it('…and a crust bigger than the vessel is refused with nothing spent', async () => {
    const load = sandLoad(40);
    ContainmentApi.move(load, room);
    const out = await craftAs(cook, { recipeRef: 'pound-crust', makerMode: 'self' });
    expect(out).toMatchObject({ ok: false, reason: 'no-glass' });
    expect(load.isDestroyed()).toBe(false);
  });
});

describe('⭐⭐⭐ what the FIRE puts into the work (the fire build, W5)', () => {
  /**
   * Give the hearth in the room a bed of one named fuel. ⭐ The whole
   * mechanism: the smoke in peated malt comes off the fuel, so the SAME
   * recipe over peat and over oak gives two different outputs with one
   * recipe row — and `kiln-malt-peated`, which was `kiln-malt` plus an
   * `imparts:` block plus four turves as an ITEM SLOT, is retired.
   */
  async function stokeHearthWith(mjPerKg: number, imparts: { type: string; amount: number }[]): Promise<void> {
    const fire = [...(room as unknown as { getContents(): unknown[] })
      .getContents()]
      .find((c) => MixinApi.isBurner(c as Stuff)) as unknown as Stuff & Burner;
    const material = fuelMaterial(mjPerKg, `w5-${imparts.length}`);
    installAromas(['smoke']);
    if (imparts.length > 0) await material.setCombustionImparts(imparts);
    const path = material.getTemplatePath()!;
    (fire as unknown as { fuelBed: Record<string, number> }).fuelBed = {
      [path]: 20,
    };
  }

  function smokeIn(outcome: { ok: boolean }): number {
    const dish = StuffApi.findByTemplatePath(DISH_T) as unknown as {
      getBulkPayload(a: 'interior'): { dissolvedAromatics?: { type: string; amount: number }[] } | null;
    } | null;
    expect(outcome.ok).toBe(true);
    const tags = dish?.getBulkPayload('interior')?.dissolvedAromatics ?? [];
    return tags.find((t) => t.type === SMOKE)?.amount ?? 0;
  }

  it('⭐⭐ a smoky fuel puts its smoke into the output', async () => {
    await stokeHearthWith(15, [{ type: SMOKE, amount: 30 }]);
    const outcome = await craftAs(cook, {
      recipeRef: 'dry-roast',
      makerMode: 'self',
    });
    expect(smokeIn(outcome)).toBeCloseTo(30);
  });

  it('⭐⭐ …and the SAME recipe over a clean fuel does not', async () => {
    // The control, and the whole argument: one recipe, two outputs,
    // decided by an act somebody performed at the firebox.
    await stokeHearthWith(16, []);
    const outcome = await craftAs(cook, {
      recipeRef: 'dry-roast',
      makerMode: 'self',
    });
    expect(smokeIn(outcome)).toBe(0);
  });

  it('⭐ a MIXED bed is weighted by mass — half as smoky', async () => {
    const fire = [...(room as unknown as { getContents(): unknown[] })
      .getContents()]
      .find((c) => MixinApi.isBurner(c as Stuff)) as unknown as Stuff & Burner;
    const smoky = fuelMaterial(15, 'w5-mix-smoky');
    installAromas(['smoke']);
    await smoky.setCombustionImparts([{ type: SMOKE, amount: 30 }]);
    const clean = fuelMaterial(16, 'w5-mix-clean');
    (fire as unknown as { fuelBed: Record<string, number> }).fuelBed = {
      [smoky.getTemplatePath()!]: 10,
      [clean.getTemplatePath()!]: 10,
    };
    const outcome = await craftAs(cook, {
      recipeRef: 'dry-roast',
      makerMode: 'self',
    });
    // ⭐ Half the bed, half the smoke. That is the thing a maltster
    // actually controls, and an item slot could never express it.
    expect(smokeIn(outcome)).toBeCloseTo(15);
  });

  it('⚠ a misspelled aroma on a material fails at the SETTER, not silently', async () => {
    // A fuel that quietly imparted nothing would still kiln the barley
    // and the malt would just be unpeated — the silent-wrong-answer
    // shape the recipe `imparts` validator exists for.
    const m = fuelMaterial(15, 'w5-bad');
    installAromas(['smoke']);
    await expect(m.setCombustionImparts([{ type: '/base-library/aromas/smoak', amount: 30 }]))
      .rejects.toThrow(/smoak/);
    await expect(m.setCombustionImparts([{ type: SMOKE, amount: 0 }]))
      .rejects.toThrow(/amount/);
  });
});

describe('the medium caps the effective heat (AC7)', () => {
  it('⭐ water cannot brown: a 450 K wet recipe declines at an 800 K hearth', async () => {
    ContainmentApi.move(makeBottle(WATER, 2), room);
    const outcome = await craftAs(cook, {
      recipeRef: 'wet-browned',
      makerMode: 'self',
    });
    expect(outcome).toMatchObject({
      ok: false,
      reason: 'insufficient-heat',
      detail: '450',
    });
  });

  it('…and the same hearth simmers a 373 K wet recipe without complaint', async () => {
    ContainmentApi.move(makeBottle(WATER, 2), room);
    const outcome = await craftAs(cook, {
      recipeRef: 'wet-simmer',
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
  });

  it('a DRY recipe at the same 450 K is simply cooked — no medium, no cap', async () => {
    const outcome = await craftAs(cook, {
      recipeRef: 'dry-roast',
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
  });
});

describe('a medium is any tag, and its material sets the ceiling', () => {
  it('⭐ brine boils a degree above water, and no hotter', async () => {
    ContainmentApi.move(makeBottle(BRINE, 2), room);
    expect((await craftAs(cook, { recipeRef: 'brine-boil', makerMode: 'self' })).ok).toBe(true);
  });

  it('…and a recipe wanting more than the brine can carry declines', async () => {
    ContainmentApi.move(makeBottle(BRINE, 2), room);
    expect(await craftAs(cook, { recipeRef: 'brine-too-hot', makerMode: 'self' })).toMatchObject({
      ok: false,
      reason: 'insufficient-heat',
    });
  });

  it('sand tabulates no limit, so the fire decides', async () => {
    ContainmentApi.move(makeBottle(SAND, 2), room);
    expect((await craftAs(cook, { recipeRef: 'sand-roast', makerMode: 'self' })).ok).toBe(true);
  });

  it('with both limits tabulated, the lower one is the ceiling', async () => {
    ContainmentApi.move(makeBottle(BOTH, 2), room);
    expect((await craftAs(cook, { recipeRef: 'both-under', makerMode: 'self' })).ok).toBe(true);
  });

  it('…so a recipe between the two limits declines', async () => {
    ContainmentApi.move(makeBottle(BOTH, 2), room);
    expect(await craftAs(cook, { recipeRef: 'both-over', makerMode: 'self' })).toMatchObject({
      ok: false,
      reason: 'insufficient-heat',
    });
  });
});

describe('a fat carries heat past water (AC8)', () => {
  it('⭐ 440 K in tallow succeeds — the same demand water declined', async () => {
    ContainmentApi.move(makeBottle(TALLOW, 1), room);
    const outcome = await craftAs(cook, {
      recipeRef: 'fried-cutlet',
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const slot = BulkableApi.slotFor(outcome.output, undefined)!;
    expect(slot.getAmount().rawValue()).toBeCloseTo(0.4, 6);
  });

  it('…but the smoke point is a real ceiling: 500 K declines even in tallow', async () => {
    ContainmentApi.move(makeBottle(TALLOW, 1), room);
    const outcome = await craftAs(cook, {
      recipeRef: 'scorched-cutlet',
      makerMode: 'self',
    });
    expect(outcome).toMatchObject({
      ok: false,
      reason: 'insufficient-heat',
    });
  });
});

describe('the medium must actually be there', () => {
  it('no water in reach declines diegetically — as a missing input, not a new word', async () => {
    const outcome = await craftAs(cook, {
      recipeRef: 'wet-simmer',
      makerMode: 'self',
    });
    expect(outcome).toMatchObject({
      ok: false,
      reason: 'insufficient-input',
      detail: 'water',
    });
  });

  it('tallow does not stand in for water — the tag is the medium', async () => {
    ContainmentApi.move(makeBottle(TALLOW, 1), room);
    const outcome = await craftAs(cook, {
      recipeRef: 'wet-simmer',
      makerMode: 'self',
    });
    expect(outcome).toMatchObject({ ok: false, reason: 'insufficient-input' });
  });
});

describe('the by-hand build clamps the same way', () => {
  const waterIn = {
    category: 'water',
    materialPath: WATER,
    measureL: 0.5,
    gradeBand: 'fair',
    kind: 'bulk' as const,
    tags: ['liquid', 'water'],
  };
  const meatIn = {
    category: 'meat',
    materialPath: MEAT,
    measureL: 0,
    gradeBand: 'fair',
    kind: 'item' as const,
    count: 1,
    tags: ['meat'],
  };

  function pot(): CraftVessel {
    const v = makeStuff(() => new CraftVessel());
    (v as unknown as { interiorBulk: boolean }).interiorBulk = true;
    v.setInteriorCapacity(Quantity.of(2, 'L'));
    return v;
  }

  it('⭐ a build worked at 800 K over WATER still resolves as the 373 K recipe', async () => {
    // Both wet recipes are covered by this buffer, and "the most
    // heat-demanding satisfied recipe wins" — so without the clamp the
    // browned one would win off the latched heat alone. The water is what
    // says otherwise.
    const outcome = (await ExecutionContextApi.runRoot(null, 'test', () => {
      ExecutionContextApi.tagActingAuthor(cook);
      return CraftingApi.mintFromBuild({
        vessel: pot(),
        contributions: [waterIn, meatIn],
        heatedToK: 800,
      });
    }, { acting: { boundary: 'test' } })) as Awaited<ReturnType<typeof CraftingApi.mintFromBuild>>;
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.recipeId).toBe('wet-simmer');
  });

  it('⭐ the SAME meat with no water banked comes out a dry roast instead', async () => {
    const outcome = (await ExecutionContextApi.runRoot(null, 'test', () => {
      ExecutionContextApi.tagActingAuthor(cook);
      return CraftingApi.mintFromBuild({
        vessel: pot(),
        contributions: [meatIn],
        heatedToK: 800,
      });
    }, { acting: { boundary: 'test' } })) as Awaited<ReturnType<typeof CraftingApi.mintFromBuild>>;
    // Nothing declined and nothing was flagged: the wet recipes simply
    // could not be what happened, and the 450 K dry one could. The medium
    // is an input, so leaving it out changes the DISH.
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.recipeId).toBe('dry-roast');
  });
});

describe('Recipe.fromData validates the medium word', () => {
  const base = {
    recipeId: 'bad',
    inputSlots: [{ slot: 's', category: 'c', minGrade: 'fair' }],
    outputTemplate: '/obj/x',
  };

  it('throws at READ on a medium that could not be a tag', () => {
    expect(() => Recipe.fromData({ ...base, medium: 'Steam Cloud' }, '/test/recipes/bad')).toThrow(
      /medium/,
    );
    expect(() => Recipe.fromData({ ...base, medium: 42 }, '/test/recipes/bad')).toThrow(/medium/);
  });

  it('accepts any tag, and absence', () => {
    expect(Recipe.fromData({ ...base, medium: 'brine' }, '/test/recipes/bad').getMedium()).toBe('brine');
    expect(Recipe.fromData({ ...base, medium: 'water' }, '/test/recipes/bad').getMedium()).toBe(
      'water',
    );
    expect(Recipe.fromData({ ...base, medium: 'fat' }, '/test/recipes/bad').getMedium()).toBe('fat');
    expect(Recipe.fromData(base, '/test/recipes/bad').getMedium()).toBeNull();
    expect(Recipe.fromData({ ...base, medium: '' }, '/test/recipes/bad').getMedium()).toBeNull();
  });
});

describe('the toxin kill is SELECTIVE (AC9)', () => {
  // ⭐ A blend's dose is its parts' servings in the host it is read from
  // (ceramics re-plan R1-D1). These fixtures author no density, so one
  // serving of each is the dial's 0.25 kg fallback; reading the dish as a
  // 0.25 kg host is exactly one serving of its one ingredient, and the
  // assertions below stay about the KILL, not the arithmetic.
  const ONE_SERVING_KG = 0.25;
  function item(materialPath: string): Good {
    const t = makeStuff(() => new Good());
    t.setMass(Quantity.of(0.3, 'kg'));
    t.setMaterial(
      StuffApi.findByTemplatePath<Spirit>(materialPath) as unknown as Spirit,
    );
    ContainmentApi.move(t, room);
    return t;
  }

  it('⭐ a heat-labile dose is destroyed once the working reaches its temperature', async () => {
    item(RAW_BEAN);
    const outcome = await craftAs(cook, {
      recipeRef: 'boiled-beans',
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const payload = BulkableApi.slotFor(outcome.output, undefined)!.getPayload()!;
    expect(new BlendLabel(payload, null).toxicity(ONE_SERVING_KG).find((t) => t.type === 'lectin')).toBeUndefined();
  });

  it('…and survives a working that never got there', async () => {
    item(RAW_BEAN);
    const outcome = await craftAs(cook, {
      recipeRef: 'warmed-beans',
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const payload = BulkableApi.slotFor(outcome.output, undefined)!.getPayload()!;
    expect(new BlendLabel(payload, null).toxicity(ONE_SERVING_KG).find((t) => t.type === 'lectin')?.amount).toBe(400);
  });

  it('⚠ alcohol authors no lability and rides into the pot honestly', async () => {
    item(SPIRIT);
    const outcome = await craftAs(cook, {
      recipeRef: 'boiled-beans',
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const payload = BulkableApi.slotFor(outcome.output, undefined)!.getPayload()!;
    expect(new BlendLabel(payload, null).toxicity(ONE_SERVING_KG).find((t) => t.type === 'alcohol')?.amount).toBe(30);
  });

  it('⚠⚠ cooking spoiled food does NOT un-poison it', async () => {
    // The ptomaine an input already grew authors no lability, because the
    // heat stops the growth and does not destroy the toxin the growth
    // produced. This is the honest-microbiology line the whole selective
    // kill exists to draw.
    const meat = item(RANK_MEAT);
    const meatMaterial = meat.getMaterial()!;
    if (!MixinApi.hasToxicity(meatMaterial)) throw new Error('expected a toxic material');
    expect(meatMaterial.getToxicity()[0]!.labileAtK).toBeUndefined();
    ContainmentApi.move(makeBottle(WATER, 2), room);
    const outcome = await craftAs(cook, {
      recipeRef: 'rank-stew',
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const payload = BulkableApi.slotFor(outcome.output, undefined)!.getPayload()!;
    expect(new BlendLabel(payload, null).toxicity(ONE_SERVING_KG).find((t) => t.type === 'ptomaine')?.amount).toBe(700);
  });
});

describe('the working resets the spoilage load (P4)', () => {
  // ⚠ `Provision`, not a bare `Thing`: the spoilage gauge composes on the
  // one class that IS food by name, not on every Thing.
  function spoiled(materialPath: string, load: number): Provision {
    const t = makeStuff(() => new Provision());
    t.setMass(Quantity.of(0.4, 'kg'));
    t.setMaterial(
      StuffApi.findByTemplatePath<Spirit>(materialPath) as unknown as Spirit,
    );
    t.setMicrobialLoad(load);
    ContainmentApi.move(t, room);
    return t;
  }

  it('⭐ a real cook KILLS what the inputs brought — the dish starts sterile', async () => {
    spoiled(MEAT, 0.7);
    ContainmentApi.move(makeBottle(WATER, 2), room);
    const outcome = await craftAs(cook, {
      recipeRef: 'wet-simmer', // 373 K, over the 333 K kill
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const slot = BulkableApi.slotFor(outcome.output, undefined)!;
    expect(new Freshness(slot).load()).toBe(0);
  });

  it('⭐⭐ the kill leaves the FORMED TOXIN behind — cooked rot is still rot', async () => {
    // Heat destroys the population; it does not destroy what the
    // population already made. Without this the load reset took the
    // derived dose with it and cooking rotten meat produced a clean
    // dinner — the exact free lunch the design says does not exist.
    // ⚠ A vegetable slot, because a sound cut of meat is already standing
    // in this room and `pickItemInputs` would reach for it first — the
    // fixture collision that makes a spoilage assertion read green for
    // the wrong reason.
    spoiled(PLAIN_VEG, 0.9);
    const outcome = await craftAs(cook, {
      recipeRef: 'boiled-beans', // 373 K, over the 333 K kill
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const slot = BulkableApi.slotFor(outcome.output, undefined)!;
    // Sterile — it will keep as long as anything cooked keeps…
    expect(new Freshness(slot).load()).toBe(0);
    // …and poisonous, because it was rotten when it went in.
    // (A portion's worth: this fixture's fare states no density to weigh by.)
    const dose = new BlendLabel(slot.getPayload()!, null).toxicity(0.4).find((t) => t.type === 'ptomaine');
    expect(dose).toBeTruthy();
    expect(dose!.amount).toBeGreaterThan(0);
    // ⚠ And the formed dose authors no lability, so re-heating the
    // leftovers cannot destroy it either.
    expect(dose!.labileAtK).toBeUndefined();
  });

  it('a FRESH cook leaves no formed dose at all', async () => {
    spoiled(PLAIN_VEG, 0);
    const outcome = await craftAs(cook, {
      recipeRef: 'boiled-beans',
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const slot = BulkableApi.slotFor(outcome.output, undefined)!;
    expect(new Freshness(slot).load()).toBe(0);
    expect(
      new BlendLabel(slot.getPayload()!, null).toxicity(slot.getMassKg()).some((t) => t.type === 'ptomaine'),
    ).toBe(false);
  });

  it('⚠ a lazy warm-through resets NOTHING — the load blends through', async () => {
    spoiled(PLAIN_VEG, 0.7);
    const outcome = await craftAs(cook, {
      recipeRef: 'warmed-beans', // 300 K: warm, not cooked
      makerMode: 'self',
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const slot = BulkableApi.slotFor(outcome.output, undefined)!;
    expect(new Freshness(slot).load()).toBeCloseTo(0.7, 4);
  });
});

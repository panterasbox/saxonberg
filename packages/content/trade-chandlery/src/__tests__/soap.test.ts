/**
 * ⭐ Soap with no new verb (cleanliness D24): lye leaches only through ash
 * in a hopper (and spends the ash); fat and lye in the kettle become soap
 * paste and the boil makes soft soap; salt grains it into a curd the frame
 * sets into a bar that cures on a rack. The rows say what, the vessels say
 * when.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';
import Hopper from '../thing/Hopper';
import SoapKettle from '../thing/SoapKettle';
import SoapBar from '../thing/SoapBar';
import Material from '@saxonberg/server/mud/lib/material/Material';
import Alkali from '@saxonberg/server/mud/platform/idea/material/Alkali';
import Good from '@saxonberg/server/mud/lib/stuff/Good';
import { BulkableApi } from '@saxonberg/server/mud/api/bulk';
import { rememberShipped } from '@saxonberg/server/mud/lib/maturation/__tests__/profiles';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import {
  makeStuff,
  makeStuffAtPath,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { CompositionMixin } from '@saxonberg/server/mud/lib/material/Composition';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { LyeStrength } from '@saxonberg/server/mud/lib/cleanliness/LyeStrength';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import Ash from '@saxonberg/content-trade-fuel/src/thing/Ash';
import WorldClockRegistry from '@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { EventApi } from '@saxonberg/server/mud/api/event';
import EventRegistry from '@saxonberg/server/mud/platform/idea/registry/EventRegistry';
import { TemplatePaths } from '@saxonberg/server/mud/lib/paths';

/** ⭐ The leach percolates over half a game day (cordage W7): a clock to run it on. */
let now = 1_000_000;
function clock(): void {
  now = 1_000_000;
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => now);
  WorldClockApi.setScale(1);
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
    makeStuffAtPath(() => new WorldClockRegistry(), TemplatePaths.worldClockRegistry);
  }
  // A heap's percolation wake is host-bound: it listens for its host's
  // destruct, which needs the event registry (crowded-rooms D8).
  EventApi._setRegistryForTesting(
    makeStuffAtPath(() => new EventRegistry(), '/platform/idea/registry/EventRegistry'),
  );
}
/** Let the water work down through the ash: a game day passes (the provider is real ms at scale 1). */
function aDay(): void {
  // THROUGH the clock, so each heap's wake fires at its due time
  // (crowded-rooms D8) — nobody has to read the hopper for the ash to come
  // through.
  WorldClockApi._advanceForTesting(86_400_000);
  now += 86_400_000;
}

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', 'content', 'trade', 'chandlery');
const row = (rel: string): { class: string; data: Record<string, unknown> } =>
  YAML.parse(readFileSync(join(ROOT, rel), 'utf8'));
/** A document (load-on-use W4): the file IS the data. */
const rowDoc = (rel: string): Record<string, unknown> => YAML.parse(readFileSync(join(ROOT, rel), 'utf8'));

let seq = 0;
function material(tags: string[], path = `/stuff/idea/material/_soap/${seq++}`): Material {
  return makeStuffAtPath(() => {
    const m = new Material();
    m.setName(path);
    m.setTags(tags);
    return m;
  }, path);
}

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

describe('the hopper (lye from ash)', () => {
  it('water in an EMPTY hopper is just water', () => {
    const h = makeStuff(() => new Hopper());
    expect(h.matchProfile(material(['liquid', 'water']))).toBeNull();
  });

  it('⭐ water through ash runs the lye-leach — and the ash is spent once the water is through', async () => {
    // The profile row is not loaded here: what is asked for is what counts.
    const need = vi.spyOn(BulkableApi.maturationProfiles(), 'need').mockReturnValue(null as never);
    installV1QuantityMarshallers();
    clock();
    const h = makeStuff(() => new Hopper());
    const water = material(['liquid', 'water']);
    h.setInteriorCapacity(Quantity.of(20, 'L'));
    // The shipped order: the ash in first, then the water.
    const ash = makeStuff(() => new Ash());
    ash.setMaterial(material(['organic', 'potash']));
    ash.setMass(Quantity.of(2, 'kg'));
    ContainmentApi.move(ash, h);
    h.setBulkMaterial('interior', water);
    h.setBulkAmount('interior', Quantity.of(10, 'L'));
    const destruct = vi.spyOn(StuffApi, 'destruct');
    vi.spyOn(StuffApi, 'clone').mockImplementation(async () => makeStuff(() => new Good()) as never);
    h.matchProfile(water);
    expect(need).toHaveBeenCalledWith('/trade/chandlery/maturation-profiles/lye-leach');
    // ⭐ Not yet: the water has only just been poured on.
    h.getBulkAmount('interior');
    await new Promise((r) => setTimeout(r, 0));
    expect(destruct).not.toHaveBeenCalledWith(ash);
    aDay();
    h.getBulkAmount('interior');
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(destruct).toHaveBeenCalledWith(ash);
  });
});

describe('⭐ idea-rows W3: the shipped wood ash is an Alkali, and the hopper still leaches it', () => {
  it('a heap of the real ash row runs the lye-leach — the hopper reads the potash tag, never the class', () => {
    const need = vi.spyOn(BulkableApi.maturationProfiles(), 'need').mockReturnValue(null as never);
    installV1QuantityMarshallers();
    clock();
    const ashRow = YAML.parse(
      readFileSync(join(HERE, '..', '..', '..', 'base-library', 'content', 'stuff', 'idea', 'material', 'organic', 'ash.yaml'), 'utf8'),
    ) as { class: string; data: { tags: string[] } };
    expect(ashRow.class).toBe('/platform/idea/material/Alkali');
    const h = makeStuff(() => new Hopper());
    h.setInteriorCapacity(Quantity.of(20, 'L'));
    const heap = makeStuff(() => new Ash());
    heap.setMaterial(
      makeStuffAtPath(() => {
        const m = new Alkali();
        m.setName('ash');
        m.setTags(ashRow.data.tags);
        return m;
      }, '/stuff/idea/material/organic/ash'),
    );
    heap.setMass(Quantity.of(2, 'kg'));
    ContainmentApi.move(heap, h);
    const water = material(['liquid', 'water']);
    h.setBulkMaterial('interior', water);
    h.setBulkAmount('interior', Quantity.of(10, 'L'));
    vi.spyOn(StuffApi, 'clone').mockImplementation(async () => makeStuff(() => new Good()) as never);
    h.matchProfile(water);
    expect(need).toHaveBeenCalledWith('/trade/chandlery/maturation-profiles/lye-leach');
  });
});

describe('the kettle (soap from fat and lye)', () => {
  it('⭐ lye poured on fat — and salt on soft soap — are the kettle\'s transforms', () => {
    const k = makeStuff(() => Object.assign(new SoapKettle(), { slakesTo: '/trade/chandlery/idea/material/milk-of-lime' }) /* its row's fields (load-on-use W8) */);
    const fat = material(['liquid', 'fat']);
    vi.spyOn(k, 'getBulkMaterial').mockReturnValue(fat);
    const lye = material(['liquid', 'caustic', 'lye']);
    expect(k.classifyForeignPour(lye, '')).toBe('transform');
    const rekey = vi.spyOn(k, 'rekeyBatch').mockImplementation(() => {});
    k.applyForeignPour('transform', '', 1, lye);
    expect(rekey).toHaveBeenCalledWith('/trade/chandlery/idea/material/soap-paste');

    vi.spyOn(k, 'getBulkMaterial').mockReturnValue(material(['liquid', 'soap', 'soft-soap']));
    const salt = material(['solid', 'food', 'salt']);
    expect(k.classifyForeignPour(salt, '')).toBe('transform');
    k.applyForeignPour('transform', '', 1, salt);
    expect(rekey).toHaveBeenLastCalledWith('/trade/chandlery/idea/material/hard-soap-curd');
  });

  it('anything else is the shipped maturation\'s question', () => {
    const k = makeStuff(() => Object.assign(new SoapKettle(), { slakesTo: '/trade/chandlery/idea/material/milk-of-lime' }) /* its row's fields (load-on-use W8) */);
    vi.spyOn(k, 'getBulkMaterial').mockReturnValue(material(['liquid', 'water']));
    expect(k.classifyForeignPour(material(['liquid', 'lye']), '')).toBeNull();
  });
});

describe('the rows say what', () => {
  it('saponification: soap paste at the boil → soft soap, with glycerin lees', () => {
    const p = rowDoc('../../maturation-profiles/saponification.yaml');
    expect(p).toMatchObject({
      inputCategory: 'soap-paste',
      mechanism: 'chemical',
      productMaterial: '/trade/chandlery/idea/material/soft-soap',
      leesMaterial: '/trade/chandlery/idea/material/glycerin',
    });
    expect(p.stallBelowK as number).toBeGreaterThan(340);
  });

  it('the frame is a kernel Mould whose cast is the bar; the curd drains into hard soap', () => {
    const f = row('thing/soap-frame.yaml');
    expect(f.class).toBe('/platform/thing/Mould');
    expect(f.data.castTemplate).toBe('/trade/chandlery/thing/soap-bar');
    const curd = row('idea/material/hard-soap-curd.yaml').data;
    expect((curd.drainSetting as { becomes: string }).becomes).toBe(
      '/trade/chandlery/idea/material/hard-soap',
    );
    expect(row('idea/material/hard-soap.yaml').data.seasoningDays).toBe(28);
  });

  it('lye eats protein and tissue — never `organic` or `textile` (rubber stays out of it)', () => {
    const lye = YAML.parse(
      readFileSync(join(ROOT, '../../../../trade-fuel/content/trade/fuel/idea/material/lye.yaml'), 'utf8'),
    ).data as Record<string, unknown>;
    expect(lye.corrosiveTo).toEqual(['protein', 'tissue']);
  });
});

describe('the bar cures', () => {
  it('⭐ a green bar reads harsh; a cured one mild', () => {
    const b = makeStuff(() => new SoapBar());
    expect(b.seasonPhrase(0.05)).toMatch(/take the skin off you/);
    expect(b.seasonPhrase(1)).toMatch(/mild/);
  });
});

/** A heap of ash that says its own strength and percolates: trade-fuel's `Ash`. */
const TestAsh = Ash;
const POTASH = '/stuff/idea/material/mineral/potash';

describe('⭐⭐ the leach is DERIVED: ash, passes, hardness (potash D6)', () => {
  // The shipped order: the ash goes in (`heap`), THEN the liquor (`fill`).
  function hopperOf(): Hopper {
    installV1QuantityMarshallers();
    clock();
    const h = makeStuff(() => new Hopper());
    h.setInteriorCapacity(Quantity.of(40, 'L'));
    return h;
  }
  function fill(h: Hopper, litres: number, liquor: Material, payload: Record<string, number> = {}): void {
    h.setBulkMaterial('interior', liquor);
    h.setBulkAmount('interior', Quantity.of(litres, 'L'));
    h.setBulkPayload('interior', payload);
  }
  function heap(h: Hopper, kg: number, strength: number): Ash {
    const a = makeStuff(() => new TestAsh());
    a.setMaterial(material(['organic', 'potash']));
    a.setMass(Quantity.of(kg, 'kg'));
    a.setMakeup([{ materialPath: POTASH, fraction: strength }]);
    ContainmentApi.move(a, h);
    return a;
  }
  function leach(h: Hopper, liquor: Material): number {
    vi.spyOn(BulkableApi.maturationProfiles(), 'need').mockReturnValue(null as never);
    vi.spyOn(StuffApi, 'clone').mockImplementation(async () => makeStuff(() => new Good()) as never);
    h.matchProfile(liquor);
    // ⭐ It percolates (cordage W7): the strength is what the water has
    // carried down by the time somebody reads the hopper.
    aDay();
    h.getBulkAmount('interior');
    return h.getBulkPayload('interior')?.dissolvedSolidsKgPerL ?? 0;
  }

  it('⭐ 3 kg of oak ash in 20 L of rain gives a WEAK lye; a second pass makes it soap strength', () => {
    const rain = material(['liquid', 'water']);
    const h = hopperOf();
    heap(h, 3, 0.15);
    fill(h, 20, rain, { hardnessDgh: 1 });
    const first = leach(h, rain);
    expect(first).toBeCloseTo((0.45 / 20) * 0.96, 6);
    expect(new LyeStrength(first).band()).toBe('weak');
    // The LYE is graded by its strength — its payload (D2), not the hopper.
    expect(h.getBulkPayload('interior')?.grade).toBe('fair');

    // The lye, drawn off and poured back through fresh ash.
    const lye = material(['liquid', 'caustic', 'alkali', 'lye']);
    const again = hopperOf();
    heap(again, 3, 0.15);
    fill(again, 20, lye, { hardnessDgh: 1, dissolvedSolidsKgPerL: first });
    const second = leach(again, lye);
    expect(second).toBeCloseTo(first * 2, 6);
    expect(new LyeStrength(second).band()).toBe('soap-strength');
    expect(again.getBulkPayload('interior')?.grade).toBe('fine');
  });

  it('⭐ river water (12 °dH) makes a lye about half as strong as rain', () => {
    const water = material(['liquid', 'water']);
    const rain = hopperOf();
    heap(rain, 3, 0.15);
    fill(rain, 20, water, { hardnessDgh: 1 });
    const soft = leach(rain, water);
    vi.restoreAllMocks();
    const river = hopperOf();
    heap(river, 3, 0.15);
    fill(river, 20, water, { hardnessDgh: 12 });
    const hard = leach(river, water);
    expect(hard).toBeCloseTo((0.45 / 20) * 0.52, 6);
    expect(hard / soft).toBeLessThan(0.6);
  });

  it('⭐ beech ash makes a stronger lye than pine ash, mass for mass (AC 3)', () => {
    const water = material(['liquid', 'water']);
    const beech = hopperOf();
    heap(beech, 4, 0.18);
    fill(beech, 20, water);
    const strong = leach(beech, water);
    vi.restoreAllMocks();
    const pine = hopperOf();
    heap(pine, 4, 0.08);
    fill(pine, 20, water);
    expect(leach(pine, water)).toBeLessThan(strong);
  });

  it('⭐ the heaps are SPENT, not lost — each leaves spent ash in the hopper', async () => {
    const water = material(['liquid', 'water']);
    const h = hopperOf();
    const a = heap(h, 3, 0.15);
    fill(h, 20, water);
    const destruct = vi.spyOn(StuffApi, 'destruct');
    const clone = vi.spyOn(StuffApi, 'clone').mockImplementation(async () => makeStuff(() => new Good()) as never);
    vi.spyOn(BulkableApi.maturationProfiles(), 'need').mockReturnValue(null as never);
    h.matchProfile(water);
    aDay();
    h.getBulkAmount('interior');
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(clone).toHaveBeenCalledWith('/trade/fuel/thing/spent-ash', undefined, { madeFrom: [a] });
    expect(destruct).toHaveBeenCalledWith(a);
  });

  it('a lye with no ash under it is just lye', () => {
    const lye = material(['liquid', 'caustic', 'alkali', 'lye']);
    const h = hopperOf();
    fill(h, 20, lye, { dissolvedSolidsKgPerL: 0.02 });
    expect(h.matchProfile(lye)).toBeNull();
    expect(h.getBulkPayload('interior')?.dissolvedSolidsKgPerL).toBe(0.02);
  });
});

describe('⭐⭐ lime in the kettle: slaking, causticizing, hard soap direct (potash D14)', () => {
  const rekeyOf = (k: SoapKettle) => vi.spyOn(k, 'rekeyBatch').mockImplementation(() => {});

  it('⭐ water on quicklime slakes it — heat into the kettle, milk of lime, no batch', async () => {
    installV1QuantityMarshallers();
    const k = makeStuff(() => Object.assign(new SoapKettle(), { slakesTo: '/trade/chandlery/idea/material/milk-of-lime' }) /* its row's fields (load-on-use W8) */);
    const lime = makeStuff(() => new Good());
    lime.setMaterial(material(['mineral', 'caustic', 'alkali', 'liming', 'stabilizer']));
    lime.setMass(Quantity.of(2, 'kg'));
    ContainmentApi.move(lime, k);
    const heat = vi.spyOn(k, 'depositHeat');
    const rekey = rekeyOf(k);
    const destruct = vi.spyOn(StuffApi, 'destruct');
    expect(k.matchProfile(material(['liquid', 'water']))).toBeNull();
    expect(heat).toHaveBeenCalledWith(2 * 1.15e6);
    expect(rekey).toHaveBeenCalledWith('/trade/chandlery/idea/material/milk-of-lime');
    expect(destruct).toHaveBeenCalledWith(lime);
  });

  it('water with no lime in the kettle is the shipped question', () => {
    const k = makeStuff(() => Object.assign(new SoapKettle(), { slakesTo: '/trade/chandlery/idea/material/milk-of-lime' }) /* its row's fields (load-on-use W8) */);
    const rekey = rekeyOf(k);
    k.matchProfile(material(['liquid', 'water']));
    expect(rekey).not.toHaveBeenCalled();
  });

  it('⭐ lye and milk of lime, either way round, make caustic lye', () => {
    const k = makeStuff(() => Object.assign(new SoapKettle(), { slakesTo: '/trade/chandlery/idea/material/milk-of-lime' }) /* its row's fields (load-on-use W8) */);
    const rekey = rekeyOf(k);
    const lye = material(['liquid', 'caustic', 'alkali', 'lye']);
    const milk = material(['liquid', 'caustic', 'alkali', 'slaked-lime']);
    vi.spyOn(k, 'getBulkMaterial').mockReturnValue(lye);
    expect(k.classifyForeignPour(milk, '')).toBe('transform');
    k.applyForeignPour('transform', '', 1, milk);
    expect(rekey).toHaveBeenLastCalledWith('/trade/chandlery/idea/material/caustic-lye');
    vi.spyOn(k, 'getBulkMaterial').mockReturnValue(milk);
    k.applyForeignPour('transform', '', 1, lye);
    expect(rekey).toHaveBeenLastCalledWith('/trade/chandlery/idea/material/caustic-lye');
  });

  it('⭐⭐ fat and CAUSTIC lye make the hard-soap paste; fat and plain lye still make soft', () => {
    const k = makeStuff(() => Object.assign(new SoapKettle(), { slakesTo: '/trade/chandlery/idea/material/milk-of-lime' }) /* its row's fields (load-on-use W8) */);
    const rekey = rekeyOf(k);
    vi.spyOn(k, 'getBulkMaterial').mockReturnValue(material(['liquid', 'fat']));
    k.applyForeignPour('transform', '', 1, material(['liquid', 'caustic', 'alkali', 'lye', 'caustic-lye']));
    expect(rekey).toHaveBeenLastCalledWith('/trade/chandlery/idea/material/hard-soap-paste');
    k.applyForeignPour('transform', '', 1, material(['liquid', 'caustic', 'alkali', 'lye']));
    expect(rekey).toHaveBeenLastCalledWith('/trade/chandlery/idea/material/soap-paste');
  });

  it('the caustic paste boils to the curd the frame already sets — no salt', () => {
    const p = rowDoc('../../maturation-profiles/saponification-caustic.yaml');
    expect(p.inputCategory).toBe('hard-soap-paste');
    expect(p.productMaterial).toBe('/trade/chandlery/idea/material/hard-soap-curd');
    // ⚠ The paste's thermal fields are soap paste's exactly, so the kettle
    // at the boil behaves as the cleanliness drive proved.
    const soft = row('idea/material/soap-paste.yaml').data;
    const hard = row('idea/material/hard-soap-paste.yaml').data;
    for (const f of ['specificHeat', 'meltingPoint', 'boilingPoint', 'density']) expect(hard[f]).toBe(soft[f]);
  });
});

describe('⭐ ash put into liquor already in the hopper leaches too (the drive)', () => {
  // The shipped leach profile, resident as a hopper's `onCreate` leaves it
  // (load-on-use W4: every profile loads with the first maturing vessel).
  beforeEach(() => void rememberShipped('/trade/chandlery/maturation-profiles/lye-leach'));
  it('a heap put into a lye adds its alkali as the lye works down through it', () => {
    installV1QuantityMarshallers();
    clock();
    const h = makeStuff(() => new Hopper());
    const lye = material(['liquid', 'caustic', 'alkali', 'lye']);
    h.setInteriorCapacity(Quantity.of(20, 'L'));
    h.setBulkMaterial('interior', lye);
    h.setBulkAmount('interior', Quantity.of(10, 'L'));
    h.setBulkPayload('interior', { dissolvedSolidsKgPerL: 0.02 });
    vi.spyOn(StuffApi, 'clone').mockImplementation(async () => makeStuff(() => new Good()) as never);
    const a = makeStuff(() => new TestAsh());
    a.setMaterial(material(['organic', 'potash']));
    a.setMass(Quantity.of(2, 'kg'));
    a.setMakeup([{ materialPath: POTASH, fraction: 0.15 }]);
    ContainmentApi.move(a, h);
    aDay();
    h.getBulkAmount('interior');
    expect(h.getBulkPayload('interior')?.dissolvedSolidsKgPerL).toBeCloseTo(0.02 + 0.03, 6);
  });

  it('a heap put into water re-keys the batch so the leach runs', () => {
    installV1QuantityMarshallers();
    clock();
    const h = makeStuff(() => new Hopper());
    const water = material(['liquid', 'water']);
    h.setInteriorCapacity(Quantity.of(20, 'L'));
    h.setBulkMaterial('interior', water);
    h.setBulkAmount('interior', Quantity.of(10, 'L'));
    const rekey = vi.spyOn(h, 'rekeyBatch').mockImplementation(() => {});
    const a = makeStuff(() => new Good());
    a.setMaterial(material(['organic', 'potash']));
    ContainmentApi.move(a, h);
    expect(rekey).toHaveBeenCalledWith(water.getTemplatePath());
  });
});

/**
 * check-producers — each arm FIRES on its broken shape and stays quiet on the
 * sound one (the shipped-broken-gate clause), and the two chains that shipped
 * broken are caught on the real rows with their fixes taken back out.
 */

import { describe, it, expect } from 'vitest';
import { checkProducers, readWorld, seedsHad, type MaterialFacts, type Process, type RecipeFacts, type World } from '../check-producers';

const mat = (tags: string[], over: Partial<MaterialFacts> = {}): MaterialFacts => ({
  tags, food: true, nutrients: [], nutrientAmounts: {}, ...over,
});
const root = (material: string, shape: 'bulk' | 'item'): Process => ({ by: `the ${material}`, needs: [], makes: [{ material, shape }] });
const recipe = (id: string, slots: [string, 'bulk' | 'item'][], over: Partial<RecipeFacts> = {}): RecipeFacts => ({
  id, media: [], makesFood: true, blendWords: [], slots: slots.map(([tag, shape]) => ({ slot: tag, tag, shape })), ...over,
});
const world = (over: Partial<World>): World => ({ materials: new Map(), processes: [], recipes: [], seeds: [], ...over });
const lines = (w: World): string[] => checkProducers(w).map((f) => `${f.arm} ${f.recipe}/${f.slot}: ${f.why}`);

const BARLEY = new Map([['/m/barley', mat(['barley'])], ['/m/steeped', mat(['steeped'])], ['/m/malt', mat(['malt'])]]);
const STEEP: Process = { by: 'steep', needs: [{ tag: 'barley', shape: 'item' }], makes: [{ material: '/m/steeped', shape: 'bulk' }] };
const KILN: Process = { by: 'kiln', needs: [{ tag: 'steeped', shape: 'bulk' }], makes: [{ material: '/m/malt', shape: 'bulk' }] };

describe('check-producers', () => {
  it('passes a chain that starts at a plant', () => {
    expect(lines(world({
      materials: BARLEY,
      processes: [KILN, STEEP, root('/m/barley', 'item')],
      recipes: [recipe('mash', [['malt', 'bulk']])],
    }))).toEqual([]);
  });

  it('A — a tag nothing makes, naming the process that cannot start', () => {
    const w = world({ materials: BARLEY, processes: [KILN, STEEP], recipes: [recipe('mash', [['malt', 'bulk']])] });
    expect(lines(w)).toEqual(['A mash/malt: made only by a process that cannot start: kiln wants steeped (bulk)']);
    expect(lines(world({ recipes: [recipe('mash', [['malt', 'bulk']])] }))).toEqual(["A mash/malt: no material carries 'malt'"]);
  });

  it('A — a cycle with no outside entry never starts, and one with an entry does', () => {
    const materials = new Map([['/m/sour', mat(['sour'])], ['/m/seed', mat(['seed'])]]);
    const cycle: Process[] = [
      { by: 'feed', needs: [{ tag: 'sour', shape: 'bulk' }], makes: [{ material: '/m/seed', shape: 'bulk' }] },
      { by: 'grow', needs: [{ tag: 'seed', shape: 'bulk' }], makes: [{ material: '/m/sour', shape: 'bulk' }] },
    ];
    const recipes = [recipe('loaf', [['sour', 'bulk']])];
    expect(lines(world({ materials, processes: cycle, recipes }))).toEqual([
      'A loaf/sour: made only by a process that cannot start: grow wants seed (bulk)',
    ]);
    expect(lines(world({ materials, processes: [...cycle, root('/m/seed', 'bulk')], recipes }))).toEqual([]);
  });

  it('A — a medium no slot can hold', () => {
    const base = { materials: new Map([['/m/water', mat(['water'])], ['/m/fat', mat(['fat'])]]), processes: [root('/m/water', 'bulk'), root('/m/fat', 'item')] };
    expect(lines(world({ ...base, recipes: [recipe('pudding', [['fat', 'item']], { media: ['water'] })] }))[0]).toMatch(/^A pudding\/\(medium\)/);
    expect(lines(world({ ...base, recipes: [recipe('pudding', [['fat', 'item'], ['water', 'bulk']], { media: ['water'] })] }))).toEqual([]);
  });

  it('A — a maker that goes by the word and pours a nameless blend; a glass of it is a serve', () => {
    const materials = new Map([['/m/sugar', mat(['sugar'])], ['/m/syrup', mat(['syrup', 'maple'])]]);
    const processes = [root('/m/sugar', 'bulk'), root('/m/syrup', 'bulk')];
    const daiquiri = recipe('daiquiri', [['syrup', 'bulk']]);
    const at = (r: RecipeFacts) => lines(world({ materials, processes, recipes: [daiquiri, r] }));
    expect(at(recipe('simple-syrup', [['sugar', 'bulk']], { blendWords: ['syrup'] }))[0]).toMatch(/^A simple-syrup\/\(output\): goes by 'syrup'/);
    expect(at(recipe('glass-of-maple', [['maple', 'bulk']], { blendWords: ['syrup'] }))).toEqual([]);
    expect(at(recipe('simple-syrup', [['sugar', 'bulk']]))).toEqual([]);
  });

  it('A — every choice a recipe leaves the cook is made by something, a named dish included', () => {
    const materials = new Map([
      ['/m/fat', mat(['fat'])], ['/m/suet', mat(['suet'])], ['/m/egg', mat(['egg'])], ['recipe:broth', mat(['recipe:broth'])],
    ]);
    const pudding = recipe('pudding', [['fat', 'item'], ['suet', 'item'], ['recipe:broth', 'bulk']], { media: ['water'] });
    const broth = recipe('broth', [], { media: ['water'] });
    const boil: Process = { by: 'broth', needs: [{ anyOf: ['bone', 'suet'], shape: 'item' }], makes: [{ material: 'recipe:broth', shape: 'bulk' }] };
    const at = (...processes: Process[]) => lines(world({ materials, processes, recipes: [pudding, broth] })).filter((l) => l.includes(' pudding/'));
    expect(at(root('/m/fat', 'item'), root('/m/suet', 'item'), boil)).toEqual([]);
    expect(at(root('/m/fat', 'item'), boil)).toEqual([
      'A pudding/suet: nothing makes suet',
      'A pudding/recipe:broth: made only by a process that cannot start: broth wants bone or suet (item)',
    ]);
  });

  it('S — made, but only in the other shape', () => {
    expect(lines(world({ materials: BARLEY, processes: [root('/m/barley', 'item')], recipes: [recipe('steep', [['barley', 'bulk']])] }))).toEqual([
      'S steep/barley: made only as item: barley',
    ]);
  });

  it('T — a food recipe filled by what is not food; a medium is exempt, and so is a recipe that makes no food', () => {
    const materials = new Map([['/m/salt', mat(['salt'])], ['/m/saltpeter', mat(['salt'], { food: false })]]);
    const processes = [root('/m/salt', 'item'), root('/m/saltpeter', 'item')];
    const at = (over: Partial<RecipeFacts>) => lines(world({ materials, processes, recipes: [recipe('dough', [['salt', 'item']], over)] }));
    expect(at({})).toEqual(['T dough/salt: /m/saltpeter carries the tag and is not food']);
    expect(at({ media: ['salt'] })).toEqual([]);
    expect(at({ makesFood: false })).toEqual([]);
  });

  it('N — a nutrient with no amount; a stated zero is an amount', () => {
    const food = (nutrientAmounts: Record<string, number>) => world({ materials: new Map([['/m/jam', mat(['jam'], { nutrients: ['sugar'], nutrientAmounts })]]) });
    expect(lines(food({}))).toEqual(['N /m/jam/nutrients: listed with no amount']);
    expect(lines(food({ sugar: 0 }))).toEqual([]);
  });

  it('C — a seed nobody sells and no plant drops', () => {
    expect(lines(world({ seeds: [{ path: '/s/leek', had: false }, { path: '/s/oat', had: true }] }))).toEqual([
      'C /s/leek/seed: nobody sells it and no plant standing in the world drops it',
    ]);
  });

  it('C — a seed only its own plant drops is had by nobody, until the plant stands somewhere or the seed is sold', () => {
    const crop = [
      { path: '/t/plant', data: { seedTemplatePath: '/t/seed' } },
      { path: '/t/seed', data: { growsIntoPath: '/t/plant' } },
    ];
    expect([...seedsHad(crop)]).toEqual([]);
    expect([...seedsHad([...crop, { path: '/t/field', data: { props: [{ template: '/t/plant' }] } }])]).toEqual(['/t/seed']);
    expect([...seedsHad([...crop, { path: '/t/shop', data: { stockLines: [{ itemTemplatePath: '/t/seed' }] } }])]).toEqual(['/t/seed']);
  });

  describe('on the shipped rows', () => {
    const shipped = readWorld();
    /** The shipped world with one recipe's slot asked for in the other shape. */
    const asBulk = (id: string, tag: string): World => ({
      ...shipped,
      recipes: shipped.recipes.map((r) => r.id !== id ? r : { ...r, slots: r.slots.map((s) => s.tag === tag ? { ...s, shape: 'bulk' as const } : s) }),
    });

    it('reads a world, not an empty one', () => {
      expect(shipped.recipes.length).toBeGreaterThan(150);
      expect(shipped.processes.length).toBeGreaterThan(300);
      expect(shipped.seeds.length).toBeGreaterThan(20);
    });

    it('barley poured is caught, and malts as shipped', () => {
      expect(lines(asBulk('steep-barley', 'barley'))).toContain('S steep-barley/barley: made only as item: barley-grain');
      expect(lines(shipped).some((l) => l.includes('steep-barley'))).toBe(false);
    });

    it('syrup with no substance named is caught, and is stock as shipped', () => {
      const nameless = { ...shipped, recipes: shipped.recipes.map((r) => r.id !== 'simple-syrup' ? r : { ...r, blendWords: ['syrup'] }) };
      expect(lines(nameless).some((l) => l.startsWith('A simple-syrup/(output)'))).toBe(true);
      expect(lines(shipped).some((l) => l.includes('simple-syrup/(output)'))).toBe(false);
    });

    it('a counter is not a producer: a shop line is no process, whatever it sells', () => {
      expect(shipped.processes.length).toBeGreaterThan(0);
      expect(shipped.processes.filter((p) => /\/(counter|stock)$/.test(p.by))).toEqual([]);
    });
  }, 120_000);
});

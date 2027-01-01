/**
 * The mouth: a tongue with strengths, the one liking read, and the persistent
 * records. The act itself runs in the wire drive.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { soilBody } from '../../cleanliness/__tests__/soil-fixtures';
import { installAromas, aromaPath } from '../../perception/__tests__/aroma-fixtures';
import { seedKernelContentStore } from '../../security/__tests__/test-setup';
import { Smell } from '../../perception/Smell';
import { TASTE_THRESHOLDS } from '../../perception/Flavor';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../quantity';
import { CraftingApi } from '../../../api/crafting';
import Flask from '../../../platform/thing/Flask';
import Water from '../../../platform/idea/material/Water';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import RecipeCatalogue from '../../../platform/idea/catalogue/RecipeCatalogue';
import SolidFood from '../../../platform/idea/material/SolidFood';
import { Recipe } from '../../craft/Recipe';
import { buildAllModalities } from '../../perception/modalities/__tests__/test-helpers';
import type { Stuff } from '../../stuff/Stuff';

let now = 5000;
beforeEach(() => {
  seedKernelContentStore();
  installAromas([{ word: 'rot', liking: { peak: 1.5, width: 2, valence: -1 } }, 'grain']);
  now = 5000;
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** A body with its born draw at the center, so the curve reads plainly. */
function mouth() {
  const body = soilBody();
  vi.spyOn(body, 'getIdentityPath').mockReturnValue('/x/plain');
  return body;
}

const taste = (type: string, gPerKg: number) => ({
  type,
  ou: gPerKg / TASTE_THRESHOLDS[type]!,
});
const flavor = (...tastes: { type: string; ou: number }[]) => ({
  tastes,
  sensations: [],
  aromas: Smell.ZERO,
});

describe('the tongue', () => {
  it('a pinch and a handful are far apart', () => {
    const body = mouth();
    expect(body.tongue(flavor(taste('salty', 2))).tastePhrases()[0]).toMatch(/barely|faintly/);
    expect(body.tongue(flavor(taste('salty', 250))).tastePhrases()[0]).toMatch(/overpoweringly/);
  });

  it('a little bitter cuts through a lot of sugar', () => {
    const body = mouth();
    const phrases = body
      .tongue(flavor(taste('sweet', 100), taste('bitter', 0.05)))
      .tastePhrases();
    expect(phrases.join()).toMatch(/bitter/);
  });

  it('below threshold nobody reads it', () => {
    expect(mouth().tongue(flavor({ type: 'sweet', ou: 0.1 })).tastes).toEqual([]);
  });
});

describe('liking', () => {
  const full = (body: ReturnType<typeof mouth>) =>
    vi.spyOn(body, 'getReserve').mockReturnValue({
      capacity: Quantity.of(100, 'kcal' as never),
      current: Quantity.of(100, 'kcal' as never),
    } as never);

  it('too salty is the same curve past its peak, and reads badly to both', () => {
    const a = mouth();
    const b = soilBody();
    vi.spyOn(b, 'getIdentityPath').mockReturnValue('/x/other');
    full(a);
    full(b);
    expect(a.liking([taste('salty', 250)]).score).toBeLessThan(-0.2);
    expect(b.liking([taste('salty', 250)]).score).toBeLessThan(-0.2);
    expect(a.liking([taste('salty', 6)]).score).toBeGreaterThan(0.2);
  });

  it('everyone agrees about a rotten one', () => {
    const a = mouth();
    full(a);
    expect(a.liking([{ type: aromaPath('rot'), ou: 3000 }]).word).toBe('revolting');
  });

  it('two people born apart read one soup apart', () => {
    const scores = ['/x/a', '/x/b', '/x/c', '/x/d', '/x/e'].map((id) => {
      const body = soilBody();
      vi.spyOn(body, 'getIdentityPath').mockReturnValue(id);
      full(body);
      return body.liking([taste('umami', 5)]).score;
    });
    expect(new Set(scores).size).toBeGreaterThan(1);
  });

  it('⭐ they like a dish or they don’t, whatever its notes come to: the same taste under two names, and thirty strangers', () => {
    // Several notes average out what a mouth was born to make of each: by the notes alone five newcomers in a row
    // read the bar's four drinks in the same four words (the blocking drive, step 19).
    const notes = [taste('sour', 3), taste('bitter', 0.05), taste('sweet', 6)];
    const people = Array.from({ length: 30 }, (_, i) => {
      const body = soilBody();
      vi.spyOn(body, 'getIdentityPath').mockReturnValue(`/x/stranger-${i}`);
      full(body);
      return body;
    });
    const read = (key: string): number[] => people.map((b) => b.liking(notes, { foodKey: key }).score);
    const [red, white] = [read('/r/glass-of-red'), read('/r/glass-of-white')];
    expect(read('/r/glass-of-red')).toEqual(red);
    const apart = red.map((x, i) => x - white[i]!);
    expect(Math.max(...apart)).toBeGreaterThan(0.1);
    expect(Math.min(...apart)).toBeLessThan(-0.1);
    // Nobody has feelings about water.
    expect(new Set(people.map((b) => b.liking([], { foodKey: '/m/water' }).word))).toEqual(new Set(['indifferent']));
  });

  describe('⭐ tastes come from parents', () => {
    const LOCI = ['taste:sour', 'liking:sour', 'liking:dish:/r/blue-cheese', 'nose:/x/tar'];
    /** So many bodies, each somebody, of these two parents or of nobody anyone recorded. */
    const people = (n: number, tastes?: (locus: string) => readonly [number, number] | null) =>
      Array.from({ length: n }, (_, i) => {
        const body = soilBody();
        vi.spyOn(body, 'getIdentityPath').mockReturnValue(`/x/child-${i}`);
        if (tastes) {
          const size = { stature: 1.7, foot: 0.26 };
          vi.spyOn(body, 'bodyHeritage').mockReturnValue({ parents: [size, size], offsets: tastes });
        }
        return body;
      });
    const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
    const deviation = (xs: number[]): number => Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)));

    it('strangers differ by as much as they ever did', () => {
      const all = people(1500);
      for (const locus of LOCI) {
        // Every note's was a flat draw as wide as 0.3 either way, until 2026-12-28.
        const now = all.map((b) => b.bornOffset(locus, 0.173));
        expect(deviation(now), locus).toBeGreaterThan(0.95 * (0.3 / Math.sqrt(3)));
        expect(deviation(now), locus).toBeLessThan(1.05 * (0.3 / Math.sqrt(3)));
        expect(Math.abs(mean(now)), locus).toBeLessThan(0.02);
        expect(Math.max(...now.map(Math.abs)), locus).toBeLessThan(0.75);
      }
    });

    it('⭐⭐ two who love a dish have children who mostly do, two who hate it the other way, and no child is a copy', () => {
      const of = (a: number, b: number): number[] =>
        people(400, (l) => (l === LOCI[2] ? [a, b] : null)).map((b_) => b_.bornOffset(LOCI[2]!, 0.173));
      const [lovers, haters, unlike] = [of(0.4, 0.4), of(-0.4, -0.4), of(0.4, 0)];
      expect(mean(lovers)).toBeGreaterThan(0.15);
      expect(mean(lovers)).toBeLessThan(0.25); // half of it is not inherited
      expect(mean(haters)).toBeLessThan(-0.15);
      expect(mean(unlike)).toBeGreaterThan(0.05);
      expect(mean(unlike)).toBeLessThan(0.15);
      expect(lovers).not.toContain(0.4);
      expect(new Set(lovers).size).toBe(lovers.length);
    });

    it('what nobody recorded of the parents is drawn as anybody’s is, and a nose is inherited the same way', () => {
      const [orphan] = people(1);
      const [child] = people(1, (l) => (l === 'nose:/x/tar' ? [0.3, 0.3] : null));
      expect(child!.bornOffset('taste:sour', 0.29)).toBe(orphan!.bornOffset('taste:sour', 0.29));
      expect(child!.bornSensitivity('/x/tar')).not.toBe(orphan!.bornSensitivity('/x/tar'));
      expect(mean(people(400, () => [0.3, 0.3]).map((b) => b.bornSensitivity('/x/tar')))).toBeGreaterThan(0.1);
    });

    it('a kind whose people are born alike is ordinary, whatever its parents were', () => {
      const [body] = people(1, () => [0.4, 0.4]);
      vi.spyOn(body!, 'palateSpread').mockReturnValue(0);
      expect(body!.bornOffset('taste:sour', 0.29)).toBe(0);
    });
  });

  it('hunger lifts a plain meal', () => {
    const body = mouth();
    full(body);
    const plain = [taste('bitter', 0.01)];
    const fed = body.liking(plain).score;
    vi.spyOn(body, 'getReserve').mockReturnValue({
      capacity: Quantity.of(100, 'kcal' as never),
      current: Quantity.of(5, 'kcal' as never),
    } as never);
    expect(body.liking(plain).score).toBeGreaterThan(fed + 0.3);
    expect(body.hungerRaises()).toBe(true);
  });

  it('⭐ too much salt is not made up for by a good stew, nor by hunger; too much lime is, by sugar', () => {
    const body = mouth();
    full(body);
    const stew = [taste('umami', 20), taste('sweet', 20)];
    const seasoned = body.liking([...stew, taste('salty', 8)]).score;
    const at = [30, 50, 100].map((ou) => body.liking([...stew, taste('salty', ou)]).score);
    expect(seasoned).toBeGreaterThan(at[0]!);
    expect(at).toEqual([...at].sort((a, b) => b - a));
    expect(at[2]).toBeLessThan(-0.2);
    expect(body.liking([taste('sweet', 100), taste('sour', 12)]).score).toBeGreaterThan(0.2);
  });

  it('exposure raises liking, up to its cap', () => {
    const body = mouth();
    full(body);
    // Strong and vile, so nothing here is bland and nothing is at the top of the scale.
    const bitter = [taste('bitter', 0.5), { type: aromaPath('rot'), ou: 200 }];
    const before = body.liking(bitter).score;
    for (let i = 0; i < 40; i++) body.recordExposure(bitter, { at: now - (39 - i) * 7200 });
    const after = body.liking(bitter).score;
    expect(after - before).toBeCloseTo(0.3, 1);
  });

  it('an aversion reads nothing until symptoms arrive', () => {
    const body = mouth();
    full(body);
    const soup = [taste('umami', 5)];
    body.recordAversion('stew', now + 100);
    expect(body.liking(soup, { foodKey: 'stew' }).score).toBeGreaterThan(-0.6);
    now += 200;
    expect(body.liking(soup, { foodKey: 'stew' }).score).toBeLessThanOrEqual(-0.6);
    expect(body.liking(soup, { foodKey: 'other' }).score).toBeGreaterThan(-0.6);
  });

  it('the records are bounded', () => {
    const body = mouth();
    for (let i = 0; i < 80; i++) {
      now += 1;
      body.recordExposure([{ type: `w${i}`, ou: 1 }]);
      body.recordAversion(`f${i}`, now);
    }
    expect(Object.keys(body.getExposures())).toHaveLength(64);
    expect(Object.keys(body.getAversions())).toHaveLength(32);
  });
});

/** A body that has just eaten: its own reading, with no hunger in it. */
function fed(id = '/x/plain') {
  const body = soilBody();
  vi.spyOn(body, 'getIdentityPath').mockReturnValue(id);
  vi.spyOn(body, 'getReserve').mockReturnValue(null as never);
  return body;
}
const HOUR = 3600;
const DAY = 86_400;
const stew = [taste('umami', 5), taste('salty', 6), taste('sweet', 60)];

describe('⭐ blandness', () => {
  it('a little of something nice is a little nice; a loaf has all it needs', () => {
    const body = fed();
    const faint = body.liking([taste('sweet', 12)]).score;
    const full = body.liking([...stew, { type: aromaPath('grain'), ou: 40 }]).score;
    expect(faint).toBeGreaterThan(0);
    expect(faint).toBeLessThan(0.3);
    expect(full).toBeGreaterThan(0.6);
  });

  it('it is a want and not a fault: water is indifferent, and a faint bad taste is as bad as it was', () => {
    const body = fed();
    expect(body.liking([]).word).toBe('indifferent');
    expect(body.liking([taste('bitter', 0.01)]).score).toBeLessThan(0);
  });
});

describe('⭐ lived: a taste is acquired, fades, and palls', () => {
  it('one thing counts once a game hour, however many bites', () => {
    const body = fed();
    for (let i = 0; i < 10; i++) {
      body.recordExposure(stew, { dish: 'hearty-stew', helping: i === 0 ? 1 : 0 });
      now += 60;
    }
    expect(body.getExposures()['dish:hearty-stew']!.n).toBe(1);
    expect(body.getExposures()['salty']!.n).toBe(1);
    now += HOUR;
    body.recordExposure(stew, { dish: 'hearty-stew' });
    expect(body.getExposures()['dish:hearty-stew']!.n).toBeCloseTo(2, 2);
  });

  it('half of it is gone in twenty-eight days', () => {
    const body = fed();
    for (let i = 0; i < 8; i++) body.recordExposure([], { dish: 'x', at: now - (7 - i) * HOUR });
    const fresh = body.expectedLiking('x');
    now += 28 * DAY;
    const later = body.expectedLiking('x');
    now += 3600 * DAY;
    const never = body.expectedLiking('x');
    expect(fresh - never).toBeCloseTo(0.24, 2);
    expect(later - never).toBeCloseTo(0.12, 2);
  });

  it('the same dish five times running is plainly worse, and good again the next day', () => {
    const body = fed();
    const read = () => body.liking(stew, { foodKey: 'hearty-stew' }).score;
    const first = read();
    const reads: number[] = [];
    for (let i = 0; i < 5; i++) {
      reads.push(read());
      body.recordExposure(stew, { dish: 'hearty-stew', helping: 1 });
      now += 300;
    }
    expect(reads[1]!).toBeGreaterThanOrEqual(first - 0.01);
    expect(reads[4]!).toBeLessThan(first - 0.3);
    now += DAY;
    expect(read()).toBeGreaterThan(first - 0.05);
  });

  it('⭐ somebody born adoring it tires of it too: too much comes off delicious, not off how far past it they were', () => {
    // The blocking drive, step 22: six flatbreads running, every one of them delicious.
    const body = fed();
    vi.spyOn(body as unknown as { bornFondness(): number }, 'bornFondness').mockReturnValue(1);
    const read = () => body.liking(stew, { foodKey: 'hearty-stew' });
    expect(read()).toMatchObject({ score: 1, word: 'delicious' });
    for (let i = 0; i < 5; i++) {
      body.recordExposure(stew, { dish: 'hearty-stew', helping: 1 });
      now += 300;
    }
    expect(read().word).toBe('good');
    expect(body.expectedLiking('hearty-stew')).toBeLessThan(0.6);
    now += DAY;
    expect(read().word).toBe('delicious');
  });

  it('nobody tires of it by tasting it; nor of water, which nobody grows fond of either', () => {
    buildAllModalities();
    const body = fed();
    const cup = makeStuff(() => new Flask());
    cup.interiorBulk = true;
    cup.setInteriorCapacity(Quantity.of(2, 'L'));
    cup.setBulkMaterial('interior', makeStuffAtPath(() => new Water(), '/x/idea/material/water') as unknown as Water);
    cup.setBulkAmount('interior', Quantity.of(1, 'L'));
    for (let i = 0; i < 9; i++) expect(body.takeMouthful(cup)!.liking.word).toBe('indifferent');
    expect(body.getExposures()).toEqual({});
    for (let i = 0; i < 9; i++) body.recordExposure(stew, { dish: 'hearty-stew', helping: 0 });
    expect(body.getExposures()['dish:hearty-stew']!.run).toBe(0);
  });

  it('eaten in good company it grows on them faster', () => {
    const alone = fed();
    const together = fed();
    alone.recordExposure(stew, { dish: 'red-pizza' });
    together.recordExposure(stew, { dish: 'red-pizza' });
    together.rememberFondly('red-pizza');
    expect(together.expectedLiking('red-pizza')).toBeGreaterThan(alone.expectedLiking('red-pizza') + 0.02);
  });
});

describe('⭐⭐ raised', () => {
  const CHEESE = '/x/idea/material/hold-cheese';
  const RICE = '/x/idea/material/rice';
  /** A cheese a stranger to it finds hard going. */
  const cheese = [taste('salty', 3), taste('bitter', 0.06), taste('umami', 4)];

  beforeEach(() => {
    buildAllModalities();
    const catalogue = makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue');
    vi.spyOn(catalogue, 'getRecipeAt').mockImplementation((path: string) =>
      path === '/x/recipes/flatbread'
        ? Recipe.fromData({ inputSlots: [{ category: 'x', measureL: 1 }], outputTemplate: '/x', outputMaterial: RICE, imparts: [{ type: aromaPath('smoke'), amount: 5 }] }, path)
        : null,
    );
    installAromas([{ word: 'smoke', threshold: 0.1 }]);
    const food = (path: string, tastes: { type: string; amount: number }[]) => {
      const m = makeStuffAtPath(() => new SolidFood(), path);
      m.setTastes(tastes);
    };
    food(CHEESE, [{ type: 'salty', amount: 3 }, { type: 'bitter', amount: 0.06 }, { type: 'umami', amount: 4 }]);
    food(RICE, [{ type: 'sweet', amount: 20 }]);
  });

  it('a childhood is the dishes and what was in them, once, and names nothing else', async () => {
    const body = fed();
    await body.seedChildhood([CHEESE, '/x/recipes/flatbread']);
    expect(Object.keys(body.getChildhood()).sort()).toEqual(
      ['bitter', 'dish:flatbread', `dish:${CHEESE}`, 'salty', 'sweet', 'umami', aromaPath('smoke')].sort(),
    );
    const kept = body.getChildhood();
    now += 40 * DAY;
    await body.seedChildhood([RICE]);
    expect(body.getChildhood()).toBe(kept);
  });

  it('the fewer the foods, the fonder: a hold feeds its children five things, a port fourteen', async () => {
    const narrow = fed();
    const broad = fed();
    await narrow.seedChildhood([CHEESE]);
    await broad.seedChildhood([CHEESE, ...Array.from({ length: 9 }, () => RICE)]);
    expect(narrow.getChildhood()[`dish:${CHEESE}`]!.n).toBe(50);
    expect(broad.getChildhood()[`dish:${CHEESE}`]!.n).toBe(5);
  });

  it('a food this world does not have is skipped, and said', async () => {
    const said = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const body = fed();
    await body.seedChildhood(['/nowhere/idea/material/ghost-cheese', CHEESE]);
    expect(Object.keys(body.getChildhood())).toContain(`dish:${CHEESE}`);
    expect(said.mock.calls.join()).toMatch(/ghost-cheese/);
  });

  it('⭐ a stranger to it comes to like it in a month, and is still not somebody raised on it', async () => {
    const stranger = fed();
    const native = fed();
    await stranger.seedChildhood([RICE]);
    await native.seedChildhood([CHEESE]);
    const read = (body: ReturnType<typeof fed>) => body.liking(cheese, { foodKey: CHEESE }).score;
    const dayOne = read(stranger);
    expect(read(native)).toBeGreaterThan(dayOne + 0.2);
    for (let i = 0; i < 28; i++) stranger.recordExposure(cheese, { dish: CHEESE, helping: 1, at: now + i * DAY });
    now += 28 * DAY;
    expect(read(stranger)).toBeGreaterThan(dayOne + 0.2);
    // Whoever was raised on it still has it a year after leaving.
    now += 200 * DAY;
    expect(read(native)).toBeGreaterThan(read(stranger) + 0.15);
  });
});

describe('what somebody expects of a dish', () => {
  it('last time it was good or it was not, and that is what they go by', () => {
    const body = fed();
    vi.spyOn(body, 'palateSpread').mockReturnValue(0); // ordinary: what it was born making of either is no part of this
    body.recordExposure([], { dish: 'martini', liked: 0.7 });
    body.recordExposure([], { dish: 'coffee', liked: 0.06 });
    expect(body.expectedLiking('martini')).toBeGreaterThan(body.expectedLiking('coffee') + 0.5);
  });

  it('never had it: a hunch of their own, the same each time and not everybody’s', () => {
    const hunches = ['/x/a', '/x/b', '/x/c'].map((id) => fed(id).expectedLiking('negroni'));
    expect(new Set(hunches).size).toBe(3);
    expect(fed('/x/a').expectedLiking('negroni')).toBe(hunches[0]);
  });

  it('a favorite is worth more, and what made them ill is worth nothing', () => {
    const plain = fed();
    const devotee = fed();
    devotee.setFavorites(['/goods/cuisine/recipes/cocktail/negroni']);
    expect(devotee.expectedLiking('negroni')).toBeCloseTo(plain.expectedLiking('negroni') + 0.3);
    devotee.recordAversion('negroni', now);
    expect(devotee.expectedLiking('negroni')).toBeLessThanOrEqual(-0.6);
    expect(() => devotee.setFavorites(['negroni'])).toThrow(/paths/);
  });
});

describe('what a palate reads of the making (matter-model-overlaps D2)', () => {
  /** A flask holding `payload` — a batch in any vessel. */
  function batch(payload: Record<string, unknown>): Flask {
    const water = makeStuffAtPath(() => {
      const m = new Water();
      m.setName('whiskey');
      m.setDensity(Quantity.of(950, 'kg/m³'));
      return m;
    }, '/nature/idea/material/_palate/whiskey');
    const flask = makeStuff(() => new Flask());
    flask.interiorBulk = true;
    flask.setInteriorCapacity(Quantity.of(2, 'L'));
    flask.setBulkMaterial('interior', water as unknown as Water);
    flask.setBulkAmount('interior', Quantity.of(1, 'L'));
    flask.setBulkPayload('interior', payload as never);
    return flask;
  }
  const detailsOf = (body: ReturnType<typeof mouth>, food: Stuff) =>
    (body as unknown as { detailsOf(f: Stuff): { gradeBand: string | null } }).detailsOf(food);

  it('⭐ a batch made by no recipe (a still’s cut) reads its grade to any mouth, as it does to the eye (found by the drive)', () => {
    const body = mouth();
    expect(detailsOf(body, batch({ grade: 'poor', maker: '/x/distiller' })).gradeBand).toBe('poor');
  });

  it('a recipe’s batch reads its grade only to a palate proficient in the recipe’s discipline', () => {
    const body = mouth();
    vi.spyOn(CraftingApi, 'blendDiscipline').mockReturnValue('distilling');
    expect(detailsOf(body, batch({ grade: 'poor', recipeId: 'vat-whiskey' })).gradeBand).toBeNull();
  });
});

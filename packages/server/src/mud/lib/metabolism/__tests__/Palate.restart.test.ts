/**
 * What an authored character has learned to like lasts until a restart, and no
 * longer (food and drink R27): made again from the row, it is raised again and has
 * eaten nothing. Nothing of a palate is written anywhere by this door.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Cast from '../../../platform/agent/Cast';
import RecipeCatalogue from '../../../platform/idea/catalogue/RecipeCatalogue';
import SolidFood from '../../../platform/idea/material/SolidFood';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { buildAllModalities } from '../../perception/modalities/__tests__/test-helpers';
import { Quantity } from '../../quantity';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';

const TOLLA = '/world/_test/agent/tolla';
const CHEESE = '/x/idea/material/hold-cheese';
const DAY = 86_400;
let now: number;

/** What a palate needs about it to have been raised on anything. */
function world(): void {
  buildAllModalities();
  const catalogue = makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue');
  vi.spyOn(catalogue, 'getRecipeAt').mockReturnValue(null);
  makeStuffAtPath(() => new SolidFood(), CHEESE).setTastes([{ type: 'salty', amount: 20 }]);
}
async function mint(raisedOn: readonly string[]): Promise<Cast> {
  const body = makeStuffAtPath(() => new Cast(), TOLLA);
  await body.seedChildhood(raisedOn);
  return body;
}

beforeEach(() => {
  now = 5000;
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
  world();
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐⭐ what an NPC learns is hers until a restart', () => {
  it('a restart takes back what she learned, and leaves what she was born, raised and authored with', async () => {
    const body = await mint([CHEESE]);
    const born = body.bornOffset('taste:bitter', 1);
    body.recordExposure([{ type: 'bitter', ou: 9 }], { dish: 'negroni', liked: 0.7, helping: 1 });
    body.recordAversion('oysters', now);
    const raised = body.expectedLiking(CHEESE);
    StuffApi.clearAll();
    world();
    now += 400 * DAY;
    const again = await mint([CHEESE]);
    expect([again.getExposures(), again.getAversions()]).toEqual([{}, {}]);
    expect(again.bornOffset('taste:bitter', 1)).toBe(born);
    // ⭐ As far from her childhood as on the day the row first made her: the same
    // meals, once, neither faded by the year the world has been up nor added to.
    expect(again.expectedLiking(CHEESE)).toBeCloseTo(raised, 10);
    expect(again.getChildhood()[`dish:${CHEESE}`]).toEqual({ n: 50, at: now });
  });

  it('raised twice in one life, she keeps the childhood she had', async () => {
    const body = await mint([CHEESE]);
    now += 40 * DAY;
    await body.seedChildhood([CHEESE]);
    expect(body.getChildhood()[`dish:${CHEESE}`]).toEqual({ n: 50, at: 5000 });
  });

  it('it holds sixty-four things eaten, and forty-eight of childhood', async () => {
    const body = await mint([]);
    for (let i = 0; i < 90; i++) {
      now += 10;
      body.recordExposure([{ type: `w${i}`, ou: 9 }]);
    }
    expect(Object.keys(body.getExposures())).toHaveLength(64);
    const foods = Array.from({ length: 60 }, (_, i) => `/x/idea/material/food-${i}`);
    for (const path of foods) makeStuffAtPath(() => new SolidFood(), path);
    await body.seedChildhood(foods);
    expect(Object.keys(body.getChildhood())).toHaveLength(48);
  });
});

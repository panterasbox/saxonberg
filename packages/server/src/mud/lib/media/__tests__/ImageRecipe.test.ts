/**
 * ImageRecipe — what made an image, as data (species D18, plan N15). A
 * recipe states only its own parts and extends its parent's at read,
 * parent-first, never flattened into the stored record.
 */

import { describe, it, expect } from 'vitest';
import { ImageRecipe } from '../ImageRecipe';
import { MediaAsset } from '../MediaAsset';

const plate = new ImageRecipe({
  pen: 'a natural-history plate after Audubon',
  subjectFacts: { kind: 'a lambret', size: 'cat-sized' },
  marks: ['the tail rings glow'],
  model: 'gpt-image-2.6-sunburst',
  size: '1024x1024',
  quality: 'high',
});

describe('ImageRecipe.resolve — parent-first', () => {
  it('⭐ a child states only its own parts and inherits the rest', () => {
    const pilot = new ImageRecipe({
      pen: 'school of Art Deco',
      marks: ['a notched left ear'],
      references: ['species/lambret.png'],
    });
    const r = pilot.resolve([plate]);
    // The nearer scalar wins; the unstated ones come from the plate.
    expect(r.pen).toBe('school of Art Deco');
    expect(r.model).toBe('gpt-image-2.6-sunburst');
    expect(r.size).toBe('1024x1024');
    // Facts are the plate's; marks accumulate, the ancestor's first.
    expect(r.subjectFacts).toEqual({ kind: 'a lambret', size: 'cat-sized' });
    expect(r.marks).toEqual(['the tail rings glow', 'a notched left ear']);
    expect(r.references).toEqual(['species/lambret.png']);
  });

  it('walks a chain nearest-first and lays the farthest down first', () => {
    const pilot = new ImageRecipe({ pen: 'deco', subjectFacts: { size: 'large for one' } });
    const later = new ImageRecipe({ marks: ['in winter'], quality: 'medium' });
    const r = later.resolve([pilot, plate]);
    expect(r.pen).toBe('deco');
    expect(r.quality).toBe('medium');
    expect(r.subjectFacts).toEqual({ kind: 'a lambret', size: 'large for one' });
    expect(r.marks).toEqual(['the tail rings glow', 'in winter']);
  });

  it('⚠ never flattens: resolving changes neither the child nor the chain', () => {
    const pilot = new ImageRecipe({ marks: ['a notched left ear'] });
    pilot.resolve([plate]);
    expect(pilot.toData()).toEqual({ marks: ['a notched left ear'] });
    expect(plate.toData().marks).toEqual(['the tail rings glow']);
  });

  it('a root resolves to itself', () => {
    expect(plate.resolve([]).toData()).toEqual(plate.toData());
  });
});

describe('a recipe is validated as it is built (P3)', () => {
  it('throws on an unknown part', () => {
    expect(() => new ImageRecipe({ prompt: 'x' } as never)).toThrow(/unknown part/);
  });
  it('throws on a scalar that is not words, and a list that is not strings', () => {
    expect(() => new ImageRecipe({ pen: 3 } as never)).toThrow(/'pen' must be a string/);
    expect(() => new ImageRecipe({ marks: 'scar' } as never)).toThrow(/'marks' must be a list/);
    expect(() => new ImageRecipe({ subjectFacts: { size: 2 } } as never)).toThrow(/subject fact 'size'/);
  });
});

describe('MediaAsset carries depicts, the recipe and its parent', () => {
  it('stores the recipe as data and builds the value on read', () => {
    const rec = new MediaAsset();
    rec.key = 'species/lambret.png';
    rec.depicts = '/stuff/idea/species/lambret';
    rec.setRecipe(plate);
    expect(rec.recipe).toEqual(plate.toData());
    expect(rec.getRecipe()?.pen).toBe(plate.pen);
    expect(rec.recipeParent).toBe('');
  });

  it('⚠ a malformed recipe throws at the setter', () => {
    const rec = new MediaAsset();
    expect(() => rec.setRecipe({ style: 'deco' } as never)).toThrow(/unknown part/);
  });
});

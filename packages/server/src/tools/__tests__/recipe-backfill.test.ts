/**
 * The species plates' backfill (species W7, D18; G13): every species row
 * that carries an illustration has a record in the backfill, saying what it
 * depicts — that row — and the recipe it was made from, which validates as
 * an `ImageRecipe`. What `ILLUSTRATE_SKIP_IMAGE=1` writes to `media_assets`.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { MediaAsset } from '../../mud/lib/media/MediaAsset';
import backfill from '../recipes/species-2026-12-12.json' with { type: 'json' };

const SPECIES_ROOT = fileURLToPath(
  new URL('../../../../content/species-and-names/content/', import.meta.url),
);

/** Every species row under the pack's `stuff/idea/species/` tree. */
function speciesRows(dir = join(SPECIES_ROOT, 'stuff/idea/species')): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...speciesRows(p));
    else if (name.endsWith('.yaml')) out.push(p);
  }
  return out;
}

const assets = (backfill as { assets: Record<string, { depicts: string; recipe: unknown }> }).assets;

describe('⭐ the species plates backfill', () => {
  const illustrated = speciesRows()
    .map((file) => ({
      path: '/' + relative(SPECIES_ROOT, file).replace(/\.yaml$/, ''),
      key: (parse(readFileSync(file, 'utf8')) as { data?: { illustration?: string } }).data?.illustration,
    }))
    .filter((r): r is { path: string; key: string } => typeof r.key === 'string');

  it('there are species portraits to cover', () => {
    expect(illustrated.length).toBeGreaterThanOrEqual(14);
  });

  it.each(illustrated.map((r) => [r.key, r]))('%s has a record that depicts its row and a recipe', (_key, row) => {
    const entry = assets[row.key];
    expect(entry, `no backfill record for ${row.key}`).toBeDefined();
    expect(entry!.depicts).toBe(row.path);
    const rec = new MediaAsset();
    rec.key = row.key;
    rec.depicts = entry!.depicts;
    rec.setRecipe(entry!.recipe as never);
    const recipe = rec.getRecipe()!;
    expect(recipe.pen).toBeTruthy();
    expect(recipe.subjectFacts?.kind).toBeTruthy();
    expect(recipe.model).toBeTruthy();
    expect(rec.recipeParent).toBe('');
  });

  it('⚠ no image is presented as another node\'s — each key is one row\'s own', () => {
    const keys = illustrated.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('the human portrait\'s recipe — the first image that knows what made it', () => {
    const human = assets['species/sapiens.png']!;
    expect(human.depicts).toMatch(/\/homo\/sapiens$/);
    expect(JSON.stringify(human.recipe)).toContain('an adult human');
  });
});

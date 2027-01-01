/**
 * Roster test — confirms the slim demonstrative biome inventory.
 *
 * The seed roster is deliberately small (like Material's 10 leaves
 * or Species's 4 kingdom Clades + 4 leaves) — just enough to prove
 * out the substrate without committing to specific content
 * decisions that should be made by content teams later.
 *
 * Each shipped template earns its place by demonstrating a
 * substrate property:
 *
 *   /nature/idea/biome/                        FolderZone     ← admin root
 *   /nature/idea/biome/universe                Biome          ← inheritance root
 *   /nature/idea/biome/outdoor/                FolderZone     ← admin sub-tree
 *   /nature/idea/biome/outdoor/baseline        SkyExposedBiome
 *   /nature/idea/biome/outdoor/meadow          SkyExposedBiome ← 3-deep chain
 *   /nature/idea/biome/indoor/                 FolderZone
 *   /nature/idea/biome/indoor/baseline         Biome
 *
 * (The two cafeteria rows were deleted by the rubber build: no place named
 * them, and a glass roof is now a place's own `roof:`, never a biome.)
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { rowFile, packFiles } from '../../../../../scripts/pack-roots';

const ROOT = '/nature/idea/biome';

interface BiomeSeed {
  class: string;
  /** The parent row's path — a top-level key now, not a data field. */
  extends?: string;
  data?: Record<string, unknown>;
}

function loadSeed(at: string): BiomeSeed {
  return YAML.parse(readFileSync(rowFile(`${ROOT}/${at}`), 'utf-8')) as BiomeSeed;
}

describe('Biome roster — slim demonstrative inventory', () => {
  it('the /nature/idea/biome folder template is a FolderZone', () => {
    const seed = YAML.parse(
      readFileSync(rowFile(ROOT), 'utf-8'),
    ) as BiomeSeed;
    expect(seed.class).toBe('/platform/idea/zone/FolderZone');
  });

  it('sub-folders for sub-team scoping are FolderZones', () => {
    for (const f of ['outdoor', 'indoor']) {
      expect(loadSeed(f).class).toBe('/platform/idea/zone/FolderZone');
    }
  });

  it('universe is the inheritance root with all five defaults and no parent', () => {
    const seed = loadSeed('universe');
    expect(seed.class).toBe('/platform/idea/Biome');
    const d = seed.data ?? {};
    expect(seed.extends).toBeUndefined();
    expect(d._defaultTemperature).toBeDefined();
    expect(d._defaultPressure).toBeDefined();
    expect(d._defaultHumidity).toBeDefined();
    expect(d._defaultGravity).toBeDefined();
    expect(d._defaultAtmosphere).toBe('air');
  });

  it('outdoor/baseline is SkyExposed and extends universe', () => {
    const seed = loadSeed('outdoor/baseline');
    expect(seed.class).toBe('/platform/idea/SkyExposedBiome');
    expect(seed.extends).toBe('/nature/idea/biome/universe');
  });

  it('outdoor/meadow is SkyExposed and extends outdoor/baseline (3-deep chain)', () => {
    const seed = loadSeed('outdoor/meadow');
    // Its class is outdoor/baseline's, inherited — not restated (agent-rows W1).
    expect(seed.class).toBeUndefined();
    expect(seed.extends).toBe('/nature/idea/biome/outdoor/baseline');
  });

  it('indoor/baseline is plain Biome and extends universe', () => {
    const seed = loadSeed('indoor/baseline');
    // Plain Biome is the universe's class, inherited — not restated (agent-rows W1).
    expect(seed.class).toBeUndefined();
    expect(loadSeed('universe').class).toBe('/platform/idea/Biome');
    expect(seed.extends).toBe('/nature/idea/biome/universe');
  });

  it('no other biome seeds have crept in (slim roster discipline)', () => {
    // Anchors the roster shape so future authors don't accidentally
    // poison the demonstrative set. Materials / Species follow the
    // same pattern: a curated handful of leaves that prove out the
    // substrate, not a content roster.
    const expected = new Set([
      'universe',
      'outdoor',
      'outdoor/baseline',
      'outdoor/meadow',
      'indoor',
      'indoor/baseline',
      // The wood's, and the water's: nature has every biome, whoever's place names it.
      'outdoor/woodland',
      'outdoor/open-water',
      'water',
      'water/open',
      'water/under',
    ]);
    const actual = new Set(
      packFiles()
        .filter((f) => f.tree === 'content' && f.pack === 'nature' && f.address.startsWith(`${ROOT}/`))
        .map((f) => f.address.slice(ROOT.length + 1)),
    );
    expect(actual).toEqual(expected);
  });
});

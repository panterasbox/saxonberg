/**
 * The trade's rows — **every path a row names resolves to a shipped row**,
 * because the miss is silent (fishing B2). A species whose `_bodyPlanPath`
 * names nothing reads `['air']` and drowns in its bowl; a yield whose
 * `cut` names nothing announces *nothing is wasted* and lists one part
 * fewer; a material nobody ships makes a fillet that cannot spoil.
 *
 * ⚠ And the two facts the whole build stands on, pinned against the
 * rows rather than restated: the fish plan breathes WATER, and every
 * species authors a habitat whose every word is in the vocabulary.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';
import { WATER_PARAMETERS, HABITAT_ROLES } from '@saxonberg/server/mud/lib/species/Habitat';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONTENT = join(HERE, '..', '..', 'content');
const PACKS = join(HERE, '..', '..', '..');

function rowExists(path: string): boolean {
  const rel = `${path.replace(/^\//, '')}.yaml`;
  for (const pack of readdirSync(PACKS)) {
    try {
      if (statSync(join(PACKS, pack, 'content', rel)).isFile()) return true;
    } catch {
      /* not this pack */
    }
  }
  return false;
}

/** A shipped row by template path, from whichever pack ships it. */
function rowAt(path: string): { class?: string; extends?: string; data?: Record<string, unknown> } | null {
  const rel = `${path.replace(/^\//, '')}.yaml`;
  for (const pack of readdirSync(PACKS)) {
    try {
      return YAML.parse(readFileSync(join(PACKS, pack, 'content', rel), 'utf8'));
    } catch {
      /* not this pack */
    }
  }
  return null;
}

/**
 * ⭐ A row as it clones — its own data over its kind's, the `extends:` chain
 * folded (idea-rows: a fish states no plan, flesh or kingdom (its family rung, since species W5); `kind/fish`
 * and `kind/animal` do).
 */
function effective(row: { class?: string; extends?: string; data?: Record<string, unknown> }): { class: string; data: Record<string, unknown> } {
  const own = row.data ?? {};
  const parent = typeof row.extends === 'string' ? rowAt(row.extends) : null;
  if (!parent) return { class: row.class as string, data: own };
  const up = effective(parent);
  return { class: row.class ?? up.class, data: { ...up.data, ...own } };
}

function rowsUnder(dir: string): Array<{ file: string; row: { class: string; data: Record<string, unknown> } }> {
  const out: Array<{ file: string; row: { class: string; data: Record<string, unknown> } }> = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...rowsUnder(full));
      continue;
    }
    if (!name.endsWith('.yaml')) continue;
    out.push({ file: full, row: YAML.parse(readFileSync(full, 'utf8')) });
  }
  return out;
}

const SPECIES_DIR = join(CONTENT, 'stuff', 'idea', 'species');
/**
 * The FISHERY's species — what a water holds and a line takes: the gilled
 * ones. ⭐ The pack also ships the sperm whale (organism-biology D13),
 * which breathes air and is no fishery's; it is checked on its own below.
 */
const GILLED = new Set(['/stuff/idea/species/BodyPlan/fish', '/stuff/idea/species/BodyPlan/crustacean']);
const species = () =>
  rowsUnder(SPECIES_DIR).map((r) => ({ file: r.file, row: effective(r.row) })).filter(
    (r) =>
      // Read through its kinds (organism-sleep D13, idea-rows D8).
      r.row.class === '/platform/idea/species/AquaticAnimal' &&
      GILLED.has(r.row.data._bodyPlanPath as string),
  );

describe('the species rows', () => {
  it('ships six, in the commons, each naming a body plan, a material and cuts that exist', () => {
    const rows = species();
    expect(rows).toHaveLength(6);
    for (const { file, row } of rows) {
      const d = row.data;
      expect(rowExists(d._bodyPlanPath as string), `${file}: body plan`).toBe(true);
      expect(rowExists(d._defaultMaterialPath as string), `${file}: material`).toBe(true);
      expect(rowExists(d.clade as string), `${file}: clade`).toBe(true);
      // ⭐ organism-biology W5: no yield list — what comes off derives from the body.
      expect(d.butcheryYield, `${file}: no yield list`).toBeUndefined();
    }
  });

  it('⭐ every species authors a habitat, and every word of it is in the vocabulary', () => {
    for (const { file, row } of species()) {
      const h = row.data.habitat as { tolerances: Record<string, unknown>; role: string; abundance: number; fightRating: number; seasons?: string[] };
      expect(h, file).toBeDefined();
      for (const word of Object.keys(h.tolerances)) {
        expect(WATER_PARAMETERS as readonly string[], `${file}: ${word}`).toContain(word);
      }
      expect(HABITAT_ROLES as readonly string[]).toContain(h.role);
      expect(h.abundance).toBeGreaterThan(0);
      expect(h.fightRating).toBeGreaterThanOrEqual(0);
      // ⭐ The tank's numbers, on every fish, inert in a river (D22).
      expect(h.tolerances.ammoniaMgL, `${file}: ammonia`).toBeDefined();
      expect(h.tolerances.nitriteMgL, `${file}: nitrite`).toBeDefined();
    }
  });

  it('⚠ a Bonded class\'s species declares biddability (lint:kept-animals), and only the carp has a feeding rung', () => {
    for (const { file, row } of species()) {
      expect(row.data.biddability, file).toBe(0);
      const rungs = row.data.feedingStyle as string[] | undefined;
      if (file.endsWith('carp.yaml')) expect(rungs).toEqual(['surface']);
      else expect(rungs).toBeUndefined();
    }
  });
});

describe('the body plans', () => {
  it('⚠⚠ the fish plan breathes WATER and only water; the crab breathes water, and air nearly as well', () => {
    // ⭐ organism-biology W8 (D10): breathing derives from the ORGANS — the
    // gills on each torso module say what they breathe.
    const gills = (file: string): unknown => {
      const m = YAML.parse(readFileSync(new URL(`../../content/body-modules/${file}.yaml`, import.meta.url), 'utf8')) as { parts: { key: string; breathes?: unknown }[] };
      return m.parts.find((p) => p.key === 'gills')?.breathes;
    };
    expect(gills('torso-fish')).toEqual([{ medium: 'water', apparatus: 'gills', intake: 1 }]);
    // ⭐ organism-biology W3: gaits ride the limbs — the fish swims by its tail.
    const tail = YAML.parse(readFileSync(new URL('../../content/body-modules/tail-fish.yaml', import.meta.url), 'utf8')) as { parts: { gait?: string[] }[] };
    expect(tail.parts[0]!.gait).toEqual(['swim']);
    // ⭐ Water freely; air, at nine-tenths of its need (underwater D21).
    expect(gills('torso-crustacean')).toEqual([
      { medium: 'water', apparatus: 'gills', intake: 1 },
      { medium: 'air', apparatus: 'gills', intake: 0.9 },
    ]);
  });
});

describe('the agent rows', () => {
  it('six Fish rows, one per species, each naming its species and no walking brain', () => {
    // ⭐ The fish KIND states the class and the feeding brain once (agent-rows
    // W2); each fish extends it and states only who it is.
    const kind = YAML.parse(readFileSync(join(CONTENT, 'trade', 'fishing', 'agent', 'fish.yaml'), 'utf8'));
    expect(kind.abstract).toBe(true);
    expect(kind.class).toBe('/trade/fishing/agent/Fish');
    expect(kind.extends).toBe('/stuff/agent/animal');
    expect((kind.data.behaviors as Array<{ brain: string }>).map((b) => b.brain)).toEqual(['/lib/behavior/feeds']);
    const agents = rowsUnder(join(CONTENT, 'trade', 'fishing', 'agent')).filter(
      (a) => (a.row as { extends?: string }).extends === '/trade/fishing/agent/fish',
    );
    expect(agents).toHaveLength(6);
    const named = new Set<string>();
    for (const { file, row } of agents) {
      expect(row.class, `${file}: the class is the kind's`).toBeUndefined();
      const sp = row.data._speciesPath as string;
      expect(rowExists(sp), `${file}: species`).toBe(true);
      named.add(sp);
      const brains = ((row.data.behaviors as Array<{ brain: string }> | undefined) ?? []).map((b) => b.brain);
      expect(brains).not.toContain('/lib/behavior/follows');
      expect(brains).not.toContain('/lib/behavior/homes');
    }
    expect(named.size).toBe(6);
  });
});

describe('the whale (organism-biology D13)', () => {
  it('⭐ the sperm whale is rows: its own plan, a Beast that surfaces to breathe, and the render recipe', () => {
    const whale = rowsUnder(SPECIES_DIR).find((r) => r.file.endsWith('sperm-whale.yaml'))!;
    expect(whale.row.data._bodyPlanPath).toBe('/stuff/idea/species/BodyPlan/cetacean');
    expect(rowExists(whale.row.data._bodyPlanPath as string)).toBe(true);
    const agent = YAML.parse(readFileSync(join(CONTENT, 'trade', 'fishing', 'agent', 'sperm-whale.yaml'), 'utf8'));
    // A wild animal: its class is the animal kind's (`Beast`), inherited.
    expect(agent.extends).toBe('/stuff/agent/animal');
    expect(agent.class).toBeUndefined();
    expect((agent.data.behaviors as Array<{ brain: string }>).map((b) => b.brain)).toContain('/lib/behavior/surfaces');
    const recipe = YAML.parse(readFileSync(join(CONTENT, 'recipes', 'render-blubber.yaml'), 'utf8'));
    expect(recipe.outputMaterial).toBe('/trade/fishing/idea/material/whale-oil');
  });
});

describe('the material and the cuts', () => {
  it('fish flesh is meat (the shipped cure/smoke/dry rows match by category) and perishable', () => {
    const m = YAML.parse(readFileSync(join(CONTENT, 'stuff', 'idea', 'material', 'food', 'meat', 'fish-flesh.yaml'), 'utf8'));
    expect(m.data.tags).toContain('meat');
    expect(m.data.tags).toContain('food');
    expect(m.data.spoilActivationEnergy).toBeGreaterThan(0);
    // Its water is its kind's: every raw meat's is free.
    const kind = YAML.parse(readFileSync(join(CONTENT, '..', '..', 'base-library', 'content', `${m.extends}.yaml`), 'utf8'));
    expect({ ...kind.data, ...m.data }.waterActivity).toBeGreaterThan(0.6);
    for (const cut of ['fillet', 'roe']) {
      const row = YAML.parse(readFileSync(join(CONTENT, 'trade', 'fishing', 'thing', `${cut}.yaml`), 'utf8'));
      expect(row.class).toBe('/platform/thing/Provision');
      expect(row.data._materialPath).toBe('/stuff/idea/material/food/meat/fish-flesh');
    }
  });
});

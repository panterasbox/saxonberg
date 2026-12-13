/**
 * ⭐ Hollow Mere's icehouses are lit at night by their lantern (thing-rows
 * W5, census 3). The lantern hung from each beam was a wall sconce with a
 * switch that burned nothing; it is a `Lamp` now (the commons `lantern`
 * kind) that ships FULL of lamp oil and LIT, burns about a night at the
 * class's 300 W, and leaves the place dark once the oil is gone until
 * somebody fills and lights it (G2).
 *
 * Read off the shipped rows: every place here that hangs the lantern hangs
 * it as a fixture (a `lamp:` slot), and the lantern it hangs is a lit, full
 * oil lamp bright enough to light it.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';

const here = dirname(fileURLToPath(import.meta.url));
const CONTENT = join(here, '..', '..', '..', '..', 'content');
const COMMONS = join(here, '..', '..', '..', '..', '..', 'generic-objects', 'content');
const LANTERN = '/world/terminus/hills/hollow-mere/thing/lantern';

type Row = { class?: string; extends?: string; data?: Record<string, unknown> };
const read = (root: string, path: string): Row =>
  YAML.parse(readFileSync(join(root, `${path.slice(1)}.yaml`), 'utf8')) as Row;

function* yamls(dir: string): Generator<string> {
  for (const e of readdirSync(dir)) {
    const full = join(dir, e);
    if (statSync(full).isDirectory()) yield* yamls(full);
    else if (e.endsWith('.yaml')) yield full;
  }
}

describe('Hollow Mere is lit at night by its lantern', () => {
  it('the lantern is a lit, full oil lamp — the commons lantern kind', () => {
    const row = read(CONTENT, LANTERN);
    expect(row.extends).toBe('/stuff/thing/kind/lantern');
    const kind = read(COMMONS, '/stuff/thing/kind/lantern');
    expect(kind.class).toBe('/platform/thing/Lamp');
    expect(kind.data?.interiorMaterial).toBe('/stuff/idea/material/bulk/lamp-oil');
    const d = row.data ?? {};
    expect(d.lit).toBe(true);
    expect(Number(d.interiorAmount)).toBeGreaterThan(0);
    expect(Number(d.interiorAmount)).toBe(Number(d.interiorCapacity));
    // A flame sheds 0.6 of its ceiling at full wick: the 600 lm the mere's
    // sconce lit by, kept.
    expect(Number(d.emittedIntensity) * 0.6).toBeCloseTo(600, -1);
  });

  it('every place that hangs it hangs it as a fixture', () => {
    let hung = 0;
    for (const file of yamls(join(CONTENT, 'world'))) {
      const text = readFileSync(file, 'utf8');
      if (!text.includes(LANTERN)) continue;
      const row = YAML.parse(text) as { data?: { adornments?: Array<{ template: string; slot?: string }> } };
      const spec = (row.data?.adornments ?? []).find((a) => a.template === LANTERN);
      expect(spec, file).toBeDefined();
      expect(spec?.slot?.startsWith('lamp:'), file).toBe(true);
      hung++;
    }
    expect(hung).toBeGreaterThan(0);
  });
});

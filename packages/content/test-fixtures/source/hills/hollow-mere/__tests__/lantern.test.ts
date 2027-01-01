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
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { rowFile, packFiles } from '@saxonberg/server/pack-roots';

const LANTERN = '/world/terminus/hills/hollow-mere/thing/lantern';

type Row = { class?: string; extends?: string; data?: Record<string, unknown> };
const read = (path: string): Row =>
  YAML.parse(readFileSync(rowFile(path), 'utf8')) as Row;


describe('Hollow Mere is lit at night by its lantern', () => {
  it('the lantern is a lit, full oil lamp — the commons lantern kind', () => {
    const row = read(LANTERN);
    expect(row.extends).toBe('/platform/thing/kind/lantern');
    const kind = read('/platform/thing/kind/lantern');
    expect(kind.class).toBe('/platform/thing/Lamp');
    expect(kind.data?.interiorMaterial).toBe('/trade/fuel/idea/material/bulk/lamp-oil');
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
    for (const { file } of packFiles().filter((f) => f.tree === 'content' && f.address.startsWith('/world/'))) {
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

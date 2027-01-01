/**
 * The pack's rows, as rows: every path they name exists, every recipe asks
 * for a category some shipped material carries, no fraction speaks a
 * number, and the pack is the shape it claims (no verb, no Api).
 */
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { sourceFile, packFiles, shippedDocuments } from '@saxonberg/server/pack-roots';
import { shippedFile } from './rows';

/** Every template-path-shaped string value under `node`, with its key. */
function paths(node: unknown, key = ''): Array<{ key: string; path: string }> {
  if (typeof node === 'string') {
    return /^\/(trade|stuff|platform|world)\/[\w/-]+$/.test(node) ? [{ key, path: node }] : [];
  }
  if (Array.isArray(node)) return node.flatMap((n) => paths(n, key));
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([k, v]) => (k === 'class' ? [] : paths(v, k)));
  }
  return [];
}

/** Everything the pack ships, rows and documents. */
const OWN = packFiles().filter((f) => f.pack === 'trade-dairying');
const parsed = OWN.filter((f) => f.tree !== 'source').map((f) => ({ file: f.rel, kind: f.kind, row: YAML.parse(readFileSync(f.file, 'utf8')) }));

/** Every material tag shipped anywhere. */
function shippedTags(): Set<string> {
  const tags = new Set<string>();
  for (const f of packFiles()) {
    if (f.tree !== 'content' || !f.address.includes('/idea/material/')) continue;
    const row = YAML.parse(readFileSync(f.file, 'utf8')) as { data?: { tags?: string[] } };
    for (const t of row?.data?.tags ?? []) tags.add(t);
  }
  return tags;
}

describe('the dairying rows', () => {
  it('every path a row names resolves to a row on disk', () => {
    const missing: string[] = [];
    let seen = 0;
    for (const { file, row } of parsed) {
      for (const { key, path } of paths(row)) {
        seen += 1;
        if (!shippedFile(path)) missing.push(`${file}: ${key} → ${path}`);
      }
    }
    expect(missing).toEqual([]);
    // ⚠ Not vacuous: the rows name dozens of paths.
    expect(seen).toBeGreaterThan(30);
  });

  it('every pack class a row names has a source file', () => {
    for (const { row } of parsed) {
      const cls = (row as { class?: string }).class ?? '';
      if (!cls.startsWith('/trade/dairying/')) continue;
      expect(() => sourceFile(cls), cls).not.toThrow();
    }
  });

  it('every recipe asks for a category some shipped material carries', () => {
    const tags = shippedTags();
    const recipes = parsed.filter((p) => p.kind === 'recipe');
    expect(recipes.length).toBeGreaterThanOrEqual(3);
    for (const { file, row } of recipes) {
      for (const slot of (row as { inputSlots: Array<{ category: string }> }).inputSlots) {
        expect(tags.has(slot.category), `${file}: ${slot.category}`).toBe(true);
      }
      // A heat ceiling, where a recipe has one, is above the heat it asks for.
      // Milk and whey have none: they stop at their own boil (`lint:doneness`).
      const r = row as { requiresHeatK?: number; maxHeatK?: number };
      if (r.maxHeatK !== undefined) expect(r.maxHeatK, file).toBeGreaterThan(r.requiresHeatK ?? 0);
    }
  });

  it('no fraction speaks a number — the cut is a judgment', () => {
    const schedules = parsed.filter((p) => p.file.includes('/fraction-schedules/'));
    expect(schedules.length).toBe(2);
    for (const { row } of schedules) {
      for (const f of (row as { fractions: Array<{ character: string }> }).fractions) {
        expect(f.character).not.toMatch(/\d/);
      }
    }
  });

  it('the pack ships ONE verb — `churn` (controller-liquidity W18) — and no Api and no logic singleton', () => {
    const views = shippedDocuments('command-view').filter((d) => d.pack === 'trade-dairying');
    expect(views.map((d) => d.path)).toEqual(['/trade/dairying/cmd/crafting/churn']);
    const code = OWN.filter((f) => f.tree === 'source' && !f.rel.includes('/__tests__/')).map((f) => f.address);
    expect(code.filter((a) => a.startsWith('/trade/dairying/idea/cmd/'))).toEqual(['/trade/dairying/idea/cmd/crafting/ChurnController']);
    expect([...new Set(code.map((a) => a.split('/')[3]))].sort()).toEqual(['idea', 'thing']);
    expect(code.filter((a) => a.startsWith('/trade/dairying/idea/api/'))).toEqual([]);
  });
});

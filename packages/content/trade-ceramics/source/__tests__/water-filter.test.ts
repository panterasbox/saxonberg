/**
 * ⭐⭐ The water filter's rows (ceramics S9, W8). The mechanism is the
 * kernel's (`lib/bulk/__tests__/WaterFilter.test.ts` — a porous body set in
 * a vessel runs its water through, swapped by `filteredTo`); what only the
 * pack can see is that the shipped filter's body really IS porous past the
 * threshold at which a body holds water, that it is unglazed, that a potter
 * can throw one, and that the town can buy one.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { rowFile, documentFile } from '@saxonberg/server/pack-roots';

const data = (address: string): Record<string, unknown> =>
  (parse(readFileSync(rowFile(address), 'utf8')) as { data: Record<string, unknown> }).data;

const FILTER = '/trade/ceramics/thing/clay-vessel/water-filter';

describe('the water filter', () => {
  const filter = data(FILTER);
  const body = data('/trade/ceramics/idea/material/filter-stoneware');
  const faces = parse(readFileSync(documentFile('/platform/settings/economy/faces'), 'utf8')) as {
    settings: Array<{ key: string; value: string }>;
  };
  const holdsBelow = Number(faces.settings.find((s) => s.key === 'faces.holdsWaterBelow')!.value);

  it('⭐ its body is porous past the line at which a body holds water — so water runs THROUGH', () => {
    expect(filter._materialPath).toBe('/trade/ceramics/idea/material/filter-stoneware');
    expect((body.tags as string[])).toContain('porous');
    expect(Number(body.waterAbsorptionCapacity) / 100).toBeGreaterThan(holdsBelow);
    // ⚠ Unglazed: a coat on the row would close the pores.
    expect(filter.coats).toBeUndefined();
  });

  it('a potter can throw one — the `filter` form names the row', () => {
    // A form is a document: the file IS its data.
    const form = parse(readFileSync(documentFile('/trade/ceramics/forms/filter'), 'utf8')) as Record<string, unknown>;
    expect(form.key).toBe('filter');
    expect(form.product).toBe(FILTER);
  });

  it('the Terminus potter\'s stall sells one, and prices it', () => {
    const stall = data('/world/terminus/city/market/thing/potters-stall');
    const lines = (stall.stockLines as Array<{ itemTemplatePath: string }>).map((l) => l.itemTemplatePath);
    expect(lines).toContain(FILTER);
    expect((stall.prices as Record<string, number>)[FILTER]).toBeGreaterThan(0);
  });
});

/**
 * The heirloom (repair W5, D18) — a sword whose name lives in its BLADE,
 * and the sword it extends, in four parts that weigh what the whole does.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { parse } from 'yaml';
import { rowFile } from '@saxonberg/server/pack-roots';

type Part = { part: string; template: string; count: number; role: string; name?: string; form?: string };
type Row = { class?: string; extends?: string; data: Record<string, unknown> & { bill?: { parts: Part[] }; mass?: number } };
const rowAt = (path: string): Row => parse(readFileSync(rowFile(path), 'utf8')) as Row;

describe('the heirloom over the hearth', () => {
  const heirloom = rowAt('/world/terminus/city/hearthworks/thing/heirloom');
  const sword = rowAt('/goods/arms/thing/sword');

  it('⭐⭐ the name is the BLADE\'s — and nowhere else', () => {
    const parts = heirloom.data.bill!.parts;
    expect(parts.find((p) => p.part === 'blade')!.name).toBe('Hollin');
    expect(parts.filter((p) => p.name)).toHaveLength(1);
    expect(heirloom.extends).toBe('/goods/arms/thing/sword');
  });

  it('⭐ AC 12: a sword is blade, guard, grip and pommel — and its parts weigh what it does', () => {
    const parts = sword.data.bill!.parts;
    expect(parts.map((p) => p.part)).toEqual(['blade', 'guard', 'grip', 'pommel']);
    expect(parts.find((p) => p.part === 'blade')!.form).toBe('bladed');
    const kg = parts.reduce((n, p) => n + Number(rowAt(p.template).data.mass) * p.count, 0);
    expect(kg).toBeLessThanOrEqual(Number(sword.data.mass) + 1e-9);
  });

  it('is propped in the smithy', () => {
    const smithy = rowAt('/world/terminus/city/hearthworks/place/smithy');
    expect(JSON.stringify(smithy.data.props)).toMatch(/hearthworks\/thing\/heirloom/);
  });
});

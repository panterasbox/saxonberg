/**
 * ⭐ **The Treasury pays the capital's electricity** (the owner, 2026-12-12:
 * *"treasury pays"*). The city's parcel names `/compact/executive/organization/treasury` as the
 * payer every premises under it inherits, every Saxonberg premises hangs
 * from that parcel, and the Compact Utility bills its own pen — so the
 * executive's premises are paid for too. The settle that reads these is
 * the energy pack's (`PowerSettle.test.ts` § who pays); the inheritance
 * walk is the kernel's (`ParcelRegistry.test.ts`). This reads the shipped
 * manifests, so a claim that drops off the walk fails here.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { rowFile } from '@saxonberg/server/pack-roots';

interface Claim {
  extent: string;
  parentParcel?: string;
  powerPayer?: string;
  feeder?: string;
}

const yamlAt = (file: string): Record<string, unknown> => parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>;
/** A pack's manifest, by its folder. */
const manifestOf = (pack: string): Record<string, unknown> => yamlAt(fileURLToPath(new URL(`../../../${pack}/pack.yaml`, import.meta.url)));
const titlesOf = (pack: string): Claim[] => ((manifestOf(pack).requires as { title: Claim[] }).title);

describe('the Treasury pays Saxonberg\'s electricity', () => {
  it('⭐ the city\'s parcel names the Treasury as payer', () => {
    const city = titlesOf('platform').find((t) => t.extent === '/world/saxonberg');
    expect(city?.powerPayer).toBe('/compact/executive/organization/treasury');
  });

  it('⭐ every metered Saxonberg premises inherits it — none names a payer of its own', () => {
    const premises = titlesOf('saxonberg').filter((t) => t.feeder !== undefined);
    expect(premises.length).toBeGreaterThan(0);
    for (const t of premises) {
      expect(t.parentParcel, t.extent).toBe('/world/saxonberg');
      expect(t.powerPayer, t.extent).toBeUndefined();
    }
  });

  it('⭐ the Compact Utility bills its own pen, so the executive\'s premises are billed too', () => {
    const row = yamlAt(rowFile('/world/saxonberg/idea/grid/saxonberg-power'));
    expect((row.data as { billsOwn?: boolean }).billsOwn).toBe(true);
  });

  it('⚠ Market Street names no payer: its holders are billed as before', () => {
    const titles = titlesOf('eternal-city');
    expect(titles.filter((t) => t.powerPayer !== undefined)).toEqual([]);
  });
});

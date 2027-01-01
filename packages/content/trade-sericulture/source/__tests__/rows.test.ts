/**
 * The pack's rows stand up: every class a row names resolves to a file in
 * this pack's `source/` (or is the kernel's), every `extends:` parent exists,
 * and every material, strain and species a row cites is a row somewhere.
 * ⚠ A dangling path here is a thing a player can buy and nothing can
 * load.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { sourceFile, packFiles } from '@saxonberg/server/pack-roots';
import RearingTray from '../thing/RearingTray';
import KeptRearingTray from '../thing/KeptRearingTray';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';

/** Is `path` a row in ANY pack? */
const rowExists = (path: string): boolean => packFiles().some((f) => f.tree === 'content' && f.address === path);

const rows = packFiles().filter((f) => f.pack === 'trade-sericulture' && f.tree !== 'source' && f.kind !== 'settings');

describe('trade-sericulture rows', () => {
  it('ships rows', () => expect(rows).not.toHaveLength(0));

  it.each(rows.map((f) => [f.rel, f.file]))('%s resolves', (_rel, file) => {
    const doc = YAML.parse(readFileSync(file, 'utf-8')) as {
      class?: string;
      extends?: string;
      data?: Record<string, unknown>;
    };
    if (doc.class?.startsWith('/trade/sericulture/')) {
      expect(() => sourceFile(doc.class!), doc.class).not.toThrow();
    }
    if (doc.extends) expect(rowExists(doc.extends), doc.extends).toBe(true);
    for (const key of ['_materialPath', '_strainPath', '_speciesPath', 'interiorMaterial', 'growsIntoPath', 'harvestTemplatePath']) {
      const v = doc.data?.[key];
      if (typeof v === 'string') expect(rowExists(v), `${key}: ${v}`).toBe(true);
    }
  });

  it('⭐ D15 — a house tray persists its rearing', () => {
    expect(MixinApi.hasMixin(KeptRearingTray as never, 'PersistableMixin' as never)).toBe(true);
    const persisted = new Set(MixinApi.getAllPersistentFields(RearingTray as never));
    for (const f of ['rearingState', '_strainPath', 'eggCount', 'lotGeneticMg', 'pebrineLoad', 'degreeDays', 'rearingStamp', 'fifthAgeSat', 'keeperPath']) {
      expect(persisted.has(f), f).toBe(true);
    }
  });
});

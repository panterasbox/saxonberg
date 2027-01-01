/**
 * The wood vocabulary — closed, and minted here (forestry.md § The wood vocabulary).
 *
 * Ten woods in the commons (`/nature/idea/material/wood/…`), ten tree
 * species in this pack, each naming the other: the material's
 * `biologicalSource.speciesPath` resolves to a species row, and every
 * `_materialPath` under `material/wood/` anywhere in the content tree
 * resolves to a material row. Before this build the garden bed named
 * `wood/pine` and no such row existed — a reference that resolved to
 * nothing, silently. This is the gate that keeps that from recurring.
 */

import '@saxonberg/server/test-bootstrap';
import { RIVE_FLOOR, CLEAN_CLEAVE } from '../thing/Bole';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { rowFile, documentFile, packFiles } from '@saxonberg/server/pack-roots';
import type { PackFile } from '@saxonberg/server/pack-roots';

/** The `wood` kind every timber extends (idea-rows W4): its lines sit under each wood's own. */
const WOOD_KIND = '/nature/idea/material/kind/wood';
function readWood(file: string): { class?: string; extends?: string; data: Record<string, unknown> } {
  const doc = YAML.parse(readFileSync(file, 'utf8')) as { class?: string; extends?: string; data: Record<string, unknown> };
  if (doc.extends !== WOOD_KIND) return doc;
  const kind = YAML.parse(readFileSync(rowFile(WOOD_KIND), 'utf8')) as {
    class: string;
    data: Record<string, unknown>;
  };
  const { extends: _e, ...rest } = doc;
  return { ...rest, class: kind.class, data: { ...kind.data, ...doc.data } };
}

/**
 * ⭐ TEN since the taps build. Birch and maple joined for their SAP
 * rather than their timber — both are indoor woods with no decay
 * resistance worth the name — which is the first time a tree earned its
 * way into the vocabulary for something other than what it is made of.
 */
const TEN = [
  'oak',
  'ash',
  'hazel',
  'beech',
  'elm',
  'willow',
  'pine',
  'yew',
  'birch',
  'maple',
];

/** Every row and document every pack ships, as absolute paths. */
const everyRow = (): string[] => packFiles().filter((f) => f.tree !== 'source').map((f) => f.file);

/** A row's path → the file that ships it, or null. */
const fileFor = (path: string): PackFile | null =>
  packFiles().find((f) => f.tree === 'content' && f.address === path) ?? null;

describe('the wood vocabulary — ten woods, ten trees, each naming the other', () => {
  it('ships exactly the ten materials', () => {
    // ⭐ The ten woods are the rows that come from a TREE (a species). A
    // wood PRODUCT shares the directory and names no one tree — sawdust,
    // from the saw's kerf (storage-and-ice W1) — and is counted apart.
    // ⭐ A BRASH row is a tree's wood by `extends:` (potash D18) — the same
    // timber with a richer ash — so it is neither a tree nor a product; so
    // is a CHARRED row, a cask's inside burnt to a coat (matter-model-
    // overlaps W4, `charred-oak`).
    const all = packFiles()
      .filter((f) => f.pack === 'nature' && f.tree === 'content' && /^\/nature\/idea\/material\/wood\/[^/]+$/.test(f.address))
      .map((f) => ({
        name: f.address.slice(f.address.lastIndexOf('/') + 1),
        doc: readWood(f.file) as {
          extends?: string;
          data: { biologicalSource?: { speciesPath?: string } | null; tags?: string[] };
        },
      }))
      .filter((r) => {
        if (!r.doc.extends) return true;
        expect(r.name, r.name).toMatch(/-brash$|^charred-/);
        expect(TEN.map((w) => `/nature/idea/material/wood/${w}`)).toContain(r.doc.extends);
        return false;
      });
    const fromATree = all.filter((r) => r.doc.data.biologicalSource?.speciesPath).map((r) => r.name).sort();
    expect(fromATree).toEqual([...TEN].sort());
    const products = all.filter((r) => !r.doc.data.biologicalSource?.speciesPath);
    expect(products.map((r) => r.name)).toEqual(['sawdust']);
    for (const p of products) expect(p.doc.data.tags).toContain('wood');
  });

  it('every wood material names a species that exists, as wood', () => {
    for (const wood of TEN) {
      const doc = readWood(rowFile(`/nature/idea/material/wood/${wood}`)) as {
        data: { biologicalSource: { speciesPath: string; tissueType: string } | null; density: number; tags: string[] };
      };
      const src = doc.data.biologicalSource;
      expect(src, wood).not.toBeNull();
      expect(src!.tissueType, wood).toBe('wood');
      const file = fileFor(src!.speciesPath);
      expect(file, `${wood} → ${src!.speciesPath}`).not.toBeNull();
      const species = YAML.parse(readFileSync(file!.file, 'utf8')) as {
        extends?: string;
        data: { commonNames: string[] };
      };
      // ⭐ A tree is a plant by its kind (idea-rows D8), which carries the class.
      expect(species.extends).toBe('/nature/idea/species/kind/plant');
      // The tree is called what the wood is called.
      expect(species.data.commonNames, wood).toContain(wood);
      // A number a substrate reads: the mass a bole is minted at.
      expect(doc.data.density).toBeGreaterThan(300);
      expect(doc.data.tags).toContain('wood');
    }
  });

  it('⭐ every wood states how cleanly it rives — and only elm will not (plan D17)', () => {
    const cleave = new Map<string, number>();
    for (const wood of TEN) {
      const doc = readWood(rowFile(`/nature/idea/material/wood/${wood}`)) as {
        data: { cleavability?: number };
      };
      const v = doc.data.cleavability;
      // ⚠ Unauthored reads 0 — `rive` refuses it — so a missing figure
      // would make a riving wood silently unrivable.
      expect(typeof v, `${wood} authors no cleavability`).toBe('number');
      cleave.set(wood, v!);
    }
    expect([...cleave].filter(([, v]) => v < RIVE_FLOOR).map(([w]) => w)).toEqual(['elm']);
    // The riving woods are the straight-grained ones, whatever their toughness.
    expect(cleave.get('oak')!).toBeGreaterThanOrEqual(CLEAN_CLEAVE);
    expect(cleave.get('ash')!).toBeGreaterThanOrEqual(CLEAN_CLEAVE);
  });

  it('the eight species are distinct trees in this pack', () => {
    const paths = new Set<string>();
    for (const wood of TEN) {
      const doc = readWood(rowFile(`/nature/idea/material/wood/${wood}`)) as {
        data: { biologicalSource: { speciesPath: string } };
      };
      const p = doc.data.biologicalSource.speciesPath;
      expect(paths.has(p), `${wood} shares a species`).toBe(false);
      paths.add(p);
      expect(fileFor(p)!.pack).toBe('trade-forestry');
    }
  });

  it('⭐ nothing in the tree references a wood that does not exist', () => {
    const bad: string[] = [];
    for (const file of everyRow()) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/(\/nature\/idea\/material\/wood\/[a-z-]+)/g)) {
        if (!fileFor(m[1]!)) bad.push(`${file}: ${m[1]}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('⭐ a length of forestry timber is what the mine’s timber-set recipe asks for — by the wood TAG', () => {
    // The recipe slot says `category: wood, minGrade: poor`; craft-resolve
    // matches a slot's category against the input material's `category`
    // OR its `tags` (CraftingLogic), and an ungraded item reads `fair`.
    // So a length made of any wood in this vocabulary satisfies it — no
    // grade on the row, no forestry-specific rule anywhere. ⭐ It is a
    // `Timber` (thing-rows W6): converted wood is stock to the gather by its
    // seasoning axis, though it carries a maker's mark.
    const timber = YAML.parse(
      readFileSync(rowFile('/trade/forestry/thing/timber'), 'utf8'),
    ) as { class: string; data: { _materialPath: string; gradeBand?: string } };
    expect(timber.class).toBe('/platform/thing/Timber');
    expect(timber.data._materialPath).toMatch(/^\/nature\/idea\/material\/wood\//);
    expect(timber.data.gradeBand).toBeUndefined();
    const recipe = YAML.parse(
      readFileSync(documentFile('/trade/mining/recipes/timber-set'), 'utf8'),
    ) as { inputSlots: Array<{ category: string; minGrade: string; count: number }>; toolCapabilities: string[] };
    expect(recipe.inputSlots[0]).toMatchObject({ category: 'wood', minGrade: 'poor', count: 2 });
    expect(recipe.toolCapabilities).toEqual(['cutting']); // the felling axe offers it
    for (const wood of TEN) {
      const doc = readWood(rowFile(`/nature/idea/material/wood/${wood}`)) as { data: { tags: string[] } };
      expect(doc.data.tags, wood).toContain('wood');
    }
  });
});

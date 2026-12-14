/**
 * ⭐⭐ Every shipped species has a kingdom, and it is the one its folder
 * always said — census 1 of idea-rows, pinned over the shipped rows.
 *
 * The kingdom used to be found by walking a species' template-path
 * ancestors for a kingdom `Clade`, so eleven species filed outside the
 * taxonomy folders (the shade, the cat, the wolf, the hog and seven
 * fish) had none and read as not animate — a dead player's shade could
 * not open a door. It is now `Species.kingdom`, stated by the family
 * kinds (`kind/animal` · `kind/plant` · `kind/fungus`) and inherited (D8).
 * The proof that no animate species stopped being so: every row whose
 * folder named a kingdom inherits exactly that kingdom, and the
 * folder-less rows are animals.
 */
import { describe, expect, it } from 'vitest';
import { effectiveRow, inheritanceIndex, isAbstractRow } from '../../../../../../scripts/pack-roots';

/** A species class — every class that extends the base (species W1). */
const SPECIES = /^\/platform\/idea\/species\/(Insect|Animal|Domesticate|AquaticAnimal|Person|ConstructedPerson|Spirit|Plant|Fungus)$/;
const ROOT = '/stuff/idea/species/';
const KINGDOMS = ['animalia', 'plantae', 'fungi', 'constructa'];

/** The species filed outside the taxonomy folders (the hog row is gone, D11). */
const FOLDERLESS_ANIMALS = [
  'shade', 'cat', 'wolf', 'brown-trout', 'carp', 'eel', 'grey-mullet',
  'shore-crab', 'sperm-whale', 'sturgeon',
];

function rows(): { path: string; data: Record<string, unknown> }[] {
  const idx = inheritanceIndex();
  const out: { path: string; data: Record<string, unknown> }[] = [];
  for (const path of idx.rows.keys()) {
    const eff = effectiveRow(path, idx.rows, idx.rules);
    if (eff.error || !SPECIES.test(eff.class ?? '')) continue;
    if (isAbstractRow(path, idx.rows)) continue;
    out.push({ path, data: eff.data as Record<string, unknown> });
  }
  return out;
}

function byFolder(path: string): string | null {
  const first = path.slice(ROOT.length).split('/')[0] ?? '';
  return KINGDOMS.includes(first) && path.split('/').length > 5 ? ROOT + first : null;
}

describe('the kingdom is inherited (idea-rows D8, census 1)', () => {
  const all = rows();

  // 87 until species W2 (D17): the half species and the tutor-bot's row
  // retired (−3), four peoples added (+4).
  it('88 species ship, and every one has a kingdom', () => {
    expect(all).toHaveLength(88);
    const none = all.filter((r) => typeof r.data.kingdom !== 'string' || r.data.kingdom === '');
    expect(none.map((r) => r.path)).toEqual([]);
  });

  it('⭐ a species whose folder named a kingdom inherits exactly that kingdom', () => {
    const wrong = all
      .filter((r) => byFolder(r.path) !== null && r.data.kingdom !== byFolder(r.path))
      .map((r) => `${r.path}: ${String(r.data.kingdom)}`);
    expect(wrong).toEqual([]);
  });

  it('⭐⭐ the folder-less species are animals — the shade, the cat, the fish', () => {
    const folderless = all.filter((r) => byFolder(r.path) === null).map((r) => r.path).sort();
    expect(folderless).toEqual(FOLDERLESS_ANIMALS.map((n) => ROOT + n).sort());
    for (const r of all.filter((x) => byFolder(x.path) === null)) {
      expect(r.data.kingdom, r.path).toBe(ROOT + 'animalia');
    }
  });

  it('no row states the retired parent-clade path, and the hog row is gone', () => {
    expect(all.filter((r) => '_parentCladePath' in r.data).map((r) => r.path)).toEqual([]);
    expect(all.some((r) => r.path === ROOT + 'hog')).toBe(false);
  });

  it('each kingdom a species names is a Clade row of rank kingdom', () => {
    const idx = inheritanceIndex();
    for (const k of new Set(all.map((r) => r.data.kingdom as string))) {
      const eff = effectiveRow(k, idx.rows, idx.rules);
      expect(eff.class, k).toBe('/platform/idea/species/Clade');
      expect((eff.data as { rank?: string }).rank ?? 'kingdom', k).toBe('kingdom');
    }
  });
});

/**
 * ⭐ idea-rows D10 — `thermalStrategy` moved from the body plan to the
 * species (physiology is the species'). The ten species whose plan said
 * `ectotherm` at W0 inherit it from their kind (fish, amphibian,
 * arthropod) or state it (the bee and the silkworm); every other species
 * is the default endotherm, as its plan said.
 */
describe('thermalStrategy is the species\' (idea-rows D10)', () => {
  const W0_ECTOTHERMS = [
    'animalia/arthropoda/insecta/hymenoptera/apidae/apis/mellifera',
    'animalia/arthropoda/insecta/lepidoptera/bombycidae/bombyx/mori',
    'animalia/arthropoda/insecta/orthoptera/gryllidae/gryllus/tenebrarum',
    'animalia/chordata/amphibia/anura/ranidae/lithobates/catesbeianus',
    'brown-trout', 'carp', 'eel', 'grey-mullet', 'sturgeon', 'shore-crab',
  ].map((p) => ROOT + p).sort();

  it('⭐ a trout is an ectotherm by its species; the ectotherms are W0\'s', () => {
    const all = rows();
    const ecto = all.filter((r) => r.data.thermalStrategy === 'ectotherm').map((r) => r.path).sort();
    expect(ecto).toEqual(W0_ECTOTHERMS);
    expect(all.find((r) => r.path === ROOT + 'brown-trout')?.data.thermalStrategy).toBe('ectotherm');
  });

  it('no body plan states a thermal strategy any more', () => {
    const idx = inheritanceIndex();
    for (const path of idx.rows.keys()) {
      const eff = effectiveRow(path, idx.rows, idx.rules);
      if (eff.class !== '/platform/idea/species/BodyPlan') continue;
      expect((eff.data as Record<string, unknown>).thermalStrategy, path).toBeUndefined();
    }
  });
});

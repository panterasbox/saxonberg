/**
 * ⭐⭐ Every shipped species has a kingdom, and it is the one its folder
 * always said — census 1 of idea-rows, pinned over the shipped rows.
 *
 * The kingdom used to be found by walking a species' template-path
 * ancestors for a kingdom `Clade`, so eleven species filed outside the
 * taxonomy folders (the shade, the cat, the wolf, the hog and seven
 * fish) had none and read as not animate — a dead player's shade could
 * not open a door. It is now the root of `Species.clade`'s chain — a rung
 * the family kinds state (`kind/animate` · `kind/plant` · `kind/fungus`,
 * the kingdom itself) or a row names nearer (species W5, D11), climbed by
 * each rung's `parent` (D8).
 * The proof that no animate species stopped being so: every row whose
 * folder named a kingdom inherits exactly that kingdom, and the
 * folder-less rows are animals.
 */
import { describe, expect, it } from 'vitest';
import { effectiveRow, inheritanceIndex, isAbstractRow } from '../../../../../../scripts/pack-roots';

/** Every shipped row, read once: reading them again for each species took a quarter of an hour. */
const idx = inheritanceIndex();

/** A species class — every class that extends the base (species W1). */
const SPECIES = /^\/platform\/idea\/species\/(Insect|Animal|Domesticate|AquaticAnimal|Person|ConstructedPerson|Spirit|Plant|Fungus)$/;
const ROOT = '/stuff/idea/species/';
const KINGDOMS = ['animalia', 'plantae', 'fungi', 'constructa'];

/** The species filed outside the taxonomy folders (the hog row is gone, D11). */
const FOLDERLESS_ANIMALS = [
  'shade', 'cat', 'wolf', 'lambret', 'ringtail', 'brown-trout', 'carp', 'eel', 'grey-mullet',
  'shore-crab', 'sperm-whale', 'sturgeon',
];

function rows(): { path: string; data: Record<string, unknown> }[] {
  const out: { path: string; data: Record<string, unknown> }[] = [];
  for (const path of idx.rows.keys()) {
    const eff = effectiveRow(path, idx.rows, idx.rules);
    if (eff.error || !SPECIES.test(eff.class ?? '')) continue;
    if (isAbstractRow(path, idx.rows)) continue;
    out.push({ path, data: eff.data as Record<string, unknown> });
  }
  return out;
}

/** The kingdom a species' rung chain reaches (row data, `parent` by `parent`). */
function kingdomOf(clade: unknown): string | null {
  let at: unknown = clade;
  for (let hops = 0; typeof at === 'string' && hops < 16; hops++) {
    const eff = effectiveRow(at, idx.rows, idx.rules);
    if (eff.error || eff.class !== '/platform/idea/species/Clade') return null;
    const data = eff.data as { rank?: string; parent?: unknown };
    if ((data.rank ?? 'kingdom') === 'kingdom') return at;
    at = data.parent;
  }
  return null;
}

function byFolder(path: string): string | null {
  const first = path.slice(ROOT.length).split('/')[0] ?? '';
  return KINGDOMS.includes(first) && path.split('/').length > 5 ? ROOT + first : null;
}

describe('the kingdom is inherited (idea-rows D8, census 1)', () => {
  const all = rows();

  // 87 until species W2 (D17): the half species and the tutor-bot's row
  // retired (−3), four peoples added (+4).
  // 88 until species W5 (D16): the lambret and the ringtail (+2).
  // 90 until food and drink (W10, W11): the plants its new foods come from (+38).
  it('128 species ship, and every one has a kingdom', () => {
    expect(all).toHaveLength(128);
    const none = all.filter((r) => kingdomOf(r.data.clade) === null);
    expect(none.map((r) => r.path)).toEqual([]);
  });

  it('⭐ a species whose folder named a kingdom inherits exactly that kingdom', () => {
    const wrong = all
      .filter((r) => byFolder(r.path) !== null && kingdomOf(r.data.clade) !== byFolder(r.path))
      .map((r) => `${r.path}: ${String(kingdomOf(r.data.clade))}`);
    expect(wrong).toEqual([]);
  });

  it('⭐⭐ the folder-less species are animals — the shade, the cat, the fish', () => {
    const folderless = all.filter((r) => byFolder(r.path) === null).map((r) => r.path).sort();
    expect(folderless).toEqual(FOLDERLESS_ANIMALS.map((n) => ROOT + n).sort());
    for (const r of all.filter((x) => byFolder(x.path) === null)) {
      expect(kingdomOf(r.data.clade), r.path).toBe(ROOT + 'animalia');
    }
  });

  it('no row states the retired parent-clade path, and the hog row is gone', () => {
    expect(all.filter((r) => '_parentCladePath' in r.data).map((r) => r.path)).toEqual([]);
    expect(all.some((r) => r.path === ROOT + 'hog')).toBe(false);
  });

  it('each kingdom a species names is a Clade row of rank kingdom', () => {
    for (const k of new Set(all.map((r) => kingdomOf(r.data.clade) as string))) {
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
    for (const path of idx.rows.keys()) {
      const eff = effectiveRow(path, idx.rows, idx.rules);
      if (eff.class !== '/platform/idea/species/BodyPlan') continue;
      expect((eff.data as Record<string, unknown>).thermalStrategy, path).toBeUndefined();
    }
  });
});

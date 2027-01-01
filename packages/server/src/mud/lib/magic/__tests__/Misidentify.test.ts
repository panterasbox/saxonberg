/**
 * **The decoy has to be a real thing, or the lie is not believable.**
 *
 * A cursed scroll of identify plants a `believedName` — a record
 * indistinguishable from an honest identification, naming a *different
 * real class*. That is what makes bad information strictly worse than
 * none: the holder finds out by acting on it.
 *
 * The name is **borrowed from the identifiable kinds** — the rows that
 * carry an `identifiedName` — not invented, and not walked from the
 * world's items (sweep-2 Q10: it was a walk of every identifiable thing
 * loaded). It is **seeded by the item**: the same item twice names the
 * same decoy (`docs/uncertainty.md` — the lie is a fact about the thing).
 *
 * ⚠ The read is silent when it breaks: an empty pool falls back to the
 * canned `'something entirely harmless'`, so a tracker that held nothing
 * would still plant *a* name and every existing test would pass. These
 * assert the decoy is a **real other kind's** name, which is the only
 * thing that can tell the two apart.
 */

import "../../../../test-bootstrap";
import type { CompetenceBandName } from '../../advancement/CompetenceBand';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';
import { ExecutionContextApi } from '../../../api/execution-context';
import { StuffApi } from '../../../api/stuff';
import { ShadowApi } from '../../../api/shadow';
import { ContainmentApi } from '../../../api/containment';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import SpellCatalogue from '../../../platform/idea/catalogue/SpellCatalogue';
import Spell from '../../../platform/idea/magic/Spell';
import Scroll from '../../../../../../content/arcana/source/thing/Scroll';
import Good from '../../stuff/Good';
import { IdentifiableMixin } from '../../identification/Identifiable';
import Locale from '../../../platform/place/Locale';
import Species from '../../species/Species';
import Person from '../../../platform/idea/species/Person';
import { Character } from '../../character/Character';
import { Template } from '../../stuff/Template';
import { IDENTIFICATION } from '../../belief/BeliefStore';
import { TrackedApi } from '../../../api/tracked';
import {
  asModule,
  makeStuff,
  stampTemplatePathForTest,
} from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
const SPELL_PATH_PREFIX = '/stuff/idea/magic/Spell/';
const SPELL_CLASS = '/platform/idea/magic/Spell';

const SPELL_SEEDS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../../../content/arcane-library/content/stuff/idea/magic/Spell',
);

// The competence read runs ON the caster since the OO sweep; this
// pins the band per test (credits no-op — PM is disconnected here).
let testBand: CompetenceBandName = 'competent';
/** A good whose type is hidden until identified — test-local (the retired
 * class it replaced had no row but the deleted blue-vial demo). */
class IdentifiableGood extends IdentifiableMixin(Good) {}

class TestCharacter extends Character {
  override async competenceBandFor(): Promise<CompetenceBandName> {
    return testBand;
  }
}

let seq = 0;
let catalogueSingleton: SpellCatalogue | null = null;

async function installCatalogue(): Promise<void> {
  const seeds = readdirSync(SPELL_SEEDS_DIR)
    .filter((f) => f.endsWith('.yaml'))
    .map(
      (f) =>
        (
          YAML.parse(readFileSync(join(SPELL_SEEDS_DIR, f), 'utf-8')) as {
            data: Record<string, unknown>;
          }
        ).data,
    );
  const spy = vi
    .spyOn(Template, 'findByClass')
    .mockImplementation(async (prefix: string): Promise<Template[]> => {
      if (prefix !== SPELL_CLASS) return [];
      return seeds.map((seed) => ({
        path: `${SPELL_PATH_PREFIX}${String(seed.spellId)}`,
        data: seed,
      })) as unknown as Template[];
    });
  if (!catalogueSingleton) {
    catalogueSingleton = makeStuff(() => new SpellCatalogue());
    stampTemplatePathForTest(catalogueSingleton, '/platform/idea/catalogue/SpellCatalogue');
  }
  catalogueSingleton.invalidateCache();
  await catalogueSingleton.onCreate();
  spy.mockRestore();
}

function makeActor(): TestCharacter {
  const n = seq++;
  const species = makeStuff(() => new Person());
  species.setFacultyProfile({ depth: 'mid', serenity: 'mid', composure: 'mid' });
  species.setInnateMixins(['CasterMixin']);
  stampTemplatePathForTest(species, `/stuff/idea/species/test/mi-${n}`);
  const actor = makeStuff(() => new TestCharacter());
  actor.setSpecies(species);
  stampTemplatePathForTest(actor, `/obj/test/mi-actor-${n}`);
  actor.installArcaneReserve();
  return actor;
}

function makeItem(trueName: string): IdentifiableGood {
  const t = makeStuff(() => new IdentifiableGood());
  stampTemplatePathForTest(t, `/obj/test/mi-item-${seq++}`);
  t.setShortDescription('a nondescript thing');
  t.setIdentifiedName(trueName);
  return t;
}

function makeScroll(spellId: string): Scroll {
  const s = makeStuff(() => new Scroll());
  stampTemplatePathForTest(s, `/obj/test/mi-scroll-${seq++}`);
  s.setMarkText('a spiral of pressed characters');
  s.setCarriedSpellPath(`/stuff/idea/magic/Spell/${spellId}`);
  return s;
}

/** Rows that carry an `identifiedName`, as the tracked kinds read them. */
function kindRows(rows: ReadonlyArray<{ path: string; name: string; abstract?: boolean }>): void {
  vi.spyOn(Template, 'findWhereDataHas').mockImplementation(async (field: string) =>
    field !== 'identifiedName'
      ? []
      : (rows.map((r) => ({
          path: r.path,
          abstract: r.abstract,
          data: { identifiedName: r.name },
        })) as unknown as Template[]),
  );
}

/** Read a cursed identify of `subject` by a fresh reader; answer the planted name. */
async function curseOf(subject: IdentifiableGood): Promise<unknown> {
  const room = makeStuff(() => new Locale());
  stampTemplatePathForTest(room, `/obj/test/mi-room-${seq++}`);
  const reader = makeActor();
  ContainmentApi.move(reader, room);
  ContainmentApi.move(subject, room);
  const scroll = makeScroll('identify');
  ContainmentApi.move(scroll, room);
  const giver = vi.spyOn(ExecutionContextApi, 'getCurrentCommandGiver').mockReturnValue(reader);
  // Fire the CURSED branch — `identify.yaml` authors
  // `sense: [misidentify, identify-item, identify-item]`.
  const out = await scroll.dischargeAt(subject, { source: reader, band: 'cursed' });
  giver.mockRestore();
  expect(out.ok).toBe(true);
  return reader.recall(IDENTIFICATION, subject.getTemplatePath()!)?.payload.believedName;
}

describe('misidentify — the decoy is borrowed from the identifiable kinds', () => {
  beforeEach(async () => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
    catalogueSingleton = null;
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => 100000);
    await installCatalogue();
    testBand = 'competent';
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    vi.restoreAllMocks();
  });

  it('⭐ plants a name taken from another REAL kind, never its own, never a canned string', async () => {
    const subject = makeItem('a wand of firebolt');
    const pool = ['a potion of healing', 'a ring of warmth'];
    kindRows([
      // The thing's own kind is in the pool and must never be named.
      { path: subject.getTemplatePath()!, name: 'a wand of firebolt' },
      { path: '/stuff/thing/magic/potion-of-healing', name: pool[0]! },
      { path: '/stuff/thing/magic/ring-of-warmth', name: pool[1]! },
      // A family left abstract is not a thing anyone holds.
      { path: '/stuff/thing/magic/wand', name: 'a wand', abstract: true },
    ]);
    const believed = await curseOf(subject);
    // ⚠ The assertion that can tell a working read from a broken one.
    expect(believed).not.toBe('something entirely harmless');
    expect(pool).toContain(believed);
    // …and never the truth, which would make the curse a free identify.
    expect(believed).not.toBe('a wand of firebolt');
  });

  it('⭐ the same item twice names the same decoy — seeded, never drawn', async () => {
    const names = Array.from({ length: 6 }, (_, i) => `a kind numbered ${i}`);
    kindRows(names.map((name, i) => ({ path: `/stuff/thing/magic/k${i}`, name })));
    const subject = makeItem('a wand of firebolt');
    const first = await curseOf(subject);
    expect(names).toContain(first);
    expect(await curseOf(subject)).toBe(first);
  });

  it('⭐ the kinds are tracked: a row written anywhere re-reads them, and nothing else does', async () => {
    const subject = makeItem('a wand of firebolt');
    const own = { path: subject.getTemplatePath()!, name: 'a wand of firebolt' };
    kindRows([own, { path: '/stuff/thing/magic/old', name: 'an old kind' }]);
    expect(await curseOf(subject)).toBe('an old kind');
    // The rows change, but nobody said so: the tracked answer stands.
    kindRows([own, { path: '/stuff/thing/magic/new', name: 'a new kind' }]);
    expect(await curseOf(subject)).toBe('an old kind');
    // A row write (the template funnel) marks the kinds cold.
    asModule('/platform/idea/hooks/DomainHook', () => TrackedApi.rowWritten('/stuff/thing/magic/new'));
    expect(await curseOf(subject)).toBe('a new kind');
  });

  it('falls back to the canned name when the realm offers no other kind', async () => {
    // The honest degradation: an empty pool must still plant SOMETHING,
    // or a cursed scroll would silently do nothing at all.
    const subject = makeItem('a wand of firebolt');
    kindRows([{ path: subject.getTemplatePath()!, name: 'a wand of firebolt' }]);
    expect(await curseOf(subject)).toBe('something entirely harmless');
  });
});

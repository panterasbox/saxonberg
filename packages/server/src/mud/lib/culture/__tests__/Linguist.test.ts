/**
 * An upbringing and the languages a person knows (culture-language W3, D3):
 *
 * - every person knows the trade tongue (a `common` language) and nobody
 *   lists it; an animal is not a Linguist;
 * - `raiseIn` makes the culture's language known, writes *"Raised in
 *   <culture>."* once and the culture's seed once — a second call writes
 *   nothing new;
 * - a `Cast` row's `upbringing:` runs `raiseIn` at every mint, so a
 *   re-minted Cast knows its language again with no second deed;
 * - a script is read through a known language that names it, and the
 *   common letters (`''`) by everyone;
 * - only the person (or the test stage) may add a language.
 *
 * The rows are the SHIPPED cultures-pack rows; Mongo is faked in memory,
 * one map per collection.
 */

import '../../../../test-bootstrap';
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import Cast from '../../../platform/agent/Cast';
import Extra from '../../../platform/agent/Extra';
import Beast from '../../../platform/agent/Beast';
import Person from '../../../platform/idea/species/Person';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { CultureApi } from '../../../api/culture';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { DocumentApi } from '../../../api/document';
import { DiagnosticApi } from '../../../api/diagnostics';
import { SecurityApi } from '../../../api/security';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { makeStuff, makeStuffAtPath, withRootContext } from '../../security/__tests__/test-setup';
import { CULTURE_SEED_ARCHETYPE } from '../../character/Persona';

const CULTURES = join(dirname(fileURLToPath(import.meta.url)), '../../../../../../content/cultures/content');
const NINEFOLD = '/culture/ninefold-hold/cultures/ninefold-hold';
const HOLD = '/culture/ninefold-hold/languages/hold-tongue';
const TALLY = '/culture/ninefold-hold/scripts/tally';
const TERMINUS = '/culture/terminus/cultures/terminus';
const TRADE = '/platform/languages/trade';

function row(rel: string): Record<string, unknown> {
  return parseYaml(readFileSync(join(CULTURES, rel), 'utf8')) as Record<string, unknown>;
}

/** Stand the shipped rows up in the catalogues, as the store would serve them. */
function rememberRows(): void {
  CultureApi.cultures().remember(NINEFOLD, CultureApi.cultures().parse(row('ninefold-hold/cultures/ninefold-hold.yaml'), NINEFOLD));
  CultureApi.cultures().remember(TERMINUS, CultureApi.cultures().parse(row('terminus/cultures/terminus.yaml'), TERMINUS));
  CultureApi.languages().remember(HOLD, CultureApi.languages().parse(row('ninefold-hold/languages/hold-tongue.yaml'), HOLD));
  CultureApi.languages().remember(
    TRADE,
    CultureApi.languages().parse({ name: 'the trade tongue', handle: 'trade', common: true }, TRADE),
  );
}

let stores: Map<string, Map<string, Record<string, unknown>>>;
let idCounter = 0;
let seq = 0;

function rows(col: string): Record<string, unknown>[] {
  return [...(stores.get(col)?.values() ?? [])];
}

const applier = () => makeStuff(() => new TemplateApplier());
const people = () => makeStuffAtPath(() => new Person(), `/stuff/idea/species/_test/people-${seq++}`);

function cast(path: string): Cast {
  const c = makeStuffAtPath(() => new Cast(), path);
  c.setSpecies(people());
  return c;
}

beforeEach(() => {
  StuffApi.clearAll();
  stores = new Map();
  idCounter = 0;
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>) =>
      rows(col).filter((d) => Object.entries(query).every(([k, v]) => d[k] === v)) as never,
  );
  vi.spyOn(pm, 'save').mockImplementation(async (col: string, doc: Record<string, unknown>) => {
    const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
    if (!stores.has(col)) stores.set(col, new Map());
    stores.get(col)!.set(id, { ...doc, _id: id });
    return id;
  });
  spySaveMany(pm);
  WorldClockApi._setNowProviderForTesting(() => 1_000_000_000);
  rememberRows();
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

describe('knowing a language', () => {
  it('everyone knows the trade tongue, and nobody lists it', async () => {
    const trade = CultureApi.languages().need(TRADE);
    const hold = CultureApi.languages().need(HOLD);
    const bev = cast(`/world/_test/agent/bev-${seq++}`);
    const porter = makeStuffAtPath(() => new Extra(), `/world/_test/agent/porter-${seq++}`);
    for (const p of [bev, porter]) {
      expect(MixinApi.isLinguist(p)).toBe(true);
      expect(p.knowsLanguage(trade)).toBe(true);
      expect(p.knowsLanguage(hold)).toBe(false);
    }
    await applier().apply(bev, { upbringing: { culture: TERMINUS, locality: '/address/terminus' } }, { mode: 'mint' });
    expect(bev.getLanguages()).toEqual([]);
  });

  it('an animal is not a Linguist', () => {
    const wolf = makeStuffAtPath(() => new Beast(), `/stuff/agent/_test/wolf-${seq++}`);
    expect(MixinApi.isLinguist(wolf)).toBe(false);
  });

  it('a script is read through a known language that names it; the common letters by everyone', async () => {
    const tolla = cast(`/world/_test/agent/tolla-${seq++}`);
    expect(tolla.readsScript('')).toBe(true);
    expect(tolla.readsScript(TALLY)).toBe(false);
    await withRootContext(tolla, 'raise', () => tolla.raiseIn(NINEFOLD, '/address/ninefold-hold'));
    expect(tolla.readsScript(TALLY)).toBe(true);
    expect(tolla.readsScript('/platform/scripts/braille')).toBe(false);
  });

  it('only the person (or the test stage) adds a language', async () => {
    const tolla = cast(`/world/_test/agent/tolla-${seq++}`);
    const other = cast(`/world/_test/agent/other-${seq++}`);
    await expect(async () => withRootContext(other, 'teach', () => tolla.addLanguage(HOLD))).rejects.toThrow(/denied addLanguage/);
    expect(tolla.getLanguages()).toEqual([]);
    await withRootContext(tolla, 'learn', () => tolla.addLanguage(HOLD));
    expect(tolla.getLanguages()).toEqual([HOLD]);
  });
});

describe('raiseIn — the upbringing', () => {
  it('writes the deed and the seed once; a second call writes nothing new', async () => {
    const path = `/world/_test/agent/tolla-${seq++}`;
    const tolla = cast(path);
    await withRootContext(tolla, 'raise', () => tolla.raiseIn(NINEFOLD, '/address/ninefold-hold'));
    const deeds = () => rows('chronicles').filter((d) => d.owner === path && d.key === 'upbringing');
    const seeds = () => rows('disposition_events').filter((d) => d.owner === path && d.archetype === CULTURE_SEED_ARCHETYPE);
    expect(deeds()).toHaveLength(1);
    expect(deeds()[0]).toMatchObject({
      kind: 'deed',
      text: 'Raised in Ninefold Hold.',
      where: '/address/ninefold-hold',
      when: 0,
      tags: ['upbringing', `culture:${NINEFOLD}`],
    });
    const seeded = seeds();
    expect(seeded.map((s) => s.disposition).sort()).toEqual(
      CultureApi.cultures().need(NINEFOLD).seed.map((s) => s.disposition).sort(),
    );
    // The culture seed is passed at the row's own scale, as the species seed is.
    for (const s of CultureApi.cultures().need(NINEFOLD).seed) {
      expect(seeded.find((r) => r.disposition === s.disposition)).toMatchObject({ kind: 'claim', valence: s.valence });
    }
    const before = [...stores.values()].reduce((n, m) => n + m.size, 0);
    await withRootContext(tolla, 'raise', () => tolla.raiseIn(NINEFOLD, '/address/ninefold-hold'));
    expect([...stores.values()].reduce((n, m) => n + m.size, 0)).toBe(before);
    expect(tolla.getLanguages()).toEqual([HOLD]);
  });

  it('⭐ a re-minted Cast with a Ninefold upbringing knows the hold tongue again — and is raised once', async () => {
    const path = `/world/_test/agent/tolla-${seq++}`;
    const data = { upbringing: { culture: NINEFOLD, locality: '/address/ninefold-hold' } };
    const first = cast(path);
    await applier().apply(first, data, { mode: 'mint' });
    const hold = CultureApi.languages().need(HOLD);
    expect(first.knowsLanguage(hold)).toBe(true);

    // A restart: the live world is gone, the ledgers are not.
    StuffApi.clearAll();
    rememberRows();
    const again = cast(path);
    expect(again.knowsLanguage(hold)).toBe(false);
    await applier().apply(again, data, { mode: 'mint' });
    expect(again.knowsLanguage(hold)).toBe(true);
    expect(rows('chronicles').filter((d) => d.owner === path && d.key === 'upbringing')).toHaveLength(1);
  });

  it('⭐ a restore drops a language whose row is gone, and says so; an authored row still throws (P3)', async () => {
    const GONE = '/culture/ninefold-hold/languages/gone-tongue';
    vi.spyOn(DocumentApi, 'read').mockResolvedValue(null);
    const record = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
    const c = cast(`/world/_test/agent/x-${seq++}`);
    // Authored (the applier minting a row): the missing language throws.
    await expect(applier().apply(c, { languages: [HOLD, GONE] }, { mode: 'mint' })).rejects.toThrow(/gone-tongue/);
    // Restored (inside the spine): it is dropped, the rest restores.
    vi.spyOn(SecurityApi, 'isWithin').mockReturnValue(true);
    await applier().apply(c, { languages: [HOLD, GONE] }, { mode: 'restore' });
    expect(c.getLanguages()).toEqual([HOLD]);
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ channel: 'persistence', message: expect.stringContaining(GONE) }));
  });

  it('a non-path upbringing throws at the setter', () => {
    const c = cast(`/world/_test/agent/x-${seq++}`);
    expect(() => c.setUpbringing({ culture: 'ninefold', locality: '/address/ninefold-hold' })).toThrow(/not a path/);
    expect(() => c.setUpbringing({ culture: NINEFOLD, locality: 'the hold' })).toThrow(/not a path/);
  });
});

/**
 * Test-local: stand up SHIPPED rows from the YAML on disk, hydrated by the
 * kernel's own `TemplateApplier` — so these tests prove the rows, not a
 * hand-written copy of them.
 */
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { rowFile, packFiles, shippedDocuments } from '@saxonberg/server/pack-roots';
import TemplateApplier from '@saxonberg/server/mud/platform/idea/TemplateApplier';
import { rememberShipped } from '@saxonberg/server/mud/lib/maturation/__tests__/profiles';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import {
  makeStuff,
  makeStuffAtPath,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';

const CLASSES: Record<string, () => Stuff> = {};

/** The file a path is authored in, a row's or a document's, in any pack; null when none ships it. */
export function shippedFile(path: string): string | null {
  const at = packFiles().filter((f) => f.tree !== 'source' && f.address === path);
  return (at.find((f) => f.tree === 'content') ?? at[0])?.file ?? null;
}

/**
 * A row's parsed `{ class, data }`, as the game reads it: a row that
 * `extends:` a kind (the `dairy` and `animal-fat` kinds — idea-rows W4)
 * takes the kind's class and lines under its own (a shallow merge; no dairy
 * field merges by key).
 */
export function readRow(path: string): { class: string; data: Record<string, unknown> } {
  const own = YAML.parse(readFileSync(rowFile(path), 'utf8')) as { class?: string; extends?: string; data?: Record<string, unknown> };
  if (typeof own.extends !== 'string') return own as { class: string; data: Record<string, unknown> };
  const parent = readRow(own.extends);
  return { class: own.class ?? parent.class, data: { ...parent.data, ...(own.data ?? {}) } };
}

/** Hydrate an idea row (material / profile / schedule) at its path. */
export async function hydrate<T extends Stuff>(path: string): Promise<T> {
  const found = StuffApi.findByTemplatePath<T>(path);
  if (found) return found;
  const row = readRow(path);
  // ⭐ A material row names its KIND (material decomposition); every kind is
  // a module at its class path, so the row's own class is loaded — never a
  // stand-in that would silently drop the fields its kind declares.
  let make = CLASSES[row.class];
  if (!make && row.class.startsWith('/platform/idea/material/')) {
    const Kind = ((await import(`@saxonberg/server/mud${row.class}`)) as { default: new () => Stuff }).default;
    make = () => new Kind();
  }
  if (!make) throw new Error(`rows.ts: no class for ${row.class}`);
  const s = makeStuffAtPath(make, path) as unknown as T;
  // ⚠ `composition` and `electricalConductivity` reach the clone pipeline
  // at apply time, which a unit test has no store behind; neither is read
  // by anything these tests prove. Nor is `smells`: an aroma is a Document
  // the setter reads from the store, and since the material decomposition
  // every dairy row's kind composes Odor (a ConsumableMaterial row's smell
  // used to be dropped silently). The smell is the senses suite's to prove.
  const { composition: _c, electricalConductivity: _e, smells: _s, burning: _b, ...data } = row.data;
  await makeStuff(() => new TemplateApplier()).apply(s, data, { mode: 'mint' });
  return s;
}

/** Every row sitting in a folder (`/trade/dairying/idea/material`). */
export function pathsIn(folder: string): string[] {
  const found = packFiles()
    .filter((f) => f.tree === 'content' && f.address.slice(0, f.address.lastIndexOf('/')) === folder)
    .map((f) => f.address);
  if (found.length === 0) throw new Error(`no rows in ${folder}`);
  return found;
}

const M = '/trade/dairying/idea/material/';
export const MAT = {
  milk: '/trade/ranching/idea/material/food/milk',
  eweMilk: '/trade/ranching/idea/material/food/ewe-milk',
  goatMilk: '/trade/ranching/idea/material/food/goat-milk',
  skim: `${M}skim-milk`,
  cream: `${M}cream`,
  churned: `${M}churned-cream`,
  buttermilk: `${M}buttermilk`,
  butter: `${M}butter`,
  whey: `${M}whey`,
  renneted: `${M}renneted-milk`,
  softCurd: `${M}soft-curd`,
  firmCurd: `${M}firm-curd`,
  softCheese: `${M}soft-cheese`,
  hardCheese: `${M}hard-cheese`,
  rennet: `${M}rennet`,
};

/** Every dairying material, profile and schedule, plus the three milks. */
export async function standUpTheTrade(): Promise<void> {
  for (const p of [MAT.milk, MAT.eweMilk, MAT.goatMilk]) await hydrate(p);
  for (const p of pathsIn('/trade/dairying/idea/material')) await hydrate(p);
  // The profiles and schedules are the pack's DOCUMENTS (load-on-use W4).
  for (const kind of ['maturation-profile', 'fraction-schedule']) {
    const shipped = shippedDocuments(kind).filter((d) => d.pack === 'trade-dairying');
    if (shipped.length === 0) throw new Error(`trade-dairying ships no ${kind}`);
    for (const { path } of shipped) rememberShipped(path);
  }
}

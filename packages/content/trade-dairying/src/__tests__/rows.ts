/**
 * Test-local: stand up SHIPPED rows from the YAML on disk, hydrated by the
 * kernel's own `TemplateApplier` — so these tests prove the rows, not a
 * hand-written copy of them.
 */
import { readFileSync, existsSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';
import TemplateApplier from '@saxonberg/server/mud/platform/idea/TemplateApplier';
import { rememberShipped } from '@saxonberg/server/mud/lib/maturation/__tests__/profiles';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import {
  makeStuff,
  makeStuffAtPath,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';

/** `packages/content`. */
export const CONTENT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** This pack's root. */
export const PACK = join(CONTENT, 'trade-dairying');

const CLASSES: Record<string, () => Stuff> = {};

/** The YAML file a template path is authored in, in any pack. */
export function rowFile(path: string): string | null {
  for (const pack of readdirSync(CONTENT)) {
    const f = join(CONTENT, pack, 'content', `${path}.yaml`);
    if (existsSync(f)) return f;
    // …or a DOCUMENT, stored at the pack's root + its content dir + file
    // (`/platform/placements/on` → platform's `content/placements/on.yaml`).
    const manifest = join(CONTENT, pack, 'pack.yaml');
    if (!existsSync(manifest)) continue;
    const m = (YAML.parse(readFileSync(manifest, 'utf8')) ?? {}) as { id?: string; root?: string };
    const root = m.root ?? `/${m.id ?? pack}`;
    if (path.startsWith(`${root}/`)) {
      const d = join(CONTENT, pack, 'content', `${path.slice(root.length + 1)}.yaml`);
      if (existsSync(d)) return d;
    }
  }
  return null;
}

/**
 * A row's parsed `{ class, data }`, as the game reads it: a row that
 * `extends:` a kind (the `dairy` and `animal-fat` kinds — idea-rows W4)
 * takes the kind's class and lines under its own (a shallow merge; no dairy
 * field merges by key).
 */
export function readRow(path: string): { class: string; data: Record<string, unknown> } {
  const f = rowFile(path);
  if (!f) throw new Error(`no row on disk for ${path}`);
  const own = YAML.parse(readFileSync(f, 'utf8')) as { class?: string; extends?: string; data?: Record<string, unknown> };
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
  // Nor is butter's `latentHeatOfFusion` (idea-rows F2): its `J/kg`
  // marshaller is not among the v1 units this harness installs, and no
  // dairy test here sets or melts butter.
  const { composition: _c, electricalConductivity: _e, smells: _s, burning: _b, latentHeatOfFusion: _l, ...data } = row.data;
  await makeStuff(() => new TemplateApplier()).apply(s, data, { mode: 'mint' });
  return s;
}

/** Every row under a pack-relative dir (e.g. `trade/dairying/idea/material`). */
export function pathsUnder(dir: string): string[] {
  const abs = join(PACK, 'content', dir);
  return readdirSync(abs)
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => `/${dir}/${f.replace(/\.yaml$/, '')}`);
}

const M = '/trade/dairying/idea/material/';
export const MAT = {
  milk: '/stuff/idea/material/food/milk',
  eweMilk: '/stuff/idea/material/food/ewe-milk',
  goatMilk: '/stuff/idea/material/food/goat-milk',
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
  for (const p of pathsUnder('trade/dairying/idea/material')) await hydrate(p);
  // The profiles and schedules are DOCUMENTS (load-on-use W4): the pack's
  // `content/maturation-profiles/` and `content/fraction-schedules/`.
  for (const [dir, kind] of [['maturation-profiles', 'maturation-profiles'], ['fraction-schedules', 'fraction-schedules']] as const) {
    for (const f of readdirSync(join(PACK, 'content', dir)).filter((n) => n.endsWith('.yaml'))) {
      rememberShipped(`/trade/dairying/${kind}/${f.replace(/\.yaml$/, '')}`);
    }
  }
}

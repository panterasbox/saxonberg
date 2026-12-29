/**
 * flavor-census — what every shipped food tastes and smells of, how one
 * person likes it, and what it feeds, written down so that two builds can be
 * compared by reading (food-and-drink plan, D9). A tool, not a gate: nothing
 * passes or fails.
 *
 * It mints every shipped food MATERIAL and the one-shot output of every food
 * and drink RECIPE from reference inputs, headless, out of the shipped rows,
 * and writes `docs/plans/food-and-drink/flavor-census-<stage>.md`:
 *
 *     FLAVOR_CENSUS=before pnpm -C packages/server flavor-census
 *
 * ⚠ It runs under vitest (`__tests__/flavor-census.run.test.ts`, skipped
 * unless `FLAVOR_CENSUS` names a stage), as `combat-gym` does: a craft wants
 * somebody to be its author, and only the framework or a test may say who is
 * acting. The runner hands that in ({@link CraftAs}); this file fakes nothing.
 *
 * ⭐ **It asks what a player's `taste`, `smell` and `look` ask, and nothing
 * under them**: the two modalities by name, the body's `tongue` and `nose`,
 * the nutrition label's own line. The making is `CraftingApi.craft`. So a
 * change to how a dish remembers itself shows up here without this file
 * changing, which is the only reason it is worth re-running.
 *
 * The reference conditions, all fixed so that two runs are byte-identical:
 *
 *   - **one taster**, seeded on the path `/census/taster`, with no species,
 *     no hunger, no training and nothing eaten before. Nothing is swallowed,
 *     so no reading changes the next.
 *   - **one cook per recipe**, alone in an empty room with a fire at exactly
 *     the heat the recipe asks for, burning oak; tools and the serving vessel
 *     are the shipped rows. A recipe with choices is made plain.
 *   - **pinned inputs** ({@link BULK_PINS}, {@link ITEM_PINS}). A category
 *     with no pin takes the first shipped candidate by path and is listed at
 *     the end, because a new row could change which one that is.
 *   - **everything is read at 293 K**, a dish off the fire once it has cooled.
 *   - no `settings` rows are installed, so every dial reads its code default.
 *
 * ⭐ **The larder, cooked** reads every raw food with a flavor that heat moves four
 * ways, alone and by its own rates: raw, ten minutes and an hour at the boil,
 * and forty minutes in a 450 K oven. It is what a cook learns by standing
 * there, and the place to see an onion turn.
 *
 * ⚠ A recipe that cannot be made is LISTED with the reason, never skipped.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import YAML from 'yaml';
import {
  CONTENT,
  effectiveRows,
  kindDocumentFiles,
  packManifests,
  shippedKindDirs,
  templateRows,
} from './pack-roots';
import { makeStuff, makeStuffAtPath } from '../src/mud/lib/security/__tests__/test-setup';
import { PersistenceManager } from '../src/backend/PersistenceManager';
import { Collections } from '../src/mud/lib/persistence/Collections';
import { installV1QuantityMarshallers } from '../src/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { BulkableApi } from '../src/mud/api/bulk';
import { ContainmentApi } from '../src/mud/api/containment';
import type { CraftOutcome, CraftRequest } from '../src/mud/api/crafting';
import { MixinApi } from '../src/mud/api/mixin';
import { PerceptionApi } from '../src/mud/api/perception';
import { StuffApi } from '../src/mud/api/stuff';
import type { BulkPayload } from '../src/mud/lib/bulk/Bulkable';
import type { Recipe } from '../src/mud/lib/craft/Recipe';
import { Creature } from '../src/mud/lib/creature/Creature';
import type Material from '../src/mud/lib/material/Material';
import { Piecewise } from '../src/mud/lib/Trajectory';
import { Freshness } from '../src/mud/lib/material/Freshness';
import { Bite } from '../src/mud/lib/metabolism/Bite';
import { NutritionLabelMixin } from '../src/mud/lib/metabolism/NutritionLabel';
import { TemplatePaths } from '../src/mud/lib/paths';
import { Quantity } from '../src/mud/lib/quantity';
import { ContainableMixin } from '../src/mud/lib/spatial/Containable';
import { ContainerMixin, type Container } from '../src/mud/lib/spatial/Container';
import Good from '../src/mud/lib/stuff/Good';
import { Idea } from '../src/mud/lib/stuff/Idea';
import type { Stuff } from '../src/mud/lib/stuff/Stuff';
import { ThermalMixin } from '../src/mud/lib/thermal/Thermal';
import type RecipeCatalogue from '../src/mud/platform/idea/catalogue/RecipeCatalogue';
import type { SmellModality } from '../src/mud/platform/idea/modalities/SmellModality';
import type { TasteModality } from '../src/mud/platform/idea/modalities/TasteModality';
import WorldClockRegistry from '../src/mud/platform/idea/registry/WorldClockRegistry';
import GradedReceptacle from '../src/mud/platform/thing/GradedReceptacle';
import Oven from '../src/mud/platform/thing/Oven';

/** Make `request` with `maker` as its author — the runner's, since only a test or the framework may name one. */
export type CraftAs = (maker: Stuff, request: CraftRequest) => Promise<CraftOutcome>;

const OUT_DIR = join(CONTENT, '..', '..', 'docs', 'plans', 'food-and-drink');

/** Dave's Bar's menu, in the order a reader looks for it. */
const BAR_MENU = [
  'martini', 'gin-tonic', 'negroni', 'tom-collins', 'gimlet', 'vodka-soda',
  'moscow-mule', 'cosmopolitan', 'screwdriver', 'old-fashioned', 'whiskey-sour',
  'manhattan', 'whiskey-ginger', 'daiquiri', 'mojito', 'dark-and-stormy',
  'cuba-libre', 'margarita', 'paloma', 'aperol-spritz', 'coffee', 'pint',
  'glass-of-red', 'glass-of-white', 'glass-of-sparkling', 'soft-drink',
];

/** A bulk slot's reference: the material poured, and the recipe whose record rides on it. */
interface BulkPin {
  material: string;
  /** Pour what THIS recipe made (its record), under `material`'s name. */
  madeBy?: string;
}

/** category → what a bulk slot of it is filled with. */
const BULK_PINS: Readonly<Record<string, BulkPin>> = {
  aperitivo: { material: '/trade/distilling/idea/material/spirit/aperitivo' },
  barley: { material: '/goods/cuisine/idea/material/cereal/barley-grain' },
  beer: { material: '/trade/brewing/idea/material/ale' },
  'bitter-liqueur': { material: '/trade/distilling/idea/material/spirit/bitter-liqueur' },
  bitters: { material: '/trade/distilling/idea/material/spirit/bitters' },
  blackstrap: { material: '/trade/sugar/idea/material/blackstrap' },
  blood: { material: '/stuff/idea/material/food/meat/blood' },
  'bone-meal': { material: '/stuff/idea/material/mineral/bone-meal' },
  bran: { material: '/stuff/idea/material/food/cereal/bran' },
  brine: { material: '/stuff/idea/material/bulk/salt-water' },
  'candle-stock': { material: '/trade/cooking/idea/material/tallow' },
  coffee: { material: '/goods/cuisine/idea/material/coffee' },
  cola: { material: '/trade/bottling/idea/material/cola' },
  'cooking-fat': { material: '/trade/cooking/idea/material/tallow' },
  'olive-oil': { material: '/trade/cooking/idea/material/olive-oil' },
  'cranberry-juice': { material: '/trade/bottling/idea/material/cranberry-juice' },
  'dark-rum': { material: '/trade/distilling/idea/material/spirit/rum-dark' },
  dough: { material: '/stuff/idea/material/food/dough/dough', madeBy: 'dough' },
  'dry-vermouth': { material: '/trade/winemaking/idea/material/dry-vermouth' },
  fat: { material: '/trade/cooking/idea/material/tallow' },
  'first-molasses': { material: '/trade/sugar/idea/material/molasses' },
  flour: { material: '/stuff/idea/material/food/cereal/wheat-flour' },
  gin: { material: '/trade/distilling/idea/material/spirit/gin' },
  'ginger-beer': { material: '/trade/bottling/idea/material/ginger-beer' },
  'grain-whisky': { material: '/trade/distilling/idea/material/spirit/grain-whisky' },
  'grapefruit-soda': { material: '/trade/bottling/idea/material/grapefruit-soda' },
  'green-malt': { material: '/trade/malting/idea/material/green-malt' },
  grist: { material: '/stuff/idea/material/food/cereal/grist' },
  'brined-vegetable': { material: '/trade/cooking/idea/material/salted-cabbage', madeBy: 'salted-cabbage' },
  butter: { material: '/trade/dairying/idea/material/butter' },
  honey: { material: '/trade/apiculture/idea/material/honey' },
  ice: { material: '/stuff/idea/material/bulk/ice' },
  'lemon-juice': { material: '/trade/hospitality/idea/material/lemon-juice' },
  'lime-juice': { material: '/trade/hospitality/idea/material/lime-juice' },
  'malt-whisky': { material: '/trade/distilling/idea/material/spirit/whiskey' },
  milk: { material: '/stuff/idea/material/food/milk' },
  mixer: { material: '/trade/bottling/idea/material/cola' },
  'neutral-spirit': { material: '/trade/distilling/idea/material/spirit/neutral-spirit' },
  cream: { material: '/trade/dairying/idea/material/cream' },
  'orange-juice': { material: '/trade/hospitality/idea/material/orange-juice' },
  'orange-liqueur': { material: '/trade/distilling/idea/material/spirit/orange-liqueur' },
  'proofed-dough': { material: '/stuff/idea/material/food/dough/proofed-dough', madeBy: 'dough' },
  red: { material: '/trade/winemaking/idea/material/red' },
  rum: { material: '/trade/distilling/idea/material/spirit/rum-light' },
  salt: { material: '/stuff/idea/material/mineral/salt' },
  sand: { material: '/stuff/idea/material/earth/sand' },
  'soda-water': { material: '/trade/bottling/idea/material/soda-water' },
  sparkling: { material: '/trade/winemaking/idea/material/sparkling' },
  sugar: { material: '/trade/sugar/idea/material/sugar' },
  'sweet-vermouth': { material: '/trade/winemaking/idea/material/sweet-vermouth' },
  syrup: { material: '/goods/cuisine/idea/material/simple-syrup' },
  tea: { material: '/goods/cuisine/idea/material/tea' },
  tequila: { material: '/trade/distilling/idea/material/spirit/tequila' },
  tonic: { material: '/trade/bottling/idea/material/tonic' },
  vodka: { material: '/trade/distilling/idea/material/spirit/vodka' },
  water: { material: '/stuff/idea/material/bulk/water' },
  'wheat-flour': { material: '/stuff/idea/material/food/cereal/wheat-flour' },
  whey: { material: '/trade/dairying/idea/material/whey' },
  whiskey: { material: '/trade/distilling/idea/material/spirit/blended-whisky' },
  white: { material: '/trade/winemaking/idea/material/white' },
  wine: { material: '/trade/winemaking/idea/material/red' },
};

/** category → the shipped row an item slot of it is given. */
const ITEM_PINS: Readonly<Record<string, string>> = {
  barley: '/goods/cuisine/thing/crop/barley',
  bread: '/goods/cuisine/thing/food/lean-loaf',
  cane: '/goods/cuisine/thing/crop/cane',
  casing: '/trade/cooking/thing/provision/casing',
  cheese: '/trade/dairying/thing/wheel',
  cherry: '/goods/cuisine/thing/produce/cherry',
  egg: '/trade/ranching/thing/egg',
  fat: '/trade/ranching/thing/leaf-fat',
  fruit: '/goods/cuisine/thing/produce/cherry',
  grain: '/goods/cuisine/thing/crop/barley',
  grape: '/goods/cuisine/thing/produce/grape',
  grapefruit: '/goods/cuisine/thing/produce/grapefruit',
  honey: '/trade/apiculture/thing/comb',
  ice: '/stuff/thing/casting/ice-block',
  juniper: '/goods/cuisine/thing/produce/juniper-berries',
  lemon: '/goods/cuisine/thing/produce/lemon',
  lime: '/goods/cuisine/thing/produce/lime',
  'loaf-sugar': '/trade/sugar/thing/sugar-loaf',
  meat: '/stuff/thing/items/stew-meat',
  'meat of fine grade': '/stuff/thing/items/prime-cut',
  mint: '/goods/cuisine/thing/produce/mint',
  offal: '/stuff/thing/items/offal',
  olive: '/goods/cuisine/thing/produce/olive',
  orange: '/goods/cuisine/thing/produce/orange',
  preserved: '/goods/cuisine/thing/larder/ration-stock',
  tomato: '/goods/cuisine/thing/produce/tomato',
  loin: '/trade/cooking/thing/cut/cut-loin',
  fish: '/trade/fishing/thing/fillet',
  onion: '/goods/cuisine/thing/crop/onion',
  chicken: '/trade/cooking/thing/cut/cut-breast',
  salt: '/stuff/thing/salt-crystals',
  sand: '/trade/glass/thing/sand',
  suet: '/trade/ranching/thing/suet',
  'root-vegetable': '/goods/cuisine/thing/larder/root-vegetables',
  vegetable: '/goods/cuisine/thing/larder/root-vegetables',
  vell: '/trade/cooking/thing/provision/vell',
};

/**
 * category → matter no row is made of, because a shipped thing BECOMES it by standing
 * about: a pod that cures, a leaf that withers and is fired. The thing, what it has
 * become, and what a cook then did to it over a fire.
 */
const BECOMES: Readonly<Record<string, { row: string; material: string; kelvin?: number; minutes?: number }>> = {
  cocoa: {
    row: '/goods/cuisine/thing/produce/wet-cocoa', material: '/goods/cuisine/idea/material/oilseed/cocoa', kelvin: 410, minutes: 30,
  },
  'tea-leaf': { row: '/goods/cuisine/thing/produce/tea-leaves', material: '/goods/cuisine/idea/material/spice/tea-leaf' },
  vanilla: { row: '/goods/cuisine/thing/produce/spice/vanilla', material: '/goods/cuisine/idea/material/spice/vanilla' },
};

/** capability → the shipped row, for a tool whose CLASS says what it does (a row scan cannot see it). */
const TOOL_PINS: Readonly<Record<string, string>> = {
  press: '/trade/winemaking/thing/small-press',
  tap: '/trade/hospitality/thing/tap',
};

// ───────────────────────── the shipped rows, in memory ─────────────────────────

type Doc = Record<string, unknown>;

function at(doc: Doc, key: string): unknown {
  return key.split('.').reduce<unknown>(
    (acc, part) => (typeof acc === 'object' && acc !== null ? (acc as Doc)[part] : undefined),
    doc,
  );
}

function meets(have: unknown, want: unknown): boolean {
  if (want === null) return have === null || have === undefined;
  if (typeof want !== 'object') return Array.isArray(have) ? have.includes(want) : have === want;
  const ops = want as Doc;
  return Object.entries(ops).every(([op, v]) => {
    switch (op) {
      case '$in': return (v as unknown[]).includes(have);
      case '$exists': return (have !== undefined) === Boolean(v);
      case '$type': return typeof have === v;
      case '$ne': return have !== v;
      case '$gte': return String(have) >= String(v);
      case '$gt': return String(have) > String(v);
      case '$lte': return String(have) <= String(v);
      case '$lt': return String(have) < String(v);
      case '$regex': return new RegExp(String(v), String(ops.$options ?? '')).test(String(have ?? ''));
      case '$options': return true;
      default: throw new Error(`flavor-census: the store was asked '${op}', which it does not answer`);
    }
  });
}

function matches(doc: Doc, query: Doc): boolean {
  return Object.entries(query).every(([key, want]) => {
    if (key === '$or') return (want as Doc[]).some((q) => matches(doc, q));
    if (key === '$and') return (want as Doc[]).every((q) => matches(doc, q));
    return meets(at(doc, key), want);
  });
}

/** Every shipped template row and document, answered from memory by the store's own door. */
function installShippedStore(): void {
  const content: Doc[] = [...templateRows().values()].map((r) => ({ ...r.raw, path: r.path }));
  const documents: Doc[] = [];
  const kindOfDir = shippedKindDirs();
  for (const pack of packManifests()) {
    for (const f of kindDocumentFiles(join(pack.dir, 'content'))) {
      if (!f.file.endsWith('.yaml')) continue;
      const kind = kindOfDir.get(f.dir)?.kind;
      if (!kind) continue;
      documents.push({
        path: `${pack.root}/${f.rel}`,
        owner: pack.root,
        kind,
        data: (YAML.parse(readFileSync(f.file, 'utf8')) ?? {}) as Doc,
      });
    }
  }
  const byPath = new Map(content.map((d) => [d.path as string, d]));
  const pm = PersistenceManager.get();
  const stand = pm as unknown as Record<string, unknown>;
  stand.isConnected = () => true;
  stand.save = async () => 'census';
  stand.saveMany = async (_c: string, writes: unknown[]) => writes.length;
  stand.findById = async () => null;
  stand.find = async (collection: string, query: Doc = {}) => {
    if (collection === Collections.Content) {
      if (typeof query.path === 'string') {
        const hit = byPath.get(query.path);
        return hit ? [structuredClone(hit)] : [];
      }
      return content.filter((d) => matches(d, query)).map((d) => structuredClone(d));
    }
    if (collection === Collections.Documents) {
      return documents.filter((d) => matches(d, query)).map((d) => structuredClone(d));
    }
    return [];
  };
}

// ───────────────────────── the reference people and places ─────────────────────────

/** A room with nothing in it but what the recipe asks for. */
class CensusKitchen extends ContainerMixin(Idea) {}

/** A cook whose fire reaches exactly what the recipe asks for. */
class CensusCook extends ThermalMixin(ContainerMixin(ContainableMixin(Idea))) {
  public fireK = 0;
  public override reachableHeatK(): number {
    return this.fireK;
  }
}

/** The nutrition label, borrowed for hosts that do not wear one. */
class CensusLabel extends NutritionLabelMixin(Good) {}

/** The pickling crock's profile: a vegetable in salt makes its own acid. */
const LACTO = '/trade/cooking/maturation-profiles/lacto';
const OAK = '/stuff/idea/material/wood/oak';
const FILL_L = 5;
/** What everything is read at, K: a room's. */
const ROOM_K = 293;

let taster: Creature;

/** A label's figure at the precision a person compares by. */
const readable = (n: string): string => String(Number(Number(n).toPrecision(3)));

/** What one sitting of `food` feeds, in points of each stock, by the body's own arithmetic. */
function sittingOf(food: Stuff): string {
  const body = makeStuff(() => new Creature());
  const pool = MixinApi.isBulkable(food) && food.holdsFood() ? BulkableApi.slotFor(food, undefined) : null;
  const material = pool ? pool.getMaterial() : MixinApi.isTangible(food) ? food.getMaterial() : null;
  if (!material) return '';
  const kg = pool ? pool.getMassKg() : MixinApi.isTangible(food) ? food.getMass().rawValue() : 0;
  // A whole is eaten a portion at a time (`Eating.eat`).
  const sittingKg = MixinApi.isPortioned(food) ? food.portionKg() : kg;
  const litres = pool ? Math.min(0.4, pool.getAmount().rawValue()) : new Bite(sittingKg, material, 'portion').litres;
  const payload = pool ? new Freshness(pool).ingestPayload() : MixinApi.isFresh(food) ? food.ingestPayload() : null;
  body.ingest(material, Quantity.of(litres, 'L'), 'solid', payload, kg);
  const pools = body.digestionPools;
  const fuel = (pools.carb ?? 0) + (pools.sugar ?? 0) + (pools.fat ?? 0);
  const parts: string[] = [];
  for (const [points, word] of [[fuel, 'food'], [pools.water, 'water'], [pools.protein, 'protein'], [pools['vitamin-c'], 'vitamin c']] as const) {
    if ((points ?? 0) >= 0.5) parts.push(`${Math.round(points ?? 0)} ${word}`);
  }
  return parts.length > 0 ? ` — feeds ${parts.join(', ')}` : '';
}

/** What one person makes of `food`: the reads `taste`, `smell` and `look` make. */
async function readingOf(food: Stuff): Promise<{ taste: string; smell: string; liking: string; label: string }> {
  // A stoppered bottle gives a nose nothing; the census draws the cork.
  if (MixinApi.isSealable(food) && !food.isOpen()) food.setOpen(true);
  // A dish comes off the fire hot, and hot is all it would read as.
  if (MixinApi.isThermal(food)) food.setContentsTemperature(ROOM_K);
  const taste = PerceptionApi.modalityByName('taste') as TasteModality;
  const smell = PerceptionApi.modalityByName('smell') as SmellModality;
  // The verbs' own wait: a first read may find an ingredient or an aroma cold.
  for (let pass = 0; pass < 3; pass++) {
    for (const n of taste.flavorOf(food).aromas.notes) PerceptionApi.aromas().resolve(n.aroma);
    for (const n of smell.emissionOf(food, { close: true }).notes) PerceptionApi.aromas().resolve(n.aroma);
    await PerceptionApi.aromas().settling();
  }
  const savor = taster.tongue(taste.flavorOf(food));
  const scent = taster.nose(smell.emissionOf(food, { close: true }), { close: true });
  const label = CensusLabel.markupAugmenters.map((add) => add('', food, taster)).join('').trim();
  return {
    taste: [savor.tastePhrases().join(', '), savor.scent.phrases().join(', ')].filter(Boolean).join(' · ') || '—',
    smell: scent.phrases().join(', ') || '—',
    liking: `${savor.liking.word} (${savor.liking.score.toFixed(2)})`,
    label: label.replace(/^Nutrition: /, '').replace(/\n/g, ' · ').replace(/[\d.]+(?=mg)/g, readable) + sittingOf(food) || '—',
  };
}

/** Pour `litres` of a material (and the record riding on it) into a plain graded vessel. */
async function vesselOf(materialPath: string, litres: number, record: BulkPayload = {}): Promise<Stuff> {
  await StuffApi.singleton<Material>(materialPath);
  const v = makeStuff(() => new GradedReceptacle());
  v.interiorBulk = true;
  v.interiorMaterial = materialPath;
  v.setInteriorCapacity(Quantity.of(FILL_L * 4, 'L'));
  v.setInteriorAmount(Quantity.of(litres, 'L'));
  BulkableApi.slotFor(v, undefined)!.setPayload({ grade: 'fair', ...record });
  return v;
}

// ───────────────────────── finding an input for a category ─────────────────────────

interface Shelf {
  /** Material paths by tag, in path order, food first. */
  materials: Map<string, string[]>;
  /** Item rows by the tag their material carries, in path order. */
  items: Map<string, string[]>;
  /** Tool rows by capability, in path order. */
  tools: Map<string, string[]>;
  /** Every food material, in path order. */
  foods: string[];
  /** Categories that fell back to the first candidate. */
  unpinned: Map<string, string>;
}

function push(map: Map<string, string[]>, key: string, path: string): void {
  const had = map.get(key);
  if (had) had.push(path);
  else map.set(key, [path]);
}

/** Read the shipped rows once: which material carries which tag, which row is made of it. */
async function stockShelf(): Promise<Shelf> {
  const shelf: Shelf = { materials: new Map(), items: new Map(), tools: new Map(), foods: [], unpinned: new Map() };
  const rows = effectiveRows().sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const tagsOf = new Map<string, readonly string[]>();
  const plain: string[] = [];
  for (const row of rows.filter((r) => r.path.includes('/idea/material/'))) {
    let m: Material;
    try {
      m = await StuffApi.singleton<Material>(row.path);
    } catch (err) {
      problems.push(`material \`${row.path}\` did not load: ${reasonOf(err)}`);
      continue;
    }
    tagsOf.set(row.path, m.getTags());
    if (MixinApi.hasEdibility(m)) shelf.foods.push(row.path);
    else plain.push(row.path);
  }
  for (const path of [...shelf.foods, ...plain]) for (const tag of tagsOf.get(path)!) push(shelf.materials, tag, path);
  for (const row of rows) {
    const capabilities = Array.isArray(row.data.capabilities) ? row.data.capabilities : [];
    for (const c of capabilities) {
      push(shelf.tools, typeof c === 'string' ? c : String((c as { kind?: unknown }).kind), row.path);
    }
    const made = row.data._materialPath;
    if (typeof made !== 'string' || row.data.interiorBulk === true) continue;
    for (const tag of tagsOf.get(made) ?? []) push(shelf.items, tag, row.path);
  }
  return shelf;
}

function reasonOf(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).split('\n')[0]!;
}

/** What could not be read at all, for the last section. */
const problems: string[] = [];

/** `category` answered by its pin, else the first shipped candidate (noted). */
function choose(shelf: Shelf, shape: 'bulk' | 'item', category: string, minGrade = ''): string | null {
  const pin = shape === 'bulk'
    ? BULK_PINS[category]?.material
    : ITEM_PINS[`${category} of ${minGrade} grade`] ?? ITEM_PINS[category];
  const pool = (shape === 'bulk' ? shelf.materials : shelf.items).get(category) ?? [];
  if (pin !== undefined && pool.includes(pin)) return pin;
  const first = pool[0];
  if (first === undefined) return null;
  shelf.unpinned.set(`${category} (${shape})`, pin === undefined ? first : `${first} — its pin \`${pin}\` is gone`);
  return first;
}

// ───────────────────────── making a recipe ─────────────────────────

interface Made {
  id: string;
  name: string;
  output: Stuff;
  from: string;
}

const leafOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

/** One recipe, made once by one cook from reference inputs; throws with the reason it cannot be. */
async function make(shelf: Shelf, cat: RecipeCatalogue, craftAs: CraftAs, recipe: Recipe, fireK = recipe.getPeakHeatK()): Promise<Made> {
  const kitchen = makeStuff(() => new CensusKitchen()) as unknown as Stuff & Container;
  const cook = makeStuff(() => new CensusCook());
  ContainmentApi.move(cook as never, kitchen as never);
  const put = (thing: Stuff): void => ContainmentApi.move(thing as never, kitchen as never);
  const from: string[] = [];

  for (const slot of recipe.getInputSlots()) {
    // A choice the recipe leaves open is left open: the census makes the plain dish.
    if (slot.isOptional()) continue;
    const category = slot.category;
    if (category.startsWith('recipe:')) {
      const many = slot.count ?? 1;
      for (let i = 0; i < many; i++) {
        const dish = await make(shelf, cat, craftAs, recipeNamed(cat, category.slice('recipe:'.length)));
        put(dish.output);
        if (i === 0) from.push(`${slot.measureL ? `${slot.measureL} L ` : many > 1 ? `${many} × ` : ''}${dish.name.toLowerCase()}`);
      }
      continue;
    }
    if (slot.kind === 'item') {
      const row = BECOMES[category]?.row ?? choose(shelf, 'item', category, slot.minGrade);
      if (row === null) throw new Error(`nothing shipped is an item of '${category}'`);
      let got = 0;
      let kg = 0;
      while (!slot.isFilledBy(got, kg)) {
        const thing = await StuffApi.clone<Stuff>(row);
        if (BECOMES[category] !== undefined) await become(thing, BECOMES[category]);
        // *One cheese* is a wedge off a cut wheel, which is what a kitchen has.
        if (category === 'cheese' && MixinApi.isPortioned(thing)) thing.setDivision('neat');
        put(thing);
        const pieces = MixinApi.isStackable(thing) ? Math.max(1, thing.getQuantity()) : 1;
        got += pieces;
        kg += MixinApi.isTangible(thing) ? thing.getMass().rawValue() * pieces : 0;
      }
      from.push(slot.massKg === undefined ? `${slot.count ?? 1} × ${leafOf(row)}` : `${slot.massKg} kg ${leafOf(row)}`);
      continue;
    }
    const material = choose(shelf, 'bulk', category);
    if (material === null) throw new Error(`nothing shipped pours as '${category}'`);
    let record: BulkPayload = {};
    const madeBy = BULK_PINS[category]?.madeBy;
    if (madeBy !== undefined) {
      const batch = await make(shelf, cat, craftAs, recipeNamed(cat, madeBy));
      record = structuredClone(BulkableApi.slotFor(batch.output, undefined)?.getPayload() ?? {});
    }
    put(await vesselOf(material, Math.max(FILL_L, (slot.measureL ?? 0) * 2), record));
    from.push(`${slot.measureL ?? 'no measure of'}${slot.measureL ? ' L' : ''} ${leafOf(material)}${madeBy ? ` (from ${madeBy})` : ''}`);
  }

  for (const { medium } of recipe.getStages()) {
    if (!medium) continue;
    const carried = choose(shelf, 'bulk', medium);
    if (carried !== null) put(await vesselOf(carried, FILL_L));
  }
  if (recipe.wantsIce()) {
    const ice = choose(shelf, 'bulk', 'ice');
    if (ice !== null) put(await vesselOf(ice, FILL_L));
  }
  const garnish = recipe.getGarnish();
  if (garnish) {
    const row = choose(shelf, 'item', garnish.category);
    if (row === null) throw new Error(`nothing shipped garnishes as '${garnish.category}'`);
    for (let i = 0; i < (garnish.count ?? 1); i++) put(await StuffApi.clone<Stuff>(row));
    from.push(`garnish ${leafOf(row)}`);
  }
  for (const capability of recipe.getToolCapabilities()) {
    const row = shelf.tools.get(capability)?.[0] ?? TOOL_PINS[capability];
    if (row === undefined) throw new Error(`no shipped tool is a '${capability}'`);
    put(await StuffApi.clone<Stuff>(row));
  }
  if (recipe.getOutputApplication() !== 'tangible') put(await StuffApi.clone<Stuff>(recipe.getOutputTemplate()));
  if (recipe.needsFire()) {
    cook.fireK = fireK;
    await StuffApi.singleton<Material>(OAK);
    const oven = makeStuff(() => new Oven());
    oven.setFuelCapacityKg(20);
    oven.setBurnTemperatureK(fireK);
    oven.fuelBed = { [OAK]: 10 };
    put(oven);
    if (!oven.isLit()) oven.ignite();
  }

  const outcome = await craftAs(cook, { recipeRef: recipe.getRecipeId(), makerMode: 'self' });
  if (!outcome.ok) throw new Error(`${outcome.reason}${outcome.detail ? ` (${outcome.detail})` : ''}`);
  return { id: recipe.getRecipeId(), name: recipe.getName(), output: outcome.output, from: from.join(', ') };
}

/** `thing` as the days, and then the fire, left it ({@link BECOMES}). */
async function become(thing: Stuff, to: (typeof BECOMES)[string]): Promise<void> {
  const material = await StuffApi.singleton<Material>(to.material);
  if (!MixinApi.isTangible(thing)) return;
  thing.setMaterial(material);
  if (to.kelvin === undefined || !MixinApi.hasKinetic(material) || !MixinApi.isComposition(thing)) return;
  const held = new Piecewise([{ fromS: 0, toS: (to.minutes ?? 0) * 60, startValue: to.kelvin, target: to.kelvin, tau: 0 }]);
  const changes = material.getKinetics()?.advancePart(undefined, held);
  if (changes) thing.setMakeup([{ materialPath: to.material, fraction: 1, changes }]);
}

function recipeNamed(cat: RecipeCatalogue, word: string): Recipe {
  const r = cat.findByKeyword(word);
  if (!r) throw new Error(`no recipe answers to '${word}'`);
  return r;
}

/**
 * Is this a food or drink recipe? A plated dish is; a recipe that names what
 * it pours is when that is food; a mixed pour is when what goes in is; and a
 * thing you hold is when its row is of a kind that goes off. So a lime
 * pressed is and a lintel is not, with no list of trades to keep.
 */
async function isFoodRecipe(shelf: Shelf, recipe: Recipe): Promise<boolean> {
  if (recipe.getOutputApplication() === 'edible') return true;
  const foods = new Set(shelf.foods);
  const named = recipe.getOutputMaterial();
  if (named) return foods.has(named);
  const held = recipe.getOutputApplication() === 'tangible';
  // ⚠ A held thing is judged by the THINGS in it: salt poured on a hide is food, and the hide is not.
  const fromFood = recipe.getInputSlots().some((s) =>
    (!held || s.kind === 'item') && (shelf.materials.get(s.category) ?? []).some((m) => foods.has(m)));
  if (!fromFood || !held) return fromFood;
  return MixinApi.isFresh(await StuffApi.clone<Stuff>(recipe.getOutputTemplate()));
}

// ───────────────────────── the page ─────────────────────────

const cell = (s: string): string => s.replace(/\|/g, '/');
const HEAD = ['| what | made from | on the tongue · at the back of the nose | to the nose | liking | feeds and contains |', '|---|---|---|---|---|---|'];

async function recipeLine(made: Made): Promise<string> {
  const r = await readingOf(made.output);
  return `| **${cell(made.name)}** \`${made.id}\` | ${cell(made.from)} | ${r.taste} | ${r.smell} | ${r.liking} | ${r.label} |`;
}

/** ⭐ The fires a kitchen really has (`burnTemperatureK`): what a cook gets who does not touch the damper. */
const KITCHEN_FIRES: readonly { name: string; kelvin: number }[] = [
  { name: 'an oven or a range, vents open (500 K)', kelvin: 500 },
  { name: 'a stove (650 K)', kelvin: 650 },
];

/** One dish off each of {@link KITCHEN_FIRES}, or why not. */
async function fireLine(shelf: Shelf, cat: RecipeCatalogue, craftAs: CraftAs, recipe: Recipe): Promise<string> {
  const cells: string[] = [];
  for (const { kelvin } of KITCHEN_FIRES) {
    if (kelvin < recipe.getPeakHeatK()) {
      cells.push('not hot enough');
      continue;
    }
    try {
      const r = await readingOf((await make(shelf, cat, craftAs, recipe, kelvin)).output);
      cells.push(`${r.taste} — ${r.liking}`);
    } catch (err) {
      cells.push(reasonOf(err));
    }
  }
  return `| **${cell(recipe.getName())}** | ${cells.join(' | ')} |`;
}

/** The heats a raw food is read at. */
const LARDER_HEATS: readonly { name: string; kelvin: number; minutes: number }[] = [
  { name: 'ten minutes at the boil', kelvin: 373, minutes: 10 },
  { name: 'an hour at the boil', kelvin: 373, minutes: 60 },
  { name: 'forty minutes in a 450 K oven', kelvin: 450, minutes: 40 },
];

/** A raw food and what heat makes of it, or `null` when heat has nothing to say. */
async function larderLine(path: string): Promise<string | null> {
  const m = await StuffApi.singleton<Material>(path);
  if (!MixinApi.hasKinetic(m) || !['raw', 'pulse', 'grain', 'herb', 'spice', 'oilseed', 'apple', 'coffee-bean', 'tea-leaf'].some((t) => m.hasTag(t))) return null;
  const kinetics = m.getKinetics();
  if (kinetics === null) return null;
  const cells: string[] = [];
  const read = async (record: BulkPayload): Promise<void> => {
    const r = await readingOf(await vesselOf(path, 0.4, record));
    cells.push(`${r.taste} — ${r.liking}`);
  };
  await read({});
  for (const { kelvin, minutes } of LARDER_HEATS) {
    const seconds = minutes * 60;
    const held = new Piecewise([{ fromS: 0, toS: seconds, startValue: kelvin, target: kelvin, tau: 0 }]);
    const changes = kinetics.advancePart(undefined, held);
    await read({ makeup: [{ materialPath: path, fraction: 1, ...(changes ? { changes } : {}) }] });
  }
  return `| **${cell(m.getName())}** | ${cells.join(' | ')} |`;
}

/** Take the census and write its page; returns the file's path. The caller holds the clock still. */
export async function takeFlavorCensus(stage: string, craftAs: CraftAs): Promise<string> {
  installV1QuantityMarshallers();
  installShippedStore();
  makeStuffAtPath(() => new WorldClockRegistry(), TemplatePaths.worldClockRegistry);
  await StuffApi.singleton('/stuff/idea/biome/universe');
  for (const sense of ['taste', 'smell']) await StuffApi.singleton(`/platform/idea/modalities/${sense}`);
  taster = makeStuffAtPath(() => new Creature(), '/census/taster');

  const shelf = await stockShelf();
  const cat = await StuffApi.singleton<RecipeCatalogue>('/platform/idea/catalogue/RecipeCatalogue');
  const recipes = [...cat.allRecipes()].sort((a, b) => (a.getRecipeId() < b.getRecipeId() ? -1 : 1));

  const bar: string[] = [];
  const plated: string[] = [];
  const made: string[] = [];
  const cannot: string[] = [];
  const notFood: string[] = [];
  const run = async (recipe: Recipe, into: string[]): Promise<void> => {
    try {
      into.push(await recipeLine(await make(shelf, cat, craftAs, recipe)));
    } catch (err) {
      cannot.push(`- **${recipe.getName()}** \`${recipe.getRecipeId()}\` — ${reasonOf(err)}`);
    }
  };
  for (const id of BAR_MENU) {
    const recipe = recipes.find((r) => r.getRecipeId() === id);
    if (recipe) await run(recipe, bar);
    else cannot.push(`- \`${id}\` — on the bar's menu, and no recipe ships by that word`);
  }
  for (const recipe of recipes) {
    if (BAR_MENU.includes(recipe.getRecipeId())) continue;
    if (!(await isFoodRecipe(shelf, recipe))) {
      notFood.push(recipe.getRecipeId());
      continue;
    }
    await run(recipe, recipe.getOutputApplication() === 'edible' ? plated : made);
  }
  const fires: string[] = [];
  for (const recipe of recipes) {
    if (recipe.needsFire() && (await isFoodRecipe(shelf, recipe))) {
      fires.push(await fireLine(shelf, cat, craftAs, recipe));
    }
  }
  // ⭐ What the crock makes of what was packed in it: its own acid, all of it, by its row.
  const soured: string[] = [];
  const { inputCategory, makes } = (await BulkableApi.maturationProfiles().ensure(LACTO))!;
  for (const recipe of recipes) {
    const material = recipe.getOutputMaterial();
    if (!material || !(await StuffApi.singleton<Material>(material)).hasTag(inputCategory) || !makes) continue;
    await StuffApi.singleton<Material>(makes.material);
    const { output } = await make(shelf, cat, craftAs, recipe);
    const slot = BulkableApi.slotFor(output, undefined)!;
    const parts = (slot.getPayload()?.makeup ?? []).map((e) => ({ ...e, fraction: e.fraction * (1 - makes.fraction) }));
    slot.setPayload({ ...slot.getPayload(), makeup: [...parts, { materialPath: makes.material, fraction: makes.fraction }] });
    const r = await readingOf(output);
    soured.push(`| **${cell(recipe.getName())}** | ${r.taste} | ${r.smell} | ${r.liking} |`);
  }
  const materials: string[] = [];
  for (const path of shelf.foods) {
    const m = await StuffApi.singleton<Material>(path);
    const r = await readingOf(await vesselOf(path, 0.4));
    materials.push(`| ${cell(m.getName())} \`${path}\` | ${r.taste} | ${r.smell} | ${r.liking} | ${r.label} |`);
  }

  const larder: string[] = [];
  for (const path of shelf.foods) {
    const line = await larderLine(path);
    if (line !== null) larder.push(line);
  }

  const page = [
    `# Flavor census — ${stage}`,
    '',
    'Written by `FLAVOR_CENSUS=<stage> pnpm -C packages/server flavor-census` (`packages/server/scripts/flavor-census.ts`, whose header says what',
    'is held fixed). One taster, not hungry, never having eaten anything; one plain making of each recipe from pinned inputs.',
    'Taste words are what `taste` says, the smell column is what `smell` says, the number beside the liking runs from −1 to 1',
    'and is never shown to a player. The last column is the nutrition label for the whole making, then what ONE sitting of it feeds,',
    'in points of each stock out of 100: three plain meals a day are 24 points of food each.',
    '',
    `${bar.length} of ${BAR_MENU.length} bar lines · ${plated.length} plated dishes · ${made.length} other food recipes · `
      + `${materials.length} food materials · ${cannot.length} that could not be made.`,
    '',
    '## The bar\'s menu', '', ...HEAD, ...bar, '',
    '## Plated dishes', '', ...HEAD, ...plated, '',
    '## Everything else made to be eaten or drunk, and what goes into it', '', ...HEAD, ...made, '',
    '## The cooked ones, over the fires a kitchen has', '',
    'Above, every fire held exactly what the recipe asks for. Here nobody touched the damper.', '',
    `| dish | ${KITCHEN_FIRES.map((f) => f.name).join(' | ')} |`, `|---|${KITCHEN_FIRES.map(() => '---|').join('')}`, ...fires, '',
    '## Out of the pickling crock', '',
    'The same, once the crock has made all the acid it is going to.', '',
    '| what | on the tongue · at the back of the nose | to the nose | liking |', '|---|---|---|---|', ...soured, '',
    '## Could not be made', '', ...(cannot.length > 0 ? cannot : ['Nothing.']), '',
    '## The larder, raw and cooked', '',
    'Each raw food alone, by its own rates; nothing added and nothing it stands in.', '',
    `| food | raw | ${LARDER_HEATS.map((h) => h.name).join(' | ')} |`, `|---|---|${LARDER_HEATS.map(() => '---|').join('')}`, ...larder, '',
    '## Food materials', '',
    'Each poured alone, 0.4 L in an open vessel. The label is what that holds.', '',
    '| material | on the tongue · at the back of the nose | to the nose | liking | feeds and contains |',
    '|---|---|---|---|---|', ...materials, '',
    '## How it was read', '',
    ...(shelf.unpinned.size > 0
      ? ['**Categories with no pin** (the first shipped candidate by path stood in; a new row could change it):', '',
        ...[...shelf.unpinned].sort().map(([k, v]) => `- ${k} → \`${v}\``), '']
      : ['Every input was pinned.', '']),
    ...(problems.length > 0 ? ['**Rows that did not load:**', '', ...problems.map((p) => `- ${p}`), ''] : []),
    `**Recipes read as not food (${notFood.length}):** ${notFood.join(', ')}.`,
    '',
  ].join('\n');
  mkdirSync(OUT_DIR, { recursive: true });
  const file = join(OUT_DIR, `flavor-census-${stage}.md`);
  writeFileSync(file, page);
  return file;
}

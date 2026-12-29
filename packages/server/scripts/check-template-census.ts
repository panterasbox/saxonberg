/**
 * check-template-census — D17's invariant: **`templatePath` always
 * resolves to a content row** (residences wave 1).
 *
 * Five clauses (the fourth has two halves — see below):
 *
 *   (a) The string `asTemplatePath` appears nowhere in the kernel's
 *       `src/` or any pack's `src/` — the channel is RETIRED; minted
 *       instance identity rides `asIdentityPath` (the identity axis).
 *   (b) Every template-path-valued FIELD in every pack's domain rows
 *       resolves to a real row: `props:`/`cast:` entries (plain and
 *       `{template, onto}`), `exits.<dir>.destination` +
 *       `exits.<dir>.door`, `adornments`, `floor.material` +
 *       `floor.template`, `stockLines[].itemTemplatePath`,
 *       `prices` keys, `roomTemplate`, `holderPath`, `streetPath`,
 *       `corridorTemplate`, `programmePath`, and a holding plan's `buildings`
 *       entries. (`class:` stays `check-instanceable-placement`'s —
 *       shared reader, no duplicate.)
 *   (c) Every `TemplatePaths` constant in `lib/paths.ts` that names a
 *       singleton *Registry/Catalogue* resolves to a pack row (the six
 *       framework registries ride trivial platform-pack rows; a renamed
 *       row must not leave a constant pointing at nothing).
 *   (d) A `cast:` entry names a row on an AGENT branch.
 *   (e) ⭐ The PURE-REPEAT ratchet — see {@link PURE_REPEAT_CEILING}.
 *   (g) ⭐ Every field that names DOCUMENTS by path ({@link
 *       DOCUMENT_PATH_FIELDS} — a menu's `offeredRecipes`) resolves to a
 *       document some pack ships: a pack's document is stored at its root
 *       + the kind's content dir + the file, and a document's path is its
 *       only identity (owner, 2026-11-08). Aroma paths are `lint:aromas`'.
 *   (h) Every row a material-citing DOCUMENT names (a maturation
 *       profile's product, a schedule's spans, a dyestuff's bath —
 *       {@link DOCUMENT_ROW_CITATIONS}) is a row some pack ships.
 *   (f) ⭐⭐ Every field a `fieldMeta` DECLARES on the identity axis
 *       (`ref: 'identity:constituent' | 'identity:relation' |
 *       'identity:kind'`), in the kernel or any pack's `src/`, resolves
 *       on every row that authors it — read by its declaration, not by a
 *       hand-kept list (the scan sweep, 2026-10-14). `identity:provenance`
 *       is a historical claim and is not checked. The constituent graph
 *       over rows must be ACYCLIC except within the Material family (a
 *       melt and its freeze cite each other; `ensureConstituent` never
 *       awaits a load in flight, so such a pair waits on nothing —
 *       load-on-use decision 4); a cycle that leaves the family is a load
 *       that waits on itself. One field name
 *       declared as two different kinds is a finding.
 *
 * No exemption list, by design: a reference that cannot resolve is a
 * content bug, not a candidate for a list.
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, dirname, relative, resolve } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { packSources,
  inTreeDirNames,
  nonTemplateDirs,
  shippedDirNames,
  effectiveRow,
  inheritanceIndex,
  fieldMetaEntries,
  kindDocumentFiles,
  MUD,
} from './pack-roots';

const EXIT_ON_FINDINGS = true;

const SERVER_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(SERVER_ROOT, '../..');
const CONTENT = join(REPO_ROOT, 'packages/content');
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'coverage']);

/** Kind dirs the template walk never enters — the shared reader's, from the kind declarations. */
const NON_TEMPLATE_DIRS = new Set([...nonTemplateDirs(CONTENT), 'wiki']);

interface Finding { clause: string; file: string; detail: string }
const findings: Finding[] = [];

function* walk(dir: string, ext: string, parent = ''): Generator<string> {
  let entries: string[];
  try { entries = readdirSync(dir); } catch { return; }
  for (const e of entries) {
    if (SKIP.has(e) || e.startsWith('.')) continue;
    const p = join(dir, e);
    const st = statSync(p);
    if (st.isDirectory()) {
      // A `cmd` dir holds views unless its parent is `idea` (the one
      // walk rule); kind dirs are enumerated, never guessed.
      if (inTreeDirNames().has(e) && parent !== 'idea') continue;
      if (NON_TEMPLATE_DIRS.has(e) && dir.endsWith('content')) continue;
      // A shipped kind's dir one folder down holds documents (one folder per culture).
      if (shippedDirNames().has(e) && dirname(dir).endsWith('content')) continue;
      yield* walk(p, ext, e);
    } else if (e.endsWith(ext)) yield p;
  }
}

/** Every domain template row shipped by any pack: path -> file. */
function templateRows(): Map<string, string> {
  const rows = new Map<string, string>();
  if (!existsSync(CONTENT)) return rows;
  for (const pack of readdirSync(CONTENT)) {
    const root = join(CONTENT, pack, 'content');
    if (!existsSync(root)) continue;
    for (const f of walk(root, '.yaml')) {
      const path = '/' + relative(root, f).replace(/\.yaml$/, '').split('\\').join('/');
      rows.set(path, f);
    }
  }
  return rows;
}

// ── clause (a): the retired channel ─────────────────────────────────
function checkRetiredChannel(): void {
  const roots = [join(SERVER_ROOT, 'src')];
  for (const p of packSources()) roots.push(p.srcDir);
  for (const root of roots) {
    for (const f of walk(root, '.ts')) {
      const src = readFileSync(f, 'utf8');
      if (f.endsWith('check-template-census.ts')) continue;
      if (src.includes('asTemplatePath')) {
        findings.push({
          clause: 'a', file: f,
          detail: 'names the retired `asTemplatePath` channel — minted identity rides `asIdentityPath`',
        });
      }
    }
  }
}

// ── clause (b): every template-path field resolves ──────────────────
function isPath(v: unknown): v is string {
  return typeof v === 'string' && v.startsWith('/');
}

/** A material row's path, as against a recipe's (a person's `favorites:` may name either). */
const MATERIAL_ROW = /\/idea\/material\//;

export function refsOf(data: Record<string, unknown>): Array<{ field: string; path: string }> {
  const out: Array<{ field: string; path: string }> = [];
  const push = (field: string, v: unknown): void => {
    if (isPath(v)) out.push({ field, path: v });
  };
  if (Array.isArray(data.favorites)) {
    for (const f of data.favorites) if (typeof f === 'string' && MATERIAL_ROW.test(f)) push('favorites', f);
  }
  // Reference-Idea citations: each names a real row (a biome, a species,
  // a material, a body plan) that the hydrator resolves. They are plain
  // path strings, and censusing them is the whole point of clause (b).
  for (const f of [
    '_biomePath', '_speciesPath', '_bodyPlanPath',
    'kingdom', '_materialPath', '_defaultMaterialPath',
    // ⭐ `_familyPath` (sugar D5) — the ingredient family a material
    // cites, followed by a refusal to say "honey is a different
    // sweetener". A rowless one silently loses the sentence.
    '_familyPath',
    // ⭐ The mana-device citations (TPA reform W5/W6). `mainsRef` names
    // the line a device is wired to and `bornWithCell` the cell a gate
    // shipped with — both resolved live, so a rowless one is a device
    // that silently reports no supply for a reason no author could
    // find. Read here rather than added to `UNREAD_PATH_FIELDS`,
    // because that list only ever shrinks.
    'mainsRef', 'bornWithCell',
    // ⭐ What a garment is cut to: the body plan, and the people whose sizes
    // it is in — a rowless one is a piece that fits nobody and has no size.
    'cutToBodyPlan', 'cutForSpecies',
    // ⭐ A drop-in warren's archetype (sanitation D13): the one `room` it
    // mints per door and the kind of its way `out` — each resolved at the
    // first traverse, so a rowless one is a door that throws when tried.
    'room', 'wayOut',
    // ⭐ The store a reclaimer gives its water back to (sanitation D24) —
    // loaded at the flush, so a rowless one silently pours nowhere.
    'returnsTo',
    // ⭐ `institution` (identity ledgers W3) — the standing party that
    // fields a character, and the ONLY attribution a role's harms carry.
    // A rowless one is a sentient Extra whose crimes name a body that
    // does not exist: `lint:identity` proves the field is *present*, and
    // this proves it *resolves*. The two gates are halves of one claim.
    'institution',
    // ⭐ `projectileTemplate` (the injury build) — the ammunition a
    // launcher takes. `ShootController` matches a carried stack against
    // it by template path, so a rowless or misspelt one is a bow that
    // can never be loaded, refusing with "you have nothing to load it
    // with" forever and naming no cause. Read here rather than added to
    // `UNREAD_PATH_FIELDS`, because that list only ever shrinks.
    'projectileTemplate',
    // ⭐ The comminution citations (the grain chain). A mill row names
    // the matter it makes (`productMaterial` / `residueMaterial`), the
    // sacks it fills (`productVessel` / `residueVessel`) and the bin its
    // toll goes into (`tollBinPath`) — every one resolved live at the
    // completion of a grind, long after the verb returned.
    //
    // ⚠ Which is exactly why they are READ here rather than ignored: a
    // rowless `productVessel` is a grind that consumes the grain, runs
    // its whole duration, and then quietly produces nothing at all —
    // inside a module-level completion where no player and no test is
    // watching. `UNREAD_PATH_FIELDS` only ever shrinks; this list is
    // where a new live-resolved citation belongs.
    'productMaterial', 'residueMaterial',
    'productVessel', 'residueVessel', 'tollBinPath',
    // (controller-liquidity W10) The dust a stone throws off as it grinds
    // — authored on the mill row now (`Comminuting.millPlanFor`, C17), a
    // real material row resolved at the grind's completion.
    'dustMaterial',
    // ⭐ The forestry citations. `standardMaterialPath` is what a felled
    // standard is made of when no stand answers for it — resolved live
    // at the completion of a felling, and a rowless one is a bole of
    // nothing. The stand's own `mix[].woodMaterialPath` / `seedPath` /
    // `speciesPath` are read below, the `props:` way.
    'standardMaterialPath',
    // ⭐ `shapedTo` (size and carrying D27) — a holster's, a quiver's, a
    // sheath's one kind: a template path admits that row and every row
    // under it (a mixin name is a WORD and is not a path). Resolved live
    // at every `put`, and a rowless one is a holster nothing ever fits,
    // refusing `not-shaped-for` with no author-findable cause.
    'shapedTo',
    // ⭐ `offstage` (the agent-coordination build) — where a house parks its
    // cast off shift, resolved live by the roster tick with
    // `singletonOrClone`. Read here rather than ignored because a rowless
    // one does something worse than nothing: `singletonOrClone` would mint
    // a bare room at the path and park the realm's cast in a place no
    // author ever wrote, which looks exactly like working.
    'offstage',
    // ⭐ The pump citation (the pump build): `suppliedBy` names the main a
    // tap is plumbed to; a rowless one fails OPEN (the tap runs as its own
    // source), so the census is what says the plumbing was never connected.
    // (A pump's `mechanism` is a DOCUMENT path now — clause (g).)
    'suppliedBy',
    // ⭐ `surface` (the underwater build) — the water place an authored
    // room beside a column lies under (the intake's mouth under the
    // Wharfside basin). Resolved live by every read of the band; a
    // rowless one is a room under no water at all.
    'surface',
    // ⭐ `bell` (the underwater build) — the diving bell a hoist carries,
    // found live by its row path every time the hoist is worked.
    'bell',
    // ⭐ `castTemplate` (the cold-storage build) — what a frozen pool of a
    // Material becomes (water → `/stuff/thing/casting/ice-block`). Resolved live at
    // the solidify edge of `reconcileBulkPhase`, and a rowless one is a
    // freeze that empties the pool and mints nothing. Read here rather than
    // ignored, because the ref IS the behaviour.
    'castTemplate',
    // ⭐ The maritime citations, every one resolved live and every one a
    // silent failure if rowless: a node's `destination` is the content
    // behind it (a rowless one is a landing that refuses `ashore`
    // forever), a linear node's `along` the band it rides, a Structure's
    // `entrance` and `house` the deck and the roster that mans it, a
    // positioned thing's `expanse` the sea it is on, a chart's or a
    // pilot's `of` the sea they know. ⭐ The river build's: a ship's `line`
    // the river she is on, her `bunker` the bin her fire is fed from, and
    // a mouth node's `river` the river that comes out there, a ferry
    // crossing's `ferry` the boat that works it and its `service` the
    // timetable it runs to (W12).
    'destination', 'along', 'entrance', 'house', 'expanse', 'of',
    // ⭐ The compounding citations (ceramics R1): what a vessel's product
    // IS and the row a solid product is minted as. Resolved live at the end
    // of a `stir` or a `knead`, and a rowless one is a compounding that
    // consumes its inputs and mints nothing.
    'productMaterial', 'productTemplate',
    // ⭐ A form word's `product` (ceramics D16) — the row a shaped piece is
    // minted as, resolved live at the end of a `shape`; a rowless one is a
    // throw that consumes the clay and mints nothing.
    'product',
    // ⭐ `brokenTemplate` (ceramics W2) — what a brittle body breaks into
    // (sherds). Resolved live at the break; a rowless one is a dropped
    // bowl that vanishes.
    'brokenTemplate',
    // ⭐ (ceramics W7) What a consumed mould leaves when it is broken off
    // its cast (its sand, its wax), and what a blank struck on a die
    // becomes. Resolved live at the cast and the blow.
    'breaksTo', 'strikes',
    'line', 'bunker', 'river', 'ferry', 'service',
    // ⭐ A charter book's `payTo` — the venue its days are
    // paid into; a rowless one is a charter whose bill settles nowhere.
    'payTo',
    // ⭐ A government's `shipRegister` — the register row it
    // keeps; a rowless one is a polity whose yard sells a ship into nothing.
    'shipRegister',
    // ⭐ A letting warren's `storeroom` (persistence-model D11) — the
    // office whose locker a former tenant's things are boxed into; a
    // rowless one is an end-let that refuses for ever.
    'storeroom',
  ] as const) {
    push(f, data[f]);
  }
  // ⭐ The maritime lists: a band's `endpoints`, a room's `featured`
  // structures, and the rows a chart or pilot's `entries` cite. A rowless
  // one is a sight-line to nothing. (A `horizon` names ZONES, which are
  // rows too.)
  // ⭐ (W12) A timetabled service's `landings` — a rowless one is a boat
  // that leaves from nowhere.
  // ⭐ A harbor's `exempt` ships — an authored ship's row; a
  // rowless one exempts nobody and every city craft pays dues.
  // ⭐ A charter book's `ships` — the ships a line's desk lets;
  // a rowless one is a charter for a ship that is not there.
  // ⭐ A person's `installedApps` (aether-devices D2, the Exchange build) —
  // the app rows
  // it clones at birth; a rowless one is a phone whose Messages throws at
  // the clone. (`offersApps` retired: the app store is the published rows,
  // stream arrival D21.)
  // ⭐ cast-in-winter D11/D14: a town's public places, and a seat's coat
  // pegs, its kit and a fire-tending duty's fire.
  if (Array.isArray(data.commons)) for (const v of data.commons as unknown[]) push('commons', v);
  if (Array.isArray(data.positions)) {
    for (const pos of data.positions as Array<Record<string, unknown>>) {
      push('positions', pos?.pegs);
      for (const k of Array.isArray(pos?.kit) ? (pos.kit as unknown[]) : []) {
        push('positions', typeof k === 'object' && k !== null ? (k as { template?: unknown }).template : k);
      }
      for (const d of Array.isArray(pos?.duties) ? (pos.duties as Array<Record<string, unknown>>) : []) {
        push('positions', (d?.config as { fire?: unknown } | undefined)?.fire);
      }
    }
  }
  // ⭐ A `Feeder` row's `sources` (power-utility S5) — the power sources a
  // trunk carries. Resolved live at the grid compile; a rowless one is a
  // source that supplies nothing with no author-findable reason.
  for (const f of ['endpoints', 'featured', 'horizon', 'landings', 'exempt', 'ships', 'installedApps', 'sources'] as const) {
    if (Array.isArray(data[f])) for (const v of data[f] as unknown[]) push(f, v);
  }
  // ⭐ A harbor's `quays[].place` — a rowless one is a berth
  // the harbormaster gives that no ship can ever reach.
  if (Array.isArray(data.quays)) {
    for (const q of data.quays as Array<Record<string, unknown>>) push('quays', q?.place);
  }
  if (Array.isArray(data.entries)) {
    for (const e of data.entries as Array<Record<string, unknown>>) {
      if (e && typeof e === 'object') push('entries.path', e.path);
    }
  }
  // ⭐ `enclosure.material` — what a place is BOUNDED BY.
  // Resolved live at the first async temperature read, and a rowless one
  // silently falls back to the universe default: the room would quietly
  // be made of something else and nothing would say so. `lint:envelope`
  // clause (b) additionally checks the material CONDUCTS.
  // ⭐ (W13) A fixed place's `frameSite.frame` — the frame it stands on; a
  // rowless one is a quay on a river that is not there.
  if (data.frameSite && typeof data.frameSite === 'object') {
    push('frameSite', (data.frameSite as Record<string, unknown>).frame);
  }
  if (data.enclosure && typeof data.enclosure === 'object') {
    push('enclosure', (data.enclosure as Record<string, unknown>).material);
  }

  // ⭐ `transforms[].becomes` (the dairy build) — what a working batch
  // turns into when a declared pour lands (rennet into milk → renneted
  // milk). Resolved live at the pour, and a rowless one would decline the
  // rekey silently: the rennet goes in and nothing happens.
  // ⭐ `drainSetting.becomes` — what curd sets into in a hoop. Resolved
  // live at the set; a rowless one keeps the pool's own material, so a
  // wheel of CURD would ripen as nothing.
  if (Array.isArray(data.transforms)) {
    for (const t of data.transforms) {
      if (t && typeof t === 'object') {
        push('transforms', (t as Record<string, unknown>).becomes);
      }
    }
  }
  // ⭐ An instrument's `formTemplates:` map by form class (ceramics D16).
  // (Its `forms:` are DOCUMENT paths now — clause (g).)
  if (data.formTemplates && typeof data.formTemplates === 'object') {
    for (const v of Object.values(data.formTemplates as Record<string, unknown>)) push('formTemplates', v);
  }
  // ⭐ `concentratesTo` (sugar D1) — the stages a boiled-down solution
  // becomes, resolved live on the boil plateau. A rowless arrow is a pan
  // that boils past the strike and becomes nothing in particular.
  if (Array.isArray(data.concentratesTo)) {
    for (const a of data.concentratesTo as Array<Record<string, unknown>>) {
      push('concentratesTo', a.becomes);
      push('concentratesTo', a.elseBecomes);
    }
  }
  if (data.drainSetting && typeof data.drainSetting === 'object') {
    push('drainSetting', (data.drainSetting as Record<string, unknown>).becomes);
  }
  // ⭐ (ceramics W7) The cure set's `becomes` (plaster slurry → plaster) and
  // the chill arrows' `becomes` (cast iron → white / grey) — materials,
  // resolved live at the set; a rowless one is a cast of nothing.
  if (data.cureSetting && typeof data.cureSetting === 'object') {
    push('cureSetting', (data.cureSetting as Record<string, unknown>).becomes);
  }
  if (Array.isArray(data.chillsTo)) {
    for (const a of data.chillsTo as Array<Record<string, unknown>>) {
      if (a && typeof a === 'object') push('chillsTo', a.becomes);
    }
  }
  // ⭐ (ceramics W4/W7) Whose mark a stamp or a die was cut with — a
  // person's row, read live when a pot is marked or a token struck.
  push('markDevice', data.markDevice);
  // ⭐ `kinetics[]` (ceramics M1; heat transitions folded in) — what heat
  // and time make of a material: each rung's `becomes` and `reducing`, the
  // `over` and `scorched` materials, the agent, the volatiles and the vapor
  // coats. Every one is resolved live in a reconcile nobody watches, and a
  // rowless rung is a firing that banks heat-work and never changes the
  // piece.
  if (Array.isArray(data.kinetics)) {
    for (const t of data.kinetics as Array<Record<string, unknown>>) {
      if (!t || typeof t !== 'object') continue;
      for (const r of (Array.isArray(t.ladder) ? t.ladder : []) as Array<Record<string, unknown>>) {
        if (!r || typeof r !== 'object') continue;
        push('kinetics', r.becomes);
        push('kinetics', r.reducing);
      }
      push('kinetics', t.over);
      push('kinetics', t.scorched);
      if (t.agent && typeof t.agent === 'object') {
        push('kinetics', (t.agent as Record<string, unknown>).material);
      }
      for (const v of (Array.isArray(t.volatiles) ? t.volatiles : []) as Array<Record<string, unknown>>) {
        if (v && typeof v === 'object') push('kinetics', v.material);
      }
      if (t.vapor && typeof t.vapor === 'object') {
        for (const [k, v] of Object.entries(t.vapor as Record<string, unknown>)) {
          push('kinetics', k);
          push('kinetics', v);
        }
      }
    }
  }

  // ⭐ `costume:` — the garments an authored person has on, the third
  // designation beside `props:` and `cast:`. It was `wears:` on `NPC`
  // until review (2026-09-25); this gate is the reason the rename is
  // safe, because it refuses a path-shaped field `refsOf` does not read
  // and said so by name on the first run — *"if this is a RENAME of a
  // field refsOf used to read, the census has just gone blind on every
  // ref it carried"*. It knows because `populates: → props:/cast:` cost
  // it 322 of 462 refs while still reporting green.
  //
  // ⚠ Read here because a rowless or misspelt garment used to be
  // silently one layer of insulation a character does not have,
  // discovered only when they froze in a winter the content pass was
  // supposed to have dressed them for. `CostumedMixin.applyCostume` now
  // THROWS on both cases, so this is the second of two locks rather than
  // the only one.
  // `shod:` — the shoe a draft animal stands in, one cloned to a hoof.
  if (typeof data.shod === 'string') push('shod', data.shod);
  if (Array.isArray(data.costume)) {
    for (const g of data.costume as unknown[]) push('costume', g);
  }

  // ⭐ A host's `chambers:` (assembly D15) — the compartments it mints at
  // template phase 2. A rowless chamber template is a sawmill whose
  // drying loft never appears.
  if (Array.isArray(data.chambers)) {
    for (const c of data.chambers as Array<Record<string, unknown>>) {
      if (c && typeof c === 'object') push('chambers.template', c.template);
    }
  }

  // ⭐ A Wood row's `mix:` — the species standing on a clearing, each
  // naming its Species row, the wood a felled one is made of and the seed
  // it drops. All three resolve live at a felling; a rowless one is a
  // tree that comes down as nothing.
  if (Array.isArray(data.mix)) {
    for (const sp of data.mix as Array<Record<string, unknown>>) {
      if (!sp || typeof sp !== 'object') continue;
      push('mix.speciesPath', sp.speciesPath);
      push('mix.woodMaterialPath', sp.woodMaterialPath);
      push('mix.seedPath', sp.seedPath);
    }
  }

  // ⭐⭐ A mill row's `products:` — the feed → product table (the
  // whiskey-styles build). Each entry names the matter it makes, the
  // matter it bolts out and the two sacks they land in, and all four
  // resolve LIVE at the completion of a grind.
  //
  // ⚠ This is the field that replaced the scalar `productMaterial` as
  // the one that actually decides, and clause (d) caught it the moment
  // it shipped — which is the gate's own stated purpose: *if this is a
  // RENAME of a field refsOf used to read, the census has just gone
  // blind on every ref it carried.* The scalars are still read above
  // (they remain the fallback for a row with no table), so the two
  // together cover every path a grind can resolve. A rowless entry here
  // is a grind that consumes the grain, runs its whole duration and
  // produces nothing, inside a completion no player is watching.
  if (Array.isArray(data.products)) {
    for (const row of data.products as Array<Record<string, unknown>>) {
      if (!row || typeof row !== 'object') continue;
      push('products.product', row.product);
      push('products.residue', row.residue);
      push('products.vessel', row.vessel);
      push('products.residueVessel', row.residueVessel);
    }
  }

  // ⚠ `props:` and `cast:` — the born-with fields. They were ONE field
  // (`populates:`) until the farming build split them by designation,
  // and this census kept reading the retired name: it went on reporting
  // green while 322 of its 462 field refs quietly stopped being checked,
  // because the field it looked for no longer existed anywhere. A gate
  // that passes by not looking is worse than no gate. If these are ever
  // renamed again, this list is what has to move with them.
  // ⭐ The tool rack's roster: the template paths of the tools it is
  // responsible for putting back. A plain array of paths, like `props:`,
  // and flagged by clause (d) the moment it shipped.
  // ⭐⭐ A `Cut` row's `tissues:` — the muscle materials the cut takes off
  // a carcass. Every one is resolved live, twice: `CutMixin.getToughness`
  // looks each up to read its `work` (which is the cut's whole texture),
  // and `ButcherController` hands them to `dressOut` as the claim its MASS
  // derives from.
  //
  // ⚠⚠ So a rowless or misspelt entry is not a missing adjective — it is a
  // cut with **no texture and no weight**, minted happily, and nothing
  // anywhere says a word. Read here rather than added to
  // `UNREAD_PATH_FIELDS`, because that list only ever shrinks and this is
  // exactly the live-resolved citation the clause exists for.
  if (Array.isArray(data.tissues)) {
    for (const t of data.tissues as unknown[]) push('tissues', t);
  }

  if (Array.isArray(data.toolRows)) {
    for (const row of data.toolRows) push('toolRows', row);
  }
  // ⭐ An open working's `spoilTo` — the room the waste goes to. Resolved
  // live at the completion of a strip; a rowless one silently leaves the
  // spoil on the pit floor instead, which reads as a design choice rather
  // than as a broken citation.
  push('spoilTo', data.spoilTo);
  // ⭐ A claims register's `surfaceWorkings:` — the book of surface
  // workings open to claim, each naming a room's own parcel extent (which
  // for an authored room IS its template path). `stake pit` resolves one
  // live; a misspelt entry is a counter that refuses a claim on ground
  // that is plainly there.
  if (Array.isArray(data.surfaceWorkings)) {
    for (const entry of data.surfaceWorkings as Array<Record<string, unknown>>) {
      if (entry && typeof entry === 'object') {
        push('surfaceWorkings.path', entry.path);
      }
    }
  }
  for (const field of ['props', 'cast'] as const) {
    const entries = data[field];
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      if (isPath(entry)) push(field, entry);
      else if (entry && typeof entry === 'object') {
        push(`${field}.template`, (entry as Record<string, unknown>).template);
        push(`${field}.onto`, (entry as Record<string, unknown>).onto);
      }
    }
  }
  // ⭐ Both this build and the water build found that gap independently
  // and widened this walk in the same commit-week; the merge left two
  // identical loops and this is the survivor. Two walks would have
  // double-counted every born-with ref in the census total.
  /*
   * ⚠⚠ `composition[].materialPath` — the same gap as `props:`/`cast:`
   * above, found the same way. A blend names its constituents by
   * template path and NOTHING checked that they resolve, so `bronze`
   * could name a tin row that did not exist (it named none at all, and
   * silently summed to 0.88). Every read that walks composition —
   * `analyze chemistry`, `containsElementOf`, the flat element map —
   * would have been quietly wrong about what the material IS.
   */
  // ⭐ A species' taps moved onto its glands (organism-biology W3): a
  // body-module part's `produces[].yieldRow`, read with the module's other
  // citations in DOCUMENT_ROW_CITATIONS['body-modules'] below.

  // ⭐ A carcass's rows moved onto the body modules (organism-biology W5):
  // each `comesOffAs[].cut`, read with the module's other citations in
  // DOCUMENT_ROW_CITATIONS['body-modules'] below.

  /*
   * ⭐ `materialPath` — a reference Idea naming the MATERIAL it is
   * about. The dyeing trade's `Dyestuff` rows are the first to carry
   * one, and the census caught it on the same pass: a dyestuff naming a
   * material that does not exist would make the whole dye act a silent
   * no-op, because the bath is matched BY that path.
   */
  push('materialPath', data.materialPath);

  /*
   * ⭐ `biologicalSource.speciesPath` — a material that says what it
   * came FROM. The field shipped for years with every single row
   * leaving it `null`, so the census had never seen one; the textile
   * build's fibre and dyestuff rows are the first to populate it, and
   * the gate caught them on the same pass — including the fact that
   * the first draft authored a bare path where the field is a
   * `{ speciesPath, tissueType }` composite.
   *
   * ⚠ It matters for the same reason `composition.materialPath` does:
   * a material naming a species that does not exist is a silent lie
   * about what the substance IS, and nothing else checks it.
   */
  const bio = data.biologicalSource;
  if (bio && typeof bio === 'object' && !Array.isArray(bio)) {
    push(
      'biologicalSource.speciesPath',
      (bio as Record<string, unknown>).speciesPath,
    );
  }

  const composition = data.composition;
  if (Array.isArray(composition)) {
    for (const part of composition) {
      if (part && typeof part === 'object') {
        push('composition.materialPath', (part as Record<string, unknown>).materialPath);
      }
    }
  }
  /*
   * ⭐ `makeup[].materialPath` — the PER-INSTANCE half of the same
   * fact, and the same vocabulary (it was `alloying` until ceramics
   * re-plan R1). `CompositionMixin` says what one particular bar, cake
   * or loaf is made of; `composition` says what the kind is. An authored
   * row that seeds a starting carbon (the smithy's props, a fixture) or a
   * counter loaf's flour and bran names the constituent by path exactly as
   * a composition does, and an unresolvable one would make
   * `effectiveMakeup`, the nutrition label and `analyze chemistry`
   * quietly wrong about what the thing IS — which is precisely why the
   * composition walk above exists.
   */
  const makeup = data.makeup;
  if (Array.isArray(makeup)) {
    for (const part of makeup) {
      if (part && typeof part === 'object') {
        push('makeup.materialPath', (part as Record<string, unknown>).materialPath);
      }
    }
  }
  /*
   * ⭐ A Watercourse node's `stocks[].species` — the aquaculture seam
   * (fishing D3): a stocked species' capacity is the authored number
   * regardless of fit, and the fishery registry resolves the species row
   * live at every read. A rowless one is a fish of nothing, stocked at a
   * count nobody could ever draw. No shipped row authors one; this is
   * the gate for the first that does.
   */
  const nodes = data.nodes;
  if (Array.isArray(nodes)) {
    for (const node of nodes) {
      if (!node || typeof node !== 'object') continue;
      // ⭐ `nodes[].works[]` (the scan sweep) — the intakes, outfalls and
      // control structures on a reach, read live when standing and from
      // their row when not. A rowless one is a work the river never feels.
      const works = (node as Record<string, unknown>).works;
      if (Array.isArray(works)) for (const w of works) push('nodes.works', w);
      const stocks = (node as Record<string, unknown>).stocks;
      if (!Array.isArray(stocks)) continue;
      for (const stock of stocks) {
        if (stock && typeof stock === 'object') {
          push('nodes.stocks.species', (stock as Record<string, unknown>).species);
        }
      }
    }
  }
  /*
   * ⭐ A Watercourse's `places[]` (the river build, D7/D8) — the authored
   * places on its line. A rowless one is a quay the river passes without
   * ever handing anybody in.
   */
  const places = data.places;
  if (Array.isArray(places)) for (const p of places) push('places', p);
  /*
   * ⭐ A Watercourse's authored `hazards[].row` (the river build) — an
   * authored strainer or hydraulic naming its own row. A rowless one is a
   * hazard the drift meets and nothing can stand up.
   */
  const hazards = data.hazards;
  if (Array.isArray(hazards)) {
    for (const h of hazards) {
      if (h && typeof h === 'object' && typeof (h as Record<string, unknown>).row === 'string') {
        push('hazards.row', (h as Record<string, unknown>).row);
      }
    }
  }
  /*
   * ⭐ The deposit's MATERIAL citations. A `Deposit` is a pure-data Idea
   * whose whole content is references: each stratum names its host rock,
   * each zone its ore mineral, and the lode its gangue. They are the
   * numbers `hew` and `analyze ground` resolve, so a rowless one is a
   * face that reads as barren for a reason no author could find.
   */
  const strata = data.stratigraphy;
  if (Array.isArray(strata)) {
    for (const layer of strata) {
      if (layer && typeof layer === 'object') {
        push('stratigraphy.host', (layer as Record<string, unknown>).host);
        // ⭐ `wins:` (the extraction build) — what winning a band MINTS: a
        // template row (a block, a lump, a turf) or a material path (a bulk
        // good). Resolved live inside an engaged act's completion, long
        // after the verb returned, so a rowless one is a swing that costs
        // the endurance, banks the depletion and produces **nothing at
        // all**, where nobody is watching. Read here rather than ignored,
        // for exactly that reason.
        push('stratigraphy.wins', (layer as Record<string, unknown>).wins);
      }
    }
  }
  const oreZones = data.zones;
  if (Array.isArray(oreZones)) {
    for (const z of oreZones) {
      if (z && typeof z === 'object') {
        push('zones.mineral', (z as Record<string, unknown>).mineral);
      }
    }
  }
  const lode = data.lode;
  if (lode && typeof lode === 'object') {
    push('lode.gangue', (lode as Record<string, unknown>).gangue);
  }
  /*
   * ⭐⭐ A FractionSchedule's spans, in a `separation: fractions` column
   * (the drilling build) — each span names the MATERIAL it yields.
   *
   * ⚠ Read here for the sharpest version of this gate's purpose. In
   * `cuts` mode a span names no material and the schedule's scalar
   * `productMaterial` (censused above) is the whole answer; in
   * `fractions` mode the scalar is EMPTY by validation and these are
   * the only citations there are. So a misspelt one is not a missing
   * product — it is a cask stamped with a path that resolves to
   * nothing, handed to somebody who asked for kerosene, at the
   * completion of a pour. The scalar's censusing would have gone on
   * reporting green over it.
   */
  const spans = data.fractions;
  if (Array.isArray(spans)) {
    for (const span of spans) {
      if (span && typeof span === 'object') {
        push('fractions.material', (span as Record<string, unknown>).material);
      }
    }
  }
  /*
   * ⭐ What a material gives off (cleanliness D22): each burnt product and
   * the vapour a volatile liquid becomes are gas ROWS the fire and the
   * pour resolve by path — a misspelt one is a sulfur lump that fumes
   * nothing, silently.
   */
  const products = data.combustionProducts;
  if (Array.isArray(products)) {
    for (const p of products) {
      if (p && typeof p === 'object') {
        push('combustionProducts.material', (p as Record<string, unknown>).material);
      }
    }
  }
  push('vapourMaterial', data.vapourMaterial);
  // A floor's sweep heaps into this row (cleanliness D15).
  push('sweepsInto', data.sweepsInto);
  // ⭐ What a soaked-through good of a weak-wet material leaves.
  push('soddenTemplate', data.soddenTemplate);
  // ⭐ The paper a bearer receipt is written on — cloned at a deposit.
  push('receiptPaper', data.receiptPaper);
  // ⭐ The wet sheet a pulp vat lifts (paper W2) — cloned at each dip.
  push('sheetTemplate', data.sheetTemplate);
  // The case a forme is set from — a row named, not minted.
  push('casePath', data.casePath);
  // The house whose doorman keeps a door (cleanliness D29).
  push('keptBy', data.keptBy);
  /*
   * ⭐⭐ The deposit's FLUID bodies (the drilling build) — each one names
   * the material that comes up it.
   *
   * ⚠ Read here rather than ignored, for the sharpest version of this
   * gate's own reason: the citation is resolved at the completion of a
   * BAIL, several game-weeks of paid labour after the bore was sited.
   * A rowless or misspelt `fluid:` is a trap that reads perfectly well,
   * a crew that gets paid for a month, a hole that reaches the depth the
   * survey promised — and then brings up nothing, with no author
   * anywhere able to tell that from the dry hole the trade ships on
   * purpose. The two must never be indistinguishable.
   */
  const fluids = data.fluids;
  if (Array.isArray(fluids)) {
    for (const body of fluids) {
      if (body && typeof body === 'object') {
        push('fluids.fluid', (body as Record<string, unknown>).fluid);
      }
    }
  }
  /*
   * ⭐ The WAYS. A `Lane` and a `ServiceRoute` are pure-data Ideas whose
   * whole content is references to places: the room an induced walk
   * starts from, the endpoints of an authored edge (rail, the TPA), the
   * nodes a service run passes and the subset of them it stops at.
   *
   * A lane naming a room that does not exist is a road that compiles
   * EMPTY — the wagon can go nowhere and no message anywhere says why —
   * and a stop naming nothing is a place a timetable claims you can get
   * off at and you cannot. Both are exactly the silent failure this
   * census exists to catch.
   *
   * `operator` is a durable path when a lane is run by somebody (the
   * Teleport Authority) and `null` for the public highway; `null` is not
   * a path, so it is simply not pushed.
   */
  for (const field of ['seeds', 'nodes', 'stops'] as const) {
    const entries = data[field];
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) push(field, entry);
  }
  const laneEdges = data.edges;
  if (Array.isArray(laneEdges)) {
    for (const e of laneEdges) {
      if (e && typeof e === 'object') {
        push('edges.from', (e as Record<string, unknown>).from);
        push('edges.to', (e as Record<string, unknown>).to);
      }
    }
  }
  push('operator', data.operator);
  /*
   * ⭐ A conveyance's VEHICULAR MODE — the `LocomotionMode` row a barge or
   * a coach engages when driven. `Drivable` stores it as an identity ref
   * (a template path) and `LocomotionApi.resolveHostMode` **throws** on a
   * Drivable whose mode is null, so a row naming a mode that does not
   * exist is a vehicle that refuses to move the first time somebody
   * drives it — with a message about the content author's bug rather
   * than about the road.
   */
  push('vehicularMode', data.vehicularMode);
  /*
   * ⭐ The haulage desk's three citations. A depot counter names the
   * CARRIER whose paper it files and the SHED it puts goods in; a
   * warehouse names the BAILEE that owes the duty of care for them.
   *
   * All three resolve live, and all three fail QUIETLY when they name
   * nothing: a counter with no carrier refuses every tender with "this
   * counter acts for no carrier", and a shed with no bailee throws on
   * the first deposit — both a long way from the row an author
   * mistyped. Censusing them turns a live puzzle into a build error.
   */
  for (const f of ['carrierPath', 'holdPath', 'baileePath'] as const) {
    push(f, data[f]);
  }
  /*
   * ⭐ A store book's citation (storage-and-ice W3): the STORE it keeps.
   * Resolved live by `getStore()`; a mistyped one is a book that affords
   * deposit and refuses every one with "There is no book here".
   */
  push('storePath', data.storePath);
  // ⭐ A store's authored seed (storage-and-ice W2): the goods its ledger
  // is seeded with — a mistyped one is a house that boots empty.
  if (Array.isArray(data.initialLines)) {
    for (const line of data.initialLines) {
      if (line && typeof line === 'object') push('initialLines.goodPath', (line as Record<string, unknown>).goodPath);
    }
  }
  /*
   * The warren's own citation: the working TYPE it clones per cell.
   *
   * ⚠ `typeRows` is a plain map of kind → path, which clause (d)'s
   * detector does not flag — it looks at scalars and at arrays of
   * objects. Reading it anyway is free, and a type row that resolves to
   * nothing is a `carve` that mints a room from no template.
   */
  const typeRows = data.typeRows;
  if (typeRows && typeof typeRows === 'object' && !Array.isArray(typeRows)) {
    for (const [kind, v] of Object.entries(typeRows as Record<string, unknown>)) {
      push(`typeRows.${kind}`, v);
    }
  }
  const exits = data.exits;
  if (exits && typeof exits === 'object') {
    for (const [dir, spec] of Object.entries(exits as Record<string, unknown>)) {
      if (spec && typeof spec === 'object') {
        push(`exits.${dir}.destination`, (spec as Record<string, unknown>).destination);
        push(`exits.${dir}.door`, (spec as Record<string, unknown>).door);
      }
    }
  }
  const adornments = data.adornments;
  if (Array.isArray(adornments)) for (const a of adornments) push('adornments', a);
  // ⭐ A Location's `floor:` spec (the ground build) — rung 2 of the floor's
  // material ladder. Both entries are template paths the kernel resolves at
  // `ensureFloor`, and a typo in either degrades SILENTLY: an unresolvable
  // `material` falls through to the room default and an unresolvable
  // `template` warns and leaves the room floorless. Neither errors, which
  // is exactly the shape this gate exists for.
  const floor = data.floor;
  if (floor && typeof floor === 'object') {
    const spec = floor as Record<string, unknown>;
    push('floor.material', spec.material);
    push('floor.template', spec.template);
  }
  const stockLines = data.stockLines;
  if (Array.isArray(stockLines)) {
    for (const line of stockLines) {
      if (line && typeof line === 'object') {
        push('stockLines.itemTemplatePath', (line as Record<string, unknown>).itemTemplatePath);
        // ⭐ Where the line is refilled from (`from:` — a supplier business
        // or a store, storage-and-ice D8): both name rows.
        const from = (line as Record<string, unknown>).from as Record<string, unknown> | undefined;
        if (from && typeof from === 'object') {
          push('stockLines.from.store', from.store);
          push('stockLines.from.supplier', from.supplier);
        }
      }
    }
  }
  // ⭐ The hulls on a yard's hull book: each names the
  // ship kind row she is built to.
  const hulls = data.hulls;
  if (Array.isArray(hulls)) {
    for (const h of hulls) {
      if (h && typeof h === 'object') push('hulls.kind', (h as Record<string, unknown>).kind);
    }
  }
  // ⭐ (ceramics W8) What a solution crystallizes to: the crystals and the
  // mother liquor, both material rows.
  const crystallizesTo = data.crystallizesTo as { product?: unknown; residue?: unknown } | undefined;
  if (crystallizesTo && typeof crystallizesTo === 'object') {
    for (const k of ['product', 'residue'] as const) {
      const v = crystallizesTo[k];
      if (typeof v === 'string' && v.startsWith('/')) out.push({ field: 'crystallizesTo', path: v });
    }
  }
  const prices = data.prices;
  if (prices && typeof prices === 'object') {
    for (const key of Object.keys(prices as Record<string, unknown>)) {
      if (key.startsWith('/')) out.push({ field: 'prices', path: key });
    }
  }
  // ⭐ `leesMaterial` / `productMaterial` / `turnedMaterial` arrived with
  // the fermentation build, on a master that had no clause (d) to notice
  // them — so this is the clause's first contact with content it did not
  // grow up beside, and the honest disposition is to READ them rather
  // than ignore them. All three name a real material row (what a ferment
  // becomes, what it throws, and what it becomes if it turns), which is
  // precisely what clause (b) exists to check.
  for (const scalar of [
    'roomTemplate', 'holderPath', 'streetPath', 'corridorTemplate',
    'programmePath', 'purifiedByBoiling',
    // (controller-liquidity W13) The letting agency a building's let asks —
    // a real Organization row (`LettingWarren.mayLetFor`).
    'agencyPath',
    // ⭐ (ceramics W8) What a porous wall strains a liquid into — a real
    // material row, the filter's sibling of `purifiedByBoiling`.
    'filteredTo',
    'productMaterial', 'leesMaterial', 'turnedMaterial',
    // The mine: the ore row a face yields, the warren that carves, the
    // grid it carves into, and the parcel extent the claim ring covers.
    // ⭐ Flagged by clause (d) on the water merge — the meta-gate doing
    // exactly its job on a build that had not met it yet.
    'oreRow', 'warrenPath', 'zonePath', 'mineExtent', 'aditPath',
    // The zone's ground model, and the collier's three outcomes.
    'deposit', 'groundCharacter', 'charcoalTemplate', 'brandsTemplate',
    'ashTemplate',
    // The herdbook: the species every head belongs to, and the ground
    // the herd claims as home. ⭐ `speciesPath` here is the UNPREFIXED
    // twin of `_speciesPath` (line 113) — a herdbook is not a creature,
    // so it carries the citation rather than the instruction — and
    // `homeExtent` names a real zone, which is the jurisdictional anchor
    // straying is derived against. Both flagged by clause (d).
    'speciesPath', 'homeExtent',
    // ⭐ (cover build D8) The field an authored herd starts on — a real
    // field row, applied once to the record.
    'grazing',
    'gangueMaterialPath',
  ] as const) {
    push(scalar, data[scalar]);
  }
  // ⭐ The buildings a holding's plan names —
  // Building rows on the programme row itself (no blueprint row), each
  // minted per copy; the main one first.
  if (Array.isArray(data.buildings)) {
    for (const b of data.buildings) push('buildings', b);
  }
  // ⭐ A species' seasons (organism-biology D9): each `phenology[].condition`
  // names a Condition row the reconcile afflicts — a rowless one is a body
  // that throws at hydration (setPhenology ensures it), caught here first.
  if (Array.isArray(data.phenology)) {
    for (const e of data.phenology) push('phenology.condition', (e as Record<string, unknown>)?.condition);
  }
  // …and its development (D10): each stage's `plan` is a BodyPlan row.
  if (data.development && typeof data.development === 'object') {
    for (const d of Object.values(data.development as Record<string, unknown>)) {
      push('development.plan', (d as Record<string, unknown>)?.plan);
    }
  }
  return out;
}

/**
 * ⭐⭐ **Clause (d): the gate on the gate.**
 *
 * Every `data` key in shipped content whose value is path-shaped must be
 * either READ by `refsOf` or listed here as deliberately ignored.
 *
 * ⚠ This clause exists because clause (b) went blind and stayed green.
 * `populates:` split into `props:`/`cast:` in another build; `refsOf`
 * kept reading the retired name, and the census went on passing while
 * 322 of its 462 field refs quietly stopped being checked — the count
 * was the only symptom, and nothing was watching it. A gate that passes
 * by not looking is worse than no gate at all.
 *
 * So a renamed or newly-introduced path-valued field now FAILS here
 * until somebody decides which it is. Enumerate, never infer.
 */
const IGNORED_PATH_FIELDS: readonly string[] = [
  // ⭐ A job board's `audience` (paths W8, D12) names a GROUP by its path —
  // a kept `group` document, never a row; the board brings nobody in.
  'audience',
  // ⭐ A ticket window's `gates` (first-hour W4) NAME departure terminals,
  // which stand in their own rooms by `seatIn:`; the window brings none of
  // them into the world.
  'gates',
  // ⭐ An AROMA's path (a document, not a row): a material's `smells` and
  // `burning`, an impart's `type`. `lint:aromas` resolves every one against
  // the aroma documents the packs ship, with the dependency reach checked.
  'smells',
  // …and a SENSATION's, its sibling (`sensations: [{ type: /base-library/sensations/heat }]`).
  'sensations',
  'burning',
  'imparts',
  'combustionImparts',
  // A ledger's PREFIX — a document-tree prefix read by
  // `DocumentApi.list`, not a row: a business's feed, a register's branch.
  'registerPrefix',
  // A mark's SCRIPT (culture-language D5) — a `script` document's path,
  // not a row: the setter loads it at clone and a path with no row throws
  // (an authored citation).
  'markScript',
  // A printed book's EDITION — a document path (`DocumentApi.pagesOf`),
  // the frozen pages its leaves are bound to; not a row.
  'edition',
  // Addresses resolve by AddressApi's longest-prefix walk, not by
  // template lookup.
  '_address',
  // A behaviour names a brain MODULE, not a content row.
  'behaviors',
  // A conduit's / a store's served EXTENT is a coverage prefix resolved
  // longest-prefix, exactly like `_address` — not a citation of a row.
  // A served extent very often names ground no single template backs
  // (`/world/terminus` covers a city, not a thing), and an extent that
  // resolves to nothing serves NOTHING rather than everything, so an
  // unresolvable one fails closed and is not the silent hazard this
  // clause exists to catch. See docs/subsystems/watershed.md.
  'extent',
  // ⭐ …and a conduit's served extents as a LIST (water-supply D23): the
  // same longest-prefix prefixes, one per district the main serves.
  'extents',
  // ⭐ A power utility's shedding ORDER (power-utility D10): class words and
  // premises EXTENTS — title prefixes the parcel registry resolves, like
  // `extent` above; a premises named that no longer exists sheds nothing.
  'order',
  // ⭐ A field's inlets (water-supply D15) name the GATE they draw on — a
  // live object loaded on use, placed by its own room's `props:`; the
  // inlet cites it and brings nothing into the world.
  'inlets',
  'servesExtent',
  // ⭐ A structure's STOREYS (rubber build) are extents too — each a
  // membership prefix resolved longest-prefix, like the structure's own
  // `extent`. A storey prefix very often names a folder no row backs
  // (`…/place/ground` holds rooms, and is not one), and a storey whose
  // prefix covers nothing has no members, which fails closed.
  'storeys',
  // ⭐ A mining claim's block names a parcel EXTENT — ground somebody
  // holds title to — and staking one deliberately mints *a title and no
  // room*. That is the whole difference between `stake` and `title buy`:
  // one is a first-come registration over ground, the other is choosing
  // from a catalogue of lots somebody already laid out. So a claim
  // extent naming no row is the NORMAL case, not a dangling reference,
  // and it resolves through `ParcelApi.ownerOf`'s longest-prefix walk
  // exactly like `_address` and `servesExtent` above.
  'claimBlocks',
  // ⭐ A donation bank's vault paths resolve at runtime through
  // `StuffApi.findByTemplatePath`, and `getVaults()` filters out anything
  // that is not a live Container — so a dangling vault serves NOTHING
  // rather than everything, failing closed exactly like the extents above.
  '_vaultPaths',
  // ⭐ A register's `registerOwner` / `registerPrefix` name
  // DOCUMENT-tree branches (`/platform`, `/platform/ships/<gov>`), checked by
  // `DocumentApi.saveToRegister` — never template rows, so there is no row
  // for them to dangle from.
  'registerOwner',
  'registerPrefix',
  // ⭐ A blood unit's donor key is a durable PARTY id — an identity path
  // (a person) for a drawn unit, an organization path for an institutional
  // one, and '' for an unattributed bag. Like `donorIdentityPath` it keys a
  // party, never cites a template row, so there is no row for it to dangle.
  'donorKey',
];

/**
 * Path-valued fields `refsOf` does NOT yet read — the pre-existing tail,
 * listed so that a NEW one fails while these only warn.
 *
 * The `lint:test-content` discipline: **the list only shrinks.** A
 * listed field warns; an unlisted one fails; a listed field that has
 * since become read (or vanished) is stale and fails too. Working an
 * entry off this list means teaching `refsOf` to read it — each is a
 * real template path nothing currently proves resolves.
 */
const UNREAD_PATH_FIELDS: readonly string[] = [
  'carriedSpellPath', 'charMaterialPath', 'charter',
  'departments', 'dropDestination', 'effects',
  'feedPath', 'growsIntoPath', 'harvestTemplatePath',
  'lobbyPath', 'makerId', 'parLines',
  'parentExtent', 'roadTemplate',
  'rosterSlots', 'routes', 'seatIn', 'seats', 'seedTemplatePath',
  'teachesSpellPath', 'trapTemplate', 'treasury',
];

function checkPathFieldCoverage(
  rows: Map<string, string>,
  declared: ReadonlyMap<string, unknown> = new Map(),
): void {
  // A field declared on the identity axis is read by clause (f).
  const read = new Set<string>(declared.keys());
  const seen = new Set<string>();
  for (const [, file] of rows) {
    let parsed: Record<string, unknown> | null;
    try { parsed = YAML.parse(readFileSync(file, 'utf8')) as Record<string, unknown> | null; }
    catch { continue; }
    const data = parsed?.data;
    if (!data || typeof data !== 'object') continue;
    const d = data as Record<string, unknown>;
    for (const { field } of refsOf(d)) read.add(field.split('.')[0]!);
    for (const [k, v] of Object.entries(d)) {
      const pathish =
        isPath(v) ||
        (Array.isArray(v) && v.some((e) => isPath(e) ||
          (e && typeof e === 'object' && Object.values(e as object).some(isPath))));
      if (pathish) seen.add(k);
    }
  }
  const unread: string[] = [];
  for (const k of [...seen].sort()) {
    if (read.has(k) || IGNORED_PATH_FIELDS.includes(k) || k in DOCUMENT_PATH_FIELDS) continue;
    if (UNREAD_PATH_FIELDS.includes(k)) { unread.push(k); continue; }
    findings.push({
      clause: 'd', file: '(content)',
      detail:
        `data.${k} holds template-path-shaped values but refsOf() does ` +
        `not read it. Either teach refsOf to read it, or list it in ` +
        `IGNORED_PATH_FIELDS with the reason. ⚠ If this is a RENAME of a ` +
        `field refsOf used to read, the census has just gone blind on ` +
        `every ref it carried — which is exactly how populates: → ` +
        `props:/cast: cost this gate 322 of its 462 refs while still ` +
        `reporting green.`,
    });
  }
  // Stale entries: listed as unread but now read (or gone from content).
  for (const k of UNREAD_PATH_FIELDS) {
    if (!seen.has(k) || read.has(k)) {
      findings.push({
        clause: 'd', file: '(content)',
        detail:
          `data.${k} is listed in UNREAD_PATH_FIELDS but is now read (or ` +
          `no longer appears in content). Drop it — the list only shrinks.`,
      });
    }
  }
  if (unread.length > 0) {
    console.warn(
      `check-template-census: ${unread.length} path-valued field(s) are ` +
        `not yet censused (warn-only; the list only shrinks): ` +
        `${unread.join(', ')}`,
    );
  }
}

function checkFieldRefs(rows: Map<string, string>): number {
  let checked = 0;
  for (const [, file] of rows) {
    let parsed: Record<string, unknown> | null;
    try { parsed = YAML.parse(readFileSync(file, 'utf8')) as Record<string, unknown> | null; }
    catch { continue; } // malformed YAML is the installer's error, not this gate's
    const data = parsed?.data;
    if (!data || typeof data !== 'object') continue;
    for (const { field, path } of refsOf(data as Record<string, unknown>)) {
      checked += 1;
      if (!rows.has(path)) {
        findings.push({
          clause: 'b', file,
          detail: `${field}: ${path} resolves to no content row`,
        });
      }
    }
  }
  return checked;
}

// ── clause (g): a field naming DOCUMENTS by path resolves ──────────
/** Field → the document kind's content dir its values are stored under. */
/** Clause (g) field names another family also uses for a non-path word. */
const SHARED_FIELD_NAMES: ReadonlySet<string> = new Set(['mechanism', 'forms', 'constructionForm']);

const DOCUMENT_PATH_FIELDS: Readonly<Record<string, string>> = {
  // A menu's offered recipes (`/goods/cuisine/recipes/cocktail/martini`).
  offeredRecipes: 'recipes',
  // ⭐ A person's favorites (food-and-drink D57): dishes by recipe. One named by
  // its material is a row, and `refsOf` reads it.
  favorites: 'recipes',
  patterns: 'recipes',
  // A pump's mechanism (`/platform/pump-mechanisms/suction`) — a rowless one
  // is a pump with no law: it would lift from any depth.
  mechanism: 'pump-mechanisms',
  // An instrument's form words (`/trade/ceramics/forms/mug`); a potter
  // brain's `forms:` are WORDS, so only path-shaped values are checked.
  forms: 'forms',
  // A help concept's further reading (`/trade/farming/concepts/nitrogen`).
  seeAlso: 'concepts',
  // A host's ways of sitting (`/platform/placements/from`).
  placements: 'placements',
  // ⭐ An enclosure's *somebody is in here* (sanitation D13, D61) — the
  // reason row a drop-in room or a booth words its refusal with.
  occupiedReason: 'reasons',
  // A cleansing material's cleanser (`/platform/cleansers/soap`) — load-on-use W1.
  cleanser: 'cleansers',
  // A garment's fabric (`/platform/fabrics/woven`) — load-on-use W2; a
  // kernel form (`plate`) is a word, so only path-shaped values are checked.
  constructionForm: 'fabrics',
  // ⭐ A body plan's modules (`/species-and-names/body-modules/torso/torso-quadruped`,
  // organism-biology D1) — each entry's `module` is a document path.
  modules: 'body-modules',
  // …and the sizes its stock clothes and shoes come in.
  sizeChart: 'size-charts',
  // ⭐ A durable row's history (decomposition D3, D5) — each stay's `in`
  // is a decay-environment document; a rowless one fails the clone at mint.
  history: 'decay-environments',
  // An identifiable item's descriptor bank (`/system/arcana/descriptor-banks/wand`,
  // paths W1) — a rowless one fails the cite, and the item shows no look.
  descriptorClass: 'descriptor-banks',
};

/** Every document path a pack ships under `contentDir`: its root + the dir + the file. */
function documentPaths(contentDir: string): Set<string> {
  const out = new Set<string>();
  if (!existsSync(CONTENT)) return out;
  for (const pack of readdirSync(CONTENT)) {
    const content = join(CONTENT, pack, 'content');
    if (!existsSync(content)) continue;
    let root = `/${pack}`;
    const manifest = join(CONTENT, pack, 'pack.yaml');
    if (existsSync(manifest)) {
      const m = (YAML.parse(readFileSync(manifest, 'utf8')) ?? {}) as { id?: unknown; root?: unknown };
      root = typeof m.root === 'string' ? m.root : `/${typeof m.id === 'string' ? m.id : pack}`;
    }
    // The root's dir, and one folder down (a culture's own recipes).
    for (const d of kindDocumentFiles(content)) if (d.dir === contentDir && d.file.endsWith('.yaml')) out.add(`${root}/${d.rel}`);
  }
  return out;
}

function checkDocumentRefs(rows: Map<string, string>): number {
  let checked = 0;
  const shipped = new Map<string, Set<string>>();
  for (const [, file] of rows) {
    let parsed: Record<string, unknown> | null;
    try { parsed = YAML.parse(readFileSync(file, 'utf8')) as Record<string, unknown> | null; }
    catch { continue; }
    const data = parsed?.data as Record<string, unknown> | undefined;
    if (!data || typeof data !== 'object') continue;
    for (const [field, contentDir] of Object.entries(DOCUMENT_PATH_FIELDS)) {
      const value = data[field];
      if (value === undefined) continue;
      let docs = shipped.get(contentDir);
      if (!docs) shipped.set(contentDir, (docs = documentPaths(contentDir)));
      for (const entry of Array.isArray(value) ? value : [value]) {
        // ⭐ A named placement region (size and carrying D26) is an object
        // `{ member, name, … }` — its document path is the `member`.
        // ⭐ …and a body plan's module instance (organism-biology D1) is an
        // object `{ module, as, at, … }` — its document path is the `module`.
        // ⭐ …and a history's stay (decomposition D3) is `{ in, years }` —
        // its document path is the `in`.
        const path =
          entry !== null && typeof entry === 'object' && 'member' in entry
            ? (entry as { member: unknown }).member
            : entry !== null && typeof entry === 'object' && 'module' in entry
              ? (entry as { module: unknown }).module
              : entry !== null && typeof entry === 'object' && 'in' in entry
                ? (entry as { in: unknown }).in
                : entry;
        // A field name another family uses for a WORD (a maturation
        // profile's `mechanism: microbial`) is checked only where it holds
        // a path; a pump naming a bare word fails at its setter instead.
        if (field === 'favorites' && typeof path === 'string' && MATERIAL_ROW.test(path)) continue;
        if (SHARED_FIELD_NAMES.has(field) && !(typeof path === 'string' && path.startsWith('/'))) {
          continue;
        }
        checked += 1;
        if (typeof path !== 'string' || !docs.has(path)) {
          findings.push({
            clause: 'g', file,
            detail: `${field}: ${String(path)} is not the path of a document any pack ships under content/${contentDir}/`,
          });
        }
      }
    }
  }
  return checked;
}

// ── clause (h): a DOCUMENT naming a row by path resolves ───────────
/**
 * The row-citing fields of the document kinds that cite materials
 * (load-on-use W1–W4): a maturation profile's product, failure and lees, a
 * schedule's product, residue and spans, a dyestuff's bath. The catalogues
 * load these with the document, so a misspelling would be a load that
 * fails at first reach — caught here, before merge.
 */
const DOCUMENT_ROW_CITATIONS: Readonly<Record<string, (d: Record<string, unknown>) => unknown[]>> = {
  'maturation-profiles': (d) => [
    d.productMaterial, d.turnedMaterial, d.leesMaterial,
    ...(Array.isArray(d.transforms) ? d.transforms.map((t) => (t as Record<string, unknown>)?.becomes) : []),
    (d.offGas as Record<string, unknown> | undefined)?.material,
    (d.makes as Record<string, unknown> | undefined)?.material,
  ],
  'fraction-schedules': (d) => [
    d.productMaterial, d.residueMaterial,
    ...(Array.isArray(d.fractions) ? d.fractions.map((f) => (f as Record<string, unknown>)?.material) : []),
  ],
  dyestuffs: (d) => [d.material],
  // The people a size chart's unsized stock is cut for.
  'size-charts': (d) => [((d.stock ?? {}) as Record<string, unknown>).people],
  // ⭐ A body module's tissues (organism-biology D1): the material rows a
  // plan's parts are made of moved off the plan row into its modules, so
  // the census reads them here or goes blind on every one.
  // …and its glands' taps (W3): each `produces[].yieldRow` names the row
  // a take mints, resolved live at the milking — a rowless one is an
  // animal that produces nothing for a reason no author could find.
  'body-modules': (d) => (Array.isArray(d.parts) ? d.parts : []).flatMap((p) => {
    const part = (p ?? {}) as Record<string, unknown>;
    const tissues = (Array.isArray(part.tissues) ? (part.tissues as unknown[]) : []).map((t) => (t as Record<string, unknown>)?.tissue);
    const yields = (Array.isArray(part.produces) ? (part.produces as unknown[]) : []).map((t) => (t as Record<string, unknown>)?.yieldRow);
    // …and the condition a tap runs in (D9): `produces[].activeIn`.
    const active = (Array.isArray(part.produces) ? (part.produces as unknown[]) : []).map((t) => (t as Record<string, unknown>)?.activeIn);
    return [...tissues, ...yields, ...active.filter((a) => a !== undefined)];
  }).concat(
    // …and its carcass map (W5): each `comesOffAs[].cut` names the row a
    // butchering clones — a rowless one opens onto nothing, silently.
    (Array.isArray(d.comesOffAs) ? d.comesOffAs : []).flatMap((e) => [
      (e as Record<string, unknown>)?.tissue,
      (e as Record<string, unknown>)?.cut,
    ]),
  ),
};

function checkDocumentCitations(rows: Map<string, string>): number {
  let checked = 0;
  if (!existsSync(CONTENT)) return checked;
  for (const [contentDir, cites] of Object.entries(DOCUMENT_ROW_CITATIONS)) {
    for (const pack of readdirSync(CONTENT)) {
      const content = join(CONTENT, pack, 'content');
      if (!existsSync(content)) continue;
      for (const { dir, file } of kindDocumentFiles(content)) {
        if (dir !== contentDir || !file.endsWith('.yaml')) continue;
        let data: Record<string, unknown> | null;
        try { data = YAML.parse(readFileSync(file, 'utf8')) as Record<string, unknown> | null; }
        catch { continue; }
        if (!data || typeof data !== 'object') continue;
        for (const path of cites(data)) {
          if (typeof path !== 'string' || path === '') continue;
          checked += 1;
          if (!rows.has(path)) {
            findings.push({ clause: 'h', file, detail: `cites ${path}, which no pack ships as a row` });
          }
        }
      }
    }
  }
  return checked;
}

// ── clause (f): every DECLARED identity field resolves ─────────────
/** Every `.ts` under a source root, tests excluded. */
function* sourceFiles(root: string): Generator<string> {
  for (const f of walk(root, '.ts')) {
    if (f.includes('/__tests__/')) continue;
    yield f;
  }
}

/**
 * Field name → the identity kinds `fieldMeta` declares it with, across
 * the kernel and every pack's `src/`.
 */
export function declaredIdentityFields(): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const roots = [MUD, ...packSources().map((p) => p.srcDir)];
  for (const root of roots) {
    for (const f of sourceFiles(root)) {
      const src = readFileSync(f, 'utf8');
      if (!src.includes('fieldMeta')) continue;
      for (const [field, rule] of fieldMetaEntries(src)) {
        if (!rule.ref?.startsWith('identity:')) continue;
        const kinds = out.get(field) ?? new Set<string>();
        kinds.add(rule.ref);
        out.set(field, kinds);
      }
    }
  }
  return out;
}

/** The template paths a value carries: a string, an array, a map's values. */
function pathsIn(v: unknown): string[] {
  if (isPath(v)) return [v];
  const vals = Array.isArray(v)
    ? v
    : v && typeof v === 'object' ? Object.values(v as Record<string, unknown>) : [];
  return vals.filter(isPath);
}

function checkDeclaredIdentity(
  rows: Map<string, string>,
  declared: Map<string, Set<string>>,
): number {
  for (const [field, kinds] of declared) {
    if (kinds.size > 1) {
      findings.push({
        clause: 'f', file: '(src)',
        detail:
          `\`${field}\` is declared as ${[...kinds].join(' and ')} on two ` +
          `classes — one field name, one meaning, or the applier loads it ` +
          `on one host and not the other`,
      });
    }
  }
  let checked = 0;
  const edges = new Map<string, string[]>();
  for (const [rowPath, file] of rows) {
    let parsed: Record<string, unknown> | null;
    try { parsed = YAML.parse(readFileSync(file, 'utf8')) as Record<string, unknown> | null; }
    catch { continue; }
    const data = parsed?.data;
    if (!data || typeof data !== 'object') continue;
    for (const [field, v] of Object.entries(data as Record<string, unknown>)) {
      const kinds = declared.get(field);
      if (!kinds || kinds.has('identity:provenance')) continue;
      for (const path of pathsIn(v)) {
        checked += 1;
        if (!rows.has(path)) {
          findings.push({
            clause: 'f', file,
            detail: `${field} (${[...kinds].join('|')}): ${path} resolves to no content row`,
          });
        } else if (kinds.has('identity:constituent')) {
          const list = edges.get(rowPath) ?? [];
          list.push(path);
          edges.set(rowPath, list);
        }
      }
    }
  }
  // The constituent graph must be acyclic where a cycle would be a load
  // waiting on itself. ⚠ It is NOT, between materials (owner, load-on-use
  // decision 4): `ensureConstituent` returns WITHOUT awaiting a load already
  // in flight, so water → ice → water stands both rows and waits on neither.
  // A cycle that stays inside the Material family is a melt and its freeze
  // (or a liquor that concentrates to itself), not a deadlock; one that
  // leaves it is refused.
  const isMaterialRow = (path: string): boolean => path.includes('/idea/material/');
  const state = new Map<string, 'open' | 'done'>();
  const visit = (n: string, trail: string[]): void => {
    const st = state.get(n);
    if (st === 'done') return;
    if (st === 'open') {
      const cycle = [...trail.slice(trail.indexOf(n)), n];
      if (cycle.every(isMaterialRow)) return;
      findings.push({
        clause: 'f', file: rows.get(n) ?? n,
        detail: `constituent cycle: ${cycle.join(' → ')}`,
      });
      return;
    }
    state.set(n, 'open');
    for (const m of edges.get(n) ?? []) visit(m, [...trail, n]);
    state.set(n, 'done');
  };
  for (const n of edges.keys()) visit(n, []);
  return checked;
}

// ── clause (c): the singleton constants in lib/paths.ts ─────────────
function checkTemplatePathConstants(rows: Map<string, string>): number {
  const src = readFileSync(join(SERVER_ROOT, 'src/mud/lib/paths.ts'), 'utf8');
  const block = src.match(/export const TemplatePaths = \{([\s\S]*?)\n\} as const/);
  if (!block) {
    findings.push({ clause: 'c', file: 'src/mud/lib/paths.ts', detail: 'TemplatePaths block not found' });
    return 0;
  }
  // A catalogue an Api stands up in code (`singletonSync(TemplatePaths.x,
  // …)`, load-on-use D13) has no row by design — its constant names a
  // singleton's address, not a row to clone.
  const apiDir = join(SERVER_ROOT, 'src/mud/api');
  const codeMade = new Set<string>();
  for (const f of readdirSync(apiDir).filter((n) => n.endsWith('.ts'))) {
    for (const k of readFileSync(join(apiDir, f), 'utf8').matchAll(/singletonSync\(\s*TemplatePaths\.(\w+)/g)) {
      codeMade.add(k[1]!);
    }
  }
  let checked = 0;
  for (const m of block[1]!.matchAll(/(\w+):\s*"(\/[^"]+)"/g)) {
    const path = m[2]!;
    const leaf = path.split('/').pop()!;
    if (!/(Registry|Catalogue)$/.test(leaf)) continue;
    if (codeMade.has(m[1]!)) continue;
    checked += 1;
    if (!rows.has(path)) {
      findings.push({
        clause: 'c', file: 'src/mud/lib/paths.ts',
        detail: `TemplatePaths names singleton '${path}' but no pack ships a row there`,
      });
    }
  }
  return checked;
}

/**
 * ── clause (d): a `cast:` entry names an AGENT ────────────────────────
 *
 * ⚠⚠ **`props:`/`cast:` is a DECLARED DESIGNATION with a gate in both
 * directions.** `StagedMixin.applyCast` refuses a row that does not
 * resolve to a `Behaved` class — *that is a prop, not cast* — and throws
 * at HYDRATE. When the row carrying the list is in a pack's `boot:`
 * chain, that is a FATAL boot error rather than a warning.
 *
 * Two shipped rows were on the wrong list and the metal-chain build found
 * them by booting: the Registry's deed desk (a counter) and Katie's
 * master ring (a key). Both had comments beside them calling them props;
 * only the YAML disagreed.
 *
 * The check is BRANCH-shaped rather than mixin-shaped, because a script
 * does not import the mudlib: a cast member's class must live on an
 * `agent/` branch. That is not the same predicate `applyCast` uses — a
 * `Behaved` composition is — but it catches the whole observed failure
 * class (things on the people list) with no class loading, and a genuine
 * `Behaved` non-agent would be a design conversation rather than a typo.
 */
/**
 * The `/paths` listed under a row's `cast:` key.
 *
 * ⚠⚠ **This consumes the list ITEMS rather than slicing a block.** The
 * first cut wrote the end of the block as a lookahead `(?=^  \S|\Z)` —
 * and JS has no `\Z`, so `\Z` matched a literal `Z`, the lookahead
 * never fired at end-of-file, and the whole regex FAILED rather than
 * matching short. Every row whose `cast:` was its LAST key went
 * unchecked and the gate passed silently. `check-location-classes` had
 * the identical bug in its exits scan; the fix is the same both times —
 * match a shape that terminates on its own, so there is no end-of-block
 * to get wrong.
 */
export function castRefsOf(text: string): string[] {
  const block = /^ {2}cast:[^\S\n]*\n((?:[^\S\n]+-[^\S\n]*\S+[^\S\n]*\n?)*)/m.exec(
    text,
  );
  if (!block) return [];
  return [...block[1]!.matchAll(/^\s*-\s*(\/\S+)\s*$/gm)].map((m) => m[1]!);
}

function checkCastAreAgents(rows: Map<string, string>): number {
  // ⚠ The class must be the EFFECTIVE one. Reading the `class:` LINE
  // means a child row has none, `classOf.get` returns undefined, and the
  // check skips it without a word — the same silent-skip this clause's
  // own `\Z` bug produced, arriving from the other direction.
  const idx = inheritanceIndex();
  const classOf = new Map<string, string>();
  for (const path of rows.keys()) {
    const eff = effectiveRow(path, idx.rows, idx.rules);
    if (!eff.error && eff.class) classOf.set(path, eff.class);
  }
  let checked = 0;
  for (const [, file] of rows) {
    const text = readFileSync(file, 'utf8');
    for (const target of castRefsOf(text)) {
      const cls = classOf.get(target);
      if (cls === undefined) continue; // clause (b) already reports it
      checked += 1;
      if (!/\/agent\//.test(cls)) {
        findings.push({
          clause: 'd', file,
          detail:
            `\`cast:\` names ${target}, whose class ${cls} is not on an ` +
            `agent branch — that is a PROP, not cast. It throws at hydrate ` +
            `(\`StagedMixin.applyCast\`); list it under \`props:\`.`,
        });
      }
    }
  }
  return checked;
}

/** The four designation lists — the ones that merge BY ENTRY. */
const BY_ENTRY_FIELDS = ['props', 'cast', 'costume', 'adornments'] as const;

/**
 * ⭐ Clause (e) — the PURE-REPEAT ratchet.
 *
 * The same key twice in one designation list, with no `as` to tell them
 * apart, written out longhand: twelve identical lime lines, six
 * identical stool lines, sixty-four glass lines. `count:` says it in
 * one, and a repeat that survives is one a child row cannot address —
 * an entry with no identity is an entry the merge cannot substitute.
 *
 * Census-then-ratchet: it may fall, never rise.
 */
const PURE_REPEAT_CEILING = 44;

function countPureRepeats(rows: Map<string, string>): number {
  let extra = 0;
  for (const [, file] of rows) {
    let parsed: Record<string, unknown> | null;
    try {
      parsed = YAML.parse(readFileSync(file, 'utf8')) as Record<string, unknown> | null;
    } catch {
      continue;
    }
    const data = parsed?.data;
    if (!data || typeof data !== 'object') continue;
    for (const field of BY_ENTRY_FIELDS) {
      const list = (data as Record<string, unknown>)[field];
      if (!Array.isArray(list)) continue;
      const seen = new Map<string, number>();
      for (const e of list) {
        const key =
          typeof e === 'string'
            ? e
            : e && typeof e === 'object'
              ? ((e as { as?: unknown }).as ?? (e as { template?: unknown }).template)
              : null;
        if (typeof key !== 'string' || key.length === 0) continue;
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
      for (const n of seen.values()) if (n > 1) extra += n - 1;
    }
  }
  return extra;
}

function main(): void {
  const rows = templateRows();
  checkRetiredChannel();
  const fieldRefs = checkFieldRefs(rows);
  const documentRefs = checkDocumentRefs(rows) + checkDocumentCitations(rows);
  const declared = declaredIdentityFields();
  const identityRefs = checkDeclaredIdentity(rows, declared);
  checkPathFieldCoverage(rows, declared);
  const constants = checkTemplatePathConstants(rows);
  const castRefs = checkCastAreAgents(rows);

  const repeats = countPureRepeats(rows);
  console.log(
    `check-template-census: pure-repeat designation entries ` +
      `${repeats}/${PURE_REPEAT_CEILING}` +
      (repeats < PURE_REPEAT_CEILING ? ` — ratchet down to ${repeats}` : ''),
  );
  if (repeats > PURE_REPEAT_CEILING) {
    findings.push({
      clause: 'e',
      file: '(content)',
      detail:
        `${repeats} pure-repeat designation entries, ceiling ` +
        `${PURE_REPEAT_CEILING}. The same path twice in one list with no ` +
        `\`as\` is \`count: N\` written longhand — and a repeat with no ` +
        `identity is an entry no child row can ever replace.`,
    });
  }

  if (findings.length > 0) {
    console.error(`\n[check-template-census — ERROR] ${findings.length} finding(s):\n`);
    for (const f of findings) {
      console.error(`  (${f.clause}) ${relative(REPO_ROOT, f.file)}: ${f.detail}`);
    }
    if (EXIT_ON_FINDINGS) process.exit(1);
  } else {
    console.log(
      `check-template-census: every templatePath resolves to a row ` +
        `(${rows.size} rows; ${fieldRefs} field refs, ${documentRefs} document refs, ` +
        `${identityRefs} declared-identity refs over ${declared.size} field(s), ` +
        `${constants} singleton constants, ` +
        `${castRefs} cast member(s) on agent branches; asTemplatePath retired).`,
    );
  }
}

if (process.argv[1] && /check-template-census\.ts$/.test(process.argv[1])) main();

/**
 * check-material-classes — ⭐⭐ **a material has exactly the properties it has,
 * and nothing outside the tree depends on what class it is** (material
 * decomposition, D5).
 *
 * A material CLASS (`ElementalMetal`, `Food`, `Wood` —
 * `platform/idea/material/`) is what the substance is, and it composes the capabilities its
 * members physically share (`CombustionMixin`, `FusionMixin`, … in
 * `lib/material/`). Four arms:
 *
 *   (a) **class narrowing = 0.** Production code (kernel and every pack's
 *       `src/`, tests excluded) never imports a material class except to `extends` it,
 *       and never names a `/idea/material/<folder>/` PREFIX to sort materials
 *       by where they sit. A consumer asks `MixinApi.has<Capability>(m)`.
 *       The material classes themselves (and a pack's own, which extends one) are
 *       the only importers, by construction of the rule.
 *   (b) **orphan key = 0.** Every key a material row authors is a field its
 *       class declares. The applier reads ONLY declared fields, so an orphan
 *       key is dropped silently — `chemistry:` sat dead on 43 rows that way.
 *   (c) **sentinel = 0.** No row authors a capability field at "not
 *       applicable" (`0`, `false`, `''`, `null`, `[]`, `{}`, `ph: 7`, a toxin
 *       of no amount): a capability a material lacks is ABSENT, not zeroed.
 *       A child row may clear a value its parent authored — that override is
 *       the one place a sentinel means something.
 *   (d) **data gaps ≤ ceiling** — composed-but-unauthored capability fields,
 *       per pack. A material class composes what its members physically HAVE, so an
 *       unauthored field is a gap in the data, not a wrong placement; the
 *       count may fall and never rise (census, then ratchet —
 *       docs/lint-family.md). ⭐ Except the fields in `ABSENCE_IS_THE_ANSWER`,
 *       whose blank is a true answer and no missing figure: a turnip has no
 *       fizz, and nobody seasons with it. Any food may state them, so that an
 *       author gives a cranberry its tannin in a row and names no class for it.
 *       Arms (b) and (c) hold for them as for any other field.
 *       Nor a field whose class default is a fair answer for a row that says
 *       nothing: {@link FAIR_DEFAULTS}, each with why.
 */

import { existsSync, readFileSync, readdirSync } from 'fs';
import { join, relative } from 'path';
import { pathToFileURL } from 'url';
import {
  CONTENT,
  MUD,
  effectiveRow,
  fieldMetaKeys,
  inheritanceIndex,
  mudSourceFiles,
  ratchet,
  stripComments,
} from './pack-roots';

/** Arm (d)'s ceiling: composed capability fields no row has authored yet. */
// Size and carrying W6: +13 — ONE new row, `textile/oilskin` (`extends:` linen),
// whose 13 gaps are exactly linen's own unauthored fields less the three the oil
// changes (smells, wetStrength, ashFraction). A new material, not a regression:
// no consumer reads a material class, and each gap is one its parent already carries.
// matter-model-overlaps W4: −105 — `leaches` moved off `ToxicityMixin` onto
// `ExtractionMixin`, which only the wall classes compose (Wood, every metal,
// Finish): every food, water, acid, oil, lye and gas row
// stopped carrying an unauthorable `leaches` gap, and the wall classes gained
// `imparts`. Then −7 in the wall-exchange commit: the new `charred-oak` coat
// row (+12, oak's own gaps inherited) and oak's `imparts` were outweighed by
// three figures oak now authors (`thermalExpansion`, `wetStrength`,
// `elasticity`), which every oak-extending row inherits.
// matter-model-overlaps W5: −5 — raw liquor and maple sap now author
// `solubility` + `crystallizesTo`, filled down every sugar and maple liquor
// that `extends:` them, net of the new `maple-sugar` row's own gaps and the
// strike's dropped `drainSetting`; graining's new facts (metastable ratio,
// purity, grade table) ride `crystallizesTo` itself, so no solution row
// gained a loose gap.
// food-and-drink W3: −39 — every food states how much of its nutrients it holds
// (mg in a kilogram), once on the kind where the rows agree. The larder waves
// have this room and no more: a new food states its own figures.
// food-and-drink W4: −454 — what the soft tissues, vegetables, fruits, cereals,
// doughs, cheeses and sugars share (how they bend, split, swell, soak; their
// acid; a serving; what heat does to them) is stated once on seven kinds. `Flesh`
// gained `Kinetic` in the same wave (meat browns), whose two shaping fields
// (`formTemplates`, `drainSetting`) are +56 of blanks in that: nobody casts a cut.
// food-and-drink W5: −5 — what a drink does to a mouth sits on its own capability
// (`Mouthfeel`), composed only by the two classes whose members have one, so no
// other food gained a blank; soda water, now a drink and not a water, shed five.
// food-and-drink W9: −2 — two new materials (lactic acid, sweet cream) brought
// eleven blanks no kitchen has a figure for, and salt, rock salt and ice now say
// thirteen things about themselves they did not (formula, how they break and swell).
// food-and-drink W10a: −2 — twenty-three new foods (the vegetables, grains, pulses
// and what the mill makes of them) brought about 150 blanks: the templates, the
// corrosion and the poison no vegetable has. More than as many were stated on what
// already ships: which living thing seventy foods and fibers come from (`biologicalSource`),
// the heat a boil would take (`latentHeatOfVaporization`) on ten kinds of drink, and
// how a corn of malt bends and breaks.
// food-and-drink W10b: −6 — nineteen new herbs, spices, nuts and fruit brought about
// ninety blanks (the templates and the poison they have not got); a leaf kind, a dyestuff
// kind and an oilseed kind now say how mint, a mulberry leaf, weld, woad, madder and flax
// seed bend, split and swell, the wood kind says it for every timber, and willow bark and
// wardmoss say it for themselves.
// food-and-drink W11: −46 — twenty new materials (a pig's muscles, blood, lard, crab,
// whale; coffee, tea, hops, agave, gentian) brought 112 blanks; fats, fired clay,
// bast and dairy now say how they bend, split, burn and are served, which is as many;
// and the lead-white crust, 45 of them, went with the recipe nothing could feed.
// food-and-drink W13b: 0 — four materials (pastry, cookie, sandwich, sauerkraut) brought
// 24 blanks; granite, limestone, slate and gypsum now have a kind that says how stone gives,
// swells and stands the wet, and concrete, glass and four metals say what they lacked of it.
// food-and-drink review rulings: −331 — `chillsTo` and `ruinedByFreezing` left the
// count (a row each states them), and every liquid food gained three fields it does
// state: where it freezes, by how much, and what it sets as.
export const DATA_GAP_CEILING = 6087; // the audit's fixes (2026-12-30): −3, measured — roasted malt is a row of its own (+7), and malt and the raw sugar liquor say what a fire does to them, for themselves and what extends them (−10). Was 6090: // the cuisine move (2026-12-29): −15, measured — orange juice was two rows and is one. Was 6105: // wearables merge (2026-12-28): 6098 here, and the gravel approved there at +13 leaves +7 blank, granite having a kind now that says the other six. // Was 6429; // Was 6478 — wearables (2026-12-27, owner: "yeah raise it by 13"): +13 — ONE new material row, `rock/gravel`, which `extends:` granite and authors only what is its own (name, keywords, appearance, density, tags); the 13 are granite's own blanks counted again on the child. No shipped material is both hard and loose, and authoring them on granite would invent figures for a stone used elsewhere. CALLER AUDIT: no `MixinApi.has<Capability>` site was added for it; its readers are the floor's `roughness` (hardness, authored) and ground kind (the `granular` tag). Was 6987 — sanitation W2: +15 — ONE new material row, `organic/toilet-paper`, which `extends:` paper and authors only its identity (name, keywords, appearance, density, and the `toilet-paper` tag the body looks for, so a printed sheet is never spent); the 15 are paper's own blanks (combustion products, kinetics, solidity dials, smells, source) counted again on the child. Authoring them would be inventing chemistry paper itself does not state. CALLER AUDIT: no `MixinApi.has<Capability>` site added; the one new reader is `EliminationMixin.paperInReach` (`hasTag`). Recorded as plan D47. Was 6972 — sanitation W1: +38 — three new material rows the requirements name (bulk `urine`, `waste`; a `prune` for the fiber read). Each authors what its nearest shipped kin authors — urine what `water` does (phases, vapour, light) plus its own taste-free identity, waste what `manure` does, prune what `trail-ration` does plus its pH — and leaves blank what that kin leaves blank (urine 19: the solution dials, toxicity, the forms; prune 13: the solidity/porosity/kinetic dials and forms, as trail-ration; waste 3: spoil figures and source, as manure). CALLER AUDIT: no `MixinApi.has<Capability>` site was added; idea-rows W3's reading of the 226 sites (each inert on an unauthored figure) stands. ⚠ A game-code ratchet RISE not in the plan's list: recorded as plan D35, put to the owner at the MR. Was 6934 — alpha-places W6: +14 — tea, one new material row: it authors what coffee authors plus its vapor and conductivity; the rest (toxicity, tensile strength, cleanser, solids, nutrient amounts…) tea genuinely lacks or has no honest value for, as coffee leaves them. Owner APPROVED 2026-12-12. Was 6920 — idea-rows W4 figures: −20 — honest figures author part of W3's rise back (the liqueurs' burn, varnish/paint/ink's heat, raw skin's spoil figures, butter's melt, the syrups' conductivity). Was 6940 — idea-rows W3: +770 — one `Finish` (absorbs CoatingOil: +Combustion +Volatility on 21 rows, +280), metals poison by their figure (`Metal` composes Toxicity + Extraction: +42 on the alloy and element rows), `Hydrocarbon` gains Solidity (+48), `Plaster` gains Degradation (+3), and 49 rows moved onto the class that is true of them (+399: the solid foods gain Solidity/Porosity/Kinetic, the poured ones Solution/Volatility, the syrups Fusion/Kinetic); salt loses Perishability (−4). CALLER AUDIT (the plan's census 4): all 226 `MixinApi.has<Capability>` sites were read — every one is inert on an unauthored figure (0, empty or null, and the site guards on it), so no consumer acts on a gap; W4's honest figures author part of it back. ⚠ A game-code ratchet RISE: put to the owner at the MR. Before: organism-biology review (owner: inherit everywhere): −20 — `tissue/organ` authors tastes and nutrientAmounts ONCE (as food/gut does) for the eight organ rows that extend it, `silk-gland` extends it too, and `keratin` extends `organic/horn`; what stays blank is what no Flesh row authors anywhere. Before that: +11 — ONE new row, `tissue/organ`, the parent the seven organ tissues now `extends:` (they were seven copies of one row); its gaps are exactly the ones each organ row already carried, which they now inherit. organism-biology W5: +22 — the two organ tissues W5 adds (intestine, abomasum), authored as the W1 organ rows are (same audit). organism-biology W1: +207 — the 20 tissue rows of D4 (keratin … swim-bladder, blubber, spermaceti, whale-oil, silk-gland). CALLER AUDIT: each authors every field its nearest shipped kin authors (bone, horn, rawhide, flesh, olive oil, beeswax, lamp oil); what stays unauthored is what no comparable row authors — the template forms (`brokenTemplate`, `soddenTemplate`, `castTemplate`, …), `biologicalSource` (a generic tissue names no one species) and the rare dials (`wetStrength` on 4 rows, `cleavability` on 11). Was 5950; was 5955, 5962, and 6067 before W4 (controller-liquidity W15 merge: −3, re-pinned at the merged floor — sulfurous iron's `castTemplate` among them).

/**
 * ⭐ What most materials honestly have none of, so that leaving it out IS the
 * answer (arm (d) passes it over). Closed, and short on purpose: a figure
 * nobody has looked up is a gap, and does not belong here. Owner, 2026-12-27.
 */
export const ABSENCE_IS_THE_ANSWER: ReadonlySet<string> = new Set([
  'sensations',
  'pinch',
  // Two of `Fusion`'s, which every liquid food now composes: freezing ruins
  // blood alone, and only cast iron becomes something else when it is chilled
  // fast. (The owner, the same day.)
  'chillsTo',
  'ruinedByFreezing',
]);

const GATE = 'check-material-classes';
/**
 * Fields a silent row answers fairly, so silence is no gap (arm (d)). ⚠ Not a
 * way round the count: the default must be a true figure for an ordinary
 * member, never a zero that means *nobody said*. One per ruling.
 *
 *   - `grip` (wearables, owner 2026-12-27: "agree on all three gates"): how a
 *     dry or wet surface holds a foot. The default is middling, as most solids
 *     are; the rows that differ (leather, rubber, iron, stone, ice) say so. Its
 *     one reader is `Footing`, on a slick hazard.
 */
export const FAIR_DEFAULTS: ReadonlySet<string> = new Set(['grip']);
const LIB = join(MUD, 'lib', 'material');
const KIND_DIR = join(MUD, 'platform', 'idea', 'material');
const ABSTRACT_NODES = ['Mineral', 'Organic', 'Plant', 'Animal', 'Metal'];

/** Every field a capability mixin in `lib/material/` declares, by capability. */
export function capabilityFields(): Map<string, string> {
  const out = new Map<string, string>();
  const BASE = new Set(['Material', ...ABSTRACT_NODES]);
  for (const f of readdirSync(LIB)) {
    if (!f.endsWith('.ts')) continue;
    const name = f.replace(/\.ts$/, '');
    if (BASE.has(name)) continue;
    const src = readFileSync(join(LIB, f), 'utf8');
    if (!new RegExp(`export function ${name}Mixin\\b`).test(src)) continue;
    for (const key of fieldMetaKeys(src)) out.set(key, name);
  }
  return out;
}

function isSentinel(field: string, v: unknown): boolean {
  if (field === 'ph') return v === 7 || v == null;
  if (v === null || v === undefined || v === false || v === '') return true;
  if (typeof v === 'number') return v === 0;
  if (typeof v === 'string') return /^\s*0+(\.0+)?\s*[^\d\s]*\s*$/.test(v);
  if (Array.isArray(v)) {
    if (v.length === 0) return true;
    return v.every(
      (e) => e !== null && typeof e === 'object' && !(e as { amount?: number }).amount && !(e as { strength?: number }).strength && ['toxicity', 'tastes', 'smells', 'burning', 'combustionImparts'].includes(field),
    );
  }
  if (typeof v === 'object') return Object.keys(v as object).length === 0;
  return false;
}

/** Arm (a): imports of a material class used anywhere but an `extends` clause. */
export function kindNarrowing(): string[] {
  const findings: string[] = [];
  const kindIds = new Set(
    existsSync(KIND_DIR) ? readdirSync(KIND_DIR).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, '')) : [],
  );
  for (const n of ABSTRACT_NODES) kindIds.add(n);
  for (const { file } of mudSourceFiles()) {
    if (file.includes('__tests__')) continue;
    if (file.startsWith(KIND_DIR + '/')) continue;
    const src = stripComments(readFileSync(file, 'utf8'));
    const rel = relative(join(MUD, '..', '..', '..'), file);
    for (const m of src.matchAll(/import\s+(?:type\s+)?(?:(\w+)|\{([^}]*)\})\s+from\s+['"]([^'"]+)['"]/g)) {
      const spec = m[3]!;
      const leaf = spec.split('/').pop()!;
      const isKind =
        (/platform\/idea\/material\//.test(spec) && kindIds.has(leaf)) ||
        (/lib\/material\//.test(spec) && ABSTRACT_NODES.includes(leaf)) ||
        (spec.startsWith('./') && file.startsWith(LIB + '/') && ABSTRACT_NODES.includes(leaf));
      if (!isKind) continue;
      const locals = m[1] ? [m[1]] : m[2]!.split(',').map((p) => p.trim().split(/\s+as\s+/).pop()!.replace(/^type\s+/, '')).filter(Boolean);
      const body = src.slice((m.index ?? 0) + m[0].length);
      for (const local of locals) {
        const uses = [...body.matchAll(new RegExp(`\\b${local}\\b`, 'g'))];
        const bad = uses.filter((u) => {
          const before = body.slice(Math.max(0, (u.index ?? 0) - 400), u.index);
          return !/\bextends\s+[\w$(,\s]*$/.test(before);
        });
        if (bad.length > 0) findings.push(`${rel}: uses the material class \`${local}\` outside an extends clause — ask for a capability (MixinApi.has<X>)`);
      }
    }
    for (const m of src.matchAll(/['"`]([^'"`\n]*\/idea\/material\/[\w-]+\/)['"`]/g)) {
      findings.push(`${rel}: sorts materials by folder ('${m[1]}') — a folder is not a capability`);
    }
  }
  return findings;
}

export interface RowFindings {
  orphan: string[];
  sentinel: string[];
  gaps: Map<string, number>;
}

/** Arms (b)–(d) over every material row. */
export function materialRows(): RowFindings {
  const index = inheritanceIndex();
  const fields = capabilityFields();
  const orphan: string[] = [];
  const sentinel: string[] = [];
  const gaps = new Map<string, number>();
  for (const [path, row] of index.rows) {
    if (!path.includes('/idea/material/')) continue;
    if (row.pack === 'kernel') continue;
    const eff = effectiveRow(path, index.rows);
    if (!eff.class) continue;
    const declared = index.rules(eff.class);
    if (declared.size === 0) continue;
    const own = ((row.raw.data ?? {}) as Record<string, unknown>);
    for (const key of Object.keys(own)) {
      if (!declared.has(key)) orphan.push(`${path}: '${key}' is not a field of ${eff.class.split('/').pop()} — the applier drops it`);
    }
    const parentData = eff.chain.length > 0 ? effectiveRow(eff.chain[0]!, index.rows).data : {};
    for (const [key, v] of Object.entries(own)) {
      if (!fields.has(key) || !isSentinel(key, v)) continue;
      if (key in parentData && !isSentinel(key, parentData[key])) continue;
      sentinel.push(`${path}: '${key}' authored as "not applicable" — leave it out; a capability it lacks is absent`);
    }
    // ⭐ A kind (an abstract row) is not a material: nothing stands it up, so
    // what it leaves unauthored is no gap — its members' gaps are counted on
    // them, through the chain (idea-rows W4).
    if ((row.raw as { abstract?: unknown }).abstract === true) continue;
    let n = 0;
    for (const [key, cap] of fields) {
      if (cap === 'Radioactivity' || cap === 'Muscle' || ABSENCE_IS_THE_ANSWER.has(key)) continue;
      if (FAIR_DEFAULTS.has(key)) continue;
      if (declared.has(key) && !(key in eff.data)) n++;
    }
    gaps.set(row.pack, (gaps.get(row.pack) ?? 0) + n);
  }
  return { orphan, sentinel, gaps };
}

function main(): void {
  let ok = true;
  const narrowing = kindNarrowing();
  if (narrowing.length > 0) {
    ok = false;
    console.error(`${GATE}: ✗ (a) ${narrowing.length} consumer(s) depend on a material CLASS:`);
    for (const f of narrowing) console.error(`  ✗ ${f}`);
  } else console.log(`${GATE}: (a) no consumer depends on a material class ✔`);

  const { orphan, sentinel, gaps } = materialRows();
  for (const [arm, list, what] of [
    ['(b)', orphan, 'orphan key(s)'],
    ['(c)', sentinel, '"not applicable" value(s)'],
  ] as const) {
    if (list.length > 0) {
      ok = false;
      console.error(`${GATE}: ✗ ${arm} ${list.length} ${what}:`);
      for (const f of list) console.error(`  ✗ ${f}`);
    } else console.log(`${GATE}: ${arm} 0 ${what} ✔`);
  }

  const total = [...gaps.values()].reduce((a, b) => a + b, 0);
  const perPack = [...gaps].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${p}: ${n}`);
  if (!ratchet(GATE, '(d) data gaps (composed, unauthored capability fields)', total, DATA_GAP_CEILING, perPack,
    'A material class composes what its members physically have; author the value on the row (each trade owns its rows), never move the capability off the class.')) ok = false;
  if (process.argv.includes('--gaps')) for (const line of perPack) console.log(`  ${line}`);
  if (!ok) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();

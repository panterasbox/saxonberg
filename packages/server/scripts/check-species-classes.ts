/**
 * check-species-classes — ⭐⭐ **a species has exactly the capabilities its
 * kind of body has, and nothing outside the tree depends on what class it
 * is** (species build, plan D1/D19; the material pattern,
 * `check-material-classes.ts`, copied whole).
 *
 * A species CLASS (`Animal`, `Person`, `Plant` — `platform/idea/species/`,
 * and the abstract `lib/species/Fauna`) is what the creature is, and it
 * composes the capabilities its members share (`PersonhoodMixin`,
 * `SensesMixin`, … in `lib/species/`). The base (`Species`) is not a class
 * a consumer narrows on — every species is one. Five arms:
 *
 *   (a) **class narrowing = 0.** Production code (kernel and every pack's
 *       `src/`, tests excluded) never imports a species class except to
 *       `extends` it, and never names an `/idea/species/<folder>/` PREFIX to
 *       sort species by where they sit. A consumer asks
 *       `MixinApi.has<Capability>(species)`.
 *   (b) **orphan key = 0.** Every key a species row authors is a field its
 *       class declares — the applier drops anything else silently.
 *   (c) **sentinel = 0.** No row authors a capability as "not applicable":
 *       `sleeps: false`, `mind: none`, `sentient: false`, a sense channel set
 *       to `null` / `false` / `none`, or a smell of `acuity: none`. Absent is
 *       absent. ⚠ An EMPTY profile on a present channel (`hearing: {}`) is
 *       not a sentinel — it means *has it, human-keen*.
 *   (d) **data gaps ≤ ceiling** — composed-but-unauthored capability fields,
 *       per pack (census, then ratchet — docs/lint-family.md). Counted only
 *       over the capability mixins that exist in `lib/species/` AND that the
 *       base does not compose itself: a mixin on the base (field marks) is a
 *       slot EVERY species has, left empty by design on most (F3, owner
 *       ruling 2026-12-16) — a capability gap is a field a CLASS chose to
 *       compose and a row left unauthored. Derived from the base's own
 *       `extends` clause, never a list of exempt fields.
 *   (e) **prose leak ≤ ceiling** — a non-person row whose `shortDescription`
 *       contains one of its species' common names names the kind to every
 *       viewer, whatever rung they can tell it to. ⚠ The rung read does NOT
 *       hide it: the owner ruled (G1b, 2026-12-13) that an authored
 *       description shows as today and only the species WORD is gated, so
 *       the count falls only as rows are reworded. Census, then ratchet.
 *
 * Armed at species W1: (a)–(c) fail above 0; (d) and (e) are ratchets at
 * the counts measured at the cut (they may fall, never rise — and a fall
 * re-pins the ceiling). `--report` lists every finding.
 */

import { existsSync, readFileSync, readdirSync } from 'fs';
import { join, relative } from 'path';
import { pathToFileURL } from 'url';
import {
  MUD,
  effectiveRow,
  fieldMetaKeys,
  composesMixin,
  extendsAny,
  inheritanceIndex,
  isAbstractRow,
  mudSourceFiles,
  packSources,
  ratchet,
  stripComments,
  type InheritanceIndex,
} from './pack-roots';

/**
 * Arm (d)'s ceiling: composed capability fields no concrete species row has
 * authored yet (species W1, measured at the cut). A class composes what its
 * members HAVE, so an unauthored field is a gap in the data — each trade
 * fills its own rows' (the hearing and touch profiles, temperament, field
 * marks arrive as later waves author them). 420 at the cut: species-and-names
 * 177 · trade-fishing 84 · trade-ranching 50 · test-fixtures 33 · transport
 * 24 · trade-mining 23 · trade-sericulture 15 · trade-apiculture 14.
 * ⚠ A field whose class initializer is the honest default (the animal
 * mind's six feeds) counts here too while its rows state none.
 * 420 → 428 at W2 (owner ruling 2026-12-13): one net new Person row (three
 * peoples in, two half species out) carrying the eight person fields no row
 * authors yet (sleepsStanding, cover, thermalStrategy, moultEveryDays,
 * smells, breeding, phenology, affordedGambits).
 * 428 → 431 at W4 (owner ruling 2026-12-14): every animal authors a
 * temperament; the three left are ghoul, satyr and the shade, unseeded by the
 * owner's own table. 431 → 474 at the master merge (owner ruling
 * 2026-12-15): !870's movementVerbs on Gait, unauthored on all 43 Fauna and
 * ConstructedPerson rows — an empty map reads the mode's own verb, and its one
 * reader is the bystander's movement line (LocomotionLogic.verbFor).
 * 474 → 484 at W5 (owner ruling 2026-12-16): the lambret and ringtail,
 * authored in full; their ten unwritten fields (mind, thermalStrategy,
 * sleepsStanding, moultEveryDays, affordedGambits on each) are the engine
 * defaults, which row-repeats arm D forbids stating.
 * 484 → 486 at finalize (owner ruling 2026-12-17, the body-only seeds): the
 * human and the tiefling carry no temperament — the baseline body, and a
 * human body whose treatment is culture's.
 */
export const DATA_GAP_CEILING = 483; // food-and-drink W11: a pig says how it is fed. Was 484: // culture-language (2026-12-23): fell 486 → 484 on this branch (measured), re-pinned.

/**
 * Arm (e)'s ceiling: non-person organism BODY rows (a class over
 * `lib/creature/Creature` — a beast, a kept animal, a fish; never a seed
 * packet or another thing that merely cites a species) whose
 * `shortDescription` names their species (species W1, measured at the
 * cut). The rung read (W5) does not hide the prose (G1b: an authored
 * description shows as today), so the count falls only as rows are
 * reworded — re-measured at W5, unchanged. 25 at the cut (W0's 111
 * counted the seed packets and the potted plants, which name the crop they
 * are and should).
 */
export const PROSE_LEAK_CEILING = 25;

const GATE = 'check-species-classes';
const LIB = join(MUD, 'lib', 'species');
const CLASS_DIR = join(MUD, 'platform', 'idea', 'species');
/** The base every species is — never a narrowing; nothing instances it. */
const BASE_CLASS = '/lib/species/Species';
/** The body base an organism BODY row's class extends (arm e). */
const CREATURE_CLASS = '/lib/creature/Creature';
/** Files in the class dir that are not species classes. */
const NOT_SPECIES_CLASSES = new Set(['BodyPlan', 'Clade']);
/** The abstract species classes that live in `lib/species/` (plan N3). */
const ABSTRACT_NODES = ['Fauna'];
/** The twelve capabilities (plan N2): eleven mixins and field marks. */
const CAPABILITIES = [
  'Personhood', 'Sentience', 'Mind', 'Senses', 'Sleep', 'Tractability',
  'Habitat', 'Physiology', 'Phenology', 'NaturalWeapons', 'Gait', 'FieldMarked',
];

/**
 * The capability mixins the BASE composes itself (read off its own class
 * clause) — a slot on every species, so never a class's gap (arm d).
 */
function baseComposed(): Set<string> {
  const src = readFileSync(join(LIB, 'Species.ts'), 'utf8');
  const clause = /export default class Species extends([\s\S]*?)\{\n/.exec(src)?.[1] ?? '';
  return new Set([...clause.matchAll(/(\w+)Mixin\(/g)].map((m) => m[1]!));
}

/** Every field a capability mixin in `lib/species/` declares, by capability (the base's own excluded). */
export function capabilityFields(): Map<string, string> {
  const out = new Map<string, string>();
  const onBase = baseComposed();
  for (const name of CAPABILITIES) {
    if (onBase.has(name)) continue;
    const file = join(LIB, `${name}.ts`);
    if (!existsSync(file)) continue;
    const src = readFileSync(file, 'utf8');
    if (!new RegExp(`export function ${name}Mixin\\b`).test(src)) continue;
    for (const key of fieldMetaKeys(src)) out.set(key, name);
  }
  return out;
}

/** Is `cls` a species class — does it extend the base (a pack's own included)? */
function isSpeciesClass(cls: string): boolean {
  return extendsAny(cls, [BASE_CLASS]);
}

/** Arm (a): imports of a species class used anywhere but an `extends` clause. */
export function classNarrowing(): string[] {
  const findings: string[] = [];
  const classIds = new Set(
    (existsSync(CLASS_DIR) ? readdirSync(CLASS_DIR) : [])
      .filter((f) => f.endsWith('.ts'))
      .map((f) => f.replace(/\.ts$/, ''))
      .filter((n) => !NOT_SPECIES_CLASSES.has(n)),
  );
  for (const n of ABSTRACT_NODES) classIds.add(n);
  for (const { file } of mudSourceFiles()) {
    if (file.includes('__tests__')) continue;
    if (file.startsWith(CLASS_DIR + '/')) continue;
    const src = stripComments(readFileSync(file, 'utf8'));
    const rel = relative(join(MUD, '..', '..', '..'), file);
    for (const m of src.matchAll(/import\s+(?:type\s+)?(?:(\w+)|\{([^}]*)\})\s+from\s+['"]([^'"]+)['"]/g)) {
      const spec = m[3]!;
      const leaf = spec.split('/').pop()!;
      const isClass =
        (/platform\/idea\/species\//.test(spec) && classIds.has(leaf)) ||
        (/lib\/species\//.test(spec) && ABSTRACT_NODES.includes(leaf)) ||
        (spec.startsWith('./') && file.startsWith(LIB + '/') && ABSTRACT_NODES.includes(leaf));
      if (!isClass) continue;
      const locals = m[1] ? [m[1]] : m[2]!.split(',').map((p) => p.trim().split(/\s+as\s+/).pop()!.replace(/^type\s+/, '')).filter(Boolean);
      const body = src.slice((m.index ?? 0) + m[0].length);
      for (const local of locals) {
        const uses = [...body.matchAll(new RegExp(`\\b${local}\\b`, 'g'))];
        const bad = uses.filter((u) => {
          const before = body.slice(Math.max(0, (u.index ?? 0) - 400), u.index);
          return !/\bextends\s+[\w$(,\s]*$/.test(before);
        });
        if (bad.length > 0) findings.push(`${rel}: uses the species class \`${local}\` outside an extends clause — ask for a capability (MixinApi.has<X>)`);
      }
    }
    for (const m of src.matchAll(/['"`]([^'"`\n]*\/idea\/species\/[\w-]+\/)['"`]/g)) {
      findings.push(`${rel}: sorts species by folder ('${m[1]}') — a folder is not a capability`);
    }
  }
  return findings;
}

function isNone(v: unknown): boolean {
  return v === null || v === false || v === 'none';
}

/** Arm (c): the not-applicable values one row authors itself. */
function sentinelsOf(own: Record<string, unknown>): string[] {
  const out: string[] = [];
  if (own.sleeps === false) out.push('sleeps: false');
  if (own.mind === 'none') out.push('mind: none');
  if (own.sentient === false) out.push('sentient: false');
  const channel = (name: string, v: unknown): void => {
    if (isNone(v)) out.push(`${name}: ${String(v)}`);
    else if (v !== null && typeof v === 'object' && (v as { acuity?: unknown }).acuity === 'none') out.push(`${name}: { acuity: none }`);
  };
  const senses = own.senses;
  if (senses !== null && typeof senses === 'object') {
    for (const [name, v] of Object.entries(senses as Record<string, unknown>)) channel(`senses.${name}`, v);
  } else if ('senses' in own && isNone(senses)) out.push(`senses: ${String(senses)}`);
  return out;
}

/** Every common name a species is called by: its own and its forms'. */
function namesOf(data: Record<string, unknown>): string[] {
  const words = [...((data.commonNames ?? []) as unknown[])];
  const variants = (data.variants ?? {}) as Record<string, unknown>;
  const forms = (v: unknown): void => {
    if (v === null || typeof v !== 'object') return;
    const f = v as { commonNames?: unknown[] };
    if (Array.isArray(f.commonNames)) words.push(...f.commonNames);
    for (const x of Object.values(v as Record<string, unknown>)) if (x !== null && typeof x === 'object' && !Array.isArray(x)) forms(x);
  };
  forms(variants);
  return [...new Set(words.filter((w): w is string => typeof w === 'string' && w.length > 0))];
}

const SOURCES = packSources();
const COMPOSES = new Map<string, boolean>();
/** Is the species a person — does its class compose Personhood? */
function isPersonSpecies(cls: string | null): boolean {
  return !!cls && composesMixin(cls, 'PersonhoodMixin', SOURCES, COMPOSES);
}

export interface RowFindings {
  rows: number;
  orphan: string[];
  sentinel: string[];
  gaps: Map<string, number>;
  leak: string[];
}

/** Arms (b)–(e) over every species row and every row that cites one. */
export function speciesRows(index: InheritanceIndex = inheritanceIndex()): RowFindings {
  const fields = capabilityFields();
  const orphan: string[] = [];
  const sentinel: string[] = [];
  const gaps = new Map<string, number>();
  const leak: string[] = [];
  let rows = 0;
  const species = new Map<string, { data: Record<string, unknown>; cls: string | null }>();
  for (const [path, row] of index.rows) {
    const eff = effectiveRow(path, index.rows, index.rules);
    if (eff.error || !eff.class || !isSpeciesClass(eff.class)) continue;
    species.set(path, { data: eff.data, cls: eff.class });
    const declared = index.rules(eff.class);
    const own = (row.raw.data ?? {}) as Record<string, unknown>;
    if (declared.size > 0) {
      for (const key of Object.keys(own)) {
        if (!declared.has(key)) orphan.push(`${path}: '${key}' is not a field of ${eff.class.split('/').pop()} — the applier drops it`);
      }
    }
    for (const s of sentinelsOf(own)) sentinel.push(`${path}: ${s} — leave it out; a capability it lacks is absent`);
    if (isAbstractRow(path, index.rows)) continue;
    rows++;
    let n = 0;
    for (const [key] of fields) if (declared.has(key) && !(key in eff.data)) n++;
    gaps.set(row.pack, (gaps.get(row.pack) ?? 0) + n);
  }
  for (const [path] of index.rows) {
    const eff = effectiveRow(path, index.rows, index.rules);
    if (eff.error || isAbstractRow(path, index.rows)) continue;
    const cited = eff.data._speciesPath;
    const short = eff.data.shortDescription;
    if (typeof cited !== 'string' || typeof short !== 'string') continue;
    // ⭐ Bodies only: a seed packet names the crop it grows, and should.
    if (!eff.class || !extendsAny(eff.class, [CREATURE_CLASS])) continue;
    const sp = species.get(cited);
    if (!sp || isPersonSpecies(sp.cls)) continue;
    const hit = namesOf(sp.data).find((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(short));
    if (hit) leak.push(`${path}: '${short}' names its kind ('${hit}') to anyone who sees it`);
  }
  return { rows, orphan, sentinel, gaps, leak };
}

function main(): void {
  const report = process.argv.includes('--report');
  let ok = true;
  const zero = (arm: string, what: string, findings: readonly string[]): void => {
    if (findings.length > 0) {
      ok = false;
      console.error(`${GATE}: ✗ ${arm} ${findings.length} ${what}:`);
      for (const f of findings) console.error(`  ✗ ${f}`);
    } else console.log(`${GATE}: ${arm} 0 ${what} ✔`);
  };
  zero('(a)', 'consumer(s) depending on a species class', classNarrowing());
  const { rows, orphan, sentinel, gaps, leak } = speciesRows();
  zero('(b)', 'orphan key(s)', orphan);
  zero('(c)', '"not applicable" value(s)', sentinel);
  const total = [...gaps.values()].reduce((a, b) => a + b, 0);
  const perPack = [...gaps].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${p}: ${n}`);
  if (!ratchet(GATE, `(d) data gaps (composed, unauthored capability fields over ${rows} concrete species rows)`, total, DATA_GAP_CEILING, perPack,
    'A species class composes what its members have; author the value on the row (each trade owns its rows), never move the capability off the class.')) ok = false;
  if (report) for (const line of perPack) console.log(`  · ${line}`);
  if (!ratchet(GATE, '(e) non-person body rows whose shortDescription names their species', leak.length, PROSE_LEAK_CEILING, leak,
    'Describe the body by what a viewer sees, not by its kind — the kind is the rung read\'s to name (species D12).')) ok = false;
  if (report) for (const f of leak) console.log(`  · ${f}`);
  if (!ok) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();

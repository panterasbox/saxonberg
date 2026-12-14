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
 *       over the capability mixins that exist in `lib/species/`.
 *   (e) **prose leak ≤ ceiling** — a non-person row whose `shortDescription`
 *       contains one of its species' common names names the kind to a viewer
 *       who cannot tell it (plan D12, G1b). Census, then ratchet.
 *
 * ⚠ W0 (species build): a CENSUS ONLY — it prints each arm's count and
 * exits 0 (`--report` lists every finding). W1 arms it: (a)–(c) at 0, (d)
 * and (e) at the counts measured at the cut.
 */

import { existsSync, readFileSync, readdirSync } from 'fs';
import { join, relative } from 'path';
import { pathToFileURL } from 'url';
import {
  MUD,
  effectiveRow,
  fieldMetaKeys,
  inheritanceIndex,
  isAbstractRow,
  mudSourceFiles,
  stripComments,
  type InheritanceIndex,
} from './pack-roots';

const GATE = 'check-species-classes';
const LIB = join(MUD, 'lib', 'species');
const CLASS_DIR = join(MUD, 'platform', 'idea', 'species');
/** The base every species is — never a narrowing (it moves to `lib/species/` in W1). */
const BASE = 'Species';
/** Files in the class dir that are not species classes. */
const NOT_SPECIES_CLASSES = new Set(['BodyPlan', 'Clade', BASE]);
/** The abstract species classes that live in `lib/species/` (plan N3). */
const ABSTRACT_NODES = ['Fauna'];
/** The twelve capabilities (plan N2): eleven mixins and field marks. */
const CAPABILITIES = [
  'Personhood', 'Sentience', 'Mind', 'Senses', 'Sleep', 'Tractability',
  'Habitat', 'Physiology', 'Phenology', 'NaturalWeapons', 'Gait', 'FieldMarked',
];
/** The sense channels: W0's three profile fields, then W1's `senses` map keys. */
const W0_CHANNEL_FIELDS: Record<string, string> = { visionProfile: 'vision', olfactoryProfile: 'smell', palate: 'taste' };

/** Every field a capability mixin in `lib/species/` declares, by capability. */
export function capabilityFields(): Map<string, string> {
  const out = new Map<string, string>();
  for (const name of CAPABILITIES) {
    const file = join(LIB, `${name}.ts`);
    if (!existsSync(file)) continue;
    const src = readFileSync(file, 'utf8');
    if (!new RegExp(`export function ${name}Mixin\\b`).test(src)) continue;
    for (const key of fieldMetaKeys(src)) out.set(key, name);
  }
  return out;
}

/** The class paths a species row may resolve to: the base and every class beside it. */
function speciesClassPaths(): Set<string> {
  const out = new Set<string>([`/platform/idea/species/${BASE}`]);
  for (const f of existsSync(CLASS_DIR) ? readdirSync(CLASS_DIR) : []) {
    const name = f.replace(/\.ts$/, '');
    if (f.endsWith('.ts') && !NOT_SPECIES_CLASSES.has(name)) out.add(`/platform/idea/species/${name}`);
  }
  return out;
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
  for (const [field, name] of Object.entries(W0_CHANNEL_FIELDS)) if (field in own) channel(name, own[field]);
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

/** Is the species at `path` a person? W0: `sentient: true`; W1: the class composes Personhood. */
function isPersonSpecies(data: Record<string, unknown>, cls: string | null): boolean {
  if (data.sentient === true) return true;
  if (!cls) return false;
  const leaf = cls.split('/').pop() ?? '';
  return leaf === 'Person' || leaf === 'ConstructedPerson' || leaf === 'Spirit';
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
  const classes = speciesClassPaths();
  const fields = capabilityFields();
  const orphan: string[] = [];
  const sentinel: string[] = [];
  const gaps = new Map<string, number>();
  const leak: string[] = [];
  let rows = 0;
  const species = new Map<string, { data: Record<string, unknown>; cls: string | null }>();
  for (const [path, row] of index.rows) {
    const eff = effectiveRow(path, index.rows, index.rules);
    if (eff.error || !eff.class || !classes.has(eff.class)) continue;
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
    const sp = species.get(cited);
    if (!sp || isPersonSpecies(sp.data, sp.cls)) continue;
    const hit = namesOf(sp.data).find((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(short));
    if (hit) leak.push(`${path}: '${short}' names its kind ('${hit}') to anyone who sees it`);
  }
  return { rows, orphan, sentinel, gaps, leak };
}

function main(): void {
  const report = process.argv.includes('--report');
  const list = (arm: string, what: string, findings: readonly string[]): void => {
    console.log(`${GATE}: ${arm} ${findings.length} ${what}`);
    if (report) for (const f of findings) console.log(`  · ${f}`);
  };
  list('(a)', 'consumer(s) depending on a species class', classNarrowing());
  const { rows, orphan, sentinel, gaps, leak } = speciesRows();
  list('(b)', 'orphan key(s)', orphan);
  list('(c)', '"not applicable" value(s)', sentinel);
  const caps = capabilityFields();
  const total = [...gaps.values()].reduce((a, b) => a + b, 0);
  if (caps.size === 0) console.log(`${GATE}: (d) no capability mixin in lib/species/ yet — 0 data gaps over ${rows} concrete species rows`);
  else {
    console.log(`${GATE}: (d) ${total} data gap(s) (composed, unauthored capability fields) over ${rows} concrete species rows`);
    if (report) for (const [p, n] of [...gaps].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])) console.log(`  · ${p}: ${n}`);
  }
  list('(e)', 'non-person row(s) whose shortDescription names their species', leak);
  console.log(`${GATE}: census only (species W0) — W1 arms (a)–(c) at 0 and (d)/(e) at the measured counts.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();

/**
 * check-tropes — ⭐ **the roster stands, and nothing leans on it** (tropes D24).
 *
 *   1. Every `trope` and `beat` document in the repo parses — through the
 *      catalogues' own `parse`, read off disk as the installer reads it —
 *      so a trope that cannot be read is a build failure, not a silent
 *      no-op in a world.
 *   2. Every `assert` dialogue effect in content names a beat some pack
 *      ships (a typo would be a stated skip at runtime, and nothing else).
 *   3. ⛔ No pack depends on `morality-commons` — not in a `pack.yaml`
 *      `requires:`, not in a `package.json` dependency. The roster is a
 *      community's reading; a load-bearing pack that needed it would put
 *      a moral opinion in the water (the Nazi test, tropes slate § 3.10).
 *
 *   tsx scripts/check-tropes.ts --lint
 */
import { existsSync, readFileSync, readdirSync } from 'fs';
import { join, relative } from 'path';
import YAML from 'yaml';
import { CONTENT, MUD, walkYamlFiles } from './pack-roots';
import TropeCatalogue from '../src/mud/platform/idea/catalogue/TropeCatalogue';
import BeatCatalogue from '../src/mud/platform/idea/catalogue/BeatCatalogue';
import { DETECTED_BEATS } from '../src/mud/lib/narrative/Beat';

const REPO_ROOT = join(MUD, '../../../..');
const ROSTER = 'morality-commons';

const problems: string[] = [];
const parseTrope = TropeCatalogue.prototype.parse;
const parseBeat = BeatCatalogue.prototype.parse;

/** Each pack's documents of one shipped dir: `<pack>/content/<dir>/*.yaml`. */
function docsOf(dir: string): Array<{ file: string; path: string; root: string }> {
  const out: Array<{ file: string; path: string; root: string }> = [];
  for (const pack of readdirSync(CONTENT)) {
    const manifest = join(CONTENT, pack, 'pack.yaml');
    const d = join(CONTENT, pack, 'content', dir);
    if (!existsSync(manifest) || !existsSync(d)) continue;
    const root = String((YAML.parse(readFileSync(manifest, 'utf8')) as { root?: unknown }).root ?? '');
    for (const f of readdirSync(d).filter((n) => n.endsWith('.yaml'))) {
      out.push({ file: join(d, f), path: `${root}/${dir}/${f.replace(/\.yaml$/, '')}`, root });
    }
  }
  return out;
}

// 1. The rows parse.
const shippedBeats = new Set<string>();
for (const b of docsOf('beats')) {
  try {
    const beat = parseBeat.call(Object.create(BeatCatalogue.prototype), YAML.parse(readFileSync(b.file, 'utf8')), b.path);
    shippedBeats.add(beat.key);
  } catch (err) {
    problems.push(`${relative(REPO_ROOT, b.file)}: ${(err as Error).message}`);
  }
}
for (const t of docsOf('tropes')) {
  try {
    const trope = parseTrope.call(Object.create(TropeCatalogue.prototype), YAML.parse(readFileSync(t.file, 'utf8')), t.path);
    // A step on a beat the kernel does not detect must be a beat some pack ships.
    for (const step of trope.plot) {
      if (!Object.prototype.hasOwnProperty.call(DETECTED_BEATS, step.beat) && !shippedBeats.has(step.beat)) {
        problems.push(`${relative(REPO_ROOT, t.file)}: '${step.beat}' is neither a detected beat nor one any pack ships`);
      }
    }
  } catch (err) {
    problems.push(`${relative(REPO_ROOT, t.file)}: ${(err as Error).message}`);
  }
}

// 2. Every `assert` names a shipped beat.
for (const file of walkYamlFiles(CONTENT)) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/verb:\s*assert\b[^}\n]*?\bbeat:\s*([\w-]+)/g)) {
    if (!shippedBeats.has(m[1]!)) problems.push(`${relative(REPO_ROOT, file)}: asserts '${m[1]}', which no pack ships as a beat`);
  }
}

// 3. Nothing depends on the roster.
for (const pack of readdirSync(CONTENT)) {
  if (pack === ROSTER) continue;
  const manifest = join(CONTENT, pack, 'pack.yaml');
  if (existsSync(manifest) && /\bmorality-commons\b/.test(readFileSync(manifest, 'utf8'))) {
    problems.push(`packages/content/${pack}/pack.yaml names ${ROSTER} — no pack may depend on the roster`);
  }
  const pkg = join(CONTENT, pack, 'package.json');
  if (existsSync(pkg) && readFileSync(pkg, 'utf8').includes(`@saxonberg/content-${ROSTER}`)) {
    problems.push(`packages/content/${pack}/package.json depends on ${ROSTER} — no pack may depend on the roster`);
  }
}

if (problems.length > 0) {
  console.error(`check-tropes: ✗ ${problems.length} problem(s):\n`);
  for (const p of problems) console.error(`  ✗ ${p}`);
  console.error("\n⭐ A trope or beat row must read as the installer reads it; an `assert` must name a shipped beat;\n  and the roster is a community's reading — nothing may require it.");
  process.exit(1);
}
console.log(`check-tropes: ✔ ${docsOf('tropes').length} tropes and ${shippedBeats.size} beats parse; every assert names a beat; nothing depends on ${ROSTER}.`);

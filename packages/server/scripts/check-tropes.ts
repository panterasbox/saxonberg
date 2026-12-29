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
 *   4. ⭐ Every law's schedule entry (`trope: { key, roster, version }`,
 *      standing plan N13) names a trope its roster ships and pins that
 *      trope's CURRENT digest — so a trope edited in the repo is adopted
 *      by the law in the same change. (In a world, an edit the floor has
 *      not adopted simply pays nothing; here the shipped pair must agree.)
 *
 *   5. ⭐ Every `situation` parses and is filed under one of the two acts it
 *      names; an ending's `trope:` is a shipped trope, filed in its
 *      situation's own folder; and every shipped trope is the ending of
 *      exactly one situation, or says it is `manners: true` — so an author
 *      finds every one of them from the story it belongs to, or is told that
 *      it is not one. ⭐ And every situation has its wiki page, in its own pack,
 *      called what it is called: the page reads the facts live (`<situation
 *      of=…>`), says where the file is, and folds nothing above level 1 —
 *      what no player can open would be a prohibition, not a spoiler.
 *   6. Every `tells:` in a shipped text names a shipped situation. (In a
 *      world, a word nothing answers to is no reference and nothing else.)
 *
 *   tsx scripts/check-tropes.ts --lint
 */
import { existsSync, readFileSync, readdirSync } from 'fs';
import { join, relative } from 'path';
import YAML from 'yaml';
import { CONTENT, kindDocumentFiles, packManifests, walkYamlFiles } from './pack-roots';
import TropeCatalogue from '../src/mud/platform/idea/catalogue/TropeCatalogue';
import BeatCatalogue from '../src/mud/platform/idea/catalogue/BeatCatalogue';
import { DETECTED_BEATS } from '../src/mud/lib/narrative/Beat';
import type { Trope } from '../src/mud/lib/narrative/Trope';
import { Situation } from '../src/mud/lib/narrative/Situation';
import { Text } from '../src/mud/lib/document/Text';

const ROSTER = 'morality-commons';

type Data = Record<string, unknown>;

/** A shipped document: its file, its pack, and where in the pack's `content/` it is. */
interface Shipped {
  file: string;
  pack: string;
  path: string;
  /** `keep-or-break/tropes/the-promise/the-word-kept`. */
  rel: string;
  data: Data;
}

export interface TropeCheck {
  problems: string[];
  tropes: number;
  situations: number;
  beats: number;
  pinned: number;
}

/** Every `trope:` schedule entry under a parsed law document, wherever it sits. */
function scheduleEntries(node: unknown, out: Data[] = []): Data[] {
  if (Array.isArray(node)) for (const n of node) scheduleEntries(n, out);
  else if (node !== null && typeof node === 'object') {
    for (const [k, v] of Object.entries(node as Data)) {
      if (k === 'trope' && v !== null && typeof v === 'object' && !Array.isArray(v)) out.push(v as Data);
      else scheduleEntries(v, out);
    }
  }
  return out;
}

export function checkTropes(content: string = CONTENT): TropeCheck {
  const problems: string[] = [];
  const say = (file: string, why: string): void => void problems.push(`${relative(content, file)}: ${why}`);
  const manifests = packManifests(content);

  /** Every document the packs ship, by the kind dir it is in — read as the installer finds them. */
  const byDir = new Map<string, Shipped[]>();
  for (const m of manifests) {
    for (const f of kindDocumentFiles(join(m.dir, 'content'), content)) {
      if (!f.file.endsWith('.yaml')) continue;
      const doc = { file: f.file, pack: m.id, path: `${m.root}/${f.rel}`, rel: f.rel, data: (YAML.parse(readFileSync(f.file, 'utf8')) ?? {}) as Data };
      byDir.set(f.dir, [...(byDir.get(f.dir) ?? []), doc]);
    }
  }
  const docsOf = (dir: string): Shipped[] => byDir.get(dir) ?? [];
  /** Each document of a dir read into its value; one that does not read is a problem and is left out. */
  const read = <T>(dir: string, parse: (d: Shipped) => T): Array<Shipped & { value: T }> =>
    docsOf(dir).flatMap((d) => {
      try {
        return [{ ...d, value: parse(d) }];
      } catch (err) {
        say(d.file, (err as Error).message);
        return [];
      }
    });

  // 1. The rows parse.
  const beats = read('beats', (d) => BeatCatalogue.prototype.parse.call(Object.create(BeatCatalogue.prototype) as BeatCatalogue, d.data, d.path));
  const shippedBeats = new Set(beats.map((b) => b.value.key));
  const tropes = read('tropes', (d): Trope => TropeCatalogue.prototype.parse.call(Object.create(TropeCatalogue.prototype) as TropeCatalogue, d.data, d.path));
  /** `<roster pack>|<key>` → the trope's digest, for rule 4. */
  const digests = new Map(tropes.map((t) => [`${t.pack}|${t.value.key}`, t.value.digest()]));
  for (const t of tropes) {
    // A step on a beat the kernel does not detect must be a beat some pack ships.
    for (const step of t.value.plot) {
      if (!Object.prototype.hasOwnProperty.call(DETECTED_BEATS, step.beat) && !shippedBeats.has(step.beat)) {
        say(t.file, `'${step.beat}' is neither a detected beat nor one any pack ships`);
      }
    }
  }

  // 2. Every `assert` names a shipped beat.
  for (const file of walkYamlFiles(content)) {
    for (const m of readFileSync(file, 'utf8').matchAll(/verb:\s*assert\b[^}\n]*?\bbeat:\s*([\w-]+)/g)) {
      if (!shippedBeats.has(m[1]!)) say(file, `asserts '${m[1]}', which no pack ships as a beat`);
    }
  }

  // 3. Nothing depends on the roster.
  for (const pack of readdirSync(content)) {
    if (pack === ROSTER) continue;
    const manifest = join(content, pack, 'pack.yaml');
    if (existsSync(manifest) && /\bmorality-commons\b/.test(readFileSync(manifest, 'utf8'))) {
      say(manifest, `names ${ROSTER} — no pack may depend on the roster`);
    }
    const pkg = join(content, pack, 'package.json');
    if (existsSync(pkg) && readFileSync(pkg, 'utf8').includes(`@saxonberg/content-${ROSTER}`)) {
      say(pkg, `depends on ${ROSTER} — no pack may depend on the roster`);
    }
  }

  // 4. Every schedule entry pins its trope's current digest.
  let pinned = 0;
  for (const l of docsOf('law')) {
    for (const entry of scheduleEntries(l.data)) {
      const key = String(entry.key ?? '');
      const roster = String(entry.roster ?? '');
      const digest = digests.get(`${roster}|${key}`);
      if (digest === undefined) {
        say(l.file, `schedules '${key}', which ${roster || 'no roster'} does not ship`);
      } else if (entry.version !== digest) {
        say(l.file, `'${key}' pins version ${String(entry.version ?? '(none)')}, but the trope reads ${digest} — adopt the edit in the law`);
      } else {
        pinned += 1;
      }
    }
  }

  // 5. Every situation parses, and every trope is one's ending or is manners.
  const situations = read('situations', (d) => new Situation(d.data, d.path));
  const endingOf = new Map<string, string[]>();
  for (const s of situations) {
    const [act, , ...leaf] = s.rel.split('/');
    if (!s.value.acts.some((a) => a.toLowerCase().replace(/\s+/g, '-') === act) || leaf.length !== 1) {
      say(s.file, `is filed at '${s.rel}': a situation is at <one of its acts>/situations/<its word>`);
    }
    for (const { trope } of s.value.endings) {
      if (trope === null) continue;
      endingOf.set(trope, [...(endingOf.get(trope) ?? []), s.rel]);
      const row = tropes.find((t) => t.value.key === trope);
      const at = `${act}/tropes/${leaf.join('/')}/${trope}`;
      if (row === undefined) say(s.file, `an ending names the trope '${trope}', which nothing ships`);
      else if (row.rel !== at) say(row.file, `is an ending of '${s.value.name}', so it is filed at ${at}.yaml`);
    }
  }
  for (const s of situations) {
    const word = s.rel.slice(s.rel.lastIndexOf('/') + 1);
    const page = join(content, relative(content, s.file).split('/')[0]!, 'content/wiki/main', `${word}.md`);
    if (!existsSync(page)) {
      say(s.file, `has no wiki page: write ${relative(content, page)}`);
      continue;
    }
    const [, front = '', body = ''] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(readFileSync(page, 'utf8')) ?? [];
    const matter = (YAML.parse(front) ?? {}) as Data;
    if (matter.title !== s.value.name) say(page, `is titled '${String(matter.title ?? '')}', and the situation is '${s.value.name}'`);
    for (const tag of [`<situation of="${word}"`, `<situation file="${word}"`]) if (!body.includes(tag)) say(page, `does not read its situation: put ${tag}…> on it`);
    if (Number(matter.spoilerLevel ?? 0) > 0) say(page, 'is folded whole: what the story is about is open to anybody');
    if (/<spoiler[^>]*\blevel="?[23]/.test(body)) say(page, 'folds something above level 1, which no player could open');
  }
  for (const t of tropes) {
    const of = endingOf.get(t.value.key) ?? [];
    if (t.value.manners && of.length > 0) say(t.file, `says it is manners, and is an ending of ${of.join(' and ')}`);
    else if (!t.value.manners && of.length === 0) say(t.file, 'is the ending of no situation: file it under one, or say `manners: true`');
    else if (of.length > 1) say(t.file, `is an ending of ${of.length} situations: ${of.join(', ')}`);
  }

  // 6. Every text tells a shipped situation.
  const words = new Set(situations.map((s) => s.rel.slice(s.rel.lastIndexOf('/') + 1)));
  for (const t of docsOf('texts')) {
    if (t.data.title === undefined) continue; // a part's own document tells nothing: its head does.
    let text: Text;
    try {
      text = new Text(t.data, t.path);
    } catch {
      continue; // @quiet `lint:texts` says why a text does not read.
    }
    for (const word of new Set(text.tellsAt().map((w) => w.situation))) {
      if (!words.has(word)) say(t.file, `tells '${word}', which is no shipped situation`);
    }
  }

  return { problems, tropes: tropes.length, situations: situations.length, beats: shippedBeats.size, pinned };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { problems, tropes, situations, beats, pinned } = checkTropes();
  if (problems.length > 0) {
    console.error(`check-tropes: ✗ ${problems.length} problem(s):\n`);
    for (const p of problems) console.error(`  ✗ ${p}`);
    console.error("\n⭐ A trope or beat row must read as the installer reads it; an `assert` must name a shipped beat;\n  the roster is a community's reading — nothing may require it; a law's schedule pins the digest of the trope it\n  adopts; every trope is one situation's ending or says it is manners; every situation has its wiki page; and a text tells a situation somebody ships.");
    process.exit(1);
  }
  console.log(
    `check-tropes: ✔ ${tropes} tropes, ${situations} situations and ${beats} beats parse; every trope is filed; every assert names a beat; ` +
      `nothing depends on ${ROSTER}; ${pinned} schedule entries pin their trope's digest.`,
  );
}

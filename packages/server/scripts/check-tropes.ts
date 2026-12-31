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
 *      standing plan N13) names, by its key, an ending its roster ships and pins that
 *      ending's CURRENT digest — so one edited in the repo is adopted
 *      by the law in the same change. (In a world, an edit the floor has
 *      not adopted simply pays nothing; here the shipped pair must agree.)
 *
 *   5. ⭐ Every trope has endings, and is filed at `<one of its acts>/tropes/
 *      <its word>`, or says it is `manners: true` and is filed under no act; an
 *      ending the game can see has a key, and no two endings anywhere have the
 *      same one, because the law and every ledger cite an ending by it. An
 *      ending no game could see needs none, and a trope with nothing but those
 *      is whole. ⭐ And every trope but manners has its wiki page, in its own
 *      pack, called what it is called: the page reads the facts live (`<trope
 *      of=…>`), says where the file is, and folds nothing above level 1 —
 *      what no player can open would be a prohibition, not a spoiler.
 *   6. Every `tells:` in a shipped text names a shipped trope. (In a
 *      world, a word nothing answers to is no reference and nothing else.)
 *
 *   tsx scripts/check-tropes.ts --lint
 */
import { existsSync, readFileSync, readdirSync } from 'fs';
import { join, relative } from 'path';
import YAML from 'yaml';
import { CONTENT, packManifests, shippedDocuments, walkYamlFiles } from './pack-roots';
import BeatCatalogue from '../src/mud/platform/idea/catalogue/BeatCatalogue';
import { DETECTED_BEATS } from '../src/mud/lib/narrative/Beat';
import { Trope } from '../src/mud/lib/narrative/Trope';
import { Text } from '../src/mud/lib/document/Text';

const ROSTER = 'morality-commons';

type Data = Record<string, unknown>;

/** A shipped document: its file, its pack, and where in the pack's `content/` it is. */
interface Shipped {
  file: string;
  pack: string;
  path: string;
  /** `keep-or-break/tropes/the-promise`. */
  rel: string;
  data: Data;
}

export interface TropeCheck {
  problems: string[];
  tropes: number;
  /** The endings the game can see, over all of them. */
  endings: number;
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

/** The word a trope answers to: its file's name. */
function wordOf(d: { rel: string }): string {
  return d.rel.slice(d.rel.lastIndexOf('/') + 1);
}

export function checkTropes(content: string = CONTENT): TropeCheck {
  const problems: string[] = [];
  const say = (file: string, why: string): void => void problems.push(`${relative(content, file)}: ${why}`);
  const manifests = packManifests(content);

  /** Every document the packs ship, by the kind dir it is in — read as the installer finds them. */
  const byDir = new Map<string, Shipped[]>();
  for (const m of manifests) {
    for (const f of shippedDocuments(m, content)) {
      if (!f.file.endsWith('.yaml')) continue;
      const doc = { file: f.file, pack: m.id, path: f.path, rel: f.rel, data: (YAML.parse(readFileSync(f.file, 'utf8')) ?? {}) as Data };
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
  const tropes = read('tropes', (d) => new Trope(d.data, d.path));
  const endings = tropes.flatMap((t) => t.value.detected().map((ending) => ({ file: t.file, pack: t.pack, ending })));
  /** `<roster pack>|<key>` → the ending's digest, for rule 4. */
  const digests = new Map(endings.map(({ pack, ending }) => [`${pack}|${ending.key}`, ending.digest()]));
  for (const { file, ending } of endings) {
    // A step on a beat the kernel does not detect must be a beat some pack ships.
    for (const step of ending.plot) {
      if (!Object.prototype.hasOwnProperty.call(DETECTED_BEATS, step.beat) && !shippedBeats.has(step.beat)) {
        say(file, `'${step.beat}' is neither a detected beat nor one any pack ships`);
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

  // 4. Every schedule entry pins its ending's current digest.
  let pinned = 0;
  for (const l of docsOf('law')) {
    for (const entry of scheduleEntries(l.data)) {
      const key = String(entry.key ?? '');
      const roster = String(entry.roster ?? '');
      const digest = digests.get(`${roster}|${key}`);
      if (digest === undefined) {
        say(l.file, `schedules '${key}', which ${roster || 'no roster'} does not ship`);
      } else if (entry.version !== digest) {
        say(l.file, `'${key}' pins version ${String(entry.version ?? '(none)')}, but the ending reads ${digest} — adopt the edit in the law`);
      } else {
        pinned += 1;
      }
    }
  }

  // 5. Every trope is filed under its act or is manners, no key is two endings', and every story has its page.
  for (const t of tropes) {
    const inAct = t.value.acts.some((a) => t.rel === `${a.toLowerCase().replace(/\s+/g, '-')}/tropes/${wordOf(t)}`);
    if (t.value.manners ? !t.rel.startsWith('tropes/') : !inAct) {
      say(t.file, `is filed at '${t.rel}': ${t.value.manners ? 'one that is manners is under no act, at tropes/<its word>' : 'a trope is at <one of its acts>/tropes/<its word>'}`);
    }
  }
  const claimed = new Map<string, string>();
  for (const { file, ending } of endings) {
    const first = claimed.get(ending.key);
    if (first !== undefined) say(file, `has an ending with the key '${ending.key}', which is ${first}'s: a key is one ending's`);
    else claimed.set(ending.key, relative(content, file));
  }
  for (const t of tropes.filter((x) => !x.value.manners)) {
    const word = wordOf(t);
    const page = join(content, relative(content, t.file).split('/')[0]!, 'content/wiki/main', `${word}.md`);
    if (!existsSync(page)) {
      say(t.file, `has no wiki page: write ${relative(content, page)}`);
      continue;
    }
    const [, front = '', body = ''] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(readFileSync(page, 'utf8')) ?? [];
    const matter = (YAML.parse(front) ?? {}) as Data;
    if (matter.title !== t.value.name) say(page, `is titled '${String(matter.title ?? '')}', and the trope is '${t.value.name}'`);
    for (const tag of [`<trope of="${word}"`, `<trope file="${word}"`]) if (!body.includes(tag)) say(page, `does not read its trope: put ${tag}…> on it`);
    if (Number(matter.spoilerLevel ?? 0) > 0) say(page, 'is folded whole: what the story is about is open to anybody');
    if (/<spoiler[^>]*\blevel="?[23]/.test(body)) say(page, 'folds something above level 1, which no player could open');
  }

  // 6. Every text tells a shipped trope.
  const words = new Set(tropes.map(wordOf));
  for (const t of docsOf('texts')) {
    if (t.data.title === undefined) continue; // a part's own document tells nothing: its head does.
    let text: Text;
    try {
      text = new Text(t.data, t.path);
    } catch {
      continue; // @quiet `lint:texts` says why a text does not read.
    }
    for (const word of new Set(text.tellsAt().map((w) => w.trope))) {
      if (!words.has(word)) say(t.file, `tells '${word}', which is no shipped trope`);
    }
  }

  return { problems, tropes: tropes.length, endings: endings.length, beats: shippedBeats.size, pinned };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { problems, tropes, endings, beats, pinned } = checkTropes();
  if (problems.length > 0) {
    console.error(`check-tropes: ✗ ${problems.length} problem(s):\n`);
    for (const p of problems) console.error(`  ✗ ${p}`);
    console.error("\n⭐ A trope or beat row must read as the installer reads it; an `assert` must name a shipped beat;\n  the roster is a community's reading — nothing may require it; a law's schedule pins the digest of the trope it\n  adopts, by the key of the ending; a key is one ending's; every trope is filed under one of its acts and has its\n  wiki page, or says it is manners; and a text tells a trope somebody ships.");
    process.exit(1);
  }
  console.log(
    `check-tropes: ✔ ${tropes} tropes, ${endings} endings the game can see and ${beats} beats parse; every trope is filed; every assert names a beat; ` +
      `nothing depends on ${ROSTER}; ${pinned} schedule entries pin their ending's digest.`,
  );
}

/**
 * check-clock-fields — ⭐ every game-time stamp on a THING says whether it
 * shifts when the thing comes back from out of the story (cast-in-winter D7).
 *
 * Out of the story is out of time: when a thing returns from nowhere,
 * `ContainmentApi.move` shifts each field its class declares `clock: 's'`
 * by the time it spent away. That rule is only one rule if every stamp
 * says so — so a persistent field whose NAME reads as an instant
 * (`…Stamp`, `…AtS`, `…At`, `…Since`, `…CheckedS`, `…ToS`, `…DueS`) must
 * declare `clock: 's'`, or `clock: false` with the reason in a trailing
 * comment when it is NOT a game-time instant at all (a real-time stamp, a
 * record's history, a field that only ends in `At`).
 *
 * ⭐ A place's clock is `'s'` like any other (review, 2026-11-29): a place
 * never leaves the story, so its shift never fires — true by construction,
 * not declared per field. (`false` used to carry "a place keeps running" as
 * a second meaning, and marked a plant pot's soil wrongly with it.)
 *
 * Records (a class that extends `Document`, `StoredDocument`,
 * `PersistedRecord` or anything named `…Record` / `…Event`) are not
 * things in nowhere and are not asked. Census, then ratchet: the ceiling
 * is 0.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative } from 'path';
import { fileURLToPath } from 'url';
import { packSources } from './pack-roots';

const here = dirname(fileURLToPath(import.meta.url));
const MUD = join(here, '..', 'src', 'mud');
const CEILING = 0;
const NAME = /(Stamp|StampS|AtS|At|Since|SinceS|CheckedS|ToS|DueS)$/;
const RECORD_BASE = /extends\s+(Document|StoredDocument|PersistedRecord|\w+Record|\w+Event)\b/;

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === '__tests__' || name === 'node_modules') continue;
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (name.endsWith('.ts')) out.push(p);
  }
}

const files: string[] = [];
walk(join(MUD, 'lib'), files);
walk(join(MUD, 'platform'), files);
for (const pack of packSources()) walk(pack.srcDir, files);

const missing: string[] = [];
let declared = 0;
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const re = /static fieldMeta\s*:\s*FieldMeta\s*=\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    // The class this fieldMeta belongs to: the nearest declaration before it.
    const before = src.slice(0, m.index);
    const cls = before.lastIndexOf('class ');
    const head = cls >= 0 ? before.slice(cls, before.indexOf('{', cls) + 1 || undefined) : '';
    if (RECORD_BASE.test(head)) continue;
    let depth = 1;
    let j = m.index + m[0].length;
    while (depth > 0 && j < src.length) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}') depth--;
      j++;
    }
    const body = src.slice(m.index + m[0].length, j - 1);
    const entry = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*:\s*\{([^{}]*)\}/gm;
    let e: RegExpExecArray | null;
    while ((e = entry.exec(body)) !== null) {
      const [, field, opts] = e;
      if (!/persistent:\s*true/.test(opts!) || !NAME.test(field!)) continue;
      if (/clock:\s*('s'|"s"|false)/.test(opts!)) declared++;
      else missing.push(`${relative(join(here, '..', '..'), file)} · ${field}`);
    }
  }
}

const n = missing.length;
console.log(`check-clock-fields: stamps that do not say whether they shift ${n} / ceiling ${CEILING} (${declared} declared)`);
if (n > CEILING) {
  for (const line of missing) console.log(`  ✗ ${line}`);
  console.log("  Declare `clock: 's'` (a thing's clock: shifts when it comes back from nowhere) or `clock: false` with the reason.");
  process.exit(1);
}
console.log('check-clock-fields: ✔');

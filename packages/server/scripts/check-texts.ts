/**
 * check-texts — ⭐ **every shipped text reads whole, and its numbers never
 * move.**
 *
 * A text is a head and, for a large one, a document per written part; the
 * installer checks each document by itself (`TextCatalogue.parse`), so what
 * only holds BETWEEN documents is found here, through the game's own classes
 * (`lib/document/Text.ts`):
 *
 *   1. every `text` document parses, and lays out into pages;
 *   2. every part a head calls written has its words — inline, or a document at
 *      `<head>/<the part's ids>` — and no part document lies under a head that
 *      does not name it (a reader would never reach it);
 *   3. a `language:` is a shipped language; what a head `presents:` is shipped,
 *      and reads through the head's own mapping;
 *   4. a translation lines up: it has exactly its original's parts, and a part
 *      written in both has as many lines in one as in the other — so *the same
 *      place in the other language* always exists;
 *   5. ⭐ a number, once shipped, never moves: against the previous commit's
 *      tree (`origin/master`, when it is there), no part's id has gone and no
 *      written part has lost a line — a withdrawn line stays as `~`. A text
 *      withdrawn whole is not judged.
 *
 * Usage: tsx scripts/check-texts.ts
 */

import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join, relative } from 'path';
import YAML from 'yaml';
import { CONTENT, kindDocumentFiles, packManifests, shippedDirOf } from './pack-roots';
import { PartWords, Text, type TextLine, type TextPart } from '../src/mud/lib/document/Text';

type Data = Record<string, unknown>;

/** What a text's numbers were: each part's place, with its line count when it is written. */
type Numbers = Map<string, number | null>;

/** A document as it stood before, by its file; null when it was not there. */
export type Before = (file: string) => Data | null;

const REPO = join(CONTENT, '..', '..');

/** The document as `origin/master` has it; `null` for every file when that ref is not here. */
function onMaster(): Before {
  const git = (...args: string[]): string =>
    execFileSync('git', args, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
  let there: Set<string>;
  try {
    there = new Set(git('ls-tree', '-r', '--name-only', 'origin/master', 'packages/content').split('\n'));
  } catch {
    console.warn(`check-texts: origin/master is not here, so no number was compared with the last one shipped`);
    return () => null;
  }
  return (file) => {
    const path = relative(REPO, file).split('\\').join('/');
    return there.has(path) ? (YAML.parse(git('show', `origin/master:${path}`)) as Data) : null;
  };
}

export function checkTexts(content: string = CONTENT, before: Before = () => null): string[] {
  const findings: string[] = [];
  const shipped = new Map<string, { kind: string; file: string; data: Data }>();
  const dirs = new Map([[shippedDirOf('text', content), 'text'], [shippedDirOf('language', content), 'language']]);
  for (const m of packManifests(content)) {
    for (const f of kindDocumentFiles(join(m.dir, 'content'), content)) {
      if (!f.file.endsWith('.yaml')) continue;
      shipped.set(`${m.root}/${f.rel}`, { kind: dirs.get(f.dir) ?? f.dir, file: f.file, data: (YAML.parse(readFileSync(f.file, 'utf8')) ?? {}) as Data });
    }
  }
  const say = (path: string, why: string): void => {
    findings.push(`${relative(content, shipped.get(path)!.file)}: ${why}`);
  };

  // 1. Each document by itself.
  const heads = new Map<string, Text>();
  const words = new Map<string, PartWords>();
  for (const [path, doc] of shipped) {
    if (doc.kind !== 'text') continue;
    try {
      if (doc.data.title === undefined && doc.data.lines !== undefined) words.set(path, new PartWords(doc.data, path));
      else heads.set(path, new Text(doc.data, path));
    } catch (err) {
      say(path, (err as Error).message);
    }
  }

  // 2, 3. A head with its parts, its language and what it presents.
  const claimed = new Set<string>();
  const whole = new Map<string, Text>();
  for (const [path, head] of heads) {
    if (head.language !== null && shipped.get(head.language)?.kind !== 'language') say(path, `language '${head.language}' is no shipped language`);
    let text = head;
    if (head.presents !== null) {
      const source = shipped.get(head.presents.path);
      if (source === undefined) {
        say(path, `presents '${head.presents.path}', which nothing ships`);
        continue;
      }
      try {
        text = head.presenting(source.data);
      } catch (err) {
        say(path, (err as Error).message);
        continue;
      }
    }
    for (const part of text.ownDocuments()) {
      claimed.add(part.path);
      if (!words.has(part.path)) say(path, `part '${part.at}' has no words: neither lines: here nor a document at ${part.path}`);
    }
    whole.set(path, text);
    const laid = text.layoutOver(new Map(text.ownDocuments().map((p) => [p.at, words.get(p.path)?.lines ?? []])));
    if (laid.total < 1) say(path, 'has no pages');
  }
  for (const path of words.keys()) if (!claimed.has(path)) say(path, 'no text names this part');

  const linesIn = (text: Text, part: TextPart): readonly TextLine[] => part.lines ?? words.get(`${text.path}/${part.at}`)?.lines ?? [];
  const numbersOf = (text: Text): Numbers =>
    new Map(text.leaves().map((p) => [p.through === null ? p.at : `${p.at}-${p.through}`, p.state === 'written' ? linesIn(text, p).length : null]));

  // 4. A translation lines up with its original.
  for (const [path, text] of whole) {
    if (text.translates === null) continue;
    const original = whole.get(text.translates);
    if (original === undefined) {
      say(path, `translates '${text.translates}', which is no shipped text`);
      continue;
    }
    const [theirs, ours] = [numbersOf(original), numbersOf(text)];
    for (const at of theirs.keys()) if (!ours.has(at)) say(path, `lacks part '${at}' of ${text.translates}`);
    for (const [at, count] of ours) {
      if (!theirs.has(at)) say(path, `has a part '${at}' that ${text.translates} does not`);
      else if (count !== null && theirs.get(at) !== null && theirs.get(at) !== count) {
        say(path, `${at === '' ? 'it' : `part '${at}'`} has ${count} lines, and its original ${theirs.get(at)}`);
      }
    }
  }

  // 5. A number, once shipped, never moves.
  const covers = (text: Text, at: string): boolean => {
    if (text.partAt(at) !== null) return true;
    const cut = at.lastIndexOf('/');
    const n = Number(at.slice(cut + 1));
    const siblings = text.partAt(cut === -1 ? '' : at.slice(0, cut))?.parts ?? [];
    return siblings.some((p) => p.through !== null && n >= Number(p.id) && n <= p.through);
  };
  for (const [path, text] of whole) {
    const was = before(shipped.get(path)!.file);
    if (was === null || was.title === undefined || was.presents !== undefined || text.presents !== null) continue;
    let old: Text;
    try {
      old = new Text(was, path);
    } catch {
      continue; // @quiet it did not parse then either: there were no numbers to keep.
    }
    for (const part of old.leaves()) {
      for (let n = Number(part.id); part.through !== null && n <= part.through; n++) {
        const at = `${part.at.slice(0, part.at.length - part.id.length)}${n}`;
        if (!covers(text, at)) say(path, `part '${at}' was shipped and is gone — a number never moves`);
      }
      if (part.through !== null) continue;
      if (!covers(text, part.at)) say(path, `part '${part.at}' was shipped and is gone — a number never moves`);
      else if (part.lines !== null) shrank(path, part.at, part.lines.length, text.partAt(part.at));
    }
  }
  for (const [path, now] of words) {
    const was = before(shipped.get(path)!.file);
    const count = Array.isArray(was?.lines) ? was.lines.length : 0;
    if (now.lines.length < count) say(path, `had ${count} lines and has ${now.lines.length} — a withdrawn line stays as ~`);
  }
  return findings;

  function shrank(path: string, at: string, count: number, now: TextPart | null): void {
    const text = whole.get(path)!;
    if (now === null || now.state !== 'written') return;
    const left = linesIn(text, now).length;
    if (left < count) say(path, `${at === '' ? 'it' : `part '${at}'`} had ${count} lines and has ${left} — a withdrawn line stays as ~`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const findings = checkTexts(CONTENT, onMaster());
  if (findings.length > 0) {
    console.error(`✖ lint:texts — ${findings.length} finding(s):`);
    for (const f of findings) console.error(`  ${f}`);
    process.exit(1);
  }
  console.log('✔ lint:texts — every shipped text reads whole, and no number has moved.');
}

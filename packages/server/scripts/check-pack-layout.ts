/**
 * lint:pack-layout — ⭐ **a pack's file says where the game finds it, and one
 * rule reads it** (`PackLayout`).
 *
 * Four arms:
 *
 *   1. **Every file reads.** Every file of every pack is a row, a document of a
 *      declared kind, or code, at the address its path says. One in no tree, or
 *      whose name says no kind, fails with `PackLayout`'s own sentence — what
 *      the installer would say when it stopped.
 *   2. **The count.** `elsewhere/` holds what a pack still puts on ground that
 *      is not its own. `elsewhere-baseline.txt` has one line a pack
 *      (`<pack> <n>`): a number may fall and never rise, and a pack with no
 *      line may have none. A test-only pack is not read: it stands rows
 *      wherever a test needs them.
 *   3. **Nobody else spells the folders.** A reader that joins `content` to a
 *      pack's directory does not crash when the layout moves: it keys every row
 *      wrong, or reads nothing, and passes. So no script, tool or server module
 *      names a pack's folder as a piece of a path, but {@link SPELLERS}. Ask
 *      `pack-roots.ts` (a script, a test), `PackApi.shippedDocuments` (the
 *      game), or `scripts/pack-files.ts` (a tool that is not TypeScript).
 *      Tests are counted, with a ceiling.
 *
 *   4. **A stated ground is one pack's, or a register's.** `grounds:` in a
 *      manifest names other ground the pack stands on. A register (the
 *      wiki, the addresses) is one its keeper's manifest opens to every pack
 *      (`registers:`).
 *      Any other ground is stated by one pack, and lies on no other pack's —
 *      unless that pack depends on this one: a host may found ground its
 *      dependents stand on (`/compact`). So `grounds:` is never a second
 *      `elsewhere/`: a good on a neighbor's ground goes to the neighbor.
 *
 * What counts as spelling one (arm 3): a folder's name as an argument of
 * `join`/`resolve`, or as a whole step of a path in a string, a template or a
 * regular expression. What does not: the packs' own directory
 * (`packages/content`); the whole path of one file that is there (a name, not
 * a rule — a list that names it goes stale loudly); an address (`/platform/…`);
 * an import; and prose.
 *
 *   pnpm lint:pack-layout
 *   tsx scripts/check-pack-layout.ts --report   # every site, tests included
 */

import { execFileSync } from "child_process";
import { existsSync, readFileSync } from "fs";
import { join, resolve } from "path";
import { pathToFileURL } from "url";
import ts from "typescript";
import { PackTrees } from "../src/mud/lib/pack/PackLayout";
import {
  CONTENT,
  packFiles,
  packManifests,
  ratchet,
  type PackFile,
  type PackManifestSummary,
} from "./pack-roots";

const GATE = "lint:pack-layout";
const REPO = resolve(CONTENT, "..", "..");
const BASELINE = "elsewhere-baseline.txt";

/** The files that may name a pack's folders: the rule and its test, its reader, and the ones that cannot import it. */
const SPELLERS: readonly string[] = [
  "packages/server/src/mud/lib/pack/PackLayout.ts",
  "packages/server/src/mud/lib/pack/__tests__/PackLayout.test.ts",
  "packages/server/scripts/pack-roots.ts",
  "packages/server/src/services/loader/transform.js",
  "packages/server/src/services/loader/import-rule.js",
  "tools/source-fingerprint",
  "tools/pack-folders/",
];

/** Modules where one of the words is not a pack's folder, each with what it is. */
const OTHERWISE_USED: ReadonlyMap<string, string> = new Map([
  ["packages/server/src/mud/lib/security/SecurityPolicies.ts", "`/platform/idea/source/*`, a role folder of the kernel's singletons"],
  ["packages/server/scripts/check-template-scans.ts", "what it looks for in another file's text"],
]);

/** Sites in tests that spell a pack's folder. It may fall, never rise. */
export const TEST_SITES_CEILING = 156;

/** A pack's folders, and the one its code was in. */
const FOLDERS: ReadonlySet<string> = new Set([...Object.values(PackTrees), "src"]);

// ─── arm 2: the count ──────────────────────────────────────────────────

/** Two files at one address in one tree, in one pack or in two: the store keeps one document, and one row, at a path. */
export function sharedAddresses(contentDir: string = CONTENT): string[] {
  const by = new Map<string, PackFile>();
  const out: string[] = [];
  for (const f of packFiles(contentDir)) {
    if (f.tree === "source") continue;
    const key = `${f.tree} ${f.address}`;
    const first = by.get(key);
    if (first) out.push(`${first.pack}'s ${first.rel} and ${f.pack}'s ${f.rel} are both ${f.address}.`);
    else by.set(key, f);
  }
  return out;
}

/** `<pack> <n>` lines; `#` starts a comment. */
export function parseCounts(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*/, "").trim();
    if (line === "") continue;
    const m = /^([a-z][\w-]*) (\d+)$/.exec(line);
    if (!m) throw new Error(`${BASELINE}: '${line}' is not '<pack> <n>'`);
    if (out.has(m[1]!)) throw new Error(`${BASELINE}: '${m[1]}' has two lines`);
    out.set(m[1]!, Number(m[2]));
  }
  return out;
}

/** How many files each pack of the game keeps in `elsewhere/`; only packs with some. */
export function elsewhereCounts(contentDir: string = CONTENT): Map<string, number> {
  const testOnly = new Set(packManifests(contentDir).filter((m) => m.testOnly).map((m) => m.id));
  const out = new Map<string, number>();
  for (const f of packFiles(contentDir)) {
    if (f.offGround && !testOnly.has(f.pack)) out.set(f.pack, (out.get(f.pack) ?? 0) + 1);
  }
  return out;
}

/** What the counts say against their lines. */
export function judgeCounts(found: ReadonlyMap<string, number>, lines: ReadonlyMap<string, number>): string[] {
  const out: string[] = [];
  for (const [pack, n] of [...found].sort(([a], [b]) => a.localeCompare(b))) {
    const m = lines.get(pack);
    if (m === undefined) out.push(`${pack} has an elsewhere/ folder and no line. A new pack may not have one.`);
    else if (n !== m) {
      out.push(
        `${pack} has ${n} files in elsewhere/, and its line says ${m}. The count may only fall.` +
          (n < m ? ` It fell: write '${pack} ${n}' in ${BASELINE}.` : ""),
      );
    }
  }
  for (const pack of lines.keys()) {
    if (!found.has(pack)) out.push(`${pack} has nothing in elsewhere/ now. Take its line out of ${BASELINE}.`);
  }
  return out;
}

// ─── arm 4: the grounds a manifest names ───────────────────────────────

const over = (a: string, b: string): boolean => a === b || b.startsWith(`${a}/`);

/** What is wrong with the grounds the manifests name. */
export function judgeGrounds(packs: readonly Pick<PackManifestSummary, "id" | "root" | "grounds" | "registers" | "depends" | "testOnly">[]): string[] {
  const registers = packs.flatMap((p) => p.registers);
  const isRegister = (at: string): boolean => registers.some((r) => over(r, at));
  const out: string[] = [];
  for (const p of packs) {
    if (p.testOnly) continue;
    for (const [folder, at] of Object.entries(p.grounds)) {
      if (isRegister(at)) continue;
      for (const q of packs) {
        if (q === p || q.testOnly || q.depends.includes(p.id)) continue;
        const theirs = [q.root, ...Object.values(q.grounds).filter((g) => !isRegister(g))].find((g) => over(g, at) || over(at, g));
        if (theirs) out.push(`${p.id} names ${at} as its ground (grounds: ${folder}), and ${theirs} is ${q.id}'s.`);
      }
    }
    for (const r of p.registers) {
      if (![p.root, ...Object.values(p.grounds)].some((g) => over(g, r))) out.push(`${p.id} opens ${r} as a register, and it is not on its ground.`);
    }
  }
  return out;
}

// ─── arm 3: who spells the folders ─────────────────────────────────────

export interface FolderSite {
  file: string;
  line: number;
  text: string;
}

/** The identifiers and words that say the step before is another package's, so `src` after it is not a pack's. */
const OTHER_PACKAGE = /server|client|wire|types|rodney|mcp|repo|here|^\.{1,2}$/i;

/**
 * Does this piece of a path name a pack's folder? `before` is the step to its
 * left, when it is an argument of `join`.
 */
function namesFolder(text: string, before: string | null, isFile: (path: string) => boolean): boolean {
  if (/[\s<>]/.test(text) || text.startsWith("@") || /^[a-z]+:\/\//.test(text)) return false; // prose, a package, a link
  if (isFile(text.replace(/#.*$/, ""))) return false;
  const steps = text.split("/");
  // `/platform/idea/source/x` is an address; `/content/` is a piece of a file's path.
  if (steps.length > 1 && steps[0] === "" && !isFolder(steps[1]!) && !steps.includes("packages") && steps[1] !== "*") return false;
  let prev = before;
  for (const [i, step] of steps.entries()) {
    const was = prev;
    if (step !== "") prev = step;
    if (!isFolder(step)) continue;
    // One bare word is a path's only as an argument of `join`.
    if (steps.length === 1 && before === null) continue;
    if (step === "content" && (was === "packages" || was === "..")) continue; // the packs' own directory
    // `elsewhere` is a word a row may be named; the folder has one of the two trees under it.
    if (step === PackTrees.elsewhere && before === null && !steps.slice(i + 1).some((s) => s === PackTrees.content || s === PackTrees.documents)) continue;
    if (step === "src" && (was === null ? i <= 1 : OTHER_PACKAGE.test(was))) continue;
    return true;
  }
  return false;
}

/** Is this step a pack's folder — or `(?:platform|src)`, two steps a regular expression says at once? */
const isFolder = (step: string): boolean => step.split("|").some((s) => FOLDERS.has(s));

/** A regular expression's source as the path it matches: escapes out, each group or class one unknown step. */
const pathOfRegExp = (source: string): string =>
  source
    .replace(/^\/|\/[a-z]*$/g, "")
    .replace(/\\\//g, "/")
    .replace(/\[(?:\\.|[^\]])*\][*+?]?/g, "*")
    .replace(/[\^$()?:+]/g, "")
    .replace(/\\/g, "");

/** Every site in one TypeScript or JavaScript module. */
export function sitesInModule(file: string, text: string, isFile: (path: string) => boolean = () => false): FolderSite[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
  const out: FolderSite[] = [];
  const found = (node: ts.Node, said: string): void => {
    out.push({ file, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, text: said });
  };
  const textOf = (n: ts.Node): string | null => {
    if (ts.isStringLiteralLike(n)) return n.text;
    if (ts.isTemplateExpression(n)) return n.head.text + n.templateSpans.map((s) => "*" + s.literal.text).join("");
    return null;
  };
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isImportTypeNode(n)) return;
    if (ts.isCallExpression(n)) {
      if (n.expression.kind === ts.SyntaxKind.ImportKeyword) return;
      const name = ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : n.expression.getText(sf);
      // `['a', 'b'].join('/')` is no path of arguments.
      if ((name === "join" || name === "resolve") && n.arguments.length > 1) {
        let before = "";
        for (const arg of n.arguments) {
          const said = textOf(arg);
          if (said === null) visit(arg);
          else if (namesFolder(said, before, () => false)) found(arg, n.getText(sf).replace(/\s+/g, " "));
          before = said === null ? arg.getText(sf) : said.split("/").pop()!;
        }
        visit(n.expression);
        return;
      }
    }
    const said = ts.isRegularExpressionLiteral(n) ? pathOfRegExp(n.text) : textOf(n);
    if (said !== null && namesFolder(said, null, isFile)) found(n, n.getText(sf));
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Every site in a script of another language: its quoted strings, comments aside. */
export function sitesInScript(file: string, text: string, isFile: (path: string) => boolean = () => false): FolderSite[] {
  return text.split("\n").flatMap((raw, i) => {
    const line = raw.replace(/(^|\s)#.*$/, "");
    return [...line.matchAll(/"([^"\n]*)"|'([^'\n]*)'/g)]
      .map((m) => pathOfRegExp((m[1] ?? m[2])!).replace(/\$\{?\w+\}?|\{\w+\}/g, "*"))
      .filter((said) => namesFolder(said, null, isFile))
      .map((said) => ({ file, line: i + 1, text: said }));
  });
}

const TEST_FILE = /(^|\/)__(tests|fixtures)__\/|\.test\.ts$/;

/** Every site in the tree: the code's, and the tests'. */
export function folderSites(repo: string = REPO): { code: FolderSite[]; tests: FolderSite[]; read: number } {
  const listed = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "packages/server/scripts", "packages/server/src", "packages/content", "tools"],
    { cwd: repo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  ).split("\0");
  const isFile = (path: string): boolean =>
    path.includes("/") && !path.startsWith(".") && /\.\w+$/.test(path) &&
    (existsSync(join(repo, "packages", "content", path)) || (path.startsWith("packages/content/") && existsSync(join(repo, path))));
  const code: FolderSite[] = [];
  const tests: FolderSite[] = [];
  let read = 0;
  for (const file of new Set(listed)) {
    if (OTHERWISE_USED.has(file)) continue;
    const test = TEST_FILE.test(file);
    const typed = /\.(ts|tsx|js|mjs|cjs)$/.test(file);
    // A pack's own code is read by the loader and may import nothing that walks it; its tests are counted.
    if (file === "" || (file.startsWith("packages/content/") && !(test && typed))) continue;
    if (!typed && !file.startsWith("tools/")) continue;
    if (/\.(txt|md|json|yaml|tsv)$/.test(file) || SPELLERS.some((s) => file === s || (s.endsWith("/") && file.startsWith(s)))) continue;
    if (!existsSync(join(repo, file))) continue; // deleted in the working tree
    read++;
    const text = readFileSync(join(repo, file), "utf8");
    (test ? tests : code).push(...(typed ? sitesInModule : sitesInScript)(file, text, isFile));
  }
  return { code, tests, read };
}

function main(): void {
  const files = packFiles(); // arm 1: a file that does not read throws, naming itself
  const counts = elsewhereCounts();
  const lines = parseCounts(readFileSync(join(import.meta.dirname, BASELINE), "utf8"));
  const sites = folderSites();
  const say = (s: FolderSite): string => `${s.file}:${s.line}  ${s.text}`;
  if (process.argv.includes("--report")) {
    for (const s of [...sites.code, ...sites.tests]) console.log(say(s));
    console.log(`${sites.code.length} in code, ${sites.tests.length} in tests`);
    return;
  }
  if (sites.read === 0) throw new Error(`${GATE}: no module was read — nothing was checked`);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  console.log(`${GATE}: ${files.length} pack file(s), every one in its tree; ${total} in elsewhere/ across ${counts.size} pack(s).`);
  let ok = true;
  const wrong = [...sharedAddresses(), ...judgeCounts(counts, lines), ...judgeGrounds(packManifests())];
  if (wrong.length > 0) {
    for (const w of wrong) console.error(`  ✗ ${w}`);
    ok = false;
  }
  const advice =
    "Ask for the file by its address (`rowFile`, `documentFile`, `sourceFile`) or for what the packs ship " +
    "(`packFiles`, `shippedDocuments`): scripts/pack-roots.ts.";
  if (sites.code.length > 0) {
    console.error(`\n${GATE}: ✗ ${sites.code.length} place(s) spell a pack's folder:\n`);
    for (const s of sites.code) console.error(`  ✗ ${say(s)}`);
    console.error(`\n${advice}`);
    ok = false;
  } else console.log(`${GATE}: nobody but PackLayout and its reader spells a pack's folder (${sites.read} module(s) read) ✔`);
  ok = ratchet(GATE, "sites in tests that spell a pack's folder", sites.tests.length, TEST_SITES_CEILING, sites.tests.map(say), advice) && ok;
  if (!ok) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();

/**
 * check-host-escapes — ⭐ **game code reaches the host only through the
 * Api tier** (owner ruling 17, cms W1b).
 *
 * The import guard (`src/services/loader/import-rule.js`) stops game code
 * IMPORTING a capability. Three host reaches are not imports, so neither
 * the guard nor `lint:imports` sees them:
 *
 *  - `process` — the environment, the exit, `process.binding`,
 *    `process.getBuiltinModule` (a built-in with no import at all);
 *  - `globalThis` — whatever the host hung on the global;
 *  - `.constructor.constructor` — from any function to the host realm's
 *    `Function`, and from there to anything.
 *
 * This counts each in **game code outside the Api tier**: the kernel's
 * `src/mud/` (less `mud/api/**` and `mud/platform/idea/api/**`, the tier
 * that may read the host, and less tests) and every capability pack's
 * `src/` (less tests). A legitimate use moves to the Api tier, or carries
 * a marker with its reason on its line or the line above —
 *
 *     // host-escape: <reason>
 *
 * — so a use that remains is a deliberate escape, and reads as one.
 *
 * Census, then ratchet (docs/lint-family.md): the count of unmarked uses
 * may fall and may never rise. The census at the gate's arrival was 4,
 * all `process.env` reads of deploy-time seat seeds; each carries its
 * marker, so the ceiling is 0.
 *
 * Syntax, not text: identifiers are read from the AST, so a comment or a
 * string saying "process" is not a use, and neither is a property or a
 * method of that name (`x.process`, `{ process: … }`).
 *
 *   tsx scripts/check-host-escapes.ts            # CI gate
 *   tsx scripts/check-host-escapes.ts --report   # the roster, marked uses included
 */

import { relative, join } from "path";
import ts from "typescript";
import { MUD, mudSourceFiles, parseTs, ratchet } from "./pack-roots";
import { tierOf } from "../src/services/loader/import-rule";

const REPO_ROOT = join(MUD, "../../../..");

/** Unmarked host escapes in game code — census 4 at cms W1b, all four marked: 0. */
export const HOST_ESCAPES_CEILING = 0;

/** The identifiers that reach the host. */
const HOST_NAMES = new Set(["process", "globalThis"]);

/** The marker that makes a use deliberate. */
const MARKER = /\/\/\s*host-escape:\s*\S/;

export interface HostEscape {
  /** `<repo-relative file>:<line>  <what>` */
  row: string;
  marked: boolean;
}

/** Is this identifier a reference to the global of that name (not a member, a key or a declaration)? */
function isGlobalReference(id: ts.Identifier): boolean {
  const p = id.parent;
  if (ts.isPropertyAccessExpression(p) && p.name === id) return false;
  if ((ts.isPropertyAssignment(p) || ts.isPropertyDeclaration(p) || ts.isMethodDeclaration(p)) && p.name === id) return false;
  if ((ts.isPropertySignature(p) || ts.isMethodSignature(p) || ts.isGetAccessor(p) || ts.isSetAccessor(p)) && p.name === id) return false;
  if ((ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isFunctionDeclaration(p) || ts.isClassDeclaration(p)) && p.name === id) return false;
  if (ts.isImportSpecifier(p) || ts.isExportSpecifier(p) || ts.isQualifiedName(p)) return false;
  return true;
}

/** Every host escape in one source text (exported for the gate's own test). */
export function escapesIn(file: string, text: string): Array<{ line: number; what: string; marked: boolean }> {
  const sf = parseTs(file, text);
  const lines = text.split("\n");
  const out: Array<{ line: number; what: string; marked: boolean }> = [];
  const note = (node: ts.Node, what: string): void => {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line;
    const marked = MARKER.test(lines[line] ?? "") || MARKER.test(lines[line - 1] ?? "");
    out.push({ line: line + 1, what, marked });
  };
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && HOST_NAMES.has(node.text) && isGlobalReference(node)) note(node, node.text);
    if (
      ts.isPropertyAccessExpression(node) &&
      node.name.text === "constructor" &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "constructor"
    ) {
      note(node, ".constructor.constructor");
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

function census(): HostEscape[] {
  const rows: HostEscape[] = [];
  for (const { file, owner } of mudSourceFiles()) {
    if (file.includes("__tests__")) continue;
    if (owner === "kernel") {
      const tier = tierOf(relative(MUD, file).split("\\").join("/"));
      if (tier !== "mudlib") continue;
    }
    const sf = parseTs(file);
    for (const e of escapesIn(file, sf.getFullText())) {
      rows.push({ row: `${relative(REPO_ROOT, file)}:${e.line}  ${e.what}`, marked: e.marked });
    }
  }
  return rows;
}

function main(): void {
  const report = process.argv.includes("--report");
  const rows = census();
  const unmarked = rows.filter((r) => !r.marked);
  if (report) {
    console.log(`${unmarked.length} unmarked host escape(s), ${rows.length - unmarked.length} marked`);
    for (const r of rows) console.log(`  ${r.marked ? "marked  " : "UNMARKED"} ${r.row}`);
    return;
  }
  const ok = ratchet(
    "lint:host-escapes",
    "unmarked host escapes (process, globalThis, .constructor.constructor) in game code",
    unmarked.length,
    HOST_ESCAPES_CEILING,
    unmarked.map((r) => r.row),
    "Move the use to the Api tier (mud/api/**, mud/platform/idea/api/**), or — if it is a deliberate, " +
      "reviewed reach of the host — say why with `// host-escape: <reason>` on its line or the line above.",
  );
  if (!ok) process.exit(1);
}

if (process.argv[1] && /check-host-escapes\.ts$/.test(process.argv[1])) {
  main();
}

/**
 * ⭐ `lint:kernel-content` (G5, sweep-2 W4) — **the kernel's substrate does
 * not name content.**
 *
 * ## The defect
 *
 * `lib/` is substrate: it holds what every pack composes on, and a pack
 * adds a trade, a material or a place with rows and no kernel file
 * changed. A string literal in `lib/` that IS a piece of content — a
 * material tag some row states (`'wax'`, `'light-sensitive'`), a trade
 * pack's name, a path under `/trade/`, `/world/`, `/goods/`, `/nature/` or `/stuff/` — is the
 * kernel knowing one pack's content by name, so a second pack that wants
 * the same behavior needs a kernel edit. The capability belongs on the
 * material (a mixin named for the physics), the row, or a protocol the
 * pack answers.
 *
 * ## What it counts (the TypeScript AST)
 *
 * Every string literal (and the head of a template literal) in the
 * kernel's `src/mud/lib/**`, tests excluded, whose text is:
 *
 *   - a tag some shipped material row states (`data.tags` of any row whose
 *     path has `/idea/material/`), in a TAG READ (`hasTag('wax')`,
 *     `findByTag(…)`, `tags.includes(…)`) — the vocabulary is READ from the
 *     rows at lint time, so a tag a pack adds tomorrow is counted the day it
 *     lands; the same word in any other position (`'water'` the channel) is
 *     not the material's tag;
 *   - a `trade-*` pack's id;
 *   - a path under `/trade/`, `/world/`, `/goods/`, `/nature/` or `/stuff/` (a literal starting so).
 *
 * A tag held in a file's own const is read by its name (`const LIMING_TAG =
 * 'liming'` … `includes(LIMING_TAG)`), and is counted where it is read
 * (sweep-2 review). ⚠ What it cannot see: a tag in a const LIST, or in a const
 * another file declares.
 *
 * Import specifiers are module paths, not content, and are skipped.
 *
 * ⭐ Census, then ratchet (docs/lint-family.md): per FILE, in
 * `kernel-content-baseline.txt`. A line may fall, never rise; a rise is its
 * own commit quoting the owner (G10).
 *
 * Usage:
 *   tsx scripts/check-kernel-content.ts            # the gate
 *   tsx scripts/check-kernel-content.ts --report   # every site
 *   tsx scripts/check-kernel-content.ts --census   # `file count` lines
 */

import { existsSync, readFileSync } from "fs";
import { dirname, join, relative } from "path";
import { fileURLToPath } from "url";
import ts from "typescript";
import { CONTENT, MUD, packSrcFiles, templateRows, packManifests } from "./pack-roots";
import { judge, parseBaseline } from "./check-logic-state";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..", "..");
export const BASELINE_FILE = join(HERE, "kernel-content-baseline.txt");

/** One literal the gate found. */
export interface ContentSite {
  file: string;
  line: number;
  what: string;
}

/** What the content names: material tags and trade pack names. */
export interface ContentVocabulary {
  tags: ReadonlySet<string>;
  trades: ReadonlySet<string>;
}

/** A row's address. Nature's documents (its aromas and sensations) are what the kernel's own senses name, and are not counted. */
const CONTENT_PATH = /^\/(?:trade|world|stuff|goods|nature\/(?:agent|idea|thing))\//;

/** The vocabulary, read from the shipped rows and pack directories. */
export function readVocabulary(contentDir: string = CONTENT): ContentVocabulary {
  const tags = new Set<string>();
  for (const row of templateRows(undefined, contentDir).values()) {
    if (!row.path.includes("/idea/material/")) continue;
    const data = row.raw["data"];
    const rowTags = data && typeof data === "object" ? (data as Record<string, unknown>)["tags"] : undefined;
    if (Array.isArray(rowTags)) for (const t of rowTags) if (typeof t === "string" && t) tags.add(t);
  }
  const trades = new Set(packManifests(contentDir).map((m) => m.id).filter((id) => id.startsWith("trade-")));
  return { tags, trades };
}

/**
 * Is this literal in a TAG READ — an argument of a call whose name says tag
 * (`hasTag`, `findByTag`, `hasAnyTag`), an element of an array handed to
 * one, or the argument of `.includes`/`.has` on something named for tags?
 * A tag word anywhere else (`'water'` the sense channel, `'active'` a
 * state) is not the material's tag, so it is not counted.
 */
function inTagRead(node: ts.Node): boolean {
  let n: ts.Node = node;
  if (ts.isArrayLiteralExpression(n.parent)) n = n.parent;
  // `new Set(['silk'])` is the list it holds.
  if (ts.isNewExpression(n.parent) && /^(Set|Map)$/.test(n.parent.expression.getText())) n = n.parent;
  // `getTags().some((t) => t === 'silk')` and `case 'silk':` over a tag read. (`medium.tag === 'water'` is the
  // medium a body stands in, one word of a closed pair, and no material's tag list.)
  const p = n.parent;
  if (p && ts.isBinaryExpression(p) && /^[!=]==?$/.test(p.operatorToken.getText())) {
    const other = p.left === n ? p.right : p.left;
    if (/\btags\b|Tags\(/.test(other.getText())) return true;
    for (let q: ts.Node | undefined = p; q && !ts.isStatement(q); q = q.parent) {
      if (ts.isCallExpression(q) && ts.isPropertyAccessExpression(q.expression) && /\btags\b|Tags\(/.test(q.expression.expression.getText())) return true;
    }
  }
  if (p && ts.isCaseClause(p)) return /[tT]ags?\b/.test(p.parent.parent.expression.getText());
  const call = n.parent;
  if (!call || !ts.isCallExpression(call) || !call.arguments.some((a) => a === n)) return false;
  const callee = call.expression;
  const name = ts.isPropertyAccessExpression(callee) ? callee.name.text : ts.isIdentifier(callee) ? callee.text : "";
  if (/tag/i.test(name)) return true;
  if ((name === "includes" || name === "has") && ts.isPropertyAccessExpression(callee)) {
    return /tag/i.test(callee.expression.getText());
  }
  return false;
}

/** Every content literal in one file's source. */
export function scanFile(file: string, text: string, vocab: ContentVocabulary): ContentSite[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
  const out: ContentSite[] = [];
  const check = (node: ts.Node, value: string): void => {
    let what: string | null = null;
    if (CONTENT_PATH.test(value)) what = `'${value}' — a content path`;
    else if (vocab.trades.has(value)) what = `'${value}' — a trade pack's name`;
    else if (vocab.tags.has(value) && inTagRead(node)) what = `'${value}' — a material tag a row states`;
    if (what === null) return;
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    out.push({ file, line: line + 1, what });
  };
  const consts = new Map<string, string>();
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue;
    for (const d of st.declarationList.declarations) {
      if (ts.isIdentifier(d.name) && d.initializer && ts.isStringLiteralLike(d.initializer)) consts.set(d.name.text, d.initializer.text);
    }
  }
  /** A string put together from pieces, as far as its pieces are known. */
  const pieced = (e: ts.Expression): string | null => {
    if (ts.isParenthesizedExpression(e)) return pieced(e.expression);
    if (ts.isStringLiteralLike(e)) return e.text;
    if (ts.isIdentifier(e)) return consts.get(e.text) ?? null;
    if (ts.isTemplateExpression(e)) {
      let text = e.head.text;
      for (const span of e.templateSpans) {
        const part = pieced(span.expression);
        if (part === null) return text;
        text += part + span.literal.text;
      }
      return text;
    }
    if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const left = pieced(e.left);
      return left === null ? null : left + (pieced(e.right) ?? "");
    }
    return null;
  };
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isImportTypeNode(n)) return;
    if (ts.isExternalModuleReference(n)) return;
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) return;
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) check(n, n.text);
    else if (ts.isIdentifier(n)) {
      // A tag's const is counted at the read; a path's is counted where it is held.
      const held = consts.get(n.text);
      if (held !== undefined && vocab.tags.has(held)) check(n, held);
    }
    else if (ts.isTemplateExpression(n)) {
      // A path held in a const is counted there, once.
      const lead = n.head.text === "" ? n.templateSpans[0]!.expression : null;
      const held = lead !== null && ts.isIdentifier(lead) ? consts.get(lead.text) : undefined;
      if (held === undefined || !CONTENT_PATH.test(held)) check(n, pieced(n) ?? n.head.text);
    }
    else if (ts.isBinaryExpression(n) && !(ts.isBinaryExpression(n.parent) && n.parent.left === n)) {
      // `'/tr' + 'ade/mining'` — counted once, and only when no piece says it alone.
      const whole = pieced(n);
      const first = ((): string | null => {
        let q: ts.Expression = n;
        while (ts.isBinaryExpression(q)) q = q.left;
        return ts.isStringLiteralLike(q) ? q.text : null;
      })();
      if (whole !== null && CONTENT_PATH.test(whole) && !(first !== null && CONTENT_PATH.test(first))) check(n, whole);
    }
    // A `declare module '…'` name is a module path.
    if (ts.isModuleDeclaration(n)) {
      if (n.body) visit(n.body);
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Every site in the kernel's `lib/`, files repo-relative. */
export function scanAll(vocab: ContentVocabulary = readVocabulary()): ContentSite[] {
  const out: ContentSite[] = [];
  for (const full of packSrcFiles(join(MUD, "lib"))) {
    if (full.endsWith(".test.ts")) continue;
    out.push(...scanFile(relative(REPO, full).split("\\").join("/"), readFileSync(full, "utf8"), vocab));
  }
  return out;
}

function main(): void {
  const vocab = readVocabulary();
  const sites = scanAll(vocab);
  if (process.argv.includes("--report")) for (const s of sites) console.log(`  ${s.file}:${s.line}\t${s.what}`);
  if (process.argv.includes("--census")) {
    const counts = new Map<string, number>();
    for (const s of sites) counts.set(s.file, (counts.get(s.file) ?? 0) + 1);
    for (const [f, n] of [...counts].sort()) console.log(`${f} ${n}`);
    return;
  }
  const baseline = existsSync(BASELINE_FILE) ? parseBaseline(readFileSync(BASELINE_FILE, "utf8")) : new Map();
  const { over, fallen } = judge(sites, baseline);
  console.log(
    `check-kernel-content: ${sites.length} content literal(s) on ${new Set(sites.map((s) => s.file)).size} kernel lib file(s) ` +
      `(vocabulary: ${vocab.tags.size} material tags, ${vocab.trades.size} trades).`,
  );
  let failed = false;
  if (over.length > 0) {
    failed = true;
    console.error(
      `\ncheck-kernel-content: the kernel's substrate named more content. A second pack wanting the same ` +
        `behavior would need a kernel edit: put the capability on the material (a mixin named for the physics), ` +
        `the row, or a protocol the pack answers — never a tag, a trade or a content path in lib/:`,
    );
    for (const o of over) {
      console.error(`  ✗ ${o.file}: ${o.count} (allowed ${o.allowed})`);
      for (const s of sites.filter((x) => x.file === o.file)) console.error(`      :${s.line} ${s.what}`);
    }
  }
  if (fallen.length > 0) {
    failed = true;
    console.error(`\ncheck-kernel-content: literals fell — lower these lines in kernel-content-baseline.txt (the baseline only falls):`);
    for (const f of fallen) console.error(`  − ${f.file} ${f.allowed} → ${f.count}`);
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1]?.includes("check-kernel-content")) main();

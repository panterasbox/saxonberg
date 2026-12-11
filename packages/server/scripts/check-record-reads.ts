/**
 * check-record-reads — ⭐ **a pack does not read the private records
 * around the gate** (privacy-holes D10).
 *
 * The money, standing and history reads are gated in their logic
 * singletons: a person reads their own, an organization's people read its
 * books, the world's machinery reads as the system. A record class's own
 * `find` statics, and `PersistApi`, sit underneath that gate and answer
 * anyone. Kernel code is held by review and by `PersistApi`'s class policy
 * (eval is refused); a pack's code is held here.
 *
 * Counted, across every pack's `src/` (tests excluded):
 *   - every value use of `PersistApi` (an identifier outside an import or
 *     a type position);
 *   - every `X.find…` property access where `X` is imported from one of
 *     the private record modules listed below.
 *
 * ⭐ The list is this gate's own knowledge (a linter carries its own
 * knowledge — no kernel declaration whose only reader is a gate). Each
 * module is the `ownerModule` of its collection's schema doc
 * (`src/schema/<collection>.yaml`); confirmed 2026-12-05.
 *
 * Census, then ratchet: the ceiling may fall and may only rise with a
 * reviewed site.
 *
 *   tsx scripts/check-record-reads.ts --lint     # CI gate
 *   tsx scripts/check-record-reads.ts --report   # the roster
 */

import { join, relative } from "path";
import ts from "typescript";
import { CONTENT, packSources, packSrcFiles, parseTs, ratchet } from "./pack-roots";

const REPO_ROOT = join(CONTENT, "../..");

/**
 * The private record modules (mud-rooted, no extension) and the collection
 * each owns — the ledger and balances, contracts, the standing logs and
 * stakes, chronicles, transcripts, ballots and votes, stored documents.
 */
const PRIVATE_RECORD_MODULES: ReadonlyMap<string, string> = new Map([
  ["/lib/banking/LedgerEntry", "bank_ledger"],
  ["/lib/banking/AccountBalance", "bank_accounts"],
  ["/lib/employment/ContractRecord", "contracts"],
  ["/lib/employment/ContractEvent", "contract_events"],
  ["/lib/standing/RenownEvent", "renown_events"],
  ["/lib/standing/ParticipationEvent", "participation_events"],
  ["/lib/standing/ProducerEvent", "producer_events"],
  ["/lib/standing/StandingLine", "standing_ledger"],
  ["/lib/standing/AuthoringEvent", "authoring_events"],
  ["/lib/standing/Position", "positions"],
  ["/lib/chronicle/ChronicleEntry", "chronicles"],
  ["/lib/advancement/TranscriptEntry", "transcripts"],
  ["/lib/vote/Ballot", "ballots"],
  ["/lib/vote/Vote", "votes"],
  ["/lib/document/StoredDocument", "documents"],
]);

/** Pack direct record reads — opened at 1 (privacy-holes W4): `trade-medicine BankReading` reads chronicle rows. */
export const RECORD_READS_CEILING = 1;

/** The mud-rooted module an import specifier names, when it names one. */
function mudModuleOf(specifier: string): string | null {
  const m = /^@saxonberg\/server\/mud(\/.+?)(?:\.js|\.ts)?$/.exec(specifier);
  return m?.[1] ?? null;
}

/** Is this identifier in a type position or an import/export binding? */
function isNonValueUse(node: ts.Identifier): boolean {
  let p: ts.Node = node.parent;
  while (ts.isQualifiedName(p) || ts.isPropertyAccessExpression(p)) {
    if (ts.isQualifiedName(p)) return true;
    p = p.parent;
  }
  return (
    ts.isImportSpecifier(node.parent) ||
    ts.isImportClause(node.parent) ||
    ts.isNamespaceImport(node.parent) ||
    ts.isExportSpecifier(node.parent) ||
    ts.isTypeReferenceNode(node.parent) ||
    ts.isTypeQueryNode(node.parent) ||
    ts.isExpressionWithTypeArguments(node.parent) && !ts.isHeritageClause(node.parent.parent)
  );
}

function census(): string[] {
  const rows: string[] = [];
  for (const pack of packSources()) {
    for (const file of packSrcFiles(pack.srcDir)) {
      const sf = parseTs(file);
      // Local names bound to a private record class, and to PersistApi.
      const records = new Set<string>();
      const persist = new Set<string>();
      for (const st of sf.statements) {
        if (!ts.isImportDeclaration(st) || st.importClause?.isTypeOnly) continue;
        const spec = (st.moduleSpecifier as ts.StringLiteral).text;
        const mod = mudModuleOf(spec);
        if (!mod) continue;
        const clause = st.importClause;
        if (!clause) continue;
        if (PRIVATE_RECORD_MODULES.has(mod)) {
          if (clause.name) records.add(clause.name.text);
          const nb = clause.namedBindings;
          if (nb && ts.isNamedImports(nb)) {
            for (const el of nb.elements) if (!el.isTypeOnly) records.add(el.name.text);
          }
        }
        if (mod === "/api/persist") {
          const nb = clause.namedBindings;
          if (nb && ts.isNamedImports(nb)) {
            for (const el of nb.elements) {
              if (!el.isTypeOnly && (el.propertyName ?? el.name).text === "PersistApi") persist.add(el.name.text);
            }
          }
        }
      }
      if (records.size === 0 && persist.size === 0) continue;
      const at = (node: ts.Node): string =>
        `${relative(REPO_ROOT, file)}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`;
      const visit = (node: ts.Node): void => {
        if (
          ts.isPropertyAccessExpression(node) &&
          ts.isIdentifier(node.expression) &&
          records.has(node.expression.text) &&
          node.name.text.startsWith("find")
        ) {
          rows.push(`${at(node)} ${node.expression.text}.${node.name.text}`);
        } else if (ts.isIdentifier(node) && persist.has(node.text) && !isNonValueUse(node)) {
          rows.push(`${at(node)} PersistApi`);
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
  }
  return rows;
}

function main(): void {
  const mode = process.argv.find((a) => a.startsWith("--")) ?? "--lint";
  const rows = census();
  if (mode === "--report") {
    console.log(`${rows.length} pack record read(s)`);
    for (const r of rows) console.log(`  ${r}`);
    return;
  }
  const ok = ratchet(
    "lint:record-reads",
    "pack reads of private records (PersistApi, record find statics)",
    rows.length,
    RECORD_READS_CEILING,
    rows,
    "A pack reads money, standing, history, ballots and documents through their Apis, whose " +
      "logic singletons check the reader. Read through the Api; a rise needs a reviewed site.",
  );
  if (!ok) process.exit(1);
}

if (process.argv[1] && /check-record-reads\.ts$/.test(process.argv[1])) {
  main();
}

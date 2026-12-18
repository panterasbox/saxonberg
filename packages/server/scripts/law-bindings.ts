/**
 * law-bindings — the static read of code bound to law (standing plan
 * D24–D26), shared by `gen-laws.ts`, `check-laws.ts` (`lint:laws`) and
 * `gen-authorship.ts`'s bindings pass.
 *
 * A binding is a method decorated `@law(LawClause.X, {coverage?, credits?})`
 * (`src/mud/lib/governance/LawBinding.ts`), found with the TypeScript
 * compiler API — never by loading code. Its key is the one the running
 * gate notes: `<clause>#<member>` (the class's name is the build's to
 * rename, so a clause's bindings are told apart by member name — distinct,
 * which `lint:laws` checks). Its **span** is the member's
 * lines, decorators included, which blame credits and the digest covers:
 * an edit anywhere in the member changes its `bindingDigest`, so the
 * clause's test must run again (`pnpm gen:laws`) before the binding
 * verifies.
 *
 * ⚠ The scripts read the binding's options here; the running game never
 * does (no outcome may depend on a description).
 */

import { createHash } from "crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { join, relative, resolve } from "path";
import ts from "typescript";
import { CONTENT, MUD, mudSourceFiles, parseTs } from "./pack-roots";

/** The repository's top level (scripts/ → server → packages → repo). */
export const REPO = resolve(MUD, "..", "..", "..", "..");
/** The server package. */
export const SERVER = resolve(MUD, "..", "..");
/** Where the clause ids live. */
export const LAW_BINDING_FILE = join(MUD, "lib", "governance", "LawBinding.ts");
/** The committed record of what each binding's clause test last passed at. */
export const VERIFICATION_FILE = join(SERVER, "src", "schema", "law-verification.json");

/** One binding, as the source declares it. */
export interface LawBindingSite {
  /** The key the gate notes: `<clause>#<member>`. */
  binding: string;
  /** The clause's citation (`money-act/2.1`). */
  clause: string;
  /** The `LawClause` member named (`MoneyConserved`). */
  clauseName: string;
  /** Repo-relative module path. */
  module: string;
  /** `<Class>.<member>`. */
  member: string;
  /** The member's lines (1-based, inclusive), decorators included. */
  start: number;
  end: number;
  /** sha256 of the member's source text. */
  digest: string;
  coverage: number | null;
  credits: "code" | "data" | null;
}

/** One verified binding, as `law-verification.json` keeps it. */
export interface LawVerification {
  clause: string;
  binding: string;
  module: string;
  member: string;
  /** The clause test that ran it: `<test file> › <name>`. */
  test: string;
  /** The test's file, repo-relative. */
  testFile: string;
  bindingDigest: string;
  testDigest: string;
}

export interface LawVerificationFile {
  bindings: LawVerification[];
}

export function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/** `LawClause`'s members, read from its source: name → citation. */
export function lawClauses(text: string = readFileSync(LAW_BINDING_FILE, "utf8")): Map<string, string> {
  const out = new Map<string, string>();
  const sf = parseTs(LAW_BINDING_FILE, text);
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === "LawClause" && node.initializer) {
      let init: ts.Expression = node.initializer;
      while (ts.isAsExpression(init) || ts.isParenthesizedExpression(init)) init = init.expression;
      if (ts.isObjectLiteralExpression(init)) {
        for (const p of init.properties) {
          if (ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && ts.isStringLiteralLike(p.initializer)) {
            out.set(p.name.text, p.initializer.text);
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** The class a member sits in: a declaration's or a named class expression's name. */
function className(member: ts.Node): string | null {
  const cls = member.parent;
  if (cls && (ts.isClassDeclaration(cls) || ts.isClassExpression(cls)) && cls.name) return cls.name.text;
  return null;
}

function numberOption(obj: ts.ObjectLiteralExpression | null, key: string): number | null {
  const p = obj?.properties.find((x) => ts.isPropertyAssignment(x) && ts.isIdentifier(x.name) && x.name.text === key);
  return p && ts.isPropertyAssignment(p) && ts.isNumericLiteral(p.initializer) ? Number(p.initializer.text) : null;
}

function stringOption(obj: ts.ObjectLiteralExpression | null, key: string): string | null {
  const p = obj?.properties.find((x) => ts.isPropertyAssignment(x) && ts.isIdentifier(x.name) && x.name.text === key);
  return p && ts.isPropertyAssignment(p) && ts.isStringLiteralLike(p.initializer) ? p.initializer.text : null;
}

/**
 * The bindings one module declares (`module` named relative to `repo`). `problems` collects a decorator the
 * read cannot resolve (a clause not named through `LawClause`, a member
 * outside a named class) — `lint:laws` fails on any.
 */
export function bindingsIn(
  file: string,
  text: string,
  clauses: ReadonlyMap<string, string>,
  problems: string[] = [],
  repo: string = REPO,
): LawBindingSite[] {
  if (!text.includes("@law(")) return [];
  const sf = parseTs(file, text);
  const module = relative(repo, file);
  const out: LawBindingSite[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isMethodDeclaration(node) && ts.canHaveDecorators(node)) {
      for (const dec of ts.getDecorators(node) ?? []) {
        const call = dec.expression;
        if (!ts.isCallExpression(call) || !ts.isIdentifier(call.expression) || call.expression.text !== "law") continue;
        const where = `${module}:${sf.getLineAndCharacterOfPosition(dec.getStart(sf)).line + 1}`;
        const arg = call.arguments[0];
        const clauseName =
          arg && ts.isPropertyAccessExpression(arg) && ts.isIdentifier(arg.expression) && arg.expression.text === "LawClause"
            ? arg.name.text
            : null;
        const clause = clauseName ? clauses.get(clauseName) ?? null : null;
        const cls = className(node);
        const name = node.name && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) ? node.name.text : null;
        if (!clauseName || !clause) {
          problems.push(`${where}: @law must name its clause as LawClause.<id> (a member of LawBinding.ts's LawClause)`);
          continue;
        }
        if (!cls || !name) {
          problems.push(`${where}: @law binds a method of a named class`);
          continue;
        }
        const opts = call.arguments[1] && ts.isObjectLiteralExpression(call.arguments[1]) ? call.arguments[1] : null;
        const credits = stringOption(opts, "credits");
        const start = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        const end = sf.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
        out.push({
          binding: `${clause}#${name}`,
          clause,
          clauseName,
          module,
          member: `${cls}.${name}`,
          start,
          end,
          digest: sha256(node.getText(sf)),
          coverage: numberOption(opts, "coverage"),
          credits: credits === "code" || credits === "data" ? credits : null,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** ⭐ Every binding in the kernel's mudlib and every capability pack's `src/`, by binding key. */
export function allBindings(problems: string[] = []): LawBindingSite[] {
  const clauses = lawClauses();
  const out: LawBindingSite[] = [];
  for (const { file } of mudSourceFiles(CONTENT, MUD)) out.push(...bindingsIn(file, readFileSync(file, "utf8"), clauses, problems));
  return out.sort((a, b) => a.binding.localeCompare(b.binding));
}

/** Every clause test (`*.law.test.ts`) under the server's `src/` and the packs' `src/`. */
export function lawTestFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (entry === "node_modules") continue;
      if (statSync(full).isDirectory()) walk(full);
      else if (entry.endsWith(".law.test.ts")) out.push(full);
    }
  };
  walk(join(SERVER, "src"));
  if (existsSync(CONTENT)) for (const pack of readdirSync(CONTENT)) walk(join(CONTENT, pack, "src"));
  return out.sort();
}

/** The committed verification record, or an empty one. */
export function readVerification(file: string = VERIFICATION_FILE): LawVerificationFile {
  if (!existsSync(file)) return { bindings: [] };
  const parsed = JSON.parse(readFileSync(file, "utf8")) as Partial<LawVerificationFile>;
  return { bindings: Array.isArray(parsed.bindings) ? parsed.bindings : [] };
}

/**
 * ⭐ Whether a binding is verified NOW: its record exists and neither its
 * code nor its test has changed since the test last passed over it.
 */
export function isVerified(site: LawBindingSite, record: LawVerification | undefined, testText: string | null): boolean {
  return !!record && record.bindingDigest === site.digest && testText !== null && record.testDigest === sha256(testText);
}

/**
 * The provisions shipped law declares, as citations (`<leaf>/<id>`): every
 * `law` document under a pack's `content/law/` (the Compact's root), each
 * article's provisions.
 */
export function shippedProvisions(parse: (text: string) => unknown): Set<string> {
  const out = new Set<string>();
  const walk = (dir: string): void => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry.endsWith(".yaml")) {
        const leaf = entry.slice(0, -".yaml".length);
        const doc = parse(readFileSync(full, "utf8")) as { articles?: Array<{ provisions?: Array<{ id?: unknown }> }> } | null;
        for (const article of doc?.articles ?? []) {
          for (const p of article?.provisions ?? []) if (p && p.id !== undefined) out.add(`${leaf}/${String(p.id)}`);
        }
      }
    }
  };
  if (existsSync(CONTENT)) for (const pack of readdirSync(CONTENT)) walk(join(CONTENT, pack, "content", "law"));
  return out;
}

/**
 * ⭐ `lint:payload-folds` (G9, sweep-2 W4) — **a field declared onto the
 * bulk payload says how it blends.** COUNT ONLY until sweep-4.
 *
 * ## The defect
 *
 * `BulkPayload` carries only what each subsystem declares onto it
 * (`declare module '…/Bulkable' { interface BulkPayload { … } }` —
 * bulk.md). When a pour mixes two parcels, every field has to fold by a
 * rule of its own (toxins per liter, an age statement as the MINIMUM,
 * freshness by mass over the holder's temperature). A field nobody taught
 * the pour simply rides along from whichever side the code happened to
 * copy, and the blend silently lies. Today each rule is hand-written into
 * the pour (`BulkableLogic.blendPayloads` and `transfer`); sweep-4 builds
 * the hook that makes a field register its blend rule where it is
 * declared, and this gate will then fail a field without one.
 *
 * ## What it counts (the TypeScript AST)
 *
 * Every property of every `interface BulkPayload` declaration — the
 * kernel's own and every module augmentation, in the kernel and in every
 * capability pack's `source/` — that the pour's blend never reaches. The
 * pour's blend is the bodies of `blendPayloads` and `transfer` in
 * `platform/idea/api/BulkableLogic.ts`; a field has an arm there when its
 * NAME appears (`base.maturedDays = …`) or a class its declaring module
 * exports does (`new Moisture(to).stampState(…)` folds `water` and
 * `waterStamp`, the subsystem folding its own fields).
 *
 * ⚠ Prints and exits 0 (owner rule via the plan, G9): the count is the
 * census sweep-4 burns down. The test asserts the classifier, never the
 * number.
 *
 * Usage:
 *   tsx scripts/check-payload-folds.ts            # the count
 *   tsx scripts/check-payload-folds.ts --report   # every unfolded field
 */

import { readFileSync } from "fs";
import { dirname, join, relative } from "path";
import { fileURLToPath } from "url";
import ts from "typescript";
import { MUD, packSources, packSrcFiles } from "./pack-roots";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..", "..");
export const POUR_FILE = join(MUD, "platform", "idea", "api", "BulkableLogic.ts");
/** The methods of the pour that fold a payload. */
export const POUR_METHODS: readonly string[] = ["blendPayloads", "transfer"];

/** One field declared onto the payload. */
export interface PayloadField {
  file: string;
  line: number;
  name: string;
  /** The classes the declaring module exports — the subsystem that owns the field. */
  owners: string[];
}

/** Every field an `interface BulkPayload` in this source declares. */
export function payloadFieldsIn(file: string, text: string): PayloadField[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
  const out: PayloadField[] = [];
  const owners: string[] = [];
  for (const st of sf.statements) {
    if (
      ts.isClassDeclaration(st) &&
      st.name &&
      (ts.getModifiers(st) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      owners.push(st.name.text);
    }
  }
  const visit = (n: ts.Node): void => {
    if (ts.isInterfaceDeclaration(n) && n.name.text === "BulkPayload") {
      for (const m of n.members) {
        if (!ts.isPropertySignature(m) || !m.name) continue;
        const { line } = sf.getLineAndCharacterOfPosition(m.getStart(sf));
        out.push({ file, line: line + 1, name: m.name.getText(sf).replace(/^['"]|['"]$/g, ""), owners });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Every name the pour's folding methods mention (identifiers and property names). */
export function pourArms(text: string, methods: readonly string[] = POUR_METHODS): Set<string> {
  const sf = ts.createSourceFile("pour.ts", text, ts.ScriptTarget.ES2022, true);
  const arms = new Set<string>();
  const collect = (n: ts.Node): void => {
    if (ts.isIdentifier(n)) arms.add(n.text);
    else if (ts.isStringLiteral(n)) arms.add(n.text);
    ts.forEachChild(n, collect);
  };
  const visit = (n: ts.Node): void => {
    if (
      (ts.isMethodDeclaration(n) || ts.isFunctionDeclaration(n)) &&
      n.name &&
      methods.includes(n.name.getText(sf)) &&
      n.body
    ) {
      collect(n.body);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return arms;
}

/**
 * The fields with no arm in the pour: neither the field's name nor a class
 * its declaring module exports (the subsystem folding its own fields —
 * `new Contamination(to).stampLoads(…)`) appears there.
 */
export function unfolded(fields: readonly PayloadField[], arms: ReadonlySet<string>): PayloadField[] {
  return fields.filter((f) => !arms.has(f.name) && !f.owners.some((o) => arms.has(o)));
}

/** Every payload field in the kernel and the packs, files repo-relative. */
export function allPayloadFields(): PayloadField[] {
  const files = packSrcFiles(MUD).filter((f) => !f.endsWith(".test.ts"));
  for (const pack of packSources()) files.push(...packSrcFiles(pack.srcDir).filter((f) => !f.endsWith(".test.ts")));
  const out: PayloadField[] = [];
  for (const full of files) {
    const text = readFileSync(full, "utf8");
    if (!text.includes("BulkPayload")) continue;
    out.push(...payloadFieldsIn(relative(REPO, full).split("\\").join("/"), text));
  }
  return out;
}

function main(): void {
  const fields = allPayloadFields();
  const arms = pourArms(readFileSync(POUR_FILE, "utf8"));
  // It refuses no field yet (G9), but a count of nothing is not a count.
  if (fields.length === 0 || arms.size === 0) {
    console.error(`check-payload-folds: read ${fields.length} payload field(s) and ${arms.size} name(s) in the pour (${POUR_METHODS.join(", ")}) — nothing was checked`);
    process.exit(1);
  }
  const missing = unfolded(fields, arms);
  if (process.argv.includes("--report")) for (const f of missing) console.log(`  ${f.file}:${f.line}\t${f.name}`);
  console.log(
    `check-payload-folds: ${missing.length} of ${fields.length} BulkPayload field(s) have no arm in the pour's blend ` +
      `(${POUR_METHODS.join(", ")}). Count only until sweep-4 builds the blend hook.`,
  );
  process.exit(0);
}

if (process.argv[1]?.includes("check-payload-folds")) main();

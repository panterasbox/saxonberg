/**
 * ⭐ `lint:soak-drives` — **a soak drive a requirements doc asks for is a FILE**
 * (#284).
 *
 * ## The defect
 *
 * The capital faucet MR (!822) named its soak drive `capital-month`, the file
 * was never written, and both `/finalize` and `/merge` check 8 passed on the
 * name alone. The skills now say to `ls` it; this makes it mechanical.
 *
 * ## What it counts
 *
 * Every `docs/requirements/<feature>-requirements.md` with a `### Soak drive`
 * section that has span steps — a section that is empty, or opens `None`, has
 * none. Such a doc is satisfied by any ONE of:
 *
 *   - a soak drive file it names in backticks (`x.soak.dirty.wire.test.ts`)
 *     that exists — every one it names must;
 *   - naming none, a file `<feature>.soak*.wire.test.ts` (or
 *     `<feature>-<x>.soak*…`) in `packages/wire/tests/` or a pack's `wire/`;
 *   - a line in the section opening `Waiver:` that says why there is none.
 *
 * ⚠ What it cannot read is the MR description, where the build names the drive
 * for the soak lane; `/merge` check 8 still reads that, and `ls`es the file.
 *
 * ⭐ Census, then ratchet (docs/lint-family.md): today's count is the ceiling.
 */

import { existsSync, readdirSync, readFileSync } from "fs";
import { basename, join, resolve } from "path";
import { pathToFileURL } from "url";
import { CONTENT, ratchet } from "./pack-roots";

/** The ratchet. Lower it when the census falls; never raise it. */
export const MISSING_SOAK_DRIVES_CEILING = 1;

const REPO = resolve(CONTENT, "..", "..");
const REQUIREMENTS = join(REPO, "docs", "requirements");
const WIRE_TESTS = join(REPO, "packages", "wire", "tests");

const DRIVE_FILE = /[\w.-]+\.soak[\w.]*\.wire\.test\.ts/g;

export interface SoakDriveFinding {
  doc: string;
  why: string;
}

/** The `### Soak drive` section's body, or null when the doc has none. */
export function soakSection(markdown: string): string | null {
  const lines = markdown.split("\n");
  const at = lines.findIndex((l) => /^###\s+Soak drive\s*$/.test(l));
  if (at < 0) return null;
  const body: string[] = [];
  for (const l of lines.slice(at + 1)) {
    if (/^#{1,3}\s/.test(l)) break;
    body.push(l);
  }
  return body.join("\n").trim();
}

/** One doc's verdict against the shipped soak files (basenames). */
export function judgeDoc(docName: string, markdown: string, soakFiles: ReadonlySet<string>): SoakDriveFinding | null {
  const body = soakSection(markdown);
  if (body === null || body === "" || /^none\b/i.test(body)) return null;
  if (/^\s*waiver:\s*\S/im.test(body)) return null;
  const named = [...new Set(body.match(DRIVE_FILE) ?? [])];
  if (named.length > 0) {
    const missing = named.filter((f) => !soakFiles.has(f));
    return missing.length ? { doc: docName, why: `names ${missing.join(", ")}, which does not exist` } : null;
  }
  const feature = basename(docName).replace(/-requirements\.md$/, "");
  const mine = [...soakFiles].some((f) => f.startsWith(`${feature}.soak`) || (f.startsWith(`${feature}-`) && /\.soak/.test(f)));
  return mine
    ? null
    : { doc: docName, why: `has span steps and no \`${feature}.soak*.wire.test.ts\` (name the file, write it, or add a \`Waiver:\` line)` };
}

/** Every shipped soak drive's basename: the wire suite's and every pack's `wire/`. */
export function soakFileNames(): Set<string> {
  const out = new Set<string>();
  const add = (dir: string): void => {
    if (!existsSync(dir)) return;
    for (const f of readdirSync(dir)) if (/\.soak[\w.]*\.wire\.test\.ts$/.test(f)) out.add(f);
  };
  add(WIRE_TESTS);
  if (existsSync(CONTENT)) for (const pack of readdirSync(CONTENT)) add(join(CONTENT, pack, "wire"));
  return out;
}

/** The live census over `docs/requirements/`. */
export function collectLiveFindings(): SoakDriveFinding[] {
  if (!existsSync(REQUIREMENTS)) return [];
  const files = soakFileNames();
  const out: SoakDriveFinding[] = [];
  for (const f of readdirSync(REQUIREMENTS).sort()) {
    if (!f.endsWith("-requirements.md")) continue;
    const finding = judgeDoc(f, readFileSync(join(REQUIREMENTS, f), "utf8"), files);
    if (finding) out.push(finding);
  }
  return out;
}

function main(): void {
  const all = collectLiveFindings();
  const ok = ratchet(
    "check-soak-drives",
    "requirements docs whose soak drive is not a file",
    all.length,
    MISSING_SOAK_DRIVES_CEILING,
    all.map((f) => `docs/requirements/${f.doc} ${f.why}`),
    "A soak drive is a file the soak lane runs, never a name (!822's `capital-month`). Write\n" +
      "packages/wire/tests/<feature>.soak[.dirty].wire.test.ts, name it in the section, or say\n" +
      "why there is none on a `Waiver:` line.",
  );
  if (!ok) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}

/**
 * check-told-marks — is anything still remembering, on its own record, who
 * has been told about it?
 *
 * ## Why
 *
 * Hiring, the court, the floor and the work contract each kept a mark on
 * their own record (*told the applicant*, *told the jury*) and a door the
 * sign-in asked, one after another: four stores for one question, each with
 * its own way to lose a line or say it twice. The inbox build filed what
 * happens when it happens (`SocialApi.notice`, `SocialApi.message`) and reads
 * what waits off the thing itself (`waitingOn`), and deleted all four.
 *
 * ⭐ A producer says what happened. Whether somebody has read it is the
 * entry's to know, never the hire's or the case's.
 *
 * ## The rule
 *
 * The retired names appear nowhere in the server's or a pack's source or
 * rows: the ceiling is 0. `Citizen.owedNotices` stays, and is asked in one
 * place: it is what is IN FORCE on an account, said at every sign-in while it
 * lasts, and marks nothing.
 *
 * ## Usage
 *
 *   pnpm lint:told-marks         # CI gate
 */

import { readFileSync, readdirSync, statSync, existsSync } from "fs";
import { join, dirname, relative } from "path";
import { fileURLToPath } from "url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, "..", "..", "..");
const ROOTS = [join(REPO_ROOT, "packages", "server", "src"), join(REPO_ROOT, "packages", "content")];

/** The marks and the doors, by the names they had. */
const RETIRED = /\b(?:toldApplicant|toldAuthority|toldFiled|toldOutcome|toldModerator|toldJury|lapsesOwed)\b|\bowed\w*Notices\(/g;

/** What is in force: the read, and the sign-in that asks it. */
const IN_FORCE = new Set([
  "packages/server/src/mud/lib/governance/Citizen.ts",
  "packages/server/src/mud/platform/idea/api/SocialLogic.ts",
]);

function* filesUnder(dir: string): Generator<string> {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name === "__tests__") continue;
    const at = join(dir, name);
    if (statSync(at).isDirectory()) yield* filesUnder(at);
    else if (/\.(ts|ya?ml)$/.test(name)) yield at;
  }
}

const found: string[] = [];
let scanned = 0;
for (const root of ROOTS) {
  for (const file of filesUnder(root)) {
    scanned++;
    const path = relative(REPO_ROOT, file);
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        for (const hit of line.match(RETIRED) ?? []) {
          if (hit === "owedNotices(" && IN_FORCE.has(path)) continue;
          found.push(`${path}:${i + 1}  ${hit}`);
        }
      });
  }
}

if (scanned < 1000) {
  console.error(`check-told-marks: only ${scanned} files scanned; the roots have moved.`);
  process.exit(1);
}
if (found.length > 0) {
  console.error(`check-told-marks: ${found.length} told-once mark(s), above the ceiling of 0:\n`);
  for (const f of found) console.error(`  ✗ ${f}`);
  console.error("\nFile what happened when it happens (SocialApi.notice or message), or answer `waitingOn` from the record itself.");
  process.exit(1);
}
console.log(`check-told-marks: no told-once mark (${scanned} files scanned) ✔`);

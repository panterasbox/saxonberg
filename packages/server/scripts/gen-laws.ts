/**
 * gen-laws — which bindings of law are verified (standing plan D26;
 * labor-standing slate § 9c *Verification*).
 *
 * Runs every clause test (`*.law.test.ts`, each a `lawTest(LawClause.X, …)`)
 * with `SAXONBERG_LAW_RUN` naming a scratch file, so each passing test
 * appends the bindings its acts actually ran. Then writes the committed
 * `src/schema/law-verification.json`: per binding a passing test of its
 * clause ran — `{clause, binding, module, member, test, testFile,
 * bindingDigest, testDigest}`.
 *
 * ⭐ **Verification is derived, never declared.** A binding no passing test
 * of its clause ran is left out — unverified, and its clause mints nothing
 * by draw. `lint:laws` recomputes both digests, so a binding or its test
 * cannot change without this running again; `gen:authorship` copies the
 * verdict (and the commit that last touched the binding or its test) into
 * the projection the game reads.
 *
 * Usage:
 *   pnpm gen:laws            # run the clause tests, write the record
 */

import { spawnSync } from "child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "fs";
import { join, relative } from "path";
import {
  REPO,
  SERVER,
  VERIFICATION_FILE,
  allBindings,
  lawTestFiles,
  sha256,
  type LawVerification,
  type LawVerificationFile,
} from "./law-bindings";

interface RunLine {
  clause: string;
  test: string;
  testFile: string;
  bindings: string[];
}

function main(): void {
  const problems: string[] = [];
  const sites = allBindings(problems);
  if (problems.length > 0) {
    for (const p of problems) console.error(`gen:laws: ✗ ${p}`);
    process.exit(1);
  }
  const tests = lawTestFiles();
  const runFile = join(SERVER, ".law", "run.jsonl");
  rmSync(runFile, { force: true });
  console.log(`gen:laws: ${sites.length} binding(s); running ${tests.length} clause test file(s)…`);
  const run = spawnSync("pnpm", ["exec", "vitest", "run", ...tests.map((t) => relative(SERVER, t))], {
    cwd: SERVER,
    stdio: "inherit",
    env: { ...process.env, SAXONBERG_LAW_RUN: runFile },
  });
  if (run.status !== 0) console.error("gen:laws: a clause test failed — its bindings are not verified.");

  const lines: RunLine[] = existsSync(runFile)
    ? readFileSync(runFile, "utf8")
        .split("\n")
        .filter((l) => l.trim())
        .map((l) => JSON.parse(l) as RunLine)
    : [];
  const bindings: LawVerification[] = [];
  for (const site of sites) {
    const passed = lines
      .filter((l) => l.clause === site.clause && l.bindings.includes(site.binding))
      .sort((a, b) => a.test.localeCompare(b.test))[0];
    if (!passed) {
      console.error(`gen:laws: ⚠ ${site.binding} — no passing test of ${site.clause} ran it: unverified.`);
      continue;
    }
    bindings.push({
      clause: site.clause,
      binding: site.binding,
      module: site.module,
      member: site.member,
      test: passed.test,
      testFile: passed.testFile,
      bindingDigest: site.digest,
      testDigest: sha256(readFileSync(join(REPO, passed.testFile), "utf8")),
    });
  }
  const file: LawVerificationFile = { bindings };
  writeFileSync(VERIFICATION_FILE, JSON.stringify(file, null, 2) + "\n");
  console.log(`gen:laws: ${bindings.length} of ${sites.length} binding(s) verified → ${relative(REPO, VERIFICATION_FILE)}`);
  rmSync(runFile, { force: true });
  if (run.status !== 0) process.exit(1);
}

main();

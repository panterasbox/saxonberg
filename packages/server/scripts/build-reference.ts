/**
 * build-reference — the engine's reference, built as SEPARATE TypeDoc runs
 * (cms W3; owner ruling after W0: built nightly in CI, kernel and packs
 * apart, so each run fits the runner).
 *
 * ## Why split
 *
 * One TypeDoc run over the kernel and all fifty-one pack `src/` trees does
 * not fit a runner (W0: out of memory at a 6 GB heap; unfinished after
 * 44 min at 8 GB). So the reference is several runs, one at a time, each in
 * its own process with the heap `NODE_OPTIONS` gives it:
 *
 *   - `kernel` — `packages/server/src`, its site at `docs/api/html/`;
 *   - `packs-NN` — the capability packs (a test-only pack is none of the
 *     engine's reference), a group of
 *     `SAXONBERG_REFERENCE_PACKS_PER_RUN` at a time (sorted by pack id),
 *     listed by `pack-roots.ts` (never a hand list), each group's site at
 *     `docs/api/html/packs/NN/`.
 *
 * Each run writes its model to `docs/api/model/<run>.json` (unindented —
 * TypeDoc's indented model of the kernel alone passed V8's longest string,
 * W0) and its page map to `<run>.urls.json` (the `typedoc-site` plugin).
 * Before any run starts, this writes `docs/api/model/run.json` — when the
 * run began and which models it makes — and the projection
 * (`project-author-surface.ts`) refuses a model that is missing or older
 * than it.
 *
 * ## Usage
 *
 *   pnpm run docs                         # every run, then nothing else
 *   tsx scripts/build-reference.ts --list  # the runs, and what each reads
 *   tsx scripts/build-reference.ts --only packs-02   # one run (measuring)
 *
 * `--only` still writes `run.json` naming that one run, so a projection
 * after it projects exactly what was just built.
 */

import { spawnSync } from "child_process";
import { mkdirSync, writeFileSync } from "fs";
import { dirname, join, relative, resolve } from "path";
import { fileURLToPath } from "url";
import { packSources } from "./pack-roots";
import type { ReferenceRun } from "./project-author-surface";

const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER = resolve(HERE, "..");
const API_DIR = join(SERVER, "docs", "api");
const MODEL_DIR = join(API_DIR, "model");
const HTML_DIR = join(API_DIR, "html");

/**
 * Packs per TypeDoc run. Measured in cms W3 at a 6 GB heap: four groups of
 * ≤ 13, 4–6 min and 5.6–6.1 GB peak RSS each (the kernel: 22 min, 6.14 GB).
 * Every run compiles the whole TypeScript program, so the floor is near the
 * kernel's; the CI job's heap is set from the largest run.
 */
const DEFAULT_PACKS_PER_RUN = 13;

interface RunSpec {
  name: string;
  entryPoints: string[];
  out: string;
  sitePrefix: string;
}

function runs(): RunSpec[] {
  const out: RunSpec[] = [{ name: "kernel", entryPoints: [join(SERVER, "src")], out: HTML_DIR, sitePrefix: "" }];
  const perRun = Number(process.env.SAXONBERG_REFERENCE_PACKS_PER_RUN ?? "") || DEFAULT_PACKS_PER_RUN;
  // A test-only pack is refused by every live world, so it is no part of
  // the engine's reference.
  const packs = packSources()
    .filter((p) => !p.testOnly)
    .sort((a, b) => a.id.localeCompare(b.id));
  for (let i = 0; i < packs.length; i += perRun) {
    const n = String(i / perRun + 1).padStart(2, "0");
    out.push({
      name: `packs-${n}`,
      entryPoints: packs.slice(i, i + perRun).map((p) => p.srcDir),
      out: join(HTML_DIR, "packs", n),
      sitePrefix: `packs/${n}/`,
    });
  }
  return out;
}

function main(): void {
  const all = runs();
  if (process.argv.includes("--list")) {
    for (const r of all) {
      console.log(`${r.name.padEnd(9)} ${r.entryPoints.map((e) => relative(SERVER, e)).join(" ")}`);
    }
    return;
  }
  const onlyAt = process.argv.indexOf("--only");
  const only = onlyAt >= 0 ? process.argv[onlyAt + 1] : undefined;
  const chosen = only === undefined ? all : all.filter((r) => r.name === only);
  if (chosen.length === 0) {
    console.error(`build-reference: no run named ${only} (--list names them)`);
    process.exit(2);
  }
  // ⚠ The kernel's site is the site ROOT and TypeDoc empties its output
  // folder first, so the kernel runs before any pack group (its order in
  // `runs()`), never after one.
  mkdirSync(MODEL_DIR, { recursive: true });
  const run: ReferenceRun = {
    startedAt: Date.now(),
    groups: chosen.map((r) => ({ name: r.name, sitePrefix: r.sitePrefix })),
  };
  writeFileSync(join(MODEL_DIR, "run.json"), JSON.stringify(run, null, 2) + "\n");

  const typedoc = join(SERVER, "node_modules", "typedoc", "bin", "typedoc");
  for (const r of chosen) {
    const t0 = Date.now();
    console.log(`build-reference: ${r.name} — ${r.entryPoints.length} entry point(s)`);
    const args = [typedoc, "--options", join(SERVER, "typedoc.json")];
    for (const e of r.entryPoints) args.push("--entryPoints", e);
    args.push(
      "--out", r.out,
      "--json", join(MODEL_DIR, `${r.name}.json`),
      "--siteUrlMap", join(MODEL_DIR, `${r.name}.urls.json`),
    );
    const res = spawnSync(process.execPath, args, { cwd: SERVER, stdio: "inherit", env: process.env });
    const secs = Math.round((Date.now() - t0) / 1000);
    if (res.status !== 0) {
      console.error(`build-reference: ${r.name} failed (exit ${res.status ?? res.signal}) after ${secs} s`);
      process.exit(1);
    }
    console.log(`build-reference: ${r.name} done in ${secs} s`);
  }
}

main();

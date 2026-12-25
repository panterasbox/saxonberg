#!/usr/bin/env node
/**
 * ceiling-rises — **a ratchet's ceiling rises alone, and quotes the owner**
 * (G10, sweep-2).
 *
 * ## Why
 *
 * A census-then-ratchet gate holds a count that may fall and never rise.
 * The rises that happened anyway landed beside the work that needed them,
 * so review read them as part of a feature diff and they went through on a
 * doctrine quotation instead of a caller audit (lint-family.md § ratchet
 * lessons 4 and 5; the gate-dodge audit, 2026-12-23). A rise is a decision
 * about the whole codebase, and only the owner makes it. This makes it a
 * commit of its own that says who decided.
 *
 * ## What a rise is
 *
 *   - a `*_CEILING` or `*_BASELINE` numeric constant in a gate script
 *     (`packages/server/scripts/check-*.ts`) whose number grew;
 *   - in a gate's list file (`packages/server/scripts/*-allowlist.txt`,
 *     `*-baseline.txt`): a line added, or a line whose number grew. A line
 *     with ` | ` fields (the set-scans shape: rule · file · function ·
 *     source · verdict · reason) is a SITE (its first four fields) with a
 *     verdict. A site whose verdict changed is not a rise (D18). The sites
 *     added and the sites deleted are then counted per RULE and VERDICT: a
 *     commit that deletes one `M2c | FP` line and adds another (a read that
 *     moved file or function — the same scan, re-keyed) is a move, not a
 *     rise; more added than deleted in one (rule, verdict) is a rise, so a
 *     real new scan still needs the owner (owner, 2026-12-25: *"yes to all
 *     four recommendations"*). Any other line is keyed by its text with the
 *     numbers taken out.
 *
 * A file or a constant that did not exist before is not a rise: a new
 * gate's first baseline is its census. In a merge a value rises only if it
 * exceeds BOTH parents'.
 *
 * ## The rule
 *
 * A commit with a rise stages only gate files (the scripts and list files
 * above) and its message carries a line
 *
 *     Owner: "<the owner's words approving it>"
 *
 * ## Where it runs
 *
 *   node packages/server/scripts/ceiling-rises.mjs --staged             # .githooks/pre-commit
 *   node packages/server/scripts/ceiling-rises.mjs --staged --message F # .githooks/commit-msg
 *   pnpm -C packages/server lint:ceiling-rises                          # --lint: replays every
 *       non-merge commit since the merge base with origin/master, so a
 *       commit made without the hooks installed is still caught.
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const SCRIPTS = "packages/server/scripts/";
const CONST_RE = /\b([A-Z][A-Z0-9_]*_(?:CEILING|BASELINE))\b\s*(?::\s*[\w<>[\]]+\s*)?=\s*([0-9][0-9_]*)\b/g;
export const OWNER_RE = /^Owner: ".+"\s*$/m;

/** A gate's own script. */
export function isGateScript(path) {
  return path.startsWith(SCRIPTS) && /^check-[\w-]+\.ts$/.test(path.slice(SCRIPTS.length));
}

/** A gate's list of what it admits. */
export function isLimitFile(path) {
  return path.startsWith(SCRIPTS) && /^[\w-]+-(allowlist|baseline)\.txt$/.test(path.slice(SCRIPTS.length));
}

/** A file a ceiling commit may carry. */
export function isGateFile(path) {
  return isGateScript(path) || isLimitFile(path);
}

/** `NAME → number` for every ceiling or baseline constant in a script. */
export function ceilingsOf(text) {
  const out = new Map();
  for (const m of text.matchAll(CONST_RE)) out.set(m[1], Number(m[2].replace(/_/g, "")));
  return out;
}

/** `key → { count, max }` for a list file's lines that are not ` | ` sites. */
export function linesOf(text) {
  const out = new Map();
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.includes(" | ")) continue;
    const key = line.replace(/\d+(\.\d+)?/g, "#").replace(/\s+/g, " ");
    const nums = (line.match(/\d+(\.\d+)?/g) ?? []).map(Number);
    const prev = out.get(key) ?? { count: 0, max: -Infinity };
    out.set(key, { count: prev.count + 1, max: Math.max(prev.max, ...nums, -Infinity) });
  }
  return out;
}

/** `site → [{ rule, verdict }]` for a list file's ` | ` lines (one entry per line). */
export function sitesOf(text) {
  const out = new Map();
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes(" | ")) continue;
    const fields = line.split(" | ").map((f) => f.trim());
    const site = fields.slice(0, 4).join(" | ");
    const list = out.get(site) ?? [];
    list.push({ rule: fields[0] ?? "", verdict: fields[4] ?? "" });
    out.set(site, list);
  }
  return out;
}

/**
 * `group → lines added beyond lines deleted` between two site maps, where a
 * group is `rule | verdict`. A site present in both keeps its lines (a
 * changed verdict is not a rise, D18); only the surplus of a site's lines
 * counts as added, and only its deficit as deleted.
 */
function siteSurplus(then, now) {
  const net = new Map();
  const bump = (e, by) => {
    const g = `${e.rule} | ${e.verdict}`;
    net.set(g, (net.get(g) ?? 0) + by);
  };
  for (const [site, list] of now) {
    const was = then.get(site)?.length ?? 0;
    for (const e of list.slice(was)) bump(e, 1);
  }
  for (const [site, list] of then) {
    const is = now.get(site)?.length ?? 0;
    for (const e of list.slice(is)) bump(e, -1);
  }
  return net;
}

/**
 * The rises in one file: `after` against every parent's text (`null` where
 * the file does not exist in that parent).
 */
export function risesIn(path, befores, after) {
  if (after === null) return [];
  const present = befores.filter((b) => b !== null);
  if (present.length === 0) return []; // a new file: its census, not a rise
  const rises = [];
  if (isGateScript(path)) {
    const now = ceilingsOf(after);
    const thens = present.map(ceilingsOf);
    for (const [name, value] of now) {
      const known = thens.filter((t) => t.has(name));
      if (known.length > 0 && known.every((t) => value > t.get(name))) {
        rises.push(`${path}: ${name} ${Math.max(...known.map((t) => t.get(name)))} → ${value}`);
      }
    }
  } else if (isLimitFile(path)) {
    const now = linesOf(after);
    const thens = present.map(linesOf);
    for (const [key, { count, max }] of now) {
      if (thens.every((t) => count > (t.get(key)?.count ?? 0))) {
        rises.push(`${path}: + ${key}`);
      } else if (thens.every((t) => t.has(key) && max > t.get(key).max)) {
        rises.push(`${path}: ${key} rose to ${max}`);
      }
    }
    // ` | ` sites: added beyond deleted, per (rule, verdict) — against every parent.
    const nowSites = sitesOf(after);
    const nets = present.map((b) => siteSurplus(sitesOf(b), nowSites));
    const groups = new Set(nets.flatMap((n) => [...n.keys()]));
    for (const g of groups) {
      if (nets.every((n) => (n.get(g) ?? 0) > 0)) {
        rises.push(`${path}: + ${Math.min(...nets.map((n) => n.get(g) ?? 0))} \`${g}\` line(s) beyond those deleted`);
      }
    }
  }
  return rises;
}

/** The decision for one commit's changes. */
export function judge(changes, message) {
  const rises = changes.flatMap((c) => risesIn(c.path, c.befores, c.after));
  const errors = [];
  if (rises.length > 0) {
    const others = changes.map((c) => c.path).filter((p) => !isGateFile(p));
    if (others.length > 0) {
      errors.push(
        `a ceiling rise is its own commit — unstage ${others.length} other file(s): ${others.slice(0, 8).join(", ")}` +
          (others.length > 8 ? " …" : ""),
      );
    }
    if (message !== undefined && !OWNER_RE.test(message)) {
      errors.push(`a ceiling rise quotes the owner: add a line  Owner: "<the owner's words approving it>"`);
    }
  }
  return { rises, errors };
}

/* ───────────────────────── git ───────────────────────── */

function git(args, opts = {}) {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28, ...opts });
  } catch {
    return null;
  }
}

/** A file's text at a revision (`:path` = the index), or null. */
function show(rev, path) {
  return git(["show", `${rev}:${path}`]);
}

function relevant(path) {
  return isGateScript(path) || isLimitFile(path);
}

function stagedChanges() {
  const names = (git(["diff", "--cached", "--name-only", "--no-renames"]) ?? "").split("\n").filter(Boolean);
  const parents = ["HEAD"];
  if (git(["rev-parse", "--verify", "--quiet", "MERGE_HEAD"]) !== null) parents.push("MERGE_HEAD");
  return names.map((path) => ({
    path,
    befores: relevant(path) ? parents.map((p) => show(p, path)) : [],
    after: relevant(path) ? show("", path) : null,
  }));
}

function commitChanges(sha) {
  const names = (git(["diff-tree", "--no-commit-id", "--name-only", "--no-renames", "-r", sha]) ?? "")
    .split("\n")
    .filter(Boolean);
  return names.map((path) => ({
    path,
    befores: relevant(path) ? [show(`${sha}^`, path)] : [],
    after: relevant(path) ? show(sha, path) : null,
  }));
}

function report(label, verdict) {
  for (const r of verdict.rises) console.error(`  ↑ ${r}`);
  for (const e of verdict.errors) console.error(`  ✖ ${label}: ${e}`);
}

function main(argv) {
  const root = git(["rev-parse", "--show-toplevel"])?.trim();
  if (root) process.chdir(root);
  if (argv.includes("--lint")) {
    const base = git(["merge-base", "origin/master", "HEAD"])?.trim();
    if (!base) {
      console.log("ceiling-rises: no merge base with origin/master — nothing to replay.");
      return 0;
    }
    const shas = (git(["rev-list", "--no-merges", "--reverse", `${base}..HEAD`]) ?? "").split("\n").filter(Boolean);
    let failed = 0;
    for (const sha of shas) {
      const verdict = judge(commitChanges(sha), git(["log", "-1", "--format=%B", sha]) ?? "");
      if (verdict.errors.length > 0) {
        failed += 1;
        report(`commit ${sha.slice(0, 10)}`, verdict);
      }
    }
    console.log(`ceiling-rises: ${shas.length} commit(s) since ${base.slice(0, 10)} replayed; ${failed} refused.`);
    return failed > 0 ? 1 : 0;
  }
  if (argv.includes("--staged")) {
    const at = argv.indexOf("--message");
    const message = at >= 0 && argv[at + 1] && existsSync(argv[at + 1]) ? readFileSync(argv[at + 1], "utf8") : undefined;
    const verdict = judge(stagedChanges(), message);
    if (verdict.errors.length > 0) {
      console.error("");
      report("ceiling-rises", verdict);
      console.error("");
      return 1;
    }
    return 0;
  }
  console.error("usage: ceiling-rises.mjs --staged [--message <file>] | --lint");
  return 2;
}

if (process.argv[1] && process.argv[1].endsWith("ceiling-rises.mjs")) process.exit(main(process.argv.slice(2)));

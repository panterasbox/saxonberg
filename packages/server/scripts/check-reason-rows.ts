/**
 * check-reason-rows — ⭐⭐ **every refusal has words, and the old way of
 * wording one only falls** (failure-model D7).
 *
 * A reason is a `reason` document — `<pack root>/reasons/<code>` — that
 * declares its facts and words them (`lib/command/Reason.ts`). The compiler
 * used to be the census of *every reason has words* (an exhaustive wording
 * `switch` per controller); a migrated controller has no switch, so this
 * gate is that census now.
 *
 * **Hard, at zero:**
 *  - a literal code in `new Refusal('…'` (or a `new Unavailable`) that no
 *    pack ships a row for;
 *  - a literal fact key in that call's facts the row does not declare.
 *
 * **Ratchets (census, then ceiling):**
 *  - (i) distinct `reason: '<code>'` literals in the kernel and every pack
 *    `src/` with no row — the unrowed codes, burned down one row at a time;
 *  - (ii) legacy wordings — `kind: 'controller-rejected'` literals plus
 *    worded `refuse(context, topic, line, reason…)` calls: a controller
 *    still writing its own refusal sentence.
 *
 * A bare code is a platform reason by its word, in whatever subsystem folder
 * it is filed (`locked` → `/platform/reasons/boundary/locked`), a path any
 * pack's — the rule `ReasonCatalogue.find` applies (row-folders D2).
 *
 *   tsx scripts/check-reason-rows.ts --lint     # CI gate
 *   tsx scripts/check-reason-rows.ts --report   # the rosters
 */

import { existsSync, readdirSync, readFileSync } from "fs";
import { join, relative, sep } from "path";
import ts from "typescript";
import { parse as parseYaml } from "yaml";
import { shippedDirOf, CONTENT, MUD, mudSourceFiles, parseTs, ratchet, walkYamlFiles } from "./pack-roots";

const REPO_ROOT = join(MUD, "../../../..");

/** (i) Distinct `reason:` literals with no row — measured 2026-11-18 (failure-model W4). */
export const UNROWED_CODES_CEILING = 951; // master merge (religion, !945): this branch's 952 − religion's 1, measured. // religion W1: −1, `no-such-page` has its row (reasons/books). // food-and-drink cleanup batch: −1, re-pinned, measured. Was 953: // food-and-drink W7: −2, re-pinned (a cheese wheel no longer refuses `split`: `wheel-spent` and `wedge-failed` are gone; the two codes it adds have their rows). // master merge (forums !916, 2026-12-24): base 958, culture-language W5 −1, sanitation W8 −1, forums W8 −1 → 955, measured. // master merge (sanitation !918): 956. // culture-language W5: −1, `read`'s `script-unknown` has its row (and `script-named` beside it). // sanitation W8: −1, the held-goods veto names the `not-yours` row (the lost-and-found box), which words the parcel registry's `not-yours` too. // master merge (live ops !904, 2026-12-19): master 959 − paths W3 1 = 958, measured. // master merge into live-ops (!887/!889/!890): master 958 + live-ops W7's +1 (`deleted-vs-kept`, a pack CONFLICT reason, never a refusal a player is told; for the owner to confirm) → 959. // paths W3: −1, the `group` verb's codes are rows. // master merge (species !889): base 961, standing −1, species W6 −1, money-sweep review −1 → 958, measured. // master merge (money sweep !887): base 961, species W6 −1, money-sweep review −1 → 959, measured. // money-sweep review: −1, `refused-by-container` has its row (get and put). // species W6: −1, `introduce`'s refusals are rows (`introduce-not-known`, `introduce-no-name`). // master merge (one clock): base 965, floor −3, master −1 (one-clock W4: `treat`'s `no-wound` row) → 961. // bodies W10: −1, re-pinned — fell with the wave (every code it adds has its row). // master merge (capital faucet): base 966, floor −2, master −1 (first-hour W2: `tpa register` rows) → 963. // floor W4: −2, re-pinned — the board's and channel's codes became rows in W2. // privacy-holes W5: −1, re-pinned — `competence`'s inline `competence-is-their-own` refusal is gone (the read refuses, by its `competence-kept-private` row). // front-page-sources W8: −1, re-pinned — `calendar` says "You have no calendar." through its `no-calendar` row now. // front-page-sources W3: −1, re-pinned — the clock `adjust`'s `bad-time` code now has the row the event dates added. // organism-biology W8: +1 — the rearing tray's worm-back veto ("There is no rearing on it…"); a `canAddContainable` veto is prose by the containment protocol (no veto is row-worded yet — a kernel follow-up, not a trade build's). // naming overhaul C7: −1. // master merge (navigation-server, call-security-performance): +3 codes their new code returns. Was 966 at W4.
/** (ii) Legacy wordings — `controller-rejected` literals + worded `refuse(…)` calls. Measured 2026-11-18. */
export const LEGACY_WORDINGS_CEILING = 564; // master merge (standing !890, species !889, 2026-12-18): master 565 − paths W3 1 = 564, measured. // paths W3: −1, the `group` controllers refuse by rows. // master merge (money sweep !887): base 568, species W6 −2, money-sweep finalize −1 → 565, measured. // money-sweep finalize: −1, `house payroll`'s refusals are rows. // species W6: −2, `introduce`'s two worded refusals became rows (`reasons/social/`). // master merge: base 570, floor −1, master −1 (first-hour W2: the retired `register` controller) → 568. // floor W4: −1, re-pinned (W2's subject rows). // master merge: the Exchange build −1 (`no-bank-here` is a row) and front-page-sources W8 −1 (the same refusal, wordless). // organism-biology W7 + W5: −2 (operate refuses through the body). // naming overhaul C7: −2. // naming overhaul C3: −3, unknown office / app / account are the no-such-name row. master merge: −1. Was 580 at W4.

/** Where the platform's reasons live — a bare code is a leaf somewhere under here. */
const PLATFORM_REASONS = "/platform/reasons/";

/** Every shipped reason row, at any depth, by path → its declared fact names. */
export function reasonRows(contentDir: string = CONTENT): Map<string, Set<string>> {
  const rows = new Map<string, Set<string>>();
  for (const pack of readdirSync(contentDir)) {
    const manifest = join(contentDir, pack, "pack.yaml");
    if (!existsSync(manifest)) continue;
    const root = /^root:\s*(\S+)/m.exec(readFileSync(manifest, "utf8"))?.[1];
    const dir = join(contentDir, pack, "content", shippedDirOf("reason"));
    if (!root || !existsSync(dir)) continue;
    const prefix = root === "/" ? "" : root;
    for (const file of walkYamlFiles(dir)) {
      const data = (parseYaml(readFileSync(file, "utf8")) ?? {}) as { facts?: Record<string, unknown> };
      const rel = relative(dir, file).split(sep).join("/").slice(0, -".yaml".length);
      rows.set(`${prefix}/reasons/${rel}`, new Set(Object.keys(data.facts ?? {})));
    }
  }
  return rows;
}

/**
 * The row a code names: a bare word is the platform reason of that LEAF at
 * any depth (the kind is unique, so one at most), a path is itself — or
 * `null` when no row ships it.
 */
export function reasonRowOf(code: string, rows: ReadonlyMap<string, Set<string>>): string | null {
  if (code.startsWith("/")) return rows.has(code) ? code : null;
  let words = WORDS.get(rows);
  if (!words) {
    words = new Map();
    for (const path of rows.keys()) {
      if (path.startsWith(PLATFORM_REASONS)) words.set(path.slice(path.lastIndexOf("/") + 1), path);
    }
    WORDS.set(rows, words);
  }
  return words.get(code) ?? null;
}
const WORDS = new WeakMap<ReadonlyMap<string, Set<string>>, Map<string, string>>();

interface Census {
  hard: string[];
  unrowed: Map<string, string[]>;
  legacy: string[];
}

function census(): Census {
  const rows = reasonRows();
  const hard: string[] = [];
  const unrowed = new Map<string, string[]>();
  const legacy: string[] = [];
  for (const { file } of mudSourceFiles()) {
    if (file.includes("__tests__")) continue;
    const sf = parseTs(file);
    const at = (node: ts.Node): string =>
      `${relative(REPO_ROOT, file)}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`;
    const visit = (node: ts.Node): void => {
      // new Refusal('code', { facts }) / new Unavailable(…)
      if (ts.isNewExpression(node) && ts.isIdentifier(node.expression)) {
        const cls = node.expression.text;
        if (cls === "Unavailable" && reasonRowOf("unavailable", rows) === null) hard.push(`${at(node)} — no row for 'unavailable'`);
        if (cls === "Refusal") {
          const first = node.arguments?.[0];
          if (first && ts.isStringLiteralLike(first)) {
            const path = reasonRowOf(first.text, rows);
            const facts = path === null ? undefined : rows.get(path);
            if (!facts) hard.push(`${at(node)} — new Refusal('${first.text}'): no row ships it`);
            const second = node.arguments?.[1];
            if (facts && second && ts.isObjectLiteralExpression(second)) {
              for (const p of second.properties) {
                const name = p.name && (ts.isIdentifier(p.name) || ts.isStringLiteralLike(p.name)) ? p.name.text : null;
                if (name !== null && !facts.has(name)) {
                  hard.push(`${at(p)} — new Refusal('${first.text}'): fact '${name}' is not declared by its row`);
                }
              }
            }
          }
        }
      }
      // reason: '<code>' — (i)
      if (
        ts.isPropertyAssignment(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text === "reason" &&
        ts.isStringLiteralLike(node.initializer)
      ) {
        const code = node.initializer.text;
        if (code !== "" && reasonRowOf(code, rows) === null) {
          const list = unrowed.get(code) ?? [];
          list.push(at(node));
          unrowed.set(code, list);
        }
      }
      // kind: 'controller-rejected' — (ii)
      if (
        ts.isPropertyAssignment(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text === "kind" &&
        ts.isStringLiteralLike(node.initializer) &&
        node.initializer.text === "controller-rejected"
      ) {
        legacy.push(`${at(node)} — controller-rejected`);
      }
      // this.refuse(context, topic, line, reason…) — the worded form — (ii)
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "refuse" &&
        node.arguments.length >= 4
      ) {
        legacy.push(`${at(node)} — worded refuse(…)`);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return { hard, unrowed, legacy };
}

function main(): void {
  const mode = process.argv.find((a) => a.startsWith("--")) ?? "--lint";
  const { hard, unrowed, legacy } = census();
  if (mode === "--report") {
    console.log(`hard findings: ${hard.length}`);
    for (const h of hard) console.log(`  ${h}`);
    console.log(`\n(i) unrowed codes: ${unrowed.size}`);
    for (const [code, sites] of [...unrowed].sort((a, b) => b[1].length - a[1].length)) {
      console.log(`  ${String(sites.length).padStart(4)}  ${code}`);
    }
    console.log(`\n(ii) legacy wordings: ${legacy.length}`);
    return;
  }
  let ok = true;
  if (hard.length > 0) {
    console.error(`lint:reason-rows: ✗ ${hard.length} refusal(s) with no row or an undeclared fact:\n`);
    for (const h of hard) console.error(`  ✗ ${h}`);
    console.error(
      `\nShip the row — <pack>/content/reasons/<code>.yaml with its facts and its says — ` +
        `or name the code its row already has (a pack's code is its row's full path).`,
    );
    ok = false;
  }
  const advice =
    "Give the code a row (content/reasons/<code>.yaml) and pass the refusal on with the " +
    "wordless this.refuse(context, answer) — the row words it. The ceiling may fall; it may never rise.";
  ok = ratchet("lint:reason-rows", "unrowed reason codes", unrowed.size, UNROWED_CODES_CEILING,
    [...unrowed.keys()], advice) && ok;
  ok = ratchet("lint:reason-rows", "legacy refusal wordings", legacy.length, LEGACY_WORDINGS_CEILING,
    legacy.slice(0, 40), advice) && ok;
  if (!ok) process.exit(1);
}

if (process.argv[1] && /check-reason-rows\.ts$/.test(process.argv[1])) {
  main();
}

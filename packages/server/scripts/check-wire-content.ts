/**
 * check-wire-content — a wire drive names no placeholder content.
 *
 * A drive proves a SYSTEM, whatever the world holds, and must outlive the
 * content it happens to stand in today: the localities are placeholder and
 * will be replaced (owner, 2026-11-20). A drive that logs in at
 * `/world/terminus/…`, banks at Terminus's counter or seats itself on a
 * locality's committee dies with that locality — and consumes it, so the
 * world has to be dropped before the drive can run again. The suite's own
 * scaffold is the test-only `test-fixtures` pack at `/world/testbed`
 * (docs/testing.md § The scaffold); a drive stands there and stages what it
 * consumes.
 *
 * Since launch-world-fold (2026-12-11) the same test-only pack also holds the
 * REFERENCE WORLD: Terminus and every placeholder locality, folded in at their
 * old paths (root `/world/terminus`), so a live world boots none of it. A
 * drive that still names `/world/terminus/…` therefore needs `test-fixtures`
 * in its `packs:` — and still counts here: the fold made the placeholder
 * test-only, it did not make naming it free. The fold's two drives name those
 * paths on purpose (one walks them, the live one asserts they are gone).
 *
 * ⭐ Census, then ratchet (docs/lint-family.md): the count of files that
 * name a locality or a firm is gated at {@link WIRE_CONTENT_CEILING} — it may
 * fall, never rise. Build 2 of test-world-lifecycle takes it to zero. A file
 * at zero stays at zero for free: naming a locality in it raises the count.
 *
 * What counts as naming placeholder content: `/world/<x>` for any `<x>` but
 * `testbed`, or `/corpo/<x>`, in the file's CODE — comments are stripped
 * first, because a header explaining where a drive used to stand is not a
 * dependency. ⚠ What the regex cannot see: a login with no `startLocation`
 * lands wherever the world's default is; migrated drives stand in the
 * testbed by `standIn()` and say so (testing.md).
 *
 * A second check, ceiling 0: a test file that carries its own restart —
 * imports the runner's `bootOwnedWorld` / `stopOwnedWorld`, or names the
 * `dev-preflight` — is refused. The harness's `restartWorld()` is the one
 * path (it waits for the shutdown save; the copies killed the world two
 * seconds after asking it to stop).
 *
 * `tsx scripts/check-wire-content.ts [extra-file …]` scans the extra files as
 * if they were drives too (the build's drive uses it to show a new file that
 * names a locality is refused).
 *
 * Self-enrolls: `lint:family` derives its roster from package.json.
 */

import { PackTrees } from "../src/mud/lib/pack/PackLayout";
import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { join, relative, resolve } from "path";
import { fileURLToPath, pathToFileURL } from "url";

const EXIT_ON_FINDINGS = true; // CI-gating

const REPO_ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..");

/**
 * The number of wire files that still name placeholder content. It may fall,
 * never rise. Lower it in the commit that migrates a drive.
 */
// 120 at the census → 110 after build 1's migrations → 112: the master merge
// of 2026-11-21 brought matter-model-overlaps' two pack-mechanism drives,
// written while this gate was not yet on master. They are build 2's class
// (the pack drives) and are on its list; the ceiling takes them once and
// falls from here. → 113 (owner, 2026-11-22): the navigation card's drive
// (MR !640, `navigation.dirty.wire.test.ts`), written 2026-11-20 while this
// gate was not yet on master — the same case. It walks the lounge (the
// backstop), the Delve's traps and levels and the bank's locked door; it is
// build 2's to migrate with the other content drives.
// agent-taxonomy: +1 (113 → 114, a test-only rise) — its drive checks the
// BAR's designed change (Dave in the office, the head-bartender seat), and
// the bar is the reference venue, not placeholder content.
// decomposition W6: +1 (114 → 115, a test-only rise) —
// `decomposition-content.dirty.wire.test.ts` reads the world's OWN converted
// rows (the anchor on the harbor bed, the claims rack, the bog sword in the
// turf bank, the Gannet Rock mooring ring); everything the scaffold can stand
// in for is in its clean twin, `decomposition.wire.test.ts`.
// → 117 (tropes build 1, 2026-11-29; a test-only ratchet, auto-approved):
// `tropes-content` and `tropes.soak` drive steps whose SUBJECT is content — a
// blood window (the scaffold has none, and test-fixtures may not depend on
// trade-medicine), the terminal clerk's dialogue, the lounge as before
// (requirements steps 1, 2, 13, 18, S1). Every tropes step that needs only a
// kit and a body stands in the scaffold (`tropes.dirty`). Build 2's
// content-drive list takes them.
// → 119 (cast-in-winter, 2026-11-29; a test-only ratchet, auto-approved):
// the blocking and soak drives stand in the Hearts Delight dairy (its byre
// and herd are the build's subject, requirements step 1) and pin Terminus.
// → 120 (agent-rows, 2026-11-30; a test-only ratchet, auto-approved):
// `agent-rows-content` reads the rows the build re-parented where they
// stand — the lounge bar's staff (the reference venue), the Hearts Delight
// dairywoman, the newbie-wilds mule and the Hollow Mere frog (requirements
// steps 1, 2, 3, 10). Everything the scaffold can stand in for is in
// `agent-rows.dirty`.
// → 121 (place-rows, 2026-12-01; a test-only ratchet, auto-approved):
// `place-rows.dirty.wire.test.ts` drives the shipped rooms that build
// re-parented — the sugar house's curing house, the farmstead yard, the
// steading yard, the rubber works floor — because the rows themselves are
// its subject: the scaffold has no copy of a rebuilt shipped room to read.
// → 122 (hiring W2, after the agent-rows and place-rows merges, 2026-12-01; a test-only ratchet, auto-approved):
// `hiring.dirty` step 13 is the bar's own (requirements: *at the bar,
// NPC-run, `job apply` hires on the spot*) — the scaffold has no house run
// by somebody who is not a player, and the bar is the reference venue.
// Every other hiring step stands in the testbed.
// power-utility (2026-12-03): +3 — the blocking, hundredth and soak drives name Terminus content (the
// general store, the infirmary, the goods yards, the avenue pole); a test-only ratchet move.
// → 123 (thing-rows W10, 2026-12-03; a test-only ratchet, auto-approved):
// `thing-rows.dirty` drives the shipped thing rows that build moved — the
// silk house lantern, the lavoir copper, the sugar arch, the creamery's
// closed firebox, the ferry bell, the campus handcart, the dorm bed —
// because the rows themselves are its subject; every step the scaffold can
// stand in for (the flask, the fuel, the trap, the part, raw matter,
// garments) stands in the testbed.
// → 126 when the two met (122 + power-utility 3 + thing-rows 1).
// → 127 with idea-rows (2026-12-05): its drive plays the idea rows where
// they ship — the creamery's butter, the cookhouse carcass, the ashery's
// hopper, a Duncan Hall dorm room — and stands in the testbed for the rest.
// → 128 with row-folders (2026-12-06): its step 8 walks the Terminus
// districts the build regrouped, because those places are its subject;
// the rest stands in the testbed or reads rows from wherever they moved.
// → 135 with alpha-places (2026-12-12, test-only): its drive and soak drive
// walk the two live localities the build stands up (Market Street, Saxonberg),
// and the five drives that touch the Moderators' Guild or the show's studio
// (broadcast, court, privacy-holes, moderation-go-live + its soak) now name
// them at /world/saxonberg, where they moved from the uncounted /stuff tree.
// → 137 at the !861 merge (2026-12-13; test-only): the union of both
// histories — master's 131 (launch-world-fold's two drives, the Eternal City
// drive) and this branch's 135 (alpha-places' drive, the five drives that
// name the guild and the studio at /world/saxonberg) — less the alpha-places
// soak drive, dropped at the merge (its restock and booth list went with !861).
// → 133 after the MCP merge (2026-12-14; test-only, auto-approved; the count fell, re-pinned at it). The MCP drive (2026-12-13):
// `mcp.dirty.wire` steps 6 and 10 write a CODE file under a title, and the
// scaffold has no code — the testbed is rows only. It rewrites the kernel's
// `/world/lounge/place/Bar.ts` with its own bytes (and names the substation's
// file as one its character holds no title over); every content step
// stands in the annex.
// → 134 (standing W13, 2026-12-17; test-only, auto-approved): the standing
// drive's milestones ARE the alpha's places (B.2 pays first walks into Dave's
// Bar, Market Street and Saxonberg), its moderation steps act in the Post's
// Help and the watch-house, and its prices are the bar's — nothing the
// scaffold can stand for. Its runs and its floor stand in the testbed.
// → 136 (master merge, money sweep): base 133, standing W13 +1, money-sweep +2
// (test-only, auto-approved on both sides):
// money-sweep (2026-12-16): +2, test-only — money-sweep.dirty and money-month.soak drive step 1 as a PLAYER at the launch world's Buttonwood (live saxonberg content, not a placeholder locality); the testbed has no menu counter.
// → 136 with the paths drive (2026-12-17, test-only): step 21 reads the Volk neon in the
// lounge's bar and the mark at /corpo/veshko/brands/volk (live content — the move under its
// owner IS the step), and step 18 names its fixture pack's listing at /world/paths-fixture.
// → 137 (master merge, standing !890, 2026-12-18; test-only, auto-approved on both sides):
// each side's 136 counted one new drive the other did not have — this branch's
// paths.dirty and standing's standing-make-play.dirty; together 137, measured.
// → 138 (paths W9, 2026-12-18; test-only, auto-approved): W9's drive steps sit
// in their own file (paths-w9.dirty) while W8 edits paths.dirty; the lead folds
// them into paths.dirty, and this falls back to 137 in that commit.
// → 139 (paths W11, 2026-12-18; test-only, auto-approved): W11's drive steps
// sit in their own file (paths-w11.dirty) beside W9's, for the same reason;
// the lead's fold takes both back into paths.dirty (then 137).
// → 137 (paths fold, 2026-12-18; test-only): W9's, W10's and W11's steps
// folded into paths.dirty and the three side files removed — measured.
// → 138 (paths soak drive, 2026-12-18; test-only, auto-approved): paths.soak.dirty
// runs its three span steps at the Moderators' Guild's hall and members' board —
// live saxonberg content, the guild being what the steps are about.
// images W5 (2026-12-18): +1, test-only — `images.dirty` reads the bar's shipped label and draws Pilot (the
// bar's own animal) in the bar's own pen: the reference venue's images are the build's subject, and the
// scaffold has no illustrated place of its own.
// → 139 (master merge, images !903, 2026-12-19; test-only, auto-approved on both sides):
// this branch's 138 plus images.dirty, the one drive master's 137 counted that this
// branch did not have — measured.
// → 140 (culture-language soak drive, 2026-12-23; test-only): S1–S3 read the bar's
// five bartenders, their roster and Tolla's First Cut, which are the build's subject
// and have no copy in the scaffold.
// → 141 (culture-language blocking drive, 2026-12-23; test-only): the same subject —
// the bar's roster, Tolla's tree, the tally board — and the step-12 restart.
// → 140 (sanitation W10, 2026-12-22; test-only): `sanitation.dirty` drives the
// lounge's restroom, the Terminus café's drop-in, the public convenience, the
// Sump and a newbie-wilds cottage — the restrooms the build shipped ARE its
// subject (requirements § The drive, 49 steps), and the scaffold has none.
// → 141 (sanitation W10c, 2026-12-22; test-only, the paths soak's precedent):
// `sanitation.soak.dirty` runs the requirements' span steps over the lounge
// restroom and Stew, the bar's par and Market Street's restaurant supply, and
// the Wharfside outfall — the soak's subjects, none of which the scaffold has.
// → 143 (master merge, sanitation !918, 2026-12-24; test-only): both sides' two drives
// rose from the same 139, so the union counts all four — culture-language.dirty,
// culture-language.soak, sanitation.dirty, sanitation.soak.dirty — measured; no other file.
// → 145 (front-page W8, 2026-12-24; test-only, the sanitation precedent):
// `front-page.dirty` and `front-page.soak.dirty` drive Dave's Bar — its staged
// rail, its opening orders on its own board, a delivery to its bench — and
// hand the carrier Market Street's goods by their rows: the bar's restocking
// IS the front page's Play block (requirements steps 10–12, S2), and the
// scaffold has no house that buys. The owner approved the +2 (2026-12-24).
// food and drink W19: +1 (145 → 146, a test-only rise) — `food-and-drink.soak.dirty`
// reads a month of the lounge's own kitchen, its par sheet and its cook, Market
// Street's goods, and whether the city's hands still buy the baker's bread. Those are
// the subject; its crocks, its crops and its pig stand in the testbed.
// food and drink W19: +1 (146 → 147, a test-only rise, agreed in the plan) —
// `food-and-drink.dirty`, the blocking drive: the bar's menu and its flight, the
// lounge, its kitchen and Stew's pies, Market Street's grocer, and the testbed
// market's café, bakery, cookhouse and Crowsfoot floor are the subject. No game code.
export const WIRE_CONTENT_CEILING = 147;

const PLACEHOLDER = [/\/world\/(?!testbed(?:\/|\b))[a-z]/, /\/corpo\/[a-z]/];

const OFF_GROUND = new RegExp(`${PackTrees.elsewhere}/([\\w-]+)/(?:${PackTrees.content}|${PackTrees.documents})/`, "g");

/** The source with comments removed: block comments, whole-line and trailing `//` comments. */
export function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !/^\s*\/\//.test(line))
    .map((line) => line.replace(/\s\/\/\s.*$/, ""))
    .join("\n");
}

/** Does this file's code name placeholder content? Returns the first match, or null. */
export function placeholderIn(source: string): string | null {
  // A pack file on other ground is read as the address it holds: `elsewhere/world/content/testbed/…` is `/world/testbed/…`.
  const code = stripComments(source).replace(OFF_GROUND, "/$1/");
  for (const re of PLACEHOLDER) {
    const m = re.exec(code);
    if (m) {
      const from = code.lastIndexOf("\n", m.index) + 1;
      const to = code.indexOf("\n", m.index);
      return code.slice(from, to < 0 ? undefined : to).trim();
    }
  }
  return null;
}

/** Does this test file carry its own restart? Returns why, or null. */
export function restartCopyIn(source: string): string | null {
  const code = stripComments(source);
  for (const m of code.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"][^'"]*runner\/boot['"]/g)) {
    const names = m[1]!.split(",").map((n) => n.trim().split(/\s+as\s+/)[0]);
    const bad = names.filter((n) => n === "bootOwnedWorld" || n === "stopOwnedWorld");
    if (bad.length > 0) return `imports ${bad.join(", ")} from the runner`;
  }
  if (/dev-preflight/.test(code)) return "names the dev-preflight";
  return null;
}

function walk(dir: string, out: string[]): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.ts$/.test(name)) out.push(p);
  }
}

/** The drive files (the census and the restart check) and the harness (the census only). */
export function wireFiles(): { drives: string[]; harness: string[] } {
  const drives: string[] = [];
  walk(join(REPO_ROOT, "packages", "wire", "tests"), drives);
  const content = join(REPO_ROOT, "packages", "content");
  if (existsSync(content)) {
    for (const pack of readdirSync(content)) walk(join(content, pack, "wire"), drives);
  }
  const harness: string[] = [];
  walk(join(REPO_ROOT, "packages", "wire", "src", "harness"), harness);
  return { drives: drives.sort(), harness: harness.sort() };
}

export interface WireContentCensus {
  /** Files that name placeholder content, with the first offending line. */
  naming: Array<{ file: string; line: string }>;
  /** Test files that carry their own restart. */
  restarts: Array<{ file: string; why: string }>;
}

export function census(extra: string[] = []): WireContentCensus {
  const { drives, harness } = wireFiles();
  const rel = (p: string): string => relative(REPO_ROOT, p);
  const naming: WireContentCensus["naming"] = [];
  const restarts: WireContentCensus["restarts"] = [];
  for (const f of [...drives, ...harness, ...extra]) {
    const src = readFileSync(f, "utf8");
    const line = placeholderIn(src);
    if (line) naming.push({ file: rel(f), line });
    if (!harness.includes(f)) {
      const why = restartCopyIn(src);
      if (why) restarts.push({ file: rel(f), why });
    }
  }
  return { naming, restarts };
}

function main(): void {
  const extra = process.argv.slice(2).map((p) => resolve(p));
  const { naming, restarts } = census(extra);
  let failed = false;

  console.log(
    `check-wire-content: ${naming.length} wire file(s) name placeholder content ` +
      `(ceiling ${WIRE_CONTENT_CEILING}, may only fall)`,
  );
  if (naming.length > WIRE_CONTENT_CEILING) {
    failed = true;
    console.error(
      `\n  ✖ the count ROSE above its ceiling. A drive stands in the scaffold\n` +
        `    (/world/testbed, the test-fixtures pack) and stages what it consumes;\n` +
        `    it names no locality and no firm. See docs/testing.md § The scaffold.\n`,
    );
    for (const n of naming) console.error(`    ${n.file}\n        ${n.line}`);
  } else {
    for (const n of naming) console.log(`    ${n.file}`);
  }

  if (restarts.length > 0) {
    failed = true;
    console.error(`\n  ✖ ${restarts.length} wire file(s) carry their own restart (ceiling 0):`);
    for (const r of restarts) console.error(`    ${r.file} — ${r.why}`);
    console.error(
      `\n    Use the harness's restartWorld() / stopWorld(): they wait for the\n` +
        `    world's shutdown save (WIRE_STOP_GRACE) and report it.`,
    );
  }

  if (failed) process.exit(EXIT_ON_FINDINGS ? 1 : 0);
  if (naming.length < WIRE_CONTENT_CEILING) {
    console.log(
      `\n  ⭐ ${WIRE_CONTENT_CEILING - naming.length} below the ceiling — lower ` +
        `WIRE_CONTENT_CEILING to ${naming.length} to lock it in.`,
    );
  }
  console.log(`check-wire-content: no rise, no restart copies ✔`);
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}

/**
 * ⭐ `lint:subcommand-words` — **a subcommand word and a flat verb of the
 * same word are two acts, or one.**
 *
 * D9 scopes a subcommand word by its noun (`wiki read`, `fight close`), so
 * a subcommand sharing a word with a flat verb is not a collision. It is
 * still a teaching cost — `fight draw` and `draw` do different things —
 * and this gate counts it so the population is visible and cannot grow
 * unnoticed. Two lines:
 *
 *   1. **Different-act pairs (informational ratchet).** A subcommand word
 *      W of view V that is also a flat verb (any view's `verbs:` entry)
 *      whose controller is DIFFERENT from the subcommand's (its own
 *      `controller:`, else V's), both resolved to absolute paths — the
 *      controller identity is what excludes a same-act route (`fight
 *      defend` → `DefendController`, the one the census found). Ceiling =
 *      this gate's census; may fall, never rise.
 *   2. **⛔ A subcommand word equal to a script builtin (HARD).** `set`,
 *      `if`, `each`, … (`lib/script/builtins.ts` `SCRIPT_BUILTINS`). Today:
 *      the six `set` subcommands (`reserve`/`treasury`/`alias`/
 *      `settings`/`var`/`notify set` — the last by owner ruling, W7b;
 *      `equip set` became `outfit wear` in W16). ⚠ A noun-scoped `set` is reachable (the line starts with
 *      the noun), so this is not `lint:verb-collisions`' shadowing — it is
 *      the one place a builtin's word means something else; ceiling = the
 *      census, never rising.
 */

import { resolve } from "path";
import { pathToFileURL } from "url";
import { CONTENT, commandViews, controllerPathOf, ratchet } from "./pack-roots";
import { SCRIPT_BUILTINS } from "../src/mud/lib/script/builtins";

export const DIFFERENT_ACT_PAIRS_CEILING = 80; // inbox W9 (2026-12-29, owner ruling on the 74 to 78 question: "everything is fine with me"): +4, `git log`, `rodney log`, `conduct log` and `archive log` beside the new flat `log` (your own session's log); caller audit: each of the four is reached only through its own noun and lists that institution's or tool's record, never the reader's session, and `log` is a word on the agreed command sheet (inbox requirements) — a different act. // inbox W2 (2026-12-28, owner ruling: "Raise it to 74"): +2, `notifications read` and `messages read` (mark what your apps told you read) beside the flat `read` (read a sign or a book); caller audit: each is reached only through its own verb and names an entry by the number its list shows, or `all`, never a thing with writing on it, and both are words on the agreed command sheet (inbox requirements § The command sheet), the case `inbox read` was allowed for — a different act. // wearables W9 (2026-12-27, owner: "agree on all three gates"): +2, `timer cancel` and `alarm cancel` beside the flat `cancel` (stop the act you are in the middle of); caller audit: each is reached only through its own verb and names one timer or alarm by its label or its hour, never an act in progress, and both are words on the agreed command sheet (wearables requirements § The command sheet) — a different act. // forums W5 (2026-12-21): +1, `chat edit` (edit your own chat line) beside the flat `edit` (WriteController — edit a file in your workspace); caller audit: reached only through `chat`, it names a line by its gutter number (never a file), and it is a word on the agreed command sheet (forums requirements § The command sheet, `chat edit <#> <message>`) — a different act. // forums W4 (2026-12-21): +4, `forum lock` / `forum unlock` beside the flat door `lock` / `unlock`, `forum move` beside ranching's flat `move` and `forum remove` beside the flat wearing `remove`; caller audit: each is reached only through `forum`, each names a thread or a post (never a door, an animal or a garment), and all four are words on the agreed command sheet (forums requirements § The command sheet, the owner's G4 and G7 lines, 2026-12-21) — a different act. // forums W3 (2026-12-21): +1, `inbox read` (mark notices read) beside the flat `read` (read a sign or a book); a word on the agreed command sheet (forums requirements, the owner's G7/G8 lines and ruling 5, 2026-12-21), a different act. // master merge into live-ops (2026-12-18): master 63 + live-ops W3's +1 → 64, measured. // live-ops W3 (2026-12-16): +1, `reboot cancel` beside the flat `cancel` (stop your own act); a word on the agreed command sheet (live-ops requirements, the owner, 2026-12-16), a different act. // master merge (!886, 2026-12-16): 63 measured — both rises owner-approved separately. // the MCP build (2026-12-14): +2, `token issue` beside trade-medicine's flat `issue` and `rodney token` beside the new flat `token`; both words on the agreed command sheet, raised by owner ruling 2026-12-15. // species W5 (owner ruling 2026-12-16): +2, `testharness competence` beside the flat `competence` (CompetenceController — reads your bands) and `testharness light` beside the flat `light` (LightController — kindles a source); caller audit: both are the plan's own staging words (N18), test-world only (`requiresTestWorld`), and neither shadows the flat verb — a subcommand is reached only through `testharness`. // floor W6 (2026-12-11): +4, `election stand` (flat posture `stand`), `election close` (flat door `close`), `election drop` (flat `drop`) and `chamber release` (fishing's flat `release`, W5) — all four sheet words by owner ruling 2026-12-11, the ruled maximum 59; `election vote`, `withdraw`, `keep`, `attest` collide with nothing. // floor W4 (2026-12-11): +2, `bill drop` beside the flat `drop` and `bill draft` beside ranching's flat `draft`; both words on the agreed command sheet — `bill draft` added to the floor's sheet words by owner ruling 2026-12-11, the ruled maximum now 58. // floor W2 (2026-12-11): +1, `subject close` beside the flat door `close`; a word on the agreed command sheet, raised by owner ruling (2026-12-11: the floor's five sheet words — subject close, election close, bill drop, election drop, election stand — up to 57 as their waves land). // broadcast W1 (2026-12-05): +2, `rodney mark` beside farming's flat `mark` and `rodney cut` beside crafting's flat `cut`; words named by the agreed command sheet, raised by owner ruling. // power-utility W3 (2026-12-03): +1, `power order` (posting a premises' shed order) beside the flat retail `order`; named by the agreed command sheet, raised by owner ruling. // W16 (2026-11-10): +5, every one an owner-named word — `client-card close|move`, `client-layout recall`, `client-style show`, `stream-rotation clear` were the SAME pairs one level down (`cockpit card close`, …), where this census (top-level stanzas only) could not see them, so no pair was born; `outfit wear` is new and named by the owner (was `equip set`). // raised 2026-11-09 by owner ruling (controller-liquidity W7b: notify set, fight assess, notify show/move). // W6b: −2, the synonym flat words gone (D16). // W8: −2, the flat `transfer` is gone (`bank transfer`, `party transfer`). // W7: `fight defend` routes to DefendController. // + religion W3 (2026-12-28, owner: "raise both limits"): +2, `books find` beside the flat `find` and `books drop` beside the flat `drop`; caller audit: each is reached only through `books` and names a published text or one on your phone, never a thing in the room or in your hands, and both are words on the agreed command sheet (religion requirements § The command sheet) — a different act. // wearables W9 (2026-12-27, owner: "agree on all three gates"): +2, `timer cancel` and `alarm cancel` beside the flat `cancel` (stop the act you are in the middle of); caller audit: each is reached only through its own verb and names one timer or alarm by its label or its hour, never an act in progress, and both are words on the agreed command sheet (wearables requirements § The command sheet) — a different act. // forums W5 (2026-12-21): +1, `chat edit` (edit your own chat line) beside the flat `edit` (WriteController — edit a file in your workspace); caller audit: reached only through `chat`, it names a line by its gutter number (never a file), and it is a word on the agreed command sheet (forums requirements § The command sheet, `chat edit <#> <message>`) — a different act. // forums W4 (2026-12-21): +4, `forum lock` / `forum unlock` beside the flat door `lock` / `unlock`, `forum move` beside ranching's flat `move` and `forum remove` beside the flat wearing `remove`; caller audit: each is reached only through `forum`, each names a thread or a post (never a door, an animal or a garment), and all four are words on the agreed command sheet (forums requirements § The command sheet, the owner's G4 and G7 lines, 2026-12-21) — a different act. // forums W3 (2026-12-21): +1, `inbox read` (mark notices read) beside the flat `read` (read a sign or a book); a word on the agreed command sheet (forums requirements, the owner's G7/G8 lines and ruling 5, 2026-12-21), a different act. // master merge into live-ops (2026-12-18): master 63 + live-ops W3's +1 → 64, measured. // live-ops W3 (2026-12-16): +1, `reboot cancel` beside the flat `cancel` (stop your own act); a word on the agreed command sheet (live-ops requirements, the owner, 2026-12-16), a different act. // master merge (!886, 2026-12-16): 63 measured — both rises owner-approved separately. // the MCP build (2026-12-14): +2, `token issue` beside trade-medicine's flat `issue` and `rodney token` beside the new flat `token`; both words on the agreed command sheet, raised by owner ruling 2026-12-15. // species W5 (owner ruling 2026-12-16): +2, `testharness competence` beside the flat `competence` (CompetenceController — reads your bands) and `testharness light` beside the flat `light` (LightController — kindles a source); caller audit: both are the plan's own staging words (N18), test-world only (`requiresTestWorld`), and neither shadows the flat verb — a subcommand is reached only through `testharness`. // floor W6 (2026-12-11): +4, `election stand` (flat posture `stand`), `election close` (flat door `close`), `election drop` (flat `drop`) and `chamber release` (fishing's flat `release`, W5) — all four sheet words by owner ruling 2026-12-11, the ruled maximum 59; `election vote`, `withdraw`, `keep`, `attest` collide with nothing. // floor W4 (2026-12-11): +2, `bill drop` beside the flat `drop` and `bill draft` beside ranching's flat `draft`; both words on the agreed command sheet — `bill draft` added to the floor's sheet words by owner ruling 2026-12-11, the ruled maximum now 58. // floor W2 (2026-12-11): +1, `subject close` beside the flat door `close`; a word on the agreed command sheet, raised by owner ruling (2026-12-11: the floor's five sheet words — subject close, election close, bill drop, election drop, election stand — up to 57 as their waves land). // broadcast W1 (2026-12-05): +2, `rodney mark` beside farming's flat `mark` and `rodney cut` beside crafting's flat `cut`; words named by the agreed command sheet, raised by owner ruling. // power-utility W3 (2026-12-03): +1, `power order` (posting a premises' shed order) beside the flat retail `order`; named by the agreed command sheet, raised by owner ruling. // W16 (2026-11-10): +5, every one an owner-named word — `client-card close|move`, `client-layout recall`, `client-style show`, `stream-rotation clear` were the SAME pairs one level down (`cockpit card close`, …), where this census (top-level stanzas only) could not see them, so no pair was born; `outfit wear` is new and named by the owner (was `equip set`). // raised 2026-11-09 by owner ruling (controller-liquidity W7b: notify set, fight assess, notify show/move). // W6b: −2, the synonym flat words gone (D16). // W8: −2, the flat `transfer` is gone (`bank transfer`, `party transfer`). // W7: `fight defend` routes to DefendController.
export const BUILTIN_SUBCOMMANDS_CEILING = 6; // W16: −1, `equip set` is `outfit wear` now. // raised 2026-11-09 by owner ruling (controller-liquidity W7b: notify set, fight assess, notify show/move).

export interface SubcommandReport {
  differentAct: string[];
  builtin: string[];
}

export function census(contentDir: string = CONTENT): SubcommandReport {
  const views = commandViews(contentDir);
  const flat = new Map<string, Set<string>>();
  for (const v of views) {
    const ctrl = controllerPathOf(v.rel, v.doc.controller) ?? `<no controller: ${v.pack}/${v.rel}>`;
    for (const w of Array.isArray(v.doc.verbs) ? v.doc.verbs : []) {
      if (typeof w !== "string") continue;
      const word = w.trim().toLowerCase();
      flat.set(word, (flat.get(word) ?? new Set()).add(ctrl));
    }
  }
  const report: SubcommandReport = { differentAct: [], builtin: [] };
  for (const v of views) {
    const subs = v.doc.subcommands;
    if (!subs || typeof subs !== "object") continue;
    const noun = Array.isArray(v.doc.verbs) ? String(v.doc.verbs[0]) : "?";
    const parent = controllerPathOf(v.rel, v.doc.controller);
    for (const [word, spec] of Object.entries(subs as Record<string, unknown>)) {
      const w = word.trim().toLowerCase();
      const own = controllerPathOf(v.rel, (spec as { controller?: unknown } | null)?.controller);
      const ctrl = own ?? parent;
      for (const other of flat.get(w) ?? []) {
        if (other !== ctrl) report.differentAct.push(`${noun} ${w}  (${ctrl ?? "?"}) vs flat ${w} (${other})`);
      }
      if ((SCRIPT_BUILTINS as readonly string[]).includes(w)) {
        report.builtin.push(`${v.pack}/${v.rel}  ${noun} ${w}`);
      }
    }
  }
  return report;
}

function main(): void {
  const r = census();
  const ok1 = ratchet(
    "check-subcommand-words",
    "subcommand words that are also a flat verb with a different controller",
    r.differentAct.length,
    DIFFERENT_ACT_PAIRS_CEILING,
    r.differentAct,
    "⭐ D9 scopes a subcommand word by its noun, so this is not a collision —\n" +
      "  but a new pair teaches one word two acts. Pick a different word, or\n" +
      "  route the subcommand to the flat verb's controller if it IS the same act.",
  );
  const ok2 = ratchet(
    "check-subcommand-words",
    "subcommand words equal to a script builtin",
    r.builtin.length,
    BUILTIN_SUBCOMMANDS_CEILING,
    r.builtin,
    "⛔ A script builtin's word (`set`, `if`, `each`, …) means the interpreter's\n" +
      "  act everywhere else; a new subcommand may not take it.",
  );
  if (!ok1 || !ok2) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}

/**
 * ⭐ `lint:top-level-verbs` — **every flat verb a player can type is
 * vocabulary they must learn, so a new one is a decision, not a side effect.**
 *
 * The census is the set of distinct words that some command view lists under
 * `verbs:` (the flat verbs — not a view's `defaultAliases:`, which a player
 * may remove, and not its subcommands, which are scoped by their noun). The
 * ceiling is today's count; it may fall, never rise without the owner.
 *
 * ## Why (the owner, 2026-11-30, MR !755)
 *
 * The moderation go-live build minted NINE top-level verbs (`mute`, `eject`,
 * `ban`, `delete`, `report`, `reports`, `appeal`, `ignore`, `block`) and then
 * renamed five other nouns' subcommands to keep `lint:subcommand-words` from
 * rising: *"you minted like a zillion new verbs … I give you the subcommand
 * note at least once a week."* They folded into `mod`, `conduct` and
 * `contacts ignore|block`. Nothing counted the flat verbs at commit, so the
 * plan's verb table reached review. This gate is the check that reaches every
 * wave agent at the moment it adds one.
 *
 * ## How to read a failure
 *
 * An institution's acts are SUBCOMMANDS of its noun (`house appoint`,
 * `job apply`, `mod mute`) — at most `verb subcommand target`. Fold the new
 * word under the noun that owns the act. A list a noun already keeps takes
 * that noun's subcommands (`contacts ignore`). ⛔ Never rename another noun's
 * subcommand to make room for a flat verb. A genuinely new flat verb is a
 * ceiling rise the owner approves, recorded beside the constant.
 */
import { resolve } from "path";
import { pathToFileURL } from "url";
import { CONTENT, commandViews, ratchet } from "./pack-roots";

/** Measured 2026-11-30 at master 8141b650d (after the moderation fold). */
export const TOP_LEVEL_VERBS_CEILING = 378;

/** Every distinct flat verb word, with the view(s) that declare it. */
export function census(contentDir: string = CONTENT): Map<string, string[]> {
  const words = new Map<string, string[]>();
  for (const v of commandViews(contentDir)) {
    const verbs = Array.isArray(v.doc.verbs) ? v.doc.verbs : [];
    for (const w of verbs) {
      if (typeof w !== "string") continue;
      const word = w.trim().toLowerCase();
      if (word === "") continue;
      const where = words.get(word) ?? [];
      where.push(`${v.pack}/${v.rel}`);
      words.set(word, where);
    }
  }
  return words;
}

function main(): void {
  const words = census();
  const findings = [...words.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([w, where]) => `${w}  (${where.join(", ")})`);
  const ok = ratchet(
    "check-top-level-verbs",
    "distinct flat verbs a player can type",
    words.size,
    TOP_LEVEL_VERBS_CEILING,
    findings,
    "⭐ An institution's acts are subcommands of its noun (`house appoint`,\n" +
      "  `mod mute`). Fold the new word under the noun that owns the act; never\n" +
      "  rename another noun's subcommand to make room. A genuinely new flat verb\n" +
      "  is a ceiling rise the owner approves — record it beside the constant.",
  );
  if (!ok) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}

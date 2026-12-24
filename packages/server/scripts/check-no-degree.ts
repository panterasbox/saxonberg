/**
 * check-no-degree — does any code read a PERSON's culture past the defaults
 * given when they were made?
 *
 * ## Why
 *
 * The no-degree rule (culture-slate; culture-language requirements § The
 * author's surface): a culture is where you were raised, and it gives you
 * three things at creation — a suggested name, a native language and a
 * starting seed that fades. After that NOTHING shows, ranks or gates by
 * culture: no "how Ninefold are you", no culture-locked verb, no bonus by
 * blood. The rule has no law text; this gate is its enforcement. A reader
 * that is not on the list below is a new way for the game to treat people
 * by where they come from, and it is refused before it ships.
 *
 * ## The three arms
 *
 *   (a) a call of `CultureApi.cultures()` — the door to the culture rows;
 *   (b) a reader of the `upbringing` key (a config's, a row's, the
 *       chronicle's — `.upbringing`, `'upbringing'`, `UPBRINGING_KEY`) or of
 *       a `culture:` tag (a string literal starting `culture:`);
 *   (c) a member named `*[Cc]ulture*` / `*[Uu]pbringing*` declared on a
 *       class, mixin or interface under `lib/{character,creature,npc,trait,
 *       belief}` — the person's own classes (a `getCulture()` on
 *       `Character` is exactly what the rule forbids).
 *
 * Comments are stripped first, so prose about culture never counts.
 *
 * ## The allowlist is the gate's own (a linter carries its own knowledge)
 *
 * Each `(file, arm)` that has sites is listed in {@link ALLOWED} with its
 * count and the reader it serves, from a CLOSED set: `enroll` (the name
 * suggestion and the upbringing at commit), `raiseIn` (the upbringing
 * itself), `seedUpbringing` (a Cast row's), `calendar` (the holiday lines),
 * `observes` (keeping a holiday), `guest-name` (the guest login's surname).
 * An unlisted `(file, arm)` fails; a count that ROSE fails; a count that
 * FELL is stale and fails too (lower the line — the census only shrinks,
 * or holds).
 *
 * ## Usage
 *
 *   pnpm lint:no-degree          # CI gate
 *   tsx scripts/check-no-degree.ts --list
 */

import { readFileSync, readdirSync, statSync, existsSync } from "fs";
import { join, dirname, relative } from "path";
import { fileURLToPath } from "url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = join(HERE, "..");
const MUD_DIR = join(SERVER_DIR, "src", "mud");
const CONTENT_DIR = join(SERVER_DIR, "..", "content");

export type Arm = "a" | "b" | "c";

/** The readers a culture may have — the closed set. */
export const READERS = ["enroll", "raiseIn", "seedUpbringing", "calendar", "observes", "guest-name"] as const;
export type Reader = (typeof READERS)[number];

export interface Allowed {
  /** Mud-relative path (`lib/npc/Cast.ts`), or `<pack>/src/...` for a pack. */
  file: string;
  arm: Arm;
  count: number;
  reader: Reader;
}

/** ⭐ Every culture reader there is (culture-language W3). The list only shrinks or holds. */
export const ALLOWED: readonly Allowed[] = [
  // enroll — the name suggestion, the hint, the config load and the commit's raiseIn.
  { file: "platform/idea/cmd/charactergen/EmbodyController.ts", arm: "a", count: 2, reader: "enroll" },
  { file: "platform/idea/cmd/charactergen/EmbodyController.ts", arm: "b", count: 9, reader: "enroll" },
  // the guest login's surname, from the config culture's bank.
  { file: "platform/idea/Login.ts", arm: "a", count: 1, reader: "guest-name" },
  { file: "platform/idea/Login.ts", arm: "b", count: 1, reader: "guest-name" },
  // raiseIn — the upbringing: the language, the deed, the seed.
  { file: "lib/character/Persona.ts", arm: "a", count: 1, reader: "raiseIn" },
  { file: "lib/character/Persona.ts", arm: "b", count: 5, reader: "raiseIn" },
  // seedUpbringing — a Cast row's authored upbringing, handed to raiseIn.
  { file: "lib/npc/Cast.ts", arm: "b", count: 5, reader: "seedUpbringing" },
  { file: "lib/npc/Cast.ts", arm: "c", count: 6, reader: "seedUpbringing" },
  // calendar — the holiday lines: every culture's holidays, from the index (D6).
  { file: "platform/idea/cmd/social/gathering/calendar/CalendarController.ts", arm: "a", count: 1, reader: "calendar" },
  // observes — keeping a holiday: the holiday's own culture, by the path its row names.
  { file: "lib/behavior/observes.ts", arm: "a", count: 1, reader: "observes" },
];

/** Arm (c)'s directories, mud-relative: a person's own classes. */
export const PERSON_DIRS = ["lib/character/", "lib/creature/", "lib/npc/", "lib/trait/", "lib/belief/"];

const ARM_A = /\bCultureApi\s*\.\s*cultures\s*\(\s*\)/g;
const ARM_B = /\.upbringing\b|['"`]upbringing['"`]|\bUPBRINGING_KEY\b|['"`]culture:/g;
const MEMBER_DECL =
  /^\s*(?:(?:public|private|protected|static|readonly|async|override|declare|abstract|get|set)\s+)*#?([A-Za-z_$][\w$]*)\s*[?!]?\s*[(:=<]/;
const CULTURE_NAME = /[Cc]ulture|[Uu]pbringing/;

/**
 * Remove `//` and `/* *\/` comments, keeping string and template literals
 * (and line breaks, so line numbers survive).
 */
export function stripComments(text: string): string {
  let out = "";
  let i = 0;
  let quote: string | null = null;
  while (i < text.length) {
    const ch = text[i]!;
    const next = text[i + 1];
    if (quote !== null) {
      out += ch;
      if (ch === "\\") {
        out += next ?? "";
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) {
        if (text[i] === "\n") out += "\n";
        i++;
      }
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") quote = ch;
    out += ch;
    i++;
  }
  return out;
}

/** The sites of each arm in one file's text. */
export function countArms(file: string, text: string): Record<Arm, number> {
  const code = stripComments(text);
  const a = (code.match(ARM_A) ?? []).length;
  const b = (code.match(ARM_B) ?? []).length;
  let c = 0;
  if (PERSON_DIRS.some((d) => file.startsWith(d))) {
    for (const line of code.split("\n")) {
      const m = MEMBER_DECL.exec(line);
      if (m && CULTURE_NAME.test(m[1]!)) c++;
    }
  }
  return { a, b, c };
}

export interface Finding {
  file: string;
  arm: Arm;
  listed: number;
  count: number;
}

export interface Classified {
  ok: Finding[];
  /** A `(file, arm)` with sites and no line. */
  unlisted: Finding[];
  /** A listed count that rose. */
  rose: Finding[];
  /** A listed count that fell (or no longer has sites). */
  stale: Finding[];
  /** A line whose reader is outside the closed set. */
  badReader: Allowed[];
}

/** The pure decision core. `files` carry mud-relative paths. */
export function classify(
  files: ReadonlyArray<{ file: string; text: string }>,
  allowed: readonly Allowed[] = ALLOWED,
): Classified {
  const out: Classified = { ok: [], unlisted: [], rose: [], stale: [], badReader: [] };
  const key = (file: string, arm: Arm): string => `${file}#${arm}`;
  const lines = new Map(allowed.map((x) => [key(x.file, x.arm), x]));
  for (const x of allowed) {
    if (!(READERS as readonly string[]).includes(x.reader)) out.badReader.push(x);
  }
  const seen = new Set<string>();
  for (const f of [...files].sort((p, q) => p.file.localeCompare(q.file))) {
    const counts = countArms(f.file, f.text);
    for (const arm of ["a", "b", "c"] as const) {
      const count = counts[arm];
      if (count === 0) continue;
      const k = key(f.file, arm);
      seen.add(k);
      const line = lines.get(k);
      const finding = { file: f.file, arm, listed: line?.count ?? 0, count };
      if (!line) out.unlisted.push(finding);
      else if (count > line.count) out.rose.push(finding);
      else if (count < line.count) out.stale.push(finding);
      else out.ok.push(finding);
    }
  }
  for (const x of allowed) {
    if (!seen.has(key(x.file, x.arm))) out.stale.push({ file: x.file, arm: x.arm, listed: x.count, count: 0 });
  }
  return out;
}

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "dist" || entry === "__tests__") continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith(".ts") && !entry.endsWith(".test.ts") && !entry.endsWith(".d.ts")) out.push(full);
  }
  return out;
}

/** Every kernel mud file and every pack's `src/`, with mud-relative (or `<pack>/src/…`) paths. */
export function scan(): Array<{ file: string; text: string }> {
  const out: Array<{ file: string; text: string }> = [];
  for (const full of walk(MUD_DIR)) {
    out.push({ file: relative(MUD_DIR, full).split("\\").join("/"), text: readFileSync(full, "utf8") });
  }
  if (existsSync(CONTENT_DIR)) {
    for (const pack of readdirSync(CONTENT_DIR).sort()) {
      const src = join(CONTENT_DIR, pack, "src");
      for (const full of walk(src)) {
        out.push({ file: `${pack}/src/${relative(src, full).split("\\").join("/")}`, text: readFileSync(full, "utf8") });
      }
    }
  }
  return out;
}

const ARM_WORDS: Record<Arm, string> = {
  a: "calls CultureApi.cultures()",
  b: "reads the upbringing key or a culture: tag",
  c: "declares a culture/upbringing member on a person's class",
};

function main(): void {
  const r = classify(scan());
  const total = r.ok.reduce((n, f) => n + f.count, 0);
  console.log(`check-no-degree: ${total} culture read site(s) in ${r.ok.length} listed (file, arm) pair(s).`);
  if (process.argv.includes("--list")) {
    for (const f of r.ok) console.log(`  ${f.file} (${f.arm}) ${f.count}`);
  }
  let failed = false;
  if (r.unlisted.length > 0 || r.rose.length > 0) {
    failed = true;
    console.error(
      "\ncheck-no-degree: a new reader of a person's culture. Nothing shows, ranks or gates by culture " +
        "past the creation-time defaults (name, native language, starting seed) — the no-degree rule. " +
        `The readers are: ${READERS.join(" · ")}.`,
    );
    for (const f of [...r.unlisted, ...r.rose]) {
      console.error(`  ✗ ${f.file} ${ARM_WORDS[f.arm]} (${f.listed} → ${f.count})`);
    }
  }
  if (r.stale.length > 0) {
    failed = true;
    console.error("\ncheck-no-degree: stale lines — lower or delete them in ALLOWED (scripts/check-no-degree.ts):");
    for (const f of r.stale) console.error(`  − ${f.file} (${f.arm}) ${f.listed} → ${f.count}`);
  }
  if (r.badReader.length > 0) {
    failed = true;
    console.error(`\ncheck-no-degree: a reader must be one of ${READERS.join(" · ")}:`);
    for (const x of r.badReader) console.error(`  ✗ ${x.file} (${x.arm}) "${x.reader}"`);
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1]?.includes("check-no-degree")) main();

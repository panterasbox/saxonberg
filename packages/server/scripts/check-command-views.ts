/**
 * ⭐⭐⭐ `lint:command-views` — **every command view validates against the
 * command schema, before anybody boots into it.**
 *
 * ## Why it ships first (controllers-are-io W0, D26)
 *
 * A view is a `command-view` DOCUMENT. The pack installer validates each
 * one at read (`PackLogic`'s `DOCUMENT_VALIDATORS` →
 * `CommandApi.validateCommandView`) and a single malformed view **fails
 * the whole pack** — so a sweep that touches hundreds of views (this
 * build's one-word and category sweeps) can break the platform install,
 * and once did. Until this gate the only reader was the boot.
 *
 * ## The two halves
 *
 * 1. **Schema (HARD, zero).** Every `cmd/**\/*.yaml` view under every pack's
 *    `content/` (the controller rows under `idea/cmd/` excluded, the shipped
 *    path rule) conforms to `src/mud/lib/command/command.schema.json`,
 *    compiled exactly as `commandSpecValidator()` compiles it (`ajv`,
 *    `allErrors: true`, `strict: false`), plus the one rule that validator
 *    adds by hand: every `opens_card` id is a real `CARD_IDS` entry.
 *    ⚠ The logic singleton cannot be imported by a script without booting
 *    the world (its module graph is the runtime), so the gate compiles the
 *    SAME schema file with the SAME options — the schema file is the one
 *    copy; the compile is two lines.
 * 2. **Category (HARD, zero since W6).** `category:` equals the view's
 *    `cmd/<category>/` directory (D24). ⚠ The domain-local views
 *    (`world/<sphere>/<locality>/cmd/<verb>.yaml`) sit in NO category
 *    directory, so "equal to its directory" has nothing to agree with
 *    there: they must declare a category some directory-sited view is in
 *    (command-spec.md § category).
 * 3. **Depth (HARD, zero since controller-liquidity W16).** A command is
 *    `verb target` or `verb subcommand target`, never deeper (owner rule
 *    2026-11-10). A subcommand stanza that declares `subcommands:` is
 *    named here by its own finding, before the schema trail would bury it
 *    (the schema refuses the key too — `additionalProperties: false` on
 *    `$defs.subcommand`). A non-diegetic verb that wants a second word
 *    takes a hyphenated compound NAME (`client-layout save <name>`), never
 *    a nested stanza. ⭐ The zero is structural: there is no ceiling to
 *    raise, because nesting is not a census being burned down — it was
 *    reversed.
 * 4. **The sleeper (HARD, zero since sleep W2, D4).** Asleep, the body is
 *    taken — so every view lists `requiresConscious` or `requiresAwake`
 *    (top level, or on every subcommand stanza), unless its category is
 *    one the body never enters ({@link SLEEP_EXEMPT_CATEGORIES}) or its
 *    verb is on the mind's list ({@link SLEEP_MIND_VERBS}, each with its
 *    reason). A verb added next month cannot silently work asleep.
 */

import { readFileSync } from "fs";
import { dirname, join, relative, resolve } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import Ajv, { type ValidateFunction } from "ajv";
import YAML from "yaml";
import { CARD_IDS } from "@saxonberg/types";
import { CONTENT } from "./pack-roots";
import { allViews } from "./check-verb-collisions";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCHEMA = join(HERE, "..", "src", "mud", "lib", "command", "command.schema.json");

/**
 * ⭐ Categories whose verbs are never the body's (sleep D4): the shell, the
 * author's tools, the system's own verbs, the stream, and the character's
 * own record (`charactergen` — enrollment, your chronicle and traits).
 */
export const SLEEP_EXEMPT_CATEGORIES: readonly string[] = [
  "shell", "author", "system", "stream", "charactergen",
];

/**
 * ⭐ The mind's verbs (sleep D4, S2): what a sleeper may still do, because
 * it needs no eyes, voice or hands. The aether (`dm` · `reply` · `chat`,
 * held by a phone, open through an implant); your own records and lists;
 * institutions you run through an app; `wake` itself.
 */
export const SLEEP_MIND_VERBS: Readonly<Record<string, string>> = {
  dm: "the aether — held by a phone, open through a tuner that needs no eyes",
  reply: "the aether",
  chat: "the aether",
  broadcast: "the aether, to an extent you hold",
  status: "your own presence line",
  who: "who is on the aether",
  score: "your own record",
  standing: "your own record",
  profile: "your own record",
  calendar: "your own diary",
  contacts: "your own lists",
  group: "your own lists",
  party: "your party, over the aether",
  notify: "your attention rules",
  forum: "the boards, over the aether",
  inbox: "your own inbox — what you were told, over the aether",
  notifications: "what your apps told you, over the aether — a phone's screen is refused by the line itself",
  messages: "your messages, over the aether, like `notifications`",
  poll: "a poll, over the aether — read, voted, asked (moved off `stream` at the court review)",
  subject: "a subject you own, over the aether",
  soul: "the emote catalogue (a list, not an emote)",
  spells: "the spells you know",
  map: "your memory of the ways",
  route: "planning from your map",
  apps: "the apps on your tuner",
  wallet: "your accounts, through an app",
  reserve: "a reserve's books, through an app",
  treasury: "a treasury's books, through an app",
  house: "the house app",
  office: "an office you hold, on the record",
  archive: "the archive's dashboard and log, read over the aether like the roster",
  government: "a government's record",
  title: "the title register",
  court: "the court's record — read, and (from the sign-in screen too) answered",
  bill: "the legislature's record — read, drafted, filed and argued over the aether, like the court",
  chamber: "the legislature's houses — read, and a Speaker's certification or hold, over the aether like `bill`",
  election: "the houses' elections — read, and a member's standing, closing count and ballot, over the aether like `bill`",
  power: "your own meter, on the utility's books",
  help: "the rulebook",
  cancel: "stopping what you are doing",
  wake: "waking is how a sleeper stops",
};

/** Does a parsed view refuse a sleeper — itself, or on every stanza? */
export function refusesSleeper(doc: unknown): boolean {
  const lists = (vs: unknown): boolean =>
    Array.isArray(vs) && vs.some((v) => typeof v === "string" && /\/requires(Conscious|Awake)$/.test(v));
  const d = doc as { validators?: unknown; subcommands?: Record<string, { validators?: unknown }> } | null;
  if (lists(d?.validators)) return true;
  const subs = d?.subcommands ? Object.values(d.subcommands) : [];
  return subs.length > 0 && subs.every((st) => lists(st?.validators));
}

/** W6 flipped this (D24): a category disagreement fails the gate. */
export const CATEGORY_REQUIRED = true;

let validator: ValidateFunction | null = null;

/** The schema compiled exactly as `CommandLogic.commandSpecValidator()` does. */
function compiled(): ValidateFunction {
  if (validator) return validator;
  const schema = JSON.parse(readFileSync(SCHEMA, "utf8")) as object;
  validator = new Ajv({ allErrors: true, strict: false }).compile(schema);
  return validator;
}

/** `null` when `view` conforms, else the error trail (the validator's own shape). */
export function schemaTrail(view: unknown): string | null {
  const validate = compiled();
  if (!validate(view)) {
    return (validate.errors ?? [])
      .map((e) => `  ${e.instancePath || "/"} ${e.message ?? ""}`)
      .join("\n");
  }
  const raw = (view as { opens_card?: unknown } | null)?.opens_card;
  const declared = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  for (const id of declared) {
    if (typeof id !== "string" || !(CARD_IDS as readonly string[]).includes(id)) {
      return `  /opens_card '${String(id)}' is not a card (known: ${CARD_IDS.join(", ")})`;
    }
  }
  return null;
}

/** The `cmd/<category>/` directory a view sits in, or null for a flat `cmd/<verb>.yaml`. */
export function categoryDirOf(address: string): string | null {
  const parts = address.split("/");
  const at = parts.lastIndexOf("cmd");
  if (at < 0 || parts.length - at - 1 < 2) return null;
  return parts[at + 1] ?? null;
}

export interface ViewFinding {
  file: string;
  detail: string;
}

export interface ViewsReport {
  views: number;
  schema: ViewFinding[];
  /** `category:` missing or not equal to its directory. */
  category: ViewFinding[];
  /** Views in no `cmd/<category>/` directory that name no real category. */
  noCategoryDir: ViewFinding[];
  /** Subcommand stanzas that nest a second level (must be none). */
  nested: ViewFinding[];
  /** Body verbs that would work asleep (sleep D4; must be none). */
  sleeper: ViewFinding[];
}

/** The stanzas of a parsed view that declare `subcommands:` of their own. */
export function nestedStanzas(doc: unknown): string[] {
  const subs = (doc as { subcommands?: unknown } | null)?.subcommands;
  if (subs === null || typeof subs !== "object") return [];
  return Object.entries(subs as Record<string, unknown>)
    .filter(([, st]) => st !== null && typeof st === "object" && "subcommands" in (st as object))
    .map(([name]) => name);
}

export function run(contentDir: string = CONTENT): ViewsReport {
  const views = allViews(contentDir);
  const report: ViewsReport = {
    views: views.length,
    schema: [],
    category: [],
    noCategoryDir: [],
    nested: [],
    sleeper: [],
  };
  const known = new Set(views.map((v) => categoryDirOf(v.path)).filter((d): d is string => d !== null));
  for (const { file, path } of views) {
    const rel = relative(contentDir, file);
    let doc: unknown;
    try {
      doc = YAML.parse(readFileSync(file, "utf8"));
    } catch (e) {
      report.schema.push({ file: rel, detail: `  / does not parse: ${(e as Error).message}` });
      continue;
    }
    for (const name of nestedStanzas(doc)) {
      report.nested.push({
        file: rel,
        detail: `subcommand '${name}' declares subcommands: — a command is \`verb subcommand target\`, never deeper`,
      });
    }
    {
      const verb = (doc as { verbs?: unknown[] } | null)?.verbs?.[0];
      const cat = (doc as { category?: unknown } | null)?.category;
      const exempt =
        (typeof cat === "string" && SLEEP_EXEMPT_CATEGORIES.includes(cat)) ||
        (typeof verb === "string" && verb in SLEEP_MIND_VERBS);
      if (!exempt && !refusesSleeper(doc)) {
        report.sleeper.push({
          file: rel,
          detail: `'${String(verb)}' works asleep — list requiresAwake (or requiresConscious), or name it on SLEEP_MIND_VERBS with its reason`,
        });
      }
    }
    const trail = schemaTrail(doc);
    if (trail !== null) report.schema.push({ file: rel, detail: trail });
    const dir = categoryDirOf(path);
    const declared = (doc as { category?: unknown } | null)?.category;
    if (dir === null) {
      if (typeof declared !== "string" || !known.has(declared)) {
        report.noCategoryDir.push({
          file: rel,
          detail:
            declared === undefined
              ? "no category:, and in no cmd/<category>/ directory"
              : `category: '${String(declared)}' is no view's directory`,
        });
      }
    } else if (declared !== dir) {
      report.category.push({
        file: rel,
        detail:
          declared === undefined
            ? `no category: (directory says '${dir}')`
            : `category: '${String(declared)}' but the directory says '${dir}'`,
      });
    }
  }
  return report;
}

function main(): void {
  const r = run();
  console.log(
    `check-command-views: ${r.views} view(s); schema ${r.schema.length} failure(s) (must be 0); ` +
      `category ${r.category.length} disagreement(s) + ${r.noCategoryDir.length} domain-local ` +
      `with no real category (${CATEGORY_REQUIRED ? "REQUIRED" : "warning"}); ` +
      `nested ${r.nested.length} (must be 0); sleeper ${r.sleeper.length} (must be 0).`,
  );
  let failed = false;
  if (r.sleeper.length > 0) {
    failed = true;
    console.error(
      `\ncheck-command-views: ✗ ${r.sleeper.length} body verb(s) would work asleep (sleep D4):\n`,
    );
    for (const f of r.sleeper) console.error(`  ✗ ${f.file}: ${f.detail}`);
  }
  if (r.nested.length > 0) {
    failed = true;
    console.error(
      `\ncheck-command-views: ✗ ${r.nested.length} nested subcommand(s) — a command is ` +
        "`verb target` or `verb subcommand target`, never deeper; a non-diegetic verb " +
        "takes a hyphenated compound name instead (command-spec.md § depth):\n",
    );
    for (const f of r.nested) console.error(`  ✗ ${f.file}: ${f.detail}`);
  }
  if (r.schema.length > 0) {
    failed = true;
    console.error(
      `\ncheck-command-views: ✗ ${r.schema.length} view(s) do not conform to the command schema — ` +
        `the pack installer would refuse the WHOLE pack at boot:\n`,
    );
    for (const f of r.schema) console.error(`  ✗ ${f.file}\n${f.detail}`);
  }
  if (CATEGORY_REQUIRED && r.category.length + r.noCategoryDir.length > 0) {
    failed = true;
    console.error(`\ncheck-command-views: ✗ category: must equal the view's cmd/<category>/ directory:\n`);
    for (const f of [...r.category, ...r.noCategoryDir]) console.error(`  ✗ ${f.file}: ${f.detail}`);
  }
  if (failed) process.exit(1);
  console.log("check-command-views: ✔");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}

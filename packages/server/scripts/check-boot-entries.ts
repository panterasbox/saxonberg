/**
 * check-boot-entries — ⭐⭐ **the ratchet on what loads at boot.**
 *
 * The rule (the scan sweep, 2026-10-14): *content loads when a player's
 * act forces it, by following authored references from what is already
 * loaded — never by search, and never at boot unless the reason is
 * written down and holds.* A pack's manifest `boot:` list is the one place
 * content can load with no act at all, so it is the list this gate holds.
 *
 * When the gate landed there were **128** entries across 16 packs, and
 * most were there for one reason: *a synchronous / live-only read cannot
 * find it otherwise* — a business advertising an opening, a catalogue a
 * reader expects warm, a species whose sentience gate failed open. That
 * reason is not a reason to boot; it is a reference pointing the wrong
 * way, and the sweep flipped each one (a place names what stands with it;
 * a holder loads what it is made of; a dictionary warms on first use).
 *
 * What legitimately stays booted:
 *
 *   - the engine's own wardens and registries (they arm timers, hold the
 *     money anchor, keep the sanctioned index — `/platform/…`, `/stuff/…`);
 *   - the houses and premises whose NPCs act while nobody is present —
 *     the unobserved economy, which this build deliberately does not
 *     touch (→ `docs/slates/society/unobserved-economy-slate.md`).
 *
 * Three clauses:
 *
 *   (a) the TOTAL is a ceiling that may fall and never rise;
 *   (b) every entry carries a non-empty `reason`;
 *   (c) every entry whose template is CONTENT — under `/world/`,
 *       `/trade/`, `/corpo/`, `/guild/` or `/compact/` — cites `unobserved-economy`
 *       in its reason. A world row booted for any other reason is exactly
 *       what the sweep removed. The count of entries that do not is its
 *       own ratchet ({@link UNCITED_CONTENT_CEILING}), driven to zero.
 *
 * Usage:
 *   tsx scripts/check-boot-entries.ts          # CI gate
 *   tsx scripts/check-boot-entries.ts --list   # the roster, by pack
 */

import { readFileSync, readdirSync, existsSync } from "fs";
import { join } from "path";
import YAML from "yaml";
import { CONTENT } from "./pack-roots";

/** ⚠ A fact about the past: the roster the day the gate landed. */
export const CENSUS_AT_LANDING = { entries: 128, uncited: 71 };

/**
 * ⭐ The total ceiling. It may fall, never rise.
 *
 * ⚠ It read 79 for one wave and is 83 — a correction inside the build
 * that landed the gate, not a rise: W1 unbooted the Hearthworks and
 * tailor houses as advertising-only, and the drive found both run a
 * par-sheet `restocks` beat with nobody present (the hall board had no
 * work at world start). By the requirements' own rule they are the
 * unobserved economy's, so they and their rooms stay booted.
 *
 * ⚠ 83 → 85 on 2026-10-17, approved by the owner (storage-and-ice D22,
 * recorded in its plan and in the repair build's § Parallel builds): the
 * Hollow Mere ice company and its icehouse house. The crew works the ice
 * and the house hand keeps the house with nobody present, and the stack
 * melts by its own physics — the unobserved economy, both `reason`s say
 * so. No sibling build adds a boot entry.
 *
 * ⭐ 85 → 84 on 2026-11-09 (broadcast-ready W0): the `StreamState`
 * singleton retired — the stream is state on each streamer's own body
 * now, loaded with them, so nothing about it boots.
 */
/*
 * ⭐ 85 → 82 by the documents path-identity build (W1): the recipe,
 * archetype and blueprint dictionaries load on first use through
 * `StuffApi.singleton` (whose `onCreate` warms them), never at boot.
 */
/* 82 → 81 (documents W4): the placement catalogue is gone — a host's
 * placements load with it, the kernel's three with every place. */
/* 81 → 80 (documents W4): the topic vocabulary loads with the message
 * pipeline's first scene (D13), never at boot. */
/* 80 → 78 (documents W5a): the corpo/brand and government dictionaries load
 * when a holder that cites one does, never at boot. */
/* 78 → 76 (documents W5b): the discipline dictionary loads with a
 * character's first band read; −1 more on the merge with master (the
 * broadcast build's StreamState retired, 85 → 84 there). */
/* 67 → 37 (lazy-places W-B1): the test world's premises are staged by their
 * zones' own rows, and a house stands with its premises. */
export const BOOT_ENTRY_CEILING = 37; // floor W2: SubjectCatalogue loads per path, on use. Was 69. // load-on-use W8: materials load per row by the holder, the relation, the act and the restore door. Was 70 (W6: conditions load with the first body)

/**
 * ⭐ Content entries whose reason does not cite the unobserved economy —
 * the burn-down clause (c) drives to zero.
 */
export const UNCITED_CONTENT_CEILING = 0;

/** The roots whose rows are CONTENT rather than the engine's own. */
export const CONTENT_ROOTS = ["/world/", "/trade/", "/goods/", "/corpo/", "/guild/", "/compact/"];

/** The phrase a kept content entry's reason must carry. */
export const ECONOMY_CITATION = "unobserved-economy";

export interface BootEntry {
  pack: string;
  template: string;
  role: string | null;
  reason: string;
}

/** Every `boot:` entry of every pack under `contentDir`. */
export function bootEntries(contentDir: string = CONTENT): BootEntry[] {
  const out: BootEntry[] = [];
  if (!existsSync(contentDir)) return out;
  for (const pack of readdirSync(contentDir).sort()) {
    const manifest = join(contentDir, pack, "pack.yaml");
    if (!existsSync(manifest)) continue;
    const doc = YAML.parse(readFileSync(manifest, "utf8")) as {
      boot?: Array<Record<string, unknown>>;
    } | null;
    for (const e of doc?.boot ?? []) {
      if (!e || typeof e !== "object") continue;
      out.push({
        pack,
        template: String(e.template ?? ""),
        role: typeof e.role === "string" ? e.role : null,
        reason: typeof e.reason === "string" ? e.reason.trim() : "",
      });
    }
  }
  return out;
}

export function isContentEntry(e: BootEntry): boolean {
  return CONTENT_ROOTS.some((r) => e.template.startsWith(r));
}

export function citesEconomy(e: BootEntry): boolean {
  return e.reason.includes(ECONOMY_CITATION);
}

export interface BootFindings {
  total: number;
  uncited: BootEntry[];
  problems: string[];
}

export function check(
  entries: BootEntry[],
  ceilings = { total: BOOT_ENTRY_CEILING, uncited: UNCITED_CONTENT_CEILING },
): BootFindings {
  const problems: string[] = [];
  if (entries.length > ceilings.total) {
    problems.push(
      `(a) ${entries.length} boot entries, ceiling ${ceilings.total}. A boot ` +
        `entry is content loaded with no act at all. If a reader cannot find ` +
        `the thing live, the reference points the wrong way: let the place ` +
        `load it (the location graph's attachments), declare it a ` +
        `constituent of its holder, or warm ` +
        `the dictionary on first use. See docs/lint-family.md.`,
    );
  }
  for (const e of entries) {
    if (!e.reason) {
      problems.push(`(b) ${e.pack}: '${e.template}' has no reason`);
    }
  }
  const uncited = entries.filter((e) => isContentEntry(e) && !citesEconomy(e));
  if (uncited.length > ceilings.uncited) {
    problems.push(
      `(c) ${uncited.length} content entries do not cite ` +
        `'${ECONOMY_CITATION}', ceiling ${ceilings.uncited}. A world row stays ` +
        `booted only because its NPCs act while nobody is present — say so, ` +
        `and point at docs/slates/society/unobserved-economy-slate.md. ` +
        `Newest: ${uncited.slice(-3).map((e) => e.template).join(", ")}`,
    );
  }
  return { total: entries.length, uncited, problems };
}

function main(): void {
  const entries = bootEntries();
  if (process.argv.includes("--list")) {
    for (const e of entries) {
      const flag = isContentEntry(e) && !citesEconomy(e) ? "  ⚠" : "";
      console.log(`${e.pack.padEnd(22)} ${e.template}${flag}\n${" ".repeat(23)}${e.reason}`);
    }
    return;
  }
  const r = check(entries);
  if (r.problems.length > 0) {
    console.error(`\n[check-boot-entries — ERROR]\n`);
    for (const p of r.problems) console.error(`  ${p}`);
    process.exit(1);
  }
  const slack =
    r.total < BOOT_ENTRY_CEILING || r.uncited.length < UNCITED_CONTENT_CEILING
      ? ` — ratchet down to ${r.total}/${r.uncited.length}`
      : "";
  console.log(
    `check-boot-entries: ${r.total}/${BOOT_ENTRY_CEILING} boot entries; ` +
      `${r.uncited.length}/${UNCITED_CONTENT_CEILING} content entries without ` +
      `an unobserved-economy reason${slack}.`,
  );
}

if (process.argv[1] && /check-boot-entries\.ts$/.test(process.argv[1])) main();

/**
 * check-restrooms — ⭐⭐ **does every indoor place answer *where do you go
 * here*, and can the count of those that do not only fall?**
 *
 * ## Why
 *
 * Every body that eats and drinks produces waste (sanitation), and every
 * indoor place answers where it goes (requirements § Where you go; D15):
 * a restroom door here, an elsewhere's words, or `none` — on its
 * premises' title claim (review R1d): the place's own `amenitiesAt:`
 * entry, or the `amenities:` of the claim over it or a parent parcel. The check demands an ANSWER, not a
 * restroom: `none` passes. A place that says nothing reads to a player as
 * *There's no restroom here.* with no nearest, which is honest but silent
 * about whether an author decided it.
 *
 * ⭐ A **ceiling at today's count** (the owner, 2026-12-21: *"ceiling it,
 * content build drives it to zero"*): the next content build answers every
 * launch-world place and lowers it to zero. Census, then ratchet
 * (docs/lint-family.md).
 *
 * ## What counts
 *
 * A place row (its effective class extends a location root) is INDOOR when
 * its class roofs by default (a `roofDefaults()` override in its ancestry —
 * a room) or its effective row declares a roof that is not `none`. A kind
 * (`abstract: true`) and an `Offstage` are no place.
 *
 * It is ANSWERED when any of:
 *  - a manifest's `amenitiesAt:` entry for its path declares `restroom` —
 *    `none`, an elsewhere, or `{ via: <name> }` naming one of its own
 *    `exits:` entries (a restroom door, staged or drop-in; a `via` naming
 *    no entry answers nothing — the row is the door's only witness);
 *  - the longest-prefix claim over its path, or a `parentParcel` above
 *    it, declares `amenities.restroom` (the `ParcelApi.amenityOf` walk);
 *  - it is born with a toilet — a `props:` entry whose class is a
 *    `Toilet`, or one born with one (a stall) — a restroom answers itself.
 *
 * ## Usage
 *
 *   pnpm lint:restrooms            # the gate
 *   pnpm lint:restrooms --report   # every unanswered indoor place
 */

import { readFileSync, readdirSync, existsSync } from "fs";
import { join } from "path";
import YAML from "yaml";
import {
  extendsAny,
  packSources,
  packSrcFiles,
  classPathOfFile,
  inheritanceIndex,
  effectiveRows,
  ratchet,
  MUD,
  CONTENT,
  type PackSource,
  type EffectiveRowEntry,
} from "./pack-roots";

/**
 * ⭐ Indoor places that answer nothing, today — a ceiling that may fall and
 * may never rise. The next content build drives it to zero. 147 → 144 at
 * sanitation W8: the lounge's rooms answer (the restroom is downstairs).
 * 144 → 143: the cobbler's shop moved into the testbed, where it says `none`.
 */
export const UNANSWERED_CEILING = 143;

/** The kernel's location roots (the `check-location-graph` list). */
const LOCATION_ROOTS = [
  "/lib/stuff/Place",
  "/platform/place/Location",
  "/platform/place/Locale",
  "/platform/place/PersistentLocation",
  "/lib/place/Location",
  "/lib/place/SphericalLocation",
  "/platform/place/SphericalLocation",
  "/platform/place/SphericalLocale",
];

/** The bowl on a drain. */
const TOILET = "/platform/thing/Toilet";

/** The need this gate asks about. */
const NEED = "restroom";

function walk(dir: string, out: string[] = []): string[] {
  try {
    for (const f of packSrcFiles(dir)) out.push(f);
  } catch {
    // no such tree: a pack with no src/
  }
  return out;
}

/** The classes that declare their own roof — derived (the `lint:biome-sky` rule). */
function roofDeclaringClasses(sources: readonly PackSource[]): string[] {
  const files = [...walk(MUD), ...sources.flatMap((s) => walk(s.srcDir))];
  const out: string[] = [];
  for (const file of files) {
    if (file.endsWith("lib/biome/Atmospheric.ts")) continue;
    const src = readFileSync(file, "utf8");
    if (!/\boverride\s+roofDefaults\s*\(|public\s+roofDefaults\s*\(/.test(src)) continue;
    const cp = classPathOfFile(file, sources);
    if (cp) out.push(cp);
  }
  return out;
}

/** A `props:` entry's template path (a bare path, or the object form's `template`). */
function propPath(entry: unknown): string | null {
  if (typeof entry === "string") return entry;
  if (entry && typeof entry === "object") {
    const t = (entry as { template?: unknown }).template;
    return typeof t === "string" ? t : null;
  }
  return null;
}

/** One title claim's amenity half, as a manifest authors it. */
interface Claim {
  extent: string;
  parentParcel?: string;
  amenities?: Record<string, unknown>;
  amenitiesAt?: Record<string, Record<string, unknown>>;
}

/** Every title claim across every pack manifest (the `check-water-posture` reader). */
function claims(): Claim[] {
  const out: Claim[] = [];
  if (!existsSync(CONTENT)) return out;
  for (const pack of readdirSync(CONTENT)) {
    const manifest = join(CONTENT, pack, "pack.yaml");
    if (!existsSync(manifest)) continue;
    const title = (YAML.parse(readFileSync(manifest, "utf8")) as { requires?: { title?: unknown } } | null)?.requires
      ?.title;
    if (!Array.isArray(title)) continue;
    for (const c of title as Claim[]) if (c && typeof c.extent === "string") out.push(c);
  }
  return out;
}

/**
 * Does this record declare the need — `none`, an elsewhere, or a way it
 * names? A `via` counts only when it names one of the row's own `exits:`
 * entries (a premises' record has none, and its loader refuses `via`).
 */
function declares(record: Record<string, unknown> | undefined, exits?: unknown): boolean {
  if (!record || typeof record !== "object" || Array.isArray(record)) return false;
  const decl = record[NEED];
  if (decl === undefined) return false;
  if (decl === null || typeof decl !== "object") return true;
  const via = (decl as { via?: unknown }).via;
  if (via === undefined) return true;
  return typeof via === "string" && !!exits && typeof exits === "object" && !Array.isArray(exits) &&
    Object.prototype.hasOwnProperty.call(exits, via);
}

export interface Census {
  unanswered: string[];
  indoor: number;
}

export function census(): Census {
  const sources = packSources();
  const roofed = roofDeclaringClasses(sources);
  const rows = effectiveRows(inheritanceIndex(), { includeAbstract: true });
  const byPath = new Map<string, EffectiveRowEntry>();
  for (const r of rows) byPath.set(r.path, r);
  const is = (cls: string | null, roots: readonly string[]): boolean =>
    cls !== null && extendsAny(cls, roots, 0, sources);

  const byExtent = new Map<string, Claim>();
  const placeEntries = new Map<string, Record<string, unknown>>();
  for (const c of claims()) {
    if (!byExtent.has(c.extent)) byExtent.set(c.extent, c);
    for (const [place, record] of Object.entries(c.amenitiesAt ?? {})) placeEntries.set(place, record);
  }

  /** Born with a toilet: a toilet prop, or a prop born with one (a stall). */
  const bornWithToilet = (data: Record<string, unknown>, depth = 0): boolean => {
    const props = Array.isArray(data.props) ? data.props : [];
    for (const entry of props) {
      const p = propPath(entry);
      const row = p !== null ? byPath.get(p) : undefined;
      if (!row) continue;
      if (is(row.class, [TOILET])) return true;
      if (depth < 2 && bornWithToilet(row.data, depth + 1)) return true;
    }
    return false;
  };

  /** The claim over `path` (longest prefix), or a parent parcel above it, declares the need. */
  const premisesAnswers = (path: string): boolean => {
    const segs = path.split("/").filter(Boolean);
    let claim: Claim | undefined;
    for (let i = segs.length; i > 0 && !claim; i--) claim = byExtent.get("/" + segs.slice(0, i).join("/"));
    const seen = new Set<string>();
    while (claim) {
      if (declares(claim.amenities)) return true;
      const parent = claim.parentParcel;
      if (parent === undefined || seen.has(parent)) break;
      seen.add(parent);
      claim = byExtent.get(parent);
    }
    return false;
  };

  const unanswered: string[] = [];
  let indoor = 0;
  for (const r of rows) {
    if (r.raw.abstract === true) continue;
    if (!is(r.class, LOCATION_ROOTS)) continue;
    if (is(r.class, ["/platform/place/Offstage"])) continue;
    const roof = r.data.roof;
    const roofs = is(r.class, roofed) || (roof !== undefined && roof !== null && roof !== "none");
    if (!roofs) continue;
    indoor++;
    if (declares(placeEntries.get(r.path), r.data.exits) || bornWithToilet(r.data) || premisesAnswers(r.path)) continue;
    unanswered.push(r.path);
  }
  unanswered.sort();
  return { unanswered, indoor };
}

function main(): void {
  const { unanswered, indoor } = census();
  if (process.argv.includes("--report")) {
    console.log(`// ${unanswered.length} of ${indoor} indoor place(s) answer nothing`);
    for (const p of unanswered) console.log(`  ${p}`);
    return;
  }
  const held = ratchet(
    "check-restrooms",
    `indoor places that do not answer where you go (of ${indoor})`,
    unanswered.length,
    UNANSWERED_CEILING,
    unanswered.map(
      (p) =>
        `${p}: answers nothing — on its premises' title claim, author ` +
        `\`amenities: { restroom: none }\` or \`{ elsewhere: "<words>" }\` (or ` +
        `on a parent parcel's), an \`amenitiesAt:\` entry for it — \`none\`, an ` +
        `elsewhere or a restroom door it has (\`{ via: <its exits: entry> }\`) — or a toilet`,
    ),
    "A new indoor place says where you go from birth (sanitation D15); the count only falls.",
  );
  if (!held) process.exit(1);
}

if (process.argv[1] && /check-restrooms\.ts$/.test(process.argv[1])) main();

/**
 * check-location-graph — ⭐⭐ **is the world's shape sound, before
 * anybody boots it?**
 *
 * The five things `location-graph-slate` says must be true of the graph,
 * checked over the ROWS ON DISK. That ordering is the point: the worst
 * failure in this family is a **dangling exit, which is a boot crash**
 * (`Exitable._applyExitSpec` → `StuffApi.singleton` →
 * *Template not found*), and an author who learns about it from a boot
 * crash learns it at the worst possible moment, from a stack trace that
 * names the framework rather than their row. A file-level gate tells
 * them the row and the direction before any process starts.
 *
 * ⭐ **The rules live in `lib/place/GraphInvariants.ts`, not here.**
 * `NavigationLogic.checkGraph` runs the same instance over the projected
 * nodes at runtime, so a CMS save answers in the same request. Two
 * copies would drift, and a gate and a runtime check disagreeing about
 * what a dangling exit is reads as neither of them being wrong.
 *
 * ⚠⚠ **A place is derived, never listed.** A row is a place iff its
 * effective class extends a Location root AND composes `SingletonMixin`
 * — *one row IS one place*. Every other location row is a **KIND**,
 * minted many times through a warren or a programme, and is not a node.
 * The derivation walks the class file through mixin calls
 * (`pack-roots.extendsAny`), so a pack's own room class is found; an
 * enumerated list here would silently stop seeing them, which is how a
 * gate becomes a gate-shaped comment.
 *
 * ⚠ And **place rows are NOT all under a `/place/` segment** —
 * `/world/terminus/city/counting-houses/banking-hall`,
 * `/world/terminus/city/general-store/shop-floor` and
 * `/world/terminus/city/mayfield-row/seznick-house/corridor` predate the path
 * pattern. Enumerating by path infix would skip them. By class, always.
 *
 * ⭐ **Census-then-ratchet for the three question rules.** A one-way
 * passage is legitimate content and an author must be able to ship one,
 * so plain asymmetry, a one-sided cross-zone edge and an unreachable
 * room are COUNTED against ceilings that may fall and never rise. The
 * three error rules have no ceiling: they are not questions.
 *
 * CI-gating; self-enrolls, because `lint:family` derives its roster from
 * `package.json`.
 */

import { readFileSync, existsSync, readdirSync, statSync } from "fs";
import { join, dirname, relative } from "path";
import { fileURLToPath } from "url";
import { pathToFileURL } from "url";
import { resolve } from "path";
import YAML from "yaml";
import {
  CONTENT,
  SERVER_SRC,
  classFileOf,
  composesMixin,
  effectiveRow,
  isAbstractRow,
  extendsAny,
  inheritanceIndex,
  packSources,
  type InheritanceIndex,
  type TemplateRow,
} from "./pack-roots";
import {
  GRAPH_RULES,
  GraphInvariants,
  type GraphEdge,
  type GraphFinding,
  type GraphNode,
  type GraphRule,
} from "../src/mud/lib/place/GraphInvariants";

const EXIT_ON_FINDINGS = true; // CI-gating

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * The kernel's location roots. A pack's own room class extends one of
 * these and the walk finds it; the two `lib/` spellings are both live
 * (the abstract base and its concrete twin share a name).
 */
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

/** The kernel's spatial-zone roots — derived onward, never listed. */
const ZONE_ROOTS = [
  "/platform/idea/zone/CartesianZone",
  "/platform/idea/zone/SphericalZone",
];

/**
 * ⚠ Today's counts, as ceilings — **measured, not guessed**. They may
 * FALL and never rise. A ceiling set above the real number is a hole in
 * the ratchet, which is this family's documented failure mode (*gates
 * ship broken and silently pass*), so these are exactly what the first
 * run reported on 2026-10-05.
 *
 * ⚠⚠ **`unreachable-from-entrance` has false positives BY
 * CONSTRUCTION, and that is why it is a census rather than an error.**
 * This gate reads rows, and **code-installed exits are not in rows** —
 * a warren's hub exits, a `DormDoor`, a `FloorStairExit` are all wired
 * in TypeScript. So a zone reached only through a code-installed door
 * reads as having no entrance. Eleven of the thirteen are that: trade
 * venue interiors and locality cellars. The rule still earns its place,
 * because the count may not GROW — a genuinely orphaned new room shows
 * up as a rise — and because the real finding in the first run (the
 * `destination-is-a-kind` pair) was news. (The market's OFFSTAGE was the
 * other "finding": an Offstage is unreachable BY ITS INVARIANT, so it is
 * no longer a node — 13 → 12, repair W5.)
 */
export const CEILINGS: Readonly<Record<GraphRule, number | null>> = {
  "dangling-destination": null, // an error: no ceiling, ever
  "bidirectional-authored": null,
  "published-into-unpublished": null,
  "cross-zone-one-sided": 1,
  "unreachable-from-entrance": 11,
  "asymmetric-edge": 4,
  "destination-is-a-kind": 0,
};

/** Is this row's effective class a place-or-kind location at all? */
function isLocationClass(classPath: string): boolean {
  return extendsAny(classPath, LOCATION_ROOTS);
}

/** Is this row's effective class a spatial zone? */
function isZoneClass(classPath: string): boolean {
  return extendsAny(classPath, ZONE_ROOTS);
}

/** One place per row: the `SingletonMixin` test. */
function isSingletonClass(classPath: string): boolean {
  return composesMixin(classPath, "SingletonMixin", packSources());
}

/** `[dir, edge]` for every authored exit on a row's effective data. */
function edgesOf(data: Record<string, unknown>): GraphEdge[] {
  const raw = data.exits;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const out: GraphEdge[] = [];
  for (const [dir, spec] of Object.entries(raw as Record<string, unknown>)) {
    if (!spec || typeof spec !== "object") continue;
    const s = spec as Record<string, unknown>;
    const dest = typeof s.destination === "string" ? s.destination : null;
    out.push({
      dir,
      to: dest,
      toPath: dest,
      ...(s.bidirectional === undefined ? {} : { bidirectional: s.bidirectional === true }),
      ...(s.oneWay === true ? { oneWay: true } : {}),
    });
  }
  return out;
}

/** The nearest ancestor path of `path` that is a zone row. */
function zoneOf(path: string, zoneRows: ReadonlySet<string>): string | null {
  const segs = path.split("/").filter(Boolean);
  for (let i = segs.length; i > 0; i--) {
    const candidate = "/" + segs.slice(0, i).join("/");
    if (zoneRows.has(candidate)) return candidate;
  }
  return null;
}

/**
 * `published` per extent, from every pack's `requires.title[]`. Absent
 * means published: `lint:untitled` already forbids shipping an untitled
 * path, and a claim that says nothing about publication is live content.
 */
function publishedByExtent(): Map<string, boolean> {
  const out = new Map<string, boolean>();
  for (const pack of packSources()) {
    const manifest = join(pack.srcDir, "..", "pack.yaml");
    if (!existsSync(manifest)) continue;
    let raw: unknown;
    try {
      raw = YAML.parse(readFileSync(manifest, "utf8"));
    } catch {
      continue;
    }
    const claims = (raw as { requires?: { title?: unknown } })?.requires?.title;
    if (!Array.isArray(claims)) continue;
    for (const claim of claims) {
      if (!claim || typeof claim !== "object") continue;
      const c = claim as { extent?: unknown; published?: unknown };
      if (typeof c.extent !== "string") continue;
      out.set(c.extent, c.published !== false);
    }
  }
  return out;
}

/** The longest claimed extent covering `path`, and its published flag. */
function publishedAt(path: string, claims: ReadonlyMap<string, boolean>): boolean {
  let best: string | null = null;
  for (const extent of claims.keys()) {
    if (path === extent || path.startsWith(extent + "/")) {
      if (best === null || extent.length > best.length) best = extent;
    }
  }
  return best === null ? true : (claims.get(best) ?? true);
}

/**
 * Every travel stop's arrival room — read as DATA, by field name
 * (`seatIn`), because the kernel names no pack class. A stop is an
 * entrance to its zone: you can arrive there without walking in.
 *
 * ⭐ A console in a booth (alpha-places D1) names its street all the same: the
 * rider arrives inside the booth and steps out onto it.
 */
function travelSeats(rows: ReadonlyMap<string, TemplateRow>): Set<string> {
  const out = new Set<string>();
  for (const row of rows.values()) {
    const data = (row.raw.data ?? {}) as Record<string, unknown>;
    if (typeof data.seatIn === "string" && Array.isArray(data.routes)) {
      out.add(data.seatIn);
    }
  }
  return out;
}

/**
 * ⭐ Every expanse node's landing — read as DATA, by field name, the
 * `seatIn` way (maritime): a node row carrying `kind: place | passage`
 * and a `destination` names the room behind a point on a sea, and you
 * arrive in that room by setting a course and going `ashore`, which is a
 * code-resolved edge no row can show. So the landing is an entrance to
 * its zone exactly as a travel stop is.
 */
function seaLandings(rows: ReadonlyMap<string, TemplateRow>, idx: InheritanceIndex): Set<string> {
  const out = new Set<string>();
  for (const row of rows.values()) {
    const data = (row.raw.data ?? {}) as Record<string, unknown>;
    if (typeof data.destination !== "string") continue;
    // ⭐ A node that states no `kind` has its class's default (`passage`) —
    // a row states only what is its own (agent-rows review).
    const cls = effectiveRow(row.path, rows, idx.rules).class;
    const kind = data.kind ?? (cls ? idx.rules(cls).get("kind")?.default : undefined);
    if (kind === "place" || kind === "passage") {
      out.add(data.destination);
    }
  }
  return out;
}

/**
 * ⭐ The places a river's LINE hands people into (the river build): every
 * place a watercourse row names in its `places:` — a stream below a quay,
 * a gorge pool, a towpath. The line is a way in that no row's `exits:`
 * holds (it is worked out against the river when it is taken), exactly as
 * a sea's landings are, so a river place is an entrance.
 */
function riverLandings(rows: ReadonlyMap<string, TemplateRow>): Set<string> {
  const out = new Set<string>();
  for (const row of rows.values()) {
    const data = (row.raw.data ?? {}) as Record<string, unknown>;
    if (!String(row.raw.class ?? "").endsWith("/idea/Watercourse") || !Array.isArray(data.places)) continue;
    for (const p of data.places) if (typeof p === "string") out.add(p);
  }
  return out;
}

/**
 * ⭐ Every ship's entrance — read as DATA, by field name: a
 * row with an `entrance` and a frame to be on (`expanse` or `line`) is a
 * craft, and her deck is boarded by a way NAMED FOR HER that the ship puts
 * on whatever landing she is made fast at (`BerthExit`) — a code-resolved
 * edge no row can show, exactly as a sea's landings are. So her entrance is
 * an entrance to her zone.
 */
function shipEntrances(rows: ReadonlyMap<string, TemplateRow>): Set<string> {
  const out = new Set<string>();
  for (const row of rows.values()) {
    const data = (row.raw.data ?? {}) as Record<string, unknown>;
    if (typeof data.entrance === "string" && (typeof data.expanse === "string" || typeof data.line === "string")) {
      out.add(data.entrance);
    }
  }
  return out;
}

/** The default start location, which is an entrance wherever it lies. */
function defaultStart(): string | null {
  const file = join(SERVER_SRC, "mud", "lib", "config", "AppSettings.ts");
  if (!existsSync(file)) return null;
  const m = /defaultStartLocation[^=]*=\s*['"]([^'"]+)['"]/.exec(
    readFileSync(file, "utf8"),
  );
  return m?.[1] ?? null;
}

export interface GraphScan {
  nodes: GraphNode[];
  kinds: Set<string>;
  findings: GraphFinding[];
}

/** Build the graph from the rows on disk and run the invariants. */
export function scanLocationGraph(idx: InheritanceIndex = inheritanceIndex()): GraphScan {
  // ⚠⚠ `idx.rules` is not decoration. Without it `effectiveRow` merges
  // EVERY field with `replace`, so a child row replaces its parent's
  // lists rather than substituting by entry. Measured when this was
  // fixed: zero rows read differently today, because `exits` declares
  // `inherit: 'never'` and no place row inherits one — but the next
  // row that does would have been read wrong, silently. The helper's
  // own header warns about this exact failure and three of its four
  // callers already passed the rules; this was the fourth.
  const rows = idx.rows;
  const claims = publishedByExtent();
  const seats = travelSeats(rows);
  const landings = seaLandings(rows, idx);
  for (const p of riverLandings(rows)) landings.add(p);
  for (const p of shipEntrances(rows)) landings.add(p);
  const start = defaultStart();

  const zoneRows = new Set<string>();
  const places: Array<{ row: TemplateRow; data: Record<string, unknown> }> = [];
  const kinds = new Set<string>();

  for (const row of rows.values()) {
    const eff = effectiveRow(row.path, rows, idx.rules);
    if (!eff.class) continue;
    if (isZoneClass(eff.class)) {
      zoneRows.add(row.path);
      continue;
    }
    if (!isLocationClass(eff.class)) continue;
    // ⭐ An abstract row is a KIND of place a row extends — a construction
    // kind, a building's premises — never a node; an exit naming one is
    // dangling (place-rows D1, the runtime registry's rule).
    if (isAbstractRow(row.path, rows)) continue;
    // ⭐ An OFFSTAGE is not a place in the walkable graph: it is a holding
    // room a roster parks off-shift cast in, and its one invariant is that
    // NOTHING leads there (`OffstageMixin` — never `Exitable`). Counting
    // it made every venue with an offstage an "unreachable room" — a
    // finding by construction (repair W5, 2026-10-17; the market's was the
    // first, called news in the first run).
    if (composesMixin(eff.class, "OffstageMixin", packSources())) continue;
    if (isSingletonClass(eff.class)) places.push({ row, data: eff.data });
    else kinds.add(row.path);
  }

  const nodes: GraphNode[] = places.map(({ row, data }) => {
    const edges = edgesOf(data);
    const zone = zoneOf(row.path, zoneRows);
    return {
      identity: row.path,
      template: row.path,
      zone,
      address: typeof data._address === "string" ? data._address : null,
      published: publishedAt(row.path, claims),
      entrance: seats.has(row.path) || landings.has(row.path) || row.path === start,
      edges,
    };
  });

  // A node is also an entrance when a cross-zone edge leads INTO it:
  // somebody can walk in from the next zone over.
  const byIdentity = new Map(nodes.map((n) => [n.identity, n]));
  for (const node of nodes) {
    for (const edge of node.edges) {
      const far = edge.to ? byIdentity.get(edge.to) : undefined;
      if (!far || !far.zone || far.zone === node.zone) continue;
      far.entrance = true;
    }
  }

  const findings = new GraphInvariants(nodes, kinds).findings();
  return { nodes, kinds, findings };
}

/**
 * ⭐⭐ **A way that CLOSES must say so — on its CLASS.**
 *
 * The `location_graph` projection is a projection of authored content,
 * so it cannot know whether the ford at Kestrel is flooded right now —
 * and should not. What it CAN carry is that the way is *the kind that
 * closes*, which is what a route plan owes the person reading it. Since
 * idea-rows (D13) that fact is the class's: `static readonly conditional
 * = true` on the exit class, which the projection reads through the
 * kind row's class. This is the check that an author cannot forget it.
 *
 * ⚠⚠ **Phrased BY SHAPE, deliberately, and not as "extends
 * `FordExit`".** A class that defines `refreshCrossing` — the protocol
 * every conditional exit shares: re-read the thing that moves (the
 * river, the snow, the ice), called from its async `canTraverse` — is a
 * way that closes itself at the traverse, whatever it is called, so it
 * must declare the static. This is a KERNEL gate and `FordExit` is the
 * transport pack's class; a kernel gate enumerating a pack's classes is
 * the coupling this repo refuses everywhere else. ⭐ A tidal causeway is
 * then caught with no kernel edit at all.
 *
 * ⚠ The honest residue: a conditional class that closes by some means
 * other than `blocked` plans with no caveat until this shape test is
 * widened.
 */
function conditionalKindFindings(idx: InheritanceIndex): string[] {
  const sources = packSources();
  const out: string[] = [];
  // ⚠ Memoized BY CLASS PATH: 1,500-odd rows name a couple of hundred
  // distinct classes, so a read per ROW would be an order of magnitude
  // of wasted I/O.
  const seen = new Set<string>();
  for (const row of idx.rows.values()) {
    const eff = effectiveRow(row.path, idx.rows, idx.rules);
    if (!eff.class || seen.has(eff.class)) continue;
    seen.add(eff.class);
    let source: string;
    try {
      source = readFileSync(classFileOf(eff.class, sources), "utf8");
    } catch {
      continue; // an unresolvable class is lint:instanceable's finding
    }
    const finding = conditionalClassFinding(eff.class, source);
    if (finding !== null) out.push(finding);
  }
  return out;
}

/**
 * The finding for one exit class's source, or null: a class that defines
 * `refreshCrossing` must declare `static readonly conditional = true`.
 * Exported for its unit test.
 */
export function conditionalClassFinding(classPath: string, source: string): string | null {
  if (!CLOSES_ITSELF.test(source)) return null;
  if (DECLARES_CONDITIONAL.test(source)) return null;
  return (
    `${classPath} closes itself at the traverse (it defines ` +
    `\`refreshCrossing\`), so the class must declare ` +
    `\`static readonly conditional = true\`. Without it the index ` +
    `carries no caveat and a route plan over this way says nothing ` +
    `about the fact that it is not always there.`
  );
}

/** A class body that defines the refresh protocol. */
const CLOSES_ITSELF = /\basync\s+refreshCrossing\s*\(/;
/** …and declares itself the kind of way that closes (D13). */
const DECLARES_CONDITIONAL =
  /\bstatic\s+(?:override\s+)?readonly\s+conditional\s*(?::\s*boolean\s*)?=\s*true\b/;

/**
 * ⭐ (geography) **Every landmark stands somewhere on the chart.** A
 * landmark is what a skyline names first, so one with no point is a
 * landmark nobody can see — silently. Its point is its own `position`,
 * else the sea node whose landing lies in its `extent`, else a positioned
 * Locality over the address it stands at. A craft (a row naming an
 * expanse, a line or a berth) is read at the act and is exempt.
 */
function landmarkPointFindings(idx: InheritanceIndex): string[] {
  const data = (path: string): Record<string, unknown> | null => {
    const row = idx.rows.get(path);
    return row ? effectiveRow(path, idx.rows, idx.rules).data : null;
  };
  const landings: string[] = [];
  const positioned: string[] = [];
  for (const row of idx.rows.values()) {
    const d = effectiveRow(row.path, idx.rows, idx.rules).data;
    const cut = row.path.lastIndexOf("/");
    if (typeof d.destination === "string" && d.focus && cut > 0 && data(row.path.slice(0, cut))?.origin) {
      landings.push(d.destination);
    }
    // A Locality's address is its path below `/address` (paths W11, D15).
    if (row.path.startsWith("/address/") && d._position && typeof d._position === "object") {
      positioned.push(row.path.slice("/address/".length));
    }
  }
  const addressOver = (path: string): string | null => {
    for (let p = path; p.length > 0; p = p.slice(0, Math.max(0, p.lastIndexOf("/")))) {
      const d = data(p);
      if (typeof d?._address === "string" && d._address !== "") return d._address;
      if (p.lastIndexOf("/") <= 0) break;
    }
    return null;
  };
  const out: string[] = [];
  for (const row of idx.rows.values()) {
    const d = effectiveRow(row.path, idx.rows, idx.rules).data;
    if (d.landmark !== true || typeof d.extent !== "string") continue;
    if (typeof d.expanse === "string" || typeof d.line === "string" || typeof d.berth === "string") continue;
    if (d.position && typeof d.position === "object") continue;
    const extent = d.extent.replace(/\/+$/, "");
    if (landings.some((l) => l === extent || l.startsWith(`${extent}/`))) continue;
    const from = typeof d.entrance === "string" && d.entrance !== "" ? d.entrance : extent;
    const address = addressOver(from);
    if (address !== null && positioned.some((a) => address === a || address.startsWith(`${a}/`))) continue;
    out.push(
      `${row.path} — a landmark with no point on the chart: give it a ` +
        `\`position\`, stand it at a sea node's landing, or put a positioned ` +
        `Locality over its address (${address ?? "none"}). A skyline cannot ` +
        `name what stands nowhere.`,
    );
  }
  return out;
}

/**
 * ⭐ (geography D5) **A horizon reaches something real.** A `horizon.reach`
 * entry names a SEA (an expanse row — it authors an `origin`) or a
 * STRUCTURE row (it authors an `extent`); anything else is read as nothing,
 * silently. And the retired list-of-zones form is refused outright.
 */
function horizonReachFindings(idx: InheritanceIndex): string[] {
  const out: string[] = [];
  for (const row of idx.rows.values()) {
    const d = effectiveRow(row.path, idx.rows, idx.rules).data;
    const h = d.horizon as unknown;
    if (h === undefined || h === null) continue;
    if (Array.isArray(h) || typeof h !== "object") {
      out.push(`${row.path} — \`horizon\` is { block?, reach? } (the list-of-zones form is retired, geography D5)`);
      continue;
    }
    const reach = (h as { reach?: unknown }).reach;
    if (reach === undefined) continue;
    for (const target of Array.isArray(reach) ? reach : [reach]) {
      const t = typeof target === "string" && idx.rows.has(target)
        ? effectiveRow(target, idx.rows, idx.rules).data
        : null;
      if (t && (t.origin || typeof t.extent === "string")) continue;
      out.push(`${row.path} — horizon.reach '${String(target)}' is neither a sea (an expanse row) nor a structure row`);
    }
  }
  return out;
}

/**
 * ⭐ **A line may not leave the road.** A feeder's nodes each name the street
 * they stand on, and consecutive streets are joined by a way one of the two
 * rows states. Asked here, where both rows are in hand: the running grid
 * stands no street to ask it. Read as DATA, by class leaf, as a watercourse's
 * places are. `rows` answers a path's effective class and data.
 */
export function feederRoadFindings(
  rows: ReadonlyMap<string, { class: string | null; data: Record<string, unknown> }>,
): string[] {
  const leadsTo = (from: string, to: string): boolean =>
    edgesOf(rows.get(from)?.data ?? {}).some((e) => e.toPath === to);
  const out: string[] = [];
  for (const [path, row] of rows) {
    if (!row.class?.endsWith("/idea/Feeder") || !Array.isArray(row.data.nodes)) continue;
    const streets = row.data.nodes
      .map((n: unknown) => (n as { at?: unknown } | null)?.at)
      .filter((at): at is string => typeof at === "string");
    streets.slice(1).forEach((to, i) => {
      const from = streets[i]!;
      if (leadsTo(from, to) || leadsTo(to, from)) return;
      out.push(`${path} — the line runs from ${from} to ${to}, and no exit joins them. A line may not leave the road.`);
    });
  }
  return out;
}

function main(): void {
  const report = process.argv.includes("--report");
  // ⚠ ONE index for the whole run — building it walks every authored
  // YAML in the repo, so the second build this rule would otherwise
  // need is pure waste.
  const idx = inheritanceIndex();
  const { nodes, findings } = scanLocationGraph(idx);
  const counts = new Map<GraphRule, number>();
  for (const f of findings) counts.set(f.rule, (counts.get(f.rule) ?? 0) + 1);

  console.log(
    `check-location-graph: ${nodes.length} place(s), ` +
      `${nodes.reduce((n, x) => n + x.edges.length, 0)} edge(s)`,
  );

  let failed = false;
  for (const rule of GRAPH_RULES) {
    const n = counts.get(rule) ?? 0;
    const ceiling = CEILINGS[rule];
    const over = ceiling === null ? n > 0 : n > ceiling;
    const label = ceiling === null ? "error" : `ceiling ${ceiling}`;
    console.log(`  ${over ? "✖" : "ok"} ${rule.padEnd(32)} ${n} (${label})`);
    if (over) failed = true;
  }

  const show = findings.filter((f) => {
    const ceiling = CEILINGS[f.rule];
    return report || ceiling === null || (counts.get(f.rule) ?? 0) > ceiling;
  });
  if (show.length > 0) {
    console.error("");
    for (const f of show) {
      console.error(
        `  ${f.severity === "error" ? "✖" : "·"} ${f.path}` +
          `${f.dir ? ` [${f.dir}]` : ""} — ${f.detail}`,
      );
    }
  }

  const conditionals = conditionalKindFindings(idx);
  console.log(
    `  ${conditionals.length > 0 ? "✖" : "ok"} ` +
      `${"conditional-kind-undeclared".padEnd(32)} ` +
      `${conditionals.length} (error)`,
  );
  if (conditionals.length > 0) {
    failed = true;
    console.error("");
    for (const c of conditionals) console.error(`  ✖ ${c}`);
  }

  const reaches = horizonReachFindings(idx);
  console.log(
    `  ${reaches.length > 0 ? "✖" : "ok"} ` +
      `${"horizon-reach-unresolved".padEnd(32)} ` +
      `${reaches.length} (error)`,
  );
  if (reaches.length > 0) {
    failed = true;
    console.error("");
    for (const c of reaches) console.error(`  ✖ ${c}`);
  }

  const landmarks = landmarkPointFindings(idx);
  console.log(
    `  ${landmarks.length > 0 ? "✖" : "ok"} ` +
      `${"landmark-without-a-point".padEnd(32)} ` +
      `${landmarks.length} (error)`,
  );
  if (landmarks.length > 0) {
    failed = true;
    console.error("");
    for (const c of landmarks) console.error(`  ✖ ${c}`);
  }

  const feeders = feederRoadFindings(
    new Map(
      [...idx.rows.keys()].map((path) => {
        const eff = effectiveRow(path, idx.rows, idx.rules);
        return [path, { class: eff.class ?? null, data: eff.data }];
      }),
    ),
  );
  console.log(
    `  ${feeders.length > 0 ? "✖" : "ok"} ` +
      `${"feeder-leaves-the-road".padEnd(32)} ` +
      `${feeders.length} (error)`,
  );
  if (feeders.length > 0) {
    failed = true;
    console.error("");
    for (const c of feeders) console.error(`  ✖ ${c}`);
  }

  if (failed) {
    console.error(
      `\nA dangling destination is a way nobody can take (it installs\n` +
        `*not built yet*). The question rules are ratchets: they may\n` +
        `fall, never rise. See docs/subsystems/location-graph.md.`,
    );
    process.exit(EXIT_ON_FINDINGS ? 1 : 0);
  }
  console.log(`\ncheck-location-graph: the world's shape is sound ✔`);
  process.exit(0);
}

// Run only when invoked as a script — the unit test imports the pure
// scan (the check-person-keys precedent).
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  main();
}

/**
 * resolved-rows — ⭐ **the effective row, before and after a refactor.**
 *
 * A taxonomy pass (agents → places → things → ideas) re-parents rows and
 * moves fields between rows, and its promise is that nothing a clone sees
 * changed. A text diff of the YAML cannot show that — the whole point of
 * the pass is that the text moves — so this tool compares what a clone
 * would actually be handed: each row's effective `class` and `data`
 * after its `extends:` chain is folded in, by the same algebra the
 * runtime uses (`effectiveRow` in `pack-roots.ts`).
 *
 * Two commands (package scripts):
 *
 * - `rows:dump [--under <prefix>…] [--agents-and-houses] [--compose-seats] [--fold-defaults]`
 *   writes `{ <path>: { class, data, chain, abstract?, removed? } }` to
 *   stdout. ⭐ `--compose-seats` folds each person's SEATS into the person:
 *   the duties and kit of every Business-roster seat that names them are
 *   appended to their `behaviors` and `costume` (a duty the person's own
 *   row already states is not — the person's row wins, as at runtime), and
 *   `while` / `as` are stripped from behavior entries. So a row before a
 *   job's work moved to its seat, and the row plus its seat after, compare
 *   equal.
 * - `rows:diff <before.json> <after.json> [--allow …] [--class-map …] [--path-map …]` reports
 *   every row whose effective class or data differs, field by field. A
 *   top-level list compares as a multiset of entries; an order change is a
 *   NOTE, not a failure. `--allow` lists the `{ row, field, change }`
 *   differences the pass intends; an allowance that does not occur is a
 *   failure too, so the file cannot rot. An allowance that states `change:`
 *   must equal the reported detail (`old → new`), so a row cannot land on
 *   the wrong class under a bare `{ row, field }`. A row that appears or
 *   disappears is the field `(row)`. ⭐ `--class-map` is a
 *   `{ <old class path>: <new class path> }` map applied to the BEFORE
 *   dump's classes before comparing, so a pure rename diffs to nothing; a
 *   map entry no before-row uses fails, as an unused allowance does.
 *   ⭐ `--path-map` is a `{ <old row path>: <new row path> }` map (the
 *   folder pass): it rewrites the BEFORE dump's row keys, its `chain`
 *   entries, its class and every string anywhere in its `data` that is a
 *   mapped path, so a pure move diffs to nothing. A map entry nothing in
 *   the before dump uses fails.
 *
 * ⚠ Deliberately NOT a `lint:*` script: `lint:family` runs every `lint:*`,
 * and a diff only means something against a baseline taken during a pass.
 */

import { readFileSync } from "fs";
import YAML from "yaml";
import {
  composesMixin,
  effectiveRow,
  inheritanceIndex,
  packSources,
  type InheritanceIndex,
  type PackSource,
} from "./pack-roots";

/** One row as a clone sees it. */
export interface ResolvedRow {
  class: string | null;
  data: Record<string, unknown>;
  /** Parent paths, nearest first. */
  chain: string[];
  /** The row's own top-level `abstract: true` (never inherited). */
  abstract?: true;
  /** What the row removed from its ancestors, by field. */
  removed?: Record<string, unknown>;
  /** Why the chain could not be resolved, when it could not. */
  error?: string;
}

export type RowDump = Record<string, ResolvedRow>;

export interface DumpOptions {
  /** Keep only rows whose path starts with one of these. */
  under?: readonly string[];
  /** Keep person rows (any `/agent/` path, or a chain through `/platform/agent/`) and house rows. */
  agentsAndHouses?: boolean;
  /** Fold each person's Business seats into the person. */
  composeSeats?: boolean;
  /**
   * ⭐ Write each absent field that has a derived engine default (its
   * class's literal initializer — `FieldRule.default`) with that default,
   * so a row that stated `register: indefinite` and one that leaves it out
   * dump identically (agent-rows).
   */
  foldDefaults?: boolean;
  /** Is a class a Business (whose roster materializes employment)? Defaults to a source read. */
  isBusiness?: (classPath: string) => boolean;
}

/** A house's chart, as a row states it. */
function isHouse(data: Record<string, unknown>): boolean {
  return Array.isArray(data.positions) || Array.isArray(data.rosterSlots);
}

function isPerson(path: string, row: ResolvedRow): boolean {
  if (/\/agent\//.test(path)) return true;
  return row.chain.some((p) => p.startsWith("/platform/agent/"));
}

/** A behavior entry, as the diff should see it: no `while`, no `as`. */
function bareSpec(entry: unknown): unknown {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
  const out: Record<string, unknown> = { ...(entry as Record<string, unknown>) };
  delete out.while;
  delete out.as;
  return out;
}

/** A behavior entry's identity — `as`, else the brain path (the runtime's rule). */
function specKey(entry: unknown): string {
  if (entry && typeof entry === "object") {
    const e = entry as { as?: unknown; brain?: unknown };
    if (typeof e.as === "string") return e.as;
    if (typeof e.brain === "string") return e.brain;
  }
  return JSON.stringify(entry);
}

/**
 * Every Business seat that names each person: `person → [{house, position}]`,
 * in roster order, one entry per (house, position).
 */
function seatsByPerson(
  rows: ReadonlyMap<string, ResolvedRow>,
  isBusiness: (classPath: string) => boolean,
): Map<string, Array<{ house: string; position: Record<string, unknown> }>> {
  const out = new Map<string, Array<{ house: string; position: Record<string, unknown> }>>();
  for (const [house, row] of rows) {
    if (!row.class || !isBusiness(row.class)) continue;
    const positions = Array.isArray(row.data.positions)
      ? (row.data.positions as Array<Record<string, unknown>>)
      : [];
    const slots = Array.isArray(row.data.rosterSlots)
      ? (row.data.rosterSlots as Array<Record<string, unknown>>)
      : [];
    for (const slot of slots) {
      const who = slot.assignee;
      const key = slot.positionKey;
      if (typeof who !== "string" || typeof key !== "string") continue;
      const position = positions.find((p) => p && p.key === key);
      if (!position) continue;
      const list = out.get(who) ?? [];
      if (!list.some((s) => s.house === house && s.position === position)) {
        list.push({ house, position });
      }
      out.set(who, list);
    }
  }
  return out;
}

/** The person with their seats folded in (see the header). */
function composed(
  person: ResolvedRow,
  seats: ReadonlyArray<{ house: string; position: Record<string, unknown> }>,
): ResolvedRow {
  const data: Record<string, unknown> = { ...person.data };
  const own = Array.isArray(data.behaviors) ? (data.behaviors as unknown[]) : [];
  const ownKeys = new Set(own.map(specKey));
  const behaviors: unknown[] = own.map(bareSpec);
  const costume: unknown[] = Array.isArray(data.costume) ? [...(data.costume as unknown[])] : [];
  let lent = false;
  let worn = false;
  for (const { position } of seats) {
    for (const duty of Array.isArray(position.duties) ? (position.duties as unknown[]) : []) {
      if (ownKeys.has(specKey(duty))) continue;
      behaviors.push(bareSpec(duty));
      lent = true;
    }
    for (const garment of Array.isArray(position.kit) ? (position.kit as unknown[]) : []) {
      costume.push(garment);
      worn = true;
    }
  }
  if (own.length > 0 || lent) data.behaviors = behaviors;
  if (Array.isArray(data.costume) || worn) data.costume = costume;
  return { ...person, data };
}

/** The dump `rows:dump` prints. */
export function dumpRows(idx: InheritanceIndex, opts: DumpOptions = {}): RowDump {
  let sources: PackSource[] | null = null;
  const businessCache = new Map<string, boolean>();
  const isBusiness =
    opts.isBusiness ??
    ((cls: string): boolean => {
      sources ??= packSources();
      return composesMixin(cls, "BusinessMixin", sources, businessCache);
    });

  const all = new Map<string, ResolvedRow>();
  for (const [path, row] of idx.rows) {
    const eff = effectiveRow(path, idx.rows, idx.rules);
    let data = eff.data;
    if (opts.foldDefaults && eff.class && !eff.error) {
      for (const [k, r] of idx.rules(eff.class)) {
        if (r.default !== undefined && !(k in data)) {
          data = { ...data, [k]: r.default };
        }
      }
    }
    const out: ResolvedRow = { class: eff.class, data, chain: eff.chain };
    if (row.raw.abstract === true) out.abstract = true;
    const removed = eff.removed;
    if (removed && Object.keys(removed).length > 0) out.removed = removed;
    if (eff.error) out.error = eff.error;
    all.set(path, out);
  }

  const seats = opts.composeSeats ? seatsByPerson(all, isBusiness) : null;
  const keep = (path: string, row: ResolvedRow): boolean => {
    if (opts.under && opts.under.length > 0 && !opts.under.some((p) => path.startsWith(p))) {
      return false;
    }
    if (opts.agentsAndHouses && !isPerson(path, row) && !isHouse(row.data)) return false;
    return true;
  };

  const dump: RowDump = {};
  for (const path of [...all.keys()].sort()) {
    let row = all.get(path)!;
    if (!keep(path, row)) continue;
    const mine = seats?.get(path);
    if (mine && mine.length > 0) row = composed(row, mine);
    dump[path] = row;
  }
  return dump;
}

// ── the diff ────────────────────────────────────────────────────────────

/** One intended difference. */
export interface Allowance {
  row: string;
  field: string;
  change?: string;
}

export interface DiffResult {
  failures: string[];
  notes: string[];
}

/** JSON with sorted keys, so two equal values print equal. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .filter((k) => o[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

/** `'same' | 'order' | 'differs'` for one field's two values. */
function compareField(a: unknown, b: unknown): "same" | "order" | "differs" {
  if (canonical(a) === canonical(b)) return "same";
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
    const sa = a.map(canonical).sort();
    const sb = b.map(canonical).sort();
    if (sa.every((x, i) => x === sb[i])) return "order";
  }
  return "differs";
}

/** Every difference between two dumps, against the allowances. */
export function diffDumps(
  before: RowDump,
  after: RowDump,
  allow: readonly Allowance[] = [],
  classMap: Readonly<Record<string, string>> = {},
  pathMap: Readonly<Record<string, string>> = {},
): DiffResult {
  const failures: string[] = [];
  const notes: string[] = [];
  const movedPaths = new Set<string>();
  if (Object.keys(pathMap).length > 0) {
    // Two old paths sent to one new path would merge two rows into one key and hide a lost row.
    const byTarget = new Map<string, string[]>();
    for (const [from, to] of Object.entries(pathMap)) byTarget.set(to, [...(byTarget.get(to) ?? []), from]);
    for (const [to, froms] of byTarget) {
      if (froms.length > 1) failures.push(`path map sends ${froms.sort().join(", ")} to one path: ${to}`);
    }
    const collisions: string[] = [];
    before = applyPathMap(before, pathMap, movedPaths, collisions);
    for (const c of collisions) failures.push(`path map lands a moved row on a row that is already there: ${c}`);
  }
  const used = new Set<number>();
  const allowed = (row: string, field: string, detail: string): boolean => {
    const i = allow.findIndex(
      (a) => a.row === row && a.field === field && (a.change === undefined || a.change === detail),
    );
    if (i < 0) return false;
    used.add(i);
    return true;
  };
  const differ = (row: string, field: string, detail: string): void => {
    if (!allowed(row, field, detail)) failures.push(`${row} · ${field}: ${detail}`);
  };
  const mapped = new Set<string>();
  const classOf = (row: ResolvedRow): string | null => {
    if (row.class === null || !Object.hasOwn(classMap, row.class)) return row.class;
    mapped.add(row.class);
    return classMap[row.class]!;
  };

  for (const row of [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()) {
    const a0 = before[row];
    const a = a0 ? { ...a0, class: classOf(a0) } : undefined;
    const b = after[row];
    if (!a || !b) {
      differ(row, "(row)", a ? "removed" : "added");
      continue;
    }
    if (a.class !== b.class) differ(row, "(class)", `${a.class} → ${b.class}`);
    if (canonical(a.abstract) !== canonical(b.abstract)) {
      differ(row, "(abstract)", `${a.abstract ?? false} → ${b.abstract ?? false}`);
    }
    if (canonical(a.removed) !== canonical(b.removed)) {
      differ(row, "(removed)", `${canonical(a.removed)} → ${canonical(b.removed)}`);
    }
    for (const field of [...new Set([...Object.keys(a.data), ...Object.keys(b.data)])].sort()) {
      const how = compareField(a.data[field], b.data[field]);
      if (how === "same") continue;
      if (how === "order") {
        notes.push(`${row} · ${field}: same entries, new order`);
        continue;
      }
      differ(row, field, `${canonical(a.data[field])} → ${canonical(b.data[field])}`);
    }
  }
  allow.forEach((a, i) => {
    if (used.has(i)) return;
    failures.push(
      `allowed but did not occur: ${a.row} · ${a.field}` +
        (a.change === undefined ? "" : ` (change: ${a.change})`),
    );
  });
  for (const from of Object.keys(classMap).sort()) {
    if (!mapped.has(from)) failures.push(`class map entry no row uses: ${from} → ${classMap[from]}`);
  }
  for (const from of Object.keys(pathMap).sort()) {
    if (!movedPaths.has(from)) failures.push(`path map entry nothing uses: ${from} → ${pathMap[from]}`);
  }
  return { failures, notes };
}

/** A dump with every mapped path rewritten (keys, chains, class, any string in data, and a data
 * object's KEY that is a mapped path: a price list keyed by the goods it prices). */
function applyPathMap(
  dump: RowDump,
  pathMap: Readonly<Record<string, string>>,
  used: Set<string>,
  collisions: string[],
): RowDump {
  const map = (p: string): string => {
    if (!Object.hasOwn(pathMap, p)) return p;
    used.add(p);
    return pathMap[p]!;
  };
  const deep = (v: unknown): unknown => {
    if (typeof v === "string") return map(v);
    if (Array.isArray(v)) return v.map(deep);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[map(k)] = deep(x);
      return out;
    }
    return v;
  };
  const out: RowDump = {};
  for (const [path, row] of Object.entries(dump)) {
    const next: ResolvedRow = {
      ...row,
      class: row.class === null ? null : map(row.class),
      chain: row.chain.map(map),
      data: deep(row.data) as Record<string, unknown>,
    };
    if (row.removed) next.removed = deep(row.removed) as Record<string, unknown>;
    const key = map(path);
    if (Object.hasOwn(out, key)) collisions.push(key);
    out[key] = next;
  }
  return out;
}

// ── the CLI ─────────────────────────────────────────────────────────────

function flagValues(argv: readonly string[], flag: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== flag) continue;
    for (let j = i + 1; j < argv.length && !argv[j]!.startsWith("--"); j++) out.push(argv[j]!);
  }
  return out;
}

function mainDump(argv: readonly string[]): void {
  const dump = dumpRows(inheritanceIndex(), {
    under: flagValues(argv, "--under"),
    agentsAndHouses: argv.includes("--agents-and-houses"),
    composeSeats: argv.includes("--compose-seats"),
    foldDefaults: argv.includes("--fold-defaults"),
  });
  process.stdout.write(JSON.stringify(dump, null, 1) + "\n");
}

function mainDiff(argv: readonly string[]): void {
  const files = argv.filter(
    (a, i) =>
      !a.startsWith("--") &&
      argv[i - 1] !== "--allow" &&
      argv[i - 1] !== "--class-map" &&
      argv[i - 1] !== "--path-map",
  );
  if (files.length !== 2) {
    console.error(
      "usage: rows:diff <before.json> <after.json> [--allow <file.yaml>] [--class-map <file.yaml>] [--path-map <file.yaml>]",
    );
    process.exit(2);
  }
  const before = JSON.parse(readFileSync(files[0]!, "utf8")) as RowDump;
  const after = JSON.parse(readFileSync(files[1]!, "utf8")) as RowDump;
  const allowFile = flagValues(argv, "--allow")[0];
  const allow = allowFile
    ? ((YAML.parse(readFileSync(allowFile, "utf8")) as Allowance[] | null) ?? [])
    : [];
  const mapFile = flagValues(argv, "--class-map")[0];
  const classMap = mapFile
    ? ((YAML.parse(readFileSync(mapFile, "utf8")) as Record<string, string> | null) ?? {})
    : {};
  const pathFile = flagValues(argv, "--path-map")[0];
  const pathMap = pathFile
    ? ((YAML.parse(readFileSync(pathFile, "utf8")) as Record<string, string> | null) ?? {})
    : {};
  const { failures, notes } = diffDumps(before, after, allow, classMap, pathMap);
  for (const n of notes) console.log(`  note  ${n}`);
  if (failures.length > 0) {
    console.error(`\n✖ rows:diff — ${failures.length} difference(s):\n`);
    for (const f of failures) console.error(`  ${f}`);
    process.exit(1);
  }
  console.log(
    `✔ rows:diff — ${Object.keys(after).length} row(s), no difference beyond ` +
      `${allow.length} allowance(s)` +
      (mapFile ? ` and ${Object.keys(classMap).length} class map entr(ies)` : "") +
      (pathFile ? ` and ${Object.keys(pathMap).length} moved path(s)` : "") +
      (notes.length ? `; ${notes.length} order note(s)` : "") +
      ".",
  );
}

if (process.argv[1] && /resolved-rows\.ts$/.test(process.argv[1])) {
  const [command, ...rest] = process.argv.slice(2);
  if (command === "dump") mainDump(rest);
  else if (command === "diff") mainDiff(rest);
  else {
    console.error("usage: resolved-rows.ts dump|diff …");
    process.exit(2);
  }
}

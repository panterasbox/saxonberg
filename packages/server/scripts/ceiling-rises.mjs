#!/usr/bin/env node
/**
 * ceiling-rises — **a ratchet's ceiling rises alone, and quotes the owner**
 * (G10, sweep-2).
 *
 * ## Why
 *
 * A census-then-ratchet gate holds a count that may fall and never rise.
 * The rises that happened anyway landed beside the work that needed them,
 * so review read them as part of a feature diff and they went through on a
 * doctrine quotation instead of a caller audit (lint-family.md § ratchet
 * lessons 4 and 5; the gate-dodge audit, 2026-12-23). A rise is a decision
 * about the whole codebase, and only the owner makes it. This makes it a
 * commit of its own that says who decided.
 *
 * ## What a rise is
 *
 *   - **a limit in a gate's script** (`check-*.ts`, and the few files the
 *     gates share) that grew. A limit is found by what it IS, never by its
 *     name: every constant that holds a number, or a list however it is
 *     written (`listsOf`). `TURNS`, thirty private queues, matched no name
 *     and a thirty-first needed nobody's word (sweep-2 audit 3 #4). The lists
 *     that let nothing off — what a gate looks for, a vocabulary it mirrors —
 *     are named one by one in `ceiling-rises-data.txt`; naming a constant
 *     that was counted until then is itself a rise. A new list, with entries,
 *     in a gate that stood without it is a rise too, unless the same commit
 *     took as many out of another;
 *   - in a gate's list file (`*-allowlist.txt`, `*-baseline.txt`): a line
 *     added, or a line whose number grew. A line with ` | ` fields (the
 *     set-scans shape: rule · file · function · source · verdict · reason) is
 *     a SITE (its first four fields) with a verdict. A site whose verdict
 *     changed is not a rise (D18). The sites added and the sites deleted are
 *     then counted per RULE and VERDICT: a commit that deletes one `M2c | FP`
 *     line and adds another (a read that moved file or function — the same
 *     scan, re-keyed) is a move, not a rise; more added than deleted in one
 *     (rule, verdict) is a rise, so a real new scan still needs the owner
 *     (owner, 2026-12-25: *"yes to all four recommendations"*). Any other line
 *     is keyed by its text with the numbers taken out; a line told apart
 *     (`x 3` into `x:a 1` and `x:b 1`) is no rise while the parts say no more;
 *   - a list of what a gate looks for, or asks for, that lost an entry (its
 *     line in the data file says `one more …`): the gate sees less.
 *
 * A script or a list file that did not exist before is not a rise: a new
 * gate's first baseline is its census. ⚠ Unless it took the place of one: a
 * ceiling that is no longer a plain number, one renamed to a bigger number, a
 * list deleted beside a new one that says more, a list moved out of a script
 * into a longer file.
 *
 * **A merge** may say what its two sides say together (each side's own rises
 * and falls added to where both began) and nothing more. It carries both
 * sides' files, so it can never be a commit of its own: a merge that raises is
 * refused, and the rise is made after it.
 *
 * A commit is asked only what its parents already carried (`rulesOf`).
 *
 * ## The rule
 *
 * A commit with a rise stages only gate files (the scripts and list files
 * above) and its message carries a line
 *
 *     Owner: "<the owner's words approving it>"
 *
 * ⚠ What it cannot see: a quote nobody said; a gate edited to look away (an
 * `if` that skips a file by name, a pattern loosened, a list written inside a
 * function in lower case); a list line named as data that is not; one entry of
 * a list swapped for another; a list deleted in one commit and written again
 * in another; and a limit in a file of its own that a gate imports. A person
 * reads the diff of `packages/server/scripts/` at `/finalize` for those.
 *
 * ## Where it runs
 *
 *   node packages/server/scripts/ceiling-rises.mjs --staged             # .githooks/pre-commit
 *   node packages/server/scripts/ceiling-rises.mjs --staged --message F # .githooks/commit-msg
 *   node packages/server/scripts/ceiling-rises.mjs --census             # what it counts, and what it could not read
 *   pnpm -C packages/server lint:ceiling-rises                          # --lint: replays every
 *       commit since the merge base with origin/master, merges too, so one
 *       made without the hooks installed is still caught. ⭐ With no base to
 *       read against (a shallow clone, no origin/master) it FAILS: CI's `lint`
 *       job clones whole and fetches master for it (audit 3 #3).
 */

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";

const SCRIPTS = "packages/server/scripts/";
const DATA_FILE = `${SCRIPTS}ceiling-rises-data.txt`;
const SELF = `${SCRIPTS}ceiling-rises.mjs`;
export const OWNER_RE = /^Owner: ".+"\s*$/m;

/** A gate's own script, and the few the gates share. */
export function isGateScript(path) {
  return (
    path.startsWith(SCRIPTS) &&
    /^(?:check-[\w-]+\.ts|pack-roots\.ts|law-bindings\.ts|lint-family\.ts)$/.test(path.slice(SCRIPTS.length))
  );
}

/** A gate's list of what it admits. */
export function isLimitFile(path) {
  return path.startsWith(SCRIPTS) && /^[\w-]+-(allowlist|baseline)\.txt$/.test(path.slice(SCRIPTS.length));
}

/** A file a ceiling commit may carry. */
export function isGateFile(path) {
  return isGateScript(path) || isLimitFile(path) || path === DATA_FILE || path === SELF;
}

/** Any other limit: a constant that holds a number, or a list, or a name that only a list has. */
const LIMIT_NAME_RE = /(?:^|_)(?:CEILING|BASELINE)$/;
const LIST_NAME_RE = /ALLOW|EXEMPT|SANCTIONED|IGNORED|SKIP|KNOWN|FRAMEWORK|READERS/;
/** A declaration: at the left margin whatever its name, further in only in capitals. */
const DECL_RE = /^(?:(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)|[ \t]+(?:const|let|var)\s+([A-Z][A-Z0-9_]*))(?=\s*[:=])/gm;

/**
 * Reads one initializer from `at` to its `;`, past strings, comments, regular
 * expressions and templates. Answers its text with those taken out (a string
 * is `""`, a regular expression `/…/`), and every list literal in it.
 */
function readInitializer(text, at) {
  const stack = [];
  const lists = [];
  let bare = "";
  let strings = "";
  const alternatives = [];
  let i = at;
  /** Skips a string or template from its opening quote; answers its text. */
  const quoted = () => {
    const q = text[i];
    const from = ++i;
    for (; i < text.length && text[i] !== q; i++) {
      if (text[i] === "\\") i++;
      else if (q === "`" && text[i] === "$" && text[i + 1] === "{") {
        let deep = 0;
        for (i++; i < text.length; i++) {
          if (text[i] === "{") deep++;
          else if (text[i] === "}" && --deep === 0) break;
          else if (text[i] === '"' || text[i] === "'" || text[i] === "`") quoted();
        }
      }
    }
    return text.slice(from, i);
  };
  for (; i < text.length; i++) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "/") {
      i = text.indexOf("\n", i);
      if (i < 0) i = text.length;
      bare += "\n";
      continue;
    }
    if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i);
      i = end < 0 ? text.length : end + 1;
      continue;
    }
    const top = stack[stack.length - 1];
    if (c === '"' || c === "'" || c === "`") {
      const words = quoted();
      strings += ` ${words}`;
      bare += '""';
      if (top) {
        top.filled = true;
        top.entry += JSON.stringify(words);
      }
      continue;
    }
    if (c === "/" && /(?:^|[=(,:[!&|?{};>\n])$/.test(bare.trimEnd().slice(-1) || "=")) {
      const from = i;
      let inClass = false;
      for (i++; i < text.length && (inClass || text[i] !== "/"); i++) {
        if (text[i] === "\\") i++;
        else if (text[i] === "[") inClass = true;
        else if (text[i] === "]") inClass = false;
        else if (text[i] === "\n") break;
      }
      alternatives.push(text.slice(from, i).split("|").length);
      bare += "/…/";
      if (top) {
        top.filled = true;
        top.entry += text.slice(from, i);
      }
      continue;
    }
    if (c === "[" || c === "{" || c === "(") {
      const node = { c, at: bare.length, entries: [], entry: "", filled: false, parent: top };
      if (top) {
        top.filled = true;
        top.entry += c;
      }
      if (c !== "(") lists.push(node);
      stack.push(node);
      bare += c;
      continue;
    }
    if (c === "]" || c === "}" || c === ")") {
      if (!top) break;
      if (top.filled) top.entries.push(top.entry.trim());
      stack.pop();
      if (stack.length > 0) stack[stack.length - 1].entry += top.entry + c;
      bare += c;
      continue;
    }
    if (c === "," && top && top.c !== "(") {
      if (top.filled) top.entries.push(top.entry.trim());
      if (top.parent) top.parent.entry += `${top.entry},`;
      top.entry = "";
      top.filled = false;
      bare += c;
      continue;
    }
    if (c === ";" && !top) break;
    bare += c;
    if (top) {
      top.entry += c;
      if (!/\s/.test(c)) top.filled = true;
    }
  }
  return { bare, lists, strings, alternatives, end: i };
}

/** Where a declaration's `=` is, past its type (whose own `=>` is not it). */
function assignmentAt(text, at) {
  let depth = 0;
  for (let i = at; i < text.length; i++) {
    const c = text[i];
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") depth--;
    else if (depth === 0 && c === ";") return -1;
    else if (depth === 0 && c === "=") {
      if (text[i + 1] !== ">") return i + 1;
      i++;
    }
  }
  return -1;
}

const numbersIn = (entry) =>
  (entry.replace(/"(?:\\.|[^"\\])*"/g, "").match(/(?<![\w.])\d[\d_]*(?:\.\d+)?/g) ?? []).map((n) => Number(n.replace(/_/g, "")));

/**
 * `NAME → limit` for every constant in a script that could admit something:
 * a number, or a list however it is written (an array, a record, a Set, a Map,
 * a frozen one, words split out of a string, and the alternatives of a regular
 * expression that is NAMED for what it lets off). A list is
 *
 *   - `size`: its entries, the entries of every array inside it, and the
 *     quoted keys of every record inside it (a bare key is a field of a
 *     record, not a thing admitted);
 *   - `total`: every number it carries, and `keyed`: each one by its entry.
 *
 * What a constant IS decides, never what it is called: `TURNS`, thirty private
 * queues, matched no name (sweep-2 audit 3 #4). The ones that let nothing off
 * are named, each with what it is, in `ceiling-rises-data.txt`.
 */
export function listsOf(text) {
  const out = new Map();
  for (const m of text.matchAll(DECL_RE)) {
    const name = m[1] ?? m[2];
    const at = assignmentAt(text, m.index + m[0].length);
    if (at < 0) continue;
    const { bare, lists, strings, alternatives } = readInitializer(text, at);
    const value = bare.trim().replace(/\s+as\s+const$/, "");
    if (/^-?\d[\d_]*(\.\d+)?(e-?\d+)?$/.test(value)) {
      out.set(name, { kind: "number", size: Number(value.replace(/_/g, "")) });
      continue;
    }
    // The bracket may stand behind `new Set<…>(`, `Object.freeze(`, a cast; never behind code.
    const literal = /^(?:new\s+\w+\s*(?:<[^()]*>)?\s*\(|[\w.]+\s*(?:<[^()]*>)?\s*\(|\s)*[[{]/.test(value);
    if (literal && !/=>|^\(/.test(value.slice(0, value.search(/[[{]/)))) {
      let size = 0;
      const keyed = new Map();
      let total = 0;
      for (const l of lists) {
        if (!l.parent || l.parent.c === "(" || l === lists[0]) {
          size += l.entries.length;
          for (const e of l.entries) {
            const nums = numbersIn(e);
            total += nums.reduce((a, b) => a + b, 0);
            const key = e.replace(/\d[\d_]*(\.\d+)?/g, "#").replace(/\s+/g, " ");
            keyed.set(key, Math.max(keyed.get(key) ?? 0, ...nums));
          }
        } else if (l.c === "[") size += l.entries.length;
        else size += l.entries.filter((e) => /^["[]/.test(e)).length;
      }
      out.set(name, { kind: "list", size, total, keyed });
    } else if (/^(?:new\s+\w+\s*(?:<[^()]*>)?\s*\()?\s*""\s*\.(?:trim\(\)\s*\.)?split\(/.test(value)) {
      out.set(name, { kind: "list", size: strings.split(/[\s,|]+/).filter(Boolean).length, total: 0, keyed: new Map() });
    } else if (LIST_NAME_RE.test(name) && alternatives.length > 0) {
      out.set(name, { kind: "list", size: alternatives.reduce((a, b) => a + b, 0), total: 0, keyed: new Map() });
    } else if (value !== "" && !/^(?:""|\/…\/\w*|true|false|null)$/.test(value)) {
      out.set(name, { kind: "computed", size: 0, value });
    }
  }
  // An entry put in after the declaration is an entry.
  for (const m of text.matchAll(/^(?:([A-Za-z_$][\w$]*)(?:\.(?:push|unshift|add|set)\(|\[[^\]\n]+\]\s*=[^=])|Object\.assign\(\s*([A-Za-z_$][\w$]*)\s*,)/gm)) {
    const list = out.get(m[1] ?? m[2]);
    if (list?.kind === "list") list.size += 1;
  }
  return out;
}

/**
 * `script name → constant → is it WATCHED` — the lists and numbers that let
 * nothing off, and what each is. One whose line says `one more …` is what the
 * gate looks at or asks for, so taking an entry OUT is what lets something by.
 */
export function dataOf(text) {
  const out = new Map();
  for (const raw of (text ?? "").split("\n")) {
    const m = /^(\S+\.\w+) ([\w$]+) — (\S.*)$/.exec(raw);
    if (!m) continue;
    if (!out.has(m[1])) out.set(m[1], new Map());
    out.get(m[1]).set(m[2], /\bone more\b/.test(m[3]));
  }
  return out;
}

/** The limits in a script: what `listsOf` read, less what the table names as data. */
function limitsOf(path, text, data) {
  const named = data.get(path.slice(SCRIPTS.length)) ?? new Map();
  return new Map([...listsOf(text)].filter(([name, l]) => l.kind !== "computed" && !named.has(name)));
}

/**
 * The most a merge may say: what both sides made of the base together, and no
 * more than one side said when both let go of the same thing. With one parent
 * it is the parent's.
 */
function mostOf(thens, base) {
  if (thens.length < 2) return thens[0];
  if (base === undefined) return Math.max(...thens);
  return Math.max(thens[0] + thens[1] - base, Math.min(...thens));
}

/** `key → { count, max }` for a list file's lines that are not ` | ` sites. */
export function linesOf(text) {
  const out = new Map();
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.includes(" | ")) continue;
    const key = line.replace(/\d+(\.\d+)?/g, "#").replace(/\s+/g, " ");
    const nums = (line.match(/\d+(\.\d+)?/g) ?? []).map(Number);
    const prev = out.get(key) ?? { count: 0, max: -Infinity };
    out.set(key, { count: prev.count + 1, max: Math.max(prev.max, ...nums, -Infinity) });
  }
  return out;
}

/** `site → [{ rule, verdict }]` for a list file's ` | ` lines (one entry per line). */
export function sitesOf(text) {
  const out = new Map();
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes(" | ")) continue;
    const fields = line.split(" | ").map((f) => f.trim());
    if (fields.length < 5) {
      // `kind | name | reason`: the name is the site, and how it is explained may change.
      out.set(fields[1], [...(out.get(fields[1]) ?? []), { rule: "a", verdict: "line" }]);
      continue;
    }
    const site = fields.slice(0, 4).join(" | ");
    const list = out.get(site) ?? [];
    list.push({ rule: fields[0] ?? "", verdict: fields[4] ?? "" });
    out.set(site, list);
  }
  return out;
}

/**
 * `group → lines added beyond lines deleted` between two site maps, where a
 * group is `rule | verdict`. A site present in both keeps its lines (a
 * changed verdict is not a rise, D18); only the surplus of a site's lines
 * counts as added, and only its deficit as deleted.
 */
function siteSurplus(then, now) {
  const net = new Map();
  const bump = (e, by) => {
    const g = `${e.rule} | ${e.verdict}`;
    net.set(g, (net.get(g) ?? 0) + by);
  };
  for (const [site, list] of now) {
    const was = then.get(site)?.length ?? 0;
    for (const e of list.slice(was)) bump(e, 1);
  }
  for (const [site, list] of then) {
    const is = now.get(site)?.length ?? 0;
    for (const e of list.slice(is)) bump(e, -1);
  }
  return net;
}

/**
 * The rises in one file: `after` against every parent's text (`null` where
 * the file does not exist in that parent).
 *
 * - `base`: in a merge, the text both sides started from.
 * - `data`, `datas`: the table of named data after, and in each parent.
 * - `rules`: how much a commit can be asked (see `rulesOf`).
 * - `spare`: what the commit took out of other lists, so a list that only
 *   moved is a move.
 */
export function risesIn(path, befores, after, { base = null, data = new Map(), datas = [], rules = "all", spare = 0 } = {}) {
  if (after === null) return [];
  const present = befores.filter((b) => b !== null);
  if (present.length === 0) return []; // a new file: its census, not a rise
  const merging = present.length > 1 && base !== null;
  const rises = [];
  if (isGateScript(path)) {
    const mine = data.get(path.slice(SCRIPTS.length)) ?? new Map();
    const now = limitsOf(path, after, data);
    const then = present.map((t, i) => limitsOf(path, t, datas[i] ?? new Map()));
    const was = merging ? limitsOf(path, base, new Map()) : new Map();
    const asked = (name, limit) =>
      rules === "all" || (limit.kind === "number" ? LIMIT_NAME_RE.test(name) : rules === "lists" && LIST_NAME_RE.test(name));
    const read = listsOf(after);
    // What a gate looks for, shrunk, is a thing it no longer sees.
    if (rules === "all") {
      const before = present.map(listsOf);
      for (const [i, t] of before.entries()) {
        for (const [name, watched] of datas[i]?.get(path.slice(SCRIPTS.length)) ?? []) {
          const had = t.get(name);
          if (!watched || had?.kind !== "list" || before.some((b) => (b.get(name)?.size ?? Infinity) < had.size)) continue;
          const has = read.get(name)?.size ?? 0;
          if (has < had.size && !rises.some((r) => r.includes(` ${name} `))) {
            rises.push(`${path}: ${name} looks for ${has}, from ${had.size}`);
          }
        }
      }
    }
    let gone = spare;
    for (const [name, limit] of then[0]) if (!now.has(name) && !mine.has(name)) gone += limit.size;

    for (const [name, limit] of now) {
      if (!asked(name, limit)) continue;
      const known = then.filter((t) => t.has(name)).map((t) => t.get(name));
      const from = was.get(name);
      if (known.length === 0) {
        if (rules !== "all" || limit.size === 0) continue;
        if (limit.kind === "list" && limit.size > gone) {
          rises.push(`${path}: ${name} is a new list of ${limit.size} in a gate that stood without it`);
        }
        gone = Math.max(0, gone - limit.size);
        continue;
      }
      const most = (read) => mostOf(known.map(read), from && read(from));
      if (known.some((k) => k.kind !== limit.kind)) {
        rises.push(`${path}: ${name} was a ${known[0].kind} and is a ${limit.kind}`);
      } else if (limit.size > most((l) => l.size)) {
        rises.push(
          limit.kind === "number"
            ? `${path}: ${name} ${most((l) => l.size)} → ${limit.size}`
            : `${path}: ${name} holds ${limit.size}, from ${most((l) => l.size)}`,
        );
      } else if (limit.kind === "list" && rules === "all") {
        const grew = [...limit.keyed].find(([key, n]) => {
          const had = known.filter((k) => k.keyed.has(key));
          return had.length > 0 && n > mostOf(had.map((k) => k.keyed.get(key)), from?.keyed.get(key));
        });
        if (grew) rises.push(`${path}: ${name}, ${grew[0].slice(0, 80)} rose to ${grew[1]}`);
        else if (limit.total > most((l) => l.total)) rises.push(`${path}: the numbers in ${name} add to ${limit.total}, from ${most((l) => l.total)}`);
        else if (rules === "all" && numbersLost(known[0].keyed, limit.keyed)) rises.push(`${path}: an entry of ${name} no longer carries its number`);
      }
    }
    for (const name of then[0].keys()) {
      const had = then[0].get(name);
      if (!asked(name, had) || !then.every((t) => t.has(name))) continue;
      if (rules === "all" && mine.has(name)) {
        rises.push(`${path}: ${name} was counted and is named as data now`);
      } else if (!now.has(name) && read.get(name)?.kind === "computed") {
        rises.push(`${path}: ${name} is no longer a plain ${had.kind} (${read.get(name).value.slice(0, 60)})`);
      } else if (had.kind === "number" && !now.has(name) && !mine.has(name)) {
        // A number gone from a script that stays, beside a new and bigger one: renamed and raised.
        const heir = [...read].find(
          ([n, l]) => l.kind === "number" && l.size > had.size && !mine.has(n) && present.every((b) => !new RegExp(`\\b${n}\\b`).test(b)),
        );
        if (heir) rises.push(`${path}: ${name} ${had.size} is gone and ${heir[0]} ${heir[1].size} is new`);
      }
    }
  } else if (isLimitFile(path)) {
    const now = linesOf(after);
    const thens = present.map(linesOf);
    const from = merging ? linesOf(base) : new Map();
    // A line told apart: `x 3` gone and `x:a 1`, `x:b 1` in its place say less, never more.
    const apart = new Map();
    for (const [key, { count, max }] of now) {
      const m = /^([^\s:]+):\S+ #$/.exec(key);
      if (!m || now.has(`${m[1]} #`) || !thens.every((t) => t.has(`${m[1]} #`) && !t.has(key))) continue;
      const of = apart.get(m[1]) ?? { sum: 0, keys: [] };
      apart.set(m[1], { sum: of.sum + count * max, keys: [...of.keys, key] });
    }
    for (const [whole, { sum, keys }] of apart) {
      if (thens.every((t) => sum <= t.get(`${whole} #`).max)) for (const key of keys) now.delete(key);
    }
    for (const [key, { count, max }] of now) {
      const had = thens.filter((t) => t.has(key)).map((t) => t.get(key).max);
      const start = from.get(key);
      if (count > mostOf(thens.map((t) => t.get(key)?.count ?? 0), merging ? (start?.count ?? 0) : undefined)) {
        rises.push(`${path}: + ${key}`);
      } else if (had.length > 0 && max > mostOf(had, start?.max)) {
        rises.push(`${path}: ${key} rose to ${max}`);
      }
    }
    // ` | ` sites: added beyond deleted, per (rule, verdict). In a merge a side may add what the other side added.
    const nowSites = sitesOf(after);
    const sides = present.map(sitesOf);
    const nets = sides.map((b) => siteSurplus(b, nowSites));
    const theirs = merging ? siteSurplus(sitesOf(base), sides[1]) : new Map();
    for (const g of new Set(nets.flatMap((n) => [...n.keys()]))) {
      const by = nets.map((n) => n.get(g) ?? 0);
      const over = merging ? by[0] - (theirs.get(g) ?? 0) : Math.min(...by);
      if (over > 0 && by.some((n) => n > 0)) rises.push(`${path}: + ${over} \`${g}\` line(s) beyond those deleted`);
    }
  }
  return rises;
}

/** An entry that was `x: 3` and is `x: null` or `x: MORE` has no limit any more. */
function numbersLost(then, now) {
  for (const [key] of then) {
    const m = /^("[^"]*"|[\w$]+)\s*:\s*#$/.exec(key);
    if (!m || now.has(key)) continue;
    if ([...now.keys()].some((k) => k.startsWith(m[1]) && /^\s*:/.test(k.slice(m[1].length)))) return true;
  }
  return false;
}

/**
 * A list or gate written new beside one deleted took its place: read it
 * against the one it replaced, so a new name is not a new census.
 */
function withPredecessors(changes) {
  const gone = changes.filter((c) => c.after === null && c.befores.some((b) => b !== null));
  return changes.map((c) => {
    if (c.after === null || c.befores.some((b) => b !== null)) return c;
    const alike = gone.filter((g) => (isLimitFile(c.path) && isLimitFile(g.path)) || (isGateScript(c.path) && isGateScript(g.path)));
    // Only the one it repeats: most of the old lines are in the new text.
    const heirOf = alike.find((g) => {
      const lines = g.befores.find((b) => b !== null).split("\n").map(bare).filter((l) => l.length > 3);
      const mine = new Set(c.after.split("\n").map(bare));
      return lines.length > 0 && lines.filter((l) => mine.has(l)).length * 2 >= lines.length;
    });
    return heirOf ? { ...c, befores: heirOf.befores } : c;
  });
}

/** A line with its numbers taken out. */
function bare(line) {
  return line.replace(/\d+/g, "#").trim();
}

/**
 * What a commit may be asked: only a rule its parents already carried, so
 * nobody is judged by one they could not read. `texts` is this script as each
 * parent had it.
 */
export function rulesOf(texts) {
  if (texts.every((t) => (t ?? "").includes("export function listsOf"))) return "all";
  if (texts.every((t) => (t ?? "").includes("export function exemptionsOf"))) return "lists";
  return "names";
}

/**
 * The decision for one commit's changes. `opts` is `risesIn`'s, and `merge`:
 * a merge cannot be a commit of its own, and nobody approved it, so it raises
 * nothing at all.
 */
export function judge(changes, message, opts = {}) {
  // What this commit took out of the lists: a list that only moved to another file pays with it.
  let spare = 0;
  if (!opts.merge) {
    for (const c of changes) {
      if (!isGateScript(c.path) || c.after === null || !c.befores[0]) continue;
      const now = listsOf(c.after);
      for (const [name, l] of limitsOf(c.path, c.befores[0], opts.datas?.[0] ?? new Map())) {
        if (l.kind === "list" && !now.has(name)) spare += l.size;
      }
    }
  }
  const rises = withPredecessors(changes).flatMap((c) => risesIn(c.path, c.befores, c.after, { ...opts, base: c.base ?? null }));
  // A new list file beside a script that lost its list is that list, moved out.
  if (spare > 0 && (opts.rules ?? "all") === "all") {
    for (const c of changes) {
      if (!isLimitFile(c.path) || c.after === null || c.befores.some((b) => b !== null)) continue;
      const held = c.after.split("\n").filter((l) => l.trim() && !l.trim().startsWith("#")).length;
      if (held > spare) rises.push(`${c.path}: a list of ${spare} moved out of a gate and holds ${held}`);
    }
  }
  const errors = [];
  if (rises.length > 0 && opts.merge) {
    errors.push("a merge raises nothing — resolve to what the two sides say together, and raise it in a commit of its own");
  } else if (rises.length > 0) {
    const others = changes.map((c) => c.path).filter((p) => !isGateFile(p));
    if (others.length > 0) {
      errors.push(
        `a ceiling rise is its own commit — unstage ${others.length} other file(s): ${others.slice(0, 8).join(", ")}` +
          (others.length > 8 ? " …" : ""),
      );
    }
    if (message !== undefined && !OWNER_RE.test(message)) {
      errors.push(`a ceiling rise quotes the owner: add a line  Owner: "<the owner's words approving it>"`);
    }
  }
  return { rises, errors };
}

/* ───────────────────────── git ───────────────────────── */

function git(args, opts = {}) {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28, ...opts });
  } catch {
    return null;
  }
}

/** A file's text at a revision (`:path` = the index), or null. */
function show(rev, path) {
  return git(["show", `${rev}:${path}`]);
}

function relevant(path) {
  return isGateScript(path) || isLimitFile(path);
}

const names = (out) => (out ?? "").split("\n").filter(Boolean);

/**
 * The changes from `parents` to `rev` (`""` = the index), and what `judge`
 * needs with them. A script whose list was only NAMED as data is a change too.
 */
function readCommit(paths, parents, rev) {
  const base = parents.length > 1 ? git(["merge-base", ...parents])?.trim() || null : null;
  const datas = parents.map((p) => dataOf(show(p, DATA_FILE)));
  const data = dataOf(show(rev, DATA_FILE));
  const all = new Set(paths);
  for (const [script, held] of data) {
    if ([...held.keys()].some((name) => datas.every((d) => !d.get(script)?.has(name)))) all.add(SCRIPTS + script);
  }
  const changes = [...all].map((path) => ({
    path,
    befores: relevant(path) ? parents.map((p) => show(p, path)) : [],
    base: relevant(path) && base ? show(base, path) : null,
    after: relevant(path) ? show(rev, path) : null,
  }));
  const rules = rulesOf(parents.map((p) => show(p, SELF)));
  return { changes, opts: { data, datas, rules, merge: parents.length > 1 } };
}

function stagedCommit() {
  const parents = ["HEAD"];
  if (git(["rev-parse", "--verify", "--quiet", "MERGE_HEAD"]) !== null) parents.push("MERGE_HEAD");
  let paths = names(git(["diff", "--cached", "--name-only", "--no-renames"]));
  if (parents.length > 1) {
    const theirs = new Set(names(git(["diff", "--cached", "--name-only", "--no-renames", "MERGE_HEAD"])));
    paths = paths.filter((p) => theirs.has(p));
  }
  return readCommit(paths, parents, "");
}

/** One commit, merges included: a merge's own changes are the files that differ from every parent. */
function madeCommit(sha) {
  const parents = names(git(["rev-parse", `${sha}^@`]));
  if (parents.length === 0) return null;
  const sets = parents.map((p) => new Set(names(git(["diff-tree", "--name-only", "--no-renames", "-r", p, sha]))));
  return readCommit([...sets[0]].filter((f) => sets.every((s) => s.has(f))), parents, sha);
}

/** What the table and the scripts say of each other today: a name for nothing is a hole kept open. */
function auditTable(root) {
  const dir = `${root}/${SCRIPTS}`;
  const data = dataOf(existsSync(`${root}/${DATA_FILE}`) ? readFileSync(`${root}/${DATA_FILE}`, "utf8") : "");
  const scripts = readdirSync(dir).filter((f) => isGateScript(SCRIPTS + f));
  const problems = [];
  const counted = [];
  const unread = [];
  let named = 0;
  for (const f of scripts) {
    const all = listsOf(readFileSync(dir + f, "utf8"));
    for (const [name, l] of all) {
      if (data.get(f)?.has(name)) named += 1;
      else if (l.kind === "computed") unread.push(`${f} ${name} = ${l.value.replace(/\s+/g, " ").slice(0, 90)}`);
      else if (l.kind === "number" || l.size > 0) counted.push(`${f} ${name} — ${l.kind} ${l.size}`);
    }
  }
  for (const [f, held] of data) {
    if (!scripts.includes(f)) {
      problems.push(`${DATA_FILE} names ${f}, which is not a gate's script`);
      continue;
    }
    const all = listsOf(readFileSync(dir + f, "utf8"));
    for (const name of held.keys()) if (!all.has(name)) problems.push(`${DATA_FILE} names ${name} in ${f}, which declares no such constant`);
  }
  return { scripts, problems, counted, unread, named };
}

function report(label, verdict) {
  for (const r of verdict.rises) console.error(`  ↑ ${r}`);
  for (const e of verdict.errors) console.error(`  ✖ ${label}: ${e}`);
}

function main(argv) {
  const root = git(["rev-parse", "--show-toplevel"])?.trim();
  if (root) process.chdir(root);
  if (argv.includes("--census")) {
    const { counted, unread } = auditTable(root ?? ".");
    console.log(`counted:\n  ${counted.join("\n  ")}\nnot read (made by code):\n  ${unread.join("\n  ")}`);
    return 0;
  }
  if (argv.includes("--lint")) {
    // A gate that cannot see its base has checked nothing, and says so by failing (audit 3 #3).
    const blind = (why) => {
      console.error(
        `  ✖ ceiling-rises: ${why}, so no commit can be read against it.\n` +
          "    Fetch it: git fetch --unshallow origin '+refs/heads/master:refs/remotes/origin/master'  (in CI: GIT_DEPTH 0)",
      );
      return 1;
    };
    if (!root) return blind("this is no git checkout");
    if (git(["rev-parse", "--is-shallow-repository"])?.trim() !== "false") return blind("this clone is shallow");
    const base = git(["merge-base", "origin/master", "HEAD"])?.trim();
    if (!base) return blind("there is no merge base with origin/master");
    const out = git(["rev-list", "--reverse", `${base}..HEAD`]);
    if (out === null) return blind("git could not list the commits since the base");
    const table = auditTable(root);
    if (table.scripts.length === 0) return blind("there is no gate script here");
    const shas = names(out);
    let failed = 0;
    let merges = 0;
    for (const sha of shas) {
      const commit = madeCommit(sha);
      if (commit === null) return blind(`commit ${sha.slice(0, 10)} has no parent here`);
      if (commit.opts.merge) merges += 1;
      const verdict = judge(commit.changes, git(["log", "-1", "--format=%B", sha]) ?? "", commit.opts);
      if (verdict.errors.length > 0) {
        failed += 1;
        report(`commit ${sha.slice(0, 10)}`, verdict);
      }
    }
    for (const p of table.problems) console.error(`  ✖ ${p}`);
    console.log(
      `ceiling-rises: ${shas.length} commit(s) since ${base.slice(0, 10)} replayed, ${merges} of them merges; ${failed} refused. ` +
        `${table.counted.length} limits counted in ${table.scripts.length} scripts, ${table.named} constants named as data.`,
    );
    return failed + table.problems.length > 0 ? 1 : 0;
  }
  if (argv.includes("--staged")) {
    const at = argv.indexOf("--message");
    const message = at >= 0 && argv[at + 1] && existsSync(argv[at + 1]) ? readFileSync(argv[at + 1], "utf8") : undefined;
    const { changes, opts } = stagedCommit();
    const verdict = judge(changes, message, opts);
    if (verdict.errors.length > 0) {
      console.error("");
      report("ceiling-rises", verdict);
      console.error("");
      return 1;
    }
    return 0;
  }
  console.error("usage: ceiling-rises.mjs --staged [--message <file>] | --lint | --census");
  return 2;
}

if (process.argv[1] && process.argv[1].endsWith("ceiling-rises.mjs")) process.exit(main(process.argv.slice(2)));

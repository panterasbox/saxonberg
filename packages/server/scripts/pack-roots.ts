/**
 * pack-roots — the lint family's shared reader of the capability packs.
 *
 * Which shipped packs carry a `src/`, and which class-namespace roots
 * that `src/` backs (the manifest `root` plus every `requires.title`
 * claim — the installer's `namespaceRootsOf`, mirrored minimally, the
 * same license `check-untitled-paths` already takes for the content
 * walk: a script does not import the mudlib). `classFileOf` is the
 * scripts' twin of `StuffApi.resolveClassFile`: a class path under a
 * pack root resolves into that pack's `src/` and nowhere else; anything
 * else is the kernel tree's.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { dirname, join, relative, resolve, sep } from "path";
import { fileURLToPath } from "url";
import ts from "typescript";
import YAML from "yaml";

const HERE = dirname(fileURLToPath(import.meta.url));
export const SERVER_SRC = join(HERE, "..", "src");
export const MUD = join(SERVER_SRC, "mud");
export const CONTENT = join(HERE, "..", "..", "content");

export interface PackSource {
  /** The pack id (`arcana`). */
  id: string;
  /** Absolute pack dir. */
  packDir: string;
  /** Absolute `src/` dir. */
  srcDir: string;
  /** The class-namespace roots this `src/` backs (`/arcana`, plus claims). */
  roots: string[];
  /** A test-only pack (`testOnly: true` — refused outside a test world). */
  testOnly: boolean;
}

interface Manifest {
  id: string;
  root?: string;
  testOnly?: boolean;
  requires?: { title?: Array<{ extent: string }> };
}

/**
 * The manifests do not change during a lint run, and `extendsAny` is called
 * once per content row with this as its default — re-parsing ~65 manifests
 * per row made `lint:locations` take 10+ minutes. Read once per directory.
 */
const packSourcesCache = new Map<string, PackSource[]>();

/** Every shipped pack that ships a `src/`, with the roots it backs. */
export function packSources(contentDir: string = CONTENT): PackSource[] {
  const cached = packSourcesCache.get(contentDir);
  if (cached) return cached;
  const read = readPackSources(contentDir);
  packSourcesCache.set(contentDir, read);
  return read;
}

/**
 * ⭐ A gate that reads nothing has checked nothing: with the tree moved or not
 * checked out, a gate at a ceiling of 0 counted nothing and passed. So the
 * readers the gates share refuse an empty one (sweep-2 audit 3). A fixture's
 * own directory may be empty; the kernel's and the packs' may not.
 */
function refuseEmpty(what: string, dir: string, found: number): void {
  if (found === 0) throw new Error(`no ${what} under ${dir} — a gate that reads nothing has checked nothing`);
}

function readPackSources(contentDir: string): PackSource[] {
  if (!existsSync(contentDir)) {
    if (contentDir === CONTENT) refuseEmpty("pack", contentDir, 0);
    return [];
  }
  const out: PackSource[] = [];
  for (const pack of readdirSync(contentDir).sort()) {
    const packDir = join(contentDir, pack);
    const manifestFile = join(packDir, "pack.yaml");
    const srcDir = join(packDir, "src");
    if (!existsSync(manifestFile) || !existsSync(srcDir) || !statSync(srcDir).isDirectory()) continue;
    const m = YAML.parse(readFileSync(manifestFile, "utf8")) as Manifest;
    const all = new Set<string>([m.root ?? `/${m.id}`]);
    for (const t of m.requires?.title ?? []) all.add(t.extent);
    // Descendant roots are dropped — one src/, one covering root — the
    // installer's namespaceRootsOf, mirrored (a locality pack claims
    // extents inside its own root, and a descendant root would misdirect
    // longest-prefix class resolution into the wrong src/ subpath).
    const roots = [...all].filter(
      (r) => ![...all].some((o) => o !== r && (r === o || r.startsWith(o + "/"))),
    );
    out.push({ id: m.id, packDir, srcDir, roots, testOnly: m.testOnly === true });
  }
  if (contentDir === CONTENT) refuseEmpty("pack that ships code", contentDir, out.length);
  return out;
}

/** The pack whose namespace root is the longest prefix of `classPath`, or null. */
export function packOfClassPath(
  classPath: string,
  sources: readonly PackSource[],
): { pack: PackSource; root: string } | null {
  let best: { pack: PackSource; root: string } | null = null;
  for (const pack of sources) {
    for (const root of pack.roots) {
      if (classPath === root || classPath.startsWith(root + "/")) {
        if (!best || root.length > best.root.length) best = { pack, root };
      }
    }
  }
  return best;
}

/**
 * The file a class path names: `<srcDir>/<rel>.ts` inside the owning
 * pack, else `<mud>/<path>.ts` in the kernel tree. A pack-namespace
 * path never falls back to the kernel.
 */
export function classFileOf(
  classPath: string,
  sources: readonly PackSource[],
  mudDir: string = MUD,
): string {
  const hit = packOfClassPath(classPath, sources);
  if (hit) return join(hit.pack.srcDir, classPath.slice(hit.root.length + 1) + ".ts");
  return join(mudDir, classPath.slice(1) + ".ts");
}

/**
 * Whether the class at `classPath` composes `mixin`, transitively through
 * its bases — text over each `extends` expression in the file, then each
 * identifier in it resolved through that file's own imports.
 *
 * ⭐ The point is that a combination written tomorrow
 * (`CastMixin(MakerMixin(NPC))`) is covered without any gate being told
 * about it. An enumerated list of "the Cast classes" is exactly the
 * shape that rotted into `lint:family` being derived in the first place.
 *
 * ⚠ It matches EVERY `class X extends …` in the file, not only an
 * exported one: `/platform/idea/Business` resolves to a bare
 * `class BusinessEntity` that the module exports as its default further
 * down (the `Bank`→`BankCounter` naming convention). Anchoring on
 * `export` silently read that file as composing nothing.
 *
 * ⚠⚠ It also follows a **same-file `const XBase = …` binding**, which is
 * how every deep stack in the tree is actually written: `Creature`,
 * `Character`, `NPC`, `Avatar` and pets' `KeptAnimal` all read
 * `const XBase = AMixin(BMixin(Base)); class X extends XBase {}`. Until
 * 2026-09-10 the `extends` text was `XBase` alone and the identifier
 * resolved through imports only, so **every one of them composed
 * nothing** as far as this reader was concerned — `lint:identity` passed
 * because its Cast rows happen to name their mixin inline, not because
 * it was looking. A gate that answers `no` to every question is the
 * failure class the derived family exists to prevent.
 */
export function composesMixin(
  classPath: string,
  mixin: string,
  sources: readonly PackSource[],
  cache: Map<string, boolean> = new Map(),
  seen: Set<string> = new Set(),
): boolean {
  const key = `${mixin}|${classPath}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  if (seen.has(key)) return false;
  seen.add(key);

  const file = classFileOf(classPath, sources);
  if (!existsSync(file)) return false;
  const source = readFileSync(file, "utf8");
  const exprs = extendsExpressions(source);
  if (exprs.length === 0) return false;
  const wanted = new RegExp(`\\b${mixin}\\b`);
  for (const expr of exprs) {
    if (wanted.test(expr)) {
      cache.set(key, true);
      return true;
    }
  }
  for (const expr of exprs) {
    for (const id of new Set(expr.match(/[A-Za-z_$][\w$]*/g) ?? [])) {
      const base = importedClassPath(source, id, file, sources);
      if (base && composesMixin(base, mixin, sources, cache, seen)) {
        cache.set(key, true);
        return true;
      }
    }
  }
  cache.set(key, false);
  return false;
}

/**
 * Every `class X extends <expr>` expression in a file, with same-file
 * `const` bases inlined — so `const XBase = AMixin(B); class X extends
 * XBase {}` reads as `AMixin(B)` and not as the bare word `XBase`.
 *
 * Exported for the gate's own tests; the inlining is transitive (a base
 * built from another base) and cycle-guarded by the visited set.
 */
const ancestryCache = new Map<string, boolean>();
/** `extendsAny`'s pack sources when its caller passes none — read once. */
let defaultPackSources: PackSource[] | null = null;

/** `/a/b/../c` → `/a/c`. Shared by the ancestry walk below. */
export function normalizeClassPath(p: string): string {
  const out: string[] = [];
  for (const seg of p.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return "/" + out.join("/");
}

/**
 * Does `classPath` extend — transitively, and THROUGH MIXIN CALLS — any
 * of `roots`?
 *
 * ⚠⚠ The mixin call is the whole difficulty, and the reason a naive
 * `extends (\w+)` is useless here: a room class is
 * `class AuthoredWorking extends WorkingMixin(Locale)`,
 * and the first identifier after `extends` is the MIXIN. Reading it as
 * the base made every pack room invisible — and a gate that never fires
 * reads exactly like a gate that passes. So every identifier in the
 * extends clause is a candidate, each resolved through its own import;
 * `A(B(C))` answers on `C`.
 *
 * ⭐ Lifted here from `check-location-classes.ts` on 2026-10-05, at its
 * second consumer (`check-location-graph`), which is this repo's own
 * promote-at-the-third-consumer rule read one short — a class-ancestry
 * walk is substrate, and two copies of this particular walk would drift
 * in exactly the way the comment above describes.
 */
export function extendsAny(
  classPath: string,
  roots: readonly string[],
  depth = 0,
  given?: readonly PackSource[],
): boolean {
  if (roots.includes(classPath)) return true;
  if (depth > 6) return false;
  const key = roots.join("|") + "  " + classPath;
  const cached = ancestryCache.get(key);
  if (cached !== undefined) return cached;
  ancestryCache.set(key, false); // cycle guard
  // ⚠ Read once, after the cache: a `= packSources()` default re-read every
  // pack manifest on EVERY call, cache hits included — ~20 ms × thousands
  // of rows made `lint:locations` and `lint:location-graph` take minutes.
  const sources = given ?? (defaultPackSources ??= packSources());
  let src: string;
  try {
    src = readFileSync(classFileOf(classPath, sources), "utf8");
  } catch {
    return false;
  }
  // The LAST `class X extends …` wins: a module that builds a stack into
  // a `const Base` and then exports `class X extends Base` names the
  // composition, and the export is what a row resolves to.
  const clauses = [...src.matchAll(/class\s+\w+\s+extends\s+([^{]+?)\s*\{/g)];
  const clause = clauses[clauses.length - 1]?.[1];
  const consts = [...src.matchAll(/const\s+(\w+)\s*=\s*([^;]+);/g)];
  const candidates: string[] = [];
  const collect = (text: string, seen = new Set<string>()): void => {
    for (const id of text.match(/[A-Za-z_$][\w$]*/g) ?? []) {
      if (seen.has(id)) continue;
      seen.add(id);
      candidates.push(id);
      // A local `const Base = Mixin(Real)` is one more hop to unwrap.
      const local = consts.find((c) => c[1] === id);
      if (local) collect(local[2]!, seen);
    }
  };
  if (clause) collect(clause);
  for (const name of candidates) {
    const imp = new RegExp(
      `import\\s+(?:type\\s+)?(?:${name}\\b|\\{[^}]*\\b${name}\\b[^}]*\\})[^;]*?from\\s+['"]([^'"]+)['"]`,
    ).exec(src);
    if (!imp) continue;
    const spec = imp[1]!;
    const asMudPath = spec.startsWith("@saxonberg/server/mud/")
      ? "/" + spec.slice("@saxonberg/server/mud/".length)
      : spec.startsWith(".")
        ? classPath.slice(0, classPath.lastIndexOf("/")) + "/" + spec
        : null;
    if (asMudPath === null) continue;
    if (extendsAny(normalizeClassPath(asMudPath), roots, depth + 1, sources)) {
      ancestryCache.set(key, true);
      return true;
    }
  }
  return false;
}

export function extendsExpressions(source: string): string[] {
  const out = [...source.matchAll(/\bclass\s+\w+\s+extends\s+([^{]+)\{/g)]
    .map((m) => (m[1] ?? "").trim())
    .filter(Boolean);
  const visited = new Set<string>();
  // Breadth-first over identifiers: anything named in an expression that
  // is bound by a same-file `const` contributes that binding's text too.
  for (let i = 0; i < out.length; i++) {
    for (const id of new Set(out[i]?.match(/[A-Za-z_$][\w$]*/g) ?? [])) {
      if (visited.has(id)) continue;
      visited.add(id);
      const bound = constBinding(source, id);
      if (bound) out.push(bound);
    }
  }
  return out;
}

/**
 * The initializer text of a same-file `const <id> = …;`, or null.
 *
 * Scanned by balancing brackets to the terminating `;` rather than by
 * regex, because every real base stack spans dozens of lines and nests
 * parentheses to a depth of twenty.
 */
function constBinding(source: string, id: string): string | null {
  const decl = new RegExp(`(?:^|[\\n;])\\s*(?:export\\s+)?const\\s+${id}\\s*(?::[^=]+)?=`, "m");
  const at = decl.exec(source);
  if (!at) return null;
  let i = at.index + at[0].length;
  let depth = 0;
  const start = i;
  for (; i < source.length; i++) {
    const ch = source[i];
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth--;
    else if (ch === ";" && depth <= 0) break;
  }
  const text = source.slice(start, i).trim();
  return text.length ? text : null;
}

/** The class path a source file backs — the inverse of `classFileOf`. */
export function classPathOfFile(
  file: string,
  sources: readonly PackSource[],
  mudDir: string = MUD,
): string | null {
  for (const pack of sources) {
    if (file.startsWith(pack.srcDir + "/")) {
      const rel = relative(pack.srcDir, file).replace(/\.ts$/, "");
      return `${pack.roots[0]}/${rel}`;
    }
  }
  if (file.startsWith(mudDir + "/")) {
    return "/" + relative(mudDir, file).replace(/\.ts$/, "");
  }
  return null;
}

/** Resolve an imported identifier to the class path its module backs. */
function importedClassPath(
  source: string,
  id: string,
  file: string,
  sources: readonly PackSource[],
): string | null {
  const re = /import\s+([^;]*?)\s+from\s+['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    const clause = m[1] ?? "";
    const spec = m[2] ?? "";
    if (!new RegExp(`\\b${id}\\b`).test(clause)) continue;
    if (spec.startsWith("@saxonberg/server/mud/")) {
      return "/" + spec.slice("@saxonberg/server/mud/".length);
    }
    if (spec.startsWith(".")) {
      return classPathOfFile(resolve(dirname(file), spec) + ".ts", sources);
    }
    // ⭐ A pack extending ANOTHER pack's class imports it by package
    // specifier (`@saxonberg/content-trade-textiles/source/thing/TextileStock`
    // — silk's `RawSilk`). Unfollowed, the base read as fieldless and every
    // key a row inherited from it counted as an orphan: a finding invented
    // by the reader, not the row.
    const pack = /^@saxonberg\/content-([^/]+)\/(.+)$/.exec(spec);
    if (pack) {
      return classPathOfFile(join(CONTENT, pack[1]!, pack[2]!) + ".ts", sources);
    }
    return null;
  }
  return null;
}

/** Every `.ts` module under a pack's `src/`, `__tests__` excluded. */
export function packSrcFiles(srcDir: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        if (entry === "__tests__" || entry === "node_modules") continue;
        walk(full);
      } else if (entry.endsWith(".ts") && !entry.endsWith(".d.ts")) {
        out.push(full);
      }
    }
  };
  walk(srcDir);
  if (srcDir.startsWith(MUD)) refuseEmpty("module", srcDir, out.length);
  return out;
}

/** One command controller module, and who ships it. */
export interface ControllerFile {
  /** Absolute file path. */
  file: string;
  /** The pack id that ships it, or `'kernel'`. */
  owner: string;
  /** Repo-relative path, for reporting (`packages/content/…`, `packages/server/src/…`). */
  rel: string;
}

/**
 * ⭐⭐ Every command controller module in the tree — the ONE enumerator
 * the controller gates share (controllers-are-io W0, D26).
 *
 * Five homes, every one of which a shipped gate has missed at least once:
 *
 *   1. the kernel's `platform/idea/cmd/**`;
 *   2. the kernel's `lib/**\/*Controller.ts` — the inherited bases
 *      (`CommandController`, `EngagedActController`);
 *   3. the kernel's `world/**\/idea/cmd/**` (none today; the rule holds a
 *      place for them so the first one is counted the day it lands);
 *   4. every pack's `src/**\/idea/cmd/**` — ⚠ at ANY depth, which is what
 *      reaches the domain-local controllers at
 *      `<pack>/src/<locality>/idea/cmd/` (`check-instrument-args` read only
 *      `src/idea/cmd/` and missed all ten);
 *   5. every pack's `src/lib/**\/*Controller.ts` — a pack's own bases
 *      (`IceActController`, `HallController`, `LettingController`).
 *
 * A file qualifies by its NAME (`*Controller.ts`, or `*ControllerBase.ts`
 * — a noun's shared base, `BankingControllerBase`, `WikiControllerBase`)
 * inside one of those homes; `__tests__` and `node_modules` are never
 * walked. ⚠ The base suffix was missed until controllers-are-io W7: the
 * four shipped bases' helpers were invisible to every controller census,
 * and a switch controller split into a base + one controller per
 * subcommand would have looked like a burn-down it was not.
 */
export function controllerFiles(
  contentDir: string = CONTENT,
  mudDir: string = MUD,
): ControllerFile[] {
  const out: ControllerFile[] = [];
  const seen = new Set<string>();
  const repo = join(mudDir, "..", "..", "..", "..");
  const push = (file: string, owner: string): void => {
    if (seen.has(file) || !/Controller(?:Base)?\.ts$/.test(file)) return;
    seen.add(file);
    out.push({ file, owner, rel: relative(repo, file) });
  };
  const underCmd = (file: string, base: string): boolean =>
    /(^|\/)idea\/cmd\//.test(relative(base, file));
  for (const file of tsFilesUnder(join(mudDir, "platform", "idea", "cmd"))) push(file, "kernel");
  for (const file of tsFilesUnder(join(mudDir, "lib"))) push(file, "kernel");
  const world = join(mudDir, "world");
  for (const file of tsFilesUnder(world)) if (underCmd(file, world)) push(file, "kernel");
  for (const pack of packSources(contentDir)) {
    for (const file of packSrcFiles(pack.srcDir)) {
      const rel = relative(pack.srcDir, file);
      if (underCmd(file, pack.srcDir) || rel.startsWith("lib/")) push(file, pack.id);
    }
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

/**
 * Every mud source module — the kernel's `src/mud/**` and every pack's
 * `src/**` — `__tests__` excluded. The corpus the whole-tree census gates
 * (`lint:duck-typing`, `lint:mixin-files`, `lint:mixin-clusters`) read.
 */
export function mudSourceFiles(
  contentDir: string = CONTENT,
  mudDir: string = MUD,
): Array<{ file: string; owner: string }> {
  const out: Array<{ file: string; owner: string }> = [];
  for (const file of tsFilesUnder(mudDir)) out.push({ file, owner: "kernel" });
  for (const pack of packSources(contentDir)) {
    for (const file of packSrcFiles(pack.srcDir)) out.push({ file, owner: pack.id });
  }
  return out;
}

/**
 * Strip block and line comments, keeping every line where it was (a
 * finding's line number must point at the code, never at a shifted line).
 * String contents are left alone; a gate that cares masks them itself.
 */
export function stripComments(src: string): string {
  const blank = (m: string): string => m.replace(/[^\n]/g, " ");
  return src.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:\\])\/\/[^\n]*/g, (m, pre: string) => pre + blank(m.slice(pre.length)));
}

/**
 * ⭐ The census-then-ratchet verdict every count-only-falls gate prints
 * (docs/lint-family.md): above the ceiling fails with the findings; BELOW
 * it also fails, asking for the ceiling to be lowered — a ratchet that is
 * not re-pinned stops ratcheting. Returns whether the line held.
 */
export function ratchet(
  gate: string,
  label: string,
  count: number,
  ceiling: number,
  findings: readonly string[],
  advice: string,
): boolean {
  if (count > ceiling) {
    console.error(`${gate}: ✗ ${label}: ${count}, above the ceiling of ${ceiling}.\n`);
    for (const f of findings) console.error(`  ✗ ${f}`);
    console.error(`\n${advice}`);
    return false;
  }
  if (count < ceiling) {
    console.error(
      `${gate}: ${label} has FALLEN to ${count} and the ceiling is still ${ceiling}. ` +
        `Lower it — a ratchet that is not re-pinned stops ratcheting.`,
    );
    return false;
  }
  console.log(`${gate}: ${label} ${count} / ceiling ${ceiling} ✔`);
  return true;
}

/** Parse one module for an AST census (no type information; syntax only). */
export function parseTs(file: string, text: string = readFileSync(file, "utf8")): ts.SourceFile {
  return ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
}

/**
 * Every `cmd/**\/*.yaml` command VIEW under every shipped pack's
 * `content/` — ⚠ every pack, a content-only locality included.
 *
 * ⚠ A `cmd` dir is views UNLESS its parent is `idea` — the shipped path
 * rule (`<root>/idea/cmd/**` holds CONTROLLER rows, which carry `class:`
 * and no `verbs:`). Moved here from `check-verb-collisions` at the view
 * gates' arrival (controllers-are-io W0), so every view gate reads one walk.
 */
export function commandViewFiles(contentDir: string = CONTENT): string[] {
  if (!existsSync(contentDir)) {
    if (contentDir === CONTENT) refuseEmpty("pack", contentDir, 0);
    return [];
  }
  const out: string[] = [];
  const walk = (dir: string): void => {
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.endsWith(".yaml")) continue;
      const parts = full.split(sep);
      const cmdAt = parts.lastIndexOf("cmd");
      if (cmdAt < 1 || parts[cmdAt - 1] === "idea") continue;
      out.push(full);
    }
  };
  for (const pack of readdirSync(contentDir).sort()) {
    const content = join(contentDir, pack, "content");
    if (existsSync(content)) walk(content);
  }
  return out;
}

/** One parsed command view. */
export interface CommandView {
  /** Absolute file. */
  file: string;
  /** Pack-relative-to-content path (`platform/cmd/perception/look.yaml`). */
  rel: string;
  /** The pack id. */
  pack: string;
  /** The parsed YAML. */
  doc: Record<string, unknown>;
}

/** Every command view, parsed; an unparseable one is skipped (`lint:command-views` reports it). */
export function commandViews(contentDir: string = CONTENT): CommandView[] {
  const out: CommandView[] = [];
  for (const file of commandViewFiles(contentDir)) {
    const fromPack = relative(contentDir, file).split(sep);
    const pack = fromPack[0]!;
    const rel = fromPack.slice(2).join("/");
    try {
      const doc = YAML.parse(readFileSync(file, "utf8")) as Record<string, unknown> | null;
      if (doc && typeof doc === "object") out.push({ file, rel, pack, doc });
    } catch {
      /* lint:command-views owns the parse failure */
    }
  }
  return out;
}

/**
 * A view's `controller:` value as an absolute template path — the
 * dispatcher's one rule: absolute stays, relative resolves against the
 * view's own document directory (`platform/cmd/x/y.yaml` → `/platform/cmd/x`).
 */
export function controllerPathOf(viewRel: string, controller: unknown): string | null {
  if (typeof controller !== "string" || controller.length === 0) return null;
  if (controller.startsWith("/")) return normalizeClassPath(controller);
  const dir = "/" + viewRel.split("/").slice(0, -1).join("/");
  return normalizeClassPath(`${dir}/${controller}`);
}

/** One `static _mixinName` declaration, and where it was written. */
export interface MixinDeclaration {
  /** The declared name (`ShipmentDeskMixin`), or `''` when unresolvable. */
  name: string;
  /** The verbatim initializer text, for reporting an unresolvable one. */
  expr: string;
  /** Absolute file it was declared in. */
  file: string;
  /** The pack id that ships it, or `'kernel'`. */
  owner: string;
  /** Its `static _mixinRefusal`, when the declaration carries one. */
  refusal?: string;
}

/**
 * Every `static _mixinName` declared in the kernel tree and in every
 * pack's `src/` — the flat mixin namespace, read from its one
 * declaration site.
 *
 * ⭐ This is the build-time twin of `MixinApi.registerComposedMixins`,
 * which fills the same namespace at runtime by walking `queryMixins`
 * over each class a pack's rows name. They agree because both read
 * `_mixinName`; they differ in reach, and deliberately — the runtime
 * knows only what an installed pack composes, while this sees every
 * declaration on disk, which is what lets `lint:mixin-names` refuse a
 * collision before anybody boots into it.
 *
 * ⚠ A name bound through a module const (`static _mixinName =
 * WORKING_MIXIN`) is resolved through that same file's `const WORKING_MIXIN
 * = '…'`, because most pack mixins are written that way. A name that
 * resolves to neither a literal nor a same-file const is skipped rather
 * than guessed at.
 */
export function declaredMixins(
  contentDir: string = CONTENT,
  mudDir: string = MUD,
): MixinDeclaration[] {
  const out: MixinDeclaration[] = [];
  const scan = (file: string, owner: string): void => {
    const source = readFileSync(file, "utf8");
    if (!source.includes("_mixinName")) return;
    for (const m of source.matchAll(
      // ⚠ Anchored at line start (after indentation) so a TSDoc line
      // DISCUSSING the static — `* \`static _mixinName = …\`` — is not
      // read as declaring one. One such comment in `lib/slot/Attired.ts`
      // was enough to fail the gate on a file that declares it correctly
      // three lines further down.
      /^[ \t]*static\s+(?:override\s+)?_mixinName\s*(?::[^=]+)?=\s*([^;\n]+)/gm,
    )) {
      const expr = (m[1] ?? "").trim();
      const name = literalOrConst(expr, source);
      // ⚠ An expression this reader cannot resolve is REPORTED, never
      // skipped. Skipping is how a census undercounts in silence, and
      // this one is load-bearing twice over: the runtime's own reader
      // (`PackLogic.registerPackMixins`) resolves the same three forms,
      // so a fourth form would be a mixin nothing could name.
      out.push({ name: name ?? "", expr, file, owner, refusal: refusalNear(source) });
    }
  };
  for (const file of tsFilesUnder(mudDir)) scan(file, "kernel");
  for (const pack of packSources(contentDir)) {
    for (const file of packSrcFiles(pack.srcDir)) scan(file, pack.id);
  }
  return out;
}

/**
 * A quoted literal, the value of a same-file `const NAME = '…'`, or a
 * `Mixins.<Key>` member read off the kernel registry.
 *
 * ⚠ All three forms are in the tree and the third is the most common in
 * the kernel (`static _mixinName: string = Mixins.Registrar`). Reading
 * only literals saw 165 of 167 kernel mixins and called the other two
 * absent — the kind of quiet undercount a census gate must not ship.
 */
function literalOrConst(expr: string, source: string): string | null {
  const lit = /^['"`]([^'"`]+)['"`]/.exec(expr);
  if (lit) return lit[1] ?? null;
  const member = /^Mixins\.([A-Za-z_$][\w$]*)/.exec(expr);
  if (member) return kernelMixins()[member[1] ?? ""] ?? null;
  const id = /^[A-Za-z_$][\w$]*/.exec(expr);
  if (!id) return null;
  const bound = new RegExp(
    `const\\s+${id[0]}\\s*(?::[^=]+)?=\\s*['"\`]([^'"\`]+)['"\`]`,
  ).exec(source);
  return bound?.[1] ?? null;
}

let KERNEL_MIXINS: Record<string, string> | null = null;

/**
 * The kernel's `Mixins` const, read as text from `lib/mixin.ts`.
 *
 * Textual rather than imported for the reason the whole file is: a lint
 * script does not import the mudlib, whose module graph drags in the
 * runtime it is meant to be checking from outside.
 */
function kernelMixins(): Record<string, string> {
  if (KERNEL_MIXINS) return KERNEL_MIXINS;
  const out: Record<string, string> = {};
  const file = join(MUD, "lib", "mixin.ts");
  if (existsSync(file)) {
    const body = /export const Mixins = \{([\s\S]*?)\n\} as const;/.exec(
      readFileSync(file, "utf8"),
    );
    for (const m of (body?.[1] ?? "").matchAll(
      /^\s*([A-Za-z_$][\w$]*)\s*:\s*['"]([^'"]+)['"]/gm,
    )) {
      out[m[1] ?? ""] = m[2] ?? "";
    }
  }
  KERNEL_MIXINS = out;
  return out;
}

/** The file's `static _mixinRefusal`, if it declares one. */
function refusalNear(source: string): string | undefined {
  // ⚠ Matched to the SAME quote character it opened with. A class
  // matching any quote cut `"{} isn't a shipping desk"` at the
  // apostrophe and registered `{} isn` — a refusal sentence truncated
  // mid-word, in the one place a truncation reads as deliberate prose.
  const m = /^[ \t]*static\s+(?:override\s+)?_mixinRefusal\s*(?::[^=]+)?=\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/m.exec(
    source,
  );
  return m?.[2]?.replace(/\\(.)/g, "$1");
}

/** Every `.ts` module under a directory, `__tests__` excluded. */
function tsFilesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const entry of readdirSync(d)) {
      const full = join(d, entry);
      if (statSync(full).isDirectory()) {
        if (entry === "__tests__" || entry === "node_modules") continue;
        walk(full);
      } else if (entry.endsWith(".ts") && !entry.endsWith(".d.ts")) {
        out.push(full);
      }
    }
  };
  walk(dir);
  return out;
}

// ──────────────────────────────────────────────────────────────────────
// Template rows, and the EFFECTIVE row a gate must reason about
// ──────────────────────────────────────────────────────────────────────

/** One authored template file, as it sits on disk. */
export interface TemplateRow {
  /** Absolute file path. */
  file: string;
  /** The template path the file seeds. */
  path: string;
  /** The pack id, or `'kernel'` for a seed under `src/mud/seeds`. */
  pack: string;
  /** The parsed YAML, exactly as authored. */
  raw: Record<string, unknown>;
}

/** The row a clone actually sees: the parent chain folded in. */
export interface EffectiveRow {
  class: string | null;
  data: Record<string, unknown>;
  /** Parent paths, nearest first. */
  chain: string[];
  /** Why the chain could not be resolved, when it could not. */
  error: string | null;
  /** What THIS row removed from its ancestors, by field. */
  removed?: Record<string, RemovalRecord[]>;
  /** Malformed or dangling removal markers along the chain. */
  removalProblems?: string[];
}

/**
 * The content subdirectories that are NOT template rows — the installer's
 * rule mirrored: the three non-document dirs (`lib/paths.ts`
 * `NON_TEMPLATE_DIRS`), `kinds`, and every shipped kind's `dir` read from
 * the declarations (`content/kinds/*.yaml`) — never enumerated, so a new
 * document kind does not silently start reading as a malformed template.
 */
export function nonTemplateDirs(contentDir: string = CONTENT): Set<string> {
  const out = new Set(["settings", "subjects", "quantity", "kinds"]);
  for (const [dir] of shippedKindDirs(contentDir)) out.add(dir);
  return out;
}

/**
 * Every shipped kind's top-level content dir → the kind's name and file
 * extension, read from the `kind` declarations (the scripts' twin of the
 * installer's read; in-tree kinds — command views' `cmd` — have no dir).
 */
export function shippedKindDirs(contentDir: string = CONTENT): Map<string, { kind: string; ext: string }> {
  const out = new Map<string, { kind: string; ext: string }>();
  for (const d of kindDeclarations(contentDir)) {
    const shipped = ((d.data.traits ?? {}) as Record<string, unknown>).shipped as
      | { dir?: unknown; "in-tree"?: unknown; ext?: unknown }
      | undefined;
    // The installer's rule (`PackLogic.nonTemplateDirs`): an in-tree kind's
    // dir (`cmd`, `ops`) at the top of a tree holds documents too.
    const dir = typeof shipped?.dir === "string" ? shipped.dir : shipped?.["in-tree"];
    if (shipped && typeof dir === "string") {
      out.set(dir, { kind: d.name, ext: typeof shipped.ext === "string" ? shipped.ext : "yaml" });
    }
  }
  return out;
}

/**
 * ⭐ The dir names in-tree kinds ship under (`cmd`, `ops`, `offices`): a dir
 * of that name holds DOCUMENTS wherever it sits in a tree — unless its parent
 * is `idea` (the controller-template mirror). The installer's rule
 * (`PackLogic.walkFiles`), read from the kinds' own declarations.
 */
let inTreeCache: ReadonlySet<string> | null = null;
export function inTreeDirNames(contentDir: string = CONTENT): ReadonlySet<string> {
  if (inTreeCache && contentDir === CONTENT) return inTreeCache;
  const out = new Set<string>();
  for (const d of kindDeclarations(contentDir)) {
    const shipped = ((d.data.traits ?? {}) as Record<string, unknown>).shipped as { "in-tree"?: unknown } | undefined;
    if (typeof shipped?.["in-tree"] === "string") out.add(shipped["in-tree"]);
  }
  if (contentDir === CONTENT) inTreeCache = out;
  return out;
}

/** The content dir a kind ships in (`recipe` → `recipes`), read from its declaration. */
export function shippedDirOf(kind: string, contentDir: string = CONTENT): string {
  for (const [dir, k] of shippedKindDirs(contentDir)) if (k.kind === kind) return dir;
  throw new Error(`pack-roots: no shipped declaration for document kind '${kind}'`);
}

/**
 * Is this content-relative path a TEMPLATE row? The installer's rule:
 * every `.yaml` outside the declared kind dirs — and `cmd/` is skipped
 * at ANY depth, because a command view has no `class:` and is the
 * `command-view` document kind.
 */
export function isTemplateRelPath(rel: string, kindDirs: ReadonlySet<string>): boolean {
  const parts = rel.split("/");
  const inTree = inTreeDirNames();
  if (parts.slice(0, -1).some((d) => inTree.has(d))) return false;
  // ⭐ A shipped kind's dir one folder down holds that kind's documents too
  // (the installer's `nestedKindDirs`): `ninefold-hold/languages/hold-tongue`.
  if (parts.length > 2 && !kindDirs.has(parts[0]!) && shippedDirNames().has(parts[1]!)) return false;
  return !(parts.length > 1 && kindDirs.has(parts[0]!));
}

/** The shipped kinds' dir names (`recipes`, `cultures`), read once from the declarations. */
let shippedDirCache: ReadonlySet<string> | null = null;
export function shippedDirNames(contentDir: string = CONTENT): ReadonlySet<string> {
  if (shippedDirCache && contentDir === CONTENT) return shippedDirCache;
  const out = new Set<string>();
  for (const d of kindDeclarations(contentDir)) {
    const shipped = ((d.data.traits ?? {}) as Record<string, unknown>).shipped as { dir?: unknown } | undefined;
    if (typeof shipped?.dir === "string") out.add(shipped.dir);
  }
  if (contentDir === CONTENT) shippedDirCache = out;
  return out;
}

/** One shipped document file: the kind dir it sits in and its content-relative path (no extension). */
export interface KindDocumentFile {
  file: string;
  /** The kind dir's name (`languages`). */
  dir: string;
  /** Content-relative, extension dropped: `ninefold-hold/languages/hold-tongue`. */
  rel: string;
}

/**
 * ⭐ Every document file a pack's `content/` ships through a shipped kind's
 * dir — the root's (`content/recipes/…`) and one folder down
 * (`content/ninefold-hold/languages/…`) — the installer's rule mirrored
 * (`PackLogic.nestedKindDirs`): a kind dir's subtree is that kind's. No
 * deeper: a template tree's own `ships/` stays template rows. Files of
 * every extension (a kind's `ext` is the caller's filter).
 */
export function kindDocumentFiles(contentRoot: string, contentDir: string = CONTENT): KindDocumentFile[] {
  const out: KindDocumentFile[] = [];
  const shipped = shippedDirNames(contentDir);
  const topSkip = nonTemplateDirs(contentDir);
  const files = (dir: string, kindDir: string): void => {
    for (const e of readdirSync(dir)) {
      if (e.startsWith(".")) continue;
      const p = join(dir, e);
      if (statSync(p).isDirectory()) files(p, kindDir);
      else out.push({ file: p, dir: kindDir, rel: relative(contentRoot, p).split("\\").join("/").replace(/\.[^./]+$/, "") });
    }
  };
  const walk = (dir: string, depth: number): void => {
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.startsWith(".") || e === "__tests__" || e === "node_modules") continue;
      const p = join(dir, e);
      if (!statSync(p).isDirectory()) continue;
      if (depth === 0 && (shipped.has(e) || e === "kinds")) files(p, e);
      else if (depth === 0 && topSkip.has(e)) continue;
      else if (depth === 1 && shipped.has(e)) files(p, e);
      else if (depth === 0) walk(p, depth + 1);
    }
  };
  walk(contentRoot, 0);
  return out;
}

/** One shipped document: its file, the dir of its kind, and the path it is stored at. */
export interface ShippedDocument extends KindDocumentFile {
  path: string;
}

/**
 * ⭐ Every document a pack ships, at the path the installer stores it: a kind's
 * dir under the pack's root ({@link kindDocumentFiles}), and an in-tree kind's
 * wherever it lies, at its content-relative path (`texts`, `offices`, `cmd`).
 */
export function shippedDocuments(m: { dir: string; root: string }, contentDir: string = CONTENT): ShippedDocument[] {
  const content = join(m.dir, "content");
  const out: ShippedDocument[] = kindDocumentFiles(content, contentDir).map((f) => ({ ...f, path: `${m.root}/${f.rel}` }));
  if (!existsSync(content)) return out;
  const inTree = inTreeDirNames(contentDir);
  for (const file of walkYamlFiles(content)) {
    const rel = relative(content, file).split("\\").join("/").replace(/\.yaml$/, "");
    const dirs = rel.split("/").slice(0, -1);
    const dir = dirs.find((d, i) => inTree.has(d) && dirs[i - 1] !== "idea");
    if (dir !== undefined) out.push({ file, dir, rel, path: `/${rel}` });
  }
  return out;
}

/**
 * ⭐ Every YAML file of one shipped kind in a pack's `content/`: at the root and one
 * folder down (a culture's own recipes). A gate that reads a kind asks this, never
 * the root's folder by name.
 */
export function shippedDocumentFiles(contentRoot: string, kind: string, contentDir: string = CONTENT): string[] {
  const dir = shippedDirOf(kind, contentDir);
  return kindDocumentFiles(contentRoot, contentDir)
    .filter((d) => d.dir === dir && d.file.endsWith(".yaml"))
    .map((d) => d.file);
}

/**
 * An entry's identity: `as`, else the entry's `keyProp` (the field's
 * declared `entryKey`, default `template`), else the bare string.
 */
function entryKey(entry: unknown, keyProp: string = "template"): string {
  if (typeof entry === "string") return entry;
  if (entry && typeof entry === "object") {
    const e = entry as Record<string, unknown>;
    if (typeof e.as === "string") return e.as;
    if (typeof e[keyProp] === "string") return e[keyProp] as string;
  }
  return JSON.stringify(entry);
}

/** The removal marker `{ remove, why }` (templates.md § Inheritance). */
export function isRemovalMarker(entry: unknown): entry is { remove: unknown; why?: unknown } {
  return !!entry && typeof entry === "object" && !Array.isArray(entry) && "remove" in entry;
}

/** A removal one row made, as {@link effectiveRow} reports it. */
export interface RemovalRecord {
  key: string;
  from: string;
  why: string;
}

/**
 * The `by-entry` merge, mirroring `Template`'s: the parent's entries in
 * order, one the child names substituted in place (further parent
 * duplicates of that key dropped), then the child's new keys appended; a
 * child `{ remove, why }` drops every parent entry with that key.
 *
 * ⚠ The runtime's twin throws on a malformed marker; this one REPORTS it
 * (`problems`), because a gate wants every finding rather than the first.
 * `scripts/__tests__/pack-roots.extends.test.ts` holds the parity table.
 */
export function mergeEntryLists(
  parent: unknown[],
  child: unknown[],
  keyProp: string = "template",
): { list: unknown[]; removed: Array<{ key: string; why: string }>; problems: string[] } {
  const removed: Array<{ key: string; why: string }> = [];
  const problems: string[] = [];
  const removing = new Set<string>();
  const entries: unknown[] = [];
  for (const c of child) {
    if (!isRemovalMarker(c)) {
      entries.push(c);
      continue;
    }
    const key = typeof c.remove === "string" ? c.remove : "";
    const stray = Object.keys(c).filter((k) => k !== "remove" && k !== "why");
    if (!key) problems.push("a removal names no entry");
    else if (typeof c.why !== "string" || c.why.trim().length === 0) {
      problems.push(`the removal of '${key}' gives no reason (why:)`);
    } else if (stray.length) problems.push(`the removal of '${key}' carries ${stray.join(", ")}`);
    else if (!parent.some((p) => entryKey(p, keyProp) === key)) {
      problems.push(`removes '${key}', which no ancestor states`);
    }
    if (key) {
      removing.add(key);
      removed.push({ key, why: typeof c.why === "string" ? c.why : "" });
    }
  }
  const used = new Set<number>();
  const substituted = new Set<string>();
  const out: unknown[] = [];
  for (const p of parent) {
    const key = entryKey(p, keyProp);
    if (removing.has(key)) continue;
    if (substituted.has(key)) continue;
    const idx = entries.findIndex((c, i) => !used.has(i) && entryKey(c, keyProp) === key);
    if (idx < 0) {
      out.push(p);
      continue;
    }
    used.add(idx);
    substituted.add(key);
    out.push(entries[idx]);
  }
  entries.forEach((c, i) => {
    if (!used.has(i)) out.push(c);
  });
  return { list: out, removed, problems };
}

/**
 * ⭐ Is the row at `path` ABSTRACT — a kind, inherited and never cloned
 * (`abstract: true` at the top level, agent-taxonomy D3)? Never inherited:
 * only the row's own statement counts. The gates that walk every agent
 * row (identity, dossiers, census, kept animals) skip a kind through this
 * one reader rather than four copies of the test.
 */
export function isAbstractRow(path: string, rows: ReadonlyMap<string, TemplateRow>): boolean {
  return rows.get(path)?.raw.abstract === true;
}

/**
 * ⭐ Everyone a roster puts in a seat that carries `duties` — the people
 * whose job's brains live on the SEAT (agent-taxonomy W5). The gates that
 * find characters "by brain" add this set, so a person whose only
 * behaviors were their job is not dropped from the census when the work
 * moves to the seat. Deliberately no wider: a person with no brain and no
 * duty seat was never in those censuses, and widening them is another
 * build's question.
 */
export function seatDutyHolders(idx: InheritanceIndex): Set<string> {
  const out = new Set<string>();
  for (const [path] of idx.rows) {
    const eff = effectiveRow(path, idx.rows, idx.rules);
    const positions = Array.isArray(eff.data.positions) ? (eff.data.positions as Array<Record<string, unknown>>) : [];
    const slots = Array.isArray(eff.data.rosterSlots) ? (eff.data.rosterSlots as Array<Record<string, unknown>>) : [];
    const dutySeats = new Set(
      positions.filter((p) => Array.isArray(p?.duties) && (p.duties as unknown[]).length > 0).map((p) => p.key),
    );
    for (const sl of slots) {
      if (dutySeats.has(sl.positionKey) && typeof sl.assignee === "string") out.add(sl.assignee);
    }
  }
  return out;
}

export function walkYamlFiles(dir: string, out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.startsWith(".") || e === "node_modules") continue;
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walkYamlFiles(p, out);
    else if (e.endsWith(".yaml")) out.push(p);
  }
  return out;
}

/**
 * ⭐⭐ Every authored template row in the repo, keyed by template path —
 * **the lint family's one reader.**
 *
 * Fifteen gates grew their own local YAML walk, and every one of them
 * selected rows by `raw.class`. Under template inheritance a child row
 * states no class, so each of them would skip it **silently** — a gate
 * that answers "nothing to check" is the failure class the derived
 * family exists to prevent, and it is indistinguishable from a pass.
 */
export function templateRows(
  serverSrc: string = SERVER_SRC,
  contentDir: string = CONTENT,
): Map<string, TemplateRow> {
  const rows = new Map<string, TemplateRow>();
  void serverSrc;
  const kindDirs = nonTemplateDirs(contentDir);
  const add = (file: string, root: string, pack: string): void => {
    const rel = relative(root, file).split("\\").join("/");
    if (!isTemplateRelPath(rel, kindDirs)) return;
    const path = "/" + rel.replace(/\.yaml$/, "");
    let raw: unknown;
    try {
      raw = YAML.parse(readFileSync(file, "utf8"));
    } catch {
      return;
    }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
    rows.set(path, { file, path, pack, raw: raw as Record<string, unknown> });
  };
  const seeds = join(serverSrc, "mud", "seeds");
  for (const f of walkYamlFiles(seeds)) add(f, seeds, "kernel");
  if (existsSync(contentDir)) {
    for (const pack of readdirSync(contentDir)) {
      const root = join(contentDir, pack, "content");
      if (!existsSync(root)) continue;
      for (const f of walkYamlFiles(root)) add(f, root, pack);
    }
  }
  return rows;
}

/** How deep an `extends:` chain may go — `Template`'s own cap. */
export const TEMPLATE_CHAIN_DEPTH_CAP = 32;

/**
 * The effective row at `path`: the nearest stated `class` along the
 * chain, and the merged `data`.
 *
 * ⚠ It implements the SAME per-field `inherit` algebra the runtime does
 * — `never`, `by-key`, `by-entry`, `replace` — because a partial one
 * gives WRONG answers rather than conservative ones. The first cut left
 * `by-entry` as "the child replaces", and `bar-content` promptly
 * asserted that Dave's Bar had no glass rack. Two implementations of
 * one rule is a real cost; a script that models inheritance badly is a
 * worse one.
 */
export function effectiveRow(
  path: string,
  rows: ReadonlyMap<string, TemplateRow>,
  rules?: (classPath: string) => Map<string, FieldRule>,
): EffectiveRow {
  const chain: string[] = [];
  const stack: Array<Record<string, unknown>> = [];
  const seen = new Set<string>([path]);
  let cursor = rows.get(path);
  if (!cursor) {
    return { class: null, data: {}, chain, error: `no row at ${path}` };
  }
  stack.push(cursor.raw);
  for (;;) {
    const parent = cursor!.raw.extends;
    if (typeof parent !== "string" || parent.length === 0) break;
    if (seen.has(parent)) {
      return { class: null, data: {}, chain, error: `cyclic extends chain through '${parent}'` };
    }
    if (chain.length >= TEMPLATE_CHAIN_DEPTH_CAP) {
      return { class: null, data: {}, chain, error: `extends chain deeper than ${TEMPLATE_CHAIN_DEPTH_CAP}` };
    }
    const next = rows.get(parent);
    if (!next) {
      return { class: null, data: {}, chain, error: `extends '${parent}', which no row ships` };
    }
    seen.add(parent);
    chain.push(parent);
    stack.push(next.raw);
    cursor = next;
  }
  let cls: string | null = null;
  // Ancestor-first, so the nearest statement overwrites.
  for (let i = stack.length - 1; i >= 0; i--) {
    const r = stack[i]!;
    if (typeof r.class === "string" && r.class.length > 0) cls = r.class;
  }
  // ⚠⚠ The merge respects each field's declared `inherit` rule, and the
  // one that MATTERS here is `never`: every `Biome` field declares it,
  // because biome resolves per read by its own walk. A shallow merge
  // that ignored it handed `lint:envelope` a child biome carrying its
  // ancestor's `_defaultTemperature` and the gate reported a decree
  // nobody had authored. A script that models inheritance has to model
  // the rules, or it invents findings.
  const rule = cls && rules ? rules(cls) : new Map<string, FieldRule>();
  const ownOf = (r: Record<string, unknown>): Record<string, unknown> => {
    const d = r.data;
    return d && typeof d === "object" && !Array.isArray(d) ? (d as Record<string, unknown>) : {};
  };
  const removed: Record<string, RemovalRecord[]> = {};
  const removalProblems: string[] = [];
  const chainPaths = [path, ...chain];
  let data: Record<string, unknown> = {};
  for (let i = stack.length - 1; i >= 0; i--) {
    const r = stack[i]!;
    const own = ownOf(r);
    const next: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(data), ...Object.keys(own)])) {
      const how = rule.get(key)?.inherit ?? "replace";
      const keyProp = rule.get(key)?.entryKey ?? "template";
      if (
        how === "by-entry" &&
        key in own &&
        !(key in data) &&
        Array.isArray(own[key]) &&
        (own[key] as unknown[]).some(isRemovalMarker)
      ) {
        removalProblems.push(`${chainPaths[i]} · ${key}: a removal, but no ancestor states ${key}`);
      }
      if (how === "never") {
        if (key in own) next[key] = own[key];
        continue;
      }
      if (!(key in own)) {
        next[key] = data[key];
        continue;
      }
      if (!(key in data)) {
        next[key] = own[key];
        continue;
      }
      const pv = data[key];
      const cv = own[key];
      if (
        how === "by-key" &&
        pv && typeof pv === "object" && !Array.isArray(pv) &&
        cv && typeof cv === "object" && !Array.isArray(cv)
      ) {
        next[key] = { ...(pv as object), ...(cv as object) };
        continue;
      }
      if (how === "by-entry" && Array.isArray(pv) && Array.isArray(cv)) {
        const m = mergeEntryLists(pv, cv, keyProp);
        next[key] = m.list;
        for (const p of m.problems) removalProblems.push(`${chainPaths[i]} · ${key}: ${p}`);
        if (i === 0 && m.removed.length > 0) {
          removed[key] = m.removed.map(({ key: k, why }) => ({
            key: k,
            why,
            // The nearest ancestor whose own row states the entry
            // (`chain[j]` is `stack[j + 1]`).
            from:
              chain.find((_anc, j) => {
                const v = ownOf(stack[j + 1]!)[key];
                return (
                  Array.isArray(v) &&
                  v.some((e) => !isRemovalMarker(e) && entryKey(e, keyProp) === k)
                );
              }) ?? "?",
          }));
        }
        continue;
      }
      next[key] = cv;
    }
    data = next;
  }
  const out: EffectiveRow = { class: cls, data, chain, error: null };
  if (Object.keys(removed).length > 0) out.removed = removed;
  if (removalProblems.length > 0) out.removalProblems = removalProblems;
  return out;
}

/**
 * Every field name the class at `classPath` declares — its own
 * `static fieldMeta` keys plus every base class's and every mixin's,
 * followed through the same `extends`-expression walk
 * {@link composesMixin} uses.
 *
 * ⚠ Source-level, so it is a LOWER bound: a declaration written in a
 * shape this reader does not know reads as absent. Its one consumer
 * (the orphan-data-key census) is therefore census-then-ratchet, never
 * a bare assertion.
 */
export function declaredFields(
  classPath: string,
  sources: readonly PackSource[],
  cache: Map<string, Set<string>> = new Map(),
  seen: Set<string> = new Set(),
): Set<string> {
  const cached = cache.get(classPath);
  if (cached) return cached;
  if (seen.has(classPath)) return new Set();
  seen.add(classPath);

  const out = new Set<string>();
  const file = classFileOf(classPath, sources);
  if (!existsSync(file)) return out;
  const source = readFileSync(file, "utf8");
  for (const key of fieldMetaKeys(source)) out.add(key);
  for (const expr of extendsExpressions(source)) {
    for (const id of new Set(expr.match(/[A-Za-z_$][\w$]*/g) ?? [])) {
      const base = importedClassPath(source, id, file, sources);
      if (!base) continue;
      for (const key of declaredFields(base, sources, cache, seen)) out.add(key);
    }
  }
  cache.set(classPath, out);
  return out;
}

/** What a gate needs to know about one declared field. */
export interface FieldRule {
  /** The merge rule the field declares, or `undefined` for the default. */
  inherit?: 'replace' | 'by-key' | 'by-entry' | 'never';
  /** A `by-entry` list's entry identity property (default `template`). */
  entryKey?: string;
  /**
   * The `ref:` axis the field declares (`instance`, `identity:constituent`
   * …), or `undefined`. ⭐ What lets `lint:census` resolve a field by its
   * DECLARATION rather than a hand-kept list (the scan sweep).
   */
  ref?: string;
  /**
   * The entry says the value is not inert on a row: `runtimeState` (the
   * engine writes it), `birthOnly`, `seed` (handed to a ledger at mint) or
   * `instruction` (an applier act). Such a field has no dead default.
   */
  stateBearing?: true;
  /**
   * ⭐ The engine default, DERIVED (agent-rows review): the literal
   * initializer of the property in the nearest class of the chain that
   * initializes it. `undefined` when the field is state-bearing, the
   * nearest initializer is not a plain literal, or a constructor assigns
   * it. A row stating it is a dead line (`lint:row-repeats` arm D).
   */
  default?: string | number | boolean | null | EmptyLiteral;
}

/**
 * ⭐ An EMPTY list or map initializer (`= []`, `= {}`) is a default like
 * `0` or `''` (idea-rows census 2): a row stating exactly it is dead. A
 * non-empty literal never is. One frozen instance each, so two classes of
 * a file that agree compare equal by identity.
 */
export type EmptyLiteral = readonly never[] | Readonly<Record<string, never>>;
const EMPTY_ARRAY: readonly never[] = Object.freeze([]);
const EMPTY_OBJECT: Readonly<Record<string, never>> = Object.freeze({});

/** A property whose initial value is not a plain literal (or a constructor sets it). */
const UNKNOWN_DEFAULT = Symbol("unknown-default");
type Initial = string | number | boolean | null | EmptyLiteral | typeof UNKNOWN_DEFAULT;

/**
 * Every instance property a source file initializes, with its literal value
 * — or {@link UNKNOWN_DEFAULT} when the initializer is not a string, number,
 * boolean, `null`, empty-array or empty-object literal, when two classes in the file disagree, or when
 * a constructor assigns `this.<name>`. ⭐ The ONE reader of an engine default.
 */
export function fileInitializers(source: string): Map<string, Initial> {
  const sf = ts.createSourceFile("x.ts", source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  const out = new Map<string, Initial>();
  const put = (name: string, v: Initial): void => {
    const had = out.get(name);
    out.set(name, had === undefined || had === v ? v : UNKNOWN_DEFAULT);
  };
  const visit = (node: ts.Node): void => {
    if (
      ts.isPropertyDeclaration(node) &&
      !node.modifiers?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword) &&
      (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) &&
      node.initializer
    ) {
      let v: ts.Expression = node.initializer;
      // ⭐ An initializer written through a cast (`'kg' as U`) is a typed
      // placeholder, not a default: the row that states it is saying which
      // one it is (agent-rows review — the `kg` marshaller row).
      let cast = false;
      while (ts.isAsExpression(v) || ts.isParenthesizedExpression(v) || ts.isSatisfiesExpression(v)) {
        if (ts.isAsExpression(v)) cast = true;
        v = v.expression;
      }
      let lit: Initial = UNKNOWN_DEFAULT;
      if (ts.isStringLiteral(v) || ts.isNoSubstitutionTemplateLiteral(v)) lit = v.text;
      else if (ts.isNumericLiteral(v)) lit = Number(v.text);
      else if (ts.isPrefixUnaryExpression(v) && v.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(v.operand)) lit = -Number(v.operand.text);
      else if (v.kind === ts.SyntaxKind.TrueKeyword) lit = true;
      else if (v.kind === ts.SyntaxKind.FalseKeyword) lit = false;
      else if (v.kind === ts.SyntaxKind.NullKeyword) lit = null;
      else if (ts.isArrayLiteralExpression(v) && v.elements.length === 0) lit = EMPTY_ARRAY;
      else if (ts.isObjectLiteralExpression(v) && v.properties.length === 0) lit = EMPTY_OBJECT;
      // An empty list or map cast to its element type (`[] as Foo[]`) is
      // only typing: it is still the empty default.
      const empty = lit === EMPTY_ARRAY || lit === EMPTY_OBJECT;
      put(node.name.text, cast && !empty ? UNKNOWN_DEFAULT : lit);
    }
    // A value set at construction or mint is not the initializer's: a
    // constructor, `onCreate` or `postRegister` that assigns `this.foo` or
    // calls `this.setFoo(…)` makes `foo` unknown (the finalize audit:
    // `SpiritBottle` seals what its mixin leaves liquid-tight).
    const ctorLike =
      (ts.isConstructorDeclaration(node) ||
        (ts.isMethodDeclaration(node) &&
          ts.isIdentifier(node.name) &&
          (node.name.text === "onCreate" || node.name.text === "postRegister"))) &&
      node.body;
    if (ctorLike) {
      const inCtor = (n: ts.Node): void => {
        if (
          ts.isBinaryExpression(n) &&
          n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
          ts.isPropertyAccessExpression(n.left) &&
          n.left.expression.kind === ts.SyntaxKind.ThisKeyword
        ) {
          out.set(n.left.name.text, UNKNOWN_DEFAULT);
        }
        if (
          ts.isCallExpression(n) &&
          ts.isPropertyAccessExpression(n.expression) &&
          n.expression.expression.kind === ts.SyntaxKind.ThisKeyword &&
          /^set[A-Z]/.test(n.expression.name.text)
        ) {
          const f = n.expression.name.text.slice(3);
          const field = f.charAt(0).toLowerCase() + f.slice(1);
          out.set(field, UNKNOWN_DEFAULT);
          out.set("_" + field, UNKNOWN_DEFAULT);
        }
        ts.forEachChild(n, inCtor);
      };
      inCtor((node as ts.FunctionLikeDeclaration).body!);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** One parse per file per run: a mixin file is shared by hundreds of classes. */
const fileInitCache = new Map<string, Map<string, Initial>>();

/**
 * Every property the class at `classPath` initializes, NEAREST class first —
 * its own file, then each `extends` expression's identifiers in order (the
 * outer mixin is the nearer one), the first hit winning.
 */
export function chainInitializers(
  classPath: string,
  sources: readonly PackSource[],
  cache: Map<string, Map<string, Initial>> = new Map(),
  seen: Set<string> = new Set(),
): Map<string, Initial> {
  const cached = cache.get(classPath);
  if (cached) return cached;
  if (seen.has(classPath)) return new Map();
  seen.add(classPath);
  const out = new Map<string, Initial>();
  const file = classFileOf(classPath, sources);
  if (!existsSync(file)) return out;
  const source = readFileSync(file, "utf8");
  let own = fileInitCache.get(file);
  if (!own) fileInitCache.set(file, (own = fileInitializers(source)));
  for (const [k, v] of own) out.set(k, v);
  for (const expr of extendsExpressions(source)) {
    for (const id of new Set(expr.match(/[A-Za-z_$][\w$]*/g) ?? [])) {
      const base = importedClassPath(source, id, file, sources);
      if (!base) continue;
      for (const [k, v] of chainInitializers(base, sources, cache, seen)) {
        if (!out.has(k)) out.set(k, v);
      }
    }
  }
  cache.set(classPath, out);
  return out;
}

/**
 * The declared fields of the class at `classPath`, WITH their merge
 * rules — its own `static fieldMeta` plus every base's and every
 * mixin's, followed through the same walk {@link composesMixin} uses.
 */
export function declaredFieldRules(
  classPath: string,
  sources: readonly PackSource[],
  cache: Map<string, Map<string, FieldRule>> = new Map(),
  seen: Set<string> = new Set(),
): Map<string, FieldRule> {
  const cached = cache.get(classPath);
  if (cached) return cached;
  if (seen.has(classPath)) return new Map();
  seen.add(classPath);

  const out = new Map<string, FieldRule>();
  const file = classFileOf(classPath, sources);
  if (!existsSync(file)) return out;
  const source = readFileSync(file, "utf8");
  for (const [key, rule] of fieldMetaEntries(source)) out.set(key, rule);
  for (const expr of extendsExpressions(source)) {
    for (const id of new Set(expr.match(/[A-Za-z_$][\w$]*/g) ?? [])) {
      const base = importedClassPath(source, id, file, sources);
      if (!base) continue;
      for (const [k, v] of declaredFieldRules(base, sources, cache, seen)) {
        const near = out.get(k);
        if (!near) out.set(k, v);
        // A field state-bearing anywhere in the chain stays so (agent-rows).
        else if (v.stateBearing && !near.stateBearing) out.set(k, { ...near, stateBearing: true });
      }
    }
  }
  cache.set(classPath, out);
  return out;
}

/**
 * {@link declaredFieldRules} with each field's derived engine default
 * attached (`FieldRule.default`): the nearest class's literal initializer,
 * unless the field is state-bearing or its initial value is not a literal.
 */
export function fieldRulesWithDefaults(
  classPath: string,
  sources: readonly PackSource[],
  ruleCache: Map<string, Map<string, FieldRule>> = new Map(),
  initCache: Map<string, Map<string, Initial>> = new Map(),
): Map<string, FieldRule> {
  const rules = declaredFieldRules(classPath, sources, ruleCache);
  const inits = chainInitializers(classPath, sources, initCache);
  const out = new Map<string, FieldRule>();
  for (const [k, r] of rules) {
    const v = inits.get(k);
    // ⭐ A NON-ZERO number is a calibration, not a dead default: a strain's
    // shell weight, a deposit's water table, a zone's cell size are the
    // row's own facts even where they equal the class's initial value
    // (which was often copied from that very row). Neutral values (0,
    // false, null, '') and enum strings are the default (agent-rows review).
    // …and a template PATH is a reference to another row, which the row
    // states so the content graph can see it (the finalize audit: a trap
    // kit's `trapTemplate`).
    const calibration =
      (typeof v === "number" && v !== 0) || (typeof v === "string" && v.startsWith("/"));
    out.set(k, !r.stateBearing && !calibration && v !== undefined && v !== UNKNOWN_DEFAULT ? { ...r, default: v } : r);
  }
  return out;
}

/** The top-level keys of every `static fieldMeta = { … }` in a file. */
export function fieldMetaKeys(source: string): string[] {
  return [...fieldMetaEntries(source).keys()];
}

/** Every declared field in a file, with the `inherit` rule it states. */
export function fieldMetaEntries(source: string): Map<string, FieldRule> {
  const out = new Map<string, FieldRule>();
  const decl = /static\s+(?:readonly\s+)?fieldMeta\s*(?::[^=]+)?=\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = decl.exec(source))) {
    let i = decl.lastIndex;
    let depth = 1;
    const start = i;
    for (; i < source.length && depth > 0; i++) {
      const ch = source[i];
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
    }
    const body = source.slice(start, i - 1);
    // Depth-1 keys only: a nested entry's own properties are not fields.
    let d = 0;
    let line = "";
    for (const ch of body) {
      if (ch === "{" || ch === "[" || ch === "(") d++;
      else if (ch === "}" || ch === "]" || ch === ")") d--;
      if (d === 0) line += ch;
      else if (d === 1 && (ch === "{" || ch === "[" || ch === "(")) line += ch;
    }
    for (const km of line.matchAll(
      // ⚠⚠ A `/** … */` block above an entry hid it completely. The
      // comment skip only knew `//`, so `HandlingMixin`'s `handling:` —
      // which carries a fourteen-line JSDoc about the spoiler split —
      // was never read as a declared field, and ELEVEN shipped rows that
      // author `handling:` were counted as orphan keys the applier
      // discards. They are not: the field is there and the gate could
      // not see it. A blind spot in an inventory is worse than a gap in
      // it, because the number looks like an answer.
      /(?:^|[,{])\s*(?:(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)\s*)*(?:['"]([^'"]+)['"]|([A-Za-z_$][\w$]*))\s*:/g,
    )) {
      out.set((km[1] ?? km[2])!, {});
    }
    // The `inherit:` rules, read off the ORIGINAL body (the depth-1
    // flattening above deliberately drops each entry's own properties).
    // ⚠ Position-independent on purpose: an entry preceded by a COMMENT
    // line is neither at the start nor after a `,`/`{`, and anchoring on
    // those read `Biome._defaultTemperature` as declaring no rule at all
    // — which handed `lint:envelope` a false finding.
    for (const im of body.matchAll(
      /(?:['"]([^'"]+)['"]|([A-Za-z_$][\w$]*))\s*:\s*\{[^{}]*\binherit:\s*['"]([a-z-]+)['"]/g,
    )) {
      const key = (im[1] ?? im[2])!;
      out.set(key, { ...out.get(key), inherit: im[3] as FieldRule['inherit'] });
    }
    for (const em of body.matchAll(
      /(?:['"]([^'"]+)['"]|([A-Za-z_$][\w$]*))\s*:\s*\{[^{}]*\bentryKey:\s*['"]([A-Za-z_$][\w$]*)['"]/g,
    )) {
      const key = (em[1] ?? em[2])!;
      out.set(key, { ...out.get(key), entryKey: em[3] });
    }
    for (const rm of body.matchAll(
      /(?:['"]([^'"]+)['"]|([A-Za-z_$][\w$]*))\s*:\s*\{[^{}]*\bref:\s*['"]([a-z:]+)['"]/g,
    )) {
      const key = (rm[1] ?? rm[2])!;
      out.set(key, { ...out.get(key), ref: rm[3] });
    }
    // agent-rows — a field whose row value is not inert has no dead default.
    for (const sm of body.matchAll(
      /(?:['"]([^'"]+)['"]|([A-Za-z_$][\w$]*))\s*:\s*\{[^{}]*\b(runtimeState|birthOnly|seed|instruction):\s*true\b/g,
    )) {
      const key = (sm[1] ?? sm[2])!;
      out.set(key, { ...out.get(key), stateBearing: true });
    }
  }
  return out;
}

/**
 * The index a gate needs to see an EFFECTIVE row: every template row by
 * path, plus the file → path map that lets a gate with its own walk look
 * one up by the file it just read.
 */
export interface InheritanceIndex {
  rows: Map<string, TemplateRow>;
  byFile: Map<string, string>;
  /** The merge rules a class declares — memoized across the gate run. */
  rules: (classPath: string) => Map<string, FieldRule>;
}

/** Build the index once per gate run. */
export function inheritanceIndex(
  serverSrc: string = SERVER_SRC,
  contentDir: string = CONTENT,
): InheritanceIndex {
  const rows = templateRows(serverSrc, contentDir);
  const byFile = new Map<string, string>();
  for (const [path, row] of rows) byFile.set(row.file, path);
  let sources: PackSource[] | null = null;
  const cache = new Map<string, Map<string, FieldRule>>();
  const inits = new Map<string, Map<string, Initial>>();
  const withDefaults = new Map<string, Map<string, FieldRule>>();
  const rules = (classPath: string): Map<string, FieldRule> => {
    const hit = withDefaults.get(classPath);
    if (hit) return hit;
    sources ??= packSources(contentDir);
    const out = fieldRulesWithDefaults(classPath, sources, cache, inits);
    withDefaults.set(classPath, out);
    return out;
  };
  return { rows, byFile, rules };
}

/**
 * ⭐⭐ The one-line shim every class-selecting gate applies right after
 * it parses a row: the doc it goes on to reason about, with the parent
 * chain folded into `class` and `data`.
 *
 * A file the index does not know (a kind dir's yaml — an emote, a
 * recipe, a command view) and a row with no parent both pass through
 * untouched, so the shim costs nothing where inheritance is not in play.
 *
 * ⚠ Without it a gate selecting on `raw.class` **skips a class-less
 * child silently**, which reads exactly like a pass. Fifteen gates had
 * that shape; this is what fixed all fifteen the same way.
 */
export function effectiveDoc(
  file: string,
  doc: Record<string, unknown>,
  idx: InheritanceIndex,
): Record<string, unknown> {
  if (typeof doc.extends !== 'string') return doc;
  const path = idx.byFile.get(file);
  if (path === undefined) return doc;
  const eff = effectiveRow(path, idx.rows, idx.rules);
  if (eff.error) return doc;
  const out: Record<string, unknown> = { ...doc, data: eff.data };
  if (eff.class !== null) out.class = eff.class;
  return out;
}

/** One row as {@link effectiveRows} yields it: the row's own text and its folded chain. */
export interface EffectiveRowEntry {
  /** The template path (`/stuff/thing/knife`). */
  path: string;
  /** Absolute file path. */
  file: string;
  /** The shipping pack's dir name (`kernel` for a seed). */
  pack: string;
  /** The nearest class stated along the chain, or `null`. */
  class: string | null;
  /** The merged `data`, per each field's `inherit` rule. */
  data: Record<string, unknown>;
  /** The ancestors, nearest first. */
  chain: string[];
  /** The row's own parsed text — for a gate that judges what the row itself states. */
  raw: Record<string, unknown>;
  /** Why the chain could not be folded (a missing parent, a cycle), else `null`. */
  error: string | null;
}

/** How {@link effectiveRows} narrows what it yields. */
export interface EffectiveRowsOptions {
  /** Yield `abstract: true` rows (kinds) too — for the few gates that judge a kind itself. */
  includeAbstract?: boolean;
  /** Only rows whose path is this prefix or under it (`/trade/cooking`). */
  under?: string;
  /** Yield controller rows (`<root>/idea/cmd/**`), which {@link templateRows} skips with every `cmd/`. */
  controllers?: boolean;
  /** The content tree the controller rows are read from (default the repo's). */
  contentDir?: string;
}

/**
 * ⭐⭐ Every template row as the game reads it — **the one reader for gates
 * and tests** (#213).
 *
 * The chain folded by {@link effectiveRow}, kinds (`abstract: true`) skipped
 * unless asked for. A gate that selects rows by class or reads a field
 * iterates this, never its own walk: five readers that walked files and
 * read `raw.class` missed every row that extends a kind, and a gate that
 * finds nothing to check reads exactly like a pass. `lint:template-scans`'
 * scripts arm holds every script to it.
 */
export function effectiveRows(
  idx: InheritanceIndex = inheritanceIndex(),
  opts: EffectiveRowsOptions = {},
): EffectiveRowEntry[] {
  const out: EffectiveRowEntry[] = [];
  const under = opts.under?.replace(/\/+$/, "");
  const within = (path: string): boolean =>
    under === undefined || path === under || path.startsWith(under + "/");
  const rows: Iterable<TemplateRow> = opts.controllers
    ? [...idx.rows.values(), ...controllerRows(opts.contentDir)]
    : idx.rows.values();
  for (const row of rows) {
    if (!within(row.path)) continue;
    if (!opts.includeAbstract && row.raw.abstract === true) continue;
    const eff = effectiveRow(row.path, idx.rows, idx.rules);
    out.push({
      path: row.path,
      file: row.file,
      pack: row.pack,
      class: eff.error ? (typeof row.raw.class === "string" ? row.raw.class : null) : eff.class,
      data: eff.error ? ownData(row.raw) : eff.data,
      chain: eff.chain,
      raw: row.raw,
      error: eff.error,
    });
  }
  return out;
}

function ownData(raw: Record<string, unknown>): Record<string, unknown> {
  const d = raw.data;
  return d && typeof d === "object" && !Array.isArray(d) ? (d as Record<string, unknown>) : {};
}

/** Every controller row (`<pack>/content/**\/idea/cmd/**\/*.yaml`), keyed by template path. */
function controllerRows(contentDir: string = CONTENT): TemplateRow[] {
  const out: TemplateRow[] = [];
  if (!existsSync(contentDir)) return out;
  for (const pack of readdirSync(contentDir)) {
    const root = join(contentDir, pack, "content");
    if (!existsSync(root)) continue;
    for (const file of walkYamlFiles(root)) {
      const rel = relative(root, file).split("\\").join("/");
      if (!/(^|\/)idea\/cmd\//.test(rel)) continue;
      let raw: unknown;
      try {
        raw = YAML.parse(readFileSync(file, "utf8"));
      } catch {
        continue;
      }
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      out.push({ file, path: "/" + rel.replace(/\.yaml$/, ""), pack, raw: raw as Record<string, unknown> });
    }
  }
  return out;
}

/** One `kind` declaration as shipped in a pack's `content/kinds/`. */
export interface KindDeclarationFile {
  /** The declaring pack's id. */
  pack: string;
  /** The declaring pack's document root (`/platform`, `/trade/dyeing`). */
  root: string;
  /** The kind's name — the file's leaf, at any depth under `content/kinds/`. */
  name: string;
  /** Absolute file path. */
  file: string;
  /** The declaration's parsed data. */
  data: Record<string, unknown>;
}

/** A pack's id, root and the content packs its `package.json` depends on. */
export interface PackManifestSummary {
  id: string;
  root: string;
  dir: string;
  /** Pack ids this pack depends on (`@saxonberg/content-<id>`). */
  depends: string[];
}

/** Every pack's manifest summary (root, dependencies). */
export function packManifests(contentDir: string = CONTENT): PackManifestSummary[] {
  if (!existsSync(contentDir)) return [];
  const out: PackManifestSummary[] = [];
  for (const pack of readdirSync(contentDir).sort()) {
    const dir = join(contentDir, pack);
    const manifestFile = join(dir, "pack.yaml");
    if (!existsSync(manifestFile)) continue;
    const m = YAML.parse(readFileSync(manifestFile, "utf8")) as Manifest;
    const pkgFile = join(dir, "package.json");
    const depends: string[] = [];
    if (existsSync(pkgFile)) {
      const pkg = JSON.parse(readFileSync(pkgFile, "utf8")) as { dependencies?: Record<string, string> };
      for (const d of Object.keys(pkg.dependencies ?? {})) {
        if (d.startsWith("@saxonberg/content-")) depends.push(d.slice("@saxonberg/content-".length));
      }
    }
    out.push({ id: m.id, root: m.root ?? `/${m.id}`, dir, depends });
  }
  return out;
}

/**
 * ⭐ Every shipped `kind` declaration (`<pack>/content/kinds/<kind>.yaml`) —
 * the scripts' reader of the document kinds, parsed by the caller with
 * `DocumentKind.fromData` (kinds are free text: nothing lists them).
 */
export function kindDeclarations(contentDir: string = CONTENT): KindDeclarationFile[] {
  const out: KindDeclarationFile[] = [];
  for (const m of packManifests(contentDir)) {
    const dir = join(m.dir, "content", "kinds");
    if (!existsSync(dir) || !statSync(dir).isDirectory()) continue;
    // ⭐ Recursive, by leaf — the installer's read: a subsystem folder groups
    // the declarations and never changes a kind's name (row-folders D2).
    for (const file of walkYamlFiles(dir).sort()) {
      const leaf = file.slice(file.lastIndexOf(sep) + 1);
      const data = (YAML.parse(readFileSync(file, "utf8")) ?? {}) as Record<string, unknown>;
      out.push({ pack: m.id, root: m.root, name: leaf.slice(0, -".yaml".length), file, data });
    }
  }
  return out;
}

/**
 * ⭐ A module's text with its local aliases written out, line for line: what
 * a gate reads so that a rename is not a way past it (sweep-2 W11).
 *
 *   const self = this;              self.items      → this.items
 *   const rows = this.rows;         rows.find(…)    → this.rows.find(…)
 *   const { items } = this;         items.values()  → this.items.values()
 *   const { findByMixin } = StuffApi; findByMixin(…) → StuffApi.findByMixin(…)
 *   (this.items as Map<K, V>).size  → this.items.size
 *   StuffApi["findByMixin"](…)      → StuffApi.findByMixin(…)
 *
 * Only a `const` bound to `this`, to a plain chain off it, or to an Api or
 * its method is followed, and not one whose field the same function then
 * hands a new value (a buffer swapped out). Lines never move, so a hit's line is the file's.
 */
export function canonicalText(file: string, text: string): string {
  const sf = parseTs(file, text);
  const edits: Array<{ from: number; to: number; text: string }> = [];
  type Env = ReadonlyMap<string, string>;

  const peel = (e: ts.Expression): ts.Expression => {
    let q = e;
    while (
      ts.isParenthesizedExpression(q) ||
      ts.isAsExpression(q) ||
      ts.isNonNullExpression(q) ||
      ts.isSatisfiesExpression(q) ||
      ts.isTypeAssertionExpression(q)
    ) {
      q = q.expression;
    }
    return q;
  };
  /** What `e` names, if it is one of the shapes followed. */
  const chainOf = (e: ts.Expression, env: Env): string | null => {
    const q = peel(e);
    if (q.kind === ts.SyntaxKind.ThisKeyword) return "this";
    if (ts.isIdentifier(q)) return env.get(q.text) ?? (/^[A-Z]\w*Api$/.test(q.text) ? q.text : null);
    if (ts.isPropertyAccessExpression(q)) {
      const on = chainOf(q.expression, env);
      return on === null ? null : `${on}.${q.name.text}`;
    }
    if (ts.isElementAccessExpression(q) && ts.isStringLiteralLike(q.argumentExpression) && /^\w+$/.test(q.argumentExpression.text)) {
      const on = chainOf(q.expression, env);
      return on === null ? null : `${on}.${q.argumentExpression.text}`;
    }
    return null;
  };
  const bind = (d: ts.VariableDeclaration, env: Map<string, string>): void => {
    if (!d.initializer || !(d.parent.flags & ts.NodeFlags.Const)) return;
    const chain = chainOf(d.initializer, env);
    if (chain === null) return;
    // `const batch = this.buffer; this.buffer = [];` takes the thing away: `batch` is not the field any more.
    let fn: ts.Node = d;
    while (fn.parent && !ts.isFunctionLike(fn)) fn = fn.parent;
    if (chain.includes(".") && new RegExp(`(?<![\\w.])${chain.replace(/[.$]/g, "\\$&")}\\s*=(?!=)`).test(fn.getText(sf))) return;
    if (ts.isIdentifier(d.name)) env.set(d.name.text, chain);
    else if (ts.isObjectBindingPattern(d.name)) {
      for (const el of d.name.elements) {
        if (el.dotDotDotToken || !ts.isIdentifier(el.name)) continue;
        env.set(el.name.text, `${chain}.${(el.propertyName ?? el.name).getText(sf)}`);
      }
    }
  };
  const namesOf = (b: ts.BindingName): string[] =>
    ts.isIdentifier(b) ? [b.text] : b.elements.flatMap((e) => (ts.isOmittedExpression(e) ? [] : namesOf(e.name)));

  const visit = (n: ts.Node, env: Map<string, string>): void => {
    let mine = env;
    if (ts.isFunctionLike(n) || ts.isBlock(n) || ts.isForOfStatement(n) || ts.isForStatement(n) || ts.isForInStatement(n) || ts.isCatchClause(n)) {
      mine = new Map(env);
    }
    if (ts.isFunctionLike(n)) for (const p of n.parameters) for (const name of namesOf(p.name)) mine.delete(name);
    if (ts.isVariableDeclaration(n)) {
      if (n.initializer) visit(n.initializer, mine);
      for (const name of namesOf(n.name)) mine.delete(name);
      bind(n, mine);
      return;
    }
    if (ts.isExpression(n) && !ts.isParenthesizedExpression(n.parent)) {
      const chain = chainOf(n, mine);
      if (chain !== null) {
        const was = n.getText(sf);
        // A cast or an alias inside: write the chain out, keeping the lines the old text spanned.
        if (chain !== was && !was.includes("#")) {
          edits.push({ from: n.getStart(sf), to: n.getEnd(), text: chain + "\n".repeat(was.split("\n").length - 1) });
        }
        return;
      }
    }
    ts.forEachChild(n, (c) => visit(c, mine));
  };
  visit(sf, new Map());
  let out = text;
  for (const e of edits.sort((a, b) => b.from - a.from)) out = out.slice(0, e.from) + e.text + out.slice(e.to);
  return out;
}

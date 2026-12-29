/**
 * check-instanceable-placement — the "nothing instances /lib/" gate.
 *
 * The taxonomy this enforces:
 *
 *   /platform/<branch>/ holds anything INSTANCEABLE — anything a
 *   template's `class:` resolves to, including classes that are further
 *   specialized — keyed by the Stuff branch it descends from
 *   (thing · idea · agent · location).
 *   /lib/  holds substrate that is ONLY EVER INHERITED: abstract roots,
 *   mixins, value objects, and framework attachments.
 *
 * The invariants:
 *
 *   1. No template's `class:` resolves under `/lib/`.       (the headline)
 *   2. No template PATH lives under `/lib/`.
 *   3. Every `class:` resolves to a real module + export.
 *   4-6. RETIRED 2026-10-01 with the `hydratorClass` field itself.
 *      Each guarded a state that can no longer occur: an applier that
 *      resolves to nothing, an applier with nothing to apply, and the
 *      dangerous one — a `data` block with no applier, whose every key
 *      vanished without a word. A row with data gets its data now, so
 *      invariant 6's failure is unreachable rather than unobserved.
 *      Invariant 13 keeps the retired key itself out.
 *   7. Under `/platform/`, `/stuff/` and `/trade/<industry>/`, an
 *      instanceable template (one naming a `class:`) sits under a BRANCH
 *      segment — `thing`, `idea`, `agent` or `location` — the path
 *      pattern `<root>/<branch>/…` (content packs wave 4a). Document
 *      kinds (`recipes/`, a tree's `cmd/` views) are never walked here.
 *      A capability pack's own root (`/arcana/`) is a rooted tree too.
 *   8. A capability pack's `src/` has the kernel's taxonomy and nothing
 *      else: every module under a branch directory — or under
 *      `behavior/`, the Brain category's home inside a pack (mirroring
 *      the kernel's `lib/behavior/`; libations 1g), where a module must
 *      have the brain shape: its sole export is `brain`, a named
 *      class-expression — or under `lib/`, which holds ONLY INHERITED
 *      SUBSTRATE, exactly as the kernel's does: mixin factories and
 *      value objects, never an Api, never a logic singleton, never a
 *      free helper function (TPA reform P2a). A `class:` under a pack
 *      namespace resolves into that pack's `src/` (invariant 3, through
 *      the same table `StuffApi.resolveClassFile` reads —
 *      `scripts/pack-roots.ts`).
 *   9. Every curated blueprint's `classPath:` resolves (blueprints carry
 *      no `class:`, so invariant 3 never sees them).
 *  10. No template row carries the RETIRED `populates:` key (split into
 *      `props:`/`cast:` 2026-09-01) — the applier silently discards a
 *      data key with no applier, so a surviving row quietly stops being
 *      furnished. Fails with the conversion rule in hand.
 *  11. Every row states a `class:` or names a parent with `extends:`
 *      whose chain resolves (no missing parent, no cycle, within the
 *      depth cap) and states one.
 *  12. ⭐ No ORPHAN DATA KEY — every key in a row's EFFECTIVE `data` is
 *      a field its EFFECTIVE class declares. The applier discards a key
 *      no composed field declares, SILENTLY; authored alone that hurts
 *      one row, but INHERITED one junk key reaches every descendant.
 *      Census-then-ratchet: the ceiling is today's count, it may fall
 *      and may never rise. The census prints its violations, because the
 *      list is the first inventory of orphan authored keys the tree has
 *      ever had.
 *  13. No row carries the RETIRED `hydratorClass:` key.
 *  14. No row authors the RETIRED `container:` key (2026-10-15) — where
 *      a thing is is runtime state; a place, a seat or a producer's
 *      stock line names where it goes.
 *  20. No row authors the RETIRED `illustration:` key (images, 2026-12-17)
 *      — what hangs on a node is an `illustration` document that depicts
 *      it, shipped under a pack's `illustrations/` or filed by the engine.
 *  15. ⭐ **Only containers and bodies keep** (persistence-model N19): a
 *      class a row names that composes `PersistableMixin` composes
 *      `ContainerMixin` too, or is a body on the roster below (a ship). A
 *      thing is kept by its container, history by a ledger, and the
 *      derived never — so a record of its own on anything else is the
 *      third rule the model retired. Read through the same composition
 *      walk as everything here (`composesMixin`).
 *
 * ⚠⚠ **Invariants 5, 6, 7 and 12 all read the EFFECTIVE row** — the
 * parent chain folded in (`scripts/pack-roots.ts` `effectiveRow`). Read
 * raw, every one of them would SKIP a class-less child without a word,
 * which is indistinguishable from passing. That shape has shipped here
 * before.
 *
 * ⭐ Invariant 12 still needs a real YAML parse — `data: {}` inline
 * versus block form is exactly what defeats a grep, and is how the
 * pre-existing default-floor defect survived.
 *
 * **No exemption list, by design.** A class that legitimately lives in
 * `lib/` is simply never named by a template. If something appears to
 * need an exemption, that is a design conversation, not a list edit.
 *
 * Implemented as a standalone script rather than an ESLint rule for the
 * reason documented on `check-gate-strings`: the repo is on ESLint 8
 * legacy config, where a local rule needs `--rulesdir` and every editor
 * or ad-hoc `eslint` invocation without it errors.
 *  16. A `behaviors` list names each entry key once — `as`, else the
 *      brain path — so a child row can say which entry it replaces or
 *      removes (agent-taxonomy D1). Removal markers that would not
 *      materialize (no `why`, nothing to remove) fail invariant 11.
 *  17. ⭐ Nothing NAMES an abstract row to mint — no designation entry,
 *      seat kit, stock line or roster assignee resolves to a row marked
 *      `abstract: true` (a kind: inherited, never cloned; D3).
 *  18. ⭐ The naming rule, for rows: an abstract row's leaf name appears
 *      as a word in its file's leading comment — a kind is named for what
 *      its own header says it is (`costume/student` said *outfit* nine
 *      times and *student* never).
 *  19. ⭐⭐ **Coin has one row, and it states no value** (money-sweep D6).
 *      At most ONE row may name a class composing `CashMixin` — the
 *      currency record's coin row — and its effective `data` may state no
 *      `quantity` and no `currency`. A second row would be a mint nobody
 *      issued; the class refuses a coin born outside issuance at runtime,
 *      and this is the same refusal at build time.
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, dirname, relative, resolve } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import {
  packSources,
  classFileOf,
  packSrcFiles,
  templateRows,
  effectiveRow,
  inheritanceIndex,
  declaredFields,
  composesMixin,
  extendsAny,
  isAbstractRow,
  type PackSource,
} from './pack-roots';

/**
 * The bodies that keep themselves and are not containers (invariant 15):
 * a ship. (A person, a kept animal and a draft animal are containers —
 * `Creature` composes `ContainerMixin` — so they pass by that.)
 */
const KEPT_BODIES = ['/platform/idea/Ship'];

/** CI-failing. The invariant is enforced by the build, not by review. */
const EXIT_ON_FINDINGS = true;

const SERVER_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(SERVER_ROOT, '../..');
const MUD = join(SERVER_ROOT, 'src/mud');
const SEEDS = join(MUD, 'seeds');
const CONTENT = join(REPO_ROOT, 'packages/content');

interface Finding {
  invariant: number;
  file: string;
  detail: string;
}

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'coverage']);

function* walk(dir: string, ext: string): Generator<string> {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const e of entries) {
    if (SKIP.has(e) || e.startsWith('.')) continue;
    const p = join(dir, e);
    const st = statSync(p);
    if (st.isDirectory()) yield* walk(p, ext);
    else if (e.endsWith(ext)) yield p;
  }
}

/** Every template file in the repo, with the template path it seeds. */
function templateFiles(): Array<{ file: string; path: string }> {
  const out: Array<{ file: string; path: string }> = [];
  for (const f of walk(SEEDS, '.yaml')) {
    out.push({ file: f, path: '/' + relative(SEEDS, f).replace(/\.yaml$/, '').split('\\').join('/') });
  }
  if (existsSync(CONTENT)) {
    for (const pack of readdirSync(CONTENT)) {
      const root = join(CONTENT, pack, 'content');
      if (!existsSync(root)) continue;
      for (const f of walk(root, '.yaml')) {
        out.push({ file: f, path: '/' + relative(root, f).replace(/\.yaml$/, '').split('\\').join('/') });
      }
    }
  }
  return out;
}

/**
 * Does `classPath` name a real module with a matching or default export?
 * A path under a capability pack's namespace resolves into that pack's
 * `src/` (never the kernel); everything else is the kernel tree's.
 */
function classResolves(classPath: string, sources: readonly PackSource[]): boolean {
  const file = classFileOf(classPath, sources, MUD);
  if (!existsSync(file)) return false;
  const name = classPath.split('/').pop()!;
  const src = readFileSync(file, 'utf8');
  return (
    src.includes('export default') ||
    new RegExp(`export\\s+(?:abstract\\s+)?class\\s+${name}\\b`).test(src) ||
    new RegExp(`export\\s+\\{[^}]*\\b${name}\\b`).test(src)
  );
}

/**
 * Invariant 19's decision, pure (money-sweep D6): at most ONE row names a
 * class composing `CashMixin`, and no such row's effective `data` states
 * `quantity` or `currency`. Returns one finding per offending row.
 */
export function cashRowFindings(
  rows: ReadonlyArray<{ file: string; path: string; data: Record<string, unknown> }>,
): Array<{ file: string; detail: string }> {
  const out: Array<{ file: string; detail: string }> = [];
  if (rows.length > 1) {
    for (const r of rows) {
      out.push({
        file: r.file,
        detail: `${r.path} names a cash class — ${rows.length} rows do (${rows.map((c) => c.path).join(', ')}); coin is issued from its currency's ONE row`,
      });
    }
  }
  for (const r of rows) {
    for (const key of ['quantity', 'currency']) {
      if (key in r.data) {
        out.push({
          file: r.file,
          detail: `${r.path} states \`${key}:\` — a coin row states none of a stack's value; issuance does`,
        });
      }
    }
  }
  return out;
}

/**
 * Invariant 7, the pure decision: an instanceable template under
 * `/trade/<industry>/` or `/goods/<pack>/` must sit under that industry's `obj/` or
 * `command/` segment. Exported for the test beside this script.
 */
export const BRANCHES = ['thing', 'idea', 'agent', 'place'] as const;
export function tradePlacementOk(
  path: string,
  hasClass: boolean,
  packRoots: readonly string[] = [],
): boolean {
  if (!hasClass) return true;
  // The rooted trees: the platform, the commons, each industry, each pack of goods — and
  // every capability pack's own root (`/arcana`), which follows the
  // same `<root>/<branch>/` pattern.
  const roots = ['/platform', '/stuff', ...packRoots.filter((r) => !/^\/(?:platform|stuff|trade|goods|world)(?:\/|$)/.test(r))];
  const escaped = roots.map((r) => r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`^(?:${escaped.join('|')}|/(?:trade|goods)/[^/]+)/([^/]+)/`);
  const rooted = new RegExp(`^(?:${escaped.join('|')}|/(?:trade|goods)/[^/]+)/`).test(path);
  if (!rooted) return true;
  const m = re.exec(path);
  return !!m && (BRANCHES as readonly string[]).includes(m[1]!);
}

/**
 * Invariant 8, the pure decision: a capability pack's `src/` has the
 * kernel's taxonomy and nothing else — every module under a branch
 * directory (`thing/`, `idea/`, `agent/`, `place/`), or the pack's
 * `behavior/` (a brain — one file per brain, flat), or `lib/`
 * (substrate that is only ever inherited — see {@link packLibShapeOk}).
 * `rel` is `src/`-relative with forward slashes; tests are not modules.
 *
 * ⭐ `lib/` was banned outright until the TPA reform (P2a), which made
 * the ban unrepresentable: a mixin a pack owns is not instanceable, so
 * no branch folder is honest for it, and promoting it to the kernel is
 * wrong for substrate only that pack composes. The headline invariant
 * is untouched — "nothing instances /lib/" is invariants 1 and 2,
 * checked against TEMPLATE paths literally starting `/lib/`, and a pack
 * mixin at `/system/arcana/lib/ManaPowered` has no template row at all.
 *
 * A LOCALITY pack (`locality: true` — its manifest root is a `/world/`
 * extent) mirrors its rows instead: template paths inside
 * `/world/<locality>` are exempt from `<root>/<branch>` sorting (the
 * invariant-7 note), and source mirrors path, so its `src/` follows the
 * rows — branch subdirs by lineage past ~6 files, flat below (the
 * lounge convention). Mis-shaped brains and mis-shaped `lib/` modules
 * stay refusable there too.
 */
export function packSrcPlacementOk(rel: string, locality = false): boolean {
  const parts = rel.split('/');
  if (parts.includes('__tests__')) return true;
  const top = parts[0];
  if (top === 'lib') return true;
  if (locality) return true;
  if (parts.length < 2) return false;
  if (top === 'behavior') return parts.length === 2;
  return (BRANCHES as readonly string[]).includes(top!);
}

/**
 * Invariant 8's `lib/` half, the pure decision: a module under a pack's
 * `lib/` holds only INHERITED SUBSTRATE — the kernel's own `lib/` rule,
 * applied to packs. Three shapes are refused, each for the reason the
 * kernel refuses it:
 *
 * - an **Api** — the gated capability surface, which is the kernel's;
 *   a pack that needs one needs a kernel MR;
 * - a **logic singleton** (`*Logic.ts`, or `extends ApiLogic`) — the
 *   HMR boundary behind an Api, so the same rule;
 * - a **free helper function** — export discipline: a would-be helper
 *   folds into the owning class or a value object. The one recognized
 *   category passes, a **mixin factory** (`export function FooMixin`);
 *   decorators are `lib/security/`'s and that directory is the
 *   kernel's alone.
 *
 * `rel` is `src/lib/`-relative. Returns a refusal reason, or `null`
 * when the module is legitimate substrate.
 */
export function packLibShapeOk(rel: string, source: string): string | null {
  if (/(^|\/)api(\/|$)/.test(rel) || /\bclass\s+\w*Api\b/.test(source)) {
    return 'an Api — the gated capability surface is the kernel\'s; a pack that needs one needs a kernel MR';
  }
  if (/Logic\.ts$/.test(rel) || /\bextends\s+ApiLogic\b/.test(source)) {
    return 'a logic singleton — the HMR boundary behind an Api, which is the kernel\'s';
  }
  for (const m of source.matchAll(/^export\s+function\s+([A-Za-z_$][\w$]*)/gm)) {
    const name = m[1]!;
    if (name.endsWith('Mixin')) continue;
    return `exports a free function \`${name}\` — fold it into the owning class or a value object`;
  }
  return null;
}

/**
 * Invariant 8's brain half, the pure decision: a module under a pack's
 * `behavior/` has the Brain category's shape — its ONLY export is
 * `brain`, and it is a named class-expression (`export const brain =
 * class {`), which is what the HMR registry retains and what
 * `StuffApi.resolveExport(path, 'brain')` finds. Type-only exports are
 * erased and do not count.
 */
export function packBrainShapeOk(source: string): boolean {
  const exports = [...source.matchAll(/^export\s+(?!type\b|interface\b)(?:const|let|var|function|class|default|\{)\s*([A-Za-z_$][\w$]*)?/gm)];
  if (exports.length !== 1) return false;
  return /^export\s+const\s+brain\s*=\s*class\b/m.test(source);
}

/**
 * The ceiling for invariant 12 (orphan data keys). May fall, never rise.
 *
 * ⚠⚠ **A large share of the count is FALSE POSITIVES, and naming them
 * is the honest state of this ratchet** (base-class narrowing,
 * 2026-09-30). Invariant 12 asks *does a composed field declare this
 * key*, which assumes the applier is the only reader. It is not:
 * `TopicCatalogue.ts:318,367` parses `data.address`, `data.actor`,
 * `data.audience`, `data.affordance` and `data.communicative` off the
 * topic rows ITSELF, through `pick(data?.address, …)`. That is ~161 of
 * the count — `address` 41, `actor`/`audience`/`affordance` 38 each,
 * `communicative` 6 — every one of them live, read and documented in
 * `topics.md`.
 *
 * ⭐ So the number is an upper bound on the defect, not a measure of
 * it, and a sweep that "fixed" these by deleting the keys would break
 * the topic facets. **Do not drive this to zero without first teaching
 * the gate about catalogue-parsed rows** — the shape it cannot see is
 * *a class that reads its own content*, which is also why
 * `MaturationProfile`, `Reading` and the other catalogue Ideas are
 * over-represented here.
 */
// 390 → 387 (the climate build, 2026-10-10): the Weeping Moor's three
// rooms authored `address:`, which no composed field declares — so the
// moor's storm pin never reached its own heath. They author `_address:`
// (Addressable's field) now.
// 387 → 386 (the rubber build, 2026-10-17): `chemistry: null` came off
// the rubber row, which burnt rubber `extends:` — so it would have been
// inherited as a second orphan.
// 387 → 362 (the silk build, 2026-10-18): `declaredFields` now follows a
// cross-pack base imported by package specifier
// (`@saxonberg/content-<pack>/src/…`). Unfollowed, every key a row
// inherited from another pack's class read as an orphan — 25 findings the
// reader invented.
// Both landed (silk merged rubber, 2026-10-19): 362 − 1.
// ⭐ 361 → 360 (ceramics W3): `earth/clay`'s dead `chemistry: null` is gone —
// and with it the copy two `extends:` children (alluvial clay, fireclay)
// would have inherited.
// 361 → 353 (the potash build, 2026-10-19): `chemistry: null` came off
// the ten wood rows, five of which the brash rows `extends:`.
// Both landed (ceramics merged potash, 2026-10-22): 353 − 1.
// 352 → 350 (ceramics re-plan R1, W-R1a, 2026-10-28): measured at 350
// when the composition record became `makeup`; the two were not isolated
// between this wave and the forming refactor just before it.
// 350 → 306 (the harbors /finalize sweep, 2026-11-04): measured at 306 on
// the branch with master merged; the `floorplan:` schema's deletion (the
// plan's fields moved onto their owners) and master's merged sweeps were
// not isolated.
const ORPHAN_DATA_KEY_CEILING = 72; // documents path identity: the Topic facet keys (and the other families' data) left the template tree as documents. Was 306.


/** Every path a row's EFFECTIVE data names for minting, with where. */
function mintedPaths(data: Record<string, unknown>): Array<{ path: string; where: string }> {
  const out: Array<{ path: string; where: string }> = [];
  const pathOf = (e: unknown): string | null =>
    typeof e === 'string'
      ? e
      : e && typeof e === 'object' && typeof (e as { template?: unknown }).template === 'string'
        ? ((e as { template: string }).template)
        : null;
  for (const field of ['props', 'cast', 'costume', 'adornments']) {
    const list = data[field];
    if (!Array.isArray(list)) continue;
    for (const e of list) {
      const p = pathOf(e);
      if (p) out.push({ path: p, where: field });
    }
  }
  if (Array.isArray(data.positions)) {
    for (const pos of data.positions as Array<Record<string, unknown>>) {
      if (!pos || !Array.isArray(pos.kit)) continue;
      for (const e of pos.kit) {
        const p = pathOf(e);
        if (p) out.push({ path: p, where: `positions[${String(pos.key)}].kit` });
      }
    }
  }
  if (Array.isArray(data.stockLines)) {
    for (const l of data.stockLines as Array<Record<string, unknown>>) {
      if (l && typeof l.itemTemplatePath === 'string') {
        out.push({ path: l.itemTemplatePath, where: 'stockLines' });
      }
    }
  }
  if (Array.isArray(data.rosterSlots)) {
    for (const r of data.rosterSlots as Array<Record<string, unknown>>) {
      if (r && typeof r.assignee === 'string') out.push({ path: r.assignee, where: 'rosterSlots' });
    }
  }
  return out;
}

/** A YAML file's leading `#` comment block, as text. */
function leadingComment(text: string): string {
  const lines: string[] = [];
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (t.startsWith('#')) lines.push(t.replace(/^#+/, ''));
    else if (t.length === 0 && lines.length === 0) continue;
    else break;
  }
  return lines.join(' ');
}

function main(): void {
  const findings: Finding[] = [];
  const templates = templateFiles();
  const knownPaths = new Set(templates.map((t) => t.path));
  const sources = packSources();
  const packRoots = sources.flatMap((p) => p.roots);
  // The shared reader: every row keyed by template path, so the chain
  // can be walked without each gate re-reading the tree.
  const idx = inheritanceIndex();
  const rows = idx.rows;
  const fieldCache = new Map<string, Set<string>>();
  const orphans: string[] = [];
  // 15 — the classes rows name, checked once each after the walk.
  const keptClasses = new Map<string, string>();
  /** 19 — every row whose effective class composes CashMixin. */
  const cashRows: Array<{ file: string; path: string; data: Record<string, unknown> }> = [];
  const cashComposition = new Map<string, boolean>();

  for (const { file, path } of templates) {
    let doc: unknown;
    try {
      doc = YAML.parse(readFileSync(file, 'utf8'));
    } catch (e) {
      findings.push({ invariant: 3, file, detail: `unparseable YAML: ${String(e)}` });
      continue;
    }
    if (!doc || typeof doc !== 'object') continue;
    const t = doc as Record<string, unknown>;
    const parent = typeof t.extends === 'string' ? t.extends : null;
    // ⚠ `templateFiles()` walks every `.yaml` in the tree, kind dirs
    // (emotes, recipes, banks, `cmd/` views) included — they carry no
    // `class:` and every invariant above simply skipped them. Invariant
    // 11 asserts the opposite, so it must see the TEMPLATE rows only,
    // which is what the shared reader already knows.
    if (!rows.has(path)) continue;
    const eff = effectiveRow(path, rows, idx.rules);

    // 11 — a row clones into SOMETHING. Stated, or inherited from a
    // chain that resolves.
    if (eff.error) {
      findings.push({ invariant: 11, file, detail: eff.error });
      continue;
    }
    if (eff.class === null) {
      findings.push({
        invariant: 11,
        file,
        detail: parent
          ? `extends '${parent}', but no row in that chain states a 'class'`
          : `states neither a 'class' nor an 'extends'`,
      });
      continue;
    }

    // 11 — a removal marker the runtime would refuse at materialize (no
    // reason, a stray key, nothing to remove, no ancestor stating the
    // field): the row clones into nothing, loudly, at the worst moment.
    for (const p of eff.removalProblems ?? []) {
      findings.push({ invariant: 11, file, detail: p });
    }

    // 16 — one `behaviors` list names one key twice (agent-taxonomy D1).
    // The key is `as`, else the brain: two entries of one brain need an
    // `as` each, or a child cannot say which one it replaces.
    const ownData = (t.data ?? {}) as Record<string, unknown>;
    if (Array.isArray(ownData.behaviors)) {
      const seen = new Set<string>();
      for (const b of ownData.behaviors as Array<Record<string, unknown>>) {
        if (!b || typeof b !== 'object' || 'remove' in b) continue;
        const key = typeof b.as === 'string' ? b.as : String(b.brain);
        if (seen.has(key)) {
          findings.push({
            invariant: 16,
            file,
            detail: `behaviors lists '${key}' twice — give each entry its own \`as:\``,
          });
        }
        seen.add(key);
      }
    }

    // 17 — nothing NAMES an abstract row to mint (agent-taxonomy D3): a
    // designation entry, a seat's kit, a producer's stock line, a roster
    // assignee. `StuffApi.clone` refuses at runtime; this is the build-time
    // refusal, so a kind named by content never reaches the world.
    for (const named of mintedPaths(eff.data)) {
      if (isAbstractRow(named.path, rows)) {
        findings.push({
          invariant: 17,
          file,
          detail: `${named.where} names ${named.path}, which is abstract (a kind, never cloned) — name a row that extends it`,
        });
      }
    }

    // 18 — ⭐ the naming rule, for rows: a KIND is named for what its own
    // header calls it. The leaf must appear as a word in the row file's
    // leading comment. It is the check that would have caught
    // `costume/student`, whose comment said *outfit* nine times and
    // *student* never. Limited to abstract rows, so it is decidable.
    if (t.abstract === true) {
      const leaf = path.split('/').pop() ?? '';
      const header = leadingComment(readFileSync(file, 'utf8'));
      const words = leaf.split('-').filter(Boolean);
      const ok = words.every((w) => new RegExp(`\\b${w}s?\\b`, 'i').test(header));
      if (!ok) {
        findings.push({
          invariant: 18,
          file,
          detail: `abstract row '${leaf}' — its leading comment never says '${leaf}'. Name the kind for what the header says it is, or say it in the header`,
        });
      }
    }

    // ⚠ EFFECTIVE from here down. Read raw and a child row is skipped
    // silently by 5, 6, 7 and 12 alike.
    const cls = eff.class;
    const data = eff.data;
    const hasData = Object.keys(eff.data).length > 0;
    if (cls && !keptClasses.has(cls)) keptClasses.set(cls, file);
    if (cls && composesMixin(cls, 'CashMixin', sources, cashComposition)) {
      cashRows.push({ file, path, data: eff.data });
    }

    // 1 — the headline
    if (cls?.startsWith('/lib/')) {
      findings.push({ invariant: 1, file, detail: `class: ${cls} — /lib/ is substrate; nothing instances it` });
    }
    // 2 — template paths
    if (path.startsWith('/lib/')) {
      findings.push({ invariant: 2, file, detail: `template path ${path} is under /lib/` });
    }
    // 3 — class resolves
    if (cls && !cls.startsWith('/lib/') && !classResolves(cls, sources)) {
      findings.push({ invariant: 3, file, detail: `class: ${cls} resolves to no module + export` });
    }
    // 13 — the RETIRED `hydratorClass:` key (2026-10-01). Same shape as
    // invariant 10's `populates:` guard: the engine does not read the
    // key any more, so a row that still carries one is stating a fact
    // nothing consumes — and the author would reasonably believe it
    // still selects something.
    if (
      typeof (t as { hydratorClass?: unknown }).hydratorClass === 'string' ||
      (data && typeof data === 'object' && 'hydratorClass' in (data as object))
    ) {
      findings.push({
        invariant: 13,
        file,
        detail:
          `carries retired \`hydratorClass:\` — a row with \`data\` has ` +
          `it applied, full stop; delete the line`,
      });
    }
    // 14 — the RETIRED `container:` key (the scan sweep's review,
    // 2026-10-15). Where a thing is is runtime state, set by whoever
    // places it: a place's `props:` / `cast:`, a seat (`seatIn:`), or its
    // creator. As an authored field it meant "every clone of me lands
    // THERE", which routed a kind's every copy to one producer's counter.
    if (data && typeof data === 'object' && 'container' in (data as object)) {
      findings.push({
        invariant: 14,
        file,
        detail:
          `authors retired \`container:\` — let the place name it ` +
          `(props:/cast:), seat it (seatIn:), or, for a producer's goods, ` +
          `name it as a line on the producer's stock (stockLines:)`,
      });
    }
    // 20 — the RETIRED `illustration:` key (images W1, 2026-12-17). The
    // row carries nothing about its picture: an image is a document that
    // depicts the node, and what hangs is its latest hanging (plan D2).
    if (data && typeof data === 'object' && 'illustration' in (data as object)) {
      findings.push({
        invariant: 20,
        file,
        detail:
          `authors retired \`illustration:\` — ship an \`illustration\` ` +
          `document that depicts this row (a pack's illustrations/ directory)`,
      });
    }
    // 9 — a curated blueprint's `classPath` must resolve, exactly as a
    // template's `class` must. Blueprints carry no `class:`, so every
    // check above skipped them — and three shipped rows (coin,
    // payment-card, campfire) sat pointing at `/stuff/thing/…` when the
    // classes are at `/platform/thing/…`. The Studio dropped them at
    // boot with a warning nobody was reading, so the curated entry for
    // each was simply absent. A dead pointer in shipped content is the
    // build's job, not a boot log's.
    const classPath = typeof t.classPath === 'string' ? t.classPath : null;
    if (classPath && !classResolves(classPath, sources)) {
      findings.push({
        invariant: 9,
        file,
        detail: `classPath: ${classPath} resolves to no module + export`,
      });
    }
    // 10 — the RETIRED `populates:` key (2026-09-01: split into
    // `props:` + `cast:`). The applier silently discards a data key
    // with no applier, so a surviving row quietly stops being
    // furnished — no conflict, no error, just a bare room (the exact
    // silent-vanish failure invariant 6 exists for). Machine-decidable
    // conversion: an entry whose target row has `behaviors:` is cast;
    // everything else is props.
    if (
      (data && typeof data === 'object' && 'populates' in (data as object)) ||
      'populates' in t
    ) {
      findings.push({
        invariant: 10,
        file,
        detail:
          `carries retired \`populates:\` — split into \`props:\` ` +
          `(write-back content) and \`cast:\` (Behaved troupe); the ` +
          `applier discards the old key silently`,
      });
    }
    // 12 — orphan data keys, over every row with data. ⭐ The population
    // is unchanged: before the field retired this read
    // `if (hyd === STANDARD_HYDRATOR)`, and zero rows had data without
    // that hydrator, so widening it to "every row with data" adds
    // nobody. The ceiling is re-measured rather than assumed.
    if (hasData) {
      const declared = declaredFields(cls, sources, fieldCache);
      // An empty set means the source reader found nothing, not that the
      // class declares nothing — never accuse on no evidence.
      if (declared.size > 0) {
        for (const key of Object.keys(data)) {
          if (!declared.has(key)) {
            orphans.push(`${relative(REPO_ROOT, file)}: data.${key} — ${cls} declares no such field`);
          }
        }
      }
    }
    // 7 — the obj/ segment rule inside an industry's subtree
    if (!tradePlacementOk(path, cls !== null, packRoots)) {
      findings.push({ invariant: 7, file, detail: `${path} names a class but its second segment is not a branch (thing|idea|agent|location)` });
    }
  }

  // 2 (structural) — the trees themselves must be gone
  if (existsSync(join(SEEDS, 'lib'))) {
    findings.push({ invariant: 2, file: join(SEEDS, 'lib'), detail: 'seeds/lib/ still exists' });
  }
  if (existsSync(CONTENT)) {
    for (const pack of readdirSync(CONTENT)) {
      const libDir = join(CONTENT, pack, 'content/lib');
      if (existsSync(libDir)) {
        findings.push({ invariant: 2, file: libDir, detail: `pack ${pack} still has content/lib/` });
      }
    }
  }

  // 8 — a capability pack's src/ has the kernel's taxonomy: every module
  // under a branch directory, behavior/ (brain-shaped) or lib/ (only
  // inherited substrate).
  for (const pack of sources) {
    // A locality pack's src/ mirrors its rows (roots[0] is the manifest
    // root — insertion order in packSources).
    const locality = (pack.roots[0] ?? '').startsWith('/world/');
    for (const f of packSrcFiles(pack.srcDir)) {
      const rel = relative(pack.srcDir, f).split('\\').join('/');
      if (!packSrcPlacementOk(rel, locality)) {
        findings.push({ invariant: 8, file: f, detail: `pack ${pack.id}: src/${rel} is outside a branch directory (thing|idea|agent|location), behavior/ or lib/` });
      } else if (rel.startsWith('behavior/') && !packBrainShapeOk(readFileSync(f, 'utf8'))) {
        findings.push({ invariant: 8, file: f, detail: `pack ${pack.id}: src/${rel} is not brain-shaped (sole export \`brain\`, a named class-expression)` });
      } else if (rel.startsWith('lib/')) {
        const why = packLibShapeOk(rel.slice('lib/'.length), readFileSync(f, 'utf8'));
        if (why) findings.push({ invariant: 8, file: f, detail: `pack ${pack.id}: src/${rel} is ${why}` });
      }
    }
  }

  // 1 (TS) — templates authored in code. Only the two syntactic forms
  // that actually name a class; a broad /lib/ scan would false-positive
  // on gate strings and on brain module paths.
  for (const f of [...walk(join(SERVER_ROOT, 'src'), '.ts')]) {
    const src = readFileSync(f, 'utf8');
    for (const re of [
      /\bclass:\s*['"](\/lib\/[^'"]+)['"]/g,
      /\bsaveTemplate\(\s*[^,]+,\s*['"](\/lib\/[^'"]+)['"]/g,
    ]) {
      for (const m of src.matchAll(re)) {
        findings.push({ invariant: 1, file: f, detail: `authors a template with class: ${m[1]}` });
      }
    }
  }

  // 15 — only containers and bodies keep (persistence-model N19).
  const composition = new Map<string, boolean>();
  for (const [cls, file] of keptClasses) {
    if (!composesMixin(cls, 'PersistableMixin', sources, composition)) continue;
    if (composesMixin(cls, 'ContainerMixin', sources, composition)) continue;
    if (KEPT_BODIES.some((b) => cls === b || extendsAny(cls, [b], 0, sources))) continue;
    findings.push({
      invariant: 15,
      file,
      detail: `class: ${cls} keeps a record but is neither a container nor a body — a thing rides its container (PersistableApi.adoptRider for one that is not contained), history goes to a ledger`,
    });
  }

  // 19 — coin has one row, and it states no value (money-sweep D6).
  for (const f of cashRowFindings(cashRows)) {
    findings.push({ invariant: 19, file: f.file, detail: f.detail });
  }

  // 12 — the ratchet. Census-then-ratchet: the count is the ceiling, it
  // may fall and may never rise. The LIST prints either way, because the
  // inventory is the point — a key the applier throws away has never
  // been visible anywhere before.
  if (orphans.length > ORPHAN_DATA_KEY_CEILING) {
    // ⚠ The comment above has always promised the LIST prints either way,
    // and it did not — so a build that pushed the count up got a number
    // and no way to find the two rows that did it. An inventory nobody
    // can read is not an inventory.
    for (const o of orphans) console.error(`      ${o}`);
    findings.push({
      invariant: 12,
      file: 'packages/server/scripts/check-instanceable-placement.ts',
      detail:
        `${orphans.length} orphan data key(s), ceiling ${ORPHAN_DATA_KEY_CEILING}. ` +
        `A key no composed field declares is discarded by the applier ` +
        `SILENTLY — and a junk key on a PARENT reaches every descendant. ` +
        `Fix the row (or the class), or move the key to a field that exists.`,
    });
  }
  console.log(
    `check-instanceable-placement: orphan data keys ${orphans.length}/` +
      `${ORPHAN_DATA_KEY_CEILING}` +
      (orphans.length < ORPHAN_DATA_KEY_CEILING
        ? ` — ratchet down to ${orphans.length}`
        : ''),
  );
  if (process.argv.includes('--orphans')) {
    for (const o of orphans.sort()) console.log(`  ${o}`);
  }

  if (findings.length === 0) {
    console.log(
      `check-instanceable-placement: nothing instances /lib/ ` +
        `(${templates.length} templates scanned).`
    );
    return;
  }

  const byInvariant = new Map<number, Finding[]>();
  for (const f of findings) {
    if (!byInvariant.has(f.invariant)) byInvariant.set(f.invariant, []);
    byInvariant.get(f.invariant)!.push(f);
  }
  const LABEL: Record<number, string> = {
    1: 'template names a /lib/ class',
    2: 'template path under /lib/',
    3: 'class: does not resolve',
    4: '(retired 2026-10-01 with the hydratorClass field)',
    5: '(retired 2026-10-01 with the hydratorClass field)',
    6: '(retired 2026-10-01 with the hydratorClass field)',
    7: 'instanceable template not under a branch segment (thing|idea|agent|location)',
    8: 'a capability pack src/ outside the taxonomy (a module not under a branch, behavior/ or lib/; a behavior/ module not brain-shaped; a lib/ module that is not inherited substrate)',
    9: 'classPath: does not resolve (a curated blueprint pointing at nothing)',
    10: 'retired `populates:` key (split into props:/cast: 2026-09-01) — the applier discards it silently',
    11: 'a row that clones into nothing (no class, and no extends chain that states one)',
    12: 'orphan data keys above the ratchet (a key the applier discards silently)',
    13: 'retired `hydratorClass:` key (the applier runs on data alone since 2026-10-01)',
    14: 'retired `container:` key (runtime-only since 2026-10-15) — a place, a seat or a stock line names where a thing goes',
    15: 'a class that keeps a record but is neither a container nor a body (persistence-model: only containers and bodies keep)',
    16: 'a behaviors list names one entry key twice (the key is `as`, else the brain)',
    17: 'content names an ABSTRACT row to mint (a designation entry, a seat kit, a stock line, a roster assignee)',
    18: 'an abstract row is not named for what its own header calls it (the naming rule)',
    20: 'retired `illustration:` key (images, 2026-12-17) — an image is an `illustration` document that depicts the row',
    19: 'a second coin row, or a coin row stating quantity/currency (money-sweep D6: coin is issued, never authored)',
  };
  console.warn(
    `\n[check-instanceable-placement — ${EXIT_ON_FINDINGS ? 'ERROR' : 'WARN'}] ` +
      `${findings.length} finding(s):`
  );
  for (const [inv, list] of [...byInvariant].sort((a, b) => a[0] - b[0])) {
    console.warn(`\n  ── invariant ${inv}: ${LABEL[inv]} (${list.length})`);
    for (const f of list.slice(0, 25)) {
      console.warn(`     ${relative(REPO_ROOT, f.file)}: ${f.detail}`);
    }
    if (list.length > 25) console.warn(`     … +${list.length - 25} more`);
  }
  if (EXIT_ON_FINDINGS) process.exit(1);
}

if (process.argv[1] && /check-instanceable-placement\.ts$/.test(process.argv[1])) main();

/**
 * check-perishable — ⭐ **every row made of matter that can rot must be a
 * class that can rot.**
 *
 * Perishability is a property of the **Material**, not the class: the same
 * class is an anvil or a cut of stew meat depending on its
 * `_materialPath`, which is the codebase's own *"the distinction is the
 * material, not a flag"* rule (`isEdibleMatter`). Read too far, that
 * argues for composing `FreshnessMixin` as wide as possible — and it did:
 * first onto `ThingBase` (all 152 `Thing` classes), then onto `Prop` (the
 * deliberately-empty generic `Thing`). Both put five spoilage methods on
 * the documented author surface of a rock, a lantern and a pair of socks,
 * against the governing `callable == visible == cared-about` invariant.
 *
 * ⭐ The answer was that a food class already existed — `Provision`, "the
 * one class in the library of which that is true by name" — and four rows
 * were on the wrong one. The mixin is composed there, and only there.
 *
 * ⚠ **This gate is what buys the narrowing.** Composing only where food
 * lives risks the worst failure this codebase knows: a perishable material
 * authored onto a class that does not compose the mixin would simply never
 * rot — silently, with nothing anywhere to say so. That is the same shape
 * as `eat` shipping with no affordance and `feel`/`taste` never having
 * run: **missing enabling data fails CLOSED and SILENT.** Here it fails at
 * CI instead.
 *
 * The check: for every shipped template row carrying a `_materialPath`
 * that resolves to a Material row tabulating a non-zero
 * `spoilActivationEnergy`, the row's `class:` must resolve to a module
 * whose composition reaches `FreshnessMixin`.
 *
 * ⚠ **What it cannot see, stated rather than implied:** a RUNTIME
 * `setMaterial(perishable)` onto a non-`Fresh` host. A gate reads authored
 * rows; it cannot read a craft's output assignment. The gap is narrow —
 * the craft paths flow material onto outputs of known classes — but it is
 * real, and it is the price of the narrowing.
 *
 * No exemption list, by design: a row that legitimately holds perishable
 * matter on an inert class is a design conversation, not a list edit.
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, relative, resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { packSources, classFileOf,
  effectiveDoc,
  inheritanceIndex,
  type InheritanceIndex,
} from './pack-roots';

// ⚠ Template inheritance: a CHILD row states no `class:`, so selecting on
// the raw field skips it SILENTLY — which reads exactly like a pass. Every
// row this gate parses goes through `effectiveDoc` first.
let _inheritIdx: InheritanceIndex | null = null;
function inheritIdx(): InheritanceIndex {
  return (_inheritIdx ??= inheritanceIndex());
}


const SERVER_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(SERVER_ROOT, '../..');
const CONTENT = join(REPO_ROOT, 'packages/content');
const MUD = join(SERVER_ROOT, 'src', 'mud');
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'coverage']);

/** The mixin a perishable row's class must reach. */
const REQUIRED_MIXIN = 'FreshnessMixin';
/** …unless it is alive: a growing plant's tissue is not yet dead matter. */
const ALIVE_MIXIN = 'GrowingMixin';
/**
 * ⭐⭐ …or unless it is a BODY, which rots on its own clock.
 *
 * `PostmortemMixin.freshnessLoad()` is the second implementation of this
 * capability, not an exception to it: it calls `MaterialApi.advanceSpoilage()`
 * directly with the host's own material and temperature, keyed to
 * `sinceDeath()` rather than to a generic start — because a corpse is the
 * one perishable whose clock begins at a known event. It also publishes
 * `getDecayStage()` and `getForensicReadability()` off the same elapsed
 * time.
 *
 * ⭐ Production already treats the two as one law, and said so before this
 * gate knew: `ConsignController` calls `item.freshnessLoad()` with the
 * comment *"body, not food, and `Postmortem.freshnessLoad` is the same
 * law"*, and `Consignment.test.ts` asserts a dead thing's band is not
 * `fresh`.
 *
 * ⚠ So the failure this gate exists to prevent — *a perishable material
 * on a class that silently never rots* — does not occur on a body: the
 * material IS read. Composing `FreshnessMixin` as well would be the worse
 * outcome, two spoilage clocks on one object.
 *
 * ⚠⚠ **This is not an exemption**: no row is named, no count moved, and a
 * class reaching neither mixin still fails. It is the gate's rule
 * becoming correct about a second implementor — the same shape as
 * `ALIVE_MIXIN` above, which is also "that class answers a different
 * question than this gate asks".
 */
const POSTMORTEM_MIXIN = 'PostmortemMixin';

interface Row {
  path: string;
  file: string;
  data: Record<string, unknown>;
  klass: string;
}

function walk(dir: string, ext: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full, ext));
    else if (entry.endsWith(ext)) out.push(full);
  }
  return out;
}

/** Every shipped template row that declares a class. */
function templateRows(): Row[] {
  const rows: Row[] = [];
  if (!existsSync(CONTENT)) return rows;
  for (const pack of readdirSync(CONTENT)) {
    const root = join(CONTENT, pack, 'content');
    if (!existsSync(root)) continue;
    for (const file of walk(root, '.yaml')) {
      let parsed: unknown;
      try {
        parsed = YAML.parse(readFileSync(file, 'utf8'));
      } catch {
        continue; // a malformed row is another gate's finding
      }
      if (!parsed || typeof parsed !== 'object') continue;
      const r = effectiveDoc(file, parsed as Record<string, unknown>, inheritIdx()) as { class?: unknown; data?: unknown };
      if (typeof r.class !== 'string') continue;
      rows.push({
        path:
          '/' + relative(root, file).replace(/\.yaml$/, '').split('\\').join('/'),
        file: relative(REPO_ROOT, file),
        data: (r.data ?? {}) as Record<string, unknown>,
        klass: r.class,
      });
    }
  }
  return rows;
}

/**
 * The source with its comments removed.
 *
 * ⚠⚠ **Load-bearing, and the gate was blind without it.** The check below
 * is `src.includes('FreshnessMixin')`, and `lib/stuff/Thing.ts` carries
 * the line *"`FreshnessMixin` is deliberately NOT here"* — so every row on
 * the bare `/platform/thing/Thing` satisfied the gate by reaching a
 * comment that says the opposite of what the gate concluded. That is the
 * single largest class of offender this file exists to catch, and it
 * passed silently.
 */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
}

/**
 * Whether a class module's composition reaches `FreshnessMixin` — the
 * declared base chain, followed through `extends` and the import that
 * names the base.
 *
 * Deliberately TEXTUAL: the alternative is importing the runtime and
 * reading `MixinApi.hasMixin`, and a lint that boots the world is a lint
 * nobody runs. The same trade every other gate in this family makes.
 */
function reachesFreshness(
  classPath: string,
  sources: ReturnType<typeof packSources>,
  seen = new Set<string>(),
): boolean {
  if (seen.has(classPath)) return false;
  seen.add(classPath);
  const file = classFileOf(classPath, sources);
  if (!existsSync(file)) return false;
  const src = stripComments(readFileSync(file, 'utf8'));
  if (src.includes(REQUIRED_MIXIN)) return true;
  // ⭐ A LIVING thing does not spoil — spoilage is the microbial clock on
  // dead matter (spoilage.md), and a growing plant's tissue is not yet
  // dead matter. Its rows author `plant-tissue` because that is what a
  // plant is MADE OF; the clock starts when the plant becomes a harvest
  // (a `Crop`, which is a `Provision`). So a class that composes the
  // growth gauge is answering a different question than this gate asks.
  if (src.includes(ALIVE_MIXIN)) return true;
  // A body rots on its own clock — see POSTMORTEM_MIXIN above.
  if (src.includes(POSTMORTEM_MIXIN)) return true;
  /*
   * Follow the base this module extends, wherever it lives.
   *
   * ⚠ The extends clause is rarely a bare name: `class HayBale extends
   * SelfHeatingMixin(Provision)` is the ordinary shape, and reading only
   * the first identifier resolves the MIXIN and never the class that
   * actually carries the gauge. That reported a row as unable to rot
   * when its base composes `FreshnessMixin` two levels up. So take every
   * identifier in the clause and follow each — a composed base is a base.
   */
  const ext = /class\s+\w+\s+extends\s+([^{]+)\{/.exec(src);
  if (!ext) return false;
  /*
   * ⚠⚠ **Expand a module-local `const` base before following imports.**
   * `const FooBase = AMixin(Provision); class Foo extends FooBase {}` is
   * the dominant shape in this tree, and the clause then names a local
   * binding rather than an import — so the walk stopped there. Measured
   * on the sibling gate `check-mass`, which uses this same walker:
   * following imports alone found **5 of 684** classes reaching
   * `TangibleMixin` where the composition census finds 203.
   *
   * ⭐ It had not produced a wrong answer HERE, and the reason is worth
   * keeping: this gate's miss direction is a false POSITIVE (a row
   * reported as unable to rot), so it fails loudly rather than
   * silently. `check-mass` counts offenders, so the identical miss
   * fails OPEN. Same walker, opposite failure mode — which is why the
   * defect surfaced only when the second consumer arrived.
   */
  const names = new Set(ext[1]!.match(/[A-Za-z_$][\w$]*/g) ?? []);
  for (const n of [...names]) {
    const local = new RegExp(
      `(?:const|let|var)\\s+${n}\\s*=\\s*([\\s\\S]*?);`,
    ).exec(src);
    if (!local) continue;
    if (
      local[1]!.includes(REQUIRED_MIXIN) ||
      local[1]!.includes(ALIVE_MIXIN) ||
      local[1]!.includes(POSTMORTEM_MIXIN)
    ) {
      return true;
    }
    for (const m of local[1]!.match(/[A-Za-z_$][\w$]*/g) ?? []) names.add(m);
  }
  for (const base of names) {
    const imp = new RegExp(
      `import\\s+(?:\\{[^}]*\\b${base}\\b[^}]*\\}|${base})\\s+from\\s+['"]([^'"]+)['"]`,
    ).exec(src);
    if (!imp) continue;
    // ⚠ A PACK names its base by package specifier, not relative path —
    // `import Provision from '@saxonberg/server/mud/platform/thing/Provision'`
    // — and resolving that against the file's directory produced a path
    // that exists nowhere, so every pack class over a kernel base read
    // as unable to rot. It went unseen while the loaf rows' material was
    // a dead key (`material:` — see the wheat sack row).
    const spec = imp[1]!;
    const rel = spec.startsWith('@saxonberg/server/mud/')
      ? spec.slice('@saxonberg/server/mud'.length)
      : '/' + relative(MUD, resolve(dirname(file), spec)).split('\\').join('/');
    if (reachesFreshness(rel, sources, seen)) return true;
  }
  return false;
}

function main(): void {
  const sources = packSources(CONTENT);
  const rows = templateRows();

  // Which Material rows can actually rot.
  const perishable = new Set<string>();
  for (const r of rows) {
    const ea = r.data['spoilActivationEnergy'];
    if (typeof ea === 'number' && ea > 0) perishable.add(r.path);
  }

  const findings: string[] = [];
  const classCache = new Map<string, boolean>();
  for (const r of rows) {
    const mat = r.data['_materialPath'];
    if (typeof mat !== 'string' || !perishable.has(mat)) continue;
    let ok = classCache.get(r.klass);
    if (ok === undefined) {
      ok = reachesFreshness(r.klass, sources);
      classCache.set(r.klass, ok);
    }
    if (!ok) {
      findings.push(
        `  ✗ ${r.file}\n      is made of ${mat} (which rots) but ` +
          `${r.klass} does not compose ${REQUIRED_MIXIN}`,
      );
    }
  }

  console.log(
    `check-perishable: ${perishable.size} perishable material(s); ` +
      `${rows.length} shipped row(s) scanned.`,
  );
  if (findings.length === 0) {
    console.log('check-perishable: every perishable row can rot. ✔');
    return;
  }
  console.error(
    `\ncheck-perishable: ${findings.length} row(s) made of matter that ` +
      `rots, on a class that cannot:\n\n${findings.join('\n')}\n\n` +
      `  ⚠ Compose ${REQUIRED_MIXIN} on the class, or give the row a ` +
      `material that does not rot. A perishable material on an inert\n` +
      `  class does not throw — it silently never spoils, which is the ` +
      `failure mode this gate exists to make loud.\n`,
  );
  process.exit(1);
}

main();

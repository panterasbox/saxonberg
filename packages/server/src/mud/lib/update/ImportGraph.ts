/**
 * ImportGraph — who imports whom across the server's source and every
 * capability pack's `src/`, and therefore what a change reaches
 * (live-ops D17, S12).
 *
 * A value class: built from source TEXT its caller read (a path → text
 * map), it reads no file of its own. The scan is static and deliberately
 * errs toward MORE edges than the running process has — an import used
 * only as a type but written without `type` is an edge — because a
 * bigger set only ever costs a reboot, while a missed importer would keep
 * old code running beside new (W0 measured the scan against a real boot's
 * resolved edges: it lacked none of 27,664).
 *
 * The scan's rules, over comment-stripped text:
 *   - `import … from '<spec>'` and `export … from '<spec>'`, unless
 *     type-only (`import type`, `export type`, or a brace list of nothing
 *     but `type X` names);
 *   - a side-effect `import '<spec>'`;
 *   - a literal `import('<spec>')`;
 *   resolved relative to the importer, or by package specifier —
 *   `@saxonberg/server/mud/…` into the kernel's `mud/`, any other
 *   `@saxonberg/<pkg>/…` into that package's directory — onto a file of
 *   the scanned set (`<p>`, `<p>.ts`, `<p>.js`, `<p>/index.ts`, a `.js`
 *   specifier naming its `.ts`). Anything else (node builtins, npm) is
 *   not an edge.
 *
 * ⭐ One edge is left out on purpose: an Api file (`mud/api/<x>.ts`)
 * importing its OWN logic singleton (`mud/platform/idea/api/<X>Logic.ts`),
 * which it resolves through the hot-reload registry at every call — so a
 * logic file's importers never include its Api.
 *
 * Two of D17's checks are this class's too, because they are facts read
 * off the same text: {@link stateOf} (does a file hold state a second
 * copy would split) and {@link instanceofTargets} (would a standing object
 * stop matching a class the new code tests against). The size and reach
 * checks are the classifier's (`DeployNeed`).
 */

/** Where package specifiers land, as absolute directories. */
export interface SourceLayout {
  /** The kernel's `…/packages/server/src/mud` — where `@saxonberg/server/mud/…` resolves. */
  mudRoot: string;
  /** Package name (`@saxonberg/content-water`) → its package directory, for imports between packs. */
  packages: ReadonlyMap<string, string>;
}

/** A name a file binds from an import: the target file and the export it names. */
interface Binding {
  file: string;
  exportName: string;
}

export class ImportGraph {
  /** file → the files it imports (resolved, in the scanned set, the Api → own-logic edge left out). */
  private readonly imports = new Map<string, Set<string>>();
  /** file → the files that import it. */
  private readonly importers = new Map<string, Set<string>>();
  /** file → the names of its exports some file tests with `instanceof`. */
  private readonly tested = new Map<string, Set<string>>();
  /** The source text, comment-stripped, per file. */
  private readonly stripped = new Map<string, string>();

  constructor(sources: ReadonlyMap<string, string>, layout: SourceLayout) {
    const files = new Set(sources.keys());
    for (const [file, text] of sources) {
      const code = ImportGraph.#stripComments(text);
      this.stripped.set(file, code);
      const out = new Set<string>();
      for (const spec of ImportGraph.#specifiers(code)) {
        const target = ImportGraph.#resolve(file, spec, files, layout);
        if (target === null || target === file) continue;
        if (ImportGraph.#isOwnLogicEdge(file, target)) continue;
        out.add(target);
      }
      this.imports.set(file, out);
      for (const target of out) {
        let set = this.importers.get(target);
        if (!set) this.importers.set(target, (set = new Set()));
        set.add(file);
      }
    }
    for (const [file, code] of this.stripped) {
      this.#recordInstanceofTargets(file, code, files, layout);
    }
  }

  /** The files `file` imports (empty for a file outside the scanned set). */
  importsOf(file: string): readonly string[] {
    return [...(this.imports.get(file) ?? [])];
  }

  /**
   * Every file that imports any of `files`, transitively — the files a
   * change to them reaches. The given files themselves are never in the
   * answer; a reload set is `files` together with it.
   */
  dependentsOf(files: Iterable<string>): Set<string> {
    const start = new Set(files);
    const seen = new Set<string>();
    const stack = [...start];
    while (stack.length > 0) {
      const next = stack.pop()!;
      for (const importer of this.importers.get(next) ?? []) {
        if (seen.has(importer) || start.has(importer)) continue;
        seen.add(importer);
        stack.push(importer);
      }
    }
    return seen;
  }

  /**
   * D17 check 3 — why `file` holds state of its own, or empty when it
   * reads as stateless. Deliberately crude and closed: what it cannot read
   * as stateless is stateful, because a second copy of a stateful module
   * is a second registry beside the first. State is:
   *   - a module-level `let` or `var`;
   *   - a module-level `const` or a `static` field made by `new` of any
   *     constructor but an immutable value's (`RegExp`, `URL`, `Intl.…`,
   *     the text codecs) — an emitter, a cache class, a pool;
   *   - a module-level `const` or a `static` field holding a `Map`/`Set`/
   *     `WeakMap`/`WeakSet`/array/object literal (`new Array`,
   *     `Object.create(…)` included) that the file writes after declaring it.
   *
   * ⭐ A logic singleton (`platform/idea/api/`) is read like any other file:
   * its contract is to re-find its state on use, and the check READS that
   * rather than assuming it. One shape is a re-find — a module-level `let`
   * the file only ever reads through a memo guard (`if (x) return x;`,
   * `if (x !== null) return x;`, `x ??= …`): a fresh copy finds the same
   * thing again. Anything else a logic file keeps — a hook wired in at boot,
   * a flag, a queue, a written collection — is a second copy's to lose
   * (`ContainmentLogic`'s merge hook, `CommandLogic`'s store flag,
   * `PackLogic`'s kind packs, the standing queues). ⭐ So is an INSTANCE
   * field with an initializer on the logic class: the follower destroys the
   * resident singleton after a reload and its Api makes a fresh one, so
   * whatever the old instance held is gone.
   */
  stateOf(file: string): readonly string[] {
    const code = this.stripped.get(file);
    if (code === undefined) return [];
    const logic = /\/mud\/platform\/idea\/api\/[^/]+\.ts$/.test(file);
    const why: string[] = [];
    const topLevel = ImportGraph.#topLevelLines(code);
    for (const line of topLevel) {
      const m = /^\s*(?:export\s+)?(let|var)\s+([A-Za-z_$][\w$]*)/.exec(line);
      if (m && !(logic && ImportGraph.#isMemo(code, m[2]!))) why.push(`${m[1]} ${m[2]}`);
    }
    // A module-level const, or a static field, made by `new` of a
    // constructor that is not an immutable value's: state outright.
    const madeRe = /^\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*new\s+([A-Za-z_$][\w$.]*)/;
    for (const line of topLevel) {
      const m = madeRe.exec(line);
      if (m && !ImportGraph.#isCollection(m[2]!) && !ImportGraph.#isValueClass(m[2]!)) why.push(`const ${m[1]} = new ${m[2]}`);
    }
    for (const m of code.matchAll(
      /\bstatic\s+(?:readonly\s+)?(#?[A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=\s*new\s+([A-Za-z_$][\w$.]*)/g,
    )) {
      if (!ImportGraph.#isCollection(m[2]!) && !ImportGraph.#isValueClass(m[2]!)) why.push(`static ${m[1]} = new ${m[2]}`);
    }
    if (logic) {
      for (const field of ImportGraph.#instanceFields(code)) why.push(`field ${field}`);
    }
    const candidates: { kind: 'const' | 'static'; name: string }[] = [];
    for (const line of topLevel) {
      const m =
        /^\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:new\s+(?:Map|Set|WeakMap|WeakSet|Array)\b|Object\.create\s*\(|\[|\{)/.exec(
          line,
        );
      if (m) candidates.push({ kind: 'const', name: m[1]! });
    }
    const staticRe =
      /\bstatic\s+(?:readonly\s+)?(#?[A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=\s*(?:new\s+(?:Map|Set|WeakMap|WeakSet|Array)\b|Object\.create\s*\(|\[|\{)/g;
    for (const m of code.matchAll(staticRe)) candidates.push({ kind: 'static', name: m[1]! });
    const write =
      '(?:\\.(?:set|add|push|delete|clear|splice|unshift|pop|shift|sort|reverse)\\s*\\(|\\s*\\[[^\\]]*\\]\\s*=[^=]|\\.[A-Za-z_$][\\w$]*\\s*=[^=]|\\s*=[^=>]|\\s*\\+\\+|\\s*--|\\s*\\+=)';
    for (const { kind, name } of candidates) {
      const n = ImportGraph.#escape(name);
      // The declaration itself is not a write.
      const rest = code
        .split(`const ${name}`)
        .join('')
        .split(`static readonly ${name}`)
        .join('')
        .split(`static ${name}`)
        .join('');
      const owner = kind === 'static' ? '(?:this|[A-Z][\\w$]*)\\.' : '';
      if (new RegExp(`(?<![\\w$.])${owner}${n}${write}`).test(rest)) {
        why.push(`${kind} ${name} written`);
      }
    }
    return why;
  }

  /**
   * D17 check 4 — the exports of `file` that some scanned file tests with
   * `instanceof` (through its imports, or in the file itself). A standing
   * object would stop being an instance of the class the new code tests
   * against. An export that extends an error class (`…Error`, `Refusal`)
   * is left out: nothing stands as an instance of an error across a
   * reload (W0: the two false positives of 131).
   */
  instanceofTargets(file: string): readonly string[] {
    const names = this.tested.get(file);
    const code = this.stripped.get(file);
    if (!names || code === undefined) return [];
    const exported = new Set<string>();
    for (const m of code.matchAll(
      /export\s+(?:default\s+)?(?:abstract\s+)?(?:class|function|const)\s+([A-Za-z_$][\w$]*)/g,
    )) {
      exported.add(m[1]!);
    }
    if (/export\s+default\b/.test(code)) exported.add('default');
    const errorLike = new Set<string>();
    for (const m of code.matchAll(
      /class\s+([A-Za-z_$][\w$]*)\s+extends\s+(?:[\w$]*Error|Refusal)\b/g,
    )) {
      errorLike.add(m[1]!);
    }
    return [...names].filter((n) => exported.has(n) && !errorLike.has(n)).sort();
  }

  /* ───────────────────────────── the scan ───────────────────────────── */

  /** Line and block comments out (W0's rule — strings are not tokenized). */
  static #stripComments(text: string): string {
    return text.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ' ');
  }

  /** Every specifier the file imports at run time (type-only imports excluded). */
  static #specifiers(code: string): string[] {
    const out: string[] = [];
    const fromRe =
      /(?:^|;|\n)\s*(import|export)\s+(type\s+)?([^;'"]*?)\s*from\s*['"]([^'"]+)['"]/g;
    for (const m of code.matchAll(fromRe)) {
      if (m[2] !== undefined || ImportGraph.#isTypeOnlyList(m[3]!)) continue;
      out.push(m[4]!);
    }
    for (const m of code.matchAll(/(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g)) out.push(m[1]!);
    for (const m of code.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push(m[1]!);
    return out;
  }

  /** `{ type A, type B }` — a brace list naming nothing but types. */
  static #isTypeOnlyList(body: string): boolean {
    const b = body.trim();
    if (!b.startsWith('{')) return false;
    const names = b
      .replace(/^\{|\}$/g, '')
      .split(',')
      .map((n) => n.trim())
      .filter((n) => n.length > 0);
    return names.length > 0 && names.every((n) => n.startsWith('type '));
  }

  /** A specifier, resolved onto a file of the scanned set, or null. */
  static #resolve(
    from: string,
    spec: string,
    files: ReadonlySet<string>,
    layout: SourceLayout,
  ): string | null {
    let base: string;
    if (spec.startsWith('.')) {
      base = ImportGraph.#normalize(`${ImportGraph.#dirname(from)}/${spec}`);
    } else if (spec.startsWith('@saxonberg/server/mud/')) {
      base = `${layout.mudRoot}/${spec.slice('@saxonberg/server/mud/'.length)}`;
    } else if (spec.startsWith('@saxonberg/')) {
      const parts = spec.split('/');
      const dir = layout.packages.get(parts.slice(0, 2).join('/'));
      if (dir === undefined) return null;
      base = `${dir}/${parts.slice(2).join('/')}`;
    } else {
      return null;
    }
    for (const candidate of [base, `${base}.ts`, `${base}.js`, `${base}/index.ts`]) {
      if (files.has(candidate)) return candidate;
    }
    if (base.endsWith('.js') && files.has(`${base.slice(0, -3)}.ts`)) {
      return `${base.slice(0, -3)}.ts`;
    }
    return null;
  }

  /** `mud/api/<x>.ts` → `mud/platform/idea/api/<X>Logic.ts`, the same feature. */
  static #isOwnLogicEdge(importer: string, target: string): boolean {
    const api = /\/mud\/api\/([^/]+)\.ts$/.exec(importer);
    const logic = /\/mud\/platform\/idea\/api\/([^/]+?)(?:Logic)?\.ts$/.exec(target);
    if (!api || !logic) return false;
    return api[1]!.replace(/-/g, '').toLowerCase() === logic[1]!.toLowerCase();
  }

  /** Record, on each target file, the exported names `file` tests with `instanceof`. */
  #recordInstanceofTargets(
    file: string,
    code: string,
    files: ReadonlySet<string>,
    layout: SourceLayout,
  ): void {
    const names = new Set<string>();
    for (const m of code.matchAll(/\binstanceof\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]!);
    if (names.size === 0) return;
    const bindings = new Map<string, Binding>();
    for (const m of code.matchAll(/import\s+(?!type\b)\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
      const target = ImportGraph.#resolve(file, m[2]!, files, layout);
      if (target === null) continue;
      for (const raw of m[1]!.split(',')) {
        const part = raw.trim();
        if (!part || part.startsWith('type ')) continue;
        const [orig, local] = part.includes(' as ')
          ? part.split(/\s+as\s+/).map((x) => x.trim())
          : [part, part];
        bindings.set(local!, { file: target, exportName: orig! });
      }
    }
    for (const m of code.matchAll(
      /import\s+(?!type\b)([A-Za-z_$][\w$]*)\s*(?:,\s*\{[^}]*\})?\s*from\s*['"]([^'"]+)['"]/g,
    )) {
      const target = ImportGraph.#resolve(file, m[2]!, files, layout);
      if (target !== null) bindings.set(m[1]!, { file: target, exportName: 'default' });
    }
    for (const name of names) {
      const bound = bindings.get(name);
      if (bound) {
        this.#addTested(bound.file, bound.exportName);
      } else if (new RegExp(`\\b(?:class|function)\\s+${ImportGraph.#escape(name)}\\b`).test(code)) {
        this.#addTested(file, name);
      }
    }
  }

  #addTested(file: string, exportName: string): void {
    let set = this.tested.get(file);
    if (!set) this.tested.set(file, (set = new Set()));
    set.add(exportName);
  }

  /**
   * Is the module-level `let name` a memo — read through a guard that
   * returns it when set (`if (name) return name`, `if (name !== null)
   * return name`, `name ??= …`)? A guard that does anything else (`if
   * (!name) { … }`, a provider made and REGISTERED) is not one.
   */
  static #isMemo(code: string, name: string): boolean {
    const n = ImportGraph.#escape(name);
    return new RegExp(
      `if\\s*\\(\\s*${n}\\s*(?:!==?\\s*(?:null|undefined)\\s*)?\\)\\s*return\\s+${n}\\b|(?<![\\w$.])${n}\\s*\\?\\?=`,
    ).test(code);
  }

  /** A collection the written-after check reads (`new Map`, `new Array`, …). */
  static #isCollection(ctor: string): boolean {
    return /^(?:Map|Set|WeakMap|WeakSet|Array)$/.test(ctor);
  }

  /** A constructor whose instance is a value nobody writes: a second copy splits nothing. */
  static #isValueClass(ctor: string): boolean {
    return /^(?:RegExp|URL|TextEncoder|TextDecoder|Intl\.[A-Za-z]+)$/.test(ctor);
  }

  /**
   * The instance fields declared with an initializer in the logic class's
   * body (`class …Logic`) — the
   * lines at brace depth 1 that read `name = …` / `private name: T = …`,
   * an arrow-function field (a method by another spelling) left out.
   */
  static #instanceFields(code: string): string[] {
    const out: string[] = [];
    let depth = 0;
    let parens = 0;
    let inClass = false;
    for (const line of code.split('\n')) {
      // The logic class itself (`class FooLogic`): a helper class in the
      // same file is made per call, and its fields are that call's.
      if (depth === 0) inClass = /\bclass\s+[A-Za-z_$][\w$]*Logic\b/.test(line);
      // A line inside a parameter list (a default value) is not a field.
      if (depth === 1 && parens === 0 && inClass) {
        const m =
          /^\s*(?:(?:private|protected|public|readonly|override|declare)\s+)*(#?[A-Za-z_$][\w$]*)\s*[!?]?\s*(?::[^=;(]+)?=(?![=>])\s*(.*)$/.exec(
            line,
          );
        if (m && !/^\s*static\b/.test(line) && !/^(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*(?::[^=]+)?=>/.test(m[2]!)) {
          out.push(m[1]!);
        }
      }
      for (const c of line) {
        if (c === '{') depth++;
        else if (c === '}') depth = Math.max(0, depth - 1);
        else if (c === '(') parens++;
        else if (c === ')') parens = Math.max(0, parens - 1);
      }
    }
    return out;
  }

  /** The lines at brace depth 0 (rough: braces in strings count). */
  static #topLevelLines(code: string): string[] {
    const out: string[] = [];
    let depth = 0;
    for (const line of code.split('\n')) {
      if (depth === 0) out.push(line);
      for (const c of line) {
        if (c === '{') depth++;
        else if (c === '}') depth = Math.max(0, depth - 1);
      }
    }
    return out;
  }

  static #dirname(path: string): string {
    const i = path.lastIndexOf('/');
    return i <= 0 ? '/' : path.slice(0, i);
  }

  /** A `/`-separated absolute path with `.` and `..` folded. */
  static #normalize(path: string): string {
    const out: string[] = [];
    for (const part of path.split('/')) {
      if (part === '' || part === '.') continue;
      if (part === '..') out.pop();
      else out.push(part);
    }
    return `/${out.join('/')}`;
  }

  static #escape(name: string): string {
    return name.replace(/[$]/g, '\\$');
  }
}

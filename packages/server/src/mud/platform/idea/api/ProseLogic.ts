// ProseLogic — the hot-reloadable logic singleton behind ProseApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { Liquid } from 'liquidjs';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Mml } from '../../../api/mml';
import { GrammarApi, type PronounKind } from '../../../api/grammar';
import { MixinApi } from '../../../api/mixin';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { Prose, type FilterFn } from '../../../lib/prose/Prose';
import type { CompiledProse } from '../../../api/prose';
import { BankingApi, Money } from '../../../api/banking';

const ProseApiCallers = SecurityPolicies.FromModule('/api/prose#ProseApi');

/**
 * ProseLogic — the hot-reloadable logic singleton behind
 * {@link ProseApi}.
 *
 * Lives at `/platform/idea/api/prose` (a stateless `Stuff` singleton, no backing
 * `Template`); `ProseApi`'s public statics forward here via
 * `StuffApi.singletonSync`.
 *
 * **The Liquid engine and the default filter set live here**, not in
 * `lib/prose/Prose.ts`: `liquidjs` is a dependency outside `src/mud/`,
 * so only the Api tier may import it (docs/architecture.md § The import
 * boundary). `Prose` keeps the value-object half — a source string, an
 * opaque compiled handle, and the Mml-typed render surface — and reaches
 * back through `ProseApi` for compile / render / registerFilter.
 *
 * **Reload caveat.** The memoised engine is module state in a
 * hot-reloadable module, so `dest /platform/idea/api/prose` builds a fresh engine
 * and any filter installed through `ProseApi.registerFilter` is gone
 * (before the engine moved here it lived in the non-reloadable
 * `lib/prose/Prose.ts` and survived). Nothing in-tree registers a filter
 * today — the default set is rebuilt by `engine()` either way — so this
 * bites only an author who has registered one at runtime: re-register
 * after a reload. Making them survive wants a durable filter registry,
 * which is more machinery than the current zero callers justify.
 *
 * Each method carries the `FromModule` gate **per method** (a
 * class-level default would also deny the inherited `Stuff`/`Idea`
 * framework methods the framework itself invokes).
 *
 * @internal
 */
@Unshadowable
export class ProseLogic extends ApiLogic {
  /** See {@link ProseApi.format}. */
  @CallSecurity(ProseApiCallers)
  public format(source: string, vars: Record<string, unknown>): Mml {
    return Prose.parse(source).render(vars);
  }

  /** See {@link ProseApi.registerFilter}. */
  @CallSecurity(ProseApiCallers)
  public registerFilter(name: string, fn: FilterFn): void {
    engine().registerFilter(name, sealedFilter(fn));
  }

  /** See {@link ProseApi.compile}. */
  @CallSecurity(ProseApiCallers)
  public compile(source: string): CompiledProse {
    // Box into the opaque handle. Safe by construction: `CompiledProse`
    // has no structure, so the only value that can reach `renderCompiled`
    // is one this line produced.
    return engine().parse(source) as unknown as CompiledProse;
  }

  /** See {@link ProseApi.renderCompiled}. */
  @CallSecurity(ProseApiCallers)
  public renderCompiled(
    compiled: CompiledProse,
    vars: Record<string, unknown>,
  ): string {
    // Unbox — see `compile`; nothing else mints a CompiledProse.
    const rendered = engine().renderSync(
      compiled as unknown as ReturnType<Liquid['parse']>,
      sealVars(vars),
    );
    return String(rendered ?? '');
  }
}

/** The longest template parsed, in characters. */
const TEMPLATE_MAX_CHARS = 64 * 1024;
/** What one render may build (characters and list items together). */
const RENDER_MAX_MEMORY = 2_000_000;
/** The longest one render may run, ms. */
const RENDER_MAX_MS = 1_000;

/**
 * ⭐ **What a template holds in place of a live object.** A template is text
 * a player or an author wrote, and the engine reads any OWN property of what
 * it is handed — which every field of a Stuff or a fragment is. So an object
 * goes in sealed: it prints, it is truthy, a filter opens it, and a path into
 * it (`{{ who.anything }}`) finds nothing.
 */
class Sealed {
  // `#` on purpose: the engine reads own properties, and this slot must not be one.
  readonly #value: object;
  constructor(value: object) {
    this.#value = value;
  }
  /** What a string filter or `raw` sees: the same text the template prints. */
  toString(): string {
    return outputEscapeMmlAware(this.#value);
  }
  static open(value: unknown): unknown {
    if (value instanceof Sealed) return value.#value;
    return Array.isArray(value) ? value.map((v) => Sealed.open(v)) : value;
  }
}

/** A value's own way to print itself (`toMml`), or `null`. */
function printerOf(value: object): (() => unknown) | null {
  const toMml = (value as { toMml?: () => unknown }).toMml;
  return typeof toMml === 'function' ? () => toMml.call(value) : null;
}

/** `value` as a template may hold it: plain data is copied through, anything else is {@link Sealed}. */
function seal(value: unknown, seen: Map<object, unknown> = new Map()): unknown {
  if (typeof value === 'function') return new Sealed(value);
  if (typeof value !== 'object' || value === null) return value;
  if (value instanceof Sealed || value instanceof Date) return value;
  const had = seen.get(value);
  if (had !== undefined) return had;
  if (Array.isArray(value) || value instanceof Set) {
    const list: unknown[] = [];
    seen.set(value, list);
    for (const v of value) list.push(seal(v, seen));
    return list;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  // Plain data, unless it says how it prints itself (`toMml`).
  if (printerOf(value) === null && (proto === Object.prototype || proto === null)) {
    const copy: Record<string, unknown> = {};
    seen.set(value, copy);
    for (const [k, v] of Object.entries(value)) copy[k] = seal(v, seen);
    return copy;
  }
  const sealed = new Sealed(value);
  seen.set(value, sealed);
  return sealed;
}

/** The variable bag, sealed. One map for the bag, so one object is one value (`a == b`). */
function sealVars(vars: Record<string, unknown>): Record<string, unknown> {
  const seen = new Map<object, unknown>();
  return Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, seal(v, seen)]));
}

/** A filter that is handed what was sealed, and whose answer is sealed again. */
function sealedFilter(fn: FilterFn): FilterFn {
  return (input, ...args) => seal(fn(Sealed.open(input), ...args.map((a) => Sealed.open(a))));
}

function outputEscapeMmlAware(sealed: unknown): string {
  const value = sealed instanceof Sealed ? Sealed.open(sealed) : sealed;
  if (value === null || value === undefined) return '';
  if (value instanceof Mml) return value.toString();
  if (typeof value === 'object' && value !== null) {
    const print = printerOf(value);
    if (print !== null) {
      const fragment = print();
      return fragment instanceof Mml
        ? fragment.toString()
        : Mml.escape(String(fragment));
    }
  }
  return Mml.escape(String(value));
}

/**
 * Narrow an unknown Liquid input to a Stuff. Filters operating on a
 * Stuff use this as the first gate; non-Stuff inputs render empty.
 * Filters that need a more specific shape (Gendered for pronouns,
 * Named for proper-name rendering) layer a `MixinApi` predicate on
 * top.
 */
function asStuff(v: unknown): Stuff | null {
  return v && typeof v === 'object' && 'stuffId' in (v as object)
    ? (v as Stuff)
    : null;
}

/** Memoized shared engine; built on first use by {@link engine}. */
let _engine: Liquid | null = null;

/**
 * Lazily construct the shared prose engine and register the default
 * filter set on it. Lazy-init keeps this module free of module-scope
 * statements (the no-free-standing-statements rule) at the cost of
 * one null-check per parse/render.
 */
function engine(): Liquid {
  if (_engine) return _engine;
  const built = new Liquid({
    strictVariables: false,
    strictFilters: true,
    ownPropertyOnly: true,
    outputEscape: outputEscapeMmlAware,
    // No disk: `include` / `render` / `layout` find no file, whatever they name.
    templates: {},
    parseLimit: TEMPLATE_MAX_CHARS,
    memoryLimit: RENDER_MAX_MEMORY,
    renderLimit: RENDER_MAX_MS,
  });
  const filter = (name: string, fn: FilterFn): void => built.registerFilter(name, sealedFilter(fn));

  // `| name` is strict — Named only. A non-Named stuff has no proper
  // name to render, so the filter renders empty rather than wrapping a
  // fallback string in a tag (which would lie about identity).
  //
  // The FILTER keeps its authored name — `{{ mover | name }}` is a
  // prose-author verb and renaming it would be a content migration —
  // but what it emits is now `Mml.actor`, resolved per viewer.
  filter('name', (v) => {
    const s = asStuff(v);
    return s && MixinApi.isNamed(s) ? Mml.actor(s) : '';
  });

  // `| item`, `| location`, `| object` accept any Stuff. The underlying
  // `Mml.*` factories already drop to a sensible last-stitch fallback
  // (`'an item'`, `'somewhere'`, `'something'`) via
  // `Stuff.getPresentation()` when neither Named nor Visible is
  // present — so the filter is the right place to let that fallback
  // surface rather than swallowing the call.
  filter('item', (v) => {
    const s = asStuff(v);
    return s ? Mml.thing(s) : '';
  });
  filter('location', (v) => {
    const s = asStuff(v);
    return s ? Mml.location(s) : '';
  });
  filter('object', (v) => {
    const s = asStuff(v);
    return s ? Mml.thing(s) : '';
  });
  filter('direction', (v) =>
    v == null || v === '' ? '' : Mml.direction(String(v)),
  );

  // Grammar filters.
  // ⭐ `| cap` on a presentation capitalizes its rendered first letter and
  // keeps the markup (one-clock D10, #307): a thing reads as `| item | cap`,
  // per viewer. Only a raw string is capitalized as text.
  filter('cap', (v) => {
    if (v == null) return '';
    if (v instanceof Mml) return v.capitalized();
    const s = asStuff(v);
    return s ? Mml.thing(s).capitalized() : GrammarApi.cap(String(v));
  });
  filter('pronoun', (v, kind) => {
    const s = asStuff(v);
    if (!s || !MixinApi.isGendered(s)) return '';
    return GrammarApi.pronoun(s, (kind ?? 'subj') as PronounKind);
  });
  filter('possessive', (v) => {
    const s = asStuff(v);
    return s && MixinApi.isGendered(s) ? GrammarApi.possessive(s) : '';
  });
  // `| article` accepts any Stuff; `GrammarApi.article` already returns
  // `'a'` as the last-stitch default when the display name is missing.
  filter('article', (v) => {
    const s = asStuff(v);
    return s ? GrammarApi.article(s) : '';
  });

  // Quantity rendering. Two flavors:
  //   - `quantity`           — tag-flavored markup (the default for
  //                            prose; inner text is the registered tag
  //                            string, or the canonical format for
  //                            tagless units).
  //   - `quantity_canonical` — canonical-flavored markup (instrument
  //                            and analyze readouts; inner text is
  //                            always the canonical "<n> <unit>"
  //                            form).
  // Both produce `<quantity unit value [tag]>inner</quantity>` markup.
  filter('quantity', (v) => {
    if (v && typeof v === 'object' && 'toMml' in (v as object)) {
      const fragment = (v as { toMml: () => unknown }).toMml();
      return fragment instanceof Mml ? fragment : '';
    }
    return '';
  });
  filter('quantity_canonical', (v) => {
    if (v && typeof v === 'object' && 'formatMml' in (v as object)) {
      const fragment = (v as { formatMml: () => unknown }).formatMml();
      return fragment instanceof Mml ? fragment : '';
    }
    return '';
  });

  // ⭐ `money` — an amount in MINOR units (hundredths of a zorkmid), as a
  // line says it: `3 zorkmids`, `2.06 zorkmids` (D14). Strict: a non-integer
  // renders empty rather than a guess.
  filter('money', (v) =>
    typeof v === 'number' && Number.isInteger(v)
      ? Money.of(v, BankingApi.compactCurrency()).render()
      : '',
  );

  _engine = built;
  return built;
}


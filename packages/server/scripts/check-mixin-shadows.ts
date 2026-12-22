/**
 * ⭐ `lint:mixin-shadows` — **two mixins on one host may not declare the same
 * method by accident** (#321).
 *
 * ## The defect
 *
 * `CitizenMixin.releaseHeld` (automod's held line, gated to moderation)
 * silently shadowed `CarryingMixin.releaseHeld` on every player avatar, so a
 * player passing out hit the moderation gate and crashed the world (#311,
 * found by a drive, not the suite). Neither mixin knew of the other; the
 * composition order decided which one every caller got.
 *
 * ## What it counts (the loaded classes — a script cannot walk mixins by syntax)
 *
 * For every class a template row names (through `extends:` — `effectiveRows`),
 * loaded as the server loads it, the prototype chain is walked layer by layer.
 * A layer is a MIXIN layer when its constructor carries an OWN `_mixinName`.
 * A finding is a method name declared on two different mixin layers of one
 * host where the upper one is not a DELIBERATE override:
 *
 *   - its body does not chain to the layer below — `super.<name>`, or the
 *     shipped idiom `(Base.prototype as …).<name>` then `.call(this, …)` (a
 *     chain is an override that knows what it covers), and
 *   - the name is not a framework hook (`@hook` on its declaration anywhere in
 *     the mud — `onDestruct`, `canDestruct`, the appliers).
 *
 * Counted once per (upper mixin, lower mixin, method) across all hosts — a
 * pair is one fact, not one per row that composes it.
 *
 * ⭐ Census, then ratchet (docs/lint-family.md): today's count is the ceiling.
 * A deliberate replacement (a protocol mixin's refusing default, overridden by
 * an implementer) is counted too; the ceiling absorbs those that exist, and a
 * new one has to say why it replaces rather than extends.
 *
 * Run through `check-mixin-shadows-preload.js` (the call-security loader hook
 * must be registered before any mud module loads — see
 * `composition-census-preload.js`).
 */

import { readFileSync } from "fs";
import { effectiveRows, inheritanceIndex, mudSourceFiles, ratchet } from "./pack-roots";

/** The ratchet. Lower it when the census falls; never raise it. */
export const MIXIN_SHADOWS_CEILING = 50;

export interface MixinShadow {
  upper: string;
  lower: string;
  method: string;
  /** One host that composes both (for the message). */
  host: string;
}

type Ctor = { prototype: object; name?: string };
/** Any method a prototype layer declares — only its source text is read. */
type AnyFunction = (...args: never[]) => unknown;

/** The mixin name a prototype layer declares as its own, or null. */
function ownMixinName(proto: object): string | null {
  const ctor = (proto as { constructor?: unknown }).constructor;
  if (typeof ctor !== "function") return null;
  if (!Object.prototype.hasOwnProperty.call(ctor, "_mixinName")) return null;
  const name = (ctor as unknown as { _mixinName?: unknown })._mixinName;
  return typeof name === "string" ? name : null;
}

/** The own method names of one prototype layer, with their functions. */
function ownMethods(proto: object): Map<string, AnyFunction> {
  const out = new Map<string, AnyFunction>();
  for (const name of Object.getOwnPropertyNames(proto)) {
    if (name === "constructor") continue;
    const d = Object.getOwnPropertyDescriptor(proto, name);
    if (d && typeof d.value === "function") out.set(name, d.value as AnyFunction);
  }
  return out;
}

/**
 * Does `fn` call the layer below it by the same name — `super.<name>`, or the
 * shipped chain idiom `(Base.prototype as …).<name>` … `.call(this, …)`?
 */
export function chainsTo(fn: AnyFunction, method: string): boolean {
  return new RegExp(`(?:\\bsuper|\\.prototype\\)?)\\s*(?:\\?\\.|\\.)\\s*${method}\\b`).test(fn.toString());
}

/** Every accidental same-name pair of mixin layers on one class. */
export function shadowsOf(ctor: Ctor, hooks: ReadonlySet<string>, host = ctor.name ?? "?"): MixinShadow[] {
  const layers: Array<{ mixin: string; methods: Map<string, AnyFunction> }> = [];
  for (let p: object | null = ctor.prototype; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
    const mixin = ownMixinName(p);
    if (mixin !== null) layers.push({ mixin, methods: ownMethods(p) });
  }
  const out: MixinShadow[] = [];
  for (let i = 0; i < layers.length; i++) {
    const upper = layers[i]!;
    for (const [method, fn] of upper.methods) {
      if (hooks.has(method)) continue;
      if (chainsTo(fn, method)) continue;
      const lower = layers.slice(i + 1).find((l) => l.mixin !== upper.mixin && l.methods.has(method));
      if (lower) out.push({ upper: upper.mixin, lower: lower.mixin, method, host });
    }
  }
  return out;
}

/**
 * The names of every method tagged `@hook` on its declaration in the mud
 * (kernel and packs) — the framework-invoked override points.
 */
export function hookNames(sources: readonly string[]): Set<string> {
  const out = new Set<string>();
  const re = /\/\*\*((?:(?!\*\/)[\s\S])*)\*\/\s*(?:@[\w.]+(?:\([^)]*\))?\s*)*(?:(?:public|protected|async|override|static)\s+)*(\w+)\s*[(<]/g;
  for (const src of sources) {
    for (const m of src.matchAll(re)) if (/@hook\b/.test(m[1]!)) out.add(m[2]!);
  }
  return out;
}

/** Dedupe by (upper, lower, method), keeping the first host. */
export function distinctShadows(all: readonly MixinShadow[]): MixinShadow[] {
  const seen = new Map<string, MixinShadow>();
  for (const s of all) {
    const k = `${s.upper}|${s.lower}|${s.method}`;
    if (!seen.has(k)) seen.set(k, s);
  }
  return [...seen.values()].sort((a, b) => `${a.upper}.${a.method}`.localeCompare(`${b.upper}.${b.method}`));
}

/** The live census: every row-named class, loaded. */
export async function collectLiveFindings(): Promise<{ shadows: MixinShadow[]; unloaded: string[] }> {
  const { StuffApi } = await import("../src/mud/api/stuff");
  // A pack's classes resolve into its own src/ only once the sources are known.
  const { PackApi } = await import("../src/mud/api/pack");
  PackApi.registerSources();
  const hooks = hookNames(mudSourceFiles().map(({ file }) => readFileSync(file, "utf8")));
  const classes = new Set<string>();
  for (const row of effectiveRows(inheritanceIndex(), { includeAbstract: true, controllers: true })) {
    if (typeof row.class === "string" && row.class) classes.add(row.class);
  }
  const all: MixinShadow[] = [];
  const unloaded: string[] = [];
  for (const classPath of [...classes].sort()) {
    let ctor: unknown;
    try {
      ctor = await StuffApi.loadClassByPath(classPath);
    } catch {
      ctor = undefined;
    }
    if (typeof ctor !== "function") {
      unloaded.push(classPath);
      continue;
    }
    all.push(...shadowsOf(ctor as Ctor, hooks, classPath));
  }
  return { shadows: distinctShadows(all), unloaded };
}

async function main(): Promise<void> {
  const { shadows, unloaded } = await collectLiveFindings();
  if (unloaded.length) {
    console.warn(
      `check-mixin-shadows: ${unloaded.length} row class(es) did not load and were not read ` +
        `(lint:instanceable owns a class that does not resolve): ${unloaded.slice(0, 5).join(", ")}${unloaded.length > 5 ? ", …" : ""}`,
    );
  }
  const ok = ratchet(
    "check-mixin-shadows",
    "same-name methods on two mixins of one host, neither a super chain nor a @hook",
    shadows.length,
    MIXIN_SHADOWS_CEILING,
    shadows.map((s) => `${s.upper}.${s.method} hides ${s.lower}.${s.method}  (e.g. ${s.host})`),
    "Two mixins on one host declared the same method, and the composition order decides which\n" +
      "one every caller gets (CitizenMixin.releaseHeld hid CarryingMixin.releaseHeld: #311).\n" +
      "Rename one, or — if the upper one means to extend the lower — call super.<name>.",
  );
  process.exit(ok ? 0 : 1);
}

/** The gate's entry — called by `check-mixin-shadows-preload.js` once the loader hook is in. */
export async function runGate(): Promise<void> {
  await main();
}

/**
 * project-author-surface — the three-tier author-surface projection
 * over the reference run's TypeDoc models (`docs/api/model/*.json`, one per
 * run — the kernel and the pack groups; `scripts/build-reference.ts`).
 *
 * The surface-architecture refactor makes the author-facing doc surface
 * a *computed projection*, not a hand-curated index. This script reads
 * the TypeDoc model and emits `author-surface.json` (the model the
 * in-game `help api` browser / web view will read) partitioned into:
 *
 *   - **consumer** — what an author *calls*: public `static` methods of
 *     `*Api` classes, plus public instance *methods* of author-facing
 *     `Stuff`/mixin classes (fields and accessor pairs are excluded —
 *     the inter-stuff "methods are the contract" rule as a doc filter).
 *   - **extension** — what an author *implements* and the framework
 *     *invokes*: members whose comment carries the `@hook` tag, plus
 *     every member that overrides a known framework hook by name (the
 *     `@hook` contract lives once on the canonical declaration; the
 *     ~190 `onDestruct` overrides etc. are recognized by name rather
 *     than re-tagged at every site, since TypeDoc's `overwrites` link
 *     carries no resolvable id). Grouped one entry per hook.
 *   - **types** — the transitive closure of input/output types named in
 *     the signatures of the consumer + extension members, wherever they
 *     physically live.
 *
 * `@internal` reflections are already dropped by TypeDoc
 * (`excludeInternal: true`); the projection drops any stragglers.
 *
 * ⭐ It also emits the **unclassified report**: every public method that
 * falls through BOTH tier rules — overwhelmingly a public `static` on a
 * non-`Api` class, which is *callable by anyone and visible to nobody*.
 * Those used to be dropped in silence, which is the failure class the
 * projection exists to prevent: an invisible surface cannot be audited.
 * Marking a member `@internal` is how you declare it deliberately off
 * the surface; everything else that falls through is named here and
 * counted by `lint:lib-statics`.
 *
 * It also emits the **re-export report** (lint #2): faces (Api/mixin
 * modules) that speak a named type in a signature but do not re-export
 * it from the face. Advisory (WARN): the residual gaps are
 * capability/mixin interfaces that legitimately ride their own
 * concept's face, so this report stays informational rather than
 * CI-gating (only lint #1, the gate-string resolver, gates CI).
 *
 * Pure logic (`projectAuthorSurface`) is exported for unit testing on a
 * small fixture model; the CLI tail reads/writes the real files.
 */

import { existsSync, readFileSync, statSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join, resolve } from "path";

// ── TypeDoc ReflectionKind values we discriminate on ────────────────
const Kind = {
  Module: 2,
  Class: 128,
  Interface: 256,
  Constructor: 512,
  Property: 1024,
  Method: 2048,
  Accessor: 262144,
  TypeAlias: 2097152,
  Enum: 8,
  Function: 64,
  Reference: 4194304,
} as const;

// ── Loose structural views of the TypeDoc JSON (a build script reading
//    an external schema; full typings aren't worth vendoring). ───────
export interface Refl {
  id?: number;
  name: string;
  kind: number;
  variant?: string;
  flags?: {
    isStatic?: boolean;
    isPrivate?: boolean;
    isProtected?: boolean;
    isPublic?: boolean;
    isOptional?: boolean;
    isRest?: boolean;
  };
  comment?: {
    summary?: TextPart[];
    blockTags?: Array<{ tag: string; content?: TextPart[] }>;
  };
  signatures?: Refl[];
  parameters?: Refl[];
  type?: TdType;
  children?: Refl[];
  target?: number | unknown;
  /** TypeDoc serializes a parameter's default value as a string. */
  defaultValue?: string;
  // Set by TypeDoc on members copied from / overriding an ancestor.
  inheritedFrom?: unknown;
  overwrites?: unknown;
}

interface TextPart {
  kind: string;
  text: string;
}

type TdType = {
  type?: string;
  name?: string;
  target?: number | unknown;
  elementType?: TdType;
  types?: TdType[];
  elements?: TdType[];
  typeArguments?: TdType[];
  [k: string]: unknown;
};

export interface ConsumerMember {
  /**
   * `api-static` — a public static on an Api face.
   * `stuff-method` — a public instance method on a Stuff/mixin class.
   * ⭐ `value-static` — a public static on a `lib/` **value class**: the
   *   type's own surface (`Quantity.of`, `Currency.has`), which stays on
   *   the type and is therefore VISIBLE. The line is *does this answer a
   *   question about the TYPE, or about the WORLD* — world-level logic
   *   belongs on a logic singleton and is ratcheted out by
   *   `lint:lib-statics`.
   */
  kind: "api-static" | "stuff-method" | "value-static";
  module: string;
  face: string; // the class the method lives on
  name: string;
  qualified: string; // module#Face.name
  /** Rendered readable signature: `name(p: T, ...): Ret`. */
  signature: string;
  /** First-paragraph TSDoc summary; `''` when absent. */
  summary: string;
  /** `@param` entries, in declaration order. Omitted when none. */
  params?: { name: string; text: string }[];
  /** `@returns` text. Omitted when none. */
  returns?: string;
  /** `@example` blocks, verbatim. Omitted when none. */
  examples?: string[];
  /** Named project-types in params+return (the relation join key). */
  signatureTypes: string[];
}

/**
 * Framework-invoked override hooks recognized by name. The `@hook`
 * contract is authored once on each hook's canonical declaration; these
 * names let the projection route the (many) overrides into the
 * extension tier without re-tagging every site. `save` / `onLinkdead`
 * etc. that are too generic to match by name are instead tagged
 * `@hook` directly on their canonical reflection and caught by the
 * comment branch.
 */
export const HOOK_NAMES: ReadonlySet<string> = new Set([
  "onDestruct",
  "canDestruct",
  "onCreate",
  "aroundSave",
  "aroundDelete",
  "onLinkdead",
  "applyExits",
  "applyDetails",
  "applyPopulates",
  "applyRoutes",
]);

/** One distinct extension hook + the faces that implement it. */
export interface ExtensionHook {
  name: string;
  contract: string; // the @hook contract (from the canonical declaration)
  faces: string[]; // qualified names of declaring/overriding members
}

export interface TypeEntry {
  id: number;
  name: string;
  module: string;
  kind: number;
}

export interface ReexportIssue {
  face: string; // module that speaks the type
  member: string; // qualified member naming it
  type: string; // type name not re-exported from the face
  definedIn: string; // module that defines the type
}

export interface AuthorSurface {
  consumer: ConsumerMember[];
  extension: ExtensionHook[];
  types: TypeEntry[];
  /**
   * ⭐ One line per mixin, from its FACTORY function's own TSDoc (#89):
   * what the interface is, in its author's words — the summary a mixin
   * help topic and the inspection card's gutter hover show. The member
   * summaries said what one method did, which is not what a mixin is.
   */
  mixins: MixinSummary[];
  /**
   * ⭐ Where the reference was published (cms D11), from the two build-time
   * variables `SAXONBERG_REFERENCE_URL` and `SAXONBERG_PUBLIC_URL` — a fact
   * about where the artifact went, so it travels with the artifact. `null`
   * when the build was not told (a local build): the game then shows no
   * link.
   */
  site: { base: string | null; wiki: string | null };
  /**
   * Help id → the page's path under `site.base`, taken from each
   * reflection's own TypeDoc URL as the run rendered it (the
   * `typedoc-site` plugin's map) — never re-derived from the file layout.
   */
  sitePages: Record<string, string>;
}

/** A mixin's name (no `Mixin` suffix) and its factory's first paragraph. */
export interface MixinSummary {
  name: string;
  summary: string;
}

/**
 * A public method that satisfies neither tier rule, so it reaches no
 * author-facing doc. ⚠ Not a bug in the projection — a finding about
 * the code it read.
 */
export interface UnclassifiedMember {
  module: string;
  face: string;
  name: string;
  qualified: string;
  /**
   * `static-on-non-api` — the antipattern `lint:lib-statics` ratchets.
   * `instance-method-on-api` — an Api is a static forwarding shell, so
   * an instance method on one is unreachable by design.
   */
  reason: "static-on-non-api" | "instance-method-on-api";
}

export interface ProjectionResult {
  surface: AuthorSurface;
  reexportReport: ReexportIssue[];
  unclassifiedReport: UnclassifiedMember[];
}

// ── @authorable projector (Studio / composition surface) ────────────
//
// A second pass over the same TypeDoc model, emitting the
// `authorable-fields.json` artifact the composer form generator reads.
// A mixin's author-facing fields carry the `@authorable` block tag; its
// runtime-state fields carry `@runtimeState`. The pass classifies every
// declared persistent/instruction field as exactly one of the two (the
// coverage audit) and projects a widget-selection descriptor for the
// authorable ones.
//
// These interfaces mirror `AuthorableFieldDescriptor` /
// `AuthorableFieldsArtifact` in `@saxonberg/types` — kept local here for
// the same reason `AuthorSurface` is (a build script reading an external
// schema shouldn't drag the types package into its resolution).

export interface AuthorableFieldDescriptor {
  mixin: string;
  field: string;
  kind: "property" | "instruction";
  typeShape: string;
  description: string;
  enumValues?: string[];
  refShape?: "path";
  refType?: string;
}

export interface AuthorableFieldsArtifact {
  fields: Record<string, AuthorableFieldDescriptor[]>;
  coverage: {
    unclassified: string[];
    doubleClassified: string[];
  };
}

/**
 * Return the `@authorable` tag's content (possibly `''`) when a member
 * carries it, else `null`. Shaped like {@link hookContract}. The tag
 * body may name a ref target: `@authorable ref:Material`.
 */
function authorableTag(refl: Refl): string | null {
  const bags = [refl.comment, ...(refl.signatures ?? []).map((s) => s.comment)];
  for (const c of bags) {
    const tag = c?.blockTags?.find((t) => t.tag === "@authorable");
    if (tag) return (tag.content ?? []).map((p) => p.text).join("").trim();
  }
  return null;
}

/** Whether a member carries the `@runtimeState` marker. */
function hasRuntimeStateTag(refl: Refl): boolean {
  const bags = [refl.comment, ...(refl.signatures ?? []).map((s) => s.comment)];
  return bags.some((c) =>
    (c?.blockTags ?? []).some((t) => t.tag === "@runtimeState"),
  );
}

/**
 * Read a static string-array member (`persistentFields` /
 * `instructionFields`) off a class reflection. TypeDoc serializes the
 * literal either as a `tuple` type of `literal` elements or — when it
 * collapses the initializer — a parseable `defaultValue` array string.
 * Returns `[]` when neither is readable (the field set is unknown).
 */
function readStaticStringArray(cls: Refl, fieldName: string): string[] {
  const child = (cls.children ?? []).find((c) => c.name === fieldName);
  if (!child) return [];
  const t = child.type as TdType | undefined;
  if (t && t.type === "tuple" && Array.isArray(t.elements)) {
    const out: string[] = [];
    for (const el of t.elements) {
      const v = (el as { value?: unknown }).value;
      if (typeof v === "string") out.push(v);
    }
    if (out.length > 0) return out;
  }
  const dv = child.defaultValue;
  if (typeof dv === "string" && dv.includes("[")) {
    return [...dv.matchAll(/['"]([\w.-]+)['"]/g)].map((m) => m[1]!);
  }
  return [];
}

/**
 * Read a static string-literal member's value (e.g. `_mixinName`).
 * TypeDoc stores it as a quoted `defaultValue` (`"'NamedMixin'"`) or a
 * `literal` type. Returns `null` when absent.
 */
function readStaticStringLiteral(cls: Refl, fieldName: string): string | null {
  const child = (cls.children ?? []).find((c) => c.name === fieldName);
  if (!child) return null;
  const t = child.type as TdType | undefined;
  if (t && t.type === "literal") {
    const v = (t as { value?: unknown }).value;
    if (typeof v === "string") return v;
  }
  const dv = child.defaultValue;
  if (typeof dv === "string") {
    const m = dv.match(/^['"](.*)['"]$/);
    if (m) return m[1]!;
  }
  return null;
}

/** Lower the first character (`Name` → `name`). */
function decapitalize(s: string): string {
  return s.length === 0 ? s : s[0]!.toLowerCase() + s.slice(1);
}

/**
 * Derive the field name a member describes. Property/Accessor members
 * name the field directly; an interface accessor `get<Field>` /
 * `set<Field>` (the TypeDoc-reflectable home for a mixin field, since
 * mixin instance-field declarations aren't emitted) maps to its field.
 */
function fieldNameOf(member: Refl): string {
  const m = member.name.match(/^(?:get|set)([A-Z]\w*)$/);
  if (m && member.kind === Kind.Method) return decapitalize(m[1]!);
  return member.name;
}

/** The union-of-string-literals values, or `undefined` if not one. */
function unionStringLiterals(t: TdType | undefined): string[] | undefined {
  if (!t || t.type !== "union" || !Array.isArray(t.types)) return undefined;
  const out: string[] = [];
  for (const sub of t.types) {
    if (sub.type !== "literal") return undefined;
    const v = (sub as { value?: unknown }).value;
    if (typeof v !== "string") return undefined;
    out.push(v);
  }
  return out.length > 0 ? out : undefined;
}

/**
 * Project the `@authorable` field schema from a TypeDoc project model.
 * Pure — no IO. Walks every class/interface reflection, keys it by its
 * static `_mixinName` (falling back to the reflection name), classifies
 * each declared persistent/instruction field as `@authorable` vs
 * `@runtimeState`, and emits a widget-selection descriptor per
 * authorable field plus the coverage audit.
 */
export function projectAuthorableFields(project: Refl): AuthorableFieldsArtifact {
  const fields: Record<string, AuthorableFieldDescriptor[]> = {};
  const unclassified: string[] = [];
  const doubleClassified: string[] = [];

  const modules: Refl[] = [];
  (function indexModules(n: Refl): void {
    if (n.kind === Kind.Module) modules.push(n);
    for (const c of n.children ?? []) indexModules(c);
  })(project);

  for (const mod of modules) {
    for (const cls of mod.children ?? []) {
      if (cls.kind !== Kind.Class && cls.kind !== Kind.Interface) continue;

      const persistent = new Set(readStaticStringArray(cls, "persistentFields"));
      const instruction = new Set(
        readStaticStringArray(cls, "instructionFields"),
      );
      const fieldSet = new Set([...persistent, ...instruction]);

      // Find members carrying either classification tag.
      const authorableFields = new Map<string, Refl>(); // field → member
      const runtimeFields = new Set<string>();
      const members = cls.children ?? [];
      for (const member of members) {
        if (member.flags?.isPrivate) continue;
        const isAuthorable = authorableTag(member) !== null;
        const isRuntime = hasRuntimeStateTag(member);
        if (!isAuthorable && !isRuntime) continue;
        const field = fieldNameOf(member);
        if (isAuthorable && !authorableFields.has(field)) {
          authorableFields.set(field, member);
        }
        if (isRuntime) runtimeFields.add(field);
      }

      if (
        fieldSet.size === 0 &&
        authorableFields.size === 0 &&
        runtimeFields.size === 0
      ) {
        continue; // not a field-bearing mixin
      }

      const mixinKey =
        readStaticStringLiteral(cls, "_mixinName") ?? cls.name;

      // Descriptors for authorable fields.
      const descriptors: AuthorableFieldDescriptor[] = [];
      for (const [field, member] of authorableFields) {
        const kind: "property" | "instruction" = instruction.has(field)
          ? "instruction"
          : "property";
        let typeShape: string;
        if (kind === "instruction") {
          const applier = members.find(
            (m) => m.name === `apply${capitalize(field)}`,
          );
          const sig = applier?.signatures?.[0];
          const payload = sig?.parameters?.[0]?.type;
          typeShape = payload ? renderType(payload) : "json";
        } else {
          typeShape = member.type ? renderType(member.type) : "json";
        }
        const descriptor: AuthorableFieldDescriptor = {
          mixin: mixinKey,
          field,
          kind,
          typeShape,
          description: joinText(member.comment?.summary),
        };
        const enumValues = unionStringLiterals(member.type);
        if (enumValues) descriptor.enumValues = enumValues;
        const tag = authorableTag(member) ?? "";
        const refMatch = tag.match(/\bref:([A-Za-z0-9_]+)/);
        if (refMatch) {
          descriptor.refShape = "path";
          descriptor.refType = refMatch[1]!;
        }
        descriptors.push(descriptor);
      }
      if (descriptors.length > 0) {
        descriptors.sort((a, b) => a.field.localeCompare(b.field));
        fields[mixinKey] = descriptors;
      }

      // Coverage: every declared field must carry exactly one tag.
      for (const field of fieldSet) {
        const inA = authorableFields.has(field);
        const inR = runtimeFields.has(field);
        if (inA && inR) doubleClassified.push(`${mixinKey}.${field}`);
        else if (!inA && !inR) unclassified.push(`${mixinKey}.${field}`);
      }
    }
  }

  unclassified.sort();
  doubleClassified.sort();
  return { fields, coverage: { unclassified, doubleClassified } };
}

/** Upper the first character (`name` → `Name`) — `apply<Field>` join. */
function capitalize(s: string): string {
  return s.length === 0 ? s : s[0]!.toUpperCase() + s.slice(1);
}

function hookContract(refl: Refl): string | null {
  const bags = [refl.comment, ...(refl.signatures ?? []).map((s) => s.comment)];
  for (const c of bags) {
    const tag = c?.blockTags?.find((t) => t.tag === "@hook");
    if (tag) {
      return (tag.content ?? []).map((p) => p.text).join("").trim();
    }
  }
  return null;
}

/**
 * Is this class an **Api face** — the tier whose STATICS are the author
 * surface?
 *
 * ⚠ The test is **where the class is declared**, not what it is called.
 * `CLAUDE.md § Module Categories` admits exactly one thing into a
 * top-level `api/<feature>.ts`: the Api class plus its call-shape types.
 * So a class declared there IS the face.
 *
 * ⭐ Keying on the *name* instead cost the projection 41 members: `Mml`
 * (`mud/api/mml`) is an Api by every functional measure — it is
 * `SecurityApi.decorateApiClass`'d like every other face, and
 * `Mml.compose` / `Mml.actor` / `Mml.ref` are among the most-called
 * author surface in the tree — but it is not spelled `MmlApi`, so every
 * one of its statics fell through both tier rules and reached no doc.
 * A convention enforced by spelling is a convention with a hole in it.
 *
 * Sealed-subdir pipeline internals (`api/mml/**`, `api/mql/**` — a
 * module name with a further `/`) are explicitly NOT faces; only the
 * sealing module is.
 */
function isApiClass(cls: Refl, module: string): boolean {
  if (cls.kind !== Kind.Class) return false;
  if (!module.startsWith("mud/api/")) return false;
  return !module.slice("mud/api/".length).includes("/");
}

/** Collect every project-internal named-type id referenced by a type. */
function collectTypeRefs(t: TdType | undefined, into: Set<number>): void {
  if (!t || typeof t !== "object") return;
  if (t.type === "reference" && typeof t.target === "number" && t.target > 0) {
    into.add(t.target);
  }
  if (t.elementType) collectTypeRefs(t.elementType, into);
  for (const sub of t.types ?? []) collectTypeRefs(sub, into);
  for (const sub of t.elements ?? []) collectTypeRefs(sub, into);
  for (const sub of t.typeArguments ?? []) collectTypeRefs(sub, into);
  // typeOperator / named-tuple-member / optional / rest wrap a `target`
  // or `element` type object.
  const targetObj = t.target;
  if (targetObj && typeof targetObj === "object") {
    collectTypeRefs(targetObj as TdType, into);
  }
  if (t.element && typeof t.element === "object") {
    collectTypeRefs(t.element as TdType, into);
  }
}

function signatureTypeRefs(member: Refl, into: Set<number>): void {
  for (const sig of member.signatures ?? []) {
    for (const p of sig.parameters ?? []) collectTypeRefs(p.type, into);
    collectTypeRefs(sig.type, into);
  }
}

/**
 * Render a TypeDoc serialized `TdType` to a readable type string.
 * Pure — recurses through the structural shapes the surface speaks:
 * intrinsics, references (incl. generics via `typeArguments`), unions,
 * intersections, arrays, literals, tuples. Anything else degrades to a
 * safe `name`/`object`/`unknown` rendering rather than throwing.
 */
function renderType(t: TdType | undefined): string {
  if (!t || typeof t !== "object") return "unknown";
  switch (t.type) {
    case "intrinsic":
      return typeof t.name === "string" ? t.name : "unknown";
    case "reference": {
      const name = typeof t.name === "string" ? t.name : "unknown";
      const args = t.typeArguments ?? [];
      if (args.length > 0) {
        return `${name}<${args.map((a) => renderType(a)).join(", ")}>`;
      }
      return name;
    }
    case "union":
      return (t.types ?? []).map((s) => renderType(s)).join(" | ");
    case "intersection":
      return (t.types ?? []).map((s) => renderType(s)).join(" & ");
    case "array":
      return `${renderType(t.elementType)}[]`;
    case "tuple":
      return `[${(t.elements ?? []).map((e) => renderType(e)).join(", ")}]`;
    case "literal": {
      const v = (t as { value?: unknown }).value;
      if (v === null) return "null";
      if (typeof v === "string") return `"${v}"`;
      return String(v);
    }
    case "reflection":
      // Inline object / function type — render compactly.
      return "object";
    case "predicate":
      // A type predicate (`x is Foo`) renders as its runtime type.
      return "boolean";
    default:
      return typeof t.name === "string" ? t.name : "unknown";
  }
}

/**
 * Render one parameter reflection to `name: T`, honoring optional
 * (`name?: T`), rest (`...name: T[]`), and default-valued (treated as
 * optional) flags.
 */
function renderParam(p: Refl): string {
  const rest = p.flags?.isRest ? "..." : "";
  const optional =
    !p.flags?.isRest &&
    (p.flags?.isOptional === true || p.defaultValue !== undefined)
      ? "?"
      : "";
  return `${rest}${p.name}${optional}: ${renderType(p.type)}`;
}

/**
 * Render a member's first call signature to `name(p1: T1, p2?: T2): Ret`.
 * Methods with no signature (shouldn't reach consumer tier) render the
 * bare name.
 */
function renderSignature(member: Refl): string {
  const sig = member.signatures?.[0];
  if (!sig) return member.name;
  const params = (sig.parameters ?? []).map((p) => renderParam(p)).join(", ");
  const ret = sig.type ? renderType(sig.type) : "void";
  return `${member.name}(${params}): ${ret}`;
}

/** Join a TextPart array to plain text. */
function joinText(parts: TextPart[] | undefined): string {
  return (parts ?? []).map((p) => p.text).join("").trim();
}

/** The TSDoc payload extracted from a consumer member. */
interface MemberTsdoc {
  summary: string;
  params: { name: string; text: string }[];
  returns: string | undefined;
  examples: string[];
}

/**
 * Extract the first-paragraph summary + `@param`/`@returns`/`@example`
 * from a member's comment (and its first signature's comment, which is
 * where TypeDoc usually lands a method's doc). All optional — absence
 * degrades to `''`/empty.
 */
function extractTsdoc(member: Refl): MemberTsdoc {
  const comments = [member.comment, ...(member.signatures ?? []).map((s) => s.comment)];
  let summary = "";
  const params: { name: string; text: string }[] = [];
  let returns: string | undefined;
  const examples: string[] = [];

  for (const c of comments) {
    if (!c) continue;
    if (!summary) summary = joinText(c.summary);
    for (const tag of c.blockTags ?? []) {
      if (tag.tag === "@param") {
        // TypeDoc serializes the param name on the tag's `name` slot
        // (when present) and the description in `content`.
        const name = (tag as { name?: string }).name;
        const text = joinText(tag.content);
        params.push({ name: typeof name === "string" ? name : "", text });
      } else if (tag.tag === "@returns" && returns === undefined) {
        returns = joinText(tag.content);
      } else if (tag.tag === "@example") {
        examples.push(joinText(tag.content));
      }
    }
  }
  return { summary, params, returns, examples };
}

/** What one model's projection is told besides the model (cms D11). */
export interface ProjectionOptions {
  /** Reflection id → its page URL in this run's site (the `typedoc-site` plugin's map). */
  urls?: Readonly<Record<string, string>>;
  /** The run's folder under the site root (`''` for the kernel, `packs/<group>/` for a pack group). */
  sitePrefix?: string;
  /** Where the site is published; both null for a local build. */
  site?: { base: string | null; wiki: string | null };
}

/**
 * Build the three-tier author surface + the re-export report from a
 * TypeDoc project model. Pure — no IO.
 */
export function projectAuthorSurface(project: Refl, opts: ProjectionOptions = {}): ProjectionResult {
  // ⭐ Help id → page, from the reflection's own URL in this run (D11).
  const sitePages: Record<string, string> = {};
  const pageOf = (id: number | undefined): string | null => {
    if (id === undefined) return null;
    const url = opts.urls?.[String(id)];
    return url === undefined ? null : `${opts.sitePrefix ?? ""}${url}`;
  };
  const putPage = (helpId: string, id: number | undefined): void => {
    const page = pageOf(id);
    if (page !== null && sitePages[helpId] === undefined) sitePages[helpId] = page;
  };
  const consumer: ConsumerMember[] = [];
  const unclassifiedReport: UnclassifiedMember[] = [];
  // hook name → { contract, faces } accumulated across the codebase.
  const extensionByName = new Map<string, { contract: string; faces: string[] }>();
  const referencedTypeIds = new Set<number>();

  // id → { refl, module } for every reflection, so type refs resolve.
  const byId = new Map<number, { refl: Refl; module: string }>();
  // type name → modules that DEFINE it (a named type declaration).
  const typeDefModules = new Map<string, Set<string>>();
  // module name → set of child names it declares/re-exports (the face's
  // exported surface, used by the re-export check).
  const moduleExports = new Map<string, Set<string>>();
  // Per (face member) referenced type names, for the re-export report.
  const memberTypeRefs: Array<{
    module: string;
    member: string;
    typeIds: Set<number>;
  }> = [];

  const modules: Refl[] = [];
  (function indexModules(n: Refl): void {
    if (n.kind === Kind.Module) modules.push(n);
    for (const c of n.children ?? []) indexModules(c);
  })(project);

  // First pass: index every reflection by id + record module exports +
  // type definitions.
  for (const mod of modules) {
    const exportNames = new Set<string>();
    for (const child of mod.children ?? []) {
      exportNames.add(child.name);
      if (typeof child.id === "number") {
        byId.set(child.id, { refl: child, module: mod.name });
      }
      // A named-type *definition* (alias / interface / enum). Classes
      // can also be used as types, but their home is their declaration.
      if (
        child.kind === Kind.TypeAlias ||
        child.kind === Kind.Interface ||
        child.kind === Kind.Enum ||
        child.kind === Kind.Class
      ) {
        if (!typeDefModules.has(child.name)) {
          typeDefModules.set(child.name, new Set());
        }
        // A `Reference` child (kind 4194304) is a re-export, not a
        // definition — don't count it as the type's home.
        if (child.variant !== "reference") {
          typeDefModules.get(child.name)!.add(mod.name);
        }
      }
      // Index nested members (methods) by id too.
      for (const m of child.children ?? []) {
        if (typeof m.id === "number") {
          byId.set(m.id, { refl: m, module: mod.name });
        }
      }
    }
    moduleExports.set(mod.name, exportNames);
  }

  // Helper: record an extension hook occurrence (deduped by name; the
  // first non-empty contract wins — that's the canonical @hook decl).
  function addExtension(name: string, contract: string, qualified: string): void {
    let entry = extensionByName.get(name);
    if (!entry) {
      entry = { contract: "", faces: [] };
      extensionByName.set(name, entry);
    }
    if (!entry.contract && contract) entry.contract = contract;
    entry.faces.push(qualified);
  }

  // Second pass: classify members into tiers.
  for (const mod of modules) {
    for (const cls of mod.children ?? []) {
      if (cls.kind !== Kind.Class && cls.kind !== Kind.Interface) continue;
      const apiClass = isApiClass(cls, mod.name);
      if (apiClass) putPage(`api.${cls.name}`, cls.id);
      // `mud/api/mml/**`, `mud/api/mql/**` — internals of a sealing face.
      const sealedSubdir =
        mod.name.startsWith("mud/api/") &&
        mod.name.slice("mud/api/".length).includes("/");
      for (const member of cls.children ?? []) {
        if (member.kind === Kind.Constructor) continue;
        if (member.flags?.isPrivate) continue;
        // Inherited copies aren't new surface — the declaring face
        // documents them. Skip to avoid ~11.7k duplicate entries.
        if (member.inheritedFrom) continue;

        const ownContract = hookContract(member);
        const isHookName = HOOK_NAMES.has(member.name);
        const qualified = `${mod.name}#${cls.name}.${member.name}`;

        // Extension tier: explicit @hook OR a known framework-hook name.
        if (ownContract !== null || isHookName) {
          addExtension(member.name, ownContract ?? "", qualified);
          const ids = new Set<number>();
          signatureTypeRefs(member, ids);
          for (const id of ids) referencedTypeIds.add(id);
          memberTypeRefs.push({ module: mod.name, member: qualified, typeIds: ids });
          continue;
        }

        // Consumer tier is methods-only: skip fields + accessor pairs.
        if (member.kind !== Kind.Method) continue;
        // Protected non-hook methods aren't consumer surface.
        if (member.flags?.isProtected) continue;

        const isStaticApi = apiClass && member.flags?.isStatic === true;
        const isStuffMethod = !apiClass && member.flags?.isStatic !== true;
        // An instance method on an Api face is unreachable by design —
        // an Api is a static forwarding shell. Nothing to admit.
        if (apiClass && member.flags?.isStatic !== true) {
          unclassifiedReport.push({
            module: mod.name,
            face: cls.name,
            name: member.name,
            qualified,
            reason: "instance-method-on-api",
          });
          continue;
        }
        // ⭐ A public static on a non-Api class is a VALUE-CLASS static.
        // It used to fall through both rules and reach no doc at all,
        // which is how 564 of them accumulated unseen. They are admitted
        // as their own kind rather than hidden: `callable == visible` is
        // satisfied by making them visible, and the ones that are world-
        // level logic rather than type-level surface are moved out by
        // `lint:lib-statics`, not by this filter.
        //
        // ⚠ Two populations are NOT admitted, and neither is an
        // oversight:
        //   - `backend/` + `services/` — the mediator layers, which
        //     CLAUDE.md puts outside the author surface by LAYER;
        //   - `api/<x>/**` sealed-subdir pipeline internals, which the
        //     module category declares internal to their sealing face.
        const isValueStatic =
          !isStaticApi && !isStuffMethod && mod.name.startsWith("mud/") && !sealedSubdir;
        if (!isStaticApi && !isStuffMethod && !isValueStatic) {
          unclassifiedReport.push({
            module: mod.name,
            face: cls.name,
            name: member.name,
            qualified,
            reason: "static-on-non-api",
          });
          continue;
        }

        const ids = new Set<number>();
        signatureTypeRefs(member, ids);
        for (const id of ids) referencedTypeIds.add(id);
        memberTypeRefs.push({ module: mod.name, member: qualified, typeIds: ids });

        // Resolve referenced ids to NAMED project-type names (the
        // relation join key the runtime API projector consumes).
        const signatureTypes: string[] = [];
        const seenName = new Set<string>();
        for (const id of ids) {
          const hit = byId.get(id);
          if (!hit) continue;
          if (
            hit.refl.kind === Kind.TypeAlias ||
            hit.refl.kind === Kind.Interface ||
            hit.refl.kind === Kind.Enum ||
            hit.refl.kind === Kind.Class
          ) {
            if (!seenName.has(hit.refl.name)) {
              seenName.add(hit.refl.name);
              signatureTypes.push(hit.refl.name);
            }
          }
        }
        signatureTypes.sort();

        const tsdoc = extractTsdoc(member);
        const entry: ConsumerMember = {
          kind: isStaticApi
            ? "api-static"
            : isValueStatic
              ? "value-static"
              : "stuff-method",
          module: mod.name,
          face: cls.name,
          name: member.name,
          qualified,
          signature: renderSignature(member),
          summary: tsdoc.summary,
          signatureTypes,
        };
        if (tsdoc.params.length > 0) entry.params = tsdoc.params;
        if (tsdoc.returns !== undefined && tsdoc.returns.length > 0) {
          entry.returns = tsdoc.returns;
        }
        if (tsdoc.examples.length > 0) entry.examples = tsdoc.examples;
        consumer.push(entry);
        if (isStaticApi) putPage(`api.${cls.name}.${member.name}`, member.id);
      }
    }
  }

  const extension: ExtensionHook[] = [...extensionByName.entries()]
    .map(([name, e]) => ({ name, contract: e.contract, faces: e.faces.sort() }))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Resolve referenced type ids to their reflections (the type closure).
  const types: TypeEntry[] = [];
  const seenTypeIds = new Set<number>();
  for (const id of referencedTypeIds) {
    if (seenTypeIds.has(id)) continue;
    seenTypeIds.add(id);
    const hit = byId.get(id);
    if (!hit) continue;
    // Only named types belong in the types tier (not methods/etc.).
    if (
      hit.refl.kind === Kind.TypeAlias ||
      hit.refl.kind === Kind.Interface ||
      hit.refl.kind === Kind.Enum ||
      hit.refl.kind === Kind.Class
    ) {
      types.push({
        id,
        name: hit.refl.name,
        module: hit.module,
        kind: hit.refl.kind,
      });
      putPage(`type.${hit.refl.name}`, id);
    }
  }
  types.sort((a, b) => a.name.localeCompare(b.name));

  // Re-export report: an author-facing Api face that speaks a named
  // *domain* type defined in a DIFFERENT module should re-export it (so
  // authors import it from the face). Flag faces that don't.
  //
  // Scope is the **author surface** (`mud/api/` faces only) — backend/
  // and internal lib-to-lib faces follow the plain upstream-owner rule,
  // not fan-out re-export. Foundational base types (defined under
  // `mud/lib/stuff/` — Stuff/Idea/Thing/Template) and anonymous default
  // exports are excluded: "types ride their face" is for domain types,
  // not the ubiquitous bases every signature mentions. Advisory (WARN)
  // — see the script footer.
  const reexportReport: ReexportIssue[] = [];
  const seenIssue = new Set<string>();
  for (const ref of memberTypeRefs) {
    if (!ref.module.startsWith("mud/api/")) continue; // author surface only
    const faceExports = moduleExports.get(ref.module) ?? new Set<string>();
    for (const id of ref.typeIds) {
      const hit = byId.get(id);
      if (!hit) continue;
      const tname = hit.refl.name;
      const definedIn = hit.module;
      if (tname === "default") continue; // anonymous default export
      if (definedIn.startsWith("mud/lib/stuff/")) continue; // foundational base
      if (definedIn === ref.module) continue; // local — nothing to re-export
      if (faceExports.has(tname)) continue; // already re-exported
      const key = `${ref.module}|${tname}`;
      if (seenIssue.has(key)) continue;
      seenIssue.add(key);
      reexportReport.push({
        face: ref.module,
        member: ref.member,
        type: tname,
        definedIn,
      });
    }
  }

  // Mixin summaries: every exported `*Mixin` factory function's TSDoc.
  const mixins: MixinSummary[] = [];
  const seenMixin = new Set<string>();
  for (const mod of modules) {
    for (const child of mod.children ?? []) {
      if (child.kind !== Kind.Function || !/Mixin$/.test(child.name)) continue;
      const name = child.name.replace(/Mixin$/, "");
      if (seenMixin.has(name)) continue;
      // The factory's page, summary or none: the reference is the code's.
      putPage(`mixin.${name}`, child.id);
      const summary = extractTsdoc(child).summary.split(/\n\s*\n/)[0]!.trim();
      if (!summary) continue;
      seenMixin.add(name);
      mixins.push({ name, summary });
    }
  }
  mixins.sort((a, b) => a.name.localeCompare(b.name));

  consumer.sort((a, b) => a.qualified.localeCompare(b.qualified));
  reexportReport.sort((a, b) => a.face.localeCompare(b.face));
  unclassifiedReport.sort((a, b) => a.qualified.localeCompare(b.qualified));

  return {
    surface: {
      consumer,
      extension,
      types,
      mixins,
      site: opts.site ?? { base: null, wiki: null },
      sitePages: sortedRecord(sitePages),
    },
    reexportReport,
    unclassifiedReport,
  };
}

/** A record with its keys in order (a stable file). */
function sortedRecord<T>(rec: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const k of Object.keys(rec).sort()) out[k] = rec[k]!;
  return out;
}

/**
 * ⭐ One surface from the runs' projections (cms W3): the reference is
 * built as SEPARATE TypeDoc runs — the kernel, then the packs in groups —
 * because one run over all of it does not fit a runner. Each run's model
 * is projected on its own (a reflection id means something only inside its
 * own model), and the projections are joined here: members and types
 * concatenated, a hook's faces united under its first contract, a mixin
 * and a site page kept from the first run that has it.
 */
export function mergeProjections(parts: readonly ProjectionResult[]): ProjectionResult {
  const consumer: ConsumerMember[] = [];
  const extension = new Map<string, { contract: string; faces: string[] }>();
  const types: TypeEntry[] = [];
  const typeKeys = new Set<string>();
  const mixins = new Map<string, MixinSummary>();
  const sitePages: Record<string, string> = {};
  const reexportReport: ReexportIssue[] = [];
  const unclassifiedReport: UnclassifiedMember[] = [];
  let site: AuthorSurface["site"] = { base: null, wiki: null };
  for (const part of parts) {
    const s = part.surface;
    consumer.push(...s.consumer);
    for (const hook of s.extension) {
      const entry = extension.get(hook.name) ?? { contract: "", faces: [] };
      if (!entry.contract && hook.contract) entry.contract = hook.contract;
      entry.faces.push(...hook.faces);
      extension.set(hook.name, entry);
    }
    for (const t of s.types) {
      const key = `${t.module}#${t.name}`;
      if (typeKeys.has(key)) continue;
      typeKeys.add(key);
      types.push(t);
    }
    for (const m of s.mixins) if (!mixins.has(m.name)) mixins.set(m.name, m);
    for (const [id, page] of Object.entries(s.sitePages)) sitePages[id] ??= page;
    if (s.site.base !== null || s.site.wiki !== null) site = s.site;
    reexportReport.push(...part.reexportReport);
    unclassifiedReport.push(...part.unclassifiedReport);
  }
  return {
    surface: {
      consumer: consumer.sort((a, b) => a.qualified.localeCompare(b.qualified)),
      extension: [...extension.entries()]
        .map(([name, e]) => ({ name, contract: e.contract, faces: e.faces.sort() }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      types: types.sort((a, b) => a.name.localeCompare(b.name)),
      mixins: [...mixins.values()].sort((a, b) => a.name.localeCompare(b.name)),
      site,
      sitePages: sortedRecord(sitePages),
    },
    reexportReport: reexportReport.sort((a, b) => a.face.localeCompare(b.face)),
    unclassifiedReport: unclassifiedReport.sort((a, b) => a.qualified.localeCompare(b.qualified)),
  };
}

/** The `@authorable` schemas of several runs as one (a mixin lives in one run). */
export function mergeAuthorableFields(parts: readonly AuthorableFieldsArtifact[]): AuthorableFieldsArtifact {
  const fields: Record<string, AuthorableFieldDescriptor[]> = {};
  const unclassified: string[] = [];
  const doubleClassified: string[] = [];
  for (const part of parts) {
    for (const [mixin, list] of Object.entries(part.fields)) fields[mixin] ??= list;
    unclassified.push(...part.coverage.unclassified);
    doubleClassified.push(...part.coverage.doubleClassified);
  }
  return {
    fields: sortedRecord(fields),
    coverage: { unclassified: unclassified.sort(), doubleClassified: doubleClassified.sort() },
  };
}

/**
 * ⭐ The reference run's manifest (`docs/api/model/run.json`), written by
 * `build-reference.ts` BEFORE any TypeDoc run starts: when the run began
 * and which models it makes. The projection reads only what it names.
 */
export interface ReferenceRun {
  /** When the run began, ms since the epoch. */
  startedAt: number;
  /** One per TypeDoc run, in order: its model's name and its folder under the site root. */
  groups: { name: string; sitePrefix: string }[];
}

/**
 * ⭐⭐ Why a run's models may not be projected, or null when they may
 * (cms W0's finding): TypeDoc 0.28 once wrote the HTML and FAILED to write
 * the model, and the projection then ran over a three-month-old model with
 * exit 0. A model that is missing, or older than the run it follows, is
 * refused — never silently projected. `mtimeOf` answers a file's mtime
 * (ms) or null when there is none.
 */
export function staleModelRefusal(
  run: ReferenceRun,
  modelDir: string,
  mtimeOf: (file: string) => number | null,
): string | null {
  if (run.groups.length === 0) return `${join(modelDir, "run.json")} names no TypeDoc run`;
  for (const g of run.groups) {
    const file = join(modelDir, `${g.name}.json`);
    const at = mtimeOf(file);
    if (at === null) return `${file} is missing — its TypeDoc run did not write it`;
    if (at < run.startedAt) {
      return `${file} is older than the run it follows (written ${new Date(at).toISOString()}, the run began ${new Date(run.startedAt).toISOString()}) — its TypeDoc run did not write it`;
    }
  }
  return null;
}

// ── CLI ─────────────────────────────────────────────────────────────

/**
 * A build-time address, or null when unset or blank. The reference's base
 * ends in one `/` (a page path is appended to it, D11); the wiki's ends in
 * none (a `/wiki/<ns>/<page>` path is).
 */
function urlVar(name: string, trailingSlash: boolean): string | null {
  const v = (process.env[name] ?? "").trim().replace(/\/+$/, "");
  if (v === "") return null;
  return trailingSlash ? `${v}/` : v;
}

function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const apiDir = process.argv[2] ?? resolve(here, "..", "docs", "api");
  const modelDir = join(apiDir, "model");
  const outPath = join(apiDir, "author-surface.json");

  const runFile = join(modelDir, "run.json");
  if (!existsSync(runFile)) {
    console.error(`author-surface: ${runFile} is missing — run \`pnpm run docs\` (scripts/build-reference.ts) first`);
    process.exit(1);
  }
  const run = JSON.parse(readFileSync(runFile, "utf8")) as ReferenceRun;
  const refused = staleModelRefusal(run, modelDir, (f) => (existsSync(f) ? statSync(f).mtimeMs : null));
  if (refused !== null) {
    console.error(`author-surface: refused — ${refused}`);
    process.exit(1);
  }
  const site = { base: urlVar("SAXONBERG_REFERENCE_URL", true), wiki: urlVar("SAXONBERG_PUBLIC_URL", false) };
  const parts: ProjectionResult[] = [];
  const authorables: AuthorableFieldsArtifact[] = [];
  for (const g of run.groups) {
    const project = JSON.parse(readFileSync(join(modelDir, `${g.name}.json`), "utf8")) as Refl;
    const urlsFile = join(modelDir, `${g.name}.urls.json`);
    const urls = existsSync(urlsFile)
      ? (JSON.parse(readFileSync(urlsFile, "utf8")) as Record<string, string>)
      : {};
    parts.push(projectAuthorSurface(project, { urls, sitePrefix: g.sitePrefix, site }));
    authorables.push(projectAuthorableFields(project));
  }
  const { surface, reexportReport, unclassifiedReport } = mergeProjections(parts);

  writeFileSync(outPath, JSON.stringify(surface, null, 2));

  console.log(
    `author-surface: ${surface.consumer.length} consumer, ` +
      `${surface.extension.length} extension, ${surface.types.length} types, ` +
      `${surface.mixins.length} mixins, ${Object.keys(surface.sitePages).length} site pages ` +
      `from ${run.groups.length} run(s) → ${outPath}`
  );

  // Second artifact: the @authorable field schema (Studio composer).
  const authorablePath = join(apiDir, "authorable-fields.json");
  const authorable = mergeAuthorableFields(authorables);
  writeFileSync(authorablePath, JSON.stringify(authorable, null, 2));
  const authorableCount = Object.values(authorable.fields).reduce(
    (n, d) => n + d.length,
    0
  );
  console.log(
    `authorable-fields: ${authorableCount} field(s) across ` +
      `${Object.keys(authorable.fields).length} mixin(s); coverage ` +
      `unclassified=${authorable.coverage.unclassified.length} ` +
      `doubleClassified=${authorable.coverage.doubleClassified.length} ` +
      `→ ${authorablePath}`
  );

  if (unclassifiedReport.length > 0) {
    // ⭐ Group by TREE, because the finding is not uniform: a static on
    // a `mud/lib` value class is the antipattern, while `backend/` and
    // `services/` are the mediator layers CLAUDE.md puts outside the
    // author surface by design. Reporting one number for both buries
    // the actionable half.
    const byTree = new Map<string, number>();
    for (const u of unclassifiedReport) {
      const tree = u.module.startsWith("mud/")
        ? u.module.split("/").slice(0, 2).join("/")
        : u.module.split("/")[0]!;
      byTree.set(tree, (byTree.get(tree) ?? 0) + 1);
    }
    const mudlib = unclassifiedReport.filter((u) => u.module.startsWith("mud/"));
    console.warn(
      `\n[unclassified — WARN] ${unclassifiedReport.length} public ` +
        `method(s) reach NO tier — callable by anyone, visible to ` +
        `nobody; ${mudlib.length} of them in the mudlib:\n` +
        [...byTree]
          .sort((a, b) => b[1] - a[1])
          .map(([t, n]) => `  ${String(n).padStart(4)} ${t}`)
          .join("\n")
    );
    for (const u of mudlib.slice(0, 30)) {
      console.warn(`  ${u.qualified}  (${u.reason})`);
    }
    if (mudlib.length > 30) {
      console.warn(`  … and ${mudlib.length - 30} more in the mudlib`);
    }
    console.warn(
      `[unclassified] The home is the subsystem's Api (construction, ` +
        `guards, lookups) or a platform/idea/api/<X>Logic.ts logic ` +
        `singleton (domain logic); \`@internal\` is how a member declares ` +
        `itself deliberately off the surface. The mudlib half is counted ` +
        `and ratcheted by \`pnpm -C packages/server lint:lib-statics\`. ` +
        `\`backend/\` and \`services/\` are the mediator layers — outside ` +
        `the author surface by layer, not by oversight.`
    );
  }

  if (reexportReport.length > 0) {
    console.warn(
      `\n[lint #2 — WARN] ${reexportReport.length} face(s) speak a type ` +
        `they do not re-export (every-face-re-exports-its-signature-types):`
    );
    for (const r of reexportReport.slice(0, 50)) {
      console.warn(
        `  ${r.face} speaks ${r.type} (defined in ${r.definedIn}) ` +
          `via ${r.member}`
      );
    }
    if (reexportReport.length > 50) {
      console.warn(`  … and ${reexportReport.length - 50} more`);
    }
    console.warn(
      `[lint #2] ADVISORY (WARN, never CI-failing). The remaining gaps ` +
        `are foundational capability/mixin interfaces (Container, Sensor, ` +
        `Mobile, …) that an Api mentions as a *parameter* type — those ` +
        `ride their OWN mixin/concept face, not every consumer's. The ` +
        `enforced convention is narrower: a face re-exports its OWN ` +
        `domain types (its result/option/handle shapes), checked per-Api ` +
        `at conversion. A face speaking a foreign domain type it owns the ` +
        `surface for is the real signal to act on.`
    );
  }
  // Advisory: always exit 0 (see the lint #2 note above).
}

// Run only when invoked directly (not when imported by the test).
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}

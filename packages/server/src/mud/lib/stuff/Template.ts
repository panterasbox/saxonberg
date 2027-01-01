/**
 * Template — a CMS asset record. Lives in the `domain` MongoDB collection.
 *
 * Templates describe how to clone game-world objects: a path identifier,
 * the runtime backing class, and an authored `data` payload. Cloning
 * happens via `StuffApi.clone(path, context?)`, which loads a Template by
 * path, dynamic-imports the backing class, applies `data` when there is
 * any, and runs `onCreate`.
 *
 * ⭐ A row used to name its own `hydratorClass`, and the field retired
 * 2026-10-01: it had one value across 1,528 rows for the project's life
 * and zero rows used the opt-out, so it expressed a choice nobody had
 * made — while its absence silently discarded a row's whole `data` block.
 * A row with data gets its data; that is the rule now.
 *
 * Template is a `Document`, not a `Stuff` — like `User` and
 * `AccountLink`, it's a record, not a game-world entity (it is the data
 * a game-world Stuff is *cloned from*, never a live entity itself). CRUD
 * goes through the inherited `save`/`delete`/`findById`/`find` surface
 * plus the `findByPath` / `findDescendants` helpers below.
 *
 * **Folder/leaf type split.** `Template` is abstract; concrete
 * subclasses are `ZoneTemplate` (folders — any class extending
 * `Zone`, detected via `ZoneApi.isFolderClass`) and `LeafTemplate`
 * (everything else). The static helpers (`findByPath`,
 * `findDescendants`, `loadById`) discriminate at load time by
 * inspecting the `class` field; callers that hold a `Template` get
 * back the correct subclass without needing to know.
 *
 * The folder/leaf invariant on the `content` collection is enforced by
 * `DomainHook` against the `PersistenceManager` chokepoint — see
 * `TemplateApi.validateFolderLeafSave` / `validateFolderLeafDelete`.
 * The Phase Z2 type split is the primary expression of the invariant;
 * the hook is defense-in-depth at the persistence chokepoint.
 */
import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import { PersistApi } from '../../api/persist';
import { ContentVersion } from '../persistence/ContentVersion';
import { MixinApi, type AnyConstructor } from '../../api/mixin';
import { ZoneApi } from '../../api/zone';
import { TemplateError } from './TemplateError';
import type { FieldMeta, FieldMetaEntry } from '../mixin';
import { Mixins } from '../mixin';
import type { Stuff } from './Stuff';
import type { Container } from '../spatial/Container';
import type { Containable } from '../spatial/Containable';
import type { PropSpec, Propped } from './Props';

/**
 * Doc shape we pull off the `content` collection. The `class` field drives
 * which concrete `Template` subclass we materialize.
 */
type DomainDoc = Record<string, unknown> & { class?: unknown };

/**
 * How deep a parent chain may go before we call it a mistake. The value
 * is biome's `BIOME_ANCESTRY_DEPTH_CAP` — the same number for the same
 * reason, now that the two mechanisms are one.
 */
const TEMPLATE_CHAIN_DEPTH_CAP = 32;

/** What the AUTHOR wrote on one row, before any parent is folded in. */
export interface TemplateOwn {
  class?: string;
  data: Record<string, unknown>;
}

/**
 * The row an author means to save. Replaces the positional
 * `(path, class, data)` form, which `extends` made unreadable
 * (`(path, null, data, parent)`).
 */
export interface TemplateSpec {
  class?: string;
  extends?: string;
  /** ⭐ A KIND: inherited, never cloned (agent-taxonomy D3). */
  abstract?: boolean;
  data: Record<string, unknown>;
}

/**
 * One entry of a `by-entry` designation list, for the merge. The entry's
 * IDENTITY is `as` when stated, else `template`, else the bare string —
 * which is the whole reason `as` exists (see templates.md).
 */
type ListEntry = string | { template?: unknown; as?: unknown };

/**
 * The identity of a designation-list entry, for `by-entry` merging:
 * `as` when stated, else the entry's `keyProp` (the field's declared
 * `entryKey` — `template` for the four designation lists, `brain` for
 * `behaviors`), else the bare string.
 */
function entryKey(entry: unknown, keyProp: string = 'template'): string {
  if (typeof entry === 'string') return entry;
  if (entry && typeof entry === 'object') {
    const e = entry as ListEntry as Record<string, unknown>;
    if (typeof e.as === 'string') return e.as;
    if (typeof e[keyProp] === 'string') return e[keyProp] as string;
  }
  return JSON.stringify(entry);
}

/**
 * ⭐ **The removal marker**: an entry whose keys are exactly `remove`
 * and `why`. In a child's `by-entry` list it drops the inherited entry
 * with that key and contributes nothing. `why` is required — the reason
 * is on the row, where a reader tool can show it, not in a YAML comment.
 */
interface RemovalMarker {
  remove: string;
  why: string;
}

function isRemovalMarker(entry: unknown): entry is RemovalMarker {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
  // A YAML entry's shape, read by its keys (not a probe on a Stuff).
  return Object.keys(entry).includes('remove');
}

/** What one row removed from its ancestors, in one field. */
export interface RemovalRecord {
  /** The removed entry's key. */
  key: string;
  /** The nearest ancestor whose own row states the entry. */
  from: string;
  /** The row's stated reason. */
  why: string;
}

/**
 * Refuse a malformed marker — no `why`, a stray key — with the row and
 * the field named. Shared by the merge and the parentless check.
 */
function checkMarker(entry: RemovalMarker, row: string, field: string): void {
  const keys = Object.keys(entry);
  const stray = keys.filter((k) => k !== 'remove' && k !== 'why');
  if (typeof entry.remove !== 'string' || entry.remove.length === 0) {
    throw new Error(`Template '${row}': a removal in \`${field}\` names no entry (\`remove:\` is empty).`);
  }
  if (typeof entry.why !== 'string' || entry.why.trim().length === 0) {
    throw new Error(
      `Template '${row}': the removal of '${entry.remove}' from \`${field}\` ` +
        `gives no reason. A removal states \`why:\` on the row.`,
    );
  }
  if (stray.length > 0) {
    throw new Error(
      `Template '${row}': the removal of '${entry.remove}' from \`${field}\` ` +
        `carries ${stray.map((k) => `\`${k}\``).join(', ')}. A removal is ` +
        `exactly \`remove:\` and \`why:\`.`,
    );
  }
}

/** The entry's own keys. Anything else in a `props:` object is a member. */
const RESERVED_PROP_KEYS: ReadonlySet<string> = new Set([
  'template',
  'as',
  'count',
  // The removal marker's two keys (never a placement member).
  'remove',
  'why',
]);

/**
 * The one placement key on a `props:` entry — the member's name and the
 * host entry it names — or `null` when the entry is a plain move-into.
 *
 * ⭐ The key IS the member name, so a member a pack ships tomorrow
 * (`from`, `behind`, `under`) works here with no kernel change. Two
 * placement keys on one entry is an authoring error: an entry sits in
 * one place.
 */
function placementKeyOf(
  spec: Exclude<PropSpec, string>,
  path: string,
): { name: string; host: string } | null {
  let found: { name: string; host: string } | null = null;
  for (const key of Object.keys(spec)) {
    if (RESERVED_PROP_KEYS.has(key)) continue;
    const value = (spec as Record<string, unknown>)[key];
    if (typeof value !== 'string' || value.length === 0) continue;
    if (found !== null) {
      throw new Error(
        `StagedMixin.applyProps: '${path}' names two placements ` +
          `(\`${found.name}\` and \`${key}\`). An entry sits in one ` +
          `place — pick the member it actually sits under.`,
      );
    }
    found = { name: key, host: value };
  }
  return found;
}

/**
 * ⭐⭐ **An entry's IDENTITY is `as` when stated, else the template
 * path** — the precondition for inheriting a designation list at all.
 * Without it the merge has to choose between appending the child's
 * entries and replacing the parent's, and each is right about half the
 * time: a doubled jacket or a missing pair of shoes, neither of which
 * says anything. With it the rule is definable — by key, child wins.
 *
 * ⚠ The rule lives ONE place, and it is not here: `Template`'s
 * `entryKey` is where it is read, because `Template` is what merges.
 * This note is here so the entry shape above is not changed without
 * changing it there.
 */

/**
 * The `by-entry` merge: the PARENT's entries in order, an entry whose key
 * a child names replaced **in place** (further parent duplicates of that
 * key dropped), then the child's unmatched entries appended in order.
 *
 * ⭐ In-place substitution is what keeps `onto` working: a prop that
 * lands on another prop reads its target out of the placement map, and
 * the map is built in list order.
 *
 * ⚠ Parent duplicates the child does NOT name are PRESERVED — six
 * same-path stool lines stay six until somebody writes `count`. Silently
 * collapsing them would undress a room.
 */
function mergeEntryLists(
  parent: unknown[],
  child: unknown[],
  keyProp: string = 'template',
  where: { row: string; field: string } = { row: '?', field: '?' },
): { list: unknown[]; removed: Array<{ key: string; why: string }> } {
  const removed: Array<{ key: string; why: string }> = [];
  const removing = new Map<string, string>();
  const entries: unknown[] = [];
  for (const c of child) {
    if (isRemovalMarker(c)) {
      checkMarker(c, where.row, where.field);
      if (!parent.some((p) => entryKey(p, keyProp) === c.remove)) {
        throw new Error(
          `Template '${where.row}': removes '${c.remove}' from \`${where.field}\`, ` +
            `but no ancestor states an entry with that key.`,
        );
      }
      removing.set(c.remove, c.why);
      removed.push({ key: c.remove, why: c.why });
      continue;
    }
    entries.push(c);
  }
  const used = new Set<number>();
  const substituted = new Set<string>();
  const out: unknown[] = [];
  for (const p of parent) {
    const key = entryKey(p, keyProp);
    // ⭐ A removed key drops EVERY parent entry with that key.
    if (removing.has(key)) continue;
    // A key the child has already substituted: this is a further parent
    // duplicate of it, and the child's single line spoke for all of them.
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
  return { list: out, removed };
}

export abstract class Template extends Document {
  static collectionName = Collections.Content;
  static fieldMeta: FieldMeta = {
    path: { persistent: true },
    extends: { persistent: true },
    class: { persistent: true },
    data: { persistent: true },
  };

  /** Canonical path identifier (e.g. `/platform/agent/Avatar/abc123`, `/narnia/castle`). */
  path: string = '';

  /**
   * The PARENT row's path, or absent. An ordinary row — it passed the
   * same authoring gate this one did, which is why `extends` is not a
   * code-naming field (access.md § The code-trust lockdown).
   *
   * ⚠ Resolved at READ time, never flattened into the stored row: what
   * the author wrote is what `toDocument` writes back, so an edit to a
   * parent reaches every descendant's next clone.
   */
  extends?: string;

  /**
   * ⭐⭐ **An ABSTRACT row is a kind, not a thing** — rows extend it, and
   * nothing clones it (`StuffApi.clone` refuses with `abstract-row`).
   * Top-level beside `class`/`extends`, and NEVER inherited: a child of a
   * kind is not a kind unless it says so itself. Raw, like `extends`.
   */
  abstract: boolean = false;

  /**
   * Runtime backing class path (e.g. `/platform/agent/Avatar`) —
   * **EFFECTIVE**: the nearest stated value along the parent chain.
   * `readonly` because writing it would flatten the chain; author-side
   * writers go through {@link setOwn} and read {@link own}.
   */
  readonly class: string = '';

  /**
   * Pure hydration payload (mixin-field values, etc.) — **EFFECTIVE**:
   * the chain merged per each field's declared `inherit` rule
   * (`lib/mixin.ts` `FieldMetaEntry.inherit`).
   */
  readonly data: Record<string, unknown> = {};

  /**
   * **RAW** — exactly what this row states, with nothing inherited. The
   * five authoring surfaces (`saveTemplate` + its delta gate, `cp`,
   * `mv`, the CMS round-trip, `cat`) read this; everything that asks
   * *what does this clone into* reads the effective fields above.
   */
  own: TemplateOwn = { data: {} };

  /** The parent paths, nearest first. Empty for a parentless row. */
  chain: readonly string[] = [];

  /**
   * ⭐ What THIS row removed from its ancestors, by field — each a
   * `{ key, from, why }`. Derived at materialize from the row's removal
   * markers, never stored; `cat`, the CMS read and `rows:dump` show it.
   */
  removed: Readonly<Record<string, readonly RemovalRecord[]>> = {};

  /**
   * Declare what this row itself states. The author-side writer —
   * `saveTemplate` and the copy verbs — so that a save can never write
   * an effective value back over an authored one.
   */
  public setOwn(spec: TemplateSpec): void {
    this.own = {
      class: spec.class,
      data: spec.data,
    };
    this.extends = spec.extends;
    this.abstract = spec.abstract === true;
    const w = this as unknown as {
      class: string;
      data: Record<string, unknown>;
    };
    w.class = spec.class ?? '';
    w.data = spec.data;
    this.chain = [];
  }

  /** Is this row a kind — inherited, never cloned? */
  public isAbstract(): boolean {
    return this.abstract;
  }

  /**
   * ⭐ This row as an author writes it in a pack — what it ITSELF states,
   * never the effective values: `class` and `extends` when present,
   * `abstract` when true, then `data`, in that key order. The CMS's YAML
   * form and the row's {@link getVersion} both read this, so the two
   * see one row (cms D6).
   */
  public ownRow(): TemplateSpec {
    return {
      ...(this.own.class ? { class: this.own.class } : {}),
      ...(this.extends ? { extends: this.extends } : {}),
      ...(this.abstract ? { abstract: true } : {}),
      data: this.own.data,
    };
  }

  /**
   * ⭐ This row's version (cms D6) — the fingerprint of {@link ownRow}:
   * what a writer who read it names, and what the content tree's write
   * funnel compares inside the row's section.
   */
  public getVersion(): ContentVersion {
    return new ContentVersion({ value: this.ownRow() });
  }


  /**
   * Split the stored doc into RAW (`own` + `extends`) and seed the
   * effective fields with it; `_materialize` folds the chain in after.
   */
  protected override fromDocument(doc: Record<string, unknown>): void {
    super.fromDocument(doc);
    const rawData =
      doc.data && typeof doc.data === 'object' && !Array.isArray(doc.data)
        ? (doc.data as Record<string, unknown>)
        : {};
    this.own = {
      class: typeof doc.class === 'string' ? doc.class : undefined,
      data: rawData,
    };
    this.extends = typeof doc.extends === 'string' ? doc.extends : undefined;
    this.abstract = doc.abstract === true;
    const w = this as unknown as {
      class: string;
      data: Record<string, unknown>;
    };
    w.class = this.own.class ?? '';
    w.data = rawData;
    this.chain = [];
  }

  /**
   * Write the RAW row. ⭐⭐ **A save never writes an effective value** —
   * this is what makes the chain live rather than a one-time expansion,
   * and it holds for every writer that goes through `Document.save()`:
   * `saveTemplate`, `cp`, `mv`, the CMS, `pack --export`.
   *
   * The two inheritable keys are written as value-or-`null` rather
   * than omitted, because the terminal write is a `$set`: an omitted key
   * would leave a previously-stored value in place, so "this child
   * states no class" has to be said out loud.
   */
  protected override toDocument(): Record<string, unknown> {
    const doc = super.toDocument();
    doc.extends = this.extends ?? null;
    doc.abstract = this.abstract ? true : null;
    doc.class = this.own.class ?? null;
    doc.data = this.own.data;
    return doc;
  }

  /**
   * Fold `chainDocs` (this row first, then each ancestor) into the
   * effective fields. Nearest statement wins for `class`; `data`
   * merges per the owning field's `inherit` rule.
   *
   * A private INSTANCE method, not a static: `lint:lib-statics` ratchets
   * public statics on non-Api classes and `Template` is a `lib/` class.
   */
  async #inherit(chainDocs: readonly DomainDoc[]): Promise<void> {
    const w = this as unknown as {
      class: string;
      data: Record<string, unknown>;
    };
    // Nearest-stated wins: walk ancestor-first so the child overwrites.
    let cls: string | undefined;
    for (let i = chainDocs.length - 1; i >= 0; i--) {
      const d = chainDocs[i]!;
      if (typeof d.class === 'string' && d.class.length > 0) cls = d.class;
    }
    w.class = cls ?? '';

    // The merge rules are the EFFECTIVE class's — a field's owner
    // declares how it merges, so a pack field (`routes`) and every
    // Biome field say their own rule with no edit here.
    let meta: Record<string, FieldMetaEntry> = {};
    if (cls) {
      const { StuffApi } = await import('../../api/stuff');
      try {
        const ctor = (await StuffApi.loadClassByPath(cls)) as AnyConstructor;
        meta = MixinApi.getAllFieldMeta(ctor) as Record<string, FieldMetaEntry>;
      } catch {
        // An unresolvable class is the clone pipeline's error to raise,
        // with its own message; here it just means every field merges by
        // the default rule.
        meta = {};
      }
    }

    const ownOf = (d: DomainDoc): Record<string, unknown> =>
      d.data && typeof d.data === 'object' && !Array.isArray(d.data)
        ? (d.data as Record<string, unknown>)
        : {};
    let merged: Record<string, unknown> = {};
    const removed: Record<string, RemovalRecord[]> = {};
    for (let i = chainDocs.length - 1; i >= 0; i--) {
      const d = chainDocs[i]!;
      const row = typeof d.path === 'string' ? d.path : '?';
      const step = Template.#mergeData(merged, ownOf(d), meta, row);
      merged = step.data;
      // Only THIS row's removals are its own record; an ancestor's are
      // that ancestor's (and already folded into what it hands down).
      if (i !== 0) continue;
      for (const [field, list] of Object.entries(step.removed)) {
        const field_ = meta[field];
        const keyProp = field_?.entryKey ?? 'template';
        removed[field] = list.map(({ key, why }) => {
          const from =
            chainDocs
              .slice(1)
              .find((a) => {
                const v = ownOf(a)[field];
                return (
                  Array.isArray(v) &&
                  v.some((e) => !isRemovalMarker(e) && entryKey(e, keyProp) === key)
                );
              })?.path ?? '?';
          return { key, from: String(from), why };
        });
      }
    }
    w.data = merged;
    this.removed = removed;
  }

  /** One ancestor→child step of the data merge. */
  static #mergeData(
    parent: Record<string, unknown>,
    child: Record<string, unknown>,
    meta: Record<string, FieldMetaEntry>,
    row: string,
  ): {
    data: Record<string, unknown>;
    removed: Record<string, Array<{ key: string; why: string }>>;
  } {
    const out: Record<string, unknown> = {};
    const removed: Record<string, Array<{ key: string; why: string }>> = {};
    const keys = new Set([...Object.keys(parent), ...Object.keys(child)]);
    for (const key of keys) {
      const rule = meta[key]?.inherit ?? 'replace';
      const inChild = key in child;
      const inParent = key in parent;
      // ⚠ A removal with nothing to remove from is an authoring error,
      // never a silent no-op: the row says something false about itself.
      if (
        rule === 'by-entry' &&
        inChild &&
        !inParent &&
        Array.isArray(child[key]) &&
        (child[key] as unknown[]).some(isRemovalMarker)
      ) {
        const m = (child[key] as unknown[]).find(isRemovalMarker)!;
        throw new Error(
          `Template '${row}': removes '${m.remove}' from \`${key}\`, but no ` +
            `ancestor states \`${key}\`.`,
        );
      }
      if (rule === 'never') {
        if (inChild) out[key] = child[key];
        continue;
      }
      if (!inParent) {
        out[key] = child[key];
        continue;
      }
      if (!inChild) {
        out[key] = parent[key];
        continue;
      }
      const pv = parent[key];
      const cv = child[key];
      if (
        rule === 'by-key' &&
        pv && typeof pv === 'object' && !Array.isArray(pv) &&
        cv && typeof cv === 'object' && !Array.isArray(cv)
      ) {
        out[key] = { ...(pv as object), ...(cv as object) };
        continue;
      }
      if (rule === 'by-entry' && Array.isArray(pv) && Array.isArray(cv)) {
        const merged = mergeEntryLists(pv, cv, meta[key]?.entryKey ?? 'template', {
          row,
          field: key,
        });
        out[key] = merged.list;
        if (merged.removed.length > 0) removed[key] = merged.removed;
        continue;
      }
      out[key] = cv;
    }
    return { data: out, removed };
  }

  /**
   * Materialize a doc as the right `Template` subclass.
   *
   * Folder classes (`Zone` subclasses, per `ZoneApi.isFolderClass`)
   * become `ZoneTemplate`; everything else becomes `LeafTemplate`.
   * The two subclasses share fields and persistence; the type
   * distinction is what lets callers reason about folder-vs-leaf
   * without sniffing `class`.
   *
   * Constructed with a plain `new` — a Template is a `Document`, not a
   * registered Stuff, so there is no `StuffApi.create` and no registry
   * entry to accumulate.
   */
  protected static async _materialize(doc: DomainDoc): Promise<Template> {
    const chainDocs = await Template.#resolveChain(doc);
    // The folder/leaf split is decided by the EFFECTIVE class — a child
    // that states none is the folder its parent is.
    let classPath = '';
    for (let i = chainDocs.length - 1; i >= 0; i--) {
      const c = chainDocs[i]!.class;
      if (typeof c === 'string' && c.length > 0) classPath = c;
    }
    // Lazy imports to dodge the cycle: ZoneTemplate / LeafTemplate
    // extend Template, but Template needs to construct them. Module
    // initialization order makes the eager form unsafe.
    const isFolder = await ZoneApi.isFolderClass(classPath);
    let instance: Template;
    if (isFolder) {
      const { ZoneTemplate } = await import('./ZoneTemplate');
      instance = new ZoneTemplate();
    } else {
      const { LeafTemplate } = await import('./LeafTemplate');
      instance = new LeafTemplate();
    }
    // Preflight any marshaller singletons for the chosen subclass
    // before the sync `fromDocument` walk, mirroring the pattern in
    // `Document.findById` / `find`. Template subclasses today
    // don't compose marshaller-typed fields, but a future
    // `ZoneTemplate` / `LeafTemplate` extension that does would
    // otherwise hit the sync resolver "not registered" throw inside
    // `fromDocument`.
    await Document.preloadFieldMarshallersFor(
      instance.constructor as AnyConstructor,
    );
    // Reflect persisted fields onto the instance via the hydration seam
    // Document provides. (It's protected, so we cast.)
    (instance as unknown as { fromDocument(d: DomainDoc): void }).fromDocument(
      doc
    );
    if (chainDocs.length > 1) {
      instance.chain = chainDocs
        .slice(1)
        .map((d) => (typeof d.path === 'string' ? d.path : ''));
      await instance.#inherit(chainDocs);
    }
    return instance;
  }

  /**
   * This row's stored doc followed by each ancestor's, nearest first.
   *
   * Reads go through the resident `content` cache (a bare by-path find
   * with no options), so a parent walk is a memory hop — see
   * `PersistenceManager` § the content cache.
   *
   * Fails LOUDLY on all three ways a chain can be wrong: a cycle, a
   * chain deeper than {@link TEMPLATE_CHAIN_DEPTH_CAP}, and a parent
   * that does not exist. A silent parentless materialize would hand the
   * clone pipeline a row with no class and blame the wrong thing.
   */
  static async #resolveChain(doc: DomainDoc): Promise<DomainDoc[]> {
    const chain: DomainDoc[] = [doc];
    const childPath = typeof doc.path === 'string' ? doc.path : '(unsaved)';
    const seen = new Set<string>([childPath]);
    let cursor = doc;
    while (typeof cursor.extends === 'string' && cursor.extends.length > 0) {
      const parentPath = cursor.extends;
      if (seen.has(parentPath)) {
        throw new TemplateError(
          `Template '${childPath}' has a cyclic parent chain: ` +
            `${[...seen].join(' -> ')} -> ${parentPath}`,
        );
      }
      if (chain.length >= TEMPLATE_CHAIN_DEPTH_CAP) {
        throw new TemplateError(
          `Template '${childPath}' has a parent chain deeper than ` +
            `${TEMPLATE_CHAIN_DEPTH_CAP}; the chain starts ` +
            `${chain
              .map((d) => String(d.path))
              .slice(0, 4)
              .join(' -> ')}`,
        );
      }
      const docs = (await PersistApi.find(Template.collectionName, {
        path: parentPath,
      })) as DomainDoc[];
      const parent = docs[0];
      if (!parent) {
        throw new TemplateError(
          `Template '${childPath}' extends '${parentPath}', which does not ` +
            `exist. Create the parent, or drop the 'extends' line.`,
        );
      }
      seen.add(parentPath);
      chain.push(parent);
      cursor = parent;
    }
    return chain;
  }

  /**
   * The template path one designation-list entry (`props:` · `cast:` ·
   * `costume:`) names, whichever form it is written in — a bare path or
   * `{ template, … }` — or `null` for an empty one. The entry's IDENTITY
   * (for the `by-entry` merge) is `entryKey`'s, beside it. `_`-prefixed:
   * a framework seam of the designation appliers, never author surface.
   *
   * @internal — the designation appliers' reading of one `props:`/`cast:`/`costume:` entry; a
   * row is read through `TemplateApi`.
   */
  static _entryTemplate(entry: unknown): string | null {
    if (typeof entry === 'string') return entry.length > 0 ? entry : null;
    const t = (entry as { template?: unknown } | null)?.template;
    return typeof t === 'string' && t.length > 0 ? t : null;
  }

  /**
   * The shared minting walk of `props:` and `cast:` (the props half's
   * `PropsMixin.applyProps`, the troupe's `StagedMixin.applyCast`). Class
   * resolution goes through `StuffApi.loadClassByPath` — the existing public
   * class-loading Api surface — which is also where the designation gate
   * sits: the class is checked against `Mixins.Behaved` BEFORE anything is
   * cloned, so a mis-filed entry never leaves a half-minted NPC behind.
   *
   * @internal — the designation appliers' own cloning step (`Props`, `Staged`, `Bonded`); an
   * author clones through `StuffApi`.
   */
  static async _stageEntries(
    host: Stuff & Container & Propped,
    specs: readonly PropSpec[],
    kind: 'props' | 'cast',
  ): Promise<void> {
    // Lazy imports to dodge any cycle through Stuff.
    const { StuffApi } = await import('../../api/stuff');
    const { ContainmentApi } = await import('../../api/containment');
    // Track populated instances by source path so a later placement entry can
    // resolve the surface populated earlier in the list.
    const placed = new Map<string, Stuff & Containable>();
    // ⚠ Duplicate `as` within one list is an authoring error, not a
    // last-wins: two entries claiming one identity means the merge
    // rule cannot say which one a child is replacing.
    const seenKeys = new Set<string>();
    // ⭐ persistence-model D2: how many entries of one path (with no `as`)
    // came before — a repeat's part name takes `~2`, `~3`.
    const pathRepeats = new Map<string, number>();
    // The pinned records, read at most once per pass (a persistable cast line).
    let pinnedKeys: Array<{ scope: string; key: string }> | null = null;
    for (const spec of specs) {
      const path = Template._entryTemplate(spec);
      if (path === null) continue;
      const placement =
        typeof spec === 'string' ? null : placementKeyOf(spec, path);
      const as = typeof spec === 'string' ? undefined : spec.as;
      const count =
        typeof spec === 'string' ? undefined : (spec as { count?: number }).count;
      if (as !== undefined) {
        if (seenKeys.has(as)) {
          throw new Error(
            `StagedMixin.apply${kind === 'props' ? 'Props' : 'Cast'}: ` +
              `two entries share \`as: ${as}\`. An entry's \`as\` is its ` +
              `identity — a child row replaces the entry that carries it, ` +
              `so two of them have no answer.`,
          );
        }
        seenKeys.add(as);
      }
      if (count !== undefined) {
        if (kind !== 'props') {
          throw new Error(
            `StagedMixin.applyCast: '${path}' carries \`count\`. A count ` +
              `is a props feature — twelve limes are twelve limes, but ` +
              `twelve of a person are twelve people, each of whom needs ` +
              `a name.`,
          );
        }
        if (!Number.isInteger(count) || count < 1) {
          throw new Error(
            `StagedMixin.applyProps: '${path}' has count ${String(count)}; ` +
              `a count is a whole number of at least 1.`,
          );
        }
      }
      const tpl = await Template.findByPath(path);
      if (!tpl) {
        throw new Error(
          `StagedMixin.apply${kind === 'props' ? 'Props' : 'Cast'}: ` +
            `no template at '${path}'`
        );
      }
      const cls = (await StuffApi.loadClassByPath(tpl.class)) as new (
        ...args: unknown[]
      ) => Stuff;
      // The designation gate: declared kind must match the class.
      const behaved = MixinApi.hasMixin(cls, Mixins.Behaved);
      if (kind === 'props' && behaved) {
        throw new Error(
          `StagedMixin.applyProps: '${path}' resolves to a Behaved ` +
            `class — that is cast, not props; list it under cast:`
        );
      }
      if (kind === 'cast' && !behaved) {
        throw new Error(
          `StagedMixin.applyCast: '${path}' does not resolve to a ` +
            `Behaved class — that is a prop, not cast; list it under props:`
        );
      }
      // ⭐ Where it goes is the host's to say, and it is asked before anything
      // is made: into itself, or (a zone) in a place of its own, or not at all.
      const home = host.stagedHome({ path, cls, kind });
      const into = home.where === 'here' ? host : null;
      const refused =
        home.refused ??
        (into === null && placement ? `nothing here holds a thing ${placement.name} another` : null);
      if (refused !== null) {
        throw new Error(
          `StagedMixin.apply${kind === 'props' ? 'Props' : 'Cast'}: '${path}' is not staged — ${refused}`,
        );
      }
      // What has a place of its own is the one of its row, made or found
      // standing there; never a copy for this host.
      const singleton = into === null || MixinApi.hasMixin(cls, Mixins.Singleton);
      if (count !== undefined && count > 1 && singleton) {
        throw new Error(
          `StagedMixin.applyProps: '${path}' is a Singleton, so ` +
            `\`count: ${count}\` asks for ${count} of the one thing there ` +
            `can only ever be one of.`,
        );
      }
      // ⭐ `count: N` mints N clones of one line. Ten identical crate
      // lines and six identical stool lines were the same authoring
      // gesture written out longhand; the entry is the same in every
      // other respect, so the loop is the whole feature.
      const times = count ?? 1;
      // ⭐⭐ persistence-model D2: a kept container standing as a PROP is
      // keyed by its part name — the host's handle and the entry's `as`
      // (else its path, a repeat `~n`, a count `#n`). Both halves are
      // authored, so the key survives a restart, and the prop restores its
      // own record (or seeds and writes its first) where it is minted.
      // Before this a non-singleton kept prop had no key: it never captured
      // and never restored — a consignment shelf in a plain hall came back
      // empty at every boot.
      const keyed =
        kind === 'props' &&
        !singleton &&
        MixinApi.hasMixin(cls, Mixins.Persistable) &&
        MixinApi.hasMixin(cls, Mixins.Container);
      let partName = as ?? path;
      if (as === undefined) {
        const seen = (pathRepeats.get(path) ?? 0) + 1;
        pathRepeats.set(path, seen);
        if (seen > 1) partName = `${path}~${seen}`;
      }
      const hostHandle = host.getDurableHandle() ?? host.getIdentityPath() ?? host.getTemplatePath() ?? host.stuffId;
      const line = `${hostHandle}/${partName.replace(/^\//, '')}`;
      // ⭐ Every living copy a line stages is born ITSELF: the line is the
      // seed of its size, its blood and its tastes, so two copies of one row
      // are two people. An overlay, so it stands before anything reads the
      // body. A singleton is somebody by its row.
      const born =
        kind === 'cast' && !singleton && MixinApi.hasMixin(cls, Mixins.Organism)
          ? { dataOverlay: { bornLine: line } }
          : undefined;
      // ⭐ A cast line that BECAME a kept animal (pets.md: a stray that
      // followed somebody keeps itself, keyed, pinned) is that animal: the
      // pin roll stands it back up, so THIS line mints no second stray. The
      // animal says which line it stands in for — its key is minted under
      // the line it was staged for (`cast:<line>#<uuid>`, `Bonded.keepSelf`)
      // — so a duplicate line, or the same row cast in another place, still
      // mints its own. The pinned set is read once per staging pass. Found
      // by the organism-sleep drive's restart: the plaza's cat came back twice.
      let castLine: string | null = null;
      if (kind === 'cast' && !singleton && MixinApi.hasMixin(cls, Mixins.Persistable)) {
        castLine = line;
        if (pinnedKeys === null) {
          const { PersistableApi } = await import('../../api/persistable');
          pinnedKeys = await PersistableApi.pinned();
        }
        const standsIn = `cast:${castLine}#`;
        if (pinnedKeys.some((p) => p.scope === path && p.key.startsWith(standsIn))) continue;
      }
      let inst!: Stuff & Containable;
      for (let n = 0; n < times; n++) {
        if (singleton) {
          inst = await StuffApi.singleton<Stuff & Containable>(path);
          // A move-into-self singleton already placed elsewhere is left
          // be; a placement always (re)stamps the relation.
          if (into !== null && inst.getContainer() !== null && !placement) continue;
        } else {
          inst = born
            ? await StuffApi.clone<Stuff & Containable>(path, undefined, born)
            : await StuffApi.clone<Stuff & Containable>(path);
          if (castLine !== null && MixinApi.isPersistable(inst)) inst.setCastLine(castLine);
          if (keyed) {
            const { PersistableApi } = await import('../../api/persistable');
            const part = count !== undefined ? `${partName}#${n + 1}` : partName;
            await PersistableApi.restoreOrSeed(inst, `${hostHandle}/${part.replace(/^\//, "")}`);
          }
        }
        if (into === null) continue;
        if (placement) {
          const host = placed.get(placement.host);
          if (!host) {
            throw new Error(
              `StagedMixin.applyProps: '${path}' ${placement.name} ` +
                `'${placement.host}' — the host must be populated ` +
                `earlier in the list`
            );
          }
          if (!MixinApi.isPlacing(host)) {
            throw new Error(
              `StagedMixin.applyProps: ${placement.name} ` +
                `'${placement.host}' is not a Placing host`
            );
          }
          ContainmentApi.move(inst, host, placement.name);
        } else {
          // ⭐ Capacity is physical (size and carrying D7): an ENCLOSED place
          // refuses authored content that does not fit — loudly, naming the
          // thing, its size and the place, and the thing is not placed. An
          // open place lets a big thing spill over, so it never refuses.
          if (
            kind === 'props' &&
            into.isPlace() &&
            !singleton &&
            (into.getLinearExtent() ?? 0) > 0
          ) {
            const refusal = into.fitRefusal(inst);
            if (
              refusal !== null &&
              MixinApi.isAtmospheric(into) &&
              into.exposure().holdsAir()
            ) {
              const { DiagnosticApi } = await import('../../api/diagnostics');
              const d = refusal.facts.dims;
              await DiagnosticApi.record({
                path: host.getTemplatePath() ?? host.stuffId,
                severity: 'error',
                message:
                  `prop ${path} (${d ? `${d.width.toFixed(2)} × ${d.depth.toFixed(2)} × ${d.height.toFixed(2)} m` : 'unshaped'}) ` +
                  `does not fit ${host.getTemplatePath() ?? host.stuffId} ` +
                  `(${refusal.reason}); it is not placed. Size the row, or the place.`,
                channel: 'location-graph',
              });
              StuffApi.destruct(inst);
              continue;
            }
          }
          // ⭐ A body is staged with what it CARRIES (size and carrying W8;
          // owner, 2026-11-15): `move` routes it — a hand, a pocket, a hook,
          // a bag it carries. When the routing would only set it down (a
          // full pair of hands), or the body does not carry (a fish), the
          // author is told and the thing is not placed, as for a prop too big.
          const unplaced = MixinApi.isCarrying(into)
            ? (into.wouldSetDown(inst)?.reason ?? null)
            : into.isAgent()
              ? 'does-not-carry'
              : null;
          if (unplaced !== null) {
            const { DiagnosticApi } = await import('../../api/diagnostics');
            await DiagnosticApi.record({
              path: host.getTemplatePath() ?? host.stuffId,
              severity: 'error',
              message:
                `prop ${path} has no place on ${host.getTemplatePath() ?? host.stuffId} ` +
                `(${unplaced}); it is not placed. A body places what it carries — ` +
                `give it hands or something worn to carry it in, or fewer things.`,
              channel: 'location-graph',
            });
            StuffApi.destruct(inst);
            continue;
          }
          ContainmentApi.move(inst, into);
        }
      }
      // ⚠ Keyed by BOTH identity and path, so a placement key may name
      // either
      // — an `as` where the author gave one, the bare path where they
      // did not. Under `count`, the LAST clone is what a placement key finds.
      if (as !== undefined) placed.set(as, inst);
      placed.set(path, inst);
    }
  }

  /**
   * Find the Template at `path`, or `null` if none exists.
   *
   * Templates are unique by path (enforced by convention; the folder/leaf
   * invariant prevents duplicates from making sense). Returns the first
   * match if multiple somehow exist. Returns the right concrete subclass
   * (`ZoneTemplate` / `LeafTemplate`) based on the doc's `class` field.
   */
  static async findByPath(path: string): Promise<Template | null> {
    const docs = (await PersistApi.find(
      Template.collectionName,
      { path }
    )) as DomainDoc[];
    const doc = docs[0];
    if (!doc) return null;
    return await Template._materialize(doc);
  }

  /**
   * Find every Template whose path is in `paths`. Returns instances in
   * the order Mongo provides them (no input-order guarantee). Missing
   * paths are silently absent from the result — callers can compare
   * `result.length` to `paths.length`. Same materialization rule as
   * `findByPath` (each doc lands as its concrete subclass).
   *
   * Sits alongside `findByPath` / `findDescendants` because Template is
   * abstract — the inherited `Document.find` does `new this()` which
   * doesn't apply to abstract bases. Callers needing bulk-by-path
   * (contacts roster name lookup, etc.) reach here instead of touching
   * the persistence chokepoint.
   */
  static async findByPaths(
    paths: readonly string[],
  ): Promise<Template[]> {
    if (paths.length === 0) return [];
    const docs = (await PersistApi.find(
      Template.collectionName,
      { path: { $in: [...paths] } }
    )) as DomainDoc[];
    return Promise.all(docs.map((d) => Template._materialize(d)));
  }

  /**
   * Every Template whose backing `class` is `classPath` — how a
   * catalogue warms BY CLASS rather than by a path prefix, so a second
   * pack shipping (say) a Discipline row under its own root needs no
   * kernel edit (content-packs, the capability rung).
   */
  static async findByClass(classPath: string): Promise<Template[]> {
    const docs = (await PersistApi.find(
      Template.collectionName,
      { class: classPath }
    )) as DomainDoc[];
    const direct = await Promise.all(
      docs.map((d) => Template._materialize(d)),
    );
    return [...direct, ...(await Template.#inheritedMatches(
      (t) => t.class === classPath,
      new Set(direct.map((t) => t.path)),
    ))];
  }

  /**
   * ⚠⚠ **A child that inherits its class is invisible to a raw Mongo
   * query**, and the seven catalogues that warm by class would simply
   * not see it — a roster going quietly short, which this repo has now
   * shipped three times. So {@link findByClass} and
   * {@link findWhereDataHas} UNION their raw hits with every row that
   * names a parent, materialized (and therefore resolved) and kept when
   * the predicate holds of the EFFECTIVE row.
   *
   * One extra query, at boot-warm time, over the rows carrying
   * `extends` — which is a small set by construction and indexed.
   */
  static async #inheritedMatches(
    keep: (t: Template) => boolean,
    already: ReadonlySet<string>,
  ): Promise<Template[]> {
    const docs = (await PersistApi.find(Template.collectionName, {
      extends: { $type: 'string' },
    })) as DomainDoc[];
    const out: Template[] = [];
    for (const d of docs) {
      if (typeof d.path === 'string' && already.has(d.path)) continue;
      const tpl = await Template._materialize(d);
      if (keep(tpl)) out.push(tpl);
    }
    return out;
  }

  /**
   * All Templates whose path begins with `basePath + '/'` — i.e. strict
   * descendants (excludes `basePath` itself).
   */
  /**
   * Every template whose path contains `infix` as a whole run of
   * segments (`'/idea/material/'` → the platform's, the commons' and
   * every trade pack's material rows alike). The root-agnostic sibling
   * of {@link findDescendants}: a reference roster that lives under the
   * same branch in every pack is found by the branch, never by a list
   * of roots. `ignoreCase` matches the infix whatever its case (the CMS
   * search's content arm, cms D2).
   */
  static async findByPathInfix(
    infix: string,
    opts: { ignoreCase?: boolean } = {},
  ): Promise<Template[]> {
    const escaped = infix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const docs = (await PersistApi.find(
      Template.collectionName,
      { path: opts.ignoreCase === true ? { $regex: escaped, $options: 'i' } : { $regex: escaped } }
    )) as DomainDoc[];
    return Promise.all(docs.map((d) => Template._materialize(d)));
  }

  /**
   * Every template whose `data` block carries `field` — the spawn
   * sweep's candidate query (`censusKey`): a template-derived roster, so
   * a fresh boot can stand a producer's floor at target before any
   * instance of the row exists to copy.
   */
  static async findWhereDataHas(field: string): Promise<Template[]> {
    const docs = (await PersistApi.find(
      Template.collectionName,
      { [`data.${field}`]: { $exists: true } }
    )) as DomainDoc[];
    const direct = await Promise.all(
      docs.map((d) => Template._materialize(d)),
    );
    // Same union as `findByClass`, same reason (see `#inheritedMatches`):
    // the key may be stated only on the parent.
    return [...direct, ...(await Template.#inheritedMatches(
      (t) => field in t.data,
      new Set(direct.map((t) => t.path)),
    ))];
  }

  static async findDescendants(
    basePath: string,
    opts: { limit?: number } = {}
  ): Promise<Template[]> {
    const prefix = basePath.endsWith('/') ? basePath : basePath + '/';
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const docs = (await PersistApi.find(
      Template.collectionName,
      { path: { $regex: `^${escaped}` } },
      opts.limit !== undefined ? { limit: opts.limit } : undefined
    )) as DomainDoc[];
    return Promise.all(docs.map((d) => Template._materialize(d)));
  }

  /**
   * Load a Template by `_id` and return it as the right subclass
   * (`ZoneTemplate` / `LeafTemplate`).
   *
   * Distinct from the inherited `Document.findById<T>`: that method
   * is generic over the calling class and does `new this()`, which is
   * illegal on the abstract `Template` base. Concrete subclasses
   * (`ZoneTemplate.findById(id)` / `LeafTemplate.findById(id)`) still
   * work via the inherited generic — call them when you statically
   * know the shape. Use `Template.loadById` when you have only the id
   * and want subclass dispatch.
   */
  static async loadById(id: string): Promise<Template | null> {
    const doc = (await PersistApi.findById(
      Template.collectionName,
      id
    )) as DomainDoc | null;
    if (!doc) return null;
    return await Template._materialize(doc);
  }

  /**
   * Generate ancestor paths, nearest first: `/a/b/c` → `['/a/b', '/a']`.
   * Root `/` excluded. Pure path-string utility — does not query.
   */
  static ancestorPaths(path: string): string[] {
    const segments = path.split('/').filter((s) => s.length > 0);
    const ancestors: string[] = [];
    for (let i = segments.length - 1; i > 0; i--) {
      ancestors.push('/' + segments.slice(0, i).join('/'));
    }
    return ancestors;
  }
}

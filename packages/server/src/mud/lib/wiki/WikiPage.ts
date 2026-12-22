/**
 * WikiPage — one article's **current state**. The row IS the page.
 *
 * A `Document` (the `ParcelRecord` precedent), not a
 * `Stuff`: an article is persisted state that is read and dropped, with
 * no lifecycle, no containment and no place in the world. It is also
 * never named by a template's `class:`, so the lib/obj taxonomy leaves
 * it here in `lib/`.
 *
 * ⚠ **Behaviour does not live here.** `@CallSecurity` is inert on a
 * Document — one is constructed with `new` and never passes through
 * `ProxyApi.wrap`, and instance-method gating is enforced by that
 * proxy. So every mutation lives on the gated `WikiRegistry` singleton
 * and every render on `WikiRenderer`; this class holds fields, their
 * per-field invariants, and pure queries.
 *
 * ## Identity is the id; the slug is a label
 *
 * `_id` is what links and course citations resolve to. `slug` is
 * renameable, and a rename appends the old slug to {@link aliases}, so
 * the set of names a page answers to only ever grows. The college
 * slate's rule is that a course **cites and never restates**, which
 * makes a broken citation a broken lesson — so a name is released only
 * by deleting the page that holds it.
 *
 * ## One page model
 *
 * A subject-bound page and a free-standing one differ in exactly one
 * field, {@link subject} (criterion 4). There is no second kind, no
 * subclass, and no marker mixin: documentability is a property of a
 * template path, not something a game class opts into.
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';
import type { SpoilerLevel } from './render';

/**
 * What kind of thing a page documents. **Open by construction** — a
 * new kind adds a resolver, it does not reinterpret a string.
 *
 * Typed rather than a bare `domain` path because not everything is
 * Stuff. A Template describes Stuff; the things that are *not* Stuff
 * are other Documents and **compilation units** — YAML files,
 * TypeScript modules, and interfaces, which is what a mixin is. The
 * case this design started from (a player understanding a thing's
 * architecture as a consumer and as labour) is a MIXIN, which has no
 * `domain` row at all.
 */
export type SubjectKind = 'template' | 'mixin' | 'command' | 'composition';

/** Every subject kind, in the order a refusal names them (validation's list). */
export const SUBJECT_KINDS: readonly SubjectKind[] = ['template', 'mixin', 'command', 'composition'];

/**
 * A page's subject — a kind plus a reference. `null` for lore, a
 * guide, or any page that documents nothing in particular.
 *
 * Each kind answers a genuinely different question:
 *
 * | kind | the panel answers |
 * |---|---|
 * | `template` | *what is this thing made of* |
 * | `mixin` | *what does this capability provide, and **what has it*** |
 * | `command` | *what can I type, and what gates it* |
 * | `composition` | *what do these capabilities make together, and **what has all of them*** (cms D12) |
 *
 * A composition names its members as a list (`refs`); every other kind
 * names one thing (`ref`).
 */
export type WikiSubject =
  | { kind: 'template' | 'mixin' | 'command'; ref: string }
  | { kind: 'composition'; refs: string[] };

/**
 * Who may edit within a scope. Resolved by the shipped
 * `Zone.lookupField` inheritance walk on the namespace zone, with a
 * per-page value taking the **stricter** of the two — a page can be
 * tightened but never loosened below its namespace.
 *
 *  - `anyone` — any signed-in player. The open floor; community
 *    maintenance is the point, and the revision log plus fast
 *    rollback is the net rather than a submission queue.
 *  - `editors` — members of the namespace's owning group.
 *  - `moderators` — that group's `'owner'`-role members.
 */
export type Protection = 'anyone' | 'editors' | 'moderators';

/** The ladder, strictest last. Index order IS the comparison. */
export const PROTECTION_LADDER: readonly Protection[] = [
  'anyone',
  'editors',
  'moderators',
];

/** The wiki's root: a page's path is `/wiki/<namespace>/<slug>`. */
const WIKI_ROOT = '/wiki';

export class WikiPage extends Document {
  static collectionName = Collections.Wiki;
  static fieldMeta: FieldMeta = {
    slug: { persistent: true },
    namespace: { persistent: true },
    title: { persistent: true },
    body: { persistent: true },
    aliases: { persistent: true },
    tags: { persistent: true },
    related: { persistent: true },
    spoilerLevel: { persistent: true },
    subject: { persistent: true },
    protection: { persistent: true },
    rev: { persistent: true },
    createdBy: { persistent: true },
    updatedBy: { persistent: true },
    deletedAt: { persistent: true },
    deletedBy: { persistent: true },
  };

  /** The renameable name within {@link namespace}. Unique with aliases. */
  slug = '';

  /** The access + organisation axis. Anchors to a `WikiNamespaceZone`. */
  namespace = '';

  /** Display title. The slug is the NAME; this is what a reader sees. */
  title = '';

  /** The authored MML source. Never the rendered form — a render is
   *  per-reader and ephemeral; everything durable is over source. */
  body = '';

  /** Names this page also answers to. Grows on rename, never shrinks. */
  aliases: string[] = [];

  /** Cross-cutting, free-form, and carrying **no permission meaning**. */
  tags: string[] = [];

  /** Sibling pages, for navigation. Slugs, resolved at render. */
  related: string[] = [];

  /** The page-default reveal level. Inline tags MAX over it, never under. */
  spoilerLevel: SpoilerLevel = 0;

  /** What this page documents, or null. The ONLY field that differs
   *  between a subject-bound page and a free-standing one. */
  subject: WikiSubject | null = null;

  /** Per-page override. `null` inherits the namespace's. */
  protection: Protection | null = null;

  /**
   * Monotonically increasing edit counter — the **compare-and-swap
   * token**, and a data-model concern rather than a client one.
   *
   * An edit submits the `rev` it was based on and the server rejects a
   * mismatch. Without it, last-write-wins silently destroys work, and
   * revision history does not save you: it faithfully records that B
   * overwrote A, and A's edit is still gone. A history that documents
   * the loss is not a safety net.
   */
  rev = 0;

  /**
   * Durable identity of the creator / last editor (context-derived).
   *
   * `createdAt` / `updatedAt` are NOT declared here — `Document` owns
   * them (as `Date`s, stamped on save), so re-declaring would shadow
   * the base's stamping with a field nothing maintains.
   */
  createdBy = '';
  updatedBy = '';

  /**
   * Soft deletion. The page stops resolving for readers, stays visible
   * to moderators, and undelete is clearing a field.
   *
   * A wiki whose delete is destructive has a revision log that lies:
   * the log exists so no edit is unrecoverable, and hard-deleting the
   * page around it is the one edit that is. The genuine exception is
   * `purge` — moderator-only, irreversible, still recorded as an event
   * even though its subject is gone.
   */
  deletedAt: number | null = null;
  deletedBy: string | null = null;

  getSlug(): string {
    return this.slug;
  }

  getNamespace(): string {
    return this.namespace;
  }

  getTitle(): string {
    return this.title || this.slug;
  }

  getBody(): string {
    return this.body;
  }

  getAliases(): readonly string[] {
    return this.aliases;
  }

  getTags(): readonly string[] {
    return this.tags;
  }

  getRelated(): readonly string[] {
    return this.related;
  }

  getSpoilerLevel(): SpoilerLevel {
    return this.spoilerLevel;
  }

  getSubject(): WikiSubject | null {
    return this.subject;
  }

  getProtection(): Protection | null {
    return this.protection;
  }

  getRev(): number {
    return this.rev;
  }

  getCreatedAt(): Date {
    return this.createdAt;
  }

  getUpdatedAt(): Date {
    return this.updatedAt;
  }

  getCreatedBy(): string {
    return this.createdBy;
  }

  getUpdatedBy(): string {
    return this.updatedBy;
  }

  getDeletedAt(): number | null {
    return this.deletedAt;
  }

  getDeletedBy(): string | null {
    return this.deletedBy;
  }

  /**
   * ⭐ The markup this page's SUBJECT appends to its body (cms D12) — so the
   * tail goes through the one render pipeline and the one reveal gate:
   *
   * - `mixin`: the reference block, the composers panel, then the
   *   **Full reference ↗** link when the reference names a site;
   * - `composition`: each member's reference block, one table cell each,
   *   then the panel of what composes all of them;
   * - any other kind, or none: nothing.
   *
   * Pure — `referenceUrl` is the caller's read (null: no link, no
   * placeholder).
   */
  subjectTail(referenceUrl: string | null = null): string {
    const subject = this.subject;
    if (subject === null) return '';
    if (subject.kind === 'mixin') {
      const name = mixinName(subject.ref);
      const lines = [
        `<help id="mixin.${conceptOf(name)}"/>`,
        `<composition kind="mixin" of="${name}"/>`,
      ];
      if (referenceUrl) lines.push(`<link href="${escapeAttr(referenceUrl)}">Full reference ↗</link>`);
      return `\n\n${lines.join('\n\n')}\n`;
    }
    if (subject.kind === 'composition') {
      const names = subject.refs.map((r) => mixinName(r));
      const cells = names.map((n) => ` <help id="mixin.${conceptOf(n)}"/> |`).join('');
      return `\n\n|${cells}\n\n<composition kind="mixin" of="${names.join(',')}"/>\n`;
    }
    return '';
  }

  /** Whether this is a mixin's stub — a page nobody has written, never stored (cms D13). */
  isStub(): boolean {
    return !this._id && this.rev === 0;
  }

  /** Whether this page is soft-deleted. */
  isDeleted(): boolean {
    return this.deletedAt !== null;
  }

  /** Every name this page answers to — its slug plus its aliases. */
  getNames(): readonly string[] {
    return [this.slug, ...this.aliases];
  }

  /** The `namespace:slug` handle, and the zone path's leaf pair. */
  getHandle(): string {
    return `${this.namespace}:${this.slug}`;
  }

  /** The page's path — where it answers besides its handle (paths D14). */
  getPath(): string {
    return `${this.getZonePath()}/${this.slug}`;
  }

  /** The namespace zone this page's access resolves against. */
  getZonePath(): string {
    return WikiPage.zonePathFor(this.namespace);
  }

  /**
   * Normalise a name for the uniqueness index. Slugs and aliases share
   * ONE name space within a namespace (a name resolves to at most one
   * page), so the comparison has to be the same in both directions:
   * case-folded, whitespace collapsed to hyphens.
   */
  /**
   * Every page in one namespace — the keyed read behind `wiki list`.
   *
   * ⭐ It goes to the `{namespace, slug}` index the collection already
   * has, rather than reading the whole corpus and filtering at the call
   * site. The corpus grows with what people write, which is exactly the
   * kind of growth a listing must not be priced at.
   */
  static async findByNamespace(namespace: string): Promise<WikiPage[]> {
    return WikiPage.find<WikiPage>({
      namespace: WikiPage.normalizeName(namespace),
    } as Record<string, unknown>);
  }

  static normalizeName(raw: string): string {
    return raw
      .trim()
      .toLowerCase()
      .replace(/[\s_]+/g, '-')
      .replace(/[^a-z0-9:.-]/g, '')
      .replace(/-{2,}/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  /**
   * Split a `namespace:name` reference. A bare name gets the default
   * namespace, so `[[Oak]]` works without authors typing `main:oak`.
   */
  static parseRef(
    raw: string,
    defaultNamespace: string,
  ): { namespace: string; name: string } {
    const trimmed = raw.trim();
    // ⭐ A page answers at its PATH too (paths D14): `/wiki/<ns>/<slug>`
    // is the same page as `<ns>:<slug>`. A path that stops at the
    // namespace names no page.
    if (trimmed.startsWith(`${WIKI_ROOT}/`)) {
      const rest = trimmed.slice(WIKI_ROOT.length + 1);
      const slash = rest.indexOf('/');
      return slash === -1
        ? { namespace: WikiPage.normalizeName(rest), name: '' }
        : {
            namespace: WikiPage.normalizeName(rest.slice(0, slash)),
            name: WikiPage.normalizeName(rest.slice(slash + 1)),
          };
    }
    const colon = trimmed.indexOf(':');
    if (colon <= 0) {
      return {
        namespace: defaultNamespace,
        name: WikiPage.normalizeName(trimmed),
      };
    }
    return {
      namespace: WikiPage.normalizeName(trimmed.slice(0, colon)),
      name: WikiPage.normalizeName(trimmed.slice(colon + 1)),
    };
  }

  /** The `FolderZone` template path a namespace's access anchors to. */
  static zonePathFor(namespace: string): string {
    return `${WIKI_ROOT}/${namespace}`;
  }

  /**
   * Every `[[Page]]` reference in a body, normalised, deduplicated.
   *
   * The input to all four maintenance reports — backlinks, wanted
   * pages, orphans — which are the reports that keep a wiki from
   * rotting. **Wanted pages in particular are the best authoring
   * to-do list a wiki has**: a redlink is a reader who noticed a gap,
   * and ranking them by how many pages want them is the community
   * telling you what to write next.
   *
   * Code is excluded for the same reason the render stage skips it: an
   * author writing *about* wiki syntax would otherwise create phantom
   * demand for a page called `Page`. **All four code forms** — MML
   * `<code>`/`<pre>`, markdown fences and markdown backtick spans —
   * because the stored body is the author's markdown, so the guide
   * page's own `` `[[Oak]]` `` example is the first thing this meets.
   */
  static linkRefs(body: string, defaultNamespace: string): string[] {
    const withoutCode = body
      .replace(/<(code|pre)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
      .replace(/^[ \t]*(```|~~~)[\s\S]*?^[ \t]*\1[ \t]*$/gm, '')
      // A backtick span closes on a run of the SAME length, which is
      // how a span whose content is itself backticked gets written.
      .replace(/(`+)[\s\S]*?\1/g, '');
    const refs = new Set<string>();
    const RE = /\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g;
    let m: RegExpExecArray | null;
    while ((m = RE.exec(withoutCode)) !== null) {
      const { namespace, name } = WikiPage.parseRef(m[1]!, defaultNamespace);
      if (name) refs.add(`${namespace}:${name}`);
    }
    return [...refs];
  }

  /** The stricter of two protections — a page may tighten, never loosen. */
  static strictest(a: Protection, b: Protection): Protection {
    return PROTECTION_LADDER.indexOf(a) >= PROTECTION_LADDER.indexOf(b) ? a : b;
  }

  /** Whether `s` names a protection level. */
  static isProtection(s: string): s is Protection {
    return (PROTECTION_LADDER as readonly string[]).includes(s);
  }
}

/** A value safe inside a double-quoted markup attribute. */
function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** `Container` or `ContainerMixin` → the registry's `ContainerMixin`. */
function mixinName(ref: string): string {
  const t = ref.trim();
  return t.endsWith('Mixin') ? t : `${t}Mixin`;
}

/** `ContainerMixin` → the capability's name, `Container`. */
function conceptOf(name: string): string {
  return name.endsWith('Mixin') ? name.slice(0, -'Mixin'.length) : name;
}

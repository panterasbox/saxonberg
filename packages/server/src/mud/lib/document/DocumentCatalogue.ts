/**
 * DocumentCatalogue — the singleton that SERVES one family of authored
 * documents (a joint, a dirt kind, a placement, a topic…): the one place a
 * reader looks a document of that family up, reached through the family's
 * domain Api (`CraftingApi.joints()`, `ContainmentApi.placements()`, …).
 *
 * ⭐ Substrate only — every family's catalogue extends this at
 * `/platform/idea/<Family>Catalogue` and names its `kind` and its `parse`.
 * Nothing instances this class.
 *
 * ⭐⭐ **A document is named by its path** and loaded **on reach**, never
 * at boot (documents D7): {@link ensure} is the async load a setter returns
 * and an act awaits; {@link need} is the sync read that MUST find the
 * document resident — a miss is an engine defect and throws
 * `DocumentNotResidentError`, never "no such thing".
 *
 * The memory of what has been read is per KIND and lives as long as the
 * process — a hard-private static slot, so a catalogue stood up again (a
 * test's `clearAll`, an HMR swap) reads the same memory. It is a slot
 * behind these methods, not a surface: every read goes through an
 * instance, every instance through its Api.
 */

import { Idea } from '../stuff/Idea';
import { DocumentNotResidentError, type VetoResult } from '../errors';
import type { EvictionContext } from '../stuff/Stuff';
import type { StoredDocument } from './StoredDocument';
import { GrammarApi, type NameAnswer } from '../../api/grammar';

/**
 * ⭐ What serves a document kind — the service a kind's `catalogued.by`
 * names. It can **forget** edited and deleted paths (every path when
 * omitted) — the go-live of an installer sync or a CMS save, awaited when it
 * re-warms — and may **parse** a document, which is how the kind's meaning
 * is checked at install and at every save (shape is the declaration's
 * `fields:`).
 */
export interface ServesDocuments {
  forget(paths?: readonly string[]): void | Promise<void>;
  parse?(data: Record<string, unknown>, path: string): unknown;
  /**
   * ⭐ Check what a document points AT, where the kind cannot be read without
   * it: asked after `parse`, at install and at every save. `find` answers the
   * document at a path as whoever saves may read it, or null — at install, of
   * those being installed with it first. Throws naming what is not there. As
   * with `parse`, it may be asked of the class with nothing standing.
   */
  checkPointers?(data: Record<string, unknown>, path: string, find: FindsDocuments): Promise<void>;
}

/** A document as another points at it. */
export interface PointedAt {
  kind: string;
  data: Record<string, unknown>;
}

/** The document at a path, or null when there is none to be read. */
export type FindsDocuments = (path: string) => Promise<PointedAt | null>;

/** The document at a path among those being installed together, or null. */
export type ShippedBeside = (path: string) => PointedAt | null;

/** Where anybody may write their own. */
const PERSONAL_ROOTS: readonly string[] = ['/home/', '/studio/'];

/** One kind's memory: what has been read, and what is being read. */
interface KindMemory {
  known: Map<string, unknown>;
  loading: Map<string, Promise<unknown>>;
}

export abstract class DocumentCatalogue<T> extends Idea implements ServesDocuments {
  // `#` (CLAUDE.md special case 3): the memory is the class's own; nothing
  // outside these methods may reach it, and it must outlive any instance.
  static #memory = new Map<string, KindMemory>();

  /** The document kind this catalogue serves (`joint`, `dirt`, …). */
  protected abstract readonly kind: string;

  /**
   * Read one document's data into its value — and refuse a malformed one.
   * The installer validates every shipped row through this, so a document
   * that would fail here never reaches the store.
   */
  public abstract parse(data: Record<string, unknown>, path: string): T;

  /**
   * What a read loads WITH the document (a dirt's smell, say) — awaited by
   * {@link ensure} before the document counts as read. Nothing by default.
   */
  protected afterRead(_value: T): Promise<void> | void {
    void _value;
  }

  /** The document kind this catalogue serves. */
  public getKind(): string {
    return this.kind;
  }

  private memory(): KindMemory {
    let m = DocumentCatalogue.#memory.get(this.kind);
    if (!m) {
      m = { known: new Map(), loading: new Map() };
      DocumentCatalogue.#memory.set(this.kind, m);
    }
    return m;
  }

  /** Read and keep the document at `path` (at once when already read). */
  public async ensure(path: string): Promise<T> {
    const m = this.memory();
    if (m.known.has(path)) return m.known.get(path) as T;
    const inFlight = m.loading.get(path);
    if (inFlight) return inFlight as Promise<T>;
    const load = (async () => {
      const doc = await (await import('../../api/document')).DocumentApi.read(path);
      if (!doc || doc.getKind() !== this.kind) {
        throw new Error(`${this.kind} '${path}' has no ${this.kind} document`);
      }
      const value = this.parse(doc.getData(), path);
      await this.afterRead(value);
      return this.remember(path, value);
    })().finally(() => m.loading.delete(path));
    m.loading.set(path, load);
    return load;
  }

  /** The resident document at `path` — throws if nothing loaded it (D7). */
  public need(path: string): T {
    const m = this.memory();
    if (!m.known.has(path)) throw new DocumentNotResidentError(this.kind, path);
    return m.known.get(path) as T;
  }

  /** The resident document at `path`, or `null` — a read that may honestly miss. */
  public peek(path: string): T | null {
    const m = this.memory();
    return m.known.has(path) ? (m.known.get(path) as T) : null;
  }

  /** Whether the document at `path` is resident. */
  public has(path: string): boolean {
    return this.memory().known.has(path);
  }

  /** Keep a value read elsewhere (the installer's validation, a fixture). */
  public remember(path: string, value: T): T {
    this.memory().known.set(path, value);
    return value;
  }

  /** Every resident document of this kind. */
  public resident(): T[] {
    return [...this.memory().known.values()] as T[];
  }

  /** Every document of this kind in the store, read and kept. */
  public async all(): Promise<T[]> {
    const docs = await (await import('../../api/document')).DocumentApi.listOfKind(this.kind);
    return docs.map((doc) => this.keep(doc));
  }

  /** Every document of this kind under `prefix`, read and kept. */
  public async under(prefix: string): Promise<T[]> {
    const docs = await (await import('../../api/document')).DocumentApi.list(prefix);
    return docs.filter((d) => d.getKind() === this.kind).map((doc) => this.keep(doc));
  }

  /**
   * The documents a typed `word` names — a resident one first, else the
   * store's card (`keys.word`). For a kind whose word is unique at install;
   * any other kind names by {@link pathNamed}.
   */
  public async byWord(word: string): Promise<Array<{ path: string; value: T }>> {
    for (const [path, value] of this.memory().known) {
      if (path.slice(path.lastIndexOf('/') + 1) === word) return [{ path, value: value as T }];
    }
    const docs = await (await import('../../api/document')).DocumentApi.findByKey(this.kind, 'word', { eq: word.toLowerCase() }); // the card is lowercased (#354)
    return docs.map((doc) => ({ path: doc.getPath(), value: this.keep(doc) }));
  }

  /**
   * ⭐⭐ The document a typed name names by its PATH (paths W4, S7) — the
   * shortest-suffix rule bodies and subjects already follow: the whole path
   * (`/platform/apps/clock`), or a trailing part of it (`clock`,
   * `ice/apps/clock`), among this kind's documents, by
   * `GrammarApi.pathAmong`. One · a tie (the paths, in path order) · none.
   * The candidates are the resident ones and, with a store, those whose
   * `word` card is the typed leaf. A word means one document only
   * while one pack ships it; a second makes it a tie the caller names. Never
   * prompts and never refuses — the caller's.
   */
  public async pathNamed(typed: string): Promise<NameAnswer<{ path: string; value: T }>> {
    const want = String(typed ?? '').trim().replace(/(.)\/+$/, '$1');
    if (want === '' || want === '/') return { kind: 'none', offered: [] };
    const { DocumentApi } = await import('../../api/document');
    const { PersistApi } = await import('../../api/persist');
    const m = this.memory();
    const found = new Map<string, T>();
    if (want.startsWith('/')) {
      if (m.known.has(want)) found.set(want, m.known.get(want) as T);
      else if (PersistApi.isConnected()) {
        const doc = await DocumentApi.read(want);
        if (doc && doc.getKind() === this.kind) found.set(want, this.keep(doc));
      }
    } else {
      // Every resident one is a candidate — `pathAmong` is the matcher.
      for (const [path, value] of m.known) found.set(path, value as T);
      const leaf = want.slice(want.lastIndexOf('/') + 1).toLowerCase();
      if (PersistApi.isConnected()) {
        for (const doc of await DocumentApi.findByKey(this.kind, 'word', { eq: leaf })) {
          if (!found.has(doc.getPath())) found.set(doc.getPath(), this.keep(doc));
        }
      }
    }
    const paths = [...found.keys()].sort();
    const named = GrammarApi.pathAmong(want, paths);
    if (named.kind === 'none') return { kind: 'none', offered: [] };
    if (named.kind === 'one') return { kind: 'one', one: { path: named.one, value: found.get(named.one)! } };
    return {
      kind: 'tie',
      tie: named.tie.map((path) => ({ path, value: found.get(path)! })),
      titles: [...named.tie],
    };
  }

  /**
   * ⭐⭐ The documents a player's words name (naming overhaul D-C5 rule 3):
   * the kind is `keyworded`, and every document answers to the words its
   * kind derives (`DocumentKind.keywordsOf` — the leaf, its keywords
   * field, its title), ranked by THE rule (`GrammarApi.nameAmong` — article,
   * ordinal, plural, word start, a tie in path order). `among` narrows to
   * these paths (the formations a party may adopt). Never prompts — the
   * controller's `named` does.
   */
  public async named(text: string, among?: readonly string[]): Promise<NameAnswer<{ path: string; value: T }>> {
    const { DocumentApi } = await import('../../api/document');
    const kind = DocumentApi.kinds().byName(this.kind);
    const docs = (await DocumentApi.listOfKind(this.kind))
      .filter((d) => among === undefined || among.includes(d.getPath()))
      .sort((a, b) => a.getPath().localeCompare(b.getPath()));
    return GrammarApi.nameAmong(
      text,
      docs.map((doc) => {
        const path = doc.getPath();
        const data = doc.getData();
        const leaf = path.slice(path.lastIndexOf('/') + 1);
        const words = kind?.keywordsOf(path, data) ?? [];
        return {
          value: { path, value: this.keep(doc) },
          // A kind not (yet) declared keyworded still answers to its leaf.
          keywords: words.length > 0 ? words : [leaf.toLowerCase()],
          title: kind?.titleOf(path, data) ?? path.slice(path.lastIndexOf('/') + 1),
        };
      }),
    );
  }

  /**
   * Whether `path` is in a home or a studio, where anybody may write their
   * own: a document there speaks for its writer, never for the community.
   */
  protected isPersonal(path: string): boolean {
    return PERSONAL_ROOTS.some((root) => path.startsWith(root));
  }

  /** Forget `paths` (every path when omitted) — the go-live of an edit. */
  public forget(paths?: readonly string[]): void {
    const m = this.memory();
    if (paths === undefined) m.known.clear();
    else for (const p of paths) m.known.delete(p);
  }

  /** Parse and keep a document read from the store (at once when already read). */
  protected keep(doc: StoredDocument): T {
    const path = doc.getPath();
    const m = this.memory();
    return m.known.has(path) ? (m.known.get(path) as T) : this.remember(path, this.parse(doc.getData(), path));
  }

  /** Residency veto — a catalogue is never culled. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'a document catalogue; never culled' };
  }

  /** Singleton refusal. */
  public canDestruct(): VetoResult {
    return { ok: false, reason: `the ${this.kind} catalogue is a system singleton` };
  }
}

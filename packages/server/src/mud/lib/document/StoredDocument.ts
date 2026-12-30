/**
 * StoredDocument — one record in the **path-addressed document store**:
 * the generic, owner-claimed tree of arbitrary JSON the runtime hands a
 * user to fill.
 *
 * This is the third path-addressed tree (the slate's source / template /
 * **document** triad). Unlike a `Template` (a reusable clone-source that
 * hydrates a Stuff) or git-deployed source (platform code), a stored
 * document is **per-owner runtime state** — created and edited live, owned
 * by whoever claims its `/home/<self>/` (or other granted) branch:
 *
 *   /home/<player>/scripts/<name>     a player's saved script (msh)
 *   /home/<player>/dorm/<room>        (future) dorm customization data
 *   /world/<world>/msh/<name>        managed world content (a pack's msh/)
 *
 * The record carries a **`kind`** discriminator — what kind of object
 * lives here (`'msh'`, `'emote'`, `'recipe'`, … — free text, each declared
 * by a `kind` document at `<root>/kinds/<kind>`) — and an arbitrary JSON
 * **`data`** payload. The store itself is kind-agnostic (it never inspects
 * `data`); each kind's consumer owns the meaning + any go-live behavior.
 * Scripts are `kind: 'msh'` with `data: { source }` (re-parsed on
 * resolution; never compiled — why scripts reach the runtime-writable tree
 * first). Path-addressing reuses the whole ownership stack
 * (`Zone.ownerGroup`/`AccessApi`, `provenance` keyed on `path`).
 *
 * It `extends Document` only for persistence — distinct from the
 * persistence base class it shares a word with: a `Document` is *how* a
 * row is saved; a `StoredDocument` is the *owned-JSON-in-the-tree* concept.
 */

import { Document } from "../persistence/Document";
import type { FieldMeta } from "../mixin";
import { SerialQueue } from '../SerialQueue';
import { Collections } from '../persistence/Collections';
import { ContentVersion } from '../persistence/ContentVersion';
import type { DocumentKeyValue } from './DocumentKind';

/**
 * A query over one key of a kind's catalogue card (`DocumentApi.findByKey`).
 * `eq` is equality; `min`/`max` an inclusive range; `order` sorts by the key
 * (the index serves it); `prefix` narrows to a path subtree; `limit` caps.
 */
export interface DocumentKeyQuery {
  eq?: DocumentKeyValue;
  min?: string | number;
  max?: string | number;
  /** Strictly below this value (`$lt`) — a cursor that must not repeat its own row. */
  below?: string | number;
  prefix?: string;
  order?: 'asc' | 'desc';
  limit?: number;
}


export class StoredDocument extends Document {
  static collectionName = Collections.Documents;
  static fieldMeta: FieldMeta = {
    path: { persistent: true },
    owner: { persistent: true },
    kind: { persistent: true },
    data: { persistent: true },
    keys: { persistent: true },
  };

  /** Canonical path key (owner/scope encoded; e.g. `/home/iris/scripts/wave`). */
  path: string = "";

  /** The owner's durable `templatePath` (who the branch belongs to). */
  owner: string = "";

  /** What kind of object lives here (`'msh'`, `'emote'`, …) — opaque to the store. */
  kind: string = "";

  /** The arbitrary JSON payload (a script's `{ source }`, dorm fields, …). */
  data: Record<string, unknown> = {};

  /**
   * ⭐ The **catalogue card** — the keys this document can be found by
   * besides its path, DERIVED from `data` by its kind's declaration
   * (`DocumentKind.cardOf`) on every write — by the store's one write
   * funnel and the installer — and never authored.
   * Empty for most documents. Served by one wildcard index
   * (`{kind, 'keys.$**'}`); read with `DocumentApi.findByKey`.
   */
  keys: Record<string, DocumentKeyValue> = {};

  /**
   * ⭐⭐ **The turns a keeper takes** (`DocumentApi.keptTurns`): one change at a
   * time under the path its records lie under — a home, a board, a court, a
   * body — where one change is a read and a write, or more than one record.
   * Always OUTSIDE {@link writes}: a keeper's turn files, a filing never waits
   * on a keeper. Both lines stand on the record's class, as `Document.turns`
   * does, so no reload of a logic starts a second one beside them.
   */
  static readonly keeperTurns = new SerialQueue();

  /**
   * ⭐⭐ **The writes at a path**, one at a time, whichever transport writes:
   * the plain save's compare and write (cms D6), a kept record's filing or
   * deletion, a roll, a stamp, an enactment. A numbered kept record takes its
   * FOLDER's turn (paths D3, S4): the next number is read from the store
   * inside it and the record written before it ends, so two filings never
   * share one, and a folder the nightly reset emptied numbers from 1 again.
   * ⚠ Always the inner line, and never entered from inside a section of the
   * same path.
   */
  static readonly writes = new SerialQueue();

  getPath(): string {
    return this.path;
  }

  getOwner(): string {
    return this.owner;
  }

  getKind(): string {
    return this.kind;
  }

  getData(): Record<string, unknown> {
    return this.data;
  }

  /**
   * ⭐ This document's version (cms D6) — the fingerprint of its
   * `{ kind, data }`, what a writer who read it names, and what the
   * document store's write funnel compares inside the path's section.
   */
  getVersion(): ContentVersion {
    return new ContentVersion({ value: { kind: this.kind, data: this.data } });
  }

  getKeys(): Record<string, DocumentKeyValue> {
    return this.keys;
  }

  /** The one document stored at `path`, or null. */
  static async findByPath(path: string): Promise<StoredDocument | null> {
    const docs = await StoredDocument.find<StoredDocument>({ path });
    return docs[0] ?? null;
  }


  /** Every document of `kind` — the warm-window rebuild's input. */
  static async findByKind(kind: string): Promise<StoredDocument[]> {
    return StoredDocument.find<StoredDocument>({ kind });
  }
}

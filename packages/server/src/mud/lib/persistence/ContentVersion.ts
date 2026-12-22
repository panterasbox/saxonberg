/**
 * ContentVersion — **a stored thing's fingerprint** (cms D6; mcp D8).
 *
 * The first twelve hex digits of a sha256 over what is stored: a content
 * row as its author wrote it (`Template.ownRow`), a document's
 * `{ kind, data }`, a code file's bytes. Objects are serialized with their
 * keys sorted, so a version does not move when nothing but the stored key
 * order did (Mongo and a pack file may order a row's keys differently).
 * Nothing is counted or stored: every writer of the thing moves its
 * version without knowing versions exist.
 *
 * Nothing stored is {@link ContentVersion.ABSENT} (`new`) — the version a
 * writer names to create.
 *
 * ⭐ A version is compared where it is written: each store's write funnel
 * (`TemplateLogic`, `DocumentLogic`, `SourceTreeLogic`) reads the current
 * one inside its per-path write section and refuses a writer who named
 * another ({@link ContentVersion.staleFor}) — so no door can lose a race
 * silently, whichever door the other writer used.
 */

import { CMS_ABSENT_VERSION } from '@saxonberg/types';
import { PersistApi } from '../../api/persist';
import { Refusal } from '../errors';

/** What a version is taken over: a value (canonical JSON), raw bytes, or nothing stored. */
export type VersionPreimage = { value: unknown; bytes?: never } | { bytes: string; value?: never } | null;

/** How many hex digits of the sha256 a version keeps (mcp D8). */
const VERSION_DIGITS = 12;

export class ContentVersion {
  /** The version of nothing stored — what a writer names to create. */
  public static readonly ABSENT: string = CMS_ABSENT_VERSION;

  private readonly id: string;

  /** The version of what is stored: a value, bytes, or `null` for nothing. */
  constructor(stored: VersionPreimage) {
    if (stored === null) {
      this.id = ContentVersion.ABSENT;
    } else if (stored.bytes !== undefined) {
      this.id = PersistApi.fingerprint(stored.bytes, VERSION_DIGITS);
    } else {
      this.id = PersistApi.fingerprint(ContentVersion.#canonical(stored.value), VERSION_DIGITS);
    }
  }

  /** The version as it is told and named (`3f9a…`, or `new`). */
  public toString(): string {
    return this.id;
  }

  /**
   * ⭐ The refusal a writer who named `expected` meets when this is not
   * that version — `stale-version`, carrying the version now stored — or
   * null when it is, or when the writer named none (a blind writer waits
   * its turn and lands: cms D7).
   *
   * @nothing the writer read this version, or named none: the write lands.
   */
  public staleFor(expected: string | undefined): Refusal | null {
    if (expected === undefined || expected === this.id) return null;
    return new Refusal('stale-version', { version: this.id }, {
      message: `Not saved: changed since you read it (now version ${this.id}). Read it again.`,
    });
  }

  /** JSON with every object's keys sorted; `undefined` drops, as in `JSON.stringify`. */
  static #canonical(value: unknown): string {
    const norm = (v: unknown): unknown => {
      if (v === null || typeof v !== 'object') return v;
      if (Array.isArray(v)) return v.map(norm);
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as Record<string, unknown>).sort()) {
        out[k] = norm((v as Record<string, unknown>)[k]);
      }
      return out;
    };
    return JSON.stringify(norm(value));
  }
}

/**
 * AccessRecord — **who a lock admits by name**: the record rung of a lock
 * (locks-requirements § Keycards and the aether lock).
 *
 * A key is a bearer token: whoever carries it is let in. A record is the
 * other secret a lock can keep — a list of the seats and bodies it opens
 * for, read at the door. *The constables' room opens for the
 * Constabulary's seats; the members' room for the guild's members.*
 *
 * ⭐⭐ **Access follows the seat live.** Nothing is issued and nothing is
 * revoked: {@link names} reads the mover's own `Employment` records at the
 * moment they stand at the door, so taking the seat opens it and leaving
 * the seat (quit, fired, vacated) closes it in the same tick.
 *
 * ⚠ **Synchronous by construction.** A lock answers inside a traversal
 * gate, so the record can only name what a person carries synchronously —
 * an `Employment` (a seat or a membership; every `Character`, player or
 * NPC, composes `EmployedMixin`). A Compact office and an ex officio chair
 * are asynchronous reads and are NOT nameable here; the attach point for
 * them is a new entry shape on this list (locks-requirements, the
 * conditions build), not a second class.
 *
 * Not a `Stuff` — a value object built from a lockable row's
 * `accessRecord:` field by `LockableMixin.setAccessRecord`, and handed to
 * the `Lock` it carries. The constructor validates the authored shape and
 * throws on anything it does not understand (a typo'd key would otherwise
 * be a door that opens for nobody, silently).
 */

import { MixinApi } from "../../api/mixin";
import type { Stuff } from "../stuff/Stuff";

/** One entry: an organization's members, or the holders of one of its seats. */
export interface AccessRecordEntry {
  /** Template path of the organization (a business, a body, a guild). */
  organization: string;
  /** A position key at that organization; absent → anyone it employs. */
  position?: string;
}

/** The authored / stored shape of an {@link AccessRecord}. */
export interface AccessRecordData {
  /** The plate's words, appended to the locked refusal (`CONSTABLES ONLY.`). */
  notice?: string;
  /** Who the lock admits. */
  admits: AccessRecordEntry[];
}

const RECORD_KEYS: readonly string[] = ["notice", "admits"];
const ENTRY_KEYS: readonly string[] = ["organization", "position"];

export class AccessRecord {
  /** The plate's words, or `''` when the row authors none. */
  readonly notice: string;
  /** Who the lock admits. */
  readonly admits: readonly AccessRecordEntry[];

  /**
   * Build a record from a row's `accessRecord:` value. Throws `TypeError`
   * on an unknown key, an entry with no `organization`, or a value of the
   * wrong type — a malformed record must crash at hydrate, not open for
   * nobody.
   */
  constructor(raw: unknown) {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      throw new TypeError(
        `accessRecord must be a map { notice?, admits }, got ${JSON.stringify(raw)}`,
      );
    }
    const rec = raw as Record<string, unknown>;
    for (const k of Object.keys(rec)) {
      if (!RECORD_KEYS.includes(k)) {
        throw new TypeError(`accessRecord: unknown key '${k}' (known: notice, admits)`);
      }
    }
    if (rec["notice"] !== undefined && typeof rec["notice"] !== "string") {
      throw new TypeError("accessRecord.notice must be a string");
    }
    const admits = rec["admits"];
    if (!Array.isArray(admits) || admits.length === 0) {
      throw new TypeError("accessRecord.admits must be a non-empty list");
    }
    this.notice = (rec["notice"] as string | undefined) ?? "";
    this.admits = admits.map((entry, i) => {
      if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
        throw new TypeError(`accessRecord.admits[${i}] must be a map { organization, position? }`);
      }
      const e = entry as Record<string, unknown>;
      for (const k of Object.keys(e)) {
        if (!ENTRY_KEYS.includes(k)) {
          throw new TypeError(
            `accessRecord.admits[${i}]: unknown key '${k}' (known: organization, position)`,
          );
        }
      }
      const organization = e["organization"];
      if (typeof organization !== "string" || !organization.startsWith("/")) {
        throw new TypeError(
          `accessRecord.admits[${i}].organization must be an absolute template path`,
        );
      }
      const position = e["position"];
      if (position !== undefined && (typeof position !== "string" || position === "")) {
        throw new TypeError(`accessRecord.admits[${i}].position must be a position key`);
      }
      return position === undefined ? { organization } : { organization, position };
    });
  }

  /**
   * Whether this record names `mover`: they hold a still-active
   * `Employment` at one of the entries' organizations — and the named
   * position, when an entry names one. Synchronous; a mover that is not
   * `Employed` (a thing, an animal) is named by nothing.
   */
  names(mover: Stuff): boolean {
    if (!MixinApi.isEmployed(mover)) return false;
    // ⭐ The still-active records only (not quit · fired · vacated) — the
    // employment's own read, so the record never re-lists what an exit is.
    const held = mover.getActiveEmployments();
    return this.admits.some((entry) =>
      held.some(
        (e) =>
          e.organizationPath === entry.organization &&
          (entry.position === undefined || e.positionKey === entry.position),
      ),
    );
  }

  /** The record as authored data (the row's shape). */
  toData(): AccessRecordData {
    const admits = this.admits.map((e) => ({ ...e }));
    return this.notice ? { notice: this.notice, admits } : { admits };
  }
}

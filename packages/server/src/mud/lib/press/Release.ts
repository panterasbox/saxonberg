/**
 * Release — one item a publisher has put out.
 *
 * **Not a Document and not a collection row.** A release is a
 * {@link StoredDocument} (`kind: 'release'`) at `<feedPath>/<id>` in the
 * path-addressed tree, and this is the value object over its `data`
 * payload — plain data plus `fromDocument` / `serialize`, the `Money` /
 * `Position` precedent.
 *
 * ## Why the tree and not a collection
 *
 * The sort rule (legal-code-slate): *collections cut across jurisdictions
 * and are queried by system; the tree is place / owner / division of
 * labor — **would you query it across all jurisdictions?*** Press releases
 * fail that cleanly. **You read a publisher's feed.** Nobody queries
 * releases globally — even the front page reads a short enumerated list of
 * publishers, each by prefix. They are owner-scoped content with a place:
 * a municipality's press releases are the municipality's.
 *
 * The retired `bulletins` collection predated the rule and was kept by
 * inertia; a `Bulletin` class standing over a store that no longer existed
 * would have been exactly the half-migration that misleads the next
 * reader, which is why the name went with it.
 *
 * Stored shape (`StoredDocument.data`):
 *   - `releaseId` — the canonical id; `edit` / `retract` address by it.
 *   - `realm` — `ooc` (operator) vs `world` (in-fiction).
 *   - `kind` — the editorial classification.
 *   - `headline` / `body` — MML.
 *   - `author` — the acting author's durable `templatePath` (a stored
 *     identity string, NOT an `AuthoringEvent`: orthogonal to the
 *     provenance ledger, which the write transport appends separately).
 *   - `publishedAtS` / `expiresAtS` — **game seconds** (the world clock;
 *     a release is in-world — naming overhaul D-A10). `expiresAtS === 0`
 *     = no expiry.
 *   - `publishedAtMs` — the same moment in **wall time** (epoch ms, real
 *     clock), stamped at publish for the readers OUTSIDE the fiction: the
 *     front page and its archive print it in the visitor's own zone
 *     (front-page-sources D14b). `0` on a release published before it was
 *     stamped — such a release shows no date there, never an invented one.
 *   - `pinned` — sticks to the top of the window (pin cap applied on read).
 *   - `retracted` — **soft delete**: the document stays (archive
 *     truthfulness) but drops out of the live window.
 *   - `eventOn` / `eventAt` / `eventZone` — **when the thing it announces
 *     happens**, in WALL time (front-page-sources D16–D17): a civil date,
 *     optionally a time and its IANA zone, read as a {@link WallTime}.
 *     Empty strings on a release that dates nothing — any kind may carry
 *     one; only `event` releases reach the front page's calendar. The
 *     card key `eventAt` (epoch ms) is derived from them by the write
 *     transport, never stored as a field of its own.
 *
 * The document's `owner` is the **publisher organization**, not the acting
 * author — see the write transport.
 */

import type { StoredDocument } from '../document/StoredDocument';
import { StuffApi } from '../../api/stuff';
import { DefaultCalendar } from '../time/DefaultCalendar';
import { Quantity } from '../quantity';
import { MixinApi } from '../../api/mixin';
import { WallTime } from '../time/WallTime';
import type { Publisher, ReleaseVisibility } from './Publisher';
import { RELEASE_VISIBILITIES } from './Publisher';
import { RELEASE_REALMS, type ReleaseRealm } from './Publisher';

// The realm vocabulary belongs to the publisher (a release DERIVES its
// realm), but every release consumer needs it — re-exported here so a
// caller has one import site for the release's own shape.
export { RELEASE_REALMS, type ReleaseRealm };

/**
 * The `StoredDocument.kind` discriminator for a release. Named rather
 * than spelled inline because the write transport pins it (a release is
 * the only thing that transport can write) and the warm-window rebuild
 * scans by it.
 */
export const RELEASE_DOCUMENT_KIND = 'release';

/**
 * The editorial classification of a release. `repost` is a release whose
 * substance is somebody else's — it carries a `source` line saying whose.
 */
export type ReleaseKind =
  | 'changelog'
  | 'decision'
  | 'event'
  | 'notice'
  | 'repost';

/** The blessed kind vocabulary (validation array). */
export const RELEASE_KINDS: readonly ReleaseKind[] = [
  'changelog',
  'decision',
  'event',
  'notice',
  'repost',
];

/**
 * The stored `data` payload of a release document.
 *
 * ⚠ **`realm` is not here**, and neither is `publisher`. Both derive from
 * the owning organization — the realm is what that publisher speaks in,
 * and the publisher IS the document's owner. Storing either would be a
 * copy that can drift from the thing it copies, and a caller-supplied
 * `realm` would be a caller-supplied answer to a question about somebody
 * else.
 */
export interface ReleaseData {
  releaseId: string;
  kind: ReleaseKind;
  headline: string;
  body: string;
  author: string;
  publishedAtS: number;
  /** Publish time, wall-clock epoch ms (D14b); `0` = not stamped. */
  publishedAtMs: number;
  expiresAtS: number;
  pinned: boolean;
  retracted: boolean;
  /**
   * A **narrowing** of the publisher's default reach. `null` = inherit it.
   * A release may be more private than its publisher; it may never be more
   * public — see {@link Release.getVisibility}.
   */
  visibility: ReleaseVisibility | null;
  /** Where a `repost`'s substance came from. Empty on an original. */
  source: string;
  /** The event's civil date, `YYYY-MM-DD`; empty when it dates nothing. */
  eventOn: string;
  /** The event's time of day, `HH:MM`; empty for a date-only event. */
  eventAt: string;
  /** The IANA zone `eventAt` is told in; empty with no time. */
  eventZone: string;
}

/** Coerce a hydrated value into the kind vocabulary (default `notice`). */
function coerceKind(raw: unknown): ReleaseKind {
  return RELEASE_KINDS.includes(raw as ReleaseKind)
    ? (raw as ReleaseKind)
    : 'notice';
}

/** Coerce a hydrated value into the visibility vocabulary, or `null`. */
function coerceVisibility(raw: unknown): ReleaseVisibility | null {
  return RELEASE_VISIBILITIES.includes(raw as ReleaseVisibility)
    ? (raw as ReleaseVisibility)
    : null;
}

/** How restrictive a visibility is — the ordinal the clamp maxes over. */
function restrictiveness(v: ReleaseVisibility): number {
  return RELEASE_VISIBILITIES.indexOf(v);
}

export class Release {
  private constructor(
    /** The document path this release lives at (`<feedPath>/<id>`). */
    public readonly path: string,
    /** The document's owner — the publisher organization's templatePath. */
    public readonly owner: string,
    private readonly data: ReleaseData,
  ) {}

  /** Build a release from its stored document. */
  public static fromDocument(doc: StoredDocument): Release {
    const raw = doc.getData();
    return new Release(doc.getPath(), doc.getOwner(), {
      releaseId: String(raw.releaseId ?? ''),
      kind: coerceKind(raw.kind),
      headline: String(raw.headline ?? ''),
      body: String(raw.body ?? ''),
      author: String(raw.author ?? ''),
      publishedAtS: Number(raw.publishedAtS ?? 0),
      publishedAtMs: Number(raw.publishedAtMs ?? 0) || 0,
      expiresAtS: Number(raw.expiresAtS ?? 0),
      pinned: raw.pinned === true,
      retracted: raw.retracted === true,
      visibility: coerceVisibility(raw.visibility),
      source: String(raw.source ?? ''),
      eventOn: String(raw.eventOn ?? ''),
      eventAt: String(raw.eventAt ?? ''),
      eventZone: String(raw.eventZone ?? ''),
    });
  }

  /**
   * The publisher organization, if it is standing. Every derived read
   * below goes through here, and each fails to the narrow/neutral end
   * when it is not.
   */
  private publisher(): (Publisher & { getFeedPath(): string }) | null {
    if (this.owner.length === 0) return null;
    const organization = StuffApi.findByTemplatePath(this.owner);
    if (!organization || !MixinApi.isPublisher(organization)) return null;
    return organization;
  }

  /** Build a release from an already-typed payload at a known path. */
  public static of(path: string, owner: string, data: ReleaseData): Release {
    return new Release(path, owner, { ...data });
  }

  getPath(): string {
    return this.path;
  }
  getOwner(): string {
    return this.owner;
  }
  getReleaseId(): string {
    return this.data.releaseId;
  }
  /** The publisher organization's path — the document's owner. */
  getPublisher(): string {
    return this.owner;
  }
  /**
   * ⚠ **Derived, never stored and never supplied.** A release's realm is
   * the realm its publisher speaks in — `ooc` for the operator, `world`
   * for a body inside the fiction. One source, so it cannot drift, and no
   * caller can claim to speak in-fiction on an operator's feed.
   */
  getRealm(): ReleaseRealm {
    return this.publisher()?.getRealm() ?? 'ooc';
  }
  /**
   * ⭐ The effective reach: **a release may be more private than its
   * publisher; it may never be more public.**
   *
   * `max_restrictive(publisher.visibility, own ?? publisher.visibility)` —
   * a max over a two-value ordinal, so it is total and monotone rather
   * than a table of cases, and the non-widening direction is a
   * consequence of the shape rather than a check that can be forgotten.
   * An unresolvable publisher yields the narrow end.
   */
  getVisibility(): ReleaseVisibility {
    const declared = this.publisher()?.getVisibility() ?? 'members';
    const own = this.data.visibility ?? declared;
    return restrictiveness(own) > restrictiveness(declared) ? own : declared;
  }
  /** The narrowing this release declares, or `null` (inherit). */
  getDeclaredVisibility(): ReleaseVisibility | null {
    return this.data.visibility;
  }
  /** Where a `repost`'s substance came from; empty on an original. */
  getSource(): string {
    return this.data.source;
  }
  getKind(): ReleaseKind {
    return this.data.kind;
  }
  /**
   * When the thing it announces happens (wall time), or `null` when it
   * dates nothing. ⚠ The write transport refused a bad one, so a stored
   * date is a moment; a hand-written document that is not one answers
   * `null` rather than a guess.
   */
  getEventTime(): WallTime | null {
    if (this.data.eventOn.length === 0) return null;
    const moment = new WallTime(this.data.eventOn, this.data.eventAt, this.data.eventZone);
    return moment.problem() ? null : moment;
  }
  getHeadline(): string {
    return this.data.headline;
  }
  getBody(): string {
    return this.data.body;
  }
  getAuthor(): string {
    return this.data.author;
  }
  /** When it was published, in game seconds. */
  getPublishedAt(): number {
    return this.data.publishedAtS;
  }
  /**
   * When it was published in WALL time (epoch ms), for a reader outside
   * the fiction (D14b) — or `null` for a release published before the
   * stamp existed. Never derived from the game clock.
   */
  getPublishedAtMs(): number | null {
    return this.data.publishedAtMs > 0 ? this.data.publishedAtMs : null;
  }
  /** When it was published, in words on the world's calendar. */
  getPublishedOn(): string {
    return DefaultCalendar.singleton().formatDate(Quantity.of(this.data.publishedAtS, 's'));
  }
  /** When it expires, in game seconds (`0` = never). */
  getExpiresAt(): number {
    return this.data.expiresAtS;
  }
  isPinned(): boolean {
    return this.data.pinned;
  }
  isRetracted(): boolean {
    return this.data.retracted;
  }

  /** Whether this release has expired as of `now` (game seconds). */
  isExpiredAt(now: number): boolean {
    return this.data.expiresAtS > 0 && this.data.expiresAtS < now;
  }

  /**
   * ⚠ **Is this actually a release?** True iff its owner resolves to a
   * live publisher organization AND it sits under that publisher's own
   * declared feed branch.
   *
   * The document tree is a **shared store**, so `kind: 'release'` is a tag
   * anyone who can write a document can apply. Without this check a
   * document written through the ordinary `DocumentApi.save` path — by
   * whoever owns the covering branch — would ride the ticker as a release,
   * and the publishing check would stop being the only way in. Every read
   * of the release set goes through here, so the write transport's
   * guarantee is *verified* rather than trusted.
   *
   * Fails closed: an owner that is not standing is not a publisher we can
   * vouch for.
   */
  public static publishedByOwner(release: Release): boolean {
    const organization = release.publisher();
    if (!organization) return false;
    const feed = organization.getFeedPath();
    return feed.length > 0 && release.getPath().startsWith(`${feed}/`);
  }

  /** A copy with `patch` applied — the value object stays immutable. */
  public withPatch(patch: Partial<ReleaseData>): Release {
    return new Release(this.path, this.owner, { ...this.data, ...patch });
  }

  /** The plain-data round-trip form — the document's `data` payload. */
  public serialize(): ReleaseData {
    return { ...this.data };
  }
}

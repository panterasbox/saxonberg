/**
 * PressApi — the gated surface for the press substrate: what publishers
 * put out, and the news ticker that carries it.
 *
 * A {@link Release} is a **`StoredDocument` in the path-addressed tree**
 * (`kind: 'release'`, under its publisher's declared feed branch), owned
 * by the publisher organization rather than by the person who wrote it.
 * The {@link PressBoard} singleton is a warm cache over that tree and owns
 * the live window. This surface is the publish/edit/retract write path
 * plus the `recent` (window) and `archive` (paged history) reads.
 *
 * The publishing **author** is resolved from the execution context inside
 * the logic (never caller-supplied — the gated-API actor-from-context
 * rule); the publishing **organization** is named by the caller, because
 * a person may hold a position at more than one publisher and picking one
 * for them would turn a refusal into a silent downgrade.
 *
 * Thin forwarding shell: the logic lives in the hot-reloadable
 * {@link PressLogic} singleton at `/platform/idea/api/press`, reached
 * synchronously via `StuffApi.singletonSync`. `dest /platform/idea/api/press`
 * reloads it.
 */

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { PressLogic } from '../platform/idea/api/PressLogic';
import { Release, type ReleaseKind } from '../lib/press/Release';
import type {
  ReleaseRealm,
  ReleaseVisibility,
} from '../lib/press/Publisher';
import type { Stuff } from '../lib/stuff/Stuff';
import type { ReleaseRow, PublicReleaseRow, FrontEvent } from '@saxonberg/types';
import type { Agenda, CalendarChange } from '../lib/calendar/Agenda';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';

export { Release };
export type { ReleaseRealm, ReleaseKind, ReleaseVisibility };
// The wire projection now lives in `@saxonberg/types` (the shared client
// surface landed in Phase 3); re-exported here for server callers that
// import it from the Api face.
export type { ReleaseRow, PublicReleaseRow };

/**
 * The publish request — everything an author supplies. The author is NOT a
 * field here: it is derived from the execution context inside the logic.
 */
export interface PublishRequest {
  /**
   * The publisher organization's durable templatePath. Required and never
   * defaulted: which masthead a release goes out under is the caller's
   * statement, not something the engine guesses.
   */
  publisher: string;
  headline: string;
  body?: string;
  kind?: ReleaseKind;
  pinned?: boolean;
  /** Expiry, epoch-ms; `0` / omitted = never expires. */
  expiresAt?: number;
  /**
   * A **narrowing** of the publisher's declared reach; omitted = inherit
   * it. ⚠ There is no widening direction — a `public` here on a `members`
   * publisher is clamped back, by a max over the ordinal rather than by a
   * check that could be forgotten.
   */
  visibility?: ReleaseVisibility;
  /** Where a `repost`'s substance came from. */
  source?: string;
  /** Show its headline once to each player at sign-in; only the Compact's executive may. */
  atSignIn?: boolean;
}

// ⚠ `realm` is deliberately NOT a publish field. It derives from the
// publisher, so there is one source rather than a copy that drifts — and
// nobody can claim to speak in-fiction on an operator's feed.

/** The editable subset of a release (the `edit` patch). */
export interface ReleasePatch {
  headline?: string;
  body?: string;
  kind?: ReleaseKind;
  pinned?: boolean;
  expiresAt?: number;
  /** `null` clears the narrowing (back to inheriting the publisher's). */
  visibility?: ReleaseVisibility | null;
  source?: string;
  /** Put its headline on the sign-in screen; only the Compact's executive may. */
  atSignIn?: boolean;
}

/**
 * The anonymous archive's query (front-page-sources D15): paging only —
 * the placement and permission filters are not the caller's to choose.
 */
export interface PublicArchiveQuery {
  /**
   * The cursor: the last row a page returned — its `publishedAt` (game
   * seconds) — so only rows after it in the archive's order come back.
   */
  before?: number;
  /**
   * …and its `releaseId`, which orders rows published in the same second
   * (descending): with it, the rows of `before`'s own second that sort
   * after it are returned; without it, none of that second's rows are.
   */
  beforeId?: string;
  /** Page size (clamped by the logic). */
  limit?: number;
}

/** The archive query — realm/kind filters + `before`/`limit` paging. */
export interface ArchiveQuery {
  realm?: ReleaseRealm;
  kind?: ReleaseKind;
  /** Only rows published strictly before this epoch-ms cursor. */
  before?: number;
  /** Page size (clamped by the logic). */
  limit?: number;
}

const LOGIC_PATH = '/platform/idea/api/press';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/PressLogic', import.meta.url)
);

/** A publisher's calendar and the name it goes by ({@link PressApi.calendarOf}). */
export interface PublisherCalendar {
  /** Its masthead — `the Office of the Prime Minister`. */
  name: string;
  agenda: Agenda;
}

/** Resolve the HMR-able PressLogic singleton (sync). */
function logic(): PressLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'PressLogic'
      ) as typeof PressLogic | null) ?? PressLogic)()
  );
}

export class PressApi {
  private constructor() {}

  /**
   * ⭐ Does `principal` hold **any** publishing position, anywhere? The
   * affordance-level read behind `requiresPublisher`.
   *
   * ⚠ It returns a boolean and **selects nothing** — which is exactly what
   * keeps it from being the banned pick-a-publisher helper, whose shape
   * turns a refusal into a downgrade. The per-publisher check inside
   * `publish` stays authoritative.
   */
  public static holdsAnyPublishingPosition(principal: Stuff | null): boolean {
    return logic().holdsAnyPublishingPosition(principal);
  }

  /**
   * Publish a new release. The author is resolved from the execution
   * context (the publishing avatar's durable `templatePath`) — never
   * caller-supplied; the publisher is named by the caller and **checked**
   * (`mayPublishAs`) before anything is minted or persisted, so a refusal
   * writes nothing at all. Returns the persisted {@link Release}.
   */
  public static publish(req: PublishRequest): Promise<Release> {
    return logic().publish(req);
  }

  /**
   * Edit an existing release in place (by id), merging `patch`. Returns
   * the updated {@link Release}, or `null` if no such id.
   */
  public static edit(
    releaseId: string,
    patch: ReleasePatch
  ): Promise<Release | null> {
    return logic().edit(releaseId, patch);
  }

  /**
   * Retract a release (by id) — a **soft** delete: the document is kept
   * (archive truthfulness) but excluded from the live window. Returns the
   * retracted {@link Release}, or `null` if no such id.
   */
  public static retract(releaseId: string): Promise<Release | null> {
    return logic().retract(releaseId);
  }

  /** The live ticker window (pins-first, recency-ordered), optionally sliced. */
  public static recent(limit?: number): Release[] {
    return logic().recent(limit);
  }

  /**
   * ⭐ The **anonymous** press room: the warm window, filtered to the
   * publishers named in `press.frontPage` and to publicly-visible
   * releases, projected to {@link PublicReleaseRow}.
   *
   * ⚠ Two **independent** filters — placement (on the front page?) and
   * permission (publicly visible?). A publisher can be public and off the
   * front page; a listed publisher can still have a members-only release.
   *
   * ⚠ This is an already-filtered **read**, not a predicate: nothing
   * outside the logic ever sees an unresolved visibility, so there is no
   * way for a caller to get the comparison backwards. It serves the
   * window — no cursor, no paging. A press room is not an archive.
   */
  public static pressRoom(limit?: number): Promise<PublicReleaseRow[]> {
    return logic().pressRoom(limit);
  }

  /**
   * ⭐ What the Compact's executive has on the sign-in screen now, newest
   * first: headlines and security alerts (`isAlert`), whoever has seen them.
   * Who is still to be told is the reader's own account's
   * (`SocialLogic`), which alone asks.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/SocialLogic#SocialLogic'))
  public static onSignIn(): Release[] {
    return logic().onSignIn();
  }

  /** The paged archive over the tree (realm/kind filtered, recency-desc). */
  public static archive(query: ArchiveQuery): Promise<Release[]> {
    return logic().archive(query);
  }

  /**
   * ⭐ The **anonymous** archive (front-page-sources D15): every release
   * of the front page's publishers that the public may read, newest first,
   * paged by `before` — the press room's two filters (placement on
   * `press.frontPage`, then `public` visibility) over the archive's ordered
   * read. Retracted releases are not in it. A members-only release never
   * is, whatever the query says: the query has no filter to widen.
   */
  public static publicArchive(query: PublicArchiveQuery = {}): Promise<PublicReleaseRow[]> {
    return logic().publicArchive(query);
  }

  /**
   * ⭐ One **anonymous** release by its id (front-page D26 — a notice's own
   * page, readable signed out): the {@link PublicReleaseRow} when the public
   * archive would list it — a front-page publisher's, `public`, not
   * retracted — else null. The same null for a release that does not exist
   * and one the public may not read.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static publicRelease(releaseId: string): Promise<PublicReleaseRow | null> {
    return logic().publicRelease(releaseId);
  }

  /**
   * A publishing organization's calendar (W8 C1a), read by anyone — what
   * an organization has dated is its public schedule — with the name it
   * goes by (its masthead, `the Office of the Prime Minister`: front-page
   * D9's *You follow …*). Throws the `calendar-no-holder` {@link Refusal}
   * when `publisherPath` names no live publisher.
   */
  public static calendarOf(publisherPath: string): Promise<PublisherCalendar> {
    return logic().calendarOf(publisherPath);
  }

  /**
   * ⭐ Change a publishing organization's calendar (W8 C3) — the same rule
   * as `press post --as`: the acting principal must hold one of its
   * publishing positions (`calendar-not-yours`). The words are judged by
   * the `Agenda`; a refusal is thrown before anything is written. Answers
   * the calendar as it now stands.
   */
  public static amendCalendar(publisherPath: string, change: CalendarChange): Promise<Agenda> {
    return logic().amendCalendar(publisherPath, change);
  }

  /**
   * ⭐ *Coming up*'s rows from the front page's publishers' calendars (W8
   * C5): every wall occurrence after `nowMs`, soonest first, at most
   * `limit` (default 4). A timed occurrence has passed once its instant is
   * behind; a date-only one once its date has ended everywhere (D18).
   * Wall time: `nowMs` is epoch ms. The front route merges these with the
   * featured program's (`StreamApi.comingUp`).
   */
  public static comingUp(nowMs: number = Date.now(), limit?: number): Promise<FrontEvent[]> {
    return logic().comingUp(nowMs, limit);
  }

  /**
   * ⭐ A release's row as its reader sees it (forums, owner after W8/W9):
   * {@link toRow}, with a body that places an embed (a law, a poll, a help
   * topic) rendered for `reader` — absent, whoever is acting. Gated to the
   * readers that hand a row to one person: the ticker's feed (per
   * subscriber), `press read`, an alert read from the inbox, and the
   * signed-in archive route.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromTemplate('/platform/idea/source/PressFeedSource'),
      SecurityPolicies.FromModule('/platform/idea/cmd/system/press/PressReadController'),
      SecurityPolicies.FromModule('/platform/idea/api/SocialLogic#SocialLogic'),
      SecurityPolicies.NetworkBoundary,
    ),
  )
  public static rowFor(release: Release, reader?: Stuff): Promise<ReleaseRow> {
    return logic().rowFor(release, reader);
  }

  /**
   * Project a {@link Release} to its client-facing {@link ReleaseRow}
   * wire shape (the news-ticker row). A pure mapping — the single source of
   * the projection shared by the inline frame fan-out (PressLogic) and
   * the session-establish window (Avatar.enter). Retracted rows are never
   * passed here (the window/fan filter them upstream); `expiresAt === 0` is
   * dropped (never-expires).
   */
  public static toRow(release: Release): ReleaseRow {
    const expiresAt = release.getExpiresAt();
    const author = release.getAuthor();
    const source = release.getSource();
    return {
      releaseId: release.getReleaseId(),
      publisher: release.getPublisher(),
      realm: release.getRealm(),
      kind: release.getKind(),
      headline: release.getHeadline(),
      body: release.getBody(),
      author: author.length > 0 ? author : undefined,
      source: source.length > 0 ? source : undefined,
      publishedAt: release.getPublishedAt(),
      publishedOn: release.getPublishedOn(),
      pinned: release.isPinned(),
      expiresAt: expiresAt > 0 ? expiresAt : undefined,
    };
  }
}

SecurityApi.decorateApiClass(PressApi);

// PressLogic — the hot-reloadable logic singleton behind PressApi.
// (Doc comment lives on the class so @internal lands on the reflection
// TypeDoc emits, not on the module.)
//
// Following the CorpoLogic / PresenceLogic precedent, the gated public
// methods are thin forwarders to module-level `*Impl` functions; internal
// callers use the functions directly so the `FromModule` gate never sees an
// intra-singleton self-call (which it would deny).

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { WikiApi } from '../../../api/wiki';
import { WorldClockApi } from '../../../api/worldclock';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { SecurityApi } from '../../../api/security';
import { ExecutionContextApi } from '../../../api/execution-context';
import { MixinApi } from '../../../api/mixin';
import { ModerationNode } from '../../../lib/moderation/ModerationNode';
import { MqlApi } from '../../../api/mql';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { DocumentApi } from '../../../api/document';
import { EmploymentApi } from '../../../api/employment';
import { TemplatePaths } from '../../../lib/paths';
import {
  Release,
  RELEASE_DOCUMENT_KIND,
  type ReleaseData,
} from '../../../lib/press/Release';
import type { Publisher } from '../../../lib/press/Publisher';
import { PressApi } from '../../../api/press';
import { Mml } from '../../../api/mml';
import { SocialApi } from '../../../api/social';
import type { SignInSpec } from './SocialLogic';
import { SubscriptionApi } from '../../../api/subscription';
import type PressBoard from '../PressBoard';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { StoredDocument } from '../../../lib/document/StoredDocument';
import type {
  PublishRequest,
  ReleasePatch,
  ArchiveQuery,
  PublicArchiveQuery,
  PublisherCalendar,
} from '../../../api/press';
import type { ReleaseFeedFrame, ReleaseRow, PublicReleaseRow, FrontEvent } from '@saxonberg/types';
import { Agenda, type CalendarChange, type CalendarOccurrence } from '../../../lib/calendar/Agenda';
import { CALENDAR_REPEATS, type CalendarEntryStored } from '../../../lib/calendar/CalendarEntry';
import { Refusal } from '../../../lib/errors';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';

const PressApiCallers = SecurityPolicies.FromModule('/api/press#PressApi'
);


/** Default press-room page size. A press room is not an archive. */
const PRESS_ROOM_DEFAULT_LIMIT = 20;
/** Hard cap on the anonymous read. */
const PRESS_ROOM_MAX_LIMIT = 50;

/** Default archive page size when the query doesn't specify one. */
const ARCHIVE_DEFAULT_LIMIT = 30;
/** Hard cap on an archive page (a malformed `limit` can't pull the world). */
const ARCHIVE_MAX_LIMIT = 100;
/**
 * How many releases an archive page reads per row it returns: realm, kind
 * and retraction filter the page after the ordered read, so a page asks for
 * a bounded multiple rather than an unbounded scan.
 */
const ARCHIVE_OVERFETCH = 4;
/**
 * The anonymous archive's read batch: it keeps reading batches of this
 * many until its page is full or the store has no more.
 */
const PUBLIC_ARCHIVE_BATCH = 100;

/** How many rows *Coming up* shows (front-page-sources requirements). */
const COMING_UP_DEFAULT_LIMIT = 4;
/** Hard cap on the coming-up read. */
const COMING_UP_MAX_LIMIT = 20;

/** Where a publisher's calendar document lives: beside it (W8 C1a). */
const CALENDAR_LEAF = 'calendar';

/** The live PressBoard singleton, or `null` before it warms. */
function board(): PressBoard | null {
  return (
    (StuffApi.findByTemplatePath(
      TemplatePaths.pressBoard
    ) as PressBoard | null) ?? null
  );
}

/**
 * The publishing author's durable `templatePath`, resolved from the
 * execution context (NEVER caller-supplied — the gated-API actor rule).
 * `null` when there is no consistent acting author, or it carries no
 * templatePath.
 */
function resolveAuthorImpl(): string | null {
  const author = ExecutionContextApi.getActingAuthor();
  if (!author || typeof author !== 'object') return null;
  const tp = (
    author as { getTemplatePath?: () => string | null }
  ).getTemplatePath?.();
  return typeof tp === 'string' && tp.length > 0 ? tp : null;
}

/**
 * ⭐ Tell the press ticker's subscribers what changed (navigation-server
 * D1): the frame is the poke's hint, and `PressFeedSource` pushes it as one
 * change to every open subscription. Identical for every viewer (no
 * per-viewer lensing). A source nobody subscribed to is not standing and
 * costs nothing.
 */
function fanFeedImpl(frame: ReleaseFeedFrame): void {
  SubscriptionApi.poke(SUBSCRIPTION_SOURCES.pressFeed, null, frame);
}

/**
 * Every release in the tree — the archive's input, and `load`'s fallback.
 * ⚠ Filtered by `Release.publishedByOwner`: the tree is a shared store, so
 * a `kind: 'release'` document nobody published is not a release. Same
 * filter the warm window applies, in one place.
 */
/** Releases as the press reads them: only those a publisher actually owns. */
function ownedReleases(docs: readonly StoredDocument[]): Release[] {
  return docs
    .map((doc) => Release.fromDocument(doc))
    .filter((r) => Release.publishedByOwner(r));
}

/**
 * Load a release by id from the warm window, falling back to the store's
 * catalogue card (`keys.releaseId`) — one indexed read, never a scan.
 */
async function loadImpl(releaseId: string): Promise<Release | null> {
  const cached = board()?.getRelease(releaseId);
  if (cached) return cached;
  const docs = await DocumentApi.findByKey(RELEASE_DOCUMENT_KIND, 'releaseId', {
    eq: releaseId,
    limit: 1,
  });
  return ownedReleases(docs)[0] ?? null;
}

/**
 * Resolve the publisher organization a release is published as. Fails
 * closed: an unresolvable path, or one that is not a publisher, is no
 * publisher at all.
 */
async function resolvePublisherImpl(
  path: string,
): Promise<(Stuff & Publisher) | null> {
  if (path.length === 0) return null;
  // ⭐ A relation resolved at the act (the scan sweep): a release names its
  // publisher, and publishing as it stands it up — nothing is booted.
  const organization: Stuff | null = await StuffApi.singleton(path).catch(
    () => null,
  );
  if (!organization || !MixinApi.isPublisher(organization)) return null;
  return organization;
}

/**
 * Persist a release through the **narrow named write transport**, which
 * stamps the publisher organization as the document's owner.
 *
 * ⚠ Not `DocumentApi.save`: that gates on self-home / covering zone /
 * slice-walk, which admits the *parcel owner* rather than the comms
 * director, and making every comms director a landowner is obviously
 * wrong. The transport is gated to this module alone and takes the
 * publisher rather than an owner string — see `DocumentApi.saveRelease`.
 */
async function writeReleaseImpl(
  publisher: Stuff & Publisher,
  release: Release,
): Promise<void> {
  await DocumentApi.saveRelease(
    publisher,
    release.getPath(),
    release.serialize() as unknown as Record<string, unknown>,
  );
}

/**
 * ⭐ Does the acting principal hold **any** publishing position, anywhere?
 * A boolean for affordance — it selects nothing, which is what keeps it
 * from being the banned pick-a-publisher helper: that shape turns a
 * refusal into a downgrade. The per-publisher check in `publishImpl`
 * stays authoritative.
 *
 * The houses asked are the ones the person's own records name and the ones
 * whose roster names them, read as the world: whether you hold a job is not
 * a question about what you can see.
 */
function holdsAnyPublishingPositionImpl(principal: Stuff | null): boolean {
  if (principal === null) return false;
  // Asked of the person: where their records say they work, and the houses
  // whose roster names them — and each such house says whether they may.
  const who = principal.getIdentityPath() ?? '';
  if (who === '') return false;
  const held = MixinApi.isEmployed(principal) ? principal.getEmployments().map((r) => r.organizationPath) : [];
  const houses = [...held.flatMap((path) => StuffApi.findByIdentityPath<Stuff>(path)), ...EmploymentApi.rosteredBy(who)];
  return houses.some((house) => MixinApi.isOrganization(house) && house.allowsPublishingBy(principal));
}

/**
 * ⭐ A release is durable text others read, so a mute reaches it too
 * (moderation-go-live D19): asked of whoever is acting, before anything is
 * minted. A feed lands at no place and no channel — only a realm-wide act
 * covers it.
 */
function refuseIfModerated(text: string): void {
  const actor = ExecutionContextApi.getActor() as Stuff | null;
  if (actor === null || !MixinApi.isCitizen(actor)) return;
  const refused = actor.expressionRefusal({
    kind: 'speech',
    node: new ModerationNode('realm'),
    text,
    freeSlots: [],
    private: false,
  });
  if (refused) throw refused;
}

/**
 * ⭐ A release body is written in the article dialect and STAMPED under
 * `rich` (forums W9): presentation, `@name` mentions, `[[…]]` references
 * and `{{kind:target}}` embeds (owner, after W8/W9), the same pipeline a
 * forum post takes — a typed `<mention>` or command tag is text. A body
 * with no embed is its own render: every reader is handed it as stamped. One
 * WITH an embed is rendered per reader where a row is made for them
 * ({@link withEmbeds}). A mention notifies nobody here. Thrown on an
 * ambiguous `@name` / `[[…]]`; the controller words it.
 */
async function stampBody(source: string): Promise<string> {
  if (source.trim() === '') return '';
  const stamped = await WikiApi.stamp(source, { policy: 'rich' });
  if (!stamped.ok) throw new Refusal(stamped.reason, stamped.facts);
  return stamped.body;
}

/** A stamped body that places an embed — a law, a poll, a help topic (owner, after W8/W9). */
const EMBED_TAG = /<(?:law|poll|help)\b/;

/**
 * ⭐ A release row as its reader sees it: a body that places an embed is
 * rendered for `reader` (absent: whoever is acting — the reader of a read,
 * or nobody on the anonymous press room), so a law or poll they may not
 * read is *not available to you* and a poll's vote buttons are theirs
 * alone. A body with no embed is the row as stamped, untouched.
 */
async function withEmbeds<T extends { body: string }>(row: T, reader?: Stuff): Promise<T> {
  if (!EMBED_TAG.test(row.body)) return row;
  const rendered = await WikiApi.renderStamped(row.body, { policy: 'rich', ...(reader !== undefined ? { reader } : {}) });
  return { ...row, body: rendered.body };
}

/**
 * ⭐ The per-publisher entitlement, asked by every act that writes a release
 * — publish, edit and retract alike — of whoever is acting. A position at
 * some OTHER publisher is not one here.
 */
function requirePublishingPosition(
  publisher: Stuff & Publisher,
  named: string,
  act: 'publish' | 'edit' | 'retract',
): void {
  const acting = ExecutionContextApi.getActingAuthor() as Stuff | null;
  if (!MixinApi.isOrganization(publisher) || !publisher.allowsPublishingBy(acting)) {
    throw new Error(`PressApi.${act}: you hold no publishing position at ${named}`);
  }
}

/**
 * ⭐ Where the publishers of the Compact's executive are kept. The sign-in
 * screen takes both: a row that lies here, and one that says `signInScreen`
 * (the inbox build, D15). The place alone would let every ministry onto every
 * player's door; the field alone would let anybody who can write a row.
 */
const EXECUTIVE_PUBLISHERS = '/compact/executive/organization/';

/** Is `publisher` one of the executive's? */
function isExecutives(publisher: string): boolean {
  return publisher.startsWith(EXECUTIVE_PUBLISHERS);
}

/** Refuse a headline or an alert put on the sign-in screen by a publisher it is not for. Asked at the post and at the edit. */
function requireSignInScreen(publisher: Stuff & Publisher, asked: { atSignIn: boolean; alert: boolean }): void {
  if (!asked.atSignIn && !asked.alert) return;
  if (publisher.isForSignInScreen() && isExecutives(publisher.getIdentityPath() ?? '')) return;
  throw new Refusal(asked.alert ? 'press-alert-executive' : 'press-sign-in-executive', {});
}

/** A release newly on the sign-in screen, as whoever is playing is told of it. */
function putUp(release: Release): SignInSpec {
  return { path: release.getPath(), headline: Mml.flatten(release.getHeadline()), alert: release.isAlert() };
}

async function publishImpl(req: PublishRequest): Promise<Release> {
  const author = resolveAuthorImpl();
  if (!author) {
    throw new Error(
      'PressApi.publish: no acting author in the execution context ' +
        '(fail closed — authorship is derived, never caller-supplied)'
    );
  }
  const publisher = await resolvePublisherImpl(req.publisher);
  if (!publisher) {
    throw new Error(
      `PressApi.publish: ${req.publisher || '(none)'} is not a publisher`
    );
  }
  const feed = publisher.getFeedPath();
  if (feed.length === 0) {
    throw new Error(
      `PressApi.publish: ${req.publisher} authors no feedPath — a publisher ` +
        'must name the branch its releases live under'
    );
  }

  // ⭐ The entitlement, BEFORE anything is minted or persisted: a refusal
  // writes nothing at all. Holding the organization's appointing
  // authority does not pass this — appointment and exercise are different
  // powers, and the committee that fills the press office's positions
  // cannot publish through it by virtue of being the committee.
  requirePublishingPosition(publisher, req.publisher, 'publish');
  const onSignIn = { atSignIn: req.atSignIn === true, alert: req.kind === 'security' };
  requireSignInScreen(publisher, onSignIn);

  refuseIfModerated(`${req.headline}\n${req.body ?? ''}`);
  const body = await stampBody(req.body ?? '');
  const releaseId = SecurityApi.uuid();
  const publishedAtMs = Date.now();
  const data: ReleaseData = {
    releaseId,
    kind: req.kind ?? 'notice',
    headline: req.headline,
    body,
    author,
    publishedAtS: WorldClockApi.getNow().rawValue(),
    // ⭐ Wall time too (D14b): the front page is outside the fiction and
    // prints a date a stranger can read — the interface tier's clock (D16).
    publishedAtMs,
    expiresAtS: req.expiresAt ?? 0,
    pinned: req.pinned ?? false,
    retracted: false,
    visibility: req.visibility ?? null,
    source: req.source ?? '',
    signInSinceMs: onSignIn.atSignIn || onSignIn.alert ? publishedAtMs : 0,
  };
  const release = Release.of(
    `${feed}/${releaseId}`,
    publisher.getIdentityPath() ?? '',
    data
  );
  await writeReleaseImpl(publisher, release);
  board()?.upsert(release);
  fanFeedImpl({
    kind: 'release',
    action: 'upsert',
    row: PressApi.toRow(release),
  });
  if (release.getSignInSinceMs() !== null) await SocialApi.onSignInChanged(putUp(release), release.isAlert());
  return release;
}

async function editImpl(
  releaseId: string,
  patch: ReleasePatch
): Promise<Release | null> {
  const existing = await loadImpl(releaseId);
  if (!existing) return null;
  const publisher = await resolvePublisherImpl(existing.getOwner());
  if (!publisher) return null;
  requirePublishingPosition(publisher, existing.getOwner(), 'edit');
  requireSignInScreen(publisher, { atSignIn: patch.atSignIn === true, alert: patch.kind === 'security' });
  if (patch.headline !== undefined || patch.body !== undefined) {
    refuseIfModerated(`${patch.headline ?? ''}\n${patch.body ?? ''}`);
  }
  const body = patch.body !== undefined ? await stampBody(patch.body) : undefined;
  // An alert is on the screen while it is one; made into another kind, it
  // stays only when it is asked to.
  const alert = (patch.kind ?? existing.getKind()) === 'security';
  const since = existing.getSignInSinceMs();
  const stays = alert || patch.atSignIn === true || (since !== null && !existing.isAlert());
  const updated = existing.withPatch({
    signInSinceMs: stays ? (since ?? Date.now()) : 0,
    ...(patch.headline !== undefined ? { headline: patch.headline } : {}),
    ...(body !== undefined ? { body } : {}),
    ...(patch.kind !== undefined ? { kind: patch.kind } : {}),
    ...(patch.pinned !== undefined ? { pinned: patch.pinned } : {}),
    ...(patch.expiresAt !== undefined ? { expiresAtS: patch.expiresAt } : {}),
    ...(patch.visibility !== undefined ? { visibility: patch.visibility } : {}),
    ...(patch.source !== undefined ? { source: patch.source } : {}),
  });
  await writeReleaseImpl(publisher, updated);
  board()?.upsert(updated);
  // If the edit pushed the row out of the live window (e.g. `--expires` set
  // to the past), fan a `remove` so clients — which don't filter on expiry —
  // drop it; otherwise fan the updated row. Mirrors `recentWindow`'s liveness.
  const live = !updated.isRetracted() && !updated.isExpiredAt(WorldClockApi.getNow().rawValue());
  fanFeedImpl(
    live
      ? { kind: 'release', action: 'upsert', row: PressApi.toRow(updated) }
      : { kind: 'release', action: 'remove', releaseId }
  );
  if (since !== null || updated.getSignInSinceMs() !== null) {
    await SocialApi.onSignInChanged(since === null ? putUp(updated) : null, existing.isAlert() || alert);
  }
  return updated;
}

async function retractImpl(releaseId: string): Promise<Release | null> {
  const existing = await loadImpl(releaseId);
  if (!existing) return null;
  const publisher = await resolvePublisherImpl(existing.getOwner());
  if (!publisher) return null;
  requirePublishingPosition(publisher, existing.getOwner(), 'retract');
  // Soft delete: the document stays (archive truthfulness), but the window
  // filters it out. No hard delete.
  const updated = existing.withPatch({ retracted: true });
  await writeReleaseImpl(publisher, updated);
  board()?.upsert(updated);
  fanFeedImpl({ kind: 'release', action: 'remove', releaseId });
  if (updated.getSignInSinceMs() !== null) await SocialApi.onSignInChanged(null, updated.isAlert());
  return updated;
}

/**
 * What is on the sign-in screen. ⭐ Whose it is is asked again here: a
 * release a pack ships, or one an earlier rule let through, shows only while
 * its publisher is the executive's.
 */
function onSignInImpl(): Release[] {
  return (board()?.onSignIn() ?? []).filter((r) => isExecutives(r.getPublisher()));
}

function recentImpl(limit?: number): Release[] {
  const window = board()?.recentWindow() ?? [];
  return typeof limit === 'number' && limit >= 0
    ? window.slice(0, limit)
    : window;
}

/**
 * ⭐ The paged archive, **newest first, by key** — one ordered read over
 * the release card's `date` (`dated: indexed` — the `{kind, keys.$**}` index serves the
 * order), bounded above by the `before` cursor. Realm, kind and retraction
 * are filtered over the page (realm derives from the live publisher and
 * cannot be a key), so the read over-fetches a bounded multiple of the
 * page and stops there — never a scan of every release.
 */
async function archiveImpl(query: ArchiveQuery): Promise<Release[]> {
  const limit =
    typeof query.limit === 'number' && query.limit > 0
      ? Math.min(Math.floor(query.limit), ARCHIVE_MAX_LIMIT)
      : ARCHIVE_DEFAULT_LIMIT;
  const docs = await DocumentApi.findByKey(RELEASE_DOCUMENT_KIND, 'date', {
    ...(typeof query.before === 'number' ? { max: query.before - 1 } : {}),
    order: 'desc',
    limit: limit * ARCHIVE_OVERFETCH,
  });
  return ownedReleases(docs)
    .filter((r) => {
      if (r.isRetracted()) return false;
      if (query.realm && r.getRealm() !== query.realm) return false;
      if (query.kind && r.getKind() !== query.kind) return false;
      return true;
    })
    .slice(0, limit);
}

/**
 * The publisher organizations the anonymous front page shows, in the
 * order the setting lists them.
 *
 * ⚠ **An entry that does not resolve is skipped AND logged.** A typo
 * would otherwise empty the front page with no signal, and "looking
 * deliberate while empty" is exactly this surface's failure mode. There is
 * no publisher catalogue behind this: the list is short and enumerated, so
 * each entry is resolved by path — a warm catalogue would be machinery
 * with no query to serve.
 */
async function frontPagePublishersImpl(): Promise<Array<Stuff & Publisher>> {
  let raw = '';
  try {
    raw = AppApi.setting(AppSettingKeys.pressFrontPage);
  } catch {
    return [];
  }
  const out: Array<Stuff & Publisher> = [];
  for (const entry of raw.split(',')) {
    const path = entry.trim();
    if (path.length === 0) continue;
    const publisher = await resolvePublisherImpl(path);
    if (!publisher) {
      console.warn(
        `PressApi: press.frontPage names '${path}', which is not a live ` +
          `publisher organization — skipped`
      );
      continue;
    }
    out.push(publisher);
  }
  return out;
}

/**
 * The anonymous press room: the warm window, narrowed by **two
 * independent filters**, then sliced.
 *
 * ⚠ The two filters are `placement` (is this publisher on the front page?)
 * and `permission` (is this release publicly visible?). They are separate
 * questions and stay separately applied — a publisher can be public and
 * off the front page, and a listed publisher can still have a
 * members-only release. Collapsing them makes placement imply permission.
 *
 * The visibility clamp is applied by `Release.getVisibility()`, so nothing
 * out here ever sees an unresolved visibility: this is an already-filtered
 * read, not a predicate somebody could call the wrong way round.
 */
async function pressRoomImpl(limit?: number): Promise<PublicReleaseRow[]> {
  const listed = await listedPublishersImpl();
  if (listed.size === 0) return [];

  const size =
    typeof limit === 'number' && limit > 0
      ? Math.min(Math.floor(limit), PRESS_ROOM_MAX_LIMIT)
      : PRESS_ROOM_DEFAULT_LIMIT;

  const out: PublicReleaseRow[] = [];
  for (const release of board()?.recentWindow() ?? []) {
    const publisher = listed.get(release.getPublisher());
    if (!publisher) continue; // placement
    if (release.getVisibility() !== 'public') continue; // permission
    out.push(publicRowOf(release, publisher));
    if (out.length >= size) break;
  }
  return out;
}

/**
 * ⭐ One release as an anonymous reader may see it (front-page D26, a
 * notice's own page) — decided exactly as the public archive decides it:
 * published by its owner, not retracted, a front-page publisher's
 * (placement), `public` after the clamp (permission). Anything else — no
 * such id included — is null, the same null, so the answer says nothing
 * about a release the public may not read.
 */
async function publicReleaseImpl(releaseId: string): Promise<PublicReleaseRow | null> {
  const id = String(releaseId ?? '').trim();
  if (id.length === 0) return null;
  const release = await loadImpl(id);
  if (!release || !Release.publishedByOwner(release) || release.isRetracted()) return null;
  const publisher = (await listedPublishersImpl()).get(release.getPublisher());
  if (!publisher) return null; // placement
  if (release.getVisibility() !== 'public') return null; // permission
  return publicRowOf(release, publisher);
}

/** The front page's publishers, keyed by identity path (the placement filter). */
async function listedPublishersImpl(): Promise<Map<string, Stuff & Publisher>> {
  return new Map(
    (await frontPagePublishersImpl()).map((p) => [(p as Stuff).getIdentityPath() ?? '', p]),
  );
}

/**
 * A release as an anonymous reader may see it — the frozen
 * {@link PublicReleaseRow}: no author, no expiry. One projection for the
 * press room and the public archive.
 */
function publicRowOf(release: Release, publisher: Stuff & Publisher): PublicReleaseRow {
  const source = release.getSource();
  const publishedAtMs = release.getPublishedAtMs();
  return {
    releaseId: release.getReleaseId(),
    publisher: release.getPublisher(),
    publisherLabel: publisher.getLabel(),
    realm: release.getRealm(),
    kind: release.getKind(),
    ...(source.length > 0 ? { source } : {}),
    headline: release.getHeadline(),
    body: release.getBody(),
    publishedAt: release.getPublishedAt(),
    // ⭐ Wall time or nothing (D14b): the game calendar is not on the
    // anonymous row — a stranger cannot read it.
    ...(publishedAtMs !== null ? { publishedAtMs } : {}),
    pinned: release.isPinned(),
  };
}

/**
 * ⭐ The anonymous archive (D15): the archive's ordered read over the
 * release card's `date`, narrowed by the press room's two independent
 * filters — placement (a front-page publisher), then permission (`public`
 * after the clamp) — and never a retracted release.
 *
 * ⭐ The page contract: rows in `(publishedAt desc, releaseId desc)` order,
 * strictly after the `(before, beforeId)` cursor, and a page SHORTER than
 * `limit` means the archive has no more — so the reader offers *Older*
 * exactly when a page came back full. The filters run after the ordered
 * read, so it keeps reading batches until the page is full or the store is
 * exhausted (never a fixed over-fetch that could stop early). A second's
 * releases are read whole (`eq`) wherever a batch cuts one, so rows sharing
 * a second are ordered by id and none is skipped or repeated.
 */
async function publicArchiveImpl(query: PublicArchiveQuery): Promise<PublicReleaseRow[]> {
  const listed = await listedPublishersImpl();
  if (listed.size === 0) return [];
  const limit =
    typeof query.limit === 'number' && query.limit > 0
      ? Math.min(Math.floor(query.limit), ARCHIVE_MAX_LIMIT)
      : ARCHIVE_DEFAULT_LIMIT;
  const out: PublicReleaseRow[] = [];
  /** Take releases in archive order; true once the page is full. */
  const take = (releases: Release[]): boolean => {
    const ordered = [...releases].sort(
      (a, b) =>
        b.getPublishedAt() - a.getPublishedAt() ||
        (a.getReleaseId() < b.getReleaseId() ? 1 : a.getReleaseId() > b.getReleaseId() ? -1 : 0),
    );
    for (const release of ordered) {
      if (!Release.publishedByOwner(release)) continue;
      if (release.isRetracted()) continue;
      const publisher = listed.get(release.getPublisher());
      if (!publisher) continue; // placement
      if (release.getVisibility() !== 'public') continue; // permission
      out.push(publicRowOf(release, publisher));
      if (out.length >= limit) return true;
    }
    return false;
  };
  const second = async (at: number): Promise<Release[]> =>
    (await DocumentApi.findByKey(RELEASE_DOCUMENT_KIND, 'date', { eq: at })).map((d) =>
      Release.fromDocument(d),
    );

  let below: number | undefined = typeof query.before === 'number' ? query.before : undefined;
  // The cursor's own second: the rows ordered after the cursor row.
  if (below !== undefined && typeof query.beforeId === 'string' && query.beforeId.length > 0) {
    const cursorId = query.beforeId;
    if (take((await second(below)).filter((r) => r.getReleaseId() < cursorId))) return out;
  }
  for (;;) {
    const batch = (
      await DocumentApi.findByKey(RELEASE_DOCUMENT_KIND, 'date', {
        ...(below !== undefined ? { below } : {}),
        order: 'desc',
        limit: PUBLIC_ARCHIVE_BATCH,
      })
    ).map((d) => Release.fromDocument(d));
    const lastRelease = batch[batch.length - 1];
    if (!lastRelease) return out;
    if (batch.length < PUBLIC_ARCHIVE_BATCH) {
      take(batch);
      return out;
    }
    // A full batch may have cut its last second: read that second whole.
    const lastAt = lastRelease.getPublishedAt();
    if (take(batch.filter((r) => r.getPublishedAt() !== lastAt))) return out;
    if (take(await second(lastAt))) return out;
    below = lastAt;
  }
}

/**
 * A publishing organization's calendar (W8 C1a): the `calendar` document
 * beside it, read by path (no document is no entry yet). ⚠ An Organization
 * is a template singleton with no runtime store of its own, and
 * `lint:instanceable` inv. 15 keeps `PersistableMixin` off it, so its
 * calendar is a document it owns — the release's own pattern.
 */
async function publisherCalendarImpl(publisher: Stuff & Publisher): Promise<Agenda> {
  const path = `${publisher.getTemplatePath() ?? ''}/${CALENDAR_LEAF}`;
  const doc = await DocumentApi.read(path);
  const raw = doc?.data?.entries;
  if (raw === undefined) return new Agenda([]);
  if (!Array.isArray(raw)) {
    console.warn(`[PressLogic] ${path}: entries is not a list; the calendar reads empty`);
    return new Agenda([]);
  }
  const entries = raw.filter(isStoredCalendarEntry);
  if (entries.length < raw.length) {
    console.warn(`[PressLogic] ${path}: skipped ${raw.length - entries.length} malformed calendar entr(ies)`);
  }
  return new Agenda(entries);
}

/** Whether a stored value is a well-formed calendar entry (the shape `Agenda` reads). */
function isStoredCalendarEntry(value: unknown): value is CalendarEntryStored {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const e = value as Record<string, unknown>;
  const optional = (k: string, type: 'string' | 'number'): boolean =>
    e[k] === undefined || typeof e[k] === type;
  return (
    typeof e.id === 'string' &&
    typeof e.label === 'string' &&
    typeof e.source === 'string' &&
    typeof e.addedAtS === 'number' &&
    optional('firedAtS', 'number') &&
    (e.clock === undefined || e.clock === 'game' || e.clock === 'wall') &&
    optional('whenGameS', 'number') &&
    optional('on', 'string') &&
    optional('at', 'string') &&
    optional('zone', 'string') &&
    (e.every === undefined || (CALENDAR_REPEATS as readonly unknown[]).includes(e.every))
  );
}

/** The publisher at `path`, or the `calendar-no-holder` refusal. */
async function calendarHolderImpl(path: string): Promise<Stuff & Publisher> {
  const holder = path.trim().replace(/\/+$/, '');
  const publisher = await resolvePublisherImpl(holder);
  if (!publisher) throw new Refusal('calendar-no-holder', { holder });
  return publisher;
}

async function calendarOfImpl(path: string): Promise<PublisherCalendar> {
  const publisher = await calendarHolderImpl(path);
  return { name: publisher.getLabel(), agenda: await publisherCalendarImpl(publisher) };
}

/**
 * ⭐ Change a publisher's calendar (W8 C3): `press post --as`'s rule — the
 * acting principal holds one of its publishing positions — then the
 * `Agenda` judges the change, then the narrow transport writes it.
 */
async function amendCalendarImpl(path: string, change: CalendarChange): Promise<Agenda> {
  const publisher = await calendarHolderImpl(path);
  const acting = ExecutionContextApi.getActingAuthor() as Stuff | null;
  if (!acting || !MixinApi.isOrganization(publisher) || !publisher.allowsPublishingBy(acting)) {
    throw new Refusal('calendar-not-yours', { holder: publisher.getIdentityPath() ?? path });
  }
  const current = await publisherCalendarImpl(publisher);
  const next = current.applying(change, WorldClockApi.getNow().rawValue());
  await DocumentApi.saveCalendar(publisher, { entries: next.toData() });
  return next;
}

/**
 * ⭐ *Coming up*'s rows from the front page's publishers (W8 C5): each
 * listed publisher's calendar, read by path, its wall occurrences after
 * `nowMs` merged soonest first. Placement is the press room's first
 * filter; a calendar has no members-only entry to filter (it is the
 * organization's public schedule).
 */
async function comingUpImpl(nowMs: number, limit?: number): Promise<FrontEvent[]> {
  const size =
    typeof limit === 'number' && limit > 0
      ? Math.min(Math.floor(limit), COMING_UP_MAX_LIMIT)
      : COMING_UP_DEFAULT_LIMIT;
  const occurrences: CalendarOccurrence[] = [];
  for (const publisher of await frontPagePublishersImpl()) {
    occurrences.push(...(await publisherCalendarImpl(publisher)).upcoming(nowMs, size));
  }
  occurrences.sort((a, b) => a.startMs - b.startMs);
  return occurrences.slice(0, size).map((o) => ({
    headline: o.label,
    date: o.on,
    ...(o.atMs !== undefined ? { atMs: o.atMs } : {}),
  }));
}

/**
 * PressLogic — the hot-reloadable logic singleton behind
 * {@link PressApi}.
 *
 * Lives at `/platform/idea/api/press` (a stateless `Stuff` singleton, no backing
 * `Template`); `PressApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Releases live in the **document tree**
 * (`kind: 'release'`, under each publisher's declared feed branch); the
 * warm window lives on the {@link PressBoard} singleton. Internal
 * sub-logic lives in module-private free functions so there are no
 * intra-singleton `this.x()` calls to trip the gate; each public method
 * carries the `FromModule` gate.
 *
 * ⚠⚠ **This module is the sole admitted caller of
 * `DocumentApi.saveRelease`**, the ownership-bypassing write transport.
 * That gate is the transport's blast radius.
 *
 * @internal
 */
@Unshadowable
export class PressLogic extends ApiLogic {
  /** See {@link PressApi.publish}. */
  @CallSecurity(PressApiCallers)
  public publish(req: PublishRequest): Promise<Release> {
    return publishImpl(req);
  }

  /** See {@link PressApi.edit}. */
  @CallSecurity(PressApiCallers)
  public edit(
    releaseId: string,
    patch: ReleasePatch
  ): Promise<Release | null> {
    return editImpl(releaseId, patch);
  }

  /** See {@link PressApi.retract}. */
  @CallSecurity(PressApiCallers)
  public retract(releaseId: string): Promise<Release | null> {
    return retractImpl(releaseId);
  }

  /** See {@link PressApi.holdsAnyPublishingPosition}. */
  @CallSecurity(PressApiCallers)
  public holdsAnyPublishingPosition(principal: Stuff | null): boolean {
    return holdsAnyPublishingPositionImpl(principal);
  }

  /** See {@link PressApi.recent}. */
  @CallSecurity(PressApiCallers)
  public recent(limit?: number): Release[] {
    return recentImpl(limit);
  }

  /** See {@link PressApi.onSignIn}. */
  @CallSecurity(PressApiCallers)
  public onSignIn(): Release[] {
    return onSignInImpl();
  }

  /** See {@link PressApi.rowFor}. */
  @CallSecurity(PressApiCallers)
  public rowFor(release: Release, reader?: Stuff): Promise<ReleaseRow> {
    return withEmbeds(PressApi.toRow(release), reader);
  }

  /** See {@link PressApi.pressRoom}. */
  @CallSecurity(PressApiCallers)
  public async pressRoom(limit?: number): Promise<PublicReleaseRow[]> {
    return Promise.all((await pressRoomImpl(limit)).map((row) => withEmbeds(row)));
  }

  /** See {@link PressApi.publicRelease}. */
  @CallSecurity(PressApiCallers)
  public publicRelease(releaseId: string): Promise<PublicReleaseRow | null> {
    return publicReleaseImpl(releaseId);
  }

  /** See {@link PressApi.archive}. */
  @CallSecurity(PressApiCallers)
  public archive(query: ArchiveQuery): Promise<Release[]> {
    return archiveImpl(query);
  }

  /** See {@link PressApi.publicArchive}. */
  @CallSecurity(PressApiCallers)
  public async publicArchive(query: PublicArchiveQuery): Promise<PublicReleaseRow[]> {
    return Promise.all((await publicArchiveImpl(query)).map((row) => withEmbeds(row)));
  }

  /** See {@link PressApi.calendarOf}. */
  @CallSecurity(PressApiCallers)
  public calendarOf(publisherPath: string): Promise<PublisherCalendar> {
    return calendarOfImpl(publisherPath);
  }

  /** See {@link PressApi.amendCalendar}. */
  @CallSecurity(PressApiCallers)
  public amendCalendar(publisherPath: string, change: CalendarChange): Promise<Agenda> {
    return amendCalendarImpl(publisherPath, change);
  }

  /** See {@link PressApi.comingUp}. */
  @CallSecurity(PressApiCallers)
  public comingUp(nowMs: number, limit?: number): Promise<FrontEvent[]> {
    return comingUpImpl(nowMs, limit);
  }

}

/**
 * SubjectCatalogue — serves the `subject` documents (the floor build, D19).
 *
 * ⭐ A {@link DocumentCatalogue}: a subject is read per path, on use, and
 * forgotten on a write (the store's funnel tells it). It holds no roster and
 * warms nothing at boot — the subjects a person may read are found by
 * reading the tree (`DocumentApi.listOfKind`, filtered by the readers), and
 * one is named by its path or its leaf (`DocumentApi.findByKey`).
 *
 * It also keeps the follow / mute policy over the per-person store
 * (`SubjectSubscriberMixin`, keyed by path) — a subject's default is
 * followed, nothing muted.
 *
 * Not persisted itself; seed YAML is `{ class:
 * /platform/idea/catalogue/SubjectCatalogue, data: {} }`. Reached only
 * through `SubjectApi` (its logic singleton).
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import { DocumentApi } from '../../../api/document';
import { TrackedApi, type TrackedDeclaration } from '../../../api/tracked';
import { ParcelApi } from '../../../api/parcel';
import { SubscriptionApi } from '../../../api/subscription';
import { EventApi } from '../../../api/event';
import { Events } from '../../../lib/events';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import Subject, {
  SUBJECT_SURFACES,
  type SubjectData,
  type SubjectSurface,
  type SubjectSurfaceSettings,
  type ChatPin,
} from '../../../lib/forum/Subject';
import type { SubjectSubscription } from '../../../lib/forum/SubjectSubscriber';
import type Avatar from '../../../lib/character/Avatar';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

/**
 * Per-subject subscription state lives on the person via
 * {@link SubjectSubscriberMixin}; re-exported here for the callers that
 * import it from the catalogue.
 */
export type { SubjectSubscription };

/**
 * ⚠ **Every subcommand word of `subject`, `forum` and `chat`.** A subject's
 * leaf names it in any of those commands, and `chat`'s bare post is a
 * fallthrough — so a subject whose leaf is a subcommand word would be
 * unreachable by its leaf. A new subcommand that is not listed here
 * silently steals a name somebody could already have taken.
 */
const RESERVED_NAMES: ReadonlySet<string> = new Set([
  'anonymity',
  'children',
  'close',
  'edit',
  'flairs',
  'follow',
  'history',
  'join',
  'leave',
  'list',
  'lock',
  'make',
  'mature',
  'move',
  'mute',
  'on',
  'pin',
  'post',
  'posting',
  'promote',
  'read',
  'remove',
  'reply',
  'retract',
  'unlock',
  'unmute',
  'unpin',
  'vote',
  'who',
]);

/** A subject as the store holds it. */
interface ListedSubject {
  readonly path: string;
  readonly data: Record<string, unknown>;
}

/** The place of a subject on nobody's home ground (`/world/…`, `/compact/…`). */
export const NO_HOME = '';
/** The place that is all of them. */
export const EVERY_SUBJECT = '*';

export default class SubjectCatalogue extends DocumentCatalogue<Subject> {
  /**
   * A seeded reference catalogue the engine reads to answer *what exists in
   * the world* — readable from inside a circle like every catalogue.
   */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'subject';

  /**
   * ⭐ **Every subject, under whose home it lies in** (sweep-2 K18):
   * {@link NO_HOME}, a home's path, and {@link EVERY_SUBJECT}. Kept current by the
   * subject documents alone — filed, changed, struck, installed or wiped —
   * because a home a path lies in is the path's own fact. Who may READ one is
   * not here and never was: who asks for them ({@link listedAt}) asks the read
   * rule of each.
   */
  static readonly BY_HOME: TrackedDeclaration<unknown, readonly ListedSubject[]> = {
    name: 'subject.byHome',
    storage: 'values',
    feed: { kind: 'rows', under: [], kinds: ['subject'] },
    lifetime: 'relation',
    rebuild: async () => {
      const places = new Map<string, ListedSubject[]>();
      const add = (place: string, subject: ListedSubject): void => {
        const there = places.get(place);
        if (there === undefined) places.set(place, [subject]);
        else there.push(subject);
      };
      for (const doc of await DocumentApi.listOfKind('subject')) {
        const subject = { path: doc.getPath(), data: doc.getData() };
        const home = ParcelApi.selfHomeOwnerOf(`${subject.path}/`);
        add(EVERY_SUBJECT, subject);
        add(home?.kind === 'player' ? home.templatePath : NO_HOME, subject);
      }
      return [...places].map(([key, value]) => ({ key, value }));
    },
    readers: SecurityPolicies.FromClass(() => SubjectCatalogue),
  };

  /**
   * The subjects under `place` ({@link BY_HOME}'s keys), as their documents say.
   * The logic asks, and asks the read rule of each: nobody else is told what
   * lies in a home.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/SubjectLogic#SubjectLogic'))
  public async listedAt(place: string): Promise<readonly ListedSubject[]> {
    return (await TrackedApi.settled(SubjectCatalogue.BY_HOME, place)) ?? [];
  }

  /**
   * Forget `paths` (every subject when omitted) — the go-live of a subject
   * write or delete — and say so: a live record built from the old subject
   * (a channel's members, its title, whether it is closed) is stale now
   * (the forums /finalize audit, P35).
   */
  public override forget(paths?: readonly string[]): void {
    super.forget(paths);
    EventApi.emit(Events.SubjectChanged, paths === undefined ? {} : { paths: [...paths] });
  }

  /** Read a subject document's data into a {@link Subject} — and refuse a malformed one. */
  public parse(data: Record<string, unknown>, path: string): Subject {
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    if (!title) throw new Error(`subject ${path}: a title is required`);
    const rawSurfaces = data.surfaces;
    if (!rawSurfaces || typeof rawSurfaces !== 'object' || Array.isArray(rawSurfaces)) {
      throw new Error(`subject ${path}: surfaces must be a map`);
    }
    const surfaces: SubjectData['surfaces'] = {};
    for (const [key, raw] of Object.entries(rawSurfaces as Record<string, unknown>)) {
      if (!(SUBJECT_SURFACES as readonly string[]).includes(key)) {
        throw new Error(`subject ${path}: '${key}' is not a surface`);
      }
      const settings: SubjectSurfaceSettings = {};
      if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
        const anonymity = (raw as { anonymity?: unknown }).anonymity;
        if (anonymity !== undefined) {
          if (anonymity !== 'permitted' && anonymity !== 'forbidden') {
            throw new Error(`subject ${path}: anonymity is permitted or forbidden`);
          }
          settings.anonymity = anonymity;
        }
        const posting = (raw as { posting?: unknown }).posting;
        if (posting !== undefined) {
          if (key !== 'open-chat' || (posting !== 'open' && posting !== 'holder')) {
            throw new Error(`subject ${path}: posting is the open chat's, open or holder`);
          }
          settings.posting = posting;
        }
        const follow = (raw as { follow?: unknown }).follow;
        if (follow !== undefined) {
          if (key !== 'open-chat' || (follow !== 'everyone' && follow !== 'joined')) {
            throw new Error(`subject ${path}: follow is the open chat's, everyone or joined`);
          }
          settings.follow = follow;
        }
        const pins = (raw as { pins?: unknown }).pins;
        if (pins !== undefined) {
          if (key !== 'open-chat') throw new Error(`subject ${path}: only the open chat has pins`);
          settings.pins = parsePins(pins, path);
        }
      }
      surfaces[key as SubjectSurface] = settings;
    }
    if (data.children !== undefined && data.children !== 'holder' && data.children !== 'grant') {
      throw new Error(`subject ${path}: children is holder, grant, or absent`);
    }
    let flairs: string[] | undefined;
    if (data.flairs !== undefined) {
      if (!Array.isArray(data.flairs) || data.flairs.some((f) => typeof f !== 'string' || f.trim() === '')) {
        throw new Error(`subject ${path}: flairs is a list of words`);
      }
      flairs = [...new Set((data.flairs as string[]).map((f) => f.trim()))];
    }
    let closed: SubjectData['closed'];
    if (data.closed !== undefined) {
      if (data.closed === null || typeof data.closed !== 'object' || Array.isArray(data.closed)) {
        throw new Error(`subject ${path}: closed must be a map`);
      }
      const at = (data.closed as { continuesAt?: unknown }).continuesAt;
      closed = typeof at === 'string' && at !== '' ? { continuesAt: at } : {};
    }
    return new Subject(path, {
      title,
      ...(typeof data.description === 'string' && data.description !== ''
        ? { description: data.description }
        : {}),
      surfaces,
      ...(data.children === 'holder' || data.children === 'grant' ? { children: data.children } : {}),
      ...(flairs !== undefined && flairs.length > 0 ? { flairs } : {}),
      ...(closed !== undefined ? { closed } : {}),
      ...(data.wipedWithAccounts === true ? { wipedWithAccounts: true as const } : {}),
    });
  }

  /** The words a subject's leaf may not be. */
  public reservedNames(): ReadonlySet<string> {
    return RESERVED_NAMES;
  }

  // --- Subscription store (keyed by path) ---------------------------

  /**
   * A person's subscription to the subject at `path`: what they chose, else
   * `byDefault` — whether a reader who never chose follows it, which is the
   * subject's own to say ({@link Subject.isFollowedByDefault}).
   */
  public getSubscription(avatar: Avatar, path: string, byDefault: boolean): SubjectSubscription {
    const raw = avatar.getSubjectSubscription(path);
    if (!raw) return { followed: byDefault, mutedSurfaces: [] };
    return {
      followed: typeof raw.followed === 'boolean' ? raw.followed : byDefault,
      mutedSurfaces: Array.isArray(raw.mutedSurfaces) ? [...raw.mutedSurfaces] : [],
      ...(raw.level !== undefined ? { level: raw.level } : {}),
      ...(raw.forward === true ? { forward: true } : {}),
    };
  }

  public setSubscription(
    avatar: Avatar,
    path: string,
    next: Partial<SubjectSubscription>,
    byDefault: boolean,
  ): SubjectSubscription {
    const current = this.getSubscription(avatar, path, byDefault);
    const merged: SubjectSubscription = {
      followed: next.followed ?? current.followed,
      mutedSurfaces: next.mutedSurfaces ?? current.mutedSurfaces,
      ...((next.level ?? current.level) !== undefined ? { level: next.level ?? current.level } : {}),
      ...((next.forward ?? current.forward) === true ? { forward: true } : {}),
    };
    avatar.setSubjectSubscription(path, merged);
    // The person's own subject list carries `followed` (Post mode's Home
    // and Follow button): it re-reads now — a follow is on no ledger.
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.forum, avatar);
    return merged;
  }

  /** Follow / unfollow — one toggle tunes the person into every lit surface. */
  public follow(avatar: Avatar, path: string, followed: boolean): SubjectSubscription {
    return this.setSubscription(avatar, path, { followed }, followed);
  }

  /** Mute / unmute one surface without un-following. */
  public mute(
    avatar: Avatar,
    path: string,
    surface: SubjectSurface,
    muted: boolean,
    byDefault: boolean,
  ): SubjectSubscription {
    const set = new Set(this.getSubscription(avatar, path, byDefault).mutedSurfaces);
    if (muted) set.add(surface);
    else set.delete(surface);
    return this.setSubscription(avatar, path, { mutedSurfaces: [...set] }, byDefault);
  }
}

/** A chat's stored pins, refused when malformed (forums D19). */
function parsePins(raw: unknown, path: string): ChatPin[] {
  if (!Array.isArray(raw)) throw new Error(`subject ${path}: pins is a list`);
  return raw.map((p): ChatPin => {
    const pin = (p ?? {}) as Record<string, unknown>;
    const word = (k: string): string => (typeof pin[k] === 'string' ? (pin[k] as string) : '');
    if (!word('commandId') || typeof pin.at !== 'number' || !word('pinnedBy')) {
      throw new Error(`subject ${path}: a pin names its line, when, and who pinned it`);
    }
    return {
      commandId: word('commandId'),
      text: word('text'),
      ...(word('by') !== '' ? { by: word('by') } : {}),
      handle: word('handle'),
      at: pin.at,
      pinnedBy: word('pinnedBy'),
      pinnedByName: word('pinnedByName'),
    };
  });
}

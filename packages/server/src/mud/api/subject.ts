/**
 * SubjectApi — subjects at paths (the floor build, D18–D23).
 *
 * ⭐ *A subject is a place to talk, kept at a path like any paper; whoever
 * holds the path keeps the subject; posts are its record.* A subject is a
 * document of kind `subject`; its readers are the path's readers; making,
 * lighting, closing and setting who may open children are its holder's acts,
 * asked of the pen at the path (`DocumentApi.mayWrite`). The forum and chat
 * logic read every subject through here.
 *
 * Thin, security-gated forwarding shell: the logic lives in the
 * hot-reloadable {@link SubjectLogic} singleton at `/platform/idea/api/subject`.
 */

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import type { Stuff } from '../lib/stuff/Stuff';
import type Subject from '../lib/forum/Subject';
import type { ChatPin, SubjectData, SubjectSurface, SubjectSurfaceSettings } from '../lib/forum/Subject';
import type SubjectCatalogue from '../platform/idea/catalogue/SubjectCatalogue';
import type { Refusal } from '../lib/errors';
import { SubjectLogic } from '../platform/idea/api/SubjectLogic';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';

const LOGIC_PATH = '/platform/idea/api/subject';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/SubjectLogic', import.meta.url),
);

/** Resolve the HMR-able SubjectLogic singleton (sync). */
function logic(): SubjectLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'SubjectLogic',
      ) as typeof SubjectLogic | null) ?? SubjectLogic)(),
  );
}

/**
 * ⭐ The code that makes subjects for an institution (S20, P24): the
 * legislature's bills, a party's chat, a committee's channel. Nothing else
 * writes a subject without the pen.
 */
const FromSubjectMakers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/FloorLogic#FloorLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/PartyLogic#PartyLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/CompactLogic#CompactLogic'),
);

/** A subject's readers in one word — the path's readers mode. */
export type SubjectReaders = 'public' | 'private';

/**
 * A subject act's answer, worded by its reason row either way: the act done
 * (`path` is the subject it was done to) or refused.
 */
export type SubjectAnswer =
  | { ok: true; reason: string; facts: Record<string, unknown>; path: string }
  | { ok: false; reason: string; facts: Record<string, unknown> };

/** A subject named in a command (G3): the one it names, or why none. */
export type SubjectNamed =
  | { ok: true; subject: Subject }
  | { ok: false; reason: string; facts: Record<string, unknown> };

/**
 * ⭐ D219 (floor audit #8): who may read a subject by its path with no read
 * asked — a private subject's title would otherwise be anybody's. Each of
 * these asks its own reader or only names a path it already holds: the chat
 * catalogue, the forum source and logic, the card registry (a terminal's
 * privacy), the moderation logic (the place a sanction names), the
 * Compact's and the floor's logic (the subjects they make).
 */
const SubjectAtCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/catalogue/ChannelCatalogue'),
  SecurityPolicies.FromModule('/platform/idea/registry/ForumSubscriptionRegistry'),
  SecurityPolicies.FromModule('/platform/idea/registry/CardRegistry'),
  SecurityPolicies.FromModule('/platform/idea/api/ForumsLogic#ForumsLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/CompactLogic#CompactLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/FloorLogic#FloorLogic'),
);

export class SubjectApi {
  /** The subject at `path`, or null — read by the exact path, as any catalogued document (gated: {@link SubjectAtCallers}). */
  @CallSecurity(SubjectAtCallers)
  static async subjectAt(path: string): Promise<Subject | null> {
    return logic().subjectAt(path);
  }

  /**
   * ⭐ The subject a word names (G3): a word starting `/` is a path; else a
   * trailing part of one — its last word, or more (`moderators/bill-3`,
   * D154) — when that names one subject `actor` may read. Two or more is
   * `subject-ambiguous`, none `subject-not-found`.
   */
  static async resolve(actor: Stuff, word: string): Promise<SubjectNamed> {
    return logic().resolve(actor, word);
  }

  /**
   * ⭐ How `actor` names the subject at `path` in a hint they read (bodies
   * plan D155, the owner's G-B8): the shortest trailing part of its path
   * that no other subject they may read ends with — `bill-12` alone, or
   * `standing-act/bill-12` beside a `moderators/bill-12`. Worded for that
   * reader, at the time; never one reader's answer kept for another.
   */
  static async nameFor(actor: Stuff, path: string): Promise<string> {
    return logic().nameFor(actor, path);
  }

  /** Every subject `actor` may read, by path. */
  static async readableBy(actor: Stuff): Promise<Subject[]> {
    return logic().readableBy(actor);
  }

  /**
   * Every subject `person` may read, asked for them while they are not
   * acting — the rail's live subscription, re-read when the forum moves.
   * Gated to the forum source (it names somebody else's private subjects).
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/registry/ForumSubscriptionRegistry'))
  static async readableFor(person: Stuff): Promise<Subject[]> {
    return logic().readableFor(person);
  }

  /** The subjects directly under `path` that whoever is acting may read. */
  static async childrenOf(path: string): Promise<Subject[]> {
    return logic().childrenOf(path);
  }

  /**
   * May `actor` post on `subject`'s surface `on`? Its readers
   * (`not-board-member`); a closed subject refuses (`subject-is-closed`, with
   * its pointer), and so does a read-only chat to anyone but its holder
   * (`chat-read-only`). Null when they may.
   */
  static async mayPost(actor: Stuff, subject: Subject, on: SubjectSurface): Promise<Refusal | null> {
    return logic().mayPost(actor, subject, on);
  }

  /**
   * Those of `candidates` who may read `subject` — its audience (D22). Gated
   * to the chat catalogue (D219), which asks it of a channel's tuned-in
   * members only: it says who reads a private one.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/catalogue/ChannelCatalogue'))
  static async audienceOf(subject: Subject, candidates: readonly Stuff[]): Promise<Stuff[]> {
    return logic().audienceOf(subject, candidates);
  }

  /**
   * ⭐ The people who FOLLOW the subject at `path` (forums D8, the audit fix
   * wave): identity paths from the follower record each follow writes
   * ({@link SubjectLogic}'s one write), offline followers included — one
   * indexed read, never a walk of who is loaded. Only those who may read it
   * now: a public subject's every follower; a private one's whose body is
   * in the world and reads it (an offline follower of a private subject
   * waits for the person handle). Gated to the forum's notices and the
   * chat's own lines — it says who follows a private subject. `forwarding`
   * leaves only those who also want its lines in their inbox.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/catalogue/ChannelCatalogue'),
      SecurityPolicies.FromModule('/platform/idea/api/ForumsLogic#ForumsLogic'),
    ),
  )
  static async followersOf(path: string, forwarding = false): Promise<string[]> {
    return logic().followersOf(path, forwarding);
  }

  /** Whether `path` is read by everyone or only by its readers. */
  static async readersWord(path: string): Promise<SubjectReaders> {
    return logic().readersWord(path);
  }

  /**
   * `subject make <name | path>` (D18): a bare name in `actor`'s home, a path
   * anywhere `actor` holds the pen. Refused `subject-no-pen`,
   * `subject-exists`, `subject-reserved`.
   */
  static async make(actor: Stuff, nameOrPath: string): Promise<SubjectAnswer> {
    return logic().make(actor, nameOrPath);
  }

  /**
   * `forum on` / `chat on` (D21): light a surface on the subject `word` names
   * (its path, or its last word) — the pen at the subject's path.
   */
  static async light(
    actor: Stuff,
    word: string,
    surface: SubjectSurface,
    settings: SubjectSurfaceSettings = {},
  ): Promise<SubjectAnswer> {
    return logic().light(actor, word, surface, settings);
  }

  /** `subject children <subject> anyone|holder` — the holder's setting. */
  static async setChildren(actor: Stuff, word: string, who: string): Promise<SubjectAnswer> {
    return logic().setChildren(actor, word, who);
  }

  /** `subject close <subject> [<where it continues>]` — the holder's act. */
  static async close(actor: Stuff, word: string, continuesAt: string | null): Promise<SubjectAnswer> {
    return logic().close(actor, word, continuesAt);
  }

  /** `forum promote` (D23): a child subject `<parent>/<name>`, under the parent's children rule. */
  static async fork(actor: Stuff, parentPath: string, name: string): Promise<SubjectAnswer> {
    return logic().fork(actor, parentPath, name);
  }

  /**
   * `actor` lets `who` (a person by identity path, or a group ref) read
   * `path` — the holder's own act, in their own frame (`chat promote`'s
   * conversation members). False when refused.
   */
  static async allowReader(actor: Stuff, path: string, who: string): Promise<boolean> {
    return logic().allowReader(actor, path, who);
  }

  /**
   * ⭐ A subject made by the code that keeps it (S20): written at `path`
   * with no titleholder acting, and given its readers. Gated to the
   * legislature, the party and the committee logic.
   */
  @CallSecurity(FromSubjectMakers)
  static async makeFor(
    path: string,
    data: SubjectData,
    readers?: { mode: SubjectReaders; allow?: readonly string[] },
  ): Promise<Subject> {
    return logic().makeFor(path, data, readers);
  }

  /** Close a subject its maker keeps (a party's chat at disband). */
  @CallSecurity(FromSubjectMakers)
  static async closeFor(path: string): Promise<void> {
    return logic().closeFor(path);
  }

  /**
   * ⭐ Set a subject's chat pins (forums D19) — this logic's own write, so a
   * moderator whose seat reaches the channel pins without holding its pen
   * (the `fork` precedent). Gated to the chat catalogue, which asks who may
   * pin first.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/catalogue/ChannelCatalogue'))
  static async setChatPins(path: string, pins: readonly ChatPin[]): Promise<void> {
    return logic().setChatPins(path, pins);
  }

  /** The words a subject's leaf may not be. */
  static async reservedNames(): Promise<ReadonlySet<string>> {
    return logic().reservedNames();
  }

  static async catalogue(): Promise<SubjectCatalogue> {
    return logic().catalogue();
  }
}

SecurityApi.decorateApiClass(SubjectApi);

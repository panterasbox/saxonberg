/**
 * GroupApi — the grouping facade: a group kept at a path (paths D5 — the
 * pen at the path is its owner), and the providers' groups by ref.
 *
 * Stable caller-facing surface for chat's audience computation, the
 * group-DM-to-channel promotion path, and future consumers
 * (permission checks, targeting, effects).
 *
 * Thin forwarding shell: the registry-resolution + forwarding live in
 * the hot-reloadable {@link GroupLogic} singleton at `/platform/idea/api/group`,
 * reached synchronously via `StuffApi.singletonSync`; the state lives on
 * the pinned `/platform/idea/registry/GroupRegistry`. `dest /platform/idea/api/group` reloads it.
 */

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import type { Stuff } from '../lib/stuff/Stuff';
import type {
  GroupRef,
  GroupRole,
  GroupChangeHandle,
  GroupChangeListener,
} from '../lib/social/GroupProvider';
import { CallSecurity, TestOnly } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { Mixins } from '../lib/mixin';
import type GroupRegistry from '../platform/idea/registry/GroupRegistry';
import {
  GroupLogic,
  type GroupAct,
  type GroupHeld,
  type GroupListing,
} from '../platform/idea/api/GroupLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';

export type { GroupAct, GroupHeld, GroupListing };

const LOGIC_PATH = '/platform/idea/api/group';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/GroupLogic', import.meta.url)
);

/** Resolve the HMR-able GroupLogic singleton (sync). */
function logic(): GroupLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'GroupLogic'
      ) as typeof GroupLogic | null) ?? GroupLogic)()
  );
}

/**
 * Who writes a group's roll without the `group` verb: the content
 * installer (a pack's authored members, `pack staff`), the access registry
 * (the wizard and archwizard axis groups, through `wizard grant|revoke`) and
 * the employment logic (admission through a guild's ad adds the member to
 * its roll, paths D7; quitting the guild takes them off it — the roll is the
 * one list, W3c) and the wire harness's purge.
 */
const ROLL_WRITERS = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/PackLogic#PackLogic'),
  SecurityPolicies.FromModule('/platform/idea/registry/AccessRegistry'),
  SecurityPolicies.FromModule('/platform/idea/api/EmploymentLogic#EmploymentLogic'),
  // Closing an account (the under-13 answer, the wire purge) takes its
  // characters off every roll (front-page D15).
  SecurityPolicies.FromModule('/platform/idea/api/PlayerLogic#PlayerLogic'),
);

/** Who files a group the verb did not make: the installer and the access registry's axis groups. */
const GROUP_MAKERS = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/PackLogic#PackLogic'),
  SecurityPolicies.FromModule('/platform/idea/registry/AccessRegistry'),
);

/**
 * ⭐ Who reads a group's roll (finalize #7): the roll of a group kept at a
 * path is private to the path's readers (`group roster` asks that), so the
 * raw reads below — every member, a member's role, every group a person is
 * on — are the engine's, for the decisions it makes on them: title and
 * readers (access), the floor's and the court's counts, a hire's roll, a
 * board's audience, the attention rules, a person's resident groups, the
 * installer's and the harness's. Author code reads a roster through the
 * `group` verb's rule, never here.
 */
const ROLL_READERS = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/registry/AccessRegistry'),
  SecurityPolicies.FromModule('/platform/idea/api/AccessLogic#AccessLogic'),
  // How many could take money out of a ground's coffers, in the world or not.
  SecurityPolicies.FromModule('/platform/idea/api/BankingLogic#BankingLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/CompactLogic#CompactLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/ContractLogic#ContractLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/DiagnosticLogic#DiagnosticLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/EmploymentLogic#EmploymentLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/PackLogic#PackLogic'),
  // Closing an account finds the rolls its characters sit on (front-page D15).
  SecurityPolicies.FromModule('/platform/idea/api/PlayerLogic#PlayerLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/SocialLogic#SocialLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/VoteLogic#VoteLogic'),
  // A board asks whether the person in front of it is on its audience.
  SecurityPolicies.FromModule('/platform/thing/JobBoard'),
  // A person re-reads the groups they are on (`Contacts.refreshGroups`).
  SecurityPolicies.FromMixin(Mixins.Contacts),
);

export class GroupApi {
  /**
   * The members of the group `ref` names who are in the world. A ref that
   * starts `/` is a group at that path (paths D5); any other is a
   * provider's (`mql:` · `contacts:` · `party:`).
   */
  static async membersOf(ref: GroupRef): Promise<Stuff[]> {
    return logic().membersOf(ref);
  }

  /**
   * ⭐ Everyone on the group at `path` — identity paths, in the world or
   * not. The durable roll a vote counts and a report sizes; empty for no
   * group there.
   */
  @CallSecurity(ROLL_READERS)
  static async rollOf(path: string): Promise<string[]> {
    return logic().rollOf(path);
  }

  /** `memberKey`'s role in the group `ref` names: `admin` · `member` (a party's captain answers `owner`) · null. */
  @CallSecurity(ROLL_READERS)
  static async roleOf(
    memberKey: string,
    ref: GroupRef
  ): Promise<GroupRole | null> {
    return logic().roleOf(memberKey, ref);
  }

  /** Is `memberKey` (an identity path) on the group `ref` names? */
  @CallSecurity(ROLL_READERS)
  static async isMember(memberKey: string, ref: GroupRef): Promise<boolean> {
    return logic().isMember(memberKey, ref);
  }

  /**
   * What a line calls the group at `path` — its title (`the Moderators'
   * Guild`), else its path's leaf. Who is on it is not told.
   */
  static async nameOf(path: string): Promise<string> {
    return logic().nameOf(path);
  }

  /**
   * Every group kept at a path whose roster lists one of `keys` (a person's
   * characters, for the account-wide match — paths D5), by path, each once.
   */
  @CallSecurity(ROLL_READERS)
  static async groupsOf(keys: readonly string[]): Promise<GroupListing[]> {
    return logic().groupsOf(keys);
  }

  static async onMembershipChange(
    ref: GroupRef,
    cb: GroupChangeListener
  ): Promise<GroupChangeHandle> {
    return logic().onMembershipChange(ref, cb);
  }

  /**
   * Parse a `GroupRef` into `{ source, id }`: a path is `{ source: '/',
   * id: <the path> }`; anything else is split at its first colon. Pure
   * string parse — no registry access.
   */
  static parseRef(ref: GroupRef): { source: string; id: string } {
    return logic().parseRef(ref);
  }

  /**
   * Hard reference for callers that need the registry instance
   * directly — the contacts controllers use this to fire change
   * notifications after CRUD verbs.
   */
  static async registry(): Promise<GroupRegistry> {
    return logic().registry();
  }

  /**
   * Find-or-file the group at `path` (the installer's `requires.groups`
   * seam, and the access registry's axis groups). An existing group is
   * FOUND and never changed; a missing one is filed empty, with `init`'s
   * title and purpose. Who holds it is title over its path, granted by the
   * caller — never this. Returns the ref (the path) and whether it was made.
   */
  @CallSecurity(GROUP_MAKERS)
  static async ensureGroup(
    path: string,
    init: { title?: string; purpose?: string } = {},
  ): Promise<{ ref: GroupRef; created: boolean }> {
    return logic().ensureGroup(path, init);
  }

  /**
   * Ensure `memberKey` (an identity path) is on the group at `path` — as an
   * `admin` too when asked. Idempotent: false when nothing changed.
   */
  @CallSecurity(ROLL_WRITERS)
  static async ensureMember(
    path: string,
    memberKey: string,
    role: 'admin' | 'member',
  ): Promise<boolean> {
    return logic().ensureMember(path, memberKey, role);
  }

  /** Take `memberKey` off the group at `path`. False when they were not on it. */
  @CallSecurity(ROLL_WRITERS)
  static async dropMember(path: string, memberKey: string): Promise<boolean> {
    return logic().dropMember(path, memberKey);
  }

  /**
   * TEST-ONLY: put `memberKey` on the group at `path` (filing it when
   * absent) — the write `group add` makes, for the wire harness's
   * `wizard` / `committees:` login options, which stage a seat before any
   * pen holder is in the world (wizard-axis D13).
   */
  @TestOnly('Put a player on a group with `group add <group> <person>` as whoever holds its pen.')
  static async ensureMemberForTest(path: string, memberKey: string, role: 'admin' | 'member'): Promise<boolean> {
    await logic().ensureGroup(path, {});
    return logic().ensureMember(path, memberKey, role);
  }

  /* ── the `group` verb: the acting person from the context, the pen asked at the act ── */

  /**
   * The group a person typed — a path (`~/…` is their home), or the
   * shortest trailing part that names one of theirs (a bare name is their
   * own `~/groups/<name>` first). Refused by its row when none or several.
   */
  static async named(typed: string): Promise<GroupAct<{ path: string }>> {
    return logic().named(typed);
  }

  /**
   * Make a group: a bare name at `~/groups/<name>`, or a path where the
   * acting person holds the pen. Its maker is its first member; its holder is
   * whoever holds the pen there.
   */
  static async make(typed: string): Promise<GroupAct<{ path: string; shown: string }>> {
    return logic().make(typed);
  }

  /** Put `person` on the group at `path` — the pen's, or an admin's, to do. Players only. */
  static async add(path: string, person: Stuff): Promise<GroupAct<{ person: string; group: string }>> {
    return logic().add(path, person);
  }

  /** Take the member a person typed off the group at `path` — the pen's, or an admin's, to do. */
  static async remove(path: string, typedMember: string): Promise<GroupAct<{ person: string; group: string }>> {
    return logic().remove(path, typedMember);
  }

  /** Make a member an `admin` or a plain `member` — the pen's alone. `owner` is refused: the pen is the owner. */
  static async setRole(
    path: string,
    typedMember: string,
    role: string,
  ): Promise<GroupAct<{ person: string; group: string; role: string }>> {
    return logic().setRole(path, typedMember, role);
  }

  /** The roster of the group at `path`, for whoever may read it: the path's readers and the group's own people. */
  static async roster(
    path: string,
  ): Promise<GroupAct<{ shown: string; name: string; members: string[]; admins: string[] }>> {
    return logic().roster(path);
  }

  /** Disband the group at `path` — the pen's to do. */
  static async disband(path: string): Promise<GroupAct<{ shown: string }>> {
    return logic().disband(path);
  }

  /** Move the group at `path` to the sibling `newName` — the pen's to do at both ends. */
  static async rename(path: string, newName: string): Promise<GroupAct<{ from: string; to: string }>> {
    return logic().rename(path, newName);
  }

  /** The groups the acting person is on, an admin of, or holds at their home — by path, with their role. */
  static async mine(): Promise<GroupHeld[]> {
    return logic().mine();
  }
}

SecurityApi.decorateApiClass(GroupApi);

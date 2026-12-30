/**
 * ContactsMixin — per-Avatar named lists of other players / NPCs.
 *
 * The prototypical model-B GroupProvider source: membership is a facet
 * of an Avatar (the owner), not a primary entity with members. v1
 * surface: flat `Set` (concretely stored as `ContactEntry[]`) of
 * durable identifiers, with labels as derived views ("friends" /
 * "study-group" / "ignore" — just a string field on each entry).
 *
 * NOT for: persistent group membership independent of any one Avatar
 * (a `group` document at a path, through `GroupApi`); query-driven
 * membership (use the MQL provider); anything multi-character that
 * would need to be visible across the owner's siblings.
 *
 * Storage rule: entries are durable identifiers ONLY — `playerId` for
 * Avatars, `templatePath` for NPCs. The multi-character expansion
 * implied by "contacts add iffy friend" happens at the controller layer
 * (one entry per playerId of the resolved User). The "User" concept
 * never appears in the persisted shape.
 *
 * Privacy: members-of/role-of reads are owner-only — see
 * `ContactsGroupProvider.members`. Per-list visibility tuning is a
 * future refinement.
 *
 * ⭐ **The groups you belong to answer here too** (naming overhaul
 * D-B11, folded in review): a contact list and a group are both named
 * sets of people a person keeps, so both are relations of you (`~friends`,
 * `~bookclub`) through one contributor. The groups are a RESIDENT READ of
 * the `groups` records — read at session start (`refreshGroups`, from
 * `Avatar.enter`), kept current by each group's change hook, never
 * persisted and never deciding membership (`GroupApi` does). A body whose
 * session never starts (an NPC) holds none.
 */

import { Refusal } from '../errors';
import type { MixinConstructor, FieldMeta } from '../mixin';
import type { CommandContributions } from '../../api/command';
import { RelatingMixin, type HeldRelation, type RelatedSet } from '../relation/Relating';
import { StuffApi } from '../../api/stuff';
import { SecurityApi } from '../../api/security';
import { MixinApi } from '../../api/mixin';
import { PlayerApi } from '../../api/player';
import { MessageApi } from '../../api/message';
import { ReactionApi } from '../../api/reaction';
import type { Stuff } from '../stuff/Stuff';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { ExecutionContextApi } from '../../api/execution-context';
import { ProxyApi } from '../../api/proxy';
import type { GroupChangeHandle } from './GroupProvider';
import type { Sensing } from '../message/Sensor';
import type { MessageFrame } from '@saxonberg/types';

/** The longest list label kept. */
const LABEL_MAX = 200;
/** The most entries one person's contacts keep. */
const CONTACTS_MAX = 2_000;

/**
 * Per-entry source of provenance. `self` = added by the owner via
 * `contacts add`. The field reserves the future
 * faction-pushed-roster mechanism (e.g., `source: 'guild:gamma'` →
 * the entry is maintained by the guild and the owner can't remove it
 * individually). v1 always writes `'self'`.
 */
export type ContactSource = 'self' | string;

export interface ContactEntryAvatar {
  kind: 'avatar';
  /**
   * playerId of the target Avatar (the durable per-character identifier).
   * Stable across the avatar's name changes, character edits, etc.
   */
  playerId: string;
  label: string;
  source: ContactSource;
  /** ms-since-epoch timestamp captured at add time. */
  addedAt: number;
}

export interface ContactEntryNpc {
  kind: 'npc';
  /**
   * Template path of the target NPC (e.g.
   * `/world/terminus/city/university-avenue/agent/gus`). NPCs are
   * runtime clones; the template is the durable identifier.
   */
  templatePath: string;
  label: string;
  source: ContactSource;
  addedAt: number;
}

export type ContactEntry = ContactEntryAvatar | ContactEntryNpc;

/** One group kept at a path that you are on: its ref (the path), its name (the path's leaf) and who is in it. */
export interface ResidentGroup {
  ref: string;
  name: string;
  memberIds: readonly string[];
}

/** One player on your lists: who they are for good, what you call them, and their body while they are in the world. */
export interface ContactPerson {
  identity: string;
  /** The name you know them by, else the one they go by. */
  name: string;
  body: Stuff | null;
}

export interface Contacts {
  /** Re-read the groups this person belongs to (and listen to each). */
  refreshGroups(): Promise<void>;
  /** The groups this person belongs to, as last read. */
  residentGroups(): readonly ResidentGroup[];
  /** Append a contact entry. Duplicates (same kind+ref+label) are no-ops. */
  addContact(entry: ContactEntry): boolean;
  /**
   * Remove a contact entry by ref+label. Returns true if anything was
   * removed. For avatar entries, ref = playerId; for npc entries, ref
   * = templatePath.
   */
  removeContact(kind: ContactEntry['kind'], ref: string, label: string): boolean;
  /** Read entries filtered by label. Empty array when label has no entries. */
  contactsByLabel(label: string): readonly ContactEntry[];
  /** Distinct labels used by the owner. Sorted. */
  contactLabels(): string[];
  /** Bulk-remove every entry of the given label. Returns count removed. */
  clearContactLabel(label: string): number;
  /**
   * Rename every entry of `oldLabel` to `newLabel`. Returns count
   * relabeled. No-op if no entries have `oldLabel`.
   */
  renameContactLabel(oldLabel: string, newLabel: string): number;
  /** All stored entries (read-only snapshot). */
  allContacts(): readonly ContactEntry[];
  /**
   * ⭐ Is `speaker` on your `ignored` list (moderation-go-live D9)? Their
   * speech stops reaching you, and they are never told. Matched through
   * the speaker's OWN account — any character of theirs answers for an
   * entry for one — so an alt does not evade, and nothing about another
   * account is stored on yours.
   */
  ignores(speaker: Stuff): boolean;
  /**
   * Put one character on a list, or (`lift`) take them off it — what
   * `contacts ignore` and `contacts block` ask (D9). The answer says what changed:
   * `added`, `already` (on it before), `lifted`, `absent` (was not on it).
   */
  listPerson(label: string, playerId: string, lift?: boolean): ListOutcome;
  /**
   * ⭐ Is `sender` on your `blocked` list (D9)? Their DMs, their emotes
   * from elsewhere and their group-DM invitations do not reach you, and
   * to them it reads exactly as though you were not in the world. Matched
   * the way {@link Contacts.ignores} is.
   */
  blocks(sender: Stuff): boolean;
  /**
   * ⭐ Is `person` one of your contacts — on the list `label` when named,
   * on any list otherwise? A player matches by the character the entry
   * names (their `playerId`), anyone else by identity path. What
   * `privacy.* contacts` / `list:<name>` and `privacy.showStatus contacts+`
   * ask (privacy-holes N9).
   */
  keepsContact(person: Stuff, label?: string): boolean;
  /**
   * ⭐ The players on your lists, each once, in the world or not (the inbox
   * build): what a message to somebody signed out is addressed from. Off your
   * own entries, never a search of everybody; no body is loaded. An NPC is
   * left out, and so is a character no longer on record.
   */
  contactPeople(): Promise<ContactPerson[]>;
}

/** What {@link Contacts.listPerson} did. */
export type ListOutcome = 'added' | 'already' | 'lifted' | 'absent';

/**
 * The two lists that change DELIVERY rather than display (D9). Reserved:
 * each stands even empty, beside `friends` and `foes` (which are lenses).
 */
export const IGNORED_LIST = 'ignored';
export const BLOCKED_LIST = 'blocked';

/** Lists that stand even with nobody on them. */
const RESERVED_LISTS: ReadonlySet<string> = new Set(['friends', 'foes', IGNORED_LIST, BLOCKED_LIST]);

/**
 * Who may ask whether a person keeps someone as a contact (D93): the person
 * (a self-call, or acting), the system, and the profile reads.
 */
const KeepsContactCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.FromModule('/platform/idea/api/ProfileLogic#ProfileLogic'),
  SecurityPolicies.Custom((_caller, target) => {
    if (ExecutionContextApi.actingSystem() !== null) return true;
    const actor = ExecutionContextApi.getActor();
    return actor !== null && target !== null && ProxyApi.identityOf(actor) === ProxyApi.identityOf(target);
  }, 'ActingSelf'),
);

// mixin-order: outside PartyMemberMixin -- relationsFor, relatedBy, groupRefOf: this layer wraps the inner one's
// mixin-order: outside AetherHostMixin -- relationsFor, relatedBy: this layer wraps the inner one's
// mixin-order: outside SensorMixin -- filterMessage: a line from somebody you ignore is dropped before the sense gate is asked
// mixin-order: outside CommsMixin -- filterMessage: ignoring goes first, whatever the line could show
export function ContactsMixin<TBase extends MixinConstructor<Sensing>>(Base: TBase) {
  class ContactsMixin extends RelatingMixin(Base) implements Contacts {
    static _mixinName = 'ContactsMixin';

    /**
     * The hydrator round-trips `_contacts` by reflection. Entries are
     * structured objects (kind / ref-field / label / source / addedAt)
     * stored as plain JSON; this departs from the "scalars only"
     * default but mirrors the precedent set by `AliasMixin.aliases`
     * (a `Record<string, string|null>` stored directly). When richer
     * per-entry state appears, the upgrade path is a marshaller-backed
     * `Set<ContactEntry>` runtime.
     */
    static fieldMeta: FieldMeta = {
      _contacts: { persistent: true, runtimeState: true },
    };

    static commandContributions: CommandContributions = {
      // `group` rides alongside `contacts` here: both are personal-
      // list management verbs an animate Contacts-bearing being uses
      // to organize who-they-know. ContactsMixin is composed on every
      // Avatar, so this exposes `group` everywhere `contacts` is
      // exposed. NPCs that compose ContactsMixin in their own content
      // gain both verbs uniformly.
      self: ['platform/cmd/social/people/contacts.yaml', 'platform/cmd/social/gathering/group.yaml'],
      peers: [],
      environment: [],
    };

    /**
     * Persistent storage. Default `[]` matches the Alias.aliases
     * legacy-tolerant pattern — existing avatar docs without the
     * field hydrate cleanly.
     */
    _contacts: ContactEntry[] = [];

    addContact(entry: ContactEntry): boolean {
      const ref = refOf(entry);
      const exists = this._contacts.some(
        (e) =>
          e.kind === entry.kind &&
          refOf(e) === ref &&
          e.label === entry.label,
      );
      if (exists) return false;
      if (entry.label.length > LABEL_MAX) throw new Refusal('kept-too-long', { limit: LABEL_MAX });
      if (this._contacts.length >= CONTACTS_MAX) throw new Refusal('kept-full', { limit: CONTACTS_MAX });
      this._contacts.push(entry);
      return true;
    }

    /* ── fork/merge slice (sandbox Decision Q; epistemic) ──
     * Fork: the current list travels so `dm <friend>` resolves inside a
     * projection. Merge: entries the fork gained (people met in-circle)
     * union back — knowledge is identity-real; duplicates dedup via the
     * ordinary addContact guard. */

    @CallSecurity(SecurityPolicies.SelfOnly)
    forkSlice_Contacts(): unknown {
      return this._contacts.map((e) => ({ ...e }));
    }

    mergeSlice_Contacts(slice: unknown): void {
      if (!Array.isArray(slice)) return;
      for (const entry of slice as ContactEntry[]) {
        if (!entry || typeof entry !== 'object') continue;
        // ⭐ What does not fit is left behind, never thrown: this runs as a
        // person walks out of a circle, and a full list must not keep them in.
        if (this._contacts.length >= CONTACTS_MAX) return;
        this.addContact({ ...entry });
      }
    }

    removeContact(
      kind: ContactEntry['kind'],
      ref: string,
      label: string,
    ): boolean {
      const before = this._contacts.length;
      this._contacts = this._contacts.filter(
        (e) => !(e.kind === kind && refOf(e) === ref && e.label === label),
      );
      return this._contacts.length < before;
    }

    contactsByLabel(label: string): readonly ContactEntry[] {
      return this._contacts.filter((e) => e.label === label);
    }

    contactLabels(): string[] {
      const set = new Set<string>();
      for (const e of this._contacts) set.add(e.label);
      return [...set].sort();
    }

    clearContactLabel(label: string): number {
      const before = this._contacts.length;
      this._contacts = this._contacts.filter((e) => e.label !== label);
      return before - this._contacts.length;
    }

    renameContactLabel(oldLabel: string, newLabel: string): number {
      let n = 0;
      for (const e of this._contacts) {
        if (e.label === oldLabel) {
          e.label = newLabel;
          n++;
        }
      }
      return n;
    }

    allContacts(): readonly ContactEntry[] {
      return this._contacts;
    }

    /* ── ignore and block: two lists that change delivery (moderation-go-live D9) ── */

    public listPerson(label: string, playerId: string, lift = false): ListOutcome {
      if (lift) return this.removeContact('avatar', playerId, label) ? 'lifted' : 'absent';
      return this.addContact({ kind: 'avatar', playerId, label, source: 'self', addedAt: Date.now() })
        ? 'added'
        : 'already';
    }

    public ignores(speaker: Stuff): boolean {
      return this.lists(IGNORED_LIST, speaker);
    }

    /**
     * ⭐ Ignore goes first (moderation-go-live D9): a line from someone on
     * your `ignored` list is dropped before anything else asks about it — so
     * it is never recorded, never delivered — and nobody is told.
     * Everything else falls through unchanged.
     */
    protected filterMessage(frame: MessageFrame): MessageFrame | null {
      return this.ignoresSpeakerOf(frame) ? null : super.filterMessage(frame);
    }

    /**
     * Is this a communicative frame (speech, a channel line, a DM, an emote)
     * from somebody this person ignores? The speaker is the act's (the
     * reaction layer's line → speaker), else the frame's own `speaker` ref;
     * a line that names nobody — an anonymous channel post — names nobody
     * here either, so ignoring can never unmask one.
     */
    private ignoresSpeakerOf(frame: MessageFrame): boolean {
      if (this.contactsByLabel(IGNORED_LIST).length === 0) return false;
      if (frame.tags?.includes('audience:actor')) return false;
      if (!MessageApi.isCommunicative(frame.topic)) return false;
      const commandId = frame.meta?.commandId;
      // ⛔ A channel line names its speaker on its payload or not at all: the
      // act ring knows who posted an ANONYMOUS line, and reading it here would
      // drop that line for whoever ignores its author — unmasking by omission.
      const act =
        commandId !== undefined && frame.meta?.channelId === undefined
          ? ReactionApi.actInfo(commandId)
          : null;
      const ref = (frame.payload as { speaker?: { stuffId?: unknown } } | undefined)?.speaker;
      const speakerId = act?.subjectId ?? (typeof ref?.stuffId === 'string' ? ref.stuffId : null);
      if (speakerId === null) return false;
      const speaker = StuffApi.findById(speakerId);
      return speaker !== undefined && this.ignores(speaker);
    }

    public blocks(sender: Stuff): boolean {
      return this.lists(BLOCKED_LIST, sender);
    }

    /**
     * ⭐ Gated (privacy-holes D93): a probe of a private list. The person
     * themselves (a self-call — their own privacy read — or acting), the
     * system, and the profile reads that word a status or a list label.
     */
    @CallSecurity(KeepsContactCallers)
    public keepsContact(person: Stuff, label?: string): boolean {
      const entries = label === undefined ? this._contacts : this.contactsByLabel(label);
      if (entries.length === 0) return false;
      // The character the entry names — by their identity path's key, or
      // their playerId (never their account's other characters: a contact
      // is one character).
      const identity = person.getIdentityPath() ?? '';
      const ids = new Set<string>();
      if (identity.startsWith(`${AVATAR_IDENTITY_ROOT}/`)) ids.add(identity.slice(AVATAR_IDENTITY_ROOT.length + 1));
      if (PlayerApi.isAvatarStuff(person) && person.getPlayerId()) ids.add(person.getPlayerId());
      return entries.some((e) => (e.kind === 'avatar' ? ids.has(e.playerId) : e.templatePath === identity));
    }

    @CallSecurity(KeepsContactCallers)
    public async contactPeople(): Promise<ContactPerson[]> {
      const me = this as unknown as Stuff;
      const ids = new Set(this._contacts.flatMap((e) => (e.kind === 'avatar' ? [e.playerId] : [])));
      const people = await Promise.all(
        [...ids].map(async (playerId): Promise<ContactPerson | null> => {
          const identity = `${AVATAR_IDENTITY_ROOT}/${playerId}`;
          const known = MixinApi.isBeliefStore(me) ? me.knownNameOf(identity) : null;
          const name = known ?? (await PlayerApi.nameInFullOf(playerId));
          return name === null ? null : { identity, name, body: StuffApi.findByIdentityPath(identity)[0] ?? null };
        }),
      );
      return people.filter((p): p is ContactPerson => p !== null);
    }

    /**
     * Is `who` on the list `label`? A player matches by any character of
     * their account (their own `getUser().playerIds`, read off them — the
     * entry itself names one character); anyone else by identity path.
     * Asked on every delivery, so the empty list answers first.
     */
    private lists(label: string, who: Stuff): boolean {
      const entries = this.contactsByLabel(label);
      if (entries.length === 0) return false;
      if (who === (this as unknown as Stuff)) return false;
      const identity = who.getIdentityPath() ?? '';
      const ids = new Set<string>();
      if (identity.startsWith(`${AVATAR_IDENTITY_ROOT}/`)) {
        ids.add(identity.slice(AVATAR_IDENTITY_ROOT.length + 1));
      }
      if (PlayerApi.isAvatarStuff(who)) {
        ids.add(who.getPlayerId());
        // Read off somebody who may stand on the other side of a circle.
        for (const id of SecurityApi.projectAcross(who, undefined, () => who.getUser())?.playerIds ?? []) ids.add(id);
      }
      return entries.some((e) => (e.kind === 'avatar' ? ids.has(e.playerId) : e.templatePath === identity));
    }

    /* ── the groups you belong to, resident (D-B11) ── */

    /** The groups as last read — transient, never captured. */
    private _groups: ResidentGroup[] = [];
    /** One change subscription per group held. */
    private _groupHandles: GroupChangeHandle[] = [];
    /**
     * Set by `onDestruct`. ⚠ A refresh still awaiting when the body goes
     * would otherwise register listeners AFTER `onDestruct` cancelled the
     * old ones. Those leak, and they call into a destroyed body whose
     * methods answer `undefined` (soak lane, 2026-12-05: *"change listener
     * threw: … reading 'catch'"*). A plain field, because a destroyed host's
     * methods are inert.
     */
    private _groupsClosed = false;

    public residentGroups(): readonly ResidentGroup[] {
      return this._groups;
    }

    public async refreshGroups(): Promise<void> {
      const self = this as unknown as Stuff;
      const identity = self.getIdentityPath() ?? '';
      if (identity === '') return;
      // ⭐ The account-wide match (paths D5): a group lists one character's
      // identity path, and either character of the account is on it — the
      // keys asked are each character's, from the account's own playerIds.
      const keys = [identity];
      if (PlayerApi.isAvatarStuff(self)) {
        for (const id of self.getUser()?.playerIds ?? []) keys.push(`${AVATAR_IDENTITY_ROOT}/${id}`);
      }
      // Lazy: the Api reaches this mixin's host; a static import cycles.
      const { GroupApi } = await import('../../api/group');
      const rows = await GroupApi.groupsOf([...new Set(keys)]);
      this._groups = rows.map((g) => ({
        ref: g.path,
        name: g.path.slice(g.path.lastIndexOf('/') + 1),
        memberIds: [...g.members],
      }));
      for (const h of this._groupHandles) h.cancel();
      // ⭐⭐ #265: the listener calls `refreshGroups` on the HOST through one
      // bound reference that is a promise in every case — a method that
      // answers through the proxy (a destroyed host's, a shadow's) may
      // return anything, and `.catch` on `undefined` was the crash. It
      // awaits nothing it does not own: the refresh is fired and forgotten.
      const host = self as unknown as Contacts;
      const refresh = (): Promise<void> => Promise.resolve().then(() => host.refreshGroups());
      const handles = await Promise.all(
        this._groups.map((g) =>
          GroupApi.onMembershipChange(g.ref, () => {
            if (this._groupsClosed) return;
            void refresh().catch((err: unknown) =>
              console.warn(`ContactsMixin: could not re-read groups for ${identity}`, err),
            );
          }),
        ),
      );
      // The body went while the listeners were being registered.
      if (this._groupsClosed) {
        for (const h of handles) h.cancel();
        return;
      }
      this._groupHandles = handles;
    }

    /** Stop listening to every group — the body is going. */
    public onDestruct(): void {
      this._groupsClosed = true;
      for (const h of this._groupHandles) h.cancel();
      this._groupHandles = [];
      super.onDestruct();
    }

    /* ── relations (naming overhaul D-B5): each list and each group is `~<name>`, owner-only ── */

    /** ⭐ Your lists and your groups, each a relation — to you only. */
    public relationsFor(asker: Stuff | null): HeldRelation[] {
      const mine =
        asker === (this as unknown as Stuff)
          ? [
              ...this.contactLabels().map((label) => ({ name: label, meaning: `your list "${label}"` })),
              ...this._groups.map((g) => ({ name: g.name, meaning: `your group "${g.name}"` })),
            ]
          : [];
      return [...mine, ...super.relationsFor(asker)];
    }

    /** The people on the list named `name` who are in the world (to you only). */
    public relatedBy(name: string, asker: Stuff | null): RelatedSet[] {
      const below = super.relatedBy(name, asker);
      if (asker !== (this as unknown as Stuff)) return below;
      const sets: RelatedSet[] = [];
      const entries = this.contactsByLabel(name);
      if (entries.length > 0) {
        const ids = entries.map((e) => (e.kind === 'avatar' ? `${AVATAR_IDENTITY_ROOT}/${e.playerId}` : e.templatePath));
        sets.push({ name, meaning: `your list "${name}"`, members: residentOf(ids) });
      }
      const group = this._groups.find((g) => g.name === name);
      if (group !== undefined) {
        sets.push({ name, meaning: `your group "${name}"`, members: residentOf(group.memberIds) });
      }
      return [...sets, ...below];
    }

    /**
     * A list's durable group ref (`contacts:<you>:<label>`) — what `notify`
     * stores. `friends`, `foes`, `ignored` and `blocked` are reserved lists
     * and stand even empty.
     */
    public groupRefOf(name: string, asker: Stuff | null): string | null {
      const self = this as unknown as Stuff;
      if (asker === self && (this.contactsByLabel(name).length > 0 || RESERVED_LISTS.has(name))) {
        const playerId = self.getPlayerId();
        if (playerId) return `contacts:${playerId}:${name}`;
      }
      if (asker === self) {
        const group = this._groups.find((g) => g.name === name);
        if (group !== undefined) return group.ref;
      }
      return super.groupRefOf(name, asker);
    }
  }
  return ContactsMixin;
}

/** The player-avatar identity family a contact's `playerId` keys under (D17). */
const AVATAR_IDENTITY_ROOT = '/platform/agent/Avatar';

/** The bodies in the world for these identity paths, each once (an absent one is skipped). */
function residentOf(ids: readonly string[]): Stuff[] {
  const out: Stuff[] = [];
  for (const id of ids) {
    const s = StuffApi.findByIdentityPath(id)[0];
    if (s !== undefined && !out.includes(s)) out.push(s);
  }
  return out;
}

function refOf(e: ContactEntry): string {
  return e.kind === 'avatar' ? e.playerId : e.templatePath;
}

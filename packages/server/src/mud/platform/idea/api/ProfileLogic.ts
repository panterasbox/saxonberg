// ProfileLogic — the hot-reloadable logic singleton behind SocialApi.
// The single viewer-aware redaction seam for player inspection. (Doc
// comment on the class so @internal lands on the reflection, not the
// module.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type Avatar from '../../../lib/character/Avatar';
import { PlayerApi } from '../../../api/player';
import { MixinApi } from '../../../api/mixin';
import { RenownApi } from '../../../api/renown';
import { StandingApi } from '../../../api/standing';
import { AccessApi } from '../../../api/access';
import { CompactApi } from '../../../api/compact';
import { ShellApi } from '../../../api/shell';
import { SocialApi } from '../../../api/social';
import type { PersonTip, PresenceStatus } from '@saxonberg/types';
import { AVATAR_IDENTITY_PREFIX } from '../../../lib/character/Estate';
import { Band } from '../../../lib/standing/Band';
import type { PrivacyKind } from '../../../lib/social/Privacy';
import { SecurityApi } from '../../../api/security';
import { BankingApi } from '../../../api/banking';
import { ParcelApi } from '../../../api/parcel';
import { PerceptionApi } from '../../../api/perception';
import { StuffApi } from '../../../api/stuff';
import { TemplatePaths } from '../../../lib/paths';
import type ChannelCatalogue from '../catalogue/ChannelCatalogue';
import { CorpoApi } from '../../../api/corpo';
import { GrammarApi } from '../../../api/grammar';
import { DiagnosticApi } from '../../../api/diagnostics';
import type {
  ProfileCard,
  ProfileDigest,
  ProfileGlance,
  ProfileNameSurface,
  RosterRow,
} from '../../../api/social';

// Gated to the SocialApi facade — presence/profile reads fold into
// SocialApi (one navigable surface); this logic singleton stays separate
// for file size + HMR but is @internal.
const SocialApiCallers = SecurityPolicies.FromModule('/api/social#SocialApi'
);
/** The F2 viewer face (NotifyPolicy hosts) forwards here as the viewer. */
const ProfileViewerCallers = SecurityPolicies.AnyOf(
  SocialApiCallers,
  SecurityPolicies.AllOf(
    SecurityPolicies.FromMixin('NotifyPolicyMixin'),
    SecurityPolicies.SelfSubject(0),
  ),
);

/** A connected account younger than this reads as a "new arrival". */
const NEW_ARRIVAL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** Recent deeds shown on another player's recognized card. */
const CARD_DEED_LIMIT = 5;

/** The durable standing key — the template path the faucets re-key to. */
function subjectIdOf(target: Stuff): string {
  return target.getIdentityPath() ?? target.stuffId;
}

/** The stable per-target roster/card key. */
function handleOf(target: Stuff): string {
  return target.getIdentityPath() ?? target.stuffId;
}

/**
 * ⭐ The address a viewer may TYPE for a player — `@<their id>` (naming
 * overhaul D-B6: nobody can type an id they cannot see). Undefined for a
 * non-player, and for a disguise that masks who they are (the id would
 * unmask them).
 */
function addressOf(viewer: Stuff, target: Stuff): string | undefined {
  if (!PlayerApi.isAvatarStuff(target)) return undefined;
  return maskedFrom(viewer, target) ? undefined : `@${target.getPlayerId()}`;
}

/**
 * ⭐ The key of a row about somebody a disguise hides: this row's own, and
 * nobody's (sweep-2 D211). Their identity path is their id, and a key kept from
 * one row to the next would say that the hooded figure is who *Alice* was a
 * minute ago — so it is good for the list it came in and no longer
 * (`PresenceLogic` sends a list afresh where such a row could be in it).
 */
function veiledHandle(): string {
  return `veiled:${SecurityApi.uuid()}`;
}

/** Does a disguise hide from `viewer` who `target` is? Nobody is masked from themself. */
function maskedFrom(viewer: Stuff, target: Stuff): boolean {
  return viewer.stuffId !== target.stuffId && MixinApi.isDisguisable(target) && !!target.getDisguise()?.masksIdentity;
}

/**
 * Where the person is connecting from, off their own body's line — read across
 * a circle's boundary, as the rest of a row about them is.
 */
function countryOf(person: Avatar): string | undefined {
  return SecurityApi.projectAcross(person, undefined, () => person.getConnectionCountry());
}

/** Map a regard scalar to a qualitative line, or undefined when neutral. */
function regardWord(regard: number): string | undefined {
  if (regard > 0) return 'You regard them warmly.';
  if (regard < 0) return 'You regard them coldly.';
  return undefined;
}

/** The label of the first of `holder`'s lists that keeps `person`, if any. */
function contactLabelFor(holder: Stuff, person: Stuff): string | undefined {
  if (!MixinApi.isContacts(holder)) return undefined;
  return holder.contactLabels().find((label) => holder.keepsContact(person, label));
}

/**
 * Does `target` show `kind` to whoever is reading now (privacy-holes D8)? An
 * authored character is public; a player answers by their setting; a player
 * body that keeps no settings shows nothing.
 */
function shows(target: Stuff, kind: PrivacyKind): boolean {
  if (target.getPlayerId() === null) return true;
  const key = target.getIdentityPath();
  if (key !== null && AccessApi.isReader([key])) return true;
  return MixinApi.isPrivacy(target) && target.showsTo(kind);
}

/**
 * Is `target` the viewer themself? One person may be at two bodies — worn in a
 * circle, their own waits outside — and read their own line in `who` as a
 * stranger's.
 */
function isOneself(viewer: Stuff, target: Stuff): boolean {
  if (viewer.stuffId === target.stuffId) return true;
  const who = viewer.getIdentityPath();
  return PlayerApi.isAvatarIdentityPath(who ?? '') && who === target.getIdentityPath();
}

/**
 * ⭐ Could `viewer` have seen `body` named on a line — the bound on a
 * `#<id>` person tip (the forums /finalize audit)? Themself; someone they
 * perceive; or someone on a channel's live record they are on too (both
 * persons' own listings, never a walk of the world — P36). ⚠ A direct
 * message's sender is none of these: its tip answers nothing until the
 * conversation keeps who it is with (the person handle's).
 */
async function mayHaveSeenNamed(viewer: Stuff, body: Stuff): Promise<boolean> {
  if (isOneself(viewer, body)) return true;
  if (PerceptionApi.perceives(viewer, body)) return true;
  const a = viewer.getPlayerId();
  const b = body.getPlayerId();
  if (a === null || b === null) return false;
  const channels = StuffApi.findByTemplatePath<ChannelCatalogue>(TemplatePaths.channelCatalogue);
  return channels !== null && channels !== undefined && (await channels.sharesChannel(a, b));
}

/**
 * ProfileLogic — the hot-reloadable logic singleton behind
 * {@link SocialApi}.
 *
 * Lives at `/platform/idea/api/profile` (a stateless `Stuff` singleton, no backing
 * `Template`); `SocialApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Stateless by construction — every method is
 * derive-on-read over the substrate Apis.
 *
 * @internal
 */
@Unshadowable
export class ProfileLogic extends ApiLogic {
  /** See {@link SocialApi.composeRow}. */
  @CallSecurity(ProfileViewerCallers)
  public composeRow(viewer: Stuff, target: Stuff, asSeen = false): RosterRow {
    // The roster row IS the per-viewer projection of a person — the
    // same category as naming, and the same read aperture.
    return SecurityApi.projectAcross(viewer, target, () =>
      this.composeRowImpl(viewer, target, asSeen),
    this);
  }

  /**
   * ⭐ Synchronous (crowded-rooms D17): nothing in a row awaits, and a
   * roster of thirty composed in ONE synchronous frame walks each place's
   * light once under `holdLightSteady` — an `await` per row walked it
   * thirty times, a quarter of a login into a crowd.
   *
   * ⭐⭐ A list of who is online is not a look at them (sweep-2 review):
   * somebody the viewer recognizes is named wherever they stand, in the dark
   * too. A stranger reads as a look reads them, and so does anybody under a
   * disguise that hides who they are — known or not, and never as recognized.
   * `asSeen` is the list that IS a look, at the room (`who --here`): it names
   * nobody the viewer could not make out there.
   */
  private composeRowImpl(
    viewer: Stuff,
    target: Stuff,
    asSeen: boolean,
  ): RosterRow {
    const self = isOneself(viewer, target);
    const veiled = !self && maskedFrom(viewer, target);
    const recognized = self || (!veiled && MixinApi.isBeliefStore(viewer) && viewer.recognizes(target));
    const known = recognized && !self && !asSeen && MixinApi.isBeliefStore(viewer) ? viewer.knownNameOf(handleOf(target)) : null;
    const row: RosterRow = {
      handle: veiled ? veiledHandle() : handleOf(target),
      header: self ? target.getPresentation() : (known ?? target.describeFor(viewer)),
      recognized,
    };
    if (veiled) row.veiled = true;
    const address = addressOf(viewer, target);
    if (address) row.address = address;
    if (!veiled && PlayerApi.isAvatarStuff(target)) {
      const country = countryOf(target);
      if (country) row.country = country;
    }
    // Omit the unremarkable `active` default from a row; surface only a
    // notable (idle / engaged / reconnecting) status, gated by disclosure.
    const status = this.statusForViewer(viewer, target);
    if (status && status !== 'active') row.status = status;
    return row;
  }

  /** See {@link SocialApi.composeCard}. */
  @CallSecurity(ProfileViewerCallers)
  public async composeCard(viewer: Stuff, target: Stuff): Promise<ProfileCard> {
    const self = isOneself(viewer, target);
    // ⭐ An author reads the character standing in their extent whole (D5).
    const authored = self ? null : await this.authoredExtent(viewer, target);
    // ⭐⭐ Under a disguise that hides who they are, nothing on the card is about
    // WHO (sweep-2 D211): knowing them did not see through the hood in the
    // header, and the name, bio, deeds, standing, and the reader's own notes on
    // them said it below.
    const veiled = !self && authored === null && maskedFrom(viewer, target);
    const recognized =
      self || authored !== null || (!veiled && MixinApi.isBeliefStore(viewer) && viewer.recognizes(target));
    const card: ProfileCard = {
      handle: veiled ? veiledHandle() : handleOf(target),
      header: self
        ? target.getPresentation()
        : target.describeFor(viewer),
      isSelf: self,
      recognized,
    };
    const address = addressOf(viewer, target);
    if (address) card.address = address;

    // --- Account / world facts — always shown, but for somebody veiled
    // (Avatar-only): in a small realm a country is a name (sweep-2 D233) ---
    if (!veiled && PlayerApi.isAvatarStuff(target)) {
      const country = countryOf(target);
      if (country) card.country = country;
      const createdAt = target.getUser()?.createdAt;
      if (createdAt && Date.now() - createdAt.getTime() < NEW_ARRIVAL_WINDOW_MS) {
        card.newness = 'new-arrival';
      }
    }
    const status = this.statusForViewer(viewer, target);
    if (status) card.status = status;

    // --- Physical / observable — disguise-aware, NOT raw getters when a
    // disguise masks the body (the header / salient string carries it). ---
    const disguise = MixinApi.isDisguisable(target)
      ? target.getDisguise()
      : null;
    const masked = !self && !!disguise?.masksIdentity;
    if (!masked) {
      if (MixinApi.isOrganism(target)) {
        const common = target.getSpecies()?.getCommonNames()[0];
        if (common) card.species = common;
        const stage = target.getLifecycleState();
        if (stage) card.ageStage = stage;
        // ⚠ Inside the organism narrow, not beside it — `Sexed` is
        // retired and sex is a facet of being an organism now, so the
        // read needs `isOrganism` to have narrowed `target` first.
        const sex = target.getSex();
        if (sex) card.sex = sex;
      }
      if (MixinApi.isGendered(target)) {
        card.pronouns = String(target.getPronouns());
      }
    }
    // The line they wrote about themself is about who they are too.
    if (!veiled && MixinApi.isStatus(target)) {
      const flavor = target.getStatus();
      if (flavor) card.flavor = flavor;
    }

    // --- Persona — recognition-gated (omitted entirely for a stranger) ---
    if (recognized) {
      if (MixinApi.isNamed(target)) {
        const name = target.getName();
        if (name) {
          const ns: ProfileNameSurface = { name };
          const honorific = target.getHonorific();
          if (honorific) ns.honorific = honorific;
          const surname = target.getSurname();
          if (surname) ns.surname = surname;
          const suffix = target.getNameSuffix();
          if (suffix) ns.suffix = suffix;
          const alternates = target
            .getAlternateNames()
            .map((a) => a.value)
            .filter((v) => v.length > 0);
          if (alternates.length) ns.alternates = alternates;
          card.nameSurface = ns;
        }
      }
      if (MixinApi.isPersona(target)) {
        const bio = target.getBio();
        if (bio) card.bio = bio;
      }
      // ⭐ The prologue and deeds are the subject's history: a second
      // condition beside recognition, never a replacement (D8).
      if (shows(target, 'history')) {
        const chronicle = await this.chronicleFor(target);
        if (chronicle) card.chronicle = chronicle;
      }
    }

    // --- Renown + competence: each shown by the subject's own setting (D8) ---
    const subjectId = subjectIdOf(target);
    if (!veiled && shows(target, 'renown')) {
      card.renownBand = Band.fromScalar(RenownApi.renownOf(subjectId)).name;
    }
    const competence =
      !veiled && MixinApi.isAdvancing(target) && shows(target, 'competence')
        ? await target.competenceBands()
        : [];
    if (competence.length) {
      card.competenceBands = competence.map((b) => ({
        discipline: b.discipline,
        band: b.band,
      }));
    }

    // --- Self-only digest, or observer-owned annotations ---
    if (self) {
      card.digest = await this.selfDigest(target, subjectId);
      const compact = await this.compactOf(target);
      if (compact) card.compact = compact;
      card.glance = await this.glanceFor(target, 'your', 'you');
    } else if (!veiled) {
      if (authored !== null) {
        card.authored = { extent: authored };
        card.glance = await this.glanceFor(target, GrammarApi.possessive(target), GrammarApi.pronoun(target, 'obj'));
      }
      const label = contactLabelFor(viewer, target);
      if (label) card.yourLabel = label;
      const word = regardWord(
        MixinApi.isBeliefStore(viewer) ? viewer.regardFor(target) : 0,
      );
      if (word) card.yourRegard = word;
    }
    return card;
  }

  /**
   * See {@link NotifyPolicy.composePersonTip} — who someone is, at tooltip
   * size (forums W11). `who` is a player's identity path or `#<stuffId>` of
   * a body a line names; `null` for anyone else.
   *
   * ⭐⭐ Every read is keyed and already kept (P34–P36) — the cost is the
   * answer's, never the world's:
   *  - the body: `PlayerApi.findAvatarByPlayerId` / `StuffApi.findById`
   *    (one map get each); absent → the asker's own memory alone;
   *  - the relationship: the asker's OWN contacts (their list) and their
   *    acquaintance belief (`knownNameOf`, one keyed recall);
   *  - the card facts `score` shows a stranger, off the live body's fields;
   *  - the account's age: the body's own user record, held in memory;
   *  - standing: the renown aggregate's cached read and the competence
   *    digest's cache — never a fold, never a ledger walk.
   * ⚠ Dropped for cost: card facts and account age for someone NOT in the
   * world (a stored record has no privacy or disguise seam to ask, and
   * offline people are the person handle's).
   */
  @CallSecurity(ProfileViewerCallers)
  public async personTip(viewer: Stuff, who: string): Promise<PersonTip | null> {
    // The relationship is the asker's own: only the asker may ask it.
    AccessApi.requireActor(viewer);
    const byLine = who.startsWith('#');
    let body: Stuff | null = null;
    if (byLine) {
      const found = StuffApi.findById(who.slice(1));
      body = found && PlayerApi.isAvatarStuff(found) ? found : null;
      // ⭐ A body by its id only when the asker could have seen it named
      // (the forums /finalize audit): in their sight, or a speaker on a
      // channel they are both on. Anyone else is nobody to this asker.
      if (body === null || !(await mayHaveSeenNamed(viewer, body))) return null;
    } else if (PlayerApi.isAvatarIdentityPath(who)) {
      body = PlayerApi.findAvatarByPlayerId(who.slice(AVATAR_IDENTITY_PREFIX.length)) ?? null;
    } else {
      return null;
    }
    const identity = body?.getIdentityPath() ?? who;
    const self = body !== null ? isOneself(viewer, body) : viewer.getIdentityPath() === identity;
    const masked =
      !self && body !== null && MixinApi.isDisguisable(body) && !!body.getDisguise()?.masksIdentity;
    if (masked) {
      // ⚠ A disguise that hides who they are: a line's speaker is told only
      // as they look; a name (a mention) must not tie the disguise to them.
      return byLine && body !== null
        ? { name: body.describeFor(viewer), relation: { kind: 'stranger' }, here: true }
        : { name: null, relation: this.relationTo(viewer, identity), here: false };
    }
    const relation: PersonTip['relation'] = self ? { kind: 'self' } : this.relationTo(viewer, identity);
    if (body === null) {
      const known = MixinApi.isBeliefStore(viewer) ? viewer.knownNameOf(identity) : null;
      return { name: known, relation, here: false };
    }
    // ⭐ Who you know is named in full (forums W12) — yourself, or someone
    // whose own name you know; a stranger as they look.
    const known = !self && MixinApi.isBeliefStore(viewer) ? viewer.knownNameOf(identity) : null;
    const full = MixinApi.isNamed(body) && body.getName() ? body.getNameInFull() : null;
    const tip: PersonTip = {
      name: full !== null && (self || (known !== null && MixinApi.isNamed(body) && known === body.getName()))
        ? full
        : self ? body.getPresentation() : body.describeFor(viewer),
      relation,
      here: true,
    };
    const physical: string[] = [];
    if (MixinApi.isOrganism(body)) {
      const common = body.getSpecies()?.getCommonNames()[0];
      if (common) physical.push(common);
      const sex = body.getSex();
      if (sex) physical.push(sex);
    }
    if (MixinApi.isGendered(body)) physical.push(String(body.getPronouns()));
    if (MixinApi.isOrganism(body)) {
      const stage = body.getLifecycleState();
      if (stage) physical.push(stage);
    }
    if (physical.length) tip.physical = physical;
    const facts: string[] = [];
    if (PlayerApi.isAvatarStuff(body)) {
      const country = countryOf(body);
      if (country) facts.push(`From ${country}`);
      const createdAt = body.getUser()?.createdAt;
      if (createdAt && Date.now() - createdAt.getTime() < NEW_ARRIVAL_WINDOW_MS) tip.joinedAt = createdAt.getTime();
    }
    const status = this.statusForViewer(viewer, body);
    if (status && status !== 'active') facts.push(status);
    if (facts.length) tip.facts = facts;
    const standing: string[] = [];
    if (shows(body, 'renown')) standing.push(`renown: ${Band.fromScalar(RenownApi.renownOf(subjectIdOf(body))).name}`);
    const bands = MixinApi.isAdvancing(body) && shows(body, 'competence') ? (body.competenceDigestCached() ?? []) : [];
    if (bands.length) standing.push(`skilled: ${bands.map((b) => `${b.discipline} (${b.band})`).join(', ')}`);
    if (standing.length) tip.standing = standing;
    return tip;
  }

  /**
   * The asker's relationship to the person at `identity` — off the asker's
   * OWN records: the first of their lists that keeps that character, else
   * whether they know a name for them. Bounded by the asker's list.
   */
  private relationTo(viewer: Stuff, identity: string): PersonTip['relation'] {
    if (MixinApi.isContacts(viewer) && identity.startsWith(AVATAR_IDENTITY_PREFIX)) {
      const playerId = identity.slice(AVATAR_IDENTITY_PREFIX.length);
      const labels = viewer
        .allContacts()
        .filter((e) => e.kind === 'avatar' && e.playerId === playerId)
        .map((e) => e.label)
        .sort();
      if (labels[0] !== undefined) return { kind: 'contact', label: labels[0] };
    }
    if (MixinApi.isBeliefStore(viewer) && viewer.knownNameOf(identity) !== null) return { kind: 'introduced' };
    return { kind: 'stranger' };
  }

  /**
   * ⭐ The extent `viewer` authors that `target` stands in, when `target` is
   * an authored character (first-hour D5): the holder of the title COVERING
   * the place it stands in, as a writer of templates there — not any
   * ancestor's. A player is never read this way (checked first).
   */
  private async authoredExtent(viewer: Stuff, target: Stuff): Promise<string | null> {
    // The whole sheet is the reader's authority: they must be who is reading.
    AccessApi.requireActor(viewer);
    if (target.getPlayerId() !== null || !target.isAgent()) return null;
    const chain = MixinApi.isContainable(target) ? target.getContainerChain() : [];
    const place = chain.find((x) => x.isPlace()) ?? null;
    const at = place?.getTemplatePath() ?? null;
    if (at === null) return null;
    if (!(await AccessApi.canAtPath(viewer, 'write-template', at))) return null;
    return (await ParcelApi.coveringParcelOf(at))?.extent ?? at;
  }

  /** ⭐ Is this body the account's Compact character, and if not, who is (first-hour W1)? */
  private async compactOf(target: Stuff): Promise<ProfileCard['compact'] | null> {
    const view = await CompactApi.compactCharacterOf(target);
    if (view === null) return null;
    return view.playerId === target.getPlayerId()
      ? { isCompact: true }
      : { isCompact: false, name: view.name };
  }

  /**
   * ⭐ The glance (first-hour W1) — Body · Carrying · Money · Work, each a
   * read of a system that already says it: the body's words, the hands and
   * the bags the body carries, the coin on it and its accounts' balances
   * (the bank's reads, which refuse a player's money to anyone else), and
   * its seats.
   */
  private async glanceFor(target: Stuff, possessive: string, them: string): Promise<ProfileGlance> {
    const { Creature } = await import('../../../lib/creature/Creature');
    const glance: ProfileGlance = {
      body: target instanceof Creature ? target.bodyWords() : [],
      hands: [],
      holders: [],
      load: MixinApi.isLoadBearing(target) ? target.burdenBand() : 'none',
      coin: null,
      accounts: [],
      work: [],
      possessive,
      them,
    };
    if (MixinApi.isCarrying(target)) {
      // Each hand in a person's words, with what it holds; a two-handed
      // grip is one thing, told once.
      const told = new Set<string>();
      glance.hands = target.handSlots().map((slot) => {
        const thing = [...target.getOccupants(slot)][0] ?? null;
        const fresh = thing !== null && !told.has(thing.stuffId);
        if (thing !== null) told.add(thing.stuffId);
        return { slot: target.slotWord(slot), holds: fresh ? thing.getPresentation() : null };
      });
      glance.holders = target.carriedHolders().map((h) => {
        const seen = PerceptionApi.visibleContentsOf(target, h);
        return { holder: h.getPresentation(), count: seen.shut ? h.getContents().length : seen.carried.length };
      });
    }
    const coin = BankingApi.cashOnHand(target);
    glance.coin = coin.minor > 0 ? coin : null;
    const key = target.getIdentityPath();
    for (const id of key ? await BankingApi.accountIdsOf(key) : []) {
      glance.accounts.push({ bank: await this.bankName(id), balance: BankingApi.balanceOf(id) });
    }
    glance.work = await this.workOf(target);
    return glance;
  }

  /** A bank's name: the corpo behind it, else its branch, else *the bank* (R7). */
  private async bankName(accountId: string): Promise<string> {
    const corpo = await BankingApi.corpoKeyOf(accountId);
    const label = corpo ? CorpoApi.getCorpo(corpo)?.label : undefined;
    if (label) return label;
    const custodian = await BankingApi.custodianOf(accountId);
    const branch = custodian ? BankingApi.branchOf(custodian) : null;
    return branch ? branch.getPresentation() : 'the bank';
  }

  /** Every seat held: jobs as *position at house*, then Compact offices by title (D6). */
  private async workOf(target: Stuff): Promise<ProfileGlance['work']> {
    const work: ProfileGlance['work'] = [];
    if (MixinApi.isEmployed(target)) {
      for (const e of target.getActiveEmployments()) {
        // An employer loads on use; one that will not load is left out, and said.
        const house = await StuffApi.singleton(e.organizationPath).catch(async (err: unknown) => {
          await DiagnosticApi.record({
            path: e.organizationPath,
            severity: 'error',
            message: `score could not load an employer — ${err instanceof Error ? err.message : String(err)}`,
            stack: err instanceof Error ? (err.stack ?? null) : null,
          });
          return null;
        });
        if (!house || !MixinApi.isOrganization(house)) continue;
        const seat = house.getPosition(e.positionKey);
        work.push({
          kind: 'job',
          position: seat?.noun ?? seat?.label ?? e.positionKey,
          at: house.label(),
        });
      }
      // ⭐ A guild membership is the roll's group alone (paths W3c).
      for (const m of await target.getMemberships()) {
        const house = await StuffApi.singleton(m.organization).catch(() => null);
        if (!house || !MixinApi.isOrganization(house)) continue;
        const seat = house.getPosition(m.position);
        work.push({ kind: 'job', position: seat?.noun ?? seat?.label ?? m.position, at: house.label() });
      }
    }
    for (const key of await CompactApi.officesOf(target)) {
      const office = await CompactApi.office(key);
      work.push({ kind: 'office', title: office?.getDisplayName() ?? key });
    }
    return work;
  }

  /**
   * The granular presence status a viewer may see for a target, gated by
   * the target's `privacy.showStatus`. Bare online is always public (the
   * card/row existing); the word is the gated detail. Self always sees it.
   * Non-avatar targets carry no session status.
   */
  private statusForViewer(
    viewer: Stuff,
    target: Stuff
  ): PresenceStatus | undefined {
    if (!PlayerApi.isAvatarStuff(target)) return undefined;
    const status = target.presenceStatus();
    if (isOneself(viewer, target)) return status;
    const pref =
      ShellApi.resolveSetting<string>(target, 'privacy.showStatus') ?? 'anyone';
    if (pref === 'anyone') return status;
    // `contacts+`: only viewers the target keeps as a contact see the word.
    if (MixinApi.isContacts(target) && target.keepsContact(viewer)) return status;
    return undefined;
  }

  /** Chronicle prologue (claims) + recent deeds for a recognized card. */
  private async chronicleFor(
    target: Stuff
  ): Promise<{ prologue?: string; deeds: string[] } | undefined> {
    if (!MixinApi.isPersona(target)) return undefined;
    const entries = await target.chronicleEntries();
    if (!entries.length) return undefined;
    const claims = entries.filter((e) => e.kind === 'claim');
    const deeds = entries.filter((e) => e.kind === 'deed');
    const prologue = claims.map((c) => c.text).join(' ') || undefined;
    const deedLines = deeds
      .slice(-CARD_DEED_LIMIT)
      .map((d) => d.text)
      .filter((t) => t.length > 0);
    if (!prologue && !deedLines.length) return undefined;
    return { ...(prologue ? { prologue } : {}), deeds: deedLines };
  }

  /** The four-measure standing digest, empty lines hidden. */
  private async selfDigest(
    target: Stuff,
    subjectId: string
  ): Promise<ProfileDigest> {
    // ⚠ Through the shared host seam — see StandingController. It
    // answers `unresolved` when the account cannot be resolved; the
    // digest then OMITS make rather than reporting the per-character
    // figure under an account-level label. ⭐ On a body that is not the
    // account's Compact character it names where the figures are — this
    // digest is the owner's own (another player's view never carries it,
    // so the account's other characters stay unlinked; D13).
    // ⭐ Play is the account's too (standing plan W1): both chambers read
    // through the same seam and are shown on the Compact character only.
    const play = StandingApi.standingForHost(target, 'consumer');
    const make = StandingApi.standingForHost(target, 'labor');
    const shownOn =
      make.at === 'compact-character'
        ? ((await CompactApi.compactCharacterOf(target))?.name ?? null)
        : null;
    const digest: ProfileDigest = {
      renown: Band.fromScalar(RenownApi.renownOf(subjectId)).name,
      influence: {
        ...(play.at === 'here' ? { play: play.standing.band.name } : {}),
        ...(make.at === 'here' ? { make: make.standing.band.name } : {}),
      },
      ...(make.at === 'compact-character'
        ? { accountShownOn: shownOn ?? 'your Compact character' }
        : {}),
    };
    const competence = MixinApi.isAdvancing(target)
      ? await target.competenceBands()
      : [];
    if (competence.length) {
      digest.competence = competence.map((b) => ({
        discipline: b.discipline,
        band: b.band,
      }));
    }
    const traits = MixinApi.isDispositioned(target)
      ? await target.pronouncedTraits()
      : [];
    if (traits.length) {
      digest.traits = traits.map((t) => ({
        axis: t.disposition,
        band: t.band,
      }));
    }
    return digest;
  }
}

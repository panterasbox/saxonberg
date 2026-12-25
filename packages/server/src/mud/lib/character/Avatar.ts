/**
 * Avatar - Runtime player character presence in the game world.
 *
 * Extends Character (Named, Gendered, Sensor, Vocal, Container,
 * Containable, Visible, Mobile, CommandGiver). Self-contained under the
 * unified state model: the template at `/platform/agent/Avatar/<playerId>` carries every
 * persistent field directly, no Player or CharacterSheet indirection.
 *
 * Lifetime: cloned when a player connects, destroyed when the last
 * connection drops.
 */

import { Quantity } from '../quantity';
import { ShelledCharacter } from "../shell/ShelledCharacter";
import { NamedMixin } from "../description/Named";
import { PlayerApi } from "../../api/player";
import { SandboxApi } from "../../api/sandbox";
import { ConnectionApi } from "../../api/connection";
import { StuffApi } from "../../api/stuff";
import { ContainmentApi } from "../../api/containment";
import { MixinApi } from "../../api/mixin";
import { BiomeApi } from "../../api/biome";
import type { Containable } from "../spatial/Containable";
import type { Stuff, EvictionContext } from "../stuff/Stuff";
import type { VetoResult } from "../errors";
import type { Slottable } from "../slot/Slottable";
import type { Container } from "../spatial/Container";
import { SpeciesApi } from "../../api/species";
import AetherImplant from "../../platform/thing/AetherImplant";
import { MessageApi } from "../../api/message";
import { MagicApi } from "../../api/magic";
import { Mml } from "../../api/mml";
import { WorldClockApi } from "../../api/worldclock";
import {
  SettingTypes,
  type SettingsSchemaEntry,
} from "../shell/Environment";
import { CardApi } from "../../api/card";
import { ReactionApi } from "../../api/reaction";
import { RecordApi } from "../../api/record";
import { PersistableMixin } from "../persistence/Persistable";
import { ForkableMixin } from "../persistence/Forkable";
import { PersistableApi } from "../../api/persistable";
import { CartographerMixin } from "../place/Cartographer";
import { HasInteractiveMixin } from "../connection/HasInteractive";
import { PlayerMixin } from "../connection/Player";
import { ClientStateMixin } from "../connection/ClientState";
import { SaxonbergClientMixin } from "../connection/SaxonbergClient";
import { AetherMixin } from "../message/Aether";
import { HasLineMixin } from "../augmentation/HasLine";
import { AetherHostMixin } from "../augmentation/AetherHost";
import { CredentialWalletMixin } from "../credential/CredentialWallet";
import { CommsMixin } from "../comms/Comms";
import { CitizenMixin } from "../governance/Citizen";
import { ContactsMixin, IGNORED_LIST } from "../social/Contacts";
import { WardrobeMixin } from "../slot/Wardrobe";
import { NotifyPolicyMixin } from "../social/NotifyPolicy";
import { PrivacyMixin } from "../social/Privacy";
import { CalendarMixin } from "../calendar/Calendar";
import { SubjectSubscriberMixin } from "../forum/SubjectSubscriber";
import { PartyMemberMixin } from "../party/PartyMember";
import type { User } from "../identity/User";
import type { AccountSubjects } from "../standing/AccountScoped";
import type { MortalArc } from "../mortality/MortalArc";
import type {
  EnvelopeTemplate,
  MessageFrame,
  ResultDisplay,
  RoutingRule,
} from "@saxonberg/types";
import { DEFAULT_ROUTING } from "@saxonberg/types";
import type { CommandContributions } from "../../api/command";
import type Interactive from "../../platform/idea/Interactive";
import { TemplatePathPrefixes } from "../paths";
import { EstateMixin } from "../chattel/Estate";
import type { FieldMeta } from "../mixin";
import type { SubscribableFieldDescriptor } from '../../api/subscription';
import { StandingApi } from '../../api/standing';
import { RenownApi } from '../../api/renown';
import { EquanimityMixin } from '../mind/Equanimity';
import type { IllustrationSubject } from '../media/Illustration';
import type { AnyActRefusal } from '../craft/ActPlan';

/** Where the per-player routing table lives on `clientState`. */
const ROUTING_STATE_KEY = "console.routing";

/**
 * The sockets a delivery to `body` should actually reach.
 *
 * Normally its own. While **parked** (its player is inside a circle —
 * sandbox Decision N), the field body is the stable identity everyone
 * addresses, but the player is wearing a vessel elsewhere: forward to
 * the live body's sockets so `tell alice` reaches Alice wherever she
 * is. Comms are seamless; the wire is unsurveillable, not unreachable,
 * and the payload is rendered MML — nothing but text crosses.
 *
 * A module-private function, NOT a method: an inner helper would be a
 * second proxy dispatch, and only the delivery seam itself is on the
 * boundary's message-delivery allowlist.
 */
function forwardingTargets(body: Avatar): Iterable<Interactive> {
  if (!body.isParked()) return body.getInteractives();
  const live = SandboxApi.activeBodyFor(body.getPlayerId());
  // `isDestroyed` is not belt-and-braces: exit reaps the vessel and
  // unparks the avatar in that order, so a delivery landing in between
  // resolves a live-looking handle to a dead one — whose proxy answers
  // every call with `undefined`, and the for-of over that blows up the
  // delivery seam itself (found live on `go out`).
  if (!live || live === body || live.isDestroyed()) {
    return body.getInteractives();
  }
  return live.getInteractives();
}

/**
 * ⭐ **The self-only gate for the live standing figures.**
 *
 * Returns the durable subject key the ledgers are keyed on — but only
 * when the viewer IS the subject. Anyone else gets `undefined`, which
 * `projectFields` omits, so another player's subscription simply has
 * no standing fields on it.
 *
 * Reading someone *else's* standing is a real feature and it already
 * has a surface: the `score` verb, with its own redaction model. A
 * second implementation here would be a second copy of those rules,
 * and the two would drift the first time one was changed. So this
 * surface answers for you and nobody else.
 *
 * A module-private function rather than a method: it is a policy the
 * descriptors share, not behaviour the Avatar offers.
 */
function standingSubject(stuff: Stuff, viewer: Stuff): string | undefined {
  if (viewer?.stuffId !== stuff.stuffId) return undefined;
  return stuff.getIdentityPath() ?? undefined;
}

/**
 * Context passed to Avatar.onCreate() by Login when cloning.
 *
 * Threaded through the clone pipeline from `StuffApi.clone(path, context)`
 * so these runtime pointers are set synchronously before PlayerApi
 * registration or any post-init logic sees the avatar.
 */
export interface AvatarInitContext {
  user?: User;
  playerId?: string;
  /**
   * Mark this avatar as an anonymous guest (throwaway, never persisted,
   * destroyed on disconnect). Set by `Login` when minting a guest from
   * the seed. A guest has no `playerId` and is not registered with
   * `PlayerApi`.
   */
  isGuest?: boolean;
}

// AetherMixin composes onto Avatar — every played body can perceive the
// aether once a tuner confers it; no NPC ever does. HasLineMixin beside it:
// a person has a line at the Exchange — every app and aether credential they
// hold — reached through whatever carrier they bear (the Exchange build).
// PersistableMixin is composed outside every layer it shares a member with
// (the declared mixin-order pairs, cms D18), so its persistence-host
// behaviors (materialize/seed on `onCreate`, capture-on-destruct
// backstop, the persistable `canEvict` fall-through) wrap theirs. Avatar
// persists through the universal spine (see docs/subsystems/persistence.md):
// its record carries its declared fields, its carried inventory (Container
// slice), its worn gear (Slotted slice), and its own spawn/recall location
// (`place`), plus its ESTATE — the stamped goods it holds title to wherever
// they sit, which is what lets furniture stay in a room the avatar is not in.
// `shouldPersist()` (below) gates guests out.
type AvatarCommandGiver = import("../command/CommandGiver").CommandGiver;

const AvatarBase =
  // ⭐ The wardrobe rides the `holder_snapshots` capture
  // this composition already performs — named outfits are
  // a `Record<string, string[]>` field, so they need no
  // collection and no marshaller of their own.
  WardrobeMixin(
  // ⭐ The session's life (sweep-2 D8): arrival, presence, the drop and
  // its grace, the sign-out — over the socket and everything a person is.
  // Inside the wardrobe only by the canonical order (`lint:mixin-order`):
  // the two share no member.
  PlayerMixin(
    SubjectSubscriberMixin(
      SaxonbergClientMixin(
        // ⭐ What others may see about this person — the four
        // `privacy.*` settings and the `privacy` verb (privacy-holes
        // D8). On Avatar because Avatar is always a player's; beside
        // the contact lists its `contacts` / `list:` audiences read.
        PrivacyMixin(
          PersistableMixin(
            ContactsMixin(
              PartyMemberMixin(
                NotifyPolicyMixin(
                  // ⭐ A player body has a name because EMBODY WRITES
                  // ONE, and it is the one piece of identity a player
                  // typed themselves. Composed here rather than
                  // inherited from the creature base: a body is not a
                  // somebody, and an Avatar is.
                  //
                  // ⚠ The fails-closed check on this is the ROUND
                  // TRIP — embody → `holder_snapshots` → reconnect. A
                  // missing field hydrates as empty and the banner
                  // reads "Welcome, ." with nothing thrown.
                  // ⭐ A person hosts their apps and holds their aether
                  // credentials (the Exchange build): their line,
                  // `HasLineMixin` above, is built on these two.
                  NamedMixin(
                    HasLineMixin(
                      ClientStateMixin(
                        HasInteractiveMixin(
                          ForkableMixin(
                            EstateMixin(
                              // ⭐ A played body is a citizen of the Compact (the court build;
                              // was `ModeratedMixin`): it answers for its account under
                              // moderation (moderation-go-live D2 — the one admission question
                              // every producer asks of the speaker) and has the realm's verbs
                              // (`court`, `office`, `committee`, `mod`, `conduct`, `government`)
                              // wherever it stands. Holds no state of its own — the record is
                              // the truth and the registry the cache — so its place in the
                              // stack is immaterial; it wraps the comms it gates.
                              CitizenMixin(
                                EquanimityMixin(
                                  CredentialWalletMixin(
                                    // ⭐ A person's comms — `dm`, `reply`, `broadcast`, `chat` and
                                    // what waits (aether-devices D2). On the person, never on an
                                    // app: Messages is what it looks for on the host that tunes.
                                    CommsMixin(
                                      // ⭐ A played person KEEPS A MAP of the places they perceive
                                      // (location-graph B3). It reads `getIdentityPath()` and
                                      // `shouldPersist()` — both of which the composition supplies — and
                                      // what it writes is a DOCUMENT rather than host state, so it adds
                                      // nothing to the
                                      // snapshot this stack captures.
                                      CartographerMixin(
                                        // ⭐ A played person keeps a personal calendar (D12) — dated
                                        // reminders in the calendar app on the person. Inside PersistableMixin, so the
                                        // entries ride the Avatar snapshot; the ping re-arms at login.
                                        CalendarMixin(
                                          AetherMixin(
                                            AetherHostMixin(ShelledCharacter),
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  ),
  );

/**
 * ⭐⭐ **A human's handle in the world, in some phase of play.**
 *
 * The abstract root of the Avatar family. Everything that is true of
 * *every* body a player wears lives here — the composition (the
 * session's life is `PlayerMixin`, outermost), the identity thread, the
 * loadout floor, parking, the fork slices, the verb set. The periodic
 * save is the body of record's alone (sweep-2 H1). Nothing instances it:
 * a row's `class:` names a concrete body, and `lint:instanceable`
 * holds that.
 *
 * ```
 * Character  →  ShelledCharacter  →  Avatar  (abstract, here)
 *                                    ├── the body of record
 *                                    ├── ShadeAvatar        (the dead one)
 *                                    └── SandboxAvatar     (the circle one)
 * ```
 *
 * ⚠⚠ **`instanceof Avatar` always means THIS class.** A site left on
 * the concrete body of record silently excludes shades and circle
 * bodies — and both are the same person, so an identity-keyed read
 * that misses them is wrong rather than merely narrow.
 *
 * ⭐ The two axes the family varies on: *are your acts canon*, and
 * *can you fully act*. The body of record gives up neither; a shade's
 * deeds persist (tagged as having happened while ghosted) but it
 * cannot advance; a circle body can act fully and is rolled back at
 * the door. Each non-primary body gives up exactly one, and a
 * different one — which is why no single word named the axis.
 */
export default abstract class Avatar extends AvatarBase {
  /**
   * @hook A player's own portrait is char-gen's, not a commission (images
   * W2; requirements § Who carries it).
   */
  public override illustrationSubject(): IllustrationSubject | AnyActRefusal {
    return { ok: false, reason: 'portrait-of-a-player' };
  }

  /**
   * Command provider for Avatar-specific commands (diagnostic/system)
   */
  static commandContributions: CommandContributions = {
    self: [
      // ⭐ The map read is the PLAYER's: it resolves under
      // `/home/<self>`, and `Perceiver` is composed on NPCs too, so the
      // verb belongs on `Avatar` beside `help`/`wiki`/`press` rather
      // than on the perception mixin that writes it.
      'platform/cmd/perception/map.yaml',
      // ⭐⭐ `route` sits beside `map` for exactly the same reason, and
      // it is the reason rather than the neighbourhood that matters:
      // both read the PLAYER's own document under `/home/<self>`, and
      // `Perceiver` is composed on NPCs too. An NPC may keep a map —
      // a cartographer should — and gets no verb, because NPCs do not
      // type. A brain plans through `NavigationApi` with the knowledge
      // its author declared.
      'platform/cmd/movement/route.yaml',
      "platform/cmd/system/ping.yaml",
      "platform/cmd/system/help.yaml",
      // The wiki sits beside `help` deliberately. Both are reference
      // surfaces a player carries rather than reaches for: `help` tells
      // you what a verb does, `wiki` tells you what a thing IS. Reading
      // is open to everyone by design (D11 — an open commons, netted by
      // rollback), so gating the verb behind a hosted aether update the
      // way `forum`/`chat` are gated would contradict the access model
      // the build actually implements.
      "platform/cmd/system/wiki.yaml",
      // `which` reads what you can type HERE; help and wiki are the reference beside it.
      "platform/cmd/shell/which.yaml",
      /*
       * ⭐ The news sits beside `help` and `wiki` for the same reason:
       * it is a reference surface a player carries, and bare `press`
       * is the READ.
       *
       * ⚠ It used to be contributed by `AuthorMixin` alone, which made
       * the news the one shipped surface an ordinary player could not
       * ask for — the ticker arrived on connect and no verb showed it
       * again. Found by driving. The PUBLISHING subcommands carry
       * `requiresPublisher` for themselves, so opening the read to
       * everyone opens nothing else.
       */
      "platform/cmd/system/press.yaml",
      // ⭐ Bare `press` — the read — is a shape of its own (W7a).
      "platform/cmd/system/press-read.yaml",
      "platform/cmd/system/clear.yaml",
      "platform/cmd/system/affordances.yaml",
      "platform/cmd/author/player.yaml",
      /*
       * ⭐⭐⭐ **The reading ladder, and all three verbs are the body's.**
       *
       * `analyze` was always here. `measure` joins it, and that LIFTS a
       * doctrine line (`command-routing.md` — *nothing should ever put
       * `measure` on a body*). The reason is the refusal:
       *
       *   > `measure light` carrying nothing must answer *"you have
       *   > nothing in reach that could read that"*. An UNAFFORDED verb
       *   > can only answer *unknown command*, and an unknown command
       *   > cannot name what is missing.
       *
       * The gate moved from the verb to the CHANNEL, where the refusal
       * can name the route — which is the retire-conferral doctrine in
       * the instrument register: the verb is global and the OUTCOME is
       * graduated. A vanishing verb teaches nothing.
       *
       * `readings` is the self-view of the whole ladder: every channel,
       * every rung, whether it is open to you, and what knowing it is
       * worth. Bands and prose only, never a number about a person.
       */
      "platform/cmd/perception/analyze.yaml",
      "platform/cmd/perception/measure.yaml",
      "platform/cmd/perception/readings.yaml",
      // ⭐ Taking a piece of something is an act anybody can do with
      // their hands. What it costs is the carrying and the judgement of
      // WHICH piece — never a permission and never a tool.
      "platform/cmd/inventory/sample.yaml",
      // The engine's own diagnostics, beside `affordances` and `errors`
      // where they belong — `trace` is not a reading.
      "platform/cmd/system/trace.yaml",
      "platform/cmd/social/gathering/subject.yaml",
      // ⚠ `script` and `do` LEFT this list for `AuthorMixin` (paths review,
      // 2026-12-18): running code you wrote — a typed script, or one saved
      // under your home's `scripts/` — is code execution, the author shell's.
      // The record layer's retrieval verb. It lives on Avatar rather
      // than on a mixin because its subject IS the durable player
      // identity — `recall --scope frames` reads a store keyed on
      // `playerId`, which nothing without one has.
      "platform/cmd/shell/recall.yaml",
      // ⭐ Your access tokens (the MCP build) — out of the fiction, like
      // `client-layout`: a token is the account's, issued for this body's
      // player, so it is the person's verb; a guest is refused by its rows.
      "platform/cmd/shell/token.yaml",
      "platform/cmd/stream/tune.yaml",
      // ⭐ `tune <target>` and `tune <target> <message>` — two more shapes,
      // AFTER `tune.yaml` so its subcommand words are tried first (W7a).
      "platform/cmd/stream/tune-follow.yaml",
      "platform/cmd/stream/tune-post.yaml",
      // ⭐ `fit`'s RAISE arm builds a thing made of parts, and its hand rung
      // (a wedge, a friction fit) has no instrument — so it is the
      // person's. Afforded by the parts it was not: a
      // pick head is a plain `Tool`, and only a class that IS made of
      // parts composes `AssembledMixin` (which still affords the
      // replace arm, `repair` and `salvage` on the assembly itself).
      "platform/cmd/crafting/fit.yaml",
    ],
    peers: [],
    environment: [],
  };

  /**
   * Instruction field — the avatar's *durable spawn/recall reference*.
   * Sibling to the `container` instruction (from `ContainableMixin`) but
   * distinct: it holds a singleton room **or a Warren**, and resolves at
   * hydration via `applyStartLocation`. Only avatars have a
   * spawn/recall location, so it lives directly here (no mixin). The
   * applier's Phase 2 auto-dispatches any declared instruction field, so
   * the declaration alone wires it. See
   * [docs/requirements/multilocation-lounge-requirements.md].
   *
   * Persistent fields declared by Avatar itself (collected up the chain by
   * `MixinApi.getAllPersistentFields`).
   *
   * `mortalArc` is the identity's position in the death arc, and it is the
   * **only** durable record that a player is dead. Deliberately NOT
   * `lifecycleState: 'dead'` on the body: see [MortalArc](../lib/mortality/MortalArc.ts)
   * for why those two behave oppositely.
   *
   * ⭐⭐ `playerId` is declared here, once, for the whole family.
   * Declared (rather than merely held) so a clone's `dataOverlay` can
   * land it: hydration Phase 1 runs BEFORE `onCreate`, which is
   * exactly the ordering the two vessels' private copies
   * (`shadePlayerId`, `wirePlayerId`) existed to guarantee — and the
   * reason each then overrode `getPlayerId()` to undo its own copy and
   * `getIdentityPath()` to rebuild the same string.
   *
   * ⚠ A key no composed field declares is discarded by the applier
   * SILENTLY; `lint:instanceable` invariant 12 is what counts them.
   *
   * ⭐ `escheatedAt` and `beneficiary` are NOT here. They are the
   * estate's own succession state and live on `EstateMixin`, which is
   * the mixin that behaves on them — composing it now claims *this
   * host's goods can escheat and pass to a beneficiary*, which is
   * true of its one composer and of nothing else.
   */
  static fieldMeta: FieldMeta = {
    // ⭐ ONE playerId for the whole family — see the note above.
    playerId: { persistent: true, runtimeState: true },
    mortalArc: { persistent: true },
    // `lastSeen` and `leftAtS` are the session's (`PlayerMixin`).
    startLocation: { instruction: true },
  };

  /**
   * @hook A return is billed as a night (sleep D11) — here, once per
   * materialize, so the clocks are right whatever reads the body next (the
   * character-select screen stands up every character).
   */
  public override async onRestored(): Promise<void> {
    await super.onRestored();
    // The air the night is slept in, quilt and all: the seat's warmth is a
    // runtime offset nothing has re-derived yet on a body just restored.
    if (MixinApi.isThermalRegulation(this)) await this.refreshAmbient();
    this.wakeFromAbsence();
    // The whole record is back: the apps on the line re-arm what they kept
    // (the line's notice; the person names no app).
    this.notifyAppsRestored();
  }

  /**
   * ⭐ The linkdead freeze for the sleep stock (organism-sleep D2), on the
   * class that owns linkdead: the body lingers but its clock is paused —
   * re-stamp so the away-gap never accumulates (the metabolism's rule).
   */
  public override reconcileSleep(): void {
    if (this.isLinkdead()) {
      const now = this.metabolicNowSeconds();
      if (now !== null) this.sleepStampS = now;
      return;
    }
    super.reconcileSleep();
  }

  /**
   * ⭐ **The live standing figures**, as subscribable data rather than
   * prose.
   *
   * ⚠ **Your trait position is deliberately NOT here.** The engine
   * derives it, and a pinnable "your most pronounced trait right now"
   * widget would be a stat sheet of your own personality — which the
   * psychology slate calls the *unrealistic* feature, and which would
   * foreclose the vocation it is designed around: **you cannot read
   * yourself; another person can.** Keeping traits off the live
   * dashboard is what keeps that buildable without retrofitting a
   * permission model later.
   *
   * (The `traits` and `score` verbs DO self-report today. That is a
   * pre-existing product decision and its own conversation — this
   * build simply declines to make it worse.)
   *
   * Every one of these is already reachable — `score` reports the lot,
   * and `StandingController` calls the same Apis. What did not exist
   * was a way to get them to a client as *numbers*: they shipped as MML
   * inside a scene frame, so a shelf widget would have had to re-parse
   * a sentence. These descriptors are the structured path.
   *
   * **Declared here rather than on a mixin.** `lib/renown/`,
   * `lib/influence/` and `lib/participation/` hold no mixins at all —
   * those subsystems are Api + logic singleton + collection. Minting a
   * `StandingMixin` for five fields on one class would be the
   * per-feature minting the conventions warn against; if a second host
   * ever needs them, that is when it becomes a mixin.
   *
   * **Self-only.** These resolve for the subscriber's own identity.
   * Reading someone *else's* standing already has a surface with a
   * redaction model — the `score` verb — and a second copy of those
   * rules on a subscription is how two copies drift.
   *
   * ⚠ **These re-resolve through `durableKey`, not `changes`.** An
   * earlier cut declared `changes: [{ on: SomeAppendedEvent, by:
   * 'subject' }]` — which **never fired at all**: the index registers a
   * non-`target`/`field` source under the value `null`, while
   * `routeFire` looks up `payload['subject']`, so the tuple could never
   * match. Standing keys on the durable `templatePath` and the bus
   * indexes live `stuffId`s; the two cannot meet.
   *
   * `durableKey` is the seam that closes it, and it is a **direct poke
   * from the ledger, not a broadcast** — one known producer, one known
   * consumer: `SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject })`.
   */
  static subscribableFields: SubscribableFieldDescriptor[] = [
    {
      name: 'playStanding',
      read: (stuff, viewer) => {
        if (!standingSubject(stuff, viewer)) return undefined;
        // ⭐ Play is the ACCOUNT's (standing plan W1), read through the
        // shared seam as Make is: absent when the account cannot be
        // resolved, `elsewhere` on any body but its Compact character.
        const standing = StandingApi.standingForHost(stuff, 'consumer');
        if (standing.at === 'unresolved') return undefined;
        if (standing.at === 'compact-character') return { elsewhere: true as const };
        // The wire carries a band NAME, not a serialized value object.
        // `Band`'s one public member is `name`, so `JSON.stringify`
        // would emit `{band: {name}}` — a shape nobody designed and no
        // test asserts as a contract. `practisingCompetence` already
        // puts its band on the wire as a plain string; this matches it.
        return { band: standing.standing.band.name };
      },
      durableKey: (stuff) => stuff.getIdentityPath() ?? undefined,
    },
    {
      /**
       * *Make* is an **account-level** stock (`STOCK_LEVEL`): it is
       * something the person does, not the character.
       *
       * ⚠ Read through `standingForHost`, the shared seam — NOT through
       * a local aggregation. Deriving one here would put a formula in a
       * concrete class, which is where the previous attempt went wrong:
       * it made the dashboard disagree with `standing` and `score`.
       * The account roll-up now lives behind that seam, so all three
       * surfaces report the same figure by construction.
       */
      name: 'makeStanding',
      read: (stuff, viewer) => {
        if (!standingSubject(stuff, viewer)) return undefined;
        // ⭐ `undefined` when the account cannot be resolved, so
        // `projectFields` OMITS the field and the client hatches it —
        // the same "never measured vs measured at zero" distinction
        // `renown` draws below. Substituting the per-character figure
        // here is exactly the silent downgrade this roll-up replaced.
        const standing = StandingApi.standingForHost(stuff, 'labor');
        if (standing.at === 'unresolved') return undefined;
        // ⭐ On any body but the account's Compact character the figure
        // is SHOWN elsewhere — say where, carry no number (D13).
        if (standing.at === 'compact-character') return { elsewhere: true as const };
        // Band NAME on the wire, as `playStanding` — see there.
        return { band: standing.standing.band.name };
      },
      durableKey: (stuff) => stuff.getIdentityPath() ?? undefined,
    },
    {
      name: 'renown',
      read: (stuff, viewer) => {
        const key = standingSubject(stuff, viewer);
        if (!key) return undefined;
        // ⭐ `measuredRenownOf`, not `renownOf`: an unmaterialized scope
        // returns `undefined` and `projectFields` omits the field, so
        // the client can tell "never measured" from "measured at zero".
        // `renownOf`'s neutral `?? 0` is right for arithmetic and a
        // fabricated answer for a display surface.
        const value = RenownApi.measuredRenownOf(key);
        if (value === undefined) return undefined;
        return { value };
      },
      durableKey: (stuff) => stuff.getIdentityPath() ?? undefined,
    },
  ];

  /**
   * The identity's death-arc position, or `null` while embodied and alive.
   *
   * Written only by the death choreography and cleared only by
   * re-embodiment. Public because the `TemplateApplier` reflects into persistent
   * fields by name; other Stuff use the method surface below.
   */
  public mortalArc: MortalArc | null = null;

  public getMortalArc(): MortalArc | null {
    return this.mortalArc;
  }

  public setMortalArc(value: MortalArc | null): void {
    this.mortalArc = value;
  }

  /** Is this identity between death and re-embodiment? */
  public isDeceased(): boolean {
    return this.mortalArc !== null;
  }

  /**
   * Phase 2 applier for `data.startLocation`. The avatar's spawn/recall
   * reference is either a **Warren** (land in its lazily-created host —
   * the Warren is never the avatar's `container`; `container` stays
   * honest) or an ordinary **room** (a singleton room is reused, a
   * non-singleton one is cloned fresh — `StuffApi.singletonOrClone`). The
   * Warren check is a real `instanceof` against the canonical base class
   * (unspoofable); the generic clone-vs-singleton decision stays in
   * `StuffApi`.
   *
   * Compare-and-move idempotency is unnecessary here: spawn fires once at
   * clone time, and an instance is restored at most once (the restore
   * latch, money-sweep D8).
   */
  async applyStartLocation(ref: string): Promise<void> {
    // The warren-vs-location landing decision is shared with self-seating
    // fixtures; it lives in `ContainmentApi.resolveLanding`. An avatar is a
    // transient occupant, so it ignores the returned Warren (no fixture
    // registration — host migration drains occupants separately).
    const { container } = await ContainmentApi.resolveLanding(ref);
    // A body lands by its own mixin, silently — a spawn is not announced (#301).
    this.teleport(container, { silent: true });
  }

  /**
   * Schema entries declared by Avatar. Picked up by the schema walk
   * (`EnvironmentMixin`'s prototype-chain traversal — see
   * `docs/subsystems/shell-environment.md`); class-level
   * `static settings` are unioned alongside mixin-level entries.
   *
   * `world.autosave.interval` controls the cadence of the periodic-
   * save backstop the body of record arms at `enter` (`PrimaryAvatar`,
   * sweep-2 H1). Resolved once at `startAutoSave()` time; mid-session
   * changes don't restart the timer (documented limitation). ⚠ The KEY
   * stays declared here for now: `settings list` groups by the declaring
   * class, so moving it would re-head its line and drop it from a shade's
   * and a circle body's list — a change a player sees, put to the owner
   * (sweep-2 W6a).
   *
   * ⚠ `spoiler.appetite` sits here for a MECHANICAL reason, not a
   * conceptual one: the schema walk is over the host's prototype chain,
   * and the wiki adds no mixin (D7 withdrew `DocumentedMixin`), so
   * there is no other layer on an Avatar to hang it from. It is a
   * READER PREFERENCE — how much of a thing you would rather find out
   * for yourself — not a wiki field on a game model, and it stores
   * nothing about any page. A future reader-preferences mixin should
   * take it, and Avatar should compose that.
   */
  static settings: SettingsSchemaEntry[] = [
    {
      // ⭐ Teach once, never nag (persistence-model N11): the game days the
      // kept line was shown — at most two, then never again.
      key: "hints.kept",
      type: SettingTypes.List,
      default: [],
      lifetime: "persistent",
      description:
        "The game days you were told what \"kept\" means (when you set " +
        "something down in a place that does not keep it). It is said at " +
        "most twice — once, and once more on a later day — then never. " +
        "`settings unset hints.kept` to hear it again.",
    },
    {
      // ⭐ A moment, not a rule (fast-travel-slate § The TPA console, item
      // 4): a character's first TPA jump gets the whole line, once ever.
      key: "hints.tpa.first-jump",
      type: SettingTypes.List,
      default: [],
      lifetime: "persistent",
      description:
        "The game day of your first ride on the TPA, when the jump was told " +
        "in full. Said once, then never. `settings unset hints.tpa.first-jump` " +
        "to hear it again.",
    },
    {
      key: "world.autosave.interval",
      type: SettingTypes.Number,
      default: 5 * 60 * 1000, // 5 minutes in milliseconds
      description:
        "Cadence (milliseconds) for the Avatar persist-back " +
        "periodic backstop. Resolved once at login time; mid-session " +
        "changes do not restart the running timer (effect lands at " +
        "next login).",
    },
    {
      key: "spoiler.appetite",
      type: SettingTypes.Number,
      default: 0,
      // ⭐ The client collapses spoilers in tooltips by it (tooltips D5).
      client: true,
      description:
        "How much revealed content you want shown outright — in the " +
        "wiki and in every tooltip (0 = only what is open; 3 = " +
        "everything you are entitled to). A thing's path is a level-2 " +
        "spoiler. Content ABOVE this but within your reach still " +
        "arrives — collapsed, one click to open. Content beyond your " +
        "reach is never sent at all, and this setting cannot change " +
        "that.",
      validator: (value: unknown) =>
        typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 3
          ? true
          : "spoiler appetite must be an integer from 0 to 3",
    },
  ];

  /**
   * Template path prefix for avatars in the domain collection.
   * Avatar templates live at `/platform/agent/Avatar/<playerId>` — instances
   * of a class share the same `/platform/<branch>/<ClassName>` namespace as
   * singleton templates of that class (`/platform/idea/registry/EventRegistry`),
   * with a per-instance suffix.
   */
  static readonly TEMPLATE_PATH_PREFIX = TemplatePathPrefixes.avatar;

  /**
   * ⭐⭐ Where this FAMILY's minted identities live. Declared on the
   * abstract root, so `PrimaryAvatar`, the anonymous guest and the
   * sandbox wire body all inherit the claim without saying anything,
   * and `StuffApi.clone` refuses an `asIdentityPath` outside it.
   *
   * This is the **continuity** pattern and it points the opposite way
   * from individuation: many lineages wear ONE identity here, so
   * nothing about the identity's shape can be derived from the row —
   * the family has to declare it, and a typo in the prefix would file a
   * person somewhere no ledger will ever look. `ShadeAvatar` owns a
   * different prefix and declares its own, shadowing this.
   *
   * ⚠ Not the same string as a template row: nothing is cloned FROM
   * `/platform/agent/Avatar/`, and `findAllByTemplatePath` of it
   * correctly returns nothing. `PlayerApi`'s roster is what answers
   * *every avatar*.
   */
  // ⚠ Widened to `string`, not left on the inferred literal. A pinned
  // literal here makes `ShadeAvatar`'s own declaration an incompatible
  // static override and breaks the class chain — the same failure the
  // `_mixinName` statics are widened for. A family's namespace is
  // overridable by definition, so the type has to say so.
  static readonly identityNamespace: string = TemplatePathPrefixes.avatar;

  static getTemplatePath(playerId: string): string {
    return `${this.TEMPLATE_PATH_PREFIX}${playerId}`;
  }

  /**
   * Runtime-only pointer to the owning User. Stamped by `onCreate`
   * from the clone context; NOT persisted. Ownership lives on
   * `User.playerIds`. Host-internal storage; external callers use
   * `getUser()` / `setUser()`.
   */
  protected user?: User;
  public getUser(): User | undefined {
    return this.user;
  }
  public setUser(value: User | undefined): void {
    this.user = value;
  }

  /**
   * The account this body belongs to, for account-level standing
   * (`AccountScoped`). `undefined` when there is no `User` in hand.
   *
   * ⭐ **`undefined` is a real answer and must stay one.** The `user`
   * slot is runtime-only and unpersisted, so an unowned body — a guest,
   * a seed, a clone nobody has played — genuinely has no account. An
   * earlier attempt at the account roll-up read this same slot and,
   * finding it unset, silently fell back to the per-character figure;
   * the caller then rendered a per-character number under an
   * account-level label. Returning `undefined` is what makes that
   * failure visible instead of plausible. See
   * `StandingApi.standingForHost`.
   *
   * Members are the durable `/platform/agent/Avatar/<playerId>` subject keys the
   * standing ledgers are stored under — NOT live objects, so a character
   * that is offline (or has never been loaded) still contributes.
   */
  public getAccountSubjects(): AccountSubjects | undefined {
    // The account's own read — the roster asks it with no body (#303).
    return this.user?.accountSubjects();
  }


  /**
   * Character slot id (key under `/platform/agent/Avatar/<playerId>` and in `User.playerIds`).
   *
   * ⭐ Public because the applier reflects into persistent fields by
   * name; external readers still use `getPlayerId()` (the inter-Stuff
   * contract is methods). Landed from a clone overlay before
   * `onCreate`, or stamped there from the context.
   */
  public playerId: string = "";
  public override getPlayerId(): string {
    return this.playerId;
  }
  public setPlayerId(value: string): void {
    this.playerId = value;
  }

  /**
   * ⭐⭐ The identity thread, for the whole family and in one place.
   *
   * Every body belonging to a player answers under
   * `/platform/agent/Avatar/<playerId>`, so a deed done as a shade or
   * inside a circle attributes to the person, not to the vessel. The
   * two vessels each carried their own copy of this before, over their
   * own copy of the field.
   *
   * ⚠ The class is lineage and the identity path is identity: this is
   * NOT the template stamp. A shade keeps its own
   * `/platform/agent/ShadeAvatar/<pid>` template path, so
   * `findByTemplatePath` still tells the bodies apart.
   *
   * Falls through for a guest (`playerId === ''`) to whatever minted
   * path it was given, exactly as before.
   *
   * ⭐ This is also what makes the sandbox **wire body**'s projection
   * work, and it is the only thing that does: `SandboxAvatar` adds no
   * override of its own, so the ledgers read this. Until 2026-10-04 the
   * wire body was additionally STAMPED with the player's identity,
   * which filed it in the player's own registry bucket beside the
   * parked field body — a collision the index forbids. Removing the
   * stamp was safe precisely because this override was already here.
   */
  public override getIdentityPath(): string | null {
    return this.playerId
      ? Avatar.getTemplatePath(this.playerId)
      : super.getIdentityPath();
  }

  /**
   * Anonymous-guest marker. Runtime-only (NOT persisted — guests never
   * save). Stamped in `onCreate` from the clone context. This is the
   * **character axis** (is this body a throwaway persona?), distinct from
   * the session's auth state (`User.anonymous`). Every guest *behavior*
   * — don't-flush, destroy-on-disconnect, reserved name, client badge —
   * keys off this, never the session.
   */
  protected isGuest: boolean = false;
  public override getIsGuest(): boolean {
    return this.isGuest;
  }


  /**
   * Multiplexing storage (`interactives: Set<Interactive>`),
   * `addInteractive` / `removeInteractive` / `getInteractives` /
   * `isConnected` are all provided by `HasInteractiveMixin`.
   */

  /**
   * Stamp the runtime-only references a clone's context carries.
   *
   * ⚠ Each only when GIVEN. An overlay-borne `playerId` — the two
   * vessels' mint path — lands in hydration Phase 1, before any
   * `onCreate` runs, and an absent context key must not overwrite
   * it.
   */
  protected stampContext(context?: AvatarInitContext): void {
    if (context?.user) this.user = context.user;
    if (context?.playerId) this.playerId = context.playerId;
    if (context?.isGuest) this.isGuest = true;
  }

  /**
   * Reach the framework's `onCreate` chain.
   *
   * ⭐ A named seam, and it earns its name: the body of record runs a
   * materially different `onCreate` sequence — it claims the
   * registry slot and drives the persistence spine around the chain —
   * so it cannot call `super.onCreate()` without also re-running
   * this class's. This is how it reaches the chain on its own terms.
   */
  protected async chainOnCreate(
    context?: AvatarInitContext,
  ): Promise<void> {
    await super.onCreate(context);
  }

  /**
   * Bring a body into being.
   *
   * ⭐ The VESSEL sequence, and the honest default: a shade and a
   * circle body are always newly made. They have no record to restore
   * — `shouldPersist()` is false for both — so the born-with floor
   * installs unconditionally and there is no spine to drive.
   *
   * ⚠ The floor is not optional for a vessel. `installDefaultLoadout`
   * is what installs the person's own apps (and a shade's Messages). A
   * circle body gets no tuner by design (aether-devices: the holodeck
   * forces no decision on its user) — what it brings in, it has.
   *
   * The body of record overrides this entirely — see its own
   * `onCreate`, which is the only place registration and the
   * snapshot live.
   */
  public override async onCreate(
    context?: AvatarInitContext,
  ): Promise<void> {
    this.stampContext(context);
    // ⭐ Load on use (size and carrying drive): the species row before the
    // loadout — a body whose plan is not known is not judged, so an outfit
    // received before it would not be worn by claim nor hung from the belt.
    await this.ensureSpecies();
    await this.installDefaultLoadout();
    await this.chainOnCreate(context);
    // Schedules are never persisted, so a body re-books its reminders.
    // A no-op for a body with no entries, which is every vessel today.
    this.rescheduleCalendarPing();
  }

  /**
   * ⭐ A client fact moved: the person's apps hear it on the line's notice
   * — the person names no app.
   */
  public override setClientState(key: string, value: unknown): void {
    super.setClientState(key, value);
    this.notifyAppsClientFact(key);
  }

  /**
   * Capture this Avatar's full runtime state into its persistence-spine
   * record (`PersistableApi.capture` → `holder_snapshots`): declared fields,
   * carried inventory, worn gear, and spawn/recall location.
   *
   * Concurrent saves (periodic timer + linkdead hook + manual eval) each
   * produce a valid full-state snapshot; the capture snapshots synchronously
   * before its first `await`, and MongoDB resolves ordering as
   * last-write-wins. See [docs/subsystems/persistence.md § The
   * self-persistence spine](../../docs/subsystems/persistence.md).
   *
   * @hook Invoked by the backend lifecycle (periodic autosave timer, the
   *   linkdead hook, and manual `eval`) to persist the avatar's full state.
   *   **Witness** (async) — the only v1 persist-back consumer; not a general
   *   mixin surface.
   */
  public override async save(): Promise<void> {
    // Guests persist nothing — no record to write. This guard mirrors
    // `shouldPersist()` (which also fails closed inside the spine) so the
    // "zero guest persistence" invariant holds across every save path
    // (autosave timer, client-state, death).
    if (this.isGuest) return;
    // Persist through the universal spine: fields + carried inventory + worn
    // gear + spawn location, into the avatar's `holder_snapshots` record.
    // Explicit self-key (D1); a keyless capture would also reuse the stashed
    // key set at login, but pass it for clarity and independence from order.
    await PersistableApi.capture(this, this.getIdentityPath() ?? undefined);
  }

  /**
   * Mint the once-ever first-arrival deed — and the account's membership
   * (Standing Act B.4), on its Compact character, the first time any of its
   * characters arrives, wherever that is.
   */
  protected override async recordFirstArrival(
    startingLocation: NonNullable<ReturnType<Avatar['getContainer']>>,
  ): Promise<void> {
    // First-arrival deed — minted once, ever. Called unconditionally
    // (not gated on `opts.firstArrival`): the greeting flag only selects
    // prose, while the `recordOnce` key is the dedup authority, so the
    // first ever arrival mints and every re-login `enter` no-ops.
    // `startingLocation` is non-null here (the throw above guarantees it).
    await this.recordChronicleOnce("first-arrival", {
      kind: "deed",
      template: "Arrived at {{ place | location }}.",
      vars: { place: startingLocation },
      where: startingLocation.getIdentityPath() ?? null,
      tags: ["arrival"],
    });
    // ⭐ Membership (Standing Act B.4; standing plan D12): the law pays an
    // account's first arrival once, ever — the first character's first
    // arrival writes it and every later character and every re-entry is a
    // no-op. A body with no account behind it (a guest) has nothing to be paid.
    const account = this.getAccountSubjects();
    if (account?.compact) {
      await StandingApi.fact({ kind: 'first-arrival', subject: account.compact.subject, account: account.subject });
    }
  }

  /**
   * Install the default loadout — the guest's implant, then the person's
   * line at the Exchange (`openLine`: its apps and credentials, restored
   * from its record). Called from `onCreate`, and again after a returning
   * player's materialize.
   *
   * Attunement (aether-devices D11): a GUEST is seated an `AetherImplant`
   * in an empty cranial slot (a guest's phone would leak into the
   * economy). Everyone else is tuned by the phone the starting kit puts in
   * their pocket, or by their nature; a circle body gets no tuner.
   *
   * ⭐ Every step is idempotent, so there is no "already ran" guard: the
   * implant only fills an empty slot, and `openLine` stands one line per
   * body. The payment link relinks every time the line is opened.
   *
   * Defensive wrapper around the whole body so a missing seed / species /
   * body plan in a fresh dev DB doesn't crash the clone cascade — failures
   * log and the sense / dm verbs surface their own polite refusals
   * downstream.
   */
  protected async installDefaultLoadout(): Promise<void> {
    try {
      if (!MixinApi.isSlotted(this)) return;
      // Ensure species + body plan are loaded so the BodyPlanSlots
      // override sees the cranial slot when we query it (and so species
      // intrinsic conferral resolves).
      await SpeciesApi.preloadAnatomy(this);

      // ⭐ No "already ran" guard: every step below is idempotent — the
      // implant only fills an empty cranial slot, `installApp` returns an
      // app already installed (aether-devices D2). A restored person's
      // installed list stands their apps up before this runs, and the
      // wallet still relinks below.

      // ⭐ The free implant is a GUEST's (aether-devices D11): a guest is
      // throwaway, so a phone would leak into the economy through every
      // guest. Everyone else is tuned by the phone in their pocket (the
      // starting kit), or by their nature. A guest already attuned by
      // species gets none.
      if (this.isGuest === true && !MixinApi.isActive(this, "AetherMixin")) {
        try {
          // ⚠ An implant already CARRIED (a record from before worn
          // owned goods were restored, or any other way it fell out of
          // the slot) is put back, never doubled: this guard used to
          // clone a fresh one beside it on every boot.
          const carried =
            this.getOccupants("cranial").size === 0
              ? (this as unknown as Stuff & Container)
                  .getContents()
                  .find((c) => c.getTemplatePath() === AetherImplant.TEMPLATE_PATH)
              : undefined;
          if (carried) {
            this.occupy(carried as unknown as AetherImplant, "cranial");
          } else if (this.getOccupants("cranial").size === 0) {
            const implant = await StuffApi.clone<AetherImplant>(
              AetherImplant.TEMPLATE_PATH,
            );
            // A cranial implant lives in the avatar's possession AND the
            // slot — the worn/wielded contract (see `Gus.equipLoadout` /
            // EquipController). Move it in FIRST so it travels with the
            // avatar and never lists as loose room contents, THEN occupy
            // the slot. (Occupy alone doesn't set containment, so a
            // freshly cloned implant would otherwise leak into the room.)
            this.seatInSlot(implant as unknown as Stuff & Containable & Slottable, "cranial");
          }
        } catch {
          // No cranial slot on this body plan (sessile etc.) — can't
          // attune via implant; nothing to host.
        }
      }

      // ⭐ The person's line (the Exchange build): every app and aether
      // credential they hold is theirs, on no device — the row's defaults at
      // birth, the snapshot after. Opening it finds the works, relinks the
      // payment credential and renews what is due.
      await this.openLine();
    } catch (err) {
      console.warn(
        `Avatar.installDefaultLoadout skipped for ${this.stuffId}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  /**
   * Send a message to all connected Interactives (broadcast).
   */
  public sendMessage(message: unknown): void {
    for (const interactive of this.interactives) {
      interactive.send(message);
    }
  }

  /**
   * ⭐ Held, never silent (aether-devices D8). A frame that came over the
   * aether and cannot be taken now — no tuner, Messages missing, a screen
   * you cannot see — is HELD by the person's comms before the sense gate
   * would drop it, and delivered under *"While you were away…"* when it
   * can be. Every producer (a dm, a channel line, a remote emote, a forum
   * notice) is covered without being touched. Everything else falls
   * through to the sense gate unchanged.
   *
   * ⭐ Ignore goes first (moderation-go-live D9): a line from someone on
   * your `ignored` list is dropped before anything else asks about it — so
   * it is never held, never recorded, never delivered — and nobody is told.
   */
  protected override filterMessage(frame: MessageFrame): MessageFrame | null {
    if (this.ignoresSpeakerOf(frame)) return null;
    if (this.holdIfUnreachable(frame)) return null;
    return super.filterMessage(frame);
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
    if (frame.tags?.includes("audience:actor")) return false;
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
    const speakerId = act?.subjectId ?? (typeof ref?.stuffId === "string" ? ref.stuffId : null);
    if (speakerId === null) return false;
    const speaker = StuffApi.findById(speakerId);
    return speaker !== undefined && this.ignores(speaker);
  }

  /**
   * SensorMixin.handleMessage override — deliver to every connected
   * Interactive (multiplexing). Reached after `filterMessage` (the
   * shadowable extension point on SensorMixin) has had its say.
   */
  protected override handleMessage(frame: MessageFrame): void {
    /*
     * ⭐⭐ **The record layer's one producer.**
     *
     * The frame is retained HERE — above the multiplex, below
     * `filterMessage` — which is the only point in the system that is
     * reached exactly once per *delivery to a player*. A tap on the
     * socket write would record twice for someone on two devices; a tap
     * further up would record frames the recipient's sensorium dropped.
     *
     * ⚠ It is also reached when the avatar is linkdead (the loop below
     * is a no-op then), which is correct: a frame delivered while you
     * were disconnected is still a frame you were told, and it is
     * waiting when you come back.
     *
     * ⚠ Guests are skipped deliberately. A guest body is reaped when its
     * connection drops and can never reconnect, so its rows would never
     * be read — and because every guest is a NEW owner key, the
     * per-owner window that bounds everyone else would never bound them.
     * That is an unbounded set of small leaks, not a bounded one.
     */
    if (!this.getIsGuest()) RecordApi.record(this, frame);
    /*
     * ⭐⭐ **Feed routing, decided here and stamped on the frame.**
     *
     * One stream, several destinations, an ordered per-player table:
     * first match wins for a `move`, a `copy` routes and keeps going.
     * The predicates read the topic's FACETS, which live on the
     * server's catalogue — so the frame arrives already knowing where
     * it belongs and the client never re-derives a rule. Two evaluators
     * disagree the first time one of them changes, and nothing about
     * the disagreement is visible until somebody's message is in the
     * wrong tab.
     *
     * ⚠ Stamped per-RECIPIENT, because the table is per-player: the
     * frame object itself is shared across an audience, so a copy is
     * made rather than mutated. `sendMessageToInteractive` already
     * copies to stamp `frameId`, so this adds one shallow spread per
     * delivery, not per socket.
     */
    const routed: MessageFrame = {
      ...frame,
      meta: {
        ...frame.meta,
        feeds: MessageApi.feedsFor(frame.topic, this.getRoutingRules()),
      },
    };
    for (const interactive of forwardingTargets(this)) {
      interactive.sendMessage(routed);
    }
  }

  /**
   * This player's routing table, as stored on `console.routing`.
   *
   * ⚠⚠ **The undeletable catch-all is NOT here.** It is appended by the
   * evaluator, so it cannot be edited away by writing the clientState
   * key directly. *Every frame must land somewhere* is an invariant,
   * not a default a client gets to overwrite.
   *
   * A player who has never touched routing gets {@link DEFAULT_ROUTING},
   * whose copy-to-Attention rule ships **on** — a convenience on a
   * desktop, where the frame is in World anyway, and the safety net on
   * a phone, where World may not be the feed you are looking at.
   */
  public getRoutingRules(): readonly RoutingRule[] {
    const raw = this.getClientState(ROUTING_STATE_KEY);
    return Array.isArray(raw) ? (raw as RoutingRule[]) : DEFAULT_ROUTING;
  }

  /**
   * SensorMixin.handleEnvelope override — multiplex the envelope to
   * every connected Interactive. Reached after `filterEnvelope` (the
   * shadowable extension point on SensorMixin). When `interactives`
   * is empty (netdead Avatar) the for-each is a no-op but the
   * `handleEnvelope` body itself runs, so server-side reactions
   * (shadows, scripted behavior) fire regardless of wire state.
   */
  protected override handleEnvelope(envelope: EnvelopeTemplate): void {
    for (const interactive of forwardingTargets(this)) {
      interactive.sendEnvelope(envelope);
    }
  }

  /**
   * Cleanup hook. Cancels the periodic-save timer, unregisters from
   * PlayerApi, and detaches every live Interactive.
   *
   * ⚠ It saves NOTHING (money-sweep D8). A save from here could not write:
   * a capture awaits before its snapshot, and by then the body is
   * destroyed. A body leaves on its record through
   * `PersistableApi.retire` (sign-out), which snapshots and destructs in
   * one tick; a death saves the drained body before it reverts.
   */
  public onDestruct(): void {
    // Final-flush + evict the identity-memory working set (fire-and-
    // forget — `onDestruct` is synchronous).
    void this.evictAndFlushBeliefs().catch((err) => {
      console.error(
        `Avatar.onDestruct: belief flush failed for playerId=${this.playerId}:`,
        err,
      );
    });

    this.clearSignOutRecheck();
    // A guest's map lives only in memory for the visit — the visit is over.
    if (this.getIsGuest()) {
      const ownerKey = this.mapOwnerKey();
      void import('../../api/navigation')
        .then(({ NavigationApi }) => NavigationApi.forgetSessionMap(ownerKey))
        .catch((err) => {
          console.error(`Avatar.onDestruct: forgetting the guest map failed for playerId=${this.playerId}:`, err);
        });
    }
    PlayerApi.unregisterAvatar(this);
    // Snapshot — detach() mutates the underlying set via removeInteractive.
    for (const interactive of [...this.interactives]) {
      interactive.detach();
    }
  }

  /** Bring the body's own clocks to the moment the session left (sleep D11). */
  protected override settleToLeaving(): void {
    let now: number;
    try {
      now = WorldClockApi.getNow().rawValue();
    } catch {
      // @quiet no world clock (a bare test): nothing to settle.
      return;
    }
    // Every clock the BODY froze while linkdead, brought to now (the freeze
    // integrates nothing), then wound back to the drop. ⚠ The body's own
    // clocks only (found by the finalize audit): what it carries was never
    // frozen (food spoiled through the window, honestly), and winding it
    // back would bill the window twice.
    this.reconcileMetabolism();
    this.getConsciousness();
    if (MixinApi.isThermalRegulation(this)) this.reconcileThermalRegulation();
    if (MixinApi.isThermal(this)) this.reconcileThermal();
    if (MixinApi.isCaster(this)) this.reconcileFaculty();
    if (this._leftAtS > 0 && this._leftAtS < now) this.shiftOwnClocks(this._leftAtS - now);
  }

  /**
   * ⭐⭐ **Teach a rule once, then never nag** (persistence-model N11/D12):
   * say `line` to this person if the hint `key` has been shown on no game
   * day yet, or on exactly one EARLIER day — so at most twice, never twice
   * in a day, then never again. The days live in the setting `hints.<key>`.
   * Returns whether it spoke. `opts.times` lowers the ceiling: a line
   * that is a moment rather than a rule (the TPA's first jump) is said
   * once, ever (`times: 1`).
   */
  public teachOnce(key: string, line: Mml, opts?: { times?: number }): boolean {
    const setting = `hints.${key}`;
    const shown = (this.getSetting<unknown[]>(setting) ?? []).filter((d): d is number => typeof d === "number");
    const today = Math.floor(WorldClockApi.getNow().rawValue() / 86_400);
    const times = Math.min(2, Math.max(1, opts?.times ?? 2));
    if (shown.length >= times || shown.includes(today)) return false;
    this.setSetting(setting, [...shown, today], this);
    MessageApi.scene(this).topic("sense.survey").toSelf(line).send();
    return true;
  }

  /** Bring this body up and hold it at the surface of the water it is in. */
  protected override async holdIfInWater(): Promise<void> {
    try {
      const medium = BiomeApi.mediumFor(this);
      if (!medium.immersed || medium.tag !== 'water') return;
      const place = this.getContainer();
      if (place !== null && MixinApi.isWaterPlace(place)) await place.holdAtSurface(this);
    } catch {
      // A hold that fails leaves the body where it was — the drain is
      // frozen while linkdead in any case.
    }
  }

  /* ── sandbox parking (Decision P) ──
   *
   * `parked` = this avatar's player is inside a circle on a wire body.
   * A parked avatar is present-but-unreachable: the presence emit is
   * suppressed (see onLinkdead), the residency sweep may not harvest
   * the body mid-visit (canEvict veto — bounded, sessions end), and
   * exit/reconnect re-attach to it. Runtime-only state.
   */
  private parked = false;

  public override isParked(): boolean {
    return this.parked;
  }

  public setParked(value: boolean): void {
    this.parked = value;
  }

  /**
   * Connected while parked — the presence half of Decision N.
   *
   * A parked avatar owns no sockets (they moved to the vessel), so the
   * inherited "any Interactives?" answer is `false`, and every consumer
   * of it treats the player as offline: `who` stops listing them,
   * `tell <name>` resolves to nothing at all (the `online` scope is
   * empty, so the arg fails `at least 1`), the presence roster drops
   * them, notifications stop. Found live: stepping into your own circle
   * made you unreachable to the whole world — the precise opposite of
   * "the wire is unsurveillable, not unreachable."
   *
   * So reachability follows the person: this is the read-side twin of
   * `forwardingTargets` (the write side), and both keep the field body
   * as the stable identity everyone addresses while the vessel does the
   * actual carrying. `isConnected` is boundary-exempt (transport
   * plumbing), so a field-context caller may ask a circle-resident
   * vessel this one question.
   */
  public override isConnected(): boolean {
    if (super.isConnected()) return true;
    if (!this.parked) return false;
    const live = SandboxApi.activeBodyFor(this.getPlayerId());
    return (
      live !== null &&
      live !== (this as Avatar) &&
      !live.isDestroyed() &&
      live.isConnected()
    );
  }

  /**
   * Residency veto while parked: the body must be re-attachable at
   * exit. The spine's capture at park time covers crash durability; the
   * veto covers availability. Chains to the Persistable fall-through
   * for the unparked case.
   */
  public override canEvict(context: EvictionContext): VetoResult {
    if (this.parked) {
      return { ok: false, reason: 'parked: its player is inside a circle' };
    }
    return super.canEvict(context);
  }

  /* ── fork/merge slices (sandbox Decision Q) ── */

  /**
   * Presentation slice: what a wire body needs so the person is
   * recognizably themselves (name; species rides recognition, gear does
   * not travel). Fork-only for the sandbox — the merge allowlist never
   * includes it, so nothing here flows back.
   */
  public forkSlice_Presentation(): unknown {
    return {
      honorific: this.getHonorific(),
      name: this.getName(),
      surname: this.getSurname(),
      nameSuffix: this.getNameSuffix(),
    };
  }

  /**
   * Embodiment slice (fork-only): what KIND of living body this is.
   *
   * A projection of a person is still that person's kind of body —
   * it carries their species (hence body plan, hence the ability to
   * walk and act) and the plain fact of being alive. Without both, the
   * vessel is a statue you are trapped inside: `requiresAnimate`
   * refuses `go`, so you can't even leave (found live).
   *
   * Deliberately NOT the body's condition: no wounds, no fatigue, no
   * gear. Baseline mint (Decision C) means a healthy body of the right
   * kind, not a copy of the one you left parked. Nothing here merges
   * back — the allowlist is epistemic-only.
   */
  public forkSlice_Embodiment(): unknown {
    return {
      // Reference data (shared, read-only, boundary-exempt), so the
      // live ref is safe to hold from inside a circle.
      species: this.getSpecies(),
      lifecycleState: this.getLifecycleState(),
    };
  }

  public mergeSlice_Embodiment(slice: unknown): void {
    const s = slice as {
      species?: ReturnType<Avatar['getSpecies']>;
      lifecycleState?: string;
    };
    if (s?.species) this.setSpecies(s.species);
    if (s?.lifecycleState) this.setLifecycleState(s.lifecycleState);
  }

  public mergeSlice_Presentation(slice: unknown): void {
    const s = slice as {
      honorific?: string;
      name?: string;
      surname?: string;
      nameSuffix?: string;
    };
    if (typeof s?.name === 'string' && s.name.length > 0) {
      this.setName(s.name);
    }
    this.setHonorific(s?.honorific);
    this.setSurname(s?.surname);
    this.setNameSuffix(s?.nameSuffix);
  }

  /**
   * ⭐ Map-keeping is {@link CartographerMixin}'s, not this class's —
   * ~220 lines of conversion lived here and did not belong. What stays
   * is the one fact only the Avatar family can answer: **whether this
   * body has anywhere durable to file a map.**
   *
   * A wire body persists nothing (a circle's geography is not real
   * geography, and must not be written onto the person wearing the
   * body), and a guest is a throwaway persona with no `/home` branch.
   * Both already answer `shouldPersist() → false`, so this reads an
   * existing honest fact rather than inventing a second one.
   *
   * ⚠ `super.keepsMaps()` first, and not because an Avatar could fail
   * it — every Avatar has a minted identity, so the mixin's floor
   * (*is there a durable handle to file under*) is always true here.
   * It is in the chain so the override READS as what it is: the
   * family's extra condition on top of the capability's own, rather
   * than a replacement that would silently drop the floor if the
   * family's answer ever stopped implying it.
   *
   * ⚠ The `map` VERB stays on this class's `commandContributions`, and
   * deliberately: reading a map is a PLAYER's affordance (the document
   * is under `/home/<key>`, and NPCs do not type), while keeping one is
   * a capability. An NPC guide composes the mixin and gets no verb it
   * could never use.
   */
  public override keepsMaps(): boolean {
    // ⭐ A guest keeps a map for the length of the visit (owner, review: a
    // guest is the newcomer the navigation card is for) — never written
    // down: its owner key is a session key (see {@link mapOwnerKey}). A wire
    // body still keeps none (a circle's geography is not real geography).
    return super.keepsMaps() && (this.getIsGuest() || this.shouldPersist());
  }

  /**
   * A guest's map files under a SESSION key — held in memory for the visit
   * and never saved (`NavigationLogic`'s session maps); everyone else's
   * under their identity.
   */
  public override mapOwnerKey(): string {
    const key = super.mapOwnerKey();
    return this.getIsGuest() && key ? `session:${key}` : key;
  }

  public toString(): string {
    return `[Avatar ${this.fullName} playerId=${this.playerId}]`;
  }
}

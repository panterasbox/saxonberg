/**
 * CardRegistry — singleton Idea holding the card set's runtime state.
 *
 * Lives at `/platform/idea/registry/CardRegistry`. The thin `CardApi` facade at
 * `api/card.ts` is the only legitimate caller — every public method
 * carries a gate admitting that module, the `CardLogic` singleton at
 * `/platform/idea/api/card`, and internal self-calls.
 *
 * ## ⚠ The structural call, stated
 *
 * The card set does **not** live inside `MqlSubscriptionRegistry`.
 * `inspection-pane.md` argued *"the card set IS the existing
 * subscription registry, and there is no second registry to drift"* —
 * and that argument rested on every card being a subscription. After
 * this build most cards are static (`payload` and `client` sources are
 * not MQL at all, and a prompt card never was), so the identity is
 * broken, and keeping them fused would put non-MQL state in the MQL
 * substrate.
 *
 * The drift risk therefore moves to *card ↔ its subscription handle*,
 * and it is closed by making the card **own** the handle:
 * `instanceId === subscriptionId` for a live card, every teardown goes
 * through `close`, and a test asserts zero orphan subscriptions after
 * closing every card.
 *
 * ## ⭐ One sweep, not a timer per card
 *
 * Lifetime is a **relevance window since last touched**, evicted by one
 * recurring sweep over the whole set — the `ResidencyLogic` shape. A
 * timer per card would be N clocks; the client's own husk `setInterval`
 * is deleted in the same build for the same reason. There is exactly
 * one clock and the server owns it, so `client-card list` and the
 * client agree.
 */

import type {
  CardCloseReason,
  CardId,
  CardOpenedEnvelope,
  CardPayload,
  CardTouchedEnvelope,
  CardClosedEnvelope,
  CardPinnedEnvelope,
  StuffDetailRecord,
  StuffRefRecord,
  StuffKind,
  LookSegment,
  WidthClass,
  CardPlacement,
  CardRole,
  CardArrangedEnvelope,
  ArrangementCard,
  TerminalFilter,
} from '@saxonberg/types';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import { CARDS, CARDS_BY_NAME, type CardDefinition, type CardPayloadKind } from '../../../lib/connection/Cards';
import { Idea } from '../../../lib/stuff/Idea';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Sensor } from '../../../lib/message/Sensor';
import type { CommandGiver } from '../../../lib/command/CommandGiver';
import type Interactive from '../Interactive';
import { MixinApi } from '../../../api/mixin';
import { ExecutionContextApi } from '../../../api/execution-context';
import { SecurityApi } from '../../../api/security';
import { StuffApi } from '../../../api/stuff';
import { ScheduleApi, type ScheduleHandle } from '../../../api/schedule';
import { ShellApi } from '../../../api/shell';
import { WorldClockApi } from '../../../api/worldclock';
import { DeadlineQueue } from '../../../lib/collections/DeadlineQueue';
import { Mml } from '../../../api/mml';
import { MqlApi } from '../../../api/mql';
import { ChatApi } from '../../../api/chat';
import { SubjectApi } from '../../../api/subject';
import { PerceptionApi } from '../../../api/perception';
import {
  SubscriptionApi,
  resolveFieldSet,
} from '../../../api/subscription';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

/**
 * Admits the Api facade, the `CardLogic` singleton — by template path
 * for a call inside one of its own proxied method frames, AND by module
 * for one that is not — and internal `this.foo()` self-calls.
 *
 * ⚠ **The module clause is what lets the SWEEP run.** `CardLogic`
 * installs one recurring `ScheduleApi` callback; by the time it fires,
 * the method frame that installed it is long gone, so there is no
 * principal for `FromTemplate` to match and the sweep would be denied
 * on every tick — silently, because a scheduled callback has no caller
 * to report to. The module identity survives, because the closure is
 * lexically in `CardLogic.ts`.
 */
const CardApiCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/card#CardApi'),
  SecurityPolicies.FromModule('/platform/idea/api/CardLogic#CardLogic'),
  SecurityPolicies.FromTemplate('/platform/idea/api/card'),
  SecurityPolicies.SelfOnly,
);

/** A card's resolved content, whichever source produced it. */
export type CardRecord = StuffRefRecord | StuffDetailRecord;

/** One open card. */
export interface CardState {
  interactive: Interactive;
  /**
   * Server-minted. **IS the MQL subscription id when the card is live**,
   * which is what lets a live card's deltas keep riding
   * `subscription-delta` with no join table.
   */
  instanceId: string;
  cardId: CardId;
  /**
   * ⭐ The normalized command that produced it — the card's IDENTITY.
   * Two opens with the same key are one card.
   */
  key: string;
  /** Effective: the catalogue default, overridden by the player. */
  pinned: boolean;
  openedAt: number;
  /** The relevance window reads this; `touch` resets it. */
  lastTouchedAt: number;
  /**
   * When the content was resolved — the honesty stamp. Static cards
   * only: a live card has no stale answer, and stamping one would
   * invite the refresh control that hides a wake which never fires.
   */
  takenAt?: number;
  title?: string;
  /** The title was given at birth — a many-row mql card keeps it over the
   * first row's name (the stock sheet is not "an ice bin"). */
  titleExplicit?: boolean;
  subjectId?: string;
  promptId?: string;
  /** The MML the controller already emitted; absent when `noProse`. */
  prose?: string;
  /** What the subject IS — inspection cards only. */
  subjectKind?: StuffKind;
  /** ⭐ What `look` said, by shape and source (client-surface D1). */
  segments?: LookSegment[];
  /**
   * ⭐⭐ Whether THIS card holds a subscription (client-surface D4): a
   * per-instance fact, `def.live && (placed || role || pinned)`. A card
   * that just flows through the feed is a snapshot with a `takenAt`; the
   * one you placed, pinned, or that fills a role keeps answering.
   */
  live: boolean;
  /** Its width class (client-surface D5). */
  size: WidthClass;
  /** The size it had before it grew into the one-card medium/full slot. */
  sizeBefore?: WidthClass;
  /** Set when the player placed it — units, never pixels. */
  placed?: CardPlacement;
  /** In the tray. */
  minimized: boolean;
  /** A role it fills — the `here` room card, the primary terminal. */
  role?: CardRole;
  records?: CardRecord[];
  payload?: CardPayload;
  /**
   * ⭐ The server's word that this card is ABOUT something private
   * (broadcast-ready D8) — a terminal filtered to a player-made channel
   * or a group handle. A streamer's client shows it as a husk (title
   * only) while on air. Its frames carry their own privacy tag.
   */
  private?: boolean;
  /**
   * ⭐ What a payload card's source keeps current (the which build) — the
   * params its subscription opens with. Absent: the card is a snapshot.
   */
  params?: unknown;
}

/** One open card as `client-card list` and `client-layout save` see it. */
export interface CardListing {
  instanceId: string;
  cardId: CardId;
  key: string;
  pinned: boolean;
  live: boolean;
  size: WidthClass;
  minimized: boolean;
  placed?: CardPlacement;
  role?: CardRole;
  /** What the card's header calls it — what an echo names it by. */
  title?: string;
  /** A terminal card's filter and bar — what an arrangement records. */
  terminal?: { filter: TerminalFilter; barId: string; primary: boolean };
}

/** The `client-card` actions that change a card's shape or place (D8). */
export type CardArrangeAction =
  | 'close'
  | 'minimize'
  | 'restore'
  | 'grow'
  | 'shrink'
  | 'maximize'
  | 'move'
  | 'place'
  | 'unplace';

/** What a caller supplies when opening or touching a card. */
export interface CardOpenOptions {
  /** The normalized command. Falls back to the definition's own. */
  key?: string;
  /**
   * ⭐ For a payload row with a `subscription`: the params that keep this
   * answer current (the which build). Omitted, the card stays a snapshot
   * even when kept — the answer is not one its source can re-read.
   */
  params?: unknown;
  subjectId?: string;
  promptId?: string;
  /**
   * ⭐ The MML the controller **already emitted to the terminal**.
   *
   * Materialized here, against this card's own viewer, with the same
   * `Mml.toString(recipient)` the Scene composer uses to build the
   * frame — so the card's prose and the scrollback's are one payload
   * rendered once, not two renderings that can drift. That is what
   * makes `terminal` mode a real mode rather than a second renderer,
   * and what makes the equality assertion literal.
   *
   * Ignored when the card declares `noProse`.
   */
  prose?: Mml;
  /**
   * ⭐ The same lines as `prose`, split by shape and source — built by the
   * controller in step with the prose it emitted (client-surface D1).
   * Already materialized for this card's viewer.
   */
  segments?: LookSegment[];
  /** Overrides the catalogue default (an arrangement never does). */
  pinned?: boolean;
  /**
   * A role the card fills from birth — the primary terminal. Carried on
   * `card-opened` itself: set after the open, the role reached no client
   * (`card-arranged` reports shape, not role) and the stage never found
   * its primary (the drive's browser half).
   */
  role?: CardRole;
  /** An arrangement's recorded shape and place (client-surface D5). */
  size?: WidthClass;
  placed?: CardPlacement;
  minimized?: boolean;
  /**
   * ⭐ What this card is CALLED, when the producer knows better than the
   * catalogue does. A `payload` card has no projected record to take a
   * name from, so without this a column of wiki reads is a column of
   * cards all called "the wiki" — unscannable. A one-subject mql card
   * derives its own from the subject; a many-row one (the stock sheet)
   * keeps a title given here over its first row's name.
   */
  title?: string;
  /**
   * ⭐ A `payload`-source card's body, **supplied by the controller that
   * already computed it**.
   *
   * The alternative — a producer on this side re-deriving the roster,
   * the releases, the wiki page — would be two computations of one
   * answer, which is the two-copies-of-one-sentence shape at the level
   * of data rather than words. `WhoController` already builds
   * `RosterRow[]` to render its prose; the card carries that same array,
   * so the card and the scrollback cannot disagree.
   *
   * Validated against the catalogue's declared `producer`: a card that
   * says it carries a roster and is handed releases is a programming
   * error, not a rendering variation.
   */
  payload?: CardPayload;
}

/**
 * How long an unpinned, non-live card is kept after its last touch.
 * The window is a fact about ATTENTION, not about card kinds — see
 * card-surface.md. Swept by the ONE recurring pass `installSweep`
 * arms (never a timer per card).
 */
const DEFAULT_WINDOW_MS = 10 * 60_000;

/** How often the sweep looks. See the note on {@link DEFAULT_WINDOW_MS}. */
const SWEEP_INTERVAL_MS = 30_000;

const CardRegistryBase = Idea;

/**
 * A card's prose is one synchronous READ: a room's description names everything
 * in it, and without a hold each name walked the light (controllers-are-io D27).
 */
function steadyProse(prose: Mml, holder: Parameters<Mml['toString']>[0]): string {
  const release = PerceptionApi.holdLightSteady();
  try {
    return prose.toString(holder);
  } finally {
    release();
  }
}

export default class CardRegistry extends CardRegistryBase {
  /** A connection's own cards, kept in memory by its socket: plumbing, never saved, never another person's. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** The ONE recurring sweep handle — retained so re-install is a no-op. */
  private sweepHandle: ScheduleHandle | null = null;

  /**
   * Self-warming boot (the boot()-retirement shape; no
   * `CardApi.boot()` sequencer line): install the relevance-window
   * sweep when the boot manifest clones this Registry.
   */
  public override async onCreate(_context?: unknown): Promise<void> {
    this.installSweep();
  }

  /**
   * Install the relevance-window sweep (idempotent). One recurring
   * callback for the whole card set — never a timer per card.
   *
   * ⚠ A scheduled callback fires long after the frame that installed
   * it, under `ScheduleApi`'s own root — so the tick lands on the
   * deliberately ungated {@link sweepTick}, whose inner `this.sweep`
   * self-call is what `SelfOnly` admits. (The old Api-side install
   * re-planted the principal with an inner `runRoot`; a platform/idea
   * file may not push frames, and does not need to.)
   */
  @CallSecurity(CardApiCallers)
  public installSweep(): void {
    if (this.sweepHandle) return;
    this.sweepHandle = ScheduleApi.recurring(SWEEP_INTERVAL_MS, () => {
      this.sweepTick();
    });
  }

  /**
   * One sweep pass at the default window. Deliberately ungated: the
   * scheduled tick's caller is `ScheduleApi`'s root, and the sweep is
   * idempotent maintenance — every state mutation behind it stays on
   * the gated methods this self-call reaches.
   */
  public sweepTick(): void {
    this.sweep(DEFAULT_WINDOW_MS);
  }

  @CallSecurity(CardApiCallers)
  public _resetSweepForTesting(): void {
    if (this.sweepHandle) ScheduleApi.cancel(this.sweepHandle);
    this.sweepHandle = null;
  }

  @CallSecurity(CardApiCallers)
  public _sweepHandleCountForTesting(): number {
    return this.sweepHandle ? 1 : 0;
  }

  /**
   * Residency veto — a load-bearing process-lifetime singleton is never
   * culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  private cards: Map<Interactive, Map<string, CardState>> = new Map();
  /**
   * ⭐ When each feed next needs the sweep to look at it (sweep-2 K13), in
   * real milliseconds: the first instant one of its cards could age out, or
   * at once when something changed that could end one sooner. A feed of
   * pinned and role cards inside its keep-count is in it nowhere.
   *
   * ⭐ Touching a card needs no write here: it only ever puts the end off, and
   * the look that comes too early works the next one out. What brings an end
   * nearer says so by {@link lookAgain}: a card opened, unpinned, or out of
   * its role; the holder's `cards.*` settings; another holder.
   */
  private looks = new DeadlineQueue<Interactive>();

  /* ─── public surface ─── */

  /**
   * Open a card, or **touch** the one that already carries this key.
   *
   * ⭐ Dedup is the whole identity model: `who` twice is one card,
   * `look a` / `look b` / `look a` is two with `a` back in front.
   * Returns the card's instance id.
   */
  @CallSecurity(CardApiCallers)
  public open(
    interactive: Interactive,
    cardId: CardId,
    opts: CardOpenOptions = {},
  ): string | null {
    const def = CARDS_BY_NAME[cardId];
    if (!def) return null;

    const key = opts.key ?? def.command;
    /*
     * ⭐⭐ **The feed is a LOG, so a card STACKS by default.**
     *
     * It was an index keyed on the normalized command: asking twice
     * touched one card and moved it. That reads well on paper and badly
     * in the hand — you looked at something and the column did not
     * change, and when the touched card was already on screen the prose
     * was suppressed too, so the command appeared to do nothing at all.
     * A transcript does not dedupe; neither does this.
     *
     * ⚠ Only the surfaces that ARE one thing stay singletons — an
     * editor, a git panel, a composer. `prompt` is keyed on its
     * `promptId`, so it is unique by construction rather than by flag.
     */
    if (def.singleton === true) {
      const existing = this.findByKey(interactive, key);
      if (existing) {
        this.touchState(existing, opts);
        return existing.instanceId;
      }
    }

    const holder = this.viewerOf(interactive);
    if (!holder) return null;

    /*
     * ⚠ **A subject-bound card pushed without a subject defaults to
     * where the viewer IS.** A push names a card KIND, not a thing, so
     * a subject-bound row pushed programmatically would otherwise
     * resolve to nothing. The viewer's container is the one subject
     * that can be inferred without guessing — it is where they are, not
     * a pick among things they might have meant.
     */
    const subjectBound =
      def.source.kind === 'mql' && def.source.needsSubject === true;
    if (
      subjectBound &&
      opts.subjectId === undefined &&
      MixinApi.isContainable(holder)
    ) {
      const here = holder.getContainer();
      if (here) opts = { ...opts, subjectId: here.stuffId };
    }

    let role: CardRole | undefined = opts.role;
    if (subjectBound && opts.subjectId) {
      /*
       * ⭐⭐ **The `here` role** (client-surface D10, #53/#92): a look at
       * the place you stand in is the room card. It is an ordinary
       * inspection card — what makes it THE room card is only this rule:
       * while you have not KEPT it, the next look at the place you stand
       * in REBINDS it (you walked; it walked with you), so twenty rooms
       * at a run leave one card, not twenty.
       *
       * ⭐ Kept means pinned, resized, or sent to the tray — the player
       * did something to say *this one*. A kept room card gives up the
       * role and stays, an ordinary card about the room it showed, and
       * the new place gets a new card. Nothing here knows WHY the look
       * happened: arriving looks, and the look is what inspects.
       */
      const here = MixinApi.isContainable(holder) ? holder.getContainer() : null;
      if (here && here.stuffId === opts.subjectId) {
        const current = this.findRole(interactive, 'here');
        if (current && !this.isKept(current)) {
          this.rebind(current, opts);
          return current.instanceId;
        }
        // ⭐ Chat and Post are pages (forums W12b): a room card nobody asked
        // for — the look the runtime forces on arrival — does not open
        // beside their dock. The look still answers in the terminal; a look
        // the player types opens the card, as anywhere.
        if (!current && this.unaskedInPageMode(holder)) return null;
        if (current) {
          delete current.role;
          this.lookAgain(interactive);
          this.syncLive(current);
          this.pushArranged(current);
        }
        role = 'here';
      } else {
        /*
         * ⭐ **A subject already up is TOUCHED, not stacked** (#50): the
         * second look at the stool brings its card forward with the new
         * answer rather than a husk of the first one below it.
         */
        const same = this.findSubjectCard(interactive, cardId, opts.subjectId);
        if (same) {
          this.touchState(same, opts);
          return same.instanceId;
        }
      }
    }

    const now = WorldClockApi.wallNowMs();
    const state: CardState = {
      interactive,
      instanceId: `card-${SecurityApi.uuid()}`,
      cardId,
      key,
      pinned: opts.pinned ?? def.pinnedByDefault,
      ...(opts.title ? { title: opts.title, titleExplicit: true } : {}),
      openedAt: now,
      lastTouchedAt: now,
      ...(opts.subjectId ? { subjectId: opts.subjectId } : {}),
      ...(opts.promptId ? { promptId: opts.promptId } : {}),
      ...(opts.prose && !def.noProse
        ? { prose: steadyProse(opts.prose, holder) }
        : {}),
      ...(opts.segments ? { segments: opts.segments } : {}),
      live: false,
      size: opts.size ?? 'unit',
      minimized: opts.minimized ?? false,
      ...(opts.placed ? { placed: { ...opts.placed } } : {}),
      ...(role ? { role } : {}),
      ...(opts.params !== undefined ? { params: opts.params } : {}),
      ...(def.private === true ? { private: true } : {}),
    };

    // A payload body is the controller's answer, live or not.
    if (def.source.kind === 'payload') this.resolveInto(def, state, holder, opts);
    if (this.wantsLive(state)) {
      if (!this.subscribe(state)) return null;
    } else {
      this.resolveInto(def, state, holder, opts);
      state.takenAt = now;
    }

    let bucket = this.cards.get(interactive);
    if (!bucket) {
      bucket = new Map();
      this.cards.set(interactive, bucket);
    }
    bucket.set(state.instanceId, state);
    this.lookAgain(interactive);

    const template: Omit<CardOpenedEnvelope, 'frameId'> = {
      type: 'card-opened',
      instanceId: state.instanceId,
      cardId,
      key,
      live: state.live,
      pinned: state.pinned,
      size: state.size,
      minimized: state.minimized,
      ...(state.placed ? { placed: state.placed } : {}),
      ...(state.role ? { role: state.role } : {}),
      ...(state.takenAt !== undefined ? { takenAt: state.takenAt } : {}),
      ...(state.title !== undefined ? { title: state.title } : {}),
      ...(state.subjectId ? { subjectId: state.subjectId } : {}),
      ...(state.promptId ? { promptId: state.promptId } : {}),
      ...(state.prose ? { prose: state.prose } : {}),
      ...(state.records ? { result: state.records } : {}),
      ...(state.payload ? { payload: state.payload } : {}),
      ...(state.subjectKind ? { subjectKind: state.subjectKind } : {}),
      ...(state.segments ? { segments: state.segments } : {}),
      ...(state.private ? { private: true } : {}),
      ...(def.span ? { span: def.span } : {}),
    };
    holder.onEnvelope(template);
    return state.instanceId;
  }

  /**
   * Bring a card forward and reset its window; re-resolve it if static.
   * Returns false when no card carries that key.
   */
  @CallSecurity(CardApiCallers)
  public touchCard(
    interactive: Interactive,
    key: string,
    opts: CardOpenOptions = {},
  ): boolean {
    const found = this.findByKey(interactive, key);
    if (!found) return false;
    this.touchState(found, opts);
    return true;
  }

  /**
   * Pin / unpin.
   *
   * ⚠⚠ **`cardRef` resolves by KEY first**, then catalogue name, then
   * instance id — and the order is a defect found by DRIVING.
   *
   * Two `who` cards can be open at once (`who` and `who --here` are
   * different commands, so they are different cards). Resolving by
   * catalogue name first meant both cards' pin controls sent
   * `client-card pin who`, and the server acted on whichever it found
   * first: **two controls, identical labels, acting on one thing.** A
   * control that does not act on the card it is on is worse than a
   * missing one.
   *
   * The KEY is the card's identity and is unique by construction, so it
   * is the ref the client sends. The catalogue name still resolves —
   * `client-card pin subject` is the form the verb's own help shows,
   * and
   * it is unambiguous whenever only one card of that kind is open. The
   * instance id resolves last and is never SHOWN: it is a server-minted
   * `card-<uuid>`, and printing that at a player is the transport
   * leaking into the interface.
   */
  @CallSecurity(CardApiCallers)
  public setPinned(
    interactive: Interactive,
    cardRef: string,
    pinned: boolean | null,
  ): boolean {
    const state = this.findRef(interactive, cardRef);
    if (!state) return false;

    // `null` = hand the decision back to the catalogue's own default.
    const next = pinned ?? CARDS[state.cardId].pinnedByDefault;
    state.pinned = next;
    this.lookAgain(interactive);
    // Unpinning restarts the window rather than backdating it: a card
    // the player just touched a control on is a card they are looking
    // at, and ageing it out on the next sweep would be a surprise.
    state.lastTouchedAt = WorldClockApi.wallNowMs();

    const holder = this.viewerOf(interactive);
    if (holder) {
      const template: Omit<CardPinnedEnvelope, 'frameId'> = {
        type: 'card-pinned',
        instanceId: state.instanceId,
        pinned: next,
      };
      holder.onEnvelope(template);
    }
    // Pinning is attention: a pinned card of a live kind keeps answering.
    this.syncLive(state);
    return true;
  }

  /** Close one card, stating the reason. */
  @CallSecurity(CardApiCallers)
  public close(
    interactive: Interactive,
    instanceId: string,
    reason: CardCloseReason,
  ): boolean {
    const bucket = this.cards.get(interactive);
    const state = bucket?.get(instanceId);
    if (!bucket || !state) return false;
    this.teardown(state);
    bucket.delete(instanceId);
    if (bucket.size === 0) {
      this.cards.delete(interactive);
      this.looks.drop(interactive);
    }

    const holder = this.viewerOf(interactive);
    if (holder) {
      const template: Omit<CardClosedEnvelope, 'frameId'> = {
        type: 'card-closed',
        instanceId,
        reason,
      };
      holder.onEnvelope(template);
    }
    return true;
  }

  /** The open cards for one interactive — the `client-card list` report. */
  @CallSecurity(CardApiCallers)
  public list(interactive: Interactive): CardListing[] {
    const bucket = this.cards.get(interactive);
    if (!bucket) return [];
    return [...bucket.values()].map((s) => ({
      instanceId: s.instanceId,
      cardId: s.cardId,
      key: s.key,
      pinned: s.pinned,
      live: s.live,
      size: s.size,
      minimized: s.minimized,
      ...(s.placed ? { placed: s.placed } : {}),
      ...(s.role ? { role: s.role } : {}),
      ...(s.title !== undefined ? { title: s.title } : {}),
      ...(s.payload?.kind === 'terminal'
        ? {
            terminal: {
              filter: s.payload.filter,
              barId: s.payload.barId,
              primary: s.payload.primary,
            },
          }
        : {}),
    }));
  }

  /**
   * ⭐⭐ Open exactly the cards an arrangement names — the SERVER
   * resolving a workspace, not the client replaying it.
   *
   * ⚠ **Subject cards are skipped.** An arrangement is a statement about
   * a WORKSPACE; a card about a particular person is a statement about a
   * MOMENT, and restoring one next week would be restoring an answer to
   * a question nobody is asking.
   */
  @CallSecurity(CardApiCallers)
  public applyArrangement(
    interactive: Interactive,
    wanted: readonly ArrangementCard[],
    primaryFilter?: TerminalFilter,
  ): { opened: number; closed: number } {
    const want = new Map<CardId, ArrangementCard>();
    const terminals: ArrangementCard[] = [];
    for (const c of wanted) {
      const id = c.cardId as CardId;
      if (!CARDS_BY_NAME[id] || this.isSubjectCard(id)) continue;
      // ⭐ An arrangement may name SEVERAL terminals — each its own card.
      if (id === 'terminal') terminals.push(c);
      else if (!want.has(id)) want.set(id, c);
    }
    const bucket = this.cards.get(interactive);
    let closed = 0;

    if (bucket) {
      for (const [instanceId, state] of [...bucket.entries()]) {
        if (this.isSubjectCard(state.cardId)) continue;
        // The primary terminal is never closed by a rearrange; the other
        // terminals are re-opened from the arrangement below.
        if (state.role === 'primary') continue;
        const spec = state.cardId === 'terminal' ? undefined : want.get(state.cardId);
        if (spec) {
          // Already open and still wanted — keep it (closing and reopening
          // would blank it), and give it the arrangement's shape and place.
          want.delete(state.cardId);
          this.applySpec(state, spec);
          continue;
        }
        this.close(interactive, instanceId, 'rearranged');
        closed++;
      }
    }

    let opened = 0;
    for (const [cardId, spec] of want) {
      const opts: CardOpenOptions = {
        ...(spec.pinned !== undefined ? { pinned: spec.pinned } : {}),
        ...(spec.size ? { size: spec.size } : {}),
        ...(spec.placed ? { placed: spec.placed } : {}),
        ...(spec.minimized !== undefined ? { minimized: spec.minimized } : {}),
      };
      if (this.open(interactive, cardId, opts) !== null) opened++;
    }

    // ⭐⭐ Every mode has a PRIMARY terminal (client-surface D6): the
    // arrangement's, else the mode's default filter — minted whenever none
    // is up, retargeted when one is.
    //
    // ⚠ Only when the caller names the MODE (its filter) or the
    // arrangement names a primary — a bare re-arrange of cards is not a
    // mode entry and touches no terminal (B15).
    const primarySpec = terminals.find((t) => t.terminal?.primary === true);
    const primaryWant = primarySpec?.terminal?.filter ?? primaryFilter;
    if (primaryWant !== undefined) {
      const primary = this.findRole(interactive, 'primary');
      if (primary) {
        this.retarget(primary, primaryWant);
        if (primarySpec) this.applySpec(primary, primarySpec);
      } else if (this.openTerminal(interactive, primaryWant, { primary: true, spec: primarySpec })) {
        opened++;
      }
    }
    for (const t of terminals) {
      if (t === primarySpec) continue;
      if (this.openTerminal(interactive, t.terminal?.filter ?? {}, { spec: t })) opened++;
    }
    return { opened, closed };
  }

  /**
   * ⭐ Open a terminal card (client-surface D6) with its own bar. Its
   * `barId` is minted here and never changes, so its input mode stays its
   * own across retargets. Returns the instance id, or null.
   */
  @CallSecurity(CardApiCallers)
  public openTerminal(
    interactive: Interactive,
    filter: TerminalFilter,
    opts: { primary?: boolean; spec?: ArrangementCard } = {},
  ): string | null {
    const barId = `bar-${SecurityApi.uuid()}`;
    const spec = opts.spec;
    const id = this.open(interactive, 'terminal', {
      key: this.terminalKey(filter),
      title: this.terminalTitle(filter),
      payload: { kind: 'terminal', filter, barId, primary: opts.primary === true },
      ...(spec?.size ? { size: spec.size } : opts.primary ? { size: 'medium' as const } : {}),
      ...(spec?.placed ? { placed: spec.placed } : {}),
      ...(spec?.minimized !== undefined ? { minimized: spec.minimized } : {}),
      ...(opts.primary ? { role: 'primary' as const } : {}),
    });
    if (id === null) return null;
    const mode = spec?.terminal?.inputMode;
    if (mode) this.setInputMode(interactive, barId, mode);
    const opened = this.cards.get(interactive)?.get(id);
    if (opened) this.markTerminalPrivacyAsync(opened);
    return id;
  }

  /**
   * Point the primary terminal at a new filter (`cockpit terminal <view>`),
   * or open a new terminal beside it (`--beside`). Returns the card's id.
   */
  @CallSecurity(CardApiCallers)
  public showInTerminal(
    interactive: Interactive,
    filter: TerminalFilter,
    beside: boolean,
  ): string | null {
    const primary = this.findRole(interactive, 'primary');
    if (beside || !primary) {
      return this.openTerminal(interactive, filter, { primary: !primary });
    }
    this.retarget(primary, filter);
    return primary.instanceId;
  }

  /**
   * Make another terminal the primary (`cockpit terminal primary <card>`).
   * Returns the refusal reason, or null.
   */
  @CallSecurity(CardApiCallers)
  public promoteTerminal(interactive: Interactive, cardRef: string): string | null {
    const next = this.findRef(interactive, cardRef);
    if (!next) return 'unknown-card';
    if (next.cardId !== 'terminal') return 'not-a-terminal';
    const current = this.findRole(interactive, 'primary');
    if (current === next) return null;
    if (current) {
      delete current.role;
      this.lookAgain(interactive);
      this.setPrimaryFlag(current, false);
    }
    next.role = 'primary';
    next.minimized = false;
    this.setPrimaryFlag(next, true);
    return null;
  }

  private setPrimaryFlag(state: CardState, primary: boolean): void {
    if (state.payload?.kind === 'terminal') {
      state.payload = { ...state.payload, primary };
    }
    this.pushTerminal(state);
    this.pushArranged(state);
  }

  /** Change a terminal card's filter, keeping its bar. */
  private retarget(state: CardState, filter: TerminalFilter): void {
    if (state.payload?.kind !== 'terminal') return;
    state.payload = { ...state.payload, filter };
    state.key = this.terminalKey(filter);
    state.title = this.terminalTitle(filter);
    state.lastTouchedAt = WorldClockApi.wallNowMs();
    this.pushTerminal(state);
    this.markTerminalPrivacyAsync(state);
  }

  private pushTerminal(state: CardState): void {
    const holder = this.viewerOf(state.interactive);
    if (!holder) return;
    const template: Omit<CardTouchedEnvelope, 'frameId'> = {
      type: 'card-touched',
      instanceId: state.instanceId,
      key: state.key,
      ...(state.title !== undefined ? { title: state.title } : {}),
      ...(state.payload ? { payload: state.payload } : {}),
      ...(state.role ? { role: state.role } : {}),
      private: state.private === true,
    };
    holder.onEnvelope(template);
  }

  /**
   * ⭐ Resolve whether a terminal's channel is private (D8): a player-made
   * channel or an ad-hoc group handle is; an open-join band is not. Async
   * (the channel lookup is), so it lands as a `card-touched` — the frames
   * inside already carry their own privacy tag, so nothing private is
   * shown in the moment before it arrives.
   */
  /**
   * Fire {@link markTerminalPrivacy} from a sync path, caught: the frames
   * already carry their own privacy tag, so a failed channel lookup leaves
   * the card as it was — and a rejection nobody hears ends the process.
   */
  private markTerminalPrivacyAsync(state: CardState): void {
    this.markTerminalPrivacy(state).catch((err: unknown) => {
      console.warn(
        `CardRegistry: terminal privacy for '${state.instanceId}' unresolved: ` +
          (err instanceof Error ? err.message : String(err)),
      );
    });
  }

  private async markTerminalPrivacy(state: CardState): Promise<void> {
    const channel = state.payload?.kind === 'terminal' ? state.payload.filter.channel : undefined;
    let isPrivate = false;
    if (channel) {
      // ⭐ A subject's chat is named by its path (floor D21): private when
      // its readers are; an ad-hoc handle is always private.
      const subject = channel.startsWith('/') ? await SubjectApi.subjectAt(channel) : null;
      isPrivate = subject
        ? (await SubjectApi.readersWord(subject.getPath())) === 'private'
        : (await ChatApi.catalogue()).resolveHandle(channel) !== null;
    }
    if ((state.private === true) === isPrivate) return;
    state.private = isPrivate;
    this.pushTerminal(state);
  }

  /** The command that reproduces a terminal — what its refresh says. */
  private terminalKey(filter: TerminalFilter): string {
    if (filter.channel) return `cockpit terminal #${filter.channel}`;
    if (!filter.view && filter.label) return `cockpit terminal "${filter.label}"`;
    return `cockpit terminal ${filter.view ?? 'All'}`;
  }

  private terminalTitle(filter: TerminalFilter): string {
    if (filter.channel) return `#${filter.channel}`;
    return filter.view ?? filter.label ?? 'All';
  }

  /**
   * Is this open one nobody asked for, in a mode whose stage is a page
   * (Chat, Post)? Unasked: the innermost command is FORCED (the arrival
   * look), not typed or clicked.
   */
  private unaskedInPageMode(holder: Stuff): boolean {
    const stack = ExecutionContextApi.getCommandStack();
    if (stack[stack.length - 1]?.forced !== true) return false;
    return MixinApi.isSaxonbergClient(holder) && holder.stageIsPage();
  }

  /** Restore a terminal's input mode into the session's per-bar map. */
  private setInputMode(interactive: Interactive, barId: string, mode: string): void {
    const holder = this.viewerOf(interactive);
    if (!holder || !MixinApi.isClientState(holder)) return;
    const modes = {
      ...(holder.getClientState<Record<string, string>>('cockpit.inputModes') ?? {}),
      [barId]: mode,
    };
    holder.setClientState('cockpit.inputModes', modes);
    holder.pushClientStateUpdate('cockpit.inputModes', modes);
  }

  /** Give an open card an arrangement's recorded shape and place. */
  private applySpec(state: CardState, spec: ArrangementCard): void {
    if (spec.size) state.size = spec.size;
    if (spec.minimized !== undefined) state.minimized = spec.minimized;
    if (spec.pinned !== undefined) state.pinned = spec.pinned;
    this.lookAgain(state.interactive);
    if (spec.placed) state.placed = { ...spec.placed };
    else delete state.placed;
    this.syncLive(state);
    this.pushArranged(state);
  }

  /**
   * ⭐ A prompt settled — close the card that was waiting on it.
   *
   * This is where the retired `unanswered` hold's guarantee lives now.
   * A prompt card opens PINNED, so the sweep never reaches it; the only
   * thing that ends it is the answer.
   */
  @CallSecurity(CardApiCallers)
  public notifyPromptSettled(
    interactive: Interactive,
    promptId: string,
  ): void {
    const bucket = this.cards.get(interactive);
    if (!bucket) return;
    for (const [instanceId, state] of [...bucket.entries()]) {
      if (state.promptId !== promptId) continue;
      this.close(interactive, instanceId, 'answered');
    }
  }

  /** Drop every card for an interactive (disconnect). No envelopes. */
  @CallSecurity(CardApiCallers)
  public cancelAllForInteractive(interactive: Interactive): void {
    const bucket = this.cards.get(interactive);
    if (!bucket) return;
    for (const state of bucket.values()) this.teardown(state);
    this.cards.delete(interactive);
    this.looks.drop(interactive);
  }

  /**
   * ⭐ Something that decides how long this feed's cards last has changed:
   * the next sweep looks at it. Answers nothing for a feed with no cards.
   */
  @CallSecurity(CardApiCallers)
  public lookAgain(interactive: Interactive): void {
    if (this.cards.has(interactive)) this.looks.set(interactive, 0);
  }

  /**
   * ⭐ **The sweep.** One pass over the feeds that are due a look
   * ({@link looks}), evicting the cold
   * tail — not a timer per card (AC 8).
   *
   * Pinned cards are skipped entirely: pinned-ness IS the lifetime axis,
   * and a clock that could end a pinned card would make the axis a
   * suggestion. Returns how many closed, for the test and the log.
   */
  @CallSecurity(CardApiCallers)
  public sweep(fallbackMs: number, now: number = WorldClockApi.wallNowMs()): number {
    let closed = 0;
    for (const interactive of this.looks.due(now)) {
      const bucket = this.cards.get(interactive);
      if (bucket === undefined) {
        this.looks.drop(interactive);
        continue;
      }
      /** The first instant one of the cards left could age out. */
      let next = Infinity;
      /*
       * ⭐⭐ **The `cards.window` SETTING is the window — there is no
       * second source.**
       *
       * `fallbackMs` is reached only when the holder carries no
       * settings schema at all (a holderless moment, an NPC body). For
       * a player it never wins, and that is deliberate: a parameter
       * that could disagree with the setting is a number with two
       * homes, and the one the player cannot see is the one that would
       * quietly be in force.
       *
       * ⭐ Read PER PLAYER inside the loop. One sweep, many windows —
       * which is what lets a player shorten theirs to watch a card age
       * out and say so, without changing anybody else's.
       */
      const holder = this.viewerOf(interactive);
      const seconds = holder
        ? ShellApi.resolveSetting<number>(holder as Stuff, 'cards.window')
        : undefined;
      const effective =
        typeof seconds === 'number' && seconds > 0 ? seconds * 1000 : fallbackMs;
      for (const [instanceId, state] of [...bucket.entries()]) {
        // ⭐ A role card (the `here` room card, the primary terminal) is
        // never aged out: it goes when its subject does (client-surface D8).
        if (state.pinned || state.role) continue;
        /*
         * ⭐ The window is per KIND when the player has said so:
         * `cards.window.subject 3600` keeps what you have looked at
         * for an hour while everything else ages normally. One key,
         * optional overrides.
         */
        /*
         * ⚠⚠ **The STORED override only** — never `resolveSetting`.
         * The suffixed key resolves to the same schema entry, so
         * `resolveSetting` would fall through to that entry's DEFAULT
         * for a player who never set a per-kind value, and 600 would
         * silently outrank their own `cards.window 5`. An override that
         * is not there must contribute nothing.
         */
        const perKind =
          holder && MixinApi.isEnvironment(holder)
            ? holder.getOwnSetting<number>(`cards.window.${state.cardId}`)
            : undefined;
        const window =
          typeof perKind === 'number' && perKind > 0
            ? perKind * 1000
            : effective;
        if (now - state.lastTouchedAt < window) {
          next = Math.min(next, state.lastTouchedAt + window);
          continue;
        }
        this.close(interactive, instanceId, 'aged-out');
        closed++;
      }

      /*
       * ⭐⭐ **The keep-count, which is the other half of a scrollback.**
       *
       * A duration alone cannot bound a feed: a player who walks around
       * for ten minutes has ten minutes of cards whatever the window
       * says. `cards.keep` is the count a terminal would call
       * scrollback — oldest goes first.
       *
       * ⚠ Pinned cards are exempt from the CAP as well as the clock,
       * because pinning now means *survives* and half a guarantee is
       * worse than none.
       */
      const keep = holder
        ? ShellApi.resolveSetting<number>(holder as Stuff, 'cards.keep')
        : undefined;
      if (typeof keep === 'number' && keep > 0) {
        const droppable = [...bucket.entries()]
          .filter(([, st]) => !st.pinned && !st.role)
          .sort((a, b) => a[1].openedAt - b[1].openedAt);
        const excess = bucket.size - keep;
        for (let i = 0; i < excess && i < droppable.length; i++) {
          this.close(interactive, droppable[i]![0], 'aged-out');
          closed++;
        }
      }
      if (!this.cards.has(interactive)) continue;
      if (next === Infinity) this.looks.drop(interactive);
      else this.looks.set(interactive, next);
    }
    return closed;
  }

  /**
   * ⭐⭐ Change one card's shape or place (client-surface D8) — the one
   * door every `client-card` action other than pin/list goes through.
   * Returns the refusal reason, or `null` when it changed. Every change
   * reports a `card-arranged`.
   *
   * - `grow` / `shrink` step the width class (unit ↔ medium ↔ full; a
   *   terminal also has `line`). Medium and full hold ONE card: growing B
   *   into the slot A holds returns A to the size it had before.
   * - `move <col> <row>` places it there — insertion: cards at or below
   *   that row in that column shift down one.
   * - `place` / `unplace` set and clear the placement without moving.
   * - `minimize` / `restore` toggle the tray.
   * - `close` closes it now (`dismissed`).
   *
   * The primary terminal cannot be closed (`primary-terminal`); the
   * `here` room card closes like any other.
   */
  private static isCell(n: number): boolean {
    return Number.isInteger(n) && n >= 0;
  }

  @CallSecurity(CardApiCallers)
  public arrange(
    interactive: Interactive,
    cardRef: string,
    action: CardArrangeAction,
    at?: CardPlacement,
  ): { refused: string | null; instanceId?: string } {
    const state = this.findRef(interactive, cardRef);
    if (!state) return { refused: 'unknown-card' };
    const bucket = this.cards.get(interactive)!;
    switch (action) {
      case 'close': {
        if (state.role === 'primary') return { refused: 'primary-terminal' };
        // The room card closes like any card; the next look at a place
        // opens a fresh one.
        this.close(interactive, state.instanceId, 'dismissed');
        return { refused: null, instanceId: state.instanceId };
      }
      /*
       * ⭐ ONE ladder, the tray at its foot (the owner's "make bigger /
       * make smaller"): tray ← unit ← medium ← full. `shrink` at the
       * bottom puts the card in the tray; `grow` from the tray brings it
       * back at unit; a card comes out of the tray at unit, never at the
       * size it went in with — two buttons, no remembered state to
       * surprise anyone. `minimize`/`restore` are the tray steps by name;
       * `maximize` is the top step in one (the drag-to-swap).
       */
      case 'minimize':
        if (state.role === 'primary') return { refused: 'primary-terminal' };
        this.toTray(state);
        break;
      case 'restore':
        state.minimized = false;
        break;
      case 'maximize':
        state.minimized = false;
        this.resize(state, 'full', bucket);
        break;
      case 'grow':
      case 'shrink': {
        if (action === 'grow' && state.minimized) {
          state.minimized = false;
          break;
        }
        const ladder: WidthClass[] =
          state.cardId === 'terminal'
            ? ['line', 'unit', 'medium', 'full']
            : ['unit', 'medium', 'full'];
        const i = Math.max(0, ladder.indexOf(state.size));
        if (action === 'shrink' && i === 0) {
          if (state.role === 'primary') return { refused: 'primary-terminal' };
          this.toTray(state);
          break;
        }
        const next = ladder[action === 'grow' ? Math.min(i + 1, ladder.length - 1) : i - 1]!;
        if (next === state.size) break;
        this.resize(state, next, bucket);
        break;
      }
      case 'move':
      case 'place': {
        // A position is whole cells from the origin; anything else is
        // refused here, where the grid is, not guessed at by a caller.
        if (at && !(CardRegistry.isCell(at.col) && CardRegistry.isCell(at.row))) {
          return { refused: 'bad-position' };
        }
        const target =
          at ?? state.placed ?? { col: 0, row: this.nextRow(bucket, 0) };
        if (action === 'move') {
          // Insertion: everything at or below the row in that column
          // moves down one, so nothing is covered.
          for (const other of bucket.values()) {
            if (other === state || !other.placed) continue;
            if (other.placed.col === target.col && other.placed.row >= target.row) {
              other.placed = { col: other.placed.col, row: other.placed.row + 1 };
              this.pushArranged(other);
            }
          }
        }
        state.placed = { col: target.col, row: target.row };
        break;
      }
      case 'unplace':
        delete state.placed;
        break;
    }
    state.lastTouchedAt = WorldClockApi.wallNowMs();
    this.syncLive(state);
    this.pushArranged(state);
    return { refused: null, instanceId: state.instanceId };
  }

  /** Into the tray: off the stage, back to its plain size. */
  private toTray(state: CardState): void {
    state.minimized = true;
    if (state.size === 'medium' || state.size === 'full') state.size = 'unit';
    delete state.sizeBefore;
  }

  /**
   * Set a card's size. Medium and full hold one card each, so growing
   * into a held slot returns the incumbent to its own size.
   */
  private resize(state: CardState, next: WidthClass, bucket: Map<string, CardState>): void {
    if (next === state.size) return;
    if (next === 'medium' || next === 'full') {
      for (const other of bucket.values()) {
        if (other === state || other.size !== next) continue;
        other.size = other.sizeBefore ?? 'unit';
        delete other.sizeBefore;
        this.pushArranged(other);
      }
      if (state.size !== 'medium' && state.size !== 'full') state.sizeBefore = state.size;
    } else {
      delete state.sizeBefore;
    }
    state.size = next;
  }

  /** The bottom of a column: the first free row. */
  private nextRow(bucket: Map<string, CardState>, col: number): number {
    let max = -1;
    for (const st of bucket.values()) {
      if (st.placed && st.placed.col === col) max = Math.max(max, st.placed.row);
    }
    return max + 1;
  }

  /** Report a card's shape and place. */
  private pushArranged(state: CardState): void {
    const holder = this.viewerOf(state.interactive);
    if (!holder) return;
    const template: Omit<CardArrangedEnvelope, 'frameId'> = {
      type: 'card-arranged',
      instanceId: state.instanceId,
      size: state.size,
      minimized: state.minimized,
      pinned: state.pinned,
      live: state.live,
      ...(state.placed ? { placed: state.placed } : {}),
      // Absent = no role: how the client learns a kept room card has
      // stepped down.
      ...(state.role ? { role: state.role } : {}),
    };
    holder.onEnvelope(template);
  }

  /**
   * ⭐ Liveness follows attention (client-surface D4, B1): a card holds a
   * subscription when its kind is live AND the player placed it, pinned
   * it, or it fills a role. Everything else is a snapshot.
   */
  private wantsLive(state: CardState): boolean {
    const def = CARDS[state.cardId];
    if (!def.live) return false;
    // ⭐ An MQL row can always re-answer; a payload row only through its
    // source, and only for an answer the open said it can re-read.
    const subscribable =
      def.source.kind === 'mql' ||
      (def.source.kind === 'payload' && def.source.subscription !== undefined && state.params !== undefined);
    if (!subscribable) return false;
    return state.placed !== undefined || state.role !== undefined || state.pinned;
  }

  /**
   * ⭐ A payload card's subscription (the which build). Its source answers
   * asynchronously, so the card is live from the open and its fresh answer
   * rides a `card-touched` when it lands; the open carried the controller's
   * answer meanwhile. Refused later: back to a snapshot, stamped then.
   */
  private subscribePayload(state: CardState, source: string): boolean {
    const opened = state.interactive.subscribe(state.instanceId, source, state.params, { silent: true });
    if (opened === null) return false;
    state.live = true;
    delete state.takenAt;
    Promise.resolve(opened).then((answer) => {
      const holder = this.viewerOf(state.interactive);
      if (!holder || !state.live) return;
      if (answer === null) {
        state.live = false;
        state.takenAt = WorldClockApi.wallNowMs();
        holder.onEnvelope({ type: 'card-touched', instanceId: state.instanceId, key: state.key, live: false, takenAt: state.takenAt });
        return;
      }
      const producer = (CARDS[state.cardId].source as { producer?: string }).producer;
      state.payload = { kind: producer, answer } as CardPayload;
      holder.onEnvelope({ type: 'card-touched', instanceId: state.instanceId, key: state.key, live: true, payload: state.payload });
    }, (err: unknown) => {
      // The source failed to open: the card stays the snapshot it was born.
      state.live = false;
      state.takenAt = WorldClockApi.wallNowMs();
      console.warn(`CardRegistry: card '${state.cardId}' could not subscribe: ${(err as Error).message}`);
    });
    return true;
  }

  /**
   * Subscribe a card (silently — the first answer rides the envelope that
   * follows). Returns false when the subscription could not be made.
   */
  private subscribe(state: CardState): boolean {
    const def = CARDS[state.cardId];
    if (def.source.kind === 'payload' && def.source.subscription !== undefined) {
      return this.subscribePayload(state, def.source.subscription);
    }
    if (def.source.kind !== 'mql') return false;
    /*
     * ⭐⭐ A `needsSubject` card subscribes to THAT SUBJECT, not to a
     * query. Every query form is relative and re-answers against the
     * asker on every wake, so a room card on `here` follows you out of
     * the room and silently becomes a different room's card.
     */
    // ⭐ The card's instanceId IS the subscription id, on the one
    // protocol (navigation-server D1): the snapshot rides `card-opened`
    // (silent), its changes ride `subscription-delta`.
    const opened = state.interactive.subscribe(state.instanceId,
      SUBSCRIPTION_SOURCES.mql,
      {
        query: def.source.query,
        cardinality: def.source.cardinality,
        fields: def.source.fields,
        ...(def.source.needsSubject === true && state.subjectId
          ? { subjectId: state.subjectId }
          : {}),
      },
      { silent: true },
    );
    // The MQL source stands and answers synchronously; a promise here
    // means it did not stand, which a live card cannot wait on.
    if (opened === null || !Array.isArray(opened)) return false;
    const initial = opened as CardRecord[];
    state.live = true;
    delete state.takenAt;
    state.records = initial as CardRecord[];
    if (!state.titleExplicit) {
      state.title = initial[0]?.displayName as string | undefined;
    }
    const subject = StuffApi.findById(
      (initial[0] as { stuffId?: string } | undefined)?.stuffId ?? '',
    );
    if (subject) state.subjectKind = subject.stuffKind();
    return true;
  }

  /**
   * Bring a card's subscription in line with {@link wantsLive}: subscribe
   * a card that became placed/pinned (and send its fresh answer), cancel
   * one that stopped being (it becomes a snapshot, stamped now).
   */
  private syncLive(state: CardState): void {
    const want = this.wantsLive(state);
    if (want === state.live) return;
    const holder = this.viewerOf(state.interactive);
    if (want) {
      if (!this.subscribe(state) || !holder) return;
      const template: Omit<CardTouchedEnvelope, 'frameId'> = {
        type: 'card-touched',
        instanceId: state.instanceId,
        key: state.key,
        live: true,
        ...(state.title !== undefined ? { title: state.title } : {}),
        ...(state.records ? { result: state.records } : {}),
      };
      holder.onEnvelope(template);
      return;
    }
    state.interactive.cancelSubscription(state.instanceId);
    state.live = false;
    state.takenAt = WorldClockApi.wallNowMs();
    if (!holder) return;
    const template: Omit<CardTouchedEnvelope, 'frameId'> = {
      type: 'card-touched',
      instanceId: state.instanceId,
      key: state.key,
      takenAt: state.takenAt,
      live: false,
    };
    holder.onEnvelope(template);
  }

  /**
   * ⭐ The `here` card REBINDS (client-surface D10, #53/#92): a new
   * subject, a new subscription, the new prose and segments — and the
   * client told in one `card-touched`, so the room card follows you and
   * is never a second card.
   */
  private rebind(state: CardState, opts: CardOpenOptions): void {
    const holder = this.viewerOf(state.interactive);
    // ⭐ A rebind is a cancel-and-reopen under the same id; a card the client
    // has paused (minimized, scrolled away) STAYS paused — the open answers
    // its snapshot on `card-touched` below and is paused again at once
    // (crowded-rooms D5). A card's close forgets the pause.
    const wasPaused = state.live && state.interactive.isSubscriptionPaused(state.instanceId);
    if (state.live) state.interactive.cancelSubscription(state.instanceId);
    state.live = false;
    if (opts.subjectId) state.subjectId = opts.subjectId;
    if (opts.prose && holder) state.prose = opts.prose.toString(holder);
    state.segments = opts.segments;
    state.lastTouchedAt = WorldClockApi.wallNowMs();
    if (!state.titleExplicit) delete state.title;
    if (!this.subscribe(state) && holder) {
      // The new place cannot be subscribed (not perceived): a snapshot.
      this.resolveInto(CARDS[state.cardId], state, holder, opts);
      state.takenAt = state.lastTouchedAt;
    } else if (wasPaused) {
      state.interactive.pauseSubscription(state.instanceId);
    }
    if (!holder) return;
    const template: Omit<CardTouchedEnvelope, 'frameId'> = {
      type: 'card-touched',
      instanceId: state.instanceId,
      key: state.key,
      live: state.live,
      role: 'here',
      ...(state.subjectId ? { subjectId: state.subjectId } : {}),
      ...(state.subjectKind ? { subjectKind: state.subjectKind } : {}),
      ...(state.takenAt !== undefined ? { takenAt: state.takenAt } : {}),
      ...(state.title !== undefined ? { title: state.title } : {}),
      ...(state.prose ? { prose: state.prose } : {}),
      ...(state.segments ? { segments: state.segments } : {}),
      ...(state.records ? { result: state.records } : {}),
    };
    holder.onEnvelope(template);
  }

  /** The player has said "this one": pinned it, resized it, or trayed it. */
  private isKept(state: CardState): boolean {
    return state.pinned || state.minimized || state.size !== 'unit';
  }

  private findRole(interactive: Interactive, role: CardRole): CardState | undefined {
    const bucket = this.cards.get(interactive);
    if (!bucket) return undefined;
    for (const st of bucket.values()) if (st.role === role) return st;
    return undefined;
  }

  private findSubjectCard(
    interactive: Interactive,
    cardId: CardId,
    subjectId: string,
  ): CardState | undefined {
    const bucket = this.cards.get(interactive);
    if (!bucket) return undefined;
    for (const st of bucket.values()) {
      if (st.cardId === cardId && st.subjectId === subjectId && !st.role) return st;
    }
    return undefined;
  }

  /**
   * ⚠⚠ **A card ref resolves by KEY first**, then catalogue name, then
   * instance id — see {@link setPinned} for why the order is a defect
   * found by driving.
   */
  private findRef(interactive: Interactive, cardRef: string): CardState | undefined {
    const bucket = this.cards.get(interactive);
    if (!bucket) return undefined;
    for (const candidate of bucket.values()) {
      if (candidate.key === cardRef) return candidate;
    }
    for (const candidate of bucket.values()) {
      if (candidate.cardId === cardRef) return candidate;
    }
    return bucket.get(cardRef);
  }

  /* ─── test seams ─── */

  @CallSecurity(CardApiCallers)
  public _getSize(): number {
    let count = 0;
    for (const bucket of this.cards.values()) count += bucket.size;
    return count;
  }

  @CallSecurity(CardApiCallers)
  public _clearAll(): void {
    for (const bucket of this.cards.values()) {
      for (const state of bucket.values()) this.teardown(state);
    }
    this.cards.clear();
    this.looks.clear();
  }

  /* ─── internal helpers ─── */

  private isSubjectCard(cardId: CardId): boolean {
    const source = CARDS[cardId].source;
    return source.kind === 'mql' && source.needsSubject === true;
  }

  private findByKey(
    interactive: Interactive,
    key: string,
  ): CardState | undefined {
    const bucket = this.cards.get(interactive);
    if (!bucket) return undefined;
    for (const state of bucket.values()) {
      if (state.key === key) return state;
    }
    return undefined;
  }

  /**
   * Bring forward, reset the window, re-resolve if static, and say so.
   *
   * ⚠ **A pinned card holds its position.** The feed is
   * newest-touched-first for unpinned cards; a pinned card that jumped
   * around is worse than one that sits still, so `openedAt` — which is
   * what the feed sorts the pinned block on — is left alone.
   */
  private touchState(state: CardState, opts: CardOpenOptions): void {
    const def = CARDS[state.cardId];
    const holder = this.viewerOf(state.interactive);
    state.lastTouchedAt = WorldClockApi.wallNowMs();
    /*
     * ⚠ `openedAt` is ARRIVAL and never moves. The feed reads
     * oldest → newest like the transcript, so re-dating a touched card
     * would shuffle history: a thing you looked at ten minutes ago
     * would appear to have happened just now.
     */
    if (opts.subjectId) state.subjectId = opts.subjectId;
    if (opts.promptId) state.promptId = opts.promptId;
    if (opts.prose && !def.noProse && holder) {
      state.prose = steadyProse(opts.prose, holder);
    }
    if (opts.segments) state.segments = opts.segments;

    /*
     * ⭐ A payload card a source keeps current is RETARGETED by a touch
     * (the which build, owner): `which counter` after `which` is the same card
     * asking a new question — the new answer, the new params, and its
     * subscription cancelled and reopened under the same id (as `rebind`).
     */
    const retargets = def.source.kind === 'payload' && def.source.subscription !== undefined;
    if (retargets) {
      if (opts.params !== undefined) state.params = opts.params;
      else delete state.params;
      if (state.live) {
        state.interactive.cancelSubscription(state.instanceId);
        state.live = false;
      }
      if (holder) this.resolveInto(def, state, holder, opts);
      if (!this.wantsLive(state) || !this.subscribe(state)) state.takenAt = state.lastTouchedAt;
    } else if (!state.live && holder) {
      this.resolveInto(def, state, holder, opts);
      state.takenAt = state.lastTouchedAt;
    }

    if (!holder) return;
    /*
     * ⚠⚠ **A live card's touch carries NO body.** `state.records` is the
     * subscription's *first* resolve and is never written again — the
     * substrate emits deltas straight at the client and does not report
     * back here. Shipping that stale array on every touch means a bare
     * `look` in a new room re-asserts the room you left, and it does it
     * confidently, over a client that had already been told the truth.
     *
     * The rule the two axes imply: **whoever owns the body owns every
     * update to it.** A static card's body is re-resolved here on each
     * touch; a live card's body belongs to its subscription, and touch
     * is only about the card's PLACE in the feed.
     */
    const carriesBody = !state.live || retargets;
    const template: Omit<CardTouchedEnvelope, 'frameId'> = {
      type: 'card-touched',
      instanceId: state.instanceId,
      key: state.key,
      ...(retargets ? { live: state.live } : {}),
      ...(state.takenAt !== undefined ? { takenAt: state.takenAt } : {}),
      ...(state.title !== undefined ? { title: state.title } : {}),
      ...(state.prose ? { prose: state.prose } : {}),
      ...(opts.segments ? { segments: opts.segments } : {}),
      ...(carriesBody && state.records ? { result: state.records } : {}),
      ...(carriesBody && state.payload ? { payload: state.payload } : {}),
    };
    holder.onEnvelope(template);
  }

  /**
   * Fill a static card's body.
   *
   * Three sources, three answers: `mql` resolves the server-owned query
   * (a subject card by direct lookup **behind the perception gate**);
   * `payload` takes what the controller already computed; `client` and
   * `prompt` have no server-side body at all (a `client` card carries only
   * where it opens — its target).
   */
  private resolveInto(
    def: CardDefinition,
    state: CardState,
    viewer: Stuff & Sensor,
    opts: CardOpenOptions,
  ): void {
    if (def.source.kind === 'payload') {
      const supplied = opts.payload;
      if (
        supplied &&
        supplied.kind !== def.source.producer &&
        !(def.source.alsoCarries ?? []).includes(supplied.kind as CardPayloadKind)
      ) {
        throw new Error(
          `CardRegistry: card '${state.cardId}' carries a ` +
            `'${def.source.producer}' payload; got '${supplied.kind}'`,
        );
      }
      if (supplied) state.payload = supplied;
      if (opts.title) state.title = opts.title;
      return;
    }
    /*
     * ⭐ A `client` card's body is the client's, but WHERE it opens is the
     * command's (cms D3: `cms <path>`). The open's payload is that target,
     * and it is REPLACED by every open and touch — a bare `cms` after
     * `cms <path>` carries none, so the old target is never sent again.
     * No producer to check: a client row names none.
     */
    if (def.source.kind === 'client') {
      if (opts.payload) state.payload = opts.payload;
      else delete state.payload;
      return;
    }
    if (def.source.kind !== 'mql') return;

    const giver = viewer as unknown as Stuff & CommandGiver;
    const fields = resolveFieldSet(def.source.fields);
    let stuffList: Stuff[];
    if (def.source.needsSubject === true) {
      const subject = state.subjectId
        ? this.resolveSubject(state.subjectId, viewer)
        : null;
      stuffList = subject ? [subject] : [];
    } else {
      const expanded = ShellApi.expandVariables(def.source.query, giver);
      const ctx = { commandGiver: giver, scope: expanded };
      // ⭐ A card shows what its viewer PERCEIVES of what the query names
      // (D23) — `one` is the first perceived, never a hidden top match.
      const named = MqlApi.resolveMany(expanded, ctx);
      const seen = PerceptionApi.perceived(viewer, named.stuff, named.ordinal);
      stuffList = def.source.cardinality === 'one' ? seen.slice(0, 1) : seen;
    }
    state.records = stuffList.map(
      (s) =>
        SubscriptionApi.projectFields(
          s,
          fields,
          viewer,
        ) as unknown as CardRecord,
    );
    if (!state.titleExplicit) {
      state.title = state.records[0]?.displayName as string | undefined;
    }
    const subject = stuffList[0];
    if (subject) state.subjectKind = subject.stuffKind();
  }

  /**
   * ⚠ **One teardown path.** A live card owns its subscription handle
   * (`instanceId === subscriptionId`), so every close unsubscribes here
   * and nowhere else — which is what makes the orphan-count test a real
   * guarantee rather than an assertion about the happy path.
   */
  private teardown(state: CardState): void {
    // ⚠ Only a card that holds a subscription has one to give up.
    if (!state.live) return;
    state.interactive.cancelSubscription(state.instanceId);
  }

  /**
   * The Sensor behind an interactive, or null. A card is a message to a
   * viewer; without one there is nobody to send to.
   *
   * ⚠ **Fails soft on a partial interactive.** The card layer runs
   * inside `Avatar.enter`, and a session must never fail because a
   * workspace convenience could not resolve a viewer — the cost of
   * being wrong here is a missing card, and the cost of throwing is a
   * player who cannot log in.
   */
  private viewerOf(interactive: Interactive): (Stuff & Sensor) | null {
    const get = (interactive as { getHolder?: () => unknown }).getHolder;
    if (typeof get !== 'function') return null;
    const holder = get.call(interactive) as Stuff | null;
    if (!holder || !MixinApi.isSensor(holder)) return null;
    if (!MixinApi.isCommandGiver(holder)) return null;
    return holder as Stuff & Sensor;
  }

  /** See {@link CardApi.feedCount}. */
  @CallSecurity(CardApiCallers)
  public feedCount(): number {
    return this.cards.size;
  }

  /**
   * ⚠⚠ Resolve a subject card's Stuff **behind the perception gate**,
   * never via an `#<stuffId>` MQL seed. That seed is authoring-tier and
   * ungated, so a card built on it would answer for anything whose id
   * the viewer had ever seen on a frame — a peep-hole into every room in
   * the game, looking exactly like the feature working.
   */
  @CallSecurity(CardApiCallers)
  public resolveSubject(
    subjectId: string,
    viewer: Stuff & Sensor,
  ): Stuff | null {
    const found = StuffApi.findById(subjectId);
    if (!found) return null;
    return PerceptionApi.perceives(viewer, found) ? found : null;
  }
}

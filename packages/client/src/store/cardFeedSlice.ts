/**
 * cardFeedSlice — the right column is a **feed of cards**, and nothing
 * else.
 *
 * ⭐⭐ **A card exists because a command caused the server to push it.**
 * Nothing in this file opens a card, decides a lifetime or guesses at
 * relevance. The client's job is disclosure: how a card is laid out,
 * which form-factor override applies. Everything about *whether* a card
 * exists is a fact about a world this tab is not authoritative over —
 * the same category as a client deciding its own affordances.
 *
 * ⭐ **Two independent axes.** *Pinned* is the whole lifetime rule
 * (unpinned cards age out of a server-owned relevance window; pinned
 * cards stay until dismissed). *Live* is orthogonal: a static card
 * shows **when it was taken** and carries a refresh; a live card shows
 * neither, because a refresh button on a live card is a bandage over a
 * wake that does not fire — and, worse, it is how nobody finds out.
 *
 * ## Where a card's body comes from
 *
 * Three sources, and the difference is structural:
 *
 * - **mql** — a server-owned query resolved to Stuff and projected into
 *   `records`. The client sends no MQL.
 * - **payload** — a `CardPayload` the producing controller already
 *   computed (the roster it rendered, the releases it listed, the wiki
 *   frame it pushed). One computation, two renderings.
 * - **client** — the body is the client's own transport (Monaco, the
 *   git panel, the studio catalogue). The SERVER still owns the card's
 *   existence, identity, lifetime and pinned-ness.
 *
 * A **prompt** card has no body here at all: the client already holds
 * one prompt model (the prompt queue) and the card joins it by
 * `promptId`. One prompt model, and the feed reads it.
 *
 * ## ⚠ Closing is a fade, not a vanishing
 *
 * A card that vanished with no trace would read as a bug, and the
 * player could not tell a rule from a defect. So a closed card leaves
 * the live set (its body goes, it stops being interactive) and leaves a
 * bounded faded husk carrying the reason — which is precisely why
 * `card-closed` carries one.
 *
 * ⚠ **There is no husk timer here.** The relevance window is the
 * server's, and it is the only clock: two clocks disagree, and the one
 * the player cannot see is the one that wins arguments.
 */

import type {
  CardCloseReason,
  CardId,
  CardPayload,
  StuffDetailRecord,
  StuffKind,
  StuffRefRecord,
  LookSegment,
  WidthClass,
  CardPlacement,
  CardRole,
} from "@saxonberg/types";

/** A card's records, whichever projection they came back as. */
export type CardRecord = StuffRefRecord | StuffDetailRecord;

/** One card in the feed. */
export interface CardState {
  /**
   * Server-minted, and the wire correlation key. For a LIVE card it is
   * also the MQL subscription id, which is what lets a live card's
   * updates keep riding `subscription-delta`.
   */
  instanceId: string;
  cardId: CardId;
  /**
   * ⭐ The normalized command that produced it: the card's identity,
   * and exactly what its refresh control re-issues. Every clickable
   * previews what it sends, and here the two are the same string.
   */
  key: string;
  live: boolean;
  /**
   * ⚠ Mirrored from the server's answer, never set optimistically. Pin
   * is a real command (`client-card pin <id>`), and a local toggle
   * would show a pin the server had refused.
   */
  pinned: boolean;
  /** When the content was resolved. Static cards only — the honesty stamp. */
  takenAt?: number;
  title?: string;
  /**
   * ⭐ The server's word that the card is about something private
   * (broadcast-ready D8). On air the card renders as a husk — its title
   * only.
   */
  private?: boolean;
  subjectId?: string;
  /**
   * ⭐ What the subject IS — one of the four top-level Stuff branches.
   * An inspection card's LAYOUT keys on it; cards born of anything other
   * than looking at a thing carry no kind and render their own body.
   */
  subjectKind?: StuffKind;
  promptId?: string;
  /**
   * The MML the producing controller emitted; absent when the card
   * declares `noProse`.
   *
   * ⭐ **It is the SAME payload the terminal rendered**, materialized
   * once server-side against this viewer — not a second rendering. That
   * is what makes `terminal` a first-class mode rather than a fallback,
   * and what makes the equality assertion literal rather than
   * aspirational.
   *
   * ⚠ Its ABSENCE is also load-bearing: a card with no prose cannot
   * degrade to the terminal, so the `terminal` filter must leave it on
   * screen. A Monaco editor silently disappearing because a setting
   * said "prose only" is the failure `noProse` exists to prevent.
   */
  prose?: string;
  records: CardRecord[];
  payload?: CardPayload;
  /** Arrival order. Never moves. */
  openedAt: number;
  /**
   * ⭐ The last time the command that made it was RE-RUN (client-surface
   * D9): in a feed a touched card moves to the bottom; in a workspace it
   * refreshes in place. Absent = never re-run (its arrival is its touch).
   */
  touchedAt?: number;
  /** Set once the card closed: it is a faded husk from here on. */
  closed?: CardCloseReason;
  /**
   * The card's title as it stood when it closed.
   *
   * ⚠ Not a cached body — the records are cleared on close
   * deliberately. This is only the card's IDENTITY, kept so a husk can
   * still say *which* place you left. Found by driving: teleporting out
   * of the lounge left a card reading `where you are · stale`, which
   * names nothing at all.
   */
  lastTitle?: string;
  /**
   * ⭐ What `look` said, by shape and source (client-surface D1) — the
   * inspection card's body. The same lines the terminal printed.
   */
  segments?: LookSegment[];
  /** Width class; absent reads as `unit` (client-surface D5). */
  size?: WidthClass;
  /** Columns of the card area it spans while it flows; absent = one (the CMS: two). */
  span?: number;
  /** Set when the player placed it — units, never pixels. */
  placed?: CardPlacement;
  /** In the tray. */
  minimized?: boolean;
  /** A role it fills — the `here` room card, the primary terminal. */
  role?: CardRole;
  /**
   * ⭐ The reading card's back history (cms D16): each entry is what a
   * touch REPLACED — the command that showed it and its title — newest
   * last. It lives as long as the card; **‹ Back** pops one and re-sends
   * its command, so a page deleted or hidden since is told honestly.
   */
  history?: ReadingEntry[];
  /**
   * The command a **‹ Back** just re-sent: the touch that answers it is a
   * return and pushes nothing. Cleared by the next touch either way.
   */
  returning?: string;
}

/** The card somebody asked to be shown: the one of that kind which has come, or come again, since. */
export function arrivedFor(asked: { cardId: CardId; at: number }, cards: Record<string, CardState>): CardState | undefined {
  return Object.values(cards).find(
    (c) => c.closed === undefined && c.cardId === asked.cardId && (c.touchedAt ?? c.openedAt) >= asked.at,
  );
}

/** One step of the reading card's back history (cms D16). */
export interface ReadingEntry {
  /** What re-shows it — `wiki <handle>` or `help <id>`. */
  command: string;
  title?: string;
}

/**
 * ⭐ The command that shows a reading-card payload again, or null for
 * every other payload: a wiki page by its handle, a reference entry by
 * its id (cms D16). Re-sending it re-runs the read's own gate.
 */
export function readingCommand(payload: CardPayload | undefined): string | null {
  if (payload?.kind === "wikiPage") return `wiki ${payload.page.handle}`;
  if (payload?.kind === "helpTopic") return `help ${payload.topic.id}`;
  return null;
}

/** What a card's refresh sends: what it SHOWS, asked again, never a bare key. */
export function againCommand(card: Pick<CardState, "payload" | "key">): string {
  // A book's pages are not history: its own ‹ back turns them.
  if (card.payload?.kind === "textPage") return card.payload.page.commands.again;
  return readingCommand(card.payload) ?? card.key;
}

/**
 * How many closed husks the feed keeps.
 *
 * ⚠ A bound, not a policy about relevance. Without one the feed grows
 * without limit for a player who walks around, and the whole reason a
 * card feed works is that it is bounded.
 */
const MAX_CLOSED = 3;

/** How each close reason reads in the header. */
const CLOSE_WORDS: Readonly<Record<CardCloseReason, string>> = {
  answered: "answered · settled",
  // ⚠ The window lapsed, and it SAYS SO. Timing out is a reason, and a
  // card that timed out silently is indistinguishable from a defect.
  "aged-out": "closed · older cards fall off",
  dismissed: "dismissed by you",
  // ⚠ The WORKSPACE changed, not the world — a mode switch resolved a
  // different arrangement. Wording it like a world event would tell the
  // player something happened in the fiction.
  rearranged: "closed · you changed layout",
  gone: "closed · it is no longer there",
};

/**
 * The words under a card's title: why it is still here, or what ended
 * it.
 *
 * ⚠ A manual pin outranks everything, because it is the player's own
 * decision and describing it as a world fact would be a lie about who
 * decided.
 */
export function cardReason(card: CardState): string {
  if (card.closed) return CLOSE_WORDS[card.closed];
  /*
   * ⚠ **"held by you" was jargon.** It meant *pinned, so the relevance
   * window can never reach it* — which is exactly the sentence a player
   * cannot reconstruct from two words they have never been taught.
   * Reported as confusing by someone who already knew what it meant.
   * Say the consequence instead: this one is not going anywhere.
   */
  if (card.pinned) return "kept";
  /*
   * ⚠ Nothing, not "open". An unpinned card is not held by anything —
   * it is a record of what you asked for, and it ages away. A word in
   * this slot would be describing a condition that does not exist.
   */
  return "";
}

/**
 * ⭐⭐ **The ONE place the feed's visibility rules live.**
 *
 * ⚠⚠ Extracted because they were not one place, and driving found it:
 * the `resultDisplay` filter and the named-view filter lived inside
 * `CardFeed` — the DESKTOP rail — so the phone's inline stack ignored
 * both. Decision 11's entire payoff is *mobile may default to filtering
 * `shell.result` out of the terminal*, and the mobile path was the one
 * that did not honour it. The same shape as the wiring-at-the-layout
 * bug, one level down: a rule implemented in one of two render paths
 * silently does nothing in the other, and a component test on the path
 * that has it passes.
 *
 * Both render paths call this. There is no third.
 */
export function visibleCards(
  cards: Record<string, CardState>,
  opts: {
    /** The effective `shell.result` for THIS viewport. */
    resultDisplay?: "card" | "terminal" | "both";
    /** The active named view's kinds, or `null` for no filter at all. */
    kinds?: ReadonlySet<CardId> | null;
  } = {},
): CardState[] {
  const { resultDisplay = "card", kinds = null } = opts;
  return Object.values(cards).filter(
    (c) =>
      /*
       * ⚠ `terminal` suppresses a card only when it HAS prose to fall
       * back to. A card that declares `noProse` — the CMS editor, the
       * git panel, the studio composer — has no terminal rendering, so
       * suppressing it would take the authoring surface away on a
       * setting that never claimed to.
       */
      (resultDisplay !== "terminal" || c.prose === undefined) &&
      (kinds === null || kinds.has(c.cardId)) &&
      // ⭐ The PRIMARY terminal lives in the terminal column, never in the
      // feed; other terminals are ordinary cards (client-surface D6).
      !(c.cardId === "terminal" && c.role === "primary"),
  );
}

/**
 * ⭐ The feed order: the **pinned block first**, stable by arrival, then
 * the unpinned block newest-touched-first.
 *
 * ⚠ A pinned card holds its position. One that jumped to the front every
 * time you touched something else would be worse than one that sits
 * still — the whole reason to pin is that you want it where you left it.
 */
export function orderCards(cards: readonly CardState[]): CardState[] {
  /*
   * ⭐⭐ **One column, oldest → newest, exactly like the transcript.**
   *
   * It used to be a pinned block nailed to the top and then
   * newest-first below it — two orderings in one column, running in
   * opposite directions. That is not a feed; it is a stack with a
   * mantelpiece. Cards SCROLL BY like the terminal does: the newest is
   * at the bottom, next to the command that produced it.
   *
   * ⚠ **So pinning stops meaning "floats to the top".** It means
   * *survives* — a pinned card does not age out and does not fall off
   * the keep-count. It holds its place in the order like everything
   * else, because moving it would break the one thing the order is
   * for: reading down the column is reading forward in time.
   */
  return [...cards].sort((a, b) => a.openedAt - b.openedAt);
}

export interface CardFeedSlice {
  /** Every card, keyed by instance id. */
  cards: Record<string, CardState>;
  /**
   * ⭐ The card area's order, as the player dragged it — the client's
   * alone. A card it does not name follows the named ones, by arrival.
   */
  cardOrder: string[];
  /** Drag `instanceId` to sit just before `beforeId` (or last, with null). */
  reorderCard: (instanceId: string, beforeId: string | null) => void;
  /** Set the whole order (the gallery's drop commits what it previewed). */
  setCardOrder: (order: string[]) => void;
  /**
   * ⚠ Named `openCard`, not `openPanel` — the store already has an
   * `openPanel` for the summoned settings overlay, and two things
   * called "open" on one flat store is how a call site reaches the
   * wrong one silently.
   *
   * ⚠⚠ **Called from exactly one place: the `card-opened` envelope
   * handler.** A source guard asserts it, because a second caller would
   * be the client inventing a card — the inference this build retires.
   */
  openCard: (card: CardState) => void;
  /** A `card-touched` landed: bring forward, restamp, re-body. */
  touchCard: (
    instanceId: string,
    patch: Partial<
      Pick<
        CardState,
        | "takenAt"
        | "title"
        | "prose"
        | "records"
        | "payload"
        | "key"
        | "live"
        | "segments"
        | "subjectId"
        | "subjectKind"
        | "role"
        | "touchedAt"
      >
    >,
  ) => void;
  /**
   * ⭐ **‹ Back** on the reading card (cms D16): pop the last entry, mark
   * the card as returning to it, and answer the command to re-send — or
   * null when there is no history.
   */
  backCard: (instanceId: string) => string | null;
  /** A subscription delta landed for a live card. */
  setCardRecords: (instanceId: string, records: CardRecord[]) => void;
  /** ⭐ A payload card's source pushed a new body (the which build). */
  setCardPayload: (instanceId: string, payload: CardPayload) => void;
  /** The server's answer to a pin/dismiss/auto. */
  setCardPinnedState: (instanceId: string, pinned: boolean) => void;
  /**
   * ⭐ A `card-arranged` landed (client-surface D8): the server's answer
   * to a `client-card` action. Never set optimistically — the client is
   * a renderer of where the server says a card is.
   */
  arrangeCardState: (
    instanceId: string,
    arranged: Pick<CardState, "size" | "placed" | "minimized" | "pinned" | "live" | "role">,
  ) => void;
  /** The card closed: fade it and say why. */
  closeCard: (instanceId: string, reason: CardCloseReason) => void;
  /** Drop a husk entirely (the player dismissed it). */
  dropCard: (instanceId: string) => void;
  /**
   * ⭐ The feed order: the **pinned block first**, stable by arrival,
   * then the unpinned block newest-touched-first.
   *
   * ⚠ A pinned card holds its position. One that jumped to the front
   * every time you touched something else would be worse than one that
   * sits still — the whole reason to pin is that you want it where you
   * left it.
   */
  cardFeed: () => CardState[];
  /**
   * How many cards the player is holding open.
   *
   * ⚠ Counted from the set, never tracked alongside it. A count kept
   * beside a list is a second source of truth for the list's own size.
   */
  pinnedCardCount: () => number;
  /** Forget everything (disconnect / character switch). */
  clearCards: () => void;
}

/**
 * ⭐ What a touch does to the reading card's back history (cms D16): a
 * payload that shows something else pushes what it replaced — unless the
 * touch answers a **‹ Back**, which is a return and pushes nothing. A
 * touch that re-shows the same thing changes nothing.
 */
function readingStep(
  card: CardState,
  payload: CardPayload | undefined,
): Pick<CardState, "history" | "returning"> {
  const next = readingCommand(payload);
  if (next === null) return {};
  const was = readingCommand(card.payload);
  const returning = card.returning;
  if (was === null || was === next || returning === next) {
    return { history: card.history ?? [], returning: undefined };
  }
  const entry: ReadingEntry = card.title === undefined ? { command: was } : { command: was, title: card.title };
  return { history: [...(card.history ?? []), entry], returning: undefined };
}

/**
 * Prune closed husks past the bound, oldest first.
 *
 * ⚠ Live cards are never pruned — that is the whole invariant. If the
 * open set grows unboundedly the fault is the server's window, and
 * hiding it here would hide exactly the bug the window exists to make
 * visible.
 */
function pruneClosed(
  cards: Record<string, CardState>,
): Record<string, CardState> {
  const husks = Object.values(cards)
    .filter((c) => c.closed !== undefined)
    .sort((a, b) => a.openedAt - b.openedAt);
  if (husks.length <= MAX_CLOSED) return cards;
  const doomed = new Set(
    husks.slice(0, husks.length - MAX_CLOSED).map((c) => c.instanceId),
  );
  const next: Record<string, CardState> = {};
  for (const [id, card] of Object.entries(cards)) {
    if (!doomed.has(id)) next[id] = card;
  }
  return next;
}

export const createCardFeedSlice = (
  set: (
    partial:
      | Partial<CardFeedSlice>
      | ((state: CardFeedSlice) => Partial<CardFeedSlice>),
  ) => void,
  get: () => CardFeedSlice,
): CardFeedSlice => ({
  cards: {},
  cardOrder: [],

  setCardOrder: (order) => set(() => ({ cardOrder: order })),

  reorderCard: (instanceId, beforeId) =>
    set((s) => {
      // Start from what is on screen, so the first drag fixes the order
      // the player was looking at rather than an empty list.
      const known = Object.values(s.cards)
        .sort((a, b) => a.openedAt - b.openedAt)
        .map((c) => c.instanceId);
      const base = [
        ...s.cardOrder.filter((id) => s.cards[id]),
        ...known.filter((id) => !s.cardOrder.includes(id)),
      ].filter((id) => id !== instanceId);
      const at = beforeId === null ? -1 : base.indexOf(beforeId);
      if (at < 0) base.push(instanceId);
      else base.splice(at, 0, instanceId);
      return { cardOrder: base };
    }),

  openCard: (card) =>
    set((s) => ({
      cards: { ...s.cards, [card.instanceId]: card },
    })),

  touchCard: (instanceId, patch) =>
    set((s) => {
      const card = s.cards[instanceId];
      if (!card) return {};
      return {
        cards: {
          ...s.cards,
          [instanceId]: {
            ...card,
            ...patch,
            ...readingStep(card, patch.payload),
            /*
             * ⚠ Position is ARRIVAL and never moves. The feed reads
             * oldest → newest like the transcript, so re-dating a
             * touched card would shuffle history — something you looked
             * at ten minutes ago would appear to have just happened.
             */
            // A touch un-husks: the server re-opened it, so it is live
            // content again and the husk's reason no longer applies.
            closed: undefined,
          },
        },
      };
    }),

  backCard: (instanceId) => {
    const card = get().cards[instanceId];
    const entry = card?.history?.[card.history.length - 1];
    if (!card || !entry) return null;
    set((s) => ({
      cards: {
        ...s.cards,
        [instanceId]: {
          ...card,
          history: card.history!.slice(0, -1),
          returning: entry.command,
        },
      },
    }));
    return entry.command;
  },

  setCardPayload: (instanceId, payload) =>
    set((s) => {
      const card = s.cards[instanceId];
      if (!card) return {};
      return { cards: { ...s.cards, [instanceId]: { ...card, payload } } };
    }),

  setCardRecords: (instanceId, records) =>
    set((s) => {
      const card = s.cards[instanceId];
      if (!card) return {};
      return {
        cards: {
          ...s.cards,
          [instanceId]: {
            ...card,
            records,
            title: (records[0]?.displayName as string | undefined) ?? card.title,
          },
        },
      };
    }),

  setCardPinnedState: (instanceId, pinned) =>
    set((s) => {
      const card = s.cards[instanceId];
      if (!card) return {};
      return { cards: { ...s.cards, [instanceId]: { ...card, pinned } } };
    }),

  arrangeCardState: (instanceId, arranged) =>
    set((s) => {
      const card = s.cards[instanceId];
      if (!card) return {};
      const next: CardState = { ...card, ...arranged };
      // An absent placement means it flows again.
      if (arranged.placed === undefined) delete next.placed;
      // An absent role means none: a kept room card stepped down.
      if (arranged.role === undefined) delete next.role;
      return { cards: { ...s.cards, [instanceId]: next } };
    }),

  closeCard: (instanceId, reason) =>
    set((s) => {
      const card = s.cards[instanceId];
      if (!card) return {};
      const next = {
        ...s.cards,
        [instanceId]: {
          ...card,
          closed: reason,
          /*
           * ⚠ The NAME survives; the body does not. Rendering
           * yesterday's contents as if they were current is the failure
           * the fade exists to avoid — but the title is not contents,
           * it is which card this is, and a husk that cannot say what
           * it was about is less honest rather than more.
           */
          /*
           * ⚠ Records FIRST, for the same reason `Card.tsx` renders them
           * first: on a live card `title` is the name it had at open, so
           * taking it here would freeze the husk under the name of a
           * room the player left ten minutes ago.
           */
          lastTitle:
            card.records[0]?.displayName ?? card.title ?? card.lastTitle,
          records: [],
          payload: undefined,
        },
      };
      return { cards: pruneClosed(next) };
    }),

  dropCard: (instanceId) =>
    set((s) => {
      if (!s.cards[instanceId]) return {};
      const next = { ...s.cards };
      delete next[instanceId];
      return { cards: next };
    }),

  cardFeed: () => orderCards(Object.values(get().cards)),

  pinnedCardCount: () =>
    Object.values(get().cards).filter((c) => c.pinned).length,

  clearCards: () => set(() => ({ cards: {} })),
});

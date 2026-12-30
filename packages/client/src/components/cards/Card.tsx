/**
 * `Card` — the one skeleton every card kind wears.
 *
 **name** (serif) · why it is still here, right-aligned · the controls.
 *
 * ⭐ There is one body, and it shows the sections its subject HAS — a
 * room has exits, a lamp does not. So the frame carries no kind label:
 * a word that never varies costs a column that is already the
 * constraint.
 *
 * ## ⭐⭐ The honesty rule: a static card looks static
 *
 * **A static card renders its timestamp and a refresh control; a live
 * card renders neither** (AC 6). A static card that looked live would
 * be a lie, and a refresh button on a LIVE card is worse than
 * redundant — it is a bandage over a wake that does not fire, and it is
 * how nobody finds out. A `here` card was immortal through eleven
 * passing tests because every one of them refreshed by hand.
 *
 * ⭐ The refresh control's label, preview and payload are the card's
 * own **`key`** — the normalized command that produced it. So the
 * control previews exactly what it sends, and "refresh" is not a new
 * concept or an API: it re-issues the command through the ordinary
 * command bus (AC 7).
 *
 * ## ⚠ The pin sends a command
 *
 * `client-card pin <id>` / `dismiss` / `auto`, dispatched through the
 * ordinary affordance path, previewing exactly what it sends. Not a
 * local toggle: the card set is server-authoritative, so a local pin
 * would show the player a state the server had refused, and it would
 * not survive the tab.
 */

import React from "react";
import styled from "styled-components";
import type { CardId } from "@saxonberg/types";
import { Icon, tokens } from "../ui";
import { cardReason, readingCommand, type CardState } from "../../store/cardFeedSlice";
import { CARD_LABEL } from "./useCardFeed";
import { KIND_COLOR, KindMark } from "./KindMark";
import { useStore } from "../../store/index";
import { PopOutPortal, usePopOut } from "./PopOut";
import { useCardShown } from "./useCardFeed";
import { ChangeMark } from "./ChangeMark";
import { NotificationsGear } from "./NotificationsBody";
import { Tip } from "../tooltip/Tip";
import { controlDoc } from "../doc/docs";

const Shell = styled.article<{ $faded: boolean; $pinned: boolean; $kind?: string }>`
  border: 1px solid
    ${(p) =>
      p.$pinned ? tokens.color.fgEmphasis : tokens.color.borderMuted};
  /* The kind's colour down the left edge — what this card is about. */
  ${(p) => (p.$kind ? `border-left: 3px solid ${p.$kind};` : "")}
  border-radius: ${tokens.radius.md};
  background: ${tokens.color.surface};
  padding: ${tokens.space.md};
  opacity: ${(p) => (p.$faded ? 0.55 : 1)};
`;

const Head = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${tokens.space.sm};
  margin-bottom: ${tokens.space.xs};
`;

const Title = styled.h3`
  margin: 0;
  font-family: ${tokens.font.serif};
  font-size: ${tokens.font.title};
  font-weight: 500;
  color: ${tokens.color.fg};
  /* ⚠ A title keeps a readable width; in a narrow column the CONTROLS
     wrap below it, rather than the title collapsing to one letter a
     line (the navigator in the panel did exactly that). */
  flex: 1 1 7rem;
  min-width: 7rem;
  overflow-wrap: break-word;
`;

/**
 * ⭐ *taken 14:32* — a static card's honesty stamp, beside the title.
 *
 * ⚠ A TIME, not an age. "3 minutes ago" is a duration that keeps
 * changing without the content changing, which invites the reader to
 * believe recency is the lifetime rule. It is not: pinned-ness is.
 */
const Taken = styled.button`
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.label};
  color: ${tokens.color.fgMuted};
  white-space: nowrap;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  &:hover {
    color: ${tokens.color.fg};
    text-decoration: underline;
  }
`;

/**
 * ⭐ **‹ Back** — the reading card's one step back (cms D16). Shown only
 * when there is history; it re-sends the command that showed what the
 * last read replaced.
 */
const Back = styled.button`
  font-size: ${tokens.font.label};
  color: ${tokens.color.fgMuted};
  white-space: nowrap;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  &:hover {
    color: ${tokens.color.fg};
    text-decoration: underline;
  }
`;

/** Right-aligned, small, and never a duration. See the header note. */
const Reason = styled.span`
  margin-left: auto;
  font-size: ${tokens.font.label};
  color: ${tokens.color.fgMuted};
  white-space: nowrap;
`;

/**
 * The card's controls: refresh · pin · close, top right, on every card.
 *
 * ⚠ Glyphs for now, and they are placeholders for a real icon set —
 * the shapes are the decision, the typeface is not.
 *
 * ⚠ Refresh is absent when there is nothing to look at yet. A control
 * that cannot do what it says is worse than a missing one, and a card
 * whose subject has not resolved has no keyword to name.
 */
const Controls = styled.div`
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: ${tokens.space.xs};
  flex: none;
`;

/*
 * ⚠ They read as BUTTONS, not as faint marks. A borderless glyph in a
 * dim colour is discoverable only to someone already looking for it,
 * and these are the three things you do to a card.
 */
const IconButton = styled.button<{ $on?: boolean }>`
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.body};
  line-height: 1;
  cursor: pointer;
  background: ${(p) =>
    p.$on ? tokens.color.accentWash : tokens.color.surfaceAlt};
  border: 1px solid
    ${(p) => (p.$on ? tokens.color.fgEmphasis : tokens.color.borderMuted)};
  border-radius: ${tokens.radius.sm};
  color: ${(p) => (p.$on ? tokens.color.fgEmphasis : tokens.color.fg)};
  padding: 0 ${tokens.space.sm};
  /* 44px minimum touch target via min-height — never by shrinking the
     box the glyph sits in. With a mouse the target is the pointer's,
     and a 44px row of buttons made the header a fifth of the card. */
  min-height: 44px;
  min-width: 34px;
  @media (pointer: fine) {
    min-height: 1.75rem;
    min-width: 1.75rem;
  }

  display: inline-flex;
  align-items: center;
  justify-content: center;

  &:hover:not(:disabled) {
    border-color: ${tokens.color.fgEmphasis};
    color: ${tokens.color.fgEmphasis};
  }

  &:disabled {
    opacity: 0.35;
    cursor: default;
  }
`;

export interface CardProps {
  card: CardState;
  /** Outbound command sink — the affordance path, not the raw bar. */
  onSendCommand: (text: string) => void;
  onCommandPreview?: (command: string | null) => void;
  children?: React.ReactNode;
  /**
   * Cut the body to fit (client-surface D9): the header never scrolls;
   * the body is cut from the bottom and says so, with a way to grow.
   */
  cut?: boolean;
  /**
   * ⭐ Docked in a layout's panel (explore's navigator): the SLOT is chrome
   * (owner, 2026-11-08) — kept current for you, never sized, pinned or
   * closed — so the card shows its title and body and nothing else.
   */
  docked?: boolean;
}

/** A card's own control, beside the ones every card has. */
const OWN_CONTROLS: Partial<Record<CardId, React.ComponentType>> = {
  notifications: NotificationsGear,
};

/** Cards whose body names what they show, so docked they need no header. */
const HEADS_ITSELF: ReadonlySet<string> = new Set(["map"]);

/** The body, cut from the bottom when it does not fit. */
const Body = styled.div<{ $cut: boolean }>`
  ${(p) => (p.$cut ? "overflow: hidden; min-height: 0; flex: 1;" : "")}
`;

const CutNote = styled.button`
  display: block;
  margin-top: ${tokens.space.xs};
  font: inherit;
  font-size: ${tokens.font.micro};
  background: transparent;
  border: none;
  padding: 0;
  color: ${tokens.color.fgMuted};
  cursor: pointer;

  &:hover {
    color: ${tokens.color.fgEmphasis};
  }
`;

/**
 * ⚠⚠ **The card's ref is its KEY, not its catalogue id** — and that is
 * a defect found by driving.
 *
 * Two `who` cards can be open at once (`who` and `who --here` are
 * different commands, so they are different cards). Keyed on `cardId`,
 * both rendered `client-card pin who` and the server acted on
 * whichever it found first: **two controls, identical labels, acting on
 * one thing.** A control that does not act on the card it is on is
 * worse than a missing one.
 *
 * The key is quoted when it contains whitespace, because
 * `client-card pin who --here` would bind `--here` as an option of
 * `cockpit` rather than as part of the name.
 */
function cardRef(card: CardState): string {
  if (!/\s|"/.test(card.key)) return card.key;
  return `"${card.key.replace(/(["\\])/g, "\\$1")}"`;
}

/**
 * What the pin does next, and the command that does it.
 *
 * A pinned card hands the decision back to the catalogue's own default;
 * an unpinned one pins. **Dismiss is not on this control** — it is a
 * different intent (*drop this now*) and putting it in the same cycle
 * would make one accidental extra click destroy a card the player was
 * holding.
 */
function pinAction(card: CardState): { command: string; label: string } {
  const ref = cardRef(card);
  if (card.pinned) {
    return { command: `client-card unpin ${ref}`, label: "⚲" };
  }
  return { command: `client-card pin ${ref}`, label: "⚲" };
}

/** `taken 14:32` — short, local, and never a duration. */
function takenLabel(takenAt: number): string {
  const d = new Date(takenAt);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `taken ${hh}:${mm}`;
}

/** A line in the body saying where the card went, or why it could not. */
const PopNote = styled.div`
  padding: ${tokens.space.sm} ${tokens.space.md};
  font-size: ${tokens.font.small};
  font-style: italic;
  color: ${tokens.color.fgMuted};
`;

export function Card({
  card,
  onSendCommand,
  onCommandPreview,
  children,
  cut = false,
  docked = false,
}: CardProps): React.ReactElement {
  const preview = onCommandPreview ?? (() => undefined);
  const { command, label } = pinAction(card);
  const faded = card.closed !== undefined;
  const ref = cardRef(card);
  // ⭐ Every control is a real `client-card` command (client-surface D8);
  // the status bar previews it. A husk has no server card left, so its
  // close is the trail's own.
  const close = `client-card close ${ref}`;
  const grow = `client-card grow ${ref}`;
  const shrink = `client-card shrink ${ref}`;
  const size = card.size ?? "unit";
  const dropCard = useStore((s) => s.dropCard);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  // ⭐ What is on screen, told to the server (crowded-rooms D4).
  useCardShown(card.instanceId, card.live === true && card.closed === undefined, bodyRef);
  const [overflowing, setOverflowing] = React.useState(false);
  React.useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!cut || !el) return;
    const over = el.scrollHeight > el.clientHeight + 1;
    setOverflowing((prev) => (prev === over ? prev : over));
  }, [cut, card.records, card.segments, card.prose, card.payload, card.size]);
  /*
   * ⚠ Before the subject arrives, the title falls back to the card's
   * LABEL, not its catalogue id. Found by driving: a freshly-opened
   * `place` card read `PLACE place`, which says nothing and looks like
   * a placeholder somebody forgot. "where you are" is true the whole
   * time and stops being needed the moment the room's name lands.
   */
  /*
   * ⚠⚠ **The BODY names the card, and the opening envelope only fills
   * in until it arrives.** The other order — `title` first — is stale by
   * construction on a live card: `card.title` is stamped once, at open,
   * and a delta rewrites the records without ever touching it, so a
   * `place` card kept the name of the room you left while showing the
   * one you were standing in. One name, taken from the thing being
   * shown.
   */
  const title =
    card.records[0]?.displayName ||
    card.title ||
    // A husk keeps the name it had — see `lastTitle` in the slice.
    card.lastTitle ||
    CARD_LABEL[card.cardId] ||
    "a card";
  // ⭐ Any card pops out into its own chromeless window (D13) — a
  // rendering of the same card, client-side only; the server's card is
  // untouched and keeps updating it.
  const popOut = usePopOut(title);
  const backCard = useStore((s) => s.backCard);
  // ⭐ The reading card's history (cms D16): what ‹ Back re-sends.
  const back = card.history?.[card.history.length - 1]?.command ?? null;
  // The reading card is keyed `wiki`; asking again re-reads what it SHOWS.
  const again = readingCommand(card.payload) ?? card.key;
  const Own = OWN_CONTROLS[card.cardId];
  const [popNote, setPopNote] = React.useState<string | null>(null);

  return (
    <Shell
      $faded={faded}
      $pinned={card.pinned === true}
      {...(card.subjectKind ? { $kind: KIND_COLOR[card.subjectKind] } : {})}
      data-testid={`card-${card.cardId}`}
      data-card-kind={card.cardId}
      data-card-key={card.key}
      data-card-live={card.live ? "true" : "false"}
      data-card-closed={card.closed ?? ""}
      data-card-size={size}
      style={cut ? { display: "flex", flexDirection: "column", minHeight: 0 } : undefined}
    >
      {/*
        ⭐ A docked card whose body heads itself shows no header: the nav
        card's trail already says where you are, and a docked card has no
        controls to carry — the header would only repeat the trail.
      */}
      {docked && HEADS_ITSELF.has(card.cardId) ? null : (
      <Head
        draggable={!faded}
        onDragStart={(e) => {
          // Drag is INSERTION: the drop target turns this into
          // `client-card move <card> <col> <row>`.
          e.dataTransfer.setData("application/x-saxonberg-card", ref);
          // The grid reorders by instance — the client's own order.
          e.dataTransfer.setData("application/x-saxonberg-card-id", card.instanceId);
          e.dataTransfer.effectAllowed = "move";
        }}
      >
        {/*
          ⚠ No kind chip. Every card is the same kind now — *what I am
          looking at* — so a label saying so on every one is a word that
          never varies, in a column where space is the constraint. What
          differs between a room and a lamp is the sections in the body,
          which is where the reader can actually see it.
        */}
        {card.subjectKind ? <KindMark kind={card.subjectKind} /> : null}
        {!docked && !faded && back !== null && (
          <Tip tip={controlDoc("Back", back)}>
            <Back
              type="button"
              data-testid="card-back"
              aria-label={back}
              onClick={() => {
                const command = backCard(card.instanceId);
                if (command !== null) onSendCommand(command);
              }}
              onMouseEnter={() => preview(back)}
              onMouseLeave={() => preview(null)}
            >
              ‹ Back
            </Back>
          </Tip>
        )}
        {/* The subject's title names it — it answers a pick (PickMode). */}
        <Title data-stuff-id={(card.records[0]?.stuffId as string | undefined) || undefined}>
          {title}
        </Title>
        {/*
          ⭐ The honesty stamp. A static card says WHEN its answer was
          taken; a live card has no stale answer to stamp, so it says
          nothing here rather than something reassuring.
        */}
        {/*
          ⭐ The stamp IS the refresh: a static card's answer is as old as
          it says, and clicking the age asks again (the card's own key).
          One affordance where there were two, so the header keeps the
          owner's four buttons.
        */}
        {!docked && !faded && card.takenAt !== undefined && (
          <Tip tip={controlDoc("Look again", again)}>
            <Taken
              type="button"
              data-testid="card-refresh"
              aria-label={again}
              onClick={() => onSendCommand(again)}
              onMouseEnter={() => preview(again)}
              onMouseLeave={() => preview(null)}
            >
              <span data-testid="card-taken">{takenLabel(card.takenAt)}</span>
            </Taken>
          </Tip>
        )}
        {docked ? null : <Reason data-testid="card-hold-reason">{cardReason(card)}</Reason>}
        {/*
          ⚠ A released husk keeps no controls. Pinning or refreshing
          something the world has already ended would promise to act on
          a subscription that no longer exists — a control that cannot
          do what it says. Close stays, because dismissing the husk is
          still a thing you can do to it.
        */}
        {/*
          ⭐ Four controls, the owner's: BIGGER and SMALLER walk one ladder
          — tray ← card ← medium ← maximized — so there is no separate
          minimize with rules of its own; smaller from a plain card puts
          it in the tray. Then pin and close. Each is a real `client-card`
          command the status bar previews. Bigger stays in place, dimmed,
          at the top of the ladder, so the buttons never shuffle.
        */}
        {/* Docked, the slot keeps the card; only what is the card's own is left. */}
        {docked ? (Own !== undefined && !faded ? <Controls><Own /></Controls> : null) : (
        <Controls>
          {!faded && Own !== undefined ? <Own /> : null}
          {!faded && (
            <Tip tip={controlDoc(popOut.win ? "Bring it back into the page" : "Pop out into its own window")}>
              <IconButton
                data-testid="card-popout"
                aria-label={popOut.win ? "bring back" : "pop out"}
                onClick={() => {
                  if (popOut.win) {
                    popOut.close();
                    return;
                  }
                  void popOut.open().then(setPopNote);
                }}
              >
                <Icon name="card.popout" label="pop out" size={14} decorative />
              </IconButton>
            </Tip>
          )}
          {!faded && (
            <Tip tip={size === "full" ? controlDoc("As big as it gets") : controlDoc("Bigger", grow)}>
              <IconButton
                data-testid="card-grow"
                aria-label={grow}
                disabled={size === "full"}
                onClick={() => onSendCommand(grow)}
                onMouseEnter={() => preview(size === "full" ? null : grow)}
                onMouseLeave={() => preview(null)}
              >
                <Icon name="card.bigger" label="bigger" size={14} decorative />
              </IconButton>
            </Tip>
          )}
          {!faded && card.role !== "primary" && (
            <Tip tip={controlDoc(size === "unit" || size === "line" ? "Smaller — into the tray" : "Smaller", shrink)}>
              <IconButton
                data-testid="card-shrink"
                aria-label={shrink}
                onClick={() => onSendCommand(shrink)}
                onMouseEnter={() => preview(shrink)}
                onMouseLeave={() => preview(null)}
              >
                <Icon name="card.smaller" label="smaller" size={14} decorative />
              </IconButton>
            </Tip>
          )}
          {!faded && (
            <Tip tip={controlDoc(card.pinned ? "Pinned" : "Pin", command)}>
              <IconButton
                data-testid="card-pin"
                $on={card.pinned}
                aria-label={command}
                onClick={() => onSendCommand(command)}
                onMouseEnter={() => preview(command)}
                onMouseLeave={() => preview(null)}
              >
                <Icon name="card.pin" label="pin" size={14} decorative />
              </IconButton>
            </Tip>
          )}
          {faded ? (
            <Tip tip={controlDoc("Clear it from the trail")}>
              <IconButton
                data-testid="card-close"
                aria-label="clear"
                onClick={() => dropCard(card.instanceId)}
              >
                <Icon name="card.close" label="close" size={14} decorative />
              </IconButton>
            </Tip>
          ) : card.role !== "primary" ? (
            <Tip tip={controlDoc("Close", close)}>
              <IconButton
                data-testid="card-close"
                aria-label={close}
                onClick={() => onSendCommand(close)}
                onMouseEnter={() => preview(close)}
                onMouseLeave={() => preview(null)}
              >
                <Icon name="card.close" label="close" size={14} decorative />
              </IconButton>
            </Tip>
          ) : null}
        </Controls>
        )}
      </Head>
      )}
      <Body ref={bodyRef} $cut={cut} data-testid="card-body">
        {popNote ? <PopNote data-testid="card-popout-note">{popNote}</PopNote> : null}
        {popOut.win ? (
          <>
            <PopNote data-testid="card-popped">Popped out into its own window.</PopNote>
            <PopOutPortal win={popOut.win}>
              <CardBodyBoundary cardId={card.cardId}>{children}</CardBodyBoundary>
            </PopOutPortal>
          </>
        ) : (
          // ⭐ A live card that changed says what changed it (navigation-server review).
          <ChangeMark surface={`card:${card.instanceId}`}>
            <CardBodyBoundary cardId={card.cardId}>{children}</CardBodyBoundary>
          </ChangeMark>
        )}
      </Body>
      {cut && overflowing && !faded ? (
        <CutNote
          type="button"
          data-testid="card-cut"
          onClick={() => onSendCommand(grow)}
          onMouseEnter={() => preview(grow)}
          onMouseLeave={() => preview(null)}
        >
          Cut to fit · larger ▸
        </CutNote>
      ) : null}
    </Shell>
  );
}

const BodyFailure = styled.div`
  padding: ${tokens.space.sm} ${tokens.space.md};
  color: ${tokens.color.fgMuted};
  font-style: italic;
`;

/**
 * ⚠⚠ **One card's body must never be able to blank the whole app.**
 *
 * The feed renders bodies this build does not own — Monaco, the git
 * panel, the Studio catalogue — and React's default for a throwing
 * component is to unmount the entire tree. That is not a hypothetical:
 * opening a file in the CMS card threw inside Monaco's `defineTheme`
 * and took the **whole client to a white screen**, with the server fine
 * and the socket still open. There was no error boundary anywhere in
 * the client at all.
 *
 * ⭐ The failure a card can survive is a card that says it broke. The
 * head — the name, the timestamp, pin, close — is rendered OUTSIDE this
 * boundary on purpose, so a card whose body died can still be read and
 * still be dismissed.
 */
class CardBodyBoundary extends React.Component<
  { cardId: CardId; children?: React.ReactNode },
  { failed: boolean }
> {
  public constructor(props: { cardId: CardId; children?: React.ReactNode }) {
    super(props);
    this.state = { failed: false };
  }

  public static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  public componentDidCatch(error: Error): void {
    // Loud in the console, quiet in the feed: an author needs the stack,
    // a player needs the rest of the page.
    console.error(`card body '${this.props.cardId}' failed to render`, error);
  }

  public render(): React.ReactNode {
    if (this.state.failed) {
      return (
        <BodyFailure data-testid="card-body-failed">
          This card&rsquo;s contents could not be shown. Nothing else is
          affected — close it, or try the command again.
        </BodyFailure>
      );
    }
    return this.props.children;
  }
}

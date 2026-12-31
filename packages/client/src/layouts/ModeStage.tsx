/**
 * ModeStage — the stage every desktop mode composes (client-surface D9).
 *
 * ⭐⭐ **Four regions, one geometry, measured in rem**: the PANEL (a region
 * of cards, accordion; the explore panel is the NAVIGATOR — where you
 * are, not what a room looks like: the room is an ordinary card), the
 * TERMINAL COLUMN (the primary terminal at a 42rem text measure, with the
 * MEDIUM slot across its top), and the CARD AREA (a feed at one unit, a
 * workspace at more). A FULL card takes the stage; the terminal drops to
 * a strip at the column's x, and the other cards sit as chips beside it.
 *
 * The window decides how many units fit (`useWidthTier`). The panel stays
 * open until the player collapses it (navigation card D14); a narrow
 * window drops it. Where each
 * card sits is the server's (`card-arranged`): the stage renders it.
 *
 * ⚠ The phone is its own design: `PhoneShell` (W6).
 */

import React from "react";
import styled from "styled-components";
import { useStore } from "../store/index";
import {
  ensureSeededViews,
  setActiveFacetFilter,
} from "../store/consoleActions";
import { prints } from "../store/prints";
import type { LayoutProps } from "./types";
import { tokens } from "../components/ui";
import { useWidthTier } from "../lib/style/useWidthTier";
import { TabStrip } from "../components/TabStrip";
import { FilterDrawer } from "../components/FilterDrawer";
import { Terminal } from "../components/Terminal";
import { CommandBar } from "../components/CommandBar";
import { PromptStrip } from "../components/PromptStrip";
import { CardArea } from "../components/cards/CardArea";
import { Card } from "../components/cards/Card";
import { CardBody } from "../components/cards/CardBodies";
import { RadialOverlay } from "../components/cards/RadialOverlay";
import { CARD_LABEL } from "../components/cards/useCardFeed";
import { DockOmitsChannel, TerminalCardBody } from "../components/cards/TerminalCardBody";
import { arrivedFor, type CardState } from "../store/cardFeedSlice";
import type { ConsoleTab, WatchTarget } from "@saxonberg/types";
import { ALL_VIEW } from "@saxonberg/types";
import { setActiveTab } from "../store/consoleActions";
import { ChannelList } from "../components/chat/ChannelList";
import { ChatPage } from "../components/chat/ChatPage";
import { MemberList } from "../components/chat/MemberList";
import { useChannelMembers } from "../components/chat/chatView";
import { TunedRail } from "../components/social/TunedRail";
import { useOnAir } from "../lib/stream/onAir";
import { StreamEmbed } from "../components/embed/StreamEmbed";
import { useSubjectRail } from "../components/social/SubjectRail";
import { GovernRail } from "../components/govern/GovernRail";
import { GovernPage } from "../components/govern/GovernPage";
import { BillPanel } from "../components/govern/BillPanel";
import { PostBoardList, PostPage } from "../components/post/PostPage";
import { usePostModeOpener } from "../components/post/postView";
import { RefOpenerContext } from "../components/MmlRenderer";
import { Tip } from "../components/tooltip/Tip";
import { controlDoc } from "../components/doc/docs";

const Stage = styled.div`
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
  min-width: 0;
`;

/** ⭐ The bell's card, over a stage that has no column to show it in: it hangs from the bell. */
const OverStage = styled.div`
  position: absolute;
  top: 0;
  right: 0;
  z-index: 20;
  width: min(28rem, 100%);
  max-height: 100%;
  overflow-y: auto;
  padding: ${tokens.space.sm};
  & > article {
    box-shadow: 0 8px 28px ${tokens.color.shadow};
  }
`;

/**
 * ⭐ A list panel (Chat's channels, Post's boards) is a NAVIGATION column,
 * not a region of cards (W12): Discord's and Reddit's are about 15rem, and
 * every rem it does not take is a rem the conversation keeps.
 */
const LIST_PANEL_REM = 16;

const Panel = styled.aside<{ $list?: boolean }>`
  flex: none;
  width: ${(p) => (p.$list ? LIST_PANEL_REM : tokens.width.panel)}rem;
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.sm};
  padding: ${tokens.space.sm};
  min-height: 0;
  overflow-y: auto;
  border-right: 1px solid ${tokens.color.borderMuted};
  background: ${tokens.color.surface};
`;

const PanelHead = styled.div`
  display: flex;
  justify-content: flex-end;
`;

const PanelToggle = styled.button`
  font: inherit;
  font-size: ${tokens.font.micro};
  background: transparent;
  border: none;
  color: ${tokens.color.fgMuted};
  cursor: pointer;
`;

/**
 * ⭐ The terminal column: ~44rem with padding; its text never runs past
 * 42rem, and the column never takes the leftover width as a gutter.
 */
const TerminalColumn = styled.div`
  flex: 0 1 ${tokens.width.measure}rem;
  max-width: ${tokens.width.measure}rem;
  min-width: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
`;

/** Medium: a landscape card across the top of the terminal column (~16:9). */
const MediumSlot = styled.div<{ $page?: boolean }>`
  flex: none;
  /* A page of a book is upright, and the slot is the height it needs. */
  ${(p) =>
    p.$page
      ? "max-height: 66dvh; --book-page: calc(66dvh - 5.5rem);"
      : `max-height: ${(tokens.width.measure * 9) / 16}rem;`}
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: ${tokens.space.sm};
  border-bottom: 1px solid ${tokens.color.border};
`;

/**
 * The focal slot: the watch stage's video over the terminal column. ⚠ Unlike
 * a medium CARD it has no content of its own to size it — the stream screen
 * inside sizes itself from its parent's height (a contained 16:9) — so it
 * claims a definite 16:9 height of the column's measure. Without it the
 * video's box was 0×0 and the one player sat in the stage invisible.
 */
const FocalSlot = styled(MediumSlot)<{ $video: boolean }>`
  ${(p) => (p.$video ? `height: ${(tokens.width.measure * 9) / 16}rem; max-height: 45vh;` : "")}
`;

const FullStage = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
`;

const FullCard = styled.div<{ $over: boolean; $page: boolean }>`
  flex: 1;
  min-height: 0;
  /* A page of a book is as tall as the stage leaves it, its buttons in view. */
  ${(p) => (p.$page ? "container-type: size; --book-page: clamp(16rem, calc(100cqh - 4.5rem), 46rem);" : "")}
  overflow-y: auto;
  padding: ${tokens.space.sm};
  outline: ${(p) => (p.$over ? `2px dashed ${tokens.color.fgEmphasis}` : "none")};
  outline-offset: -4px;
`;

const StripRow = styled.div`
  flex: none;
  display: flex;
  gap: ${tokens.space.sm};
  border-top: 1px solid ${tokens.color.border};
`;

const StripColumn = styled.div`
  flex: 0 1 ${tokens.width.measure}rem;
  min-width: 0;
  display: flex;
  flex-direction: column;
`;

const StripChips = styled.div`
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: ${tokens.space.xs};
  padding: ${tokens.space.sm};
`;

const StripChip = styled.button`
  font: inherit;
  font-size: ${tokens.font.micro};
  padding: 0.1rem ${tokens.space.sm};
  border: 1px solid ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.sm};
  background: ${tokens.color.surface};
  color: ${tokens.color.fg};
  cursor: pointer;
`;

const FilteredNotice = styled.div`
  flex: none;
  padding: ${tokens.space.sm} ${tokens.space.md};
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgMuted};
`;

const FilterLink = styled.button`
  font: inherit;
  cursor: pointer;
  background: transparent;
  border: none;
  padding: 0;
  color: ${tokens.color.fgEmphasis};
  text-decoration: underline;
`;

const ViewBar = styled.div`
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${tokens.space.xs};
  padding: ${tokens.space.xs} ${tokens.space.md};
  border-bottom: 1px solid ${tokens.color.borderMuted};
`;

const ViewChip = styled.button<{ $on: boolean }>`
  font: inherit;
  font-size: ${tokens.font.small};
  padding: 0 ${tokens.space.sm};
  border: 1px solid ${(p) => (p.$on ? tokens.color.accent : tokens.color.borderMuted)};
  border-radius: ${tokens.radius.sm};
  background: ${(p) => (p.$on ? tokens.color.surfaceAlt : "transparent")};
  color: ${(p) => (p.$on ? tokens.color.fgEmphasis : tokens.color.fgMuted)};
  cursor: pointer;
`;

const ViewEdit = styled.button`
  font: inherit;
  background: transparent;
  border: none;
  color: ${tokens.color.fgMuted};
  cursor: pointer;
`;

function titleOf(card: CardState): string {
  return (
    (card.records[0]?.displayName as string | undefined) ||
    card.title ||
    CARD_LABEL[card.cardId] ||
    "a card"
  );
}

function quoteRef(key: string): string {
  if (!/\s|"/.test(key)) return key;
  return `"${key.replace(/(["\\])/g, "\\$1")}"`;
}

/** Whether the panel is up, given what the player wants and what fits. */
export function usePanelOpen(): { open: boolean; units: number } {
  const want = useStore((s) => s.modePanelOpen);
  const { units, tier } = useWidthTier();
  // ⭐ The panel stays (navigation card D14): it no longer closes itself
  // for a card column — the player collapses it. Only a narrow window,
  // which has no room for it at all, drops it (the phone has its own shell).
  const open = want && tier !== "narrow" && tier !== "phone";
  return { open, units: open ? units.withPanel : units.withoutPanel };
}

/**
 * ⭐ What a mode puts on the stage (client-surface D9): which region the
 * panel holds, what sits over the terminal column when no medium card
 * does, and the shipped phone surface (its own design, W6).
 */
export interface StageConfig {
  panel: "navigator" | "channels" | "tuned" | "govern" | "boards" | null;
  focal: "video" | null;
  /**
   * ⭐ What the stage's center holds (floor S19): the terminal column and
   * the card area, or — in govern — the page over the terminal, with the
   * opened bill in a panel at the right; in post (forums D24) the feed or
   * the thread over the terminal; in chat (forums W8) the stream and its
   * composer over the terminal, the members at the right.
   */
  body?: "govern" | "post" | "chat";
}

const CONFIG = {
  explore: { panel: "navigator", focal: null },
  // ⭐ Chat (forums W8, D24): your channels · the stream and its composer
  // over the terminal · the members. The terminal stays the game.
  chat: { panel: "channels", focal: null, body: "chat" },
  // ⭐ Post (forums D24): the board list, the feed or the thread over the
  // terminal — the terminal stays the game, a strip under the page.
  post: { panel: "boards", focal: null, body: "post" },
  watchViewer: { panel: "tuned", focal: "video" },
  // ⭐ The streamer's controls are a CARD now (broadcast-ready D10) —
  // the arrangement opens `stream`; the dead deck scaffold is gone.
  watchStreamer: { panel: "tuned", focal: null },
  build: { panel: null, focal: null },
  // ⭐ Govern (floor S19): the rail is the tree, the stage a page, the
  // panel the opened bill; the terminal stays under the page (law 1).
  govern: { panel: "govern", focal: null, body: "govern" },
} satisfies Record<string, StageConfig>;

/** The phone renders `PhoneShell` (App); every stage here is a desktop's. */
function stageFor(config: StageConfig): React.FC<LayoutProps> {
  const Staged: React.FC<LayoutProps> = (props) => <DesktopStage {...props} config={config} />;
  return Staged;
}

export const ExploreStage = stageFor(CONFIG.explore);
export const ChatStage = stageFor(CONFIG.chat);
export const PostStage = stageFor(CONFIG.post);
export const WatchViewerStage = stageFor(CONFIG.watchViewer);
export const WatchStreamerStage = stageFor(CONFIG.watchStreamer);
export const BuildStage = stageFor(CONFIG.build);
export const GovernStage = stageFor(CONFIG.govern);
/** The explore stage — the default. */
export const ModeStage = ExploreStage;

const DesktopStage: React.FC<LayoutProps & { config: StageConfig }> = ({
  config,
  frames,
  onSendCommand,
  onSendPromptResponse,
  onCancelPrompt,
  onCommandClick,
  onCommandSend,
  onCommandPreview,
  resultDisplay,
}) => {
  const [viewEditorOpen, setViewEditorOpen] = React.useState(false);
  // On air the overlay's sidebar shows the stream chat; ours hides.
  const onAir = useOnAir();
  /** A card is being dragged over the maximized one (the swap target). */
  const [swapOver, setSwapOver] = React.useState(false);
  const tabsLoaded = useStore((s) => Array.isArray(s.clientState["console.tabs"]));
  React.useEffect(() => {
    if (tabsLoaded) ensureSeededViews();
  }, [tabsLoaded]);
  const allFrames = useStore((s) => s.frames);
  const inBuffer = React.useMemo(() => allFrames.filter(prints).length, [allFrames]);
  const activeTabName = useStore(
    (s) => (s.clientState["console.activeTab"] as string | undefined) ?? "All",
  );
  const tabs = useStore(
    (s) => (s.clientState["console.tabs"] as ConsoleTab[] | undefined) ?? [],
  );
  const cards = useStore((s) => s.cards);
  const setPanelOpen = useStore((s) => s.setModePanelOpen);
  const { open: panelWanted, units } = usePanelOpen();

  const live = Object.values(cards).filter((c) => c.closed === undefined && !c.minimized);
  // ⭐ The PRIMARY terminal is the terminal column's resident (D6); the
  // other terminals are ordinary cards in the area.
  const primary = live.find((c) => c.cardId === "terminal" && c.role === "primary");
  const placeable = live.filter((c) => c !== primary);
  const full = placeable.find((c) => c.size === "full");
  /*
   * The swap: maximize the dragged card (a real command — the server
   * returns the incumbent to its own size), and give the incumbent the
   * dragged card's place in the gallery so nothing else moves.
   */
  const swapIntoFull = (id: string, ref: string, incumbent: string): void => {
    const order = useStore.getState().cardOrder;
    const at = order.indexOf(id);
    if (at >= 0) {
      const next = order.filter((x) => x !== incumbent);
      next.splice(next.indexOf(id), 1, incumbent);
      useStore.getState().setCardOrder(next);
    }
    onCommandClick(`client-card maximize ${ref}`);
  };
  const medium = placeable.find((c) => c.size === "medium");
  /*
   * ⭐ With no room for a card column a card is a chip, and a book is no use as
   * one: the page somebody opened sits over the terminal instead, unless a card
   * they made bigger is there. The window decides how a card is disclosed; its
   * size, which is the server's, does not change.
   */
  const page = config.body === undefined && medium === undefined && units <= 0 ? placeable.find((c) => c.cardId === "book") : undefined;
  /*
   * ⭐ The room card is an ORDINARY card in the gallery (owner, 11-01):
   * looking at a room inspects it like anything else. The explore panel
   * is the navigator — zone-level, about where you are — and does not
   * hold the room.
   */
  // The navigator is the `map` card; the panel shows it once it is up.
  const navigator =
    config.panel === "navigator" ? placeable.find((c) => c.cardId === "map" && !c.closed) : undefined;
  const panelOpen = panelWanted && config.panel !== null && (config.panel !== "navigator" || navigator !== undefined);
  /*
   * ⭐ The bell's card is put in front of whoever rang it. Where a card column
   * stands it is there, brought into view; where none does (a narrow window, a
   * page, a maximized card) a chip would be no answer, so it hangs over the
   * stage until it is closed or something else is pressed.
   */
  const asked = useStore((s) => s.sheetAsked);
  const askForSheet = useStore((s) => s.askForSheet);
  const [rung, setRung] = React.useState<string | null>(null);
  const hasColumn = config.body === undefined && units >= 1 && full === undefined;
  React.useEffect(() => {
    if (asked === null) return;
    const card = arrivedFor(asked, cards);
    if (card === undefined) return;
    askForSheet(null);
    setRung(card.instanceId);
    document.querySelector(`[data-card-key="${card.key}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [asked, askForSheet, cards]);
  const over = rung !== null && !hasColumn ? placeable.find((c) => c.instanceId === rung) : undefined;
  const overRef = React.useRef<HTMLDivElement>(null);
  const hanging = over !== undefined;
  React.useEffect(() => {
    if (!hanging) return;
    const escape = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setRung(null);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [hanging]);

  const exclude = React.useMemo(() => {
    const ids = new Set<string>();
    if (primary) ids.add(primary.instanceId);
    if (panelOpen && navigator) ids.add(navigator.instanceId);
    if (page) ids.add(page.instanceId);
    if (over) ids.add(over.instanceId);
    return ids;
  }, [primary, panelOpen, navigator, page, over]);

  // ⭐ The primary's view is the console's active view, so the view
  // editor edits what the terminal shows.
  const primaryView =
    primary?.payload?.kind === "terminal" ? primary.payload.filter.view : undefined;
  React.useEffect(() => {
    if (primaryView && primaryView !== activeTabName) setActiveTab(primaryView);
  }, [primaryView, activeTabName]);

  const renderBody = (card: CardState, cut = false): React.ReactElement =>
    card.cardId === "terminal" ? (
      <TerminalCardBody
        card={card}
        onSendCommand={onSendCommand}
        onSendPromptResponse={onSendPromptResponse}
        onCancelPrompt={onCancelPrompt}
        onCommandClick={onCommandClick}
        onCommandPreview={onCommandPreview}
        onCommandSend={onCommandSend}
        resultDisplay={resultDisplay}
      />
    ) : (
      <CardBody
        card={card}
        cut={cut}
        onSendCommand={onCommandClick}
        onCommandPreview={onCommandPreview}
      />
    );

  const renderCard = (card: CardState, cut = false): React.ReactElement => (
    <Card
      key={card.instanceId}
      card={card}
      cut={cut}
      onSendCommand={onCommandClick}
      onCommandPreview={onCommandPreview}
    >
      {renderBody(card, cut)}
    </Card>
  );

  /**
   * ⭐ Chat's and Post's card column (W11): the open cards at one unit, at
   * the right — there only while a card is open.
   */
  const cardColumn = (units: number): React.ReactElement | null =>
    placeable.length > 0 ? (
      <CardStack>
        {medium ? renderCard(medium, true) : null}
        <CardArea
          units={units}
          exclude={exclude}
          onSendCommand={onCommandClick}
          onCommandPreview={onCommandPreview}
          resultDisplay={resultDisplay}
          renderBody={renderBody}
        />
      </CardStack>
    ) : null;

  /** The view chooser — the tab strip's views are the primary's filters. */
  const viewChooser = primary ? (
    <ViewBar data-testid="view-chooser">
      {[ALL_VIEW, ...tabs.map((t) => t.name).filter((n) => n !== ALL_VIEW)].map((name) => {
        const shown = primary.payload?.kind === "terminal" ? primary.payload.filter : {};
        const on = !shown.channel && (shown.view ?? ALL_VIEW) === name;
        const cmd = `cockpit terminal ${quoteRef(name)}`;
        return (
          <ViewChip
            key={name}
            type="button"
            $on={on}
            data-testid={`view-${name}`}
            aria-pressed={on}
            onClick={() => onCommandClick(cmd)}
            onMouseEnter={() => onCommandPreview(cmd)}
            onMouseLeave={() => onCommandPreview(null)}
          >
            {name}
          </ViewChip>
        );
      })}
      {primary.payload?.kind === "terminal" && primary.payload.filter.channel ? (
        <ViewChip type="button" $on data-testid="view-channel">
          #{primary.payload.filter.channel}
        </ViewChip>
      ) : null}
      <ViewEdit type="button" aria-label="edit this view" onClick={() => setViewEditorOpen((v) => !v)}>
        ⋯
      </ViewEdit>
    </ViewBar>
  ) : null;

  const terminalBits = (strip: boolean): React.ReactElement =>
    primary ? (
      <>
        {!strip ? viewChooser : null}
        {!strip && viewEditorOpen ? <FilterDrawer onClose={() => setViewEditorOpen(false)} /> : null}
        <TerminalCardBody
          card={primary}
          strip={strip}
          onSendCommand={onSendCommand}
          onSendPromptResponse={onSendPromptResponse}
          onCancelPrompt={onCancelPrompt}
          onCommandClick={onCommandClick}
          onCommandPreview={onCommandPreview}
          onCommandSend={onCommandSend}
          resultDisplay={resultDisplay}
        />
      </>
    ) : (
      // Before the server has minted a primary terminal (or with no
      // server that does), the console's active view drives the column.
      <>
        {!strip ? (
          <TabStrip presetsOnly onToggleDrawer={() => setViewEditorOpen((v) => !v)} />
        ) : null}
        <Terminal
          frames={frames}
          strip={strip}
          onCommandClick={onCommandClick}
          onCommandPreview={onCommandPreview}
          onCommandSend={onCommandSend}
        />
        {!strip && frames.length === 0 && inBuffer > 0 ? (
          <FilteredNotice data-testid="all-filtered-notice">
            {inBuffer} in the buffer, all hidden by <strong>{activeTabName}</strong>.{" "}
            <FilterLink aria-label="clear this view's filter" onClick={() => setActiveFacetFilter({})}>
              clear it
            </FilterLink>
          </FilteredNotice>
        ) : null}
        {!strip && viewEditorOpen ? <FilterDrawer onClose={() => setViewEditorOpen(false)} /> : null}
        <PromptStrip
          onCancelPrompt={onCancelPrompt}
          onSendCommand={onCommandClick}
          onCommandPreview={onCommandPreview}
        />
        <CommandBar
          barId="world"
          onSendCommand={onSendCommand}
          onSendPromptResponse={onSendPromptResponse}
          onCancelPrompt={onCancelPrompt}
        />
      </>
    );

  return (
    <Stage
      data-testid="mode-stage"
      data-panel-open={panelOpen ? "true" : "false"}
      onMouseDown={(e) => {
        if (hanging && overRef.current?.contains(e.target as Node) !== true) setRung(null);
      }}
    >
      {panelOpen ? (
        <Panel data-testid="mode-panel" $list={config.panel === "channels" || config.panel === "boards"}>
          <PanelHead>
            <PanelToggle
              type="button"
              aria-label="collapse the panel"
              data-testid="panel-collapse"
              onClick={() => setPanelOpen(false)}
            >
              ‹ collapse
            </PanelToggle>
          </PanelHead>
          {config.panel === "navigator" && navigator ? (
            <Card card={navigator} docked onSendCommand={onCommandClick} onCommandPreview={onCommandPreview}>
              {renderBody(navigator)}
            </Card>
          ) : null}
          {config.panel === "channels" ? <ChannelsPanel /> : null}
          {config.panel === "govern" ? (
            <GovernRailPanel onCommandClick={onCommandClick} onCommandPreview={onCommandPreview} />
          ) : null}
          {config.panel === "boards" ? <BoardsPanel /> : null}
          {config.panel === "tuned" && !onAir ? (
            <TunedRail onSendCommand={onCommandClick} onCommandPreview={onCommandPreview} />
          ) : null}
        </Panel>
      ) : null}
      {full ? (
        <FullStage data-testid="full-stage">
          {/*
            ⭐ Drop a card on the maximized one to SWAP them: the dragged
            card is maximized (the server sends the incumbent back to its
            own size), and the incumbent takes the dragged card's place in
            the gallery's order.
          */}
          <FullCard
            data-testid="full-drop"
            $page={full.cardId === "book"}
            $over={swapOver}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes("application/x-saxonberg-card-id")) return;
              e.preventDefault();
              setSwapOver(true);
            }}
            onDragLeave={() => setSwapOver(false)}
            onDrop={(e) => {
              setSwapOver(false);
              const id = e.dataTransfer.getData("application/x-saxonberg-card-id");
              const ref = e.dataTransfer.getData("application/x-saxonberg-card");
              if (!id || !ref || id === full.instanceId) return;
              e.preventDefault();
              swapIntoFull(id, ref, full.instanceId);
            }}
          >
            {renderCard(full)}
          </FullCard>
          <StripRow>
            <StripColumn>{terminalBits(true)}</StripColumn>
            <StripChips data-testid="stage-chips">
              {placeable
                .filter((c) => c !== full)
                .map((c) => {
                  // ⭐ A chip here is a card waiting off-stage: click it, or
                  // drag it onto the maximized card, and it swaps in.
                  const cmd = `client-card maximize ${quoteRef(c.key)}`;
                  return (
                    <StripChip
                      key={c.instanceId}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("application/x-saxonberg-card", quoteRef(c.key));
                        e.dataTransfer.setData("application/x-saxonberg-card-id", c.instanceId);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onClick={() => swapIntoFull(c.instanceId, quoteRef(c.key), full.instanceId)}
                      onMouseEnter={() => onCommandPreview(cmd)}
                      onMouseLeave={() => onCommandPreview(null)}
                    >
                      {titleOf(c)}
                    </StripChip>
                  );
                })}
            </StripChips>
          </StripRow>
        </FullStage>
      ) : config.body === "chat" ? (
        <ChatBody
          terminal={terminalBits(false)}
          cards={cardColumn}
          onCommandClick={onCommandClick}
          onCommandPreview={onCommandPreview}
        />
      ) : config.body === "post" ? (
        <PostBody
          terminal={terminalBits(false)}
          cards={cardColumn}
          onCommandClick={onCommandClick}
          onCommandPreview={onCommandPreview}
        />
      ) : config.body === "govern" ? (
        <GovernBody
          terminal={terminalBits(false)}
          chips={placeable.map((c) => {
            const cmd = `client-card maximize ${quoteRef(c.key)}`;
            return (
              <StripChip
                key={c.instanceId}
                type="button"
                onClick={() => onCommandClick(cmd)}
                onMouseEnter={() => onCommandPreview(cmd)}
                onMouseLeave={() => onCommandPreview(null)}
              >
                {titleOf(c)}
              </StripChip>
            );
          })}
          onCommandClick={onCommandClick}
          onCommandPreview={onCommandPreview}
        />
      ) : (
        <>
          <TerminalColumn data-testid="terminal-column">
            {medium ?? page ? (
              <MediumSlot data-testid="medium-slot" $page={(medium ?? page)!.cardId === "book"}>
                {renderCard((medium ?? page)!, true)}
              </MediumSlot>
            ) : config.focal ? (
              <FocalSlot data-testid="focal-slot" $video={config.focal === "video"}>
                <Focal kind={config.focal} />
              </FocalSlot>
            ) : null}
            {terminalBits(false)}
          </TerminalColumn>
          <CardArea
            units={units}
            exclude={exclude}
            onSendCommand={onCommandClick}
            onCommandPreview={onCommandPreview}
            resultDisplay={resultDisplay}
            renderBody={renderBody}
          />
        </>
      )}
      {over ? (
        <OverStage ref={overRef} data-testid="over-stage">
          {renderCard(over)}
        </OverStage>
      ) : null}
      <RadialOverlay onSendCommand={onCommandClick} onCommandPreview={onCommandPreview} />
    </Stage>
  );
};

/** The chat panel: your channels and direct messages (forums W8). */
function ChannelsPanel(): React.ReactElement {
  const subjects = useSubjectRail();
  const place = useStore((s) => s.chatView.place);
  const browsing = useStore((s) => s.chatView.browsing === true);
  const setView = useStore((s) => s.setChatView);
  return (
    <ChannelList
      subjects={subjects}
      place={place}
      browsing={browsing}
      onPlace={(p) => setView({ place: p, browsing: false })}
      onBrowse={() => setView({ browsing: true })}
    />
  );
}

/** The post panel: the board list (forums W7). */
function BoardsPanel(): React.ReactElement {
  const subjects = useSubjectRail();
  return <PostBoardList subjects={subjects} />;
}

/** The govern panel: the rail, the tree (floor S19). */
function GovernRailPanel({
  onCommandClick,
  onCommandPreview,
}: {
  onCommandClick: (command: string) => void;
  onCommandPreview: (command: string | null) => void;
}): React.ReactElement {
  const subjects = useSubjectRail();
  return <GovernRail subjects={subjects} onSend={onCommandClick} onPreview={onCommandPreview} />;
}

const PageCenter = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
`;

const PageRegion = styled.div`
  flex: 3 1 0;
  min-height: 0;
  overflow-y: auto;
  border-bottom: 1px solid ${tokens.color.border};
`;

/** The terminal under the page — never falls off (law 1). */
const PageTerminal = styled.div`
  flex: 2 1 0;
  min-height: 12rem;
  max-width: ${tokens.width.measure}rem;
  display: flex;
  flex-direction: column;
`;

/** Chat's and Post's page (W11): the whole width the stage has, over the dock. */
const PageWide = styled.div`
  flex: 1 1 0;
  min-height: 0;
  overflow-y: auto;
`;

/**
 * ⭐ The terminal dock (W11, owner: *"Slim dock under the page."*): the
 * terminal at the full width under Chat's and Post's page, a few lines
 * high, dragged taller by its top edge; the command line at its foot is
 * always in view.
 */
const Dock = styled.div`
  flex: none;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-top: 1px solid ${tokens.color.border};
`;

const DockHandle = styled.div`
  flex: none;
  height: 6px;
  cursor: ns-resize;
  background: ${tokens.color.surfaceMuted};
  &:hover {
    background: ${tokens.color.borderMuted};
  }
`;

const CardStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.sm};
  min-height: 0;
`;

/**
 * The dock's starting height, its floor and its ceiling (a share of the
 * window). ⭐ W12 (owner: *"the terminal needs to be a lot taller … tall
 * enough to fit a card"*): it opens at 36 % of the window, never under 300 px.
 */
export const DOCK_DEFAULT_PX = 300;
const DOCK_DEFAULT_SHARE = 0.36;
export const DOCK_MIN_PX = 120;
const DOCK_MAX_SHARE = 0.8;

/** The dock's opening height for a window this tall. */
export function dockDefaultHeight(windowHeight: number): number {
  return Math.round(Math.max(DOCK_DEFAULT_PX, windowHeight * DOCK_DEFAULT_SHARE));
}

/** px per rem — the width classes are rem (client-surface D9). */
const REM_PX = 16;

/**
 * ⭐ How many card columns sit beside the terminal in a dock this wide (W12,
 * owner: *"cap the width and use the leftover room for one or two possible
 * cards"*): the terminal keeps its reading measure, each card a unit, at
 * most two. With a card open and no room, one column still shows and the
 * terminal gives way — a card is never hidden for want of width.
 */
export function dockCardUnits(dockWidthPx: number, hasCards: boolean): number {
  if (!hasCards) return 0;
  const measure = tokens.width.measure * REM_PX;
  const unit = tokens.width.unit.min * REM_PX;
  const gap = tokens.width.gap * REM_PX;
  return Math.max(1, Math.min(2, Math.floor((dockWidthPx - measure) / (unit + gap))));
}

/** Where a drag of the dock's top edge leaves its height: taller as it rises, held between floor and ceiling. */
export function dockHeightAfter(start: number, fromY: number, toY: number, windowHeight: number): number {
  return Math.round(Math.min(windowHeight * DOCK_MAX_SHARE, Math.max(DOCK_MIN_PX, start + (fromY - toY))));
}

/** The dock's row: the terminal at its measure, the cards beside it. */
const DockRow = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
`;

const DockTerminal = styled.div`
  flex: 0 1 ${tokens.width.measure}rem;
  min-width: 18rem;
  min-height: 0;
  display: flex;
  flex-direction: column;
`;

const DockCards = styled.aside`
  /* A card keeps its unit: the terminal gives way first (to 18rem). */
  flex: 1 0 ${tokens.width.unit.min}rem;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  border-left: 1px solid ${tokens.color.borderMuted};
  padding: ${tokens.space.sm};
  & > * {
    flex: 1;
  }
`;

function TerminalDock({
  children,
  cards,
}: {
  children: React.ReactNode;
  /** The open cards at so many columns, or null when none is open. */
  cards: (units: number) => React.ReactElement | null;
}): React.ReactElement {
  const stored = useStore((s) => s.dockHeight);
  const height = stored ?? dockDefaultHeight(typeof window === "undefined" ? 800 : window.innerHeight);
  const setHeight = useStore((s) => s.setDockHeight);
  const drag = React.useRef<{ y: number; h: number } | null>(null);
  const row = React.useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = React.useState(0);
  React.useEffect(() => {
    const el = row.current;
    if (el === null || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => setWidth(entries[0]?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const probe = cards(1);
  const units = dockCardUnits(width, probe !== null);
  const shown = units > 0 ? (units === 1 ? probe : cards(units)) : null;
  return (
    <Dock data-testid="terminal-column" data-dock="true" style={{ height }}>
      <Tip tip={controlDoc("Resize", undefined, "Drag up to make the terminal taller, down to make it slimmer.")}>
        <DockHandle
          role="separator"
          aria-orientation="horizontal"
          aria-label="resize the terminal"
          data-testid="dock-handle"
          onPointerDown={(e) => {
            drag.current = { y: e.clientY, h: height };
            (e.target as Element).setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (drag.current === null) return;
            setHeight(dockHeightAfter(drag.current.h, drag.current.y, e.clientY, window.innerHeight));
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
        />
      </Tip>
      <DockRow ref={row}>
        <DockTerminal>{children}</DockTerminal>
        {shown !== null ? (
          <DockCards data-testid="card-column" data-card-units={units}>
            {shown}
          </DockCards>
        ) : null}
      </DockRow>
    </Dock>
  );
}

/** The channel's members (W12): a Discord-width column, folded away when the stream would be squeezed. */
const MembersRegion = styled.div`
  flex: none;
  width: 15rem;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  border-left: 1px solid ${tokens.color.borderMuted};
  background: ${tokens.color.surface};
  @media (max-width: 68.75rem) {
    display: none;
  }
`;

const GovernPanelRegion = styled.div`
  flex: none;
  width: ${tokens.width.panel}rem;
  min-height: 0;
  display: flex;
  border-left: 1px solid ${tokens.color.borderMuted};
  background: ${tokens.color.surface};
`;

/**
 * ⭐ Govern's center (floor S19): the stage's page over the terminal, the
 * placed cards as chips beneath it (a card is reached, not shown — the
 * mode argues for the page), and the opened bill in the panel at the right.
 */
function GovernBody({
  terminal,
  chips,
  onCommandClick,
  onCommandPreview,
}: {
  terminal: React.ReactElement;
  chips: React.ReactElement[];
  onCommandClick: (command: string) => void;
  onCommandPreview: (command: string | null) => void;
}): React.ReactElement {
  const subjects = useSubjectRail();
  const bill = useStore((s) => s.governView.bill);
  return (
    <>
      <PageCenter data-testid="govern-stage">
        <PageRegion>
          <GovernPage subjects={subjects} onSend={onCommandClick} onPreview={onCommandPreview} />
        </PageRegion>
        <PageTerminal data-testid="terminal-column">{terminal}</PageTerminal>
        {chips.length > 0 ? <StripChips data-testid="stage-chips">{chips}</StripChips> : null}
      </PageCenter>
      {bill !== null ? (
        <GovernPanelRegion>
          <BillPanel n={bill} subjects={subjects} onSend={onCommandClick} onPreview={onCommandPreview} />
        </GovernPanelRegion>
      ) : null}
    </>
  );
}

/**
 * ⭐ Post's center (forums D24): the feed or the thread over the terminal,
 * the placed cards as chips beneath — the shape Govern's page takes.
 */
function PostBody({
  terminal,
  cards,
  onCommandClick,
  onCommandPreview,
}: {
  terminal: React.ReactElement;
  cards: (units: number) => React.ReactElement | null;
  onCommandClick: (command: string) => void;
  onCommandPreview: (command: string | null) => void;
}): React.ReactElement {
  const subjects = useSubjectRail();
  return (
    <>
      <PageCenter data-testid="post-stage">
        <PageWide>
          <PostPage subjects={subjects} onSend={onCommandClick} onPreview={onCommandPreview} />
        </PageWide>
        <TerminalDock cards={cards}>{terminal}</TerminalDock>
      </PageCenter>
    </>
  );
}

/**
 * ⭐ Chat's center (forums W8, D24): the stream and its composer over the
 * terminal, the members at the right. The `channel` subscription is held
 * here — while a channel is on screen it is read (D11), and its members
 * are live.
 */
function ChatBody({
  terminal,
  cards,
  onCommandClick,
  onCommandPreview,
}: {
  terminal: React.ReactElement;
  cards: (units: number) => React.ReactElement | null;
  onCommandClick: (command: string) => void;
  onCommandPreview: (command: string | null) => void;
}): React.ReactElement {
  const subjects = useSubjectRail();
  const place = useStore((s) => s.chatView.place);
  const browsing = useStore((s) => s.chatView.browsing === true);
  const members = useChannelMembers(!browsing && place?.kind === "channel" ? place.path : null);
  // ⭐ A board, law, thread or post clicked in Chat opens in Post mode (owner, after the walk).
  const openRef = usePostModeOpener(onCommandClick);
  return (
    <RefOpenerContext.Provider value={openRef}>
      <PageCenter data-testid="chat-stage">
        <PageWide>
          <ChatPage subjects={subjects} onSend={onCommandClick} onPreview={onCommandPreview} />
        </PageWide>
        <DockOmitsChannel.Provider value={!browsing && place?.kind === "channel" ? place.path : null}>
          <TerminalDock cards={cards}>{terminal}</TerminalDock>
        </DockOmitsChannel.Provider>
      </PageCenter>
      {members !== null ? (
        <MembersRegion data-testid="members-panel">
          <MemberList members={members} />
        </MembersRegion>
      ) : null}
    </RefOpenerContext.Provider>
  );
}

/** What sits over the terminal column when no medium card does. */
function Focal({ kind }: { kind: NonNullable<StageConfig["focal"]> }): React.ReactElement | null {
  const target = useStore(
    (s) => (s.clientState["cockpit.watch"] as WatchTarget | null) ?? null,
  );
  return kind === "video" ? <StreamEmbed target={target} /> : null;
}



/**
 * BoardList — Post mode's left column (forums W7; W11): **Browse** first
 * (discovery — every board you may read, in the stage), then **Home** (the
 * feed of the boards you follow), then those boards themselves, each with
 * its unread count. The owner, after seeing it: *"You only wanna show your
 * active subs and then have search and browse separate for discovery."*
 * A statute never stands here — it is in Browse › Laws and in Govern.
 *
 * ⭐ It reads the `subjects` scope AS THE READER: a private board reaches
 * this list only for someone who reads its path, so nothing here can name
 * a board the reader may not open. The unread counts are the client's
 * arithmetic over the feed rows it holds (D11) — no read of their own.
 */

import React from "react";
import styled from "styled-components";
import type { ForumSubjectRecord } from "@saxonberg/types";
import { tokens } from "../ui";
import { useStore } from "../../store";
import { asEntries } from "../../store/forumActions";
import { Tip } from "../tooltip/Tip";
import { controlDoc } from "../doc/docs";
import { Icon } from "../ui/icons/Icon";
import { PersonDisc } from "../social/PersonName";
import { boardName, followedBoards, unreadByBoard, type PostPlace } from "./postView";

const Column = styled.nav`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: ${tokens.space.sm} 0;
`;

const Row = styled.button<{ $on: boolean; $indent?: boolean }>`
  appearance: none;
  display: flex;
  align-items: center;
  gap: ${tokens.space.md};
  min-height: 36px;
  text-align: left;
  background: ${(p) => (p.$on ? tokens.color.surfaceAlt : "transparent")};
  border: none;
  border-left: 3px solid ${(p) => (p.$on ? tokens.color.accent : "transparent")};
  border-radius: 0 ${tokens.radius.sm} ${tokens.radius.sm} 0;
  color: ${(p) => (p.$on ? tokens.color.fg : tokens.color.fgDim)};
  font: inherit;
  font-size: 14px;
  font-weight: ${(p) => (p.$on ? 600 : 500)};
  cursor: pointer;
  padding: 0 ${tokens.space.md};
  padding-left: ${(p) => (p.$indent ? `calc(${tokens.space.md} + 0.25rem)` : tokens.space.md)};
  overflow-wrap: anywhere;
  &:hover {
    background: ${tokens.color.actionBgHover};
    color: ${tokens.color.fg};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
    outline-offset: -2px;
  }
`;

const FeedRow = Row;

/** The rule between the two ways in and your boards. */
const Rule = styled.hr`
  border: none;
  border-top: 1px solid ${tokens.color.borderMuted};
  margin: ${tokens.space.sm} ${tokens.space.md};
`;

/** A board's mark in the list: its first letter on its own color. */
const BoardMark = styled.span`
  flex: none;
  display: inline-flex;
`;

const Count = styled.span`
  margin-left: auto;
  min-width: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: ${tokens.color.accent};
  color: ${tokens.color.onAccent};
  font-size: ${tokens.font.micro};
  font-weight: 700;
  text-align: center;
  line-height: 18px;
`;

export interface BoardListProps {
  subjects: readonly ForumSubjectRecord[];
  place: PostPlace;
  /** Browse is open in the stage. */
  browsing: boolean;
  onPlace: (place: PostPlace) => void;
  onBrowse: () => void;
}

export function BoardList({ subjects, place, browsing, onPlace, onBrowse }: BoardListProps): React.ReactElement {
  const boards = React.useMemo(() => followedBoards(subjects), [subjects]);
  const records = useStore((s) => s.forumRecords);
  const unread = React.useMemo(
    () => unreadByBoard(Object.values(records).flatMap((r) => asEntries(r))),
    [records],
  );
  const on = (p: PostPlace): boolean =>
    !browsing && p.kind === place.kind && (p.kind !== "board" || (place.kind === "board" && place.path === p.path));
  return (
    <Column data-testid="board-list" aria-label="Boards">
      <Tip tip={controlDoc("Browse", undefined, "Find boards to read and follow, by name.")}>
        <FeedRow type="button" $on={browsing} data-place="browse" onClick={onBrowse}>
          <Icon name="post.browse" label="Browse" size={18} decorative />
          Browse
        </FeedRow>
      </Tip>
      <Tip tip={controlDoc("Home", undefined, "The posts of every board you follow.")}>
        <FeedRow type="button" $on={on({ kind: "home" })} data-place="home" onClick={() => onPlace({ kind: "home" })}>
          <Icon name="post.home" label="Home" size={18} decorative />
          Home
        </FeedRow>
      </Tip>
      {boards.length > 0 ? <Rule aria-hidden="true" /> : null}
      {boards.map((s) => {
        const p: PostPlace = { kind: "board", path: s.path };
        const n = unread.get(s.path) ?? 0;
        return (
          <Row key={s.path} type="button" $on={on(p)} $indent data-board={s.path} data-unread={n} onClick={() => onPlace(p)}>
            <BoardMark>
              <PersonDisc name={boardName(s.path)} size={22} />
            </BoardMark>
            {boardName(s.path)}
            {n > 0 ? <Count data-testid="board-unread">{n}</Count> : null}
          </Row>
        );
      })}
    </Column>
  );
}

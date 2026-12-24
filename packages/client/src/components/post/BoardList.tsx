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
import { boardName, followedBoards, unreadByBoard, type PostPlace } from "./postView";

const Column = styled.nav`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: ${tokens.space.sm} 0;
`;

const Row = styled.button<{ $on: boolean; $indent?: boolean }>`
  appearance: none;
  text-align: left;
  background: ${(p) => (p.$on ? tokens.color.surfaceAlt : "transparent")};
  border: none;
  border-left: 2px solid ${(p) => (p.$on ? tokens.color.accent : "transparent")};
  color: ${tokens.color.fg};
  font: inherit;
  cursor: pointer;
  padding: ${tokens.space.xs} ${tokens.space.md};
  padding-left: ${(p) => (p.$indent ? `calc(${tokens.space.md} + 0.75rem)` : tokens.space.md)};
  overflow-wrap: anywhere;
  &:hover {
    background: ${tokens.color.actionBgHover};
  }
`;

const FeedRow = styled(Row)`
  font-family: ${tokens.font.engraved};
  font-size: ${tokens.font.label};
  letter-spacing: 0.19em;
  text-transform: uppercase;
  color: ${tokens.color.sectionLabel};
`;

const Count = styled.span`
  float: right;
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
  color: ${tokens.color.accent};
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
          Browse
        </FeedRow>
      </Tip>
      <Tip tip={controlDoc("Home", undefined, "The posts of every board you follow.")}>
        <FeedRow type="button" $on={on({ kind: "home" })} data-place="home" onClick={() => onPlace({ kind: "home" })}>
          Home
        </FeedRow>
      </Tip>
      {boards.map((s) => {
        const p: PostPlace = { kind: "board", path: s.path };
        const n = unread.get(s.path) ?? 0;
        return (
          <Row key={s.path} type="button" $on={on(p)} $indent data-board={s.path} data-unread={n} onClick={() => onPlace(p)}>
            {boardName(s.path)}
            {n > 0 ? <Count data-testid="board-unread">{n}</Count> : null}
          </Row>
        );
      })}
    </Column>
  );
}

/**
 * BoardList — Post mode's left column (forums W7; requirements § The
 * screen): **Home** (the boards you follow) and the `/forum` commons are
 * feeds; under `/forum` every commons board is listed (posts or none), and
 * **Your boards**, the **Compact**'s and **Shared with you** are the boards
 * themselves, grouped by who holds the board's path.
 *
 * ⭐ It reads the `subjects` scope AS THE READER: a private board reaches
 * this list only for someone who reads its path, so nothing here can name
 * a board the reader may not open.
 */

import React from "react";
import styled from "styled-components";
import type { ForumSubjectRecord } from "@saxonberg/types";
import { tokens } from "../ui";
import { boardName, COMMONS, groupBoards, type PostPlace } from "./postView";

const Column = styled.nav`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: ${tokens.space.sm} 0;
`;

const Group = styled.div`
  font-family: ${tokens.font.engraved};
  font-size: ${tokens.font.label};
  letter-spacing: 0.19em;
  text-transform: uppercase;
  color: ${tokens.color.sectionLabel};
  padding: ${tokens.space.sm} ${tokens.space.md} ${tokens.space.xs};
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

export interface BoardListProps {
  subjects: readonly ForumSubjectRecord[];
  place: PostPlace;
  onPlace: (place: PostPlace) => void;
}

export function BoardList({ subjects, place, onPlace }: BoardListProps): React.ReactElement {
  const { commons, yours, compact, shared } = React.useMemo(() => groupBoards(subjects), [subjects]);
  const on = (p: PostPlace): boolean =>
    p.kind === place.kind && (p.kind !== "board" || (place.kind === "board" && place.path === p.path));
  const board = (s: ForumSubjectRecord): React.ReactElement => {
    const p: PostPlace = { kind: "board", path: s.path };
    return (
      <Row key={s.path} type="button" $on={on(p)} $indent data-board={s.path} onClick={() => onPlace(p)}>
        {boardName(s.path)}
      </Row>
    );
  };
  return (
    <Column data-testid="board-list" aria-label="Boards">
      <FeedRow type="button" $on={on({ kind: "home" })} data-place="home" onClick={() => onPlace({ kind: "home" })}>
        Home
      </FeedRow>
      <FeedRow type="button" $on={on({ kind: "all" })} data-place="all" onClick={() => onPlace({ kind: "all" })}>
        {COMMONS}
      </FeedRow>
      {commons.map(board)}
      {yours.length > 0 ? (
        <>
          <Group>Your boards</Group>
          {yours.map(board)}
        </>
      ) : null}
      {compact.length > 0 ? (
        <>
          <Group>Compact</Group>
          {compact.map(board)}
        </>
      ) : null}
      {shared.length > 0 ? (
        <>
          <Group>Shared with you</Group>
          {shared.map(board)}
        </>
      ) : null}
    </Column>
  );
}


/**
 * Feed — Post mode's middle column (forums W7): a place's threads as
 * Reddit rows, Hot · New · Top, pinned threads first on a board. A row is
 * score, title, flair, author, age, comments, new-since-you-read, and a
 * one-line snippet (requirements § The screen):
 *
 *   ▲ 42 ▼  Weekly sittings?   [proposal]
 *           by Remy · 3h · 12 comments · ● 2 new
 *           "Should the Capital House meet weekly? …"
 *
 * ⭐ Every button sends a real command: the votes are `forum vote`, the
 * row opens its thread (the scope the server reads it by — opening it is
 * what marks it read). Sorting is the reader's, over the live records.
 */

import React from "react";
import styled from "styled-components";
import type { ForumEntryRecord } from "@saxonberg/types";
import { tokens } from "../ui";
import { Tip } from "../tooltip/Tip";
import { controlDoc } from "../doc/docs";
import { PersonName } from "../social/PersonName";
import { sortFeed, sortRecords } from "./sort";
import { ageOf, boardName, POST_SORTS, quoteWord, type PostSort } from "./postView";

type Send = (command: string) => void;
type Preview = (command: string | null) => void;

export const Head = styled.div`
  display: flex;
  align-items: center;
  gap: ${tokens.space.sm};
  padding: ${tokens.space.sm} ${tokens.space.md};
  border-bottom: 1px solid ${tokens.color.borderMuted};
`;

export const Where = styled.span`
  font-family: ${tokens.font.mono};
  color: ${tokens.color.fgEmphasis};
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
`;

export const Action = styled.button`
  font: inherit;
  padding: 0.1rem ${tokens.space.sm};
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.sm};
  background: ${tokens.color.actionBg};
  color: ${tokens.color.fg};
  cursor: pointer;
  &:hover {
    background: ${tokens.color.actionBgHover};
  }
`;

const Rows = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
`;

const RowItem = styled.li`
  display: flex;
  gap: ${tokens.space.sm};
  padding: ${tokens.space.sm} ${tokens.space.md};
  border-bottom: 1px solid ${tokens.color.borderMuted};
`;

const Votes = styled.div`
  flex: none;
  width: 2.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
`;

const VoteButton = styled.button`
  appearance: none;
  background: none;
  border: none;
  color: ${tokens.color.fgMuted};
  cursor: pointer;
  padding: 0;
  &:hover {
    color: ${tokens.color.fgEmphasis};
  }
`;

const Score = styled.span`
  font-family: ${tokens.font.mono};
  color: ${tokens.color.fg};
`;

const Main = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const Title = styled.button`
  appearance: none;
  background: none;
  border: none;
  padding: 0;
  text-align: left;
  font: inherit;
  font-weight: 600;
  color: ${tokens.color.fgEmphasis};
  cursor: pointer;
  &:hover {
    text-decoration: underline;
  }
`;

export const FlairChip = styled.span`
  font-size: ${tokens.font.small};
  margin-left: ${tokens.space.sm};
  padding: 0 ${tokens.space.xs};
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.sm};
  color: ${tokens.color.fgMuted};
  font-weight: 400;
`;

export const Meta = styled.span`
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgMuted};
`;

const Fresh = styled.span`
  color: ${tokens.color.accent};
`;

const Snippet = styled.span`
  font-size: ${tokens.font.small};
  color: ${tokens.color.fg};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const Empty = styled.div`
  display: flex;
  align-items: center;
  gap: ${tokens.space.sm};
  padding: ${tokens.space.md};
  color: ${tokens.color.fgMuted};
`;

const BoardLink = styled.button`
  appearance: none;
  background: none;
  border: none;
  padding: 0;
  font: inherit;
  font-family: ${tokens.font.mono};
  color: ${tokens.color.fgMuted};
  cursor: pointer;
  &:hover {
    text-decoration: underline;
  }
`;

/** ▲ score ▼ — each a `forum vote` (repeating a direction takes it back). */
export function VoteControls({
  entry,
  onSend,
  onPreview,
}: {
  entry: ForumEntryRecord;
  onSend: Send;
  onPreview: Preview;
}): React.ReactElement {
  const vote = (direction: "up" | "down"): React.ReactElement => {
    const cmd = `forum vote ${entry.id} ${direction}`;
    const tip =
      direction === "up"
        ? controlDoc("Upvote", cmd, "Raise this post's score. Click again to take your vote back.")
        : controlDoc("Downvote", cmd, "Lower this post's score. Click again to take your vote back.");
    return (
      <Tip tip={tip}>
      <VoteButton
        type="button"
        aria-label={direction === "up" ? "upvote" : "downvote"}
        data-vote={direction}
        onClick={() => onSend(cmd)}
        onMouseEnter={() => onPreview(cmd)}
        onMouseLeave={() => onPreview(null)}
      >
        {direction === "up" ? "▲" : "▼"}
      </VoteButton>
      </Tip>
    );
  };
  return (
    <Votes>
      {vote("up")}
      <Tip tip={controlDoc("Score", undefined, "Upvotes minus downvotes.")}>
        <Score data-testid="score">{entry.displayScore ?? entry.score}</Score>
      </Tip>
      {vote("down")}
    </Votes>
  );
}

/** The board header's Follow / Unfollow (owner, after W7): `forum follow|unfollow <board>`. */
function FollowButton({
  follow,
  onSend,
  onPreview,
}: {
  follow: { path: string; followed: boolean };
  onSend: Send;
  onPreview: Preview;
}): React.ReactElement {
  const cmd = `forum ${follow.followed ? "unfollow" : "follow"} ${quoteWord(follow.path)}`;
  const tip = follow.followed
    ? controlDoc("Unfollow", cmd, "Take this board off your Home and your list.")
    : controlDoc("Follow", cmd, "Put this board on your Home and in your list.");
  return (
    <Tip tip={tip}>
    <Action
      type="button"
      data-testid="follow-board"
      data-followed={follow.followed ? "true" : "false"}
      onClick={() => onSend(cmd)}
      onMouseEnter={() => onPreview(cmd)}
      onMouseLeave={() => onPreview(null)}
    >
      {follow.followed ? "Unfollow" : "Follow"}
    </Action>
    </Tip>
  );
}

/** What a sealed or retracted root reads as, in place of its title. */
export function sealedTitle(r: ForumEntryRecord): string | null {
  if (r.removed !== undefined) return `removed by a moderator — ${r.removed}`;
  if (r.retracted === true) return "retracted by its author";
  return null;
}

/**
 * The author's name, hoverable for who they are (W11) — a player's posts
 * only: an anonymous author has no `author` and stays plain words.
 */
export function Author({ r, onSend, onPreview }: { r: ForumEntryRecord; onSend: Send; onPreview: Preview }): React.ReactElement {
  const name = r.authorName || "someone";
  if (r.author === "") return <>{name}</>;
  return <PersonName who={`/platform/agent/Avatar/${r.author}`} name={name} onSend={onSend} onPreview={onPreview} />;
}

/** The byline: by Remy · 3h · 12 comments · ● 2 new. */
function byline(r: ForumEntryRecord, onSend: Send, onPreview: Preview): React.ReactNode {
  const comments = r.commentCount ?? 0;
  return (
    <>
      by <Author r={r} onSend={onSend} onPreview={onPreview} /> · {ageOf(r.createdAt)} · {comments} {comments === 1 ? "comment" : "comments"}
      {(r.newCount ?? 0) > 0 ? (
        <>
          {" · "}
          <Fresh data-testid="new-count">● {r.newCount} new</Fresh>
        </>
      ) : null}
    </>
  );
}

export interface FeedProps {
  /** The heading: a board's path, Home, or `/forum`. */
  heading: string;
  records: readonly ForumEntryRecord[];
  sort: PostSort;
  onSort: (sort: PostSort) => void;
  /** Present on one board: pinned threads first, and the rows name no board. */
  board: string | null;
  /** Shown only where a post can go (one board with an open forum). */
  onCreate: (() => void) | null;
  /**
   * On one board: whether the reader chose to follow it — the header's
   * Follow / Unfollow, each a real `forum follow` / `forum unfollow`.
   */
  follow: { path: string; followed: boolean } | null;
  /** The place reads no board at all (Home with nothing followed, an empty commons). */
  noBoards: boolean;
  /** The place is Home: with no board it says you follow none (owner, after the walk). */
  home?: boolean;
  onOpenThread: (r: ForumEntryRecord) => void;
  onOpenBoard: (path: string) => void;
  onSend: Send;
  onPreview: Preview;
}

export function Feed({
  heading,
  records,
  sort,
  onSort,
  board,
  onCreate,
  follow,
  noBoards,
  home = false,
  onOpenThread,
  onOpenBoard,
  onSend,
  onPreview,
}: FeedProps): React.ReactElement {
  const rows = React.useMemo(
    () => (board !== null ? sortFeed(records, sort) : sortRecords(records, sort)),
    [records, sort, board],
  );
  return (
    <section data-testid="post-feed" data-sort={sort}>
      <Head>
        <Where>{heading}</Where>
        <Tip tip={controlDoc("Sort", undefined, "Hot: busy and recent first. New: newest first. Top: highest score first.")}>
          <select aria-label="sort" data-testid="feed-sort" value={sort} onChange={(e) => onSort(e.target.value as PostSort)}>
            {POST_SORTS.map((o) => (
              <option key={o.sort} value={o.sort}>
                {o.label}
              </option>
            ))}
          </select>
        </Tip>
        {follow !== null ? (
          <FollowButton follow={follow} onSend={onSend} onPreview={onPreview} />
        ) : null}
        {onCreate !== null ? (
          <Tip tip={controlDoc("Create post", board !== null ? `forum post ${quoteWord(board)}` : undefined, "Write a new post on this board.")}>
            <Action type="button" data-testid="create-post" onClick={onCreate}>
              + Create post
            </Action>
          </Tip>
        ) : null}
      </Head>
      {rows.length === 0 ? (
        <Empty data-testid="feed-empty">
          {noBoards && home ? (
            <>You follow no boards yet.</>
          ) : noBoards ? (
            <>No boards yet — start one with subject make /forum/&lt;name&gt;.</>
          ) : (
            <>
              No posts yet.
              {onCreate !== null ? (
                <Action type="button" data-testid="create-post-empty" onClick={onCreate}>
                  + Create post
                </Action>
              ) : null}
            </>
          )}
        </Empty>
      ) : null}
      <Rows>
        {rows.map((r) => {
          const sealed = sealedTitle(r);
          return (
            <RowItem key={r.id} data-thread={r.id} data-pinned={r.pinned === true ? "true" : undefined}>
              <VoteControls entry={r} onSend={onSend} onPreview={onPreview} />
              <Main>
                <span>
                  <Title type="button" onClick={() => onOpenThread(r)}>
                    {r.pinned === true ? "📌 " : null}
                    {sealed ?? r.title}
                  </Title>
                  {r.flair !== undefined ? <FlairChip>{r.flair}</FlairChip> : null}
                  {r.locked === true ? <FlairChip>Locked</FlairChip> : null}
                </span>
                <Meta>
                  {board === null ? (
                    <>
                      <BoardLink type="button" onClick={() => onOpenBoard(r.subject)}>
                        {boardName(r.subject)}
                      </BoardLink>
                      {" · "}
                    </>
                  ) : null}
                  {byline(r, onSend, onPreview)}
                </Meta>
                {r.snippet !== undefined && sealed === null ? <Snippet>&ldquo;{r.snippet}&rdquo;</Snippet> : null}
              </Main>
            </RowItem>
          );
        })}
      </Rows>
    </section>
  );
}

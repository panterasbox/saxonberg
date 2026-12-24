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
import { Icon } from "../ui/icons/Icon";
import { sortFeed, sortRecords } from "./sort";
import { ageOf, boardName, POST_SORTS, quoteWord, type PostSort } from "./postView";

type Send = (command: string) => void;
type Preview = (command: string | null) => void;

/**
 * ⭐ The page's column (forums W12): a Reddit-width reading column,
 * centered in whatever width the stage gives it — the page stays full
 * width, the words do not run to the far edge of a wide screen.
 */
export const Column = styled.div`
  max-width: 50rem;
  margin: 0 auto;
  padding: ${tokens.space.lg} ${tokens.space.xl} ${tokens.space.xxl};
  @media (max-width: 47.5rem) {
    padding: ${tokens.space.sm};
  }
`;

export const Head = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${tokens.space.md};
  padding: 0 0 ${tokens.space.lg};
`;

export const Where = styled.span`
  font-size: 20px;
  font-weight: 600;
  color: ${tokens.color.fg};
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
`;

export const Action = styled.button`
  font: inherit;
  font-size: ${tokens.font.body};
  font-weight: 500;
  min-height: 32px;
  padding: 0 ${tokens.space.lg};
  border: 1px solid ${tokens.color.borderEmphasis};
  border-radius: ${tokens.radius.sm};
  background: ${tokens.color.actionBg};
  color: ${tokens.color.fg};
  cursor: pointer;
  &:hover {
    background: ${tokens.color.actionBgHover};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
    outline-offset: 1px;
  }
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

/** The one committing action on a feed: Create post. */
export const PrimaryAction = styled(Action)`
  background: ${tokens.color.primary};
  border-color: ${tokens.color.primary};
  color: ${tokens.color.onField};
  &:hover {
    background: ${tokens.color.primaryHover};
  }
`;

const Rows = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.md};
`;

/**
 * A post is a CARD (W12, the owner: *"too hard to tell where one post ends
 * and another begins"*): its own ground and edge, the vote rail down its
 * left side, and space between it and the next.
 */
export const Card = styled.div`
  display: flex;
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.md};
  overflow: hidden;
`;

const RowItem = styled.li`
  display: flex;
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.md};
  overflow: hidden;
  &:hover {
    border-color: ${tokens.color.borderEmphasis};
  }
  &[data-pinned="true"] {
    border-left: 3px solid ${tokens.color.accent};
  }
`;

const Votes = styled.div<{ $row: boolean }>`
  flex: none;
  display: flex;
  flex-direction: ${(p) => (p.$row ? "row" : "column")};
  align-items: center;
  gap: ${(p) => (p.$row ? "2px" : "0")};
  ${(p) =>
    p.$row
      ? ""
      : `width: 3rem; padding: ${tokens.space.sm} 0; background: ${tokens.color.surfaceMuted};`}
`;

const VoteButton = styled.button<{ $dir: "up" | "down" }>`
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  background: none;
  border: none;
  border-radius: ${tokens.radius.sm};
  color: ${tokens.color.fgDim};
  cursor: pointer;
  padding: 0;
  &:hover {
    background: ${tokens.color.actionBgHover};
    color: ${(p) => (p.$dir === "up" ? tokens.color.fgEmphasis : tokens.palette.sky)};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
  }
`;

const Score = styled.span`
  font-size: ${tokens.font.body};
  font-weight: 700;
  color: ${tokens.color.fg};
  min-width: 1.5em;
  text-align: center;
`;

const Main = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.xs};
  padding: ${tokens.space.md} ${tokens.space.lg} ${tokens.space.sm};
`;

const Title = styled.button`
  appearance: none;
  background: none;
  border: none;
  padding: 0;
  text-align: left;
  font: inherit;
  font-size: 17px;
  line-height: 1.3;
  font-weight: 600;
  color: ${tokens.color.fg};
  cursor: pointer;
  &:hover {
    color: ${tokens.color.fgEmphasis};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
  }
`;

export const FlairChip = styled.span`
  display: inline-block;
  vertical-align: 2px;
  font-size: ${tokens.font.micro};
  font-weight: 500;
  margin-left: ${tokens.space.sm};
  padding: 1px ${tokens.space.sm};
  border-radius: 999px;
  background: ${tokens.color.surfaceAlt};
  border: 1px solid ${tokens.color.border};
  color: ${tokens.color.fgDim};
`;

export const Meta = styled.span`
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgDim};
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  white-space: pre-wrap;
`;

const Fresh = styled.span`
  color: ${tokens.color.accent};
  font-weight: 600;
`;

const Snippet = styled.span`
  font-size: 14px;
  line-height: 1.45;
  color: ${tokens.color.fgDim};
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const RowFoot = styled.div`
  display: flex;
  align-items: center;
  gap: ${tokens.space.sm};
  margin: 2px 0 0 -${tokens.space.md};
`;

/** A thread's state beside its title — locked — told apart from a flair by its mark. */
const StateChip = styled(FlairChip)`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: transparent;
  border-color: ${tokens.color.warning};
  color: ${tokens.color.warning};
`;

/** A small labeled button on a post's foot — comments, reply, quote… */
export const FootButton = styled.button`
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 0 ${tokens.space.md};
  font: inherit;
  font-size: ${tokens.font.small};
  font-weight: 600;
  color: ${tokens.color.fgDim};
  background: none;
  border: none;
  border-radius: ${tokens.radius.sm};
  cursor: pointer;
  &:hover {
    background: ${tokens.color.actionBgHover};
    color: ${tokens.color.fg};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
  }
`;

const Empty = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: ${tokens.space.md};
  padding: ${tokens.space.xl};
  font-size: 15px;
  color: ${tokens.color.fgDim};
  border: 1px dashed ${tokens.color.border};
  border-radius: ${tokens.radius.md};
`;

const BoardLink = styled.button`
  appearance: none;
  background: none;
  border: none;
  padding: 0;
  font: inherit;
  font-weight: 700;
  color: ${tokens.color.fg};
  cursor: pointer;
  &:hover {
    text-decoration: underline;
  }
`;

const Dot = (): React.ReactElement => <span aria-hidden="true">{" · "}</span>;

/** The feed's sort, styled as the page's own control rather than the browser's. */
export const SortSelect = styled.select`
  font: inherit;
  font-size: ${tokens.font.body};
  min-height: 32px;
  padding: 0 ${tokens.space.md};
  color: ${tokens.color.fg};
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.borderEmphasis};
  border-radius: ${tokens.radius.sm};
  cursor: pointer;
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
  }
`;

/** ▲ score ▼ — each a `forum vote` (repeating a direction takes it back); a column on a card, a row on a comment. */
export function VoteControls({
  entry,
  onSend,
  onPreview,
  row = false,
}: {
  entry: ForumEntryRecord;
  onSend: Send;
  onPreview: Preview;
  row?: boolean;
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
          $dir={direction}
          aria-label={direction === "up" ? "upvote" : "downvote"}
          data-vote={direction}
          onClick={() => onSend(cmd)}
          onMouseEnter={() => onPreview(cmd)}
          onMouseLeave={() => onPreview(null)}
        >
          <Icon name={direction === "up" ? "post.up" : "post.down"} label={direction === "up" ? "Upvote" : "Downvote"} size={20} decorative />
        </VoteButton>
      </Tip>
    );
  };
  return (
    <Votes $row={row} data-votes={row ? "row" : "rail"}>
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

/** The byline: board · Remy Calder · 3h — who and when, before the title (Reddit's order). */
function byline(r: ForumEntryRecord, board: string | null, onOpenBoard: (path: string) => void, onSend: Send, onPreview: Preview): React.ReactNode {
  return (
    <>
      {board === null ? (
        <>
          <BoardLink type="button" onClick={() => onOpenBoard(r.subject)}>
            {boardName(r.subject)}
          </BoardLink>
          <Dot />
        </>
      ) : null}
      <span>
        by <Author r={r} onSend={onSend} onPreview={onPreview} />
      </span>
      <Dot />
      <span>{ageOf(r.createdAt)}</span>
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
  /**
   * The reader's subjects have not arrived yet (W12): every reader reads
   * some board, so an empty list is one still loading — say nothing rather
   * than *You follow no boards yet.* while the boards you follow load.
   */
  loading?: boolean;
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
  loading = false,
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
    <Column as="section" data-testid="post-feed" data-sort={sort}>
      <Head>
        <Where>{heading}</Where>
        <Tip tip={controlDoc("Sort", undefined, "Hot: busy and recent first. New: newest first. Top: highest score first.")}>
          <SortSelect aria-label="sort" data-testid="feed-sort" value={sort} onChange={(e) => onSort(e.target.value as PostSort)}>
            {POST_SORTS.map((o) => (
              <option key={o.sort} value={o.sort}>
                {o.label}
              </option>
            ))}
          </SortSelect>
        </Tip>
        {follow !== null ? (
          <FollowButton follow={follow} onSend={onSend} onPreview={onPreview} />
        ) : null}
        {onCreate !== null ? (
          <Tip tip={controlDoc("Create post", board !== null ? `forum post ${quoteWord(board)}` : undefined, "Write a new post on this board.")}>
            <PrimaryAction type="button" data-testid="create-post" onClick={onCreate}>
              + Create post
            </PrimaryAction>
          </Tip>
        ) : null}
      </Head>
      {rows.length === 0 && !loading ? (
        <Empty data-testid="feed-empty">
          {noBoards && home ? (
            <>You follow no boards yet.</>
          ) : noBoards ? (
            <>No boards yet — start one with subject make /forum/&lt;name&gt;.</>
          ) : (
            <>
              No posts yet.
              {onCreate !== null ? (
                <PrimaryAction type="button" data-testid="create-post-empty" onClick={onCreate}>
                  + Create post
                </PrimaryAction>
              ) : null}
            </>
          )}
        </Empty>
      ) : null}
      <Rows>
        {rows.map((r) => {
          const sealed = sealedTitle(r);
          const comments = r.commentCount ?? 0;
          return (
            <RowItem key={r.id} data-thread={r.id} data-pinned={r.pinned === true ? "true" : undefined}>
              <VoteControls entry={r} onSend={onSend} onPreview={onPreview} />
              <Main>
                <Meta>{byline(r, board, onOpenBoard, onSend, onPreview)}</Meta>
                <span>
                  <Title type="button" onClick={() => onOpenThread(r)}>
                    {r.pinned === true ? "📌 " : null}
                    {sealed ?? r.title}
                  </Title>
                  {r.flair !== undefined ? <FlairChip>{r.flair}</FlairChip> : null}
                  {r.locked === true ? (
                    <StateChip>
                      <Icon name="post.lock" label="Locked" size={12} decorative />
                      Locked
                    </StateChip>
                  ) : null}
                </span>
                {r.snippet !== undefined && sealed === null ? <Snippet>{r.snippet}</Snippet> : null}
                <RowFoot>
                  <FootButton type="button" data-testid="open-comments" onClick={() => onOpenThread(r)}>
                    <Icon name="post.comments" label="Comments" size={16} decorative />
                    {comments} {comments === 1 ? "comment" : "comments"}
                  </FootButton>
                  {(r.newCount ?? 0) > 0 ? <Fresh data-testid="new-count">● {r.newCount} new</Fresh> : null}
                </RowFoot>
              </Main>
            </RowItem>
          );
        })}
      </Rows>
    </Column>
  );
}

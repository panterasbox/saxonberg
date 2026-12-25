/**
 * PostPage — Post mode's page (forums W7, D24): the feed of the place the
 * board list picked, or the open thread, or **Create post** over them.
 *
 * ⭐ An ordered (argument) board keeps `ForumView`'s argument lens,
 * mounted here as it is everywhere else (non-goal: no redesign) — it is
 * not a Reddit feed and never stands in Home or `/forum`.
 */

import React from "react";
import type { ForumEntryRecord, ForumSubjectRecord } from "@saxonberg/types";
import { useStore } from "../../store";
import { openForumBoard } from "../../store/forumActions";
import { ForumView } from "../ForumView";
import { BoardList } from "./BoardList";
import { CreatePost } from "./CreatePost";
import { Feed } from "./Feed";
import { Thread } from "./Thread";
import { Browse } from "../social/Browse";
import {
  COMMONS,
  feedPaths,
  followedBoards,
  hasBoard,
  hasOpenBoard,
  threadRootOf,
  useBoardFeeds,
  useThreadRecords,
  type PostPlace,
} from "./postView";

type Send = (command: string) => void;
type Preview = (command: string | null) => void;

/** What a place is called at the top of its feed (the requirements' **Home** and `/forum`). */
export function placeName(place: PostPlace, browsing = false): string {
  if (browsing) return "Browse";
  return place.kind === "home" ? "Home" : place.kind === "all" ? COMMONS : place.path;
}

/** The board list, driving the page's place. */
export function PostBoardList({
  subjects,
  onPicked,
}: {
  subjects: readonly ForumSubjectRecord[];
  onPicked?: () => void;
}): React.ReactElement {
  const place = useStore((s) => s.postView.place);
  const browsing = useStore((s) => s.postView.browsing === true);
  const setView = useStore((s) => s.setPostView);
  return (
    <BoardList
      subjects={subjects}
      place={place}
      browsing={browsing}
      onPlace={(p) => {
        setView({ place: p, thread: null, creating: false, browsing: false });
        onPicked?.();
      }}
      onBrowse={() => {
        setView({ browsing: true, thread: null, creating: false });
        onPicked?.();
      }}
    />
  );
}

export function PostPage({
  subjects,
  onSend,
  onPreview,
}: {
  subjects: readonly ForumSubjectRecord[];
  onSend: Send;
  onPreview: Preview;
}): React.ReactElement {
  const view = useStore((s) => s.postView);
  const setView = useStore((s) => s.setPostView);
  const { place, thread, sort, creating } = view;
  const browsing = view.browsing === true;
  const subjectAt = (path: string): ForumSubjectRecord | null => subjects.find((s) => s.path === path) ?? null;
  const board = place.kind === "board" ? subjectAt(place.path) : null;
  const ordered = board !== null && !hasOpenBoard(board) && board.surfaces.includes("ordered-forum");

  // The argument lens reads the forum navigation the old forum view does.
  React.useEffect(() => {
    if (ordered && board !== null) openForumBoard(board.path, "ordered");
  }, [ordered, board]);

  const paths = React.useMemo(() => (ordered ? [] : feedPaths(place, subjects)), [ordered, place, subjects]);
  const roots = useBoardFeeds(thread === null && !browsing ? paths : []);
  const threadRecords = useThreadRecords(thread);
  const openBoard = (path: string): void =>
    setView({ place: { kind: "board", path }, thread: null, creating: false, browsing: false });
  const held = React.useMemo(() => subjects.filter((s) => s.held === true && hasBoard(s)), [subjects]);

  let body: React.ReactElement;
  if (browsing) {
    body = <Browse kind="board" subjects={subjects} onOpen={openBoard} onSend={onSend} onPreview={onPreview} />;
  } else if (thread !== null) {
    // Opened by a post's reference, `thread` is that post: show its thread from the root.
    const rootId = threadRootOf(threadRecords, thread);
    const root = threadRecords?.find((r) => r.id === rootId) ?? null;
    body = (
      <Thread
        records={threadRecords ?? []}
        rootId={rootId}
        sort={sort}
        board={root !== null ? subjectAt(root.subject) : board}
        held={held}
        onOpenBoard={openBoard}
        onSend={onSend}
        onPreview={onPreview}
      />
    );
  } else if (ordered) {
    body = <ForumView onSendCommand={onSend} onCommandPreview={onPreview} organizer="ordered" />;
  } else {
    body = (
      <Feed
        heading={placeName(place)}
        records={roots}
        sort={sort}
        onSort={(s) => setView({ sort: s })}
        board={board !== null ? board.path : null}
        onCreate={board !== null && hasOpenBoard(board) ? () => setView({ creating: true }) : null}
        follow={board !== null ? { path: board.path, followed: board.followed === true } : null}
        noBoards={place.kind === "home" ? followedBoards(subjects).length === 0 : paths.length === 0}
        loading={subjects.length === 0}
        home={place.kind === "home"}
        onOpenThread={(r: ForumEntryRecord) => setView({ thread: r.id })}
        onOpenBoard={openBoard}
        onSend={onSend}
        onPreview={onPreview}
      />
    );
  }
  return (
    <div data-testid="post-page" data-place={browsing ? "browse" : place.kind === "board" ? place.path : place.kind}>
      {body}
      {creating && !browsing && board !== null && hasOpenBoard(board) ? (
        <CreatePost board={board.path} flairs={board.flairs ?? []} onClose={() => setView({ creating: false })} />
      ) : null}
    </div>
  );
}

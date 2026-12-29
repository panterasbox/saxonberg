/**
 * Browse — discovery, apart from the lists (forums W11). The owner: *"the
 * forum list on the left is going to need to be a lot smarter as more
 * forums are created. You only wanna show your active subs and then have
 * search and browse separate for discovery."*
 *
 * The lists show what you follow; this page, in the stage, shows every
 * board (Post) or channel (Chat) you may read, grouped by where it is —
 * the `/forum` commons, **Compact**, **Laws** (the statutes, which no list shows),
 * **Saxonberg Post** (channels), **Your boards**, **Shared with you** —
 * each with its **Follow** / **Unfollow**, and a **Search** box that
 * filters them by name.
 *
 * ⭐⭐ No new read (P36): it filters the `subjects` scope the client already
 * holds — every subject the reader may read, kept live by the server. A
 * keystroke costs the client a filter over that list and the server
 * nothing.
 */

import React from "react";
import styled from "styled-components";
import { ReadOnly } from "../chat/ChannelList";
import type { ForumSubjectRecord } from "@saxonberg/types";
import { tokens } from "../ui";
import { Tip } from "../tooltip/Tip";
import { controlDoc } from "../doc/docs";
import { isLawSubject } from "../govern/floorWords";

type Send = (command: string) => void;
type Preview = (command: string | null) => void;

/** Browse reads at the page's reading column (W12), so a name and its Follow sit close. */
const Page = styled.section`
  display: flex;
  flex-direction: column;
  max-width: 50rem;
  margin: 0 auto;
  padding: ${tokens.space.lg} ${tokens.space.xl} ${tokens.space.xxl};
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  gap: ${tokens.space.md};
  padding: 0 0 ${tokens.space.md};
`;

const Title = styled.span`
  font-size: 20px;
  font-weight: 600;
  color: ${tokens.color.fg};
`;

const SearchBox = styled.input`
  flex: 1;
  min-width: 0;
  min-height: 36px;
  font: inherit;
  font-size: 15px;
  padding: 0 ${tokens.space.md};
  border: 1px solid ${tokens.color.borderEmphasis};
  border-radius: ${tokens.radius.sm};
  background: ${tokens.color.surface};
  color: ${tokens.color.fg};
  &:focus {
    outline: none;
    border-color: ${tokens.color.accent};
  }
`;

const Group = styled.div`
  font-family: ${tokens.font.engraved};
  font-size: ${tokens.font.label};
  letter-spacing: 0.19em;
  text-transform: uppercase;
  color: ${tokens.color.sectionLabel};
  padding: ${tokens.space.xl} 0 ${tokens.space.sm};
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  gap: ${tokens.space.md};
  min-height: 48px;
  padding: ${tokens.space.xs} ${tokens.space.md};
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.border};
  & + & {
    margin-top: -1px;
  }
`;

const Name = styled.button`
  appearance: none;
  background: none;
  border: none;
  padding: 0;
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  text-align: left;
  color: ${tokens.color.fg};
  cursor: pointer;
  &:hover {
    color: ${tokens.color.fgEmphasis};
    text-decoration: underline;
  }
`;

const Path = styled.span`
  flex: 1;
  min-width: 0;
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgMuted};
  overflow-wrap: anywhere;
`;

const FollowButton = styled.button`
  font: inherit;
  font-size: ${tokens.font.small};
  font-weight: 600;
  min-height: 30px;
  min-width: 5.5rem;
  padding: 0 ${tokens.space.md};
  border: 1px solid ${tokens.color.borderEmphasis};
  border-radius: 999px;
  background: ${tokens.color.actionBg};
  color: ${tokens.color.fg};
  cursor: pointer;
  &:hover {
    background: ${tokens.color.actionBgHover};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
  }
`;

const Empty = styled.div`
  padding: ${tokens.space.md};
  color: ${tokens.color.fgMuted};
`;

/** What Browse lists: Post's boards, or Chat's channels. */
export type BrowseKind = "board" | "channel";

/** Is `path` at or under `root`? */
function under(path: string, root: string): boolean {
  return path === root || path.startsWith(`${root}/`);
}

/** A subject's name as a row says it — the last word of its path. */
function nameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1) || path;
}

/** Does Browse list `s` for `kind` — a board, or a channel (its chat lit)? */
function listed(s: ForumSubjectRecord, kind: BrowseKind): boolean {
  return kind === "board"
    ? s.surfaces.includes("open-forum") || s.surfaces.includes("ordered-forum")
    : s.surfaces.includes("open-chat");
}

/**
 * Whether the reader follows `s` here — Post's Home is what you CHOSE
 * (`followed === true`); a channel is heard until you leave it (not
 * `false`), as the lists say.
 */
export function followsHere(s: ForumSubjectRecord, kind: BrowseKind): boolean {
  return kind === "board" ? s.followed === true : s.followed !== false;
}

/** The command a row's Follow / Unfollow sends. */
export function followCommand(s: ForumSubjectRecord, kind: BrowseKind): string {
  const on = followsHere(s, kind);
  const path = /\s/.test(s.path) ? `"${s.path}"` : s.path;
  if (kind === "board") return `forum ${on ? "unfollow" : "follow"} ${path}`;
  return `chat ${on ? "leave" : "join"} ${path}`;
}

/** One Browse group: its heading and rows. */
export interface BrowseGroup {
  label: string;
  rows: ForumSubjectRecord[];
}

/**
 * ⭐ The groups, by where each subject is (requirements § Names): the
 * `/forum` commons, the Compact's, its Laws, the Saxonberg Post's (Chat
 * only), the reader's own elsewhere, and the rest **Shared with you**.
 * `query` keeps the rows whose name or path holds it (case ignored).
 */
export function browseGroups(subjects: readonly ForumSubjectRecord[], kind: BrowseKind, query: string): BrowseGroup[] {
  const q = query.trim().toLowerCase();
  const rows = subjects
    .filter((s) => listed(s, kind))
    .filter((s) => q === "" || s.path.toLowerCase().includes(q) || s.title.toLowerCase().includes(q))
    .sort((a, b) => a.path.localeCompare(b.path));
  const groups: BrowseGroup[] = [
    { label: "/forum", rows: [] },
    { label: "Compact", rows: [] },
    { label: "Laws", rows: [] },
    ...(kind === "channel" ? [{ label: "Saxonberg Post", rows: [] }] : []),
    { label: "Your boards", rows: [] },
    { label: "Shared with you", rows: [] },
  ];
  const at = (label: string): ForumSubjectRecord[] => groups.find((g) => g.label === label)!.rows;
  for (const s of rows) {
    if (isLawSubject(s)) at("Laws").push(s);
    else if (under(s.path, "/compact")) at("Compact").push(s);
    else if (kind === "channel" && under(s.path, "/world/saxonberg/post")) at("Saxonberg Post").push(s);
    else if (s.held === true) at("Your boards").push(s);
    else if (under(s.path, "/forum")) at("/forum").push(s);
    else at("Shared with you").push(s);
  }
  return groups.filter((g) => g.rows.length > 0);
}

export interface BrowseProps {
  kind: BrowseKind;
  subjects: readonly ForumSubjectRecord[];
  /** A row's name was picked: open that board or channel. */
  onOpen: (path: string) => void;
  onSend: Send;
  onPreview: Preview;
}

export function Browse({ kind, subjects, onOpen, onSend, onPreview }: BrowseProps): React.ReactElement {
  const [query, setQuery] = React.useState("");
  const groups = React.useMemo(() => browseGroups(subjects, kind, query), [subjects, kind, query]);
  return (
    <Page data-testid="browse" data-kind={kind}>
      <Head>
        <Title>Browse</Title>
        <SearchBox
          type="search"
          aria-label="Search"
          placeholder="Search"
          data-testid="browse-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </Head>
      {groups.length === 0 ? <Empty data-testid="browse-empty">Nothing by that name.</Empty> : null}
      {groups.map((g) => (
        <React.Fragment key={g.label}>
          <Group>{g.label}</Group>
          {g.rows.map((s) => {
            const on = followsHere(s, kind);
            const cmd = followCommand(s, kind);
            const word = on ? "Unfollow" : "Follow";
            return (
              <Row key={s.path} data-browse={s.path}>
                <Name type="button" onClick={() => onOpen(s.path)}>
                  {nameOf(s.path)}
                </Name>
                <Path>{s.path}</Path>
                {kind === "channel" && s.readOnly === true ? <ReadOnly data-testid="read-only">read-only</ReadOnly> : null}
                <Tip
                  tip={controlDoc(
                    word,
                    cmd,
                    on
                      ? `Take this ${kind} off your list.`
                      : `Put this ${kind} on your list${kind === "board" ? " and your Home" : ""}.`,
                  )}
                >
                  <FollowButton
                    type="button"
                    data-testid="browse-follow"
                    data-followed={on ? "true" : "false"}
                    onClick={() => onSend(cmd)}
                    onMouseEnter={() => onPreview(cmd)}
                    onMouseLeave={() => onPreview(null)}
                  >
                    {word}
                  </FollowButton>
                </Tip>
              </Row>
            );
          })}
        </React.Fragment>
      ))}
    </Page>
  );
}

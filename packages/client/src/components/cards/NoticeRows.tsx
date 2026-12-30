/**
 * NoticeRows — a list of what reached somebody, the new above the old (the
 * inbox build): the one list the inbox and a screen both show. A row is its
 * words, how long ago, and a dot while it is unread; clicking it marks it read
 * and opens what it is about.
 */

import React from "react";
import styled from "styled-components";
import type { NoticeRow } from "@saxonberg/types";
import { tokens } from "../ui";
import { MmlRenderer } from "../MmlRenderer";
import { previewOf, useNoticeOpener } from "./noticeOpener";

const Section = styled.section`
  margin-top: ${tokens.space.lg};
  &:first-child {
    margin-top: 0;
  }
`;

const Heading = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${tokens.space.md};
  min-height: 1.75rem;
`;

const Name = styled.h4`
  margin: 0;
  font-size: ${tokens.font.micro};
  font-weight: 600;
  color: ${tokens.color.sectionLabel};
`;

/** A small button beside words: *Read all*, *Open*, *Get apps*. */
export const SideButton = styled.button`
  flex: none;
  font: inherit;
  font-size: ${tokens.font.micro};
  font-weight: 600;
  min-height: 1.75rem;
  padding: 0 ${tokens.space.md};
  border: 1px solid ${tokens.color.border};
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
  @media (pointer: coarse) {
    min-height: 44px;
  }
`;

const Rows = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
`;

const Row = styled.button<{ $unread: boolean }>`
  display: grid;
  grid-template-columns: 0.5rem 1fr auto;
  column-gap: ${tokens.space.md};
  align-items: baseline;
  width: 100%;
  font: inherit;
  font-size: ${tokens.font.body};
  line-height: 1.4;
  text-align: left;
  padding: ${tokens.space.md} ${tokens.space.sm};
  border: none;
  border-top: 1px solid ${tokens.color.borderMuted};
  background: transparent;
  color: ${(p) => (p.$unread ? tokens.color.fg : tokens.color.fgDim)};
  cursor: pointer;
  &:hover {
    background: ${tokens.color.surfaceAlt};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
    outline-offset: -2px;
  }
  @media (pointer: coarse) {
    min-height: 44px;
  }
`;

/** Beside the first line, whatever the words come to. */
const Dot = styled.span<{ $unread: boolean; $alert: boolean }>`
  align-self: start;
  margin-top: 0.3125rem;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: ${(p) => (p.$alert ? tokens.color.danger : p.$unread ? tokens.color.fgEmphasis : "transparent")};
`;

/** Three lines at most: the whole of it is one click away, in the terminal. */
const Words = styled.span`
  min-width: 0;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const App = styled.span`
  font-weight: 650;
  margin-right: ${tokens.space.sm};
`;

const Excerpt = styled.span`
  display: block;
  color: ${tokens.color.fgMuted};
`;

const Age = styled.time`
  font-size: ${tokens.font.micro};
  color: ${tokens.color.fgMuted};
  white-space: nowrap;
`;

/** The rows a section shows before it offers the rest. */
const SHOWN = 20;

/** A command inside a sentence: its own face, and never broken across lines. */
const Typed = styled.code`
  font-family: ${tokens.font.mono};
  font-size: 0.92em;
  white-space: nowrap;
`;

/**
 * A line of the game's as a card shows it: a command the terminal sets between
 * backticks (`house applications`) is set in the command's own face here.
 */
export function NoticeText({ text }: { text: string }): React.ReactElement {
  return (
    <>
      {text.split(/(<spoiler[\s\S]*?<\/spoiler>)|`([^`<]+)`/).map((part, i) =>
        // The split hands back three by turns: the words between, a spoiler (whole, or it would come open), a command.
        part === undefined || part === "" ? null : i % 3 === 2 ? (
          <Typed key={i}>{part}</Typed>
        ) : (
          <MmlRenderer key={i} text={part} onCommandClick={() => undefined} onCommandPreview={() => undefined} />
        ),
      )}
    </>
  );
}

/** How long ago, in the list's own short words: `0m`, `2m`, `1h`, `3d`. */
export function ageOf(at: number, now: number): string {
  const m = Math.floor(Math.max(0, now - at) / 60_000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

/** The time, moving on once a minute: an age is only true for so long. */
function useNow(): number {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

interface Sends {
  onSendCommand: (command: string) => void;
  onCommandPreview?: (command: string | null) => void;
}

/** What a control that sends `command` listens for, so the status bar names it. */
export function previews(command: string, onCommandPreview?: (command: string | null) => void): Record<string, () => void> {
  return {
    onMouseEnter: () => onCommandPreview?.(command),
    onMouseLeave: () => onCommandPreview?.(null),
    onFocus: () => onCommandPreview?.(command),
    onBlur: () => onCommandPreview?.(null),
  };
}

function RowList({ rows, now, onSendCommand, onCommandPreview }: Sends & { rows: readonly NoticeRow[]; now: number }): React.ReactElement {
  const opener = useNoticeOpener(onSendCommand);
  const [all, setAll] = React.useState(false);
  const shown = all ? rows : rows.slice(0, SHOWN);
  return (
    <>
      <Rows>
        {shown.map((row) => {
          // Read already, and it only opens.
          const reads = row.unread || row.opens === undefined ? row.reads : undefined;
          return (
            <li key={`${row.reads}|${row.at}`}>
              <Row
                type="button"
                $unread={row.unread}
                data-testid="notice-row"
                data-unread={row.unread ? "true" : "false"}
                onClick={() => opener.open(row.opens, reads)}
                {...previews(previewOf(opener.commands(row.opens, reads)), onCommandPreview)}
              >
                <Dot $unread={row.unread} $alert={row.alert === true} role={row.unread ? "img" : undefined} aria-label={row.unread ? "unread" : undefined} />
                <Words>
                  {row.app !== undefined ? <App>{row.app}</App> : null}
                  <NoticeText text={row.text} />
                  {row.excerpt !== undefined ? <Excerpt>“{row.excerpt}”</Excerpt> : null}
                </Words>
                <Age dateTime={new Date(row.at).toISOString()}>{ageOf(row.at, now)}</Age>
              </Row>
            </li>
          );
        })}
      </Rows>
      {shown.length < rows.length ? (
        // It shows more of what is here and asks the game nothing, so it names no command.
        <SideButton type="button" data-testid="notice-more" onClick={() => setAll(true)}>
          {rows.length - shown.length} more
        </SideButton>
      ) : null}
    </>
  );
}

export function NoticeRows({
  entries,
  readsAll,
  empty,
  onSendCommand,
  onCommandPreview,
}: Sends & {
  entries: readonly NoticeRow[];
  /** The command *Read all* runs. */
  readsAll: string;
  /** What is said when there is nothing. */
  empty: string;
}): React.ReactElement {
  const now = useNow();
  const fresh = entries.filter((e) => e.unread);
  const old = entries.filter((e) => !e.unread);
  const sends = { onSendCommand, ...(onCommandPreview ? { onCommandPreview } : {}) };
  if (entries.length === 0) return <Empty data-testid="notices-empty">{empty}</Empty>;
  return (
    <>
      {fresh.length > 0 ? (
        <Section data-testid="notices-new">
          <Heading>
            <Name>New</Name>
            <SideButton type="button" data-testid="read-all" onClick={() => onSendCommand(readsAll)} {...previews(readsAll, onCommandPreview)}>
              Read all
            </SideButton>
          </Heading>
          <RowList rows={fresh} now={now} {...sends} />
        </Section>
      ) : null}
      {old.length > 0 ? (
        <Section data-testid="notices-earlier">
          <Heading>
            <Name>Earlier</Name>
          </Heading>
          <RowList rows={old} now={now} {...sends} />
        </Section>
      ) : null}
    </>
  );
}

export const Empty = styled.p`
  margin: 0;
  padding: ${tokens.space.lg} ${tokens.space.sm};
  font-size: ${tokens.font.body};
  line-height: 1.5;
  color: ${tokens.color.fgMuted};
`;

export { Heading as NoticeHeading, Name as NoticeHeadingName, Section as NoticeSection };

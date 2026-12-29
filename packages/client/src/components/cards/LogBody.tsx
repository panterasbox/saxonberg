/**
 * LogBody — your log of this session, as a card (the inbox build): what `log`
 * printed, oldest first, with the levels to filter it by. The level you pick is
 * the lowest shown, as `notify level log` reads one; it changes this card alone.
 */

import React from "react";
import styled from "styled-components";
import type { LogCardLine, LogLevel } from "@saxonberg/types";
import { tokens } from "../ui";
import { MmlRenderer } from "../MmlRenderer";
import { Empty } from "./NoticeRows";

/** The levels, quietest first. */
const LEVELS: readonly LogLevel[] = ["trace", "debug", "info", "warn", "error", "fatal"];

const Levels = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${tokens.space.xs};
  margin-bottom: ${tokens.space.md};
`;

const Level = styled.button<{ $on: boolean; $in: boolean }>`
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.micro};
  min-height: 1.75rem;
  padding: 0 ${tokens.space.md};
  border: 1px solid ${(p) => (p.$on ? tokens.color.fgEmphasis : tokens.color.borderMuted)};
  border-radius: ${tokens.radius.sm};
  background: ${(p) => (p.$in ? tokens.color.surfaceAlt : "transparent")};
  color: ${(p) => (p.$in ? tokens.color.fg : tokens.color.fgMuted)};
  cursor: pointer;
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
  }
  @media (pointer: coarse) {
    min-height: 44px;
  }
`;

const Lines = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
  line-height: 1.45;
`;

const Line = styled.li`
  display: grid;
  grid-template-columns: max-content 3.25rem 1fr;
  column-gap: ${tokens.space.md};
  padding: ${tokens.space.xs} 0;
  border-top: 1px solid ${tokens.color.borderMuted};
`;

const Time = styled.time`
  color: ${tokens.color.fgMuted};
`;

/** How bad it is, by color as well as by its word. */
const Word = styled.span<{ $level: LogLevel }>`
  color: ${(p) =>
    p.$level === "error" || p.$level === "fatal"
      ? tokens.color.danger
      : p.$level === "warn"
        ? tokens.color.warning
        : tokens.color.fgMuted};
`;

const Said = styled.span`
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

function clock(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function LogBody({ lines }: { lines: readonly LogCardLine[] }): React.ReactElement {
  const [from, setFrom] = React.useState<LogLevel>("trace");
  const lowest = LEVELS.indexOf(from);
  const shown = lines.filter((l) => LEVELS.indexOf(l.level) >= lowest);
  if (lines.length === 0) {
    return <Empty data-testid="log-empty">Your log is empty. It keeps what the game told you about its own workings since you signed in.</Empty>;
  }
  return (
    <div data-testid="log-body">
      <Levels role="group">
        {LEVELS.map((l, i) => (
          <Level
            key={l}
            type="button"
            $on={l === from}
            $in={i >= lowest}
            aria-pressed={l === from}
            data-testid={`log-level-${l}`}
            onClick={() => setFrom(l)}
          >
            {l}
          </Level>
        ))}
      </Levels>
      <Lines>
        {shown.map((l, i) => (
          <Line key={`${l.at}|${i}`} data-testid="log-line" data-level={l.level}>
            <Time dateTime={new Date(l.at).toISOString()}>{clock(l.at)}</Time>
            <Word $level={l.level}>{l.level}</Word>
            <Said>
              {l.category !== undefined ? `${l.category}: ` : ""}
              <MmlRenderer text={l.text} onCommandClick={() => undefined} onCommandPreview={() => undefined} />
            </Said>
          </Line>
        ))}
      </Lines>
    </div>
  );
}

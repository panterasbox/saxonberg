/**
 * GovernParts — the Govern screen's shared pieces (floor S19): a section
 * under its head, a line, the house's bar, and the two kinds of button.
 *
 * ⭐ **A button is the sheet's command.** `Act` sends exactly the command
 * its hover previews in the status bar (`bill support 12`); `ArgAct` is
 * the same with one argument the command takes in quotes (a veto's or a
 * hold's reason, a statement) — a field and the word, the forum composer's
 * pattern (`ForumView`'s ComposeBox: a field, then the button that sends
 * the real command string, previewed on hover). Its label is the
 * subcommand's word, and the field is named by the sheet's argument.
 */

import React from "react";
import styled from "styled-components";
import { tokens } from "../ui";

export type Send = (command: string) => void;
export type Preview = (command: string | null) => void;

export const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.md};
  padding: ${tokens.space.md} ${tokens.space.lg};
  min-width: 0;
`;

export const PageTitle = styled.h2`
  margin: 0;
  font-family: ${tokens.font.engraved};
  font-size: ${tokens.font.title};
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${tokens.color.fgEmphasis};
`;

const SectionBox = styled.section`
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.sm};
  background: ${tokens.color.surface};
`;

const SectionHead = styled.div`
  font-family: ${tokens.font.engraved};
  font-size: ${tokens.font.label};
  letter-spacing: 0.19em;
  text-transform: uppercase;
  color: ${tokens.color.sectionLabel};
  padding: ${tokens.space.xs} ${tokens.space.md};
  border-bottom: 1px solid ${tokens.color.borderMuted};
`;

const SectionBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.sm};
  padding: ${tokens.space.sm} ${tokens.space.md};
`;

/** A titled box — the sketch's *On the floor*, *Seeking a second*. */
export function Section({
  head,
  testId,
  children,
}: {
  head: string;
  testId?: string;
  children?: React.ReactNode;
}): React.ReactElement {
  return (
    <SectionBox data-testid={testId}>
      <SectionHead>{head}</SectionHead>
      {children ? <SectionBody>{children}</SectionBody> : null}
    </SectionBox>
  );
}

/** One line of the screen's words. */
export const Line = styled.div<{ $muted?: boolean }>`
  font-size: ${tokens.font.body};
  color: ${(p) => (p.$muted ? tokens.color.fgMuted : tokens.color.fg)};
  overflow-wrap: anywhere;
`;

/** A line of a law's text or a diff — the command register. */
export const TextLine = styled.div<{ $op?: " " | "+" | "-" }>`
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: ${(p) => (p.$op === "+" ? tokens.color.accent : p.$op === "-" ? tokens.color.danger : tokens.color.fg)};
`;

/** A row: an item and its buttons. */
export const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: ${tokens.space.sm};
`;

/** A number the row is about — `12`. */
export const Num = styled.span`
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgEmphasis};
  min-width: 2ch;
`;

/** A bill row that opens the bill in the panel. */
export const Opener = styled.button`
  appearance: none;
  background: transparent;
  border: none;
  padding: 0;
  font: inherit;
  font-size: ${tokens.font.body};
  color: ${tokens.color.fg};
  text-align: left;
  cursor: pointer;
  &:hover {
    color: ${tokens.color.fgEmphasis};
    text-decoration: underline;
  }
`;

const ActButton = styled.button<{ $on?: boolean }>`
  font: inherit;
  font-size: ${tokens.font.small};
  padding: 0 ${tokens.space.sm};
  min-height: 1.6rem;
  border: 1px solid ${(p) => (p.$on ? tokens.color.accent : tokens.color.borderEmphasis)};
  border-radius: ${tokens.radius.sm};
  background: ${(p) => (p.$on ? tokens.color.surfaceAlt : tokens.color.actionBg)};
  color: ${tokens.color.fg};
  cursor: pointer;
  &:hover {
    background: ${tokens.color.actionBgHover};
  }
  &:disabled {
    cursor: default;
    opacity: 0.5;
  }
`;

/**
 * A button that sends one command — its label the subcommand's word. `on`
 * marks the viewer's own standing choice (their position on a bill — owner,
 * 2026-12-11); it is still the command, and sending it again is the law's to answer.
 */
export function Act({
  word,
  command,
  onSend,
  onPreview,
  disabled,
  on,
}: {
  word: string;
  command: string;
  onSend: Send;
  onPreview: Preview;
  disabled?: boolean;
  on?: boolean;
}): React.ReactElement {
  return (
    <ActButton
      type="button"
      data-command={command}
      disabled={disabled}
      $on={on === true}
      {...(on !== undefined ? { "aria-pressed": on } : {})}
      onClick={() => {
        onPreview(null);
        onSend(command);
      }}
      onMouseEnter={() => onPreview(command)}
      onMouseLeave={() => onPreview(null)}
    >
      {word}
    </ActButton>
  );
}

const Field = styled.input`
  font: inherit;
  font-size: ${tokens.font.small};
  min-width: 10rem;
  flex: 1 1 10rem;
  padding: 0 ${tokens.space.sm};
  min-height: 1.6rem;
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.sm};
  background: ${tokens.color.surfaceSunken};
  color: ${tokens.color.fg};
`;

/**
 * A command with one free-text argument: the field (named by the sheet's
 * argument — `reason`, `statement`) and the word that sends it. An empty
 * field still sends: the law's refusal words it (*A veto needs a reason.*).
 */
export function ArgAct({
  word,
  argName,
  command,
  onSend,
  onPreview,
}: {
  word: string;
  argName: string;
  command: (text: string) => string;
  onSend: Send;
  onPreview: Preview;
}): React.ReactElement {
  const [text, setText] = React.useState("");
  const send = (): void => {
    onPreview(null);
    onSend(command(text.trim()));
    setText("");
  };
  return (
    <Row>
      <Field
        aria-label={argName}
        data-arg={argName}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") send();
        }}
      />
      <ActButton
        type="button"
        data-command={command(text.trim())}
        onClick={send}
        onMouseEnter={() => onPreview(command(text.trim()))}
        onMouseLeave={() => onPreview(null)}
      >
        {word}
      </ActButton>
    </Row>
  );
}

const Bar = styled.span`
  display: inline-flex;
  width: 8rem;
  height: 0.55rem;
  border: 1px solid ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.sm};
  overflow: hidden;
  flex: none;
  align-self: center;
`;

const Fill = styled.span<{ $share: number; $tone: "support" | "oppose" }>`
  width: ${(p) => Math.max(0, Math.min(100, p.$share))}%;
  background: ${(p) => (p.$tone === "support" ? tokens.color.accent : tokens.color.danger)};
`;

/**
 * The sketch's `████████░░` — support then oppose, each its share of the
 * house's whole weight as the server sent it. Decoration over the line
 * beside it, which carries the figures; hidden from a screen reader.
 */
export function HouseBar({ support, oppose }: { support: number; oppose: number }): React.ReactElement {
  return (
    <Bar aria-hidden="true">
      <Fill $share={support} $tone="support" />
      <Fill $share={oppose} $tone="oppose" />
    </Bar>
  );
}

/**
 * LinePressMenu — long-press on a line (client-surface W6): react, reply,
 * tell, look — each SHOWING the command it sends, because a phone has no
 * hover to preview one. React opens the emote sheet.
 *
 * ⭐ Moderation go-live W9: **Report** on any line someone said (a rule
 * picked from the conduct code `GET /api/conduct` serves, and a note →
 * `conduct report --msg <#> --rule <n> --note "…"`), and **Moderate** when the
 * `moderates` client-state flag says you hold a seat that may (it seeds
 * `mod mute --msg <#> ` — the seat finishes the act, and is gated again by
 * the server). The menu decides nothing: it composes a command line.
 */

import React from "react";
import styled from "styled-components";
import type { PublicConductCode, PublicConductRule } from "@saxonberg/types";
import type { Frame } from "../../store/index";
import { SERVER_URL } from "../../config";
import { tokens } from "../ui";

const Scrim = styled.div`
  position: fixed;
  inset: 0;
  background: ${tokens.color.scrim};
  z-index: 50;
`;

const Menu = styled.div`
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 51;
  background: ${tokens.color.surface};
  border-top: 1px solid ${tokens.color.border};
  padding: ${tokens.space.md};
  padding-bottom: calc(${tokens.space.md} + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.xs};
`;

const Item = styled.button`
  font: inherit;
  text-align: left;
  min-height: 44px;
  padding: 0 ${tokens.space.md};
  border: 1px solid ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.sm};
  background: ${tokens.color.surfaceAlt};
  color: ${tokens.color.fg};
`;

const Cmd = styled.code`
  margin-left: ${tokens.space.sm};
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.micro};
  color: ${tokens.color.fgMuted};
`;

const Heading = styled.div`
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgEmphasis};
`;

const Rules = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.xs};
  max-height: 40vh;
  overflow-y: auto;
`;

const RuleItem = styled(Item)<{ $picked: boolean }>`
  border-color: ${(p) => (p.$picked ? tokens.color.fgEmphasis : tokens.color.borderMuted)};
`;

const Note = styled.input`
  font: inherit;
  min-height: 44px;
  padding: 0 ${tokens.space.md};
  border: 1px solid ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.sm};
  background: ${tokens.color.surfaceAlt};
  color: ${tokens.color.fg};
`;

const Hint = styled.div`
  font-size: ${tokens.font.micro};
  color: ${tokens.color.fgMuted};
`;

export interface LineAction {
  label: string;
  /** What it does: send, seed the bar, open the react sheet, or the report form. */
  command: string;
  kind: "send" | "seed" | "react" | "report";
}

/** What the line's reader may do beyond the line itself. */
export interface LineMenuOptions {
  /** The `moderates` client-state flag: the reader holds a seat that may moderate. */
  moderates?: boolean;
}

/** A note as one quoted token (the tokenizer's `\"` and `\\` escapes). */
function quoted(text: string): string {
  return `"${text.replace(/\s+/g, " ").trim().replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** The report command for a line: its gutter number, the rule picked, the note written. */
export function reportCommand(frameId: number, rule: number | null, note: string): string {
  const parts = [`conduct report --msg ${frameId}`];
  if (rule !== null) parts.push(`--rule ${rule}`);
  if (note.trim() !== "") parts.push(`--note ${quoted(note)}`);
  return parts.join(" ");
}

/** The rules a report may cite: the code's, less any retired. */
export function reportableRules(code: PublicConductCode | null): PublicConductRule[] {
  return (code?.rules ?? []).filter((r) => !r.retired);
}

/** Read the conduct code; `null` on any failure (the report still goes, uncited). */
async function readConduct(signal: AbortSignal): Promise<PublicConductCode | null> {
  try {
    const res = await fetch(`${SERVER_URL}/api/conduct`, { credentials: "omit", signal });
    if (!res.ok) {
      console.warn(`[LinePressMenu] /api/conduct answered ${res.status}`);
      return null;
    }
    return (await res.json()) as PublicConductCode;
  } catch (err) {
    if (!signal.aborted) console.warn("[LinePressMenu] the conduct code read failed:", err);
    return null;
  }
}

/** The actions a line offers, given who spoke it. */
export function lineActions(frame: Frame, opts: LineMenuOptions = {}): LineAction[] {
  const out: LineAction[] = [];
  if (frame.frameId !== undefined) {
    out.push({ label: "React", command: `react --msg ${frame.frameId} …`, kind: "react" });
  }
  // Named as you know them: a stranger's is a description (*a tall human*), and
  // there is nobody of that name to tell.
  const named = frame.speaker?.displayName;
  const who = named !== undefined && /^\p{Lu}/u.test(named) ? named.split(/\s+/)[0]!.toLowerCase() : undefined;
  if (frame.channelId) {
    out.push({ label: "Reply", command: `chat ${frame.channelId} `, kind: "seed" });
  } else if (frame.speaker) {
    out.push({ label: "Reply", command: "say ", kind: "seed" });
  }
  if (who) out.push({ label: "Tell", command: `tell ${who} `, kind: "seed" });
  if (frame.speaker) {
    out.push({ label: "Look", command: `look #${frame.speaker.stuffId}`, kind: "send" });
  }
  // Someone said it, and it has a gutter number: it can be reported, and
  // a seat may act on it.
  if (frame.speaker && frame.frameId !== undefined) {
    out.push({ label: "Report", command: `conduct report --msg ${frame.frameId} …`, kind: "report" });
    if (opts.moderates) {
      out.push({ label: "Moderate", command: `mod mute --msg ${frame.frameId} `, kind: "seed" });
    }
  }
  return out;
}

/** The report form: a rule from the conduct code, a note, and the command it sends. */
function ReportForm({
  frameId,
  onSend,
  onClose,
}: {
  frameId: number;
  onSend: (command: string) => void;
  onClose: () => void;
}): React.ReactElement {
  const [code, setCode] = React.useState<PublicConductCode | null>(null);
  const [rule, setRule] = React.useState<number | null>(null);
  const [note, setNote] = React.useState("");

  React.useEffect(() => {
    const controller = new AbortController();
    void readConduct(controller.signal).then((c) => {
      if (!controller.signal.aborted) setCode(c);
    });
    return () => controller.abort();
  }, []);

  const command = reportCommand(frameId, rule, note);
  return (
    <Menu data-testid="report-form" role="dialog" aria-label="Report this line">
      <Heading>Which rule does it break?</Heading>
      <Rules role="radiogroup">
        {reportableRules(code).map((r) => (
          <RuleItem
            key={r.number}
            type="button"
            role="radio"
            $picked={rule === r.number}
            aria-checked={rule === r.number}
            data-testid={`report-rule-${r.number}`}
            onClick={() => setRule(rule === r.number ? null : r.number)}
          >
            {r.number}. {r.title}
          </RuleItem>
        ))}
      </Rules>
      <Note
        data-testid="report-note"
        placeholder="What happened, in your words (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <Hint>The person you report is never told who reported them.</Hint>
      <Item
        type="button"
        data-testid="report-send"
        onClick={() => {
          onClose();
          onSend(command);
        }}
      >
        Send report
        <Cmd>{command}</Cmd>
      </Item>
    </Menu>
  );
}

export function LinePressMenu({
  frame,
  moderates = false,
  onSend,
  onSeed,
  onReact,
  onClose,
}: {
  frame: Frame;
  /** The `moderates` client-state flag (moderation-go-live W9). */
  moderates?: boolean;
  onSend: (command: string) => void;
  onSeed: (text: string) => void;
  onReact: (frame: Frame) => void;
  onClose: () => void;
}): React.ReactElement {
  const [reporting, setReporting] = React.useState(false);
  const actions = lineActions(frame, { moderates });
  if (reporting && frame.frameId !== undefined) {
    return (
      <>
        <Scrim onClick={onClose} />
        <ReportForm frameId={frame.frameId} onSend={onSend} onClose={onClose} />
      </>
    );
  }
  return (
    <>
      <Scrim onClick={onClose} />
      <Menu data-testid="line-menu" role="menu">
        {actions.map((a) => (
          <Item
            key={a.label}
            type="button"
            role="menuitem"
            data-testid={`line-${a.label.toLowerCase()}`}
            onClick={() => {
              if (a.kind === "report") {
                setReporting(true);
                return;
              }
              onClose();
              if (a.kind === "send") onSend(a.command);
              else if (a.kind === "seed") onSeed(a.command);
              else onReact(frame);
            }}
          >
            {a.label}
            <Cmd>{a.command}</Cmd>
          </Item>
        ))}
      </Menu>
    </>
  );
}

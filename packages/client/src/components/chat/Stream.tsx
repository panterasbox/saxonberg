/**
 * Stream — the middle of Chat mode (forums W8; requirements § The screen):
 * the lines of the open channel or conversation, each with who said it,
 * when, and what — and a hover menu: **React** · **Reply** · **Edit** /
 * **Delete** your own · **Pin** / **Unpin** for the channel's holder or a
 * moderator.
 *
 * ⭐⭐ Every control is a real command from the sheet (bus primacy): `react
 * --msg <#> <emote>`, `chat edit <#>` (the message on `fields`), `chat
 * delete <#>`, `chat pin <#>` / `chat unpin <#>` — the line named by its
 * number on this screen (D17). A line with no number here (from before a
 * restart) offers only Reply.
 */

import React from "react";
import styled from "styled-components";
import type { Frame } from "../../store";
import { useStore } from "../../store";
import { tokens } from "../ui";
import { PIN_MARK } from "../MmlRenderer";
import { renderTree } from "../../lib/templates/renderHelpers";
import { EmotePicker } from "../social/EmotePicker";
import { ensureEmoteCatalogue } from "../../store/emoteCatalogue";
import { InlineComposer, sendOutcomeOf, type SendOutcome } from "../editor/InlineComposer";
import { keptLineFor } from "../editor/kept";
import { websocketClient } from "../../services/websocket";
import type { MmlNode } from "../../lib/mml/parseMml";
import { chatLineOf, isOwn, timeOf, type ChatLine } from "./chatView";

type Send = (command: string) => void;
type Preview = (command: string | null) => void;

const List = styled.div`
  display: flex;
  flex-direction: column;
  padding: ${tokens.space.sm} 0;
`;

const LineRow = styled.div`
  position: relative;
  display: grid;
  grid-template-columns: minmax(4rem, max-content) 3.2rem 1fr;
  gap: ${tokens.space.sm};
  align-items: baseline;
  padding: 2px ${tokens.space.md};
  &:hover {
    background: ${tokens.color.actionBgHover};
  }
  &:hover > [data-line-menu] {
    visibility: visible;
  }
`;

const Who = styled.span`
  font-weight: 500;
  color: ${tokens.color.fgEmphasis};
  overflow-wrap: anywhere;
`;

const When = styled.span`
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgMuted};
`;

const Body = styled.div`
  white-space: pre-wrap;
  min-width: 0;
`;

const Menu = styled.div`
  visibility: hidden;
  position: absolute;
  right: ${tokens.space.md};
  top: -0.6rem;
  display: flex;
  gap: 2px;
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.sm};
  padding: 1px;
`;

const Control = styled.button`
  appearance: none;
  font: inherit;
  font-size: ${tokens.font.small};
  border: none;
  background: transparent;
  color: ${tokens.color.fg};
  cursor: pointer;
  padding: 0 ${tokens.space.xs};
  &:hover {
    color: ${tokens.color.accent};
  }
`;

const Under = styled.div`
  grid-column: 1 / -1;
`;

/** The plain text of a message — what an edit box opens with. */
function plainText(nodes: readonly MmlNode[]): string {
  return nodes.map((n) => (n.kind === "text" ? n.text : plainText(n.children))).join("");
}

export interface StreamProps {
  lines: readonly Frame[];
  /** The reader holds the channel's path or moderates — Pin / Unpin show. */
  mayPin: boolean;
  /** Reply: the composer below takes `@<name> `. */
  onReply: (name: string | null) => void;
  onSend: Send;
  onPreview: Preview;
}

/** Which box is open under a line, if any. */
type Open = { frameId: number; kind: "react" | "edit" } | null;

export function Stream({ lines, mayPin, onReply, onSend, onPreview }: StreamProps): React.ReactElement {
  const [open, setOpen] = React.useState<Open>(null);
  const reactable = useStore((s) => s.reactableTopics);
  const selfStuff = useStore((s) => s.selfAvatarId);
  const end = React.useRef<HTMLDivElement | null>(null);
  const parsed = React.useMemo(() => lines.map(chatLineOf), [lines]);
  React.useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [lines.length]);

  const ctx = { onCommandClick: onSend, onCommandPreview: onPreview, ...(selfStuff ? { viewerStuffId: selfStuff } : {}) };

  const line = (l: ChatLine): React.ReactElement => {
    const f = l.frame;
    const n = f.frameId;
    const own = isOwn(f);
    const control = (label: string, run: () => void, cmd?: string): React.ReactElement => (
      <Control
        type="button"
        data-control={label}
        onClick={run}
        onMouseEnter={() => onPreview(cmd ?? null)}
        onMouseLeave={() => onPreview(null)}
      >
        {label}
      </Control>
    );
    const toggle = (kind: "react" | "edit"): void => {
      if (n === undefined) return;
      if (kind === "react") void ensureEmoteCatalogue();
      setOpen((o) => (o?.frameId === n && o.kind === kind ? null : { frameId: n, kind }));
    };
    const editCmd = n !== undefined ? `chat edit ${n}` : "";
    return (
      <LineRow key={f.id} data-testid="chat-line" data-frame={n ?? ""} data-own={own ? "true" : "false"}>
        <Who>{renderTree(l.sender, ctx)}</Who>
        <When>{timeOf(f.timestamp)}</When>
        <Body>
          {l.pinned ? PIN_MARK : null}
          {renderTree(l.message, ctx)}
        </Body>
        <Menu data-line-menu role="toolbar">
          {n !== undefined && reactable.has(f.topic) ? control("React", () => toggle("react"), `react --msg ${n} …`) : null}
          {control("Reply", () => onReply(own ? null : l.senderName))}
          {own && n !== undefined ? control("Edit", () => toggle("edit"), editCmd) : null}
          {own && n !== undefined ? control("Delete", () => onSend(`chat delete ${n}`), `chat delete ${n}`) : null}
          {mayPin && n !== undefined
            ? l.pinned
              ? control("Unpin", () => onSend(`chat unpin ${n}`), `chat unpin ${n}`)
              : control("Pin", () => onSend(`chat pin ${n}`), `chat pin ${n}`)
            : null}
        </Menu>
        {open !== null && open.frameId === n ? (
          <Under>
            {open.kind === "react" ? (
              <EmotePicker
                frameId={n}
                mine={[]}
                onCommandClick={(cmd) => {
                  onSend(cmd);
                  setOpen(null);
                }}
                onCommandPreview={onPreview}
              />
            ) : (
              <InlineComposer
                place={`compose:${editCmd}`}
                initial={plainText(l.message)}
                keptLine={keptLineFor(editCmd)}
                send={async (c): Promise<SendOutcome> => {
                  const out = sendOutcomeOf(
                    await websocketClient.sendCommandForOutcome(editCmd, { fields: { message: c.markdown } }),
                  );
                  if (out !== null && !out.refused) setOpen(null);
                  return out;
                }}
              />
            )}
          </Under>
        ) : null}
      </LineRow>
    );
  };

  return (
    <List data-testid="chat-stream">
      {parsed.map(line)}
      <div ref={end} />
    </List>
  );
}

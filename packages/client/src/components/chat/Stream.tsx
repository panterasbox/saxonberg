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
import { chatLineOf, isOwn, mentions, timeOf, type ChatLine } from "./chatView";
import { Tip } from "../tooltip/Tip";
import { controlDoc } from "../doc/docs";
import { PersonDisc, PersonName } from "../social/PersonName";
import { Icon } from "../ui/icons/Icon";
import { MoreMenu } from "../social/MoreMenu";

/**
 * What each line control does, in plain words (W11) — the tooltip's name
 * and line; the command rides beside them. *(Provisional words.)*
 */
const LINE_CONTROL_WORDS: Readonly<Record<string, string>> = {
  React: "Add a reaction to this line.",
  Reply: "Start a reply to them: their name goes in the box below.",
  Edit: "Change your line.",
  Delete: "Delete your line.",
  Pin: "Pin this line to the channel.",
  Unpin: "Take this line's pin off.",
};

/**
 * The speaker, hoverable for who they are (W11): a player a line names by
 * their body (`<player stuff-id>`). Your own line, an anonymous line (its
 * speaker is words, not a body) and anyone not a player render as before.
 */
function Speaker({ line, ctx, onSend, onPreview, selfName }: {
  line: ChatLine;
  ctx: Parameters<typeof renderTree>[1];
  onSend: Send;
  onPreview: Preview;
  /** Your own name in full — what your own lines are signed with (W12b, as Discord does). */
  selfName: string;
}): React.ReactElement {
  // ⭐ Your own line shows your name, not "You" (owner, W12b); the terminal's "You:" is untouched.
  if (isOwn(line.frame) && selfName !== "") return <>{selfName}</>;
  const actor = line.sender[0];
  const id = actor?.kind === "tag" && actor.tag === "player" ? actor.attrs["stuff-id"] : undefined;
  if (id === undefined || line.senderName === null || isOwn(line.frame)) return <>{renderTree(line.sender, ctx)}</>;
  return <PersonName who={`#${id}`} name={line.senderName} onSend={onSend} onPreview={onPreview} />;
}

type Send = (command: string) => void;
type Preview = (command: string | null) => void;

const List = styled.div`
  display: flex;
  flex-direction: column;
  padding: ${tokens.space.md} 0 ${tokens.space.lg};
`;

/**
 * ⭐ A chat line as Discord draws one (forums W12): a run of lines from one
 * speaker is a GROUP — the first carries their disc, name and time, the
 * rest sit under it with the time in the gutter on hover; a new speaker
 * starts a new group with space above it. That space and the disc are what
 * tell a reader where one person stops and the next begins.
 */
const LineRow = styled.div<{ $start: boolean; $mention: boolean; $pinned: boolean }>`
  position: relative;
  display: grid;
  grid-template-columns: 40px 1fr;
  column-gap: ${tokens.space.lg};
  padding: 2px ${tokens.space.xl} 2px ${tokens.space.lg};
  margin-top: ${(p) => (p.$start ? tokens.space.lg : "0")};
  border-left: 3px solid
    ${(p) => (p.$mention ? tokens.color.fgEmphasis : p.$pinned ? tokens.color.accent : "transparent")};
  background: ${(p) => (p.$mention ? tokens.color.accentWash : "transparent")};
  &:hover {
    background: ${tokens.color.surfaceAlt};
  }
  &:hover > [data-line-menu],
  &:focus-within > [data-line-menu],
  &[data-more-open="true"] > [data-line-menu] {
    visibility: visible;
  }
  &:hover [data-gutter-time] {
    visibility: visible;
  }
`;

const Gutter = styled.div`
  display: flex;
  justify-content: center;
  padding-top: 2px;
`;

const GutterTime = styled.span`
  visibility: hidden;
  font-size: ${tokens.font.label};
  line-height: 22px;
  color: ${tokens.color.fgMuted};
`;

const LineMain = styled.div`
  min-width: 0;
`;

const LineHead = styled.div`
  display: flex;
  align-items: baseline;
  gap: ${tokens.space.sm};
`;

const Who = styled.span`
  font-size: 15px;
  font-weight: 650;
  color: ${tokens.color.fg};
  overflow-wrap: anywhere;
`;

const When = styled.span`
  font-size: ${tokens.font.micro};
  color: ${tokens.color.fgMuted};
`;

const Body = styled.div`
  font-size: 15px;
  line-height: 1.45;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  min-width: 0;
  color: ${tokens.color.fg};
`;

const Menu = styled.div`
  visibility: hidden;
  position: absolute;
  right: ${tokens.space.xl};
  top: -14px;
  z-index: 1;
  display: flex;
  gap: 2px;
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.borderEmphasis};
  border-radius: ${tokens.radius.md};
  padding: 2px;
  box-shadow: 0 2px 8px ${tokens.color.shadow};
`;

const Control = styled.button`
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 0 ${tokens.space.sm};
  font: inherit;
  font-size: ${tokens.font.small};
  font-weight: 600;
  border: none;
  border-radius: ${tokens.radius.sm};
  background: transparent;
  color: ${tokens.color.fgDim};
  cursor: pointer;
  &:hover {
    background: ${tokens.color.actionBgHover};
    color: ${tokens.color.fg};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
  }
`;

const Under = styled.div`
  grid-column: 2 / -1;
  margin-top: ${tokens.space.xs};
`;

/** What each line control's icon is (the one icon map). */
const LINE_CONTROL_ICONS: Readonly<Record<string, string>> = {
  React: "post.react",
  Reply: "post.reply",
  Edit: "post.edit",
  Delete: "post.remove",
  Pin: "post.pin",
  Unpin: "post.unpin",
};

/** Lines closer than this from one speaker read as one group. */
const GROUP_GAP_MS = 7 * 60_000;

/**
 * ⭐ Is this line YOURS (W12b)? Your own copy says so (`audience:actor`);
 * a line from the channel's history is a reader's copy, so it is yours when
 * the body it names is yours — or, after a restart, when it is signed with
 * your name in full.
 */
function isMine(l: ChatLine, selfStuff: string | null, selfName: string): boolean {
  if (isOwn(l.frame)) return true;
  const actor = l.sender[0];
  if (actor?.kind !== "tag") return false;
  const id = actor.attrs["stuff-id"];
  return (selfStuff !== null && id === selfStuff) || (selfName !== "" && l.senderName === selfName);
}

/** Who a line is from, for grouping: you by identity (your copy or history's), else the body it names, else its words. */
function speakerKey(l: ChatLine, mine: boolean): string {
  if (mine) return "self";
  const actor = l.sender[0];
  if (actor?.kind === "tag") return `#${actor.attrs["stuff-id"] ?? ""}:${l.senderName ?? ""}`;
  return l.sender.map((n) => (n.kind === "text" ? n.text : "")).join("");
}

/** A speaker's name as words — what their disc shows. */
function speakerWords(l: ChatLine): string {
  if (l.senderName !== null) return l.senderName;
  return l.sender.map((n) => (n.kind === "text" ? n.text : plainText(n.children))).join("") || "?";
}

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
  // The line whose ⋯ menu is open — its hover menu stays up while it is.
  const [moreOpen, setMoreOpen] = React.useState<number | null>(null);
  const reactable = useStore((s) => s.reactableTopics);
  const selfStuff = useStore((s) => s.selfAvatarId);
  const selfIdentity = useStore((s) => s.selfIdentityPath);
  // Your own lines read "You"; your disc is still yours — your name's letter and color.
  const selfName = useStore((s) => [s.auth.player?.name, s.auth.player?.surname].filter(Boolean).join(" "));
  const end = React.useRef<HTMLDivElement | null>(null);
  const parsed = React.useMemo(() => lines.map(chatLineOf), [lines]);
  React.useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [lines.length]);

  const ctx = { onCommandClick: onSend, onCommandPreview: onPreview, ...(selfStuff ? { viewerStuffId: selfStuff } : {}) };

  const line = (l: ChatLine, idx: number): React.ReactElement => {
    const prev = idx > 0 ? parsed[idx - 1] : undefined;
    // A line that names no speaker (one taken back) carries no disc or name.
    const nameless = speakerWords(l) === "?";
    const own = isMine(l, selfStuff, selfName);
    const start =
      !nameless &&
      (prev === undefined ||
        speakerKey(prev, isMine(prev, selfStuff, selfName)) !== speakerKey(l, own) ||
        l.frame.timestamp - prev.frame.timestamp > GROUP_GAP_MS);
    const f = l.frame;
    const n = f.frameId;
    const control = (label: string, run: () => void, cmd?: string): React.ReactElement => (
      <Tip tip={controlDoc(label, cmd, LINE_CONTROL_WORDS[label])}>
        <Control
          type="button"
          data-control={label}
          aria-label={label}
          onClick={run}
          onMouseEnter={() => onPreview(cmd ?? null)}
          onMouseLeave={() => onPreview(null)}
        >
          {LINE_CONTROL_ICONS[label] !== undefined ? (
            <Icon name={LINE_CONTROL_ICONS[label]!} label={label} size={16} decorative />
          ) : null}
          {label}
        </Control>
      </Tip>
    );
    const toggle = (kind: "react" | "edit"): void => {
      if (n === undefined) return;
      if (kind === "react") void ensureEmoteCatalogue();
      setOpen((o) => (o?.frameId === n && o.kind === kind ? null : { frameId: n, kind }));
    };
    const editCmd = n !== undefined ? `chat edit ${n}` : "";
    return (
      <LineRow
        key={f.id}
        data-testid="chat-line"
        data-frame={n ?? ""}
        data-own={own ? "true" : "false"}
        data-group-start={start ? "true" : "false"}
        data-more-open={moreOpen !== null && moreOpen === n ? "true" : undefined}
        $start={start}
        $mention={!own && mentions(f, selfIdentity)}
        $pinned={l.pinned}
      >
        <Gutter>
          {start ? (
            <PersonDisc name={own && selfName !== "" ? selfName : speakerWords(l)} size={36} />
          ) : (
            <GutterTime data-gutter-time="">{timeOf(f.timestamp)}</GutterTime>
          )}
        </Gutter>
        <LineMain>
          {start ? (
            <LineHead>
              <Who>
                <Speaker line={l} ctx={ctx} onSend={onSend} onPreview={onPreview} selfName={selfName} />
              </Who>
              <When>{timeOf(f.timestamp)}</When>
            </LineHead>
          ) : null}
          <Body>
            {l.pinned ? PIN_MARK : null}
            {renderTree(l.message, ctx)}
          </Body>
        </LineMain>
        {(() => {
          const common = [
            n !== undefined && reactable.has(f.topic) ? control("React", () => toggle("react"), `react --msg ${n} …`) : null,
            control("Reply", () => onReply(own ? null : l.senderName)),
          ].filter((c): c is React.ReactElement => c !== null);
          const rare = [
            own && n !== undefined ? control("Edit", () => toggle("edit"), editCmd) : null,
            own && n !== undefined ? control("Delete", () => onSend(`chat delete ${n}`), `chat delete ${n}`) : null,
            mayPin && n !== undefined
              ? l.pinned
                ? control("Unpin", () => onSend(`chat unpin ${n}`), `chat unpin ${n}`)
                : control("Pin", () => onSend(`chat pin ${n}`), `chat pin ${n}`)
              : null,
          ].filter((c): c is React.ReactElement => c !== null);
          // ⭐ More than three controls fold the rarer ones behind ⋯ (W12b).
          const fold = common.length + rare.length > 3;
          return (
            <Menu data-line-menu role="toolbar" aria-label="line actions">
              {[...common, ...(fold ? [] : rare)].map((c, i) => (
                <React.Fragment key={i}>{c}</React.Fragment>
              ))}
              {fold ? (
                <MoreMenu
                  items={rare}
                  onOpenChange={(isOpen) => setMoreOpen(isOpen && n !== undefined ? n : null)}
                />
              ) : null}
            </Menu>
          );
        })()}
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
      {parsed.map((l, i) => line(l, i))}
      <div ref={end} />
    </List>
  );
}

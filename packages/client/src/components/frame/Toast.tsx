/**
 * Toast — the attention line (forums D9, N13): a frame the server tagged
 * `attention:toast` — somebody mentioned you, or replied to your post —
 * shows here for a few seconds as well as in the terminal. The delivery is
 * an ordinary frame; only this rendering is new. ⭐ A click opens what it is
 * about (the inbox build): the channel, the post, the conversation, or the
 * command its notice came with. One with nothing to open is only dismissed.
 * The status bar names what a click would send while the pointer or the focus
 * is on it, as it does for a card's row; a phone's sheet asks first.
 *
 * ⭐ Not the retired `NotificationQueue`: presence stays an inline line,
 * and nothing here is a second store of what was said — the terminal holds
 * the line, the inbox holds the record, the toast only draws the eye.
 *
 * ⚠ On air, a private frame never reaches the screen as text (broadcast-
 * ready D8): a notice is private, so on air the toast shows nothing.
 */

import React, { useEffect, useRef } from "react";
import styled from "styled-components";
import type { MessageFrame, NoticeOpens } from "@saxonberg/types";
import { useStore, type ToastLine } from "../../store";
import { previewOf, useNoticeOpener } from "../cards/noticeOpener";
import { previews } from "../cards/NoticeRows";
import { directConversations } from "../chat/chatView";
import { MmlRenderer } from "../MmlRenderer";
import { tokens } from "../ui";
import { useOnAir } from "../../lib/stream/onAir";

/** How long a toast stays before it goes on its own. */
const TOAST_MS = 6000;

const Stack = styled.div`
  position: fixed;
  right: ${tokens.space.md};
  /* Clear of the status bar, or a phone's command line and its tabs. */
  bottom: calc(1.625rem + ${tokens.space.md});
  @media (max-width: ${tokens.tier.phone}rem) {
    left: ${tokens.space.md};
    bottom: 9.5rem;
  }
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.sm};
  z-index: 50;
  pointer-events: none;
`;

const Card = styled.button`
  pointer-events: auto;
  max-width: 22rem;
  text-align: left;
  font: inherit;
  font-size: ${tokens.font.title};
  line-height: 1.4;
  color: ${tokens.color.fg};
  background: ${tokens.color.surfaceAlt};
  box-shadow: 0 4px 16px ${tokens.color.shadow};
  border: 1px solid ${tokens.color.borderEmphasis};
  border-left: 3px solid ${tokens.palette.violet};
  border-radius: ${tokens.radius.md};
  padding: ${tokens.space.sm} ${tokens.space.md};
  cursor: pointer;
`;

/** What a frame that pops up is about: what it says opens it, its channel, or the conversation it is in. */
export function subjectOf(frame: MessageFrame): Pick<ToastLine, "opens" | "direct"> {
  const { opens, channelId } = (frame.payload ?? {}) as { opens?: NoticeOpens; channelId?: string };
  if (typeof opens?.runs === "string") return { opens };
  if (frame.topic.startsWith("speech.comms")) return { direct: true };
  if (channelId?.startsWith("/") === true) return { opens: { runs: `chat history ${channelId}`, channel: channelId } };
  return {};
}

/** What a click on a direct message's toast sends. */
const TO_CHAT = "cockpit mode chat";

interface Sends {
  onCommandClick: (command: string) => void;
  onCommandPreview?: (command: string | null) => void;
}

function ToastCard({ toast, onCommandClick, onCommandPreview }: Sends & { toast: ToastLine }) {
  const { id, body } = toast;
  const dismiss = useStore((s) => s.dismissToast);
  const setChatView = useStore((s) => s.setChatView);
  const opener = useNoticeOpener(onCommandClick);
  const open = (): void => {
    dismiss(id);
    if (toast.direct !== true) return opener.open(toast.opens);
    const { frames, selfAvatarId } = useStore.getState();
    const held = directConversations(frames, selfAvatarId).find((c) => c.lines.some((f) => f.id === id));
    if (held === undefined) return;
    setChatView({ place: held.place, browsing: false });
    onCommandClick(TO_CHAT);
  };
  const sends = previewOf(toast.direct === true ? [TO_CHAT] : opener.commands(toast.opens));
  // It goes on its own, with no pointer leaving it: what it named goes with it.
  const named = useRef(false);
  const preview = (command: string | null): void => {
    named.current = command !== null;
    onCommandPreview?.(command);
  };
  const latest = useRef(onCommandPreview);
  latest.current = onCommandPreview;
  useEffect(() => () => void (named.current && latest.current?.(null)), []);
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(id), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [id, dismiss]);
  return (
    <Card type="button" data-testid="toast" onClick={open} {...(sends === "" ? {} : previews(sends, preview))}>
      <MmlRenderer text={body} onCommandClick={() => undefined} onCommandPreview={() => undefined} />
    </Card>
  );
}

export function Toast({ onCommandClick, onCommandPreview }: Sends) {
  const toasts = useStore((s) => s.toasts);
  const onAir = useOnAir();
  if (onAir || toasts.length === 0) return null;
  return (
    <Stack role="status" aria-live="polite">
      {toasts.map((t) => (
        <ToastCard key={t.id} toast={t} onCommandClick={onCommandClick} onCommandPreview={onCommandPreview} />
      ))}
    </Stack>
  );
}

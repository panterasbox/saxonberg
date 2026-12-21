/**
 * Toast — the attention line (forums D9, N13): a frame the server tagged
 * `attention:toast` — somebody mentioned you, or replied to your post —
 * shows here for a few seconds as well as in the terminal. The delivery is
 * an ordinary frame; only this rendering is new. A click dismisses it.
 *
 * ⭐ Not the retired `NotificationQueue`: presence stays an inline line,
 * and nothing here is a second store of what was said — the terminal holds
 * the line, the inbox holds the record, the toast only draws the eye.
 *
 * ⚠ On air, a private frame never reaches the screen as text (broadcast-
 * ready D8): a notice is private, so on air the toast shows nothing.
 */

import React, { useEffect } from "react";
import styled from "styled-components";
import { useStore } from "../../store";
import { MmlRenderer } from "../MmlRenderer";
import { tokens } from "../ui";
import { useOnAir } from "../../lib/stream/onAir";

/** How long a toast stays before it goes on its own. */
const TOAST_MS = 6000;

const Stack = styled.div`
  position: fixed;
  right: ${tokens.space.md};
  bottom: ${tokens.space.xl};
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
  color: ${tokens.color.fg};
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.borderEmphasis};
  border-left: 3px solid ${tokens.palette.violet};
  border-radius: ${tokens.radius.md};
  padding: ${tokens.space.sm} ${tokens.space.md};
  cursor: pointer;
`;

function ToastCard({ id, body }: { id: string; body: string }) {
  const dismiss = useStore((s) => s.dismissToast);
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(id), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [id, dismiss]);
  return (
    <Card type="button" data-testid="toast" onClick={() => dismiss(id)}>
      <MmlRenderer text={body} onCommandClick={() => undefined} onCommandPreview={() => undefined} />
    </Card>
  );
}

export function Toast() {
  const toasts = useStore((s) => s.toasts);
  const onAir = useOnAir();
  if (onAir || toasts.length === 0) return null;
  return (
    <Stack role="status" aria-live="polite">
      {toasts.map((t) => (
        <ToastCard key={t.id} id={t.id} body={t.body} />
      ))}
    </Stack>
  );
}

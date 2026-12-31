/**
 * Bell — how much has reached you and is unread, the inbox and the phone
 * together, and the way to it (the inbox build). It runs `inbox`, which opens
 * the card. No number when there is nothing, and none on the air.
 */

import React from "react";
import styled from "styled-components";
import { useStore } from "../../store/index";
import { useOnAir } from "../../lib/stream/onAir";
import { Icon, tokens } from "../ui";
import { Tip } from "../tooltip/Tip";
import { controlDoc } from "../doc/docs";

const Button = styled.button<{ $touch: boolean }>`
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: ${tokens.space.sm};
  min-width: ${(p) => (p.$touch ? "44px" : "2rem")};
  min-height: ${(p) => (p.$touch ? "44px" : "1.75rem")};
  padding: 0 ${tokens.space.sm};
  ${(p) => (p.$touch ? "margin-left: auto;" : "")}
  background: transparent;
  border: 1px solid ${(p) => (p.$touch ? "transparent" : tokens.color.border)};
  border-radius: ${tokens.radius.sm};
  color: ${tokens.color.fgEmphasis};
  cursor: pointer;
  &:hover {
    background: ${tokens.color.surfaceMuted};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
    outline-offset: 1px;
  }
`;

/** Beside the bell, so that however long it is it covers nothing. */
const Count = styled.span<{ $alert: boolean }>`
  min-width: 1.125rem;
  padding: 0 0.3125rem;
  border-radius: 999px;
  background: ${(p) => (p.$alert ? tokens.color.danger : tokens.color.fgEmphasis)};
  color: ${tokens.color.onAccent};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.micro};
  font-weight: 700;
  line-height: 1.125rem;
  text-align: center;
`;

/** The most the number says. */
const MOST = 99;

export interface BellProps {
  /** Sends at once, on a phone too: it opens a list and decides nothing. */
  onSend: (command: string) => void;
  onPreview?: (command: string | null) => void;
  /** Sized for a finger, at the end of its row. */
  touch?: boolean;
}

export function Bell({ onSend, onPreview, touch = false }: BellProps): React.ReactElement {
  const state = useStore((s) => s.inbox);
  const onAir = useOnAir();
  const askCard = useStore((s) => s.askForSheet);
  const unread = onAir ? 0 : (state?.total ?? 0);
  return (
    <Tip tip={controlDoc("Notifications", "inbox")}>
      <Button
        type="button"
        $touch={touch}
        data-testid="bell"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        onClick={() => {
          askCard("notifications");
          onSend("inbox");
        }}
        onMouseEnter={() => onPreview?.("inbox")}
        onMouseLeave={() => onPreview?.(null)}
      >
        <Icon name="frame.bell" label="Notifications" size={touch ? 20 : 16} decorative />
        {unread > 0 ? (
          <Count data-testid="bell-count" $alert={(state?.alerts ?? 0) > 0}>
            {unread > MOST ? `${MOST}+` : unread}
          </Count>
        ) : null}
      </Button>
    </Tip>
  );
}

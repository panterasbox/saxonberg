/**
 * NotificationsBody — what reached you, as a card (the inbox build): the inbox,
 * with what waits on you first, and your phone's screen beside it. The bell,
 * `inbox` and `notifications` open it, each on its own tab; it stays current
 * while it is open.
 *
 * Every row and button sends a command a person could type. Changing tabs runs
 * the tab's own command as well, so the terminal keeps the answer.
 */

import React from "react";
import styled from "styled-components";
import type { NotificationsAnswer } from "@saxonberg/types";
import { useStore } from "../../store/index";
import { Icon, tokens } from "../ui";
import { Tip } from "../tooltip/Tip";
import { controlDoc } from "../doc/docs";
import { AppScreen } from "./AppScreen";
import { SendsNow } from "./noticeOpener";
import { NoticeHeading, NoticeHeadingName, NoticeRows, NoticeSection, NoticeText, SideButton, previews } from "./NoticeRows";

const Tabs = styled.div`
  display: flex;
  align-items: stretch;
  gap: ${tokens.space.xs};
  margin-bottom: ${tokens.space.lg};
  border-bottom: 1px solid ${tokens.color.border};
`;

const Tab = styled.button<{ $on: boolean }>`
  font: inherit;
  font-size: ${tokens.font.title};
  font-weight: ${(p) => (p.$on ? 650 : 500)};
  min-height: 2.25rem;
  padding: 0 ${tokens.space.lg};
  margin-bottom: -1px;
  border: none;
  border-bottom: 2px solid ${(p) => (p.$on ? tokens.color.fgEmphasis : "transparent")};
  background: transparent;
  color: ${(p) => (p.$on ? tokens.color.fg : tokens.color.fgDim)};
  cursor: pointer;
  &:hover {
    color: ${tokens.color.fg};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
    outline-offset: -2px;
  }
  @media (pointer: coarse) {
    min-height: 44px;
  }
`;

const TabCount = styled.span`
  margin-left: ${tokens.space.sm};
  color: ${tokens.color.fgEmphasis};
  font-weight: 700;
`;

const Waiting = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
`;

const WaitingItem = styled.li`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${tokens.space.lg};
  padding: ${tokens.space.md} ${tokens.space.sm} ${tokens.space.md} ${tokens.space.md};
  border-left: 3px solid ${tokens.color.fgEmphasis};
  background: ${tokens.color.surfaceAlt};
  font-size: ${tokens.font.body};
  line-height: 1.4;
  & + & {
    margin-top: ${tokens.space.xs};
  }
`;

const WaitingWords = styled.span`
  min-width: 0;
  overflow-wrap: anywhere;
`;

export interface NotificationsBodyProps {
  answer: NotificationsAnswer;
  onSendCommand: (command: string) => void;
  onCommandPreview?: (command: string | null) => void;
}

export function NotificationsBody({ answer, onSendCommand, onCommandPreview }: NotificationsBodyProps): React.ReactElement {
  const counts = useStore((s) => s.inbox);
  const sendsNow = React.useContext(SendsNow);
  const now = sendsNow ?? onSendCommand;
  // The tab you pressed, until the command behind it answers.
  const [pressed, setPressed] = React.useState<"inbox" | "phone" | null>(null);
  React.useEffect(() => setPressed(null), [answer.shows]);
  const shows = pressed ?? answer.shows;
  const sends = { onSendCommand, ...(onCommandPreview ? { onCommandPreview } : {}) };
  const tab = (which: "inbox" | "phone", name: string, unread: number, command: string): React.ReactElement => (
    <Tab
      type="button"
      role="tab"
      aria-selected={shows === which}
      $on={shows === which}
      data-testid={`notifications-tab-${which}`}
      onClick={() => {
        setPressed(which);
        now(command);
      }}
      {...previews(command, onCommandPreview)}
    >
      {name}
      {unread > 0 ? <TabCount>{unread}</TabCount> : null}
    </Tab>
  );
  const { inbox, phone } = answer;
  return (
    <div data-testid="notifications-body">
      <Tabs role="tablist">
        {tab("inbox", "Inbox", counts?.unread ?? inbox.entries.filter((e) => e.unread).length, "inbox")}
        {tab("phone", "Phone", counts?.phone ?? phone.entries.filter((e) => e.unread).length, "notifications")}
      </Tabs>
      {shows === "inbox" ? (
        <div role="tabpanel" data-testid="notifications-inbox">
          {inbox.waiting.length > 0 ? (
            <NoticeSection data-testid="notifications-waiting">
              <NoticeHeading>
                <NoticeHeadingName>Waiting on you</NoticeHeadingName>
              </NoticeHeading>
              <Waiting>
                {inbox.waiting.map((w) => (
                  <WaitingItem key={`${w.runs}|${w.text}`}>
                    <WaitingWords>
                      <NoticeText text={w.text} />
                    </WaitingWords>
                    <SideButton type="button" data-testid="waiting-open" onClick={() => onSendCommand(w.runs)} {...previews(w.runs, onCommandPreview)}>
                      Open
                    </SideButton>
                  </WaitingItem>
                ))}
              </Waiting>
            </NoticeSection>
          ) : null}
          {inbox.waiting.length > 0 && inbox.entries.length === 0 ? null : (
            <NoticeRows entries={inbox.entries} readsAll={inbox.readsAll} empty="Your inbox is empty." {...sends} />
          )}
        </div>
      ) : (
        <div role="tabpanel" data-testid="notifications-phone">
          <AppScreen screen={phone} empty="You have no notifications." {...sends} />
        </div>
      )}
    </div>
  );
}

const Gear = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 1.75rem;
  min-width: 1.75rem;
  border: 1px solid ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.sm};
  background: ${tokens.color.surfaceAlt};
  color: ${tokens.color.fg};
  cursor: pointer;
  &:hover {
    border-color: ${tokens.color.fgEmphasis};
    color: ${tokens.color.fgEmphasis};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
  }
  @media (pointer: coarse) {
    min-height: 44px;
    min-width: 44px;
  }
`;

/** The card's own control: what reaches you, and how. */
export function NotificationsGear(): React.ReactElement {
  const openSettings = useStore((s) => s.setSocialPanelOpen);
  return (
    <Tip tip={controlDoc("Notification settings")}>
      <Gear type="button" data-testid="notifications-settings" aria-label="Notification settings" onClick={() => openSettings(true)}>
        <Icon name="card.settings" label="Notification settings" size={14} decorative />
      </Gear>
    </Tip>
  );
}

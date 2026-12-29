/**
 * ChannelList — Chat mode's left column (forums W8; requirements § The
 * screen; W11): **Browse** first (discovery, in the stage), then the
 * channels you follow — never a statute's — grouped by who holds the path —
 * **Compact**, **Saxonberg Post**, **`/forum`**, **Your boards**, **Shared
 * with you** — then **Direct messages**, each with its
 * unread count and a mention badge.
 *
 * ⭐ It reads the `subjects` scope AS THE READER: a private channel reaches
 * this list only for someone who reads its path. The counts are the
 * client's arithmetic over the lines it holds (D11); the open place counts
 * nothing — you are reading it.
 */

import React from "react";
import styled from "styled-components";
import type { ForumSubjectRecord } from "@saxonberg/types";
import { useStore } from "../../store";
import { tokens } from "../ui";
import { Icon } from "../ui/icons/Icon";
import { Tip } from "../tooltip/Tip";
import { controlDoc } from "../doc/docs";
import {
  channelFrames,
  channelName,
  directConversations,
  groupChannels,
  mentions,
  samePlace,
  unreadOf,
  type ChatPlace,
} from "./chatView";

const Column = styled.nav`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: ${tokens.space.sm} 0;
`;

const Group = styled.div`
  font-family: ${tokens.font.engraved};
  font-size: ${tokens.font.label};
  letter-spacing: 0.19em;
  text-transform: uppercase;
  color: ${tokens.color.sectionLabel};
  padding: ${tokens.space.lg} ${tokens.space.md} ${tokens.space.xs};
`;

const Row = styled.button<{ $on: boolean; $unread: boolean }>`
  appearance: none;
  display: flex;
  align-items: center;
  gap: ${tokens.space.sm};
  min-height: 34px;
  text-align: left;
  background: ${(p) => (p.$on ? tokens.color.surfaceAlt : "transparent")};
  border: none;
  border-left: 3px solid ${(p) => (p.$on ? tokens.color.accent : "transparent")};
  border-radius: 0 ${tokens.radius.sm} ${tokens.radius.sm} 0;
  color: ${(p) => (p.$on || p.$unread ? tokens.color.fg : tokens.color.fgDim)};
  font: inherit;
  font-size: 14px;
  font-weight: ${(p) => (p.$unread || p.$on ? 650 : 500)};
  cursor: pointer;
  padding: 0 ${tokens.space.md} 0 calc(${tokens.space.md} + 0.25rem);
  &:hover {
    background: ${tokens.color.actionBgHover};
    color: ${tokens.color.fg};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
    outline-offset: -2px;
  }
`;

const Name = styled.span`
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
`;

/** Only its holder posts on it. */
export const ReadOnly = styled.span`
  font-size: ${tokens.font.micro};
  font-weight: 400;
  color: ${tokens.color.fgMuted};
  white-space: nowrap;
`;

const Sigil = styled.span`
  width: 1em;
  text-align: center;
  font-size: 16px;
  color: ${tokens.color.fgMuted};
`;

const Count = styled.span`
  min-width: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: ${tokens.color.surfaceAlt};
  border: 1px solid ${tokens.color.border};
  font-size: ${tokens.font.micro};
  font-weight: 700;
  line-height: 18px;
  text-align: center;
  color: ${tokens.color.fg};
`;

/** The empty list's line (owner, after W8/W9 — provisional). */
const Empty = styled.div`
  color: ${tokens.color.fgMuted};
  padding: ${tokens.space.sm} ${tokens.space.md};
`;

/** The mention badge: how many unread lines name you — `@2`, beside the unread count. */
const Mention = styled.span`
  min-width: 22px;
  font-size: ${tokens.font.micro};
  font-weight: 700;
  line-height: 18px;
  text-align: center;
  color: ${tokens.color.onField};
  background: ${tokens.color.danger};
  border-radius: 999px;
  padding: 0 6px;
`;

const BrowseRow = styled.button<{ $on: boolean }>`
  appearance: none;
  display: flex;
  align-items: center;
  gap: ${tokens.space.md};
  min-height: 36px;
  text-align: left;
  background: ${(p) => (p.$on ? tokens.color.surfaceAlt : "transparent")};
  border: none;
  border-left: 3px solid ${(p) => (p.$on ? tokens.color.accent : "transparent")};
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  color: ${(p) => (p.$on ? tokens.color.fg : tokens.color.fgDim)};
  cursor: pointer;
  padding: 0 ${tokens.space.md};
  &:hover {
    background: ${tokens.color.actionBgHover};
    color: ${tokens.color.fg};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
    outline-offset: -2px;
  }
`;

export interface ChannelListProps {
  subjects: readonly ForumSubjectRecord[];
  place: ChatPlace | null;
  onPlace: (place: ChatPlace) => void;
  /** **Browse** (W11): open discovery — every channel you may read. Absent, no Browse row. */
  onBrowse?: () => void;
  /** Browse is open. */
  browsing?: boolean;
}

export function ChannelList({ subjects, place, onPlace, onBrowse, browsing = false }: ChannelListProps): React.ReactElement {
  const frames = useStore((s) => s.frames);
  const self = useStore((s) => s.selfIdentityPath);
  const selfStuff = useStore((s) => s.selfAvatarId);
  const dmReadAt = useStore((s) => s.chatView.dmReadAt);
  const since = useStore((s) => s.chatView.since);
  const { compact, post, commons, yours, shared } = React.useMemo(() => groupChannels(subjects), [subjects]);
  const dms = React.useMemo(() => directConversations(frames, selfStuff), [frames, selfStuff]);

  const row = (key: string, p: ChatPlace, sigil: string, name: string, unread: number, named: number, readOnly = false): React.ReactElement => (
    <Row
      key={key}
      type="button"
      $on={!browsing && samePlace(p, place)}
      $unread={unread > 0}
      data-place={key}
      data-unread={unread}
      data-mentions={named}
      onClick={() => onPlace(p)}
    >
      <Sigil aria-hidden>{sigil}</Sigil>
      <Name>{name}</Name>
      {readOnly ? <ReadOnly data-testid="read-only">read-only</ReadOnly> : null}
      {unread > 0 ? <Count data-testid="unread">{unread}</Count> : null}
      {named > 0 ? <Mention data-testid="mention-badge">@{named}</Mention> : null}
    </Row>
  );

  const channel = (s: ForumSubjectRecord): React.ReactElement => {
    const p: ChatPlace = { kind: "channel", path: s.path };
    const open = samePlace(p, place);
    const unread = open ? [] : unreadOf(channelFrames(frames, s.path), s.chatReadAt);
    return row(s.path, p, "#", channelName(s.path), unread.length, unread.filter((f) => mentions(f, self)).length, s.readOnly === true);
  };

  const none = compact.length + post.length + commons.length + yours.length + shared.length + dms.length === 0;
  return (
    <Column data-testid="channel-list" aria-label="Channels">
      {onBrowse !== undefined ? (
        <Tip tip={controlDoc("Browse", undefined, "Find channels to join, by name.")}>
          <BrowseRow type="button" $on={browsing} data-place="browse" onClick={onBrowse}>
            <Icon name="post.browse" label="Browse" size={18} decorative />
            Browse
          </BrowseRow>
        </Tip>
      ) : null}
      {none ? <Empty data-testid="channels-empty">No channels yet.</Empty> : null}
      {compact.length > 0 ? (
        <>
          <Group>Compact</Group>
          {compact.map(channel)}
        </>
      ) : null}
      {post.length > 0 ? (
        <>
          <Group>Saxonberg Post</Group>
          {post.map(channel)}
        </>
      ) : null}
      {commons.length > 0 ? (
        <>
          <Group>/forum</Group>
          {commons.map(channel)}
        </>
      ) : null}
      {yours.length > 0 ? (
        <>
          <Group>Your boards</Group>
          {yours.map(channel)}
        </>
      ) : null}
      {shared.length > 0 ? (
        <>
          <Group>Shared with you</Group>
          {shared.map(channel)}
        </>
      ) : null}
      {dms.length > 0 ? (
        <>
          <Group>Direct messages</Group>
          {dms.map(({ place: p, lines }) => {
            const unread = samePlace(p, place) ? [] : unreadOf(lines, dmReadAt[p.key] ?? since);
            return row(`dm:${p.key}`, p, "@", p.name, unread.length, unread.filter((f) => mentions(f, self)).length);
          })}
        </>
      ) : null}
    </Column>
  );
}

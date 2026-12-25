/**
 * MemberList — Chat mode's right column (forums W8; requirements § The
 * screen): the channel's members, the present ones marked — the `chat who`
 * read, live on the `channel` subscription (a join, a leave, a login or a
 * logout moves it).
 *
 * ⚠ Loaded people only: someone offline whose body is not in the world is
 * the person handle's build (the owner's ruling) — never a scan.
 */

import React from "react";
import styled from "styled-components";
import type { ForumChannelMemberRecord } from "@saxonberg/types";
import { tokens } from "../ui";
import { PersonDisc } from "../social/PersonName";

const Column = styled.ul`
  list-style: none;
  margin: 0;
  padding: ${tokens.space.md} ${tokens.space.sm};
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
`;

const Heading = styled.li`
  padding: ${tokens.space.sm} ${tokens.space.sm} ${tokens.space.xs};
  font-size: ${tokens.font.micro};
  font-weight: 600;
  color: ${tokens.color.fgDim};
`;

const Member = styled.li<{ $present: boolean }>`
  position: relative;
  display: flex;
  align-items: center;
  gap: ${tokens.space.md};
  min-height: 40px;
  padding: 0 ${tokens.space.sm};
  border-radius: ${tokens.radius.sm};
  font-size: 14px;
  font-weight: 500;
  color: ${(p) => (p.$present ? tokens.color.fg : tokens.color.fgMuted)};
  opacity: ${(p) => (p.$present ? 1 : 0.6)};
  overflow-wrap: anywhere;
  &:hover {
    background: ${tokens.color.surfaceAlt};
  }
`;

/** The present-now mark on a member's disc. */
const Presence = styled.span<{ $present: boolean }>`
  position: absolute;
  left: calc(${tokens.space.sm} + 22px);
  top: 26px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 2px solid ${tokens.color.surface};
  background: ${(p) => (p.$present ? tokens.color.accent : tokens.color.fgMuted)};
`;

export function MemberList({ members }: { members: readonly ForumChannelMemberRecord[] }): React.ReactElement {
  const here = members.filter((m) => m.present);
  const away = members.filter((m) => !m.present);
  const row = (m: ForumChannelMemberRecord): React.ReactElement => (
    <Member key={m.id} $present={m.present} data-present={m.present ? "true" : "false"}>
      <PersonDisc name={m.name} size={30} />
      <Presence $present={m.present} aria-hidden="true" />
      {m.name}
    </Member>
  );
  return (
    <Column data-testid="member-list" aria-label="Members">
      {members.length === 0 ? <Member $present={false} data-testid="members-empty">No one here.</Member> : null}
      {here.length > 0 ? <Heading aria-hidden="true">Here — {here.length}</Heading> : null}
      {here.map(row)}
      {away.length > 0 ? <Heading aria-hidden="true">Away — {away.length}</Heading> : null}
      {away.map(row)}
    </Column>
  );
}

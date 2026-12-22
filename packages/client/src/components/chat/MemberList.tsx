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

const Column = styled.ul`
  list-style: none;
  margin: 0;
  padding: ${tokens.space.sm} ${tokens.space.md};
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const Member = styled.li<{ $present: boolean }>`
  color: ${(p) => (p.$present ? tokens.color.fg : tokens.color.fgMuted)};
  overflow-wrap: anywhere;
`;

const Dot = styled.span<{ $present: boolean }>`
  color: ${(p) => (p.$present ? tokens.color.accent : tokens.color.fgMuted)};
  margin-right: ${tokens.space.xs};
`;

export function MemberList({ members }: { members: readonly ForumChannelMemberRecord[] }): React.ReactElement {
  return (
    <Column data-testid="member-list" aria-label="Members">
      {members.length === 0 ? <Member $present={false} data-testid="members-empty">No one here.</Member> : null}
      {members.map((m) => (
        <Member key={m.id} $present={m.present} data-present={m.present ? "true" : "false"}>
          <Dot $present={m.present} aria-hidden>
            {m.present ? "●" : "○"}
          </Dot>
          {m.name}
        </Member>
      ))}
    </Column>
  );
}

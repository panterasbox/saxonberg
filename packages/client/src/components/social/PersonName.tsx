/**
 * PersonName — a name you can hover to find out who it is (forums W11).
 *
 * The owner: *"names aren't unique and we have no unique handles in the
 * game … the client has to make it very obvious who's who."* Every name a
 * chat line, a Post byline or a mention shows is one of these: hover it
 * for the person tooltip (your relationship, their public card, *New here*,
 * public standing — `personTip`), click it for their card (`score …`).
 *
 * ⛔ Never for an anonymous author: a line or post with no author renders
 * its words plain, and has no `who` to give.
 */

import React from "react";
import styled from "styled-components";
import { Tip } from "../tooltip/Tip";
import { personTip } from "../../services/tooltipSource";

const Name = styled.span`
  cursor: pointer;
  &:hover {
    text-decoration: underline;
  }
`;

/** A player's identity path → `score @<id>`; `#<stuffId>` → `score #<stuffId>`; else null. */
export function scoreCommandFor(who: string): string | null {
  const m = /^\/platform\/agent\/Avatar\/([A-Za-z0-9_-]+)$/.exec(who);
  if (m) return `score @${m[1]}`;
  return /^#[A-Za-z0-9_-]+$/.test(who) ? `score ${who}` : null;
}

export interface PersonNameProps {
  /** A player's identity path, or `#<stuffId>` of the body a line names. */
  who: string;
  /** The name as the anchor shows it — the tooltip's heading when you know no other. */
  name: string;
  onSend: (command: string) => void;
  onPreview?: (command: string | null) => void;
  children?: React.ReactNode;
}

export function PersonName({ who, name, onSend, onPreview, children }: PersonNameProps): React.ReactElement {
  const cmd = scoreCommandFor(who);
  if (cmd === null) return <span>{children ?? name}</span>;
  return (
    <Tip tip={personTip(who, name, cmd)}>
      <Name
        data-person={who}
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          onSend(cmd);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSend(cmd);
        }}
        onMouseEnter={() => onPreview?.(cmd)}
        onMouseLeave={() => onPreview?.(null)}
      >
        {children ?? name}
      </Name>
    </Tip>
  );
}

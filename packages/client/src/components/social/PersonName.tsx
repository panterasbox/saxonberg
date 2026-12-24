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
import { tokens } from "../ui";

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

/** The tints a person's initial disc takes, by their name (the social palette, every theme). */
const DISC_TINTS = ["teal", "amber", "violet", "sky", "rose", "emerald", "slate"] as const;

/** A name's tint: the same name, the same color, everywhere. */
export function tintOf(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return tokens.palette[DISC_TINTS[h % DISC_TINTS.length]!] ?? tokens.palette.neutral!;
}

const DiscShape = styled.span<{ $size: number; $tint: string }>`
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: ${(p) => p.$size}px;
  height: ${(p) => p.$size}px;
  border-radius: 50%;
  background: ${(p) => p.$tint};
  color: ${tokens.color.surfaceSunken};
  font-weight: 700;
  font-size: ${(p) => Math.round(p.$size * 0.45)}px;
  line-height: 1;
  user-select: none;
  &::before {
    content: attr(data-letter);
  }
`;

/**
 * ⭐ A person's disc (forums W12): the first letter of their name on their
 * color — where a line or a comment starts, and whose it is, at a glance.
 * Decorative: the name beside it is the words (the letter is drawn by CSS,
 * so it is never read out or copied).
 */
export function PersonDisc({ name, size = 32 }: { name: string; size?: number }): React.ReactElement {
  const letter = (name.trim().match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase();
  return (
    <DiscShape aria-hidden="true" data-disc="" data-letter={letter} $size={size} $tint={tintOf(name)} />
  );
}

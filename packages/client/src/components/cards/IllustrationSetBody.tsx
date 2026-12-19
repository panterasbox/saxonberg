/**
 * IllustrationSetBody — the `illustration-set` card (`illustrate --set
 * <path>`; the requirements' screen): a grid of every subject under a path,
 * each captioned with its pen and date; a subject with no image of its own
 * shown as a chip. Clicking one sends `illustrate <path>` — its card.
 */

import React from "react";
import styled from "styled-components";
import type { IllustrationSet } from "@saxonberg/types";
import { Illustration } from "../doc/Illustration";
import { tokens } from "../ui";

const Summary = styled.div`
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgDim};
  margin-bottom: ${tokens.space.sm};
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
  gap: ${tokens.space.md};
`;

const Tile = styled.button`
  font: inherit;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 0;
  border: none;
  background: transparent;
  color: ${tokens.color.fg};
  text-align: left;
  cursor: pointer;
  &:hover img,
  &:focus-visible img {
    outline: 1px solid ${tokens.color.accent};
    outline-offset: 1px;
  }
`;

const Title = styled.span`
  font-size: ${tokens.font.small};
`;

const Caption = styled.span`
  font-size: ${tokens.font.micro};
  color: ${tokens.color.fgMuted};
`;

/** A subject with no image of its own: its name on the paper, dashed — a chip, not a picture. */
const NoneOfItsOwn = styled.span`
  aspect-ratio: 1 / 1;
  display: grid;
  place-items: center;
  padding: ${tokens.space.xs};
  border: 1px dashed ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.sm};
  color: ${tokens.color.fgMuted};
  font-size: ${tokens.font.micro};
  text-align: center;
`;

export function IllustrationSetBody({
  set,
  onSendCommand,
  onCommandPreview,
}: {
  set: IllustrationSet;
  onSendCommand: (command: string) => void;
  onCommandPreview?: (command: string | null) => void;
}): React.ReactElement {
  return (
    <div data-testid="illustration-set-body">
      {set.lines[0] ? <Summary>{set.lines[0]}</Summary> : null}
      <Grid>
        {set.entries.map((e) => {
          const command = `illustrate ${e.path}`;
          return (
            <Tile
              key={e.path}
              type="button"
              data-testid="set-entry"
              data-path={e.path}
              aria-label={command}
              onClick={() => onSendCommand(command)}
              onMouseEnter={() => onCommandPreview?.(command)}
              onMouseLeave={() => onCommandPreview?.(null)}
            >
              {e.key ? (
                <Illustration imageKey={e.key} shape="square" line={false} loading="lazy" />
              ) : (
                <NoneOfItsOwn>no image of its own</NoneOfItsOwn>
              )}
              <Title>{e.title}</Title>
              {e.caption ? <Caption>{e.caption}</Caption> : null}
            </Tile>
          );
        })}
      </Grid>
    </div>
  );
}

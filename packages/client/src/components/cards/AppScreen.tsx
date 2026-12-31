/**
 * AppScreen — a screen of apps (the inbox build, D26): what the apps said, then
 * the apps, each a tile with its unread count. It draws a plain description
 * and names no thing it is shown on, so whatever shows apps can use it.
 *
 * Tapping a tile runs the command that opens the app. An app whose author named
 * none unfolds to what it gives to type, and tapping one of those puts it on the
 * command line. With no way to show it now, the reason and the fix are all there is.
 */

import React from "react";
import styled from "styled-components";
import type { AppScreen as Screen, AppTile } from "@saxonberg/types";
import { useStore } from "../../store/index";
import { tokens } from "../ui";
import { NoticeHeading, NoticeHeadingName, NoticeRows, NoticeSection, NoticeText, SideButton, previews } from "./NoticeRows";

/** The screen itself: set into the card, lit from its own ground. */
const Glass = styled.div`
  background: ${tokens.color.surfaceSunken};
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.md};
  padding: ${tokens.space.lg};
`;

const Carrier = styled.h3`
  margin: 0 0 ${tokens.space.md};
  font-family: ${tokens.font.serif};
  font-size: ${tokens.font.title};
  font-weight: 500;
  text-align: center;
  color: ${tokens.color.fgDim};
`;

const Refusal = styled.p`
  margin: 0;
  padding: ${tokens.space.lg} ${tokens.space.sm};
  font-size: ${tokens.font.body};
  line-height: 1.5;
  text-align: center;
  color: ${tokens.color.fg};
`;

const Tiles = styled.ul`
  list-style: none;
  margin: ${tokens.space.sm} 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(5rem, 1fr));
  gap: ${tokens.space.sm};
`;

const Tile = styled.button<{ $open: boolean }>`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${tokens.space.xs};
  width: 100%;
  min-height: 4.5rem;
  padding: ${tokens.space.sm} ${tokens.space.xs};
  font: inherit;
  font-size: ${tokens.font.micro};
  color: ${tokens.color.fg};
  border: 1px solid ${(p) => (p.$open ? tokens.color.fgEmphasis : "transparent")};
  border-radius: ${tokens.radius.sm};
  background: transparent;
  cursor: pointer;
  &:hover:not(:disabled) {
    background: ${tokens.color.surfaceAlt};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
    outline-offset: -2px;
  }
  &:disabled {
    cursor: default;
  }
`;

/** An app's mark is its initial: a shipped app and anybody's own look alike. */
const Mark = styled.span<{ $off: boolean }>`
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: ${tokens.radius.sm};
  background: ${tokens.color.primary};
  color: ${tokens.color.onField};
  font-family: ${tokens.font.engraved};
  font-size: ${tokens.font.prose};
  opacity: ${(p) => (p.$off ? 0.45 : 1)};
`;

const Label = styled.span`
  max-width: 100%;
  line-height: 1.25;
  text-align: center;
  overflow-wrap: anywhere;
`;

const Lapsed = styled.span`
  color: ${tokens.color.warning};
`;

const Count = styled.span`
  position: absolute;
  top: ${tokens.space.xs};
  left: calc(50% + 0.75rem);
  min-width: 1.125rem;
  padding: 0 0.25rem;
  border-radius: 999px;
  background: ${tokens.color.fgEmphasis};
  color: ${tokens.color.onAccent};
  font-size: ${tokens.font.micro};
  font-weight: 700;
  line-height: 1.125rem;
  text-align: center;
`;

const Commands = styled.ul`
  list-style: none;
  grid-column: 1 / -1;
  margin: 0;
  padding: ${tokens.space.xs} 0;
  border-top: 1px solid ${tokens.color.borderMuted};
  border-bottom: 1px solid ${tokens.color.borderMuted};
`;

const Command = styled.button`
  display: grid;
  grid-template-columns: minmax(5rem, max-content) 1fr;
  column-gap: ${tokens.space.lg};
  align-items: baseline;
  width: 100%;
  padding: ${tokens.space.sm};
  font: inherit;
  font-size: ${tokens.font.small};
  text-align: left;
  border: none;
  background: transparent;
  color: ${tokens.color.fgDim};
  cursor: pointer;
  code {
    font-family: ${tokens.font.mono};
    color: ${tokens.color.fg};
  }
  &:hover {
    background: ${tokens.color.surfaceAlt};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
    outline-offset: -2px;
  }
  @media (pointer: coarse) {
    min-height: 44px;
  }
`;

export interface AppScreenProps {
  screen: Screen;
  /** What is said when the apps have said nothing. */
  empty: string;
  onSendCommand: (command: string) => void;
  onCommandPreview?: (command: string | null) => void;
}

export function AppScreen({ screen, empty, onSendCommand, onCommandPreview }: AppScreenProps): React.ReactElement {
  const [unfolded, setUnfolded] = React.useState<string | null>(null);
  const seed = useStore((s) => s.seedPrimaryDraft);
  if (screen.refusal !== undefined) {
    return (
      <Glass data-testid="app-screen">
        <Refusal data-testid="app-screen-refusal">
          <NoticeText text={screen.refusal} />
        </Refusal>
      </Glass>
    );
  }
  const tile = (app: AppTile): React.ReactElement => {
    const open = unfolded === app.name;
    // An app that opens by nothing and gives nothing to type is only a name.
    const idle = app.opens === undefined && app.commands.length === 0;
    return (
      <React.Fragment key={app.name}>
        <li>
          <Tile
            type="button"
            $open={open}
            disabled={idle}
            data-testid="app-tile"
            data-app={app.name}
            {...(app.opens === undefined && !idle ? { "aria-expanded": open } : {})}
            onClick={() => (app.opens !== undefined ? onSendCommand(app.opens) : setUnfolded(open ? null : app.name))}
            {...(app.opens !== undefined ? previews(app.opens, onCommandPreview) : {})}
          >
            <Mark $off={app.lapsed === true} aria-hidden="true">
              {app.name.charAt(0).toUpperCase()}
            </Mark>
            <Label>{app.name}</Label>
            {app.lapsed === true ? <Lapsed>lapsed</Lapsed> : null}
            {app.unread > 0 ? <Count data-testid="app-unread">{app.unread}</Count> : null}
          </Tile>
        </li>
        {open ? (
          <Commands as="li" data-testid="app-commands">
            {app.commands.map((c) => (
              <Command
                key={c.verb}
                type="button"
                data-testid={`app-command-${c.verb}`}
                onClick={() => seed(`${c.verb} `)}
                {...previews(`${c.verb} `, onCommandPreview)}
              >
                <code>{c.verb}</code>
                <span>{c.description}</span>
              </Command>
            ))}
          </Commands>
        ) : null}
      </React.Fragment>
    );
  };
  return (
    <Glass data-testid="app-screen">
      {screen.heading !== undefined ? <Carrier data-testid="app-screen-heading">{screen.heading}</Carrier> : null}
      <NoticeRows
        entries={screen.entries}
        readsAll={screen.readsAll}
        empty={empty}
        onSendCommand={onSendCommand}
        {...(onCommandPreview ? { onCommandPreview } : {})}
      />
      <NoticeSection>
        <NoticeHeading>
          <NoticeHeadingName>Apps</NoticeHeadingName>
          <SideButton
            type="button"
            data-testid="get-apps"
            onClick={() => onSendCommand(screen.more)}
            {...previews(screen.more, onCommandPreview)}
          >
            Get apps
          </SideButton>
        </NoticeHeading>
        <Tiles data-testid="app-tiles">{screen.apps.map(tile)}</Tiles>
      </NoticeSection>
    </Glass>
  );
}

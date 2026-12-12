/**
 * GovernRail — the Govern screen's rail, the tree (floor S19): the floor
 * (its docket), the houses, the election, the laws (each law's subject,
 * under the floor) and the rooms the viewer may read — each with the path
 * or the command that names it, so the rail and the terminal name a page
 * the same way.
 *
 * ⭐ Nothing here is a list of the screen's own: the laws are the subjects
 * under `/compact/legislature/floor` this viewer may read (the forum
 * source's `subjects` scope, the same records the chat mode's rail shows),
 * and a room is a house's room (`FloorApi.chambers`) that is among them.
 * A bill's own subject sits under its law or the floor and is opened from
 * its bill, so it is not a law.
 */

import React from "react";
import styled from "styled-components";
import type { ForumSubjectRecord } from "@saxonberg/types";
import { useStore } from "../../store/index";
import { tokens } from "../ui";
import { COMPACT_QUERY } from "../../lib/style/useIsCompact";
import { useFloor } from "./useFloor";
import type { GovernStagePage } from "./GovernPage";
import { FLOOR_SUBJECT, cmd } from "./floorWords";
import type { Preview, Send } from "./GovernParts";

const Rail = styled.nav`
  display: flex;
  flex-direction: column;
  min-width: 14rem;
  overflow-y: auto;
  padding: ${tokens.space.sm} 0;
  @media ${COMPACT_QUERY} {
    min-width: 0;
    width: 100%;
  }
`;

const Head = styled.div`
  font-family: ${tokens.font.engraved};
  font-size: ${tokens.font.label};
  letter-spacing: 0.19em;
  text-transform: uppercase;
  color: ${tokens.color.sectionLabel};
  padding: ${tokens.space.sm} ${tokens.space.md} ${tokens.space.xs};
`;

const Item = styled.button<{ $on: boolean }>`
  appearance: none;
  text-align: left;
  background: ${(p) => (p.$on ? tokens.color.surfaceAlt : "transparent")};
  border: none;
  border-left: 2px solid ${(p) => (p.$on ? tokens.color.accent : "transparent")};
  color: ${tokens.color.fg};
  font: inherit;
  cursor: pointer;
  padding: ${tokens.space.xs} ${tokens.space.md} ${tokens.space.xs} calc(${tokens.space.md} + 0.75rem);
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-height: 2rem;
  &:hover {
    background: ${tokens.color.actionBgHover};
  }
`;

const Name = styled.span`
  font-size: ${tokens.font.body};
`;

/** The path or command that names the page — how the terminal reaches it. */
const Names = styled.span`
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgMuted};
  overflow-wrap: anywhere;
`;

/** Is `s` a law's subject — directly under the floor, and not a bill's? */
export function isLawSubject(s: ForumSubjectRecord): boolean {
  if (!s.path.startsWith(`${FLOOR_SUBJECT}/`)) return false;
  const rest = s.path.slice(FLOOR_SUBJECT.length + 1);
  return !rest.includes("/") && !/^bill-\d+$/.test(rest);
}

function samePage(a: GovernStagePage, b: GovernStagePage): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export interface GovernRailProps {
  subjects: readonly ForumSubjectRecord[];
  onSend: Send;
  onPreview: Preview;
  /** A page was picked (the phone closes its menu). */
  onPicked?: () => void;
}

export function GovernRail({ subjects, onSend, onPreview, onPicked }: GovernRailProps): React.ReactElement {
  const page = useStore((s) => s.governView.page);
  const setView = useStore((s) => s.setGovernView);
  const chambers = useFloor({ scope: "chamber" });
  const readable = React.useMemo(() => new Map(subjects.map((s) => [s.path, s])), [subjects]);
  const laws = React.useMemo(
    () => subjects.filter(isLawSubject).sort((a, b) => a.title.localeCompare(b.title)),
    [subjects],
  );
  // ⭐ The houses are the body's (bodies W9): the chambers the floor answers, in its order.
  const houses = chambers?.scope === "chamber" ? chambers.chambers : [];
  const rooms =
    chambers?.scope === "chamber"
      ? chambers.chambers
          .map((c) => (c.room !== null ? readable.get(c.room.path) : undefined))
          .filter((s): s is ForumSubjectRecord => s !== undefined)
      : [];

  const go = (next: GovernStagePage): void => {
    setView({ page: next });
    // A subject's chat is the terminal's: point it there, the chat mode's act.
    if (next.kind === "subject") {
      const s = readable.get(next.path);
      if (s?.surfaces.includes("open-chat") || s?.surfaces.includes("ordered-chat")) onSend(cmd.chat(next.path));
    }
    onPreview(null);
    onPicked?.();
  };

  const item = (key: string, label: string, names: string, next: GovernStagePage): React.ReactElement => (
    <Item
      key={key}
      type="button"
      data-govern={key}
      $on={samePage(page, next)}
      aria-current={samePage(page, next) ? "page" : undefined}
      onClick={() => go(next)}
      onMouseEnter={() => onPreview(names.startsWith("/") ? null : names)}
      onMouseLeave={() => onPreview(null)}
    >
      <Name>{label}</Name>
      <Names>{names}</Names>
    </Item>
  );

  const subjectItem = (s: ForumSubjectRecord): React.ReactElement =>
    item(s.path, s.title, s.path, { kind: "subject", path: s.path });

  return (
    <Rail data-testid="govern-rail" aria-label="Govern">
      <Head>The floor</Head>
      {item("docket", "docket", cmd.docket(), { kind: "docket" })}
      <Head>Houses</Head>
      {houses.map((c) => item(`house-${c.house}`, c.house, cmd.chamber(c.key), { kind: "house", house: c.house, key: c.key }))}
      <Head>Election</Head>
      {item("elections", "Speakers", cmd.elections(), { kind: "elections" })}
      <Head>Laws</Head>
      {laws.map(subjectItem)}
      <Head>Rooms</Head>
      {rooms.map(subjectItem)}
    </Rail>
  );
}

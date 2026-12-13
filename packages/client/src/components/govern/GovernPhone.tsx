/**
 * GovernPhone — the Govern screen on a phone (floor S19): the stage alone,
 * the rail as a menu (a drawer, opened by the page's own name), and the
 * opened bill full screen over it. The terminal keeps its strip and the
 * command bar below, as every phone mode does (`PhoneShell`).
 */

import React from "react";
import styled from "styled-components";
import { useStore } from "../../store/index";
import { tokens } from "../ui";
import { PhoneDrawer } from "../phone/PhoneDrawer";
import { useSubjectRail } from "../social/SubjectRail";
import { GovernRail } from "./GovernRail";
import { GovernPage, type GovernStagePage } from "./GovernPage";
import { BillPanel } from "./BillPanel";
import { useFloor, useWithin } from "./useFloor";
import { seatsTitle } from "./floorWords";
import type { Preview, Send } from "./GovernParts";

const Region = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
`;

const MenuButton = styled.button`
  flex: none;
  font: inherit;
  font-size: ${tokens.font.small};
  min-height: 36px;
  text-align: left;
  padding: 0 ${tokens.space.md};
  background: transparent;
  border: none;
  border-bottom: 1px solid ${tokens.color.borderMuted};
  color: ${tokens.color.fgMuted};
`;

/** The bill, full screen: above everything but the chrome. */
const Sheet = styled.div`
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  background: ${tokens.color.surface};
  overflow-y: auto;
`;

/** The page's own name — what the menu button reads (the elections by the body's seats' title, plural — D167). */
function nameOf(page: GovernStagePage, titleOf: (path: string) => string, seats: string): string {
  switch (page.kind) {
    case "docket":
      return "docket";
    case "house":
      return page.house;
    case "elections":
      return seats;
    case "subject":
      return titleOf(page.path);
  }
}

export function GovernPhone({ onSend, onPreview }: { onSend: Send; onPreview: Preview }): React.ReactElement {
  const subjects = useSubjectRail();
  const page = useStore((s) => s.governView.page);
  const bill = useStore((s) => s.governView.bill);
  const [menu, setMenu] = React.useState(false);
  const titleOf = (path: string): string => subjects.find((s) => s.path === path)?.title ?? path;
  // The body's houses, for its seats' title (bodies D157: the body the screen shows).
  const chambers = useFloor({ scope: "chamber", ...useWithin() });
  const seat = chambers?.scope === "chamber" ? chambers.chambers[0]?.seat : undefined;
  const many = chambers?.scope === "chamber" && chambers.chambers.length > 1;
  const seats = seat === undefined ? "" : many ? seatsTitle(seat) : seat;
  return (
    <>
      <MenuButton type="button" data-testid="govern-menu" onClick={() => setMenu(true)}>
        ‹ {nameOf(page, titleOf, seats)}
      </MenuButton>
      <Region data-testid="govern-stage">
        <GovernPage subjects={subjects} onSend={onSend} onPreview={onPreview} />
      </Region>
      {menu ? (
        <PhoneDrawer side="left" label="Govern" onClose={() => setMenu(false)}>
          <GovernRail subjects={subjects} onSend={onSend} onPreview={onPreview} onPicked={() => setMenu(false)} />
        </PhoneDrawer>
      ) : null}
      {bill !== null ? (
        <Sheet data-testid="bill-sheet">
          <BillPanel n={bill} subjects={subjects} onSend={onSend} onPreview={onPreview} />
        </Sheet>
      ) : null}
    </>
  );
}

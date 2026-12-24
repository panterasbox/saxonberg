/**
 * PostPhone — Post mode on a phone (forums D24): the page alone, the board
 * list as a drawer opened by the place's own name, as Govern's phone does.
 * The terminal keeps its strip and the command bar below (`PhoneShell`).
 */

import React from "react";
import styled from "styled-components";
import { useStore } from "../../store/index";
import { tokens } from "../ui";
import { PhoneDrawer } from "../phone/PhoneDrawer";
import { useSubjectRail } from "../social/SubjectRail";
import { PostBoardList, PostPage, placeName } from "./PostPage";

type Send = (command: string) => void;
type Preview = (command: string | null) => void;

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

export function PostPhone({ onSend, onPreview }: { onSend: Send; onPreview: Preview }): React.ReactElement {
  const subjects = useSubjectRail();
  const place = useStore((s) => s.postView.place);
  const browsing = useStore((s) => s.postView.browsing === true);
  const [menu, setMenu] = React.useState(false);
  return (
    <>
      <MenuButton type="button" data-testid="post-menu" onClick={() => setMenu(true)}>
        ‹ {placeName(place, browsing)}
      </MenuButton>
      <Region data-testid="post-stage">
        <PostPage subjects={subjects} onSend={onSend} onPreview={onPreview} />
      </Region>
      {menu ? (
        <PhoneDrawer side="left" label="Post" onClose={() => setMenu(false)}>
          <PostBoardList subjects={subjects} onPicked={() => setMenu(false)} />
        </PhoneDrawer>
      ) : null}
    </>
  );
}

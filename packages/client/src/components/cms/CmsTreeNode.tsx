/**
 * CmsTreeNode — one expandable node in the CMS explorer tree.
 *
 * Folders carry a chevron and lazy-load their children on first expand
 * (`cmsExpand` → REST `listTree`, cached in the store). Leaves are
 * clickable and open in the editor (`cmsOpen` → REST `read`). A node
 * recurses through its cached children when expanded — depth comes from
 * the data, not a fixed level. Themed strictly via `tokens`.
 */

import React from "react";
import styled from "styled-components";
import type { CmsTreeEntry } from "@saxonberg/types";
import { useStore } from "../../store/index";
import { cmsNodeKey } from "../../store/cmsSlice";
import { tokens } from "../ui";
import { Tip } from "../tooltip/Tip";
import { hoverDoc } from "../doc/docs";

const Row = styled.button<{ $active: boolean; $depth: number }>`
  display: flex;
  align-items: center;
  gap: ${tokens.space.xs};
  width: 100%;
  text-align: left;
  background: ${(p) => (p.$active ? tokens.color.surfaceAlt : "transparent")};
  border: none;
  color: ${tokens.color.fg};
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
  padding: ${tokens.space.xs} ${tokens.space.sm};
  padding-left: ${(p) => `calc(${tokens.space.sm} + ${p.$depth} * 0.85rem)`};
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  &:hover {
    background: ${tokens.color.actionBgHover};
  }
`;

const Chevron = styled.span<{ $open: boolean }>`
  display: inline-block;
  width: 0.8rem;
  color: ${tokens.color.fgMuted};
  transform: rotate(${(p) => (p.$open ? "90deg" : "0deg")});
  transition: transform 0.1s ease;
`;

const Glyph = styled.span`
  width: 0.8rem;
  color: ${tokens.color.fgMuted};
`;

const Naming = styled.form<{ $depth: number }>`
  display: flex;
  gap: ${tokens.space.xs};
  padding: ${tokens.space.xs} ${tokens.space.sm};
  padding-left: ${(p) => `calc(${tokens.space.sm} + ${p.$depth} * 0.85rem)`};
`;

const NameField = styled.input`
  flex: 1;
  min-width: 0;
  padding: ${tokens.space.xs} ${tokens.space.sm};
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.md};
  color: ${tokens.color.fg};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
`;

/** ⭐ In a folder the reader may save in: name a new text, and its head opens to be written. */
function NewText({ folder, depth }: { folder: string; depth: number }): React.ReactElement | null {
  const cmsNewText = useStore((s) => s.cmsNewText);
  const [title, setTitle] = React.useState<string | null>(null);
  // Inside a text there are its parts, not another text.
  if (folder.split("/").slice(0, -1).includes("texts")) return null;
  if (title === null) {
    return (
      <Tip tip={hoverDoc(`Start a text in ${folder}`)}>
        <Row type="button" $active={false} $depth={depth} data-testid={`cms-new-text-${folder}`} onClick={() => setTitle("")}>
          <Glyph aria-hidden="true">+</Glyph>
          <span>New text</span>
        </Row>
      </Tip>
    );
  }
  return (
    <Naming
      $depth={depth}
      onSubmit={(e) => {
        e.preventDefault();
        void cmsNewText(folder, title).then((opened) => {
          if (opened) setTitle(null);
        });
      }}
    >
      <NameField
        autoFocus
        aria-label="What is it called?"
        placeholder="What is it called?"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setTitle(null);
        }}
      />
    </Naming>
  );
}

export interface CmsTreeNodeProps {
  entry: CmsTreeEntry;
  depth: number;
}

export const CmsTreeNode: React.FC<CmsTreeNodeProps> = ({ entry, depth }) => {
  const key = cmsNodeKey(entry.backend, entry.path);
  const expanded = useStore((s) => s.cms.expanded[key] ?? false);
  const children = useStore((s) => s.cms.children[key]);
  const writable = useStore((s) => s.cms.writable[key] ?? false);
  const openLeaf = useStore((s) => s.cms.open);
  const selected = useStore((s) => s.cms.selected);
  const cmsExpand = useStore((s) => s.cmsExpand);
  const cmsOpen = useStore((s) => s.cmsOpen);

  const isFolder = entry.kind === "folder";
  const isActiveLeaf =
    (openLeaf?.backend === entry.backend &&
      openLeaf?.path === entry.path) ||
    // ⭐ A folder `cms <path>` opened on is selected too.
    (selected?.backend === entry.backend && selected?.path === entry.path);

  // ⭐ A folder with a version is a document as well (a text's head, over its
  // parts): it unfolds and opens.
  const onClick = () => {
    if (isFolder) void cmsExpand(entry.backend, entry.path);
    if (!isFolder || (entry.version !== undefined && !expanded)) void cmsOpen(entry.backend, entry.path);
  };

  return (
    <>
      <Tip tip={hoverDoc(entry.path)}><Row
        $active={isActiveLeaf}
        aria-current={isActiveLeaf ? "true" : undefined}
        data-testid={`cms-node-${entry.backend}:${entry.path}`}
        $depth={depth}
        onClick={onClick}
      >
        {isFolder ? (
          <Chevron $open={expanded} aria-hidden="true">
            ▶
          </Chevron>
        ) : (
          <Glyph aria-hidden="true">·</Glyph>
        )}
        <span>{entry.name}</span>
      </Row></Tip>
      {isFolder && expanded && writable && entry.backend === "document" && <NewText folder={entry.path} depth={depth + 1} />}
      {isFolder &&
        expanded &&
        (children ?? []).map((child) => (
          <CmsTreeNode
            key={cmsNodeKey(child.backend, child.path)}
            entry={child}
            depth={depth + 1}
          />
        ))}
    </>
  );
};

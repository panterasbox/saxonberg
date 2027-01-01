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
import { cmsLeafOf, cmsNodeKey } from "../../store/cmsSlice";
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

const Form = styled.form<{ $depth: number }>`
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.xs};
  padding: ${tokens.space.xs} ${tokens.space.sm};
  padding-left: ${(p) => `calc(${tokens.space.sm} + ${p.$depth} * 0.85rem)`};
`;

const Field = styled.label`
  display: grid;
  grid-template-columns: 3.5rem 1fr;
  align-items: center;
  gap: ${tokens.space.xs};
  color: ${tokens.color.fgMuted};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
`;

const Input = styled.input`
  min-width: 0;
  padding: ${tokens.space.xs} ${tokens.space.sm};
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.md};
  color: ${tokens.color.fg};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
`;

const Make = styled.button`
  align-self: flex-end;
  padding: ${tokens.space.xs} ${tokens.space.lg};
  background: ${tokens.color.primary};
  border: none;
  border-radius: ${tokens.radius.md};
  color: ${tokens.color.fg};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
  cursor: pointer;

  &:hover:not(:disabled) {
    background: ${tokens.color.primaryHover};
  }

  &:disabled {
    background: ${tokens.color.actionBg};
    color: ${tokens.color.fgMuted};
    cursor: default;
  }
`;

/**
 * ⭐ In a folder the reader may save in: the form a new document is made from.
 * It asks for everything that is not the body — the folder (this one, until
 * they say another), the name and the kind — and opens nothing until all three
 * are given.
 */
function NewDocument({ folder, depth }: { folder: string; depth: number }): React.ReactElement {
  const kinds = useStore((s) => s.cms.kinds);
  const cmsLoadKinds = useStore((s) => s.cmsLoadKinds);
  const cmsNewDocument = useStore((s) => s.cmsNewDocument);
  const [open, setOpen] = React.useState(false);
  const [where, setWhere] = React.useState(folder);
  const [name, setName] = React.useState("");
  const [kindName, setKindName] = React.useState("");
  const kind = kinds?.find((k) => k.name === kindName);
  const filled = where.trim().startsWith("/") && cmsLeafOf(name) !== "" && kind !== undefined;
  const close = (): void => {
    setOpen(false);
    setWhere(folder);
    setName("");
    setKindName("");
  };

  // The form opens at the foot of a long tree: all of it is brought into view, its button too.
  const form = React.useRef<HTMLFormElement>(null);
  React.useEffect(() => {
    if (open) form.current?.scrollIntoView?.({ block: "nearest" });
  }, [open]);

  if (!open) {
    return (
      <Tip tip={hoverDoc(`Start a document in ${folder}`)}>
        <Row
          type="button"
          $active={false}
          $depth={depth}
          data-testid={`cms-new-document-${folder}`}
          onClick={() => {
            setOpen(true);
            void cmsLoadKinds();
          }}
        >
          <Glyph aria-hidden="true">+</Glyph>
          <span>New document</span>
        </Row>
      </Tip>
    );
  }
  return (
    <Form
      ref={form}
      $depth={depth}
      aria-label="New document"
      onSubmit={(e) => {
        e.preventDefault();
        if (!filled) return;
        void cmsNewDocument(where, name, kind).then((opened) => {
          if (opened) close();
        });
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <Field>
        Folder
        <Input value={where} onChange={(e) => setWhere(e.target.value)} />
      </Field>
      <Field>
        Name
        <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field>
        Kind
        <Input as="select" value={kindName} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setKindName(e.target.value)}>
          <option value="" />
          {(kinds ?? []).map((k) => (
            <option key={k.name} value={k.name}>
              {k.title}
            </option>
          ))}
        </Input>
      </Field>
      <Make type="submit" disabled={!filled}>
        New document
      </Make>
    </Form>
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
      {isFolder && expanded && writable && entry.backend === "document" && <NewDocument folder={entry.path} depth={depth + 1} />}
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

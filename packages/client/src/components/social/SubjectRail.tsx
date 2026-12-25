/**
 * SubjectRail — the subjects a viewer may read, as a tree by path.
 *
 * ⭐⭐ **A subject is a place to talk, kept at a path like any paper**
 * (the floor build, D18): its path is its identity, its readers are the
 * path's, and the surfaces it lights up (boards, a chat) are one record.
 * The client used to know only *boards*, and a board is one surface of a
 * subject — so a subject lighting two boards and a chat appeared as three
 * unrelated things.
 *
 * ⭐ **The rail is the tree.** A subject sits under the nearest subject
 * above it (`parent`, the server's answer from the paths it may read): a
 * law's subject under the floor, a bill under its law, a promoted thread
 * under the subject it was forked from. A subject whose parent this
 * viewer cannot read is a root — dropping it would hide a subject the
 * readers check already allowed.
 *
 * The rail is live: it rides the `subjects` forum subscription, so a
 * subject appearing or a surface lighting up moves it without a reload.
 */

import React from "react";
import styled from "styled-components";
import type { ForumSubjectRecord, SubjectSurfaceName } from "@saxonberg/types";
import { useStore } from "../../store";
import {
  asSubjects,
  subscribeForumScope,
  unsubscribeForumScope,
} from "../../store/forumActions";
import { tokens } from "../ui";
import { COMPACT_QUERY } from "../../lib/style/useIsCompact";
import { SURFACE_CHIP, SURFACE_HUE } from "./surfaces";
import { Tip } from "../tooltip/Tip";
import { hoverDoc } from "../doc/docs";

const Rail = styled.nav`
  display: flex;
  flex-direction: column;
  min-width: 14rem;
  max-width: 18rem;
  border-right: 1px solid ${tokens.color.border};
  overflow-y: auto;
  padding: ${tokens.space.sm} 0;

  /*
   * ⚠ On a phone the rail OWNS the screen (see SubjectShell's
   * master-detail switch), so the desktop width bounds have to lift —
   * otherwise it keeps its 18rem cap and leaves dead space beside it.
   */
  @media ${COMPACT_QUERY} {
    min-width: 0;
    max-width: none;
    width: 100%;
    border-right: none;
  }
`;

const Label = styled.div`
  font-family: ${tokens.font.engraved};
  font-size: ${tokens.font.label};
  letter-spacing: 0.19em;
  text-transform: uppercase;
  color: ${tokens.color.sectionLabel};
  padding: 0 ${tokens.space.md} ${tokens.space.xs};
`;

const Row = styled.button<{ $on: boolean; $depth: number }>`
  appearance: none;
  text-align: left;
  background: ${(p) => (p.$on ? tokens.color.surfaceAlt : "transparent")};
  border: none;
  border-left: 2px solid
    ${(p) => (p.$on ? tokens.color.accent : "transparent")};
  color: ${tokens.color.fg};
  font: inherit;
  cursor: pointer;
  padding: ${tokens.space.xs} ${tokens.space.md} ${tokens.space.xs}
    calc(${tokens.space.md} + ${(p) => p.$depth}rem);
  display: flex;
  flex-direction: column;
  gap: 2px;
  &:hover {
    background: ${tokens.color.actionBgHover};
  }
`;

const TitleLine = styled.span`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: ${tokens.space.sm};
`;

/**
 * The open-objection count. ⚠ Rendered only when non-zero: a `0` badge
 * beside every subject would read as a score, and this is a queue.
 */
const OpenCount = styled.span`
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
  color: ${tokens.color.danger};
`;

/** The subject's path — how every command names it. */
const PathLine = styled.span`
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgMuted};
  overflow-wrap: anywhere;
`;

const Chips = styled.span`
  display: flex;
  gap: 3px;
`;

const Chip = styled.span<{ $hue: string }>`
  font-family: ${tokens.font.mono};
  font-size: 0.62rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: ${(p) => p.$hue};
  border: 1px solid currentColor;
  border-radius: 2px;
  padding: 0 3px;
  opacity: 0.85;
`;

const Note = styled.p`
  color: ${tokens.color.fgMuted};
  font-size: ${tokens.font.small};
  padding: ${tokens.space.sm} ${tokens.space.md};
  margin: 0;
`;

export interface SubjectRailProps {
  selectedId: string | null;
  onSelect: (subject: ForumSubjectRecord) => void;
}

/**
 * ⭐ ONE `subjects` subscription for every component that reads the set
 * (forums W12c): Chat mounted three readers (the list, the page, the dock's
 * shell), each its own subscription, and the server built the same
 * snapshot three times over before the list could show. Held while any
 * reader is mounted; the last one out lets it go.
 */
const sharedSubjects: { id: string | null; holders: number } = { id: null, holders: 0 };

function holdSubjects(): string {
  sharedSubjects.holders += 1;
  if (sharedSubjects.id === null) sharedSubjects.id = subscribeForumScope({ kind: "subjects", id: "" });
  return sharedSubjects.id;
}

function releaseSubjects(): void {
  sharedSubjects.holders = Math.max(0, sharedSubjects.holders - 1);
  if (sharedSubjects.holders > 0 || sharedSubjects.id === null) return;
  const id = sharedSubjects.id;
  sharedSubjects.id = null;
  unsubscribeForumScope(id);
}

/**
 * Subscribe to the subject set for as long as the rail is mounted.
 * Returns the live records.
 *
 * ⚠ Exported so the shell can hold the subscription at ITS level when
 * the rail is disclosed rather than always-on (a phone). A subscription
 * that lives and dies with a collapsed rail would leave the header with
 * no subject to describe.
 */
export function useSubjectRail(): ForumSubjectRecord[] {
  const [subId, setSubId] = React.useState<string | null>(() => sharedSubjects.id);
  React.useEffect(() => {
    const id = holdSubjects();
    setSubId(id);
    return () => releaseSubjects();
  }, []);
  const records = useStore((s) => (subId ? s.forumRecords[subId] : undefined));
  return React.useMemo(() => asSubjects(records), [records]);
}

/** One rail row: a subject and how deep it sits in the tree. */
export interface RailRow {
  subject: ForumSubjectRecord;
  depth: number;
}

/**
 * Order the rail as a tree: roots by path, each followed by its children
 * (by path), depth first. A subject's parent is the record's `parent`; one
 * whose parent is not among the records is a root.
 */
export function orderSubjects(
  subjects: readonly ForumSubjectRecord[],
): RailRow[] {
  const byPath = new Set(subjects.map((s) => s.path));
  const children = new Map<string, ForumSubjectRecord[]>();
  const roots: ForumSubjectRecord[] = [];
  for (const s of subjects) {
    if (s.parent !== null && byPath.has(s.parent)) {
      const list = children.get(s.parent) ?? [];
      list.push(s);
      children.set(s.parent, list);
    } else {
      roots.push(s);
    }
  }
  const byPathOrder = (a: ForumSubjectRecord, b: ForumSubjectRecord) =>
    a.path.localeCompare(b.path);
  const out: RailRow[] = [];
  const walk = (s: ForumSubjectRecord, depth: number): void => {
    out.push({ subject: s, depth });
    for (const kid of [...(children.get(s.path) ?? [])].sort(byPathOrder)) {
      walk(kid, depth + 1);
    }
  };
  for (const r of [...roots].sort(byPathOrder)) walk(r, 0);
  return out;
}

/** The part of a path below its parent's — what a nested row is called. */
function leafOf(row: RailRow): string {
  const { path, parent } = row.subject;
  if (row.depth === 0 || parent === null) return path;
  return path.startsWith(`${parent}/`) ? path.slice(parent.length + 1) : path;
}

export const SubjectRail: React.FC<SubjectRailProps> = ({
  selectedId,
  onSelect,
}) => {
  const subjects = useSubjectRail();
  const ordered = React.useMemo(() => orderSubjects(subjects), [subjects]);

  return (
    <Rail data-testid="subject-rail" aria-label="Subjects">
      <Label>Subjects</Label>
      {ordered.length === 0 && (
        <Note>
          No subjects you can see yet. Make one with{" "}
          <code>subject make &lt;name&gt;</code>.
        </Note>
      )}
      {ordered.map((row) => {
        const s = row.subject;
        return (
          <Row
            key={s.path}
            data-subject={s.path}
            $on={s.path === selectedId}
            $depth={row.depth}
            onClick={() => onSelect(s)}
          >
            <TitleLine>
              <span>{s.title}</span>
              {s.openObjections > 0 && (
                <Tip tip={hoverDoc("objections with nothing answering them")}><OpenCount>
                  {s.openObjections}
                </OpenCount></Tip>
              )}
            </TitleLine>
            <PathLine>{row.depth === 0 ? s.path : `…/${leafOf(row)}`}</PathLine>
            <Chips>
              {s.surfaces.map((surface: SubjectSurfaceName) => (
                <Chip key={surface} $hue={SURFACE_HUE[surface]}>
                  {SURFACE_CHIP[surface]}
                </Chip>
              ))}
            </Chips>
          </Row>
        );
      })}
      <Note>
        A subject is a place to talk, kept at a path like any paper; whoever
        holds the path keeps the subject; posts are its record.
      </Note>
    </Rail>
  );
};

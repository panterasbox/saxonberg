/**
 * CmsExplorer — the multi-root CMS tree, with the search box on top.
 *
 * Three fixed top-level roots, listed independently (no merged namespace —
 * see docs/subsystems/cms.md): "content" (`{backend:'content'}`, templates),
 * "source" (`{backend:'source'}`, engine TS), and "documents"
 * (`{backend:'document'}`, the owned-JSON store — scripts + future kinds).
 * Each is a synthetic folder {@link CmsTreeEntry} the recursive
 * {@link CmsTreeNode} expands the same way as any other folder, so the
 * lazy-load + cache path is uniform from the roots down. Themed via `tokens`.
 *
 * ⭐ The search box (cms D2) asks the server for every readable path that
 * holds the query, in all three trees, and shows them grouped by tree — a
 * tree with no match as `(none)`. A result opens in place on a click.
 */

import React from "react";
import styled from "styled-components";
import type { CmsBackend, CmsTreeEntry } from "@saxonberg/types";
import { CmsTreeNode } from "./CmsTreeNode";
import { useStore } from "../../store/index";
import { tokens } from "../ui";

const ROOTS: CmsTreeEntry[] = [
  { backend: "content", path: "/", name: "content", kind: "folder" },
  { backend: "source", path: "/", name: "source", kind: "folder" },
  { backend: "document", path: "/", name: "documents", kind: "folder" },
];

/** The search's groups, in the order the results print them. */
const GROUPS: ReadonlyArray<{ backend: CmsBackend; label: string }> = [
  { backend: "content", label: "content" },
  { backend: "document", label: "documents" },
  { backend: "source", label: "source" },
];

/** How long the box waits after a keystroke before it asks. */
const SEARCH_DELAY_MS = 250;

// A plain block scroll container — NOT a flex column. Rows are a flat
// fragment of <button>s, so as flex children they would all flex-shrink to
// fit the panel height and overlap on long listings; as block children they
// keep their natural height and the panel scrolls instead.
const Panel = styled.div`
  height: 100%;
  overflow-y: auto;
  background: ${tokens.color.surfaceMuted};
  border-right: 1px solid ${tokens.color.borderMuted};
`;

const Heading = styled.div`
  position: sticky;
  top: 0;
  z-index: 1;
  padding: ${tokens.space.sm} ${tokens.space.md};
  color: ${tokens.color.fgMuted};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.micro};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  background: ${tokens.color.surfaceMuted};
  border-bottom: 1px solid ${tokens.color.borderMuted};
`;

const SearchBox = styled.input`
  display: block;
  box-sizing: border-box;
  width: 100%;
  margin-top: ${tokens.space.xs};
  padding: ${tokens.space.xs} ${tokens.space.sm};
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.md};
  color: ${tokens.color.fg};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
  text-transform: none;
  letter-spacing: normal;
`;

const Results = styled.div`
  padding: ${tokens.space.xs} 0;
  border-bottom: 1px solid ${tokens.color.borderMuted};
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
`;

const Group = styled.div`
  display: grid;
  grid-template-columns: 5.5rem 1fr;
  padding: 0 ${tokens.space.sm};
`;

const GroupLabel = styled.span`
  color: ${tokens.color.fgMuted};
`;

const Paths = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

const Hit = styled.button`
  text-align: left;
  background: transparent;
  border: none;
  padding: 0;
  color: ${tokens.color.fg};
  font: inherit;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  &:hover {
    background: ${tokens.color.actionBgHover};
  }
`;

const None = styled.span`
  color: ${tokens.color.fgMuted};
`;

const NoMatch = styled.div`
  padding: ${tokens.space.xs} ${tokens.space.sm};
  color: ${tokens.color.fgMuted};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
`;

export const CmsExplorer: React.FC = () => {
  const query = useStore((s) => s.cms.query);
  const results = useStore((s) => s.cms.results);
  const cmsSearch = useStore((s) => s.cmsSearch);
  const cmsReveal = useStore((s) => s.cmsReveal);
  // What is typed shows at once; the request waits for a pause in typing.
  const [text, setText] = React.useState(query);
  React.useEffect(() => setText(query), [query]);
  React.useEffect(() => {
    if (text === query) return;
    const timer = setTimeout(() => void cmsSearch(text), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, query, cmsSearch]);

  const shown = results !== null && results.query === query ? results : null;
  const empty =
    shown !== null &&
    shown.content.length === 0 &&
    shown.source.length === 0 &&
    shown.document.length === 0;

  return (
    <Panel>
      <Heading>
        Explorer
        <SearchBox
          type="search"
          aria-label="Search the CMS"
          placeholder="Search names and paths…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void cmsSearch(text);
          }}
        />
      </Heading>
      {shown !== null && (
        <Results data-testid="cms-search-results">
          {empty ? (
            <NoMatch>{`Nothing named or pathed like "${shown.query}".`}</NoMatch>
          ) : (
            GROUPS.map(({ backend, label }) => {
              const paths = shown[backend];
              return (
                <Group key={backend}>
                  <GroupLabel>{label}</GroupLabel>
                  <Paths>
                    {paths.length === 0 ? (
                      <None>(none)</None>
                    ) : (
                      paths.map((path) => (
                        <Hit
                          key={path}
                          type="button"
                          onClick={() => void cmsReveal(backend, path)}
                        >
                          {path}
                        </Hit>
                      ))
                    )}
                  </Paths>
                </Group>
              );
            })
          )}
        </Results>
      )}
      {ROOTS.map((root) => (
        <CmsTreeNode
          key={`${root.backend}:${root.path}`}
          entry={root}
          depth={0}
        />
      ))}
    </Panel>
  );
};

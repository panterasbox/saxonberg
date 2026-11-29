/**
 * Archive — every notice the front page has carried, readable signed out
 * (front-page-sources D15, D31).
 *
 * ⭐ **A view of the front page, not a route library.** `?archive` on the
 * front page's own URL renders this in place of the bands; the back link
 * is the front page itself. No router is added.
 *
 * It pages the anonymous `GET /api/press/public` newest first: a page of
 * {@link PAGE} rows, then *Older notices →* with the cursor `before` /
 * `beforeId` = the last row's `publishedAt` / `releaseId` (rows sharing a
 * second are ordered by id, so none is skipped). The server reads on until
 * a page is full or its store is exhausted, so a short page is the end and
 * *Older* is offered exactly when a full page came back. The route serves
 * exactly the front page's publishers' PUBLIC releases — a members-only
 * release cannot appear here because the route cannot return one.
 *
 * Real or absent, as the rest of the page: while loading, on a failure or
 * with nothing published there is the heading and the way back, and no
 * line saying so.
 */

import React from "react";
import styled from "styled-components";
import type { PublicReleaseRow } from "@saxonberg/types";
import { SERVER_URL } from "../../config";
import { tokens } from "../ui";
import { MmlRenderer } from "../MmlRenderer";
import { FrontHeading } from "./Bands";
import { NoticeLine } from "./Latest";

/** Rows per page. */
const PAGE = 20;

const List = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid ${tokens.color.borderMuted};
`;

const Item = styled.li`
  display: flex;
  flex-wrap: wrap;
  gap: 0 12px;
  align-items: baseline;
  padding: 9px 0;
  border-bottom: 1px solid ${tokens.color.borderMuted};
`;

const Body = styled.div`
  flex: 1 1 100%;
  min-width: 0;
  margin-top: 4px;
  font-size: ${tokens.font.small};
  line-height: 1.5;
  color: ${tokens.color.fgDim};
  overflow-wrap: anywhere;
`;

const Nav = styled.a`
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-size: 13px;
  color: ${tokens.color.fgEmphasis};
`;

const More = styled.button`
  min-height: 44px;
  padding: 0;
  border: none;
  background: transparent;
  font: inherit;
  font-size: 13px;
  color: ${tokens.color.fgEmphasis};
  cursor: pointer;

  &:disabled {
    cursor: default;
    opacity: 0.6;
  }
`;

const noop = (): void => undefined;

/** The archive cursor: the last row a page showed. */
type Cursor = Pick<PublicReleaseRow, "publishedAt" | "releaseId">;

/** Read one page, older than `after` when given; `null` on any failure. */
async function readPage(after: Cursor | null, signal: AbortSignal): Promise<PublicReleaseRow[] | null> {
  const q = new URLSearchParams({ limit: String(PAGE) });
  if (after !== null) {
    q.set("before", String(after.publishedAt));
    q.set("beforeId", after.releaseId);
  }
  try {
    // ⚠ NOT 'include' — the route reads no session (the press room's rule).
    const res = await fetch(`${SERVER_URL}/api/press/public?${q}`, { credentials: "omit", signal });
    if (!res.ok) {
      console.warn(`[Archive] /api/press/public answered ${res.status}; showing what is already read`);
      return null;
    }
    const rows = (await res.json()) as unknown;
    if (Array.isArray(rows)) return rows as PublicReleaseRow[];
    console.warn("[Archive] /api/press/public answered something that is not a list of notices");
    return null;
  } catch (err) {
    // An abort is the page leaving, not a failure worth a line.
    if (!signal.aborted) console.warn("[Archive] the archive read failed:", err);
    return null;
  }
}

export function Archive(): JSX.Element {
  const [rows, setRows] = React.useState<PublicReleaseRow[]>([]);
  const [more, setMore] = React.useState(false);
  const [busy, setBusy] = React.useState(true);
  const abort = React.useRef<AbortController | null>(null);

  const load = React.useCallback(async (before: Cursor | null): Promise<void> => {
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    const page = await readPage(before, controller.signal);
    if (controller.signal.aborted) return;
    setBusy(false);
    if (!page) {
      setMore(false);
      return;
    }
    setRows((prev) => (before === null ? page : [...prev, ...page]));
    setMore(page.length === PAGE);
  }, []);

  React.useEffect(() => {
    void load(null);
    return () => abort.current?.abort();
  }, [load]);

  const last = rows[rows.length - 1];
  return (
    <section aria-labelledby="fp-archive" data-testid="archive">
      <Nav href="/" data-testid="archive-back">
        ← The front page
      </Nav>
      <FrontHeading id="fp-archive">Every notice from the Office of the Prime Minister</FrontHeading>
      {rows.length > 0 ? (
        <List>
          {rows.map((row) => (
            <Item key={row.releaseId} data-testid="archive-notice">
              <NoticeLine row={row} />
              {row.body.length > 0 ? (
                <Body>
                  <MmlRenderer text={row.body} onCommandClick={noop} onCommandPreview={noop} />
                </Body>
              ) : null}
            </Item>
          ))}
        </List>
      ) : null}
      {more && last ? (
        <More type="button" disabled={busy} onClick={() => void load(last)} data-testid="archive-older">
          Older notices →
        </More>
      ) : null}
    </section>
  );
}

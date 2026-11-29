/**
 * Latest — *From the Office of the Prime Minister* (front-page-sources D14):
 * what the world can read without signing in.
 *
 * ⭐ **One voice.** The front page stocks one publisher, the Office of the
 * Prime Minister (`press.frontPage`); the Office reposts what it wants a
 * visitor to read, and a repost says where it came from (*— from the
 * Terminus Gazette*). So there is no per-item publisher label: every item
 * is the Office's, and each is a date and a headline. The body is the
 * archive's to show (*Every notice, in the archive →*).
 *
 * Self-contained by design, and deliberately un-clever:
 *
 *   - **`credentials: 'omit'`, explicitly.** Every other client fetch uses
 *     `'include'`, so a copied idiom would send cookies to a route defined
 *     as not reading them. Spelling the opposite out is the point.
 *   - **One attempt. No retry, no polling.** A press room that reconnects
 *     forever on a dead server is worse than one that quietly isn't there.
 *   - ⭐ **Real or absent.** Rows, or render `null` — loading, failed and
 *     EMPTY alike. *"No notices yet"* is not shipped: a block that only
 *     says it has nothing is a block the page did not need.
 *   - **Never awaited by the sign-in path.** The panel above paints
 *     regardless; this fills in beside it or doesn't.
 *
 * ⭐ The date is the release's wall-clock publish instant (`publishedAtMs`,
 * front-page-sources D14b, superseding D14a's game calendar — a stranger
 * cannot read *Oneday, 1 Arienle 1*), in the visitor's own zone, as Coming
 * up prints its dates. A release published before the stamp existed has
 * none and shows NO date — real or absent, never invented.
 *
 * ⚠ MML renders through the shared `MmlRenderer` with **no-op**
 * `onCommandClick` / `onCommandPreview`: nothing reaches the command bus on
 * a surface with no connection. Accepted residual: a clickable inside a
 * headline *looks* clickable and does nothing.
 */

import React from "react";
import styled from "styled-components";
import { SERVER_URL } from "../../config";
import { tokens } from "../ui";
import { MmlRenderer } from "../MmlRenderer";
import { formatNoticeDate } from "../../lib/stream/showTime";
import type { PublicReleaseRow } from "@saxonberg/types";
import { useStore } from "../../store";

const Panel = styled.section`
  display: flex;
  flex-direction: column;
  width: 100%;
  color: ${tokens.color.fg};
  font-family: ${tokens.font.family};
`;

/* ⭐ The design's section heading and ruled list (review 11-24). */
const Title = styled.h2`
  margin: 0 0 4px 0;
  font-family: ${tokens.font.engraved};
  font-weight: 500;
  font-size: 13px;
  letter-spacing: 0.19em;
  text-transform: uppercase;
  color: ${tokens.color.fgEmphasis};
`;

/**
 * ⭐ The masthead (owner, review 2026-11-29: *"the acting PM needs to read
 * like a masthead, not buried in a caption"*): who holds the seat the Office
 * speaks for, set large under the Office's name — *Bobalu Smallberries,
 * Acting Prime Minister*. It reads the SEAT, never the featured show, so it
 * is right whoever's program is on. Real or absent: no holder, no line.
 */
const Masthead = styled.div`
  margin: 2px 0 12px 0;
  font-family: ${tokens.font.engraved};
  font-size: 26px;
  line-height: 1.15;
  color: ${tokens.color.fg};
`;
const MastheadSeat = styled.div`
  margin-top: 4px;
  font-family: ${tokens.font.engraved};
  font-size: 12px;
  letter-spacing: 0.19em;
  text-transform: uppercase;
  color: ${tokens.color.accent};
`;

const List = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid ${tokens.color.borderMuted};
`;

const Item = styled.li`
  display: flex;
  flex-wrap: wrap;
  gap: 0 12px;
  align-items: baseline;
  padding: 7px 0;
  border-bottom: 1px solid ${tokens.color.borderMuted};
`;

/** The date column: the publish date in the visitor's zone, in the mono face. */
export const NoticeDate = styled.span`
  flex: none;
  max-width: 100%;
  font-family: ${tokens.font.mono};
  font-size: 11.5px;
  color: ${tokens.color.fgMuted};
`;

export const NoticeHeadline = styled.span`
  flex: 1 1 260px;
  min-width: 0;
  font-size: 13.5px;
  overflow-wrap: anywhere;
`;

/** A repost's one line, and the pinned word — muted, after the headline. */
export const NoticeAside = styled.span`
  font-size: 12px;
  color: ${tokens.color.fgMuted};
`;

/**
 * ⚠ Pinning is stated, not implied: a pinned release sorts above newer
 * ones, so without a word the date order simply looks broken.
 */
const Pinned = styled(NoticeAside)`
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: ${tokens.color.accent};
`;

const ArchiveLink = styled.a`
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  font-size: 13px;
  color: ${tokens.color.fgEmphasis};
`;

/** Where the archive is: the front page's own URL, `?archive` (D31). */
export const ARCHIVE_HREF = "?archive";

/**
 * ⭐ How many notices the front page shows — the design's newest few, pinned
 * first (the press room's own order); everything else is the archive's.
 * Asked of the server AND held here, so a server that ignores `limit` still
 * cannot turn the block into the whole feed (16 rows, review 11-28).
 */
export const NOTICE_LIMIT = 3;

/** The terminal states. Only `rows` renders. */
type Feed =
  | { state: "loading" }
  | { state: "rows"; rows: PublicReleaseRow[] }
  /** Empty, unreachable, malformed, or refused — the block simply isn't there. */
  | { state: "none" };

const noop = (): void => undefined;

/** One notice: a date, a headline, and a repost's source when it has one. */
export function NoticeLine({ row }: { row: PublicReleaseRow }): JSX.Element {
  return (
    <>
      {row.publishedAtMs !== undefined ? (
        <NoticeDate data-testid="notice-date">{formatNoticeDate(row.publishedAtMs)}</NoticeDate>
      ) : null}
      <NoticeHeadline>
        <MmlRenderer text={row.headline} onCommandClick={noop} onCommandPreview={noop} />
        {row.source ? <NoticeAside data-testid="notice-source"> — from {row.source}</NoticeAside> : null}
        {row.pinned ? <Pinned> · Pinned</Pinned> : null}
      </NoticeHeadline>
    </>
  );
}

export const Latest: React.FC = () => {
  const masthead = useStore((s) => s.front?.masthead ?? null);
  const [feed, setFeed] = React.useState<Feed>({ state: "loading" });

  React.useEffect(() => {
    const abort = new AbortController();
    // One attempt. A failure of any kind — network, non-200, malformed
    // body — and an empty list all land in `none`: nothing renders.
    void (async () => {
      try {
        const res = await fetch(`${SERVER_URL}/api/press/releases?limit=${NOTICE_LIMIT}`, {
          // ⚠ NOT 'include'. This route reads no session and must be sent
          // no cookies; the rest of this client says 'include'.
          credentials: "omit",
          signal: abort.signal,
        });
        if (!res.ok) {
          setFeed({ state: "none" });
          return;
        }
        const rows = (await res.json()) as PublicReleaseRow[];
        if (abort.signal.aborted) return;
        setFeed(
          Array.isArray(rows) && rows.length > 0
            ? { state: "rows", rows: rows.slice(0, NOTICE_LIMIT) }
            : { state: "none" },
        );
      } catch {
        if (!abort.signal.aborted) setFeed({ state: "none" });
      }
    })();
    return () => abort.abort();
  }, []);

  const hasRows = feed.state === "rows";
  if (!hasRows && !masthead) return null;

  return (
    <Panel aria-labelledby="fp-latest" data-testid="latest">
      <Title id="fp-latest">From the Office of the Prime Minister</Title>
      {masthead ? (
        <Masthead data-testid="masthead">
          {masthead.name}
          {masthead.seat ? (
            <MastheadSeat data-testid="masthead-seat">
              {masthead.acting ? `Acting ${masthead.seat}` : masthead.seat}
            </MastheadSeat>
          ) : null}
        </Masthead>
      ) : null}
      {feed.state === "rows" ? (
        <>
          <List>
            {feed.rows.map((row) => (
              <Item key={row.releaseId} data-testid="notice">
                <NoticeLine row={row} />
              </Item>
            ))}
          </List>
          <ArchiveLink href={ARCHIVE_HREF} data-testid="archive-link">
            Every notice, in the archive →
          </ArchiveLink>
        </>
      ) : null}
    </Panel>
  );
};

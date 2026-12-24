/**
 * Notice — one notice's own page, readable signed out (front-page D26, W7).
 *
 * `?notice=<releaseId>` renders this in place of the page: its date, *From
 * the Office of the Prime Minister*, its headline and its full body (the
 * weekly notes' full text), and *Every notice* back to the archive. It reads
 * the anonymous `GET /api/press/release/:id`, which answers one 404 for a
 * notice that does not exist and one the public may not read. Real or absent:
 * while loading or on a failure there is the way back and nothing else.
 */

import React from "react";
import styled from "styled-components";
import type { PublicReleaseRow } from "@saxonberg/types";
import { SERVER_URL } from "../../config";
import { MmlRenderer } from "../MmlRenderer";
import { formatNoticeDate } from "../../lib/stream/showTime";
import { BackLink, FRONT, SERIF } from "./Bands";
import { ARCHIVE_HREF } from "./Latest";

const noop = (): void => undefined;

const Page = styled.article`
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: ${FRONT.body};
  font-size: 17px;
  line-height: 1.55;

  h1 {
    margin: 0;
    font-family: ${SERIF};
    font-weight: 600;
    font-size: clamp(27px, 2.3cqi, 33px);
    line-height: 1.2;
    color: ${FRONT.fg};
  }
`;

const Meta = styled.div`
  font-size: 15px;
  color: ${FRONT.dim};
`;

/** The notice a load names (`?notice=<id>`), or null. Pure. */
export function noticeOf(search: string): string | null {
  const id = (new URLSearchParams(search).get("notice") ?? "").trim();
  return id === "" ? null : id;
}

export function Notice({ id }: { id: string }): JSX.Element {
  const [row, setRow] = React.useState<PublicReleaseRow | null>(null);

  React.useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      try {
        // ⚠ NOT 'include' — the route reads no session.
        const res = await fetch(`${SERVER_URL}/api/press/release/${encodeURIComponent(id)}`, {
          credentials: "omit",
          signal: abort.signal,
        });
        if (!res.ok) {
          console.warn(`[Notice] /api/press/release/${id} answered ${res.status}`);
          return;
        }
        const body = (await res.json()) as PublicReleaseRow;
        if (!abort.signal.aborted) setRow(body);
      } catch (err) {
        if (!abort.signal.aborted) console.warn(`[Notice] the notice could not be read:`, err);
      }
    })();
    return () => abort.abort();
  }, [id]);

  return (
    <Page data-testid="notice-page">
      {row ? (
        <>
          <Meta>
            {row.publishedAtMs !== undefined ? (
              <span data-testid="notice-page-date">{formatNoticeDate(row.publishedAtMs)} · </span>
            ) : null}
            From the Office of the Prime Minister
          </Meta>
          <h1 data-testid="notice-page-headline">
            <MmlRenderer text={row.headline} onCommandClick={noop} onCommandPreview={noop} />
          </h1>
          <div data-testid="notice-page-body">
            <MmlRenderer text={row.body} onCommandClick={noop} onCommandPreview={noop} />
          </div>
        </>
      ) : null}
      <BackLink href={ARCHIVE_HREF} data-testid="notice-back">
        Every notice
      </BackLink>
    </Page>
  );
}

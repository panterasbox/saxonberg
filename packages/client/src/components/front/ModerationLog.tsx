/**
 * ModerationLog — the public moderation log, readable signed out
 * (moderation-go-live W5).
 *
 * ⭐ `?moderation` on the front page's own URL (the `Archive` precedent).
 * It pages the anonymous `GET /api/moderation/log` newest first: a page of
 * {@link PAGE} rows, then *Older entries →* with the cursor `before` = the
 * last row's entry number (entries are numbered in order, so none is
 * skipped as new ones land). Each row is the seat, the act, where, the rule
 * and how long — ⛔ the route cannot return the person.
 *
 * Real or absent: while loading or on a failure there is the heading and
 * the way back; an empty log says so, because *nobody has been sanctioned*
 * is itself the record.
 *
 * The court (court W3, D12): its outcomes are rows of the log like any
 * other (*case 7 · rule 1 · a constable · varied*), and under the log each
 * seat's reversal rate from the anonymous `GET /api/moderation/rates` —
 * *a constable — 12 acts taken to court · 3 reversed or changed*. A seat
 * nobody has taken to court has no line; a failed read shows none.
 */

import React from "react";
import styled from "styled-components";
import type { PublicModerationRow, PublicSeatRate } from "@saxonberg/types";
import { SERVER_URL } from "../../config";
import { tokens } from "../ui";
import { FrontHeading } from "./Bands";

/** Rows per page. */
const PAGE = 25;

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
  font-size: ${tokens.font.small};
  line-height: 1.5;
  color: ${tokens.color.fgDim};
  overflow-wrap: anywhere;
`;

const When = styled.span`
  color: ${tokens.color.fgEmphasis};
  font-variant-numeric: tabular-nums;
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

const Empty = styled.p`
  margin: 0;
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgDim};
`;

/** Read one page, older than entry `before` when given; `null` on any failure. */
async function readPage(before: number | null, signal: AbortSignal): Promise<PublicModerationRow[] | null> {
  const q = new URLSearchParams({ limit: String(PAGE) });
  if (before !== null) q.set("before", String(before));
  try {
    // ⚠ NOT 'include' — the route reads no session.
    const res = await fetch(`${SERVER_URL}/api/moderation/log?${q}`, { credentials: "omit", signal });
    if (!res.ok) {
      console.warn(`[ModerationLog] /api/moderation/log answered ${res.status}`);
      return null;
    }
    const rows = (await res.json()) as unknown;
    return Array.isArray(rows) ? (rows as PublicModerationRow[]) : null;
  } catch (err) {
    if (!signal.aborted) console.warn("[ModerationLog] the log read failed:", err);
    return null;
  }
}

/** Each seat's reversal rate; `[]` on any failure (the log stands without it). */
async function readRates(signal: AbortSignal): Promise<PublicSeatRate[]> {
  try {
    const res = await fetch(`${SERVER_URL}/api/moderation/rates`, { credentials: "omit", signal });
    if (!res.ok) {
      console.warn(`[ModerationLog] /api/moderation/rates answered ${res.status}`);
      return [];
    }
    const rates = (await res.json()) as unknown;
    return Array.isArray(rates) ? (rates as PublicSeatRate[]) : [];
  } catch (err) {
    if (!signal.aborted) console.warn("[ModerationLog] the rates read failed:", err);
    return [];
  }
}

/** A seat's rate in the log's words (the `court-seat-rate` row's). */
function rateLine(rate: PublicSeatRate): string {
  return `${rate.seat} — ${rate.taken} act${rate.taken === 1 ? "" : "s"} taken to court · ${rate.reversed} reversed or changed`;
}

export function ModerationLog(): JSX.Element {
  const [rows, setRows] = React.useState<PublicModerationRow[]>([]);
  const [more, setMore] = React.useState(false);
  const [busy, setBusy] = React.useState(true);
  const [read, setRead] = React.useState(false);
  const [rates, setRates] = React.useState<PublicSeatRate[]>([]);
  const abort = React.useRef<AbortController | null>(null);

  const load = React.useCallback(async (before: number | null): Promise<void> => {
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
    setRead(true);
    setRows((prev) => (before === null ? page : [...prev, ...page]));
    setMore(page.length === PAGE);
  }, []);

  React.useEffect(() => {
    void load(null);
    return () => abort.current?.abort();
  }, [load]);

  React.useEffect(() => {
    const controller = new AbortController();
    void readRates(controller.signal).then((r) => {
      if (!controller.signal.aborted) setRates(r);
    });
    return () => controller.abort();
  }, []);

  const last = rows[rows.length - 1];
  return (
    <section aria-labelledby="fp-moderation" data-testid="moderation-log">
      <Nav href="/" data-testid="moderation-back">
        ← The front page
      </Nav>
      <FrontHeading id="fp-moderation">The public moderation log</FrontHeading>
      {rows.length > 0 ? (
        <List>
          {rows.map((row) => (
            <Item key={row.entry} data-testid="moderation-entry">
              <When>{new Date(row.at).toLocaleString()}</When>
              <span>
                #{row.entry} · {row.line}
              </span>
            </Item>
          ))}
        </List>
      ) : read ? (
        <Empty data-testid="moderation-empty">Nothing has been done to anyone.</Empty>
      ) : null}
      {more && last ? (
        <More type="button" disabled={busy} onClick={() => void load(last.entry)} data-testid="moderation-older">
          Older entries →
        </More>
      ) : null}
      {rates.length > 0 ? (
        <List data-testid="moderation-rates">
          {rates.map((rate) => (
            <Item key={rate.seat} data-testid="moderation-rate">
              {rateLine(rate)}
            </Item>
          ))}
        </List>
      ) : null}
      <Nav href="/?conduct">The conduct code →</Nav>
    </section>
  );
}

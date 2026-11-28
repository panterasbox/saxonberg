/**
 * ComingUp — the front page's calendar (front-page-sources D16–D20).
 *
 * ⭐ **The server decides, the client formats.** `/api/front` sends the
 * dated `event` releases still ahead (`events`, soonest first) and the
 * featured program's next show (`show.nextShowAt`, derived from its weekly
 * slot). This merges the two by time, keeps {@link LIMIT}, and formats each
 * in the VISITOR's own zone with the one formatter the show tile also uses
 * (`formatShowTime`) — so the tile and the calendar cannot disagree. A
 * date-only event prints its civil date unshifted: it is the same day for
 * every reader.
 *
 * Real or absent: with no event and no next show the block does not
 * render. Nothing here is a placeholder — elections are absent until they
 * have a record, never *TBD*.
 */

import React from "react";
import styled from "styled-components";
import type { FrontEvent, FrontShow } from "@saxonberg/types";
import { useStore } from "../../store";
import { tokens } from "../ui";
import { FrontHeading, RuledList, CalendarRow, CalendarTitle, CalendarNote } from "./Bands";
import { formatCivilDate, formatShowTime } from "../../lib/stream/showTime";
import { MmlRenderer } from "../MmlRenderer";

const noop = (): void => undefined;

/** The calendar's length (requirements § Coming up). */
const LIMIT = 4;

const CARRIER_LABEL = { twitch: "Twitch", youtube: "YouTube", kick: "Kick" } as const;

/** The date box: a month over a day, as the design draws it. */
const DateBox = styled.div`
  flex: none;
  width: 46px;
  text-align: center;
  border: 1px solid ${tokens.color.border};
  border-radius: 3px;
  padding: 2px 0;

  > div:first-child {
    font-size: 10px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: ${tokens.color.fgEmphasis};
  }
  > div:last-child {
    font-family: ${tokens.font.mono};
    font-size: 18px;
    line-height: 1.1;
  }
`;

/** One calendar row, ready to draw. */
interface Entry {
  key: string;
  /** Sort key, epoch ms (a date-only event sorts at 00:00 UTC of its date). */
  at: number;
  month: string;
  day: string;
  title: string;
  /** An event's headline is MML (a release's); the show's title is plain. */
  mml: boolean;
  note: string;
}

/** Month and day of an instant, in the reader's zone (or `timeZone`). */
function boxOf(ms: number, timeZone?: string): { month: string; day: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    ...(timeZone ? { timeZone } : {}),
    month: "short",
    day: "numeric",
  }).formatToParts(new Date(ms));
  const part = (type: Intl.DateTimeFormatPartTypes): string => parts.find((p) => p.type === type)?.value ?? "";
  return { month: part("month"), day: part("day") };
}

/** Epoch ms of 00:00 UTC on a civil date. */
function civilMs(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1);
}

/**
 * The calendar's rows: the events and the next show, soonest first, at
 * most {@link LIMIT}. Exported for the tests, which pin the merge.
 */
export function calendarOf(
  events: readonly FrontEvent[] | undefined,
  show: FrontShow | null | undefined,
  timeZone?: string,
): Entry[] {
  const entries: Entry[] = [];
  for (const [i, event] of (events ?? []).entries()) {
    const timed = event.atMs !== undefined;
    const at = timed ? event.atMs! : civilMs(event.date);
    const box = timed ? boxOf(at, timeZone) : boxOf(at, "UTC");
    const when = timed ? formatShowTime(at, timeZone) : formatCivilDate(event.date);
    entries.push({
      key: `event-${i}`,
      at,
      ...box,
      title: event.headline,
      mml: true,
      note: event.source ? `${when} · from ${event.source}` : when,
    });
  }
  if (show?.nextShowAt !== undefined) {
    const feeds = (["twitch", "youtube", "kick"] as const).filter((c) => show.feeds[c]);
    const when = formatShowTime(show.nextShowAt, timeZone);
    entries.push({
      key: "show",
      at: show.nextShowAt,
      ...boxOf(show.nextShowAt, timeZone),
      title: show.title,
      mml: false,
      note: feeds.length > 0 ? `${when} · ${feeds.map((c) => CARRIER_LABEL[c]).join(", ")}` : when,
    });
  }
  return entries.sort((a, b) => a.at - b.at).slice(0, LIMIT);
}

export function ComingUp(): JSX.Element | null {
  const front = useStore((s) => s.front);
  const entries = calendarOf(front?.events, front?.show);
  if (entries.length === 0) return null;
  return (
    <section aria-labelledby="fp-cal" data-testid="coming-up">
      <FrontHeading id="fp-cal">Coming up</FrontHeading>
      <RuledList>
        {entries.map((e) => (
          <CalendarRow key={e.key} data-testid="coming-up-row">
            <DateBox aria-hidden="true">
              <div>{e.month}</div>
              <div>{e.day}</div>
            </DateBox>
            <div style={{ minWidth: 0 }}>
              <CalendarTitle>
                {e.mml ? <MmlRenderer text={e.title} onCommandClick={noop} onCommandPreview={noop} /> : e.title}
              </CalendarTitle>
              <CalendarNote>{e.note}</CalendarNote>
            </div>
          </CalendarRow>
        ))}
      </RuledList>
    </section>
  );
}

/**
 * ComingUp — the front page's calendar (front-page D26, W7).
 *
 * ⭐ **The server decides, the client formats.** `/api/front` sends `events`
 * soonest first with the undated row last, and up to SIX: the page shows
 * {@link LIMIT} and a sixth only proves *The full calendar*. Each dated row is
 * its day in the date column (*Sat, Jan 2*) and its words with the clock after
 * them (*The weekly broadcast from the Acting PM, 10 a.m. PST*), in the
 * visitor's own zone; a date-only row prints its civil date unshifted; the
 * undated row reads *To be set*.
 *
 * The broadcast always fills one row (its program's weekly entry), so the
 * block renders whenever the answer carries a row — and with none, nothing.
 */

import React from "react";
import type { FrontEvent } from "@saxonberg/types";
import { formatCivilDate, showTimeParts } from "../../lib/stream/showTime";
import { DatedRow, GoldLink, ListSection } from "./Bands";

/** How many rows the page shows (requirements § Coming up: five at most). */
export const LIMIT = 5;

/** One row, ready to draw: the date column and the words. Exported for the tests. */
export function eventRow(event: FrontEvent, timeZone?: string): { when: string; text: string } {
  if (event.undated || event.date === "") return { when: "To be set", text: event.headline };
  if (event.atMs !== undefined) {
    const { day, clock } = showTimeParts(event.atMs, timeZone);
    return { when: day, text: `${event.headline}, ${clock}` };
  }
  return { when: formatCivilDate(event.date), text: event.headline };
}

export function ComingUp({ events }: { events: readonly FrontEvent[] | undefined }): JSX.Element | null {
  const rows = events ?? [];
  if (rows.length === 0) return null;
  return (
    <ListSection $grow={1} aria-labelledby="fp-cal" data-testid="coming-up">
      <h2 id="fp-cal">Coming up</h2>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {rows.slice(0, LIMIT).map((event, i) => {
          const row = eventRow(event);
          return (
            <DatedRow key={`${i}-${event.headline}`} $date={104} data-testid="coming-up-row">
              <span>{row.when}</span>
              <span>{row.text}</span>
            </DatedRow>
          );
        })}
      </div>
      {rows.length > LIMIT ? (
        <GoldLink href="#signin" data-testid="full-calendar">
          The full calendar
        </GoldLink>
      ) : null}
    </ListSection>
  );
}

/**
 * ⭐ The one reading card (cms D16) — the CLIENT half: the back history.
 *
 * The server touches one `wiki` card for every `wiki`/`help` read; what
 * the card SHOWED before each touch is the client's to keep, and **‹ Back**
 * re-sends the command that showed it (re-running the read's gate). The
 * history lasts as long as the card.
 */

import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { CardPayload } from "@saxonberg/types";
import { useStore } from "../../../store/index";
import { Card } from "../Card";

function page(handle: string, title: string): CardPayload {
  return { kind: "wikiPage", page: { kind: "wiki-page", handle, title } } as unknown as CardPayload;
}

function topic(id: string, title: string): CardPayload {
  return { kind: "helpTopic", topic: { id, title } } as unknown as CardPayload;
}

function openReading(payload: CardPayload, title: string): void {
  useStore.getState().openCard({
    instanceId: "r1",
    cardId: "wiki",
    key: "wiki",
    live: false,
    pinned: false,
    takenAt: 1_700_000_000_000,
    title,
    payload,
    records: [],
    openedAt: 1,
  });
}

/** A touch, the way the `card-touched` handler lands one. */
function touch(payload: CardPayload, title: string): void {
  useStore.getState().touchCard("r1", { key: "wiki", payload, title, touchedAt: Date.now() });
}

const card = () => useStore.getState().cards["r1"]!;

beforeEach(() => {
  useStore.setState({ cards: {} });
});

describe("the reading card's back history", () => {
  it("wiki a, wiki b, ‹ Back → a, and the history is empty again", () => {
    openReading(page("a", "A"), "A");
    expect(card().history ?? []).toEqual([]);

    touch(page("b", "B"), "B");
    expect(card().history).toEqual([{ command: "wiki a", title: "A" }]);

    const sent: string[] = [];
    render(<Card card={card()} onSendCommand={(t) => sent.push(t)}>{null}</Card>);
    const back = screen.getByTestId("card-back");
    expect(back.textContent).toBe("‹ Back");
    fireEvent.click(back);
    expect(sent).toEqual(["wiki a"]);

    // The re-sent read's touch is a RETURN: it pushes nothing.
    touch(page("a", "A"), "A");
    expect(card().history).toEqual([]);
    expect(card().returning).toBeUndefined();
  });

  it("⚠ ‹ Back is absent while there is no history", () => {
    openReading(page("a", "A"), "A");
    render(<Card card={card()} onSendCommand={() => undefined}>{null}</Card>);
    expect(screen.queryByTestId("card-back")).toBeNull();
  });

  it("a help topic and a wiki page share one history, each by its own command", () => {
    openReading(page("container", "Container"), "Container");
    touch(topic("law.access-act", "The Access Act"), "The Access Act");
    touch(topic("type.Grade", "Grade"), "Grade");
    expect(card().history).toEqual([
      { command: "wiki container", title: "Container" },
      { command: "help law.access-act", title: "The Access Act" },
    ]);
  });

  it("re-reading what it already shows adds nothing", () => {
    openReading(page("a", "A"), "A");
    touch(page("a", "A"), "A");
    expect(card().history).toEqual([]);
  });

  it("asking again re-reads what the card SHOWS, not its bare key", () => {
    openReading(page("lambret", "Lambret"), "Lambret");
    const sent: string[] = [];
    render(<Card card={card()} onSendCommand={(t) => sent.push(t)}>{null}</Card>);
    fireEvent.click(screen.getByTestId("card-refresh"));
    expect(sent).toEqual(["wiki lambret"]);
  });
});

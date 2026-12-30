/**
 * The reading page, one state at a time (religion W4): how each kind of page is
 * set, that every button sends the command the frame brought and nothing of the
 * client's own, and that it can be read and turned with no mouse.
 */

import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { TextContentsRow, TextPageBody as Body, TextPageFrame } from "@saxonberg/types";
import { CardBody } from "../CardBodies";
import { useStore } from "../../../store/index";
import { againCommand, type CardState } from "../../../store/cardFeedSlice";

const LINES: Body = {
  kind: "lines",
  numbered: true,
  marked: null,
  lines: [{ id: "1", text: "There was a catfolk named Naaman." }, { id: "3", text: "It rained." }],
};

function frame(body: Body, over: Partial<TextPageFrame> = {}, commands: Partial<TextPageFrame["commands"]> = {}): TextPageFrame {
  return {
    title: "The Book of Jeruel",
    heading: ["The Kings", "chapter 14"],
    called: null,
    page: 412,
    pages: 1180,
    body,
    footer: "printed 3 Ingot",
    commands: {
      again: "read jeruel",
      page: null,
      back: "read jeruel --back",
      next: "read jeruel --next",
      contents: "read jeruel --contents",
      find: null,
      ...commands,
    },
    ...over,
  };
}

function card(page: TextPageFrame): CardState {
  return {
    instanceId: "b1", cardId: "book", key: "book", live: false, pinned: false, openedAt: 1, records: [],
    payload: { kind: "textPage", page },
  } as CardState;
}

let sent: string[] = [];
function show(page: TextPageFrame): { change: (next: TextPageFrame) => void } {
  sent = [];
  const at = (p: TextPageFrame): React.ReactElement => <CardBody card={card(p)} onSendCommand={(c) => sent.push(c)} />;
  const { rerender } = render(at(page));
  return { change: (next) => rerender(at(next)) };
}
const words = (): HTMLElement => screen.getByTestId("book-words");

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("⭐ what each page shows", () => {
  it("written, numbered: where it is, each line by its number, the page and the age of the copy", () => {
    show(frame(LINES));
    expect(screen.getByTestId("book-heading").textContent).toBe("The Kings\u00a0· chapter 14");
    expect(Array.from(words().querySelectorAll("p"), (p) => p.textContent)).toEqual(["1 There was a catfolk named Naaman.", "3 It rained."]);
    expect(screen.getByTestId("book-folio").textContent).toBe("page 412 of 1,180");
    expect(screen.getByTestId("book-age").textContent).toBe("printed 3 Ingot");
  });

  it("the line that was asked for is marked", () => {
    show(frame({ ...LINES, marked: "3" }));
    expect(words().querySelector("[data-here]")?.textContent).toContain("It rained.");
  });

  it("⭐ words set apart are italic, on a line of their own where the author broke it", () => {
    const runs = [{ text: "If you see it, go.", em: true }, { text: "\n", em: false }, { text: "Give your reasons.", em: true }];
    show(frame({ ...LINES, kind: "lines", numbered: true, marked: null, lines: [{ id: "5", text: "If you see it, go.\nGive your reasons.", runs }] }));
    expect(Array.from(words().querySelectorAll("em"), (e) => e.textContent)).toEqual(["If you see it, go.", "Give your reasons."]);
    expect(words().querySelector("em")!.parentElement!.textContent).toBe("If you see it, go.");
  });

  it("prose has no numbers", () => {
    show(frame({ ...LINES, numbered: false }));
    expect(words().textContent).toBe("There was a catfolk named Naaman.It rained.");
  });

  it("described and missing: italic, no numbers; a missing one is on no page", () => {
    const { change } = show(frame({ kind: "described", text: "The names of everyone who asked for a king." }));
    expect(getComputedStyle(words().querySelector("p")!).fontStyle).toBe("italic");
    expect(words().textContent).toBe("The names of everyone who asked for a king.");
    change(frame({ kind: "missing", note: "This chapter was eaten." }, { page: null }));
    expect(words().textContent).toBe("This chapter was eaten.");
    expect(screen.getByTestId("book-folio").textContent).toBe("");
  });

  it("⭐ a psalm: what it is called over its first line, and a break where the verse has one", () => {
    show(frame({ kind: "lines", numbered: true, marked: null, lines: [{ id: "1", text: "I used to go up in the dark,\ncounting my steps." }] }, { called: "A song for the way up." }));
    expect(screen.getByTestId("book-called").textContent).toBe("A song for the way up.");
    expect(Array.from(words().querySelectorAll("p")[1]!.children, (line) => line.textContent)).toEqual(["1", "I used to go up in the dark,", "counting my steps."]);
  });

  it("handwriting: each hand apart, under whose it is, and no age", () => {
    show(frame({ kind: "hands", hands: [{ whose: "your hand", passages: ["noon", "one"] }, { whose: "Hester's hand", passages: ["no"] }] }, { heading: [], footer: "" }));
    expect(Array.from(words().querySelectorAll("section"), (s) => Array.from(s.children, (c) => c.textContent))).toEqual([
      ["your hand", "noon", "one"], ["Hester's hand", "no"],
    ]);
    expect(screen.queryByTestId("book-age")).toBeNull();
    expect(screen.queryByTestId("book-heading")).toBeNull();
  });

  it.each(["torn", "blank", "closed"] as const)("%s: the line that says so", (kind) => {
    show(frame({ kind, line: "This is written in the hold tongue, which you can't read." }));
    expect(words().querySelector("p")!.textContent).toBe("This is written in the hold tongue, which you can't read.");
    // A torn page has no paper to head: what part it was is said where the page is not.
    expect(screen.getAllByTestId("book-heading")).toHaveLength(1);
  });
});

describe("⭐ every button sends the command it was brought", () => {
  it("back, next and contents", () => {
    show(frame(LINES));
    for (const id of ["book-back", "book-next", "book-contents"]) fireEvent.click(screen.getByTestId(id));
    expect(sent).toEqual(["read jeruel --back", "read jeruel --next", "read jeruel --contents"]);
  });

  it("past an end there is nothing to send, and the button keeps its place", () => {
    show(frame(LINES, {}, { next: null }));
    const next = screen.getByTestId("book-next");
    expect(next.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(next);
    fireEvent.keyDown(words(), { key: "ArrowRight" });
    expect(sent).toEqual([]);
  });

  it("a book with nothing to list has no contents, and a copy with no search has none", () => {
    show(frame(LINES, {}, { contents: null }));
    expect(screen.queryByTestId("book-contents")).toBeNull();
    expect(screen.queryByTestId("book-search")).toBeNull();
  });

  it("a search is what the reader typed, after what the frame brought", () => {
    show(frame(LINES, { footer: "always current" }, { find: "read jeruel --phone --find " }));
    expect(screen.queryByTestId("book-search-words")).toBeNull();
    fireEvent.click(screen.getByTestId("book-search"));
    const field = screen.getByTestId("book-search-words");
    fireEvent.submit(field);
    expect(sent).toEqual([]);
    fireEvent.change(field, { target: { value: " wyvern hide " } });
    // An arrow in the field moves in the field.
    fireEvent.keyDown(field, { key: "ArrowRight" });
    fireEvent.submit(field);
    expect(sent).toEqual(['read jeruel --phone --find "wyvern hide"']);
  });

  it("a refresh asks for the page again, and the pages are no history", () => {
    expect(againCommand(card(frame(LINES)))).toBe("read jeruel");
  });
});

describe("contents, and what a search found", () => {
  const row = (over: Partial<TextContentsRow>): TextContentsRow => ({
    name: "The Kings", label: "The Kings", title: null, number: null, depth: 1, state: "written", page: 398, here: false, open: "read jeruel kings", ...over,
  });
  const at = (n: number, over: Partial<TextContentsRow> = {}): TextContentsRow =>
    row({ name: `chapter ${n}`, label: `The Kings, chapter ${n}`, number: String(n), depth: 2, page: 397 + n, open: `read jeruel kings ${n}`, ...over });
  const listed = { page: null, heading: [] };
  const back = { page: "read jeruel", back: null, next: null };

  it("a row to a part with its page, the chapters of one book as numbers under it; a missing one says so", () => {
    const entries = [row({}), at(1, { state: "described" }), at(6, { state: "missing", page: null }), at(14, { here: true })];
    show(frame({ kind: "contents", entries }, listed, back));
    expect(screen.getByTestId("book-heading").textContent).toBe("Contents");
    const buttons = Array.from(words().querySelectorAll("button"));
    expect(buttons.map((b) => b.textContent)).toEqual(["The Kings398", "1", "6 missing", "14"]);
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([null, "The Kings, chapter 1, page 398", "The Kings, chapter 6, missing", "The Kings, chapter 14, page 411"]);
    expect(buttons.map((b) => getComputedStyle(b).fontStyle === "italic")).toEqual([false, true, true, false]);
    expect(buttons[3]!.getAttribute("aria-current")).toBe("page");
    fireEvent.click(buttons[3]!);
    expect(sent).toEqual(["read jeruel kings 14"]);
  });

  it("⭐ a psalm with a name keeps its place among those with none; a book of named chapters keeps a row each", () => {
    const entries = [row({}), at(13), at(14, { title: "A song for the way up." }), at(15)];
    const { change } = show(frame({ kind: "contents", entries }, listed, back));
    const buttons = Array.from(words().querySelectorAll("button"));
    expect(buttons.map((b) => b.textContent)).toEqual(["The Kings398", "13", "14", "15"]);
    expect(buttons[2]!.getAttribute("aria-label")).toBe("The Kings, chapter 14, A song for the way up, page 411");
    change(frame({ kind: "contents", entries: [row({}), at(1, { title: "The Ferry" }), at(2, { title: "The Bridge" })] }, listed, back));
    expect(Array.from(words().querySelectorAll("button"), (b) => b.textContent)).toEqual(["The Kings398", "chapter 1 · The Ferry398", "chapter 2 · The Bridge399"]);
  });

  it("a number that goes away takes its tooltip with it", () => {
    const { change } = show(frame({ kind: "contents", entries: [row({}), at(14)] }, listed, back));
    act(() => words().querySelectorAll("button")[1]!.focus());
    expect(useStore.getState().tipStack).toHaveLength(1);
    change(frame(LINES));
    expect(useStore.getState().tipStack).toHaveLength(0);
  });

  it("chapters alone keep a row each", () => {
    const entries = [row({ name: "chapter 1", label: "chapter 1", number: "1", page: 1 }), row({ name: "chapter 2", label: "chapter 2", number: "2", page: 5, open: "read low 2" })];
    show(frame({ kind: "contents", entries }, listed, back));
    expect(Array.from(words().querySelectorAll("button"), (b) => b.textContent)).toEqual(["chapter 11", "chapter 25"]);
  });

  it("each place found opens, and the way back to the page is there and on Escape", () => {
    const places = [{ cite: "The Kings 14:1", excerpt: "…had a coat of wyvern hide.", open: "read jeruel The Kings 14:1 --phone" }];
    show(frame({ kind: "places", line: '"coat" is in 22 places in the Book of Jeruel:', places, more: "and 21 more." }, listed, { ...back, find: "read jeruel --phone --find " }));
    expect(words().textContent).toBe('"coat" is in 22 places in the Book of Jeruel:The Kings 14:1…had a coat of wyvern hide.and 21 more.');
    expect(screen.getByTestId("book-search-words")).toBeTruthy();
    fireEvent.click(words().querySelector("button")!);
    fireEvent.click(screen.getByTestId("book-page"));
    fireEvent.keyDown(words(), { key: "Escape" });
    expect(sent).toEqual(["read jeruel The Kings 14:1 --phone", "read jeruel", "read jeruel"]);
  });
});

describe("two rows with one command", () => {
  it("two hits on one page are two rows, each its own", () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const hit = (excerpt: string): { cite: string; excerpt: string; open: string } => ({ cite: "Page 3", excerpt, open: "read low page 3 --phone" });
    const at = { page: null, heading: [] };
    const { change } = show(frame({ kind: "places", line: "2 places:", places: [hit("one"), hit("two")], more: "" }, at));
    change(frame({ kind: "places", line: "1 place:", places: [hit("two")], more: "" }, at));
    expect(words().textContent).toBe("1 place:Page 3two");
    expect(said).not.toHaveBeenCalled();
    said.mockRestore();
  });
});

describe("⭐ with no mouse", () => {
  it("the arrows turn the page from anywhere in it, and never with a modifier held", () => {
    show(frame(LINES));
    fireEvent.keyDown(words(), { key: "ArrowRight" });
    fireEvent.keyDown(screen.getByTestId("book-next"), { key: "ArrowLeft" });
    fireEvent.keyDown(words(), { key: "ArrowLeft", altKey: true });
    expect(sent).toEqual(["read jeruel --next", "read jeruel --back"]);
  });

  it("focus stays in the book when the row that was chosen goes away", () => {
    const entries: TextContentsRow[] = [{ name: "chapter 1", label: "chapter 1", title: null, number: "1", depth: 1, state: "written", page: 1, here: false, open: "read low 1" }];
    const { change } = show(frame({ kind: "contents", entries }, { page: null, heading: [] }, { page: "read low", back: null, next: null }));
    act(() => words().querySelector("button")!.focus());
    change(frame(LINES));
    expect(document.activeElement).toBe(words());
  });

  it("the page is named for a screen reader, and which page it is is said as it turns", () => {
    show(frame(LINES));
    expect(screen.getByRole("article", { name: "The Book of Jeruel, The Kings · chapter 14, page 412 of 1,180" })).toBeTruthy();
    expect(screen.getByTestId("book-folio").getAttribute("aria-live")).toBe("polite");
  });
});

describe("a finger across the page", () => {
  const drag = (dx: number, dy: number): void => {
    const el = screen.getByRole("article");
    fireEvent.touchStart(el, { touches: [{ clientX: 200, clientY: 200 }] });
    fireEvent.touchEnd(el, { changedTouches: [{ clientX: 200 + dx, clientY: 200 + dy }] });
  };
  it("turns it; a scroll does not", () => {
    show(frame(LINES));
    drag(-90, 10);
    drag(90, 10);
    drag(-70, 200);
    expect(sent).toEqual(["read jeruel --next", "read jeruel --back"]);
  });
});

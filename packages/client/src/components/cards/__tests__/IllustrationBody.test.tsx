/**
 * ⭐ The illustration card and the set (images plan D14; the requirements'
 * screen), from fixtures: the lineage strip, the live image and its wall
 * text, the drafts grid and before/after, in context, the folds — and the
 * commission form, whose buttons SEND COMMANDS and which shows only with
 * the seat's hint.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { IllustrationLabel, IllustrationSet } from "@saxonberg/types";
import { IllustrationBody } from "../IllustrationBody";
import { IllustrationSetBody } from "../IllustrationSetBody";
import { resetIllustrationLines } from "../../../services/illustrationLine";

beforeEach(() => {
  resetIllustrationLines();
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
});
afterEach(() => vi.unstubAllGlobals());

const PILOT = "/test/agent/pilot";

function pilot(over: Partial<IllustrationLabel> = {}): IllustrationLabel {
  return {
    subject: PILOT,
    title: "Pilot",
    key: "local/d2.svg",
    shownAs: null,
    attribution: "school of Art Deco (poster), from the lambret plate (after John James Audubon)",
    medium: "gpt-image-2.6, 2026",
    commissionedBy: "Bobalu Smallberries, Prime Minister",
    statement: "The bar's own animal, in the bar's own hand.",
    recipe: { chain: ["the lambret plate", "Pilot"], text: "A poster of a lambret …" },
    drafts: [
      { draft: 1, key: "local/d1.svg", status: "ready", hung: false, line: "school of Art Deco · placeholder · 2026-12-20 · $0.00" },
      { draft: 2, key: "local/d2.svg", status: "ready", hung: true, line: "school of Art Deco · placeholder · 2026-12-20 · $0.00" },
      { draft: 3, key: "local/d3.svg", status: "pending", hung: false, line: "drawing… (commissioned 14:02)" },
    ],
    history: "draft 2 hung 2026-12-20 (draft 1 not chosen).",
    exhibitedAt: ["Pilot's card", "Dave's Bar"],
    exhibited: [
      { where: "card", name: "Pilot's card" },
      { where: "place", name: "Dave's Bar" },
    ],
    madeOutside: null,
    lineage: [{ title: "lambret", key: "species/lambret.png", depicts: "/nature/idea/species/lambret" }],
    later: [],
    kind: "agent",
    shape: "tall",
    commission: null,
    lines: [],
    ...over,
  };
}

describe("IllustrationBody", () => {
  it("shows the lineage, the live image and its wall text", () => {
    render(<IllustrationBody label={pilot()} onSendCommand={() => {}} />);
    expect(screen.getByTestId("illustration-lineage").textContent).toContain("the lambret plate");
    expect(screen.getByTestId("illustration-lineage").textContent).toContain("Pilot · live");
    expect(screen.getByTestId("illustration-live").getAttribute("src")).toContain("/media/local/d2.svg");
    const wall = screen.getByTestId("illustration-wall").textContent ?? "";
    expect(wall).toContain("school of Art Deco (poster), from the lambret plate");
    expect(wall).toContain("Bobalu Smallberries, Prime Minister");
    expect(wall).toContain("The bar's own animal");
  });

  it("a lineage link opens that plate's card — a command", () => {
    const send = vi.fn();
    render(<IllustrationBody label={pilot()} onSendCommand={send} />);
    fireEvent.click(screen.getByText("the lambret plate"));
    expect(send).toHaveBeenCalledWith("illustrate /nature/idea/species/lambret");
  });

  it("lists every draft; choosing one sets it beside the live — before / after", () => {
    render(<IllustrationBody label={pilot()} onSendCommand={() => {}} />);
    expect(screen.getByTestId("illustration-draft-2").textContent).toContain("2 ✓");
    expect(screen.getByTestId("illustration-draft-3").textContent).toContain("drawing…");
    expect(screen.queryByTestId("illustration-before-after")).toBeNull();
    fireEvent.click(screen.getByTestId("illustration-draft-1"));
    const pair = screen.getByTestId("illustration-before-after");
    expect(pair.textContent).toContain("live");
    expect(pair.textContent).toContain("draft 1");
  });

  it("shows a chosen picture in context — as its card, and in a place", () => {
    render(<IllustrationBody label={pilot()} onSendCommand={() => {}} />);
    fireEvent.click(screen.getByText("as Pilot's card"));
    expect(screen.getByTestId("illustration-context-card")).toBeTruthy();
    fireEvent.click(screen.getByText("in Dave's Bar"));
    expect(screen.getByTestId("illustration-context-place")).toBeTruthy();
  });

  it("folds the recipe, the history and where it is exhibited", () => {
    render(<IllustrationBody label={pilot({ madeOutside: "Made outside the engine, before 2026-12-17." })} onSendCommand={() => {}} />);
    expect(screen.getByTestId("illustration-history").textContent).toContain("draft 2 hung");
    expect(screen.getByTestId("illustration-exhibited").textContent).toBe("Pilot's card; Dave's Bar.");
    expect(screen.getByTestId("illustration-made-outside").textContent).toBe("Made outside the engine, before 2026-12-17.");
  });

  it("no commission form without the seat's hint", () => {
    render(<IllustrationBody label={pilot()} onSendCommand={() => {}} />);
    expect(screen.queryByTestId("illustration-commission")).toBeNull();
  });

  it("the form's buttons SEND the commands a person would type", () => {
    const send = vi.fn();
    const label = pilot({
      commission: {
        pens: [
          { key: "poster", name: "Art Deco (poster)" },
          { key: "plain", name: "plain" },
        ],
        pen: "poster",
      },
    });
    render(<IllustrationBody label={label} onSendCommand={send} />);
    fireEvent.change(screen.getByTestId("commission-count"), { target: { value: "2" } });
    fireEvent.change(screen.getByTestId("commission-why"), { target: { value: 'The bar\'s own "animal"' } });
    fireEvent.click(screen.getByTestId("commission-send"));
    expect(send).toHaveBeenLastCalledWith(`illustrate commission ${PILOT} --count 2 --statement "The bar's own \\"animal\\""`);
    fireEvent.change(screen.getByTestId("commission-pen"), { target: { value: "plain" } });
    fireEvent.click(screen.getByTestId("commission-send"));
    expect(send).toHaveBeenLastCalledWith(
      `illustrate commission ${PILOT} --pen plain --count 2 --statement "The bar's own \\"animal\\""`,
    );
    // Approve offers the chosen ready draft that is not hung.
    expect(screen.queryByTestId("approve-send")).toBeNull();
    fireEvent.click(screen.getByTestId("illustration-draft-1"));
    fireEvent.click(screen.getByTestId("approve-send"));
    expect(send).toHaveBeenLastCalledWith(`illustrate approve ${PILOT} 1`);
  });

  it("a subject with no image of its own says what it is shown as", () => {
    const label = pilot({
      key: null,
      attribution: null,
      shownAs: { node: "/nature/idea/species/lambret", title: "lambret", key: "species/lambret.png", attribution: "after John James Audubon" },
      drafts: [],
      history: null,
      exhibitedAt: [],
      exhibited: [],
      lines: ["Pilot — no image of his own yet; shown as: lambret (after John James Audubon)."],
    });
    render(<IllustrationBody label={label} onSendCommand={() => {}} />);
    expect(screen.getByTestId("illustration-wall").textContent).toContain(
      "Pilot — no image of his own yet; shown as: lambret (after John James Audubon).",
    );
  });
});

describe("IllustrationSetBody", () => {
  const set: IllustrationSet = {
    path: "/nature/idea/species",
    entries: [
      { path: "/nature/idea/species/lambret", title: "lambret", key: "species/lambret.png", caption: "after John James Audubon · 2026-12-13" },
      { path: "/nature/idea/species/troll", title: "troll", key: null, caption: null },
    ],
    lines: ["The set: /nature/idea/species — 2 subjects, 1 with an image of their own."],
  };

  it("captions every subject, a chip for one with no image, and a click opens its card", () => {
    const send = vi.fn();
    render(<IllustrationSetBody set={set} onSendCommand={send} />);
    const tiles = screen.getAllByTestId("set-entry");
    expect(tiles).toHaveLength(2);
    expect(tiles[0]!.textContent).toContain("after John James Audubon · 2026-12-13");
    expect(tiles[1]!.textContent).toContain("no image of its own");
    fireEvent.click(tiles[1]!);
    expect(send).toHaveBeenCalledWith("illustrate /nature/idea/species/troll");
  });
});

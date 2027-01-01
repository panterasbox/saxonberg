/**
 * ⭐⭐ The inspection card says exactly what `look` said, by source
 * (client-surface D1/D2, AC 6/9/10): every segment once, in order, with a
 * solid stripe for a mixin and a dotted one for a class or a `look`
 * section; identical things grouped and expandable; links by id; the
 * picture in its declared shape, never cropped.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { clearTooltipCaches } from "../../../services/tooltipSource";
import { useStore } from "../../../store/index";
import { InspectionBody } from "../InspectionBody";
import { BACKBAR, CORPSE, PINT } from "./fixtures/inspection";

beforeEach(() => {
  useStore.setState({ affordances: {}, affordancePending: {}, affordanceUnresolvable: {} });
});

const noop = (): void => undefined;

describe("InspectionBody", () => {
  it.each([PINT, BACKBAR, CORPSE])("⭐ renders every segment once, in order ($key)", (card) => {
    render(<InspectionBody card={card} onSendCommand={noop} />);
    const rows = screen.getAllByTestId("segment");
    expect(rows).toHaveLength(card.segments!.length);
    card.segments!.forEach((seg, i) => {
      expect(rows[i]!.getAttribute("data-shape")).toBe(seg.shape);
      if (seg.shape !== "list") expect(rows[i]!.textContent).toContain(seg.text);
    });
  });

  it("a state line drops the terminal's `──` divider — the card's row parts it already", () => {
    const tablet = {
      ...PINT,
      segments: [
        { shape: "state" as const, sources: [{ kind: "look" as const, name: "Screen" }], text: "── The screen is dark." },
      ],
    };
    render(<InspectionBody card={tablet} onSendCommand={noop} />);
    const row = screen.getByTestId("segment");
    expect(row.textContent).toContain("The screen is dark.");
    expect(row.textContent).not.toContain("──");
  });

  it("⭐ prose hard-wrapped for the terminal reflows in a card; a blank line stays a paragraph", () => {
    const dave = {
      ...PINT,
      segments: [
        {
          shape: "prose" as const,
          sources: [{ kind: "look" as const, name: "Description" }],
          text: "Dave keeps to the back these days\nand lets the staff run the rail.\n\nMostly, it took.",
        },
      ],
    };
    render(<InspectionBody card={dave} onSendCommand={noop} />);
    const text = screen.getByTestId("segment").textContent!;
    expect(text).toContain("these days and lets the staff");
    expect(text).toContain("rail.\n\nMostly");
  });

  it("⭐ a person reads as one phrase, with the seat as its own chip", () => {
    const sent: string[] = [];
    const bar = {
      ...PINT,
      segments: [
        {
          shape: "list" as const,
          heading: "Here",
          sources: [{ kind: "look" as const, name: "Here" }],
          text: "── Here: Tolla, seated on a bar stool, Jory, behind the bar.",
          items: [
            {
              stuffId: "tolla",
              label: "Tolla",
              keyword: "tolla",
              count: 1,
              seat: { posture: "seated on", on: { stuffId: "stool-3", label: "a bar stool", keyword: "stool", count: 1 } },
            },
            { stuffId: "jory", label: "Jory", keyword: "jory", count: 1, status: "behind the bar" },
          ],
        },
      ],
    };
    render(<InspectionBody card={bar} onSendCommand={(t) => sent.push(t)} />);
    const people = screen.getAllByTestId("segment-person").map((p) => p.textContent);
    expect(people).toEqual(["Tolla, seated on a bar stool", "Jory, behind the bar"]);
    // Both are links: the person and the seat.
    const chips = screen.getAllByTestId("segment-chip").map((c) => c.textContent);
    expect(chips).toEqual(["Tolla", "a bar stool", "Jory"]);
    fireEvent.click(screen.getAllByTestId("segment-chip")[1]!);
    expect(sent).toEqual(["look stool"]);
  });

  it("⭐ the gutter says who said it: solid for a mixin, dotted for a class", () => {
    render(<InspectionBody card={PINT} onSendCommand={noop} />);
    const stripes = screen.getAllByTestId("segment-stripe");
    const bySource = Object.fromEntries(
      stripes.map((s) => [s.getAttribute("data-source"), s.getAttribute("data-stripe-kind")]),
    );
    expect(bySource["Bulkable"]).toBe("solid");
    expect(bySource["CraftVessel"]).toBe("dotted");
  });

  it("⭐ a group of identical things expands in place; a chip sends `look #<id>` (AC 9)", () => {
    const sent: string[] = [];
    render(<InspectionBody card={BACKBAR} onSendCommand={(t) => sent.push(t)} />);
    expect(screen.queryAllByTestId("segment-chip").map((c) => c.textContent)).toEqual(["a bar spoon"]);
    fireEvent.click(screen.getByTestId("segment-group"));
    expect(screen.getAllByTestId("segment-chip")).toHaveLength(15);
    fireEvent.click(screen.getAllByTestId("segment-chip")[0]!);
    expect(sent).toEqual(["look #gin-1"]);
  });

  it("⭐ the picture keeps its declared shape and is never cropped (AC 10)", () => {
    const { rerender } = render(<InspectionBody card={BACKBAR} onSendCommand={noop} />);
    expect(screen.getByTestId("illustration-plate").getAttribute("data-shape")).toBe("wide");
    rerender(<InspectionBody card={PINT} onSendCommand={noop} />);
    expect(screen.getByTestId("illustration-plate").getAttribute("data-shape")).toBe("square");
    const css = Array.from(document.querySelectorAll("style")).map((s) => s.textContent).join("");
    expect(css).not.toMatch(/object-fit:\s*cover/);
  });

  it("cut to fit, the picture collapses first", () => {
    render(<InspectionBody card={PINT} cut onSendCommand={noop} />);
    expect(screen.queryByTestId("illustration-plate")).toBeNull();
    fireEvent.click(screen.getByTestId("image-collapsed"));
    expect(screen.getByTestId("illustration-plate")).toBeTruthy();
  });

  it("⭐ the quiet row counts every interface that said nothing — last on the card; actions send the server's command", () => {
    useStore.setState({
      affordances: {
        "pint-1": {
          composition: ["VisibleMixin", "BulkableMixin", "TangibleMixin", "PerceptibleMixin", "ThermalMixin"].map((name) => ({ name, kind: "mixin" as const })),
          verbs: [
            { verb: "drink", source: "subject", state: "enabled", command: "drink #pint-1" },
            { verb: "look", source: "actor", state: "enabled", command: "look #pint-1" },
          ],
        } as never,
      },
    });
    const sent: string[] = [];
    render(<InspectionBody card={PINT} onSendCommand={(t) => sent.push(t)} />);
    // Visible and Bulkable spoke; Tangible, Perceptible and Thermal said
    // nothing — Perceptible is no exception any more.
    expect(screen.getByTestId("quiet-toggle").textContent).toMatch(/^3 quiet interfaces/);
    expect(screen.getByText("Actions")).toBeTruthy();
    // ⭐ The verb alone: the game asks "Drink what?" — never a guessed word.
    fireEvent.click(screen.getByLabelText("drink"));
    expect(sent).toEqual(["drink"]);
    // The quiet row is the last thing on the card.
    const body = screen.getByTestId("inspection-body");
    expect(body.lastElementChild?.getAttribute("data-testid")).toBe("quiet-row");
  });

  it("with `client-style links ids`, an action skips the question with the server's exact `#id` command", () => {
    useStore.setState({
      clientState: { "style.overlay": { links: "ids" } },
      affordances: {
        "pint-1": {
          composition: [],
          verbs: [{ verb: "drink", source: "subject", state: "enabled", command: "drink #pint-1" }],
        } as never,
      },
    });
    const sent: string[] = [];
    render(<InspectionBody card={PINT} onSendCommand={(t) => sent.push(t)} />);
    fireEvent.click(screen.getByLabelText("drink #pint-1"));
    expect(sent).toEqual(["drink #pint-1"]);
    useStore.setState({ clientState: {} });
  });
});

describe("⭐ the species chip (species D18, G14)", () => {
  const PORTER = {
    ...CORPSE,
    instanceId: "card-porter",
    key: "look porter",
    subjectKind: "agent" as const,
    subjectId: "porter-1",
    records: [
      {
        stuffId: "porter-1",
        displayName: "a porter",
        primaryKeyword: "porter",
        rung: { folkName: "troll", node: "/nature/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/trollius", page: "troll" },
      } as never,
    ],
  };

  it("the porter: no picture of his own — no <img>, and a troll chip", () => {
    const { container } = render(<InspectionBody card={PORTER} onSendCommand={noop} />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByTestId("species-chip").textContent).toBe("troll");
  });

  it("the chip opens the rung's page — `wiki troll`", () => {
    const sent: string[] = [];
    render(<InspectionBody card={PORTER} onSendCommand={(t) => sent.push(t)} />);
    fireEvent.click(screen.getByTestId("species-chip"));
    expect(sent).toEqual(["wiki troll"]);
  });

  it("⚠ a rung with no page anywhere above it: the chip names it and opens nothing", () => {
    const sent: string[] = [];
    const stranger = {
      ...PORTER,
      records: [
        { stuffId: "porter-1", displayName: "a creature", rung: { folkName: "something like a cat", node: "/x/procyonidae" } } as never,
      ],
    };
    render(<InspectionBody card={stranger} onSendCommand={(t) => sent.push(t)} />);
    const chip = screen.getByTestId("species-chip");
    expect(chip.tagName).not.toBe("BUTTON");
    fireEvent.click(chip);
    expect(sent).toEqual([]);
  });

  it("a creature with its OWN portrait shows it, and no chip", () => {
    const katie = {
      ...PORTER,
      records: [
        {
          stuffId: "katie-1",
          displayName: "Katie",
          illustration: { key: "agent/katie.png", depicts: "/test/agent/katie" },
          rung: { folkName: "troll", node: "/x/trollius", page: "troll" },
        } as never,
      ],
    };
    render(<InspectionBody card={katie} onSendCommand={noop} />);
    expect(screen.getByTestId("illustration-plate")).toBeTruthy();
    expect(screen.queryByTestId("species-chip")).toBeNull();
  });

  it("⭐ the interface's popover chip reads **About <Mixin>** and opens its wiki page (cms D13)", async () => {
    clearTooltipCaches();
    const fetched: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        fetched.push(url);
        return {
          ok: true,
          json: async () => ({
            topic: { id: "mixin.Bulkable", kind: "mixin", title: "Bulkable", summary: "Holds matter.", relations: [] },
            wikiPage: "bulkable",
          }),
        };
      }),
    );
    const sent: string[] = [];
    render(<InspectionBody card={PINT} onSendCommand={(t) => sent.push(t)} />);
    const stripe = screen.getAllByTestId("segment-stripe").find((s) => s.getAttribute("data-source") === "Bulkable")!;
    fireEvent.click(stripe);
    const chip = await screen.findByTestId("source-about");
    expect(chip.textContent).toBe("About Bulkable");
    // The ref rode the summary's own fetch — by id, no new route.
    expect(fetched.some((u) => u.includes("/api/help/topic?id=mixin.Bulkable"))).toBe(true);
    fireEvent.click(chip);
    expect(sent).toEqual(["wiki bulkable"]);
    expect(screen.queryByText("help mixin.Bulkable")).toBeNull();
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});


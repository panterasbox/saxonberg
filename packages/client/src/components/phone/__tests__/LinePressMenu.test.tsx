/**
 * The line menu's moderation items (moderation-go-live W9): **Report** on
 * a line someone said — a rule from the conduct code and a note, composed
 * into `conduct report --msg <#> …` — and **Moderate** only when the `moderates`
 * flag says the reader holds a seat (it seeds `mod mute --msg <#> `).
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { PublicConductCode } from "@saxonberg/types";
import type { Frame } from "../../../store/index";
import { LinePressMenu, lineActions, reportCommand, reportableRules } from "../LinePressMenu";

const said: Frame = {
  id: "a",
  topic: "speech.channel",
  body: "[Help] Ada: hi",
  timestamp: 1,
  channelId: "/test/help",
  channelName: "Help",
  frameId: 12,
  speaker: { stuffId: "ada-1", displayName: "Ada Vask" },
} as Frame;

const CODE: PublicConductCode = {
  title: "Saxonberg Conduct Code",
  version: "1",
  status: "",
  applies: "",
  preamble: "",
  rules: [
    { number: 1, title: "Go after ideas, not people", text: "" },
    { number: 2, title: "Play your own character", text: "" },
    { number: 3, title: "An old rule", text: "", retired: true },
  ],
  notCovered: "",
  enforcement: "",
};

afterEach(() => vi.restoreAllMocks());

describe("the line menu's moderation items", () => {
  it("offers Report on a line someone said, and Moderate only to a seat", () => {
    expect(lineActions(said).map((a) => a.label)).toContain("Report");
    expect(lineActions(said).map((a) => a.label)).not.toContain("Moderate");
    const seat = lineActions(said, { moderates: true });
    expect(seat.find((a) => a.label === "Moderate")).toEqual({
      label: "Moderate",
      command: "mod mute --msg 12 ",
      kind: "seed",
    });
  });

  it("offers Tell to somebody you can name, and only Reply and Look to one you cannot (sweep-2 D211)", () => {
    const here = { ...said, channelId: undefined, channelName: undefined };
    const stranger = { ...here, speaker: { stuffId: "ada-1", displayName: "a tall human" } } as Frame;
    expect(lineActions(here as Frame).find((a) => a.label === "Tell")?.command).toBe("tell ada ");
    expect(lineActions(stranger).map((a) => a.label)).toEqual(expect.arrayContaining(["Reply", "Look"]));
    expect(lineActions(stranger).map((a) => a.label)).not.toContain("Tell");
  });

  it("offers neither on a line nobody said, or one with no gutter number", () => {
    const narration = { id: "n", topic: "room.description", body: "A room.", timestamp: 1, frameId: 3 } as Frame;
    expect(lineActions(narration, { moderates: true }).map((a) => a.label)).not.toContain("Report");
    const { frameId: _drop, ...unnumbered } = said;
    expect(lineActions(unnumbered as Frame, { moderates: true }).map((a) => a.label)).not.toContain("Report");
  });

  it("composes the report: the rule and the note are optional, the note one quoted token", () => {
    expect(reportCommand(12, null, "")).toBe("conduct report --msg 12");
    expect(reportCommand(12, 2, "  third time\ntonight ")).toBe('conduct report --msg 12 --rule 2 --note "third time tonight"');
    expect(reportCommand(12, 1, 'said "go" \\ left')).toBe('conduct report --msg 12 --rule 1 --note "said \\"go\\" \\\\ left"');
  });

  it("never offers a retired rule", () => {
    expect(reportableRules(CODE).map((r) => r.number)).toEqual([1, 2]);
    expect(reportableRules(null)).toEqual([]);
  });

  it("Report opens the form; a rule and a note send `conduct report --msg …`", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, json: async () => CODE } as unknown as Response);
    const onSend = vi.fn();
    const onClose = vi.fn();
    render(
      <LinePressMenu frame={said} onSend={onSend} onSeed={() => {}} onReact={() => {}} onClose={onClose} />,
    );
    fireEvent.click(screen.getByTestId("line-report"));
    await waitFor(() => expect(screen.getByTestId("report-rule-2")).toBeTruthy());
    expect(screen.queryByTestId("report-rule-3")).toBeNull();
    fireEvent.click(screen.getByTestId("report-rule-2"));
    fireEvent.change(screen.getByTestId("report-note"), { target: { value: "third time" } });
    fireEvent.click(screen.getByTestId("report-send"));
    expect(onSend).toHaveBeenCalledWith('conduct report --msg 12 --rule 2 --note "third time"');
    expect(onClose).toHaveBeenCalled();
  });

  it("Moderate seeds the bar with the mute for that line", () => {
    const onSeed = vi.fn();
    render(
      <LinePressMenu frame={said} moderates onSend={() => {}} onSeed={onSeed} onReact={() => {}} onClose={() => {}} />,
    );
    fireEvent.click(screen.getByTestId("line-moderate"));
    expect(onSeed).toHaveBeenCalledWith("mod mute --msg 12 ");
  });
});

/**
 * The conduct code and the public moderation log, signed out
 * (moderation-go-live W5): the footer links to both; `?conduct` and
 * `?moderation` render them in place of the bands; the log pages by entry
 * number and says so when nothing has been done; the code shows every rule
 * by its number.
 */

import { describe, it, expect, afterEach, vi } from "vitest";
import { cleanup, render, screen, waitFor, fireEvent } from "@testing-library/react";
import type { PublicConductCode, PublicModerationRow } from "@saxonberg/types";
import { StartScreen } from "../../StartScreen";
import { useStore } from "../../../store";

const CODE: PublicConductCode = {
  title: "Saxonberg Conduct Code",
  version: "v0",
  status: "provisional",
  applies: "everywhere",
  preamble: "Argue about anything.",
  rules: [
    { number: 1, title: "Go after ideas, not people.", text: "No slurs." },
    { number: 2, title: "No harassment.", text: "Leave people be." },
  ],
  notCovered: "opinions",
  enforcement: "seats",
};

function row(entry: number): PublicModerationRow {
  return {
    entry,
    at: Date.UTC(2026, 10, 30),
    act: "mute",
    seat: "the High Constable",
    rule: 2,
    where: "Help",
    until: null,
    class: "hold",
    lifted: false,
    line: `the High Constable muted someone in Help under rule 2 (#${entry})`,
  };
}

/** Answer each route; record the log URLs asked. */
function load(search: string, pages: PublicModerationRow[][]): string[] {
  const asked: string[] = [];
  window.sessionStorage.clear();
  window.history.replaceState({}, "", `/${search}`);
  let page = 0;
  vi.spyOn(globalThis, "fetch").mockImplementation((async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/moderation/log")) {
      asked.push(url);
      return { ok: true, json: async () => pages[page++] ?? [] } as unknown as Response;
    }
    if (url.includes("/api/conduct")) return { ok: true, json: async () => CODE } as unknown as Response;
    return { ok: true, json: async () => ({}) } as unknown as Response;
  }) as typeof fetch);
  useStore.setState({ serverFacts: {}, configuredProviders: ["google"], front: {}, playerClosed: false });
  return asked;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the conduct code and the public log", () => {
  it("⭐ the footer links to both, always", () => {
    load("", []);
    render(<StartScreen />);
    expect(screen.getByTestId("footer-conduct").getAttribute("href")).toBe("/?conduct");
    expect(screen.getByTestId("footer-moderation-log").getAttribute("href")).toBe("/?moderation");
  });

  it("?conduct shows every rule by its number", async () => {
    load("?conduct", []);
    render(<StartScreen />);
    await waitFor(() => expect(screen.getAllByTestId("conduct-rule")).toHaveLength(2));
    expect(screen.getAllByTestId("conduct-rule")[0]!.textContent).toContain("1. Go after ideas, not people.");
  });

  it("?moderation with nothing done says so", async () => {
    load("?moderation", [[]]);
    render(<StartScreen />);
    await waitFor(() => expect(screen.getByTestId("moderation-empty")).toBeTruthy());
  });

  it("⭐ the log pages by entry number, newest first", async () => {
    const full = Array.from({ length: 25 }, (_, i) => row(40 - i));
    const asked = load("?moderation", [full, [row(15)]]);
    render(<StartScreen />);
    await waitFor(() => expect(screen.getAllByTestId("moderation-entry")).toHaveLength(25));
    fireEvent.click(screen.getByTestId("moderation-older"));
    await waitFor(() => expect(screen.getAllByTestId("moderation-entry")).toHaveLength(26));
    expect(asked[1]).toContain("before=16");
  });
});

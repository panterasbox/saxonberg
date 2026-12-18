/**
 * Latest — *From the Office of the Prime Minister* (front-page-sources
 * D14), over a stubbed fetch.
 *
 * The contract is **rows or nothing**: an empty list, a failure and a
 * malformed body all render nothing — *"No notices yet"* is not shipped.
 * Each row is a date and a headline, a repost adds *— from <source>*, and
 * there is no per-item publisher label: the Office is the one voice.
 *
 * ⚠ The `credentials: 'omit'` assertion is not pedantry. Every other
 * client fetch uses `'include'`, so the failure mode is somebody copying
 * the surrounding idiom and quietly sending session cookies to a route
 * whose entire contract is that it reads none.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { Latest } from "../Latest";
import type { PublicReleaseRow } from "@saxonberg/types";

function row(overrides: Partial<PublicReleaseRow> = {}): PublicReleaseRow {
  return {
    releaseId: "r1",
    publisher: "/compact/executive/organization/press",
    publisherLabel: "the Compact",
    realm: "ooc",
    kind: "notice",
    headline: "Something happened",
    body: "",
    publishedAt: 1_700_000,
    pinned: false,
    ...overrides,
  };
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function respond(body: unknown, ok = true): void {
  fetchMock.mockResolvedValue({
    ok,
    json: async () => body,
  } as unknown as Response);
}

describe("Latest", () => {
  it("renders each row as a date and a headline, under the Office's heading, with the archive link", async () => {
    respond([
      row({ releaseId: "a", headline: "First", publishedAtMs: Date.UTC(2026, 10, 28, 12, 0) }),
      row({ releaseId: "b", headline: "Second" }),
    ]);
    render(<Latest />);
    expect(await screen.findByText("First")).toBeTruthy();
    expect(screen.getByText("From the Office of the Prime Minister")).toBeTruthy();
    const notices = screen.getAllByTestId("notice");
    expect(notices).toHaveLength(2);
    // ⭐ D14b: a wall date in the reader's words, never the game calendar.
    expect(notices[0]!.textContent).toContain("Nov 28");
    expect(notices[0]!.textContent).not.toMatch(/Teliminus|Arienle|day,/);
    // A release published before the stamp existed shows no date at all.
    expect(notices[1]!.querySelector('[data-testid="notice-date"]')).toBeNull();
    // One voice: no per-item publisher label.
    expect(screen.queryByText("the Compact")).toBeNull();
    expect(screen.getByTestId("archive-link").getAttribute("href")).toBe("?archive");
  });

  it("⭐ shows the newest THREE, in the press room's order (pinned first), and asks for three", async () => {
    respond([
      row({ releaseId: "p", headline: "Pinned", pinned: true }),
      row({ releaseId: "a", headline: "Newest" }),
      row({ releaseId: "b", headline: "Older" }),
      row({ releaseId: "c", headline: "Oldest" }),
      row({ releaseId: "d", headline: "Ancient" }),
    ]);
    render(<Latest />);
    await screen.findByText("Pinned");
    const notices = screen.getAllByTestId("notice");
    expect(notices.map((n) => n.textContent)).toEqual([
      expect.stringContaining("Pinned"),
      expect.stringContaining("Newest"),
      expect.stringContaining("Older"),
    ]);
    expect(String(fetchMock.mock.calls[0]![0])).toContain("/api/press/releases?limit=3");
    expect(screen.getByTestId("archive-link")).toBeTruthy();
  });

  it("a repost carries one line, — from <the original publisher>", async () => {
    respond([row({ kind: "repost", source: "the Terminus Gazette" })]);
    render(<Latest />);
    expect((await screen.findByTestId("notice-source")).textContent).toBe(" — from the Terminus Gazette");
  });

  it("⭐ empty renders NOTHING — no 'No notices yet'", async () => {
    respond([]);
    const { container } = render(<Latest />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(container.innerHTML).toBe("");
  });

  it("renders NOTHING when the server is down — no error, no spinner", async () => {
    fetchMock.mockRejectedValue(new Error("connection refused"));
    const { container } = render(<Latest />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await waitFor(() => expect(container.innerHTML).toBe(""));
  });

  it("renders nothing on a non-200 as well", async () => {
    respond({ error: "nope" }, false);
    const { container } = render(<Latest />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await waitFor(() => expect(container.innerHTML).toBe(""));
  });

  it("renders nothing on a body that is not a list", async () => {
    respond({ not: "an array" });
    const { container } = render(<Latest />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await waitFor(() => expect(container.innerHTML).toBe(""));
  });

  it("⚠ sends NO credentials, and asks once", async () => {
    respond([row()]);
    render(<Latest />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain("/api/press/releases");
    expect((init as RequestInit).credentials).toBe("omit");
    // One attempt. No retry, no polling — a press room that reconnects
    // forever on a dead server is worse than one that isn't there.
    await new Promise((r) => setTimeout(r, 50));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("aborts in flight on unmount rather than setting state after teardown", async () => {
    respond([row()]);
    const { unmount } = render(<Latest />);
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(init.signal?.aborted).toBe(false);
    unmount();
    expect(init.signal?.aborted).toBe(true);
  });

  it("marks a pinned release in words, not by styling alone", async () => {
    respond([row({ releaseId: "p", headline: "Pinned one", pinned: true })]);
    render(<Latest />);
    expect((await screen.findByTestId("notice")).textContent).toMatch(/Pinned/);
  });
});

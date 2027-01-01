/**
 * ⭐ The one picture (images plan D13, G7): the line beneath every image
 * that has a record, fetched by key and cached; no line for a key with
 * none; the click — `illustrate <depicts>` — only where a command can be
 * typed.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Illustration } from "../Illustration";
import { mediaUrl, SERVER_URL } from "../../../config";
import { resetIllustrationLines } from "../../../services/illustrationLine";

const LINES: Record<string, { line: string; depicts?: string }> = {
  "species/lambret.png": { line: "after John James Audubon · gpt-image-2.6, 2026" },
  "location/bar.png": { line: "school of Art Deco · gpt-image-2.6, 2026", depicts: "/test/place/bar" },
};

let calls: string[] = [];

beforeEach(() => {
  resetIllustrationLines();
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      calls.push(url);
      const key = decodeURIComponent(String(url).split("key=")[1] ?? "");
      const hit = LINES[key];
      return hit
        ? { ok: true, json: async () => hit }
        : { ok: false, json: async () => ({ error: "not-found" }) };
    }),
  );
});

afterEach(() => vi.unstubAllGlobals());

describe("Illustration", () => {
  it("puts the image's line beneath it, fetched by key once a session", async () => {
    const { unmount } = render(<Illustration imageKey="species/lambret.png" depicts="/nature/idea/species/lambret" />);
    expect((await screen.findByTestId("illustration-line")).textContent).toBe(
      "after John James Audubon · gpt-image-2.6, 2026",
    );
    unmount();
    render(<Illustration imageKey="species/lambret.png" />);
    await screen.findByTestId("illustration-line");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("/api/illustration/line?key=species%2Flambret.png");
  });

  it("shows no line for a key with no record (a player's own mark)", async () => {
    const { container } = render(<Illustration imageKey="avatar/someone.png" />);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(screen.queryByTestId("illustration-line")).toBeNull();
    expect(container.querySelector("img")).toBeTruthy();
  });

  it("where a command can be typed, a click sends `illustrate <depicts>`", async () => {
    const send = vi.fn();
    const preview = vi.fn();
    render(
      <Illustration
        imageKey="species/lambret.png"
        depicts="/nature/idea/species/lambret"
        onSendCommand={send}
        onCommandPreview={preview}
      />,
    );
    const link = screen.getByTestId("illustration-link");
    fireEvent.mouseEnter(link);
    expect(preview).toHaveBeenCalledWith("illustrate /nature/idea/species/lambret");
    fireEvent.click(link);
    expect(send).toHaveBeenCalledWith("illustrate /nature/idea/species/lambret");
  });

  it("takes the node from the line's answer when the site does not know it (a wiki image)", async () => {
    const send = vi.fn();
    render(<Illustration imageKey="location/bar.png" onSendCommand={send} />);
    fireEvent.click(await screen.findByTestId("illustration-link"));
    expect(send).toHaveBeenCalledWith("illustrate /test/place/bar");
  });

  it("where no command can be typed (char-gen, character select), there is no click — the line still shows", async () => {
    render(<Illustration imageKey="species/lambret.png" depicts="/nature/idea/species/lambret" />);
    await screen.findByTestId("illustration-line");
    expect(screen.queryByTestId("illustration-link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("hides a broken key whole rather than a broken-image icon", async () => {
    const { container } = render(<Illustration imageKey="species/lambret.png" />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("figure")).toBeNull();
  });
});

describe("mediaUrl", () => {
  it("a placeholder draft's `local/` key is the server's stand-in; any other key is the bucket's", () => {
    expect(mediaUrl("local/abc-123.svg")).toBe(`${SERVER_URL}/media/local/abc-123.svg`);
    expect(mediaUrl("species/lambret.png")).toMatch(/\/species\/lambret\.png$/);
    expect(mediaUrl("species/lambret.png").startsWith(SERVER_URL)).toBe(false);
  });
});

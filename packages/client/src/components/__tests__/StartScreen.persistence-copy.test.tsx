/**
 * The front door's persistence claim, after the reset job.
 *
 * ⚠⚠ **The sentence this suite pins used to be a promise the server no
 * longer keeps.** It read *"Your character, your record, and everything
 * you build persist to an account."* Under a nightly total wipe that is
 * the same class of defect as *"Sign in to save"*: copy the player
 * **acts on**, believing their work is banked.
 *
 * ⭐ So the assertion is an **absence**, and a specific one. Testing
 * that the new sentence is present would pass just as happily with the
 * old one still sitting beside it — which is exactly how a replaced
 * string survives a replacement.
 *
 * The reset NOTICE is asserted here too, in both directions: it must
 * say nothing at all when the server states no policy (there is no
 * fallback string and there must never be one), and when it does speak
 * it must name what survives rather than shrug.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { StartScreen } from "../StartScreen";
import { useStore } from "../../store/index";

/** The exact promise the reset job made false. */
const RETIRED_PROMISE = /everything you build persist/i;

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(globalThis, "fetch").mockResolvedValue({
    ok: true,
    json: async () => ({ releases: [] }),
  } as unknown as Response);
  useStore.setState({ serverFacts: {}, configuredProviders: ["google"] });
});

describe("the sign-in panel", () => {
  it("no longer promises that what you build persists", () => {
    render(<StartScreen />);
    expect(document.body.textContent ?? "").not.toMatch(RETIRED_PROMISE);
  });

  it("still says what signing in IS for", () => {
    render(<StartScreen />);
    // The replacement has to carry the reason to sign in, or removing a
    // false claim has quietly removed the call to action with it. The
    // design (review 11-24) says it in the identity band and the chambers.
    expect(screen.getByText(/joining before 1\.0/i)).toBeTruthy();
    expect(screen.getByText(/What you.re signing up for/i)).toBeTruthy();
  });
});

describe("the reset notice", () => {
  it("says NOTHING when the server states no policy", () => {
    useStore.setState({ serverFacts: {} });
    render(<StartScreen />);
    expect(screen.queryByTestId("reset-notice")).toBeNull();
  });

  it("says what is kept, then the Archivist's reason, when the server states a policy", () => {
    useStore.setState({ serverFacts: { resetPolicy: "the demo world resets nightly" } });
    render(<StartScreen />);
    const notice = screen.getByTestId("reset-notice");
    // ⭐ The durable record: characters and standing outlive the night.
    expect(notice.textContent).toMatch(
      /Your characters and their standing are kept; everything else — what you carried, what you built — starts over\./,
    );
    expect(screen.getByTestId("reset-reason").textContent).toBe("the demo world resets nightly");
    // ⚠ The old line said characters and standing start over — now false.
    expect(notice.textContent).not.toMatch(/characters, standing, what you built/i);
  });
});

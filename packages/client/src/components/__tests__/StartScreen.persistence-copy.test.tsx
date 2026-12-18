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
    expect(screen.getByText(/joining before Ratification/i)).toBeTruthy();
    expect(screen.getByText(/What you.re signing up for/i)).toBeTruthy();
  });
});

describe("the reset notice", () => {
  it("says NOTHING when the server states no policy", () => {
    useStore.setState({ serverFacts: {} });
    render(<StartScreen />);
    expect(screen.queryByTestId("reset-notice")).toBeNull();
  });

  it("names the survivor when the server states a policy", () => {
    useStore.setState({ serverFacts: { resetPolicy: "The world resets nightly" } });
    render(<StartScreen />);
    const notice = screen.getByTestId("reset-notice");
    expect(notice.textContent).toContain("The world resets nightly");
    // ⚠ Not "nothing survives" — one thing does, and a notice that got
    // that backwards would be a different lie in the same place.
    expect(notice.textContent).toMatch(/published news survives/i);
  });
});

/*
 * ⭐ live-ops D20: the front door says what is true of THIS box. While the
 * wipe is armed the server sends its policy; otherwise it sends `kept`, and
 * the same slot says the opposite sentence. Each is asserted ABSENT in the
 * other state, and with neither fact (still booting) both are absent.
 */
describe("the kept notice (live-ops D20)", () => {
  const KEPT = "Your characters and what they own are kept.";

  it("says what is kept when the server reports the wipe is not armed — and no reset notice", () => {
    useStore.setState({ serverFacts: { kept: true } });
    render(<StartScreen />);
    expect(screen.getByTestId("kept-notice").textContent).toBe(KEPT);
    expect(screen.queryByTestId("reset-notice")).toBeNull();
    expect(document.body.textContent ?? "").not.toMatch(/resets nightly/i);
  });

  it("is absent while a wipe is armed", () => {
    useStore.setState({ serverFacts: { resetPolicy: "The world resets nightly" } });
    render(<StartScreen />);
    expect(screen.queryByTestId("kept-notice")).toBeNull();
    expect(document.body.textContent ?? "").not.toContain(KEPT);
  });

  it("says neither with neither fact", () => {
    useStore.setState({ serverFacts: {} });
    render(<StartScreen />);
    expect(screen.queryByTestId("kept-notice")).toBeNull();
    expect(screen.queryByTestId("reset-notice")).toBeNull();
  });
});

describe("the footer's version line (live-ops)", () => {
  it("shows the running build when the server names one, and nothing otherwise", () => {
    useStore.setState({
      serverFacts: { build: { sha: "4c758d6aa", at: "2026-12-19T18:02:00-08:00", version: "2026.51 · alpha", name: "" } },
    });
    const { unmount } = render(<StartScreen />);
    expect(screen.getByTestId("footer-version").textContent).toBe("Saxonberg 2026.51 · alpha");
    unmount();
    useStore.setState({ serverFacts: {} });
    render(<StartScreen />);
    expect(screen.queryByTestId("footer-version")).toBeNull();
  });
});

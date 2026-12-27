/**
 * The front page in each state the accepted design draws (front-page W7):
 * launch (`Home`, `PhoneLaunch`), busy (`HomeBusy`, `PhoneBusy`), full
 * (`HomeFull`), quiet (`HomeQuiet`), and the sign-in panel's age question and
 * refusal in place (`AgeQuestion`, `AgeUnder`) — each rendered from a fixture
 * `FrontResponse`, the live data in place of the drawing's examples.
 *
 * jsdom applies no container query, so the phone frames are checked by what
 * decides them: the SOURCE order (the live section, then sign-in, then the
 * houses), which is the phone's order.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { FrontResponse } from "@saxonberg/types";
import { StartScreen } from "../../StartScreen";
import { useStore } from "../../../store";
import { formatShowTime, showTimeParts } from "../../../lib/stream/showTime";
import { BUSY, FULL, GIGS_ONLY, GOODS_ONLY, LAUNCH, NEXT_SHOW, FOLLOWING_SHOW, QUIET, release, serve } from "./fixtures";

function load(front: FrontResponse, notices = [release()], search = ""): void {
  window.history.replaceState({}, "", `/${search}`);
  vi.stubGlobal("fetch", vi.fn(serve(front, notices)));
  useStore.setState({
    serverFacts: {},
    configuredProviders: ["google"],
    front,
    playerClosed: false,
    ageAsk: false,
  });
}

/** The sign-in popup's answer, as its return posts it. */
const popupAnswers = (result: "success" | "age"): void => {
  const data = { type: "sx-auth", result, via: result === "success" ? "google" : null };
  window.dispatchEvent(new MessageEvent("message", { origin: window.location.origin, data }));
};

const text = (id: string): string => screen.getByTestId(id).textContent ?? "";

/** Whether `a` comes before `b` in the document. */
const before = (a: Element, b: Element): boolean =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState({}, "", "/");
});

describe("the launch state (Home, PhoneLaunch)", () => {
  it("the masthead, the copy, the three houses with their blocks, Coming up and the footer", async () => {
    load(LAUNCH);
    render(<StartScreen />);
    // Host bar and masthead.
    expect(document.body.textContent).toContain("Pantera's Box, running the Saxonberg platform");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Saxonberg");
    expect(document.body.textContent).toContain("Gamified government for digital communities.");
    expect(text("masthead-name")).toBe("Bobalu Smallberries");
    expect(text("masthead-seat")).toBe("Acting Prime Minister");
    // The plain white @ — no avatar image, no glow filter anywhere.
    expect(text("masthead")).toContain("@");
    expect(document.querySelector("filter")).toBeNull();
    // The copy, word for word.
    expect(document.body.textContent).toContain(
      "A multiplayer text game you play in your browser. You make a character, explore, talk to whoever is around, and earn and spend money. The government is part of the game, and the players run it.",
    );
    expect(document.body.textContent).toContain(
      "The rules are written down in the Compact, and players can amend them. It's early days: there's a lounge, a bar, a market street, and a community getting started.",
    );
    expect(document.body.textContent).toContain(
      "Make, fund or play. Each one earns you a say in its own house, and it takes two of the three houses to decide something. Pick any one, or do all three.",
    );
    // Make.
    expect(text("house-make")).toContain("MakeThe Labor HouseHelp run the community as it grows. The work earns you a say.");
    expect(text("make-block")).toContain("The Moderators' Guild is taking applications");
    expect(text("make-block")).toContain(
      "The guild is how you qualify. Once you're in, you can be assigned to one or more of these roles.",
    );
    expect(screen.getAllByTestId("make-role").map((r) => r.textContent)).toEqual([
      "Constable keeps the peace, for the Constabulary5 open",
      "Moderator keeps the channels, for the Saxonberg Post2 open",
      "Floor deputy keeps order on the floor, for the Sergeant at Arms3 open",
    ]);
    expect(text("apply-inside")).toBe("Apply inside");
    // Fund: estimated, $0 of about $244, an empty bar; unclaimed 0.
    expect(text("fund-costs")).toBe("December's running costs estimated$0 of about $244");
    const bar = screen.getByTestId("fund-bar");
    expect(bar.getAttribute("role")).toBe("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("0");
    expect(bar.getAttribute("aria-valuetext")).toBe("$0 raised of about $244");
    expect(text("fund-unclaimed")).toBe("0");
    expect(text("fund-block")).toContain(
      "Donations from Twitch, YouTube and Kick land here until the person who gave signs in.",
    );
    // Play (D81): goods and gigs from any house, each naming its house and pay; the gloss once.
    expect(text("play-goods")).toContain("Goods");
    expect(screen.getAllByTestId("play-good").map((r) => r.textContent)).toEqual([
      "Ale, a keg Dave's Bar30z",
      "Gin, two bottles Dave's Bar20z",
      "Limes, two bags Dave's Bar4z",
    ]);
    expect(text("play-gigs")).toContain("Gigs");
    expect(screen.getAllByTestId("play-gig").map((r) => r.textContent)).toEqual([
      "Courier: whatever needs stocking, from Market Street Dave's Bar3z",
      "Shop hand the testbed chandlery3 zorkmids a game-hour",
      "Rope hand the Wharfside ropewalk2 zorkmids a game-hour",
    ]);
    expect(text("play-block").split("Pays (zorkmids)")).toHaveLength(2);
    // ⭐ D83: the run's posted title is the only place the street is named.
    expect(text("play-block")).not.toMatch(/is buying supplies|a run/);
    expect(text("play-block").split("Market Street")).toHaveLength(2);
    expect(text("order-inside")).toBe("Take an order inside");
    expect(screen.queryByTestId("play-more")).toBeNull();
    // No live section; nobody inside → the next broadcast in its place.
    expect(screen.queryByTestId("live-section")).toBeNull();
    expect(screen.queryByTestId("people-inside")).toBeNull();
    expect(text("next-broadcast")).toBe(`Next broadcast ${formatShowTime(NEXT_SHOW)}`);
    // Coming up: the broadcast, then the undated row.
    const rows = screen.getAllByTestId("coming-up-row").map((r) => r.textContent);
    const { day, clock } = showTimeParts(NEXT_SHOW);
    expect(rows).toEqual([
      `${day}The weekly broadcast from the Acting PM, ${clock}`,
      "To be setElections for the Speakers of all three houses. Every seat is vacant.",
    ]);
    expect(screen.queryByTestId("full-calendar")).toBeNull();
    // The Office's one notice, opening its own page.
    const link = await screen.findByTestId("notice-link");
    expect(link.getAttribute("href")).toBe("?notice=r1");
    expect(screen.queryByTestId("archive-link")).toBeNull();
    // The footer, with Terms of use and Privacy.
    const footer = text("front-footer");
    expect(footer).toContain(
      "Saxonberg is open source, and your community can run its own. Pantera's Box is the game studio that is its main contributor.",
    );
    expect(screen.getByTestId("footer-terms").getAttribute("href")).toBe("/?policy=terms");
    expect(screen.getByTestId("footer-privacy").getAttribute("href")).toBe("/?policy=privacy");
    expect(
      [...screen.getByTestId("front-footer").querySelectorAll("a")].map((a) => a.textContent),
    ).toEqual([
      "panterasbox.com",
      "Twitch",
      "YouTube",
      "Kick",
      "Source (AGPL)",
      "Conduct code",
      "Moderation log",
      "Capital terms",
      "Terms of use",
      "Privacy",
    ]);
  });

  it("⛔ nothing the design retired: no hiring hall, no offline tile, no capital · members line, no Ratification", () => {
    load(LAUNCH);
    render(<StartScreen />);
    const all = document.body.textContent ?? "";
    for (const gone of [
      /What you.re signing up for/,
      /Articles of Enrollment/,
      /Ratification/,
      /1\.0/,
      /unpaid/,
      /yours to wander/,
      /Your characters and what they own are kept/,
      /Also hiring/i,
      /Offline/,
      /members/,
    ]) {
      expect(all).not.toMatch(gone);
    }
  });

  it("the phone order is the source order: the masthead, sign-in, then the houses, then the news and Coming up", async () => {
    load(LAUNCH);
    render(<StartScreen />);
    const masthead = screen.getByTestId("masthead");
    const signIn = screen.getByTestId("sign-in-panel");
    const make = screen.getByTestId("house-make");
    const coming = screen.getByTestId("coming-up");
    const news = await screen.findByTestId("latest");
    expect(before(masthead, signIn)).toBe(true);
    expect(before(signIn, make)).toBe(true);
    expect(before(make, news)).toBe(true);
    expect(before(news, coming)).toBe(true);
  });
});

describe("the busy state (HomeBusy, PhoneBusy)", () => {
  it("live: the player top left with Live now and the broadcast's name; people inside; Coming up the following Saturday", () => {
    load(BUSY);
    render(<StartScreen />);
    const live = screen.getByTestId("live-section");
    expect(live.textContent).toBe("Live nowThe weekly broadcast from the Acting PMContinue watching inside");
    expect(live.querySelector('[data-testid="player-dock"]')).not.toBeNull();
    // Phone: the player first, then sign-in.
    expect(before(live, screen.getByTestId("sign-in-panel"))).toBe(true);
    expect(text("people-inside")).toBe("4 people inside right now");
    expect(screen.queryByTestId("next-broadcast")).toBeNull();
    const { day } = showTimeParts(FOLLOWING_SHOW);
    expect(screen.getAllByTestId("coming-up-row")[0]!.textContent).toContain(day);
  });

  it("⭐ Continue watching inside goes to the sign-in panel and keeps the playing carrier for inside (D17)", () => {
    load(BUSY);
    render(<StartScreen />);
    const link = screen.getByTestId("continue-watching");
    expect(link.getAttribute("href")).toBe("#signin");
    fireEvent.click(link);
    expect(JSON.parse(window.sessionStorage.getItem("saxonberg.arrival") ?? "{}").carrier).toBe("twitch");
  });

  it("one person inside is one person", () => {
    load({ ...BUSY, inside: 1 });
    render(<StartScreen />);
    expect(text("people-inside")).toBe("1 person inside right now");
  });
});

describe("the full state (HomeFull)", () => {
  it("five notices and Every notice; five rows and The full calendar; All N goods and jobs", async () => {
    const notices = Array.from({ length: 6 }, (_, i) => release({ releaseId: `n${i}`, headline: `Notice ${i}` }));
    load(FULL, notices);
    render(<StartScreen />);
    await waitFor(() => expect(screen.getAllByTestId("notice")).toHaveLength(5));
    expect(screen.getByTestId("archive-link").textContent).toBe("Every notice");
    expect(screen.getByTestId("archive-link").getAttribute("href")).toBe("?archive");
    const rows = screen.getAllByTestId("coming-up-row");
    expect(rows).toHaveLength(5);
    expect(rows.map((r) => r.textContent).join("|")).not.toContain("To be set");
    expect(text("full-calendar")).toBe("The full calendar");
    expect(text("play-more")).toBe("All 9 goods and jobs");
    expect(screen.getByTestId("play-more").getAttribute("href")).toBe("#signin");
    expect(text("people-inside")).toBe("1 person inside right now");
  });
});

describe("the quiet state (HomeQuiet)", () => {
  it("nothing bought or hiring, no notices, no ad: each house its heading and line, Play its link; Coming up full width", async () => {
    load(QUIET, []);
    render(<StartScreen />);
    expect(screen.queryByTestId("make-block")).toBeNull();
    // ⭐ Nothing bought or hiring anywhere: Play shows only its link (D81).
    expect(screen.queryByTestId("play-goods")).toBeNull();
    expect(screen.queryByTestId("play-gigs")).toBeNull();
    expect(text("play-block")).toBe("Take an order inside");
    expect(text("house-play")).toBe(
      "PlayThe Consumer HouseYou get this one just by showing up. You start with some money, a few places to spend it, and a few ways to earn more.Take an order inside",
    );
    // Fund always shows, 0 included.
    expect(text("fund-unclaimed")).toBe("0");
    await new Promise((r) => setTimeout(r, 10));
    expect(screen.queryByTestId("latest")).toBeNull();
    expect(screen.getByTestId("coming-up")).toBeTruthy();
  });

  it("Play with goods only: the Goods list heads the figures, no Gigs list (D81)", () => {
    load({ ...QUIET, play: GOODS_ONLY });
    render(<StartScreen />);
    expect(screen.getAllByTestId("play-good")).toHaveLength(3);
    expect(screen.queryByTestId("play-gigs")).toBeNull();
    expect(text("play-block")).toContain("Pays (zorkmids)");
    expect(screen.queryByTestId("play-more")).toBeNull();
  });

  it("Play with gigs only: the Gigs list, which heads the figures, no Goods list (D81)", () => {
    load({ ...QUIET, play: GIGS_ONLY });
    render(<StartScreen />);
    expect(screen.getAllByTestId("play-gig").map((r) => r.textContent)).toEqual([
      "Courier: whatever needs stocking, from Market Street Dave's Bar3z",
      "Shop hand the testbed chandlery3 zorkmids a game-hour",
      "Rope hand the Wharfside ropewalk2 zorkmids a game-hour",
    ]);
    expect(screen.queryByTestId("play-goods")).toBeNull();
    expect(text("play-block").split("Pays (zorkmids)")).toHaveLength(2);
    expect(text("order-inside")).toBe("Take an order inside");
  });

  it("real or absent: no inside slice → neither line; no fund slice → no figures; no masthead → no holder", () => {
    load({ events: LAUNCH.events });
    render(<StartScreen />);
    expect(screen.queryByTestId("people-inside")).toBeNull();
    expect(screen.queryByTestId("next-broadcast")).toBeNull();
    expect(screen.queryByTestId("fund-block")).toBeNull();
    expect(screen.queryByTestId("masthead")).toBeNull();
    expect(screen.queryByTestId("live-section")).toBeNull();
  });

  it("booked: estimated goes; the bar fills by support's share", () => {
    load({
      ...LAUNCH,
      fund: { costs: { month: "2026-12", costsCents: 24_400, supportCents: 6_100, estimated: false }, unclaimed: 120 },
    });
    render(<StartScreen />);
    expect(text("fund-costs")).toBe("December's running costs $61 of about $244");
    expect(screen.getByTestId("fund-bar").getAttribute("aria-valuenow")).toBe("25");
    expect(text("fund-unclaimed")).toBe("120");
  });
});

describe("the sign-in panel in place (SignIn, AgeQuestion, AgeUnder)", () => {
  it("the shipped buttons, the guest row and its line, the alpha line", () => {
    load(LAUNCH);
    render(<StartScreen />);
    const panel = screen.getByTestId("sign-in-panel");
    expect(panel.textContent).toContain("Sign in");
    expect(screen.getAllByTestId(/^provider-/).map((b) => b.textContent)).toEqual([
      "Continue with Google",
      "Continue with Twitch",
      "Continue with Kick",
    ]);
    // Twitch and Kick have no keys here: greyed.
    expect((screen.getByTestId("provider-twitch") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId("provider-google") as HTMLButtonElement).disabled).toBe(false);
    expect(text("guest-button")).toBe("Look around as a guest");
    expect(text("guest-warning")).toBe("A guest keeps nothing, and nobody can find them.");
    expect(text("alpha-line")).toBe("Saxonberg is in alpha. Your characters and what they own may not carry over to beta.");
    expect(screen.queryByTestId("reset-notice")).toBeNull();
  });

  it("the reset sentence only when the server states a policy (G8)", () => {
    load(LAUNCH);
    useStore.setState({ serverFacts: { resetPolicy: "The world resets nightly" } });
    render(<StartScreen />);
    expect(text("reset-notice")).toMatch(/^The world resets nightly\. Published news survives/);
  });

  it("⭐ the guest's button swaps the panel for the age question in place", () => {
    load(LAUNCH);
    render(<StartScreen />);
    fireEvent.click(screen.getByTestId("guest-button"));
    const question = screen.getByTestId("age-question");
    expect(screen.getByTestId("sign-in-panel").contains(question)).toBe(true);
    expect(question.textContent).toContain("What year were you born?");
    expect(question.textContent).toContain("We keep only whether you are 13 or older. Terms of use · Privacy");
    expect(screen.queryByTestId("guest-button")).toBeNull();
  });

  it("⭐ under 13: the one-line refusal, no way back, nothing sent; the browser remembers it", () => {
    load(LAUNCH);
    const fetchSpy = vi.mocked(globalThis.fetch);
    render(<StartScreen />);
    fireEvent.click(screen.getByTestId("guest-button"));
    const now = new Date();
    fireEvent.change(screen.getByTestId("age-year"), { target: { value: String(now.getFullYear() - 12) } });
    fireEvent.change(screen.getByTestId("age-month"), { target: { value: "0" } });
    const calls = fetchSpy.mock.calls.length;
    fireEvent.click(screen.getByTestId("age-continue"));
    expect(text("age-refusal")).toBe("Sorry — you need to be 13 or older to play Saxonberg.");
    expect(screen.queryByTestId("age-question")).toBeNull();
    expect(screen.queryByTestId("guest-button")).toBeNull();
    expect(fetchSpy.mock.calls.length).toBe(calls);
    expect(window.localStorage.getItem("saxonberg.age")).toBe("under");
    // A return: the refusal again.
    cleanup();
    render(<StartScreen />);
    expect(screen.getByTestId("age-refusal")).toBeTruthy();
  });

  it("⭐ born this month 13 years ago: refused; last month: proceeds — the guest is entered", async () => {
    load(LAUNCH);
    render(<StartScreen />);
    const now = new Date();
    fireEvent.click(screen.getByTestId("guest-button"));
    fireEvent.change(screen.getByTestId("age-year"), { target: { value: String(now.getFullYear() - 13) } });
    fireEvent.change(screen.getByTestId("age-month"), { target: { value: String(now.getMonth()) } });
    fireEvent.click(screen.getByTestId("age-continue"));
    expect(screen.getByTestId("age-refusal")).toBeTruthy();

    cleanup();
    window.localStorage.clear();
    load(LAUNCH);
    render(<StartScreen />);
    fireEvent.click(screen.getByTestId("guest-button"));
    const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    fireEvent.change(screen.getByTestId("age-year"), { target: { value: String(last.getFullYear() - 13) } });
    fireEvent.change(screen.getByTestId("age-month"), { target: { value: String(last.getMonth()) } });
    await act(async () => {
      fireEvent.click(screen.getByTestId("age-continue"));
    });
    expect(screen.queryByTestId("age-refusal")).toBeNull();
    expect(window.localStorage.getItem("saxonberg.age")).toBe("ok");
    expect(vi.mocked(globalThis.fetch).mock.calls.some(([u]) => String(u).endsWith("/auth/guest"))).toBe(true);
  });

  it("⭐ a provider signs in first: an account that answered goes straight in, never asked (D85)", async () => {
    load(LAUNCH);
    const onAuthChanged = vi.fn();
    const open = vi.spyOn(window, "open").mockReturnValue({ closed: false } as Window);
    render(<StartScreen onAuthChanged={onAuthChanged} />);
    fireEvent.click(screen.getByTestId("provider-google"));
    expect(screen.queryByTestId("age-question")).toBeNull();
    // This browser never answered, so the start says nothing of an answer.
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/google\?popup=1$/), "sx-signin", expect.any(String));
    act(() => popupAnswers("success"));
    expect(onAuthChanged).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("age-question")).toBeNull();
  });

  it("⭐ a new person is asked after signing in, and the sign-in runs again with the answer (D85)", () => {
    load(LAUNCH);
    const onAuthChanged = vi.fn();
    const open = vi.spyOn(window, "open").mockReturnValue({ closed: false } as Window);
    // Storage blocked: the answer still rides, so the question never loops.
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    render(<StartScreen onAuthChanged={onAuthChanged} />);
    fireEvent.click(screen.getByTestId("provider-google"));
    act(() => popupAnswers("age"));
    expect(screen.getByTestId("age-question")).toBeTruthy();
    expect(onAuthChanged).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId("age-year"), { target: { value: "1990" } });
    fireEvent.change(screen.getByTestId("age-month"), { target: { value: "4" } });
    fireEvent.click(screen.getByTestId("age-continue"));
    expect(open).toHaveBeenCalledTimes(2);
    expect(open.mock.calls[1]![0]).toMatch(/\/auth\/google\?over13=1&popup=1$/);
    act(() => popupAnswers("success"));
    expect(onAuthChanged).toHaveBeenCalledTimes(1);
  });

  it("⭐ a new person under 13 is refused after signing in, and no second sign-in runs (D85)", () => {
    load(LAUNCH);
    const open = vi.spyOn(window, "open").mockReturnValue({ closed: false } as Window);
    render(<StartScreen />);
    fireEvent.click(screen.getByTestId("provider-google"));
    act(() => popupAnswers("age"));
    fireEvent.change(screen.getByTestId("age-year"), { target: { value: String(new Date().getFullYear() - 12) } });
    fireEvent.change(screen.getByTestId("age-month"), { target: { value: "0" } });
    fireEvent.click(screen.getByTestId("age-continue"));
    expect(screen.getByTestId("age-refusal")).toBeTruthy();
    expect(open).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem("saxonberg.age")).toBe("under");
  });

  it("⭐ a shared computer: refused once, an account still signs in and a new person is refused unasked (D86)", () => {
    load(LAUNCH);
    window.localStorage.setItem("saxonberg.age", "under");
    const onAuthChanged = vi.fn();
    const open = vi.spyOn(window, "open").mockReturnValue({ closed: false } as Window);
    render(<StartScreen onAuthChanged={onAuthChanged} />);
    expect(screen.getByTestId("age-refusal")).toBeTruthy();
    // New here: the refusal, and never the question.
    fireEvent.click(screen.getByTestId("provider-google"));
    act(() => popupAnswers("age"));
    expect(screen.getByTestId("age-refusal")).toBeTruthy();
    expect(screen.queryByTestId("age-question")).toBeNull();
    // An account that has answered: in.
    fireEvent.click(screen.getByTestId("provider-google"));
    expect(open.mock.calls[1]![0]).toMatch(/\/auth\/google\?popup=1$/);
    act(() => popupAnswers("success"));
    expect(onAuthChanged).toHaveBeenCalledTimes(1);
  });

  it("⭐ a browser that already answered carries the answer in the popup's start (D16)", () => {
    load(LAUNCH);
    window.localStorage.setItem("saxonberg.age", "ok");
    const open = vi.spyOn(window, "open").mockReturnValue({ closed: false } as Window);
    render(<StartScreen />);
    fireEvent.click(screen.getByTestId("provider-google"));
    // 13 or older already answered in this browser: no second question.
    expect(screen.queryByTestId("age-question")).toBeNull();
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/google\?over13=1&popup=1$/), "sx-signin", expect.any(String));
  });

  it("⭐ an account made before the question is asked first, and its answer goes to the server (D14)", async () => {
    load(LAUNCH);
    useStore.setState({ ageAsk: true });
    const onAuthChanged = vi.fn();
    const fetchMock = vi.fn(async (url: RequestInfo | URL, _init?: RequestInit) =>
      String(url).endsWith("/auth/age")
        ? ({ ok: true, json: async () => ({ ageAsked: true }) } as unknown as Response)
        : new Promise<Response>(() => undefined),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<StartScreen onAuthChanged={onAuthChanged} />);
    expect(screen.getByTestId("age-question")).toBeTruthy();
    fireEvent.change(screen.getByTestId("age-year"), { target: { value: "1990" } });
    fireEvent.change(screen.getByTestId("age-month"), { target: { value: "4" } });
    fireEvent.click(screen.getByTestId("age-continue"));
    await waitFor(() => expect(onAuthChanged).toHaveBeenCalled());
    const call = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/auth/age"))!;
    expect((call[1] as RequestInit).body).toBe("{}");
    expect(useStore.getState().ageAsk).toBe(false);
  });
});

describe("the views in place of the page", () => {
  it("?policy=terms renders the terms with Back", async () => {
    window.history.replaceState({}, "", "/?policy=terms");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: RequestInfo | URL) =>
        String(url).includes("/api/front/policy/terms")
          ? ({ ok: true, json: async () => ({ name: "terms", body: "Nothing in alpha is promised to carry over to beta." }) } as unknown as Response)
          : new Promise<Response>(() => undefined),
      ),
    );
    useStore.setState({ front: null, serverFacts: {}, configuredProviders: ["google"], ageAsk: false });
    render(<StartScreen />);
    expect((await screen.findByTestId("policy-body")).textContent).toContain(
      "Nothing in alpha is promised to carry over to beta.",
    );
    expect(screen.getByTestId("policy-back").textContent).toBe("Back");
    expect(screen.queryByTestId("sign-in-panel")).toBeNull();
  });

  it("?notice=<id> renders the notice's own page with Every notice", async () => {
    window.history.replaceState({}, "", "/?notice=r9");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: RequestInfo | URL) =>
        String(url).includes("/api/press/release/r9")
          ? ({ ok: true, json: async () => release({ releaseId: "r9", headline: "The week", body: "All the notes." }) } as unknown as Response)
          : new Promise<Response>(() => undefined),
      ),
    );
    useStore.setState({ front: null, serverFacts: {}, configuredProviders: ["google"], ageAsk: false });
    render(<StartScreen />);
    expect((await screen.findByTestId("notice-page-headline")).textContent).toBe("The week");
    expect(text("notice-page")).toContain("From the Office of the Prime Minister");
    expect(text("notice-page-body")).toBe("All the notes.");
    expect(screen.getByTestId("notice-back").getAttribute("href")).toBe("?archive");
  });
});

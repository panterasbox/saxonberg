/**
 * Sign-in in a popup (front-page D16): the popup's return is read from its
 * query, told to the opener (same origin) and closed; the opener hears it
 * once — by the message, or by the popup closing — and a blocked popup is a
 * redirect with the same flags.
 */

import { describe, it, expect, afterEach, vi } from "vitest";
import { answerOpener, readPopupReturn, signInUrl, startSignIn } from "../popup";

afterEach(() => {
  Object.defineProperty(window, "opener", { configurable: true, value: null });
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.history.replaceState({}, "", "/");
});

describe("readPopupReturn", () => {
  it("reads success / age / failure only on a popup's return", () => {
    expect(readPopupReturn("?auth=success&via=google&popup=1")).toEqual({ type: "sx-auth", result: "success", via: "google" });
    expect(readPopupReturn("?auth=age&popup=1")).toEqual({ type: "sx-auth", result: "age", via: null });
    expect(readPopupReturn("?auth=failure&popup=1")?.result).toBe("failure");
    expect(readPopupReturn("?auth=success&via=google")).toBeNull();
    expect(readPopupReturn("?auth=other&popup=1")).toBeNull();
  });
});

describe("signInUrl", () => {
  it("carries the age answer only when there is one, and the popup flag when it is one", () => {
    expect(signInUrl("http://x/auth/google", true, true)).toBe("http://x/auth/google?over13=1&popup=1");
    expect(signInUrl("http://x/auth/google", false, true)).toBe("http://x/auth/google?over13=1");
    expect(signInUrl("http://x/auth/google", true, false)).toBe("http://x/auth/google?popup=1");
    expect(signInUrl("http://x/auth/google", false, false)).toBe("http://x/auth/google");
  });
});

describe("answerOpener", () => {
  it("in a popup: posts the answer to the opener, same origin, and closes", () => {
    const post = vi.fn();
    Object.defineProperty(window, "opener", { configurable: true, value: { closed: false, postMessage: post } });
    const close = vi.spyOn(window, "close").mockImplementation(() => undefined);
    window.history.replaceState({}, "", "/?auth=success&via=twitch&popup=1");
    expect(answerOpener()).toBe(true);
    expect(post).toHaveBeenCalledWith({ type: "sx-auth", result: "success", via: "twitch" }, window.location.origin);
    expect(close).toHaveBeenCalled();
  });

  it("no opener: not a popup — the flag is dropped and the page carries on", () => {
    Object.defineProperty(window, "opener", { configurable: true, value: null });
    // A tab the person opened themselves: the browser will not let it close.
    vi.spyOn(window, "close").mockImplementation(() => undefined);
    window.history.replaceState({}, "", "/?auth=success&via=twitch&popup=1");
    expect(answerOpener()).toBe(false);
    expect(window.location.search).toBe("?auth=success&via=twitch");
  });

  it("an ordinary load is not a popup", () => {
    expect(answerOpener()).toBe(false);
  });
});

/** One same-origin channel, as every page and popup of the origin shares it. */
class FakeChannel {
  static open = new Set<FakeChannel>();
  onmessage: ((e: { data: unknown }) => void) | null = null;
  constructor(readonly name: string) {
    FakeChannel.open.add(this);
  }
  postMessage(data: unknown): void {
    for (const c of FakeChannel.open) if (c !== this && c.name === this.name) c.onmessage?.({ data });
  }
  close(): void {
    FakeChannel.open.delete(this);
  }
}

describe("a popup cut off from its opener (finalize audit 10)", () => {
  it("⭐ reads as closed, so the page re-reads who is signed in; its answer still arrives, once", () => {
    vi.stubGlobal("BroadcastChannel", FakeChannel);
    vi.useFakeTimers();
    const popup = { closed: true };
    vi.spyOn(window, "open").mockReturnValue(popup as Window);
    const done = vi.fn();
    startSignIn("http://x/auth/google", false, done);
    vi.advanceTimersByTime(2_000);
    expect(done.mock.calls).toEqual([[null]]);
    // The popup comes home with no opener: the channel carries its answer.
    Object.defineProperty(window, "opener", { configurable: true, value: null });
    vi.spyOn(window, "close").mockImplementation(() => undefined);
    window.history.replaceState({}, "", "/?auth=age&popup=1");
    answerOpener();
    window.history.replaceState({}, "", "/?auth=age&popup=1");
    answerOpener();
    expect(done.mock.calls).toEqual([[null], [{ type: "sx-auth", result: "age", via: null }]]);
    expect(FakeChannel.open.size).toBe(0);
    vi.unstubAllGlobals();
  });
});

describe("startSignIn", () => {
  it("hears the popup's message once, from its own origin only", () => {
    vi.spyOn(window, "open").mockReturnValue({ closed: false } as Window);
    const done = vi.fn();
    startSignIn("http://x/auth/google", true, done);
    window.dispatchEvent(new MessageEvent("message", { origin: "http://evil.example", data: { type: "sx-auth", result: "success", via: "google" } }));
    expect(done).not.toHaveBeenCalled();
    const data = { type: "sx-auth", result: "success", via: "google" };
    window.dispatchEvent(new MessageEvent("message", { origin: window.location.origin, data }));
    window.dispatchEvent(new MessageEvent("message", { origin: window.location.origin, data }));
    expect(done).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith(data);
  });

  it("the popup closing with no answer is heard as null", () => {
    vi.useFakeTimers();
    const popup = { closed: false };
    vi.spyOn(window, "open").mockReturnValue(popup as Window);
    const done = vi.fn();
    startSignIn("http://x/auth/google", true, done);
    popup.closed = true;
    vi.advanceTimersByTime(600);
    expect(done).toHaveBeenCalledWith(null);
  });

  it("a blocked popup is a redirect with the same flags", () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    const assign = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, assign } as unknown as Location);
    startSignIn("http://x/auth/google", true, vi.fn());
    expect(assign).toHaveBeenCalledWith("http://x/auth/google?over13=1");
  });
});

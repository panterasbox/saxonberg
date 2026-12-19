/**
 * The reconnect machine in reboot mode, the self-refresh and the once-only
 * notice.
 *
 * ⚠ A separate file, like `heartbeat.test.ts`: `websocket.test.ts` is one of
 * the reconnect machine's frozen guards, and nothing here changes what a
 * drop the server did NOT announce does — which the first block re-asserts.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_SUBSCRIPTIONS, type BuildState } from "@saxonberg/types";
import { useStore } from "../../store/index";
import { websocketClient } from "../websocket";
import { NEWER_CLIENT_LINE, REBOOT_RETRY_MS } from "../reboot";

class MockWebSocket {
  /** `send` checks the socket is open against the global's constant. */
  static readonly OPEN = 1;
  public readyState: number = 1;
  public sent: Array<{ type: string; payload?: unknown }> = [];
  public onopen: ((ev: Event) => unknown) | null = null;
  public onmessage: ((ev: MessageEvent) => unknown) | null = null;
  public onclose: ((ev: CloseEvent) => unknown) | null = null;
  public onerror: ((ev: Event) => unknown) | null = null;
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.readyState = 3;
  }
}

interface Privates {
  ws: MockWebSocket | null;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  reconnectAttempts: number;
  rebootMode: boolean;
  intentionalDisconnect: boolean;
  bundleBuild: string | undefined;
  noticedClient: string | null;
  url: string;
  attemptReconnect: () => void;
  handleConnectionEstablished: (p: unknown) => void;
  handleMessage: (data: string) => void;
  reloadPage: () => void;
}

const p = (): Privates => websocketClient as unknown as Privates;

const BUILD = { sha: "4c758d6aa11", at: "2026-12-19T18:02:00-08:00", version: "2026.51 · alpha", name: "" };
const UP: BuildState = { build: BUILD, reboot: null, rebooting: null, client: "aaa" };
const ZERO: BuildState = { ...UP, reboot: { at: 0, reason: "" }, rebooting: { since: Date.now(), estimateMs: 240_000 } };

function established(build: BuildState | undefined): unknown {
  return {
    socketId: "s",
    sessionId: "sess",
    userId: "u",
    interactiveStuffId: "i",
    avatarStuffId: "a",
    player: { _id: "p", name: "Player", pronouns: "they" },
    ...(build ? { build } : {}),
  };
}

/** A socket that is open, then closes on the client the way a real drop does. */
function openThenClose(): void {
  websocketClient.connect("ws://test");
  const ws = p().ws!;
  ws.readyState = 3;
  ws.onclose?.({} as CloseEvent);
}

function notices(): string[] {
  return useStore
    .getState()
    .frames.filter((f) => f.topic === "session.notice")
    .map((f) => f.body as string);
}

const RealWebSocket = globalThis.WebSocket;
let reload: ReturnType<typeof vi.fn>;

/** A world that answers `/auth/status` — or, by default, no world at all. */
let authStatus: ReturnType<typeof vi.fn>;

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) await Promise.resolve();
}

/** The socket a reconnect opened is refused (a browser sees a bare close). */
function refuseNextAttempt(): void {
  vi.advanceTimersByTime(REBOOT_RETRY_MS);
  p().ws!.readyState = 3;
  p().ws!.onclose?.({} as CloseEvent);
}

beforeEach(() => {
  vi.useFakeTimers();
  authStatus = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
  vi.stubGlobal("fetch", authStatus);
  globalThis.WebSocket = MockWebSocket as unknown as typeof WebSocket;
  const c = p();
  if (c.reconnectTimer) clearTimeout(c.reconnectTimer);
  c.reconnectTimer = null;
  c.ws = null;
  c.reconnectAttempts = 0;
  c.rebootMode = false;
  // A mock's close() fires no onclose, so a disconnect's flag would leak.
  c.intentionalDisconnect = false;
  c.bundleBuild = "aaa";
  c.noticedClient = null;
  reload = vi.fn();
  c.reloadPage = reload as unknown as () => void;
  window.sessionStorage.clear();
  useStore.setState({ frames: [], buildState: null, connectionPhase: "in-world" });
  useStore.getState().setAuth({ isAuthenticated: true, user: null, player: null });
});

afterEach(() => {
  const c = p();
  if (c.reconnectTimer) clearTimeout(c.reconnectTimer);
  c.reconnectTimer = null;
  c.ws = null;
  globalThis.WebSocket = RealWebSocket;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("reboot mode is entered only on the server's announcement", () => {
  it("⚠ an unannounced drop keeps the backoff and gives up", () => {
    useStore.getState().setBuildState(UP);
    openThenClose();
    expect(p().rebootMode).toBe(false);
    // The backoff's first step is a second, not the reboot's interval.
    const retryAt = useStore.getState().connection.retryAt!;
    expect(retryAt - Date.now()).toBe(1000);
    // Seven attempts, then `dropped`.
    for (let i = 0; i < 7; i++) {
      vi.advanceTimersByTime(30_000);
      p().ws!.readyState = 3;
      p().ws!.onclose?.({} as CloseEvent);
    }
    expect(useStore.getState().connection.link).toBe("dropped");
  });

  it("⭐ after the zero: a fixed short retry, and never a give-up", () => {
    useStore.getState().setBuildState(ZERO);
    openThenClose();
    expect(p().rebootMode).toBe(true);
    for (let i = 0; i < 40; i++) {
      const retryAt = useStore.getState().connection.retryAt!;
      expect(retryAt - Date.now()).toBe(REBOOT_RETRY_MS);
      vi.advanceTimersByTime(REBOOT_RETRY_MS);
      p().ws!.readyState = 3;
      p().ws!.onclose?.({} as CloseEvent);
    }
    expect(useStore.getState().connection.link).toBe("reconnecting");
    expect(p().reconnectTimer).not.toBeNull();
  });

  it("an intentional disconnect leaves reboot mode", () => {
    useStore.getState().setBuildState(ZERO);
    openThenClose();
    websocketClient.disconnect();
    expect(p().rebootMode).toBe(false);
  });
});

describe("⭐ reboot mode meets a world that no longer knows this session", () => {
  const answers = (body: unknown, status = 200) =>
    authStatus.mockResolvedValue({ ok: status < 400, status, json: async () => body } as Response);

  it("a world that answers \"not signed in\" ends reboot mode: the signed-out front door, no more retries", async () => {
    useStore.getState().setBuildState(ZERO);
    openThenClose();
    // The zero's own close asks nothing.
    expect(authStatus).not.toHaveBeenCalled();
    answers({ isAuthenticated: false, providers: [] });
    refuseNextAttempt();
    await settle();
    expect(authStatus).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/status$/), { credentials: "include" });
    expect(p().rebootMode).toBe(false);
    expect(p().reconnectTimer).toBeNull();
    const s = useStore.getState();
    expect(s.auth.isAuthenticated).toBe(false);
    expect(s.connectionPhase).toBe("unauthenticated");
    expect(s.connection.link).toBe("dropped");
    expect(s.buildState?.rebooting).toBeNull();
    expect(s.buildState?.reboot).toBeNull();
    // Nothing reconnects after it.
    vi.advanceTimersByTime(10 * REBOOT_RETRY_MS);
    expect(p().ws).toBeNull();
  });

  it("⚠ no world to answer (down, or the maintenance page's 503) keeps retrying", async () => {
    useStore.getState().setBuildState(ZERO);
    openThenClose();
    refuseNextAttempt();
    await settle();
    answers("<html>rebooting</html>", 503);
    refuseNextAttempt();
    await settle();
    expect(authStatus).toHaveBeenCalledTimes(2);
    expect(p().rebootMode).toBe(true);
    expect(p().reconnectTimer).not.toBeNull();
    expect(useStore.getState().auth.isAuthenticated).toBe(true);
  });

  it("⚠ a world that still knows the session keeps retrying", async () => {
    useStore.getState().setBuildState(ZERO);
    openThenClose();
    answers({ isAuthenticated: true });
    refuseNextAttempt();
    await settle();
    expect(p().rebootMode).toBe(true);
    expect(p().reconnectTimer).not.toBeNull();
    expect(useStore.getState().connectionPhase).toBe("in-world");
  });
});

describe("coming back", () => {
  it("⭐ the same client: no refresh, and the world is back", () => {
    useStore.getState().setBuildState(ZERO);
    openThenClose();
    p().ws = new MockWebSocket();
    p().handleConnectionEstablished(established(UP));
    expect(reload).not.toHaveBeenCalled();
    expect(notices()).toEqual(["The world is back. Saxonberg 2026.51 · alpha."]);
    expect(p().rebootMode).toBe(false);
    expect(useStore.getState().buildState?.rebooting).toBeNull();
  });

  it("⭐ a different client: the page refreshes itself, and the next page says the world is back", () => {
    useStore.getState().setBuildState(ZERO);
    openThenClose();
    p().ws = new MockWebSocket();
    p().handleConnectionEstablished(established({ ...UP, client: "bbb" }));
    expect(reload).toHaveBeenCalledTimes(1);
    // Never the notice on this path — the refresh IS the answer.
    expect(notices()).not.toContain(NEWER_CLIENT_LINE);

    // The new page (its bundle now the served one) reads the note once.
    p().bundleBuild = "bbb";
    useStore.setState({ frames: [] });
    p().handleConnectionEstablished(established({ ...UP, client: "bbb" }));
    expect(notices()).toEqual(["The world is back. Saxonberg 2026.51 · alpha."]);
    useStore.setState({ frames: [] });
    p().handleConnectionEstablished(established({ ...UP, client: "bbb" }));
    expect(notices()).toEqual([]);
  });

  it("⚠ a refreshed page that is still not the served client never refreshes again", () => {
    useStore.getState().setBuildState(ZERO);
    openThenClose();
    p().ws = new MockWebSocket();
    p().handleConnectionEstablished(established({ ...UP, client: "bbb" }));
    expect(reload).toHaveBeenCalledTimes(1);

    // The new page loaded the old bundle again (a cached page, a dev server).
    useStore.setState({ frames: [] });
    p().handleConnectionEstablished(established({ ...UP, client: "bbb" }));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(notices()).toEqual(["The world is back. Saxonberg 2026.51 · alpha.", NEWER_CLIENT_LINE]);
  });

  /** The roster a reconnect lands on: a restarted world holds no body for the socket. */
  function roster(...ids: string[]): void {
    p().handleMessage(
      JSON.stringify({
        id: `f-roster-${ids.join("-")}`,
        topic: "session.identity",
        body: "",
        meta: { timestamp: 0 },
        payload: { characters: ids.map((playerId) => ({ playerId, name: playerId, species: "Human", description: "" })) },
      }),
    );
  }
  const plays = (ws: MockWebSocket): string[] =>
    ws.sent.filter((m) => m.type === "command").map((m) => (m.payload as { text: string }).text);

  it("⭐ back where they stood: the roster after a reboot plays the character the page was playing", () => {
    p().ws = new MockWebSocket();
    p().handleConnectionEstablished(established(UP));
    p().ws = null;
    useStore.getState().setBuildState(ZERO);
    openThenClose();
    const ws = new MockWebSocket();
    p().ws = ws;
    roster("q", "p");
    expect(plays(ws)).toEqual(["play p"]);
  });

  it("⭐ the page the self-refresh loaded plays the same character, and says the world is back", () => {
    p().ws = new MockWebSocket();
    p().handleConnectionEstablished(established(UP));
    p().ws = null;
    useStore.getState().setBuildState(ZERO);
    openThenClose();
    p().ws = new MockWebSocket();
    p().handleConnectionEstablished(established({ ...UP, client: "bbb" }));
    expect(reload).toHaveBeenCalledTimes(1);

    // The new page: not in reboot mode, the previous page's note in hand.
    p().rebootMode = false;
    p().bundleBuild = "bbb";
    useStore.setState({ frames: [] });
    const ws = new MockWebSocket();
    p().ws = ws;
    roster("p");
    expect(plays(ws)).toEqual(["play p"]);
    p().handleConnectionEstablished(established({ ...UP, client: "bbb" }));
    expect(notices()).toEqual(["The world is back. Saxonberg 2026.51 · alpha."]);
    // The note is spent: a later roster (Switch character) is the player's to choose from.
    roster("p");
    expect(plays(ws)).toEqual(["play p"]);
  });

  it("⚠ a roster outside a reboot plays nothing", () => {
    p().ws = new MockWebSocket();
    p().handleConnectionEstablished(established(UP));
    p().ws = null;
    useStore.getState().setBuildState(UP);
    openThenClose();
    const ws = new MockWebSocket();
    p().ws = ws;
    roster("p");
    expect(plays(ws)).toEqual([]);
  });

  it("⚠ an ordinary reconnect is not a reboot: no line, no refresh", () => {
    useStore.getState().setBuildState(UP);
    openThenClose();
    p().ws = new MockWebSocket();
    p().handleConnectionEstablished(established({ ...UP, client: "bbb" }));
    expect(reload).not.toHaveBeenCalled();
    expect(notices()).toEqual([NEWER_CLIENT_LINE]);
  });
});

describe("a newer Saxonberg is offered once", () => {
  function delta(state: BuildState): void {
    p().handleMessage(
      JSON.stringify({
        type: "subscription-delta",
        frameId: 1,
        subscriptionId: SESSION_SUBSCRIPTIONS.build,
        rev: 1,
        changes: [{ op: "replace", key: "build", fields: state }],
      }),
    );
  }

  it("⭐ once per served build, however often it is reported", () => {
    p().ws = new MockWebSocket();
    p().handleConnectionEstablished(established(UP));
    expect(notices()).toEqual([]);
    delta({ ...UP, client: "bbb" });
    delta({ ...UP, client: "bbb" });
    p().handleConnectionEstablished(established({ ...UP, client: "bbb" }));
    expect(notices()).toEqual([NEWER_CLIENT_LINE]);
    // A still newer one is a new fact, told once more.
    delta({ ...UP, client: "ccc" });
    expect(notices()).toEqual([NEWER_CLIENT_LINE, NEWER_CLIENT_LINE]);
    expect(reload).not.toHaveBeenCalled();
  });

  it("⚠ never from an unstamped bundle", () => {
    p().bundleBuild = undefined;
    p().ws = new MockWebSocket();
    p().handleConnectionEstablished(established({ ...UP, client: "bbb" }));
    expect(notices()).toEqual([]);
  });

  it("the delta lands the countdown in the store", () => {
    p().ws = new MockWebSocket();
    p().handleConnectionEstablished(established(UP));
    delta({ ...UP, reboot: { at: Date.now() + 600_000, reason: "the floor opens" } });
    expect(useStore.getState().buildState?.reboot?.reason).toBe("the floor opens");
  });
});

import "@saxonberg/server/test-bootstrap";
import { afterEach, describe, it, expect, vi } from "vitest";
import { FastTravelMixin, FAST_TRAVEL_MIXIN } from "../lib/FastTravel";
import Good from "@saxonberg/server/mud/lib/stuff/Good";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { DiagnosticApi } from "@saxonberg/server/mud/api/diagnostics";
import { makeStuff, makeStuffAtPath } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";

class Node extends FastTravelMixin(Good) {}

describe("FastTravelMixin", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it("directionality predicates", () => {
    const n = makeStuff(() => new Node());
    n.setDirectionality("arrival");
    expect(n.isArrival()).toBe(true);
    expect(n.isDeparture()).toBe(false);
    n.setDirectionality("departure");
    expect(n.isArrival()).toBe(false);
    expect(n.isDeparture()).toBe(true);
    n.setDirectionality("both");
    expect(n.isArrival()).toBe(true);
    expect(n.isDeparture()).toBe(true);
  });

  it("applyRoutes parses to / warren refs and HH:MM departures", () => {
    const n = makeStuff(() => new Node());
    n.applyRoutes([
      { to: "/world/a/node", departures: ["11:00", "14:30"] },
      { warren: "/world/lounge/idea/warren" },
    ]);
    expect(n.hasRoute("/world/a/node")).toBe(true);
    expect(n.hasRoute("/world/lounge/idea/warren")).toBe(true);
    expect(n.getRoutes().get("/world/a/node")?.departures).toEqual([
      { hour: 11, minute: 0 },
      { hour: 14, minute: 30 },
    ]);
    expect(n.getRoutes().get("/world/lounge/idea/warren")?.departures).toEqual([]);
  });

  it("selection defaults to the first route; advanceSelection cycles + wraps", () => {
    const n = makeStuff(() => new Node());
    n.applyRoutes([{ to: "/a" }, { to: "/b" }]);
    expect(n.getSelectedDestination()).toBe("/a");
    n.advanceSelection();
    expect(n.getSelectedDestination()).toBe("/b");
    n.advanceSelection();
    expect(n.getSelectedDestination()).toBe("/a");
  });

  it("selectDeparture flips the current selection", () => {
    const n = makeStuff(() => new Node());
    n.applyRoutes([{ to: "/a" }, { to: "/b" }]);
    n.selectDeparture("/b");
    expect(n.getSelectedDestination()).toBe("/b");
  });

  it("applyRoutes normalizes the fare (absent → 0, present → number)", () => {
    const n = makeStuff(() => new Node());
    n.applyRoutes([
      { to: "/paid", fee: 15 },
      { to: "/free" },
    ]);
    expect(n.getRoutes().get("/paid")?.fee).toBe(15);
    expect(n.getRoutes().get("/free")?.fee).toBe(0);
  });

  it("a route carries the stop's surcharge: absent is none, a fraction is floored, a negative refused", () => {
    const n = makeStuff(() => new Node());
    n.applyRoutes([{ to: "/a", label: "A" }, { to: "/b", label: "B", surcharge: 3.9 }]);
    expect([...n.getRoutes().values()].map((r) => r.surcharge)).toEqual([0, 3]);
    expect(() => n.applyRoutes([{ to: "/a", label: "A", surcharge: -1 }])).toThrow(/surcharge/);
  });

  it("⭐ a route that names no stop is told to its keeper, and is on no board and no map", async () => {
    const told = vi.spyOn(DiagnosticApi, "record").mockResolvedValue(undefined);
    const n = makeStuffAtPath(() => new Node(), "/test/gate");
    n.applyRoutes([{ to: "/a", label: "The Yard" }, { to: "/b" }]);
    expect(told.mock.calls.map(([d]) => [d.path, d.message])).toEqual([["/test/gate", expect.stringContaining("/b has no `label:`")]]);
    expect(await n.publishedStops()).toEqual([{ nodePath: "/a", label: "The Yard" }]);
  });

  it("⭐⭐ a stop is known by the board's own word for it, and nobody stands the far terminal to ask", async () => {
    const stood = vi.spyOn(StuffApi, "singleton");
    const n = makeStuff(() => new Node());
    n.applyRoutes([{ to: "/a", label: "Market Street" }, { to: "/b", label: "The Trade Court" }]);
    for (const [word, ref] of [["market", "/a"], ["Market Street", "/a"], ["the trade court", "/b"], ["trade court", "/b"], ["court", "/b"]] as const) {
      expect((await n.resolveRouteByKeyword(word)).route?.ref, word).toBe(ref);
    }
    expect(stood).not.toHaveBeenCalled();
  });

  it("a word no line uses may still be the far terminal's own, and then it is stood and asked", async () => {
    const far = makeStuffAtPath(() => new Node(), "/b");
    far.setKeywords(["freight"]);
    makeStuffAtPath(() => new Node(), "/a");
    const n = makeStuff(() => new Node());
    n.applyRoutes([{ to: "/a", label: "Market Street" }, { to: "/b", label: "The Trade Court" }]);
    expect((await n.resolveRouteByKeyword("freight")).route?.ref).toBe("/b");
    expect(await n.resolveRouteByKeyword("nowhere")).toEqual({});
  });

  it("MixinApi.isActive narrows on the pack's mixin name", () => {
    const n = makeStuff(() => new Node());
    expect(MixinApi.isActive(n, FAST_TRAVEL_MIXIN)).toBe(true);
    const plain = makeStuff(() => new Good());
    expect(MixinApi.isActive(plain, FAST_TRAVEL_MIXIN)).toBe(false);
  });
});

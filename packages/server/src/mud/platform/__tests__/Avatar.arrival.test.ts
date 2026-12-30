/**
 * Arriving, when something under it goes wrong (sweep-2 W6c):
 *
 * - #373 — the place a body was to come back to will not stand up: it lands
 *   at the realm's default start, whoever keeps the row gets the diagnostic,
 *   and the player is told in the words any content fault has;
 * - #64 — a body destroyed while it is entering is sent nothing more;
 * - #48 — a guest's belongings go with it.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import Avatar from "../agent/PrimaryAvatar";
import Location from "../../lib/place/Location";
import Good from "../thing/Good";
import Vessel from "../thing/Vessel";
import TemplateApplier from "../idea/TemplateApplier";
import type { Stuff } from "../../lib/stuff/Stuff";
import type Interactive from "../idea/Interactive";
import { Template } from "../../lib/stuff/Template";
import { AppApi } from "../../api/app";
import { CommandApi } from "../../api/command";
import { ContainmentApi } from "../../api/containment";
import { DiagnosticApi } from "../../api/diagnostics";
import { MessageApi } from "../../api/message";
import { ModerationApi } from "../../api/moderation";
import { PersistableApi } from "../../api/persistable";
import { StuffApi } from "../../api/stuff";
import { TemplateApi } from "../../api/template";
import { GrammarApi } from "../../api/grammar";
import { Mml } from "../../api/mml";
import { PersistedRecord } from "../../lib/persistence/PersistedRecord";
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from "../../lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../lib/persistence/__tests__/quantity-marshaller-test-helpers";

const START = "/test/arrival/start";
const YARD = "/test/arrival/yard";
const BROKEN = "a room joins a copy, never the row";

/** Every line said through a scene, plain. */
let said: string[];

function player(id: string): Avatar {
  const a = makeStuff(() => new Avatar());
  stampTemplatePathForTest(a, Avatar.getTemplatePath(id));
  a.setPlayerId(id);
  return a;
}

function line(): Interactive {
  return {
    stuffId: "ix-1",
    isDestroyed: () => false,
    getUser: () => ({}),
    getUserId: () => "user-1",
    getSocketId: () => "sock-1",
    getSessionId: () => "sess-1",
    cancelSubscription: () => {},
    subscribe: () => null,
    detach: () => {},
    markWelcomed: () => {},
  } as unknown as Interactive;
}

/** Arrive as a login does: the body has the line before it enters on it. */
async function arrive(a: Avatar): Promise<void> {
  const ix = line();
  a.addInteractive(ix);
  // The sign-in screen is the social logic's own test.
  vi.spyOn(a, "tellArrival").mockResolvedValue(null);
  await a.enter(ix);
}

beforeEach(() => {
  said = [];
  installV1QuantityMarshallers();
  vi.spyOn(MessageApi, "scene").mockImplementation((() => {
    const scene = {
      topic: () => scene,
      payload: () => scene,
      toSelf: (body: unknown) => {
        said.push(Mml.stripTags(String(body)));
        return scene;
      },
      toPeers: () => scene,
      send: () => {},
    };
    return scene;
  }) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe("a place whose row stands and which will not (#373)", () => {
  let start: Location;
  let recorded: { path: string | null; message: string; channel?: string }[];

  beforeEach(() => {
    makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
    start = makeStuffAtPath(() => new Location(), START);
    recorded = [];
    vi.spyOn(AppApi, "setting").mockReturnValue(START as never);
    vi.spyOn(DiagnosticApi, "record").mockImplementation(async (d) => {
      // The bare test world records faults of its own (no clock, no catalogue).
      if (d.channel === "content-error") recorded.push(d as never);
    });
    vi.spyOn(Template, "findByPath").mockImplementation((async (p: string) =>
      p === YARD ? { path: YARD, data: {} } : null) as never);
    vi.spyOn(TemplateApi, "presentationOf").mockResolvedValue(GrammarApi.phrase("yard behind the house"));
    vi.spyOn(CommandApi, "wordReason").mockImplementation((async (code: string, facts: { what?: string }) => ({
      topic: "shell.error",
      line: Mml.text(`${code}: ${facts.what}`),
    })) as never);
    vi.spyOn(ContainmentApi, "resolveLanding").mockImplementation((async (ref: string) => {
      if (ref === START) return { container: start, warren: null };
      throw new Error(BROKEN);
    }) as never);
  });

  /** No room stands up by its path; the applier a restore needs does. */
  function onlyTheApplierStands(why: string): void {
    const real = StuffApi.singleton.bind(StuffApi);
    vi.spyOn(StuffApi, "singleton").mockImplementation((async (path: string) => {
      if (path === TemplateApplier.templatePath) return real(path);
      throw new Error(why);
    }) as never);
  }

  /** Restore a body whose record left it at `place`. */
  async function comeBackTo(place: Record<string, unknown>): Promise<Avatar> {
    const a = player("arr-back");
    const key = a.getIdentityPath()!;
    vi.spyOn(PersistedRecord, "findByScopeAndOwner").mockResolvedValue({
      getOwner: () => key,
      getState: () => ({}),
      getPlace: () => place,
    } as never);
    await PersistableApi.materialize(a, key);
    return a;
  }

  it.each([
    ["the room it logged off in", { container: YARD }],
    ["the warren or room it starts from", { startLocation: YARD }],
  ])("⭐ %s: the body lands at the default start, and the row's keeper is told", async (_, place) => {
    onlyTheApplierStands(BROKEN);
    const a = await comeBackTo(place).catch((err: unknown) => {
      throw new Error(`the sign-in failed: ${String(err)}`);
    });
    expect(a.getContainer()).toBe(start);
    expect(recorded).toEqual([expect.objectContaining({ path: YARD, channel: "content-error" })]);
    expect(recorded[0]!.message).toContain(BROKEN);
  });

  it("a place NO row holds any more is not a fault: the shipped backstop, nobody told", async () => {
    onlyTheApplierStands("no template");
    const a = await comeBackTo({ container: "/test/arrival/gone" });
    expect(a.getContainer()).toBe(start);
    expect(recorded).toEqual([]);
  });

  it("⭐ asked to start there, the same — and the player is told once, after the welcome", async () => {
    const a = player("arr-start");
    await a.applyStartLocation(YARD);
    expect(a.getContainer()).toBe(start);
    vi.spyOn(a, "startAutoSave").mockImplementation(() => {});
    vi.spyOn(a, "autoLookOnArrival").mockImplementation(async () => void said.push("(the look)"));
    await arrive(a);
    await arrive(a);
    const told = "content-error: the yard behind the house";
    expect(said.filter((l) => l === told)).toHaveLength(1);
    expect(said.indexOf(told)).toBe(said.indexOf("(the look)") + 1);
  });

  it("a start location no row holds still throws — the caller's mistake, not content", async () => {
    await expect(player("arr-typo").applyStartLocation("/test/arrival/typo")).rejects.toThrow(BROKEN);
  });
});

describe("a body destroyed while it is entering (#64)", () => {
  it.each(["warm", "enforcePlaceBan"] as const)("⭐ the entry ends there, and nothing is said to it (%s)", async (step) => {
    const a = player("arr-gone");
    ContainmentApi.move(a, makeStuff(() => new Location()));
    vi.spyOn(a, "startAutoSave").mockImplementation(() => {});
    vi.spyOn(ModerationApi, step).mockImplementation((async () => StuffApi.destruct(a)) as never);
    const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
    await arrive(a);
    expect(said).toEqual([]);
    expect(debug.mock.calls.map((c) => String(c[0])).filter((l) => l.includes("[inert]"))).toEqual([]);
  });

  it("⭐ …and in the look itself, the last thing it saw is the last thing sent", async () => {
    const a = player("arr-look");
    ContainmentApi.move(a, makeStuff(() => new Location()));
    vi.spyOn(a, "startAutoSave").mockImplementation(() => {});
    vi.spyOn(a, "autoLookOnArrival").mockImplementation(async () => StuffApi.destruct(a));
    await arrive(a);
    expect(said).toHaveLength(1);
  });
});

describe("a guest going (#48)", () => {
  it("⭐ leaves nothing of its own on the floor, and takes what is inside its things too", () => {
    const room = makeStuff(() => new Location());
    const guest = makeStuff(() => new Avatar());
    (guest as unknown as { isGuest: boolean }).isGuest = true;
    ContainmentApi.move(guest, room);
    vi.spyOn(guest, "returnBorrowed").mockReturnValue([]);
    vi.spyOn(guest, "arrivalFor").mockReturnValue({ kind: "contents" });
    const bag = makeStuff(() => new Vessel());
    const inBag = makeStuff(() => new Good());
    ContainmentApi.move(bag, guest);
    ContainmentApi.move(inBag, bag);

    guest.onLinkdead();

    expect(guest.isDestroyed()).toBe(true);
    expect((room.getContents() as Stuff[]).map((x) => x.constructor.name)).toEqual([]);
    expect([bag.isDestroyed(), inBag.isDestroyed()]).toEqual([true, true]);
  });
});

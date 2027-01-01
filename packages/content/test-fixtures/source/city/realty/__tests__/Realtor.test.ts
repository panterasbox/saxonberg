/**
 * Mayfield & Co. — one counter fronting every plat book, and a purchase
 * that fires AS THE BUYER (residences D14).
 *
 * The two things that make a realty office worth existing:
 *
 *   1. **It holds no list.** The window is enumerated live off the plat
 *      books themselves, so a subdivision anywhere in the world appears
 *      here with no edit to any row and no code change. A synthetic
 *      second book proves it.
 *   2. **It is not the buyer.** The dialogue substrate's intrinsic
 *      `dispatch` runs a command as the NPC — right for a landlord
 *      granting a lease out of his own stock, wrong for an agent, who
 *      does not buy your house for you. The prompt opens on the BUYER's
 *      client and the command runs as THEM: their money, their
 *      validators, their ascent gate, their title.
 */

import "@saxonberg/server/test-bootstrap";
import { withSaveMany } from '@saxonberg/server/mud/lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import Realtor from "../agent/Realtor";
import PlatBook from "@saxonberg/content-residence/source/idea/PlatBook";
import PlatWarren from "@saxonberg/content-residence/source/idea/PlatWarren";
import Avatar from "@saxonberg/server/mud/platform/agent/PrimaryAvatar";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { ParcelApi } from "@saxonberg/server/mud/api/parcel";
import { DialogueEffectRegistry } from "@saxonberg/server/mud/lib/npc/DialogueEffects";
import { makeStuffAtPath } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import { PersistenceManager } from "@saxonberg/server/mud/lib/persistence/__tests__/backend-store";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import { Refusal } from "@saxonberg/server/mud/lib/errors";
import { MessageApi } from "@saxonberg/server/mud/api/message";

/** The provisioner half a book asks for capacity and the next free leaf
 * (a `PlatWarren` — the book names its provisioner by class now). */
class TestHolder extends PlatWarren {
  public cap = 40;
  public next: string | null = "lot-1";
  override capacity(): number {
    return this.cap;
  }
  override nextFreeLeaf(taken: ReadonlySet<string>): string | null {
    return this.next && taken.has(this.next) ? null : this.next;
  }
}

let sold: string[];

/**
 * ⭐ The books the agent FRONTS — his row names them (`books:`, the scan
 * sweep), so a second subdivision is one more path on the list and no
 * code. Every realtor in these suites fronts the books made below.
 */
let rows: Array<Record<string, unknown>>;
let named: string[];

function installStore(): void {
  rows = [];
  vi.spyOn(PersistenceManager, "get").mockReturnValue(withSaveMany({
    save: vi.fn(async () => "x"),
    find: vi.fn(async (collection: string, q: Record<string, unknown>) =>
      collection === "content" && "data.parentExtent" in q ? rows.slice() : [],
    ),
    findById: vi.fn(async () => null),
    delete: vi.fn(async () => {}),
    isConnected: () => true,
  }) as unknown as PersistenceManager);
  named = [];
  vi.spyOn(Realtor.prototype, "getBooks").mockImplementation(() => named);
}

function book(
  path: string,
  label: string,
  parent: string,
  price: number,
  nextLeaf: string,
): PlatBook {
  const holder = makeStuffAtPath(() => new TestHolder(), `${path}-holder`);
  holder.next = nextLeaf;
  rows.push({
    _id: path,
    path,
    class: "/system/residence/idea/PlatBook",
    data: { parentExtent: parent },
  });
  named.push(path);
  const b = makeStuffAtPath(() => new PlatBook(), path);
  b.setLabel(label);
  b.setParentExtent(parent);
  b.setPriceMinor(price);
  b.setAreaM2(400);
  b.setLandUse("residential");
  b.setHolderPath(`${path}-holder`);
  return b;
}

/** An agent fronting the books made in this suite. */
function agent(): Realtor {
  return makeStuffAtPath(() => new Realtor(), "/world/fx/realty/agent");
}

function buyer(id = "iris"): Avatar {
  return makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${id}`);
}

/** A buyer with a client attached — what a prompt needs to reach anyone. */
let choiceFn: ReturnType<typeof vi.fn>;
let confirmFn: ReturnType<typeof vi.fn>;

function withClient(a: Avatar): Avatar {
  const interactive = {
    id: "sess-1",
    promptChoice: (...args: unknown[]) => choiceFn(...args),
    promptConfirm: (...args: unknown[]) => confirmFn(...args),
    // ⭐ The realtor's lines are the BUYER's to read now (they went to the
    // realtor himself before — the call-security drive found it).
    sendMessage: () => undefined,
  };
  (a as unknown as { getInteractives(): Set<unknown> }).getInteractives = () =>
    new Set([interactive]);
  return a;
}

let issued: Array<{ actor: Stuff; line: string }>;

beforeEach(() => {
  StuffApi.clearAll();
  installStore();
  sold = [];
  issued = [];
  choiceFn = vi.fn();
  confirmFn = vi.fn();
  vi.spyOn(ParcelApi, "childParcelsOf").mockImplementation((async (
    parent: string,
  ) =>
    sold
      .filter((e) => e.startsWith(`${parent}/`))
      .map((e) => ({ getExtent: () => e }))) as never);
  vi.spyOn(ParcelApi, "coveringParcelOf").mockImplementation((async (
    path: string,
  ) =>
    sold.includes(path) ? { getExtent: () => path } : null) as never);
});

/**
 * Capture the buyer's runtime-fired commands. Dispatch is
 * `actor.forceCommand(line)` since the OO sweep (the giver holds the
 * verb), so the actor is the capture seam.
 */
function captureCommands(actor: unknown): void {
  vi.spyOn(
    actor as { forceCommand: (line: string) => Promise<void> },
    "forceCommand",
  ).mockImplementation(async (line: string) => {
    issued.push({ actor: actor as Stuff, line });
  });
}
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe("the realty window", () => {
  it("⭐ spans every book the agent names — a second subdivision is a row, no code", async () => {
    book("/world/fx/hinkley/plat-book", "Hinkley Hills", "/world/fx/hinkley", 500, "lot-4");
    book("/world/fx/newtown/plat-book", "Newtown", "/world/fx/newtown", 300, "lot-1");

    const offers = await Realtor.offers(agent());
    expect(offers.map((o) => o.book)).toEqual(["Newtown", "Hinkley Hills"]);
    // Cheapest first — the only ordering an agent would use.
    expect(offers[0]!.priceMinor).toBe(300);
  });

  it("never lists ground that is already sold", async () => {
    book("/world/fx/hinkley/plat-book", "Hinkley Hills", "/world/fx/hinkley", 500, "lot-2");
    sold = ["/world/fx/hinkley/lots/lot-1"];

    const offers = await Realtor.offers(agent());
    expect(offers.map((o) => o.leaf)).toEqual(["lot-2"]);
  });

  it("says so plainly when there is nothing on the books", async () => {
    expect(await Realtor.offers(agent())).toEqual([]);
  });
});

describe("the purchase", () => {
  it("⭐⭐ runs `title buy` AS THE BUYER — the realtor states the terms; the engine asks the yes", async () => {
    book("/world/fx/hinkley/plat-book", "Hinkley Hills", "/world/fx/hinkley", 500, "lot-7");
    const iris = withClient(buyer());
    captureCommands(iris);
    const ricky = makeStuffAtPath(() => new Realtor(), "/world/fx/realty/ricky");
    choiceFn.mockResolvedValue("/world/fx/hinkley/lots/lot-7" as never);
    const said = vi.spyOn(MessageApi, "scene");

    await Realtor.BUY_EFFECT.apply({
      npc: ricky as unknown as Stuff,
      player: iris as unknown as Stuff,
      effect: {},
    });

    // ⭐ The realtor no longer asks its own yes (call-security pass D9):
    // the compulsion gate asks it, from the command line itself.
    expect(confirmFn).not.toHaveBeenCalled();
    expect(said).toHaveBeenCalled();
    // And the command ran as IRIS — never as Ricky.
    expect(issued).toEqual([
      { actor: iris as unknown as Stuff, line: "title buy lot-7" },
    ]);
  });

  it("buys nothing when the buyer says no — and says no hurry", async () => {
    book("/world/fx/hinkley/plat-book", "Hinkley Hills", "/world/fx/hinkley", 500, "lot-7");
    const iris = withClient(buyer());
    vi.spyOn(iris as unknown as { forceCommand: (l: string) => Promise<void> }, "forceCommand").mockRejectedValue(
      new Refusal("compel-declined", { who: iris as unknown as Stuff }),
    );
    const ricky = makeStuffAtPath(() => new Realtor(), "/world/fx/realty/ricky");
    choiceFn.mockResolvedValue("/world/fx/hinkley/lots/lot-7" as never);

    await expect(
      Realtor.BUY_EFFECT.apply({
        npc: ricky as unknown as Stuff,
        player: iris as unknown as Stuff,
        effect: {},
      }),
    ).resolves.toBeUndefined();
    expect(issued).toEqual([]);
  });

  it("buys nothing for somebody with no client — a purchase needs a person's yes", async () => {
    book("/world/fx/hinkley/plat-book", "Hinkley Hills", "/world/fx/hinkley", 500, "lot-7");
    const ricky = makeStuffAtPath(() => new Realtor(), "/world/fx/realty/ricky");
    const npcBuyer = buyer("nobody");

    await Realtor.BUY_EFFECT.apply({
      npc: ricky as unknown as Stuff,
      player: npcBuyer as unknown as Stuff,
      effect: {},
    });
    expect(issued).toEqual([]);
  });

  it("offers nothing to buy when the books are empty", async () => {
    const iris = withClient(buyer());
    captureCommands(iris);
    const ricky = makeStuffAtPath(() => new Realtor(), "/world/fx/realty/ricky");
    const choice = choiceFn;

    await Realtor.BUY_EFFECT.apply({
      npc: ricky as unknown as Stuff,
      player: iris as unknown as Stuff,
      effect: {},
    });
    expect(choice).not.toHaveBeenCalled();
    expect(issued).toEqual([]);
  });
});

describe("Ricky", () => {
  it("registers both effects when he stands up — no module-scope registration", async () => {
    const ricky = makeStuffAtPath(() => new Realtor(), "/world/fx/realty/ricky");
    await ricky.onCreate();
    expect(DialogueEffectRegistry.has("realty-list")).toBe(true);
    expect(DialogueEffectRegistry.has("realty-buy")).toBe(true);
  });

  it("⚠ sells GROUND — rentals appear nowhere in his tree", () => {
    // Leasing is a landlord's act at his own building (Walter, up the
    // Row). An agent's tree that offered one would be promising
    // something no code behind this desk can do.
    const row = readFileSync(
      fileURLToPath(
        new URL(
          "../../../../content/world/terminus/city/realty/agent/ricky.yaml",
          import.meta.url,
        ),
      ),
      "utf8",
    );
    const beats = row
      .split("\n")
      .filter((l) => !l.trimStart().startsWith("#"))
      .join("\n");
    expect(beats).not.toMatch(/\blease\b/i);
    expect(beats).not.toMatch(/\brent(al|s)?\b/i);
    // …and it does offer the two effects it exists for.
    expect(beats).toContain("realty-list");
    expect(beats).toContain("realty-buy");
  });
});

/**
 * GovernmentListController / GovernmentResidencyController — the `government` verb driven as the dispatcher
 * would: bare/list renders the subjectTo chain (most local first, seats
 * with holders, the residency command link), the empty chain is honest
 * prose + a structured note, and `residency` renders the domicile line +
 * chain (undomiciled → honest prose + note).
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import GovernmentListController from "../GovernmentListController";
import GovernmentResidencyController from "../GovernmentResidencyController";
import GovernmentCatalogue from "../../../catalogue/GovernmentCatalogue";
import Government from "../../../Government";
import AddressRegistry from "../../../registry/AddressRegistry";
import Locality from "../../../Locality";
import Place from "../../../../../lib/stuff/Place";
import { NPC } from "../../../../../lib/npc/NPC";
import { AddressApi } from "../../../../../api/address";
import { ContainmentApi } from "../../../../../api/containment";
import { MessageApi } from "../../../../../api/message";
import { StuffApi } from "../../../../../api/stuff";
import { ShadowApi } from "../../../../../api/shadow";
import { Template } from "../../../../../lib/stuff/Template";
import { ExecutionContextApi } from "../../../../../api/execution-context";
import type { CommandContext, CommandModel } from "../../../../../api/command";
import type { Stuff } from "../../../../../lib/stuff/Stuff";
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from "../../../../../lib/security/__tests__/test-setup";
import { TestHarnessApi } from "../../../../../api/test-harness";
import { AppApi } from "../../../../../api/app";
import { CommandApi } from "../../../../../api/command";
import { Mml } from "../../../../../api/mml";

type Loose = Record<string, unknown>;

class TestLocation extends Place {}

const BUSINESS = "/world/terminus/city/registry/business";

const GOVERNMENTS: Loose[] = [
  {
    key: "narnia-gov",
    name: "the Realm of Narnia",
    description: "the old crown",
  },
  {
    key: "castle-gov",
    name: "the Castle Seneschalsy",
    charter: "/charters/castle",
    seats: [
      {
        key: "seneschal",
        label: "Seneschal",
        department: BUSINESS,
        positionKey: "seneschal",
      },
    ],
  },
];

let captured: string[];

function captureScenes(): void {
  captured = [];
  vi.spyOn(MessageApi, "scene").mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (body: { toString(): string }) => {
      captured.push(String(body));
      return b;
    };
    b.send = () => {};
    return b as never;
  });
}

async function warmCatalogue(): Promise<void> {
  vi.spyOn(Template, "findByPath").mockResolvedValue(null);
  vi.spyOn(Template, "findDescendants").mockImplementation(
    async (basePath: string) => {
      if (basePath !== Government.TEMPLATE_PATH_PREFIX) return [];
      return GOVERNMENTS.map((seed) => ({
        path: `${Government.TEMPLATE_PATH_PREFIX}${String(seed.key)}`,
        data: seed,
      })) as unknown as Template[];
    }
  );
  const cat = makeStuffAtPath(
    () => new GovernmentCatalogue(),
    "/platform/idea/catalogue/GovernmentCatalogue"
  );
  await cat.onCreate();
}

function installLocality(
  path: string,
  address: string,
  governmentKey: string | null
): void {
  const loc = makeStuffAtPath(() => {
    const l = new Locality();
    l.setName(address);
    l.setAddress(address);
    l.setGovernmentKey(governmentKey);
    return l;
  }, path);
  AddressApi.registerLocality(loc);
}

function ctx(giver: Stuff): CommandContext & { note: ReturnType<typeof vi.fn> } {
  return {
    commandGiver: giver,
    note: vi.fn(),
  } as unknown as CommandContext & { note: ReturnType<typeof vi.fn> };
}

async function run(
  giver: Stuff,
  model: CommandModel,
  context: CommandContext
): Promise<void> {
  await withRootContext(null, "government-verb.test", () => {
    ExecutionContextApi.tagActingAuthor(giver);
    // One controller per subcommand (controller-liquidity W7a): the
    // dispatcher picks the stanza's; bare is `list`'s.
    const Ctrl =
      model.subcommand === "residency"
        ? GovernmentResidencyController
        : GovernmentListController;
    return TestHarnessApi.actAs(context.commandGiver, () => makeStuff(() => new Ctrl()).execute(
      model as never,
      context
    ));
  });
}

async function giverInAddressedRoom(address: string | null): Promise<Stuff> {
  const room = makeStuff(() => {
    const r = new TestLocation();
    if (address) r.setAddress(address);
    return r;
  });
  const npc = makeStuff(() => new NPC());
  await withRootContext(null, "government-verb.test", () =>
    ContainmentApi.move(npc, room)
  );
  return npc;
}

describe("government (list / residency controllers)", () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    makeStuffAtPath(() => new AddressRegistry(), "/platform/idea/registry/AddressRegistry");
    await warmCatalogue();
    installLocality("/stuff/idea/Locality/narnia", "narnia", "narnia-gov");
    installLocality(
      "/stuff/idea/Locality/cair-paravel",
      "narnia/castle",
      "castle-gov"
    );
    captureScenes();
    // The realm's law applies everywhere here (paths W9): no local law line.
    vi.spyOn(AppApi, "localLawAt").mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("⭐ a place's own law prints its Local law here line under the chain (paths W9); none where the realm's applies", async () => {
    const giver = await giverInAddressedRoom("narnia/castle/closet");
    await run(giver, { subcommand: undefined } as CommandModel, ctx(giver));
    expect(captured.join("\n")).not.toContain("Local law here");
    const asked: string[] = [];
    vi.spyOn(AppApi, "localLawAt").mockImplementation(async (path: string) => {
      asked.push(path);
      return [{ key: "banking.salesTaxRate", name: "sales tax", value: "5%", realm: "8%", place: "Cair Paravel" }];
    });
    vi.spyOn(CommandApi, "wordReason").mockImplementation((async (code: string, f: Record<string, unknown>) =>
      code === "local-law-here"
        ? { line: Mml.text(`Local law here: ${String(f.name)} ${String(f.value)} (${String(f.place)}) — the realm's is ${String(f.realm)}.`), topic: "shell.result" }
        : null) as never);
    captured.length = 0;
    await run(giver, { subcommand: undefined } as CommandModel, ctx(giver));
    expect(captured.join("\n")).toContain("Local law here: sales tax 5% (Cair Paravel) — the realm's is 8%.");
    expect(asked).toEqual(["/stuff/idea/Locality/cair-paravel"]);
  });

  it("bare `government` renders the chain most local first", async () => {
    const giver = await giverInAddressedRoom("narnia/castle/closet");
    await run(giver, { subcommand: undefined } as CommandModel, ctx(giver));
    const out = captured.join("\n");
    expect(out).toContain("the Castle Seneschalsy");
    expect(out).toContain("the Realm of Narnia");
    expect(out.indexOf("Castle Seneschalsy")).toBeLessThan(
      out.indexOf("Realm of Narnia")
    );
    // Seats render with a vacancy, the charter renders, and the
    // residency follow-up is a clickable command link.
    expect(out).toContain("Seneschal");
    expect(out).toContain("(vacant)");
    expect(out).toContain("/charters/castle");
    expect(out).toContain("mudcmd:government residency");
  });

  it("renders honest prose + a note when no government claims here", async () => {
    const giver = await giverInAddressedRoom(null);
    const context = ctx(giver);
    await run(giver, { subcommand: "list" } as CommandModel, context);
    expect(captured.join("\n")).toContain("No government claims this ground");
    expect(context.note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "no-government" })
    );
  });

  it("`government residency` renders the domicile chain", async () => {
    const giver = await giverInAddressedRoom("narnia/castle/closet");
    (giver as InstanceType<typeof NPC>).setDomicileAddress("narnia/quarters");
    await run(giver, { subcommand: "residency" } as CommandModel, ctx(giver));
    const out = captured.join("\n");
    expect(out).toContain("Domiciled at narnia/quarters");
    expect(out).toContain("the Realm of Narnia");
    expect(out).not.toContain("Castle Seneschalsy");
  });

  it("`government residency` is honest for the undomiciled", async () => {
    const giver = await giverInAddressedRoom("narnia/castle/closet");
    const context = ctx(giver);
    await run(giver, { subcommand: "residency" } as CommandModel, context);
    expect(captured.join("\n")).toContain("no domicile on record");
    expect(context.note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "no-domicile" })
    );
  });
});

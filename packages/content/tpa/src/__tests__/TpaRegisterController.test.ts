/**
 * TpaRegisterController — `tpa register` (first-hour W2), and the one thing
 * the requirements ask of it beyond working: **AC14 — it costs nothing, at
 * every node.**
 *
 * ⭐ The reason it is free is that the controller contains no fee code at
 * all — which is exactly why it needs a test. "Free by omission" is the
 * kind of property a later edit takes away without anyone noticing,
 * because nothing breaks: a fare would simply start being charged. So
 * the assertion is made against `BankingApi`, the only door money leaves
 * by, at BOTH node directionalities that can be registered.
 *
 * Registration is what makes the network usable at all, and a toll on it
 * would be a toll on discovering the thing you have not yet paid to use.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import TpaRegisterController from "../idea/cmd/tpa/TpaRegisterController";
import TravelCard from "../thing/TravelCard";
import { MessageApi } from "@saxonberg/server/mud/api/message";
import { FastTravelMixin } from "../lib/FastTravel";
import Good from "@saxonberg/server/mud/lib/stuff/Good";
import { Agent } from "@saxonberg/server/mud/lib/stuff/Agent";
import { AetherMixin } from "@saxonberg/server/mud/lib/message/Aether";
import { HasLineMixin } from "@saxonberg/server/mud/lib/augmentation/HasLine";
import { AetherHostMixin } from "@saxonberg/server/mud/lib/augmentation/AetherHost";
import { CredentialWalletMixin } from "@saxonberg/server/mud/lib/credential/CredentialWallet";
import { ContainerMixin } from "@saxonberg/server/mud/lib/spatial/Container";
import { ContainableMixin } from "@saxonberg/server/mud/lib/spatial/Containable";
import { CommandGiverMixin } from "@saxonberg/server/mud/lib/command/CommandGiver";
import { SensorMixin } from "@saxonberg/server/mud/lib/message/Sensor";
import { NamedMixin } from "@saxonberg/server/mud/lib/description/Named";
import Place from "@saxonberg/server/mud/lib/stuff/Place";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { BankingApi } from "@saxonberg/server/mud/api/banking";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { CommandDefinition } from "@saxonberg/server/mud/lib/command/CommandDefinition";
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
} from "@saxonberg/server/mud/api/command";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { CredentialWallet } from "@saxonberg/server/mud/lib/credential/CredentialWallet";
import {
  makeStuff,
  stampTemplatePathForTest,
} from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import { TestHarnessApi } from "@saxonberg/server/mud/api/test-harness";

const NODE = "/system/tpa/thing/test-gate";

class Node extends FastTravelMixin(NamedMixin(Good)) {
  static _mixinName = "Node";
}
class Traveller extends HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(
  SensorMixin(
    CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Agent)))),
  ),
)))) {
  static _mixinName = "Traveller";
}

function ctx(giver: Stuff, location: Stuff, source: Stuff): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: location as never,
    commandSource: source as never,
    commandText: "tpa register",
    executionId: "t",
    commandId: "t",
    verb: "tpa",
    command: CommandDefinition.fromYaml(
      "verbs: [tpa]\ncontroller: NoopController\ndescription: stub\n",
      "<test>",
    ),
  });
}

/** A traveller with a line — their own credentials, where `register` writes. */
async function makeTraveller(): Promise<Traveller> {
  const t = makeStuff(() => {
    const a = new Traveller();
    a.setName("alice");
    return a;
  });
  await t.openLine();
  // ⭐ A pass is the line shown by something carried (first-hour D11): a card.
  const card = makeStuff(() => new TravelCard());
  card.setManifestsAs("none");
  ContainmentApi.move(card, t);
  return t;
}

/** The traveller's line — the one holder of their credentials. */
function travelCredential(t: Traveller): CredentialWallet {
  return t;
}

describe("tpa register — AC14, registering costs nothing", () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => vi.restoreAllMocks());

  it.each(["arrival", "both"] as const)(
    "a %s node registers for FREE — no money leaves by any door",
    async (directionality) => {
      const loc = makeStuff(() => new Place());
      const giver = await makeTraveller();
      const node = makeStuff(() => {
        const n = new Node();
        n.setName("the test gate");
        n.setDirectionality(directionality);
        return n;
      });
      stampTemplatePathForTest(node as unknown as Stuff, NODE);
      ContainmentApi.move(giver, loc);

      // Every door money leaves by on the facade. `settle` is the
      // credential/ledger path a fare takes and `transfer` the raw
      // account-to-account move — spying both means a fee cannot be
      // introduced by either route.
      const settle = vi.spyOn(BankingApi, "settle");
      const post = vi.spyOn(BankingApi, "transfer");

      const c = ctx(giver, loc, node as unknown as Stuff);
      await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new TpaRegisterController()).execute(
        {} as CommandModel,
        c,
      ));

      expect(travelCredential(giver).getCredential("travel")!.isRegistered(NODE)).toBe(true);
      expect(settle).not.toHaveBeenCalled();
      expect(post).not.toHaveBeenCalled();
      expect(c.getNotes().some((n) => n.kind === "refused")).toBe(
        false,
      );
    },
  );

  it("a departures-only node has nothing to register, and still charges nothing", async () => {
    const loc = makeStuff(() => new Place());
    const giver = await makeTraveller();
    const node = makeStuff(() => {
      const n = new Node();
      n.setName("the one-way gate");
      n.setDirectionality("departure");
      return n;
    });
    stampTemplatePathForTest(node as unknown as Stuff, NODE);
    ContainmentApi.move(giver, loc);

    const settle = vi.spyOn(BankingApi, "settle");
    const c = ctx(giver, loc, node as unknown as Stuff);
    await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new TpaRegisterController()).execute(
      {} as CommandModel,
      c,
    ));

    expect(
      c.getNotes().some(
        (n) => n.kind === "refused" && n.reason === "/system/tpa/reasons/only-sends",
      ),
    ).toBe(true);
    expect(travelCredential(giver).getCredential("travel")!.isRegistered(NODE)).toBe(false);
    expect(settle).not.toHaveBeenCalled();
  });
});

describe("tpa register — what it says", () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => vi.restoreAllMocks());

  it("records, then says the pass already has it", async () => {
    const loc = makeStuff(() => new Place());
    const giver = await makeTraveller();
    const node = makeStuff(() => {
      const n = new Node();
      n.setName("the test gate");
      n.setBoardLabel("Hinkley Hills");
      return n;
    });
    stampTemplatePathForTest(node as unknown as Stuff, NODE);
    ContainmentApi.move(giver, loc);
    const said: string[] = [];
    vi.spyOn(MessageApi, "scene").mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = (m: unknown) => {
        said.push(String(m));
        return b;
      };
      b.send = () => {};
      return b as never;
    });
    for (let i = 0; i < 2; i++) {
      const c = ctx(giver, loc, node as unknown as Stuff);
      await TestHarnessApi.actAs(c.commandGiver, () =>
        makeStuff(() => new TpaRegisterController()).execute({} as CommandModel, c),
      );
    }
    expect(said).toEqual(["Your pass records Hinkley Hills.", "Your pass already has Hinkley Hills."]);
  });

  it("with no terminal as the source, refuses by its row", async () => {
    const loc = makeStuff(() => new Place());
    const giver = await makeTraveller();
    ContainmentApi.move(giver, loc);
    const c = ctx(giver, loc, loc);
    await TestHarnessApi.actAs(c.commandGiver, () =>
      makeStuff(() => new TpaRegisterController()).execute({} as CommandModel, c),
    );
    expect(c.getNotes()).toContainEqual(
      expect.objectContaining({ kind: "refused", reason: "/system/tpa/reasons/no-terminal" }),
    );
  });
});

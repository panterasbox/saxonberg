/**
 * The weapons-check rack (the bar-fight build): `check` moves a weapon
 * into the house's custody while the owner-stamp stays put, `reclaim`
 * hands it back to its owner, `buy` refuses a checked (`heldOnly`)
 * listing, and a shield (armor, not a weapon) is refused. Rides the
 * consignment substrate; reuses the reclaim controller verbatim.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import RackCheckController from "../RackCheckController";
import BuyController from "../BuyController";
import RackReclaimController from "../RackReclaimController";
import { Vessel } from "../../../../../lib/stuff/Vessel";
import { DetailedMixin } from "../../../../../lib/description/Detailed";
import { PersistableMixin } from "../../../../../lib/persistence/Persistable";
import { FixtureMixin } from "../../../../../lib/stuff/Fixture";
import { HeldGoodsMixin, type HoldRefusal } from "../../../../../lib/retail/HeldGoods";
import Locker from "../../../../thing/Locker";
import Ticket from "../../../../thing/Ticket";
import Weapon from "../../../../thing/equipment/Weapon";
import Shield from "../../../../thing/equipment/Shield";
import { Construction } from "../../../../../lib/material/Construction";
import ChattelRegistry from "../../../registry/ChattelRegistry";
import { ChattelApi } from "../../../../../api/chattel";
import { ContainmentApi } from "../../../../../api/containment";
import { ExecutionContextApi } from "../../../../../api/execution-context";
import { MixinApi } from "../../../../../api/mixin";
import { Document } from "../../../../../lib/persistence/Document";
import { CommandGiverMixin } from "../../../../../lib/command/CommandGiver";
import { SensorMixin } from "../../../../../lib/message/Sensor";
import { ContainerMixin } from "../../../../../lib/spatial/Container";
import { ContainableMixin } from "../../../../../lib/spatial/Containable";
import { NamedMixin } from "../../../../../lib/description/Named";
import { Idea } from "../../../../../lib/stuff/Idea";
import { Agent } from "../../../../../lib/stuff/Agent";
import { ContainmentError } from "../../../../../api/containment";
import Place from "../../../../../lib/stuff/Place";
import { CommandDefinition } from "../../../../../lib/command/CommandDefinition";
import { CommandApi, type CommandContext } from "../../../../../api/command";
import type { Stuff } from "../../../../../lib/stuff/Stuff";
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from "../../../../../lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers";
import {
  installBankingHarness,
  teardownBankingHarness,
  seedRow,
} from "../../../../../lib/banking/__tests__/banking-test-harness";
import { TestHarnessApi } from "../../../../../api/test-harness";

// The coat check is a composition of kernel mixins; the instanceable class
// ships in `/trade/hospitality`. The composition line IS the fixture, and
// `accepts` is the pack class's (a check rack holds discrete weapons).
class CheckRack extends PersistableMixin(
  HeldGoodsMixin(FixtureMixin(DetailedMixin(Vessel))),
) {
  async onCreate(): Promise<void> {
    await super.onCreate();
    await this.seatSelf();
  }
  accepts(item: Stuff): HoldRefusal | null {
    if (!MixinApi.isWieldable(item) || !item.isWeapon()) {
      return { ok: false, reason: "not-a-weapon" };
    }
    if (MixinApi.isStackable(item)) return { ok: false, reason: "fungible" };
    return super.accepts(item);
  }
}


const RACK = "/test/lounge/thing/check-rack";

/** A body — what takes a thing out of a box with its own hands. */
class TestBody extends SensorMixin(
  CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Agent)))),
) {
  static _mixinName = "TestBody";
}

class TestGiver extends SensorMixin(
  CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea)))),
) {
  static _mixinName = "TestGiver";
}

function asOwner<T>(owner: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "check.test", () => {
    ExecutionContextApi.tagActingAuthor(owner);
    return fn();
  });
}

function ctx(
  giver: TestGiver,
  loc: Place,
  rack: CheckRack,
  verb: string,
): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: loc as never,
    commandSource: rack as never,
    commandText: verb,
    executionId: "t",
    commandId: "t",
    verb,
    command: CommandDefinition.fromYaml(
      `verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`,
      "<test>",
    ),
  });
}

function weapon(owner: Stuff, keyword = "knife"): Weapon {
  const w = makeStuff(() => new Weapon());
  w.setKeywords([keyword]);
  w.setConstruction(Construction.of("bladed"));
  ContainmentApi.move(w as never, owner as never);
  return w;
}

describe("CheckRack — custody-not-title over the consignment substrate", () => {
  beforeEach(async () => {
    installBankingHarness();
    // ⭐ The ticket is a clone of a row now; the harness's content
    // collection has to hold it.
    seedRow({
      path: '/platform/thing/Ticket',
      class: '/platform/thing/Ticket',
      data: { shortDescription: 'coat-check ticket', keywords: ['ticket'] },
    });
    installV1QuantityMarshallers();
    Document.setMarshallerResolver(
      () => undefined,
      async () => undefined,
    );
    const reg = makeStuffAtPath(
      () => new ChattelRegistry(),
      "/platform/idea/registry/ChattelRegistry",
    );
    await reg.onCreate();
  });
  afterEach(() => {
    teardownBankingHarness();
    vi.restoreAllMocks();
  });

  function scene(): { loc: Place; rack: CheckRack; patron: TestGiver } {
    const loc = makeStuff(() => new Place());
    const rack = makeStuffAtPath(() => new CheckRack(), RACK);
    ContainmentApi.move(rack as never, loc as never);
    const patron = makeStuffAtPath(
      () => new TestGiver(),
      "/platform/agent/Avatar/patron",
    );
    ContainmentApi.move(patron as never, loc as never);
    return { loc, rack, patron };
  }

  it("rack check moves custody to the rack, keeps the owner-stamp, hands a ticket", async () => {
    const { loc, rack, patron } = scene();
    const knife = weapon(patron);
    await asOwner(patron, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new RackCheckController()).execute({ thing: { stuff: knife as never, raw: "knife" }, rack: { stuff: rack as never, raw: "rack" } }, ctx$)))(ctx(patron, loc, rack, "check")),
    );
    expect(knife.getContainer()).toBe(rack); // custody → the house
    expect(await knife.chattelOwner()).toEqual({
      kind: "player",
      templatePath: "/platform/agent/Avatar/patron",
    }); // ownership stays with the patron
    // A claim ticket landed in the patron's hands.
    const ticket = patron
      .getContents()
      .find((c) => c instanceof Ticket) as Ticket | undefined;
    expect(ticket).toBeDefined();
    expect(ticket!.getPointPath()).toBe(RACK);
    // It's a plain custody holding (no listing, no ask — a coat check).
    const holding = rack.holdingFor(knife.getChattelId());
    expect(holding).toBeTruthy();
    expect(holding).not.toHaveProperty("askMinor");
  });

  it("a checked weapon can't be bought — a rack is no sale shelf", async () => {
    const { loc, rack, patron } = scene();
    const knife = weapon(patron);
    await asOwner(patron, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new RackCheckController()).execute({ thing: { stuff: knife as never, raw: "knife" }, rack: { stuff: rack as never, raw: "rack" } }, ctx$)))(ctx(patron, loc, rack, "check")),
    );
    // A second person tries to buy it off the rack. The rack composes only
    // the custody base (HeldGoodsMixin), not the sale layer, so `buy` finds
    // no consignment shelf here at all — nothing to buy.
    const buyer = makeStuffAtPath(
      () => new TestGiver(),
      "/platform/agent/Avatar/buyer",
    );
    ContainmentApi.move(buyer as never, loc as never);
    const note = vi.fn();
    const c = ctx(buyer, loc, rack, "buy");
    (c as unknown as { note: unknown }).note = note;
    await asOwner(buyer, () =>
      TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new BuyController()).execute(
        { thing: "knife", counter: { stuff: rack as never, raw: "counter" } },
        c,
      )),
    );
    expect(knife.getContainer()).toBe(rack); // still checked — not sold
    expect(note).toHaveBeenCalled(); // a rejection, not a sale
    // The rack is not a consignment shelf.
    expect(MixinApi.isConsignmentShelf(rack as never)).toBe(false);
    expect(MixinApi.isHeldGoodsShelf(rack as never)).toBe(true);
  });

  it("rack reclaim returns the weapon to its owner; a non-owner is refused", async () => {
    const { loc, rack, patron } = scene();
    const knife = weapon(patron);
    await asOwner(patron, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new RackCheckController()).execute({ thing: { stuff: knife as never, raw: "knife" }, rack: { stuff: rack as never, raw: "rack" } }, ctx$)))(ctx(patron, loc, rack, "check")),
    );
    // A stranger can't reclaim it (custody without title is theft).
    const stranger = makeStuffAtPath(
      () => new TestGiver(),
      "/platform/agent/Avatar/stranger",
    );
    ContainmentApi.move(stranger as never, loc as never);
    await asOwner(stranger, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new RackReclaimController()).execute({ thing: "knife", rack: { stuff: rack as never, raw: "rack" } }, ctx$)))(ctx(stranger, loc, rack, "rack reclaim")),
    );
    expect(knife.getContainer()).toBe(rack); // stayed on the rack

    // The owner reclaims it — ownership unchanged.
    await asOwner(patron, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new RackReclaimController()).execute({ thing: "knife", rack: { stuff: rack as never, raw: "rack" } }, ctx$)))(ctx(patron, loc, rack, "rack reclaim")),
    );
    expect(knife.getContainer()).toBe(patron);
    expect(await knife.chattelOwner()).toEqual({
      kind: "player",
      templatePath: "/platform/agent/Avatar/patron",
    });
  });

  it("⭐ two people's like goods on one rack: each reclaim takes the reclaimer's own (#155)", async () => {
    const { loc, rack, patron } = scene();
    const other = makeStuffAtPath(() => new TestGiver(), "/platform/agent/Avatar/other");
    ContainmentApi.move(other as never, loc as never);
    const check = (who: TestGiver, knife: unknown) =>
      asOwner(who, () =>
        ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new RackCheckController()).execute({ thing: { stuff: knife as never, raw: "knife" }, rack: { stuff: rack as never, raw: "rack" } }, ctx$)))(ctx(who, loc, rack, "check")),
      );
    // The OTHER person's knife goes on first — the one a bare tie would pick.
    const theirs = weapon(other);
    await check(other, theirs);
    const mine = weapon(patron);
    await check(patron, mine);
    await asOwner(patron, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new RackReclaimController()).execute({ thing: "knife", rack: { stuff: rack as never, raw: "rack" } }, ctx$)))(ctx(patron, loc, rack, "rack reclaim")),
    );
    expect(mine.getContainer()).toBe(patron);
    expect(theirs.getContainer()).toBe(rack);
  });

  it("a shield is armor, not a weapon — check refuses it", async () => {
    const { loc, rack, patron } = scene();
    const shield = makeStuff(() => new Shield());
    shield.setKeywords(["shield"]);
    shield.setConstruction(Construction.of("plate"));
    ContainmentApi.move(shield as never, patron as never);
    const note = vi.fn();
    const c = ctx(patron, loc, rack, "check");
    (c as unknown as { note: unknown }).note = note;
    await asOwner(patron, () =>
      TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new RackCheckController()).execute(
        { thing: { stuff: shield as never, raw: "shield" }, rack: { stuff: rack as never, raw: "rack" } },
        c,
      )),
    );
    expect(shield.getContainer()).toBe(patron); // never left the patron
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "not-a-weapon" }),
    );
  });

  it("a good that is not wieldable is refused, not a TypeError (C61)", async () => {
    const { loc, rack, patron } = scene();
    const slip = makeStuff(() => new Ticket());
    slip.setKeywords(["slip"]);
    ContainmentApi.move(slip as never, patron as never);
    const note = vi.fn();
    const c = ctx(patron, loc, rack, "check");
    (c as unknown as { note: unknown }).note = note;
    await asOwner(patron, () =>
      TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new RackCheckController()).execute(
        { thing: { stuff: slip as never, raw: "slip" }, rack: { stuff: rack as never, raw: "rack" } },
        c,
      )),
    );
    expect(slip.getContainer()).toBe(patron);
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "not-a-weapon" }),
    );
  });

  it("⭐ a good a LOCKER holds for somebody leaves only with them (sanitation W8 F7, W9): a stranger's plain `get` is refused, *That isn't yours.*; the owner's takes it, and the book follows", async () => {
    const loc = makeStuff(() => new Place());
    const rack = makeStuffAtPath(() => new Locker(), RACK);
    ContainmentApi.move(rack as never, loc as never);
    const owner = makeStuffAtPath(() => new TestBody(), "/platform/agent/Avatar/owner");
    const stranger = makeStuffAtPath(() => new TestBody(), "/platform/agent/Avatar/stranger");
    ContainmentApi.move(owner as never, loc as never);
    ContainmentApi.move(stranger as never, loc as never);
    const knife = weapon(owner);
    await asOwner(owner, () => rack.checkIn(knife as never, owner as never, { ticket: false }));
    expect(knife.getContainer()).toBe(rack);
    let said = "";
    try {
      ContainmentApi.move(knife as never, stranger as never);
    } catch (err) {
      said = err instanceof ContainmentError ? String((err.facts as { said?: string } | undefined)?.said ?? "") : "";
    }
    // The `not-yours` reason row words it: *That isn't yours.*
    expect(said).toBe("not-yours");
    expect(knife.getContainer()).toBe(rack);
    // Nobody taking it — a move to a place — is not a taking.
    expect(rack.canRemoveContainable(knife as never, loc as never)).toEqual({ ok: true });
    // The owner takes it, and it is held here no longer.
    ContainmentApi.move(knife as never, owner as never);
    expect(knife.getContainer()).toBe(owner);
    expect(rack.holdingFor(knife.getChattelId())).toBeNull();
    // Not held: anyone may move it (a shop's stock, a good nobody checked).
    ContainmentApi.move(knife as never, rack as never);
    expect(rack.canRemoveContainable(knife as never, stranger as never)).toEqual({ ok: true });
  });

  it("the rack refuses a direct check-in with no controller in the way", async () => {
    const { rack, patron } = scene();
    const shield = makeStuff(() => new Shield());
    ContainmentApi.move(shield as never, patron as never);
    const answer = await asOwner(patron, () =>
      rack.checkIn(shield as never, patron as never),
    );
    expect(answer).toEqual({ ok: false, reason: "not-a-weapon" });
    expect(shield.getContainer()).toBe(patron);
    expect(rack.countHeld("/platform/agent/Avatar/patron")).toBe(0);
  });
});

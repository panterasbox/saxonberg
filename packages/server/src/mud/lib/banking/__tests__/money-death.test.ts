/**
 * ⭐⭐ Drive 8 (money-sweep D11): carry ⊙100, die, log in twice while dead,
 * come back — exactly ⊙100 exists, on the corpse.
 *
 * The defect it pins: the body's baseline was saved BEFORE the loadout moved
 * to the corpse, so the record kept the coin as well; every dead relog stood
 * that body up and reverted it, and a reverting host spilled its contents
 * onto the floor beside the corpse — and the return stood a third copy up.
 * Now the loadout goes to the corpse first, and a reverting host never
 * spills (its record holds what it held).
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import Avatar from "../../../platform/agent/PrimaryAvatar";
import ShadeAvatar from "../../../platform/agent/ShadeAvatar";
import TemplateApplier from "../../../platform/idea/TemplateApplier";
import Coin from "../../../platform/thing/Coin";
import { BankingApi } from "../../../api/banking";
import { PersistableApi } from "../../../api/persistable";
import { ConditionApi } from "../../../api/condition";
import { ContainmentApi } from "../../../api/containment";
import { MessageApi } from "../../../api/message";
import { PlayerApi } from "../../../api/player";
import { StuffApi } from "../../../api/stuff";
import { MixinApi } from "../../../api/mixin";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import type { Container } from "../../spatial/Container";
import type { Stuff } from "../../stuff/Stuff";
import { Money } from "../Money";
import {
  makeStuff,
  makeStuffAtPath,
  stampTemplatePathForTest,
} from "../../security/__tests__/test-setup";
import { Tool, handsSpecies } from "../../slot/__tests__/carrying-fixture";
import { installCorpseMintStub } from "../../mortality/__tests__/corpse-mint-test-helpers";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { installBankingHarness, teardownBankingHarness } from "./banking-test-harness";
import { Document } from "../../persistence/Document";

class Room extends ContainerMixin(Idea) {}

const COIN_ROW = "/platform/thing/issued/Coin";
const PLAYER = "drive-8";
let corpses: Stuff[] = [];
let species: ReturnType<typeof handsSpecies>["species"];

/** A purse a hand holds. */
class Purse extends ContainerMixin(Tool) {}
const PURSE_ROW = "/test/drive-8/purse";

/** A body with hands (a resolvable species, so vital bands resolve). */
function makeAvatar(): Avatar {
  const avatar = makeStuff(() => new Avatar());
  stampTemplatePathForTest(avatar, Avatar.getTemplatePath(PLAYER));
  avatar.setPlayerId(PLAYER);
  avatar.setSpecies(species);
  avatar.setLifecycleState("alive");
  return avatar;
}

/** Σ coin value held anywhere under `host`. */
function worth(host: Stuff): number {
  if (!MixinApi.isContainer(host)) return 0;
  let total = 0;
  for (const c of host.getDeepContents()) if (MixinApi.isCash(c)) total += c.getValueMinor();
  return total;
}

/** A login while dead: the body comes back from its record, and is swapped for a shade. */
async function deadRelog(room: Room, key: string): Promise<void> {
  const body = makeAvatar();
  ContainmentApi.move(body as never, room as never);
  await PersistableApi.materialize(body, key);
  const shade = await ConditionApi.embodyForSession(body);
  expect(shade).not.toBe(body);
  expect(body.isDestroyed()).toBe(true);
  // …and signs out again (a shade keeps nothing).
  PlayerApi.unregisterAvatar(shade as never);
  StuffApi.destruct(shade);
}

describe("drive 8 — death keeps exactly the coin you carried, on the corpse (money-sweep D11)", () => {
  beforeEach(() => {
    installBankingHarness();
    installV1QuantityMarshallers();
    Document.setMarshallerResolver(() => undefined, async () => undefined);
    makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
    vi.spyOn(MessageApi, "scene").mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = () => b;
      b.toPeers = () => b;
      b.send = () => {};
      return b as never;
    });
    // The coin row and the shade row, stood in for; then the corpse row.
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string, _f?: unknown, opts?: { asIdentityPath?: string }) => {
      if (path === COIN_ROW) return makeStuffAtPath(() => new Coin(), path);
      if (path === PURSE_ROW) return makeStuffAtPath(() => new Purse(), path);
      if (path === "/platform/agent/ShadeAvatar") {
        const shade = makeStuffAtPath(() => new ShadeAvatar(), opts?.asIdentityPath ?? path);
        shade.setPlayerId(PLAYER);
        return shade;
      }
      throw new Error(`no row ${path} in this test`);
    }) as unknown as typeof StuffApi.clone);
    corpses = installCorpseMintStub();
    species = handsSpecies().species;
  });
  afterEach(() => {
    teardownBankingHarness();
  });

  it("carry ⊙100, die, relog twice while dead, come back: exactly ⊙100 exists, on the corpse", async () => {
    const key = Avatar.getTemplatePath(PLAYER);
    const room = makeStuff(() => new Room());
    const body = makeAvatar();
    ContainmentApi.move(body as never, room as never);
    const purse = makeStuffAtPath(() => new Purse(), PURSE_ROW);
    ContainmentApi.move(purse as never, body as never);
    expect(purse.getContainer()).toBe(body);
    await BankingApi.issueCash(
      purse as unknown as Stuff & Container,
      Money.of(10_000, BankingApi.compactCurrency()),
      "float",
    );
    await PersistableApi.capture(body, key);

    await ConditionApi.die(body, "test");
    expect(body.isDestroyed()).toBe(true);
    expect(corpses).toHaveLength(1);
    const corpse = corpses[0]!;
    expect(worth(corpse)).toBe(10_000);
    const fallen = (): number => worth(room as unknown as Stuff);
    expect(fallen()).toBe(10_000);

    await deadRelog(room, key);
    await deadRelog(room, key);
    // A dead relog's body reverts — and never spills its record onto the floor.
    expect(worth(corpse)).toBe(10_000);
    expect(fallen()).toBe(10_000);

    // The return: the body of record, from its record.
    const back = makeAvatar();
    await PersistableApi.materialize(back, key);
    expect(worth(back)).toBe(0);
    expect(fallen() + worth(back)).toBe(10_000);
  });

  it("⭐ a player's death is observable in its own tick: the arc and its cause land before the first await (sweep-1)", async () => {
    // The soak's keep-alive read brought a body current, the body died IN
    // that read, and the read answered "alive" — the arc landed only after
    // the chronicle and the bank were written.
    const room = makeStuff(() => new Room());
    const body = makeAvatar();
    ContainmentApi.move(body as never, room as never);
    const dying = ConditionApi.die(body, "dehydration");
    expect(body.getMortalArc()).toMatchObject({ cause: "dehydration" });
    await dying;
    expect(body.isDestroyed()).toBe(true);
  });
});

/**
 * CredentialWalletMixin — the dumb holder + the either-base resolution it
 * enables. Covers:
 *   - one wallet holds many credential kinds; getCredential / ensureCredential
 *     / hasCredential;
 *   - the `credentials` persistence accessor round-trips the held records
 *     (travel re-floors);
 *   - one scan (the MQL `reachable` pool filtered on `isCredentialWallet`)
 *     finds the holder whether it's the person's line at the Exchange (an
 *     Idea, presented while a carrier shows it) or a carried card (a Thing)
 *     — the symmetry the consumers share.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { ContainmentApi } from "../../../api/containment";
import { MixinApi } from "../../../api/mixin";
import { MqlApi } from "../../../api/mql";
import type { CommandGiver } from "../../command/CommandGiver";
import { AetherMixin } from "../../message/Aether";
import { HasLineMixin } from "../../augmentation/HasLine";
import { LineCarrierMixin } from "../../augmentation/LineCarrier";
import { CommandGiverMixin } from "../../command/CommandGiver";
import { StuffApi } from "../../../api/stuff";
import AetherLine from "../../../platform/idea/AetherLine";
import { ContainerMixin } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import { Idea } from "../../stuff/Idea";
import {
  CredentialWalletMixin,
  type CredentialWallet,
} from "../CredentialWallet";
import PaymentCard from "../../../platform/thing/PaymentCard";
import Good from "../../stuff/Good";
import type { CredentialKind } from "../Credential";
import { AppApi } from "../../../api/app";
import { AppSettingKeys } from "../../config/AppSettings";
import { makeStuff, stampTemplatePathForTest } from "../../security/__tests__/test-setup";
import type { Stuff } from "../../stuff/Stuff";

class TestWallet extends CredentialWalletMixin(Idea) {
  static _mixinName = "TestWallet";
}

/**
 * A carried travel-credential holder — the Thing half of the either-base
 * symmetry. Declared here rather than imported: the shipped card is the
 * `tpa` capability pack's (`/system/tpa/thing/TravelCard`), and a kernel
 * test proves the KERNEL over a synthetic fixture.
 */
class TestTravelCard extends CredentialWalletMixin(Good) {
  static defaultCredentialKinds: readonly CredentialKind[] = ["travel"];
}

/**
 * The born-with floor this suite authors. It is `fasttravel.bornWithNodes`
 * since the TPA reform (D12) — authored realm data, not a kernel constant,
 * so the suite seeds a shape rather than importing the realm's values.
 */
const FLOOR = ["/world/one/node", "/world/two/node"];

beforeEach(() => {
  vi.spyOn(AppApi, "setting").mockImplementation((k: string) =>
    k === AppSettingKeys.fasttravelBornWithNodes ? FLOOR.join(",") : "",
  );
});
afterEach(() => {
  vi.restoreAllMocks();
});

// A person who carries (Container) and has a line (HasLine).
class Traveller extends HasLineMixin(
  CommandGiverMixin(AetherMixin(ContainerMixin(ContainableMixin(Idea)))),
) {}
/** A carrier that shows its bearer's line (an implant's shape). */
class TestCarrier extends LineCarrierMixin(Good) {}

const isWallet = (s: Stuff): s is Stuff & CredentialWallet =>
  MixinApi.isCredentialWallet(s);

/** The MQL `reachable` pool anchored on `actor` (the fixture actor isn't a
 *  real CommandGiver — the cast satisfies the seed's giver anchor). */
function reachableFrom(actor: Stuff): Stuff[] {
  return MqlApi.resolveMany("~reachable", {
    commandGiver: actor as Stuff & CommandGiver,
    scope: "~reachable",
  }).stuff;
}

describe("CredentialWalletMixin holder", () => {
  it("holds many kinds; ensureCredential mints lazily", () => {
    const w = makeStuff(() => new TestWallet());
    expect(w.hasCredential("payment")).toBe(false);
    expect(w.getCredential("payment")).toBeUndefined();

    const pay = w.ensureCredential("payment");
    pay.linkAccount("acct-a");
    const travel = w.ensureCredential("travel");
    travel.register("/world/x/node");

    expect(w.hasCredential("payment")).toBe(true);
    expect(w.hasCredential("travel")).toBe(true);
    expect(w.getCredentials()).toHaveLength(2);
    // ensureCredential is idempotent — same record back.
    expect(w.ensureCredential("payment")).toBe(pay);
    expect(w.getCredential("payment")!.hasAccount("acct-a")).toBe(true);
  });

  it("round-trips its records through the `credentials` accessor", () => {
    const w = makeStuff(() => new TestWallet());
    w.ensureCredential("payment").linkAccount("acct-z");
    w.ensureCredential("travel").register("/world/a/node");

    // Simulate hydration: read the storable rows, write them into a fresh wallet.
    const rows = (w as unknown as { credentials: unknown[] }).credentials;
    const w2 = makeStuff(() => new TestWallet());
    (w2 as unknown as { credentials: unknown[] }).credentials = rows;

    expect(w2.getCredential("payment")!.hasAccount("acct-z")).toBe(true);
    const t = w2.getCredential("travel")!;
    expect(t.isRegistered("/world/a/node")).toBe(true);
    for (const node of FLOOR) {
      expect(t.isRegistered(node)).toBe(true); // floor preserved
    }
  });
});

describe("either-base resolution (one scan finds the holder)", () => {
  it("resolves the person's line while a carrier shows it (no card)", async () => {
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) => {
      const l = makeStuff(() => new AetherLine());
      stampTemplatePathForTest(l, path);
      return l;
    }) as never);
    const actor = makeStuff(() => new Traveller());
    await actor.openLine();
    const wallet = actor.getLine()!;
    expect(reachableFrom(actor as unknown as Stuff).find(isWallet) ?? null).toBeNull();
    ContainmentApi.move(makeStuff(() => new TestCarrier()), actor as never);

    const resolved =
      reachableFrom(actor as unknown as Stuff).find(isWallet) ?? null;
    expect(resolved).toBe(wallet);
    // The authored born-with floor.
    for (const node of FLOOR) {
      expect(resolved?.getCredential("travel")!.isRegistered(node)).toBe(true);
    }
    // `register` writes to the line's travel record.
    resolved?.getCredential("travel")!.register("/world/x/node");
    expect(wallet.getCredential("travel")!.isRegistered("/world/x/node")).toBe(
      true,
    );
  });

  it("resolves a carried travel card (no update)", () => {
    const actor = makeStuff(() => new Traveller());
    const card = makeStuff(() => new TestTravelCard());
    card.ensureCredential("travel");
    ContainmentApi.move(card, actor as never);

    const resolved =
      reachableFrom(actor as unknown as Stuff).find(isWallet) ?? null;
    expect(resolved).toBe(card);
    for (const node of FLOOR) {
      expect(resolved?.getCredential("travel")!.isRegistered(node)).toBe(true);
    }
  });

  it("narrows the holders: the line is an AetherHost Idea, cards are carryable", () => {
    const wallet = makeStuff(() => new AetherLine());
    const payCard = makeStuff(() => new PaymentCard());
    expect(MixinApi.isCredentialWallet(wallet)).toBe(true);
    expect(MixinApi.isAetherHost(wallet)).toBe(true);
    expect(MixinApi.isContainable(wallet)).toBe(false);
    expect(MixinApi.isCredentialWallet(payCard)).toBe(true);
    expect(MixinApi.isContainable(payCard)).toBe(true);
  });
});

/**
 * Avatar.installDefaultLoadout — the guest's implant, then the person's
 * line at the Exchange (the Exchange build): Messages, the Wallet, Calendar
 * and Forums on the LINE, never on the body or a device. The payment link
 * relinks to every account the person holds.
 */

import "../../../test-bootstrap";
import { setFlatSenses } from '../../lib/species/__tests__/flat-body';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import Avatar from "../agent/PrimaryAvatar";
import Species from "../idea/species/Species";
import BodyPlan from "../idea/species/BodyPlan";
import AetherImplant from "../thing/AetherImplant";
import App from "../idea/App";
import MessagesApp from "../idea/MessagesApp";
import WalletApp from "../idea/WalletApp";
import ForumsApp from "../idea/ForumsApp";
import CalendarApp from "../idea/CalendarApp";
import AetherLine from "../idea/AetherLine";
import { StuffApi } from "../../api/stuff";
import { SpeciesApi } from "../../api/species";
import { MixinApi } from "../../api/mixin";
import { MqlApi } from "../../api/mql";
import { BankingApi } from "../../api/banking";
import type { CommandGiver } from "../../lib/command/CommandGiver";
import type { Comms } from "../../lib/comms/Comms";
import type { Forums } from "../../lib/forum/Forums";
import {
  makeStuff,
  stampTemplatePathForTest,
} from "../../lib/security/__tests__/test-setup";
import type { Stuff } from "../../lib/stuff/Stuff";

function withPath<T extends Stuff>(obj: T, path: string): T {
  stampTemplatePathForTest(obj, path);
  return obj;
}

let seq = 0;
function makeAvatarOfSpecies(innate: string[], opts: { guest?: boolean } = {}): Avatar {
  const biped = withPath(
    makeStuff(() => new BodyPlan()),
    `/stuff/idea/species/BodyPlan/biped-loadout-${seq}`,
  );
  setFlatSenses(biped, [
    { modality: "vision", count: 2, position: "frontal" },
    { modality: "hearing", count: 2, position: "lateral" },
  ]);
  biped.setSlots([{ name: "cranial", accepts: "SlottableMixin" }]);
  const species = withPath(
    makeStuff(() => new Species()),
    `/stuff/idea/species/animalia/loadout-test-${seq}`,
  );
  seq += 1;
  species.setBodyPlan(biped);
  species.setInnateMixins(innate);
  const avatar = makeStuff(() => new Avatar());
  avatar.setPlayerId(`loadout-${seq}`);
  if (opts.guest) (avatar as unknown as { isGuest: boolean }).isGuest = true;
  (avatar as unknown as { setSpecies: (s: Species) => void }).setSpecies(
    species,
  );
  return avatar;
}

function runLoadout(avatar: Avatar): Promise<void> {
  return (
    avatar as unknown as { installDefaultLoadout(): Promise<void> }
  ).installDefaultLoadout();
}

/** The apps on the person's line. */
function lineApps(avatar: Avatar): Stuff[] {
  return (avatar.getLine()?.getHostedApps() ?? []) as unknown as Stuff[];
}

function implantOf(avatar: Avatar): AetherImplant | null {
  return ([...avatar.getOccupants("cranial")][0] ?? null) as AetherImplant | null;
}

const LINE_APPS = [
  App.MESSAGES_PATH,
  WalletApp.TEMPLATE_PATH,
  CalendarApp.TEMPLATE_PATH,
  ForumsApp.TEMPLATE_PATH,
];

describe("Avatar.installDefaultLoadout", () => {
  beforeEach(() => {
    vi.spyOn(SpeciesApi, "preloadAnatomy").mockResolvedValue(undefined);
    vi.spyOn(StuffApi, "clone").mockImplementation(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (async (path: string): Promise<any> => {
        if (path === AetherImplant.TEMPLATE_PATH) {
          return makeStuff(() => new AetherImplant());
        }
        if (path === AetherLine.TEMPLATE_PATH) {
          // The line row: the four preinstalled apps, Messages + Wallet the floor.
          const line = withPath(makeStuff(() => new AetherLine()), path);
          await line.setInstalledApps(LINE_APPS);
          line.floorApps = [App.MESSAGES_PATH, WalletApp.TEMPLATE_PATH];
          return line;
        }
        if (path === App.MESSAGES_PATH) {
          return withPath(makeStuff(() => new MessagesApp()), path);
        }
        if (path === CalendarApp.TEMPLATE_PATH) {
          return withPath(makeStuff(() => new CalendarApp()), path);
        }
        if (path === WalletApp.TEMPLATE_PATH) {
          return withPath(makeStuff(() => new WalletApp()), path);
        }
        if (path === ForumsApp.TEMPLATE_PATH) {
          return withPath(makeStuff(() => new ForumsApp()), path);
        }
        throw new Error(`unexpected clone: ${path}`);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      }) as any,
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it("a GUEST: attuned by the implant, which shows the line; the four apps are on the line", async () => {
    const avatar = makeAvatarOfSpecies([], { guest: true });
    await runLoadout(avatar);

    expect(avatar.getOccupants("cranial").size).toBe(1); // implant installed
    expect(MixinApi.isActive(avatar as unknown as Stuff, "AetherMixin")).toBe(true);
    // ⭐ Every app is on the line, none on the implant (the Exchange build).
    expect(MixinApi.isAetherHost(implantOf(avatar)! as unknown as Stuff)).toBe(false);
    expect(MixinApi.isLineCarrier(implantOf(avatar)! as unknown as Stuff)).toBe(true);
    expect(lineApps(avatar).map((a) => a.getTemplatePath())).toEqual(LINE_APPS);
    expect(avatar.lineReach().ok()).toBe(true);
    // A guest's line is never filed.
    expect(avatar.lineKey()).toBeNull();
  });

  it("⭐ a player is seated NO implant — the phone in their pocket tunes them (D11)", async () => {
    const avatar = makeAvatarOfSpecies([]);
    await runLoadout(avatar);
    expect(avatar.getOccupants("cranial").size).toBe(0);
    expect(MixinApi.isActive(avatar as unknown as Stuff, "AetherMixin")).toBe(false);
    expect(lineApps(avatar)).toHaveLength(4);
    expect(avatar.lineReach().ok()).toBe(false);
    expect(avatar.lineKey()).not.toBeNull();
  });

  it("⭐ the line links again every account its person holds — primary active (harbors B6: after a restart it held none)", async () => {
    const avatar = makeAvatarOfSpecies([]);
    const ids = vi.spyOn(BankingApi, "accountIdsOf").mockResolvedValue(["acct-primary", "acct-other"]);
    await runLoadout(avatar);
    expect(ids).toHaveBeenCalledWith(avatar.getIdentityPath());
    const pay = avatar.getLine()!.getCredential("payment")!;
    expect([...pay.getLinkedAccounts()]).toEqual(["acct-primary", "acct-other"]);
    expect(pay.getActiveAccount()).toBe("acct-primary");
  });

  it("born-attuned species: skips the implant; reaches the line by nature", async () => {
    const avatar = makeAvatarOfSpecies(["AetherMixin"]);
    expect(MixinApi.isActive(avatar as unknown as Stuff, "AetherMixin")).toBe(true);
    await runLoadout(avatar);

    expect(avatar.getOccupants("cranial").size).toBe(0); // no implant
    expect(avatar.tunedByNature()).toBe(true);
    expect(avatar.lineReach().byNature).toBe(true);
    expect(lineApps(avatar)).toHaveLength(4);
  });

  // The reachable pool anchored on the avatar (the MQL `reachable` seed —
  // Avatar IS a CommandGiver; the cast just recovers that from the
  // fixture's erased type).
  function reachableFrom(avatar: Avatar): Stuff[] {
    return MqlApi.resolveMany("~reachable", {
      commandGiver: avatar as unknown as Stuff & CommandGiver,
      scope: "~reachable",
    }).stuff;
  }

  it("comms is the person's — a born-tuned person can send at once", async () => {
    const avatar = makeAvatarOfSpecies(["AetherMixin"]);
    await runLoadout(avatar);
    const comms = avatar as unknown as Stuff & Comms;
    expect(MixinApi.isComms(comms)).toBe(true);
    expect(comms.sendOrHold("dm bob hi")).toBeNull();
  });

  it("the forums app is reachable for forum dispatch; absent when never loaded", async () => {
    const avatar = makeAvatarOfSpecies(["AetherMixin"]);
    // Before the loadout runs, no forums app is reachable.
    const before =
      reachableFrom(avatar).find(
        (s): s is Stuff & Forums => MixinApi.isForums(s),
      ) ?? null;
    expect(before).toBeNull();

    await runLoadout(avatar);
    const after =
      reachableFrom(avatar).find(
        (s): s is Stuff & Forums => MixinApi.isForums(s),
      ) ?? null;
    expect(after).not.toBeNull();
  });

  it("is idempotent on re-entry (one line per body)", async () => {
    const avatar = makeAvatarOfSpecies([], { guest: true });
    await runLoadout(avatar);
    const line = avatar.getLine();
    await runLoadout(avatar);
    expect(avatar.getOccupants("cranial").size).toBe(1);
    expect(avatar.getLine()).toBe(line);
    expect(lineApps(avatar)).toHaveLength(4);
  });

  it("the implant no longer composes any credential mixin", () => {
    const implant = makeStuff(() => new AetherImplant());
    expect(MixinApi.isCredentialWallet(implant)).toBe(false);
  });
});

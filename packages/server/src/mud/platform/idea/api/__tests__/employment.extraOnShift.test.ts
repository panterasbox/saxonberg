/**
 * ⭐ A ROLE behind a counter, through the real roster (alpha-places W0
 * check 5, D17): the Buttonwood's barista is an `Extra` — *a* barista, not a
 * person — rostered to a `fulfills` seat at every hour. `ensureOperatorAt`
 * puts it on shift like any hand, and the house's call finds it. (Its
 * competence half — a role is as able as its post — is asked in
 * `trade-hospitality`'s menu suite, where the recipes live.)
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, afterEach, vi } from "vitest";
import { EmploymentApi } from "../../../../api/employment";
import { CraftingApi } from "../../../../api/crafting";
import { StuffApi } from "../../../../api/stuff";
import { WorldClockApi } from "../../../../api/worldclock";
import { ContainmentApi } from "../../../../api/containment";
import { AppSettings } from "../../../../lib/config/AppSettings";
import { Quantity } from "../../../../lib/quantity";
import { installStore, type Doc } from "../../../../lib/persistence/__tests__/backend-store";
import TemplateApplier from "../../TemplateApplier";
import Place from "../../../../lib/stuff/Place";
import Tariff from "../../../thing/Tariff";
import { EmployedMixin } from "../../../../lib/employment/Employed";
import { MobileMixin } from "../../../../lib/spatial/Mobile";
import { ContainableMixin } from "../../../../lib/spatial/Containable";
import { ContainerMixin } from "../../../../lib/spatial/Container";
import { Idea } from "../../../../lib/stuff/Idea";
import { makeStuffAtPath } from "../../../../lib/security/__tests__/test-setup";
import Extra from "../../../agent/Extra";
import { attachGraph } from "../../../../lib/place/__tests__/attachments-fixture";
import { TestHarnessApi } from "../../../../api/test-harness";

class Worker extends EmployedMixin(MobileMixin(ContainerMixin(ContainableMixin(Idea)))) {
  static _mixinName = "FulfillingWorker";
}

const PH = TemplateApplier.templatePath;
const BIZ = "/test/fh/business";
const SMITH = "/test/fh/smith";
const ROOM = "/test/fh/smithy";
const TARIFF = "/test/fh/tariff";
const CUSTOMER = "/test/fh/customer";

const COOK = "/test/fh/cook";

function docs(proprietor: boolean, cook = false): Doc[] {
  return [
    { path: PH, class: PH, data: {} },
    {
      path: BIZ,
      class: "/platform/idea/Business",
      data: {
        appointingAuthority: proprietor
          ? { kind: "entity", path: SMITH }
          : { kind: "office", office: "prime-minister" },
        call: "rota",
        positions: [
          { key: "smith", label: "at the forge", wageRate: 5, fulfills: ["smithing"] },
          ...(cook ? [{ key: "cook", label: "at the hearth", wageRate: 4, fulfills: ["cooking"] }] : []),
        ],
        rosterSlots: [
          { positionKey: "smith", assignee: SMITH, schedule: [{ days: [0, 1, 2, 3, 4, 5, 6], hours: [6, 19] }] },
          ...(cook
            ? [{ positionKey: "cook", assignee: COOK, schedule: [{ days: [0, 1, 2, 3, 4, 5, 6], hours: [6, 19] }] }]
            : []),
        ],
        operatingLocations: [ROOM],
      },
    },
  ];
}

function atHour(hour: number): void {
  vi.spyOn(WorldClockApi, "getNow").mockReturnValue(Quantity.of(2 * 86_400 + hour * 3_600, "s"));
}

describe("an Extra rostered to a fulfills seat", () => {
  let room: Place;
  let barista: Extra;
  let customer: Worker;
  let tariff: Tariff;

  async function world(): Promise<void> {
    StuffApi.clearAll();
    installStore(docs(false));
    await AppSettings.warm();
    attachGraph({ [ROOM]: [[BIZ, "house"]] });
    room = makeStuffAtPath(() => new Place(), ROOM);
    barista = makeStuffAtPath(() => new Extra(), SMITH);
    customer = makeStuffAtPath(() => new Worker(), CUSTOMER);
    tariff = makeStuffAtPath(() => new Tariff(), TARIFF);
    for (const x of [barista, customer, tariff]) ContainmentApi.move(x as never, room as never);
  }
  afterEach(() => {
    AppSettings._resetForTesting();
    vi.restoreAllMocks();
  });

  it("⭐ on shift by the roster, and the house's call finds it", async () => {
    await world();
    atHour(12);
    await EmploymentApi.ensureOperatorAt(ROOM);
    expect(barista.isOnShift()).toBe(true);
    expect(barista.isFulfilling("smithing")).toBe(true);
    const hand = await TestHarnessApi.actAs(customer as never, () =>
      CraftingApi.fulfillingHand(customer as never, tariff as never),
    );
    expect(hand).toBe(barista);
  });
});

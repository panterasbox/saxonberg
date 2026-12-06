/**
 * ⭐ The conditioning branch of the fold (nutrition-and-fitness W2 /
 * plan D4): a Discipline that names a body `stock` has its band read
 * off the body — a threshold over the reserve — never a Transcript
 * fold. No rows are appended; the band tracks the stock; suppression
 * still applies; a transcript-derived row for the same key is replaced.
 */

import "../../../../test-bootstrap";
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { DerivedStandingCache } from "../../standing/DerivedStandingCache";
import { AdvancementMixin } from "../Advancement";
import { Creature } from "../../creature/Creature";
import { CommandGiverMixin } from "../../command/CommandGiver";
import { SensorMixin } from "../../message/Sensor";
import { StuffApi } from "../../../api/stuff";
import { AppApi } from "../../../api/app";
import { Quantity } from "../../quantity";
import { TemplatePaths } from "../../paths";
import { PersistenceManager } from "../../../../backend/PersistenceManager";
import { Template } from "../../stuff/Template";
import DisciplineCatalogue from "../../../platform/idea/catalogue/DisciplineCatalogue";
import {
  makeStuff,
  makeStuffAtPath,
  stampTemplatePathForTest,
} from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";

// A credit re-derives conferrals, which pushes a command source on the
// giver — so the host needs the CommandGiver face a real Character has.
class Person extends AdvancementMixin(CommandGiverMixin(SensorMixin(Creature))) {
  protected override handleMessage(): void {}
  protected override handleEnvelope(): void {}
}

let store: Map<string, Record<string, unknown>>;

function fakeMongo(): void {
  store = new Map();
  let n = 0;
  const pm = PersistenceManager.get();
  vi.spyOn(pm, "isConnected").mockReturnValue(true);
  vi.spyOn(pm, "find").mockImplementation(
    async (_c: string, query: Record<string, unknown>) =>
      [...store.values()].filter((d) =>
        Object.entries(query).every(([k, v]) => d[k] === v),
      ) as never,
  );
  vi.spyOn(pm, "save").mockImplementation(
    async (_c: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${n++}`;
      store.set(id, { ...doc, _id: id });
      return id;
    },
  );
  spySaveMany(pm);
}

async function warmCatalogue(): Promise<void> {
  vi.spyOn(Template, "findByClass").mockImplementation(async (basePath: string) => {
    if (basePath !== "/platform/idea/Discipline") return [];
    return [
      { path: "/platform/idea/Discipline/wind", data: { key: "wind", channel: "conditioning", label: "Wind", stock: "wind" } },
      { path: "/platform/idea/Discipline/combat/blades", data: { key: "blades", channel: "skill", label: "Blades" } },
    ] as unknown as Template[];
  });
  const cat = makeStuffAtPath(() => new DisciplineCatalogue(), TemplatePaths.disciplineCatalogue);
  await cat.onCreate();
}

describe("conditioning — the band is a threshold over a body stock", () => {
  beforeEach(async () => {
    installV1QuantityMarshallers();
    fakeMongo();
    vi.spyOn(AppApi, "setting").mockReturnValue("");
    await warmCatalogue();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
    // The transcript fold is cached per owner (db-performance H3).
    DerivedStandingCache._clearAllForTesting();
  });

  const person = (): Person => {
    const p = makeStuff(() => new Person());
    stampTemplatePathForTest(p, "/platform/agent/Avatar/p1");
    return p;
  };
  const wind = (p: Person, level: number): void => {
    const cur = p.getWind().current.rawValue();
    p.adjustReserve("wind", Quantity.of(level - cur, "%"));
  };

  it("⭐ a stock discipline's band tracks the reserve with NO transcript rows", async () => {
    const p = person();
    expect(await p.competenceBandFor("wind")).toBe("untrained");
    wind(p, 45);
    expect(await p.competenceBandFor("wind")).toBe("competent");
    expect(store.size).toBe(0);
  });

  it("⭐ `competence` lists it beside the transcript's disciplines", async () => {
    const p = person();
    await p.creditDeed({ discipline: "blades", difficulty: "hard", outcome: "success" });
    wind(p, 25);
    const bands = await p.competenceBands();
    expect(bands.map((b) => b.discipline)).toEqual(["blades", "wind"]);
    expect(bands.find((b) => b.discipline === "wind")?.band).toBe("novice");
  });

  it("⭐ the fold is read from the ledger once; a credited deed is in the next read (db-performance H3)", async () => {
    const p = person();
    await p.creditDeed({ discipline: "blades", difficulty: "hard", outcome: "success" });
    const reads = vi.mocked(PersistenceManager.get().find).mock.calls.length;
    const first = await p.competenceBands();
    const again = await p.competenceBands();
    expect(again).toEqual(first);
    expect(vi.mocked(PersistenceManager.get().find).mock.calls.length).toBe(reads);
    // Before H3 every read was a ledger read; the deed's write refreshed the fold.
    for (let i = 0; i < 6; i++) {
      await p.creditDeed({ discipline: "blades", difficulty: "hard", outcome: "success" });
    }
    const after = await p.competenceBands();
    expect(after.find((b) => b.discipline === "blades")?.band).not.toBe(
      first.find((b) => b.discipline === "blades")?.band,
    );
    // The per-discipline read is the fold's band, read from the cache.
    const r0 = vi.mocked(PersistenceManager.get().find).mock.calls.length;
    expect(await p.competenceBandFor("blades")).toBe(after.find((b) => b.discipline === "blades")?.band);
    expect(await p.competenceBandFor("cooking")).toBe("untrained");
    expect(vi.mocked(PersistenceManager.get().find).mock.calls.length).toBe(r0);
  });

  it("a fresh body lists nothing — the floor is implicit, for a stock as for the fold", async () => {
    const p = person();
    expect(await p.competenceBands()).toEqual([]);
    expect(await p.competenceBandFor("wind")).toBe("untrained");
  });

  it("a transcript row for the same key is replaced by the body read", async () => {
    const p = person();
    for (let i = 0; i < 20; i++) {
      await p.creditDeed({ discipline: "wind", difficulty: "hard", outcome: "success" });
    }
    const bands = await p.competenceBands();
    // Twenty hard successes in the Transcript, and the body says untrained:
    // the stock wins, and untrained is not listed.
    expect(bands.filter((b) => b.discipline === "wind")).toHaveLength(0);
    expect(await p.competenceBandFor("wind")).toBe("untrained");
  });

  it("⭐ a stock is not PRACTISED — the practising figure ignores it (the browser drive's first frame)", async () => {
    const p = person();
    wind(p, 45);
    expect(await p.competenceBands()).toContainEqual({ discipline: "wind", band: "competent" });
    // The sync practising read folds through the cache; drain it and read.
    await p.creditDeed({ discipline: "blades", difficulty: "hard", outcome: "success" });
    await new Promise((r) => setTimeout(r, 50)); // the fold cache lands
    expect(p.practisingCompetenceCached()?.discipline).toBe("blades");
  });

  it("suppression applies to the stock band as it does to every other", async () => {
    const p = person();
    wind(p, 90);
    vi.spyOn(p, "expressionSuppression").mockReturnValue(2);
    expect(await p.competenceBandFor("wind")).toBe("competent");
  });
});

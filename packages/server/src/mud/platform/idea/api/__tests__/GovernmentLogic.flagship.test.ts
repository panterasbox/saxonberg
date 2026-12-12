/**
 * The civics flagship, end-to-end over the ACTUAL authored seeds: parse
 * the shipped Locality + Government + content YAML from disk (no stub
 * data), wire the catalogue and the coverage index from it, and prove
 * the three-tier chain — a dorm address resolves [eternal-university,
 * terminus-city, terminus-realm], the terminal resolves [terminus-city,
 * terminus-realm] (sparse inheritance on real content), the clerk holds
 * the Magistrate seat via the authored roster, the clerk's domicile
 * chain reads [city, realm], and the narnia roster stays untouched. Any
 * key/address mismatch between the seed files fails here.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { parse } from "yaml";
import { GovernmentApi } from "../../../../api/government";
import { AddressApi } from "../../../../api/address";
import GovernmentCatalogue from "../../catalogue/GovernmentCatalogue";
import Government from "../../Government";
import AddressRegistry from "../../registry/AddressRegistry";
import Locality from "../../Locality";
import { NPC } from "../../../../lib/npc/NPC";
import { StuffApi } from "../../../../api/stuff";
import { ShadowApi } from "../../../../api/shadow";
import { Template } from "../../../../lib/stuff/Template";
import {
  makeStuffAtPath,
} from "../../../../lib/security/__tests__/test-setup";

type Loose = Record<string, unknown>;

// The realm + city rows are the terminus pack's (at /platform paths, D16), the reference Locality/
// Government rows world-seed's, and the venue rows their locality packs'
// (residences D18) — search them all.
const SEED_ROOTS = ["platform", "test-fixtures", "terminus", "eternal-university", "hinkley-hills"].map(
  (p) => fileURLToPath(new URL(`../../../../../../../content/${p}/content`, import.meta.url)),
);

function seedData(relative: string): Loose {
  const file = SEED_ROOTS.map((r) => `${r}/${relative}`).find((f) => existsSync(f));
  if (!file) throw new Error(`no pack ships ${relative}`);
  const doc = parse(readFileSync(file, "utf8")) as {
    data?: Loose;
  };
  return doc.data ?? {};
}

/** The shipped Locality roster (every seeds/lib/address leaf). */
const LOCALITY_SEEDS = [
  "stuff/idea/Locality/narnia.yaml",
  "stuff/idea/Locality/cair-paravel.yaml",
  "stuff/idea/Locality/lantern-waste.yaml",
  "platform/idea/Locality/terminus.yaml",
  "platform/idea/Locality/terminus-city.yaml",
  "stuff/idea/Locality/eternal-campus.yaml",
];

const GOVERNMENT_SEEDS = [
  "platform/idea/Government/terminus-realm.yaml",
  "platform/idea/Government/terminus-city.yaml",
  "stuff/idea/Government/eternal-university.yaml",
];

const CLERK_PATH = "/world/terminus/city/registry/agent/clerk";

async function wireFromSeeds(): Promise<void> {
  makeStuffAtPath(() => new AddressRegistry(), "/platform/idea/registry/AddressRegistry");

  const governments = GOVERNMENT_SEEDS.map((file) => seedData(file));
  vi.spyOn(Template, "findDescendants").mockImplementation(
    async (basePath: string) => {
      if (basePath !== Government.TEMPLATE_PATH_PREFIX) return [];
      return governments.map((data) => ({
        path: `${Government.TEMPLATE_PATH_PREFIX}${String(data.key)}`,
        data,
      })) as unknown as Template[];
    }
  );
  // The Registry business template row, exactly as authored.
  const business = seedData("world/terminus/city/registry/business.yaml");
  vi.spyOn(Template, "findByPath").mockImplementation(
    async (path: string) => {
      if (path !== "/world/terminus/city/registry/business") return null;
      return { path, data: business } as unknown as Template;
    }
  );

  const cat = makeStuffAtPath(
    () => new GovernmentCatalogue(),
    "/platform/idea/catalogue/GovernmentCatalogue"
  );
  await cat.onCreate();
  // After the dictionary: a locality's government setter loads it
  // (documents D7), so it must already be standing in a suite.
  for (const file of LOCALITY_SEEDS) {
    const data = seedData(file);
    const loc = makeStuffAtPath(() => {
      const l = new Locality();
      l.setName(String(data.name ?? ""));
      l.setAddress(String(data._address ?? ""));
      l.setGovernmentKey(
        typeof data._governmentKey === "string" ? data._governmentKey : null
      );
      return l;
    }, `/obj/Locality/${file.split("/").pop()!.replace(".yaml", "")}`);
    AddressApi.registerLocality(loc);
  }
}

describe("the civics flagship (authored seeds, end-to-end)", () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    await wireFromSeeds();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("a dorm address resolves the three-deep chain", async () => {
    // The address the duncan-hall room seeds declare.
    const dorm = seedData("world/terminus/eternal/duncan-hall/unit/room.yaml");
    expect(dorm._address).toBe("terminus/city/campus/duncan-hall");
    const chain = await GovernmentApi.governmentChainAt(String(dorm._address));
    expect(chain.map((g) => g.key)).toEqual([
      "eternal-university",
      "terminus-city",
      "terminus-realm",
    ]);
    expect(chain.map((g) => g.name)).toEqual([
      "the Eternal University",
      "the City of Terminus",
      "the Realm of Terminus",
    ]);
  });

  it("the terminal resolves [city, realm] — sparse inheritance on real content", async () => {
    const gate = seedData("world/terminus/city/terminal/place/arrival-gate.yaml");
    expect(gate._address).toBe("terminus/city/arrival-gate");
    const chain = await GovernmentApi.governmentChainAt(String(gate._address));
    expect(chain.map((g) => g.key)).toEqual(["terminus-city", "terminus-realm"]);
  });

  it("the Registry office sits under the city, and its exits pair with the gate", async () => {
    const office = seedData("world/terminus/city/registry/office.yaml");
    expect(office._address).toBe("terminus/city/civic/registry");
    expect(
      (await GovernmentApi.governmentAt(String(office._address)))?.key
    ).toBe("terminus-city");
    // The cross-zone exit pair, declared on both sides.
    const exits = office.exits as Record<string, { destination: string }>;
    expect(exits.west!.destination).toBe(
      "/world/terminus/city/terminal/place/arrival-gate"
    );
    const gate = seedData("world/terminus/city/terminal/place/arrival-gate.yaml");
    const gateExits = gate.exits as Record<string, { destination: string }>;
    expect(gateExits.east!.destination).toBe(
      "/world/terminus/city/registry/office"
    );
  });

  it("the clerk holds the Magistrate seat via the authored roster", async () => {
    const clerk = makeStuffAtPath(() => new NPC(), CLERK_PATH);
    await expect(
      GovernmentApi.holdsSeat(clerk, "terminus-city", "magistrate")
    ).resolves.toBe(true);
    // And the registrar's counter, the double-hat. ⭐ The energy build added
    // a second, deliberately VACANT seat — Commissioner of Works, the office
    // the polity can fill to run the city's grid and lamps — so the city now
    // carries two seats: the magistrate the clerk holds, and public-works
    // held by nobody.
    // ⭐ The assembly build added a third — the Gauger, whose measure of a
    // cask is of record — rostered to the clerk like the magistrate.
    // ⭐ The water-supply build added a fourth — the Keeper of the Works,
    // the seat that carries the pump-house key — vacant until somebody
    // applies for it.
    const seats = await GovernmentApi.seatsOf("terminus-city");
    // …and a fifth, the Health Officer, who reads the city's water with the
    // test kit — vacant as well.
    expect(seats).toHaveLength(5);
    expect(seats.find((s) => s.seat.key === "works-keeper")!.holder).toBeNull();
    expect(seats.find((s) => s.seat.key === "public-health")!.holder).toBeNull();
    expect(seats.find((s) => s.seat.key === "gauger")!.holder).toBe(CLERK_PATH);
    const magistrate = seats.find((s) => s.seat.key === "magistrate")!;
    expect(magistrate.holder).toBe(CLERK_PATH);
    const works = seats.find((s) => s.seat.key === "public-works")!;
    expect(works.holder).toBeNull();
  });

  it("the clerk's authored domicile resolves [city, realm]", async () => {
    const clerkSeed = seedData("world/terminus/city/registry/agent/clerk.yaml");
    const clerk = makeStuffAtPath(() => {
      const n = new NPC();
      n.setDomicileAddress(String(clerkSeed._domicileAddress));
      return n;
    }, CLERK_PATH);
    expect(GovernmentApi.residentOf(clerk).map((g) => g.key)).toEqual([
      "terminus-city",
      "terminus-realm",
    ]);
  });

  it("the city's treasury and departments point at shipped substrate paths", async () => {
    const city = GovernmentApi.getGovernment("terminus-city")!;
    expect(city.treasury).toBe("/world/terminus/idea/budget");
    expect(city.departments).toEqual(["/world/terminus/city/registry/business"]);
    // The realm and university stay thin — identity + jurisdiction only.
    expect(GovernmentApi.getGovernment("terminus-realm")!.seats).toEqual([]);
    expect(
      GovernmentApi.getGovernment("eternal-university")!.departments
    ).toEqual([]);
  });

  it("the narnia roster stays untouched — no shipped government keys", async () => {
    expect(await GovernmentApi.governmentChainAt("narnia/castle/closet")).toEqual(
      []
    );
    // And the shipped narnia Locality seeds declare no government.
    for (const file of [
      "stuff/idea/Locality/narnia.yaml",
      "stuff/idea/Locality/cair-paravel.yaml",
      "stuff/idea/Locality/lantern-waste.yaml",
    ]) {
      expect(seedData(file)._governmentKey).toBeUndefined();
    }
  });
});

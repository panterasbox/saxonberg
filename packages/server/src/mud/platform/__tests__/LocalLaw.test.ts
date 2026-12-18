/**
 * A legal parameter read at a place (paths W9, D13): the walk (the nearest
 * `local-law` document on the way up wins; none → the realm's; a key whose
 * clause declares no `local` ignores a stray document), each bound kind a
 * clause may declare (`range`, `tighten-only`, `free`), `setAt`'s gate (the
 * verb's seat, the place, the ground, the actor's seat — the Prime Minister
 * carrying a vacant Minister's duties is the office registry's answer), and
 * the requirements' transcript lines, worded by their rows.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync, readdirSync } from "fs";
import { fileURLToPath } from "url";
import YAML from "yaml";
import LawCatalogue from "../idea/catalogue/LawCatalogue";
import { DocumentApi } from "../../api/document";
import { AppApi } from "../../api/app";
import { AddressApi } from "../../api/address";
import { GovernmentApi } from "../../api/government";
import { AppSettings } from "../../lib/config/AppSettings";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { StuffApi } from "../../api/stuff";
import { CompactApi } from "../../api/compact";
import { ExecutionContextApi } from "../../api/execution-context";
import type { StoredDocument } from "../../lib/document/StoredDocument";
import type Locality from "../idea/Locality";

const CONTENT = fileURLToPath(new URL("../../../../../content/", import.meta.url));
const TREASURY_ACT = `${CONTENT}compact-law/content/law/treasury-credit-act.yaml`;

/** A stored document as the readers see it. */
function doc(path: string, data: Record<string, unknown>, kind = "law"): StoredDocument {
  return { getPath: () => path, getKind: () => kind, getData: () => data } as unknown as StoredDocument;
}

function catalogue(): LawCatalogue {
  return StuffApi.singletonSync("/platform/idea/catalogue/LawCatalogue", () => new LawCatalogue());
}

/** Rows of the reason folder, by code — the words the controllers say. */
function word(code: string, facts: Record<string, unknown>): string {
  const root = `${CONTENT}platform/content/reasons/`;
  const rel = (readdirSync(root, { recursive: true }) as string[]).find((f) => f.endsWith(`/${code}.yaml`));
  if (!rel) throw new Error(`no row ${code}`);
  const row = YAML.parse(readFileSync(root + rel, "utf8")) as { says: string };
  return row.says.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k: string) => String(facts[k] ?? ""));
}

const MARKET = "/stuff/idea/Locality/terminus/market-street";
const TERMINUS = "/stuff/idea/Locality/terminus";
const ELSEWHERE = "/stuff/idea/Locality/saxonberg";

/** A locality as the settings logic reads it: its path, name and address. */
function locality(path: string, name: string, address: string): Locality {
  return { getTemplatePath: () => path, getName: () => name, getAddress: () => address } as unknown as Locality;
}

describe("a legal parameter at a place (paths W9, D13)", () => {
  let kept: Map<string, StoredDocument>;
  let values: Record<string, string>;
  let governed: Set<string>;

  beforeEach(async () => {
    vi.restoreAllMocks();
    const pm = PersistenceManager.get();
    values = { "banking.salesTaxRate": "0.08", "banking.localTaxShare": "0.5", "t.cap": "10", "f.word": "plain" };
    vi.spyOn(pm, "find").mockImplementation(async () => [{ _id: "r", values }] as never);
    vi.spyOn(pm, "save").mockResolvedValue("r" as never);
    AppSettings._resetForTesting();
    await AppSettings.warm();
    const laws = [
      doc("/compact/law/treasury-credit-act", YAML.parse(readFileSync(TREASURY_ACT, "utf8")) as Record<string, unknown>),
      doc("/compact/law/test-local", {
        title: "The Test Act",
        instrument: "structural",
        status: "draft",
        version: "v1",
        enactment: {},
        articles: [
          {
            id: "S",
            provisions: [
              { id: "S.1", text: "The hold cap: {t.cap}.", parameter: { key: "t.cap", value: 10, setBy: "the Prime Minister", local: "tighten-only" } },
              { id: "S.2", text: "The word: {f.word}.", parameter: { key: "f.word", value: "plain", setBy: "the Prime Minister", local: "free" } },
            ],
          },
        ],
      }),
    ];
    vi.spyOn(DocumentApi, "list").mockImplementation(async (prefix: string) => laws.filter((d) => d.getPath().startsWith(`${prefix}/`)));
    kept = new Map();
    vi.spyOn(DocumentApi, "readKept").mockImplementation(async (kind: string, path: string) => {
      const d = kept.get(path);
      return d && d.getKind() === kind ? d : null;
    });
    vi.spyOn(DocumentApi, "fileKept").mockImplementation(async (kind, parent, data, where) => {
      const path = `${parent}/${where.leaf}`;
      kept.set(path, doc(path, data, kind));
      return { path, n: null };
    });
    const places = new Map([
      [MARKET, locality(MARKET, "Market Street", "market-street")],
      [ELSEWHERE, locality(ELSEWHERE, "Saxonberg", "saxonberg")],
    ]);
    vi.spyOn(AddressApi, "findByPath").mockImplementation((p: string) => places.get(p) ?? null);
    vi.spyOn(AddressApi, "resolvePlace").mockResolvedValue("" as never);
    governed = new Set();
    vi.spyOn(GovernmentApi, "governmentChainAt").mockImplementation(
      async (address: string) => (governed.has(address) ? [{ key: "g" }] : []) as never,
    );
    vi.spyOn(ExecutionContextApi, "getActingAuthor").mockReturnValue({} as never);
    catalogue().forget();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    AppSettings._resetForTesting();
    catalogue().forget();
  });

  const local = (path: string, value: string): void => {
    kept.set(path, doc(path, { value }, "local-law"));
  };

  describe("the walk", () => {
    it("⭐ the nearest value on the way up wins", async () => {
      local(`${TERMINUS}/banking.salesTaxRate`, "0.10");
      expect(await AppApi.settingAt("banking.salesTaxRate", MARKET)).toBe("0.10");
      local(`${MARKET}/banking.salesTaxRate`, "0.05");
      expect(await AppApi.settingAt("banking.salesTaxRate", MARKET)).toBe("0.05");
      expect(await AppApi.settingAt("banking.salesTaxRate", `${MARKET}/deeper`)).toBe("0.05");
    });

    it("⭐ none on the way up → the root, today's board", async () => {
      expect(await AppApi.settingAt("banking.salesTaxRate", MARKET)).toBe("0.08");
      expect(await AppApi.settingAt("banking.salesTaxRate", "")).toBe("0.08");
    });

    it("⭐ a key whose clause declares no `local` ignores a stray document", async () => {
      local(`${MARKET}/banking.localTaxShare`, "0.9");
      expect(await AppApi.settingAt("banking.localTaxShare", MARKET)).toBe("0.5");
      local(`${MARKET}/an.open.key`, "7");
      expect(await AppApi.settingAt("an.open.key", MARKET)).toBe("");
    });

    it("`government`'s line: what differs from the realm, worded; nothing where the realm's applies", async () => {
      expect(await AppApi.localLawAt(MARKET)).toEqual([]);
      local(`${MARKET}/banking.salesTaxRate`, "0.05");
      const laws = await AppApi.localLawAt(`${MARKET}`);
      expect(laws).toEqual([{ key: "banking.salesTaxRate", name: "sales tax", value: "5%", realm: "8%", place: "Market Street" }]);
      expect(word("local-law-here", laws[0]!)).toBe("Local law here: sales tax 5% (Market Street) — the realm's is 8%.");
      expect(await AppApi.localLawAt(ELSEWHERE)).toEqual([]);
    });
  });

  describe("each bound kind", () => {
    const seated = () => vi.spyOn(CompactApi, "holdsOffice").mockResolvedValue(true as never);

    it("⭐ range — inside the clause's own range (the transcript's lines)", async () => {
      seated();
      const ok = await AppApi.setAt("banking.salesTaxRate", MARKET, "0.05", "minister-of-finance");
      expect(ok).toMatchObject({ ok: true, before: "0.08" });
      expect(word("local-law-set", (ok as { said: Record<string, unknown> }).said)).toBe(
        "Market Street's sales tax is now 5% (the realm's is 8%; the Compact allows 0–15%). On the record.",
      );
      expect(kept.get(`${MARKET}/banking.salesTaxRate`)?.getData()).toEqual({ value: "0.05" });
      const over = await AppApi.setAt("banking.salesTaxRate", MARKET, "0.20", "minister-of-finance");
      expect(over).toEqual({ ok: false, reason: "local-law-range", facts: { thing: "a sales tax", low: "0%", high: "15%" } });
      expect(word("local-law-range", (over as { facts: Record<string, unknown> }).facts)).toBe(
        "The Compact allows a sales tax between 0% and 15%.",
      );
      expect(await AppApi.setAt("banking.salesTaxRate", MARKET, "lots", "minister-of-finance")).toMatchObject({ reason: "local-law-range" });
      expect(await AppApi.settingAt("banking.salesTaxRate", MARKET)).toBe("0.05");
    });

    it("⭐ tighten-only — no higher than the value in force above the place", async () => {
      seated();
      local(`${TERMINUS}/t.cap`, "6");
      expect(await AppApi.setAt("t.cap", MARKET, "8")).toEqual({
        ok: false,
        reason: "local-law-tighten",
        facts: { place: "Market Street", thing: "a hold cap", high: "6" },
      });
      expect(await AppApi.setAt("t.cap", MARKET, "4")).toMatchObject({ ok: true, before: "6" });
      expect(await AppApi.setAt("t.cap", ELSEWHERE, "11")).toMatchObject({ reason: "local-law-tighten" }); // the realm's 10 is above it
      expect(await AppApi.setAt("t.cap", ELSEWHERE, "10")).toMatchObject({ ok: true });
    });

    it("⭐ free — any value", async () => {
      seated();
      expect(await AppApi.setAt("f.word", MARKET, "ornate")).toMatchObject({ ok: true });
      expect(await AppApi.settingAt("f.word", MARKET)).toBe("ornate");
    });
  });

  describe("setAt's gate", () => {
    it("⭐ a non-seat is refused; the seat the clause's dial belongs to is asked of the actor", async () => {
      const holds = vi.spyOn(CompactApi, "holdsOffice").mockResolvedValue(false as never);
      vi.spyOn(CompactApi, "office").mockResolvedValue({ getDisplayName: () => "Minister of Finance" } as never);
      expect(await AppApi.setAt("banking.salesTaxRate", MARKET, "0.05", "minister-of-finance")).toEqual({
        ok: false,
        reason: "local-law-not-seated",
        facts: { seat: "Minister of Finance" },
      });
      expect(holds).toHaveBeenCalledWith(expect.anything(), "minister-of-finance");
      expect(kept.size).toBe(0);
    });

    it("⭐ the Prime Minister carrying a vacant Minister's duties is admitted — the registry answers the seat (Offices Act)", async () => {
      // The registry's own answer for a vacant seat is its bearer's (the
      // Prime Minister's) — `OfficeRegistry.holdsOffice`; the write asks
      // nothing else of the person.
      vi.spyOn(CompactApi, "holdsOffice").mockImplementation(async (_who, office) => (office === "minister-of-finance") as never);
      expect(await AppApi.setAt("banking.salesTaxRate", MARKET, "0.05", "minister-of-finance")).toMatchObject({ ok: true });
    });

    it("⭐ `config … --at` is refused naming the seat and its verb, before the place or the person", async () => {
      const holds = vi.spyOn(CompactApi, "holdsOffice").mockResolvedValue(true as never);
      const r = await AppApi.setAt("banking.salesTaxRate", "market-street", "0.05");
      expect(r).toEqual({
        ok: false,
        reason: "local-set-by",
        facts: { name: "The sales tax", setBy: "the Minister of Finance", title: "Treasury and Credit Act", provision: "S.1", verb: "treasury set" },
      });
      expect(word("local-set-by", (r as { facts: Record<string, unknown> }).facts)).toBe(
        "The sales tax is set by the Minister of Finance (Treasury and Credit Act, S.1): `treasury set`.",
      );
      expect(holds).not.toHaveBeenCalled();
    });

    it("a key no place may set, an unknown place, and ground a government of its own covers are refused", async () => {
      vi.spyOn(CompactApi, "holdsOffice").mockResolvedValue(true as never);
      expect(await AppApi.setAt("banking.localTaxShare", MARKET, "0.3", "minister-of-finance")).toEqual({
        ok: false,
        reason: "local-law-not-local",
        facts: { key: "banking.localTaxShare" },
      });
      expect(await AppApi.setAt("banking.salesTaxRate", "nowhere", "0.05", "minister-of-finance")).toEqual({
        ok: false,
        reason: "local-law-no-place",
        facts: { place: "nowhere" },
      });
      governed.add("saxonberg");
      expect(await AppApi.setAt("banking.salesTaxRate", ELSEWHERE, "0.05", "minister-of-finance")).toEqual({
        ok: false,
        reason: "local-law-own-enactment",
        facts: { place: "Saxonberg", name: "sales tax" },
      });
      expect(kept.size).toBe(0);
    });
  });
});
